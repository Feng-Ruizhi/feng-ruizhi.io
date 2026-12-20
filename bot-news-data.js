/* Bot 增量快讯数据源（与 daily-news-data.js / data/daily-news/ 完全独立；不被 daily-cargo-news.yml 覆盖） */
window.BOT_NEWS_DATA = {
  "schemaVersion": "1.0",
  "updatedAtBjt": "2026-12-20 16:42",
  "timezone": "Asia/Shanghai",
  "dedupAgainst": "data/daily-news/2026-12.json",
  "bots": [
    {
      "id": "me-airspace",
      "name": "中东航空货运与空域快讯"
    },
    {
      "id": "linkedin",
      "name": "LinkedIn 监控员"
    },
    {
      "id": "aircargo-morning",
      "name": "空运早报"
    },
    {
      "id": "acnews-loadstar",
      "name": "ACNews & Loadstar"
    },
    {
      "id": "x-aviation7",
      "name": "X-航空7信源观察"
    },
    {
      "id": "x-aircargo",
      "name": "X-空运"
    }
  ],
  "stats": {
    "totalExtracted": 66,
    "hiddenAsDuplicate": 28,
    "keptIncremental": 10,
    "droppedIrrelevantOrNonNews": 8,
    "mergedAcrossBotsOrBullets": 9,
    "note": "计数口径：6个bot在2026-12-18至12-20推送正文中的新闻条目，跨bot合并前按条目计，共66条。hiddenAsDuplicate=28条与网站data/daily-news/2026-12.json为同一事件；droppedIrrelevantOrNonNews=8条，含与航空/空域/货运/海运物流无关的中东条目、油价、LinkedIn回顾帖，以及中东bot明确不作采信的迟报；mergedAcrossBotsOrBullets=9条为跨bot或同一事件的多条报道，已并入保留条目；去重后增量原为21条。按上线规则剔除 verification 为待核/社媒线索、或仅有未核实社交帖支撑的条目 filteredUnverified=11；keptIncremental=10，仅保留官方证实或主流/行业媒体报道。66=28+8+9+21；21=11+10。",
    "filteredUnverified": 11
  },
  "items": [
    {
      "id": "2026-12-20-egyptair-cargo-two-a330-200p2f",
      "date": "2026-12-20",
      "publishedBjt": "2026-12-20 08:12",
      "bots": [
        "空运早报"
      ],
      "botIds": [
        "aircargo-morning"
      ],
      "title": "埃及航空货运新增2架A330-200P2F货机，最大日货运能力拟提升约60%",
      "summary": "埃及国家信息局（SIS）和《埃及公报》12月19日报道，埃及航空货运（EgyptAir Cargo）宣布新增2架空客A330-200P2F客改货机，公司最大日货运能力将从740吨提高到1,180吨，增幅约60%；每架飞机主货舱可装23块集装板，下货舱可装8块集装板，另有1个PLA专用板位。报道未写明两架飞机的交付或投入运营日期及具体航线。",
      "category": "航司与机队",
      "region": "非洲",
      "verification": "官方证实",
      "sources": [
        {
          "name": "埃及国家信息局（阿拉伯文）",
          "url": "https://sis.gov.eg/ar/%D8%A7%D9%84%D9%85%D8%B1%D9%83%D8%B2-%D8%A7%D9%84%D8%A5%D8%B9%D9%84%D8%A7%D9%85%D9%8A/%D8%A7%D9%84%D8%A3%D8%AE%D8%A8%D8%A7%D8%B1-%D9%88%D8%A7%D9%84%D8%AA%D9%82%D8%A7%D8%B1%D9%8A%D8%B1/%D9%85%D8%B5%D8%B1-%D9%84%D9%84%D8%B7%D9%8A%D8%B1%D8%A7%D9%86-%D9%84%D9%84%D8%B4%D8%AD%D9%86-%D8%A7%D9%84%D8%AC%D9%88%D9%8A-%D8%AA%D8%B9%D8%B2%D8%B2-%D8%A3%D8%B3%D8%B7%D9%88%D9%84%D9%87%D8%A7-%D8%A8%D8%B7%D8%A7%D8%A6%D8%B1%D8%AA%D9%8A%D9%86-%D8%AC%D8%AF%D9%8A%D8%AF%D8%AA%D9%8A%D9%86-%D9%85%D9%86-%D8%B7%D8%B1%D8%A7%D8%B2-%D8%A5%D9%8A%D8%B1%D8%A8%D8%A7%D8%B5-a330-200p2f/"
        },
        {
          "name": "《埃及公报》",
          "url": "https://egyptian-gazette.com/egypt/egyptair-cargo-expands-fleet-boosts-daily-capacity-by-60/"
        }
      ]
    },
    {
      "id": "2026-12-20-coalition-intercepts-riyadh-missile-drone",
      "date": "2026-12-20",
      "publishedBjt": "2026-12-20 07:39",
      "bots": [
        "中东航空货运与空域快讯"
      ],
      "botIds": [
        "me-airspace"
      ],
      "title": "沙特主导联军拦截射向利雅得地区的1枚巡航导弹和1架无人机",
      "summary": "支持也门合法政府联军北京时间12月20日03:54经沙特通讯社通报，防空部队拦截并摧毁胡塞武装射向利雅得地区的1枚巡航导弹及1架无人机，未通报地面伤亡或机场受损。",
      "category": "突发与异常",
      "region": "中东与中亚",
      "verification": "官方证实",
      "sources": [
        {
          "name": "沙特通讯社（导弹）",
          "url": "https://x.com/Spa_Eng/status/2134376824238915629"
        },
        {
          "name": "沙特通讯社（无人机）",
          "url": "https://x.com/Spa_Eng/status/2134376883756376388"
        }
      ]
    },
    {
      "id": "2026-12-20-ras-isa-port-strike-houthi-red-sea-threat",
      "date": "2026-12-20",
      "publishedBjt": "2026-12-20 07:39",
      "bots": [
        "中东航空货运与空域快讯"
      ],
      "botIds": [
        "me-airspace"
      ],
      "title": "联军打击也门拉斯伊萨港3艘船只及储油设施，胡塞威胁打击沙特红海港口",
      "summary": "联军北京时间12月20日02:55–02:56通报，对3艘绕过联合国核查机制（UNVIM）、向胡塞控制的拉斯伊萨港运送物资的船只采取行动，并打击该港储罐和浮式储存设施，警告将打击任何未经授权绕过UNVIM进入也门港口的船只。胡塞军事发言人随后警告人员与航运公司立即撤离沙特红海沿岸港口；这是威胁，不是已确认的港口遇袭。",
      "category": "突发与异常",
      "region": "中东与中亚",
      "verification": "官方证实",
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
        },
        {
          "name": "ABC／路透、美联社",
          "url": "https://www.abc.net.au/news/2026-12-20/saudi-strikes-hit-yemen-while-houthis-target-saudi-power/107520660"
        }
      ]
    },
    {
      "id": "2026-12-19-egyptair-resume-cairo-riyadh",
      "date": "2026-12-19",
      "publishedBjt": "2026-12-19 07:37",
      "bots": [
        "中东航空货运与空域快讯"
      ],
      "botIds": [
        "me-airspace"
      ],
      "title": "埃及航空计划12月21日起恢复开罗—利雅得每日航班（MS651/MS652）",
      "summary": "埃及航空宣布计划自12月21日起恢复开罗—利雅得每日航班（MS651/MS652）。这是计划复航，尚未实际执飞。其余海湾枢纽（迪拜、阿布扎比、多哈、科威特）及欧美亚主要航司过去24小时未见新增官方关闭或停航变更。",
      "category": "航线与运力",
      "region": "中东与中亚",
      "verification": "媒体报道",
      "sources": [
        {
          "name": "SEE News",
          "url": "https://see.news/egyptair-to-resume-daily-cairo-riyadh-flights-on-december-21"
        }
      ]
    },
    {
      "id": "2026-12-18-ncbfaa-foreign-importer-of-record-phased-plan",
      "date": "2026-12-18",
      "publishedBjt": "2026-12-18 08:20",
      "bots": [
        "空运早报"
      ],
      "botIds": [
        "aircargo-morning"
      ],
      "title": "美国外国登记进口人新规诉讼：CBP拟于2027年1月5日前发布临时最终规则，列出分阶段执行安排",
      "summary": "美国全国报关行与货代协会（NCBFAA）诉美国的外国登记进口人新规一案中，双方12月16日向美国国际贸易法院提交共同状态报告（案号1:26-cv-05841）。所附预期条款写明，美国海关与边境保护局（CBP）打算在2027年1月5日前发布临时最终规则（TFR），目前没有确定发布日期。按预期条款，2027年1月5日起未申报进口人属于美国还是外国登记进口人的申报会被拒绝；报关行须在2027年1月31日前提交CTPAT申请才有资格获得临时豁免；2027年5月5日起外国登记进口人须使用经CTPAT验证的报关行，或在1月31日前已提交申请的经CTPAT认证报关行；临时豁免期至2028年7月27日结束。法院命令双方在12月22日前提交下一份共同状态报告。这些是诉讼文件中列出的预期安排，TFR尚未发布。",
      "category": "海关与合规",
      "region": "北美",
      "verification": "官方证实",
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
          "name": "CBP 外国登记进口人规则页面",
          "url": "https://www.cbp.gov/trade/strengthening-customs-enforcement/heightened-requirements-foreign-importers-record"
        }
      ]
    },
    {
      "id": "2026-12-18-hormuz-tanker-strikes-ukmto-252-254",
      "date": "2026-12-18",
      "publishedBjt": "2026-12-18 07:36",
      "bots": [
        "中东航空货运与空域快讯"
      ],
      "botIds": [
        "me-airspace"
      ],
      "title": "UKMTO：12月17日两艘油轮在霍尔木兹海峡被不明抛射物击中",
      "summary": "UKMTO第252号警告：12月17日04:00一艘油轮出峡经过霍尔木兹海峡时被不明抛射物击中，全体船员安全；Seatrade援引Vanguard称该船为新加坡籍“Navig8 Prestige JKB”，机舱起火。第254号警告：12月17日17:11一艘油轮在霍尔木兹海峡被不明抛射物击中右舷；Seatrade援引Vanguard称该船为利比里亚籍“Diamond Shine”，船员住舱起火，无人受伤。UKMTO均未公布船名。",
      "category": "突发与异常",
      "region": "中东与中亚",
      "verification": "官方证实",
      "sources": [
        {
          "name": "UKMTO 252号帖",
          "url": "https://x.com/UK_MTO/status/2133434151638384814"
        },
        {
          "name": "UKMTO 252号警告原文PDF",
          "url": "https://www.ukmto.org/-/media/ukmto/products/20261217-ukmto_warning_252_26.pdf"
        },
        {
          "name": "Seatrade Maritime",
          "url": "https://www.seatrade-maritime.com/security/flurry-of-attacks-may-mark-record-day-in-middle-east-conflict"
        },
        {
          "name": "UKMTO 254号帖",
          "url": "https://x.com/UK_MTO/status/2133521272466252049"
        },
        {
          "name": "UKMTO 254号警告原文PDF",
          "url": "https://www.ukmto.org/-/media/ukmto/products/20261217-ukmto_warning_254_26.pdf"
        },
        {
          "name": "Daily News Egypt Africa",
          "url": "https://africa.dailynewsegypt.com/hormuz-tanker-strike-ukmto/"
        }
      ]
    },
    {
      "id": "2026-12-18-fujairah-anchorage-reclassified-attack",
      "date": "2026-12-18",
      "publishedBjt": "2026-12-18 07:36",
      "bots": [
        "中东航空货运与空域快讯"
      ],
      "botIds": [
        "me-airspace"
      ],
      "title": "UKMTO将富查伊拉锚地事件由“可疑活动”改列为“袭击”",
      "summary": "UKMTO第249号警告北京时间12月18日01:04更新，将富查伊拉锚地事件由“可疑活动”改列为“袭击”。航运媒体称12月16日富查伊拉锚地有三艘油轮遭无人机袭击：Ocean Loyalty起火、一名船员受伤，Plata Singapore船首受损，Mooni上层建筑起火。",
      "category": "突发与异常",
      "region": "中东与中亚",
      "verification": "官方证实",
      "sources": [
        {
          "name": "UKMTO 249号更新帖",
          "url": "https://x.com/UK_MTO/status/2133609276929441839"
        },
        {
          "name": "UKMTO 249号更新原文PDF",
          "url": "https://www.ukmto.org/-/media/ukmto/products/20261216-ukmto_warning_249_26-update-001.pdf"
        },
        {
          "name": "Maritime Optima",
          "url": "https://maritimeoptima.com/maritime-news/ocean-loyalty-and-plata-singapore-hit-by-drones-at-fujairah-anchorage"
        }
      ]
    },
    {
      "id": "2026-12-18-lilac-tanker-djibouti-correction",
      "date": "2026-12-18",
      "publishedBjt": "2026-12-18 07:36",
      "bots": [
        "中东航空货运与空域快讯"
      ],
      "botIds": [
        "me-airspace"
      ],
      "title": "UKMTO更正：吉布提外海遇袭油轮“Lilac”没有沉没，仍在燃烧",
      "summary": "UKMTO北京时间12月18日04:33发布第250号警告更新，写明吉布提外海遇袭油轮“Lilac”没有沉没、仍在燃烧，4名船员报告失踪。吉布提财长称船上26人中19人获救、7人失踪（含3名安保人员），与UKMTO口径不一致；印度海军参与搜救。胡塞未认领。",
      "category": "突发与异常",
      "region": "中东与中亚",
      "verification": "官方证实",
      "sources": [
        {
          "name": "UKMTO 250号更新帖",
          "url": "https://x.com/UK_MTO/status/2133661921685418043"
        },
        {
          "name": "UKMTO 250号更新原文PDF",
          "url": "https://www.ukmto.org/-/media/ukmto/products/20261216-ukmto_warning_250_26-update-001.pdf"
        },
        {
          "name": "BBC",
          "url": "https://www.bbc.co.uk/news/articles/c5n4eeg3eej3o"
        },
        {
          "name": "Seatrade Maritime",
          "url": "https://www.seatrade-maritime.com/security/saudi-operated-tanker-sunk-in-attack-off-djibouti"
        }
      ]
    },
    {
      "id": "2026-12-18-coalition-intercepts-eastern-province-missiles",
      "date": "2026-12-18",
      "publishedBjt": "2026-12-18 07:26",
      "bots": [
        "中东航空货运与空域快讯",
        "X-空运"
      ],
      "botIds": [
        "me-airspace",
        "x-aircargo"
      ],
      "title": "沙特主导联军拦截并摧毁两枚射向沙特东部省的胡塞弹道导弹",
      "summary": "联军北京时间12月17日10:45通报，拦截并摧毁两枚射向沙特东部省的胡塞弹道导弹；沙特民防此前对东部省发出预警，随后称危险已解除。通报未提到机场运行受影响。",
      "category": "突发与异常",
      "region": "中东与中亚",
      "verification": "官方证实",
      "sources": [
        {
          "name": "沙特通讯社",
          "url": "https://x.com/Spa_Eng/status/2133393034079252930"
        },
        {
          "name": "半岛电视台",
          "url": "https://www.aljazeera.com/news/2026/12/17/yemeni-forces-houthis-clash-in-taiz-missiles-downed-over-saudi-arabia"
        },
        {
          "name": "Arab News（拦截通报）",
          "url": "https://x.com/arabnews/status/2133390145403404588"
        },
        {
          "name": "Arab News（民防）",
          "url": "https://x.com/arabnews/status/2133356614425948654"
        }
      ]
    },
    {
      "id": "2026-12-18-us-sanctions-forwarder-screening-pegasus",
      "date": "2026-12-18",
      "publishedBjt": "2026-12-17 19:19",
      "bots": [
        "ACNews & Loadstar"
      ],
      "botIds": [
        "acnews-loadstar"
      ],
      "title": "货代即使制裁筛查未命中，仍可能因违反美国制裁面临处罚",
      "summary": "The Loadstar报道，加州Pegasus Worldwide Logistics于10月同意支付175,015美元和解。该货代核对了中国供应商的新名称，名单上没有匹配，但运输文件上的电话号码仍在制裁名单上，美国海关在长滩扣留了这台价值5,950美元的机器。OFAC还指出，筛查发生在货物即将离开中国之前，而此时货代已经协助安排了运输。",
      "category": "海关与合规",
      "region": "北美",
      "verification": "媒体报道",
      "sources": [
        {
          "name": "The Loadstar",
          "url": "https://theloadstar.com/us-sanctions-can-catch-freight-forwarders-even-after-screening/"
        }
      ]
    }
  ]
};
