/* ==========================================================================
 * CZ 南航物流（784）货机月度动态计划表（周滚动运行通知独立数据包）
 * 说明：
 *   1. 本文件与 routes-data.js（28 航司航季基准周班期总索引）解耦维护；
 *   2. 每周收到南航各口岸（CAN / SZX / PVG）不定期更新的货机月历截图后，仅需更新本文件即可；
 *   3. 对外公开口径已做规范化脱敏（隐去内部板位分配话术与内部运行系统简称）。
 * ========================================================================== */
(function (root) {
  "use strict";

  var CZ_MONTHLY_PLAN = {
    updatedAt: "2026-12-21",
    latestBadge: "12.21 更新",
    gatewaysOrder: ["SZX", "CAN", "PVG"],
    gateways: {
      SZX: {
        code: "SZX",
        name: "深圳始发 SZX",
        shortLabel: "深圳 SZX",
        activeDefaultSchedule: "SZX-2027-01"
      },
      CAN: {
        code: "CAN",
        name: "广州始发 CAN",
        shortLabel: "广州 CAN",
        activeDefaultSchedule: "CAN-2026-12"
      },
      PVG: {
        code: "PVG",
        name: "上海始发 PVG",
        shortLabel: "上海 PVG",
        activeDefaultSchedule: null,
        placeholder: {
          title: "上海浦东（PVG）始发货机月历待接入",
          summary: "当前暂未录入上海口岸单月滚动通知表。南航 PVG 始发 B777F 主舱常态运行 44 班/周（覆盖 ORD 10/W · LAX 9/W · NLU 8/W · AMS 7/W · YYZ 5/W · MIA 3/W · FRA 2/W），排舱请先参照下方 W50 航季基准表。",
          baselineAnchor: "#onward",
          routesHref: "../routes.html#carriers=CZ&origin=PVG&cargo=MAIN_DECK"
        }
      }
    },
    schedules: [
      {
        id: "SZX-2027-01",
        gateway: "SZX",
        year: 2027,
        monthNum: 1,
        month: "2027-01",
        monthLabel: "2027年1月",
        title: "2027年1月 南航深圳始发货机航班计划表",
        scopeLabel: "北美芝加哥（ORD）全货机专线",
        updatedAt: "2026-12-21",
        versionBadge: "12.21 更新版",
        aircraft: "B777F",
        regularPattern: "常态每周 5 班（周二/六 CZ2599 · 周三 CZ2547 · 周四/日 CZ2549；周一、周五常态无航班）",
        destOrder: ["ORD"],
        destNames: {
          ORD: "芝加哥奥黑尔"
        },
        footnotes: [
          "以上日期与时刻均为北京时间（BJT）；常态周一、周五无航班（2027年1月1日元旦调班执行除外）。",
          "货机计划将根据运力调配与局方批复动态调整，实际执行以航司最新运行发布及当日订舱确认为准。"
        ],
        days: {
          "2027-01-01": [
            { dest: "ORD", routeLabel: "ORD", fn: "CZ2547", status: "MODIFIED", statusText: "正常", note: "调班执行（承接1月2日班次计划）" }
          ],
          "2027-01-02": [
            { dest: "ORD", routeLabel: "ORD", fn: "CZ2599", status: "CANCELLED", statusText: "取消" }
          ],
          "2027-01-03": [
            { dest: "ORD", routeLabel: "ORD", fn: "CZ2549", status: "NORMAL", statusText: "正常" }
          ],
          "2027-01-04": [],
          "2027-01-05": [
            { dest: "ORD", routeLabel: "ORD", fn: "CZ2599", status: "NORMAL", statusText: "正常" }
          ],
          "2027-01-06": [
            { dest: "ORD", routeLabel: "ORD", fn: "CZ2547", status: "NORMAL", statusText: "正常" }
          ],
          "2027-01-07": [
            { dest: "ORD", routeLabel: "ORD", fn: "CZ2549", status: "NORMAL", statusText: "正常" }
          ],
          "2027-01-08": [],
          "2027-01-09": [
            { dest: "ORD", routeLabel: "ORD", fn: "CZ2599", status: "NORMAL", statusText: "正常" }
          ],
          "2027-01-10": [
            { dest: "ORD", routeLabel: "ORD", fn: "CZ2549", status: "NORMAL", statusText: "正常" }
          ],
          "2027-01-11": [],
          "2027-01-12": [
            { dest: "ORD", routeLabel: "ORD", fn: "CZ2599", status: "NORMAL", statusText: "正常" }
          ],
          "2027-01-13": [
            { dest: "ORD", routeLabel: "ORD", fn: "CZ2547", status: "NORMAL", statusText: "正常" }
          ],
          "2027-01-14": [
            { dest: "ORD", routeLabel: "ORD", fn: "CZ2549", status: "NORMAL", statusText: "正常" }
          ],
          "2027-01-15": [],
          "2027-01-16": [
            { dest: "ORD", routeLabel: "ORD", fn: "CZ2599", status: "NORMAL", statusText: "正常" }
          ],
          "2027-01-17": [
            { dest: "ORD", routeLabel: "ORD", fn: "CZ2549", status: "NORMAL", statusText: "正常" }
          ],
          "2027-01-18": [],
          "2027-01-19": [
            { dest: "ORD", routeLabel: "ORD", fn: "CZ2599", status: "NORMAL", statusText: "正常" }
          ],
          "2027-01-20": [
            { dest: "ORD", routeLabel: "ORD", fn: "CZ2547", status: "NORMAL", statusText: "正常" }
          ],
          "2027-01-21": [
            { dest: "ORD", routeLabel: "ORD", fn: "CZ2549", status: "NORMAL", statusText: "正常" }
          ],
          "2027-01-22": [],
          "2027-01-23": [
            { dest: "ORD", routeLabel: "ORD", fn: "CZ2599", status: "NORMAL", statusText: "正常" }
          ],
          "2027-01-24": [
            { dest: "ORD", routeLabel: "ORD", fn: "CZ2549", status: "NORMAL", statusText: "正常" }
          ],
          "2027-01-25": [],
          "2027-01-26": [
            { dest: "ORD", routeLabel: "ORD", fn: "CZ2599", status: "NORMAL", statusText: "正常" }
          ],
          "2027-01-27": [
            { dest: "ORD", routeLabel: "ORD", fn: "CZ2547", status: "CANCELLED", statusText: "取消" }
          ],
          "2027-01-28": [
            { dest: "ORD", routeLabel: "ORD", fn: "CZ2549", status: "NORMAL", statusText: "正常" }
          ],
          "2027-01-29": [],
          "2027-01-30": [
            { dest: "ORD", routeLabel: "ORD", fn: "CZ2599", status: "NORMAL", statusText: "正常" }
          ],
          "2027-01-31": [
            { dest: "ORD", routeLabel: "ORD", fn: "CZ2549", status: "NORMAL", statusText: "正常" }
          ]
        }
      },
      {
        id: "CAN-2026-12",
        gateway: "CAN",
        year: 2026,
        monthNum: 12,
        month: "2026-12",
        monthLabel: "2026年12月",
        title: "2026年12月 南航广州始发欧美货机航班计划表",
        scopeLabel: "欧美主干线（AMS / STN / FRA / BUD / LAX / JFK）及河内（HAN）货运线",
        updatedAt: "2026-12-17",
        versionBadge: "12.17 通知版",
        aircraft: "B777F",
        regularPattern: "覆盖阿姆斯特丹（含重庆经停 CKG-AMS）、伦敦 STN、法兰克福 FRA、洛杉矶 LAX、纽约 JFK、河内 HAN 及布达佩斯 BUD 临时加班",
        destOrder: ["AMS", "STN", "FRA", "BUD", "LAX", "JFK", "HAN"],
        destNames: {
          AMS: "阿姆斯特丹（含CKG经停）",
          STN: "伦敦斯坦斯特德",
          FRA: "法兰克福",
          BUD: "布达佩斯",
          LAX: "洛杉矶",
          JFK: "纽约肯尼迪",
          HAN: "河内"
        },
        footnotes: [
          "以上日期及所标起飞时刻（如 02:30、23:45）均为北京时间（BJT）；CKG-AMS 代表广州始发经停重庆飞往阿姆斯特丹。",
          "标注「基重待定」班次的基准载重配额以航司另行通知为准；实际执行排班请以航司最新运行发布及订舱确认为准。"
        ],
        days: {
          "2026-12-01": [
            { dest: "AMS", routeLabel: "AMS", fn: "CZ2691", status: "NORMAL", statusText: "正常", etd: "02:30" },
            { dest: "AMS", via: "CKG", routeLabel: "CKG-AMS", fn: "CZ2695", status: "NORMAL", statusText: "正常", etd: "23:45" },
            { dest: "STN", routeLabel: "STN", fn: "CZ2531", status: "CANCELLED", statusText: "取消" },
            { dest: "LAX", routeLabel: "LAX", fn: "CZ2537", status: "NORMAL", statusText: "正常" },
            { dest: "JFK", routeLabel: "JFK", fn: "CZ2545", status: "NORMAL", statusText: "正常" },
            { dest: "HAN", routeLabel: "HAN", fn: "CZ2591", status: "NEW", statusText: "新增", etd: "23:00" }
          ],
          "2026-12-02": [
            { dest: "AMS", via: "CKG", routeLabel: "CKG-AMS", fn: "CZ2697", status: "NORMAL", statusText: "正常", etd: "23:45" },
            { dest: "FRA", routeLabel: "FRA", fn: "CZ467", status: "NORMAL", statusText: "正常" },
            { dest: "STN", routeLabel: "STN", fn: "CZ2529", status: "CANCELLED", statusText: "取消" },
            { dest: "LAX", routeLabel: "LAX", fn: "CZ2539", status: "NORMAL", statusText: "正常" },
            { dest: "JFK", routeLabel: "JFK", fn: "CZ2543", status: "NORMAL", statusText: "正常" }
          ],
          "2026-12-03": [
            { dest: "STN", routeLabel: "STN", fn: "CZ2531", status: "NORMAL", statusText: "正常" },
            { dest: "LAX", routeLabel: "LAX", fn: "CZ2537", status: "NORMAL", statusText: "正常", note: "基重待定（另行通知）" },
            { dest: "JFK", routeLabel: "JFK", fn: "CZ2545", status: "CANCELLED", statusText: "取消" },
            { dest: "HAN", routeLabel: "HAN", fn: "CZ2591", status: "NEW", statusText: "新增", etd: "23:00" }
          ],
          "2026-12-04": [
            { dest: "AMS", routeLabel: "AMS", fn: "CZ2693", status: "NORMAL", statusText: "正常", etd: "02:25" },
            { dest: "AMS", via: "CKG", routeLabel: "CKG-AMS", fn: "CZ2689", status: "NORMAL", statusText: "正常", etd: "23:45" },
            { dest: "STN", routeLabel: "STN", fn: "CZ2529", status: "CANCELLED", statusText: "取消" },
            { dest: "LAX", routeLabel: "LAX", fn: "CZ2535", status: "NORMAL", statusText: "正常" },
            { dest: "JFK", routeLabel: "JFK", fn: "CZ2543", status: "NORMAL", statusText: "正常" }
          ],
          "2026-12-05": [
            { dest: "STN", routeLabel: "STN", fn: "CZ2531", status: "NORMAL", statusText: "正常" },
            { dest: "LAX", routeLabel: "LAX", fn: "CZ2539", status: "EXTRA", statusText: "加班机" },
            { dest: "JFK", routeLabel: "JFK", fn: "CZ2545", status: "NORMAL", statusText: "正常" }
          ],
          "2026-12-06": [
            { dest: "AMS", routeLabel: "AMS", fn: "CZ2691", status: "NORMAL", statusText: "正常" },
            { dest: "FRA", routeLabel: "FRA", fn: "CZ467", status: "NORMAL", statusText: "正常" },
            { dest: "STN", routeLabel: "STN", fn: "CZ2533", status: "NORMAL", statusText: "正常" },
            { dest: "LAX", routeLabel: "LAX", fn: "CZ2537", status: "NORMAL", statusText: "正常" },
            { dest: "JFK", routeLabel: "JFK", fn: "CZ2567", status: "NORMAL", statusText: "正常" },
            { dest: "HAN", routeLabel: "HAN", fn: "CZ2591", status: "NEW", statusText: "新增", etd: "23:00" }
          ],
          "2026-12-07": [
            { dest: "AMS", routeLabel: "AMS", fn: "CZ2693", status: "NORMAL", statusText: "正常" },
            { dest: "STN", routeLabel: "STN", fn: "CZ2529", status: "NORMAL", statusText: "正常" },
            { dest: "LAX", routeLabel: "LAX", fn: "CZ2535", status: "CANCELLED", statusText: "取消" },
            { dest: "JFK", routeLabel: "JFK", fn: "CZ2543", status: "NORMAL", statusText: "正常" }
          ],
          "2026-12-08": [
            { dest: "AMS", routeLabel: "AMS", fn: "CZ2691", status: "NORMAL", statusText: "正常", etd: "02:30" },
            { dest: "AMS", via: "CKG", routeLabel: "CKG-AMS", fn: "CZ2695", status: "NORMAL", statusText: "正常", etd: "23:45" },
            { dest: "STN", routeLabel: "STN", fn: "CZ2531", status: "CANCELLED", statusText: "取消" },
            { dest: "LAX", routeLabel: "LAX", fn: "CZ2537", status: "NORMAL", statusText: "正常" },
            { dest: "JFK", routeLabel: "JFK", fn: "CZ2545", status: "NORMAL", statusText: "正常" },
            { dest: "HAN", routeLabel: "HAN", fn: "CZ2591", status: "NEW", statusText: "新增", etd: "23:00" }
          ],
          "2026-12-09": [
            { dest: "AMS", via: "CKG", routeLabel: "CKG-AMS", fn: "CZ2697", status: "NORMAL", statusText: "正常", etd: "23:45" },
            { dest: "FRA", routeLabel: "FRA", fn: "CZ467", status: "NORMAL", statusText: "正常" },
            { dest: "STN", routeLabel: "STN", fn: "CZ2529", status: "CANCELLED", statusText: "取消" },
            { dest: "LAX", routeLabel: "LAX", fn: "CZ2539", status: "NORMAL", statusText: "正常" },
            { dest: "JFK", routeLabel: "JFK", fn: "CZ2543", status: "NORMAL", statusText: "正常" }
          ],
          "2026-12-10": [
            { dest: "STN", routeLabel: "STN", fn: "CZ2531", status: "NORMAL", statusText: "正常" },
            { dest: "LAX", routeLabel: "LAX", fn: "CZ2537", status: "NORMAL", statusText: "正常" },
            { dest: "JFK", routeLabel: "JFK", fn: "CZ2545", status: "CANCELLED", statusText: "取消" },
            { dest: "HAN", routeLabel: "HAN", fn: "CZ2591", status: "NEW", statusText: "新增", etd: "23:00" }
          ],
          "2026-12-11": [
            { dest: "AMS", routeLabel: "AMS", fn: "CZ2693", status: "NORMAL", statusText: "正常", etd: "02:25" },
            { dest: "AMS", via: "CKG", routeLabel: "CKG-AMS", fn: "CZ2689", status: "NORMAL", statusText: "正常", etd: "23:45" },
            { dest: "STN", routeLabel: "STN", fn: "CZ2529", status: "CANCELLED", statusText: "取消" },
            { dest: "LAX", routeLabel: "LAX", fn: "CZ2535", status: "NORMAL", statusText: "正常" },
            { dest: "JFK", routeLabel: "JFK", fn: "CZ2543", status: "NORMAL", statusText: "正常" }
          ],
          "2026-12-12": [
            { dest: "STN", routeLabel: "STN", fn: "CZ2531", status: "NORMAL", statusText: "正常" },
            { dest: "LAX", routeLabel: "LAX", fn: "CZ2539", status: "EXTRA", statusText: "加班机" },
            { dest: "JFK", routeLabel: "JFK", fn: "CZ2545", status: "NORMAL", statusText: "正常" }
          ],
          "2026-12-13": [
            { dest: "AMS", routeLabel: "AMS", fn: "CZ2691", status: "NORMAL", statusText: "正常" },
            { dest: "FRA", routeLabel: "FRA", fn: "CZ467", status: "NORMAL", statusText: "正常" },
            { dest: "STN", routeLabel: "STN", fn: "CZ2533", status: "NORMAL", statusText: "正常" },
            { dest: "LAX", routeLabel: "LAX", fn: "CZ2537", status: "NORMAL", statusText: "正常" },
            { dest: "JFK", routeLabel: "JFK", fn: "CZ2567", status: "NORMAL", statusText: "正常" },
            { dest: "HAN", routeLabel: "HAN", fn: "CZ2591", status: "NEW", statusText: "新增", etd: "23:00" }
          ],
          "2026-12-14": [
            { dest: "AMS", routeLabel: "AMS", fn: "CZ2693", status: "NORMAL", statusText: "正常" },
            { dest: "FRA", routeLabel: "FRA", fn: "CZ465", status: "EXTRA_NEW", statusText: "新增加班" },
            { dest: "STN", routeLabel: "STN", fn: "CZ2529", status: "NORMAL", statusText: "正常" },
            { dest: "LAX", routeLabel: "LAX", fn: "CZ2535", status: "NORMAL", statusText: "正常" },
            { dest: "JFK", routeLabel: "JFK", fn: "CZ2543", status: "NORMAL", statusText: "正常" }
          ],
          "2026-12-15": [
            { dest: "AMS", routeLabel: "AMS", fn: "CZ2691", status: "NORMAL", statusText: "正常", etd: "02:30" },
            { dest: "AMS", via: "CKG", routeLabel: "CKG-AMS", fn: "CZ2695", status: "NORMAL", statusText: "正常", etd: "23:45" },
            { dest: "STN", routeLabel: "STN", fn: "CZ2531", status: "NORMAL", statusText: "正常" },
            { dest: "LAX", routeLabel: "LAX", fn: "CZ2537", status: "NORMAL", statusText: "正常" },
            { dest: "JFK", routeLabel: "JFK", fn: "CZ2545", status: "NORMAL", statusText: "正常" },
            { dest: "HAN", routeLabel: "HAN", fn: "CZ2591", status: "NEW", statusText: "新增", etd: "23:00" }
          ],
          "2026-12-16": [
            { dest: "AMS", via: "CKG", routeLabel: "CKG-AMS", fn: "CZ2697", status: "NORMAL", statusText: "正常", etd: "23:45" },
            { dest: "FRA", routeLabel: "FRA", fn: "CZ467", status: "NORMAL", statusText: "正常" },
            { dest: "STN", routeLabel: "STN", fn: "CZ2529", status: "NORMAL", statusText: "正常" },
            { dest: "LAX", routeLabel: "LAX", fn: "CZ2539", status: "NORMAL", statusText: "正常" },
            { dest: "JFK", routeLabel: "JFK", fn: "CZ2543", status: "NORMAL", statusText: "正常" }
          ],
          "2026-12-17": [
            { dest: "STN", routeLabel: "STN", fn: "CZ2531", status: "NORMAL", statusText: "正常" },
            { dest: "LAX", routeLabel: "LAX", fn: "CZ2537", status: "EXTRA", statusText: "加班机" },
            { dest: "JFK", routeLabel: "JFK", fn: "CZ2545", status: "EXTRA", statusText: "加班机" },
            { dest: "BUD", routeLabel: "BUD", fn: "CZ2557", status: "EXTRA_NEW", statusText: "新增加班" },
            { dest: "HAN", routeLabel: "HAN", fn: "CZ2591", status: "NEW", statusText: "新增", etd: "23:00" }
          ],
          "2026-12-18": [
            { dest: "AMS", routeLabel: "AMS", fn: "CZ2693", status: "NORMAL", statusText: "正常", etd: "02:25" },
            { dest: "AMS", via: "CKG", routeLabel: "CKG-AMS", fn: "CZ2689", status: "NORMAL", statusText: "正常", etd: "23:45" },
            { dest: "STN", routeLabel: "STN", fn: "CZ2529", status: "CANCELLED", statusText: "取消" },
            { dest: "LAX", routeLabel: "LAX", fn: "CZ2535", status: "NORMAL", statusText: "正常" },
            { dest: "JFK", routeLabel: "JFK", fn: "CZ2543", status: "NORMAL", statusText: "正常" }
          ],
          "2026-12-19": [
            { dest: "STN", routeLabel: "STN", fn: "CZ2531", status: "NORMAL", statusText: "正常" },
            { dest: "LAX", routeLabel: "LAX", fn: "CZ2539", status: "EXTRA", statusText: "加班机" },
            { dest: "JFK", routeLabel: "JFK", fn: "CZ2545", status: "NORMAL", statusText: "正常" }
          ],
          "2026-12-20": [
            { dest: "AMS", routeLabel: "AMS", fn: "CZ2691", status: "NORMAL", statusText: "正常" },
            { dest: "FRA", routeLabel: "FRA", fn: "CZ467", status: "NORMAL", statusText: "正常" },
            { dest: "STN", routeLabel: "STN", fn: "CZ2533", status: "NORMAL", statusText: "正常" },
            { dest: "LAX", routeLabel: "LAX", fn: "CZ2537", status: "NORMAL", statusText: "正常" },
            { dest: "JFK", routeLabel: "JFK", fn: "CZ2567", status: "NORMAL", statusText: "正常" },
            { dest: "HAN", routeLabel: "HAN", fn: "CZ2591", status: "NEW", statusText: "新增", etd: "23:00" }
          ],
          "2026-12-21": [
            { dest: "AMS", routeLabel: "AMS", fn: "CZ2693", status: "NORMAL", statusText: "正常" },
            { dest: "STN", routeLabel: "STN", fn: "CZ2529", status: "NORMAL", statusText: "正常" },
            { dest: "LAX", routeLabel: "LAX", fn: "CZ2535", status: "CANCELLED", statusText: "取消" },
            { dest: "JFK", routeLabel: "JFK", fn: "CZ2543", status: "NORMAL", statusText: "正常" }
          ],
          "2026-12-22": [
            { dest: "AMS", routeLabel: "AMS", fn: "CZ2691", status: "NORMAL", statusText: "正常", etd: "02:30" },
            { dest: "AMS", via: "CKG", routeLabel: "CKG-AMS", fn: "CZ2695", status: "NORMAL", statusText: "正常", etd: "23:45" },
            { dest: "STN", routeLabel: "STN", fn: "CZ2531", status: "NORMAL", statusText: "正常" },
            { dest: "LAX", routeLabel: "LAX", fn: "CZ2537", status: "NORMAL", statusText: "正常" },
            { dest: "JFK", routeLabel: "JFK", fn: "CZ2545", status: "CANCELLED", statusText: "取消" },
            { dest: "HAN", routeLabel: "HAN", fn: "CZ2591", status: "NEW", statusText: "新增", etd: "23:00" }
          ],
          "2026-12-23": [
            { dest: "AMS", via: "CKG", routeLabel: "CKG-AMS", fn: "CZ2697", status: "NORMAL", statusText: "正常", etd: "23:45" },
            { dest: "FRA", routeLabel: "FRA", fn: "CZ467", status: "NORMAL", statusText: "正常" },
            { dest: "STN", routeLabel: "STN", fn: "CZ2529", status: "NORMAL", statusText: "正常" },
            { dest: "LAX", routeLabel: "LAX", fn: "CZ2539", status: "CANCELLED", statusText: "取消" },
            { dest: "JFK", routeLabel: "JFK", fn: "CZ2543", status: "NORMAL", statusText: "正常" }
          ],
          "2026-12-24": [
            { dest: "STN", routeLabel: "STN", fn: "CZ2531", status: "NORMAL", statusText: "正常" },
            { dest: "LAX", routeLabel: "LAX", fn: "CZ2537", status: "NORMAL", statusText: "正常", note: "基重待定（另行通知）" },
            { dest: "JFK", routeLabel: "JFK", fn: "CZ2545", status: "NORMAL", statusText: "正常", note: "基重待定（另行通知）" },
            { dest: "HAN", routeLabel: "HAN", fn: "CZ2591", status: "NEW", statusText: "新增", etd: "23:00" }
          ],
          "2026-12-25": [
            { dest: "AMS", routeLabel: "AMS", fn: "CZ2693", status: "NORMAL", statusText: "正常", etd: "02:25" },
            { dest: "AMS", via: "CKG", routeLabel: "CKG-AMS", fn: "CZ2689", status: "NORMAL", statusText: "正常", etd: "23:45" },
            { dest: "STN", routeLabel: "STN", fn: "CZ2529", status: "CANCELLED", statusText: "取消" },
            { dest: "LAX", routeLabel: "LAX", fn: "CZ2535", status: "NORMAL", statusText: "正常" },
            { dest: "JFK", routeLabel: "JFK", fn: "CZ2543", status: "NORMAL", statusText: "正常" }
          ],
          "2026-12-26": [
            { dest: "STN", routeLabel: "STN", fn: "CZ2531", status: "NORMAL", statusText: "正常" },
            { dest: "LAX", routeLabel: "LAX", fn: "CZ2539", status: "NORMAL", statusText: "正常", note: "基重待定（另行通知）" },
            { dest: "JFK", routeLabel: "JFK", fn: "CZ2545", status: "NORMAL", statusText: "正常" }
          ],
          "2026-12-27": [
            { dest: "AMS", routeLabel: "AMS", fn: "CZ2691", status: "NORMAL", statusText: "正常" },
            { dest: "FRA", routeLabel: "FRA", fn: "CZ467", status: "NORMAL", statusText: "正常" },
            { dest: "STN", routeLabel: "STN", fn: "CZ2533", status: "NORMAL", statusText: "正常" },
            { dest: "LAX", routeLabel: "LAX", fn: "CZ2537", status: "NORMAL", statusText: "正常" },
            { dest: "JFK", routeLabel: "JFK", fn: "CZ2567", status: "NORMAL", statusText: "正常" },
            { dest: "HAN", routeLabel: "HAN", fn: "CZ2591", status: "NEW", statusText: "新增", etd: "23:00" }
          ],
          "2026-12-28": [
            { dest: "AMS", routeLabel: "AMS", fn: "CZ2693", status: "NORMAL", statusText: "正常" },
            { dest: "STN", routeLabel: "STN", fn: "CZ2529", status: "NORMAL", statusText: "正常" },
            { dest: "LAX", routeLabel: "LAX", fn: "CZ2535", status: "NORMAL", statusText: "正常" },
            { dest: "JFK", routeLabel: "JFK", fn: "CZ2543", status: "NORMAL", statusText: "正常" }
          ],
          "2026-12-29": [
            { dest: "AMS", routeLabel: "AMS", fn: "CZ2691", status: "NORMAL", statusText: "正常", etd: "02:30" },
            { dest: "AMS", via: "CKG", routeLabel: "CKG-AMS", fn: "CZ2695", status: "NORMAL", statusText: "正常", etd: "23:45" },
            { dest: "STN", routeLabel: "STN", fn: "CZ2531", status: "NORMAL", statusText: "正常" },
            { dest: "LAX", routeLabel: "LAX", fn: "CZ2537", status: "NORMAL", statusText: "正常" },
            { dest: "JFK", routeLabel: "JFK", fn: "CZ2545", status: "NORMAL", statusText: "正常" },
            { dest: "HAN", routeLabel: "HAN", fn: "CZ2591", status: "NEW", statusText: "新增", etd: "23:00" }
          ],
          "2026-12-30": [
            { dest: "AMS", via: "CKG", routeLabel: "CKG-AMS", fn: "CZ2697", status: "NORMAL", statusText: "正常", etd: "23:45" },
            { dest: "FRA", routeLabel: "FRA", fn: "CZ467", status: "NORMAL", statusText: "正常" },
            { dest: "STN", routeLabel: "STN", fn: "CZ2529", status: "CANCELLED", statusText: "取消" },
            { dest: "LAX", routeLabel: "LAX", fn: "CZ2539", status: "NORMAL", statusText: "正常" },
            { dest: "JFK", routeLabel: "JFK", fn: "CZ2543", status: "CANCELLED", statusText: "取消" }
          ],
          "2026-12-31": [
            { dest: "STN", routeLabel: "STN", fn: "CZ2531", status: "NORMAL", statusText: "正常" },
            { dest: "LAX", routeLabel: "LAX", fn: "CZ2537", status: "CANCELLED", statusText: "取消" },
            { dest: "JFK", routeLabel: "JFK", fn: "CZ2545", status: "CANCELLED", statusText: "取消" },
            { dest: "HAN", routeLabel: "HAN", fn: "CZ2591", status: "NEW", statusText: "新增", etd: "23:00" }
          ]
        }
      }
    ]
  };

  root.CZ_MONTHLY_PLAN = CZ_MONTHLY_PLAN;
  if (typeof module !== "undefined" && module.exports) {
    module.exports = CZ_MONTHLY_PLAN;
  }
})(typeof window !== "undefined" ? window : globalThis);
