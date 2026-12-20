/* Bot 增量快讯数据源（与 daily-news-data.js / data/daily-news/ 完全独立；不被 daily-cargo-news.yml 覆盖） */
window.BOT_NEWS_DATA = {
  "schemaVersion": "1.0",
  "updatedAtBjt": "2026-12-20 15:51",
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
    "keptIncremental": 21,
    "droppedIrrelevantOrNonNews": 8,
    "mergedAcrossBotsOrBullets": 9,
    "note": "计数口径：6个bot在2026-12-18至12-20推送正文中的新闻条目，跨bot合并前按条目计，共66条。hiddenAsDuplicate=28条与网站data/daily-news/2026-12.json为同一事件；droppedIrrelevantOrNonNews=8条，含与航空/空域/货运/海运物流无关的中东条目、油价、LinkedIn回顾帖，以及中东bot明确不作采信的迟报；mergedAcrossBotsOrBullets=9条为跨bot或同一事件的多条报道，已并入保留条目；keptIncremental=21。66=28+8+9+21。"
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
      "id": "2026-12-20-riyadh-airport-pause-34min",
      "date": "2026-12-20",
      "publishedBjt": "2026-12-20 07:39",
      "bots": [
        "中东航空货运与空域快讯"
      ],
      "botIds": [
        "me-airspace"
      ],
      "title": "利雅得机场12月20日凌晨再次短时暂停运行约34分钟，已恢复",
      "summary": "沙特非官方航空资讯账号「صدى الطيران」通报，利雅得哈立德国王国际机场于北京时间12月20日01:04暂停运行，进港航班空中盘旋、未备降，01:38恢复运行，为连续第二天凌晨出现短时运行中断。沙特民航局或机场官方未宣布关闭。其余海湾枢纽（迪拜、阿布扎比、多哈、科威特）及EASA中东冲突区通告（CZIB有效至2027-01-31）过去24小时未见新增停航或关闭公告。",
      "category": "突发与异常",
      "region": "中东与中亚",
      "verification": "待核",
      "sources": [
        {
          "name": "صدى الطيران（利雅得暂停）",
          "url": "https://x.com/sada_altayaran/status/2134334426012360967"
        },
        {
          "name": "صدى الطيران（利雅得恢复）",
          "url": "https://x.com/sada_altayaran/status/2134342700350509180"
        },
        {
          "name": "EASA 冲突区通告",
          "url": "https://www.easa.europa.eu/en/domains/air-operations/czibs"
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
      "id": "2026-12-20-irgc-claims-four-tankers-hormuz",
      "date": "2026-12-20",
      "publishedBjt": "2026-12-20 07:39",
      "bots": [
        "中东航空货运与空域快讯"
      ],
      "botIds": [
        "me-airspace"
      ],
      "title": "伊朗革命卫队海军称霍尔木兹海峡周六累计4艘油轮爆炸起火，UKMTO无新增警告",
      "summary": "伊朗迈赫尔通讯社12月19日援引革命卫队海军称，周六下午又有2艘在霍尔木兹海峡东部进行船对船原油过驳的油轮爆炸起火，周六以来累计4艘“违规油轮”爆炸。UKMTO过去24小时未发布新增袭击警告，主流媒体也未独立核实船名与伤亡。",
      "category": "突发与异常",
      "region": "中东与中亚",
      "verification": "待核",
      "sources": [
        {
          "name": "迈赫尔通讯社",
          "url": "https://en.mehrnews.com/news/250224/Two-other-tankers-explode-in-Hormuz-Strait-IRGC-Navy"
        },
        {
          "name": "半岛电视台",
          "url": "https://www.aljazeera.com/news/2026/12/19/iran-targets-ship-to-ship-transfers-can-it-drive-down-hormuz-shipping"
        }
      ]
    },
    {
      "id": "2026-12-20-iata-industry-net-profit-outlook",
      "date": "2026-12-20",
      "publishedBjt": "2026-12-20 07:06",
      "bots": [
        "LinkedIn 监控员"
      ],
      "botIds": [
        "linkedin"
      ],
      "title": "IATA图表：全球航空业净利润预计从2026年216亿美元降至2027年139亿美元",
      "summary": "IATA发布的图表显示，全球航空业净利润预计从2025年的444亿美元降至2026年的216亿美元、2027年的139亿美元，净利率相应从4.1%降至1.8%、1.1%，原因归于能源成本上涨快于收入。该数据为包含客运在内的整个航空业利润，并非货运单独利润。",
      "category": "市场与货代",
      "region": "全球",
      "verification": "社媒线索",
      "sources": [
        {
          "name": "IATA 的 LinkedIn 帖",
          "url": "https://www.linkedin.com/posts/weeklychart-share-7540003501532168192-LBve/"
        }
      ]
    },
    {
      "id": "2026-12-19-saudi-three-airports-short-pauses",
      "date": "2026-12-19",
      "publishedBjt": "2026-12-19 07:37",
      "bots": [
        "中东航空货运与空域快讯"
      ],
      "botIds": [
        "me-airspace"
      ],
      "title": "达曼、吉达、利雅得三大机场12月19日凌晨接连短时暂停运行，利雅得约1小时22分钟，均已恢复",
      "summary": "沙特非官方航空资讯账号「صدى الطيران」通报：达曼机场12月19日01:33–01:46短时暂停；吉达01:56–02:30暂停、进港航班盘旋未备降，02:50提示机场出现严重拥堵；利雅得02:09–03:32暂停约1小时22分钟、进港盘旋未备降；03:34称沙特所有主要机场已恢复正常运行。未见民航局或机场官方宣布关闭。",
      "category": "突发与异常",
      "region": "中东与中亚",
      "verification": "待核",
      "sources": [
        {
          "name": "صدى الطيران（达曼暂停）",
          "url": "https://x.com/sada_altayaran/status/2133978873922760829"
        },
        {
          "name": "صدى الطيران（吉达暂停）",
          "url": "https://x.com/sada_altayaran/status/2133984657716732369"
        },
        {
          "name": "صدى الطيران（利雅得暂停）",
          "url": "https://x.com/sada_altayaran/status/2133987955043713440"
        },
        {
          "name": "صدى الطيران（利雅得恢复）",
          "url": "https://x.com/sada_altayaran/status/2134008881135112493"
        },
        {
          "name": "صدى الطيران（主要机场正常）",
          "url": "https://x.com/sada_altayaran/status/2134009474771833217"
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
      "id": "2026-12-19-iran-navy-claims-tanker-mine-hormuz",
      "date": "2026-12-19",
      "publishedBjt": "2026-12-19 07:37",
      "bots": [
        "中东航空货运与空域快讯"
      ],
      "botIds": [
        "me-airspace"
      ],
      "title": "伊朗海军单方面宣称一艘油轮在霍尔木兹海峡东部触雷起火，未获独立证实",
      "summary": "伊朗海军12月18日单方面宣称，一艘违规油轮在霍尔木兹海峡东部触雷起火并失去动力。未见UKMTO或主流媒体独立证实，且不确定是否与此前已报事件重叠。UKMTO自12月18日254号警告以来仅发布例行每周综述，无新增商船遇袭警告。",
      "category": "突发与异常",
      "region": "中东与中亚",
      "verification": "待核",
      "sources": [
        {
          "name": "伊朗海军宣称转述",
          "url": "https://x.com/SailorDF/status/2134015151355396312"
        },
        {
          "name": "UKMTO 周报帖",
          "url": "https://x.com/UK_MTO/status/2133880402318102818"
        }
      ]
    },
    {
      "id": "2026-12-19-tac-index-frankfurt-outbound-up",
      "date": "2026-12-19",
      "publishedBjt": "2026-12-19 07:11",
      "bots": [
        "LinkedIn 监控员"
      ],
      "botIds": [
        "linkedin"
      ],
      "title": "TAC截至12月14日当周：全球空运指数BAI00周涨3.3%，法兰克福出港BAI20一周涨20.5%",
      "summary": "TAC Index称，截至12月14日当周，全球空运指数BAI00周涨3.3%，同比涨19.7%；法兰克福出港BAI20在北美方向带动下单周涨20.5%，同比涨51.9%，超过前两年旺季高点；伦敦出港BAI40跌3.8%。这些是指数点位变化，不是美元/公斤的航线报价。",
      "category": "市场与货代",
      "region": "全球",
      "verification": "社媒线索",
      "sources": [
        {
          "name": "TAC Index 的 LinkedIn 帖",
          "url": "https://www.linkedin.com/posts/tacindex-balticairfreightindex-globalaircargo-share-7539268163310534656-26YK/"
        }
      ]
    },
    {
      "id": "2026-12-19-lithium-ion-soc-packed-with-equipment",
      "date": "2026-12-19",
      "publishedBjt": "2026-12-19 07:11",
      "bots": [
        "LinkedIn 监控员"
      ],
      "botIds": [
        "linkedin"
      ],
      "title": "合规提醒：2026年IATA收紧与设备同箱包装的锂离子电池荷电状态要求",
      "summary": "一条LinkedIn合规提醒帖称，2026年IATA收紧了与设备同箱包装的锂离子电池的荷电状态（SoC）要求，帖子未写出具体限值。",
      "category": "海关与合规",
      "region": "全球",
      "verification": "待核",
      "sources": [
        {
          "name": "Erik K. 的 LinkedIn 帖",
          "url": "https://www.linkedin.com/posts/erik-koistinen_two-identical-power-tools-same-buyer-same-share-7539819795865591808-_c-2/"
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
      "id": "2026-12-18-riyadh-evening-pause-diversions",
      "date": "2026-12-18",
      "publishedBjt": "2026-12-18 07:30",
      "bots": [
        "中东航空货运与空域快讯",
        "X-空运"
      ],
      "botIds": [
        "me-airspace",
        "x-aircargo"
      ],
      "title": "利雅得机场12月17日晚间短时停止运行，多班进港航班备降麦地那、哈伊勒",
      "summary": "非官方航空资讯账号「صدى الطيران」北京时间12月17日21:58称利雅得机场运行暂时停止；22:30至23:23列出备降航班，包括flynas KNE150、沙特航空SVA1672、flyadeal FAD138等，备降麦地那或哈伊勒；23:12称利雅得开始恢复运行。同一账号也称12月17日11:27利雅得机场临时停止空中运行，约十几分钟后恢复。联军经沙特通讯社12月18日00:42通报拦截并摧毁两架射向利雅得地区的胡塞无人机。未见官方宣布机场关闭。",
      "category": "突发与异常",
      "region": "中东与中亚",
      "verification": "待核",
      "sources": [
        {
          "name": "صدى الطيران（利雅得停止）",
          "url": "https://x.com/sada_altayaran/status/2133562491921670492"
        },
        {
          "name": "صدى الطيران（备降名单）",
          "url": "https://x.com/sada_altayaran/status/2133583759257538771"
        },
        {
          "name": "صدى الطيران（利雅得恢复）",
          "url": "https://x.com/sada_altayaran/status/2133581193962475925"
        },
        {
          "name": "沙特通讯社（联军拦截无人机）",
          "url": "https://x.com/Spa_Eng/status/2133603777777426627"
        },
        {
          "name": "صدى الطيران（12/17日间利雅得恢复）",
          "url": "https://x.com/sada_altayaran/status/2133407431862702113"
        }
      ]
    },
    {
      "id": "2026-12-18-dammam-short-pause",
      "date": "2026-12-18",
      "publishedBjt": "2026-12-18 07:30",
      "bots": [
        "中东航空货运与空域快讯",
        "X-空运"
      ],
      "botIds": [
        "me-airspace",
        "x-aircargo"
      ],
      "title": "达曼机场12月18日凌晨一度停止运行，约10分钟后恢复",
      "summary": "非官方航空资讯账号「صدى الطيران」北京时间12月18日01:09称达曼机场运行暂时停止，01:19称恢复；00:16该账号称沙特主要机场当时运行正常。未见机场官方公告。",
      "category": "突发与异常",
      "region": "中东与中亚",
      "verification": "待核",
      "sources": [
        {
          "name": "صدى الطيران（达曼停止）",
          "url": "https://x.com/sada_altayaran/status/2133610577595629684"
        },
        {
          "name": "صدى الطيران（达曼恢复）",
          "url": "https://x.com/sada_altayaran/status/2133613174578696629"
        },
        {
          "name": "صدى الطيران（主要机场正常）",
          "url": "https://x.com/sada_altayaran/status/2133597222151598446"
        }
      ]
    },
    {
      "id": "2026-12-18-jeddah-riyadh-morning-holding",
      "date": "2026-12-18",
      "publishedBjt": "2026-12-18 07:30",
      "bots": [
        "中东航空货运与空域快讯"
      ],
      "botIds": [
        "me-airspace"
      ],
      "title": "吉达、利雅得12月18日清晨进港航班盘旋，社交帖称“暂停航班”",
      "summary": "社交账号北京时间12月18日03:57、06:03称吉达阿卜杜勒阿齐兹机场暂停航班，航班跟踪显示沙特航空SV228、SV120、SV302、SV126及沙特货运SV934阿姆斯特丹—吉达等在吉达以西盘旋；06:27称利雅得出现盘旋；06:37称开罗航空SM425赫尔格达—吉达改飞备降机场。非官方账号当日汇总称吉达未宣布全面关闭、利雅得持续运行但部分滑行道和停机位有关闭或限制。",
      "category": "突发与异常",
      "region": "中东与中亚",
      "verification": "社媒线索",
      "sources": [
        {
          "name": "社交帖（吉达 03:57）",
          "url": "https://x.com/k_h_0o/status/2133652797795279329"
        },
        {
          "name": "社交帖（吉达 06:03）",
          "url": "https://x.com/k_h_0o/status/2133684556578594996"
        },
        {
          "name": "社交帖（利雅得 06:27）",
          "url": "https://x.com/k_h_0o/status/2133690663376163222"
        },
        {
          "name": "社交帖（SM425 改航）",
          "url": "https://x.com/k_h_0o/status/2133693108986773549"
        },
        {
          "name": "صدى الطيران（当日机场汇总）",
          "url": "https://x.com/sada_altayaran/status/2133669787842572785"
        }
      ]
    },
    {
      "id": "2026-12-18-najran-jizan-abha-notam-closures",
      "date": "2026-12-18",
      "publishedBjt": "2026-12-18 07:26",
      "bots": [
        "X-空运",
        "中东航空货运与空域快讯"
      ],
      "botIds": [
        "x-aircargo",
        "me-airspace"
      ],
      "title": "航行通告：沙特奈季兰、吉赞机场关闭延至12月24日，艾卜哈每日夜间关闭",
      "summary": "第三方航行通告汇总显示，奈季兰机场（NOTAM OENG A4272/26）自北京时间12月16日16:10关闭至12月24日23:00；吉赞机场（NOTAM OEGN A4271/26）自12月16日16:09起关闭，非官方汇总称关闭至12月24日；艾卜哈机场（NOTAM OEAB A4270/26）自12月16日起每天北京时间23:00至次日11:00关闭，至12月24日。这是沙特南部机场的关闭通告，不是利雅得、吉达、达曼关闭；汇总称沙特空域没有生效的全国关闭通告。",
      "category": "机场与口岸",
      "region": "中东与中亚",
      "verification": "待核",
      "sources": [
        {
          "name": "صدى الطيران（机场运行汇总）",
          "url": "https://x.com/sada_altayaran/status/2133669714622570547"
        },
        {
          "name": "sitmap 沙特空域状态",
          "url": "https://sitmap.live/status/airspace/saudi-arabia"
        },
        {
          "name": "صدى الطيران（当日机场汇总）",
          "url": "https://x.com/sada_altayaran/status/2133669787842572785"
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
