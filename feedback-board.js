(function () {
  "use strict";

  if (window.FRZFeedback) return;

  var WORK_EMAIL = "bill.feng@lucky-way.com";

  /* 近期已核实入库的真实数据校准记录（严禁编造虚构航班或虚构署名） */
  var CALIBRATION_LOG = [
    {
      date: "2026-12-30",
      scope: "UX (996)",
      tag: "新专馆并网与南美宽体净载校准",
      tone: "blue",
      title: "欧罗巴航空货运 (UX·996) 专馆并网：MAD 单枢纽 56 站、全机队 62 机 168.0h 守恒与 HAV 空域预警入库",
      detail: "新增 UX(996，AEA 母公司 + OVA 支线) 全球时刻专馆：覆盖在册 62 架纯客机（29×B787 宽体完飞 339 段/2,640.3h + 33×B737 窄体完飞 1,223 段/1,577.3h，0 货机，旧 A330 全清退）以 MAD (WFS) 辐射的 56 座直通航点（60 条宽窄航段：拉美 22 点、MIA/JFK、JNB 与 TLV 共 26 座远程点全系纯 B787 宽体，含 12-18 首航 SAL 3/W 与 BAQ 3/W，GYE 与 UIO 独立拆环直飞）；明确下舱 PMC 按 11.5 CBM 核算与南锥体 B787-9 满客净载 8–13t 边界、AMS 特定 6/W 星期锁宽体铁律、EASA CZIB-2026-10 古巴 HAV 连停预警及回程 PUJ 补油，并物理剥离 Azul 577 湿租线 AD8755/54 VCP 与自营 0/W 的 CDG/LHR/LGG/BER/MEX/NLU/TFS/REC。"
    },
    {
      date: "2026-12-29",
      scope: "QF (081)",
      tag: "新专馆并网与四级舱门校准",
      tone: "blue",
      title: "澳洲航空 / 澳航货运 (QF·081) 专馆并网：49 架活跃宽体、13 架货机四级舱门标尺与第五航权美线 B747-400F 入库",
      detail: "新增 QF(081，QFA 本线 + EFA 全资货运子公司 + 专职湿租) 全球时刻专馆：覆盖窗内活跃 49 架国际宽体（9×A380 + 14×B787-9 + 12×A330-300 + 14×A330-200）、51 架越洋窄体子机队及 13 架活跃 Freighter（2×Atlas 专职湿租原厂鼻门 B747-400F N409MC/N492MC 飞 CKG→PVG→ANC→ORD 1/W 与 PVG→ANC→JFK 2/W 第五航权美线［周六虚挂 QF7557 零执飞已拦截］+ 2×EFA 自营 A330-202P2F VH-EBE/VH-EBF 飞 PVG→SIN→SYD 与 HKG→SYD［左前主舱门净高 256.5cm 仅接 Q6 ≤244cm，禁装 Q7 超高板］+ ZK-TLL B737-400SF 88×125in 窄板跨塔斯曼 + 8×A321P2F 境内 WSI 夜航）；同步区分 QF7526 周日 18:25 白班与 D4/D6 凌晨班交仓时限、标出 SYD→AKL D2/D7 全天零宽体排班，并清理澳洲境内退役 BAe 146QT 残留空号 QF74xx 与停航客班 MEL→HNL / DRW→SIN 共 16 项排雷清单。"
    },
    {
      date: "2026-12-29",
      scope: "CF (804)",
      tag: "新专馆并网与双源补盲",
      tone: "blue",
      title: "中国邮政航空 (CF·804) 专馆并网：自有 36 架全侧门机队、补回 CTU→RGN (757F) 与 11 口岸 16 线逐班校准入库",
      detail: "新增 CF(804) 时刻专馆（自有 B- 在册 36 架纯波音侧货门 Freighter：2×B777F 宽体 B-221X/B-221Y + 5×B757-200PCF + 18×B737-800BCF + 11×B737-300/400SF，0 客机 belly；硬隔离美籍 5Y［主单 369］邮政涂装湿租 B747-400F N438GT 外航串号）；收录大陆 11 口岸直飞 LUX / LGG、缅甸 RGN（双源补回 CTU→RGN CF239 B757-200PCF，常态 D4/D7 上午飞）及日韩菲与 TPE 共 16 条正班（申报槽位 56/W［YIW 单机周二夜航隔 40 分钟最高并发 55/W］，12/18–24 基准周完飞 48/W），拆清 NKG→LUX CF255 与周六准点 CF263、提示 FOC→CRK 凌晨抢飞与 CAN→BKK CF281 冬春在册休航槽客运软件自动滚延误陷阱，并校准 B737-800BCF 原厂 88×125 / 96×125 弧顶双板规与 EMS 邮件优先边界。"
    },
    {
      date: "2026-12-29",
      scope: "CB (550)",
      tag: "新专馆并网与航路校准",
      tone: "blue",
      title: "比利时航空货运 (CB·550) 专馆并网：2 架纯原厂鼻门 B747-87UF、三源四窗对账与 BRU/LGG 落地场校准入库",
      detail: "新增达飞集团旗下独立比利时 AOC 纯 Freighter 承运人 Air Belgium (CB/ABB，IATA 记录主单前缀 550，同集团 2C 为 003，旧 KF 142 已作废，出单须逐票确认) 时刻专馆：覆盖现役 2 架纯原厂机头鼻门 B747-87UF（OO-LFC / OE-LFD，鼻门物理开口高 249 cm、标准板轮廓 244 cm，后侧门开口高 305 cm、Q7 高板轮廓 300 cm，0 客机 belly）；收录大陆 CTU / CGO 直通比利时 BRU / LGG 2 座商业目的站（达飞官网列 7/W，12/18–24 节前基准周实飞 8 班，12/22–28 近 7 天受圣诞假与 OO-LFC 停场影响实飞 3 班），将 ASB 对齐为与跨太 ANC 一致的纯技术补油经停点（非商业卸货站），并校准外部静态表虚挂 GYD 及误将 CB886 标落 BRU（实飞全落 90 km 外的 LGG）风险。"
    },
    {
      date: "2026-12-29",
      scope: "UC / LA (145 · 045)",
      tag: "新专馆并网与分母校准",
      tone: "blue",
      title: "南美航空货运 LATAM Cargo (145/985/549/045) 专馆并网：20 架 B767F 双排 PAG 红线、BRU 12进12出守恒与 23 门户联运入库",
      detail: "新增 UC(145/985/549/462/045) 全球时刻专馆（中国及亚太自营 0/W，经美 6 港、墨 2 港、欧 10 港、澳新 3 港及南非 2 港共 23 个公开门户承接外航 SPA 头程）；硬拆物理去重南下离港架次（W01 84/W → W03 95/W 主舱 + 259/W 宽体）与 O-D 触达班次，校准欧洲南向经 SID 补油当日晚抵 VCP（AMS 当前 0/W Freighter）、B767-300F/BCF 双排 224cm PAG 窄板底红线，并剥离 ATL 官网误标 Freighter 的达美客班及 MIA→BOG/UIO 窄体 A320 散舱。"
    },
    {
      date: "2026-12-28",
      scope: "YG (860)",
      tag: "新专馆并网与转场校准",
      tone: "blue",
      title: "圆通航空 (YG·860) 专馆并网：12 架全侧门机队、JNH 东方天地港宽体转场与三口岸出境网络入库",
      detail: "新增 YG(860) 时刻专馆（在册 12 架纯侧货门 Freighter：当期国际活跃 2×B767-300BDSF 宽体 B-221F/B-221H + 5×B757-200PCF 窄体 PAG 板，0 客机 belly；标注 B-2859 已改挂 B-MBV 调赴 MFM、B-2862 已转 CO）；收录大陆 KMG / WNZ / JNH 三口岸直飞南亚（DAC/KHI/DEL/LHE/MAA）与 ICN/MNL 共 8 条出境正班（排 30/W · W52 完飞 29/W），隔离 HGH 历史残留空槽与圣诞暂停的 JNH→BUD 间歇欧线。"
    },
    {
      date: "2026-12-23",
      scope: "JG (619)",
      tag: "新专馆并网与代码校准",
      tone: "blue",
      title: "京东航空 (JG·619) 专馆并网：15 架全侧门 Freighter 双轨机队、南亚宽体与 13 口岸出境网络入库",
      detail: "新增 JG(619) 时刻专馆（1 架宽体 A330-243P2F B-32Q8 + 14 架窄体 B737-800BCF，当期活跃 13 架、2 架定检或停场，0 客机 belly）；收录大陆 13 口岸直飞 11 座境外及 HKG 航点共 16 条正班（49/W = 南亚宽体 HFE/CKG→DEL/NMI 10/W + 窄体日韩东南亚供港 39/W），同步在 AWB 词典将 619 二字码由旧误标 JI 校准为标准 JG，并隔离 CKG→NMI、CAN→CRK/KUL 等未执飞静态排班及 HAK/PKX/DLC 单向进境回程。"
    },
    {
      date: "2026-12-23",
      scope: "7L (501)",
      tag: "新专馆并网与时刻校准",
      tone: "blue",
      title: "丝绸之路西部航空 (7L·501) 专馆并网：12 架宽体 Freighter 舱门分级、HKG 跨太直通与 GYD 同号干线校准",
      detail: "新增 7L(501) 全球时刻专馆（8 架原厂鼻门 B747F + 4 架纯 main-deck 侧门 B777F，0 客机 belly，隔离兄弟牌照 ZP 的 IL-76）；核实 PVG(8/W) 与 CGO(4/W) 纯鼻门直飞 GYD、HKG(5/W) 混排飞 GYD 加 2/W 纯 B747-8F 经 ANC 第五航权同班号直通 ORD/IAH/YYZ，经 GYD 辐射欧陆 10 站纯直飞（HHN 10/W、LGG 5/W、AMS 4/W、STN 3/W 等）、跨大西洋美墨巴 7 站、中东 6 站及中亚亚太 11 站，剥离 LGG→MAD(7L712) 与 STN→OSL(7L9601) 等外站换号回程集货段。"
    },
    {
      date: "2026-12-23",
      scope: "JL (131)",
      tag: "新专馆并网与时刻校准",
      tone: "blue",
      title: "日本航空 / JAL Cargo (JL·131) 专馆并网：3 架侧货门 B767-300F、东京双场分工与周中主槽截单校准",
      detail: "新增 JL(131) 全球时刻专馆（本部主线 145 架活跃波音/空客机队：3×B767-300F 侧货门无鼻门 + 100 宽体 + 42 窄体客机 belly，经 NRT/HND/KIX/NGO 四枢纽衔接大中华 9 口岸与 28 国际外站）；锁定 ISO 2026-W51 与众数主槽 STD/STA（TPE→NGO D1–D4 21:20 / D5 22:30），单列 Kalitta NRT→ORD 6/W 代码共享，隔离 HND↔DOH 停航及 ZIPAIR(745)/JTA(353)/大和国内 A321P2F。"
    },
    {
      date: "2026-12-22",
      scope: "MH (232)",
      tag: "新专馆并网与时刻校准",
      tone: "blue",
      title: "马来西亚航空 / MASkargo (MH·232) 专馆并网：3 架 A330F 全侧门、KUL→AMS 改经 DOH 与宽窄锁号提示",
      detail: "新增 MH(232) 全球时刻专馆（89 架商业活跃机队：3×A330F 无鼻门 + 32 宽体 + 54 窄体客机 belly，经 KUL 辐射 54 商业外站）；锁定标准 ISO 2026-W51 与撤轮挡 STD/STA，核实 CAN→KUL 7/W、PVG→KUL 5/W、HKG→KUL 4/W、TPE→KUL 2/W、KUL→PEN 46/W 与 KUL→BPN 2/W，隔离 Firefly 独立牌照及 QR8413 联营 B777F。"
    },
    {
      date: "2026-12-22",
      scope: "MS (077)",
      tag: "新专馆并网与时刻校准",
      tone: "blue",
      title: "埃及航空与货运 (MS·077) 专馆并网：URC 定期首航挂牌时刻、PVG 双班号与 CAI 同号混飞排雷",
      detail: "新增 MS(077) 全球时刻专馆（5×A330-200P2F + 1×B737-800SF 全侧门 Freighter + 19 宽体 / 48 窄体客机 belly，辐射 92 外站）；校准 URC→CAI (MS5083) D3 02:20→04:05 挂牌基准与 PVG→CAI (MS952+MS950) 4/W，隔离未首航的 HAK/HAN 并标注 CAI→OST (MS526) 宽窄同号混飞。"
    },
    {
      date: "2026-12-22",
      scope: "MF (731)",
      tag: "新专馆并网与时刻校准",
      tone: "blue",
      title: "厦门航空与商舟物流 (MF·731) 专馆并网：B-5159 提前起飞、DOH 冬春停航与 NRT 补油校准",
      detail: "新增 MF(731) 全球时刻专馆（商舟 B-5159 B737-800BCF 10/W + 10 架 B787 widebody 47/W + 窄体 belly 260/W）；剔除冬春停航至 2027-03-27 的 PKX/XMN→DOH 及 0/W 的 FOC→SUB / INC→HKG，标注 MF8997 头晚 22:45 提前 3h 起飞与 MF850 回程经停 NRT 补油。"
    },
    {
      date: "2026-12-18",
      scope: "CZ (784)",
      tag: "新线开航与限尺入库",
      tone: "blue",
      title: "南航物流 CAN→DWC 货机 2027-01-01 直飞开航（D1/D3/D5 3/W）与 B777F 主舱收运限尺联动",
      detail: "新增 2027-01-01 起 CAN→DWC B777F 直飞计划航线（D1/D3/D5 3/W，与 12 月当期 0/W 严格分轨），标注标准单件收运上限 310×240×290 cm（超高超宽带尺寸单票专项核载）并直连 ULD 舱门审单台；区分 DXB / DOH / RUH / IKA 仍维持停航。"
    },
    {
      date: "2026-12-17",
      scope: "5X (406)",
      tag: "新专馆并网与实飞校准",
      tone: "blue",
      title: "UPS 联合包裹航空 (5X·406) 286 架机队实飞专馆并网：BCF 无鼻门、印欧走向与跨日延误校准",
      detail: "新增 5X(406) 全球 Freighter 时刻专馆；校准 N578UP/N579UP 两架 B747-45E(BCF) 无鼻门混飞大中华、MD-11F 永久退役、当周西向经 BLR/DEL 进 CGN (DWC 0/W)、欧洲 DJ/MUK 13×B767F 合作层及 31* 保税 RFS 卡车点。"
    },
    {
      date: "2026-12-16",
      scope: "AFKLMP (057/074)",
      tag: "新专馆并网与停场校准",
      tone: "blue",
      title: "法荷航与马丁货运双枢纽并网：PH-MPS 停场零冗余与 RUH 延停校准",
      detail: "新增 AF(057·CDG) + KL/MP(074·AMS) 双枢纽时刻专馆；校准 PH-MPS(BCF) 自 2026-10-26 停场致 MP 仅 3 架 747ERF 零冗余运转、AF RUH 延停至 2027-02-28、KL 海湾客班 0/W 及 ORY 远程全迁 CDG。"
    },
    {
      date: "2026-12-16",
      scope: "K4 (272)",
      tag: "机队与控舱校准",
      tone: "amber",
      title: "B747F 鼻门与 BCF 侧门分轨及包机层隔离",
      detail: "拆分 16 架原生鼻门 B747-400F/ERF 与 6 架无鼻门 B747-400BCF 改装机，隔离本牌商业航线与 CVG / SDF 快递包机层，增加单票核实控舱方与尾号提示。"
    },
    {
      date: "2026-12-16",
      scope: "AA (001)",
      tag: "换季排班校准",
      tone: "blue",
      title: "DFW 转 GIG 连停 168h 预警与双节美境 RFS 班次核减",
      detail: "确认大中华区仅 PVG→DFW 自营 widebody belly（全机队 0 架 Freighter），新增 1/23 抵港遇 DFW→GIG 连停 6 天须改经 MIA 预警，同步 W52/W53 美境 RFS 班次核减。"
    },
    {
      date: "2026-12-16",
      scope: "IAG (125/075/053)",
      tag: "停航与限高校准",
      tone: "amber",
      title: "中东停航航段剔除与 MAD 二程宽窄体混飞锁舱警示",
      detail: "剔除 12 月停航的 IB DOH→MAD 及 BA RUH / JED / AUH 航段；对 MAD→JFK / SDQ / SJU 宽窄混飞线增补打 PMC / PAG 大板必锁宽体航班号提示。"
    },
    {
      date: "2026-12-16",
      scope: "AWB / 计算工具",
      tag: "算法口径校准",
      tone: "green",
      title: "主单三字前缀库上线与靠级计算器 M 临界重口径修正",
      detail: "新增主单前缀 Mod 7 校验与 SHC 特货速查；修正最低收费 M 高于下一档门槛总价时的靠级临界点折算逻辑，并解耦包板固定押金基数与单票附加费。"
    },
    {
      date: "2026-12-15",
      scope: "LH (020)",
      tag: "舱门防误判校准",
      tone: "blue",
      title: "B747-8i / 747-400 纯客腹限高标注与 3S 参考层隔离",
      detail: "明确标注 LH 旗下 B747 全系均为纯客机 belly（无鼻门、限高约 160cm），并将公开记录未证实 020 共挂分舱的 AeroLogic (3S) 独立移至专馆参考层。"
    },
    {
      date: "2026-12-14",
      scope: "NH/KZ (205/933)",
      tag: "口岸收货校准",
      tone: "green",
      title: "剔除 HND→IST 货邮停收线与 HND↔NRT 跨场卡转时效补齐",
      detail: "剔除全货邮停收的 HND→IST 航班，区分欧美干线 205/933 互挂与亚洲区内纯 933 主单，补齐双场保税 RFS 卡转 8–14h+ 及禁运 DG 类别限制。"
    }
  ];

  var ERROR_TAGS = [
    "已停航 / 季节性砍班",
    "班期 D1–D7 / 周频变动",
    "机型 / 舱门不符（无鼻门·改窄体）",
    "实为 RFS 卡车 / 经停不落货",
    "包机控舱 / 不对外散收",
    "漏收新航线 / 工具建议反馈"
  ];

  function isSubdirCarrierPage() {
    var p = (window.location && window.location.pathname) || "";
    return /\/carriers\/[^/]+\.html$/i.test(p);
  }

  function resolveAssetPath(relFile) {
    return (isSubdirCarrierPage() ? "../" : "") + relFile;
  }

  function buildPublicPageUrl() {
    var loc = window.location || {};
    var path = loc.pathname || "/";
    var m = path.match(/\/((?:carriers\/)?[a-z0-9_-]+\.html)$/i);
    var cleanPath = m ? ("/" + m[1]) : (path === "/" ? "/" : "/routes.html");
    return "https://fengruizhi.cc" + cleanPath + (loc.search || "") + (loc.hash || "");
  }

  function inferCurrentPageScope() {
    var path = ((window.location && window.location.pathname) || "").toLowerCase();
    if (path.indexOf("/carriers/") !== -1) {
      var h1 = document.querySelector("h1");
      var rawTitle = (document.title || "").split("｜")[0].trim();
      return rawTitle || (h1 && h1.textContent.trim()) || "单航司时刻表专馆";
    }
    if (path.indexOf("routes.html") !== -1) return "全球航线库总台";
    if (path.indexOf("uld.html") !== -1) return "ULD 舱门限重速查";
    if (path.indexOf("tools.html") !== -1) return "空运学习与实务工具总台";
    if (path.indexOf("calculator.html") !== -1) return "分泡与阶梯靠级计算器";
    if (path.indexOf("awb.html") !== -1) return "AWB 三字前缀与 SHC 速查";
    if (path.indexOf("battery-check.html") !== -1) return "锂电池 PAX / CAO 合规自检";
    if (path.indexOf("flight-check.html") !== -1) return "航班动态批量核查";
    if (path.indexOf("dual-use.html") !== -1) return "两用物项与出口管制自查";
    if (path.indexOf("airports.html") !== -1) return "机场地面操作档案";
    if (path.indexOf("track.html") !== -1) return "空运主单起飞通知";
    if (path.indexOf("szx-iccs-ct.html") !== -1) return "深圳货站大型CT过机自检";
    if (path.indexOf("fuel-anchor-2027.html") !== -1) return "2027燃油联动锚点比价看板";
    if (path.indexOf("ca-cargo-2027.html") !== -1) return "国货航2027固定舱位看板";
    if (path.indexOf("cz-can-") !== -1) return "南航CAN腹舱整板看板";
    if (path.indexOf("hu-belly-") !== -1) return "海航2027宽体腹舱整板看板";
    if (path.indexOf("hkg-widebody.html") !== -1) return "HKG宽体航司与板位盘点";
    if (path.indexOf("cv-bup-guidelines.html") !== -1) return "卢森堡货运BUP标准看板";
    if (path.indexOf("oversize-aog-3d.html") !== -1) return "超大货与航材3D装载初筛";
    if (path.indexOf("freighter-weekly.html") !== -1) return "欧美Freighter周班期作战台";
    if (path.indexOf("winds.html") !== -1) return "四季高空风载损看板";
    if (path.indexOf("notes.html") !== -1) return "空运实务笔记";
    return "fengruizhi.cc 站点内容";
  }

  function escHtml(str) {
    return String(str == null ? "" : str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function fallbackCopyText(text) {
    try {
      if (document.queryCommandSupported && document.queryCommandSupported("copy") === false) {
        return false;
      }
      var ta = document.createElement("textarea");
      ta.value = text;
      ta.setAttribute("readonly", "");
      ta.style.position = "fixed";
      ta.style.top = "-9999px";
      ta.style.opacity = "0";
      document.body.appendChild(ta);
      ta.focus();
      ta.select();
      if (typeof ta.setSelectionRange === "function") {
        ta.setSelectionRange(0, ta.value.length);
      }
      var ok = document.execCommand("copy");
      document.body.removeChild(ta);
      return ok === true;
    } catch (e) {
      return false;
    }
  }

  function copyToClipboard(text, onDone, onFail) {
    if (navigator.clipboard && typeof navigator.clipboard.writeText === "function" && window.isSecureContext) {
      navigator.clipboard.writeText(text).then(function () {
        onDone();
      }).catch(function () {
        if (fallbackCopyText(text)) onDone();
        else onFail();
      });
    } else {
      if (fallbackCopyText(text)) onDone();
      else onFail();
    }
  }

  function injectStyles() {
    if (document.getElementById("frz-fb-styles")) return;
    var st = document.createElement("style");
    st.id = "frz-fb-styles";
    st.textContent = [
      ".frz-fb-backdrop {",
      "  position: fixed; inset: 0; z-index: 1200;",
      "  background: rgba(9, 20, 36, 0.62);",
      "  backdrop-filter: blur(4px); -webkit-backdrop-filter: blur(4px);",
      "  display: flex; align-items: center; justify-content: center;",
      "  padding: 18px;",
      "  font-family: -apple-system, BlinkMacSystemFont, 'PingFang SC', 'Hiragino Sans GB', 'Microsoft YaHei', sans-serif;",
      "}",
      ".frz-fb-backdrop[hidden], .frz-fb-dialog [hidden] { display: none !important; }",
      ".frz-fb-dialog {",
      "  --fb-bg: #FFFFFF;",
      "  --fb-alt: #F6F9FC;",
      "  --fb-subtle: #EDF2F8;",
      "  --fb-tint: #EBF3FE;",
      "  --fb-ink: #0F1C2E;",
      "  --fb-sec: #2C3E55;",
      "  --fb-muted: #526478;",
      "  --fb-line: #CFD9E3;",
      "  --fb-line-strong: #B0C1D4;",
      "  --fb-accent: #0052CC;",
      "  --fb-accent-hover: #003E9C;",
      "  --fb-good: #047857;",
      "  --fb-good-bg: #ECFDF5;",
      "  --fb-good-line: #6EE7B7;",
      "  --fb-amber: #B45309;",
      "  --fb-amber-bg: #FEF3C7;",
      "  --fb-amber-line: #F59E0B;",
      "  width: 100%; max-width: 720px; max-height: min(88dvh, 840px);",
      "  background: var(--fb-bg); color: var(--fb-ink);",
      "  border: 1px solid var(--fb-line);",
      "  border-radius: 14px;",
      "  box-shadow: 0 20px 52px rgba(9, 20, 36, 0.28);",
      "  display: flex; flex-direction: column; overflow: hidden;",
      "}",
      "[data-theme='dark'] .frz-fb-dialog {",
      "  --fb-bg: #0D1D31;",
      "  --fb-alt: #12253E;",
      "  --fb-subtle: #172E4B;",
      "  --fb-tint: #153256;",
      "  --fb-ink: #F1F5F9;",
      "  --fb-sec: #CBD5E1;",
      "  --fb-muted: #94A3B8;",
      "  --fb-line: #233A59;",
      "  --fb-line-strong: #35547D;",
      "  --fb-accent: #38BDF8;",
      "  --fb-accent-hover: #7DD3FC;",
      "  --fb-good: #34D399;",
      "  --fb-good-bg: rgba(16, 185, 129, 0.16);",
      "  --fb-good-line: rgba(52, 211, 153, 0.42);",
      "  --fb-amber: #FBBF24;",
      "  --fb-amber-bg: rgba(245, 158, 11, 0.16);",
      "  --fb-amber-line: rgba(245, 158, 11, 0.45);",
      "}",
      ".frz-fb-head {",
      "  padding: 16px 20px 12px;",
      "  border-bottom: 1px solid var(--fb-line);",
      "  background: var(--fb-alt);",
      "  display: flex; align-items: flex-start; justify-content: space-between; gap: 14px;",
      "}",
      ".frz-fb-kicker {",
      "  display: inline-flex; align-items: center; gap: 6px;",
      "  font-size: 12px; font-weight: 700; color: var(--fb-accent);",
      "  margin-bottom: 3px;",
      "}",
      ".frz-fb-kicker-dot {",
      "  width: 7px; height: 7px; border-radius: 50%; background: var(--fb-good);",
      "  box-shadow: 0 0 0 3px var(--fb-good-bg);",
      "}",
      ".frz-fb-title {",
      "  margin: 0; font-size: 18px; font-weight: 800; line-height: 1.25; color: var(--fb-ink);",
      "}",
      ".frz-fb-sub {",
      "  margin: 4px 0 0; font-size: 13px; line-height: 1.45; color: var(--fb-muted);",
      "}",
      ".frz-fb-close {",
      "  flex-shrink: 0; width: 32px; height: 32px; border-radius: 8px;",
      "  border: 1px solid var(--fb-line); background: var(--fb-bg); color: var(--fb-sec);",
      "  font-size: 20px; line-height: 1; cursor: pointer;",
      "  display: inline-flex; align-items: center; justify-content: center;",
      "}",
      ".frz-fb-close:hover { border-color: var(--fb-accent); color: var(--fb-accent); }",
      ".frz-fb-tabs {",
      "  display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 6px;",
      "  padding: 8px 20px; background: var(--fb-alt); border-bottom: 1px solid var(--fb-line);",
      "}",
      ".frz-fb-tab {",
      "  padding: 8px 12px; border-radius: 8px; border: 1px solid var(--fb-line);",
      "  background: var(--fb-bg); color: var(--fb-sec); font-size: 13.5px; font-weight: 700;",
      "  cursor: pointer; text-align: center; transition: all 0.14s ease;",
      "}",
      ".frz-fb-tab:hover { border-color: var(--fb-accent); color: var(--fb-accent); }",
      ".frz-fb-tab.is-active {",
      "  background: #0052CC; border-color: #0052CC; color: #FFFFFF;",
      "}",
      "[data-theme='dark'] .frz-fb-tab.is-active {",
      "  background: #0284C7; border-color: #38BDF8; color: #FFFFFF;",
      "}",
      ".frz-fb-body {",
      "  padding: 16px 20px 20px; overflow-y: auto; flex: 1;",
      "}",
      ".frz-fb-pane[hidden] { display: none !important; }",
      ".frz-fb-strip {",
      "  display: flex; flex-wrap: wrap; gap: 6px; margin-bottom: 12px;",
      "}",
      ".frz-fb-stat-pill {",
      "  display: inline-flex; align-items: center; padding: 3px 10px;",
      "  border-radius: 999px; font-size: 12px; font-weight: 700;",
      "  background: var(--fb-subtle); color: var(--fb-sec); border: 1px solid var(--fb-line);",
      "}",
      ".frz-fb-stat-pill.is-good {",
      "  background: var(--fb-good-bg); color: var(--fb-good); border-color: var(--fb-good-line);",
      "}",
      ".frz-fb-invite {",
      "  position: relative; padding: 12px 14px 12px 18px; border-radius: 10px;",
      "  background: var(--fb-tint); border: 1px solid var(--fb-line-strong);",
      "  display: flex; align-items: center; justify-content: space-between; gap: 12px;",
      "  margin-bottom: 14px;",
      "}",
      ".frz-fb-invite::before {",
      "  content: ''; position: absolute; left: 0; top: 10px; bottom: 10px; width: 4px;",
      "  border-radius: 0 3px 3px 0; background: var(--fb-accent);",
      "}",
      ".frz-fb-invite-text { font-size: 13px; line-height: 1.5; color: var(--fb-sec); }",
      ".frz-fb-invite-text strong { color: var(--fb-ink); }",
      ".frz-fb-jump-btn {",
      "  flex-shrink: 0; padding: 8px 13px; border-radius: 8px; border: none;",
      "  background: #0052CC; color: #FFFFFF; font-size: 13px; font-weight: 700;",
      "  cursor: pointer; white-space: nowrap;",
      "}",
      ".frz-fb-jump-btn:hover { background: #003E9C; }",
      ".frz-fb-log-list { display: flex; flex-direction: column; gap: 10px; }",
      ".frz-fb-log-card {",
      "  position: relative; padding: 11px 14px 11px 18px; border-radius: 10px;",
      "  background: var(--fb-alt); border: 1px solid var(--fb-line);",
      "}",
      ".frz-fb-log-card::before {",
      "  content: ''; position: absolute; left: 0; top: 11px; bottom: 11px; width: 4px;",
      "  border-radius: 0 3px 3px 0; background: var(--fb-accent);",
      "}",
      ".frz-fb-log-card.is-amber::before { background: var(--fb-amber-line); }",
      ".frz-fb-log-card.is-green::before { background: var(--fb-good); }",
      ".frz-fb-log-meta {",
      "  display: flex; align-items: center; flex-wrap: wrap; gap: 6px; margin-bottom: 5px;",
      "}",
      ".frz-fb-date {",
      "  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;",
      "  font-size: 12px; font-weight: 700; color: var(--fb-muted);",
      "}",
      ".frz-fb-scope {",
      "  padding: 1px 7px; border-radius: 5px; font-size: 12px; font-weight: 700;",
      "  background: var(--fb-bg); border: 1px solid var(--fb-line-strong); color: var(--fb-ink);",
      "}",
      ".frz-fb-tag {",
      "  padding: 1px 7px; border-radius: 5px; font-size: 11.5px; font-weight: 700;",
      "  background: var(--fb-tint); color: var(--fb-accent);",
      "}",
      ".frz-fb-log-card.is-amber .frz-fb-tag { background: var(--fb-amber-bg); color: var(--fb-amber); }",
      ".frz-fb-log-card.is-green .frz-fb-tag { background: var(--fb-good-bg); color: var(--fb-good); }",
      ".frz-fb-log-title { font-size: 14px; font-weight: 700; color: var(--fb-ink); margin-bottom: 3px; }",
      ".frz-fb-log-desc { font-size: 13px; line-height: 1.5; color: var(--fb-sec); }",
      ".frz-fb-locked {",
      "  position: relative; padding: 10px 12px 10px 16px; border-radius: 9px;",
      "  background: var(--fb-tint); border: 1px solid var(--fb-line-strong);",
      "  margin-bottom: 12px; display: flex; align-items: flex-start; justify-content: space-between; gap: 10px;",
      "}",
      ".frz-fb-locked::before {",
      "  content: ''; position: absolute; left: 0; top: 9px; bottom: 9px; width: 4px;",
      "  border-radius: 0 3px 3px 0; background: var(--fb-accent);",
      "}",
      ".frz-fb-locked-label { font-size: 11.5px; font-weight: 700; color: var(--fb-accent); margin-bottom: 2px; }",
      ".frz-fb-locked-val {",
      "  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;",
      "  font-size: 12.5px; font-weight: 700; color: var(--fb-ink); line-height: 1.42; word-break: break-word;",
      "}",
      ".frz-fb-unlock-btn {",
      "  flex-shrink: 0; padding: 3px 8px; border-radius: 5px; border: 1px solid var(--fb-line-strong);",
      "  background: var(--fb-bg); color: var(--fb-muted); font-size: 12px; font-weight: 600; cursor: pointer;",
      "}",
      ".frz-fb-unlock-btn:hover { color: var(--fb-ink); border-color: var(--fb-accent); }",
      ".frz-fb-grid2 {",
      "  display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; margin-bottom: 12px;",
      "}",
      ".frz-fb-field { display: flex; flex-direction: column; gap: 4px; margin-bottom: 12px; }",
      ".frz-fb-grid2 .frz-fb-field { margin-bottom: 0; }",
      ".frz-fb-label { font-size: 12.5px; font-weight: 700; color: var(--fb-sec); }",
      ".frz-fb-input, .frz-fb-textarea {",
      "  width: 100%; padding: 8px 10px; border-radius: 8px; border: 1px solid var(--fb-line-strong);",
      "  background: var(--fb-bg); color: var(--fb-ink); font-size: 13.5px; font-family: inherit;",
      "}",
      ".frz-fb-input:focus, .frz-fb-textarea:focus {",
      "  outline: 2px solid var(--fb-accent); outline-offset: 1px; border-color: var(--fb-accent);",
      "}",
      ".frz-fb-textarea { resize: vertical; min-height: 48px; line-height: 1.45; }",
      ".frz-fb-chips { display: flex; flex-wrap: wrap; gap: 6px; }",
      ".frz-fb-chip {",
      "  padding: 5px 10px; border-radius: 7px; border: 1px solid var(--fb-line-strong);",
      "  background: var(--fb-alt); color: var(--fb-sec); font-size: 12.5px; font-weight: 600;",
      "  cursor: pointer; transition: all 0.12s ease;",
      "}",
      ".frz-fb-chip:hover { border-color: var(--fb-accent); color: var(--fb-accent); }",
      ".frz-fb-chip.is-on {",
      "  background: #0052CC; border-color: #0052CC; color: #FFFFFF;",
      "}",
      "[data-theme='dark'] .frz-fb-chip.is-on {",
      "  background: #0284C7; border-color: #38BDF8; color: #FFFFFF;",
      "}",
      ".frz-fb-credit-row {",
      "  display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 10px; align-items: center;",
      "  margin-bottom: 12px;",
      "}",
      ".frz-fb-check {",
      "  display: inline-flex; align-items: center; gap: 6px; font-size: 12.5px; color: var(--fb-sec);",
      "  cursor: pointer; user-select: none; white-space: nowrap;",
      "}",
      ".frz-fb-preview-box {",
      "  border: 1px solid var(--fb-line-strong); border-radius: 9px; background: var(--fb-alt);",
      "  padding: 10px 12px; margin-bottom: 12px;",
      "}",
      ".frz-fb-preview-head {",
      "  display: flex; align-items: center; justify-content: space-between; gap: 8px; margin-bottom: 6px;",
      "  font-size: 12px; font-weight: 700; color: var(--fb-muted);",
      "}",
      ".frz-fb-preview-ta {",
      "  width: 100%; border: none; background: transparent; color: var(--fb-ink);",
      "  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;",
      "  font-size: 12.5px; line-height: 1.48; resize: none; height: 96px; padding: 0;",
      "}",
      ".frz-fb-preview-ta:focus { outline: none; }",
      ".frz-fb-actions {",
      "  display: flex; flex-wrap: wrap; align-items: center; gap: 8px;",
      "}",
      ".frz-fb-btn-primary {",
      "  flex: 1 1 220px; padding: 10px 16px; border-radius: 8px; border: none;",
      "  background: #0052CC; color: #FFFFFF; font-size: 14px; font-weight: 700;",
      "  cursor: pointer; text-align: center;",
      "}",
      ".frz-fb-btn-primary:hover { background: #003E9C; }",
      ".frz-fb-btn-primary.is-copied { background: #047857; }",
      ".frz-fb-btn-mail {",
      "  flex: 0 1 auto; padding: 9px 14px; border-radius: 8px;",
      "  border: 1px solid var(--fb-line-strong); background: var(--fb-bg); color: var(--fb-ink) !important;",
      "  font-size: 13.5px; font-weight: 700; text-decoration: none !important; text-align: center;",
      "  display: inline-flex; align-items: center; justify-content: center; white-space: nowrap;",
      "}",
      ".frz-fb-btn-mail:hover { border-color: var(--fb-accent); color: var(--fb-accent) !important; }",
      ".frz-fb-helper-row {",
      "  display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between;",
      "  gap: 8px; margin-top: 8px; font-size: 12px; color: var(--fb-muted);",
      "}",
      ".frz-fb-text-btn {",
      "  border: none; background: none; padding: 0; color: var(--fb-accent); font-size: 12px;",
      "  font-weight: 700; cursor: pointer; text-decoration: underline;",
      "}",
      ".frz-fb-qr-drawer {",
      "  margin-top: 12px; padding: 12px 14px; border-radius: 10px;",
      "  border: 1px solid var(--fb-good-line); background: var(--fb-good-bg);",
      "  display: flex; align-items: center; gap: 14px;",
      "}",
      ".frz-fb-qr-drawer[hidden] { display: none !important; }",
      ".frz-fb-qr-img {",
      "  width: 112px; height: 112px; object-fit: contain; border-radius: 8px;",
      "  background: #FFFFFF; padding: 4px; border: 1px solid var(--fb-line); flex-shrink: 0;",
      "}",
      ".frz-fb-qr-copy h4 { margin: 0 0 4px; font-size: 14px; color: var(--fb-ink); }",
      ".frz-fb-qr-copy p { margin: 0 0 6px; font-size: 12.5px; line-height: 1.48; color: var(--fb-sec); }",
      ".frz-fb-qr-dl {",
      "  font-size: 12.5px; font-weight: 700; color: var(--fb-accent) !important; text-decoration: underline;",
      "}",
      ".frz-footer-fb-btn {",
      "  border: none; background: none; padding: 0; font: inherit; color: inherit;",
      "  cursor: pointer; text-decoration: none;",
      "}",
      ".frz-footer-fb-btn:hover { color: #0052CC; text-decoration: underline; }",
      "@media (max-width: 640px) {",
      "  .frz-fb-backdrop { padding: 8px; align-items: flex-end; }",
      "  .frz-fb-dialog { max-height: 92dvh; border-radius: 14px 14px 10px 10px; }",
      "  .frz-fb-head { padding: 13px 14px 10px; }",
      "  .frz-fb-tabs { padding: 7px 14px; }",
      "  .frz-fb-body { padding: 13px 14px 16px; }",
      "  .frz-fb-invite { flex-direction: column; align-items: stretch; }",
      "  .frz-fb-jump-btn { width: 100%; text-align: center; }",
      "  .frz-fb-grid2 { grid-template-columns: minmax(0, 1fr); }",
      "  .frz-fb-credit-row { grid-template-columns: minmax(0, 1fr); gap: 6px; }",
      "  .frz-fb-actions { flex-direction: column; align-items: stretch; }",
      "  .frz-fb-btn-primary, .frz-fb-btn-mail { flex: none; width: 100%; }",
      "  .frz-fb-qr-drawer { flex-direction: column; text-align: center; }",
      "}"
    ].join("\n");
    document.head.appendChild(st);
  }

  var modalEl = null;
  var lastTriggerEl = null;
  var state = {
    tab: "board",
    lockedSummary: "",
    scope: "",
    od: "",
    selectedTags: new Set(["班期 D1–D7 / 周频变动"]),
    note: "",
    author: "",
    allowCredit: true,
    qrVisible: false
  };

  function buildCardText() {
    var scopeTxt = (state.scope || "").trim() || inferCurrentPageScope();
    var odTxt = (state.od || "").trim();
    var targetLine = odTxt ? (scopeTxt + " ｜ " + odTxt) : scopeTxt;
    var tagsArr = Array.from(state.selectedTags);
    var tagTxt = tagsArr.length ? tagsArr.join("；") : "数据细节指正";
    var noteTxt = (state.note || "").trim() || "请核对上述航线/工具当期最新状态";
    var authorRaw = (state.author || "").trim();
    var creditTxt = authorRaw
      ? (authorRaw + (state.allowCredit ? "（核实后可在校准看板署名致谢）" : "（仅私下提醒，不公开署名）"))
      : (state.allowCredit ? "匿名同行（核实后可按口岸同行匿名致谢）" : "匿名同行（仅私下提醒）");

    var lines = ["【fengruizhi.cc 数据纠错单】"];
    var idx = 1;
    lines.push((idx++) + ". 涉及对象：" + targetLine);
    if (state.lockedSummary) {
      lines.push((idx++) + ". 账面原值：" + state.lockedSummary);
    }
    lines.push((idx++) + ". 偏差类型：" + tagTxt);
    lines.push((idx++) + ". 实操指正：" + noteTxt);
    lines.push((idx++) + ". 署名偏好：" + creditTxt);
    lines.push((idx++) + ". 来源页面：" + buildPublicPageUrl());
    return lines.join("\n");
  }

  function buildMailtoHref(cardText) {
    var scopeTxt = (state.scope || "").trim() || inferCurrentPageScope();
    var odTxt = (state.od || "").trim();
    var tagsArr = Array.from(state.selectedTags);
    var firstTag = tagsArr.length ? tagsArr[0] : "数据校准";
    var subj = "【航线库纠错】" + scopeTxt + (odTxt ? (" " + odTxt) : "") + " - " + firstTag;
    return "mailto:" + WORK_EMAIL + "?subject=" + encodeURIComponent(subj) + "&body=" + encodeURIComponent(cardText);
  }

  function ensureQrLoaded() {
    if (!modalEl) return;
    var qrImg = modalEl.querySelector("#frzFbQrImg");
    var qrDl = modalEl.querySelector("#frzFbQrDl");
    var qrPath = resolveAssetPath("wechat-qr.jpg");
    if (qrImg && !qrImg.getAttribute("src")) {
      qrImg.setAttribute("src", qrPath);
      qrImg.hidden = false;
    }
    if (qrDl) {
      qrDl.setAttribute("href", qrPath);
    }
  }

  function syncReportPreview() {
    if (!modalEl) return;
    var text = buildCardText();
    var ta = modalEl.querySelector("#frzFbPreviewTa");
    if (ta) ta.value = text;
    var mailBtn = modalEl.querySelector("#frzFbMailBtn");
    if (mailBtn) mailBtn.setAttribute("href", buildMailtoHref(text));
  }

  function syncModalUi() {
    if (!modalEl) return;
    var tabBtns = modalEl.querySelectorAll("[data-fb-switch-tab]");
    for (var i = 0; i < tabBtns.length; i++) {
      var t = tabBtns[i].getAttribute("data-fb-switch-tab");
      var active = t === state.tab;
      tabBtns[i].classList.toggle("is-active", active);
      tabBtns[i].setAttribute("aria-selected", active ? "true" : "false");
    }
    var paneBoard = modalEl.querySelector("#frzFbPaneBoard");
    var paneReport = modalEl.querySelector("#frzFbPaneReport");
    if (paneBoard) paneBoard.hidden = state.tab !== "board";
    if (paneReport) paneReport.hidden = state.tab !== "report";

    var lockedWrap = modalEl.querySelector("#frzFbLockedWrap");
    var lockedVal = modalEl.querySelector("#frzFbLockedVal");
    if (lockedWrap && lockedVal) {
      if (state.lockedSummary) {
        lockedVal.textContent = state.lockedSummary;
        lockedWrap.hidden = false;
      } else {
        lockedWrap.hidden = true;
      }
    }

    var inpScope = modalEl.querySelector("#frzFbInpScope");
    var inpOd = modalEl.querySelector("#frzFbInpOd");
    var inpNote = modalEl.querySelector("#frzFbInpNote");
    var inpAuthor = modalEl.querySelector("#frzFbInpAuthor");
    var chkCredit = modalEl.querySelector("#frzFbChkCredit");

    if (inpScope && inpScope.value !== state.scope) inpScope.value = state.scope;
    if (inpOd && inpOd.value !== state.od) inpOd.value = state.od;
    if (inpNote && inpNote.value !== state.note) inpNote.value = state.note;
    if (inpAuthor && inpAuthor.value !== state.author) inpAuthor.value = state.author;
    if (chkCredit) chkCredit.checked = state.allowCredit;

    var chips = modalEl.querySelectorAll("[data-fb-tag]");
    for (var j = 0; j < chips.length; j++) {
      var tg = chips[j].getAttribute("data-fb-tag");
      var isOn = state.selectedTags.has(tg);
      chips[j].classList.toggle("is-on", isOn);
      chips[j].setAttribute("aria-pressed", isOn ? "true" : "false");
    }

    var qrDrawer = modalEl.querySelector("#frzFbQrDrawer");
    if (qrDrawer) {
      if (state.qrVisible) {
        ensureQrLoaded();
        qrDrawer.hidden = false;
      } else {
        qrDrawer.hidden = true;
      }
    }

    syncReportPreview();
  }

  function buildModalDom() {
    if (modalEl) return modalEl;
    injectStyles();

    var logCardsHtml = CALIBRATION_LOG.map(function (item) {
      var toneCls = item.tone === "amber" ? " is-amber" : (item.tone === "green" ? " is-green" : "");
      return (
        '<article class="frz-fb-log-card' + toneCls + '">' +
          '<div class="frz-fb-log-meta">' +
            '<span class="frz-fb-date">' + escHtml(item.date) + '</span>' +
            '<span class="frz-fb-scope">' + escHtml(item.scope) + '</span>' +
            '<span class="frz-fb-tag">' + escHtml(item.tag) + '</span>' +
          '</div>' +
          '<div class="frz-fb-log-title">' + escHtml(item.title) + '</div>' +
          '<div class="frz-fb-log-desc">' + escHtml(item.detail) + '</div>' +
        '</article>'
      );
    }).join("");

    var chipsHtml = ERROR_TAGS.map(function (tg) {
      return '<button type="button" class="frz-fb-chip" data-fb-tag="' + escHtml(tg) + '" aria-pressed="false">' + escHtml(tg) + '</button>';
    }).join("");

    var wrap = document.createElement("div");
    wrap.className = "frz-fb-backdrop";
    wrap.id = "frzFbBackdrop";
    wrap.hidden = true;
    wrap.setAttribute("role", "dialog");
    wrap.setAttribute("aria-modal", "true");
    wrap.setAttribute("aria-labelledby", "frzFbDialogTitle");

    wrap.innerHTML =
      '<div class="frz-fb-dialog">' +
        '<div class="frz-fb-head">' +
          '<div>' +
            '<div class="frz-fb-kicker"><span class="frz-fb-kicker-dot" aria-hidden="true"></span>冬春航季动态维护 · 纯本地拼单零后台留存</div>' +
            '<h2 class="frz-fb-title" id="frzFbDialogTitle">航线与工具数据校准看板</h2>' +
            '<p class="frz-fb-sub">季中航司砍班、换机型或 RFS 调整频繁，欢迎同行随时挑刺指正；核实后第一时间更新入库。</p>' +
          '</div>' +
          '<button type="button" class="frz-fb-close" id="frzFbBtnClose" aria-label="关闭校准看板">×</button>' +
        '</div>' +
        '<div class="frz-fb-tabs" role="tablist" aria-label="校准看板视图切换">' +
          '<button type="button" class="frz-fb-tab" role="tab" data-fb-switch-tab="board" aria-selected="true">近期校准记录 (' + CALIBRATION_LOG.length + ')</button>' +
          '<button type="button" class="frz-fb-tab" role="tab" data-fb-switch-tab="report" aria-selected="false">提交纠错反馈</button>' +
        '</div>' +
        '<div class="frz-fb-body">' +
          '<div class="frz-fb-pane" id="frzFbPaneBoard" role="tabpanel">' +
            '<div class="frz-fb-strip">' +
              '<span class="frz-fb-stat-pill is-good">在库 45 家航司集团持续核验</span>' +
              '<span class="frz-fb-stat-pill">核实即更 · 支持署名或匿名致谢</span>' +
              '<span class="frz-fb-stat-pill">免登录零门槛</span>' +
            '</div>' +
            '<div class="frz-fb-invite">' +
              '<div class="frz-fb-invite-text"><strong>发现某条航线已停航、B747F 换无鼻门改装机，或二程实为 RFS 卡车？</strong><br>点击「提交纠错反馈」选一下错因即可自动生成标准纠错卡片，一键复制发我微信或拉起邮件直达。</div>' +
              '<button type="button" class="frz-fb-jump-btn" id="frzFbJumpReport">＋ 提交纠错反馈 →</button>' +
            '</div>' +
            '<div class="frz-fb-log-list">' + logCardsHtml + '</div>' +
          '</div>' +
          '<div class="frz-fb-pane" id="frzFbPaneReport" role="tabpanel" hidden>' +
            '<div class="frz-fb-locked" id="frzFbLockedWrap" hidden>' +
              '<div>' +
                '<div class="frz-fb-locked-label">已自动锁定当前航线条目</div>' +
                '<div class="frz-fb-locked-val" id="frzFbLockedVal"></div>' +
              '</div>' +
              '<button type="button" class="frz-fb-unlock-btn" id="frzFbBtnUnlock">改为通用纠错</button>' +
            '</div>' +
            '<div class="frz-fb-grid2">' +
              '<div class="frz-fb-field">' +
                '<label class="frz-fb-label" for="frzFbInpScope">1. 涉及航司 / 工具模块</label>' +
                '<input type="text" class="frz-fb-input" id="frzFbInpScope" placeholder="例：LH (020) / ULD 舱门速查">' +
              '</div>' +
              '<div class="frz-fb-field">' +
                '<label class="frz-fb-label" for="frzFbInpOd">2. 涉及航段 O-D / 航班号（选填）</label>' +
                '<input type="text" class="frz-fb-input" id="frzFbInpOd" placeholder="例：PVG→FRA / CK221">' +
              '</div>' +
            '</div>' +
            '<div class="frz-fb-field">' +
              '<span class="frz-fb-label">3. 偏差类型（点击选择，可多选）</span>' +
              '<div class="frz-fb-chips">' + chipsHtml + '</div>' +
            '</div>' +
            '<div class="frz-fb-field">' +
              '<label class="frz-fb-label" for="frzFbInpNote">4. 实际执飞情况或修正说明（一句话即可）</label>' +
              '<textarea class="frz-fb-textarea" id="frzFbInpNote" placeholder="例：12月中旬起 D3 班已取消，现为 D2/D5/D7 3/W；或该线实飞已换无鼻门 B747-400BCF..."></textarea>' +
            '</div>' +
            '<div class="frz-fb-credit-row">' +
              '<input type="text" class="frz-fb-input" id="frzFbInpAuthor" placeholder="您的称呼 / 口岸（选填，留空默认匿名）" aria-label="您的称呼或口岸">' +
              '<label class="frz-fb-check"><input type="checkbox" id="frzFbChkCredit" checked><span>核实后允许在校准看板致谢</span></label>' +
            '</div>' +
            '<div class="frz-fb-preview-box">' +
              '<div class="frz-fb-preview-head">' +
                '<span>自动生成的标准纠错单</span>' +
                '<span>纯本地生成 · 零后台留存</span>' +
              '</div>' +
              '<textarea class="frz-fb-preview-ta" id="frzFbPreviewTa" readonly aria-label="自动生成的纠错单文本"></textarea>' +
            '</div>' +
            '<div class="frz-fb-actions">' +
              '<button type="button" class="frz-fb-btn-primary" id="frzFbBtnCopy">一键复制纠错单，扫码发微信</button>' +
              '<a class="frz-fb-btn-mail" id="frzFbMailBtn" href="mailto:' + WORK_EMAIL + '">用邮件客户端一键发送</a>' +
            '</div>' +
            '<div class="frz-fb-helper-row">' +
              '<span>办公电脑若用网页邮箱，可复制上方卡片发至 <strong>' + WORK_EMAIL + '</strong>（<button type="button" class="frz-fb-text-btn" id="frzFbBtnCopyEmail">复制邮箱</button>）</span>' +
              '<button type="button" class="frz-fb-text-btn" id="frzFbBtnToggleQr">直接展开微信二维码</button>' +
            '</div>' +
            '<div class="frz-fb-qr-drawer" id="frzFbQrDrawer" hidden>' +
              '<img class="frz-fb-qr-img" id="frzFbQrImg" alt="冯瑞智个人微信二维码" hidden>' +
              '<div class="frz-fb-qr-copy">' +
                '<h4 id="frzFbQrHeading">纠错单已准备就绪，扫码粘贴发给瑞智即可</h4>' +
                '<p>微信内打开请长按二维码识别；电脑或手机浏览器打开可用微信扫一扫添加好友后直接粘贴发送，核实后立即更新航线库。</p>' +
                '<a class="frz-fb-qr-dl" id="frzFbQrDl" href="wechat-qr.jpg" download="冯瑞智-微信二维码.jpg">保存微信二维码到本地 ↓</a>' +
              '</div>' +
            '</div>' +
          '</div>' +
        '</div>' +
      '</div>';

    document.body.appendChild(wrap);
    modalEl = wrap;

    /* 事件绑定 */
    wrap.addEventListener("click", function (e) {
      if (e.target === wrap) closeFeedbackModal();
    });
    wrap.querySelector("#frzFbBtnClose").addEventListener("click", closeFeedbackModal);
    wrap.querySelector("#frzFbJumpReport").addEventListener("click", function () {
      state.tab = "report";
      syncModalUi();
      var noteEl = wrap.querySelector("#frzFbInpNote");
      if (noteEl) noteEl.focus();
    });

    var tabBtns = wrap.querySelectorAll("[data-fb-switch-tab]");
    for (var i = 0; i < tabBtns.length; i++) {
      tabBtns[i].addEventListener("click", function () {
        state.tab = this.getAttribute("data-fb-switch-tab") || "board";
        syncModalUi();
      });
    }

    wrap.querySelector("#frzFbBtnUnlock").addEventListener("click", function () {
      state.lockedSummary = "";
      state.od = "";
      state.scope = inferCurrentPageScope();
      syncModalUi();
    });

    var chips = wrap.querySelectorAll("[data-fb-tag]");
    for (var j = 0; j < chips.length; j++) {
      chips[j].addEventListener("click", function () {
        var tg = this.getAttribute("data-fb-tag");
        if (!tg) return;
        if (state.selectedTags.has(tg)) {
          state.selectedTags.delete(tg);
        } else {
          state.selectedTags.add(tg);
        }
        syncModalUi();
      });
    }

    wrap.querySelector("#frzFbInpScope").addEventListener("input", function () {
      state.scope = this.value;
      syncReportPreview();
    });
    wrap.querySelector("#frzFbInpOd").addEventListener("input", function () {
      state.od = this.value;
      syncReportPreview();
    });
    wrap.querySelector("#frzFbInpNote").addEventListener("input", function () {
      state.note = this.value;
      syncReportPreview();
    });
    wrap.querySelector("#frzFbInpAuthor").addEventListener("input", function () {
      state.author = this.value;
      syncReportPreview();
    });
    wrap.querySelector("#frzFbChkCredit").addEventListener("change", function () {
      state.allowCredit = this.checked;
      syncReportPreview();
    });

    wrap.querySelector("#frzFbBtnCopy").addEventListener("click", function () {
      var btn = this;
      var cardText = buildCardText();
      var qrHeading = wrap.querySelector("#frzFbQrHeading");
      copyToClipboard(
        cardText,
        function () {
          state.qrVisible = true;
          syncModalUi();
          var qrEl = wrap.querySelector("#frzFbQrDrawer");
          if (qrEl && typeof qrEl.scrollIntoView === "function") {
            qrEl.scrollIntoView({ behavior: "smooth", block: "nearest" });
          }
          if (qrHeading) qrHeading.textContent = "✓ 纠错单已复制到剪贴板！微信扫码直接粘贴发送即可";
          btn.classList.add("is-copied");
          btn.textContent = "✓ 已复制纠错单！请扫码发微信粘贴";
          setTimeout(function () {
            btn.classList.remove("is-copied");
            btn.textContent = "一键复制纠错单，扫码发微信";
          }, 2600);
        },
        function () {
          state.qrVisible = true;
          syncModalUi();
          var qrEl = wrap.querySelector("#frzFbQrDrawer");
          if (qrEl && typeof qrEl.scrollIntoView === "function") {
            qrEl.scrollIntoView({ behavior: "smooth", block: "nearest" });
          }
          if (qrHeading) qrHeading.textContent = "当前浏览器限制自动复制，已为您选中上方纠错单，请按 ⌘C / Ctrl+C 复制后扫码发送";
          var ta = wrap.querySelector("#frzFbPreviewTa");
          if (ta) {
            ta.focus();
            ta.select();
          }
        }
      );
    });

    wrap.querySelector("#frzFbBtnCopyEmail").addEventListener("click", function () {
      var btn = this;
      copyToClipboard(
        WORK_EMAIL,
        function () {
          var orig = btn.textContent;
          btn.textContent = "已复制邮箱";
          setTimeout(function () { btn.textContent = orig; }, 1800);
        },
        function () {
          window.prompt("请复制工作邮箱：", WORK_EMAIL);
        }
      );
    });

    wrap.querySelector("#frzFbBtnToggleQr").addEventListener("click", function () {
      state.qrVisible = !state.qrVisible;
      this.textContent = state.qrVisible ? "收起微信二维码" : "直接展开微信二维码";
      syncModalUi();
      if (state.qrVisible) {
        var qrEl = wrap.querySelector("#frzFbQrDrawer");
        if (qrEl && typeof qrEl.scrollIntoView === "function") {
          qrEl.scrollIntoView({ behavior: "smooth", block: "nearest" });
        }
      }
    });

    return modalEl;
  }

  function openFeedbackModal(opts) {
    opts = opts || {};
    buildModalDom();
    lastTriggerEl = document.activeElement;

    var hasLockedRow = Boolean(opts.summary);
    state.tab = opts.tab || (hasLockedRow ? "report" : "board");
    state.lockedSummary = opts.summary || "";
    state.scope = opts.carrier || opts.scope || inferCurrentPageScope();
    state.od = opts.od || "";
    state.qrVisible = false;
    var toggleQrBtn = modalEl.querySelector("#frzFbBtnToggleQr");
    if (toggleQrBtn) toggleQrBtn.textContent = "直接展开微信二维码";

    syncModalUi();
    modalEl.hidden = false;
    document.body.style.overflow = "hidden";

    setTimeout(function () {
      if (!modalEl || modalEl.hidden) return;
      if (state.tab === "report") {
        var noteInp = modalEl.querySelector("#frzFbInpNote");
        if (noteInp) noteInp.focus();
      } else {
        var closeBtn = modalEl.querySelector("#frzFbBtnClose");
        if (closeBtn) closeBtn.focus();
      }
    }, 30);
  }

  function closeFeedbackModal() {
    if (!modalEl || modalEl.hidden) return;
    modalEl.hidden = true;
    document.body.style.overflow = "";
    if (lastTriggerEl && typeof lastTriggerEl.focus === "function") {
      try { lastTriggerEl.focus(); } catch (e) {}
    }
  }

  document.addEventListener("keydown", function (e) {
    if (e.key === "Escape" && modalEl && !modalEl.hidden) {
      e.preventDefault();
      closeFeedbackModal();
    }
  });

  document.addEventListener("click", function (e) {
    var trigger = e.target && e.target.closest ? e.target.closest("[data-open-feedback]") : null;
    if (!trigger) return;
    e.preventDefault();
    openFeedbackModal({
      tab: trigger.getAttribute("data-fb-tab") || "",
      carrier: trigger.getAttribute("data-fb-carrier") || "",
      scope: trigger.getAttribute("data-fb-scope") || "",
      od: trigger.getAttribute("data-fb-od") || "",
      summary: trigger.getAttribute("data-fb-summary") || ""
    });
  });

  /* 在未显式放置页脚纠错入口的页面自动向 .footer-links / .frz-site-footer-links / .site-bottom-links 追加一枚轻量按钮 */
  function mountFooterEntry() {
    var footerNav = document.querySelector(".footer-links, .frz-site-footer-links, .site-bottom-links");
    if (!footerNav || footerNav.querySelector("[data-open-feedback]")) return;
    injectStyles();
    var btn = document.createElement("button");
    btn.type = "button";
    btn.className = "frz-footer-fb-btn";
    btn.setAttribute("data-open-feedback", "");
    btn.setAttribute("data-fb-tab", "board");
    btn.textContent = "校准看板 · 纠错反馈";
    var linkedIn = footerNav.querySelector('a[href*="linkedin.com"]');
    if (linkedIn) {
      footerNav.insertBefore(btn, linkedIn);
    } else {
      footerNav.appendChild(btn);
    }
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", mountFooterEntry);
  } else {
    mountFooterEntry();
  }

  window.FRZFeedback = {
    open: openFeedbackModal,
    close: closeFeedbackModal
  };
})();
