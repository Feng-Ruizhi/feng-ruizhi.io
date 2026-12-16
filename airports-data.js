/* 全球货运机场地面实操档案数据源（纯本地静态，支持 file:// 与线上直接加载）
 * 审核原则（Audit-First Schema）：
 * 1. 未经一手官方渠道（机场官网、GHA 现行公示价目表、海关官方公告、公开权威数据）逐项复核前，
 *    所有动态运营字段一律保持 auditStatus: 'pending'，绝不写入未经核实的费率、拆板时长或 GHA 细则。
 * 2. 后续每核验完一个机场，只需将该机场对象的对应字段补全、填入 sources 证据链接，
 *    并将 auditStatus 改为 'verified'、填写 verifiedDate，页面指示灯、对比台与滞仓试算器自动生效。
 */
window.AIRPORTS_GROUND_SCHEMA = {
  version: '1.0-scaffold',
  updatedAt: '2026-12-16',
  auditDimensions: [
    {
      key: 'facility',
      num: '01',
      title: '口岸格局与运行红线',
      short: '口岸格局',
      checklist: [
        '枢纽类型定位（门户 Gateway / 航司中转 HUB / 电商货机替代港）',
        '货站空间格局（集中式货运村 vs 分散式老旧货站）',
        '机场宵禁时段、24/7 作业能力与周边夜间重卡限行政策'
      ]
    },
    {
      key: 'breakdown',
      num: '02',
      title: '当地货站（GHA）拆板与提货节奏',
      short: '拆板提货',
      checklist: [
        '主力地勤代理（GHA）格局：自营/专班货站 vs 第三方公共货站分布',
        'ATA → RCF（拆板入库）→ NFD/RPU（可提货）淡季常态与旺季拥堵参考区间',
        '卡车提货预约系统（Dock Slot）、高峰排卡时长与等候费（Detention）触发点'
      ]
    },
    {
      key: 'rfs',
      num: '03',
      title: 'RFS 卡转覆盖半径与分流替代',
      short: 'RFS 卡转',
      checklist: [
        'RFS 卡车航班核心辐射圈（城市/工业带/周边国家）与典型在途时长',
        '干线落地后衔接夜间卡车发车的截单窗口（Cutoff）与班次密度',
        '拥堵或高费率时的相邻替代口岸组合（借港卡转方案）'
      ]
    },
    {
      key: 'peakOffload',
      num: '04',
      title: '旺季拉货与拥堵特征',
      short: '旺季拉货',
      checklist: [
        '高发拥堵窗口（Q4 电商潮、冬季冰雪/大雾、欧美节假日与劳工排班缺口）',
        '易被拉货/延滞的货型与航班形态（宽体客腹重货、周末落地、公共货站低优先级）',
        '一线排舱与出运避峰建议（交仓提前量、规避落地日、备选分流口岸）'
      ]
    },
    {
      key: 'customs',
      num: '05',
      title: '清关节点与监管红线',
      short: '清关合规',
      checklist: [
        '起飞前/落地前预申报红线（欧盟 ICS2 / 美国 ACAS & AMS / 英国及各国申报制）',
        '高频查验与扣货雷区（品名模糊、6 位 HS/EORI 缺失、低申报、木箱熏蒸、带电/品牌）',
        '清关放行与货站放货衔接注意（是否需正本文件、POA/清关委托提前量）'
      ]
    },
    {
      key: 'storage',
      num: '06',
      title: '免费仓期与仓储费避坑',
      short: '仓储费率',
      checklist: [
        '统一折算 USD/kg·24h 仓储费风险等级（A ≥$0.60 / B $0.30–0.60 / C $0.15–0.30 / D ≤$0.15）',
        '标准免费仓期（24h / 48h / 72h）、起算节点（ATA vs RCF/NFD）及周末假日是否计入',
        '逾期阶梯跳涨规则、最低收费（Minimum Charge）及特货/冷链/危险品翻倍雷区'
      ]
    }
  ],
  ratingLegend: {
    good: { label: '友好 / 顺畅', tone: 'good' },
    caution: { label: '需留意 / 中等', tone: 'caution' },
    risk: { label: '高风险 / 易踩坑', tone: 'risk' },
    pending: { label: '待核定', tone: 'pending' }
  },
  storageTiers: {
    A: { label: 'A 级高危', range: '≥ $0.60 / kg·天', desc: '滞仓成本极高，必须起飞前备齐清关文件' },
    B: { label: 'B 级偏高', range: '$0.30 – $0.60 / kg·天', desc: '逾期成本明显，需紧盯免仓截止节点' },
    C: { label: 'C 级中等', range: '$0.15 – $0.30 / kg·天', desc: '常规水平，仍需关注最低收费与周末计费口径' },
    D: { label: 'D 级温和', range: '≤ $0.15 / kg·天', desc: '基础费率较低，重点防范特货/冷链附加费' },
    pending: { label: '待核定等级', range: '核验官方 GHA 费率后评定', desc: '暂不套用未核查底稿数据' }
  },
  comparePresets: [
    { id: 'eu-core', label: '欧洲主力口岸 (FRA · AMS · LGG)', ports: ['FRA', 'AMS', 'LGG'] },
    { id: 'us-core', label: '北美三大门户 (LAX · ORD · JFK)', ports: ['LAX', 'ORD', 'JFK'] },
    { id: 'eu-uk', label: '英法德横向比选 (LHR · CDG · FRA)', ports: ['LHR', 'CDG', 'FRA'] },
    { id: 'apac-me', label: '亚太与中东枢纽 (HKG · SIN · DXB)', ports: ['HKG', 'SIN', 'DXB'] }
  ]
};

function createPendingModules(overrides) {
  var base = {
    facility: {
      status: 'pending',
      summary: '待核查：核实该机场货运区格局、宵禁政策及夜间卡车限行规则后填入。',
      fields: [
        { label: '货站空间格局', value: '待核查（集中式货运村 / 分散货站群）' },
        { label: '宵禁与作业时段', value: '待核查（核对机场官方 AIP / 运营公告）' },
        { label: '夜间重卡限行', value: '待核查（确认晚间落地航班当夜提货可行性）' }
      ]
    },
    breakdown: {
      status: 'pending',
      summary: '待核查：核实主力地勤代理（GHA）名单、自营与公共货站拆板节奏及提货预约机制。',
      fields: [
        { label: '主力地勤格局（GHA）', value: '待核查（核对各主要航司现行签约地勤）' },
        { label: '拆板到可提货（ATA→RPU）', value: '待核查（区分淡季常态 / 旺季拥堵区间）' },
        { label: '提货预约与排卡痛点', value: '待核查（Slot 预约系统 / 排卡等时风险）' }
      ]
    },
    rfs: {
      status: 'pending',
      summary: '待核查：核实 RFS 卡车辐射半径、发车截单节奏与相邻借港替代组合。',
      fields: [
        { label: 'RFS 核心辐射圈', value: '待核查（覆盖主要城市/工业区及在途参考）' },
        { label: '卡转衔接与截单窗口', value: '待核查（拆板后接夜间干线卡车时效口径）' },
        { label: '常见替代分流口岸', value: '待核查' }
      ]
    },
    peakOffload: {
      status: 'pending',
      summary: '待核查：核实该口岸 Q4 电商潮、季节性天气及节假日劳工瓶颈下的拉货与拥堵特征。',
      fields: [
        { label: '拥堵高发窗口', value: '待核查（旺季时段 / 极端天气 / 当地长假）' },
        { label: '易拉货/延滞类型', value: '待核查（客腹重货 / 周末到港 / 公共货站）' },
        { label: '一线避峰建议', value: '待核查（交仓与到港时间窗口策略）' }
      ]
    },
    customs: {
      status: 'pending',
      summary: '待核查：核实目的国现行预申报红线、查验触发点及放行衔接要求。',
      fields: [
        { label: '预申报强制红线', value: '待核查（对照海关最新强制生效规则）' },
        { label: '高频查验/扣货雷区', value: '待核查（品名、税号、资质与单证完整度）' },
        { label: '清关与放货衔接', value: '待核查（预清关可行性与委托文件提前量）' }
      ]
    },
    storage: {
      status: 'pending',
      summary: '待核查：核实主要 GHA 当期官网公示价目表中的免费仓期、计费起点与阶梯费率。',
      fields: [
        { label: '免费仓期与起算口径', value: '待核查（免仓时长 / ATA 或 RCF 起算 / 含不含周末）' },
        { label: '参考费率与阶梯规则', value: '待核查（核对官方公开价目表后换算 USD/kg·天）' },
        { label: '最低收费与特货雷区', value: '待核查（Minimum Charge / 冷链与 DG 附加条款）' }
      ]
    }
  };
  if (overrides && overrides.alternativesText) {
    base.rfs.fields[2].value = overrides.alternativesText;
  }
  if (overrides && overrides.customsHint) {
    base.customs.fields[0].value = overrides.customsHint;
  }
  return base;
}

window.AIRPORTS_GROUND_DATA = [
  {
    iata: 'FRA',
    nameZh: '法兰克福机场',
    nameEn: 'Frankfurt Airport',
    country: '德国',
    region: '欧洲',
    hubType: '欧洲核心门户 · RFS 主枢纽',
    tags: ['门户 Gateway', 'RFS 核心枢纽', '欧洲主干线'],
    auditStatus: 'pending',
    verifiedDate: null,
    storageTier: 'pending',
    storageProfile: null,
    alternatives: ['AMS', 'LGG', 'HHN'],
    ratings: { breakdown: 'pending', rfs: 'pending', peak: 'pending', customs: 'pending', storage: 'pending' },
    oneLiner: '德国及中欧第一大航空货运门户，Cargo City North / South 分区明显，拟优先核验 GHA 格局、宵禁影响、RFS 辐射与 ICS2 实操。',
    auditPriority: 'P0 · 首批优先核验',
    modules: createPendingModules({
      alternativesText: '候选替代港：AMS / LGG / HHN（待逐项核实卡转距离与总成本差异）',
      customsHint: '欧盟框架（ICS2 等预申报现行细则待核查最新执行口径）'
    }),
    sources: []
  },
  {
    iata: 'AMS',
    nameZh: '阿姆斯特丹史基浦机场',
    nameEn: 'Amsterdam Airport Schiphol',
    country: '荷兰',
    region: '欧洲',
    hubType: '欧洲门户 · 航司中转与卡转枢纽',
    tags: ['门户 Gateway', 'RFS 核心枢纽', '欧洲主干线'],
    auditStatus: 'pending',
    verifiedDate: null,
    storageTier: 'pending',
    storageProfile: null,
    alternatives: ['FRA', 'LGG', 'BRU'],
    ratings: { breakdown: 'pending', rfs: 'pending', peak: 'pending', customs: 'pending', storage: 'pending' },
    oneLiner: '西欧核心门户与花卉/医药/电商高密度口岸，拟核验航班时刻配额限制、主要 GHA 拆板效率、荷兰税务清关与 RFS 衔接。',
    auditPriority: 'P0 · 首批优先核验',
    modules: createPendingModules({
      alternativesText: '候选替代港：LGG / BRU / FRA（待逐项核实）',
      customsHint: '欧盟框架（ICS2 与荷兰本地清关实务待核查）'
    }),
    sources: []
  },
  {
    iata: 'LGG',
    nameZh: '列日机场',
    nameEn: 'Liège Airport',
    country: '比利时',
    region: '欧洲',
    hubType: '全货机与跨境电商枢纽',
    tags: ['全货机/电商港', 'RFS 核心枢纽', '24h 关注口岸'],
    auditStatus: 'pending',
    verifiedDate: null,
    storageTier: 'pending',
    storageProfile: null,
    alternatives: ['AMS', 'BRU', 'FRA'],
    ratings: { breakdown: 'pending', rfs: 'pending', peak: 'pending', customs: 'pending', storage: 'pending' },
    oneLiner: '欧洲高密度全货机与跨境电商进港枢纽，拟重点核验夜航环保限噪最新规则、GHA 扩建产能、Q4 拥堵峰值与西欧卡转半径。',
    auditPriority: 'P0 · 首批优先核验',
    modules: createPendingModules({
      alternativesText: '候选替代港：BRU / AMS / LUX / HHN（待逐项核实）',
      customsHint: '欧盟框架（比利时电商清关查验口径待核查）'
    }),
    sources: []
  },
  {
    iata: 'CDG',
    nameZh: '巴黎戴高乐机场',
    nameEn: 'Paris Charles de Gaulle Airport',
    country: '法国',
    region: '欧洲',
    hubType: '西欧门户 · 航司与集成商枢纽',
    tags: ['门户 Gateway', 'RFS 核心枢纽', '欧洲主干线'],
    auditStatus: 'pending',
    verifiedDate: null,
    storageTier: 'pending',
    storageProfile: null,
    alternatives: ['LGG', 'AMS', 'FRA'],
    ratings: { breakdown: 'pending', rfs: 'pending', peak: 'pending', customs: 'pending', storage: 'pending' },
    oneLiner: '法国核心货运门户与欧非/拉美中转节点，拟核验货站作业节奏、法语/合规单证注意点、节假日罢工干扰与 RFS 覆盖。',
    auditPriority: 'P1 · 首批核心核验',
    modules: createPendingModules({
      alternativesText: '候选替代港：LGG / AMS / BRU（待逐项核实）',
      customsHint: '欧盟框架（法国海关单证与 ICS2 口径待核查）'
    }),
    sources: []
  },
  {
    iata: 'LHR',
    nameZh: '伦敦希思罗机场',
    nameEn: 'London Heathrow Airport',
    country: '英国',
    region: '欧洲',
    hubType: '英国第一客腹门户',
    tags: ['门户 Gateway', '高关注仓储费', '英国关境'],
    auditStatus: 'pending',
    verifiedDate: null,
    storageTier: 'pending',
    storageProfile: null,
    alternatives: ['STN', 'EMA', 'MAN'],
    ratings: { breakdown: 'pending', rfs: 'pending', peak: 'pending', customs: 'pending', storage: 'pending' },
    oneLiner: '英国核心客机腹舱门户，脱欧后独立英国海关口径，拟重点核验 GHA 阶梯仓储费、货站排卡瓶颈及与 STN/EMA/MAN 的分流对比。',
    auditPriority: 'P0 · 首批优先核验',
    modules: createPendingModules({
      alternativesText: '候选替代港：STN / EMA / MAN / LGW（待逐项核实）',
      customsHint: '英国独立关境（CDS / 安全申报等最新执行要求待核查）'
    }),
    sources: []
  },
  {
    iata: 'LAX',
    nameZh: '洛杉矶国际机场',
    nameEn: 'Los Angeles International Airport',
    country: '美国',
    region: '北美',
    hubType: '美西第一航空货运门户',
    tags: ['门户 Gateway', '高关注仓储费', '北美主干线'],
    auditStatus: 'pending',
    verifiedDate: null,
    storageTier: 'pending',
    storageProfile: null,
    alternatives: ['ONT', 'SFO', 'SBD'],
    ratings: { breakdown: 'pending', rfs: 'pending', peak: 'pending', customs: 'pending', storage: 'pending' },
    oneLiner: '中国出口美西最重要口岸之一，货站分散且地面提货与滞仓成本关注度极高，拟优先核验主要 GHA 现行费率、拆板与排卡规则。',
    auditPriority: 'P0 · 首批优先核验',
    modules: createPendingModules({
      alternativesText: '候选替代港：ONT / SBD / SFO（待逐项核实）',
      customsHint: '美国 CBP 框架（ACAS / AMS / 正式报关与查验口径待核查）'
    }),
    sources: []
  },
  {
    iata: 'ORD',
    nameZh: '芝加哥奥黑尔机场',
    nameEn: "Chicago O'Hare International Airport",
    country: '美国',
    region: '北美',
    hubType: '美中核心全货机与分拨门户',
    tags: ['门户 Gateway', 'RFS 核心枢纽', '高关注仓储费', '北美主干线'],
    auditStatus: 'pending',
    verifiedDate: null,
    storageTier: 'pending',
    storageProfile: null,
    alternatives: ['RFD', 'IND', 'CVG'],
    ratings: { breakdown: 'pending', rfs: 'pending', peak: 'pending', customs: 'pending', storage: 'pending' },
    oneLiner: '美中西部全货机高度集中口岸，冬季冰雪、旺季货站拥堵与高额仓储费是高频痛点，拟优先核验 GHA 费率与 RFD 替代方案。',
    auditPriority: 'P0 · 首批优先核验',
    modules: createPendingModules({
      alternativesText: '候选替代港：RFD / CVG / IND（待逐项核实）',
      customsHint: '美国 CBP 框架（ACAS / AMS 与美中西部转关 RFS 规则待核查）'
    }),
    sources: []
  },
  {
    iata: 'JFK',
    nameZh: '纽约肯尼迪机场',
    nameEn: 'John F. Kennedy International Airport',
    country: '美国',
    region: '北美',
    hubType: '美东第一航空货运门户',
    tags: ['门户 Gateway', '高关注仓储费', '北美主干线'],
    auditStatus: 'pending',
    verifiedDate: null,
    storageTier: 'pending',
    storageProfile: null,
    alternatives: ['EWR', 'ORD', 'ATL'],
    ratings: { breakdown: 'pending', rfs: 'pending', peak: 'pending', customs: 'pending', storage: 'pending' },
    oneLiner: '美东核心进口门户，货站老旧改造与高人工成本下的拆板与滞仓风险突出，拟核验 GHA 拆板节奏、提货预约与 EWR 对比。',
    auditPriority: 'P0 · 首批优先核验',
    modules: createPendingModules({
      alternativesText: '候选替代港：EWR / PHL / BOS（待逐项核实）',
      customsHint: '美国 CBP 框架（ACAS / AMS 与美东查验节奏待核查）'
    }),
    sources: []
  },
  {
    iata: 'MIA',
    nameZh: '迈阿密国际机场',
    nameEn: 'Miami International Airport',
    country: '美国',
    region: '北美',
    hubType: '美东南部与拉美双向转运 HUB',
    tags: ['中转 HUB', '北美主干线', '拉美转运门户'],
    auditStatus: 'pending',
    verifiedDate: null,
    storageTier: 'pending',
    storageProfile: null,
    alternatives: ['ATL', 'IAH', 'DFW'],
    ratings: { breakdown: 'pending', rfs: 'pending', peak: 'pending', customs: 'pending', storage: 'pending' },
    oneLiner: '美洲鲜活货与中国经美转拉美的核心换装枢纽，拟重点核验拉美中转过境监管、温控/鲜活货站优先权及货站仓储口径。',
    auditPriority: 'P1 · 首批核心核验',
    modules: createPendingModules({
      alternativesText: '候选替代港：IAH / DFW / ATL（待逐项核实）',
      customsHint: '美国 CBP 框架（含 T&E / IE 过境拉美转运监管口径待核查）'
    }),
    sources: []
  },
  {
    iata: 'HKG',
    nameZh: '香港国际机场',
    nameEn: 'Hong Kong International Airport',
    country: '中国香港',
    region: '亚太与中东',
    hubType: '全球第一货运枢纽 · 华南出海口',
    tags: ['中转 HUB', '华南出海口', '集中式大货站'],
    auditStatus: 'pending',
    verifiedDate: null,
    storageTier: 'pending',
    storageProfile: null,
    alternatives: ['SZX', 'CAN', 'MFM'],
    ratings: { breakdown: 'pending', rfs: 'pending', peak: 'pending', customs: 'pending', storage: 'pending' },
    oneLiner: 'Hactl / CPCS / AAT 三大集中货站标杆，拟核验三大货站现行进口免仓与仓储费、跨境陆运/东莞空港中心衔接与出港安检节奏。',
    auditPriority: 'P0 · 首批优先核验',
    modules: createPendingModules({
      alternativesText: '大湾区联动口岸：SZX / CAN / MFM（待逐项核实）',
      customsHint: '自由港框架（进出港安检、带电收运与跨境交仓规则待核查）'
    }),
    sources: []
  },
  {
    iata: 'SIN',
    nameZh: '新加坡樟宜机场',
    nameEn: 'Singapore Changi Airport',
    country: '新加坡',
    region: '亚太与中东',
    hubType: '东南亚核心中转与高值货 HUB',
    tags: ['中转 HUB', '东南亚门户', '集中式大货站'],
    auditStatus: 'pending',
    verifiedDate: null,
    storageTier: 'pending',
    storageProfile: null,
    alternatives: ['KUL', 'BKK', 'HKG'],
    ratings: { breakdown: 'pending', rfs: 'pending', peak: 'pending', customs: 'pending', storage: 'pending' },
    oneLiner: '东南亚高效率标杆枢纽（SATS / dnata），拟核验 Changi Airfreight Centre 拆板提货时限、免仓与仓储费率及对澳新/东南亚中转衔接。',
    auditPriority: 'P1 · 首批核心核验',
    modules: createPendingModules({
      alternativesText: '候选对比口岸：KUL / BKK（待逐项核实）',
      customsHint: '新加坡自由贸易区（FTZ 转运与本地清关口径待核查）'
    }),
    sources: []
  },
  {
    iata: 'DXB',
    nameZh: '迪拜国际 / 阿勒马克图姆',
    nameEn: 'Dubai International & DWC',
    country: '阿联酋',
    region: '亚太与中东',
    hubType: '第六航权超级中转枢纽（DXB / DWC 双场）',
    tags: ['中转 HUB', '第六航权枢纽', '中东非转运'],
    auditStatus: 'pending',
    verifiedDate: null,
    storageTier: 'pending',
    storageProfile: null,
    alternatives: ['DOH', 'AUH', 'SHJ'],
    ratings: { breakdown: 'pending', rfs: 'pending', peak: 'pending', customs: 'pending', storage: 'pending' },
    oneLiner: '中东欧非南美第六航权心脏，涉及 DXB 客腹与 DWC 全货机双场卡车转运，拟核验双场转运时效、dnata 拆板及本地进口仓储口径。',
    auditPriority: 'P1 · 首批核心核验',
    modules: createPendingModules({
      alternativesText: '海湾对比枢纽：DOH / AUH / SHJ（待逐项核实）',
      customsHint: '阿联酋海关与自由区过境（含 DXB↔DWC 双场转运规则待核查）'
    }),
    sources: []
  }
];
