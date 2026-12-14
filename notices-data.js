/* 深圳大运日常市场公告数据源（板报通知模式，离线 file:// 与公网均直接生效）
 *
 * 使用说明：
 * 1. 无新公告时保持 pinned: null, alerts: [], sections: []，页面自动显示清爽的空板报状态。
 * 2. 有新通告时，将微信群或公司通知原文发给助手，即可按以下三类板报区块填入：
 *
 *   issueDate: "2026-12-14", // 板报更新日期（留空则不显示日期条）
 *   pinned: {                // 置顶公司正式通知（如节假日免仓期、前置仓交仓新规）
 *     label: "置顶通知 · 仓储服务",
 *     title: "通知标题",
 *     meta: "深圳市大运国际货运有限公司 · 发文日期：2026-12-14",
 *     keyPoints: [ { label: "适用时间", value: "..." } ],
 *     paragraphs: [ "正文第一段", "正文第二段" ],
 *     image: ""              // 可选：通知盖章原图路径
 *   },
 *   alerts: [                // 重要航班/口岸动态通告（如天气装载调整、航司集中调班）
 *     {
 *       label: "重要通告",
 *       title: "通告标题",
 *       date: "2026-12-14",
 *       items: [ { heading: "小标题（可选）", text: "具体通知内容" } ]
 *     }
 *   ],
 *   sections: [              // 分航向日常收货板报（左列航司+航线，右列一句话实盘收货通知）
 *     {
 *       id: "europe",
 *       region: "欧洲",
 *       notices: [
 *         { carrier: "CA", route: "PEK-VIE", origin: "PEK", dest: "VIE", text: "收货通知正文" }
 *       ]
 *     }
 *   ]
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
          text: "平板+重板 16接17可以收小票纸箱，17接19/18接20大力收货，重货优先！"
        },
        {
          carrier: "HU",
          route: "PEK-MAN",
          origin: "PEK",
          dest: "MAN",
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
          text: "大力收货，实单欢迎带目标来议！"
        }
      ]
    }
  ]
};
