/* 深圳大运日常市场公告数据源（板报通知模式，离线 file:// 与公网均直接生效）
 *
 * 快速更新方式：
 * 1. 命令行一键转写日常微信收货广播（自动解析航司/O-D/多目的港并刷新版本号）：
 *    python3 /Users/fengruizhi/dashboard/antigravity/update_notices.py "SZX-LGG ET D4/D6 散货泡货大力收"
 * 2. 无新公告时保持 pinned: null, alerts: [], sections: []（或运行 update_notices.py --clear），页面自动显示空板报状态。
 * 3. 单条收货通知支持字段：
 *    carrier: "HU"                       // 可选：执飞航司二字码
 *    route: "PEK-DUB"                    // 航线或航向展示名（机场统一使用三字 IATA 代码）
 *    origin: "PEK"                       // 可选：锁定出港口岸（未锁口岸留空 ""，跳询价时不硬塞默认口岸）
 *    dest: "DUB"                         // 可选：单一目的港三字码
 *    dests: ["LAX","ATL","DFW","JFK"]    // 可选：多目的港三字码数组，前端自动渲染单点快捷询价胶囊
 *    validUntil: "2026-12-21"            // 可选：本批收货窗口截止日（YYYY-MM-DD），超期自动展示温和提示徽标
 *    text: "收货通知正文"
 */
window.NOTICES_DATA = {
  issueDate: "2026-12-14",
  pinned: null,
  alerts: [],
  sections: [
    {
      id: "europe",
      region: "欧洲",
      notices: [
        {
          carrier: "HU",
          route: "PEK-DUB",
          origin: "PEK",
          dest: "DUB",
          dests: ["DUB"],
          validUntil: "2026-12-20",
          text: "平板+重板 16接17可以收小票纸箱，17接19/18接20大力收货，重货优先！"
        },
        {
          carrier: "HU",
          route: "PEK-MAN",
          origin: "PEK",
          dest: "MAN",
          dests: ["MAN"],
          validUntil: "2026-12-21",
          text: "平板+重板 17接18大力收重，18接20/19接21大力收货，不限货型！"
        }
      ]
    },
    {
      id: "asia",
      region: "亚洲",
      notices: [
        {
          carrier: "CI",
          route: "TPE / 亚洲",
          origin: "",
          dest: "TPE",
          dests: ["TPE"],
          validUntil: "2026-12-18",
          text: "本周三四五大力收TPE/亚洲货物，尤其是TPE纸箱货物！"
        }
      ]
    },
    {
      id: "americas",
      region: "美洲",
      notices: [
        {
          carrier: "",
          route: "LAX / ATL / DFW / JFK / MIA",
          origin: "",
          dest: "",
          dests: ["LAX", "ATL", "DFW", "JFK", "MIA"],
          validUntil: "2026-12-21",
          text: "大力收货，实单欢迎带目标来议！"
        }
      ]
    }
  ]
};
