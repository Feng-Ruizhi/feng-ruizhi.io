/* 深圳大运日常市场公告数据源（首页与 notices.html 共用，离线 file:// 与公网均直接生效）
 * 更新方式：把当日最新市场通告粘贴给助手，自动按下方字段结构清洗写入本文件。
 *
 * 字段约定：
 * updatedAt: 'YYYY-MM-DD'
 * statusNote: 顶部状态说明
 * pinned: null 或 { title, date, scope, summary }
 * items: [
 *   {
 *     id: '唯一标识',
 *     date: 'YYYY-MM-DD',
 *     region: '欧洲' | '美洲' | '中东印巴' | '亚太与拉美' | '口岸通知',
 *     origin: 'SZX',          // 起运口岸 IATA 三字码，用于一键带参跳询价
 *     dest: 'FRA',            // 目的机场 IATA 三字码（多点用斜杠，询价取首站）
 *     routeLabel: 'SZX / CAN → FRA / LHR',
 *     spec: 'Freighter · main-deck / widebody belly',
 *     detail: '当日舱位动态、收泡偏好、CCO 或交仓窗口说明',
 *     state: '待填入实盘' | '正常收货' | '余位偏紧' | '特惠收泡',
 *     isTemplate: true        // 填入真实通告后改为 false
 *   }
 * ]
 */
window.NOTICES_DATA = {
  updatedAt: "2026-12-14",
  statusNote: "公告板框架已就绪，待填入今日实盘通告；具体舱位与单票运价以实单确认为准。",
  pinned: {
    title: "口岸交仓与前置仓运营通知（版式占位 · 待填入今日实盘通知）",
    date: "2026-12-14",
    scope: "SZX / CAN / CTU / HKG",
    summary: "此处固定展示深圳大运重要口岸通知，如前置仓截货与安检放行安排、节假日免仓期政策、航司集中调班或货站特殊收运要求。发送当日通知原文后即刻替换。"
  },
  items: [
    {
      id: "tpl-eu-corridor",
      date: "2026-12-14",
      region: "欧洲",
      origin: "SZX",
      dest: "FRA",
      routeLabel: "SZX / CAN / HKG → FRA / LHR / AMS / BUD",
      spec: "Freighter main-deck 与直飞 widebody belly · 支持欧洲内陆 RFS 衔接",
      detail: "【欧线收货槽位 · 待填入今日通告】用于发布当日欧线主干航司重板与平泡余位、起收批次及卡转覆盖节点。",
      state: "待填入实盘",
      isTemplate: true
    },
    {
      id: "tpl-am-corridor",
      date: "2026-12-14",
      region: "美洲",
      origin: "SZX",
      dest: "ORD",
      routeLabel: "SZX / CAN / HKG → ORD / LAX / JFK / MEX",
      spec: "B777F / B747F 北太平洋走廊与宽体腹舱包板",
      detail: "【美洲收货槽位 · 待填入今日通告】用于发布北美及拉美干线近期可接货型、泡货分泡政策、超重位及二程衔接窗口。",
      state: "待填入实盘",
      isTemplate: true
    },
    {
      id: "tpl-me-corridor",
      date: "2026-12-14",
      region: "中东印巴",
      origin: "SZX",
      dest: "DXB",
      routeLabel: "SZX / CAN / CTU → DXB / IST / DOH / DEL",
      spec: "直飞宽体与第六航权超级枢纽中转网络",
      detail: "【中东印巴与欧非中转槽位 · 待填入今日通告】用于发布中东直飞板位及经 IST / DXB / AUH 二程宽体转运航点动态。",
      state: "待填入实盘",
      isTemplate: true
    },
    {
      id: "tpl-apac-corridor",
      date: "2026-12-14",
      region: "亚太与拉美",
      origin: "SZX",
      dest: "SIN",
      routeLabel: "SZX / CAN / HKG → SIN / BKK / NRT / AKL",
      spec: "高密高频直飞 belly 与区域 Freighter 补充",
      detail: "【亚太及澳新收货槽位 · 待填入今日通告】用于发布东南亚、日韩及澳新高频航班当日赶班 CCO 与特货收运安排。",
      state: "待填入实盘",
      isTemplate: true
    }
  ]
};
