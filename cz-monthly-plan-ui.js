/* ==========================================================================
 * CZ 南航物流（784）专馆 —— 货机月度动态计划表交互组件
 * 挂载目标：carriers/cz.html 内的 <section id="monthly-plan">
 * 数据源：window.CZ_MONTHLY_PLAN (../cz-monthly-plan.js)
 * 支持深链：
 *   - carriers/cz.html#monthly-plan
 *   - carriers/cz.html#cal=SZX:2027-01:ORD
 *   - carriers/cz.html#cal=CAN:2026-12:AMS
 *   - carriers/cz.html#cal=CAN:2026-12:ALL:changes
 * ========================================================================== */
(function () {
  "use strict";

  var PLAN = window.CZ_MONTHLY_PLAN;
  var mount = document.getElementById("monthly-plan");
  if (!PLAN || !mount) return;

  var WEEKDAY_FULL = ["星期日", "星期一", "星期二", "星期三", "星期四", "星期五", "星期六"];
  var WEEKDAY_SHORT = ["周日", "周一", "周二", "周三", "周四", "周五", "周六"];

  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }

  function getTodayBjt() {
    try {
      var parts = new Intl.DateTimeFormat("en-CA", {
        timeZone: "Asia/Shanghai",
        year: "numeric",
        month: "2-digit",
        day: "2-digit"
      }).formatToParts(new Date());
      var y = "", m = "", d = "";
      parts.forEach(function (p) {
        if (p.type === "year") y = p.value;
        if (p.type === "month") m = p.value;
        if (p.type === "day") d = p.value;
      });
      if (y && m && d) return y + "-" + m + "-" + d;
    } catch (_) {}
    var now = new Date();
    var mm = String(now.getMonth() + 1).padStart(2, "0");
    var dd = String(now.getDate()).padStart(2, "0");
    return now.getFullYear() + "-" + mm + "-" + dd;
  }

  var TODAY_BJT = getTodayBjt();

  function injectStyles() {
    if (document.getElementById("czm-styles")) return;
    var st = document.createElement("style");
    st.id = "czm-styles";
    st.textContent = [
      "#monthly-plan { margin-top: 22px; scroll-margin-top: 12px; }",
      ".czm-head-right { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }",
      ".czm-sync-pill {",
      "  display: inline-flex; align-items: center; gap: 6px; padding: 4px 10px;",
      "  border-radius: 999px; background: #ECFDF5; border: 1px solid #6EE7B7;",
      "  color: #065F46; font-size: 13px; font-weight: 700; white-space: nowrap;",
      "}",
      ".czm-sync-dot { width: 7px; height: 7px; border-radius: 50%; background: #10B981; flex-shrink: 0; }",
      ".czm-share-btn {",
      "  display: inline-flex; align-items: center; gap: 5px; padding: 4px 10px;",
      "  border-radius: 6px; border: 1px solid #CBD5E1; background: #FFFFFF;",
      "  color: #1E3A5F; font-size: 13px; font-weight: 600; white-space: nowrap;",
      "}",
      ".czm-share-btn:hover { background: #F1F5F9; border-color: #94A3B8; }",
      ".czm-panel { background: #FFFFFF; border: 1px solid var(--line, #D6DCE5); border-radius: 10px; overflow: hidden; box-shadow: 0 2px 10px rgba(19,40,61,0.04); }",
      ".czm-bar {",
      "  display: flex; align-items: center; justify-content: space-between; gap: 10px 14px;",
      "  flex-wrap: wrap; padding: 12px 14px; border-bottom: 1px solid #E2E8F0; background: #F8FAFC;",
      "}",
      ".czm-bar-sub { background: #FFFFFF; padding: 10px 14px; }",
      ".czm-scroll-row {",
      "  display: flex; align-items: center; gap: 7px; flex-wrap: wrap;",
      "}",
      ".czm-gw-btn {",
      "  flex: 0 0 auto; display: inline-flex; align-items: center; gap: 7px; padding: 7px 12px;",
      "  border-radius: 7px; border: 1px solid #CBD5E1; background: #FFFFFF;",
      "  color: #1E293B; font-size: 13.5px; font-weight: 700; white-space: nowrap; transition: all .14s ease;",
      "}",
      ".czm-gw-btn > span { flex: 0 0 auto; }",
      ".czm-gw-btn:hover { border-color: #0284C7; color: #0369A1; }",
      ".czm-gw-btn[aria-selected='true'] {",
      "  background: #0F2942; border-color: #0F2942; color: #FFFFFF; box-shadow: 0 1px 4px rgba(15,41,66,0.18);",
      "}",
      ".czm-gw-ver {",
      "  flex: 0 0 auto; display: inline-block; padding: 1px 6px; border-radius: 4px;",
      "  font-size: 11.5px; font-weight: 600; background: #E2E8F0; color: #334155;",
      "}",
      ".czm-gw-btn[aria-selected='true'] .czm-gw-ver {",
      "  background: rgba(56, 189, 248, 0.22); color: #BAE6FD;",
      "}",
      ".czm-controls-right { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; }",
      ".czm-seg { flex: 0 0 auto; display: inline-flex; border: 1px solid #CBD5E1; border-radius: 6px; overflow: hidden; background: #FFFFFF; }",
      ".czm-seg button {",
      "  flex: 0 0 auto; border: 0; border-right: 1px solid #E2E8F0; background: transparent; color: #475569;",
      "  padding: 5px 9px; font-size: 12.5px; font-weight: 600; white-space: nowrap;",
      "}",
      ".czm-seg button:last-child { border-right: 0; }",
      ".czm-seg button[aria-pressed='true'] { background: #1353C6; color: #FFFFFF; }",
      ".czm-dest-chip {",
      "  flex: 0 0 auto; display: inline-flex; align-items: center; gap: 5px; padding: 4px 10px;",
      "  border-radius: 999px; border: 1px solid #CBD5E1; background: #FFFFFF;",
      "  color: #334155; font-size: 12.5px; font-weight: 700; white-space: nowrap;",
      "}",
      ".czm-dest-chip > span, .czm-dest-chip > em { flex: 0 0 auto; }",
      ".czm-dest-chip em { font-style: normal; font-weight: 600; color: #64748B; font-size: 11.5px; }",
      ".czm-dest-chip:hover { border-color: #1353C6; color: #1353C6; }",
      ".czm-dest-chip[aria-pressed='true'] { background: #1353C6; border-color: #1353C6; color: #FFFFFF; }",
      ".czm-dest-chip[aria-pressed='true'] em { color: #DBEAFE; }",
      ".czm-title-banner {",
      "  display: flex; align-items: center; justify-content: space-between; gap: 10px 16px; flex-wrap: wrap;",
      "  padding: 11px 16px; border-bottom: 1px solid #E2E8F0; background: linear-gradient(90deg, #F8FAFC 0%, #F0F7FF 100%);",
      "}",
      ".czm-title-main h3 { font-size: 17.5px; color: #0F1C2E; letter-spacing: -0.01em; }",
      ".czm-title-main p { font-size: 13px; color: #475569; margin-top: 3px; }",
      ".czm-kpis { display: flex; align-items: center; gap: 7px; flex-wrap: wrap; }",
      ".czm-kpi {",
      "  flex: 0 0 auto; display: inline-flex; align-items: center; gap: 5px; padding: 4px 10px;",
      "  border-radius: 6px; font-size: 12.5px; font-weight: 700; white-space: nowrap; border: 1px solid transparent;",
      "}",
      ".czm-kpi.is-exec { background: #F1F5F9; border-color: #CBD5E1; color: #0F172A; }",
      ".czm-kpi.is-normal { background: #FFFFFF; border-color: #CBD5E1; color: #334155; }",
      ".czm-kpi.is-extra { background: #EFF6FF; border-color: #93C5FD; color: #1D4ED8; }",
      ".czm-kpi.is-cancel { background: #FEF2F2; border-color: #FCA5A5; color: #B91C1C; }",
      ".czm-kpi.is-note { background: #FFFBEB; border-color: #FCD34D; color: #92400E; }",
      ".czm-copy-fallback { padding: 8px 16px; background: #FFFBEB; border-bottom: 1px solid #FDE68A; display: flex; align-items: center; gap: 8px; }",
      ".czm-copy-fallback input { flex: 1; padding: 5px 8px; border: 1px solid #CBD5E1; border-radius: 4px; font-size: 12.5px; }",

      /* 7 列月历网格（桌面宽屏 1:1 还原通知日历视图） */
      ".czm-grid-wrap { overflow-x: auto; -webkit-overflow-scrolling: touch; }",
      ".czm-cal-grid {",
      "  display: grid; grid-template-columns: repeat(7, minmax(156px, 1fr));",
      "  border-bottom: 1px solid #E2E8F0; background: #CBD5E1; gap: 1px;",
      "}",
      ".czm-cal-dow {",
      "  background: #1E3A5F; color: #F8FAFC; font-size: 13px; font-weight: 700;",
      "  text-align: center; padding: 8px 6px; letter-spacing: 0.03em;",
      "}",
      ".czm-cal-dow.is-wknd { background: #264A75; }",
      ".czm-cell {",
      "  background: #FFFFFF; min-height: 112px; display: flex; flex-direction: column;",
      "}",
      ".czm-cell.is-pad { background: #F8FAFC; min-height: 76px; }",
      ".czm-cell.is-empty-day { background: #FAFBFD; }",
      ".czm-cell.is-today { box-shadow: inset 0 0 0 2px #0284C7; }",
      ".czm-cell-head {",
      "  display: flex; align-items: center; justify-content: space-between; gap: 4px;",
      "  padding: 5px 8px; background: #E6EFF8; border-bottom: 1px solid #D5E2EE;",
      "  font-size: 12.5px; font-weight: 700; color: #0F2942;",
      "}",
      ".czm-cell.is-empty-day .czm-cell-head { background: #F1F5F9; color: #64748B; border-bottom-color: #E2E8F0; }",
      ".czm-cell.is-today .czm-cell-head { background: #0284C7; color: #FFFFFF; }",
      ".czm-today-tag {",
      "  padding: 0 5px; border-radius: 3px; background: #FFFFFF; color: #0369A1;",
      "  font-size: 11px; font-weight: 800; line-height: 1.4;",
      "}",
      ".czm-cell-body { padding: 4.5px; display: flex; flex-direction: column; gap: 4px; flex: 1; }",
      ".czm-no-flt {",
      "  margin: auto 0; text-align: center; font-size: 12px; color: #94A3B8; padding: 14px 4px;",
      "}",
      ".czm-flt {",
      "  position: relative; padding: 3px 4px 3px 6.5px; border-radius: 5px;",
      "  border: 1px solid #E2E8F0; background: #F8FAFC; font-size: 11px; line-height: 1.35;",
      "}",
      ".czm-flt::before {",
      "  content: ''; position: absolute; left: 0; top: 4px; bottom: 4px; width: 3px; border-radius: 0 2px 2px 0; background: #64748B;",
      "}",
      ".czm-flt-main { display: flex; align-items: center; justify-content: space-between; gap: 2px; flex-wrap: wrap; }",
      ".czm-flt-left { flex: 0 0 auto; display: inline-flex; align-items: baseline; gap: 2.5px; flex-wrap: nowrap; }",
      ".czm-route { flex: 0 0 auto; font-weight: 800; color: #0F172A; font-size: 11px; white-space: nowrap; letter-spacing: -0.03em; }",
      ".czm-fn { flex: 0 0 auto; font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-weight: 700; color: #334155; font-size: 10.5px; white-space: nowrap; letter-spacing: -0.03em; }",
      ".czm-etd { flex: 0 0 auto; font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 10px; color: #0369A1; font-weight: 600; white-space: nowrap; letter-spacing: -0.03em; }",
      ".czm-st {",
      "  flex: 0 0 auto; display: inline-block; padding: 0 3px; border-radius: 3px; font-size: 10px; font-weight: 700; white-space: nowrap;",
      "}",
      ".czm-flt.st-NORMAL .czm-st { background: #E2E8F0; color: #334155; }",
      ".czm-flt.st-CANCELLED { background: #FEF2F2; border-color: #FECACA; }",
      ".czm-flt.st-CANCELLED::before { background: #DC2626; }",
      ".czm-flt.st-CANCELLED .czm-route, .czm-flt.st-CANCELLED .czm-fn {",
      "  color: #B91C1C; text-decoration: line-through; text-decoration-thickness: 1.6px;",
      "}",
      ".czm-flt.st-CANCELLED .czm-st { background: #DC2626; color: #FFFFFF; }",
      ".czm-flt.st-NEW, .czm-flt.st-EXTRA, .czm-flt.st-EXTRA_NEW { background: #EFF6FF; border-color: #BFDBFE; }",
      ".czm-flt.st-NEW::before, .czm-flt.st-EXTRA::before, .czm-flt.st-EXTRA_NEW::before { background: #1D4ED8; }",
      ".czm-flt.st-NEW .czm-route, .czm-flt.st-EXTRA .czm-route, .czm-flt.st-EXTRA_NEW .czm-route { color: #1E3A8A; }",
      ".czm-flt.st-NEW .czm-st { background: #DBEAFE; color: #1D4ED8; }",
      ".czm-flt.st-EXTRA .czm-st, .czm-flt.st-EXTRA_NEW .czm-st { background: #1D4ED8; color: #FFFFFF; }",
      ".czm-flt.st-MODIFIED { background: #FFFBEB; border-color: #FDE68A; }",
      ".czm-flt.st-MODIFIED::before { background: #D97706; }",
      ".czm-flt.st-MODIFIED .czm-route { color: #92400E; }",
      ".czm-flt.st-MODIFIED .czm-st { background: #FEF3C7; color: #92400E; border: 1px solid #FCD34D; }",
      ".czm-note {",
      "  margin-top: 3px; font-size: 11.5px; color: #92400E; background: #FFFBEB;",
      "  border: 1px solid #FDE68A; border-radius: 3px; padding: 1px 5px; overflow-wrap: anywhere;",
      "}",

      /* 按日清单视图（手机端默认 + 桌面可切） */
      ".czm-agenda { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; padding: 14px; background: #F8FAFC; }",
      ".czm-day-card {",
      "  position: relative; background: #FFFFFF; border: 1px solid #CBD5E1; border-radius: 8px;",
      "  padding: 10px 12px 10px 15px; display: flex; flex-direction: column; gap: 6px;",
      "}",
      ".czm-day-card::before {",
      "  content: ''; position: absolute; left: 0; top: 10px; bottom: 10px; width: 4px;",
      "  border-radius: 0 3px 3px 0; background: #0284C7;",
      "}",
      ".czm-day-card.has-cancel::before { background: #DC2626; }",
      ".czm-day-card.has-extra::before { background: #1D4ED8; }",
      ".czm-day-card.is-today { border-color: #0284C7; box-shadow: 0 0 0 1px #0284C7; }",
      ".czm-day-head { display: flex; align-items: center; justify-content: space-between; gap: 8px; border-bottom: 1px solid #F1F5F9; padding-bottom: 5px; }",
      ".czm-day-title { font-size: 14px; font-weight: 800; color: #0F172A; display: inline-flex; align-items: center; gap: 6px; }",
      ".czm-day-dow { font-size: 12.5px; font-weight: 600; color: #475569; }",
      ".czm-day-count { font-size: 12px; color: #64748B; white-space: nowrap; }",
      ".czm-day-list { display: flex; flex-direction: column; gap: 5px; }",
      ".czm-empty-filter { padding: 28px 16px; text-align: center; color: #475569; font-size: 14px; background: #FFFFFF; }",

      /* PVG 待接入占位卡 */
      ".czm-placeholder {",
      "  padding: 24px 20px; background: #FFFFFF; display: flex; flex-direction: column; gap: 10px;",
      "}",
      ".czm-placeholder h3 { font-size: 17px; color: #0F1C2E; }",
      ".czm-placeholder p { font-size: 14px; color: #475569; max-width: 780px; line-height: 1.6; }",
      ".czm-placeholder-actions { display: flex; gap: 10px; flex-wrap: wrap; margin-top: 4px; }",
      ".czm-ph-btn {",
      "  display: inline-flex; align-items: center; gap: 5px; padding: 7px 14px; border-radius: 6px;",
      "  font-size: 13.5px; font-weight: 700; border: 1px solid #1353C6; background: #1353C6; color: #FFFFFF;",
      "}",
      ".czm-ph-btn.is-sec { background: #FFFFFF; color: #1353C6; }",

      /* 底部图例与口径说明 */
      ".czm-foot {",
      "  padding: 11px 16px; background: #F8FAFC; border-top: 1px solid #E2E8F0;",
      "  display: flex; flex-direction: column; gap: 6px; font-size: 12.5px; color: #475569;",
      "}",
      ".czm-legend { display: flex; align-items: center; gap: 12px; flex-wrap: wrap; font-weight: 600; color: #334155; }",
      ".czm-leg-item { display: inline-flex; align-items: center; gap: 5px; white-space: nowrap; }",
      ".czm-leg-swatch { width: 10px; height: 10px; border-radius: 2px; display: inline-block; }",
      ".czm-footnotes { display: flex; flex-direction: column; gap: 2px; color: #64748B; font-size: 12px; }",

      "@media (max-width: 500px) {",
      "  #monthly-plan .head p { display: none; }",
      "  .czm-title-main p { display: none; }",
      "  .czm-title-main h3 { font-size: 15px; line-height: 1.35; }",
      "  .czm-agenda { grid-template-columns: minmax(0, 1fr); padding: 10px; gap: 8px; }",
      "  .czm-bar, .czm-bar-sub, .czm-title-banner { padding: 8px 10px; gap: 7px; }",
      "  .czm-gw-btn { padding: 6px 10px; font-size: 12.5px; gap: 5px; }",
      "  .czm-gw-ver { font-size: 11px; padding: 1px 5px; }",
      "  .czm-seg button { padding: 5px 8px; font-size: 12px; }",
      "  .czm-scroll-row, .czm-kpis {",
      "    width: 100%; flex-wrap: nowrap; overflow-x: auto; max-width: 100%; -webkit-overflow-scrolling: touch;",
      "    scrollbar-width: none; padding-bottom: 2px; padding-right: 12px;",
      "  }",
      "  .czm-scroll-row::-webkit-scrollbar, .czm-kpis::-webkit-scrollbar { display: none; }",
      "  .czm-controls-right { width: 100%; justify-content: space-between; flex-wrap: nowrap; overflow-x: auto; scrollbar-width: none; }",
      "  .czm-controls-right::-webkit-scrollbar { display: none; }",
      "}"
    ].join("\n");
    document.head.appendChild(st);
  }

  var isTouchNarrow = typeof window !== "undefined" &&
    window.innerWidth > 0 &&
    window.innerWidth <= 480 &&
    ((typeof navigator !== "undefined" && navigator.maxTouchPoints > 0) ||
      (window.matchMedia && window.matchMedia("(pointer: coarse)").matches));
  var isMobileInit = Boolean(isTouchNarrow);
  var state = {
    gateway: PLAN.gatewaysOrder[0] || "SZX",
    scheduleId: "SZX-2027-01",
    dest: "ALL",
    onlyChanges: false,
    view: isMobileInit ? "agenda" : "calendar",
    manualCopyUrl: ""
  };

  function findScheduleById(id) {
    for (var i = 0; i < PLAN.schedules.length; i++) {
      if (PLAN.schedules[i].id === id) return PLAN.schedules[i];
    }
    return null;
  }

  function getSchedulesForGateway(gw) {
    return PLAN.schedules.filter(function (s) { return s.gateway === gw; });
  }

  function setGateway(gw, preferredMonth) {
    if (!PLAN.gateways[gw]) return;
    state.gateway = gw;
    var list = getSchedulesForGateway(gw);
    if (!list.length) {
      state.scheduleId = null;
      state.dest = "ALL";
      return;
    }
    var picked = null;
    if (preferredMonth) {
      for (var i = 0; i < list.length; i++) {
        if (list[i].month === preferredMonth || list[i].id === preferredMonth) {
          picked = list[i];
          break;
        }
      }
    }
    if (!picked) {
      var defId = PLAN.gateways[gw].activeDefaultSchedule;
      picked = (defId && findScheduleById(defId)) || list[0];
    }
    state.scheduleId = picked.id;
    if (state.dest !== "ALL" && picked.destOrder.indexOf(state.dest) === -1) {
      state.dest = "ALL";
    }
  }

  // 初始化默认档位
  setGateway(state.gateway);

  function isChangeFlight(flt) {
    return flt.status !== "NORMAL" || Boolean(flt.note);
  }

  function matchFlightFilter(flt) {
    if (state.dest !== "ALL" && flt.dest !== state.dest && flt.via !== state.dest) {
      return false;
    }
    if (state.onlyChanges && !isChangeFlight(flt)) {
      return false;
    }
    return true;
  }

  function computeScheduleStats(sch) {
    var stats = {
      execTotal: 0,
      normal: 0,
      extraOrNew: 0,
      cancelled: 0,
      notedOrModified: 0,
      destCounts: {}
    };
    if (!sch) return stats;
    sch.destOrder.forEach(function (d) { stats.destCounts[d] = 0; });

    Object.keys(sch.days).sort().forEach(function (dateKey) {
      var arr = sch.days[dateKey] || [];
      arr.forEach(function (f) {
        stats.destCounts[f.dest] = (stats.destCounts[f.dest] || 0) + 1;
        if (state.dest !== "ALL" && f.dest !== state.dest && f.via !== state.dest) return;
        if (f.status === "CANCELLED") {
          stats.cancelled++;
        } else {
          stats.execTotal++;
          if (f.status === "NORMAL") stats.normal++;
          if (f.status === "NEW" || f.status === "EXTRA" || f.status === "EXTRA_NEW") stats.extraOrNew++;
          if (f.status === "MODIFIED" || f.note) stats.notedOrModified++;
        }
      });
    });
    return stats;
  }

  function buildShareUrl() {
    var base = window.location.href.split("#")[0];
    if (!state.scheduleId) return base + "#cal=" + state.gateway;
    var sch = findScheduleById(state.scheduleId);
    var parts = [state.gateway, sch ? sch.month : "", state.dest || "ALL"];
    if (state.onlyChanges) parts.push("changes");
    return base + "#cal=" + parts.join(":");
  }

  function parseHashAndApply() {
    var h = String(window.location.hash || "");
    if (!h) return false;
    if (h === "#monthly-plan") return true;
    if (h.indexOf("#cal=") !== 0) return false;
    var raw = decodeURIComponent(h.slice(5));
    var parts = raw.split(":");
    var gw = (parts[0] || "").toUpperCase();
    var mo = parts[1] || "";
    var dest = (parts[2] || "ALL").toUpperCase();
    var flag = (parts[3] || "").toLowerCase();
    if (PLAN.gateways[gw]) {
      setGateway(gw, mo);
      var sch = state.scheduleId ? findScheduleById(state.scheduleId) : null;
      if (dest && dest !== "ALL" && sch && (sch.destOrder.indexOf(dest) !== -1 || dest === "CKG")) {
        state.dest = dest === "CKG" ? "AMS" : dest;
      } else {
        state.dest = "ALL";
      }
      state.onlyChanges = flag === "changes";
      return true;
    }
    return false;
  }

  function renderFlightItemHtml(f) {
    var stClass = "st-" + esc(f.status || "NORMAL");
    var badgeTxt = f.statusText || "正常";
    if (f.status === "EXTRA_NEW") badgeTxt = "新增加班";
    return (
      '<div class="czm-flt ' + stClass + '">' +
        '<div class="czm-flt-main">' +
          '<span class="czm-flt-left">' +
            '<span class="czm-route">' + esc(f.routeLabel || f.dest) + '</span>' +
            '<span class="czm-fn">' + esc(f.fn) + '</span>' +
            (f.etd ? '<span class="czm-etd">' + esc(f.etd) + '</span>' : '') +
          '</span>' +
          '<span class="czm-st">' + esc(badgeTxt) + '</span>' +
        '</div>' +
        (f.note ? '<div class="czm-note">' + esc(f.note) + '</div>' : '') +
      '</div>'
    );
  }

  function renderCalendarGridHtml(sch) {
    var year = sch.year;
    var monthIdx = sch.monthNum - 1;
    var firstDow = new Date(year, monthIdx, 1).getDay(); // 0=周日 .. 6=周六
    var daysInMonth = new Date(year, monthIdx + 1, 0).getDate();

    var cells = [];
    for (var d = 0; d < 7; d++) {
      var isWknd = d === 0 || d === 6;
      cells.push('<div class="czm-cal-dow' + (isWknd ? ' is-wknd' : '') + '">' + WEEKDAY_FULL[d] + '</div>');
    }
    for (var p = 0; p < firstDow; p++) {
      cells.push('<div class="czm-cell is-pad" aria-hidden="true"></div>');
    }

    var anyVisible = false;
    for (var day = 1; day <= daysInMonth; day++) {
      var mm = String(sch.monthNum).padStart(2, "0");
      var dd = String(day).padStart(2, "0");
      var dateKey = year + "-" + mm + "-" + dd;
      var rawList = sch.days[dateKey] || [];
      var filtered = rawList.filter(matchFlightFilter);
      if (filtered.length > 0) anyVisible = true;
      var isToday = dateKey === TODAY_BJT;
      var isEmpty = filtered.length === 0;
      var dayLabel = sch.monthNum + "月" + day + "日";

      var bodyInner = "";
      if (filtered.length > 0) {
        bodyInner = filtered.map(renderFlightItemHtml).join("");
      } else if (rawList.length === 0 && !state.onlyChanges && state.dest === "ALL") {
        bodyInner = '<div class="czm-no-flt">无计划货机</div>';
      } else {
        bodyInner = '<div class="czm-no-flt">—</div>';
      }

      cells.push(
        '<div class="czm-cell' + (isEmpty ? ' is-empty-day' : '') + (isToday ? ' is-today' : '') + '" data-date="' + dateKey + '">' +
          '<div class="czm-cell-head">' +
            '<span>' + dayLabel + '</span>' +
            (isToday ? '<span class="czm-today-tag">今日</span>' : '') +
          '</div>' +
          '<div class="czm-cell-body">' + bodyInner + '</div>' +
        '</div>'
      );
    }

    var totalSlots = firstDow + daysInMonth;
    var trail = (7 - (totalSlots % 7)) % 7;
    for (var t = 0; t < trail; t++) {
      cells.push('<div class="czm-cell is-pad" aria-hidden="true"></div>');
    }

    if (!anyVisible) {
      return '<div class="czm-empty-filter">当前筛选条件下当月无匹配航班记录，请切换为「全部班次」或选择其他航点。</div>';
    }
    return '<div class="czm-grid-wrap"><div class="czm-cal-grid">' + cells.join("") + '</div></div>';
  }

  function renderAgendaListHtml(sch) {
    var year = sch.year;
    var monthIdx = sch.monthNum - 1;
    var daysInMonth = new Date(year, monthIdx + 1, 0).getDate();
    var cards = [];

    for (var day = 1; day <= daysInMonth; day++) {
      var mm = String(sch.monthNum).padStart(2, "0");
      var dd = String(day).padStart(2, "0");
      var dateKey = year + "-" + mm + "-" + dd;
      var rawList = sch.days[dateKey] || [];
      var filtered = rawList.filter(matchFlightFilter);
      if (!filtered.length) continue;

      var dow = new Date(year, monthIdx, day).getDay();
      var isToday = dateKey === TODAY_BJT;
      var hasCancel = filtered.some(function (f) { return f.status === "CANCELLED"; });
      var hasExtra = filtered.some(function (f) { return f.status === "EXTRA" || f.status === "NEW" || f.status === "EXTRA_NEW"; });

      var execCnt = filtered.filter(function (f) { return f.status !== "CANCELLED"; }).length;
      var canCnt = filtered.length - execCnt;
      var countParts = [];
      if (execCnt > 0) countParts.push("执行 " + execCnt);
      if (canCnt > 0) countParts.push("取消 " + canCnt);

      cards.push(
        '<article class="czm-day-card' + (hasCancel ? ' has-cancel' : (hasExtra ? ' has-extra' : '')) + (isToday ? ' is-today' : '') + '" data-date="' + dateKey + '">' +
          '<div class="czm-day-head">' +
            '<span class="czm-day-title">' +
              sch.monthNum + '月' + day + '日 <span class="czm-day-dow">' + WEEKDAY_SHORT[dow] + '</span>' +
              (isToday ? '<span class="czm-today-tag" style="background:#0284C7;color:#FFF">今日</span>' : '') +
            '</span>' +
            '<span class="czm-day-count">' + esc(countParts.join(" · ")) + '</span>' +
          '</div>' +
          '<div class="czm-day-list">' + filtered.map(renderFlightItemHtml).join("") + '</div>' +
        '</article>'
      );
    }

    if (!cards.length) {
      return '<div class="czm-empty-filter">当前筛选条件下当月无变动或匹配航班记录，可点击上方「全部班次」查看完整排班。</div>';
    }
    return '<div class="czm-agenda">' + cards.join("") + '</div>';
  }

  function render() {
    var gwMeta = PLAN.gateways[state.gateway];
    var sch = state.scheduleId ? findScheduleById(state.scheduleId) : null;
    var stats = computeScheduleStats(sch);

    var gwTabsHtml = PLAN.gatewaysOrder.map(function (gwCode) {
      var g = PLAN.gateways[gwCode];
      var gSchedules = getSchedulesForGateway(gwCode);
      var defSch = gSchedules[0] || null;
      var verText = defSch ? (defSch.monthLabel + " · " + defSch.versionBadge) : "航季基准";
      var isSel = state.gateway === gwCode;
      return (
        '<button type="button" role="tab" class="czm-gw-btn" data-czm-gw="' + esc(gwCode) + '" aria-selected="' + String(isSel) + '">' +
          '<span>' + esc(g.name) + '</span>' +
          '<span class="czm-gw-ver">' + esc(verText) + '</span>' +
        '</button>'
      );
    }).join("");

    var bodyHtml = "";
    if (!sch && gwMeta && gwMeta.placeholder) {
      var ph = gwMeta.placeholder;
      bodyHtml = (
        '<div class="czm-placeholder">' +
          '<h3>' + esc(ph.title) + '</h3>' +
          '<p>' + esc(ph.summary) + '</p>' +
          '<div class="czm-placeholder-actions">' +
            '<a class="czm-ph-btn" href="' + esc(ph.baselineAnchor) + '">查看下方 W50 航季基准排班 ↓</a>' +
            '<a class="czm-ph-btn is-sec" href="' + esc(ph.routesHref) + '">在航线库总台锁 PVG 货机比对 →</a>' +
          '</div>' +
        '</div>'
      );
    } else if (sch) {
      var gwSchedules = getSchedulesForGateway(state.gateway);
      var monthSwitchHtml = "";
      if (gwSchedules.length > 1) {
        monthSwitchHtml = '<div class="czm-seg" role="group" aria-label="月份切换">' +
          gwSchedules.map(function (ms) {
            return '<button type="button" data-czm-sch="' + esc(ms.id) + '" aria-pressed="' + String(ms.id === sch.id) + '">' + esc(ms.monthLabel) + '</button>';
          }).join("") +
        '</div>';
      }

      var destChipsHtml = [
        '<button type="button" class="czm-dest-chip" data-czm-dest="ALL" aria-pressed="' + String(state.dest === "ALL") + '">全部航点</button>'
      ].concat(sch.destOrder.map(function (d) {
        var cnt = stats.destCounts[d] || 0;
        var subName = sch.destNames && sch.destNames[d] ? sch.destNames[d] : "";
        var label = d === "AMS" && state.gateway === "CAN" ? "AMS (含CKG经停)" : d;
        return (
          '<button type="button" class="czm-dest-chip" data-czm-dest="' + esc(d) + '" aria-pressed="' + String(state.dest === d) + '" title="' + esc(subName) + '">' +
            '<span>' + esc(label) + '</span><em>' + cnt + '</em>' +
          '</button>'
        );
      })).join("");

      var destScopePrefix = state.dest === "ALL" ? "当月合计" : (state.dest + " 航点");
      var kpiHtml = (
        '<div class="czm-kpis" aria-label="当月航班状态统计">' +
          '<span class="czm-kpi is-exec">' + esc(destScopePrefix) + '执行 ' + stats.execTotal + ' 班</span>' +
          '<span class="czm-kpi is-normal">正常正班 ' + stats.normal + ' 班</span>' +
          (stats.extraOrNew > 0 ? '<span class="czm-kpi is-extra">新增 / 加班 ' + stats.extraOrNew + ' 班</span>' : '') +
          '<span class="czm-kpi is-cancel">单日取消 ' + stats.cancelled + ' 班</span>' +
          (stats.notedOrModified > 0 ? '<span class="czm-kpi is-note">调班 / 基重提示 ' + stats.notedOrModified + ' 班</span>' : '') +
        '</div>'
      );

      var mainViewHtml = state.view === "calendar"
        ? renderCalendarGridHtml(sch)
        : renderAgendaListHtml(sch);

      var footnotesHtml = (sch.footnotes || []).map(function (fn, idx) {
        return '<div>' + (idx + 1) + '、' + esc(fn) + '</div>';
      }).join("");

      bodyHtml = (
        '<div class="czm-bar czm-bar-sub">' +
          '<div class="czm-scroll-row" role="group" aria-label="按目的航点筛选">' + destChipsHtml + '</div>' +
          '<div class="czm-controls-right">' +
            monthSwitchHtml +
            '<div class="czm-seg" role="group" aria-label="变动快筛">' +
              '<button type="button" data-czm-chg="all" aria-pressed="' + String(!state.onlyChanges) + '">全部班次</button>' +
              '<button type="button" data-czm-chg="chg" aria-pressed="' + String(state.onlyChanges) + '" title="仅筛选单日取消、新增、加班机、调班或基重提示班次">仅看变动</button>' +
            '</div>' +
            '<div class="czm-seg" role="group" aria-label="视图切换">' +
              '<button type="button" data-czm-view="calendar" aria-pressed="' + String(state.view === "calendar") + '">7列月历</button>' +
              '<button type="button" data-czm-view="agenda" aria-pressed="' + String(state.view === "agenda") + '">按日清单</button>' +
            '</div>' +
          '</div>' +
        '</div>' +
        '<div class="czm-title-banner">' +
          '<div class="czm-title-main">' +
            '<h3>' + esc(sch.title) + ' <small style="font-size:13px;color:#0369A1;font-weight:700">（' + esc(sch.versionBadge) + ' · 全系 ' + esc(sch.aircraft) + '）</small></h3>' +
            '<p>' + esc(sch.regularPattern) + '</p>' +
          '</div>' +
          kpiHtml +
        '</div>' +
        (state.manualCopyUrl
          ? '<div class="czm-copy-fallback"><span>请手动复制当前月历链接：</span><input type="text" readonly value="' + esc(state.manualCopyUrl) + '" id="czmCopyInput"><button type="button" class="czm-share-btn" data-czm-close-copy="1">收起</button></div>'
          : '') +
        mainViewHtml +
        '<div class="czm-foot">' +
          '<div class="czm-legend">' +
            '<span>状态图例：</span>' +
            '<span class="czm-leg-item"><i class="czm-leg-swatch" style="background:#64748B"></i>黑字 · 正常正班</span>' +
            '<span class="czm-leg-item"><i class="czm-leg-swatch" style="background:#DC2626"></i>红字删除线 · 单日取消</span>' +
            '<span class="czm-leg-item"><i class="czm-leg-swatch" style="background:#1D4ED8"></i>蓝标 · 新增 / 加班机</span>' +
            '<span class="czm-leg-item"><i class="czm-leg-swatch" style="background:#D97706"></i>琥珀标 · 调班 / 基重待定</span>' +
          '</div>' +
          '<div class="czm-footnotes">' + footnotesHtml + '</div>' +
        '</div>'
      );
    }

    mount.innerHTML = (
      '<div class="head">' +
        '<div>' +
          '<h2 id="czMonthlyHeading">货机月度动态计划表（不定期滚动通知）</h2>' +
          '<p>与下方 W50 航季基准周频分离展示：还原南航各始发口岸最新月历通知中的逐日正班、临时取消、加班机与基重提示</p>' +
        '</div>' +
        '<div class="czm-head-right">' +
          '<span class="czm-sync-pill"><i class="czm-sync-dot"></i>最新通知同步：' + esc(PLAN.updatedAt) + '</span>' +
          '<button type="button" class="czm-share-btn" id="czmShareBtn">复制当前月历链接</button>' +
        '</div>' +
      '</div>' +
      '<div class="czm-panel">' +
        '<div class="czm-bar">' +
          '<div class="czm-scroll-row" role="tablist" aria-label="始发口岸月历切换">' + gwTabsHtml + '</div>' +
        '</div>' +
        bodyHtml +
      '</div>'
    );
  }

  mount.addEventListener("click", function (e) {
    var gwBtn = e.target.closest("[data-czm-gw]");
    if (gwBtn) {
      state.manualCopyUrl = "";
      setGateway(gwBtn.getAttribute("data-czm-gw"));
      render();
      return;
    }
    var schBtn = e.target.closest("[data-czm-sch]");
    if (schBtn) {
      var sid = schBtn.getAttribute("data-czm-sch");
      if (findScheduleById(sid)) {
        state.scheduleId = sid;
        state.dest = "ALL";
        render();
      }
      return;
    }
    var destBtn = e.target.closest("[data-czm-dest]");
    if (destBtn) {
      var nextDest = destBtn.getAttribute("data-czm-dest");
      state.dest = (state.dest === nextDest && nextDest !== "ALL") ? "ALL" : nextDest;
      render();
      return;
    }
    var chgBtn = e.target.closest("[data-czm-chg]");
    if (chgBtn) {
      state.onlyChanges = chgBtn.getAttribute("data-czm-chg") === "chg";
      render();
      return;
    }
    var viewBtn = e.target.closest("[data-czm-view]");
    if (viewBtn) {
      state.view = viewBtn.getAttribute("data-czm-view");
      render();
      return;
    }
    var closeCopy = e.target.closest("[data-czm-close-copy]");
    if (closeCopy) {
      state.manualCopyUrl = "";
      render();
      return;
    }
    var shareBtn = e.target.closest("#czmShareBtn");
    if (shareBtn) {
      var url = buildShareUrl();
      if (window.history && window.history.replaceState) {
        try { window.history.replaceState(null, "", "#" + url.split("#")[1]); } catch (_) {}
      }
      if (navigator.clipboard && navigator.clipboard.writeText && window.location.protocol !== "file:") {
        navigator.clipboard.writeText(url).then(function () {
          shareBtn.textContent = "已复制月历链接 ✓";
          setTimeout(function () { shareBtn.textContent = "复制当前月历链接"; }, 1800);
        }).catch(function () {
          state.manualCopyUrl = url;
          render();
          var inp = document.getElementById("czmCopyInput");
          if (inp) { inp.focus(); inp.select(); }
        });
      } else {
        state.manualCopyUrl = url;
        render();
        var inp2 = document.getElementById("czmCopyInput");
        if (inp2) { inp2.focus(); inp2.select(); }
      }
    }
  });

  injectStyles();
  var matchedHash = parseHashAndApply();
  render();
  if (matchedHash) {
    setTimeout(function () {
      mount.scrollIntoView({ behavior: "smooth", block: "start" });
    }, 60);
  }

  // 兼容桌面预览沙箱（srcdoc / file WebView）与所有浏览器：拦截页内 #monthly-plan 锚点点击并平滑定位高亮
  function scrollToMonthlyPlan(smooth) {
    var navEl = document.querySelector(".nav");
    var offset = (navEl ? navEl.offsetHeight : 58) + 12;
    var rect = mount.getBoundingClientRect();
    var targetY = Math.max(0, rect.top + (window.pageYOffset || document.documentElement.scrollTop || 0) - offset);
    try {
      window.scrollTo({ top: targetY, behavior: smooth ? "smooth" : "auto" });
    } catch (_) {
      window.scrollTo(0, targetY);
    }
    var panel = mount.querySelector(".czm-panel");
    if (panel) {
      panel.style.transition = "box-shadow 0.25s ease";
      panel.style.boxShadow = "0 0 0 3px rgba(2, 132, 199, 0.42), 0 6px 20px rgba(15, 41, 66, 0.12)";
      setTimeout(function () {
        panel.style.boxShadow = "";
      }, 1200);
    }
  }

  document.querySelectorAll('a[href="#monthly-plan"]').forEach(function (link) {
    if (link.dataset.czmBound) return;
    link.dataset.czmBound = "1";
    link.addEventListener("click", function (e) {
      e.preventDefault();
      scrollToMonthlyPlan(true);
    });
  });

  window.__CZM_REFRESH__ = function () {
    if (window.CZ_MONTHLY_PLAN) {
      PLAN = window.CZ_MONTHLY_PLAN;
      setGateway(state.gateway);
      parseHashAndApply();
      render();
    }
  };

  window.addEventListener("hashchange", function () {
    if (parseHashAndApply()) {
      render();
      mount.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  });
})();
