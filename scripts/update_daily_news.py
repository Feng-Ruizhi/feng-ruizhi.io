#!/usr/bin/env python3
"""全球空运每日动态云端采集、多源去重聚类与中文结构化归纳引擎。

特性：
1. 纯 Python 标准库实现（零第三方依赖），GitHub Actions 云端冷启动 < 2 秒。
2. 并发拉取全球空运行业垂直 RSS + 综合航空/供应链 RSS（带空运特征强过滤）+ 多区域新闻聚合。
3. 严格可见发布时间校验、低质源/播客软文剔除、多源同一事件聚类合并（保留多方原始出处 URL）。
4. 精准机场 IATA 三字码（复用站内 routes-data.js 510+ 机场库并屏蔽英文常见三字母缩写误判）与 28 航司专馆联动。
5. 增量指纹缓存 + LLM 结构化中文精编（支持 GEMINI_API_KEY 或 OPENAI_API_KEY 兼容接口）+ 失败熔断保护。
"""

from __future__ import annotations

import argparse
import concurrent.futures
import datetime as dt
import email.utils
import hashlib
import html
import json
import math
import os
import random
import re
import shutil
import ssl
import subprocess
import sys
import threading
import time
import urllib.error
import urllib.parse
import urllib.request
import xml.etree.ElementTree as ET
from pathlib import Path
from typing import Any

BEIJING_TZ = dt.timezone(dt.timedelta(hours=8))
SCRIPT_DIR = Path(__file__).resolve().parent
SITE_ROOT = SCRIPT_DIR.parent
DEFAULT_SOURCES_FILE = SCRIPT_DIR / "daily_news_sources.json"
DEFAULT_JS_OUT = SITE_ROOT / "daily-news-data.js"
DEFAULT_ARCHIVE_DIR = SITE_ROOT / "data" / "daily-news"
ROUTES_DATA_FILE = SITE_ROOT / "routes-data.js"

USER_AGENT = (
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) "
    "AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36"
)

VALID_CATEGORIES = (
    "突发与异常",
    "航线与运力",
    "航司与机队",
    "机场与口岸",
    "GHA 与货站",
    "海关与合规",
    "市场与货代",
)

VALID_REGIONS = (
    "中国与亚太",
    "欧洲",
    "北美",
    "中东与中亚",
    "拉美",
    "非洲",
    "全球",
)

VALID_STATUS_TAGS = (
    "已生效/实飞",
    "官宣定档",
    "签约/合作",
    "机队/基建",
    "运行预警",
    "数据/财报",
    "意向/规划",
    "社媒线索/待核",
)

VALID_SERVICE_TYPES = (
    "定期正班",
    "包机/加班",
    "",
)

CHINA_GATEWAY_CODES = {
    "PVG", "SHA", "SZX", "CAN", "HKG", "MFM", "TPE", "KHH", "EHU", "PEK", "PKX",
    "TFU", "CTU", "CGO", "NGB", "HGH", "XMN", "URC", "WUX", "NKG", "TAO", "CKG",
    "XIY", "TNA", "SJW", "FOC", "KMG", "CSX", "WUH", "DLC", "SHE", "TSN", "HAK",
    "SYX", "NNG", "KHN", "HFE", "CGQ", "HRB", "TYN", "LHW", "KWE", "WNZ", "NTG", "JNH",
}

CN_WIRE_PORTAL_POOL = {
    "财联社", "财联社电报", "新浪", "新浪网", "新浪财经", "新浪新闻",
    "腾讯", "腾讯网", "腾讯新闻", "搜狐", "网易", "东方财富", "东方财富网",
    "同花顺", "界面新闻", "金融界", "证券时报", "第一财经", "每经网", "每日经济新闻",
}

X_PROMO_NOISE = re.compile(
    r"(\battendee\s+list\b|\bregister\s+now\b|\bearly\s+bird\b|\bvisit\s+our\s+booth\b|\bbooth\s+#?\d+|"
    r"\bjoin\s+us\b|\bhost\s+airline\s+partner\b|\bdiscover\s+how\b|\bwrightbrothersday\b|\bhonor\s+the\s+flight\b|"
    r"\bschengen\s+entry\b|\bfully\s+supports\s+this\s+decision\b|"
    r"\bhappy\s+holidays\b|\bmerry\s+christmas\b|\bseason'?s\s+greetings\b|\bgiveaway\b|\bwebinar\b|"
    r"\bpodcast\b|\bsubscribe\s+now\b|\bonly\s+available\s+with\s+a\b|\bhiring\b|\bcareer\b)",
    re.IGNORECASE,
)

X_OPS_DISRUPTION_MATCH = re.compile(
    r"(\bground\s+stop\b|\bstrike\b|\bwarning\s+strike\b|\bairspace\b|\bczib\b|\bfreezing\s+fog\b|"
    r"\bdivert(?:ed|ing|s)?\b|\brunway\s+closed\b|\bairport\s+closed\b|\bcurfew\b|\bholding\s+pattern\b|"
    r"\btemporary\s+flight\s+restriction|\bnotam\b|\bcargo\b|\bfreighter\b|\b777f\b|\b747\b|\ba350f\b|\ba330\b|\b767f\b|\bp2f\b)",
    re.IGNORECASE,
)

# 排除低质社交源、播客广告、纯股价机器稿
BLOCKED_SOURCE_NAMES = {
    "微博",
    "weibo",
    "知乎",
    "搜狐",
    "sohu",
    "网易",
    "163.com",
    "百家号",
    "百度",
    "证券之星",
    "webull",
    "运输人网",
    "国家大学生就业服务平台",
    "afloat",
    "抖音",
    "it之家",
    "同花顺",
    "reddit",
    "youtube",
    "msn",
    "inshorts",
    "howl.link",
    "tradingview",
    "india shipping news",
    "splash247",
    "worldatlas",
    "hbtba.com",
    "高德地图",
    "航空货运.com",
    "urban acres",
    "new age bd",
    "maritime",
    "ecoticias",
    "yahoo finance",
    "seeking alpha",
    "motley fool",
    "benzinga",
    "marketbeat",
    "simply wall st",
    "defense world",
    "etfdailynews",
    "container news",
    "national fisherman",
    "国聘",
    "智联招聘",
    "前程无忧",
    "猎聘",
    "boss直聘",
    "trackandtrace",
    "trackandtrace.com",
    "51tracking",
    "17track",
    "aftership",
    "parcelsapp",
    "dataclawhub",
    "dataclawhub.com",
    "iim信息",
}

NOISE_TITLE_PATTERNS = re.compile(
    r"(\bpodcast\b|\bwebinar\b|\bsponsored\b|\badvertorial\b|\bpartner content\b|\bwhite\s*paper\b|"
    r"\bstock price\b|\bshares bought\b|\bshares sold\b|\bshort interest\b|\bdividend\b|\bearnings call transcript\b|"
    r"\barchives$|\barchive$|^[A-Z0-9-]{4,8}\s*-\s*(?:Boeing|Airbus)\b|^log\s+in\s*-|^subscribe\s+to\s+our\s+newsletters?\b|\bmarket\s+to\s+reach\s+usd\b|\bcagr\b|"
    r"哪家好|哪家适配性强|选型指南|评估指南|排行榜|推荐榜|冲刺纳斯达克|新股前瞻|医保质量|操作客服专员|招聘简章|校园招聘|社会招聘|校招|管培|"
    r"市场深度分析报告|[（(]202\d\s+[A-Z]{6,12}[)）]|"
    r"股票行情|主力资金|股吧|股票怎么查|^公司名片_|Cargo\s+Shots\s+by\s+The\s+STAT|"
    r"货运查询\s*[:：]\s*AWB\s*\d{3}\b|\bair\s+cargo\s+tracking\s*[:：]\s*\d{3}\b|\bMembers\s+In\s+The\s+News\s*[–-]|"
    r"\bhistory,\s*specs\s*&\s*stories\b|\bvintage\s+freighter\b|历史技术回顾|"
    r"\bhead\s+of\s+communications\b|\bcorporate\s+branding\b|\belect\b.{0,40}\bboard\s+of\s+directors\b)",
    re.IGNORECASE,
)

# 针对综合媒体（The Loadstar / FreightWaves / Supply Chain Dive / AeroTime / STAT Times / Xeneta / TIACA）的空运强相关特征
AIR_CARGO_MUST_MATCH = re.compile(
    r"(\bair\s*cargo\b|\bair\s*freight\b|\bairfreight\b|\bfreighter\b|\bfreighters\b|"
    r"\bcargo\s+airline|\bcargo\s+flight|\bcargo\s+terminal|\bcargo\s+handling|"
    r"\bcargo\s+village|\bcargo\s+hub|\bcargo\s+capacity|\bcargo\s+volume|\bcargo\s+tonnage|"
    r"\bcargo\s+(?:tie-up|partnership|joint\s+venture|alliance|network|operations?|service|route|charter)\b|"
    r"\bbelly\s+cargo|\bbellyhold\b|\bmain[- ]deck\b|\bp2f\b|\bbdsf\b|\bbcf\b|\bersf\b|"
    r"\b777f\b|\b777-8f\b|\b777-200lrf\b|\b747-8f?\b|\b747-400f\b|\b767-300f\b|\b767f\b|\bmd-11f\b|\b757-200pf\b|\b737-800bcf\b|\ba330f\b|\ba350f\b|\ba321f\b|\ba321p2f\b|\ba330p2f\b|"
    r"\buld\b|\biata\b|\btiaca\b|\bfiata\b|\bacas\b|\bics2\b|\bgroud\s+handl|\bgha\b|\bgsa\b|\bacmi\b|"
    r"\bworldacd\b|\btac\s+index\b|\bbaltic\s+air\b|\bfreightos\s+air\b|\baevean\b|\brotate\b|"
    r"\blufthansa\s+cargo|\bcathay\s+cargo|\bqatar\s+airways\s+cargo|\bskycargo\b|\bturkish\s+cargo|"
    r"\bcargolux\b|\batlas\s+air|\bkalitta\b|\bdhl\s+aviation|\bdhl\s+express|\bfedex\s+express|\bups\s+airlines|"
    r"\bcma\s+cgm\s+air|\bmsc\s+air\s+cargo|\bmaersk\s+air\s+cargo|\bethiopian\s+cargo|\bsaudia\s+cargo|\betihad\s+cargo|"
    r"\biag\s+cargo|\bjal\s+cargo|\bchina\s+airlines\s+cargo|\beva\s+air\s+cargo|\bkorean\s+air\s+cargo|\bsia\s+cargo|"
    r"\bmartinair\s+cargo|\bamerican\s+airlines\s+cargo|\bunited\s+cargo|\bdelta\s+cargo|"
    r"\bswiss\s+worldcargo\b|\bfinnair\s+cargo\b|\bsilk\s+way\s+west\b|\bana\s+cargo\b|\bnippon\s+cargo\b|\blatam\s+cargo\b|\bair\s+canada\s+cargo\b|"
    r"\bswissport\b|\bdnata\b|\bwfs\b|\bworldwide\s+flight\s+services|\bmenzies\s+aviation|\bhactl\b|\bsats\b|\bpactl\b|\bcelebi\b|"
    r"全货机|货运航线|航空货运|航空物流|国际货站|货邮吞吐|腹舱|客改货|鄂州花湖|嘉兴南湖|国货航|东航物流|中货航|南航物流|川航物流|中国邮航|顺丰航空|京东航空|圆通航空|中州航空|龙浩航空)",
    re.IGNORECASE,
)

# 明显非空运（纯海运船期、沉船、海港散货、纯美国城配外卖/卡车法案、纯铁路、鸟击/雷击/小型私人通航机场）剔除
PURE_NON_AIR_NOISE = re.compile(
    r"(\bcontainer\s+ship|\bcontainership\b|\bboxship\b|\bmaritime\s+shipping|\btruckload\b|\bltl\s+carrier\b|"
    r"\brail\s+intermodal|\bdelivery\s+driver|\bparcel\s+locker|\bcruise\s+ship|\bbusiness\s+jet|\blearjet\b|"
    r"\bsank\s+in\s+\d{4}\b|\bshipwreck\b|\boiled\s+birds\b|\braw\s+cashew\b|\bport\s+authority\s+handled\b|\bseaport\b|"
    r"\bgreat\s+lakes\b|\bsteam\s+freighter\b|\bdry\s*dock\b|\bedmund\s+fitzgerald\b|\bst\.\s*marys\s+river|\btug(?:boat)?\b|\bbulk\s+carrier\b|零星材料采购|招标公告|怎么走|能运.+吗|"
    r"\bmongla\s+port\b|\bjetty\s+pact\b|\beBL\s+adoption\b|\bbird\s+strike\b|\blightning\s+strike\b|"
    r"\bport\s+of\s+(?:los\s+angeles|long\s+beach|rotterdam|antwerp|hamburg|savannah|felixstowe)\b|"
    r"\bsanta\s+monica\s+airport\b|\bdrone\s+incursion|\blng\s+cargo\s+handling\b|"
    r"\bmaiden\s+call\b.{0,35}\bport\b|\bfestive\s+travel\s+surge\b|\bmillion\s+passengers\s+and\s+[\d.]+\s+million\s+bags\b|"
    r"\bfedex\s+air\s+player\b|\bmarijuana\b|\bcocaine\b|\bmethamphetamine\b|\bheroin\b|\bkhat\b)",
    re.IGNORECASE,
)

OPS_ALERT_MUST_MATCH = re.compile(
    r"(\bstrike\b|\bwalkout\b|\bindustrial\s+action\b|\bairspace\b|\bconflict\s+zone\b|\bczib\b|"
    r"\bsnowstorm\b|\bblizzard\b|\btyphoon\b|\bhurricane\b|\bvolcanic\s+ash\b|\bde-icing\b|"
    r"\bsingle\s+runway\b|\brunway\s+clos|\bairport\s+clos|\batc\s+outage\b|\bground\s+stop\b|"
    r"\boverflight\b|\bnotam\b)",
    re.IGNORECASE,
)

CUSTOMS_COMPLIANCE_MUST_MATCH = re.compile(
    r"(\bde\s+minimis\b|\bsection\s+321\b|\bentry\s+type\s+86\b|\btype\s+86\b|\bacas\b|"
    r"\bair\s+cargo\s+advance\s+screening\b|\bics2\b|\bimport\s+control\s+system\s+2\b|"
    r"\bsection\s+301\b|\buflpa\b|\bwithhold\s+release\s+order\b|\bforced\s+labor\b|"
    r"\btariff(?:s)?\b.{0,45}\b(?:air|cargo|freight|e-commerce|parcel|express|china|import)\b|"
    r"\b(?:air\s+cargo|air\s+freight|e-commerce|parcel|express\s+consignment)\b.{0,45}\b(?:customs|cbp|tariff|clearance|compliance|screening)\b)",
    re.IGNORECASE,
)

ZH_AIR_CARGO_MUST_MATCH = re.compile(
    r"(全货机|货机|货运航线|货运包机|定班包机|客改货|航空货运|航空物流|国际货站|机场货站|货邮吞吐|货邮量|腹舱|跨境电商空运|航空口岸|空港口岸|"
    r"鄂州花湖|嘉兴南湖|国货航|东航物流|中货航|南航物流|南货航|顺丰航空|京东航空|圆通航空|中州航空|龙浩航空|金鹏航空|川航物流|邮政航空|中国邮航|国泰货运)"
)

# 严格屏蔽英文大写常见词被误认为 IATA 机场三字码
AMBIGUOUS_3LETTER_STOPWORDS = {
    "THE", "AND", "FOR", "ARE", "BUT", "NOT", "YOU", "ALL", "ANY", "CAN", "HAD", "HER", "WAS",
    "ONE", "OUR", "OUT", "DAY", "GET", "HAS", "HIM", "HIS", "HOW", "MAN", "NEW", "NOW", "OLD",
    "SEE", "TWO", "WAY", "WHO", "BOY", "DID", "ITS", "LET", "PUT", "SAY", "SHE", "TOO", "USE",
    "ADD", "PER", "SIN", "SEA", "SAW", "SUN", "TRY", "BUY", "TOP", "LOW", "NET", "TAX", "FEE",
    "LAW", "ACT", "BAN", "WAR", "OIL", "GAS", "AIR", "JET", "FLY", "SKY", "HUB", "BOX", "BAG",
    "TON", "KGS", "CBM", "MAX", "MIN", "AVG", "EST", "END", "MID", "PRE", "PRO", "SUB", "NON",
    "JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC",
    "MON", "TUE", "WED", "THU", "FRI", "SAT", "GMT", "UTC", "EST", "PST", "CST", "CET",
    "USD", "EUR", "GBP", "CNY", "RMB", "JPY", "HKD", "SGD", "AED", "SAR", "INR", "BRL", "CAD",
    "CEO", "CFO", "COO", "CTO", "CIO", "EVP", "SVP", "VPs", "MOU", "LOI", "NDA", "IPO", "MNA",
    "GHA", "GSA", "CSA", "ULD", "SAF", "ESG", "SDG", "GHG", "CO2", "IOT", "API", "ERP", "WMS",
    "TMS", "AI", "LLM", "PDF", "CSV", "XML", "EDI", "ONE", "NDC", "DGR", "SHC", "CAO", "PAX",
    "ELI", "ELM", "RLI", "RLM", "PER", "AVI", "HUM", "VAL", "VUN", "HEA", "OHG", "BIG", "PIL",
    "FAA", "CAA", "EASA", "CAAC", "IATA", "ICAO", "TIACA", "FIATA", "CBP", "TSA", "WTO", "EU",
    "USA", "UAE", "UK", "PRC", "ROC", "ROK", "KSA", "RSA", "CIS", "APAC", "EMEA", "LATAM",
    "DHL", "UPS", "TNT", "KLM", "AFK", "IAG", "SAS", "ANA", "JAL", "NCA", "EVA", "CAL", "SIA",
    "KAL", "AAR", "THA", "MAS", "GAR", "PAL", "VNA", "QFA", "ANZ", "SAA", "RAM", "MEA", "PIA",
    "TAP", "LOT", "FIN", "AUA", "SWR", "DLH", "BAW", "AFR", "UAE", "QTR", "ETD", "THY", "ETH",
    "CLX", "GTI", "CKS", "FDX", "AAL", "UAL", "DAL", "ACA", "LAN", "TAM", "AZU", "GLO",
    "MSC", "CMA", "CGM", "DSV", "CEVA", "DB", "KUE", "EXP", "NIP", "YTO", "SFA", "JDA",
    "WFS", "AAT", "FCS", "CAS", "JAS", "Bollore", "P2F", "BCF", "SF", "ERF", "LRF", "MTOW",
    "ATD", "ATA", "STD", "STA", "ETD", "ETA", "CCO", "RFS", "BSA", "CMI", "ACMI", "charter",
}

# 常见城市/机场中英文全称到标准 IATA 三字码的确定性映射
CITY_AIRPORT_NAME_TO_IATA = {
    "hong kong international": "HKG",
    "kuwait international": "KWI",
    "leeds bradford": "LBA",
    "leeds bradford airport": "LBA",
    "hong kong airport": "HKG",
    "hkia": "HKG",
    "香港国际机场": "HKG",
    "香港机场": "HKG",
    "nairobi": "NBO",
    "addis ababa": "ADD",
    "addis,": "ADD",
    "entebbe": "EBB",
    "casablanca": "CMN",
    "melbourne": "MEL",
    "sydney": "SYD",
    "kuala lumpur": "KUL",
    "singapore": "SIN",
    "boston": "BOS",
    "kahului": "OGG",
    "jinan": "TNA",
    "济南": "TNA",
    "edmonton": "YEG",
    "noida airport": "DXN",
    "shanghai pudong": "PVG",
    "pudong airport": "PVG",
    "pactl": "PVG",
    "浦东机场": "PVG",
    "上海浦东": "PVG",
    "guangzhou baiyun": "CAN",
    "白云机场": "CAN",
    "广州白云": "CAN",
    "shenzhen bao'an": "SZX",
    "shenzhen airport": "SZX",
    "深圳宝安": "SZX",
    "深圳机场": "SZX",
    "ezhou huahu": "EHU",
    "huahu airport": "EHU",
    "鄂州花湖": "EHU",
    "花湖国际机场": "EHU",
    "花湖机场": "EHU",
    "zhengzhou xinzheng": "CGO",
    "郑州机场": "CGO",
    "郑州新郑": "CGO",
    "chengdu tianfu": "TFU",
    "天府机场": "TFU",
    "天府国际机场": "TFU",
    "成都天府": "TFU",
    "chengdu shuangliu": "CTU",
    "双流机场": "CTU",
    "双流货机": "CTU",
    "石家庄机场": "SJW",
    "重庆机场": "CKG",
    "navi mumbai": "NMI",
    "mumbai": "BOM",
    "montreal": "YUL",
    "rio de janeiro": "GIG",
    "osaka": "KIX",
    "gander": "YQX",
    "kabul": "KBL",
    "beijing capital": "PEK",
    "首都机场": "PEK",
    "beijing daxing": "PKX",
    "大兴机场": "PKX",
    "hangzhou xiaoshan": "HGH",
    "杭州萧山": "HGH",
    "jiaxing nanhu": "JNH",
    "jiaxing airport": "JNH",
    "嘉兴南湖": "JNH",
    "嘉兴机场": "JNH",
    "ningbo lishe": "NGB",
    "宁波栎社": "NGB",
    "宁波机场": "NGB",
    "nanjing lukou": "NKG",
    "南京禄口": "NKG",
    "wuxi shuofang": "WUX",
    "无锡硕放": "WUX",
    "苏南硕放": "WUX",
    "xiamen gaoqi": "XMN",
    "厦门高崎": "XMN",
    "厦门机场": "XMN",
    "chongqing jiangbei": "CKG",
    "重庆江北": "CKG",
    "qingdao jiaodong": "TAO",
    "青岛胶东": "TAO",
    "xi'an xianyang": "XIY",
    "西安咸阳": "XIY",
    "urumqi": "URC",
    "urumqi tianshan": "URC",
    "乌鲁木齐天山": "URC",
    "乌鲁木齐地窝堡": "URC",
    "cairo": "CAI",
    "cairo international": "CAI",
    "subic bay": "SFS",
    "subic bay international": "SFS",
    "sbia": "SFS",
    "frankfurt airport": "FRA",
    "fraport": "FRA",
    "schiphol": "AMS",
    "amsterdam airport": "AMS",
    "liege airport": "LGG",
    "liège airport": "LGG",
    "heathrow": "LHR",
    "stansted": "STN",
    "charles de gaulle": "CDG",
    "luxembourg airport": "LUX",
    "leipzig/halle": "LEJ",
    "leipzig airport": "LEJ",
    "cologne bonn": "CGN",
    "malpensa": "MXP",
    "brussels airport": "BRU",
    "vienna airport": "VIE",
    "budapest airport": "BUD",
    "zaragoza": "ZAZ",
    "ostend-bruges": "OST",
    "east midlands airport": "EMA",
    "changi airport": "SIN",
    "incheon airport": "ICN",
    "incheon international": "ICN",
    "narita airport": "NRT",
    "kansai international": "KIX",
    "taoyuan airport": "TPE",
    "桃园机场": "TPE",
    "al maktoum international": "DWC",
    "dubai world central": "DWC",
    "dubai international": "DXB",
    "hamad international": "DOH",
    "zayed international": "AUH",
    "abu dhabi airport": "AUH",
    "istanbul airport": "IST",
    "king khalid international": "RUH",
    "king abdulaziz international": "JED",
    "anchorage": "ANC",
    "o'hare": "ORD",
    "rockford": "RFD",
    "miami international": "MIA",
    "john f. kennedy": "JFK",
    "jfk airport": "JFK",
    "los angeles international": "LAX",
    "seattle-tacoma": "SEA",
    "seattle tacoma": "SEA",
    "sea-tac": "SEA",
    "portland international": "PDX",
    "dallas fort worth": "DFW",
    "memphis international": "MEM",
    "louisville muhammad ali": "SDF",
    "cincinnati/northern kentucky": "CVG",
    "felipe ángeles": "NLU",
    "felipe angeles": "NLU",
    "viracopos": "VCP",
    "guarulhos": "GRU",
    "el dorado international": "BOG",
    "bole international": "ADD",
    "jomo kenyatta": "NBO",
    "o.r. tambo": "JNB",
    "kempegowda": "BLR",
    "indira gandhi international": "DEL",
    "chhatrapati shivaji": "BOM",
    "navi mumbai international": "NMI",
}

# 站内 28 航司专馆与主流货运航司映射
CARRIER_NAME_TO_CODE = {
    "air china cargo": ("CA", "carriers/ca.html"),
    "国货航": ("CA", "carriers/ca.html"),
    "中国国际货运航空": ("CA", "carriers/ca.html"),
    "china cargo airlines": ("MU/CK", "carriers/mu-ck.html"),
    "china eastern": ("MU/CK", "carriers/mu-ck.html"),
    "东航物流": ("MU/CK", "carriers/mu-ck.html"),
    "中货航": ("MU/CK", "carriers/mu-ck.html"),
    "china southern cargo": ("CZ", "carriers/cz.html"),
    "china southern": ("CZ", "carriers/cz.html"),
    "南航物流": ("CZ", "carriers/cz.html"),
    "suparna": ("HU/Y8", "carriers/hu-y8.html"),
    "hainan airlines": ("HU/Y8", "carriers/hu-y8.html"),
    "金鹏航空": ("HU/Y8", "carriers/hu-y8.html"),
    "海航货运": ("HU/Y8", "carriers/hu-y8.html"),
    "sichuan airlines": ("3U", "carriers/3u.html"),
    "川航物流": ("3U", "carriers/3u.html"),
    "四川航空": ("3U", "carriers/3u.html"),
    "sf airlines": ("O3", "carriers/o3.html"),
    "顺丰航空": ("O3", "carriers/o3.html"),
    "turkish cargo": ("TK", "carriers/tk.html"),
    "turkish airlines": ("TK", "carriers/tk.html"),
    "emirates skycargo": ("EK", "carriers/ek.html"),
    "skycargo": ("EK", "carriers/ek.html"),
    "qatar airways cargo": ("QR", "carriers/qr.html"),
    "etihad cargo": ("EY", "carriers/ey.html"),
    "saudia cargo": ("SV", "carriers/sv.html"),
    "singapore airlines cargo": ("SQ", "carriers/sq.html"),
    "sia cargo": ("SQ", "carriers/sq.html"),
    "korean air cargo": ("KE", "carriers/ke.html"),
    "korean air": ("KE", "carriers/ke.html"),
    "china airlines": ("CI", "carriers/ci.html"),
    "中华航空": ("CI", "carriers/ci.html"),
    "eva air cargo": ("BR", "carriers/br.html"),
    "eva air": ("BR", "carriers/br.html"),
    "长荣航空": ("BR", "carriers/br.html"),
    "cathay cargo": ("CX", "carriers/cx.html"),
    "国泰货运": ("CX", "carriers/cx.html"),
    "airzeta": ("KJ", "carriers/kj.html"),
    "ana cargo": ("NH/KZ", "carriers/nh-kz.html"),
    "nippon cargo": ("NH/KZ", "carriers/nh-kz.html"),
    "jal cargo": ("JL", "carriers/jl.html"),
    "japan airlines": ("JL", "carriers/jl.html"),
    "日本航空": ("JL", "carriers/jl.html"),
    "lufthansa cargo": ("LH", "carriers/lh.html"),
    "汉莎货运": ("LH", "carriers/lh.html"),
    "cargolux": ("CV", "carriers/cv.html"),
    "卢森堡货运": ("CV", "carriers/cv.html"),
    "dhl air": ("D0", "carriers/d0.html"),
    "dhl aviation": ("D0", "carriers/d0.html"),
    "dhl express": ("D0", "carriers/d0.html"),
    "eat leipzig": ("QY", ""),
    "european air transport": ("QY", ""),
    "atlas air": ("5Y", "carriers/5y.html"),
    "atlas,": ("5Y", "carriers/5y.html"),
    "kalitta air": ("K4", "carriers/k4.html"),
    "ups airlines": ("5X", "carriers/5x.html"),
    "ups orders": ("5X", "carriers/5x.html"),
    "ups places": ("5X", "carriers/5x.html"),
    "ups latest": ("5X", "carriers/5x.html"),
    "united parcel service": ("5X", "carriers/5x.html"),
    "all nippon airways": ("NH/KZ", "carriers/nh-kz.html"),
    "emirates": ("EK", "carriers/ek.html"),
    "阿联酋航空货运": ("EK", "carriers/ek.html"),
    "swiss worldcargo": ("LX", ""),
    "swiss ": ("LX", ""),
    "finnair cargo": ("AY", ""),
    "finnair": ("AY", ""),
    "thai cargo": ("TG", ""),
    "thai airways": ("TG", ""),
    "aeromexico cargo": ("AM", ""),
    "aloha air cargo": ("KH", ""),
    "ethiopian cargo": ("ET", "carriers/et.html"),
    "ethiopian airlines": ("ET", "carriers/et.html"),
    "iag cargo": ("IAG", "carriers/iag.html"),
    "british airways": ("IAG", "carriers/iag.html"),
    "iberia": ("IAG", "carriers/iag.html"),
    "american airlines cargo": ("AA", "carriers/aa.html"),
    "air france klm martinair": ("AF/KL/MP", "carriers/afklmp.html"),
    "afklmp": ("AF/KL/MP", "carriers/afklmp.html"),
    "martinair": ("AF/KL/MP", "carriers/afklmp.html"),
    "vietnam airlines": ("VN", ""),
    "越南航空": ("VN", ""),
    "my freighter": ("C6", ""),
    "warsaw cargo": ("WC", ""),
    "fedex": ("FX", ""),
    "cma cgm air cargo": ("2C", ""),
    "msc air cargo": ("5Y/MSC", ""),
    "silk way west": ("7L", ""),
    "astral aviation": ("8V", ""),
    "latam cargo": ("UC", ""),
    "air canada cargo": ("AC", ""),
    "united cargo": ("UA", ""),
    "delta cargo": ("DL", ""),
    "oman air": ("WY", ""),
    "egyptair": ("MS", ""),
    "埃及航空": ("MS", ""),
    "air india": ("AI", ""),
    "indiGo": ("6E", ""),
    "京东航空": ("JG", ""),
    "jd airlines": ("JG", ""),
    "圆通航空": ("YG", ""),
    "yto cargo": ("YG", ""),
    "中州航空": ("I9", ""),
    "central airlines": ("I9", ""),
    "龙浩航空": ("GI", ""),
}

GHA_ENTITIES = [
    ("Swissport", "Swissport"),
    ("dnata", "dnata"),
    ("Worldwide Flight Services", "WFS"),
    ("WFS", "WFS"),
    ("Menzies Aviation", "Menzies"),
    ("SATS", "SATS"),
    ("Hactl", "Hactl"),
    ("Asia Airfreight Terminal", "AAT"),
    ("PACTL", "PACTL"),
    ("Celebi", "Celebi"),
    ("Çelebi", "Celebi"),
    ("Alliance Ground", "AGI"),
    (" Frankfurt Cargo Services", "FCS"),
    (" Aviapartner", "Aviapartner"),
    (" BGS", "BGS"),
]

# 站内 airports.html 已覆盖的 12 座核心口岸
SITE_GROUND_AIRPORTS = {
    "FRA", "AMS", "LGG", "CDG", "LHR",
    "LAX", "ORD", "JFK", "MIA",
    "HKG", "SIN", "DXB",
}


def load_known_airports() -> set[str]:
    known = {
        "EHU", "CVG", "SDF", "MEM", "LEJ", "CGN", "EMA", "RFD", "ONT", "HSV",
        "GYD", "TBS", "NLU", "VCP", "CWB", "MAO", "BOG", "UIO", "SCL", "MVD",
        "LGG", "MST", "OST", "HHN", "ZAZ", "BUD", "OSL", "BLL", "SHJ", "DWC",
        "RUH", "DMM", "JED", "CAI", "NBO", "ADD", "JNB", "LOS", "ACC", "DKR",
        "CRK", "SZX", "CAN", "PVG", "PEK", "PKX", "CGO", "CTU", "TFU", "CKG",
        "HGH", "NGB", "NKG", "WUX", "NTG", "XMN", "FOC", "TAO", "TSN", "DLC",
        "SHE", "HRB", "XIY", "CSX", "WUH", "KHN", "HFE", "NNG", "KMG", "URC",
        "HAK", "SYX", "HKG", "MFM", "TPE", "KHH", "FRA", "AMS", "CDG", "LHR",
        "STN", "LGW", "LUX", "MXP", "BRU", "VIE", "MAD", "BCN", "FCO", "MUC",
        "ZRH", "WAW", "PRG", "ATH", "IST", "DOH", "DXB", "AUH", "MCT", "BAH",
        "KWI", "AMM", "TLV", "DEL", "BOM", "BLR", "MAA", "HYD", "CCU", "NMI",
        "DAC", "CMB", "SIN", "BKK", "KUL", "SGN", "HAN", "CGK", "MNL", "ICN",
        "NRT", "HND", "KIX", "NGO", "ANC", "LAX", "ORD", "JFK", "EWR", "MIA",
        "DFW", "ATL", "IAH", "SFO", "SEA", "BOS", "PHL", "IAD", "YYZ", "YVR",
        "YHM", "MEX", "GDL", "GRU", "EZE", "LIM", "PTY", "SYD", "MEL", "AKL",
    }
    if ROUTES_DATA_FILE.exists():
        try:
            raw = ROUTES_DATA_FILE.read_text(encoding="utf-8")
            idx = raw.find("{")
            if idx != -1:
                obj = json.loads(raw[idx:].rstrip().rstrip(";"))
                for code in obj.get("airports", {}).keys():
                    if re.fullmatch(r"[A-Z]{3}", code):
                        known.add(code)
        except Exception:
            pass
    return known


VALID_HOMOGRAPH_AIRPORTS = {"CAN", "SIN", "SEA", "ADD", "PER", "MAN", "SAW"}
KNOWN_AIRPORTS = load_known_airports()


def strip_html(raw_html: str) -> str:
    if not raw_html:
        return ""
    text = re.sub(r"<script[^>]*>.*?</script>", " ", raw_html, flags=re.S | re.I)
    text = re.sub(r"<style[^>]*>.*?</style>", " ", text, flags=re.S | re.I)
    text = re.sub(r"<[^>]+>", " ", text)
    text = html.unescape(text)
    text = re.sub(r"\s+", " ", text).strip()
    return text


_PHRASE_REGEX_CACHE: dict[str, re.Pattern[str]] = {}


def is_safe_http_url(raw_url: str) -> bool:
    """仅允许合法的 http:// 或 https:// 绝对 URL，拦截 javascript:/data: 等伪协议。"""
    u = (raw_url or "").strip()
    if not u:
        return False
    try:
        parsed = urllib.parse.urlparse(u)
    except Exception:
        return False
    return parsed.scheme.lower() in ("http", "https") and bool(parsed.netloc)


def _phrase_in_lower(phrase: str, lower_text: str) -> bool:
    """中文短语按子串匹配，英文/拉丁短语严格按字母数字词边界匹配（防 Siberia 误判 Iberia/IAG、MSNBC 误撞 msn）。"""
    if not phrase or not lower_text:
        return False
    if any("\u4e00" <= ch <= "\u9fff" for ch in phrase):
        return phrase.lower() in lower_text
    p = phrase.lower()
    pat = _PHRASE_REGEX_CACHE.get(p)
    if pat is None:
        prefix = r"(?<![a-z0-9])" if p[0].isalnum() else ""
        suffix = r"(?![a-z0-9])" if p[-1].isalnum() else ""
        pat = re.compile(prefix + re.escape(p) + suffix)
        _PHRASE_REGEX_CACHE[p] = pat
    return bool(pat.search(lower_text))


def parse_pub_date(date_str: str) -> dt.datetime | None:
    if not date_str:
        return None
    s = date_str.strip()
    try:
        parsed = email.utils.parsedate_to_datetime(s)
        if parsed is not None:
            if parsed.tzinfo is None:
                parsed = parsed.replace(tzinfo=dt.timezone.utc)
            return parsed.astimezone(dt.timezone.utc)
    except Exception:
        pass
    try:
        iso_candidate = (s[:-1] + "+00:00") if s.endswith(("Z", "z")) else s
        parsed_iso = dt.datetime.fromisoformat(iso_candidate)
        if parsed_iso.tzinfo is None:
            parsed_iso = parsed_iso.replace(tzinfo=dt.timezone.utc)
        return parsed_iso.astimezone(dt.timezone.utc)
    except Exception:
        pass
    for fmt in (
        "%Y-%m-%dT%H:%M:%S%z",
        "%Y-%m-%dT%H:%M:%SZ",
        "%Y-%m-%d %H:%M:%S",
        "%Y-%m-%d",
    ):
        try:
            parsed = dt.datetime.strptime(s[:25], fmt)
            if parsed.tzinfo is None:
                parsed = parsed.replace(tzinfo=dt.timezone.utc)
            return parsed.astimezone(dt.timezone.utc)
        except Exception:
            continue
    return None


def clean_google_news_title(title: str, source_name: str) -> tuple[str, str]:
    """剥离 Google News 标题末尾的 ' - Media Name'。"""
    t = title.strip()
    src = source_name.strip()
    if " - " in t:
        parts = t.rsplit(" - ", 1)
        if len(parts[1]) <= 40:
            if not src or src.startswith("Google") or "Wire" in src or "Aggregator" in src:
                src = parts[1].strip()
            t = parts[0].strip()
    return t, src


GOOGLE_RSS_LOCK = threading.Lock()
BING_RSS_LOCK = threading.Lock()

# 云端节点遇到 Google News 503 限流或个别直连源 Cloudflare 403 / HTML 质询页时的已验证 Bing News RSS 兜底查询
# 注意：Bing News 中 `site:domain` 不可与未分组的 `OR` 混用，否则会突破域名限定混入泛财经噪音
BING_FALLBACK_QUERIES: dict[str, tuple[str, dict[str, str]]] = {
    "aircargonews": ("site:aircargonews.net", {}),
    "aircargoweek": ("site:aircargoweek.com", {}),
    "payloadasia": ("site:payloadasia.com", {}),
    "cargoforwarder": ("site:cargoforwarder.eu", {}),
    "worldacd": ('"WorldACD" air cargo', {}),
    "xeneta": ('"Xeneta" air freight', {}),
    "tiaca": ('"TIACA" air cargo', {}),
    "stattimes": ("site:stattimes.com cargo", {}),
    "theloadstar": ('site:theloadstar.com "air cargo"', {}),
    "flightglobal": ("site:flightglobal.com cargo", {}),
    "freightwaves": ('site:freightwaves.com "air cargo"', {}),
    "supplychaindive": ('site:supplychaindive.com "air cargo"', {}),
    "aerotime": ("site:aerotime.aero cargo", {}),
    "cbp_trade": ("site:cbp.gov trade", {}),
    "gn_trade_press": ("site:aircargonews.net OR site:cargofacts.com OR site:aircargoupdate.com OR site:asiacargonews.com", {}),
    "gn_aeroroutes_cargo": ("site:aeroroutes.com cargo", {}),
    "gn_global_aircargo": ("air cargo freighter airline", {}),
    "gn_rates_benchmarks": ("WorldACD OR TAC Index OR Xeneta OR Rotate OR Aevean OR IATA air cargo rates tonnage", {}),
    "gn_carrier_hub_releases": ("Cathay Cargo OR Lufthansa Cargo OR Qatar Airways Cargo OR Emirates SkyCargo OR Cargolux OR Atlas Air freighter", {}),
    "gn_carrier_global_tier2": ("Swiss WorldCargo OR Finnair Cargo OR Silk Way West OR Saudia Cargo OR ANA Cargo OR Nippon Cargo OR Korean Air Cargo OR LATAM Cargo OR Air Canada Cargo", {}),
    "gn_carrier_global_tier3": ("air cargo freighter airline", {"cc": "US", "setlang": "en-US"}),
    "gn_cargo_airports_global": ("airport air cargo terminal freighter tonnage", {"cc": "US", "setlang": "en-US"}),
    "gn_global_gha": ("airport cargo terminal Swissport dnata WFS Menzies SATS Hactl PACTL AAT O'Hare LAX", {}),
    "gn_emerging_regions": ("air cargo freighter Middle East Africa Latin America India", {}),
    "gn_customs_airspace": ("CBP TSA ICAO FIATA de minimis Section 321 ICS2 EASA FAA air cargo airspace", {}),
    "gn_customs_tariff_global": ("air cargo customs tariff de minimis", {"cc": "US", "setlang": "en-US"}),
    "gn_cn_aircargo": ("全货机 货运航线 航空货运 鄂州花湖", {"cc": "HK", "setlang": "zh-Hans"}),
    "gn_cn_carriers": ("国货航 东航物流 南航物流 川航物流 中国邮航 顺丰航空 京东航空 圆通航空 全货机 航线", {"cc": "HK", "setlang": "zh-Hans"}),
    "gn_cn_caac_hubs": ("中国民航网 民航局 海关总署 浦东机场 白云机场 深圳机场 鄂州花湖 嘉兴南湖 货运", {"cc": "HK", "setlang": "zh-Hans"}),
    "gn_disruption_airspace": ("airport cargo strike airspace disruption snowstorm", {}),
}

# 兜底通道 C：当直连源官网、WP REST 与 Bing RSS 均不可用时，使用 Google News RSS 定向域名检索兜底
DIRECT_GOOGLE_RSS_FALLBACKS: dict[str, str] = {
    "aircargonews": "site:aircargonews.net when:5d",
    "aircargoweek": "site:aircargoweek.com when:5d",
    "cargoforwarder": "site:cargoforwarder.eu when:5d",
    "stattimes": "site:stattimes.com (cargo OR freighter) when:5d",
    "theloadstar": 'site:theloadstar.com ("air cargo" OR freighter) when:5d',
    "flightglobal": "site:flightglobal.com (cargo OR freighter OR P2F) when:5d",
    "freightwaves": 'site:freightwaves.com ("air cargo" OR "air freight" OR freighter) when:5d',
    "supplychaindive": 'site:supplychaindive.com ("air cargo" OR "air freight" OR freighter) when:5d',
    "aerotime": "site:aerotime.aero (cargo OR freighter) when:5d",
    "cbp_trade": 'site:cbp.gov (trade OR cargo OR tariff OR "de minimis" OR "Withhold Release Order") when:7d',
}


def _parse_feed_xml_root(raw_bytes: bytes) -> ET.Element:
    """严格校验返回字节是否为合法 RSS / Atom / RDF XML，拦截 HTTP 200 伪装的 HTML 防火墙质询页。"""
    xml_text = raw_bytes.decode("utf-8", errors="replace").strip("\ufeff \t\r\n")
    xml_text = re.sub(r"[\x00-\x08\x0b\x0c\x0e-\x1f]", "", xml_text)
    try:
        root = ET.fromstring(xml_text)
    except ET.ParseError:
        m_end = re.search(r"(</(?:rss|feed|rdf:RDF)>)\s*", xml_text, flags=re.IGNORECASE)
        if not m_end:
            raise
        root = ET.fromstring(xml_text[: m_end.end(1)])
    tag_lower = root.tag.lower()
    if not (tag_lower.endswith("rss") or tag_lower.endswith("feed") or tag_lower.endswith("rdf")):
        raise ET.ParseError(f"unexpected non-feed root tag: {root.tag}")
    return root


def _curl_fetch_bytes(url: str, headers: dict[str, str], timeout: int = 16) -> bytes:
    curl_bin = shutil.which("curl")
    if not curl_bin:
        raise RuntimeError("curl binary unavailable")
    cmd = [curl_bin, "-sSL", "--compressed", "-f", "--max-time", str(timeout)]
    for k, v in headers.items():
        cmd.extend(["-H", f"{k}: {v}"])
    cmd.append(url)
    proc = subprocess.run(cmd, capture_output=True, timeout=timeout + 4)
    if proc.returncode != 0 or not proc.stdout:
        err_msg = proc.stderr.decode("utf-8", errors="replace").strip() or f"curl exit {proc.returncode}"
        raise RuntimeError(err_msg)
    return proc.stdout


def _http_fetch_with_retry(
    url: str,
    *,
    lang: str = "en",
    is_google: bool = False,
    accept: str | None = None,
    expect_xml: bool = False,
    timeout: int = 15,
    retries: int = 2,
) -> bytes:
    if accept is None:
        if expect_xml:
            accept = "application/rss+xml,application/atom+xml,application/xml,text/xml;q=0.9,*/*;q=0.8"
        else:
            accept = "text/html,application/xhtml+xml,application/xml;q=0.9,application/rss+xml;q=0.8,*/*;q=0.7"
    accept_lang = "zh-CN,zh;q=0.9,en;q=0.7" if lang == "zh" else "en-US,en;q=0.9"
    headers = {
        "User-Agent": USER_AGENT,
        "Accept": accept,
        "Accept-Language": accept_lang,
        "Cache-Control": "no-cache",
    }
    if is_google:
        headers["Cookie"] = "CONSENT=YES+cb.20230531-04-p0.en+FX+999"

    last_exc: Exception | None = None
    for attempt in range(retries + 1):
        if attempt > 0:
            time.sleep(1.6 * attempt + random.uniform(0.15, 0.55))
        try:
            # 首轮走标准库 urllib；重试轮次优先切换 curl（绕过部分 WAF / LiteSpeed 415 / Cloudflare TLS 指纹拦截）
            if attempt > 0 and shutil.which("curl"):
                data = _curl_fetch_bytes(url, headers, timeout=timeout)
            else:
                ctx = ssl.create_default_context()
                req = urllib.request.Request(url, headers=headers)
                with urllib.request.urlopen(req, timeout=timeout, context=ctx) as resp:
                    data = resp.read()
            if expect_xml:
                _parse_feed_xml_root(data)
            return data
        except Exception as exc:
            last_exc = exc
            # 若首轮即遭遇 403/406/415/429 或 HTTP 200 HTML 防火墙质询页，立即尝试一次 curl 无需等到下轮长睡眠
            if attempt == 0 and shutil.which("curl") and (
                (isinstance(exc, urllib.error.HTTPError) and exc.code in (403, 406, 415, 429))
                or (expect_xml and isinstance(exc, ET.ParseError))
            ):
                try:
                    data = _curl_fetch_bytes(url, headers, timeout=timeout)
                    if expect_xml:
                        _parse_feed_xml_root(data)
                    return data
                except Exception as curl_exc:
                    last_exc = curl_exc
    assert last_exc is not None
    raise last_exc


def _unwrap_bing_link(link: str) -> str:
    if "bing.com/news/apiclick.aspx" not in link:
        return link
    try:
        qs = urllib.parse.parse_qs(urllib.parse.urlparse(link).query)
        real = (qs.get("url") or [""])[0].strip()
        if real.startswith(("http://", "https://")):
            return real
    except Exception:
        pass
    return link


def _filter_and_pack_item(
    *,
    feed: dict[str, Any],
    mode: str,
    title_raw: str,
    desc_raw: str,
    link_raw: str,
    pub_raw: str,
    src_name_raw: str,
    src_home: str,
    cutoff_utc: dt.datetime,
    now_utc: dt.datetime,
    used_bing_fallback: bool = False,
    used_google_fallback: bool = False,
) -> dict[str, Any] | None:
    title = strip_html(title_raw)
    link = _unwrap_bing_link(link_raw.strip())
    src_name = src_name_raw.strip() or feed["name"]
    if (mode.startswith("google_rss") and not used_bing_fallback) or used_google_fallback:
        title, src_name = clean_google_news_title(title, src_name)
    elif used_bing_fallback and (not src_name or "Wire" in src_name or "Aggregator" in src_name):
        title, src_name = clean_google_news_title(title, src_name)

    if not title or not link or not is_safe_http_url(link):
        return None

    src_lower = src_name.lower()
    if any(_phrase_in_lower(bad, src_lower) for bad in BLOCKED_SOURCE_NAMES):
        return None
    if NOISE_TITLE_PATTERNS.search(title):
        return None

    pub_dt = parse_pub_date(pub_raw)
    if pub_dt is None:
        return None
    if pub_dt > now_utc + dt.timedelta(hours=2) or pub_dt < cutoff_utc:
        return None

    desc = strip_html(desc_raw)
    if (mode.startswith("google_rss") and not used_bing_fallback) or used_google_fallback:
        desc = ""
    elif len(desc) > 520:
        desc = desc[:520].rsplit(" ", 1)[0] + "..."

    combined_text = f"{title} {desc}".strip()
    match_target = combined_text if used_bing_fallback else title

    if PURE_NON_AIR_NOISE.search(combined_text):
        return None
    if mode == "filtered":
        if not AIR_CARGO_MUST_MATCH.search(combined_text):
            return None
    elif mode == "customs_filtered":
        if not (AIR_CARGO_MUST_MATCH.search(combined_text) or CUSTOMS_COMPLIANCE_MUST_MATCH.search(combined_text)):
            return None
    elif mode == "google_rss_zh":
        if not ZH_AIR_CARGO_MUST_MATCH.search(match_target):
            return None
    elif mode == "google_rss_ops":
        if not OPS_ALERT_MUST_MATCH.search(match_target):
            return None
    elif mode == "google_rss_customs_ops":
        if not (
            AIR_CARGO_MUST_MATCH.search(match_target)
            or OPS_ALERT_MUST_MATCH.search(match_target)
            or CUSTOMS_COMPLIANCE_MUST_MATCH.search(match_target)
        ):
            return None
    elif mode == "google_rss":
        if not AIR_CARGO_MUST_MATCH.search(match_target) and feed["id"] != "gn_aeroroutes_cargo":
            return None

    is_direct_url = ("news.google.com" not in link) and ("bing.com/news/apiclick.aspx" not in link)
    return {
        "feedId": feed["id"],
        "sourceName": src_name,
        "sourceHome": src_home,
        "tier": feed.get("tier", 3),
        "lang": feed.get("lang", "en"),
        "defaultRegion": feed.get("defaultRegion", "全球"),
        "title": title,
        "description": desc,
        "url": link,
        "isDirectUrl": is_direct_url,
        "isSocial": False,
        "publishedUtc": pub_dt.strftime("%Y-%m-%dT%H:%M:%SZ"),
        "publishedDate": pub_dt.astimezone(BEIJING_TZ).strftime("%Y-%m-%d"),
        "publishedBjt": pub_dt.astimezone(BEIJING_TZ).strftime("%Y-%m-%d %H:%M"),
        "pubTs": int(pub_dt.timestamp()),
    }


def _fetch_wp_json_fallback(feed: dict[str, Any], cutoff_utc: dt.datetime, now_utc: dt.datetime) -> list[dict[str, Any]] | None:
    url = feed["url"].rstrip("/")
    if not url.endswith("/feed"):
        return None
    wp_api_url = url[: -len("/feed")] + "/wp-json/wp/v2/posts?per_page=15"
    raw = _http_fetch_with_retry(
        wp_api_url,
        lang=feed.get("lang", "en"),
        accept="application/json,text/plain,*/*",
        timeout=15,
        retries=1,
    )
    posts = json.loads(raw.decode("utf-8", errors="replace"))
    if not isinstance(posts, list):
        return None
    mode = feed.get("mode", "dedicated")
    out: list[dict[str, Any]] = []
    for p in posts:
        if not isinstance(p, dict):
            continue
        t_obj = p.get("title")
        e_obj = p.get("excerpt")
        title_raw = t_obj.get("rendered", "") if isinstance(t_obj, dict) else str(t_obj or "")
        desc_raw = e_obj.get("rendered", "") if isinstance(e_obj, dict) else str(e_obj or "")
        pub_raw = (p.get("date_gmt") or p.get("date") or "").strip()
        if pub_raw and not pub_raw.endswith("Z") and "+" not in pub_raw[10:]:
            pub_raw += "Z"
        packed = _filter_and_pack_item(
            feed=feed,
            mode=mode,
            title_raw=title_raw,
            desc_raw=desc_raw,
            link_raw=str(p.get("link") or ""),
            pub_raw=pub_raw,
            src_name_raw=feed["name"],
            src_home="",
            cutoff_utc=cutoff_utc,
            now_utc=now_utc,
        )
        if packed:
            out.append(packed)
    return out


def fetch_single_feed(feed: dict[str, Any], cutoff_utc: dt.datetime, now_utc: dt.datetime) -> list[dict[str, Any]]:
    url = feed["url"]
    mode = feed.get("mode", "dedicated")
    lang = feed.get("lang", "en")
    feed_id = feed["id"]
    used_bing_fallback = False
    used_google_fallback = False
    root: ET.Element | None = None
    primary_err: Exception | None = None

    try:
        if mode.startswith("google_rss"):
            with GOOGLE_RSS_LOCK:
                time.sleep(0.95 + random.uniform(0.15, 0.5))
                xml_bytes = _http_fetch_with_retry(
                    url, lang=lang, is_google=True, expect_xml=True, timeout=15, retries=2
                )
        else:
            xml_bytes = _http_fetch_with_retry(
                url, lang=lang, is_google=False, expect_xml=True, timeout=15, retries=1
            )
        root = _parse_feed_xml_root(xml_bytes)
    except Exception as exc:
        primary_err = exc

    # 兜底通道 A：WordPress 站点（如 CargoForwarder Global 在云端偶发 415/403 或返回 HTML 质询页）自动切换 /wp-json/wp/v2/posts
    if root is None and not mode.startswith("google_rss") and url.rstrip("/").endswith("/feed"):
        try:
            wp_items = _fetch_wp_json_fallback(feed, cutoff_utc, now_utc)
            if wp_items is not None:
                print(f"[INFO] Feed recovered via WP REST API fallback ({feed['name']}): {len(wp_items)} items")
                return wp_items
        except Exception:
            pass

    # 兜底通道 B：Google News RSS 云端 503 限流或直连源 Cloudflare 403 / HTML 拦截页时，自动切换已验证的 Bing News RSS
    if root is None and feed_id in BING_FALLBACK_QUERIES:
        q_str, extra_params = BING_FALLBACK_QUERIES[feed_id]
        params = {"q": q_str, "format": "rss", **extra_params}
        bing_url = "https://www.bing.com/news/search?" + urllib.parse.urlencode(params)
        try:
            with BING_RSS_LOCK:
                time.sleep(0.6 + random.uniform(0.1, 0.35))
                candidate_bytes = _http_fetch_with_retry(
                    bing_url, lang=lang, is_google=False, expect_xml=True, timeout=15, retries=1
                )
            root = _parse_feed_xml_root(candidate_bytes)
            used_bing_fallback = True
            print(f"[INFO] Feed recovered via Bing News RSS fallback ({feed['name']})")
        except Exception:
            pass

    # 兜底通道 C：直连源若官网、WP REST 与 Bing RSS 均不可用，切换 Google News RSS 域名定向检索兜底
    if root is None and not mode.startswith("google_rss") and feed_id in DIRECT_GOOGLE_RSS_FALLBACKS:
        gn_q = DIRECT_GOOGLE_RSS_FALLBACKS[feed_id]
        gn_url = "https://news.google.com/rss/search?" + urllib.parse.urlencode(
            {"q": gn_q, "hl": "en-US", "gl": "US", "ceid": "US:en"}
        )
        try:
            with GOOGLE_RSS_LOCK:
                time.sleep(0.95 + random.uniform(0.15, 0.5))
                candidate_bytes = _http_fetch_with_retry(
                    gn_url, lang=lang, is_google=True, expect_xml=True, timeout=15, retries=1
                )
            root = _parse_feed_xml_root(candidate_bytes)
            used_google_fallback = True
            print(f"[INFO] Feed recovered via Google News RSS fallback ({feed['name']})")
        except Exception:
            pass

    if root is None:
        assert primary_err is not None
        raise primary_err

    items_out: list[dict[str, Any]] = []

    rss_items = root.findall(".//item")
    is_atom = False
    if not rss_items:
        rss_items = root.findall(".//{http://www.w3.org/2005/Atom}entry")
        is_atom = True

    for node in rss_items:
        if is_atom:
            title = (node.findtext("{http://www.w3.org/2005/Atom}title") or "").strip()
            link_el = node.find("{http://www.w3.org/2005/Atom}link")
            link = (link_el.attrib.get("href", "") if link_el is not None else "").strip()
            pub_raw = (
                node.findtext("{http://www.w3.org/2005/Atom}published")
                or node.findtext("{http://www.w3.org/2005/Atom}updated")
                or ""
            ).strip()
            desc_raw = (
                node.findtext("{http://www.w3.org/2005/Atom}summary")
                or node.findtext("{http://www.w3.org/2005/Atom}content")
                or ""
            )
            src_name = feed["name"]
            src_home = ""
        else:
            title = (node.findtext("title") or "").strip()
            link = (node.findtext("link") or "").strip()
            pub_raw = (node.findtext("pubDate") or node.findtext("{http://purl.org/dc/elements/1.1/}date") or "").strip()
            desc_raw = (
                node.findtext("description")
                or node.findtext("{http://purl.org/rss/1.0/modules/content/}encoded")
                or ""
            )
            src_el = node.find("source")
            if src_el is None:
                for child in node:
                    if child.tag.endswith("}Source") or child.tag == "Source":
                        src_el = child
                        break
            if src_el is not None and (src_el.text or "").strip():
                src_name = (src_el.text or "").strip()
                src_home = (src_el.attrib.get("url") or "").strip()
            else:
                src_name = feed["name"]
                src_home = ""

        packed = _filter_and_pack_item(
            feed=feed,
            mode=mode,
            title_raw=title,
            desc_raw=desc_raw,
            link_raw=link,
            pub_raw=pub_raw,
            src_name_raw=src_name,
            src_home=src_home,
            cutoff_utc=cutoff_utc,
            now_utc=now_utc,
            used_bing_fallback=used_bing_fallback,
            used_google_fallback=used_google_fallback,
        )
        if packed:
            items_out.append(packed)

    return items_out


def clean_tweet_text(raw_text: str) -> str:
    txt = strip_html(raw_text)
    txt = re.sub(r"https?://t\.co/[A-Za-z0-9]+", "", txt)
    txt = re.sub(r"\s+", " ", txt).strip()
    return txt


def fetch_x_whitelist_leads(
    x_cfg: dict[str, Any],
    cutoff_utc: dt.datetime,
    now_utc: dt.datetime,
) -> tuple[list[dict[str, Any]], dict[str, Any]]:
    """拉取 X（Twitter）白名单官方账号突发快讯，仅作线索/预警补充。
    优先走云端官方 X API v2 (X_BEARER_TOKEN)；若未配置或 402 额度耗尽，在本机环境自动回退至 twitter-cli。
    """
    if not x_cfg or not x_cfg.get("enabled"):
        return [], {"id": "x_whitelist", "name": "X Whitelist Leads", "ok": True, "count": 0, "mode": "disabled"}

    groups = x_cfg.get("groups") or []
    x_bearer = os.environ.get("X_BEARER_TOKEN", "").strip()
    local_cli = Path("/Users/fengruizhi/.local/bin/twitter")
    in_github_actions = os.environ.get("GITHUB_ACTIONS", "").lower() == "true"

    raw_tweets: list[dict[str, Any]] = []
    used_mode = "none"

    # 通道 1：官方 X API v2 (/2/tweets/search/recent)
    if x_bearer:
        api_ok = True
        ctx = ssl.create_default_context()
        start_iso = max(cutoff_utc, now_utc - dt.timedelta(days=6, hours=22)).strftime("%Y-%m-%dT%H:%M:%SZ")
        for grp in groups:
            handles = [h.strip().lstrip("@") for h in grp.get("handles", []) if h.strip()]
            if not handles:
                continue
            from_clause = " OR ".join(f"from:{h}" for h in handles)
            q_str = f"({from_clause}) -is:retweet -is:reply"
            params = urllib.parse.urlencode({
                "query": q_str,
                "start_time": start_iso,
                "max_results": "25",
                "tweet.fields": "created_at,lang",
                "expansions": "author_id",
                "user.fields": "username,name",
            })
            api_url = f"https://api.x.com/2/tweets/search/recent?{params}"
            req = urllib.request.Request(
                api_url,
                headers={"Authorization": f"Bearer {x_bearer}", "User-Agent": "AirCargoDailyRadar/1.1"},
            )
            try:
                with urllib.request.urlopen(req, timeout=15, context=ctx) as resp:
                    payload = json.loads(resp.read().decode("utf-8"))
                users_map = {
                    u["id"]: u.get("username", "x_user")
                    for u in payload.get("includes", {}).get("users", [])
                    if isinstance(u, dict) and u.get("id")
                }
                for tw in payload.get("data", []) or []:
                    handle = users_map.get(tw.get("author_id"), "i")
                    raw_tweets.append({
                        "id": str(tw.get("id") or ""),
                        "handle": handle,
                        "text": tw.get("text") or "",
                        "createdRaw": tw.get("created_at") or "",
                        "group": grp,
                    })
                used_mode = "x_official_api_v2"
            except urllib.error.HTTPError as exc:
                print(f"[WARN] X Official API HTTP {exc.code} on group {grp.get('id')} (preserving {len(raw_tweets)} tweets already fetched).", file=sys.stderr)
                api_ok = False
                break
            except Exception as exc:
                print(f"[WARN] X Official API error on group {grp.get('id')}: {type(exc).__name__} (preserving {len(raw_tweets)} tweets already fetched).", file=sys.stderr)
                api_ok = False
                break
        if not api_ok and raw_tweets:
            used_mode = "x_official_api_v2_partial"

    # 通道 2：本机已认证 twitter-cli 补采（仅本地运行且官方 API 未激活时）
    if not raw_tweets and not in_github_actions and local_cli.exists():
        since_date = cutoff_utc.strftime("%Y-%m-%d")
        for grp in groups:
            handles = [h.strip().lstrip("@") for h in grp.get("handles", []) if h.strip()]
            if not handles:
                continue
            from_clause = " OR ".join(f"from:{h}" for h in handles)
            cmd = [
                str(local_cli), "search", f"({from_clause})",
                "-t", "latest",
                "--since", since_date,
                "--exclude", "retweets",
                "--exclude", "replies",
                "-n", "18",
                "--json",
            ]
            try:
                proc = subprocess.run(cmd, capture_output=True, text=True, timeout=22)
                if proc.returncode != 0 or not proc.stdout.strip():
                    continue
                parsed = json.loads(proc.stdout)
                tw_list = parsed.get("data", parsed) if isinstance(parsed, dict) else parsed
                if not isinstance(tw_list, list):
                    continue
                for tw in tw_list:
                    author = tw.get("author") or tw.get("user") or {}
                    handle = author.get("screenName") or author.get("username") or "i"
                    raw_tweets.append({
                        "id": str(tw.get("id") or ""),
                        "handle": handle,
                        "text": tw.get("text") or tw.get("full_text") or "",
                        "createdRaw": tw.get("createdAtISO") or tw.get("createdAt") or "",
                        "group": grp,
                    })
                used_mode = "local_twitter_cli"
            except Exception as exc:
                print(f"[WARN] local twitter-cli group {grp.get('id')} error: {type(exc).__name__}", file=sys.stderr)

    leads_out: list[dict[str, Any]] = []
    seen_tids: set[str] = set()
    for tw in raw_tweets:
        tid = tw["id"]
        if not tid or tid in seen_tids:
            continue
        seen_tids.add(tid)

        clean_txt = clean_tweet_text(tw["text"])
        if len(clean_txt) < 42:
            continue
        if X_PROMO_NOISE.search(clean_txt) or NOISE_TITLE_PATTERNS.search(clean_txt) or PURE_NON_AIR_NOISE.search(clean_txt):
            continue

        grp = tw["group"]
        if grp.get("mustMatchCargoOrOps", True):
            if not (
                AIR_CARGO_MUST_MATCH.search(clean_txt)
                or X_OPS_DISRUPTION_MATCH.search(clean_txt)
                or CUSTOMS_COMPLIANCE_MUST_MATCH.search(clean_txt)
            ):
                continue

        pub_dt = parse_pub_date(tw["createdRaw"])
        if pub_dt is None:
            # 兼容 Twitter Ruby/JS 格式: 'Thu Dec 17 09:24:22 +0000 2026'
            try:
                pub_dt = dt.datetime.strptime(tw["createdRaw"], "%a %b %d %H:%M:%S %z %Y").astimezone(dt.timezone.utc)
            except Exception:
                continue
        if pub_dt > now_utc + dt.timedelta(hours=2) or pub_dt < cutoff_utc:
            continue

        handle = tw["handle"]
        # 截取前 130 字符作为标题线索，全文作为 rawDescription
        short_title = clean_txt if len(clean_txt) <= 125 else (clean_txt[:122].rsplit(" ", 1)[0] + "...")
        leads_out.append({
            "feedId": grp.get("id", "x_whitelist"),
            "sourceName": f"X @{handle}",
            "sourceHome": f"https://x.com/{handle}",
            "tier": 5,
            "lang": "zh" if has_cjk(clean_txt) else "en",
            "defaultRegion": grp.get("defaultRegion", "全球"),
            "title": short_title,
            "description": clean_txt,
            "url": f"https://x.com/{handle}/status/{tid}",
            "isDirectUrl": True,
            "isSocial": True,
            "publishedUtc": pub_dt.strftime("%Y-%m-%dT%H:%M:%SZ"),
            "publishedDate": pub_dt.astimezone(BEIJING_TZ).strftime("%Y-%m-%d"),
            "publishedBjt": pub_dt.astimezone(BEIJING_TZ).strftime("%Y-%m-%d %H:%M"),
            "pubTs": int(pub_dt.timestamp()),
        })

    stat = {
        "id": "x_whitelist",
        "name": f"X Whitelist ({used_mode})",
        "ok": True,
        "count": len(leads_out),
        "mode": used_mode,
    }
    return leads_out, stat


def extract_airports(text: str) -> list[str]:
    found: list[str] = []
    lower = text.lower()
    for phrase, code in CITY_AIRPORT_NAME_TO_IATA.items():
        if _phrase_in_lower(phrase, lower) and code not in found:
            found.append(code)

    # 匹配明确全大写 3 字码（排除常见英文大写词及 CTU Code 集装单元规范误判）
    for m in re.finditer(r"(?<![A-Za-z])([A-Z]{3})(?![A-Za-z])", text):
        code = m.group(1)
        if code in AMBIGUOUS_3LETTER_STOPWORDS:
            continue
        if code == "CTU" and re.search(r"\bCTU\s+Code\b|Cargo\s+Transport\s+Unit", text, re.I):
            continue
        if code in KNOWN_AIRPORTS and code not in found:
            found.append(code)
    return found[:6]


DHL_FORWARDER_RE = re.compile(
    r"(\bdhl\s+global\s+forwarding\b|\bdhl\s+gf\b|\bdhl\s+supply\s+chain\b|\bdhl\s+ecommerce\b|dhl\s*全球货运|敦豪全球货运)",
    re.IGNORECASE,
)
EAT_LEIPZIG_RE = re.compile(r"(\beat\s+leipzig\b|\beuropean\s+air\s+transport\b|\bsubsidiary\s+eat\b)", re.IGNORECASE)
DHL_OWN_AIRLINE_RE = re.compile(r"(\bdhl\s+air\b|\bdhl\s+air\s+uk\b|\bd0\b)", re.IGNORECASE)


def extract_carriers(title: str, description: str = "") -> list[dict[str, str]]:
    combined = f"{title} {description}".strip()
    is_dhl_fwd = bool(DHL_FORWARDER_RE.search(combined)) and not bool(DHL_OWN_AIRLINE_RE.search(combined))
    is_eat_only = bool(EAT_LEIPZIG_RE.search(combined)) and not bool(DHL_OWN_AIRLINE_RE.search(combined))

    def _scan(segment: str) -> dict[str, str]:
        lower = segment.lower()
        found: dict[str, str] = {}
        if is_eat_only and (_phrase_in_lower("eat", lower) or _phrase_in_lower("dhl", lower)):
            found["QY"] = ""
        for phrase, (code, page) in CARRIER_NAME_TO_CODE.items():
            if code == "D0" and (is_dhl_fwd or is_eat_only):
                continue
            if _phrase_in_lower(phrase, lower) and code not in found:
                found[code] = page
        return found

    # 优先从标题提取新闻主角航司；仅当标题未命中任何航司时才扫描摘要（避免正文背景对比误挂竞品航司）
    found_map = _scan(title)
    if not found_map and description:
        found_map = _scan(description)
    return [{"code": k, "page": v} for k, v in list(found_map.items())[:4]]


def extract_ghas(text: str) -> list[str]:
    found: list[str] = []
    lower = text.lower()
    for phrase, tag in GHA_ENTITIES:
        if _phrase_in_lower(phrase, lower) and tag not in found:
            found.append(tag)
    return found[:4]


STOP_TOKENS = {
    "the", "and", "for", "with", "from", "into", "over", "after", "amid", "new",
    "air", "cargo", "freight", "airline", "airlines", "airport", "airports",
    "flights", "flight", "aviation", "logistics", "global", "international",
    "launches", "adds", "expands", "signs", "names", "appoints", "reports",
    "announces", "opens", "first", "more", "its", "via", "will", "year", "2026", "2027",
    "volume", "volumes", "tonnes", "growth", "rises", "rise", "falls", "fall",
    "january", "february", "march", "april", "may", "june", "july", "august",
    "september", "october", "november", "december",
}


def normalize_token(tok: str) -> str:
    t = tok.lower()
    t = t.replace("liège", "liege")
    if t in ("freighters", "777fs", "747fs", "767fs"):
        t = t[:-1]
    if re.fullmatch(r"b?777(?:-[0-9a-z]+)?f?", t):
        t = "777f"
    if re.fullmatch(r"b?747(?:-[0-9a-z]+)?f?", t):
        t = "747f"
    if t == "nca":
        t = "nippon"
    if t in ("heathrow", "uk"):
        t = "london"
    if t == "belgium":
        t = "liege"
    return t


def tokenize_for_cluster(title: str) -> set[str]:
    # 英文词元 + 中文双字词元
    clean_t = title.replace("Liège", "Liege").replace("liège", "liege")
    en_tokens = {
        normalize_token(w)
        for w in re.findall(r"[A-Za-z0-9-]{2,}", clean_t)
        if w.lower() not in STOP_TOKENS and normalize_token(w) not in STOP_TOKENS
    }
    zh_chars = re.sub(r"[^\u4e00-\u9fff]", "", clean_t)
    zh_bigrams = {zh_chars[i : i + 2] for i in range(max(0, len(zh_chars) - 1))}
    return en_tokens | zh_bigrams


def similarity_score(a: dict[str, Any], b: dict[str, Any]) -> float:
    # 超过 72 小时的报道不强行合并
    if abs(a["pubTs"] - b["pubTs"]) > 72 * 3600:
        return 0.0
    if a["url"] == b["url"]:
        return 1.0
    # 硬互斥锁：若双方均识别出明确机场或明确航司，但交集为空，绝不合并（防 FRA 与 BRU 同月吞吐量月报串台）
    if a["_airports"] and b["_airports"] and not (set(a["_airports"]) & set(b["_airports"])):
        return 0.0
    if a["_carrierCodes"] and b["_carrierCodes"] and not (a["_carrierCodes"] & b["_carrierCodes"]):
        return 0.0
    ta = a["_tokens"]
    tb = b["_tokens"]
    if not ta or not tb:
        return 0.0
    inter = len(ta & tb)
    union = len(ta | tb)
    jaccard = inter / union if union else 0.0
    overlap = inter / min(len(ta), len(tb))
    same_carrier = bool(a["_carrierCodes"] & b["_carrierCodes"])
    same_airport = bool(set(a["_airports"]) & set(b["_airports"]))
    bonus = 0.0
    if same_carrier and same_airport and inter >= 1:
        bonus = 0.28
    elif same_carrier and inter >= 2:
        bonus = 0.22
    elif same_airport and len(set(a["_airports"]) & set(b["_airports"])) >= 2:
        bonus = 0.26
    return max(jaccard, overlap * 0.80) + bonus


def cluster_articles(raw_items: list[dict[str, Any]]) -> list[dict[str, Any]]:
    # 排序优先级：直达原生 RSS > 高 Tier > 含丰富摘要 > 最新时间
    for it in raw_items:
        full_text = f"{it['title']} {it['description']}"
        it["_tokens"] = tokenize_for_cluster(it["title"])
        it["_airports"] = extract_airports(full_text)
        it["_carriers"] = extract_carriers(it["title"], it["description"])
        it["_carrierCodes"] = {c["code"] for c in it["_carriers"]}
        it["_ghas"] = extract_ghas(full_text)

    sorted_items = sorted(
        raw_items,
        key=lambda x: (
            0 if x.get("isSocial") else 1,
            1 if x["isDirectUrl"] else 0,
            1 if x["description"] else 0,
            -x["tier"],
            x["pubTs"],
        ),
        reverse=True,
    )

    clusters: list[dict[str, Any]] = []
    for item in sorted_items:
        matched_cluster = None
        best_sim = 0.0
        for cl in clusters:
            sim = similarity_score(item, cl["lead"])
            if sim >= 0.46 and sim > best_sim:
                best_sim = sim
                matched_cluster = cl

        if matched_cluster is None:
            clusters.append({
                "lead": item,
                "members": [item],
            })
        else:
            matched_cluster["members"].append(item)

    results: list[dict[str, Any]] = []
    used_event_ids: set[str] = set()
    for cl in clusters:
        lead = cl["lead"]
        members = cl["members"]
        # 聚合多方不重复媒体来源（优先直达 URL）
        seen_sources: set[str] = set()
        sources_list: list[dict[str, str]] = []
        members_sorted = sorted(
            members,
            key=lambda m: (0 if m.get("isSocial") else 1, 1 if m["isDirectUrl"] else 0, -m["tier"], m["pubTs"]),
            reverse=True,
        )
        for m in members_sorted:
            key = m["sourceName"].lower()
            if key in seen_sources:
                continue
            seen_sources.add(key)
            sources_list.append({
                "name": m["sourceName"],
                "url": m["url"],
                "date": m["publishedDate"],
                "direct": m["isDirectUrl"],
                "social": bool(m.get("isSocial")),
            })
            if len(sources_list) >= 5:
                break

        # 合并所有成员提取到的机场、航司、GHA 与最详尽描述
        all_airports: list[str] = []
        all_carriers: dict[str, str] = {}
        all_ghas: list[str] = []
        best_desc = lead["description"]
        latest_ts = max(m["pubTs"] for m in members)
        latest_member = max(members, key=lambda m: m["pubTs"])

        for m in members_sorted:
            if len(m["description"]) > len(best_desc):
                best_desc = m["description"]
            for ap in m["_airports"]:
                if ap not in all_airports:
                    all_airports.append(ap)
            for cr in m["_carriers"]:
                if cr["code"] not in all_carriers:
                    all_carriers[cr["code"]] = cr["page"]
            for g in m["_ghas"]:
                if g not in all_ghas:
                    all_ghas.append(g)

        # 生成稳定事件 ID（优先保持历史兼容的标题指纹；若同日不同主体撞同名标题则拼入机场/航司/URL 二次消歧）
        digest = hashlib.sha1(lead["title"].lower().encode("utf-8")).hexdigest()[:8]
        event_id = f"{lead['publishedDate']}-{digest}"
        if event_id in used_event_ids:
            disambig = (
                f"{lead['title'].lower()}|{'-'.join(sorted(all_airports))}|"
                f"{'-'.join(sorted(all_carriers.keys()))}|{normalize_source_url(lead['url'])}"
            )
            digest = hashlib.sha1(disambig.encode("utf-8")).hexdigest()[:8]
            event_id = f"{lead['publishedDate']}-{digest}"
            seq = 2
            while event_id in used_event_ids:
                digest = hashlib.sha1(f"{disambig}#{seq}".encode("utf-8")).hexdigest()[:8]
                event_id = f"{lead['publishedDate']}-{digest}"
                seq += 1
        used_event_ids.add(event_id)

        is_social_only = all(bool(m.get("isSocial")) for m in members)

        results.append({
            "id": event_id,
            "rawTitle": lead["title"],
            "rawDescription": best_desc,
            "lang": lead["lang"],
            "defaultRegion": lead["defaultRegion"],
            "publishedUtc": latest_member["publishedUtc"],
            "publishedDate": latest_member["publishedDate"],
            "publishedBjt": latest_member["publishedBjt"],
            "pubTs": latest_ts,
            "airports": all_airports[:6],
            "carriers": [{"code": k, "page": v} for k, v in list(all_carriers.items())[:4]],
            "ghas": all_ghas[:4],
            "sources": sources_list,
            "sourceCount": len(sources_list),
            "independentSourceCount": compute_independent_source_count(sources_list, f"{lead['title']} {best_desc}"),
            "isSocialOnly": is_social_only,
        })

    results.sort(key=lambda x: x["pubTs"], reverse=True)
    return results


def compute_independent_source_count(sources: list[dict[str, Any]], text_hint: str = "") -> int:
    """识别门户转载与同源电报（如财联社电报被新浪/腾讯同步转载），计算真实独立信源数。"""
    if not sources:
        return 0
    non_social = [s for s in sources if not s.get("social")]
    if not non_social:
        return 1

    has_cn_wire_marker = bool(re.search(r"(财联社\s*\d+\s*月\s*\d+\s*日电|新华社.+?电|央视新闻)", text_hint or ""))
    origins: set[str] = set()
    for s in non_social:
        nm = (s.get("name") or "").strip()
        low = nm.lower()
        url = (s.get("url") or "").strip().lower()
        # 国内财经电报与门户转载池合并计为 1 个独立通讯源
        if nm in CN_WIRE_PORTAL_POOL or any(p in low for p in ("财联社", "新浪", "腾讯", "东方财富", "同花顺")):
            origins.add("cn_wire_repost_pool")
            continue
        if has_cn_wire_marker and has_cjk(nm):
            origins.add("cn_wire_repost_pool")
            continue
        # 优先按真实直达主域名归一（防止同一媒体不同栏目名重复计数）
        host = ""
        if url and "news.google.com" not in url and "bing.com" not in url:
            try:
                host = urllib.parse.urlparse(url).netloc.lower()
                if host.startswith("www."):
                    host = host[4:]
            except Exception:
                host = ""
        norm_brand = re.sub(r"\s+(news|online|global|international|weekly|daily|media|press)$", "", low).strip()
        origins.add(host or norm_brand or low or "unknown")
    return max(1, len(origins))


def select_top_clusters(
    clusters: list[dict[str, Any]],
    max_clusters: int,
    now_ts: int,
    existing_cache: dict[str, dict[str, Any]] | None = None,
    recurate_dates: set[str] | None = None,
) -> list[dict[str, Any]]:
    """按行业重要性打分遴选待精编新事件簇（已命中历史缓存的老簇零成本直通，不挤占 max_clusters 新闻精编名额）。"""
    core_carrier_codes = {code for code, page in CARRIER_NAME_TO_CODE.values() if page}

    def _importance(cl: dict[str, Any]) -> tuple[float, int]:
        txt = f"{cl.get('rawTitle', '')} {cl.get('rawDescription', '')}"
        score = 0.0
        # 1. 突发罢工/空域封锁/暴雪除冰最高优先级
        if OPS_ALERT_MUST_MATCH.search(txt) or re.search(r"(罢工|空域关闭|禁飞|暴雪|除冰|大雪|台风|封航|停摆|停航)", txt):
            score += 52.0
        # 2. 涉及中国口岸或站内 28 家核心航司
        aps = set(cl.get("airports") or [])
        crs = {c["code"] if isinstance(c, dict) else str(c) for c in (cl.get("carriers") or [])}
        if (aps & CHINA_GATEWAY_CODES) or (crs & core_carrier_codes) or re.search(r"(中国|香港|鄂州|浦东|白云|深圳|天府|郑州)", txt):
            score += 28.0
        # 3. 涉及全货机/航线开航/货站核心运力动作
        if re.search(r"\b(freighter|777f|777-8f|747-8f|a350f|p2f|launches|new route|cargo terminal)\b|全货机|新开|首航|开通|货站", txt, re.I):
            score += 16.0
        # 4. 独立多源交叉印证加分
        indep = cl.get("independentSourceCount") or compute_independent_source_count(cl.get("sources") or [], txt)
        score += min(24.0, max(0, indep - 1) * 8.0)
        # 5. 96 小时内新鲜度线性分（0~24 分）
        age_hours = max(0.0, (now_ts - (cl.get("pubTs") or now_ts)) / 3600.0)
        score += max(0.0, 24.0 * (1.0 - min(age_hours, 96.0) / 96.0))
        return (score, cl.get("pubTs") or 0)

    if not existing_cache:
        if len(clusters) <= max_clusters:
            return sorted(clusters, key=lambda x: x["pubTs"], reverse=True)
        picked = sorted(clusters, key=_importance, reverse=True)[:max_clusters]
        picked.sort(key=lambda x: x["pubTs"], reverse=True)
        return picked

    cached_list = list(existing_cache.values())
    cached_passthrough: list[dict[str, Any]] = []
    needs_llm: list[dict[str, Any]] = []
    for cl in clusters:
        force_rec = bool(recurate_dates and (cl.get("publishedDate") or "") in recurate_dates)
        if force_rec:
            needs_llm.append(cl)
            continue
        cl_probe = {
            "title": cl["rawTitle"],
            "rawTitle": cl["rawTitle"],
            "pubTs": cl["pubTs"],
            "airports": cl["airports"],
            "carriers": cl["carriers"],
            "sources": cl["sources"],
        }
        matched_old = None
        cid = cl["id"]
        if cid in existing_cache and items_are_same_event(cl_probe, existing_cache[cid]):
            matched_old = existing_cache[cid]
        else:
            for old_it in cached_list:
                if items_are_same_event(cl_probe, old_it):
                    matched_old = old_it
                    break
        is_social_only = all(bool(s.get("social")) for s in (cl.get("sources") or []))
        if matched_old is not None and not (
            (matched_old.get("isSocialLead") or matched_old.get("statusTag") == "社媒线索/待核") and not is_social_only
        ):
            cached_passthrough.append(cl)
        else:
            needs_llm.append(cl)

    picked_fresh = sorted(needs_llm, key=_importance, reverse=True)[:max_clusters]
    combined = cached_passthrough + picked_fresh
    combined.sort(key=lambda x: x["pubTs"], reverse=True)
    return combined


def _decode_google_news_url(gn_url: str) -> str:
    """纯标准库解包 Google News 加密跳转链接 (AU_yqL...)，还原媒体原始直达 URL。"""
    if "news.google.com" not in (gn_url or ""):
        return ""
    m = re.search(r"/articles/([A-Za-z0-9_-]+)", gn_url)
    if not m:
        return ""
    art_id = m.group(1)
    ctx = ssl.create_default_context()
    try:
        page_req = urllib.request.Request(
            f"https://news.google.com/rss/articles/{art_id}?oc=5",
            headers={
                "User-Agent": USER_AGENT,
                "Cookie": "CONSENT=YES+cb.20230531-04-p0.en+FX+999",
            },
        )
        with urllib.request.urlopen(page_req, timeout=12, context=ctx) as resp:
            page_html = resp.read().decode("utf-8", errors="replace")
        sg_m = re.search(r'data-n-a-sg="([^"]+)"', page_html)
        ts_m = re.search(r'data-n-a-ts="([^"]+)"', page_html)
        if not sg_m or not ts_m:
            return ""
        inner = (
            f'["garturlreq",[["X","X",["X","X"],null,null,1,1,"US:en",null,1,null,null,null,null,null,0,1],'
            f'"X","X",1,[1,1,1],1,1,null,0,0,null,0],"{art_id}",{ts_m.group(1)},"{sg_m.group(1)}"]'
        )
        f_req = json.dumps([[["Fbv4je", inner, None, "generic"]]])
        post_req = urllib.request.Request(
            "https://news.google.com/_/DotsSplashUi/data/batchexecute",
            data=urllib.parse.urlencode({"f.req": f_req}).encode("utf-8"),
            headers={
                "User-Agent": USER_AGENT,
                "Content-Type": "application/x-www-form-urlencoded;charset=UTF-8",
                "Referer": "https://news.google.com/",
                "Cookie": "CONSENT=YES+cb.20230531-04-p0.en+FX+999",
            },
            method="POST",
        )
        with urllib.request.urlopen(post_req, timeout=12, context=ctx) as resp:
            resp_txt = resp.read().decode("utf-8", errors="replace")
        um = re.search(r'\\"garturlres\\",\\"(https?://[^\\"]+)\\"', resp_txt)
        if um and "news.google.com" not in um.group(1):
            return um.group(1)
    except Exception:
        return ""
    return ""


def _extract_jsonld_article_body(raw_html: str) -> str:
    for m in re.finditer(r'(?is)<script[^>]+type=["\']application/ld\+json["\'][^>]*>(.*?)</script>', raw_html):
        block = m.group(1).strip()
        if "articleBody" not in block:
            continue
        try:
            parsed = json.loads(block)
        except Exception:
            continue
        candidates = parsed if isinstance(parsed, list) else ([parsed] + (parsed.get("@graph", []) if isinstance(parsed, dict) and isinstance(parsed.get("@graph"), list) else []))
        for node in candidates:
            if isinstance(node, dict) and isinstance(node.get("articleBody"), str):
                txt = strip_html(node["articleBody"])
                if len(txt) >= 90:
                    return txt
    return ""


def _extract_article_excerpt(url: str, max_chars: int = 1600) -> str:
    """定向拉取单篇新闻原文首段/核心正文（优先 JSON-LD articleBody，其次 og:description + <article>/<p>）。"""
    if not url or "news.google.com" in url:
        return ""
    raw_html = ""
    headers = {
        "User-Agent": USER_AGENT,
        "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
        "Accept-Language": "en-US,en;q=0.9,zh-CN;q=0.8",
    }
    try:
        ctx = ssl.create_default_context()
        req = urllib.request.Request(url, headers=headers)
        with urllib.request.urlopen(req, timeout=10, context=ctx) as resp:
            ctype = (resp.headers.get("Content-Type") or "").lower()
            if "pdf" in ctype or "image" in ctype:
                return ""
            raw_html = resp.read(450_000).decode("utf-8", errors="replace")
    except Exception:
        curl_bin = shutil.which("curl")
        if curl_bin:
            try:
                proc = subprocess.run(
                    [curl_bin, "-sSL", "--compressed", "--max-time", "11", "-A", USER_AGENT, url],
                    capture_output=True,
                    timeout=14,
                )
                if proc.returncode == 0 and proc.stdout:
                    raw_html = proc.stdout[:450_000].decode("utf-8", errors="replace")
            except Exception:
                raw_html = ""
    if not raw_html:
        return ""

    # 1. 优先提取结构化 JSON-LD articleBody
    ld_body = _extract_jsonld_article_body(raw_html)
    if ld_body:
        return (ld_body[:max_chars].rsplit(" ", 1)[0] + "...") if len(ld_body) > max_chars else ld_body

    # 2. 提取 meta description + 正文前段 <p>
    meta_desc = ""
    for pat in (
        r'(?i)<meta[^>]+property=["\']og:description["\'][^>]+content=["\']([^"\']{25,})["\']',
        r'(?i)<meta[^>]+content=["\']([^"\']{25,})["\'][^>]+property=["\']og:description["\']',
        r'(?i)<meta[^>]+name=["\']description["\'][^>]+content=["\']([^"\']{25,})["\']',
        r'(?i)<meta[^>]+content=["\']([^"\']{25,})["\'][^>]+name=["\']description["\']',
    ):
        mm = re.search(pat, raw_html)
        if mm:
            meta_desc = strip_html(mm.group(1))
            break

    cleaned = re.sub(r"(?is)<(script|style|noscript|svg|nav|footer|header|aside|form)\b[^>]*>.*?</\1>", " ", raw_html)
    art_m = re.search(r"(?is)<article\b[^>]*>(.*?)</article>", cleaned)
    scope = art_m.group(1) if (art_m and len(art_m.group(1)) > 350) else cleaned

    paras: list[str] = []
    for pm in re.finditer(r"(?is)<p\b[^>]*>(.*?)</p>", scope):
        ptxt = strip_html(pm.group(1))
        if len(ptxt) < 42:
            continue
        if re.search(
            r"(?i)(cookie|privacy policy|all rights reserved|subscribe to our|sign up for|copyright ©|terms of use|advertisement|read more:|errors\.edgesuite\.net|reference #[0-9a-f.]+)",
            ptxt,
        ):
            continue
        if ptxt not in paras:
            paras.append(ptxt)
        if sum(len(x) for x in paras) >= max_chars:
            break

    pieces: list[str] = []
    if meta_desc and (not paras or meta_desc[:36] not in paras[0]):
        pieces.append(meta_desc)
    pieces.extend(paras)
    combined = " ".join(pieces).strip()
    if len(combined) > max_chars:
        combined = combined[:max_chars].rsplit(" ", 1)[0] + "..."
    return combined


def hydrate_missing_article_context(clusters_to_translate: list[dict[str, Any]], max_fetch: int = 10) -> int:
    """仅针对本轮新增待精编且缺少正文摘要（< 160 字符）的条目，并发解包主链接并定向补抓原文前段。"""
    targets: list[dict[str, Any]] = []
    for cl in clusters_to_translate:
        if cl.get("isSocialOnly"):
            continue
        cur_desc = (cl.get("rawDescription") or "").strip()
        if len(cur_desc) >= 160:
            continue
        targets.append(cl)
        if len(targets) >= max_fetch:
            break

    if not targets:
        return 0

    def _hydrate_one(cl: dict[str, Any]) -> bool:
        cur_desc = (cl.get("rawDescription") or "").strip()
        sources = cl.get("sources") or []
        target_url = ""
        for s in sources:
            if s.get("direct") and not s.get("social") and s.get("url"):
                target_url = s["url"]
                break
        if not target_url:
            for s in sources[:2]:
                u = s.get("url") or ""
                if "news.google.com" in u:
                    real_u = _decode_google_news_url(u)
                    if real_u:
                        s["url"] = real_u
                        s["direct"] = True
                        target_url = real_u
                        break
        if not target_url:
            return False
        excerpt = _extract_article_excerpt(target_url, max_chars=1600)
        if len(excerpt) > len(cur_desc) and len(excerpt) >= 70:
            cl["rawDescription"] = excerpt
            full_text = f"{cl['rawTitle']} {excerpt}"
            for ap in extract_airports(full_text):
                if ap not in cl["airports"] and len(cl["airports"]) < 6:
                    cl["airports"].append(ap)
            existing_codes = {c["code"] for c in cl["carriers"]}
            for cr in extract_carriers(cl["rawTitle"], excerpt):
                if cr["code"] not in existing_codes and len(cl["carriers"]) < 4:
                    cl["carriers"].append(cr)
                    existing_codes.add(cr["code"])
            for g in extract_ghas(full_text):
                if g not in cl["ghas"] and len(cl["ghas"]) < 4:
                    cl["ghas"].append(g)
            cl["independentSourceCount"] = compute_independent_source_count(sources, full_text)
            return True
        return False

    enriched_count = 0
    with concurrent.futures.ThreadPoolExecutor(max_workers=4) as pool:
        for ok in pool.map(_hydrate_one, targets):
            if ok:
                enriched_count += 1
    return enriched_count


def heuristic_classify(cluster: dict[str, Any]) -> tuple[str, str, str]:
    """无 LLM 时的确定性分类、区域与状态兜底。"""
    text = f"{cluster['rawTitle']} {cluster['rawDescription']}".lower()
    if re.search(
        r"\b(strike|walkout|industrial action|closed airspace|airspace closure|approval-only airspace|airspace rules limit|"
        r"conflict zone|czib|missile|war\b|rerouting.*airspace|blizzard|snowstorm|typhoon|hurricane|volcanic ash|"
        r"de-icing|single runway|runway closed|airport closed|atc outage|equipment outage|ground stop)\b|"
        r"罢工|空域关闭|空域限制|禁飞|战事|冲突|绕飞|暴雪|迎雪|除冰|台风|大雾封航|停摆|瘫痪",
        text,
    ):
        cat = "突发与异常"
    elif cluster["ghas"] or re.search(r"\b(ground handling|cargo terminal|warehouse|gha|handling contract|cargo village|uld)\b|货站|地勤|安保认证", text):
        cat = "GHA 与货站"
    elif re.search(r"\b(customs|tariff|de minimis|acas|ics2|faa|easa|caac|cbp|tsa|security|regulation|sanction|ban)\b|海关|关税|民航局|法规|安检", text):
        cat = "海关与合规"
    elif re.search(r"\b(orders|order|boeing|airbus|p2f|conversion|delivery|delivers|fleet|lease|acmi|777-8f|a350f|acquire|ceo|appoints|board)\b|机队|交付|订单|客改货|预测", text):
        cat = "航司与机队"
    elif re.search(r"\b(launches|new route|adds flights|weekly flights|expands network|freighter service|direct flight|charter service|winter schedule|summer schedule|capacity increases)\b|开通|首航|加密|航线|复航|班期", text):
        cat = "航线与运力"
    elif re.search(r"\b(airport|runway|throughput|tonnage|hub expansion)\b|机场|吞吐量|口岸", text):
        cat = "机场与口岸"
    else:
        cat = "市场与货代"

    # 区域判定
    region = cluster.get("defaultRegion", "全球")
    if re.search(r"\b(china|chinese|hong kong|shanghai|shenzhen|guangzhou|ezhou|taipei|japan|korea|singapore|vietnam|thailand|malaysia|philippines|indonesia|australia|apac|asia)\b|中国|香港|上海|深圳|广州|鄂州|成都|郑州|宁波|杭州|亚太", text):
        region = "中国与亚太"
    elif re.search(r"\b(india|indian|delhi|mumbai|bengaluru|bangladesh|sri lanka)\b|印度|南亚", text):
        region = "中国与亚太"
    elif re.search(r"\b(europe|european|uk|britain|london|germany|frankfurt|leipzig|netherlands|amsterdam|schiphol|belgium|liege|brussels|france|paris|luxembourg|italy|spain|poland|hungary|nordic)\b|欧洲|德国|英国|法国|比利时|荷兰", text):
        region = "欧洲"
    elif re.search(r"\b(us|u\.s\.|united states|america|canada|anchorage|miami|chicago|los angeles|new york|dallas|memphis|louisville|fedex|ups|kalitta|atlas air)\b|美国|北美|加拿大", text):
        region = "北美"
    elif re.search(r"\b(middle east|dubai|uae|qatar|doha|abu dhabi|saudi|riyadh|jeddah|oman|turkey|istanbul|baku|azerbaijan|kazakhstan|uzbekistan|central asia)\b|中东|迪拜|卡塔尔|沙特|土耳其|中亚", text):
        region = "中东与中亚"
    elif re.search(r"\b(latin america|brazil|mexico|colombia|bogota|chile|argentina|peru|latam)\b|拉美|巴西|墨西哥|南美", text):
        region = "拉美"
    elif re.search(r"\b(africa|african|ethiopia|kenya|nairobi|south africa|johannesburg|nigeria|egypt|morocco|astral)\b|非洲|埃塞", text):
        region = "非洲"

    # 状态判定
    if re.search(r"\b(strike|disruption|delay|suspend|halt|close|accident|warning|weather)\b|停航|延误|罢工|预警|暂停|被查|落马|调查|处罚", text):
        status = "运行预警"
    elif re.search(r"\b(tonnage|volume|revenue|profit|statistics|report|index|rates|q1|q2|q3|q4|monthly|forecast|predicts|outlook)\b|吞吐量|财报|统计|指数|同比增长|预测|预计|展望|未来\s*\d+\s*年|到\s*20[3-9]\d\s*年", text):
        status = "数据/财报"
    elif re.search(r"\b(mou|memorandum|plans to|eyes|considers|proposes|explore)\b|备忘录|计划|拟|探索|意向", text):
        status = "意向/规划"
    elif re.search(r"\b(signs|partnership|agreement|pact|contract|awards|renews|selects|alliance|joint venture)\b|签约|合作|协议|中标", text):
        status = "签约/合作"
    elif re.search(r"\b(orders|delivers|opens terminal|certification|obtains|completes|expansion)\b|订单|交付|投用|获批|认证", text):
        status = "机队/基建"
    elif re.search(r"\b(from [a-z]+ \d|starting|will launch|set to launch|1q27|2q27)\b|定于|将于|将开通|起开通", text):
        status = "官宣定档"
    else:
        status = "已生效/实飞"

    return cat, region, status


LLM_SYSTEM_PROMPT = """你是拥有10年经验的国际航空货运与全球机场/航司/GHA情报主编。
请将输入的全球空运新闻簇编译为客观、精准、零废话的简体中文结构化卡片 JSON 数组。

严格遵守以下行业规范与反幻觉铁律：
1. 严禁编造原文未提及的航班号、班期、运价、吨位或日期；原文信息有限就如实简练陈述。
2. 行业术语规范：
   - 机场代码一律只写三字 IATA 代码（如 FRA、HKG、LGG、ORD、EHU），绝不加中文城市名括号注释！
   - 全货机写 Freighter 或具体带 F 机型（如 B777F、B777-8F、B747-8F、A330P2F、A350F），不赘写“B777F全货机”；客机腹舱写 belly 或 widebody belly；每周班频写 3/W、4/W。
3. 严分状态（statusTag 只能取以下 7 个值之一）：
   "已生效/实飞"、"官宣定档"、"签约/合作"、"机队/基建"、"运行预警"、"数据/财报"、"意向/规划"。
   若仅为签署 MOU 备忘录、市场预测或远期设想，必须标为 "意向/规划" 或 "数据/财报"，绝不写成已实飞运力！
4. category 只能取以下 7 个值之一：
   "突发与异常"、"航线与运力"、"航司与机队"、"机场与口岸"、"GHA 与货站"、"海关与合规"、"市场与货代"。
   分类边界铁律：凡涉及极端天气（台风/暴雪除冰/大雾）、地缘战争与空域关闭/冲突区禁飞/航路绕飞、飞行员/空管/机场/GHA工会罢工、跑道受限或空管系统突发故障等直接影响航班起降与履约安全的事件，一律归入 "突发与异常"（此时 statusTag 通常标为 "运行预警"）；而常规关税政策、锂电池/DGR日常申报规范、SAF环保配额等制度性监管归入 "海关与合规"。
5. region 只能取以下 7 个值之一：
   "中国与亚太"、"欧洲"、"北美"、"中东与中亚"、"拉美"、"非洲"、"全球"。
6. 每条输出字段：
   - id: 原样保留输入 id
   - title: 18~36字专业中文标题（直击主体与动作，不用感叹号与营销词）
   - summary: 65~140字中文核心事实摘要（还原航司/机场/GHA主体、机型/货量/合作细节）
   - highlight: 22~55字中文行业看点或货代实操提示
   - category, region, statusTag
   - serviceType: 航线班型细分（仅取 "定期正班"、"包机/加班" 或 "" 之一）：
     * 仅当新闻明确报道具体航线开航、复航、增班或航班执飞时填写；
     * 原文明确为定期航班、常规航线或固定周班频（如 regular、scheduled、weekly、3/W、定期、正班）填 "定期正班"；
     * 原文明确为货运包机、临时加班、旺季加班或测试班（如 charter、extra flights、ad-hoc、seasonal extra、包机、加班、临时班）填 "包机/加班"；
     * 若属于机队购机/租赁、机场吞吐量、GHA货站合同、海关政策、宏观运价报告或原文未指明班型，一律填 ""；严禁输出“可售”“有舱位”等商业销售状态！
   - airports: 确认真实涉及的 IATA 机场三字码数组（最多 5 个，剔除任何非机场缩写）
   - duplicateOf: 若本条与同批次中更早的一条讲的是完全同一具体事件，填入那条主事件的 id，否则填 ""

仅输出合法的 JSON 数组 `[...]`，不要输出 Markdown 代码块包裹或任何额外解释。"""


def infer_or_validate_service_type(
    raw_cand: str,
    category: str,
    status_tag: str,
    title: str,
    raw_title: str,
    summary: str,
) -> str:
    """校验或为历史航线动态回填『定期正班』vs『包机/加班』班型（严格限于航线航班执飞场景，绝不输出可售标签）。"""
    cand = (raw_cand or "").strip()
    if cand not in ("定期正班", "包机/加班"):
        cand = ""

    # 仅针对具体航线开航/增班与实际包机运输业务打班型标；排除人事任命、行业指南、机队交付及宏观财报
    if category in ("海关与合规", "GHA 与货站", "机场与口岸", "航司与机队") or status_tag in ("数据/财报", "意向/规划", "机队/基建", "签约/合作"):
        return ""
    if re.search(r"(任命|出任|获任|辞任|指南|白皮书|呼吁|论坛|峰会|\bappoints?\b|\btakes\s+over\b|\bvice\s+president\b|\bhow\s+.+\bcan\s+plan\b)", f"{title} {raw_title}", re.I):
        return ""
    if category != "航线与运力" and not re.search(r"(包机运输|包机空运|air\s+charter\s+project|arranges\s+charter)", f"{title} {raw_title}", re.I):
        return ""

    combined = f"{title} {raw_title} {summary}"
    # 明确包机/临时加班信号优先（防止“开通货运包机航线”被误判为定期正班）
    is_charter = bool(
        re.search(
            r"\b(charters?|charter\s+flights?|charter\s+service|extra\s+flights?|ad[- ]hoc|seasonal\s+flights?)\b|包机|临时加班|增班.*加班|加班航班|测试班",
            combined,
            re.I,
        )
    )
    if is_charter:
        return "包机/加班"

    if cand:
        return cand

    if category == "航线与运力":
        if re.search(
            r"\b(regular\s+(?:air\s+)?cargo|scheduled\s+(?:air\s+)?(?:cargo|freighter|flights?|service)|weekly\s+(?:flights?|freighter|service)|\d+\s*/\s*w|twice[- ]weekly|three\s+times\s+a\s+week|daily\s+(?:cargo|freighter|flights?))\b|"
            r"定期(?:全货机|全货运|货运|航空货运)?航线|正班|每周\s*[一二三四五六七两\d]+\s*班|\b[1-7]/W\b",
            combined,
            re.I,
        ):
            return "定期正班"
        if re.search(r"\bextra\b.+\bflights?\b|增班", f"{title} {raw_title}", re.I):
            return "包机/加班"
    return ""


_RESOLVED_GEMINI_MODEL: str | None = None
_RESOLVED_GEMINI_LADDER: list[str] | None = None


def resolve_gemini_model_ladder(api_key: str, preferred: str = "") -> list[str]:
    """动态查询当前 API Key 可用模型，构建三级防挂选模梯队：
    1. 第一顺位（主力）：gemini-4-helium（Gemini 4 高速主力思考模型，免费档可用，速度与推理兼具）
    2. 第二顺位（次选降级）：gemini-3.8-flash（3 系最新正式版 Flash）
    3. 第三顺位（极端保底）：gemini-flash-latest / gemini-3-flash-preview
    """
    global _RESOLVED_GEMINI_LADDER, _RESOLVED_GEMINI_MODEL
    if _RESOLVED_GEMINI_LADDER and not preferred:
        return list(_RESOLVED_GEMINI_LADDER)

    list_url = f"https://generativelanguage.googleapis.com/v1beta/models?key={api_key}"
    ctx = ssl.create_default_context()
    candidates: list[str] = []
    try:
        req = urllib.request.Request(list_url, headers={"Accept": "application/json"})
        with urllib.request.urlopen(req, timeout=15, context=ctx) as resp:
            obj = json.loads(resp.read().decode("utf-8"))
        for m in obj.get("models", []):
            methods = m.get("supportedGenerationMethods") or []
            if "generateContent" not in methods:
                continue
            name = (m.get("name") or "").replace("models/", "")
            low = name.lower()
            if not low.startswith("gemini-"):
                continue
            if any(skip in low for skip in ("tts", "image", "embedding", "audio", "vision", "robotics", "computer-use", "veo", "imagen", "aqa", "learnlm")):
                continue
            candidates.append(name)
    except Exception as exc:
        print(f"[WARN] ListModels failed, falling back to default ladder: {exc}", file=sys.stderr)

    cand_set = set(candidates)
    ladder: list[str] = []

    if preferred:
        ladder.append(preferred)

    # 第一梯队：Gemini 4 高速主力档（helium / flash，避开免费档锁死配额的 carbon/neon 与已下线的 argon）
    g4_primary = sorted(
        [c for c in candidates if c.startswith("gemini-4") and ("helium" in c or "flash" in c) and "lite" not in c],
        reverse=True,
    )
    if "gemini-4-helium" in cand_set:
        g4_primary = ["gemini-4-helium"] + [c for c in g4_primary if c != "gemini-4-helium"]
    if g4_primary:
        ladder.append(g4_primary[0])

    # 第二梯队：Gemini 3.x 最新正式版 Flash（如 gemini-3.8-flash）
    g3_ga_flash = sorted(
        [c for c in candidates if c.startswith("gemini-3.") and "flash" in c and "lite" not in c and "preview" not in c],
        reverse=True,
    )
    if g3_ga_flash:
        ladder.append(g3_ga_flash[0])

    # 第三梯队：跨代独立配额池（gemini-2.5-flash 优先于指向 3.x 同池的 flash-latest 别名）与高配额 Lite 梯队保底
    if not cand_set or "gemini-2.5-flash" in cand_set:
        ladder.append("gemini-2.5-flash")

    lite_candidates = sorted(
        [c for c in candidates if ("flash-lite" in c or "helium-lite" in c) and "preview" not in c],
        reverse=True,
    )
    for lm in lite_candidates[:2]:
        ladder.append(lm)
    for fb in ("gemini-2.5-flash-lite", "gemini-flash-lite-latest", "gemini-flash-latest", "gemini-3-flash-preview"):
        if not cand_set or fb in cand_set:
            ladder.append(fb)

    dedup_ladder: list[str] = []
    for m_name in ladder:
        if m_name and m_name not in dedup_ladder:
            dedup_ladder.append(m_name)

    if not dedup_ladder:
        dedup_ladder = ["gemini-4-helium", "gemini-3.8-flash", "gemini-2.5-flash", "gemini-2.5-flash-lite"]

    if not preferred:
        _RESOLVED_GEMINI_LADDER = dedup_ladder
        _RESOLVED_GEMINI_MODEL = dedup_ladder[0]
        print(f"[INFO] Resolved Gemini model ladder: {' -> '.join(dedup_ladder[:6])}")
    return dedup_ladder


def resolve_gemini_model(api_key: str, preferred: str = "") -> str:
    """返回选模梯队的第一顺位主力模型。"""
    if preferred:
        return preferred
    return resolve_gemini_model_ladder(api_key)[0]


def call_gemini_api(api_key: str, batch: list[dict[str, Any]], model: str = "") -> tuple[list[dict[str, Any]], str]:
    resolved_model = resolve_gemini_model(api_key, preferred=model)
    url = f"https://generativelanguage.googleapis.com/v1beta/models/{resolved_model}:generateContent?key={api_key}"
    payload_items = [
        {
            "id": c["id"],
            "rawTitle": c["rawTitle"],
            "rawDescription": c["rawDescription"],
            "publishedDate": c["publishedDate"],
            "detectedAirports": c["airports"],
            "detectedGhas": c["ghas"],
            "sources": [s["name"] for s in c["sources"]],
        }
        for c in batch
    ]
    body = {
        "systemInstruction": {"parts": [{"text": LLM_SYSTEM_PROMPT}]},
        "contents": [{"role": "user", "parts": [{"text": json.dumps(payload_items, ensure_ascii=False)}]}],
        "generationConfig": {
            "temperature": 0.15,
            "responseMimeType": "application/json",
        },
    }
    req = urllib.request.Request(
        url,
        data=json.dumps(body).encode("utf-8"),
        headers={"Content-Type": "application/json"},
        method="POST",
    )
    ctx = ssl.create_default_context()
    with urllib.request.urlopen(req, timeout=95, context=ctx) as resp:
        resp_obj = json.loads(resp.read().decode("utf-8"))
    text = resp_obj["candidates"][0]["content"]["parts"][0]["text"]
    text = re.sub(r"^```(?:json)?\s*|\s*```$", "", text.strip())
    parsed = json.loads(text)
    if isinstance(parsed, dict) and "items" in parsed:
        parsed = parsed["items"]
    return parsed, resolved_model


def call_openai_compatible_api(
    api_key: str,
    batch: list[dict[str, Any]],
    base_url: str = "https://api.openai.com/v1",
    model: str = "gpt-4o-mini",
) -> list[dict[str, Any]]:
    endpoint = base_url.rstrip("/") + "/chat/completions"
    payload_items = [
        {
            "id": c["id"],
            "rawTitle": c["rawTitle"],
            "rawDescription": c["rawDescription"],
            "publishedDate": c["publishedDate"],
            "detectedAirports": c["airports"],
            "detectedGhas": c["ghas"],
            "sources": [s["name"] for s in c["sources"]],
        }
        for c in batch
    ]
    body = {
        "model": model,
        "temperature": 0.15,
        "messages": [
            {"role": "system", "content": LLM_SYSTEM_PROMPT},
            {"role": "user", "content": json.dumps(payload_items, ensure_ascii=False)},
        ],
    }
    req = urllib.request.Request(
        endpoint,
        data=json.dumps(body).encode("utf-8"),
        headers={
            "Content-Type": "application/json",
            "Authorization": f"Bearer {api_key}",
        },
        method="POST",
    )
    ctx = ssl.create_default_context()
    with urllib.request.urlopen(req, timeout=60, context=ctx) as resp:
        resp_obj = json.loads(resp.read().decode("utf-8"))
    text = resp_obj["choices"][0]["message"]["content"]
    text = re.sub(r"^```(?:json)?\s*|\s*```$", "", text.strip())
    parsed = json.loads(text)
    if isinstance(parsed, dict) and "items" in parsed:
        return parsed["items"]
    return parsed


def has_cjk(s: str) -> bool:
    return any("\u4e00" <= ch <= "\u9fff" for ch in (s or ""))


RAW_SEO_TITLE_RE = re.compile(
    r"(_新浪|_腾讯|_网易|_搜狐|7x24快讯|\|[A-Za-z0-9\u4e00-\u9fff]{1,12}\|[A-Za-z0-9\u4e00-\u9fff]{1,12})"
)
NON_AVIATION_CURATED_RE = re.compile(r"(非空运|水运船舶|散货船|内水大湖|未涉及航空货运|拖船协助货船|属第三方查询工具说明，非新增运力动态)")
STATIC_TRACKING_SEO_RE = re.compile(r"(货运查询\s*[:：]\s*AWB\s*\d{3}\b|\bair\s+cargo\s+tracking\s*[:：]\s*\d{3}\b)", re.IGNORECASE)


def is_genuinely_curated(it: dict[str, Any]) -> bool:
    """校验条目是否真正完成了中文结构化精编（拦截未精编的中文门户标题复读稿、第三方查单常驻 SEO 页、SEO 尾巴及内河水运散货船误报）。"""
    if not it or not it.get("curated"):
        return False
    title = (it.get("title") or "").strip()
    summary = (it.get("summary") or "").strip()
    raw_title = (it.get("rawTitle") or "").strip()
    highlight = (it.get("highlight") or "").strip()
    if not title or not summary or not highlight or not has_cjk(title):
        return False
    if summary == title or (raw_title and summary == raw_title):
        return False
    if RAW_SEO_TITLE_RE.search(title) or STATIC_TRACKING_SEO_RE.search(raw_title):
        return False
    if NON_AVIATION_CURATED_RE.search(f"{title} {summary} {highlight}"):
        return False
    srcs = it.get("sources") or []
    if srcs and all("trackandtrace.com" in (s.get("url") or "").lower() for s in srcs):
        return False
    return True


def normalize_source_url(url: str) -> str:
    u = (url or "").strip()
    if not u:
        return ""
    u = re.sub(r"[?&](?:oc=5|utm_[a-z_]+=[^&]+)", "", u)
    return u.rstrip("?&/")


def build_item_jumps(carrier_objs: list[dict[str, str]], airports: list[str]) -> list[dict[str, str]]:
    jumps: list[dict[str, str]] = []
    seen_hrefs: set[str] = set()
    for cr in carrier_objs:
        page = cr.get("page") or ""
        if page and page not in seen_hrefs:
            seen_hrefs.add(page)
            jumps.append({"label": f"{cr['code']} 航司专馆", "href": page, "kind": "carrier"})
    for ap in airports[:3]:
        r_href = f"routes.html#q={ap}"
        if r_href not in seen_hrefs:
            seen_hrefs.add(r_href)
            jumps.append({"label": f"{ap} 航线检索", "href": r_href, "kind": "route"})
        if ap in SITE_GROUND_AIRPORTS:
            a_href = f"airports.html#airport={ap}"
            if a_href not in seen_hrefs:
                seen_hrefs.add(a_href)
                jumps.append({"label": f"{ap} 地面与GHA档案", "href": a_href, "kind": "airport"})
    return jumps[:5]


def _item_carrier_codes(it: dict[str, Any]) -> set[str]:
    crs = it.get("carriers") or []
    out: set[str] = set()
    for c in crs:
        if isinstance(c, dict) and c.get("code"):
            out.add(c["code"])
        elif isinstance(c, str) and c:
            out.add(c)
    return out


def items_are_same_event(a: dict[str, Any], b: dict[str, Any]) -> bool:
    """跨轮次/归档级同一事件判定：共同原文 URL 或 96h 内同主体高重合度标题。"""
    if abs((a.get("pubTs") or 0) - (b.get("pubTs") or 0)) > 96 * 3600:
        return False
    urls_a = {normalize_source_url(s.get("url", "")) for s in (a.get("sources") or []) if s.get("url")} - {""}
    urls_b = {normalize_source_url(s.get("url", "")) for s in (b.get("sources") or []) if s.get("url")} - {""}
    if urls_a and urls_b and (urls_a & urls_b):
        return True

    aps_a = set(a.get("airports") or [])
    aps_b = set(b.get("airports") or [])
    if aps_a and aps_b and not (aps_a & aps_b):
        return False

    crs_a = _item_carrier_codes(a)
    crs_b = _item_carrier_codes(b)
    if crs_a and crs_b and not (crs_a & crs_b):
        return False

    tok_a = tokenize_for_cluster(f"{a.get('title', '')} {a.get('rawTitle', '')}")
    tok_b = tokenize_for_cluster(f"{b.get('title', '')} {b.get('rawTitle', '')}")
    if not tok_a or not tok_b:
        return False
    inter = len(tok_a & tok_b)
    union = len(tok_a | tok_b)
    if len(crs_a & crs_b) >= 2 and inter >= 3:
        return True
    jaccard = inter / union if union else 0.0
    overlap = inter / min(len(tok_a), len(tok_b))
    bonus = 0.0
    if len(crs_a & crs_b) >= 2 and inter >= 2:
        bonus = 0.28
    elif (crs_a & crs_b) and (aps_a & aps_b) and inter >= 2:
        bonus = 0.24
    elif (crs_a & crs_b) and inter >= 3:
        bonus = 0.18
    elif len(aps_a & aps_b) >= 2 and inter >= 2:
        bonus = 0.24
    return (max(jaccard, overlap * 0.78) + bonus) >= 0.48


def merge_source_lists(primary_srcs: list[dict[str, Any]], extra_srcs: list[dict[str, Any]], limit: int = 6) -> list[dict[str, Any]]:
    combined = list(primary_srcs or []) + list(extra_srcs or [])
    combined.sort(
        key=lambda s: (
            0 if s.get("social") else 1,
            1 if s.get("direct") else 0,
        ),
        reverse=True,
    )
    out: list[dict[str, Any]] = []
    seen_names: set[str] = set()
    seen_urls: set[str] = set()
    for s in combined:
        if not s or not is_safe_http_url(s.get("url", "")):
            continue
        nu = normalize_source_url(s["url"])
        nm = (s.get("name") or "").strip().lower()
        if any(_phrase_in_lower(bad, nm) for bad in BLOCKED_SOURCE_NAMES) or "trackandtrace.com" in nu.lower():
            continue
        if (nu and nu in seen_urls) or (nm and nm in seen_names):
            continue
        if nu:
            seen_urls.add(nu)
        if nm:
            seen_names.add(nm)
        out.append(s)
        if len(out) >= limit:
            break
    return out


def consolidate_historical_items(items_list: list[dict[str, Any]]) -> list[dict[str, Any]]:
    """对历史归档与当期条目执行跨轮次去重合并、航司主体校准与跳链规范化。"""
    # 排序：本轮强制重编 > 真正精编 > 主流媒体（非纯社媒待核） > 多源印证 > 摘要完整 > 最新时间
    ranked = sorted(
        items_list,
        key=lambda it: (
            1 if it.get("_freshly_curated") else 0,
            1 if is_genuinely_curated(it) else 0,
            0 if (it.get("isSocialLead") or it.get("statusTag") == "社媒线索/待核") else 1,
            it.get("sourceCount") or len(it.get("sources") or []),
            len(it.get("highlight") or ""),
            it.get("pubTs") or 0,
        ),
        reverse=True,
    )

    groups: list[dict[str, Any]] = []
    for it in ranked:
        matched = None
        it_aps = set(it.get("airports") or [])
        it_crs = _item_carrier_codes(it)
        for grp in groups:
            # 仅与主锚点 canon 比对并校验组级机场/航司互斥，阻断 A~B + B~C => A~C 传递性串台误合并
            if not items_are_same_event(it, grp["canon"]):
                continue
            grp_aps = {ap for m in grp["members"] for ap in (m.get("airports") or [])}
            grp_crs = {c for m in grp["members"] for c in _item_carrier_codes(m)}
            if it_aps and grp_aps and not (it_aps & grp_aps):
                continue
            if it_crs and grp_crs and not (it_crs & grp_crs):
                continue
            matched = grp
            break
        if matched is None:
            groups.append({"canon": dict(it), "members": [it]})
        else:
            matched["members"].append(it)

    consolidated: list[dict[str, Any]] = []
    for grp in groups:
        canon = dict(grp["canon"])
        canon.pop("_freshly_curated", None)
        members = grp["members"]
        if not is_genuinely_curated(canon):
            continue

        merged_srcs: list[dict[str, Any]] = []
        for m in members:
            merged_srcs = merge_source_lists(merged_srcs, m.get("sources") or [], limit=6)

        all_titles = " | ".join(f"{m.get('title', '')} {m.get('rawTitle', '')}" for m in members)
        all_descs = " ".join(m.get("summary", "") for m in members)
        zh_corpus = " ".join(f"{m.get('title', '')} {m.get('summary', '')}" for m in members)

        merged_aps: list[str] = []
        for m in members:
            for ap in m.get("airports") or []:
                if ap in merged_aps or ap not in KNOWN_AIRPORTS:
                    continue
                if ap in AMBIGUOUS_3LETTER_STOPWORDS and ap not in VALID_HOMOGRAPH_AIRPORTS:
                    continue
                merged_aps.append(ap)
        for ap in extract_airports(f"{all_titles} {all_descs}"):
            if ap not in merged_aps and ap in KNOWN_AIRPORTS:
                if ap not in AMBIGUOUS_3LETTER_STOPWORDS or ap in VALID_HOMOGRAPH_AIRPORTS:
                    merged_aps.append(ap)
        for homo_ap in VALID_HOMOGRAPH_AIRPORTS:
            if homo_ap not in merged_aps and re.search(rf"(?<![A-Za-z]){homo_ap}(?![A-Za-z])", zh_corpus):
                merged_aps.append(homo_ap)

        merged_ghas: list[str] = []
        for m in members:
            for g in m.get("ghas") or []:
                if g not in merged_ghas:
                    merged_ghas.append(g)

        # 用合并簇的全部标题与摘要重新做精准航司主体识别（自动剥离 DHL Global Forwarding -> D0 等历史误标）
        clean_carrier_objs = extract_carriers(all_titles, all_descs)

        is_social_only = bool(merged_srcs) and all(bool(s.get("social")) for s in merged_srcs)
        latest_m = max(members, key=lambda m: m.get("pubTs") or 0)

        canon["sources"] = merged_srcs
        canon["sourceCount"] = len(merged_srcs)
        canon["independentSourceCount"] = compute_independent_source_count(merged_srcs, f"{all_titles} {all_descs}")
        canon["airports"] = merged_aps[:5]
        canon["carriers"] = [c["code"] for c in clean_carrier_objs]
        canon["ghas"] = merged_ghas[:4]
        canon["isSocialLead"] = is_social_only
        if canon.get("statusTag") == "社媒线索/待核" and not is_social_only:
            _, _, upgraded_st = heuristic_classify({
                "rawTitle": canon.get("rawTitle") or canon.get("title") or "",
                "rawDescription": canon.get("summary") or "",
                "ghas": canon["ghas"],
                "defaultRegion": canon.get("region") or "全球",
            })
            canon["statusTag"] = upgraded_st
        elif is_social_only:
            canon["statusTag"] = "社媒线索/待核"

        existing_svc = next((m.get("serviceType") for m in members if m.get("serviceType") in ("定期正班", "包机/加班")), "")
        canon["serviceType"] = infer_or_validate_service_type(
            existing_svc,
            canon.get("category") or "",
            canon.get("statusTag") or "",
            canon.get("title") or "",
            canon.get("rawTitle") or "",
            canon.get("summary") or "",
        )

        canon["pubTs"] = latest_m.get("pubTs") or canon.get("pubTs") or 0
        canon["publishedUtc"] = latest_m.get("publishedUtc") or canon.get("publishedUtc") or ""
        canon["publishedDate"] = latest_m.get("publishedDate") or canon.get("publishedDate") or ""
        canon["publishedBjt"] = latest_m.get("publishedBjt") or canon.get("publishedBjt") or ""
        canon["jumps"] = build_item_jumps(clean_carrier_objs, canon["airports"])
        canon["curated"] = True
        consolidated.append(canon)

    consolidated.sort(key=lambda x: x.get("pubTs", 0), reverse=True)
    return consolidated


def load_existing_cache(js_path: Path, archive_dir: Path) -> dict[str, dict[str, Any]]:
    """加载已归档且已真正完成中文编译的历史条目，用于增量指纹复用。"""
    cache: dict[str, dict[str, Any]] = {}
    if archive_dir.exists():
        for p in sorted(archive_dir.glob("*.json")):
            try:
                data = json.loads(p.read_text(encoding="utf-8"))
                for it in data.get("items", []):
                    if it.get("id") and is_genuinely_curated(it):
                        cache[it["id"]] = it
            except Exception:
                continue
    if js_path.exists():
        try:
            raw = js_path.read_text(encoding="utf-8")
            idx = raw.find("{")
            if idx != -1:
                data = json.loads(raw[idx:].rstrip().rstrip(";"))
                for it in data.get("items", []):
                    if it.get("id") and is_genuinely_curated(it):
                        cache[it["id"]] = it
        except Exception:
            pass
    return cache


def _is_valid_llm_curation_dict(cur: dict[str, Any]) -> bool:
    if not isinstance(cur, dict):
        return False
    title_cand = (cur.get("title") or "").strip()
    summary_cand = (cur.get("summary") or "").strip()
    highlight_cand = (cur.get("highlight") or "").strip()
    return bool(
        title_cand
        and summary_cand
        and highlight_cand
        and has_cjk(title_cand)
        and summary_cand != title_cand
        and not RAW_SEO_TITLE_RE.search(title_cand)
        and not NON_AVIATION_CURATED_RE.search(f"{title_cand} {summary_cand} {highlight_cand}")
    )


def enrich_clusters(
    clusters: list[dict[str, Any]],
    existing_cache: dict[str, dict[str, Any]],
    curated_override: dict[str, dict[str, Any]] | None = None,
    recurate_dates: set[str] | None = None,
) -> tuple[list[dict[str, Any]], str]:
    gemini_key = os.environ.get("GEMINI_API_KEY", "").strip()
    openai_key = (os.environ.get("OPENAI_API_KEY") or os.environ.get("DEEPSEEK_API_KEY") or "").strip()
    openai_base = os.environ.get(
        "OPENAI_BASE_URL",
        "https://api.deepseek.com/v1" if os.environ.get("DEEPSEEK_API_KEY") and not os.environ.get("OPENAI_API_KEY") else "https://api.openai.com/v1",
    )
    openai_model = os.environ.get(
        "OPENAI_MODEL",
        "deepseek-chat" if "deepseek" in openai_base else "gpt-4o-mini",
    )
    gemini_model = os.environ.get("GEMINI_MODEL", "").strip()

    override_map = curated_override or {}
    to_translate: list[dict[str, Any]] = []
    llm_results: dict[str, dict[str, Any]] = {}
    engine_mode = "cache_or_curated"

    # 跨轮次同事件指针对齐：若新簇与历史缓存条目共享原文 URL 或属同一事件，继承原稳定 ID；若同标题但属不同机场/航司，自动二次消歧防覆盖
    cached_list = list(existing_cache.values())
    used_cache_ids: set[str] = set()
    assigned_run_ids: set[str] = set()
    for cl in clusters:
        cid = cl["id"]
        cl_probe = {
            "title": cl["rawTitle"],
            "rawTitle": cl["rawTitle"],
            "pubTs": cl["pubTs"],
            "airports": cl["airports"],
            "carriers": cl["carriers"],
            "sources": cl["sources"],
        }
        if cid in existing_cache and cid not in used_cache_ids and items_are_same_event(cl_probe, existing_cache[cid]):
            cl["sources"] = merge_source_lists(cl["sources"], existing_cache[cid].get("sources") or [], limit=6)
            cl["sourceCount"] = len(cl["sources"])
            used_cache_ids.add(cid)
            assigned_run_ids.add(cid)
            continue

        matched_oid = ""
        for old_it in cached_list:
            oid = old_it["id"]
            if oid in used_cache_ids:
                continue
            if items_are_same_event(cl_probe, old_it):
                matched_oid = oid
                cl["id"] = oid
                cl["sources"] = merge_source_lists(cl["sources"], old_it.get("sources") or [], limit=6)
                cl["sourceCount"] = len(cl["sources"])
                used_cache_ids.add(oid)
                assigned_run_ids.add(oid)
                break
        if matched_oid:
            continue

        # 若未匹配历史同事件，但默认标题哈希与历史异主体条目或本轮其他簇撞车，则拼入机场/航司/主 URL 生成独立 ID
        if cid in existing_cache or cid in assigned_run_ids:
            lead_url = normalize_source_url((cl["sources"][0].get("url") if cl.get("sources") else "") or "")
            crs_codes = sorted(c["code"] if isinstance(c, dict) else str(c) for c in (cl.get("carriers") or []))
            disambig = f"{cl['rawTitle'].lower()}|{'-'.join(sorted(cl.get('airports') or []))}|{'-'.join(crs_codes)}|{lead_url}"
            seq = 1
            while True:
                suffix = "" if seq == 1 else f"#{seq}"
                new_digest = hashlib.sha1(f"{disambig}{suffix}".encode("utf-8")).hexdigest()[:8]
                cand_id = f"{cl['publishedDate']}-{new_digest}"
                if cand_id not in existing_cache and cand_id not in assigned_run_ids:
                    cl["id"] = cand_id
                    break
                seq += 1
        assigned_run_ids.add(cl["id"])

    # 若指定 --recurate-date，将已滚出实时 RSS 但仍在历史归档中的当日条目一并回填重编，避免漏重编或整日误删
    if recurate_dates:
        present_ids = {cl["id"] for cl in clusters}
        for old_it in cached_list:
            oid = old_it.get("id") or ""
            pdate = old_it.get("publishedDate") or ""
            if not oid or pdate not in recurate_dates or oid in present_ids:
                continue
            srcs = [s for s in (old_it.get("sources") or []) if is_safe_http_url(s.get("url", ""))]
            is_soc = bool(srcs) and all(bool(s.get("social")) for s in srcs)
            clusters.append({
                "id": oid,
                "rawTitle": old_it.get("rawTitle") or old_it.get("title") or "",
                "rawDescription": old_it.get("summary") or "",
                "lang": "zh" if has_cjk(old_it.get("rawTitle") or "") else "en",
                "defaultRegion": old_it.get("region") or "全球",
                "publishedUtc": old_it.get("publishedUtc") or "",
                "publishedDate": pdate,
                "publishedBjt": old_it.get("publishedBjt") or pdate,
                "pubTs": old_it.get("pubTs") or 0,
                "airports": list(old_it.get("airports") or [])[:6],
                "carriers": [{"code": c, "page": ""} for c in (old_it.get("carriers") or []) if isinstance(c, str)],
                "ghas": list(old_it.get("ghas") or [])[:4],
                "sources": srcs,
                "sourceCount": len(srcs),
                "independentSourceCount": old_it.get("independentSourceCount") or max(1, len(srcs)),
                "isSocialOnly": is_soc,
            })
            present_ids.add(oid)

    for cl in clusters:
        cid = cl["id"]
        is_social_only = all(bool(s.get("social")) for s in cl["sources"])
        force_recurate = bool(recurate_dates and (cl.get("publishedDate") or "") in recurate_dates)
        if cid in override_map:
            llm_results[cid] = override_map[cid]
        elif cid not in existing_cache or force_recurate:
            to_translate.append(cl)
        elif (existing_cache[cid].get("isSocialLead") or existing_cache[cid].get("statusTag") == "社媒线索/待核") and not is_social_only:
            # 原本仅是 X 社媒待核线索，本轮已有主流媒体报道并入：强制送入大模型按正式报道重新精编并原地升级转正
            to_translate.append(cl)

    if to_translate and (gemini_key or openai_key):
        enriched_bodies = hydrate_missing_article_context(to_translate, max_fetch=10)
        if enriched_bodies:
            print(f"[INFO] Hydrated full-text excerpts for {enriched_bodies}/{len(to_translate)} headline-only items")
        gemini_ladder = resolve_gemini_model_ladder(gemini_key, preferred=gemini_model) if gemini_key else []
        rate_limited_models: set[str] = set()
        # 控制单批条数（4 条/批），兼顾思考模型推理深度与单次 HTTP 响应速度
        batch_size = 4
        for i in range(0, len(to_translate), batch_size):
            batch = to_translate[i : i + batch_size]
            batch_ok = False
            active_ladder = [m for m in gemini_ladder if m not in rate_limited_models] or list(gemini_ladder)
            max_attempts = min(5, max(2, len(active_ladder))) if gemini_key else 2
            for attempt in range(max_attempts):
                try:
                    if gemini_key:
                        target_model = active_ladder[min(attempt, len(active_ladder) - 1)]
                        res_list, used_m = call_gemini_api(gemini_key, batch, model=target_model)
                        if attempt == 0 or engine_mode == "cache_or_curated":
                            engine_mode = f"gemini:{used_m}"
                    else:
                        res_list = call_openai_compatible_api(openai_key, batch, base_url=openai_base, model=openai_model)
                        engine_mode = f"openai_compat:{openai_model}"
                    if isinstance(res_list, list):
                        for r in res_list:
                            if isinstance(r, dict) and r.get("id"):
                                llm_results[r["id"]] = r
                    batch_ok = True
                    break
                except Exception as exc:
                    failed_m = active_ladder[min(attempt, len(active_ladder) - 1)] if gemini_key else openai_model
                    print(f"[WARN] LLM batch {i // batch_size + 1} attempt {attempt + 1} ({failed_m}) failed: {exc}", file=sys.stderr)
                    if "429" in str(exc) and gemini_key:
                        rate_limited_models.add(failed_m)
                        time.sleep(6)
                    else:
                        time.sleep(2)
            # 若整批仍超时，自动拆分为 2 条微批并使用未触发 429 的可用模型兜底
            if not batch_ok and len(batch) > 2 and gemini_key:
                avail_after = [m for m in gemini_ladder if m not in rate_limited_models] or list(gemini_ladder)
                fallback_m = avail_after[0]
                for sub_idx in range(0, len(batch), 2):
                    sub_batch = batch[sub_idx : sub_idx + 2]
                    try:
                        res_list, used_m = call_gemini_api(gemini_key, sub_batch, model=fallback_m)
                        if engine_mode == "cache_or_curated":
                            engine_mode = f"gemini:{used_m}"
                        if isinstance(res_list, list):
                            for r in res_list:
                                if isinstance(r, dict) and r.get("id"):
                                    llm_results[r["id"]] = r
                    except Exception as exc:
                        print(f"[WARN] LLM micro-batch fallback failed: {exc}", file=sys.stderr)

    # 先判定哪些簇具备最终存活资格（已通过精编校验或有历史精编缓存兜底），严防 duplicateOf 互指成环或指向死条目导致新闻消失
    cluster_by_id = {cl["id"]: cl for cl in clusters}
    viable_ids: set[str] = {
        cid
        for cid in cluster_by_id
        if _is_valid_llm_curation_dict(llm_results.get(cid, {})) or cid in existing_cache
    }
    absorbed_ids: set[str] = set()
    for cid, cur in list(llm_results.items()):
        if cid in absorbed_ids:
            continue
        dup_target = (cur.get("duplicateOf") or "").strip()
        if (
            dup_target
            and dup_target != cid
            and dup_target in cluster_by_id
            and cid in cluster_by_id
            and dup_target in viable_ids
            and dup_target not in absorbed_ids
        ):
            target_cl = cluster_by_id[dup_target]
            src_cl = cluster_by_id[cid]
            target_cl["sources"] = merge_source_lists(target_cl["sources"], src_cl["sources"], limit=6)
            target_cl["sourceCount"] = len(target_cl["sources"])
            absorbed_ids.add(cid)
            continue
        if cid not in viable_ids:
            continue
        for mid in cur.get("mergeIds", []) or []:
            if (
                mid != cid
                and mid in cluster_by_id
                and mid not in absorbed_ids
            ):
                target_cl = cluster_by_id[cid]
                src_cl = cluster_by_id[mid]
                target_cl["sources"] = merge_source_lists(target_cl["sources"], src_cl["sources"], limit=6)
                target_cl["sourceCount"] = len(target_cl["sources"])
                if not src_cl.get("isSocialOnly", True):
                    target_cl["isSocialOnly"] = False
                absorbed_ids.add(mid)

    # 大模型熔断锁：若有 >= 2 条待编译新簇，但大模型返回全空或 0 条有效精编，立即中止覆盖并触发工作流告警
    if to_translate and (gemini_key or openai_key) and not override_map:
        curated_or_merged = sum(
            1
            for cl in to_translate
            if _is_valid_llm_curation_dict(llm_results.get(cl["id"], {})) or cl["id"] in absorbed_ids
        )
        if len(to_translate) >= 2 and curated_or_merged == 0:
            raise RuntimeError(
                f"LLM circuit breaker triggered: 0/{len(to_translate)} pending clusters curated successfully. Aborting overwrite."
            )

    final_items: list[dict[str, Any]] = []
    for cl in clusters:
        cid = cl["id"]
        if cid in absorbed_ids:
            continue
        is_social_only = all(bool(s.get("social")) for s in cl["sources"])
        if cid in existing_cache and cid not in llm_results:
            cached = dict(existing_cache[cid])
            merged_srcs = merge_source_lists(cl["sources"], cached.get("sources") or [], limit=6)
            if merged_srcs != cached.get("sources") or (cached.get("isSocialLead") and not is_social_only):
                cached["sources"] = merged_srcs
                cached["sourceCount"] = len(merged_srcs)
                cached["independentSourceCount"] = compute_independent_source_count(
                    merged_srcs,
                    f"{cached.get('title', '')} {cached.get('rawTitle', '')} {cached.get('summary', '')}",
                )
                if cached.get("isSocialLead") and not is_social_only:
                    cached["isSocialLead"] = False
                    _, _, upgraded_st = heuristic_classify(cl)
                    cached["statusTag"] = upgraded_st
            final_items.append(cached)
            continue

        cat_fb, reg_fb, st_fb = heuristic_classify(cl)
        cur = llm_results.get(cid, {})
        title_cand = (cur.get("title") or "").strip()
        summary_cand = (cur.get("summary") or "").strip()
        highlight_cand = (cur.get("highlight") or "").strip()
        is_curated = _is_valid_llm_curation_dict(cur)

        # 硬保护锁：未完成大模型结构化精编一律拦截；若属强制重编某日但单条超时失败，则安全回退原归档版本防丢失
        if not is_curated:
            if cid in existing_cache:
                final_items.append(dict(existing_cache[cid]))
            continue

        cat = cur.get("category") if cur.get("category") in VALID_CATEGORIES else cat_fb
        reg = cur.get("region") if cur.get("region") in VALID_REGIONS else reg_fb
        st = cur.get("statusTag") if cur.get("statusTag") in VALID_STATUS_TAGS else st_fb

        # 硬隔离规则：凡仅来自 X 社媒白名单、尚无主流媒体交叉印证的条目，强制打标为『社媒线索/待核』
        if is_social_only:
            st = "社媒线索/待核"

        if isinstance(cur.get("airports"), list):
            zh_text_check = f"{title_cand} {summary_cand}"
            aps = [
                a for a in cur["airports"]
                if isinstance(a, str)
                and re.fullmatch(r"[A-Z]{3}", a)
                and a in KNOWN_AIRPORTS
                and (
                    a not in AMBIGUOUS_3LETTER_STOPWORDS
                    or (a in VALID_HOMOGRAPH_AIRPORTS and (a in cl["airports"] or re.search(rf"(?<![A-Za-z]){a}(?![A-Za-z])", zh_text_check)))
                )
            ][:5]
            for base_ap in cl["airports"]:
                if base_ap in VALID_HOMOGRAPH_AIRPORTS and base_ap not in aps and len(aps) < 5:
                    aps.append(base_ap)
        else:
            aps = cl["airports"][:5]

        title = title_cand
        summary = summary_cand
        highlight = highlight_cand
        if is_social_only and "待核" not in highlight and "线索" not in highlight:
            highlight = ("源自官方社媒快讯线索，待航司或口岸官方公告进一步核实。" + (" " + highlight if highlight else "")).strip()

        clean_carriers = extract_carriers(f"{title} {cl['rawTitle']}", summary)
        jumps = build_item_jumps(clean_carriers, aps)
        svc_type = infer_or_validate_service_type(
            str(cur.get("serviceType") or ""),
            cat,
            st,
            title,
            cl["rawTitle"],
            summary,
        )
        clean_sources = merge_source_lists(cl["sources"], [], limit=6)
        indep_cnt = compute_independent_source_count(clean_sources, f"{title} {cl['rawTitle']} {summary}")

        final_items.append({
            "id": cid,
            "title": title,
            "rawTitle": cl["rawTitle"],
            "summary": summary,
            "highlight": highlight,
            "category": cat,
            "region": reg,
            "statusTag": st,
            "serviceType": svc_type,
            "publishedUtc": cl["publishedUtc"],
            "publishedDate": cl["publishedDate"],
            "publishedBjt": cl["publishedBjt"],
            "pubTs": cl["pubTs"],
            "airports": aps,
            "carriers": [c["code"] for c in clean_carriers],
            "ghas": cl["ghas"],
            "sources": clean_sources,
            "sourceCount": len(clean_sources),
            "independentSourceCount": indep_cnt,
            "isSocialLead": is_social_only,
            "jumps": jumps,
            "curated": True,
            "_freshly_curated": True,
        })

    return final_items, engine_mode


def bump_cache_query_in_html(version_tag: str) -> None:
    """自动刷新 daily-news.html、index.html 与 bot-intel.html 中 daily-news-data.js?v= 的版本号，穿透 CDN 缓存并保持实时去重联动。"""
    for html_name in ("daily-news.html", "index.html", "bot-intel.html"):
        p = SITE_ROOT / html_name
        if not p.exists():
            continue
        content = p.read_text(encoding="utf-8")
        updated = re.sub(
            r'daily-news-data\.js\?v=[A-Za-z0-9_-]+',
            f"daily-news-data.js?v={version_tag}",
            content,
        )
        if updated != content:
            p.write_text(updated, encoding="utf-8")


def guard_future_status(item: dict[str, Any], today: dt.date) -> None:
    """仅纠正明确的未来生效日期，不凭日期自动认定已实飞。"""
    if item.get("statusTag") != "已生效/实飞":
        return
    text = " ".join(str(item.get(key) or "") for key in ("title", "summary"))
    for m in re.finditer(r"(\d{4})\s*年\s*(\d{1,2})\s*月\s*(\d{1,2})\s*日\s*(?:起|开始)?\s*(?:正式)?生效", text):
        try:
            effective = dt.date(*map(int, m.groups()))
        except ValueError:
            continue
        if effective > today:
            item["statusTag"] = "官宣定档"
            return


def write_outputs(
    items: list[dict[str, Any]],
    feed_stats: list[dict[str, Any]],
    js_out: Path,
    archive_dir: Path,
    active_window_days: int = 14,
    recurate_dates: set[str] | None = None,
) -> dict[str, Any]:
    now_utc = dt.datetime.now(dt.timezone.utc)
    now_bjt = now_utc.astimezone(BEIJING_TZ)
    archive_dir.mkdir(parents=True, exist_ok=True)

    # 合并历史按月归档（仅保留真正完成精编的条目；按同事件 ID 原地覆盖更新，绝不整日清空历史归档；若归档文件损坏立即报错熔断）
    by_id: dict[str, dict[str, Any]] = {}
    existing_archive_files = sorted(archive_dir.glob("*.json"))
    for p in existing_archive_files:
        try:
            old_obj = json.loads(p.read_text(encoding="utf-8"))
        except Exception as exc:
            raise RuntimeError(f"Corrupted archive file {p} prevents safe merge: {exc}") from exc
        for it in old_obj.get("items", []):
            if it.get("id") and is_genuinely_curated(it):
                by_id[it["id"]] = it

    for it in items:
        if it.get("id") and is_genuinely_curated(it):
            by_id[it["id"]] = it

    all_sorted = consolidate_historical_items(list(by_id.values()))

    # 按月份分片写入 data/daily-news/YYYY-MM.json，并清理跨月归并后变为空集的旧月份残留文件
    by_month: dict[str, list[dict[str, Any]]] = {}
    for it in all_sorted:
        guard_future_status(it, now_bjt.date())
        month_key = (it.get("publishedDate") or now_bjt.strftime("%Y-%m-%d"))[:7]
        by_month.setdefault(month_key, []).append(it)

    for stale_p in existing_archive_files:
        if stale_p.stem not in by_month:
            stale_p.unlink(missing_ok=True)

    archive_months: list[dict[str, Any]] = []
    for month_key in sorted(by_month.keys(), reverse=True):
        m_items = by_month[month_key]
        month_payload = {
            "month": month_key,
            "updatedAtBjt": now_bjt.strftime("%Y-%m-%d %H:%M"),
            "count": len(m_items),
            "items": m_items,
        }
        (archive_dir / f"{month_key}.json").write_text(
            json.dumps(month_payload, ensure_ascii=False, indent=2) + "\n",
            encoding="utf-8",
        )
        archive_months.append({"month": month_key, "count": len(m_items)})

    # 主页面轻量包：完整容纳最近 active_window_days（14 天）动态（上限放宽至 360 条，避免日均 25 条时近 7 天窗口被 120 条硬截断）
    cutoff_ts = int((now_utc - dt.timedelta(days=active_window_days)).timestamp())
    active_items = [it for it in all_sorted if it.get("pubTs", 0) >= cutoff_ts]
    if len(active_items) < 40:
        active_items = all_sorted[:60]
    active_items = active_items[:360]

    ok_feeds = sum(1 for s in feed_stats if s["ok"])
    healthy_threshold = max(1, math.ceil(len(feed_stats) * 0.75)) if feed_stats else 1
    social_lead_count = sum(1 for it in active_items if it.get("isSocialLead") or it.get("statusTag") == "社媒线索/待核")
    indep_multi_count = sum(1 for it in active_items if (it.get("independentSourceCount") or 1) >= 2)
    payload = {
        "schemaVersion": "1.2",
        "updatedAtUtc": now_utc.strftime("%Y-%m-%dT%H:%M:%SZ"),
        "updatedAtBjt": now_bjt.strftime("%Y-%m-%d %H:%M"),
        "scheduleNote": "云端每日 07:45 / 21:45（北京时间）自动巡检全球信源并归并更新",
        "health": {
            "status": "healthy" if ok_feeds >= healthy_threshold else "degraded",
            "maxShiftIntervalHours": 18,
            "feedsSucceeded": ok_feeds,
            "feedsTotal": len(feed_stats),
            "activeCount": len(active_items),
            "independentMultiCount": indep_multi_count,
            "socialLeadCount": social_lead_count,
            "totalArchived": len(all_sorted),
        },
        "categories": list(VALID_CATEGORIES),
        "regions": list(VALID_REGIONS),
        "archiveMonths": archive_months,
        "items": active_items,
    }

    js_text = (
        "/* 全球空运每日动态自动生成数据源（支持离线 file:// 与线上静态秒开） */\n"
        "window.DAILY_CARGO_NEWS = "
        + json.dumps(payload, ensure_ascii=False, indent=2)
        + ";\n"
    )
    js_out.write_text(js_text, encoding="utf-8")
    bump_cache_query_in_html(now_bjt.strftime("%Y%m%d-%H%M"))
    return payload


def main() -> int:
    parser = argparse.ArgumentParser(description="Fetch, deduplicate, and curate global daily air cargo news.")
    parser.add_argument("--sources", type=Path, default=DEFAULT_SOURCES_FILE)
    parser.add_argument("--lookback-hours", type=int, default=96, help="回溯抓取小时数（默认 96h = 4天）")
    parser.add_argument("--max-clusters", type=int, default=65, help="单次送入大模型精编的最大新增事件数（已缓存老簇不占名额）")
    parser.add_argument("--dump-clusters", type=Path, default=None, help="仅抓取并导出原始聚类 JSON 供审查")
    parser.add_argument("--curated-json", type=Path, default=None, help="载入外部已精编的 JSON 数组覆盖")
    parser.add_argument("--recurate-date", type=str, default="", help="指定重新送入大模型精编并覆盖的日期（YYYY-MM-DD，多个用逗号分隔）")
    parser.add_argument("--js-out", type=Path, default=DEFAULT_JS_OUT)
    parser.add_argument("--archive-dir", type=Path, default=DEFAULT_ARCHIVE_DIR)
    args = parser.parse_args()

    recurate_dates = {d.strip() for d in (args.recurate_date or "").split(",") if d.strip()}
    cfg = json.loads(args.sources.read_text(encoding="utf-8"))
    feeds = cfg.get("feeds", [])
    now_utc = dt.datetime.now(dt.timezone.utc)
    cutoff_utc = now_utc - dt.timedelta(hours=args.lookback_hours)

    if recurate_dates:
        for d_str in sorted(recurate_dates):
            try:
                d_obj = dt.date.fromisoformat(d_str)
                d_start_utc = dt.datetime(d_obj.year, d_obj.month, d_obj.day, 0, 0, tzinfo=BEIJING_TZ).astimezone(dt.timezone.utc) - dt.timedelta(hours=12)
                if d_start_utc < cutoff_utc:
                    cutoff_utc = d_start_utc
                    print(f"[INFO] Auto-extended lookback cutoff to {cutoff_utc.strftime('%Y-%m-%dT%H:%M:%SZ')} for --recurate-date {d_str}")
            except ValueError:
                print(f"[WARN] Ignoring invalid --recurate-date format: {d_str}", file=sys.stderr)

    existing_cache = load_existing_cache(args.js_out, args.archive_dir)

    raw_articles: list[dict[str, Any]] = []
    feed_stats: list[dict[str, Any]] = []

    with concurrent.futures.ThreadPoolExecutor(max_workers=8) as pool:
        future_map = {pool.submit(fetch_single_feed, fd, cutoff_utc, now_utc): fd for fd in feeds}
        for fut in concurrent.futures.as_completed(future_map):
            fd = future_map[fut]
            try:
                res = fut.result()
                raw_articles.extend(res)
                feed_stats.append({"id": fd["id"], "name": fd["name"], "ok": True, "count": len(res)})
            except Exception as exc:
                print(f"[WARN] Feed failed ({fd['name']}): {exc}", file=sys.stderr)
                feed_stats.append({"id": fd["id"], "name": fd["name"], "ok": False, "count": 0, "error": str(exc)})

    # 采集白名单官方 X 账号突发快讯（仅作线索/预警补充）
    x_leads, x_stat = fetch_x_whitelist_leads(cfg.get("xWhitelist", {}), cutoff_utc, now_utc)
    if x_leads:
        raw_articles.extend(x_leads)
    print(f"[INFO] X Whitelist channel ({x_stat.get('mode')}): fetched {len(x_leads)} candidate leads")

    all_clusters = cluster_articles(raw_articles)
    clusters = select_top_clusters(
        all_clusters,
        args.max_clusters,
        int(now_utc.timestamp()),
        existing_cache=None if args.dump_clusters is not None else existing_cache,
        recurate_dates=recurate_dates,
    )

    print(
        f"[INFO] Feeds OK: {sum(1 for s in feed_stats if s['ok'])}/{len(feeds)} | "
        f"Raw valid articles: {len(raw_articles)} | All clusters: {len(all_clusters)} -> Selected (cached+fresh): {len(clusters)}"
    )

    # 失败熔断：若抓取结果异常偏少（< 5 条）且非指定老日期重编，绝不覆盖线上已有正常数据
    if len(clusters) < 5 and not recurate_dates:
        print("[ERROR] Circuit breaker triggered: fewer than 5 valid air cargo events fetched. Aborting overwrite.", file=sys.stderr)
        return 2

    if args.dump_clusters is not None:
        args.dump_clusters.parent.mkdir(parents=True, exist_ok=True)
        args.dump_clusters.write_text(json.dumps(clusters, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
        print(f"[INFO] Dumped {len(clusters)} clusters to {args.dump_clusters}")
        return 0

    curated_override: dict[str, dict[str, Any]] = {}
    if args.curated_json and args.curated_json.exists():
        loaded = json.loads(args.curated_json.read_text(encoding="utf-8"))
        if isinstance(loaded, list):
            for entry in loaded:
                if isinstance(entry, dict) and entry.get("id"):
                    curated_override[entry["id"]] = entry

    try:
        enriched_items, engine_mode = enrich_clusters(
            clusters,
            existing_cache,
            curated_override,
            recurate_dates=recurate_dates,
        )
        payload = write_outputs(
            enriched_items,
            feed_stats,
            args.js_out,
            args.archive_dir,
            recurate_dates=recurate_dates,
        )
    except RuntimeError as exc:
        print(f"[ERROR] {exc}", file=sys.stderr)
        return 3

    print(
        f"[OK] Engine={engine_mode} | Active items={payload['health']['activeCount']} | "
        f"Total archived={payload['health']['totalArchived']} | Updated={payload['updatedAtBjt']} BJT"
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
