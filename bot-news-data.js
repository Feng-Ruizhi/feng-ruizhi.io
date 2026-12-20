/* FRZ- Bot 增量快讯数据源（与 daily-news-data.js 实时联动去重；不被 daily-cargo-news.yml 覆盖） */
window.BOT_NEWS_DATA = {
  "schemaVersion": "1.1",
  "updatedAtUtc": "2026-12-20T09:10:00Z",
  "updatedAtBjt": "2026-12-20 17:10",
  "timezone": "Asia/Shanghai",
  "maxFreshnessHours": 36,
  "stats": {
    "keptIncremental": 6,
    "baselineDedupHidden": 28,
    "filteredUnverified": 11
  },
  "items": [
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
