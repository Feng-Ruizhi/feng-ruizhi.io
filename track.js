(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.TrackWorkbench = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var DAILY_LIMIT_PER_EMAIL = 30;

  var GREEN_CARRIERS = {
    "160": {
      "prefix": "160",
      "iata": "CX",
      "icao": "CPA",
      "cn": "国泰航空 / 国泰货运",
      "en": "Cathay Pacific / Cathay Cargo",
      "page": "carriers/cx.html",
      "portalUrl": "https://www.cathaycargo.com/",
      "portalName": "国泰货运官方 Track & Trace"
    },
    "297": {
      "prefix": "297",
      "iata": "CI",
      "icao": "CAL",
      "cn": "中华航空 / 华航货运",
      "en": "China Airlines Cargo",
      "page": "carriers/ci.html",
      "portalUrl": "https://icargowebportal.china-airlines.com/icargoneoportal/app/#/app",
      "portalName": "华航 iCargo 官方门户"
    },
    "695": {
      "prefix": "695",
      "iata": "BR",
      "icao": "EVA",
      "cn": "长荣航空 / 长荣货运",
      "en": "EVA Air Cargo",
      "page": "carriers/br.html",
      "portalUrl": "https://www.brcargo.com/",
      "portalName": "长荣货运官方运单查询"
    },
    "618": {
      "prefix": "618",
      "iata": "SQ",
      "icao": "SIA",
      "cn": "新加坡航空 / 新航货运",
      "en": "Singapore Airlines Cargo",
      "page": "carriers/sq.html",
      "portalUrl": "https://www.siacargo.com/",
      "portalName": "新航货运官方 Track & Trace"
    },
    "180": {
      "prefix": "180",
      "iata": "KE",
      "icao": "KAL",
      "cn": "大韩航空 / 大韩货运",
      "en": "Korean Air Cargo",
      "page": "carriers/ke.html",
      "portalUrl": "https://cargo.koreanair.com/tracking",
      "portalName": "大韩货运官方运单追踪"
    },
    "994": {
      "prefix": "994",
      "iata": "KJ",
      "icao": "AZP",
      "cn": "韩国 AirZeta 货运",
      "en": "AIRZETA (ex-Air Incheon)",
      "page": "carriers/kj.html",
      "portalUrl": "https://fengruizhi.cc/awb.html#q=994",
      "portalName": "韩国 AirZeta 货运 运单查询参考"
    },
    "205": {
      "prefix": "205",
      "iata": "NH",
      "icao": "ANA",
      "cn": "全日空 / ANA Cargo",
      "en": "All Nippon Airways (ANA)",
      "page": "carriers/nh-kz.html",
      "portalUrl": "https://www.anacargo.jp/en/",
      "portalName": "全日空货运官方追踪"
    },
    "933": {
      "prefix": "933",
      "iata": "KZ",
      "icao": "NCA",
      "cn": "日本货物航空（日货航）",
      "en": "Nippon Cargo Airlines (NCA)",
      "page": "carriers/nh-kz.html",
      "portalUrl": "https://www.nca.aero/e/index.html",
      "portalName": "日本货物航空 NCA 官方追踪"
    },
    "172": {
      "prefix": "172",
      "iata": "CV",
      "icao": "CLX",
      "cn": "卢森堡货运航空",
      "en": "Cargolux Airlines",
      "page": "carriers/cv.html",
      "portalUrl": "https://www.cargolux.com/",
      "portalName": "Cargolux 官方 Track & Trace"
    },
    "356": {
      "prefix": "356",
      "iata": "C8",
      "icao": "ICV",
      "cn": "卢森堡货运意大利（Cargolux Italia）",
      "en": "Cargolux Italia",
      "page": "carriers/cv.html",
      "portalUrl": "https://fengruizhi.cc/awb.html#q=356",
      "portalName": "卢森堡货运意大利（Cargolux Italia） 运单查询参考"
    },
    "020": {
      "prefix": "020",
      "iata": "LH",
      "icao": "DLH",
      "cn": "汉莎航空 / 汉莎货运",
      "en": "Lufthansa / Lufthansa Cargo",
      "page": "carriers/lh.html",
      "portalUrl": "https://www.lufthansa-cargo.com/",
      "portalName": "汉莎货运官方 eTracking"
    },
    "125": {
      "prefix": "125",
      "iata": "BA",
      "icao": "BAW",
      "cn": "英国航空（IAG Cargo）",
      "en": "British Airways (IAG Cargo)",
      "page": "carriers/iag.html",
      "portalUrl": "https://www.iagcargo.com/",
      "portalName": "IAG Cargo 官方运单追踪"
    },
    "075": {
      "prefix": "075",
      "iata": "IB",
      "icao": "IBE",
      "cn": "伊比利亚航空（IAG Cargo）",
      "en": "Iberia (IAG Cargo)",
      "page": "carriers/iag.html",
      "portalUrl": "https://www.iagcargo.com/",
      "portalName": "IAG Cargo 官方运单追踪"
    },
    "053": {
      "prefix": "053",
      "iata": "EI",
      "icao": "EIN",
      "cn": "爱尔兰航空（IAG Cargo）",
      "en": "Aer Lingus (IAG Cargo)",
      "page": "carriers/iag.html",
      "portalUrl": "https://fengruizhi.cc/awb.html#q=053",
      "portalName": "爱尔兰航空（IAG Cargo） 运单查询参考"
    },
    "001": {
      "prefix": "001",
      "iata": "AA",
      "icao": "AAL",
      "cn": "美国航空货运",
      "en": "American Airlines Cargo",
      "page": "carriers/aa.html",
      "portalUrl": "https://www.aacargo.com/",
      "portalName": "美航货运官方 Track Shipments"
    },
    "235": {
      "prefix": "235",
      "iata": "TK",
      "icao": "THY",
      "cn": "土耳其航空 / 土航货运",
      "en": "Turkish Airlines / Turkish Cargo",
      "page": "carriers/tk.html",
      "portalUrl": "https://www.turkishcargo.com/en/cargo-tracking",
      "portalName": "Turkish Cargo 官方运单追踪"
    },
    "157": {
      "prefix": "157",
      "iata": "QR",
      "icao": "QTR",
      "cn": "卡塔尔航空货运",
      "en": "Qatar Airways Cargo",
      "page": "carriers/qr.html",
      "portalUrl": "https://www.qrcargo.com/s/track-your-shipment",
      "portalName": "卡塔尔货运官方 Track Shipment"
    },
    "176": {
      "prefix": "176",
      "iata": "EK",
      "icao": "UAE",
      "cn": "阿联酋航空货运",
      "en": "Emirates SkyCargo",
      "page": "carriers/ek.html",
      "portalUrl": "https://eskycargo.emirates.com/",
      "portalName": "e-SkyCargo 官方运单门户"
    },
    "607": {
      "prefix": "607",
      "iata": "EY",
      "icao": "ETD",
      "cn": "阿提哈德航空货运",
      "en": "Etihad Cargo",
      "page": "carriers/ey.html",
      "portalUrl": "https://www.etihadcargo.com/",
      "portalName": "阿提哈德货运官方追踪"
    },
    "065": {
      "prefix": "065",
      "iata": "SV",
      "icao": "SVA",
      "cn": "沙特航空货运",
      "en": "Saudia Cargo",
      "page": "carriers/sv.html",
      "portalUrl": "https://saudiacargo.com/",
      "portalName": "沙特货运官方运单追踪"
    },
    "071": {
      "prefix": "071",
      "iata": "ET",
      "icao": "ETH",
      "cn": "埃塞俄比亚航空货运",
      "en": "Ethiopian Cargo",
      "page": "carriers/et.html",
      "portalUrl": "https://cargo.ethiopianairlines.com/",
      "portalName": "埃塞货运官方运单追踪"
    },
    "369": {
      "prefix": "369",
      "iata": "5Y",
      "icao": "GTI",
      "cn": "阿特拉斯航空",
      "en": "Atlas Air",
      "page": "carriers/5y.html",
      "portalUrl": "https://www.atlasair.com/TrackShipment.html",
      "portalName": "Atlas Air 官方运单追踪"
    },
    "936": {
      "prefix": "936",
      "iata": "D0",
      "icao": "DHK",
      "cn": "DHL 英国航空",
      "en": "DHL Air UK",
      "page": "carriers/d0.html",
      "portalUrl": "https://aviationcargo.dhl.com/track",
      "portalName": "DHL Aviation 官方运单追踪"
    },
    "828": {
      "prefix": "828",
      "iata": "RH",
      "icao": "HKC",
      "cn": "香港货运航空",
      "en": "Hong Kong Air Cargo",
      "page": "awb.html#q=828",
      "portalUrl": "https://fengruizhi.cc/awb.html#q=828",
      "portalName": "香港货运航空 运单查询参考"
    },
    "288": {
      "prefix": "288",
      "iata": "LD",
      "icao": "AHK",
      "cn": "香港华民航空",
      "en": "Air Hong Kong",
      "page": "awb.html#q=288",
      "portalUrl": "https://fengruizhi.cc/awb.html#q=288",
      "portalName": "香港华民航空 运单查询参考"
    },
    "851": {
      "prefix": "851",
      "iata": "HX",
      "icao": "CRK",
      "cn": "香港航空",
      "en": "Hong Kong Airlines",
      "page": "awb.html#q=851",
      "portalUrl": "https://fengruizhi.cc/awb.html#q=851",
      "portalName": "香港航空 运单查询参考"
    },
    "675": {
      "prefix": "675",
      "iata": "NX",
      "icao": "AMU",
      "cn": "澳门航空",
      "en": "Air Macau",
      "page": "awb.html#q=675",
      "portalUrl": "https://fengruizhi.cc/awb.html#q=675",
      "portalName": "澳门航空 运单查询参考"
    },
    "189": {
      "prefix": "189",
      "iata": "JX",
      "icao": "SJX",
      "cn": "星宇航空",
      "en": "STARLUX Airlines",
      "page": "awb.html#q=189",
      "portalUrl": "https://fengruizhi.cc/awb.html#q=189",
      "portalName": "星宇航空 运单查询参考"
    },
    "131": {
      "prefix": "131",
      "iata": "JL",
      "icao": "JAL",
      "cn": "日本航空 / JAL Cargo",
      "en": "Japan Airlines / JAL Cargo",
      "page": "carriers/jl.html",
      "portalUrl": "https://www.jal.co.jp/en/jalcargo/",
      "portalName": "日航货运官方追踪"
    },
    "988": {
      "prefix": "988",
      "iata": "OZ",
      "icao": "AAR",
      "cn": "韩亚航空",
      "en": "Asiana Airlines",
      "page": "awb.html#q=988",
      "portalUrl": "https://www.asianacargo.com/",
      "portalName": "韩亚货运官方追踪"
    },
    "350": {
      "prefix": "350",
      "iata": "YP",
      "icao": "APZ",
      "cn": "普莱米娅航空（Air Premia）",
      "en": "Air Premia",
      "page": "awb.html#q=350",
      "portalUrl": "https://fengruizhi.cc/awb.html#q=350",
      "portalName": "普莱米娅航空（Air Premia） 运单查询参考"
    },
    "217": {
      "prefix": "217",
      "iata": "TG",
      "icao": "THA",
      "cn": "泰国国际航空",
      "en": "Thai Airways Cargo",
      "page": "awb.html#q=217",
      "portalUrl": "https://www.thaicargo.com/",
      "portalName": "泰航货运官方追踪"
    },
    "232": {
      "prefix": "232",
      "iata": "MH",
      "icao": "MAS",
      "cn": "马来西亚航空货运（MASkargo）",
      "en": "Malaysia Airlines / MASkargo",
      "page": "carriers/mh.html",
      "portalUrl": "https://www.maskargo.com/",
      "portalName": "马航货运 MASkargo 官方追踪"
    },
    "738": {
      "prefix": "738",
      "iata": "VN",
      "icao": "HVN",
      "cn": "越南航空",
      "en": "Vietnam Airlines Cargo",
      "page": "awb.html#q=738",
      "portalUrl": "https://fengruizhi.cc/awb.html#q=738",
      "portalName": "越南航空 运单查询参考"
    },
    "978": {
      "prefix": "978",
      "iata": "VJ",
      "icao": "VJC",
      "cn": "越捷航空",
      "en": "Vietjet Air",
      "page": "awb.html#q=978",
      "portalUrl": "https://fengruizhi.cc/awb.html#q=978",
      "portalName": "越捷航空 运单查询参考"
    },
    "081": {
      "prefix": "081",
      "iata": "QF",
      "icao": "QFA",
      "cn": "澳洲航空货运",
      "en": "Qantas Freight",
      "page": "awb.html#q=081",
      "portalUrl": "https://fengruizhi.cc/awb.html#q=081",
      "portalName": "澳洲航空货运 运单查询参考"
    },
    "086": {
      "prefix": "086",
      "iata": "NZ",
      "icao": "ANZ",
      "cn": "新西兰航空",
      "en": "Air New Zealand Cargo",
      "page": "awb.html#q=086",
      "portalUrl": "https://fengruizhi.cc/awb.html#q=086",
      "portalName": "新西兰航空 运单查询参考"
    },
    "079": {
      "prefix": "079",
      "iata": "PR",
      "icao": "PAL",
      "cn": "菲律宾航空",
      "en": "Philippine Airlines",
      "page": "awb.html#q=079",
      "portalUrl": "https://fengruizhi.cc/awb.html#q=079",
      "portalName": "菲律宾航空 运单查询参考"
    },
    "203": {
      "prefix": "203",
      "iata": "5J",
      "icao": "CEB",
      "cn": "宿务太平洋航空",
      "en": "Cebu Pacific Air",
      "page": "awb.html#q=203",
      "portalUrl": "https://fengruizhi.cc/awb.html#q=203",
      "portalName": "宿务太平洋航空 运单查询参考"
    },
    "126": {
      "prefix": "126",
      "iata": "GA",
      "icao": "GIA",
      "cn": "印尼鹰航",
      "en": "Garuda Indonesia Cargo",
      "page": "awb.html#q=126",
      "portalUrl": "https://fengruizhi.cc/awb.html#q=126",
      "portalName": "印尼鹰航 运单查询参考"
    },
    "098": {
      "prefix": "098",
      "iata": "AI",
      "icao": "AIC",
      "cn": "印度航空",
      "en": "Air India Cargo",
      "page": "awb.html#q=098",
      "portalUrl": "https://fengruizhi.cc/awb.html#q=098",
      "portalName": "印度航空 运单查询参考"
    },
    "312": {
      "prefix": "312",
      "iata": "6E",
      "icao": "IGO",
      "cn": "靛蓝航空货运（IndiGo CarGo）",
      "en": "IndiGo CarGo",
      "page": "awb.html#q=312",
      "portalUrl": "https://fengruizhi.cc/awb.html#q=312",
      "portalName": "靛蓝航空货运（IndiGo CarGo） 运单查询参考"
    },
    "603": {
      "prefix": "603",
      "iata": "UL",
      "icao": "ALK",
      "cn": "斯里兰卡航空",
      "en": "SriLankan Cargo",
      "page": "awb.html#q=603",
      "portalUrl": "https://fengruizhi.cc/awb.html#q=603",
      "portalName": "斯里兰卡航空 运单查询参考"
    },
    "668": {
      "prefix": "668",
      "iata": "TR",
      "icao": "TGW",
      "cn": "酷航",
      "en": "Scoot",
      "page": "awb.html#q=668",
      "portalUrl": "https://fengruizhi.cc/awb.html#q=668",
      "portalName": "酷航 运单查询参考"
    },
    "807": {
      "prefix": "807",
      "iata": "AK",
      "icao": "AXM",
      "cn": "亚洲航空（Teleport）",
      "en": "AirAsia / Teleport",
      "page": "awb.html#q=807",
      "portalUrl": "https://fengruizhi.cc/awb.html#q=807",
      "portalName": "亚洲航空（Teleport） 运单查询参考"
    },
    "672": {
      "prefix": "672",
      "iata": "BI",
      "icao": "RBA",
      "cn": "文莱皇家航空",
      "en": "Royal Brunei Airlines",
      "page": "awb.html#q=672",
      "portalUrl": "https://fengruizhi.cc/awb.html#q=672",
      "portalName": "文莱皇家航空 运单查询参考"
    },
    "214": {
      "prefix": "214",
      "iata": "PK",
      "icao": "PIA",
      "cn": "巴基斯坦国际航空",
      "en": "Pakistan International Airlines",
      "page": "awb.html#q=214",
      "portalUrl": "https://fengruizhi.cc/awb.html#q=214",
      "portalName": "巴基斯坦国际航空 运单查询参考"
    },
    "997": {
      "prefix": "997",
      "iata": "BG",
      "icao": "BBC",
      "cn": "孟加拉航空",
      "en": "Biman Bangladesh Airlines",
      "page": "awb.html#q=997",
      "portalUrl": "https://fengruizhi.cc/awb.html#q=997",
      "portalName": "孟加拉航空 运单查询参考"
    },
    "250": {
      "prefix": "250",
      "iata": "HY",
      "icao": "UZB",
      "cn": "乌兹别克斯坦航空",
      "en": "Uzbekistan Airways",
      "page": "awb.html#q=250",
      "portalUrl": "https://fengruizhi.cc/awb.html#q=250",
      "portalName": "乌兹别克斯坦航空 运单查询参考"
    },
    "465": {
      "prefix": "465",
      "iata": "KC",
      "icao": "KZR",
      "cn": "阿斯塔纳航空",
      "en": "Air Astana",
      "page": "awb.html#q=465",
      "portalUrl": "https://fengruizhi.cc/awb.html#q=465",
      "portalName": "阿斯塔纳航空 运单查询参考"
    },
    "289": {
      "prefix": "289",
      "iata": "OM",
      "icao": "MGL",
      "cn": "蒙古民用航空",
      "en": "MIAT Mongolian Airlines",
      "page": "awb.html#q=289",
      "portalUrl": "https://fengruizhi.cc/awb.html#q=289",
      "portalName": "蒙古民用航空 运单查询参考"
    },
    "816": {
      "prefix": "816",
      "iata": "OD",
      "icao": "MXD",
      "cn": "马来西亚峇迪航空",
      "en": "Batik Air Malaysia",
      "page": "awb.html#q=816",
      "portalUrl": "https://fengruizhi.cc/awb.html#q=816",
      "portalName": "马来西亚峇迪航空 运单查询参考"
    },
    "990": {
      "prefix": "990",
      "iata": "JT",
      "icao": "LNI",
      "cn": "印尼狮航",
      "en": "Lion Air",
      "page": "awb.html#q=990",
      "portalUrl": "https://fengruizhi.cc/awb.html#q=990",
      "portalName": "印尼狮航 运单查询参考"
    },
    "057": {
      "prefix": "057",
      "iata": "AF",
      "icao": "AFR",
      "cn": "法国航空货运（AFKLMP Cargo）",
      "en": "Air France Cargo (AFKLMP)",
      "page": "carriers/afklmp.html",
      "portalUrl": "https://www.afklcargo.com/",
      "portalName": "法荷航货运官方 Track & Trace"
    },
    "074": {
      "prefix": "074",
      "iata": "KL",
      "icao": "KLM",
      "cn": "荷兰皇家航空货运 / 马丁航空（AFKLMP）",
      "en": "KLM Cargo / Martinair Cargo",
      "page": "carriers/afklmp.html",
      "portalUrl": "https://www.afklcargo.com/",
      "portalName": "法荷航货运官方 Track & Trace"
    },
    "003": {
      "prefix": "003",
      "iata": "2C",
      "icao": "CMA",
      "cn": "达飞航空货运（CMA CGM）",
      "en": "CMA CGM Air Cargo",
      "page": "awb.html#q=003",
      "portalUrl": "https://fengruizhi.cc/awb.html#q=003",
      "portalName": "达飞航空货运（CMA CGM） 运单查询参考"
    },
    "724": {
      "prefix": "724",
      "iata": "LX",
      "icao": "SWR",
      "cn": "瑞士国际航空货运",
      "en": "Swiss WorldCargo",
      "page": "awb.html#q=724",
      "portalUrl": "https://fengruizhi.cc/awb.html#q=724",
      "portalName": "瑞士国际航空货运 运单查询参考"
    },
    "257": {
      "prefix": "257",
      "iata": "OS",
      "icao": "AUA",
      "cn": "奥地利航空",
      "en": "Austrian Airlines",
      "page": "awb.html#q=257",
      "portalUrl": "https://fengruizhi.cc/awb.html#q=257",
      "portalName": "奥地利航空 运单查询参考"
    },
    "082": {
      "prefix": "082",
      "iata": "SN",
      "icao": "BEL",
      "cn": "布鲁塞尔航空",
      "en": "Brussels Airlines",
      "page": "awb.html#q=082",
      "portalUrl": "https://fengruizhi.cc/awb.html#q=082",
      "portalName": "布鲁塞尔航空 运单查询参考"
    },
    "105": {
      "prefix": "105",
      "iata": "AY",
      "icao": "FIN",
      "cn": "芬兰航空货运",
      "en": "Finnair Cargo",
      "page": "awb.html#q=105",
      "portalUrl": "https://fengruizhi.cc/awb.html#q=105",
      "portalName": "芬兰航空货运 运单查询参考"
    },
    "117": {
      "prefix": "117",
      "iata": "SK",
      "icao": "SAS",
      "cn": "北欧航空货运",
      "en": "SAS Cargo",
      "page": "awb.html#q=117",
      "portalUrl": "https://fengruizhi.cc/awb.html#q=117",
      "portalName": "北欧航空货运 运单查询参考"
    },
    "055": {
      "prefix": "055",
      "iata": "AZ",
      "icao": "ITY",
      "cn": "意大利航空（ITA Airways）",
      "en": "ITA Airways Cargo",
      "page": "awb.html#q=055",
      "portalUrl": "https://fengruizhi.cc/awb.html#q=055",
      "portalName": "意大利航空（ITA Airways） 运单查询参考"
    },
    "080": {
      "prefix": "080",
      "iata": "LO",
      "icao": "LOT",
      "cn": "波兰航空货运",
      "en": "LOT Polish Airlines Cargo",
      "page": "awb.html#q=080",
      "portalUrl": "https://fengruizhi.cc/awb.html#q=080",
      "portalName": "波兰航空货运 运单查询参考"
    },
    "932": {
      "prefix": "932",
      "iata": "VS",
      "icao": "VIR",
      "cn": "维珍航空货运",
      "en": "Virgin Atlantic Cargo",
      "page": "awb.html#q=932",
      "portalUrl": "https://fengruizhi.cc/awb.html#q=932",
      "portalName": "维珍航空货运 运单查询参考"
    },
    "047": {
      "prefix": "047",
      "iata": "TP",
      "icao": "TAP",
      "cn": "葡萄牙航空货运",
      "en": "TAP Air Cargo",
      "page": "awb.html#q=047",
      "portalUrl": "https://fengruizhi.cc/awb.html#q=047",
      "portalName": "葡萄牙航空货运 运单查询参考"
    },
    "996": {
      "prefix": "996",
      "iata": "UX",
      "icao": "AEA",
      "cn": "欧罗巴航空",
      "en": "Air Europa Cargo",
      "page": "awb.html#q=996",
      "portalUrl": "https://fengruizhi.cc/awb.html#q=996",
      "portalName": "欧罗巴航空 运单查询参考"
    },
    "881": {
      "prefix": "881",
      "iata": "DE",
      "icao": "CFG",
      "cn": "神鹰航空",
      "en": "Condor",
      "page": "awb.html#q=881",
      "portalUrl": "https://fengruizhi.cc/awb.html#q=881",
      "portalName": "神鹰航空 运单查询参考"
    },
    "703": {
      "prefix": "703",
      "iata": "NO",
      "icao": "NOS",
      "cn": "勒奥斯航空（Neos）",
      "en": "Neos Air",
      "page": "awb.html#q=703",
      "portalUrl": "https://fengruizhi.cc/awb.html#q=703",
      "portalName": "勒奥斯航空（Neos） 运单查询参考"
    },
    "108": {
      "prefix": "108",
      "iata": "FI",
      "icao": "ICE",
      "cn": "冰岛航空货运",
      "en": "Icelandair Cargo",
      "page": "awb.html#q=108",
      "portalUrl": "https://fengruizhi.cc/awb.html#q=108",
      "portalName": "冰岛航空货运 运单查询参考"
    },
    "390": {
      "prefix": "390",
      "iata": "A3",
      "icao": "AEE",
      "cn": "爱琴海航空",
      "en": "Aegean Airlines",
      "page": "awb.html#q=390",
      "portalUrl": "https://fengruizhi.cc/awb.html#q=390",
      "portalName": "爱琴海航空 运单查询参考"
    },
    "615": {
      "prefix": "615",
      "iata": "QY",
      "icao": "BCS",
      "cn": "欧洲航空运输（DHL 莱比锡）",
      "en": "European Air Transport Leipzig (DHL)",
      "page": "awb.html#q=615",
      "portalUrl": "https://aviationcargo.dhl.com/track",
      "portalName": "DHL Aviation 官方运单追踪"
    },
    "756": {
      "prefix": "756",
      "iata": "3V",
      "icao": "TAY",
      "cn": "ASL 比利时货运航空",
      "en": "ASL Airlines Belgium",
      "page": "awb.html#q=756",
      "portalUrl": "https://fengruizhi.cc/awb.html#q=756",
      "portalName": "ASL 比利时货运航空 运单查询参考"
    },
    "716": {
      "prefix": "716",
      "iata": "MB",
      "icao": "MNB",
      "cn": "土耳其 MNG 货运航空",
      "en": "MNG Airlines",
      "page": "awb.html#q=716",
      "portalUrl": "https://fengruizhi.cc/awb.html#q=716",
      "portalName": "土耳其 MNG 货运航空 运单查询参考"
    },
    "444": {
      "prefix": "444",
      "iata": "GO",
      "icao": "KZU",
      "cn": "土耳其 ULS 货运航空",
      "en": "ULS Airlines Cargo",
      "page": "awb.html#q=444",
      "portalUrl": "https://fengruizhi.cc/awb.html#q=444",
      "portalName": "土耳其 ULS 货运航空 运单查询参考"
    },
    "501": {
      "prefix": "501",
      "iata": "7L",
      "icao": "AZG",
      "cn": "丝绸之路西部航空（Silk Way West）",
      "en": "Silk Way West Airlines",
      "page": "carriers/7l.html",
      "portalUrl": "https://fengruizhi.cc/awb.html#q=501",
      "portalName": "丝绸之路西部航空（Silk Way West） 运单查询参考"
    },
    "555": {
      "prefix": "555",
      "iata": "SU",
      "icao": "AFL",
      "cn": "俄罗斯航空",
      "en": "Aeroflot",
      "page": "awb.html#q=555",
      "portalUrl": "https://fengruizhi.cc/awb.html#q=555",
      "portalName": "俄罗斯航空 运单查询参考"
    },
    "421": {
      "prefix": "421",
      "iata": "S7",
      "icao": "SBI",
      "cn": "西伯利亚航空（S7）",
      "en": "S7 Airlines",
      "page": "awb.html#q=421",
      "portalUrl": "https://fengruizhi.cc/awb.html#q=421",
      "portalName": "西伯利亚航空（S7） 运单查询参考"
    },
    "155": {
      "prefix": "155",
      "iata": "ES",
      "icao": "DHX",
      "cn": "DHL 中东国际航空",
      "en": "DHL International Aviation ME",
      "page": "awb.html#q=155",
      "portalUrl": "https://aviationcargo.dhl.com/track",
      "portalName": "DHL Aviation 官方运单追踪"
    },
    "700": {
      "prefix": "700",
      "iata": "5C",
      "icao": "ICL",
      "cn": "Challenge 货运航空（以色列）",
      "en": "Challenge Airlines IL (ex-CAL)",
      "page": "awb.html#q=700",
      "portalUrl": "https://fengruizhi.cc/awb.html#q=700",
      "portalName": "Challenge 货运航空（以色列） 运单查询参考"
    },
    "114": {
      "prefix": "114",
      "iata": "LY",
      "icao": "ELY",
      "cn": "以色列航空",
      "en": "EL AL Cargo",
      "page": "awb.html#q=114",
      "portalUrl": "https://fengruizhi.cc/awb.html#q=114",
      "portalName": "以色列航空 运单查询参考"
    },
    "910": {
      "prefix": "910",
      "iata": "WY",
      "icao": "OMA",
      "cn": "阿曼航空",
      "en": "Oman Air Cargo",
      "page": "awb.html#q=910",
      "portalUrl": "https://fengruizhi.cc/awb.html#q=910",
      "portalName": "阿曼航空 运单查询参考"
    },
    "072": {
      "prefix": "072",
      "iata": "GF",
      "icao": "GFA",
      "cn": "海湾航空",
      "en": "Gulf Air Cargo",
      "page": "awb.html#q=072",
      "portalUrl": "https://fengruizhi.cc/awb.html#q=072",
      "portalName": "海湾航空 运单查询参考"
    },
    "229": {
      "prefix": "229",
      "iata": "KU",
      "icao": "KAC",
      "cn": "科威特航空",
      "en": "Kuwait Airways",
      "page": "carriers/ku.html",
      "portalUrl": "https://fengruizhi.cc/awb.html#q=229",
      "portalName": "科威特航空 运单查询参考"
    },
    "512": {
      "prefix": "512",
      "iata": "RJ",
      "icao": "RJA",
      "cn": "约旦皇家航空",
      "en": "Royal Jordanian Cargo",
      "page": "awb.html#q=512",
      "portalUrl": "https://fengruizhi.cc/awb.html#q=512",
      "portalName": "约旦皇家航空 运单查询参考"
    },
    "141": {
      "prefix": "141",
      "iata": "FZ",
      "icao": "FDB",
      "cn": "迪拜航空（flydubai）",
      "en": "flydubai Cargo",
      "page": "awb.html#q=141",
      "portalUrl": "https://fengruizhi.cc/awb.html#q=141",
      "portalName": "迪拜航空（flydubai） 运单查询参考"
    },
    "077": {
      "prefix": "077",
      "iata": "MS",
      "icao": "MSR",
      "cn": "埃及航空货运",
      "en": "EgyptAir Cargo",
      "page": "carriers/ms.html",
      "portalUrl": "https://fengruizhi.cc/awb.html#q=077",
      "portalName": "埃及航空货运 运单查询参考"
    },
    "147": {
      "prefix": "147",
      "iata": "AT",
      "icao": "RAM",
      "cn": "摩洛哥皇家航空",
      "en": "Royal Air Maroc Cargo",
      "page": "awb.html#q=147",
      "portalUrl": "https://fengruizhi.cc/awb.html#q=147",
      "portalName": "摩洛哥皇家航空 运单查询参考"
    },
    "706": {
      "prefix": "706",
      "iata": "KQ",
      "icao": "KQA",
      "cn": "肯尼亚航空货运",
      "en": "Kenya Airways Cargo",
      "page": "awb.html#q=706",
      "portalUrl": "https://fengruizhi.cc/awb.html#q=706",
      "portalName": "肯尼亚航空货运 运单查询参考"
    },
    "083": {
      "prefix": "083",
      "iata": "SA",
      "icao": "SAA",
      "cn": "南非航空货运",
      "en": "South African Airways Cargo",
      "page": "awb.html#q=083",
      "portalUrl": "https://fengruizhi.cc/awb.html#q=083",
      "portalName": "南非航空货运 运单查询参考"
    },
    "459": {
      "prefix": "459",
      "iata": "WB",
      "icao": "RWD",
      "cn": "卢旺达航空",
      "en": "RwandAir Cargo",
      "page": "awb.html#q=459",
      "portalUrl": "https://fengruizhi.cc/awb.html#q=459",
      "portalName": "卢旺达航空 运单查询参考"
    },
    "485": {
      "prefix": "485",
      "iata": "8V",
      "icao": "ACP",
      "cn": "Astral Aviation（肯尼亚全货机）",
      "en": "Astral Aviation",
      "page": "awb.html#q=485",
      "portalUrl": "https://fengruizhi.cc/awb.html#q=485",
      "portalName": "Astral Aviation（肯尼亚全货机） 运单查询参考"
    },
    "239": {
      "prefix": "239",
      "iata": "MK",
      "icao": "MAU",
      "cn": "毛里求斯航空",
      "en": "Air Mauritius",
      "page": "awb.html#q=239",
      "portalUrl": "https://fengruizhi.cc/awb.html#q=239",
      "portalName": "毛里求斯航空 运单查询参考"
    },
    "016": {
      "prefix": "016",
      "iata": "UA",
      "icao": "UAL",
      "cn": "美国联合航空货运",
      "en": "United Airlines Cargo",
      "page": "awb.html#q=016",
      "portalUrl": "https://www.unitedcargo.com/",
      "portalName": "美联航货运官方追踪"
    },
    "006": {
      "prefix": "006",
      "iata": "DL",
      "icao": "DAL",
      "cn": "达美航空货运",
      "en": "Delta Cargo",
      "page": "awb.html#q=006",
      "portalUrl": "https://www.deltacargo.com/",
      "portalName": "达美货运官方追踪"
    },
    "014": {
      "prefix": "014",
      "iata": "AC",
      "icao": "ACA",
      "cn": "加拿大航空货运",
      "en": "Air Canada Cargo",
      "page": "awb.html#q=014",
      "portalUrl": "https://www.aircanada.com/cargo/",
      "portalName": "加航货运官方追踪"
    },
    "023": {
      "prefix": "023",
      "iata": "FX",
      "icao": "FDX",
      "cn": "联邦快递（FedEx Express）",
      "en": "FedEx Express",
      "page": "awb.html#q=023",
      "portalUrl": "https://www.fedex.com/",
      "portalName": "FedEx 官方运单追踪"
    },
    "406": {
      "prefix": "406",
      "iata": "5X",
      "icao": "UPS",
      "cn": "UPS 联合包裹航空",
      "en": "UPS Airlines",
      "page": "carriers/5x.html",
      "portalUrl": "https://www.ups.com/aircargo/",
      "portalName": "UPS Air Cargo 官方追踪"
    },
    "403": {
      "prefix": "403",
      "iata": "PO",
      "icao": "PAC",
      "cn": "极地货运航空（Polar Air Cargo）",
      "en": "Polar Air Cargo",
      "page": "awb.html#q=403",
      "portalUrl": "https://fengruizhi.cc/awb.html#q=403",
      "portalName": "极地货运航空（Polar Air Cargo） 运单查询参考"
    },
    "272": {
      "prefix": "272",
      "iata": "K4",
      "icao": "CKS",
      "cn": "康尼航空 / 卡利塔航空（Kalitta Air）",
      "en": "Kalitta Air",
      "page": "carriers/k4.html",
      "portalUrl": "http://www.kalittaair.com/",
      "portalName": "Kalitta Air 官方门户"
    },
    "416": {
      "prefix": "416",
      "iata": "N8",
      "icao": "NCR",
      "cn": "美国国家航空（National Airlines）",
      "en": "National Airlines",
      "page": "awb.html#q=416",
      "portalUrl": "https://fengruizhi.cc/awb.html#q=416",
      "portalName": "美国国家航空（National Airlines） 运单查询参考"
    },
    "832": {
      "prefix": "832",
      "iata": "GB",
      "icao": "ABX",
      "cn": "ABX 航空（ATSG）",
      "en": "ABX Air",
      "page": "awb.html#q=832",
      "portalUrl": "https://fengruizhi.cc/awb.html#q=832",
      "portalName": "ABX 航空（ATSG） 运单查询参考"
    },
    "810": {
      "prefix": "810",
      "iata": "M6",
      "icao": "AJT",
      "cn": "美捷货运航空（Amerijet）",
      "en": "Amerijet International",
      "page": "awb.html#q=810",
      "portalUrl": "https://fengruizhi.cc/awb.html#q=810",
      "portalName": "美捷货运航空（Amerijet） 运单查询参考"
    },
    "489": {
      "prefix": "489",
      "iata": "W8",
      "icao": "CJT",
      "cn": "加拿大货运喷气（Cargojet）",
      "en": "Cargojet Airways",
      "page": "awb.html#q=489",
      "portalUrl": "https://fengruizhi.cc/awb.html#q=489",
      "portalName": "加拿大货运喷气（Cargojet） 运单查询参考"
    },
    "576": {
      "prefix": "576",
      "iata": "GG",
      "icao": "KYE",
      "cn": "Sky Lease Cargo",
      "en": "Sky Lease Cargo",
      "page": "awb.html#q=576",
      "portalUrl": "https://fengruizhi.cc/awb.html#q=576",
      "portalName": "Sky Lease Cargo 运单查询参考"
    },
    "045": {
      "prefix": "045",
      "iata": "LA",
      "icao": "LAN",
      "cn": "拉塔姆航空（LATAM）",
      "en": "LATAM Airlines",
      "page": "awb.html#q=045",
      "portalUrl": "https://fengruizhi.cc/awb.html#q=045",
      "portalName": "拉塔姆航空（LATAM） 运单查询参考"
    },
    "145": {
      "prefix": "145",
      "iata": "UC",
      "icao": "LCO",
      "cn": "拉塔姆货运智利（LATAM Cargo Chile）",
      "en": "LATAM Cargo Chile",
      "page": "awb.html#q=145",
      "portalUrl": "https://fengruizhi.cc/awb.html#q=145",
      "portalName": "拉塔姆货运智利（LATAM Cargo Chile） 运单查询参考"
    },
    "549": {
      "prefix": "549",
      "iata": "M3",
      "icao": "LTG",
      "cn": "拉塔姆货运巴西（LATAM Cargo Brasil）",
      "en": "LATAM Cargo Brasil",
      "page": "awb.html#q=549",
      "portalUrl": "https://fengruizhi.cc/awb.html#q=549",
      "portalName": "拉塔姆货运巴西（LATAM Cargo Brasil） 运单查询参考"
    },
    "139": {
      "prefix": "139",
      "iata": "AM",
      "icao": "AMX",
      "cn": "墨西哥航空货运",
      "en": "Aeroméxico Cargo",
      "page": "awb.html#q=139",
      "portalUrl": "https://fengruizhi.cc/awb.html#q=139",
      "portalName": "墨西哥航空货运 运单查询参考"
    },
    "873": {
      "prefix": "873",
      "iata": "6R",
      "icao": "TNO",
      "cn": "AeroUnion 墨西哥货运",
      "en": "AeroUnion",
      "page": "awb.html#q=873",
      "portalUrl": "https://fengruizhi.cc/awb.html#q=873",
      "portalName": "AeroUnion 墨西哥货运 运单查询参考"
    },
    "134": {
      "prefix": "134",
      "iata": "AV",
      "icao": "AVA",
      "cn": "哥伦比亚航空（Avianca）",
      "en": "Avianca",
      "page": "awb.html#q=134",
      "portalUrl": "https://fengruizhi.cc/awb.html#q=134",
      "portalName": "哥伦比亚航空（Avianca） 运单查询参考"
    },
    "729": {
      "prefix": "729",
      "iata": "QT",
      "icao": "TPA",
      "cn": "Avianca Cargo（原 Tampa Cargo）",
      "en": "Avianca Cargo",
      "page": "awb.html#q=729",
      "portalUrl": "https://fengruizhi.cc/awb.html#q=729",
      "portalName": "Avianca Cargo（原 Tampa Cargo） 运单查询参考"
    },
    "230": {
      "prefix": "230",
      "iata": "CM",
      "icao": "CMP",
      "cn": "巴拿马航空（Copa）",
      "en": "Copa Airlines Cargo",
      "page": "awb.html#q=230",
      "portalUrl": "https://fengruizhi.cc/awb.html#q=230",
      "portalName": "巴拿马航空（Copa） 运单查询参考"
    },
    "044": {
      "prefix": "044",
      "iata": "AR",
      "icao": "ARG",
      "cn": "阿根廷航空",
      "en": "Aerolíneas Argentinas",
      "page": "awb.html#q=044",
      "portalUrl": "https://fengruizhi.cc/awb.html#q=044",
      "portalName": "阿根廷航空 运单查询参考"
    },
    "577": {
      "prefix": "577",
      "iata": "AD",
      "icao": "AZU",
      "cn": "巴西蔚蓝货运（Azul Cargo）",
      "en": "Azul Cargo Express",
      "page": "awb.html#q=577",
      "portalUrl": "https://fengruizhi.cc/awb.html#q=577",
      "portalName": "巴西蔚蓝货运（Azul Cargo） 运单查询参考"
    },
    "027": {
      "prefix": "027",
      "iata": "AS",
      "icao": "ASA",
      "cn": "阿拉斯加航空货运",
      "en": "Alaska Air Cargo",
      "page": "awb.html#q=027",
      "portalUrl": "https://fengruizhi.cc/awb.html#q=027",
      "portalName": "阿拉斯加航空货运 运单查询参考"
    },
    "838": {
      "prefix": "838",
      "iata": "WS",
      "icao": "WJA",
      "cn": "西捷航空货运",
      "en": "WestJet Cargo",
      "page": "awb.html#q=838",
      "portalUrl": "https://fengruizhi.cc/awb.html#q=838",
      "portalName": "西捷航空货运 运单查询参考"
    },
    "259": {
      "prefix": "259",
      "iata": "MY",
      "icao": "MGE",
      "cn": "Magma Aviation",
      "en": "Magma Aviation",
      "page": "awb.html#q=259",
      "portalUrl": "https://fengruizhi.cc/awb.html#q=259",
      "portalName": "Magma Aviation 运单查询参考"
    },
    "999": {
      "prefix": "999",
      "iata": "CA",
      "icao": "CAO",
      "cn": "中国国际航空 / 国货航",
      "en": "Air China / Air China Cargo",
      "page": "carriers/ca.html",
      "portalUrl": "https://www.airchinacargo.com/",
      "portalName": "国货航官方运单查询",
      "channel": "aggregator_51"
    },
    "112": {
      "prefix": "112",
      "iata": "CK",
      "icao": "CKK",
      "cn": "中国货运航空（中货航）",
      "en": "China Cargo Airlines",
      "page": "carriers/mu-ck.html",
      "portalUrl": "https://eal-ceair.com/",
      "portalName": "东航物流 / 中货航官方查询",
      "channel": "aggregator_51"
    },
    "880": {
      "prefix": "880",
      "iata": "HU",
      "icao": "CHH",
      "cn": "海南航空 / 海航货运",
      "en": "Hainan Airlines Cargo",
      "page": "carriers/hu-y8.html",
      "portalUrl": "http://www.hnacargo.com/Portal/AwbSearch.aspx",
      "portalName": "海航货运官方运单查询",
      "channel": "aggregator_51"
    },
    "871": {
      "prefix": "871",
      "iata": "Y8",
      "icao": "YZR",
      "cn": "金鹏航空",
      "en": "Suparna Airlines",
      "page": "carriers/hu-y8.html",
      "portalUrl": "http://www.yzr.com.cn/",
      "portalName": "金鹏航空官方运单查询",
      "channel": "aggregator_51"
    },
    "921": {
      "prefix": "921",
      "iata": "O3",
      "icao": "CSS",
      "cn": "顺丰航空",
      "en": "SF Airlines",
      "page": "carriers/o3.html",
      "portalUrl": "https://www.sf-airlines.com/track/index.html",
      "portalName": "顺丰航空官方运单查询",
      "channel": "aggregator_51"
    }
  };

  var CARRIER_BY_IATA = {
    "CX": {
      "prefix": "160",
      "iata": "CX",
      "icao": "CPA",
      "cn": "国泰航空 / 国泰货运",
      "en": "Cathay Pacific / Cathay Cargo",
      "page": "carriers/cx.html",
      "portalUrl": "https://www.cathaycargo.com/",
      "portalName": "国泰货运官方 Track & Trace"
    },
    "CI": {
      "prefix": "297",
      "iata": "CI",
      "icao": "CAL",
      "cn": "中华航空 / 华航货运",
      "en": "China Airlines Cargo",
      "page": "carriers/ci.html",
      "portalUrl": "https://icargowebportal.china-airlines.com/icargoneoportal/app/#/app",
      "portalName": "华航 iCargo 官方门户"
    },
    "BR": {
      "prefix": "695",
      "iata": "BR",
      "icao": "EVA",
      "cn": "长荣航空 / 长荣货运",
      "en": "EVA Air Cargo",
      "page": "carriers/br.html",
      "portalUrl": "https://www.brcargo.com/",
      "portalName": "长荣货运官方运单查询"
    },
    "SQ": {
      "prefix": "618",
      "iata": "SQ",
      "icao": "SIA",
      "cn": "新加坡航空 / 新航货运",
      "en": "Singapore Airlines Cargo",
      "page": "carriers/sq.html",
      "portalUrl": "https://www.siacargo.com/",
      "portalName": "新航货运官方 Track & Trace"
    },
    "KE": {
      "prefix": "180",
      "iata": "KE",
      "icao": "KAL",
      "cn": "大韩航空 / 大韩货运",
      "en": "Korean Air Cargo",
      "page": "carriers/ke.html",
      "portalUrl": "https://cargo.koreanair.com/tracking",
      "portalName": "大韩货运官方运单追踪"
    },
    "KJ": {
      "prefix": "994",
      "iata": "KJ",
      "icao": "AZP",
      "cn": "韩国 AirZeta 货运",
      "en": "AIRZETA (ex-Air Incheon)",
      "page": "carriers/kj.html",
      "portalUrl": "https://fengruizhi.cc/awb.html#q=994",
      "portalName": "韩国 AirZeta 货运 运单查询参考"
    },
    "NH": {
      "prefix": "205",
      "iata": "NH",
      "icao": "ANA",
      "cn": "全日空 / ANA Cargo",
      "en": "All Nippon Airways (ANA)",
      "page": "carriers/nh-kz.html",
      "portalUrl": "https://www.anacargo.jp/en/",
      "portalName": "全日空货运官方追踪"
    },
    "KZ": {
      "prefix": "933",
      "iata": "KZ",
      "icao": "NCA",
      "cn": "日本货物航空（日货航）",
      "en": "Nippon Cargo Airlines (NCA)",
      "page": "carriers/nh-kz.html",
      "portalUrl": "https://www.nca.aero/e/index.html",
      "portalName": "日本货物航空 NCA 官方追踪"
    },
    "CV": {
      "prefix": "172",
      "iata": "CV",
      "icao": "CLX",
      "cn": "卢森堡货运航空",
      "en": "Cargolux Airlines",
      "page": "carriers/cv.html",
      "portalUrl": "https://www.cargolux.com/",
      "portalName": "Cargolux 官方 Track & Trace"
    },
    "C8": {
      "prefix": "356",
      "iata": "C8",
      "icao": "ICV",
      "cn": "卢森堡货运意大利（Cargolux Italia）",
      "en": "Cargolux Italia",
      "page": "carriers/cv.html",
      "portalUrl": "https://fengruizhi.cc/awb.html#q=356",
      "portalName": "卢森堡货运意大利（Cargolux Italia） 运单查询参考"
    },
    "LH": {
      "prefix": "020",
      "iata": "LH",
      "icao": "DLH",
      "cn": "汉莎航空 / 汉莎货运",
      "en": "Lufthansa / Lufthansa Cargo",
      "page": "carriers/lh.html",
      "portalUrl": "https://www.lufthansa-cargo.com/",
      "portalName": "汉莎货运官方 eTracking"
    },
    "BA": {
      "prefix": "125",
      "iata": "BA",
      "icao": "BAW",
      "cn": "英国航空（IAG Cargo）",
      "en": "British Airways (IAG Cargo)",
      "page": "carriers/iag.html",
      "portalUrl": "https://www.iagcargo.com/",
      "portalName": "IAG Cargo 官方运单追踪"
    },
    "IB": {
      "prefix": "075",
      "iata": "IB",
      "icao": "IBE",
      "cn": "伊比利亚航空（IAG Cargo）",
      "en": "Iberia (IAG Cargo)",
      "page": "carriers/iag.html",
      "portalUrl": "https://www.iagcargo.com/",
      "portalName": "IAG Cargo 官方运单追踪"
    },
    "EI": {
      "prefix": "053",
      "iata": "EI",
      "icao": "EIN",
      "cn": "爱尔兰航空（IAG Cargo）",
      "en": "Aer Lingus (IAG Cargo)",
      "page": "carriers/iag.html",
      "portalUrl": "https://fengruizhi.cc/awb.html#q=053",
      "portalName": "爱尔兰航空（IAG Cargo） 运单查询参考"
    },
    "AA": {
      "prefix": "001",
      "iata": "AA",
      "icao": "AAL",
      "cn": "美国航空货运",
      "en": "American Airlines Cargo",
      "page": "carriers/aa.html",
      "portalUrl": "https://www.aacargo.com/",
      "portalName": "美航货运官方 Track Shipments"
    },
    "TK": {
      "prefix": "235",
      "iata": "TK",
      "icao": "THY",
      "cn": "土耳其航空 / 土航货运",
      "en": "Turkish Airlines / Turkish Cargo",
      "page": "carriers/tk.html",
      "portalUrl": "https://www.turkishcargo.com/en/cargo-tracking",
      "portalName": "Turkish Cargo 官方运单追踪"
    },
    "QR": {
      "prefix": "157",
      "iata": "QR",
      "icao": "QTR",
      "cn": "卡塔尔航空货运",
      "en": "Qatar Airways Cargo",
      "page": "carriers/qr.html",
      "portalUrl": "https://www.qrcargo.com/s/track-your-shipment",
      "portalName": "卡塔尔货运官方 Track Shipment"
    },
    "EK": {
      "prefix": "176",
      "iata": "EK",
      "icao": "UAE",
      "cn": "阿联酋航空货运",
      "en": "Emirates SkyCargo",
      "page": "carriers/ek.html",
      "portalUrl": "https://eskycargo.emirates.com/",
      "portalName": "e-SkyCargo 官方运单门户"
    },
    "EY": {
      "prefix": "607",
      "iata": "EY",
      "icao": "ETD",
      "cn": "阿提哈德航空货运",
      "en": "Etihad Cargo",
      "page": "carriers/ey.html",
      "portalUrl": "https://www.etihadcargo.com/",
      "portalName": "阿提哈德货运官方追踪"
    },
    "SV": {
      "prefix": "065",
      "iata": "SV",
      "icao": "SVA",
      "cn": "沙特航空货运",
      "en": "Saudia Cargo",
      "page": "carriers/sv.html",
      "portalUrl": "https://saudiacargo.com/",
      "portalName": "沙特货运官方运单追踪"
    },
    "ET": {
      "prefix": "071",
      "iata": "ET",
      "icao": "ETH",
      "cn": "埃塞俄比亚航空货运",
      "en": "Ethiopian Cargo",
      "page": "carriers/et.html",
      "portalUrl": "https://cargo.ethiopianairlines.com/",
      "portalName": "埃塞货运官方运单追踪"
    },
    "5Y": {
      "prefix": "369",
      "iata": "5Y",
      "icao": "GTI",
      "cn": "阿特拉斯航空",
      "en": "Atlas Air",
      "page": "carriers/5y.html",
      "portalUrl": "https://www.atlasair.com/TrackShipment.html",
      "portalName": "Atlas Air 官方运单追踪"
    },
    "D0": {
      "prefix": "936",
      "iata": "D0",
      "icao": "DHK",
      "cn": "DHL 英国航空",
      "en": "DHL Air UK",
      "page": "carriers/d0.html",
      "portalUrl": "https://aviationcargo.dhl.com/track",
      "portalName": "DHL Aviation 官方运单追踪"
    },
    "RH": {
      "prefix": "828",
      "iata": "RH",
      "icao": "HKC",
      "cn": "香港货运航空",
      "en": "Hong Kong Air Cargo",
      "page": "awb.html#q=828",
      "portalUrl": "https://fengruizhi.cc/awb.html#q=828",
      "portalName": "香港货运航空 运单查询参考"
    },
    "LD": {
      "prefix": "288",
      "iata": "LD",
      "icao": "AHK",
      "cn": "香港华民航空",
      "en": "Air Hong Kong",
      "page": "awb.html#q=288",
      "portalUrl": "https://fengruizhi.cc/awb.html#q=288",
      "portalName": "香港华民航空 运单查询参考"
    },
    "HX": {
      "prefix": "851",
      "iata": "HX",
      "icao": "CRK",
      "cn": "香港航空",
      "en": "Hong Kong Airlines",
      "page": "awb.html#q=851",
      "portalUrl": "https://fengruizhi.cc/awb.html#q=851",
      "portalName": "香港航空 运单查询参考"
    },
    "NX": {
      "prefix": "675",
      "iata": "NX",
      "icao": "AMU",
      "cn": "澳门航空",
      "en": "Air Macau",
      "page": "awb.html#q=675",
      "portalUrl": "https://fengruizhi.cc/awb.html#q=675",
      "portalName": "澳门航空 运单查询参考"
    },
    "JX": {
      "prefix": "189",
      "iata": "JX",
      "icao": "SJX",
      "cn": "星宇航空",
      "en": "STARLUX Airlines",
      "page": "awb.html#q=189",
      "portalUrl": "https://fengruizhi.cc/awb.html#q=189",
      "portalName": "星宇航空 运单查询参考"
    },
    "JL": {
      "prefix": "131",
      "iata": "JL",
      "icao": "JAL",
      "cn": "日本航空 / JAL Cargo",
      "en": "Japan Airlines / JAL Cargo",
      "page": "carriers/jl.html",
      "portalUrl": "https://www.jal.co.jp/en/jalcargo/",
      "portalName": "日航货运官方追踪"
    },
    "OZ": {
      "prefix": "988",
      "iata": "OZ",
      "icao": "AAR",
      "cn": "韩亚航空",
      "en": "Asiana Airlines",
      "page": "awb.html#q=988",
      "portalUrl": "https://www.asianacargo.com/",
      "portalName": "韩亚货运官方追踪"
    },
    "YP": {
      "prefix": "350",
      "iata": "YP",
      "icao": "APZ",
      "cn": "普莱米娅航空（Air Premia）",
      "en": "Air Premia",
      "page": "awb.html#q=350",
      "portalUrl": "https://fengruizhi.cc/awb.html#q=350",
      "portalName": "普莱米娅航空（Air Premia） 运单查询参考"
    },
    "TG": {
      "prefix": "217",
      "iata": "TG",
      "icao": "THA",
      "cn": "泰国国际航空",
      "en": "Thai Airways Cargo",
      "page": "awb.html#q=217",
      "portalUrl": "https://www.thaicargo.com/",
      "portalName": "泰航货运官方追踪"
    },
    "MH": {
      "prefix": "232",
      "iata": "MH",
      "icao": "MAS",
      "cn": "马来西亚航空货运（MASkargo）",
      "en": "Malaysia Airlines / MASkargo",
      "page": "carriers/mh.html",
      "portalUrl": "https://www.maskargo.com/",
      "portalName": "马航货运 MASkargo 官方追踪"
    },
    "VN": {
      "prefix": "738",
      "iata": "VN",
      "icao": "HVN",
      "cn": "越南航空",
      "en": "Vietnam Airlines Cargo",
      "page": "awb.html#q=738",
      "portalUrl": "https://fengruizhi.cc/awb.html#q=738",
      "portalName": "越南航空 运单查询参考"
    },
    "VJ": {
      "prefix": "978",
      "iata": "VJ",
      "icao": "VJC",
      "cn": "越捷航空",
      "en": "Vietjet Air",
      "page": "awb.html#q=978",
      "portalUrl": "https://fengruizhi.cc/awb.html#q=978",
      "portalName": "越捷航空 运单查询参考"
    },
    "QF": {
      "prefix": "081",
      "iata": "QF",
      "icao": "QFA",
      "cn": "澳洲航空货运",
      "en": "Qantas Freight",
      "page": "awb.html#q=081",
      "portalUrl": "https://fengruizhi.cc/awb.html#q=081",
      "portalName": "澳洲航空货运 运单查询参考"
    },
    "NZ": {
      "prefix": "086",
      "iata": "NZ",
      "icao": "ANZ",
      "cn": "新西兰航空",
      "en": "Air New Zealand Cargo",
      "page": "awb.html#q=086",
      "portalUrl": "https://fengruizhi.cc/awb.html#q=086",
      "portalName": "新西兰航空 运单查询参考"
    },
    "PR": {
      "prefix": "079",
      "iata": "PR",
      "icao": "PAL",
      "cn": "菲律宾航空",
      "en": "Philippine Airlines",
      "page": "awb.html#q=079",
      "portalUrl": "https://fengruizhi.cc/awb.html#q=079",
      "portalName": "菲律宾航空 运单查询参考"
    },
    "5J": {
      "prefix": "203",
      "iata": "5J",
      "icao": "CEB",
      "cn": "宿务太平洋航空",
      "en": "Cebu Pacific Air",
      "page": "awb.html#q=203",
      "portalUrl": "https://fengruizhi.cc/awb.html#q=203",
      "portalName": "宿务太平洋航空 运单查询参考"
    },
    "GA": {
      "prefix": "126",
      "iata": "GA",
      "icao": "GIA",
      "cn": "印尼鹰航",
      "en": "Garuda Indonesia Cargo",
      "page": "awb.html#q=126",
      "portalUrl": "https://fengruizhi.cc/awb.html#q=126",
      "portalName": "印尼鹰航 运单查询参考"
    },
    "AI": {
      "prefix": "098",
      "iata": "AI",
      "icao": "AIC",
      "cn": "印度航空",
      "en": "Air India Cargo",
      "page": "awb.html#q=098",
      "portalUrl": "https://fengruizhi.cc/awb.html#q=098",
      "portalName": "印度航空 运单查询参考"
    },
    "6E": {
      "prefix": "312",
      "iata": "6E",
      "icao": "IGO",
      "cn": "靛蓝航空货运（IndiGo CarGo）",
      "en": "IndiGo CarGo",
      "page": "awb.html#q=312",
      "portalUrl": "https://fengruizhi.cc/awb.html#q=312",
      "portalName": "靛蓝航空货运（IndiGo CarGo） 运单查询参考"
    },
    "UL": {
      "prefix": "603",
      "iata": "UL",
      "icao": "ALK",
      "cn": "斯里兰卡航空",
      "en": "SriLankan Cargo",
      "page": "awb.html#q=603",
      "portalUrl": "https://fengruizhi.cc/awb.html#q=603",
      "portalName": "斯里兰卡航空 运单查询参考"
    },
    "TR": {
      "prefix": "668",
      "iata": "TR",
      "icao": "TGW",
      "cn": "酷航",
      "en": "Scoot",
      "page": "awb.html#q=668",
      "portalUrl": "https://fengruizhi.cc/awb.html#q=668",
      "portalName": "酷航 运单查询参考"
    },
    "AK": {
      "prefix": "807",
      "iata": "AK",
      "icao": "AXM",
      "cn": "亚洲航空（Teleport）",
      "en": "AirAsia / Teleport",
      "page": "awb.html#q=807",
      "portalUrl": "https://fengruizhi.cc/awb.html#q=807",
      "portalName": "亚洲航空（Teleport） 运单查询参考"
    },
    "BI": {
      "prefix": "672",
      "iata": "BI",
      "icao": "RBA",
      "cn": "文莱皇家航空",
      "en": "Royal Brunei Airlines",
      "page": "awb.html#q=672",
      "portalUrl": "https://fengruizhi.cc/awb.html#q=672",
      "portalName": "文莱皇家航空 运单查询参考"
    },
    "PK": {
      "prefix": "214",
      "iata": "PK",
      "icao": "PIA",
      "cn": "巴基斯坦国际航空",
      "en": "Pakistan International Airlines",
      "page": "awb.html#q=214",
      "portalUrl": "https://fengruizhi.cc/awb.html#q=214",
      "portalName": "巴基斯坦国际航空 运单查询参考"
    },
    "BG": {
      "prefix": "997",
      "iata": "BG",
      "icao": "BBC",
      "cn": "孟加拉航空",
      "en": "Biman Bangladesh Airlines",
      "page": "awb.html#q=997",
      "portalUrl": "https://fengruizhi.cc/awb.html#q=997",
      "portalName": "孟加拉航空 运单查询参考"
    },
    "HY": {
      "prefix": "250",
      "iata": "HY",
      "icao": "UZB",
      "cn": "乌兹别克斯坦航空",
      "en": "Uzbekistan Airways",
      "page": "awb.html#q=250",
      "portalUrl": "https://fengruizhi.cc/awb.html#q=250",
      "portalName": "乌兹别克斯坦航空 运单查询参考"
    },
    "KC": {
      "prefix": "465",
      "iata": "KC",
      "icao": "KZR",
      "cn": "阿斯塔纳航空",
      "en": "Air Astana",
      "page": "awb.html#q=465",
      "portalUrl": "https://fengruizhi.cc/awb.html#q=465",
      "portalName": "阿斯塔纳航空 运单查询参考"
    },
    "OM": {
      "prefix": "289",
      "iata": "OM",
      "icao": "MGL",
      "cn": "蒙古民用航空",
      "en": "MIAT Mongolian Airlines",
      "page": "awb.html#q=289",
      "portalUrl": "https://fengruizhi.cc/awb.html#q=289",
      "portalName": "蒙古民用航空 运单查询参考"
    },
    "OD": {
      "prefix": "816",
      "iata": "OD",
      "icao": "MXD",
      "cn": "马来西亚峇迪航空",
      "en": "Batik Air Malaysia",
      "page": "awb.html#q=816",
      "portalUrl": "https://fengruizhi.cc/awb.html#q=816",
      "portalName": "马来西亚峇迪航空 运单查询参考"
    },
    "JT": {
      "prefix": "990",
      "iata": "JT",
      "icao": "LNI",
      "cn": "印尼狮航",
      "en": "Lion Air",
      "page": "awb.html#q=990",
      "portalUrl": "https://fengruizhi.cc/awb.html#q=990",
      "portalName": "印尼狮航 运单查询参考"
    },
    "AF": {
      "prefix": "057",
      "iata": "AF",
      "icao": "AFR",
      "cn": "法国航空货运（AFKLMP Cargo）",
      "en": "Air France Cargo (AFKLMP)",
      "page": "carriers/afklmp.html",
      "portalUrl": "https://www.afklcargo.com/",
      "portalName": "法荷航货运官方 Track & Trace"
    },
    "KL": {
      "prefix": "074",
      "iata": "KL",
      "icao": "KLM",
      "cn": "荷兰皇家航空货运 / 马丁航空（AFKLMP）",
      "en": "KLM Cargo / Martinair Cargo",
      "page": "carriers/afklmp.html",
      "portalUrl": "https://www.afklcargo.com/",
      "portalName": "法荷航货运官方 Track & Trace"
    },
    "2C": {
      "prefix": "003",
      "iata": "2C",
      "icao": "CMA",
      "cn": "达飞航空货运（CMA CGM）",
      "en": "CMA CGM Air Cargo",
      "page": "awb.html#q=003",
      "portalUrl": "https://fengruizhi.cc/awb.html#q=003",
      "portalName": "达飞航空货运（CMA CGM） 运单查询参考"
    },
    "LX": {
      "prefix": "724",
      "iata": "LX",
      "icao": "SWR",
      "cn": "瑞士国际航空货运",
      "en": "Swiss WorldCargo",
      "page": "awb.html#q=724",
      "portalUrl": "https://fengruizhi.cc/awb.html#q=724",
      "portalName": "瑞士国际航空货运 运单查询参考"
    },
    "OS": {
      "prefix": "257",
      "iata": "OS",
      "icao": "AUA",
      "cn": "奥地利航空",
      "en": "Austrian Airlines",
      "page": "awb.html#q=257",
      "portalUrl": "https://fengruizhi.cc/awb.html#q=257",
      "portalName": "奥地利航空 运单查询参考"
    },
    "SN": {
      "prefix": "082",
      "iata": "SN",
      "icao": "BEL",
      "cn": "布鲁塞尔航空",
      "en": "Brussels Airlines",
      "page": "awb.html#q=082",
      "portalUrl": "https://fengruizhi.cc/awb.html#q=082",
      "portalName": "布鲁塞尔航空 运单查询参考"
    },
    "AY": {
      "prefix": "105",
      "iata": "AY",
      "icao": "FIN",
      "cn": "芬兰航空货运",
      "en": "Finnair Cargo",
      "page": "awb.html#q=105",
      "portalUrl": "https://fengruizhi.cc/awb.html#q=105",
      "portalName": "芬兰航空货运 运单查询参考"
    },
    "SK": {
      "prefix": "117",
      "iata": "SK",
      "icao": "SAS",
      "cn": "北欧航空货运",
      "en": "SAS Cargo",
      "page": "awb.html#q=117",
      "portalUrl": "https://fengruizhi.cc/awb.html#q=117",
      "portalName": "北欧航空货运 运单查询参考"
    },
    "AZ": {
      "prefix": "055",
      "iata": "AZ",
      "icao": "ITY",
      "cn": "意大利航空（ITA Airways）",
      "en": "ITA Airways Cargo",
      "page": "awb.html#q=055",
      "portalUrl": "https://fengruizhi.cc/awb.html#q=055",
      "portalName": "意大利航空（ITA Airways） 运单查询参考"
    },
    "LO": {
      "prefix": "080",
      "iata": "LO",
      "icao": "LOT",
      "cn": "波兰航空货运",
      "en": "LOT Polish Airlines Cargo",
      "page": "awb.html#q=080",
      "portalUrl": "https://fengruizhi.cc/awb.html#q=080",
      "portalName": "波兰航空货运 运单查询参考"
    },
    "VS": {
      "prefix": "932",
      "iata": "VS",
      "icao": "VIR",
      "cn": "维珍航空货运",
      "en": "Virgin Atlantic Cargo",
      "page": "awb.html#q=932",
      "portalUrl": "https://fengruizhi.cc/awb.html#q=932",
      "portalName": "维珍航空货运 运单查询参考"
    },
    "TP": {
      "prefix": "047",
      "iata": "TP",
      "icao": "TAP",
      "cn": "葡萄牙航空货运",
      "en": "TAP Air Cargo",
      "page": "awb.html#q=047",
      "portalUrl": "https://fengruizhi.cc/awb.html#q=047",
      "portalName": "葡萄牙航空货运 运单查询参考"
    },
    "UX": {
      "prefix": "996",
      "iata": "UX",
      "icao": "AEA",
      "cn": "欧罗巴航空",
      "en": "Air Europa Cargo",
      "page": "awb.html#q=996",
      "portalUrl": "https://fengruizhi.cc/awb.html#q=996",
      "portalName": "欧罗巴航空 运单查询参考"
    },
    "DE": {
      "prefix": "881",
      "iata": "DE",
      "icao": "CFG",
      "cn": "神鹰航空",
      "en": "Condor",
      "page": "awb.html#q=881",
      "portalUrl": "https://fengruizhi.cc/awb.html#q=881",
      "portalName": "神鹰航空 运单查询参考"
    },
    "NO": {
      "prefix": "703",
      "iata": "NO",
      "icao": "NOS",
      "cn": "勒奥斯航空（Neos）",
      "en": "Neos Air",
      "page": "awb.html#q=703",
      "portalUrl": "https://fengruizhi.cc/awb.html#q=703",
      "portalName": "勒奥斯航空（Neos） 运单查询参考"
    },
    "FI": {
      "prefix": "108",
      "iata": "FI",
      "icao": "ICE",
      "cn": "冰岛航空货运",
      "en": "Icelandair Cargo",
      "page": "awb.html#q=108",
      "portalUrl": "https://fengruizhi.cc/awb.html#q=108",
      "portalName": "冰岛航空货运 运单查询参考"
    },
    "A3": {
      "prefix": "390",
      "iata": "A3",
      "icao": "AEE",
      "cn": "爱琴海航空",
      "en": "Aegean Airlines",
      "page": "awb.html#q=390",
      "portalUrl": "https://fengruizhi.cc/awb.html#q=390",
      "portalName": "爱琴海航空 运单查询参考"
    },
    "QY": {
      "prefix": "615",
      "iata": "QY",
      "icao": "BCS",
      "cn": "欧洲航空运输（DHL 莱比锡）",
      "en": "European Air Transport Leipzig (DHL)",
      "page": "awb.html#q=615",
      "portalUrl": "https://aviationcargo.dhl.com/track",
      "portalName": "DHL Aviation 官方运单追踪"
    },
    "3V": {
      "prefix": "756",
      "iata": "3V",
      "icao": "TAY",
      "cn": "ASL 比利时货运航空",
      "en": "ASL Airlines Belgium",
      "page": "awb.html#q=756",
      "portalUrl": "https://fengruizhi.cc/awb.html#q=756",
      "portalName": "ASL 比利时货运航空 运单查询参考"
    },
    "MB": {
      "prefix": "716",
      "iata": "MB",
      "icao": "MNB",
      "cn": "土耳其 MNG 货运航空",
      "en": "MNG Airlines",
      "page": "awb.html#q=716",
      "portalUrl": "https://fengruizhi.cc/awb.html#q=716",
      "portalName": "土耳其 MNG 货运航空 运单查询参考"
    },
    "GO": {
      "prefix": "444",
      "iata": "GO",
      "icao": "KZU",
      "cn": "土耳其 ULS 货运航空",
      "en": "ULS Airlines Cargo",
      "page": "awb.html#q=444",
      "portalUrl": "https://fengruizhi.cc/awb.html#q=444",
      "portalName": "土耳其 ULS 货运航空 运单查询参考"
    },
    "7L": {
      "prefix": "501",
      "iata": "7L",
      "icao": "AZG",
      "cn": "丝绸之路西部航空（Silk Way West）",
      "en": "Silk Way West Airlines",
      "page": "carriers/7l.html",
      "portalUrl": "https://fengruizhi.cc/awb.html#q=501",
      "portalName": "丝绸之路西部航空（Silk Way West） 运单查询参考"
    },
    "SU": {
      "prefix": "555",
      "iata": "SU",
      "icao": "AFL",
      "cn": "俄罗斯航空",
      "en": "Aeroflot",
      "page": "awb.html#q=555",
      "portalUrl": "https://fengruizhi.cc/awb.html#q=555",
      "portalName": "俄罗斯航空 运单查询参考"
    },
    "S7": {
      "prefix": "421",
      "iata": "S7",
      "icao": "SBI",
      "cn": "西伯利亚航空（S7）",
      "en": "S7 Airlines",
      "page": "awb.html#q=421",
      "portalUrl": "https://fengruizhi.cc/awb.html#q=421",
      "portalName": "西伯利亚航空（S7） 运单查询参考"
    },
    "ES": {
      "prefix": "155",
      "iata": "ES",
      "icao": "DHX",
      "cn": "DHL 中东国际航空",
      "en": "DHL International Aviation ME",
      "page": "awb.html#q=155",
      "portalUrl": "https://aviationcargo.dhl.com/track",
      "portalName": "DHL Aviation 官方运单追踪"
    },
    "5C": {
      "prefix": "700",
      "iata": "5C",
      "icao": "ICL",
      "cn": "Challenge 货运航空（以色列）",
      "en": "Challenge Airlines IL (ex-CAL)",
      "page": "awb.html#q=700",
      "portalUrl": "https://fengruizhi.cc/awb.html#q=700",
      "portalName": "Challenge 货运航空（以色列） 运单查询参考"
    },
    "LY": {
      "prefix": "114",
      "iata": "LY",
      "icao": "ELY",
      "cn": "以色列航空",
      "en": "EL AL Cargo",
      "page": "awb.html#q=114",
      "portalUrl": "https://fengruizhi.cc/awb.html#q=114",
      "portalName": "以色列航空 运单查询参考"
    },
    "WY": {
      "prefix": "910",
      "iata": "WY",
      "icao": "OMA",
      "cn": "阿曼航空",
      "en": "Oman Air Cargo",
      "page": "awb.html#q=910",
      "portalUrl": "https://fengruizhi.cc/awb.html#q=910",
      "portalName": "阿曼航空 运单查询参考"
    },
    "GF": {
      "prefix": "072",
      "iata": "GF",
      "icao": "GFA",
      "cn": "海湾航空",
      "en": "Gulf Air Cargo",
      "page": "awb.html#q=072",
      "portalUrl": "https://fengruizhi.cc/awb.html#q=072",
      "portalName": "海湾航空 运单查询参考"
    },
    "KU": {
      "prefix": "229",
      "iata": "KU",
      "icao": "KAC",
      "cn": "科威特航空",
      "en": "Kuwait Airways",
      "page": "awb.html#q=229",
      "portalUrl": "https://fengruizhi.cc/awb.html#q=229",
      "portalName": "科威特航空 运单查询参考"
    },
    "RJ": {
      "prefix": "512",
      "iata": "RJ",
      "icao": "RJA",
      "cn": "约旦皇家航空",
      "en": "Royal Jordanian Cargo",
      "page": "awb.html#q=512",
      "portalUrl": "https://fengruizhi.cc/awb.html#q=512",
      "portalName": "约旦皇家航空 运单查询参考"
    },
    "FZ": {
      "prefix": "141",
      "iata": "FZ",
      "icao": "FDB",
      "cn": "迪拜航空（flydubai）",
      "en": "flydubai Cargo",
      "page": "awb.html#q=141",
      "portalUrl": "https://fengruizhi.cc/awb.html#q=141",
      "portalName": "迪拜航空（flydubai） 运单查询参考"
    },
    "MS": {
      "prefix": "077",
      "iata": "MS",
      "icao": "MSR",
      "cn": "埃及航空货运",
      "en": "EgyptAir Cargo",
      "page": "carriers/ms.html",
      "portalUrl": "https://fengruizhi.cc/awb.html#q=077",
      "portalName": "埃及航空货运 运单查询参考"
    },
    "AT": {
      "prefix": "147",
      "iata": "AT",
      "icao": "RAM",
      "cn": "摩洛哥皇家航空",
      "en": "Royal Air Maroc Cargo",
      "page": "awb.html#q=147",
      "portalUrl": "https://fengruizhi.cc/awb.html#q=147",
      "portalName": "摩洛哥皇家航空 运单查询参考"
    },
    "KQ": {
      "prefix": "706",
      "iata": "KQ",
      "icao": "KQA",
      "cn": "肯尼亚航空货运",
      "en": "Kenya Airways Cargo",
      "page": "awb.html#q=706",
      "portalUrl": "https://fengruizhi.cc/awb.html#q=706",
      "portalName": "肯尼亚航空货运 运单查询参考"
    },
    "SA": {
      "prefix": "083",
      "iata": "SA",
      "icao": "SAA",
      "cn": "南非航空货运",
      "en": "South African Airways Cargo",
      "page": "awb.html#q=083",
      "portalUrl": "https://fengruizhi.cc/awb.html#q=083",
      "portalName": "南非航空货运 运单查询参考"
    },
    "WB": {
      "prefix": "459",
      "iata": "WB",
      "icao": "RWD",
      "cn": "卢旺达航空",
      "en": "RwandAir Cargo",
      "page": "awb.html#q=459",
      "portalUrl": "https://fengruizhi.cc/awb.html#q=459",
      "portalName": "卢旺达航空 运单查询参考"
    },
    "8V": {
      "prefix": "485",
      "iata": "8V",
      "icao": "ACP",
      "cn": "Astral Aviation（肯尼亚全货机）",
      "en": "Astral Aviation",
      "page": "awb.html#q=485",
      "portalUrl": "https://fengruizhi.cc/awb.html#q=485",
      "portalName": "Astral Aviation（肯尼亚全货机） 运单查询参考"
    },
    "MK": {
      "prefix": "239",
      "iata": "MK",
      "icao": "MAU",
      "cn": "毛里求斯航空",
      "en": "Air Mauritius",
      "page": "awb.html#q=239",
      "portalUrl": "https://fengruizhi.cc/awb.html#q=239",
      "portalName": "毛里求斯航空 运单查询参考"
    },
    "UA": {
      "prefix": "016",
      "iata": "UA",
      "icao": "UAL",
      "cn": "美国联合航空货运",
      "en": "United Airlines Cargo",
      "page": "awb.html#q=016",
      "portalUrl": "https://www.unitedcargo.com/",
      "portalName": "美联航货运官方追踪"
    },
    "DL": {
      "prefix": "006",
      "iata": "DL",
      "icao": "DAL",
      "cn": "达美航空货运",
      "en": "Delta Cargo",
      "page": "awb.html#q=006",
      "portalUrl": "https://www.deltacargo.com/",
      "portalName": "达美货运官方追踪"
    },
    "AC": {
      "prefix": "014",
      "iata": "AC",
      "icao": "ACA",
      "cn": "加拿大航空货运",
      "en": "Air Canada Cargo",
      "page": "awb.html#q=014",
      "portalUrl": "https://www.aircanada.com/cargo/",
      "portalName": "加航货运官方追踪"
    },
    "FX": {
      "prefix": "023",
      "iata": "FX",
      "icao": "FDX",
      "cn": "联邦快递（FedEx Express）",
      "en": "FedEx Express",
      "page": "awb.html#q=023",
      "portalUrl": "https://www.fedex.com/",
      "portalName": "FedEx 官方运单追踪"
    },
    "5X": {
      "prefix": "406",
      "iata": "5X",
      "icao": "UPS",
      "cn": "UPS 联合包裹航空",
      "en": "UPS Airlines",
      "page": "carriers/5x.html",
      "portalUrl": "https://www.ups.com/aircargo/",
      "portalName": "UPS Air Cargo 官方追踪"
    },
    "PO": {
      "prefix": "403",
      "iata": "PO",
      "icao": "PAC",
      "cn": "极地货运航空（Polar Air Cargo）",
      "en": "Polar Air Cargo",
      "page": "awb.html#q=403",
      "portalUrl": "https://fengruizhi.cc/awb.html#q=403",
      "portalName": "极地货运航空（Polar Air Cargo） 运单查询参考"
    },
    "K4": {
      "prefix": "272",
      "iata": "K4",
      "icao": "CKS",
      "cn": "康尼航空 / 卡利塔航空（Kalitta Air）",
      "en": "Kalitta Air",
      "page": "carriers/k4.html",
      "portalUrl": "http://www.kalittaair.com/",
      "portalName": "Kalitta Air 官方门户"
    },
    "N8": {
      "prefix": "416",
      "iata": "N8",
      "icao": "NCR",
      "cn": "美国国家航空（National Airlines）",
      "en": "National Airlines",
      "page": "awb.html#q=416",
      "portalUrl": "https://fengruizhi.cc/awb.html#q=416",
      "portalName": "美国国家航空（National Airlines） 运单查询参考"
    },
    "GB": {
      "prefix": "832",
      "iata": "GB",
      "icao": "ABX",
      "cn": "ABX 航空（ATSG）",
      "en": "ABX Air",
      "page": "awb.html#q=832",
      "portalUrl": "https://fengruizhi.cc/awb.html#q=832",
      "portalName": "ABX 航空（ATSG） 运单查询参考"
    },
    "M6": {
      "prefix": "810",
      "iata": "M6",
      "icao": "AJT",
      "cn": "美捷货运航空（Amerijet）",
      "en": "Amerijet International",
      "page": "awb.html#q=810",
      "portalUrl": "https://fengruizhi.cc/awb.html#q=810",
      "portalName": "美捷货运航空（Amerijet） 运单查询参考"
    },
    "W8": {
      "prefix": "489",
      "iata": "W8",
      "icao": "CJT",
      "cn": "加拿大货运喷气（Cargojet）",
      "en": "Cargojet Airways",
      "page": "awb.html#q=489",
      "portalUrl": "https://fengruizhi.cc/awb.html#q=489",
      "portalName": "加拿大货运喷气（Cargojet） 运单查询参考"
    },
    "GG": {
      "prefix": "576",
      "iata": "GG",
      "icao": "KYE",
      "cn": "Sky Lease Cargo",
      "en": "Sky Lease Cargo",
      "page": "awb.html#q=576",
      "portalUrl": "https://fengruizhi.cc/awb.html#q=576",
      "portalName": "Sky Lease Cargo 运单查询参考"
    },
    "LA": {
      "prefix": "045",
      "iata": "LA",
      "icao": "LAN",
      "cn": "拉塔姆航空（LATAM）",
      "en": "LATAM Airlines",
      "page": "awb.html#q=045",
      "portalUrl": "https://fengruizhi.cc/awb.html#q=045",
      "portalName": "拉塔姆航空（LATAM） 运单查询参考"
    },
    "UC": {
      "prefix": "145",
      "iata": "UC",
      "icao": "LCO",
      "cn": "拉塔姆货运智利（LATAM Cargo Chile）",
      "en": "LATAM Cargo Chile",
      "page": "awb.html#q=145",
      "portalUrl": "https://fengruizhi.cc/awb.html#q=145",
      "portalName": "拉塔姆货运智利（LATAM Cargo Chile） 运单查询参考"
    },
    "M3": {
      "prefix": "549",
      "iata": "M3",
      "icao": "LTG",
      "cn": "拉塔姆货运巴西（LATAM Cargo Brasil）",
      "en": "LATAM Cargo Brasil",
      "page": "awb.html#q=549",
      "portalUrl": "https://fengruizhi.cc/awb.html#q=549",
      "portalName": "拉塔姆货运巴西（LATAM Cargo Brasil） 运单查询参考"
    },
    "AM": {
      "prefix": "139",
      "iata": "AM",
      "icao": "AMX",
      "cn": "墨西哥航空货运",
      "en": "Aeroméxico Cargo",
      "page": "awb.html#q=139",
      "portalUrl": "https://fengruizhi.cc/awb.html#q=139",
      "portalName": "墨西哥航空货运 运单查询参考"
    },
    "6R": {
      "prefix": "873",
      "iata": "6R",
      "icao": "TNO",
      "cn": "AeroUnion 墨西哥货运",
      "en": "AeroUnion",
      "page": "awb.html#q=873",
      "portalUrl": "https://fengruizhi.cc/awb.html#q=873",
      "portalName": "AeroUnion 墨西哥货运 运单查询参考"
    },
    "AV": {
      "prefix": "134",
      "iata": "AV",
      "icao": "AVA",
      "cn": "哥伦比亚航空（Avianca）",
      "en": "Avianca",
      "page": "awb.html#q=134",
      "portalUrl": "https://fengruizhi.cc/awb.html#q=134",
      "portalName": "哥伦比亚航空（Avianca） 运单查询参考"
    },
    "QT": {
      "prefix": "729",
      "iata": "QT",
      "icao": "TPA",
      "cn": "Avianca Cargo（原 Tampa Cargo）",
      "en": "Avianca Cargo",
      "page": "awb.html#q=729",
      "portalUrl": "https://fengruizhi.cc/awb.html#q=729",
      "portalName": "Avianca Cargo（原 Tampa Cargo） 运单查询参考"
    },
    "CM": {
      "prefix": "230",
      "iata": "CM",
      "icao": "CMP",
      "cn": "巴拿马航空（Copa）",
      "en": "Copa Airlines Cargo",
      "page": "awb.html#q=230",
      "portalUrl": "https://fengruizhi.cc/awb.html#q=230",
      "portalName": "巴拿马航空（Copa） 运单查询参考"
    },
    "AR": {
      "prefix": "044",
      "iata": "AR",
      "icao": "ARG",
      "cn": "阿根廷航空",
      "en": "Aerolíneas Argentinas",
      "page": "awb.html#q=044",
      "portalUrl": "https://fengruizhi.cc/awb.html#q=044",
      "portalName": "阿根廷航空 运单查询参考"
    },
    "AD": {
      "prefix": "577",
      "iata": "AD",
      "icao": "AZU",
      "cn": "巴西蔚蓝货运（Azul Cargo）",
      "en": "Azul Cargo Express",
      "page": "awb.html#q=577",
      "portalUrl": "https://fengruizhi.cc/awb.html#q=577",
      "portalName": "巴西蔚蓝货运（Azul Cargo） 运单查询参考"
    },
    "AS": {
      "prefix": "027",
      "iata": "AS",
      "icao": "ASA",
      "cn": "阿拉斯加航空货运",
      "en": "Alaska Air Cargo",
      "page": "awb.html#q=027",
      "portalUrl": "https://fengruizhi.cc/awb.html#q=027",
      "portalName": "阿拉斯加航空货运 运单查询参考"
    },
    "WS": {
      "prefix": "838",
      "iata": "WS",
      "icao": "WJA",
      "cn": "西捷航空货运",
      "en": "WestJet Cargo",
      "page": "awb.html#q=838",
      "portalUrl": "https://fengruizhi.cc/awb.html#q=838",
      "portalName": "西捷航空货运 运单查询参考"
    },
    "MY": {
      "prefix": "259",
      "iata": "MY",
      "icao": "MGE",
      "cn": "Magma Aviation",
      "en": "Magma Aviation",
      "page": "awb.html#q=259",
      "portalUrl": "https://fengruizhi.cc/awb.html#q=259",
      "portalName": "Magma Aviation 运单查询参考"
    },
    "CA": {
      "prefix": "999",
      "iata": "CA",
      "icao": "CAO",
      "cn": "中国国际航空 / 国货航",
      "en": "Air China / Air China Cargo",
      "page": "carriers/ca.html",
      "portalUrl": "https://www.airchinacargo.com/",
      "portalName": "国货航官方运单查询",
      "channel": "aggregator_51"
    },
    "CK": {
      "prefix": "112",
      "iata": "CK",
      "icao": "CKK",
      "cn": "中国货运航空（中货航）",
      "en": "China Cargo Airlines",
      "page": "carriers/mu-ck.html",
      "portalUrl": "https://eal-ceair.com/",
      "portalName": "东航物流 / 中货航官方查询",
      "channel": "aggregator_51"
    },
    "HU": {
      "prefix": "880",
      "iata": "HU",
      "icao": "CHH",
      "cn": "海南航空 / 海航货运",
      "en": "Hainan Airlines Cargo",
      "page": "carriers/hu-y8.html",
      "portalUrl": "http://www.hnacargo.com/Portal/AwbSearch.aspx",
      "portalName": "海航货运官方运单查询",
      "channel": "aggregator_51"
    },
    "Y8": {
      "prefix": "871",
      "iata": "Y8",
      "icao": "YZR",
      "cn": "金鹏航空",
      "en": "Suparna Airlines",
      "page": "carriers/hu-y8.html",
      "portalUrl": "http://www.yzr.com.cn/",
      "portalName": "金鹏航空官方运单查询",
      "channel": "aggregator_51"
    },
    "O3": {
      "prefix": "921",
      "iata": "O3",
      "icao": "CSS",
      "cn": "顺丰航空",
      "en": "SF Airlines",
      "page": "carriers/o3.html",
      "portalUrl": "https://www.sf-airlines.com/track/index.html",
      "portalName": "顺丰航空官方运单查询",
      "channel": "aggregator_51"
    }
  };

  var KNOWN_NON_GREEN_PREFIXES = {
    "781": "MU 中国东方航空（781 客机前缀暂未开放，东航物流主单 112 已支持）",
    "784": "CZ 中国南方航空 / 南航物流",
    "876": "3U 四川航空 / 川航物流",
    "619": "JG 京东航空",
    "860": "YG 圆通航空",
    "804": "CF 中国邮政航空",
    "018": "HO 吉祥航空",
    "731": "MF 厦门航空",
    "479": "ZH 深圳航空",
    "324": "SC 山东航空",
    "774": "FM 上海航空",
    "898": "JD 首都航空",
    "826": "GS 天津航空",
    "891": "GJ 长龙航空",
    "866": "BK 奥凯航空",
    "859": "8L 祥鹏航空",
    "811": "EU 成都航空",
    "833": "KY 昆明航空",
    "836": "NS 河北航空",
    "822": "KN 中国联合航空",
    "987": "G5 华夏航空",
    "865": "QW 青岛航空",
    "886": "AQ 九元航空",
    "783": "UQ 乌鲁木齐航空",
    "848": "PN 西部航空",
    "883": "TV 西藏航空",
    "893": "GT 桂林航空"
  };

  var ICAO_TO_IATA = {
    "CLX": "CV",
    "ICV": "C8",
    "UAE": "EK",
    "THY": "TK",
    "CAL": "CI",
    "DHK": "D0",
    "BCS": "QY",
    "CCA": "CA",
    "CAO": "CA",
    "CES": "MU",
    "CKK": "CK",
    "CSN": "CZ",
    "CSS": "O3",
    "CHH": "HU",
    "YZR": "Y8",
    "CSC": "3U",
    "CPA": "CX",
    "EVA": "BR",
    "SIA": "SQ",
    "KAL": "KE",
    "AZP": "KJ",
    "ANA": "NH",
    "NCA": "KZ",
    "DLH": "LH",
    "GEC": "LH",
    "BAW": "BA",
    "IBE": "IB",
    "EIN": "EI",
    "AAL": "AA",
    "QTR": "QR",
    "ETD": "EY",
    "SVA": "SV",
    "ETH": "ET",
    "GTI": "5Y",
    "JDL": "JI",
    "HYT": "YG",
    "CYZ": "CF",
    "DKH": "HO",
    "CXA": "MF",
    "CSZ": "ZH",
    "CDG": "SC",
    "CSH": "FM",
    "CBJ": "JD",
    "GCR": "GS",
    "CDC": "GJ",
    "HKC": "RH",
    "AHK": "LD",
    "CRK": "HX",
    "AMU": "NX",
    "SJX": "JX",
    "OKA": "BK",
    "LKE": "8L",
    "UEA": "EU",
    "KNA": "KY",
    "HBH": "NS",
    "CUA": "KN",
    "HXA": "G5",
    "JAL": "JL",
    "AAR": "OZ",
    "APZ": "YP",
    "THA": "TG",
    "MAS": "MH",
    "HVN": "VN",
    "VJC": "VJ",
    "QFA": "QF",
    "ANZ": "NZ",
    "PAL": "PR",
    "CEB": "5J",
    "GIA": "GA",
    "AIC": "AI",
    "IGO": "6E",
    "ALK": "UL",
    "TGW": "TR",
    "AXM": "AK",
    "RBA": "BI",
    "PIA": "PK",
    "BBC": "BG",
    "UZB": "HY",
    "KZR": "KC",
    "MGL": "OM",
    "MXD": "OD",
    "LNI": "JT",
    "AFR": "AF",
    "KLM": "KL",
    "MPH": "KL",
    "CMA": "2C",
    "SWR": "LX",
    "AUA": "OS",
    "BEL": "SN",
    "FIN": "AY",
    "SAS": "SK",
    "ITY": "AZ",
    "LOT": "LO",
    "VIR": "VS",
    "TAP": "TP",
    "AEA": "UX",
    "CFG": "DE",
    "NOS": "NO",
    "ICE": "FI",
    "AEE": "A3",
    "TAY": "3V",
    "MNB": "MB",
    "KZU": "GO",
    "AZG": "7L",
    "AFL": "SU",
    "SBI": "S7",
    "DHX": "ES",
    "ICL": "5C",
    "ELY": "LY",
    "OMA": "WY",
    "GFA": "GF",
    "KAC": "KU",
    "RJA": "RJ",
    "FDB": "FZ",
    "MSR": "MS",
    "RAM": "AT",
    "KQA": "KQ",
    "SAA": "SA",
    "RWD": "WB",
    "ACP": "8V",
    "MAU": "MK",
    "UAL": "UA",
    "DAL": "DL",
    "ACA": "AC",
    "FDX": "FX",
    "UPS": "5X",
    "PAC": "PO",
    "CKS": "K4",
    "NCR": "N8",
    "ABX": "GB",
    "AJT": "M6",
    "CJT": "W8",
    "KYE": "GG",
    "LAN": "LA",
    "LCO": "UC",
    "LTG": "M3",
    "AMX": "AM",
    "TNO": "6R",
    "AVA": "AV",
    "TPA": "QT",
    "CMP": "CM",
    "ARG": "AR",
    "AZU": "AD",
    "ASA": "AS",
    "WJA": "WS",
    "MGE": "MY"
  };

  var STATIC_MAIL_TEMPLATES = {
    departed: {
      mawb: '172-48291036',
      carrierCode: 'CV',
      route: ['HKG', 'LUX', 'FRA'],
      totalPieces: 4,
      weightKg: 1860,
      firstFlight: 'CV9733',
      secondFlight: 'CV7104',
      secondStatus: 'RFS Confirmed',
      physicalDeparted: true,
      physicalAtd: '12/19 13:42',
      elapsedSinceAtdMin: 95,
      hasRcs: true,
      hasDep: true,
      depFlight: 'CV9733',
      depPieces: 4,
      sentAt: '12/19 15:17 (东八区)',
      summaryCn: 'HKG 货站收运 4 件 / 1860 KG 与当班 CV9733 DEP 出运件数 4/4 完全闭合，无分批滞留；二程 LUX -> FRA 卡车航班 CV7104 已确认衔接。'
    },
    split: {
      mawb: '176-62048151',
      carrierCode: 'EK',
      route: ['PVG', 'DWC', 'FRA'],
      totalPieces: 10,
      weightKg: 2650,
      firstFlight: 'EK9873',
      secondFlight: 'EK9903',
      secondStatus: 'Queued',
      physicalDeparted: true,
      physicalAtd: '12/19 05:48',
      elapsedSinceAtdMin: 75,
      hasRcs: true,
      hasDep: true,
      depFlight: 'EK9873',
      depPieces: 6,
      sentAt: '12/19 07:03 (东八区)',
      summaryCn: '总单于 PVG 收运 10 件 / 2650 KG，但首段 EK9873 仅刷出 6 件 (1590 KG) DEP 离港报文，余 4 件滞留 PVG 待改配后续航班；二程 EK9903 处于 Queued 排队中。'
    },
    offloaded: {
      mawb: '235-39482100',
      carrierCode: 'TK',
      route: ['PVG', 'IST', 'GRU'],
      totalPieces: 2,
      weightKg: 760,
      firstFlight: 'TK6329',
      secondFlight: 'TK6511',
      secondStatus: 'Queued',
      physicalDeparted: true,
      physicalAtd: '12/19 15:45',
      elapsedSinceAtdMin: 155,
      hasRcs: true,
      hasDep: false,
      depFlight: '',
      depPieces: 0,
      sentAt: '12/19 18:20 (东八区)',
      summaryCn: 'PVG 货站已于 11:10 收运 2 件 / 760 KG，但首段预订航班 TK6329 实际起飞已满 155 分钟（超过 120 分钟回传宽限期），官网仍未见 DEP 离港节点，建议立即联系交单代理核实舱位是否被拉下。'
    }
  };

  function getTodayUtc8Key() {
    var bj = new Date(Date.now() + 8 * 3600 * 1000);
    var y = bj.getUTCFullYear();
    var m = String(bj.getUTCMonth() + 1).padStart(2, '0');
    var day = String(bj.getUTCDate()).padStart(2, '0');
    return y + '-' + m + '-' + day;
  }

  function normalizeFullwidthAwbText(raw) {
    return String(raw || '')
      .replace(/[０-９]/g, function (ch) { return String.fromCharCode(ch.charCodeAt(0) - 0xFEE0); })
      .replace(/[－—–−﹣]/g, '-')
      .replace(/\u3000/g, ' ');
  }

  function maskMawbForWebReceipt(formatted) {
    var s = String(formatted || '');
    var m = s.match(/^(\d{3})-(\d{4})(\d{4})$/);
    if (!m) return s;
    return m[1] + '-****' + m[3];
  }

  function normalizeFlightNo(raw) {
    var clean = String(raw || '').trim().toUpperCase().replace(/\s+/g, '');
    var m = clean.match(/^([A-Z]{3})(\d{1,4}[A-Z]?)$/);
    if (m && ICAO_TO_IATA[m[1]]) {
      return ICAO_TO_IATA[m[1]] + m[2];
    }
    return clean;
  }

  function validateMawb(raw) {
    var token = normalizeFullwidthAwbText(raw).trim();
    if (!/^(?:\d+|\d{3}(?:[ \t]*-[ \t]*|[ \t]+)\d{4}(?:[ \t]+\d{4})?|\d{3}(?:[ \t]*-[ \t]*|[ \t]+)\d+)$/.test(token)) {
      return { rawToken: token, validFormat: false, reason: '格式错误，请输入 11 位主单号（支持 172-48291036 / 172 48291036 / 172-4829 1036 / 17248291036）。' };
    }
    var digits = token.replace(/[ \t-]/g, '');
    if (digits.length < 3) {
      return {
        rawToken: token,
        validFormat: false,
        prefix: digits,
        reason: '位数不足（需 3 位前缀 + 8 位单号，共 11 位数字）'
      };
    }
    var prefix = digits.slice(0, 3);
    var green = GREEN_CARRIERS[prefix] || null;
    var nonGreenName = KNOWN_NON_GREEN_PREFIXES[prefix] || null;

    if (digits.length !== 11) {
      return {
        rawToken: token,
        validFormat: false,
        prefix: prefix,
        isGreenLight: Boolean(green),
        carrier: green,
        otherCarrierName: nonGreenName,
        reason: '长度须为 11 位数字（当前为 ' + digits.length + ' 位）'
      };
    }

    var serial7 = digits.slice(3, 10);
    var checkDigit = Number(digits.slice(10, 11));
    var expectedCheck = Number(serial7) % 7;
    var formatted = prefix + '-' + digits.slice(3);
    var expectedFormatted = prefix + '-' + serial7 + String(expectedCheck);
    var mod7Ok = checkDigit === expectedCheck;

    if (!green) {
      var rejectMsg = nonGreenName
        ? (nonGreenName.indexOf('（') !== -1 && nonGreenName.indexOf('暂未开放') !== -1
            ? nonGreenName
            : nonGreenName + '（因航司接口限制暂未开放；大陆航司目前已开放 999 · 112 · 880 · 871 · 921）')
        : '未识别前缀 ' + prefix + '（目前支持 117 家外资/港澳台航司及大陆 999 · 112 · 880 · 871 · 921 五家航司）';
      return {
        rawToken: token,
        validFormat: true,
        prefix: prefix,
        serial8: digits.slice(3),
        formatted: formatted,
        mod7Ok: mod7Ok,
        expectedFormatted: expectedFormatted,
        isGreenLight: false,
        carrier: null,
        otherCarrierName: nonGreenName,
        reason: rejectMsg
      };
    }

    if (!mod7Ok) {
      return {
        rawToken: token,
        validFormat: true,
        prefix: prefix,
        serial8: digits.slice(3),
        formatted: formatted,
        mod7Ok: false,
        expectedFormatted: expectedFormatted,
        isGreenLight: true,
        carrier: green,
        otherCarrierName: null,
        reason: '第 11 位校验码有误（Mod 7 应为 ' + expectedFormatted + '）'
      };
    }

    return {
      rawToken: token,
      validFormat: true,
      prefix: prefix,
      serial8: digits.slice(3),
      formatted: formatted,
      mod7Ok: true,
      expectedFormatted: expectedFormatted,
      isGreenLight: true,
      carrier: green,
      otherCarrierName: null,
      reason: green.iata + ' ' + green.cn + ' · Mod 7 校验通过'
    };
  }

  function parseBatchAwbInput(rawText) {
    var text = normalizeFullwidthAwbText(rawText).trim();
    if (!text) return { tokens: [], validItems: [], invalidItems: [] };

    // 兼容货代常见写法：172-48291036 / 172 - 48291036 / 172 48291036 / 172-4829 1036 / 172 4829 1036
    var normalized = text
      .replace(/(^|[\n,;/|，；、\s])(\d{3})(?:[ \t]*-[ \t]*|[ \t]+)(\d{4})[ \t]+(\d{4})(?=$|[\n,;/|，；、\s])/g, '$1$2-$3$4')
      .replace(/(^|[\n,;/|，；、\s])(\d{3})(?:[ \t]*-[ \t]*|[ \t]+)(\d{8})(?=$|[\n,;/|，；、\s])/g, '$1$2-$3');

    var rough = normalized
      .split(/[\n,;/|，；、\s]+/)
      .map(function (s) { return s.trim(); })
      .filter(Boolean);

    var seen = {};
    var tokens = [];
    var validItems = [];
    var invalidItems = [];

    rough.forEach(function (tok) {
      var res = validateMawb(tok);
      var dedupKey = res.formatted || tok;
      if (seen[dedupKey]) return;
      seen[dedupKey] = true;
      tokens.push(res);
      if (res.validFormat && res.isGreenLight && res.mod7Ok) {
        validItems.push(res);
      } else {
        invalidItems.push(res);
      }
    });

    if (validItems.length + invalidItems.length !== tokens.length) {
      throw new Error('批量主单解析分母校验失败');
    }

    return {
      tokens: tokens,
      validItems: validItems,
      invalidItems: invalidItems
    };
  }

  function flightCode(value) {
    var code = normalizeFlightNo(value);
    return /^(?:[A-Z]{2,3}|[A-Z]\d|\d[A-Z])\d{1,4}[A-Z]?$/.test(code) ? code : '';
  }

  function pieceCount(value) {
    if (typeof value !== 'number' && !(typeof value === 'string' && /^\d+$/.test(value.trim()))) return null;
    var n = Number(value);
    return Number.isSafeInteger(n) && n > 0 ? n : null;
  }

  function evaluateDualLockState(item) {
    var firstFlt = flightCode(item.firstFlight);
    var depFlt = flightCode(item.depFlight);
    var totalPcs = pieceCount(item.totalPieces);
    var depPcs = pieceCount(item.depPieces);
    var elapsed = Number(item.elapsedSinceAtdMin);
    var airborne = item.physicalDeparted === true && !!firstFlt;
    var flightVerdict = airborne
      ? firstFlt + ' 已起飞' + (item.physicalAtd ? ' · ATD ' + item.physicalAtd : '')
      : (firstFlt ? firstFlt + ' · ' : '') + (item.physicalEtd ? '预计 ETD ' + item.physicalEtd : '实际起飞待核实');

    function pending(reason) {
      return {
        state: airborne ? 'pending_dep' : 'pending',
        tone: 'warn',
        badgeText: '待核实',
        mailTag: '[待确认]',
        flightVerdict: flightVerdict,
        cargoVerdict: reason,
        ruleNote: '货物状态待核实。' + reason
      };
    }

    if (item.mod7Valid === false) return pending('主单校验位有误，请核对原单。');
    if (item.hasDep === true) {
      if (!airborne) return pending('尚未核实首段航班及其实际起飞。');
      if (!depFlt || depFlt !== firstFlt) return pending('DEP 航班缺失或与首段航班不符。');
      if (!totalPcs || !depPcs || depPcs > totalPcs) return pending('总件数或 DEP 件数缺失、无效或互相矛盾。');
      if (depPcs < totalPcs) {
        return {
          state: 'split',
          tone: 'warn',
          badgeText: '分批起飞 (' + depPcs + '/' + totalPcs + ' 件)',
          mailTag: '[分批起飞]',
          flightVerdict: flightVerdict,
          cargoVerdict: '本班已确认 ' + depPcs + '/' + totalPcs + ' 件（余 ' + (totalPcs - depPcs) + ' 件待核）',
          ruleNote: '同航班 DEP 件数少于总件数，剩余货物动态待核实。'
        };
      }
      return {
        state: 'departed',
        tone: 'ok',
        badgeText: '已起飞',
        mailTag: '[起飞通知]',
        flightVerdict: flightVerdict,
        cargoVerdict: '已出 DEP · ' + firstFlt + '（' + depPcs + '/' + totalPcs + ' 件已装机）',
        ruleNote: '航班实际起飞且官网已出同航班足额 DEP。'
      };
    }

    if (airborne) {
      if (item.hasDep === false && item.hasRcs === true && Number.isFinite(elapsed) && elapsed >= 120) {
        return {
          state: 'offloaded',
          tone: 'err',
          badgeText: '疑似拉货',
          mailTag: '[拉货提醒]',
          flightVerdict: flightVerdict + ' · 已过 ' + elapsed + ' 分钟',
          cargoVerdict: '已见 RCS，起飞满 2 小时仍未见 DEP',
          ruleNote: '请核实离港报文是否延迟、货物是否改配。'
        };
      }
      return pending('未核实同航班 DEP，无法确认货物离港。');
    }
    if (item.hasRcs !== true) return pending('未核实收货或离港记录，请查询航司最新状态。');
    return {
      state: 'rcs',
      tone: 'info',
      badgeText: '已收货',
      mailTag: '[货物状态]',
      flightVerdict: flightVerdict,
      cargoVerdict: '已收货进仓 (RCS)' + (firstFlt ? ' · ' + firstFlt : ''),
      ruleNote: '已见收货记录，尚未核实货物离港。'
    };
  }

  function parseRawCargoPayloadDeterministic(rawText) {
    var text = normalizeFullwidthAwbText(rawText).trim();
    if (!text) {
      throw new Error('请输入有效的航司原始运单报文文本。');
    }

    var mawbRe = /(?:^|\D)(\d{3})[-\s]?(\d{8})(?!\d)/g;
    var mawbMatch = null;
    var firstAnyMawb = null;
    var mm;
    while ((mm = mawbRe.exec(text)) !== null) {
      if (!firstAnyMawb) firstAnyMawb = mm;
      if (GREEN_CARRIERS[mm[1]]) {
        mawbMatch = mm;
        break;
      }
    }
    if (!mawbMatch) {
      if (firstAnyMawb) {
        var chk = validateMawb(firstAnyMawb[1] + firstAnyMawb[2]);
        throw new Error(chk.reason || '该主单前缀暂不在支持范围内。');
      }
      throw new Error('未识别到当前支持的 11 位航司主单号（支持外资/港澳台航司及大陆 999 · 112 · 880 · 871 · 921 五家航司）。');
    }

    var fullDigits = mawbMatch[1] + mawbMatch[2];
    var mawbCheck = validateMawb(fullDigits);
    var carrier = GREEN_CARRIERS[mawbMatch[1]];

    var originMatch = text.match(/Origin:\s*([A-Z]{3})/i);
    var transitMatch = text.match(/Transit:\s*([A-Z]{3})/i);
    var destMatch = text.match(/Destination:\s*([A-Z]{3})/i);
    var route = [];
    if (originMatch && destMatch) {
      route.push(originMatch[1].toUpperCase());
      if (transitMatch) route.push(transitMatch[1].toUpperCase());
      route.push(destMatch[1].toUpperCase());
    } else {
      var arrowRoute = text.match(/\b([A-Z]{3})\s*(?:->|→|-)\s*([A-Z]{3})(?:\s*(?:->|→|-)\s*([A-Z]{3}))?\b/);
      if (arrowRoute) {
        route = [arrowRoute[1], arrowRoute[2]].concat(arrowRoute[3] ? [arrowRoute[3]] : []);
      } else {
        var impRoute = text.match(/(?:^|\D)\d{3}[-\s]?\d{8}\s*([A-Z]{3})([A-Z]{3})(?=\/|\s|$)/);
        if (impRoute) route = [impRoute[1], impRoute[2]];
      }
    }

    // 只从总单或收货记录取分母。DEP 行上的件重仅代表该次离港。
    // 同行报文也要分开，例如 “... ATD 12/20 12:00 DEP CA1234 6 PCS”。
    var lines = text.split(/[\r\n;；]+|(?<=\d{2}:\d{2})[ \t]+(?=DEP\b)/i);
    var depLines = lines.filter(function (s) { return /\bDEP\b/i.test(s); });
    var nonDepText = lines.filter(function (s) { return !/\bDEP\b/i.test(s); }).join('\n');

    // 排除英文编号缩写（Flight No. / AWB No: / No.1），仅匹配真实否定与待定短语
    function stripNumberAbbrev(line) {
      return String(line || '')
        .replace(/\b(?:Flight|Flt|AWB|MAWB|HAWB|Serial|Ref|Reference|Item|Line|Seq|Container|ULD|Seal|Doc|Document)\s+No\.?(?=\s|[:#-]|\d|[A-Z])/gi, ' ')
        .replace(/\bNo\.(?=\s*(?:[:#-]|\d|[A-Z]{2}\d))/gi, ' ');
    }
    var negativeRe = /\bno\s+(?:dep|departure|rcs|man|manifest|atd|record|records|data|flight|update|status|info)\b|^\s*no\s+dep\b|\bdep\s*[:=]?\s*(?:no|none|nil|false|0|n\/a|pending|missing)\b|\b(?:not|without|missing|cancelled|canceled|false|none|unavailable|unknown|denied|absent|rejected|reversed|revoked|nil)\b|\b(?:pending|awaiting)(?:\s+(?:dep|departure|rcs|atd|manifest|flight|confirmation))?\b|未见|无记录|未出|未收到|待确认|未查到|没有|暂无|取消|(?:无|未|待|否认)\s*(?:RCS|DEP|起飞|离港|收货)|(?:RCS|DEP)\s*[:：]?\s*(?:无|未|待)/i;
    function negated(line) {
      return negativeRe.test(stripNumberAbbrev(line));
    }

    var hasRcs = lines.some(function (line) {
      return /\bRCS\b|Received from Shipper|Freight Accepted|Freight Received/i.test(line) && !negated(line);
    });
    var pcsUnitRe = '(?:PCS|PIECES?|PC|件)';
    var totalRe = new RegExp('\\bTotal\\s+(?:Consignment|Pieces|Shipment)\\s*[:=]?\\s*(\\d+)\\s*' + pcsUnitRe + '(?![a-zA-Z])(?:\\s*\\/\\s*(\\d+(?:\\.\\d+)?)\\s*KGS?\\b)?', 'i');
    var totalMatch = nonDepText.match(totalRe);
    if (!totalMatch) {
      var impHdr = nonDepText.match(/(?:^|\D)\d{3}[-\s]?\d{8}[A-Z]{6}\/T(\d+)K(\d+(?:\.\d+)?)\b/i);
      if (impHdr) totalMatch = impHdr;
    }
    if (!totalMatch && hasRcs) {
      var rcsLine = lines.find(function (s) {
        return (/\bRCS\b|Received from Shipper|Freight Accepted|Freight Received/i.test(s)) && !negated(s) && !/\bDEP\b/i.test(s);
      });
      if (rcsLine) {
        var rcsPcsRe = new RegExp('(?:^|[\\s,:])(\\d+)\\s*' + pcsUnitRe + '(?![a-zA-Z])(?:\\s*\\/\\s*(\\d+(?:\\.\\d+)?)\\s*KGS?\\b)?', 'i');
        totalMatch = rcsLine.match(rcsPcsRe) || rcsLine.match(/\/T(\d+)K(\d+(?:\.\d+)?)\b/i);
      }
    }
    var totalPieces = totalMatch ? pieceCount(totalMatch[1]) : null;
    var weightKg = totalMatch && Number(totalMatch[2]) > 0 ? Number(totalMatch[2]) : null;

    // DEP 不得反过来充当首段航班证据；先过滤掉否定行，再按首段航班归口核对。
    var fltRegex = new RegExp('\\b' + carrier.iata + '\\d{1,4}[A-Z]?\\b', 'gi');
    var fltHits = Array.from(new Set((nonDepText.match(fltRegex) || []).map(normalizeFlightNo)));
    var firstFlight = fltHits[0] || '';
    var secondFlight = fltHits[1] || '';
    var secondStatus = secondFlight && /\bQueued\b/i.test(nonDepText) ? 'Queued' : '';

    var activeDepLines = depLines.filter(function (line) { return !negated(line); });
    var hasDep = activeDepLines.length > 0;
    var depLine = '';
    if (activeDepLines.length === 1) {
      depLine = activeDepLines[0];
    } else if (activeDepLines.length > 1 && firstFlight) {
      // 中转联程报文可能同时含首段与二程 DEP（如 CA1398 与 CA931）；仅当命中首段航班的有效 DEP 行唯一时采用该行
      var firstFltDepLines = activeDepLines.filter(function (line) {
        var afterDep = line.split(/\bDEP\b/i)[1] || line;
        var codes = (afterDep.match(/\b(?:[A-Z]{2,3}|[A-Z]\d|\d[A-Z])\d{1,4}[A-Z]?\b/gi) || []).map(normalizeFlightNo);
        return codes.indexOf(firstFlight) !== -1;
      });
      if (firstFltDepLines.length === 1) {
        depLine = firstFltDepLines[0];
      }
    }

    var depMarkers = depLine ? (depLine.match(/\bDEP\b/gi) || []) : [];
    var depPieces = null;
    var depFlight = '';
    if (hasDep && depLine && depMarkers.length === 1) {
      var preDepText = depLine.split(/\bDEP\b/i)[0] || '';
      var eventText = depLine.split(/\bDEP\b/i)[1] || '';
      var depFlights = eventText.match(/\b(?:[A-Z]{2,3}|[A-Z]\d|\d[A-Z])\d{1,4}[A-Z]?\b/gi) || [];
      if (!depFlights.length && preDepText) {
        depFlights = preDepText.match(/\b(?:[A-Z]{2,3}|[A-Z]\d|\d[A-Z])\d{1,4}[A-Z]?\b/gi) || [];
      }
      var uniqDepFlights = Array.from(new Set(depFlights.map(flightCode).filter(Boolean)));
      if (uniqDepFlights.length === 1) depFlight = uniqDepFlights[0];

      // “6/10 PCS” 只取已离港的 6 件，分母必须与独立的总单记录一致。
      var fracRe = new RegExp('(?:^|[\\s:/])(\\d+)\\s*(?:\\/|of)\\s*(\\d+)\\s*' + pcsUnitRe + '(?![a-zA-Z])', 'i');
      var singleRe = new RegExp('(?:^|[\\s:,/])(\\d+)\\s*' + pcsUnitRe + '(?![a-zA-Z])', 'i');
      var impDepMatch = eventText.match(/\/(?:T|P)(\d+)K\d+(?:\.\d+)?\b/i);
      var pcsHits = eventText.match(new RegExp(pcsUnitRe + '(?![a-zA-Z])', 'gi')) || [];
      var fraction = eventText.match(fracRe);
      var single = eventText.match(singleRe);
      var ambiguous = /\b(?:RCS|Total|MAN|ARR)\b/i.test(eventText) || (pcsHits.length > 1);
      if (!ambiguous && fraction && Number(fraction[2]) === totalPieces) {
        depPieces = pieceCount(fraction[1]);
      } else if (!ambiguous && single && pcsHits.length === 1 && !new RegExp('(?:\\/|\\bof)\\s*\\d+\\s*' + pcsUnitRe + '(?![a-zA-Z])', 'i').test(eventText)) {
        depPieces = pieceCount(single[1]);
      } else if (!ambiguous && pcsHits.length === 0 && impDepMatch) {
        depPieces = pieceCount(impDepMatch[1]);
      }
    }

    var atdLines = nonDepText.split('\n').filter(function (line) { return /\bATD\b/i.test(line) && !negated(line); });
    var atdLine = '';
    if (atdLines.length === 1) {
      atdLine = atdLines[0];
    } else if (atdLines.length > 1 && firstFlight) {
      var firstAtd = atdLines.filter(function (line) {
        var codes = (line.match(/\b(?:[A-Z]{2,3}|[A-Z]\d|\d[A-Z])\d{1,4}[A-Z]?\b/gi) || []).map(normalizeFlightNo);
        return codes.indexOf(firstFlight) !== -1;
      });
      if (firstAtd.length === 1) atdLine = firstAtd[0];
    }
    var atdFlights = (atdLine.match(/\b(?:[A-Z]{2,3}|[A-Z]\d|\d[A-Z])\d{1,4}[A-Z]?\b/gi) || []).map(normalizeFlightNo);
    var atdMatch = atdLine.match(/\bATD\)?[ \t:]*((?:\d{4}-\d\d-\d\d|\d\d\/\d\d)[ T](?:[01]\d|2[0-3]):[0-5]\d)\b/i);
    var etdMatch = nonDepText.match(/\bETD[ \t:]*([0-9]{2}\/[0-9]{2} [0-9]{2}:[0-9]{2})/i);
    var elapsedMatch = nonDepText.match(/elapsed\s+(\d+)\s*min/i);
    var atdForFirst = atdFlights.length ? atdFlights.every(function (code) { return code === firstFlight; }) : fltHits.length === 1;
    var physicalDeparted = !!atdMatch && !!firstFlight && atdForFirst && !negated(atdLine) && !/Not Departed/i.test(nonDepText);
    var elapsedSinceAtdMin = physicalDeparted && elapsedMatch ? Number(elapsedMatch[1]) : null;

    var parsed = {
      mawb: mawbCheck.formatted,
      mod7Valid: mawbCheck.mod7Ok,
      carrierCode: carrier.iata,
      route: route,
      totalPieces: totalPieces,
      weightKg: weightKg,
      firstFlight: firstFlight,
      secondFlight: secondFlight,
      secondStatus: secondStatus,
      physicalDeparted: physicalDeparted,
      physicalAtd: physicalDeparted ? atdMatch[1] : '',
      physicalEtd: etdMatch ? etdMatch[1] : '',
      elapsedSinceAtdMin: elapsedSinceAtdMin,
      hasRcs: hasRcs,
      hasDep: hasDep,
      depFlight: depFlight,
      depPieces: depPieces,
      sentAt: ''
    };
    return finalizeCargoStatus(parsed, 'deterministic-local-v4');
  }

  function finalizeCargoStatus(parsed, engine) {
    var verdict = evaluateDualLockState(parsed);
    parsed.isSplitShipment = verdict.state === 'split';
    parsed.summaryCn = verdict.flightVerdict + '。' + verdict.cargoVerdict;
    return { parsed: parsed, verdict: verdict, engine: engine };
  }

  function escapeHtml(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function buildPureOperationalEmailHtml(item, toEmail) {
    var verdict = evaluateDualLockState(item);
    var carrier = CARRIER_BY_IATA[item.carrierCode] || GREEN_CARRIERS[String(item.mawb || '').slice(0, 3)];
    if (!carrier) throw new Error('航司信息待核实');
    var routeStr = (item.route || []).join(' -> ') || '航线待核实';
    var recipient = toEmail || 'ops@forwarder.com';
    var pending = verdict.state === 'pending' || verdict.state === 'pending_dep';
    var subject = [verdict.mailTag, item.mawb, item.route && item.route.length ? '(' + routeStr + ')' : '',
      item.firstFlight, verdict.badgeText].filter(Boolean).join(' ');

    return (
      '<div class="tk-mail-header">' +
        '<div class="tk-mail-meta-row">' +
          '<span><strong>发件人：</strong>空运起飞通知 &lt;notify@track.fengruizhi.cc&gt;</span>' +
          '<span><strong>时间：</strong>' + escapeHtml(item.sentAt || '未提供') + '</span>' +
        '</div>' +
        '<div class="tk-mail-meta-row">' +
          '<span><strong>收件人：</strong>' + escapeHtml(recipient) + '</span>' +
          '<span class="tk-state-badge tone-' + escapeHtml(verdict.tone) + '">' + escapeHtml(verdict.badgeText) + '</span>' +
        '</div>' +
        '<div class="tk-mail-subject">邮件主题：' + escapeHtml(subject) + '</div>' +
      '</div>' +
      '<div class="tk-mail-body">' +
        '<div class="tk-mail-dual-grid">' +
          '<div class="tk-mail-col">' +
            '<span class="tk-mail-col-label">航班动态</span>' +
            '<span class="tk-mail-col-val">' + escapeHtml(verdict.flightVerdict) + '</span>' +
          '</div>' +
          '<div class="tk-mail-col">' +
            '<span class="tk-mail-col-label">运单状态</span>' +
            '<span class="tk-mail-col-val tone-' + escapeHtml(verdict.tone) + '">' + escapeHtml(verdict.cargoVerdict) + '</span>' +
          '</div>' +
        '</div>' +
        '<table class="tk-mail-table" aria-label="运单状态明细">' +
          '<tbody>' +
            '<tr><th>主单号与航司</th><td><strong>' + escapeHtml(item.mawb) + '</strong> · ' + escapeHtml(carrier.cn) + ' (' + escapeHtml(carrier.iata) + ')</td></tr>' +
            '<tr><th>航线与件重</th><td><code>' + escapeHtml(routeStr) + '</code> · 总单 ' + escapeHtml(pieceCount(item.totalPieces) ? item.totalPieces + ' 件' : '件数待核实') + ' / ' + escapeHtml(item.weightKg > 0 ? item.weightKg + ' KG' : '重量待核实') + (item.secondFlight ? '（二程 <code>' + escapeHtml(item.secondFlight) + '</code> ' + escapeHtml(item.secondStatus || '待核实') + '）' : '') + '</td></tr>' +
            '<tr><th>状态说明</th><td>' + escapeHtml(pending ? verdict.ruleNote : (item.summaryCn || verdict.ruleNote)) + '</td></tr>' +
          '</tbody>' +
        '</table>' +
        '<div class="tk-mail-pure-foot">' +
          '<div class="tk-mail-pure-links">' +
            '<a href="' + escapeHtml(carrier.page) + '">查看站内 ' + escapeHtml(carrier.iata) + ' 时刻专馆 →</a>' +
            '<a href="' + escapeHtml(carrier.portalUrl) + '" target="_blank" rel="noopener noreferrer">直达 ' + escapeHtml(carrier.portalName) + ' ↗</a>' +
          '</div>' +
        '</div>' +
      '</div>'
    );
  }

  function initBrowserUi() {
    if (typeof document === 'undefined') return;
    var form = document.getElementById('tk-delegate-form');
    if (!form) return;

    if (typeof HTMLDialogElement !== 'undefined' && !('closedBy' in HTMLDialogElement.prototype)) {
      Array.prototype.slice.call(document.querySelectorAll('dialog[closedby="any"]')).forEach(function (dlg) {
        dlg.addEventListener('click', function (ev) {
          if (ev.target !== dlg) return;
          var r = dlg.getBoundingClientRect();
          var inside = r.top <= ev.clientY && ev.clientY <= r.top + r.height &&
                       r.left <= ev.clientX && ev.clientX <= r.left + r.width;
          if (!inside) dlg.close();
        });
      });
    }

    var isLocalPreview = typeof window !== 'undefined' && window.location.protocol === 'file:';
    var isHttpMode = typeof window !== 'undefined' && /^https?:$/i.test(window.location.protocol);

    // 同步移动端导航右侧渐变遮罩
    (function bindNavScrollMask() {
      var nav = document.querySelector('.site-nav');
      if (!nav) return;
      var syncMask = function () {
        var atEnd = nav.scrollWidth <= nav.clientWidth + 3 || nav.scrollLeft + nav.clientWidth >= nav.scrollWidth - 4;
        nav.classList.toggle('is-at-end', atEnd);
      };
      nav.addEventListener('scroll', syncMask, { passive: true });
      window.addEventListener('resize', syncMask);
      syncMask();
    })();

    var STORAGE_QUOTA_KEY = 'frz_track_daily_v2';
    var store = {
      dayKey: getTodayUtc8Key(),
      verifiedEmails: {},
      usageByEmail: {},
      lastEmail: ''
    };
    try {
      var rawStore = localStorage.getItem(STORAGE_QUOTA_KEY);
      if (rawStore) {
        var parsedStore = JSON.parse(rawStore);
        if (parsedStore && typeof parsedStore === 'object') {
          if (parsedStore.dayKey === getTodayUtc8Key()) {
            store = Object.assign(store, parsedStore);
          } else {
            store.verifiedEmails = {};
            store.lastEmail = parsedStore.lastEmail || '';
            store.lastCompany = parsedStore.lastCompany || '';
          }
        }
      }
    } catch (e) {
      // Ignore private mode errors
    }
    // 生产 HTTP 模式下始终以服务端 24h HttpOnly 签名会话为准，不轻信旧 localStorage verified 缓存
    if (isHttpMode) {
      store.verifiedEmails = {};
    }

    var els = {
      quotaBadge: document.getElementById('tk-quota-badge'),
      resetDaily: document.getElementById('tk-reset-daily'),
      awbTextarea: document.getElementById('tk-awb-textarea'),
      validCount: document.getElementById('tk-valid-count'),
      tokenFeedback: document.getElementById('tk-token-feedback'),
      emailInput: document.getElementById('tk-email-input'),
      emailErr: document.getElementById('tk-email-err'),
      sendOtpBtn: document.getElementById('tk-send-otp-btn'),
      otpFieldWrap: document.getElementById('tk-otp-field-wrap'),
      otpHint: document.getElementById('tk-otp-hint'),
      otpInput: document.getElementById('tk-otp-input'),
      verifiedPill: document.getElementById('tk-verified-pill'),
      verifiedText: document.getElementById('tk-verified-text'),
      switchEmailBtn: document.getElementById('tk-switch-email-btn'),
      companyInput: document.getElementById('tk-company-input'),
      hpInput: form.querySelector('input[name="_hp"]'),
      submitBtn: document.getElementById('tk-submit-btn'),
      clearBtn: document.getElementById('tk-clear-btn'),
      receiptBox: document.getElementById('tk-receipt-box'),
      staticMailWindow: document.getElementById('tk-static-mail-window'),
      baselineDialog: document.getElementById('tk-baseline-dialog'),
      baselineBody: document.getElementById('tk-baseline-body')
    };

    if (store.lastEmail) {
      els.emailInput.value = store.lastEmail;
    }
    if (store.lastCompany && els.companyInput) {
      els.companyInput.value = store.lastCompany;
    }

    var lastAcceptedBatch = null;
    var otpCountdownTimer = null;
    var otpSentToEmail = '';
    var localDemoOtp = '618402';
    var isSubmitting = false;

    function syncEmailErrorState(showWhenInvalid) {
      if (!els.emailInput || !els.emailErr) return;
      var val = els.emailInput.value.trim();
      var bad = Boolean(val) && !els.emailInput.checkValidity();
      if (showWhenInvalid) {
        els.emailInput.classList.toggle('user-invalid-fallback', bad);
        els.emailErr.classList.toggle('is-visible', bad);
      } else if (!bad) {
        els.emailInput.classList.remove('user-invalid-fallback');
        els.emailErr.classList.remove('is-visible');
      }
    }

    function setSubmitLoading(loading) {
      isSubmitting = Boolean(loading);
      if (!els.submitBtn) return;
      els.submitBtn.disabled = isSubmitting;
      els.submitBtn.textContent = isSubmitting ? '正在提交主单…' : '开启起飞通知（发至邮箱）→';
    }

    function clearOtpTimer() {
      if (otpCountdownTimer) {
        clearInterval(otpCountdownTimer);
        otpCountdownTimer = null;
      }
      if (els.sendOtpBtn) {
        els.sendOtpBtn.disabled = false;
        els.sendOtpBtn.textContent = '获取验证码';
      }
    }

    function startOtpCountdown(sec) {
      clearOtpTimer();
      var left = sec;
      els.sendOtpBtn.disabled = true;
      els.sendOtpBtn.textContent = left + 's 后重发';
      otpCountdownTimer = setInterval(function () {
        left -= 1;
        if (left <= 0) {
          clearOtpTimer();
        } else {
          els.sendOtpBtn.textContent = left + 's 后重发';
        }
      }, 1000);
    }

    function persistStore() {
      try {
        store.dayKey = getTodayUtc8Key();
        localStorage.setItem(STORAGE_QUOTA_KEY, JSON.stringify(store));
      } catch (e) {
        // ignore
      }
    }

    function getRemainingForEmail(email) {
      var key = String(email || '').trim().toLowerCase();
      if (!key) return DAILY_LIMIT_PER_EMAIL;
      var used = Number(store.usageByEmail[key]) || 0;
      return Math.max(0, DAILY_LIMIT_PER_EMAIL - used);
    }

    function syncEmailVerificationUi() {
      var email = els.emailInput.value.trim().toLowerCase();
      var isVerified = Boolean(email && store.verifiedEmails[email]);
      if (isVerified) {
        els.otpFieldWrap.hidden = true;
        els.sendOtpBtn.hidden = true;
        els.emailInput.readOnly = true;
        els.verifiedPill.hidden = false;
        els.verifiedText.textContent = '已通过邮箱验证（24h 免输码 · 今日剩余 ' + getRemainingForEmail(email) + ' / ' + DAILY_LIMIT_PER_EMAIL + ' 票）';
      } else {
        els.otpFieldWrap.hidden = false;
        els.sendOtpBtn.hidden = false;
        els.emailInput.readOnly = false;
        els.verifiedPill.hidden = true;
      }
    }

    function updateQuotaBadge() {
      var email = els.emailInput.value.trim().toLowerCase();
      var remain = getRemainingForEmail(email);
      var isVerified = Boolean(email && store.verifiedEmails[email]);
      var usedAny = Object.keys(store.usageByEmail).some(function (k) { return store.usageByEmail[k] > 0; });
      // 仅本地 file:/// 离线预览允许显示「重置今日额度」演示按钮，线上生产环境永远隐藏
      els.resetDaily.hidden = !(isLocalPreview && usedAny);
      syncEmailVerificationUi();

      if (!email) {
        els.quotaBadge.className = 'tk-quota-badge';
        els.quotaBadge.textContent = '单邮箱每日限 ' + DAILY_LIMIT_PER_EMAIL + ' 票 · 今日剩余 ' + DAILY_LIMIT_PER_EMAIL + ' / ' + DAILY_LIMIT_PER_EMAIL + ' 票';
        return;
      }
      if (remain === 0) {
        els.quotaBadge.className = 'tk-quota-badge is-full';
        els.quotaBadge.textContent = email + ' · 今日额度已满 (0 / ' + DAILY_LIMIT_PER_EMAIL + ' 票，00:00 重置)';
        return;
      }
      els.quotaBadge.className = 'tk-quota-badge' + (isVerified ? ' is-verified' : '');
      els.quotaBadge.textContent = (isVerified ? '24h 已验证会话 · ' : '待验证码确认 · ') + '今日剩余 ' + remain + ' / ' + DAILY_LIMIT_PER_EMAIL + ' 票';
    }

    function renderLiveTokens() {
      var res = parseBatchAwbInput(els.awbTextarea.value);
      els.validCount.textContent = '已通过校验 ' + res.validItems.length + ' 票';

      if (res.tokens.length === 0) {
        els.tokenFeedback.innerHTML = '<span style="color:var(--muted);">输入单号自动识别航司并核验第 11 位 Mod 7 校验码：支持 117 家外资/港澳台航司，现已新增支持<strong style="color:var(--status-ok);font-weight:700;">国货航 999 · 中货航 112 · 海航 880 · 金鹏 871 · 顺丰 921</strong> 五家大陆航司（南航 784 · 东航 781 · 川航 876 暂未开放）。</span>';
        return res;
      }

      els.tokenFeedback.innerHTML = res.tokens.map(function (tok) {
        if (tok.validFormat && tok.isGreenLight && tok.mod7Ok) {
          return (
            '<div class="tk-token-item">' +
              '<code>' + escapeHtml(tok.formatted) + '</code>' +
              '<span class="tk-tok-ok">' + escapeHtml(tok.reason) + '</span>' +
            '</div>'
          );
        }
        var fixBtnHtml = (tok.validFormat && tok.isGreenLight && !tok.mod7Ok)
          ? ' <button type="button" class="tk-btn-ghost" style="min-height:26px;padding:1px 8px;" data-fix-from="' + escapeHtml(tok.rawToken) + '" data-fix-to="' + escapeHtml(tok.expectedFormatted) + '">修正为 ' + escapeHtml(tok.expectedFormatted) + '</button>'
          : '';
        return (
          '<div class="tk-token-item">' +
            '<code>' + escapeHtml(tok.formatted || tok.rawToken) + '</code>' +
            '<span class="tk-tok-err">' + escapeHtml(tok.reason) + fixBtnHtml + '</span>' +
          '</div>'
        );
      }).join('');

      return res;
    }

    els.tokenFeedback.addEventListener('click', function (ev) {
      var btn = ev.target.closest('button[data-fix-to]');
      if (!btn) return;
      var fromRaw = btn.getAttribute('data-fix-from');
      var toFixed = btn.getAttribute('data-fix-to');
      var from = validateMawb(fromRaw);
      var normalizedBox = normalizeFullwidthAwbText(els.awbTextarea.value);
      els.awbTextarea.value = normalizedBox.replace(
        /(^|[\n,;\/|，；、\s])(\d{3}(?:[ \t]*-[ \t]*|[ \t]+)\d{4}[ \t]+\d{4}|\d{3}(?:[ \t]*-[ \t]*|[ \t]+)\d{8}|\d{11})(?=$|[\n,;\/|，；、\s])/g,
        function (whole, sep, token) {
          return validateMawb(token).formatted === from.formatted ? sep + toFixed : whole;
        }
      );
      els.receiptBox.hidden = true;
      renderLiveTokens();
    });

    els.awbTextarea.addEventListener('input', function () {
      els.receiptBox.hidden = true;
      renderLiveTokens();
    });
    els.emailInput.addEventListener('input', function () {
      els.otpHint.textContent = '验证后本机 24h 免输码';
      els.otpHint.style.color = 'var(--muted)';
      els.receiptBox.hidden = true;
      syncEmailErrorState(false);
      updateQuotaBadge();
    });
    els.emailInput.addEventListener('blur', function () {
      syncEmailErrorState(true);
    });

    els.switchEmailBtn.addEventListener('click', function () {
      var cur = els.emailInput.value.trim().toLowerCase();
      if (cur) delete store.verifiedEmails[cur];
      store.lastEmail = '';
      persistStore();
      clearOtpTimer();
      els.emailInput.value = '';
      els.otpInput.value = '';
      els.otpHint.textContent = '验证后本机 24h 免输码';
      els.otpHint.style.color = 'var(--muted)';
      els.receiptBox.hidden = true;
      syncEmailErrorState(false);
      if (isHttpMode) {
        fetch('/api/track-submit', {
          method: 'POST',
          credentials: 'same-origin',
          headers: { 'Content-Type': 'application/json', 'X-FRZ-Client': 'track-web' },
          body: JSON.stringify({ action: 'logout' })
        }).catch(function () {});
      }
      updateQuotaBadge();
      els.emailInput.focus();
    });

    els.sendOtpBtn.addEventListener('click', function () {
      var emailKey = els.emailInput.value.trim().toLowerCase();
      if (!els.emailInput.checkValidity() || !emailKey) {
        syncEmailErrorState(true);
        showErrorReceipt('请先输入有效的邮箱地址，再点击「获取验证码」。');
        els.emailInput.focus();
        return;
      }

      if (isHttpMode) {
        els.sendOtpBtn.disabled = true;
        els.sendOtpBtn.textContent = '发送中...';
        fetch('/api/track-submit', {
          method: 'POST',
          credentials: 'same-origin',
          headers: { 'Content-Type': 'application/json', 'X-FRZ-Client': 'track-web' },
          body: JSON.stringify({
            action: 'send_otp',
            email: emailKey,
            companyNote: els.companyInput ? els.companyInput.value.trim() : '',
            _hp: els.hpInput ? els.hpInput.value : ''
          })
        }).then(function (r) { return r.json(); })
          .then(function (d) {
            if (!d || !d.ok) {
              clearOtpTimer();
              showErrorReceipt((d && d.error) || '验证码发送失败，请稍后重试。');
              return;
            }
            if (d.alreadyVerified) {
              store.verifiedEmails[emailKey] = true;
              store.lastEmail = emailKey;
              if (typeof d.remainAfter === 'number') {
                store.usageByEmail[emailKey] = Math.max(0, DAILY_LIMIT_PER_EMAIL - d.remainAfter);
              }
              persistStore();
              clearOtpTimer();
              updateQuotaBadge();
              els.receiptBox.className = 'tk-receipt-box';
              els.receiptBox.textContent = '当前浏览器 24 小时会话有效，无需重复输入验证码，可直接提交主单。';
              els.receiptBox.hidden = false;
              return;
            }
            otpSentToEmail = emailKey;
            startOtpCountdown(60);
            els.otpHint.textContent = '验证码已发至邮箱，15 分钟内有效';
            els.otpHint.style.color = 'var(--status-ok)';
            els.receiptBox.hidden = true;
            els.otpInput.focus();
          }).catch(function () {
            clearOtpTimer();
            showErrorReceipt('连接发信接口失败，请检查网络后重试。');
          });
        return;
      }

      // 本地 file:/// 离线预览模式
      otpSentToEmail = emailKey;
      startOtpCountdown(60);
      els.otpHint.textContent = '本地预览测试码：' + localDemoOtp;
      els.otpHint.style.color = 'var(--accent)';
      els.otpInput.value = localDemoOtp;
      els.receiptBox.className = 'tk-receipt-box';
      els.receiptBox.textContent = '本地离线预览：已模拟向 ' + emailKey + ' 发送 6 位验证码 ' + localDemoOtp + '（已自动填入），上线后将由 notify@track.fengruizhi.cc 真实发信并签发 24h 安全会话。';
      els.receiptBox.hidden = false;
    });

    els.clearBtn.addEventListener('click', function () {
      els.awbTextarea.value = '';
      els.otpInput.value = '';
      els.receiptBox.hidden = true;
      renderLiveTokens();
    });

    els.resetDaily.addEventListener('click', function () {
      if (!isLocalPreview) return;
      store.usageByEmail = {};
      persistStore();
      updateQuotaBadge();
      els.receiptBox.className = 'tk-receipt-box';
      els.receiptBox.textContent = '本地离线预览：已重置演示额度。';
      els.receiptBox.hidden = false;
    });

    function showErrorReceipt(msg) {
      els.receiptBox.className = 'tk-receipt-box is-err';
      els.receiptBox.textContent = msg;
      els.receiptBox.hidden = false;
    }

    function finalizeAcceptedDelegation(emailKey, validItems, serverRemain, newlyAcceptedCount, alreadyTrackedCount) {
      var usedBefore = Number(store.usageByEmail[emailKey]) || 0;
      if (typeof serverRemain === 'number') {
        store.usageByEmail[emailKey] = Math.max(0, DAILY_LIMIT_PER_EMAIL - serverRemain);
      } else {
        store.usageByEmail[emailKey] = usedBefore + validItems.length;
      }
      store.verifiedEmails[emailKey] = true;
      store.lastEmail = emailKey;
      if (els.companyInput && els.companyInput.value.trim()) {
        store.lastCompany = els.companyInput.value.trim();
      }
      persistStore();
      clearOtpTimer();
      updateQuotaBadge();

      var remainAfter = getRemainingForEmail(emailKey);
      var maskedList = validItems.map(function (it) {
        return maskMawbForWebReceipt(it.formatted) + ' (' + it.carrier.iata + ')';
      }).join('、');

      lastAcceptedBatch = {
        email: emailKey,
        items: validItems,
        remainAfter: remainAfter
      };

      els.awbTextarea.value = '';
      els.otpInput.value = '';
      renderLiveTokens();

      var countLead = '已提交 ' + validItems.length + ' 票运单';
      var mailScheduleNote = '首封《当前货物状态》邮件通常约 1 分钟内提交投递（实际送达以邮件服务回执为准），后续等起飞或异常再通知。';
      if (typeof alreadyTrackedCount === 'number' && alreadyTrackedCount > 0) {
        if (newlyAcceptedCount === 0) {
          countLead = '该 ' + validItems.length + ' 票运单今日已在跟进队列中（未重复扣减额度）';
          mailScheduleNote = '所提运单今日已在跟进队列中，本次不重复触发首封状态邮件；后台继续每 15 分钟复查，待货物起飞或出现异常时发送通知。';
        } else {
          countLead = '本次新增 ' + newlyAcceptedCount + ' 票运单（另 ' + alreadyTrackedCount + ' 票今日已在队列中）';
          mailScheduleNote = '本次新增 ' + newlyAcceptedCount + ' 票的首封《当前货物状态》邮件通常约 1 分钟内提交投递（已在跟进中的 ' + alreadyTrackedCount + ' 票不重复发首封邮件），后续等起飞或异常再通知（实际送达以邮件服务回执为准）。';
        }
      }

      els.receiptBox.className = 'tk-receipt-box';
      els.receiptBox.innerHTML =
        '<div><strong>' + escapeHtml(countLead) + '：</strong><code>' + escapeHtml(maskedList) + '</code></div>' +
        '<div>接收邮箱 <strong>' + escapeHtml(emailKey) + '</strong> 今日剩余额度 <strong>' + remainAfter + ' / ' + DAILY_LIMIT_PER_EMAIL + ' 票</strong>（24h 内免重输验证码）；' + escapeHtml(mailScheduleNote) + '</div>' +
        '<div><button type="button" id="tk-open-baseline-mail" class="tk-btn-secondary">查看首封《当前货物状态》邮件示例 →</button></div>';
      els.receiptBox.hidden = false;

      var openBtn = document.getElementById('tk-open-baseline-mail');
      if (openBtn) {
        openBtn.addEventListener('click', function () {
          openBaselineDialog(lastAcceptedBatch);
        });
      }
    }

    function openBaselineDialog(batch) {
      if (!batch || !batch.items || !batch.items.length) return;
      // 演示收单后暂未收到航司流水的情形，不将真实单号与虚构数据拼接。
      var first = batch.items[0];
      var demoBaselineItem = {
        mawb: maskMawbForWebReceipt(first.formatted),
        carrierCode: first.carrier.iata,
        sentAt: '示例'
      };
      els.baselineBody.innerHTML = '<p>此处仅演示航司尚未返回记录时的邮件格式。实际进度请以收到的邮件及航司记录为准。</p>' +
        '<div class="tk-mail-window">' + buildPureOperationalEmailHtml(demoBaselineItem, batch.email) + '</div>';
      if (typeof els.baselineDialog.showModal === 'function') {
        els.baselineDialog.showModal();
      }
    }

    form.addEventListener('submit', function (ev) {
      ev.preventDefault();
      if (isSubmitting) return;

      var parsed = renderLiveTokens();
      if (parsed.tokens.length === 0) {
        showErrorReceipt('请先输入至少 1 票 11 位主单号。');
        els.awbTextarea.focus();
        return;
      }
      if (parsed.invalidItems.length > 0) {
        showErrorReceipt('存在 ' + parsed.invalidItems.length + ' 票未通过校验或暂不支持的单号，请先修正或移除红色项后再提交。');
        els.awbTextarea.focus();
        return;
      }
      var emailKey = els.emailInput.value.trim().toLowerCase();
      if (!els.emailInput.checkValidity() || !emailKey) {
        syncEmailErrorState(true);
        showErrorReceipt('请输入有效的邮箱地址以接收通知。');
        els.emailInput.focus();
        return;
      }

      var isAlreadyVerified = Boolean(store.verifiedEmails[emailKey]);
      var otpVal = els.otpInput.value.trim();

      if (!isAlreadyVerified && !/^\d{6}$/.test(otpVal)) {
        showErrorReceipt('请先点击「获取验证码」并输入邮箱收到的 6 位数字验证码（验证后本机 24h 免重输）。');
        els.otpInput.focus();
        return;
      }

      var remain = getRemainingForEmail(emailKey);
      if (isLocalPreview && parsed.validItems.length > remain) {
        showErrorReceipt('超出单邮箱每日 ' + DAILY_LIMIT_PER_EMAIL + ' 票限额：该邮箱今日剩余 ' + remain + ' / ' + DAILY_LIMIT_PER_EMAIL + ' 票，本次提交了 ' + parsed.validItems.length + ' 票。');
        return;
      }

      if (isHttpMode) {
        setSubmitLoading(true);
        fetch('/api/track-submit', {
          method: 'POST',
          credentials: 'same-origin',
          headers: { 'Content-Type': 'application/json', 'X-FRZ-Client': 'track-web' },
          body: JSON.stringify({
            action: 'submit',
            email: emailKey,
            companyNote: els.companyInput ? els.companyInput.value.trim() : '',
            mawbText: els.awbTextarea.value,
            otpCode: isAlreadyVerified ? '' : otpVal,
            _hp: els.hpInput ? els.hpInput.value : ''
          })
        }).then(function (r) { return r.json(); })
          .then(function (d) {
            setSubmitLoading(false);
            if (!d || !d.ok) {
              if (d && d.requireOtp) {
                delete store.verifiedEmails[emailKey];
                persistStore();
                updateQuotaBadge();
              }
              if (d && typeof d.remainAfter === 'number') {
                store.usageByEmail[emailKey] = Math.max(0, DAILY_LIMIT_PER_EMAIL - d.remainAfter);
                persistStore();
                updateQuotaBadge();
              }
              showErrorReceipt((d && d.error) || '提交未成功，请稍后重试。');
              return;
            }
            finalizeAcceptedDelegation(emailKey, parsed.validItems, d.remainAfter, d.newlyAcceptedCount, d.alreadyTrackedCount);
          }).catch(function () {
            setSubmitLoading(false);
            showErrorReceipt('连接收单服务失败，请检查网络后重试。');
          });
        return;
      }

      // 本地 file:/// 预览校验
      if (!isAlreadyVerified) {
        if (otpSentToEmail !== emailKey) {
          showErrorReceipt('请先点击邮箱右侧的「获取验证码」按钮。');
          els.sendOtpBtn.focus();
          return;
        }
        if (otpVal !== localDemoOtp) {
          showErrorReceipt('6 位验证码不正确，本地预览请输入 ' + localDemoOtp + '。');
          els.otpInput.focus();
          return;
        }
      }

      finalizeAcceptedDelegation(emailKey, parsed.validItems);
    });

    // 页面初始化：HTTP 环境下静默校验本机是否持有有效 24h HttpOnly 签名 Cookie
    if (isHttpMode) {
      fetch('/api/track-submit', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json', 'X-FRZ-Client': 'track-web' },
        body: JSON.stringify({ action: 'session' })
      }).then(function (r) { return r.ok ? r.json() : null; })
        .then(function (d) {
          if (d && d.ok && d.authenticated && d.email) {
            store.verifiedEmails[d.email] = true;
            store.lastEmail = d.email;
            if (typeof d.remainAfter === 'number') {
              store.usageByEmail[d.email] = Math.max(0, DAILY_LIMIT_PER_EMAIL - d.remainAfter);
            }
            els.emailInput.value = d.email;
            persistStore();
            updateQuotaBadge();
          }
        }).catch(function () {});
    }

    function renderStaticSampleEmail(sampleKey) {
      var tpl = STATIC_MAIL_TEMPLATES[sampleKey] || STATIC_MAIL_TEMPLATES.departed;
      els.staticMailWindow.innerHTML = buildPureOperationalEmailHtml(tpl, 'ops@forwarder.com');
      Array.prototype.slice.call(document.querySelectorAll('[data-mail-sample]')).forEach(function (tab) {
        var active = tab.getAttribute('data-mail-sample') === sampleKey;
        tab.classList.toggle('is-active', active);
        tab.setAttribute('aria-selected', active ? 'true' : 'false');
      });
    }

    Array.prototype.slice.call(document.querySelectorAll('[data-mail-sample]')).forEach(function (tab) {
      tab.addEventListener('click', function () {
        renderStaticSampleEmail(tab.getAttribute('data-mail-sample'));
      });
    });

    updateQuotaBadge();
    renderStaticSampleEmail('departed');
  }

  if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', initBrowserUi);
    } else {
      initBrowserUi();
    }
  }

  return {
    DAILY_LIMIT_PER_EMAIL: DAILY_LIMIT_PER_EMAIL,
    GREEN_CARRIERS: GREEN_CARRIERS,
    STATIC_MAIL_TEMPLATES: STATIC_MAIL_TEMPLATES,
    getTodayUtc8Key: getTodayUtc8Key,
    maskMawbForWebReceipt: maskMawbForWebReceipt,
    normalizeFlightNo: normalizeFlightNo,
    validateMawb: validateMawb,
    parseBatchAwbInput: parseBatchAwbInput,
    evaluateDualLockState: evaluateDualLockState,
    finalizeCargoStatus: finalizeCargoStatus,
    parseRawCargoPayloadDeterministic: parseRawCargoPayloadDeterministic,
    buildPureOperationalEmailHtml: buildPureOperationalEmailHtml
  };
});
