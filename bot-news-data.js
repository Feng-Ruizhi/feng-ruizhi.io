/* FRZ- Bot 增量快讯数据源（与 daily-news-data.js 实时联动去重；不被 daily-cargo-news.yml 覆盖） */
window.BOT_NEWS_DATA = {
  "schemaVersion": "1.1",
  "updatedAtUtc": "2026-12-21T00:45:00Z",
  "updatedAtBjt": "2026-12-21 08:45",
  "timezone": "Asia/Shanghai",
  "maxFreshnessHours": 36,
  "stats": {
    "keptIncremental": 13,
    "baselineDedupHidden": 28,
    "filteredUnverified": 11
  },
  "items": [
    {
      "id": "2026-12-21-worldacd-week50-volume-retreat-rates-inch-up",
      "date": "2026-12-21",
      "publishedBjt": "2026-12-21 06:39",
      "title": "WorldACD第50周：全球计费重量周环比降2%，全球均价周涨1%至3.50美元/公斤",
      "summary": "WorldACD第50周（12月7日至13日）数据显示，全球计费重量周环比下降2%，亚太、中东及南亚、非洲始发各降2%，欧洲与中南美降4%，北美增长3%；全球均价周环比上涨1%至3.50美元/公斤，其中合约价持平、即期价上涨2%。同比看，亚太至欧洲货量下降14%，亚太至美国货量增长14%。",
      "highlight": "旺季后全球空运货量开始回落，但均价仍小幅上涨；亚太至欧洲方向货量同比持续下滑，欧线出港报价宜结合当期舱位情况判断。",
      "category": "市场与货代",
      "region": "全球",
      "verification": "媒体报道",
      "serviceType": "",
      "airports": [],
      "carriers": [],
      "jumps": [],
      "sources": [
        {
          "name": "Air Cargo Update（LinkedIn，转述 WorldACD 第50周数据）",
          "url": "https://www.linkedin.com/pulse/peak-season-end-sees-volume-retreat-while-rates-inch-pf3tc/"
        }
      ]
    },
    {
      "id": "2026-12-20-egyptair-postpones-cairo-riyadh-resumption-dec24",
      "date": "2026-12-20",
      "publishedBjt": "2026-12-20 22:54",
      "title": "埃及航空将CAI—RUH每日直飞复航由12月21日推迟至12月24日",
      "summary": "埃及航空12月20日晚宣布，因运营调整，原定12月21日恢复的开罗（CAI）至利雅得（RUH）每日直飞航班MS651/MS652推迟至12月24日起恢复。此前公布的计划为12月21日起复航。",
      "highlight": "CAI—RUH腹舱衔接恢复延后3天，经开罗转运利雅得的货物需向航司或代理确认12月24日后的实际执飞与舱位。",
      "category": "航线与运力",
      "region": "中东与中亚",
      "verification": "官方证实",
      "serviceType": "定期正班",
      "airports": ["CAI", "RUH"],
      "carriers": ["MS"],
      "jumps": [
        { "label": "CAI 航线检索", "href": "routes.html#q=CAI", "kind": "route" },
        { "label": "RUH 航线检索", "href": "routes.html#q=RUH", "kind": "route" }
      ],
      "sources": [
        {
          "name": "埃及航空官方 X",
          "url": "https://x.com/EGYPTAIR/status/2134663759948079430"
        },
        {
          "name": "SEE News",
          "url": "https://see.news/egyptair-postpones-resumption-of-direct-cairoriyadh-flights-to-dec-24"
        }
      ]
    },
    {
      "id": "2026-12-20-ukmto-tanker-struck-south-of-al-faw-iraq",
      "date": "2026-12-20",
      "publishedBjt": "2026-12-20 21:46",
      "title": "UKMTO：一艘油轮在伊拉克法奥以南约22.5海里处被不明投射物击中受损",
      "summary": "英国海上贸易行动办公室（UKMTO）12月20日通报，接到报告称伊拉克法奥以南约22.5海里处一艘油轮被不明投射物击中并受损，暂无人员伤亡报告；UKMTO建议过往船舶谨慎航行并报告可疑活动，有关当局正在调查。",
      "highlight": "波斯湾北端伊拉克近海商船遇袭风险上升，涉及海湾海运及海空联运的货物宜持续关注UKMTO后续通报。",
      "category": "突发与异常",
      "region": "中东与中亚",
      "verification": "官方证实",
      "serviceType": "",
      "airports": [],
      "carriers": [],
      "jumps": [],
      "sources": [
        {
          "name": "UKMTO 事件通报（转载）",
          "url": "https://x.com/staunovo/status/2134646620180348935"
        },
        {
          "name": "Reuters",
          "url": "https://www.reuters.com/world/middle-east/two-oil-tankers-struck-by-drone-iraqs-basra-ports-say-sources-2026-12-20/"
        }
      ]
    },
    {
      "id": "2026-12-20-coalition-intercepts-riyadh-missile-drone",
      "date": "2026-12-20",
      "publishedBjt": "2026-12-20 03:54",
      "title": "沙特主导联军拦截射向利雅得地区的1枚巡航导弹和1架无人机",
      "summary": "支持也门合法政府联军于北京时间12月20日03:54经沙特通讯社通报，防空部队成功拦截并摧毁射向利雅得地区的1枚巡航导弹及1架无人机，官方未通报地面伤亡或RUH机场设施受损。",
      "highlight": "当前进出RUH航班及沙特中部飞越航路运行正常，中东线货代建议持续留意后续空域NOTAM通告。",
      "category": "突发与异常",
      "region": "中东与中亚",
      "verification": "官方证实",
      "serviceType": "",
      "airports": ["RUH"],
      "carriers": [],
      "jumps": [
        { "label": "RUH 航线检索", "href": "routes.html#q=RUH", "kind": "route" }
      ],
      "sources": [
        {
          "name": "沙特通讯社（导弹拦截通报）",
          "url": "https://x.com/Spa_Eng/status/2134376824238915629"
        },
        {
          "name": "沙特通讯社（无人机拦截通报）",
          "url": "https://x.com/Spa_Eng/status/2134376883756376388"
        }
      ]
    },
    {
      "id": "2026-12-20-coalition-strikes-ras-isa-port-houthis-threaten-saudi-ports",
      "date": "2026-12-20",
      "publishedBjt": "2026-12-20 02:55",
      "title": "联军打击也门拉斯伊萨港相关船只与储油设施，胡塞威胁沙特红海港口",
      "summary": "支持也门合法政府联军通报，对3艘绕过联合国核查机制（UNVIM）、向胡塞控制的拉斯伊萨港运送物资的船只采取行动，并打击该港储罐和浮式储存设施。胡塞方面随后呼吁人员与航运公司撤离沙特红海沿岸港口；这是威胁，并非已确认的港口遇袭。",
      "highlight": "红海东岸港口与航运风险上升，若红海海运受阻，部分紧急货物可能转向空运，宜关注后续航运通告。",
      "category": "突发与异常",
      "region": "中东与中亚",
      "verification": "官方证实",
      "serviceType": "",
      "airports": [],
      "carriers": [],
      "jumps": [],
      "sources": [
        {
          "name": "沙特通讯社（船只）",
          "url": "https://x.com/Spa_Eng/status/2134361918122938392"
        },
        {
          "name": "沙特通讯社（港口）",
          "url": "https://x.com/Spa_Eng/status/2134362044954525761"
        },
        {
          "name": "半岛电视台",
          "url": "https://www.aljazeera.com/news/2026/12/19/houthis-claim-strikes-on-saudi-power-stations-urge-port-evacuations"
        }
      ]
    },
    {
      "id": "2026-12-20-egyptair-cargo-two-a330-200p2f",
      "date": "2026-12-19",
      "publishedBjt": "2026-12-19 22:45",
      "title": "埃及航空货运宣布新增2架A330-200P2F货机，日最大运力拟提升约60%",
      "summary": "据《埃及公报》援引官方消息报道，埃及航空货运（EgyptAir Cargo）宣布新增2架A330-200P2F客改货机，公司日最大货运能力预计将由740吨提升至1,180吨（增幅约60%）；单机主货舱可装载23块集装板，下货舱可装载8块集装板及1个PLA专用板位。报道暂未披露具体交付投运日期。",
      "highlight": "结合MS近期新开URC-CAI定期货运航线，新增A330-200P2F运力有望进一步扩充其中非与欧非主货舱网络。",
      "category": "航司与机队",
      "region": "非洲",
      "verification": "官方证实",
      "serviceType": "",
      "airports": ["CAI"],
      "carriers": ["MS"],
      "jumps": [
        { "label": "CAI 航线检索", "href": "routes.html#q=CAI", "kind": "route" }
      ],
      "sources": [
        {
          "name": "Egyptian Gazette",
          "url": "https://egyptian-gazette.com/egypt/egyptair-cargo-expands-fleet-boosts-daily-capacity-by-60/"
        }
      ]
    },
    {
      "id": "2026-12-19-china-datacom-logistics-data-platform-hanglian-zhiyun",
      "date": "2026-12-19",
      "publishedBjt": "2026-12-19 17:18",
      "title": "中国数联发布国家级物流大数据平台“物流有数”，披露兼容ONE Record的航空物流平台“航联智运”",
      "summary": "中国数联12月19日在上海发布国家级物流大数据平台“物流有数”。报道称，航空物流是披露的重点场景之一，“航联智运”平台贯通航司、机场货站、货代等多方，兼容国际航协（IATA）ONE Record标准，从运力、运量、运能、运价四个维度展现供需；国泰货运至北京、成都、重庆航线率先试点，国货航等多家航司和机场货站已加入。报道未说明平台向货代全面开放的时间。",
      "highlight": "属于航空物流数据互联基础设施，后续对货代的实际作用取决于开放范围与接入进度。",
      "category": "市场与货代",
      "region": "中国与亚太",
      "verification": "媒体报道",
      "serviceType": "",
      "airports": [],
      "carriers": [],
      "jumps": [],
      "sources": [
        {
          "name": "上观新闻（新浪财经转载）",
          "url": "https://finance.sina.com.cn/jjxw/2026-12-19/doc-inkeshth5395967.shtml"
        },
        {
          "name": "新华网",
          "url": "https://www.news.cn/20261219/a7b0b901d50a4fcfbb06e1bdb545cc6f/c.html"
        }
      ]
    },
    {
      "id": "2026-12-19-egyptair-resume-cairo-riyadh",
      "date": "2026-12-19",
      "publishedBjt": "2026-12-19 04:34",
      "title": "埃及航空计划12月21日起恢复CAI—RUH每日定期航班（MS651/MS652）",
      "summary": "埃及航空宣布计划自12月21日起恢复开罗（CAI）至利雅得（RUH）每日往返定期航班（航班号MS651/MS652）。该动态目前属计划复航安排；其余海湾主要枢纽（DXB、AUH、DOH、KWI）过去24小时未见新增官方空域关闭或停航变更。",
      "highlight": "CAI—RUH每日腹舱衔接即将恢复，12月21日后发往沙特中部的货物出运前请以航司当日实飞状态为准。",
      "category": "航线与运力",
      "region": "中东与中亚",
      "verification": "媒体报道",
      "serviceType": "定期正班",
      "airports": ["CAI", "RUH"],
      "carriers": ["MS"],
      "jumps": [
        { "label": "CAI 航线检索", "href": "routes.html#q=CAI", "kind": "route" },
        { "label": "RUH 航线检索", "href": "routes.html#q=RUH", "kind": "route" }
      ],
      "sources": [
        {
          "name": "SEE News",
          "url": "https://see.news/egyptair-to-resume-daily-cairo-riyadh-flights-on-december-21"
        }
      ]
    },
    {
      "id": "2026-12-18-pre-cny-shipping-rush-port-congestion-airfreight-switch",
      "date": "2026-12-18",
      "publishedBjt": "2026-12-18 21:12",
      "title": "The Loadstar：节前海运抢运或加剧港口拥堵，船期不稳可能促使部分时效货转空运",
      "summary": "The Loadstar报道，中国新年2027年2月6日开始，中国出口增长与运力收紧可能带来节前海运抢运。Xeneta首席分析师Peter Sand称，2026年前10个月中国集装箱出口同比增长12.4%，11月亚欧航线船期准班率降至约4%；报道指出，船期不可靠可能迫使部分货主将时效货转为空运。Zencargo称汉堡堆场利用率达98%–99%，更多亚欧班轮计划在1月中旬前恢复经苏伊士，船舶集中到港可能加剧北欧门户港拥堵。",
      "highlight": "若节前海运拥堵与船期不稳延续，部分中欧时效货可能继续选择空运，对节前空运舱位形成支撑。",
      "category": "市场与货代",
      "region": "全球",
      "verification": "媒体报道",
      "serviceType": "",
      "airports": [],
      "carriers": [],
      "jumps": [],
      "sources": [
        {
          "name": "The Loadstar",
          "url": "https://theloadstar.com/fears-a-pre-cny-shipping-rush-could-increase-port-congestion/"
        }
      ]
    },
    {
      "id": "2026-12-18-dsv-db-schenker-air-sea-integration-this-quarter",
      "date": "2026-12-18",
      "publishedBjt": "2026-12-18 20:13",
      "title": "DSV称本季度完成DB Schenker空运和海运业务整合，欧洲公路服务已恢复正常",
      "summary": "据The Loadstar报道，DSV管理层表示本季度将完成对DB Schenker空运和海运业务的整合，欧洲公路服务已恢复正常；明年重点是赢回整合期间流失的客户，并加快将空运、海运切换至随Schenker收购获得的TANGO系统。",
      "highlight": "大型货代整合进入收尾阶段，使用DSV空运或海运服务的客户可关注系统切换期间的订舱与单证安排。",
      "category": "市场与货代",
      "region": "欧洲",
      "verification": "媒体报道",
      "serviceType": "",
      "airports": [],
      "carriers": [],
      "jumps": [],
      "sources": [
        {
          "name": "The Loadstar",
          "url": "https://theloadstar.com/dsv-road-network-fixes-leaks-earlier-tech-shift-and-value/"
        }
      ]
    },
    {
      "id": "2026-12-18-us-sanctions-forwarder-screening-pegasus",
      "date": "2026-12-17",
      "publishedBjt": "2026-12-17 19:19",
      "title": "美国OFAC合规警示：货代仅筛查更名后抬头仍因关联电话命中制裁被罚17.5万美元",
      "summary": "据The Loadstar报道，美国加州货代Pegasus Worldwide Logistics同意支付175,015美元与OFAC达成和解。该货代虽筛查了中国供应商更名后的新企业名称且未命中名单，但货运单证上的联系电话仍处于制裁名单中，导致货物在长滩被美国海关扣留；OFAC同时指出筛查发生在货物离港前夕，而货代此前已实质介入运输安排。",
      "highlight": "出口合规筛查不能只核对发货人英文抬头，提单与随附单证上的电话、地址等历史关联字段须在接单初期同步筛查。",
      "category": "海关与合规",
      "region": "北美",
      "verification": "媒体报道",
      "serviceType": "",
      "airports": [],
      "carriers": [],
      "jumps": [],
      "sources": [
        {
          "name": "The Loadstar",
          "url": "https://theloadstar.com/us-sanctions-can-catch-freight-forwarders-even-after-screening/"
        }
      ]
    },
    {
      "id": "2026-12-18-ncbfaa-foreign-importer-of-record-phased-plan",
      "date": "2026-12-17",
      "publishedBjt": "2026-12-17 11:30",
      "title": "美国外国登记进口人（Foreign IOR）新规诉讼：CBP拟于2027年1月5日前发布分阶段执行规则",
      "summary": "在美国全国报关行与货代协会（NCBFAA）诉CBP外国登记进口人新规案（案号1:26-cv-05841）共同状态报告中，CBP拟于2027年1月5日前发布临时最终规则（TFR）：按预期条款，2027年1月5日起未申报进口人属本土或外国IOR的报关单将被拒收；报关行须于1月31日前提交CTPAT申请方可获临时豁免；2027年5月5日起外国IOR须委托经CTPAT验证（或已按期申请）的报关行清关，临时豁免期至2028年7月27日止。目前TFR正式文本尚未发布。",
      "highlight": "涉及美国空运DDP及海外主体作IOR清关的货代，需提前核实美国合作报关行的CTPAT资质与1月申报系统字段改造进度。",
      "category": "海关与合规",
      "region": "北美",
      "verification": "官方证实",
      "serviceType": "",
      "airports": [],
      "carriers": [],
      "jumps": [],
      "sources": [
        {
          "name": "美国国际贸易法院案卷（CourtListener）",
          "url": "https://www.courtlistener.com/docket/75500721/national-customs-brokers-and-forwarders-association-of-america-inc-v/"
        },
        {
          "name": "共同状态报告原文（PDF）",
          "url": "https://storage.courtlistener.com/recap/gov.uscourts.cit.23929/gov.uscourts.cit.23929.17.0.pdf"
        },
        {
          "name": "CBP 外国登记进口人规则专页",
          "url": "https://www.cbp.gov/trade/strengthening-customs-enforcement/heightened-requirements-foreign-importers-record"
        }
      ]
    },
    {
      "id": "2026-12-18-coalition-intercepts-eastern-province-missiles",
      "date": "2026-12-17",
      "publishedBjt": "2026-12-17 10:45",
      "title": "沙特主导联军拦截并摧毁两枚射向沙特东部省的弹道导弹",
      "summary": "联军于北京时间12月17日10:45通报，防空系统拦截并摧毁两枚射向沙特东部省的弹道导弹；沙特民防部门此前对东部省发出安全预警，随后宣布风险解除，通报未提及DMM及周边民航机场运行受影响。",
      "highlight": "沙特东部省紧邻达曼DMM与波斯湾西岸主航路，当前警报已解除，飞越海湾航线建议保持空域动态监控。",
      "category": "突发与异常",
      "region": "中东与中亚",
      "verification": "官方证实",
      "serviceType": "",
      "airports": ["DMM"],
      "carriers": [],
      "jumps": [
        { "label": "DMM 航线检索", "href": "routes.html#q=DMM", "kind": "route" }
      ],
      "sources": [
        {
          "name": "半岛电视台",
          "url": "https://www.aljazeera.com/news/2026/12/17/yemeni-forces-houthis-clash-in-taiz-missiles-downed-over-saudi-arabia"
        },
        {
          "name": "沙特通讯社",
          "url": "https://x.com/Spa_Eng/status/2133393034079252930"
        },
        {
          "name": "Arab News",
          "url": "https://x.com/arabnews/status/2133390145403404588"
        }
      ]
    }
  ]
};
