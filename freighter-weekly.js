/* 货机运力动态（中国大陆出港四走廊 Freighter 周班期基准与增减交互引擎）
 * 依赖：window.WORLD_MAP_GEO（复用全站矢量世界地图）+ window.FREIGHTER_WEEKLY_DATA
 */
(function () {
  "use strict";

  var DATA = window.FREIGHTER_WEEKLY_DATA;
  if (!DATA || !Array.isArray(DATA.weeks) || DATA.weeks.length === 0) return;

  var LON_MIN = -34.0;
  var LON_SPAN = 360.0;
  var LAT_MAX = 80.0;
  var LAT_MIN = -48.0;
  var MAP_W = 3600.0;
  var MAP_H = 1360.0;

  function millerY(lat) {
    var c = Math.max(LAT_MIN, Math.min(LAT_MAX, lat));
    return 1.25 * Math.log(Math.tan(Math.PI / 4.0 + 0.4 * c * Math.PI / 180.0));
  }
  var Y_TOP = millerY(LAT_MAX);
  var Y_BOT = millerY(LAT_MIN);

  function proj(lon, lat) {
    var sLon = lon < LON_MIN ? lon + 360.0 : lon;
    var x = ((sLon - LON_MIN) / LON_SPAN) * MAP_W;
    var y = ((Y_TOP - millerY(lat)) / (Y_TOP - Y_BOT)) * MAP_H;
    return [x, y];
  }

  /* 区域视口定义：所有含中国全景视口均完整保留十段线南界（Y<=1160）不被裁切 */
  var MAP_VIEWS = {
    GLOBAL: [0, 0, 3600, 1360],
    TRANSPAC: [1220, 95, 2060, 880],
    EURASIA: [260, 105, 1680, 880],
    CHINA: [1080, 290, 760, 620]
  };

  var state = {
    weekId: DATA.latestWeekId || DATA.weeks[DATA.weeks.length - 1].week_id,
    cmpMode: "prev", // 'prev' | 'baseline'
    corridor: "ALL", // 'ALL' | 'EUNA' | 'NA' | 'EU' | 'UK' | 'MX'
    deltaFilter: "ALL", // 'ALL' | 'CHANGED' | 'UP' | 'DOWN' | 'STOP' | 'DOOR'
    cat: "ALL",
    door: "ALL",
    day: 0,
    origin: "ALL",
    carrierLock: "",
    query: "",
    sortBy: "CORR_FREQ",
    cutSubTab: "ALL",
    showAllUp: false,
    showAllCut: false,
    mapView: "GLOBAL",
    mapColorMode: "DELTA", // 'DELTA' | 'CORR'
    flowSpeed: 25
  };

  function $(sel) { return document.querySelector(sel); }
  function $$(sel) { return Array.prototype.slice.call(document.querySelectorAll(sel)); }

  function esc(s) {
    return String(s == null ? "" : s)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function fmtNum(n) {
    var v = Math.round(Number(n || 0) * 10) / 10;
    return Number.isInteger(v) ? String(v) : v.toFixed(1);
  }

  function fmtSigned(n) {
    var v = Math.round(Number(n || 0) * 10) / 10;
    if (Math.abs(v) < 0.05) return "0";
    var s = Number.isInteger(v) ? String(v) : v.toFixed(1);
    return v > 0 ? "+" + s : s;
  }

  function getWeekObj(weekId) {
    for (var i = 0; i < DATA.weeks.length; i++) {
      if (DATA.weeks[i].week_id === weekId) return DATA.weeks[i];
    }
    return DATA.weeks[DATA.weeks.length - 1];
  }

  function getBaselineWeekObj() {
    return getWeekObj(DATA.baselineWeekId || "2026-W51");
  }

  /* 根据当前选定的对比锚点（prev vs baseline）动态构建统一追踪航线池 */
  function buildEvaluatedRows() {
    var wk = getWeekObj(state.weekId);
    var baseWk = getBaselineWeekObj();
    var isVsBaseline = state.cmpMode === "baseline" && wk.week_id !== baseWk.week_id;

    if (!isVsBaseline) {
      // 当处于基准周本身且点了 baseline，则对比自身基准差值为 0；否则采用 wk 内置 vs_prev
      var selfBaseline = state.cmpMode === "baseline" && wk.week_id === baseWk.week_id;
      var combined = wk.active_rows.concat(wk.suspended_rows || []);
      return combined.map(function (r) {
        if (selfBaseline) {
          if (r.freq_act <= 0) return null;
          return Object.assign({}, r, {
            eval_base: r.freq_act,
            eval_delta: 0,
            eval_status: r.door_alert ? "EQUIP" : "STEADY"
          });
        }
        return Object.assign({}, r, {
          eval_base: r.freq_base,
          eval_delta: r.delta_prev,
          eval_status: r.status_prev
        });
      }).filter(Boolean);
    }

    // 跨周对比 2026-W51 基准周
    var baseMap = {};
    baseWk.active_rows.forEach(function (br) {
      var key = br.carrier + "|" + br.origin + "|" + (br.via || "") + "|" + br.dest;
      baseMap[key] = br;
    });
    var seen = {};
    var out = [];
    wk.active_rows.forEach(function (cr) {
      var key = cr.carrier + "|" + cr.origin + "|" + (cr.via || "") + "|" + cr.dest;
      seen[key] = true;
      var br = baseMap[key];
      var fb = br ? br.freq_act : 0;
      var d = Math.round((cr.freq_act - fb) * 10) / 10;
      var st = fb <= 0 && cr.freq_act > 0 ? "NEW" : (d >= 0.5 ? "UP" : (d <= -0.5 ? "DOWN" : (cr.door_alert ? "EQUIP" : "STEADY")));
      out.push(Object.assign({}, cr, {
        eval_base: fb,
        eval_delta: d,
        eval_status: st
      }));
    });
    Object.keys(baseMap).forEach(function (key) {
      if (seen[key]) return;
      var br = baseMap[key];
      out.push(Object.assign({}, br, {
        freq_act: 0,
        weekly_payload_t: 0,
        eval_base: br.freq_act,
        eval_delta: -br.freq_act,
        eval_status: "STOP",
        days: [],
        days_str: "W51基准 " + fmtNum(br.freq_act) + "/W → 本周 0",
        note: "对比 2026-W51 基准周（" + fmtNum(br.freq_act) + "/W），本周暂停执飞 0/W"
      }));
    });
    return out;
  }

  function matchCorridorScope(row, corrFilter) {
    if (corrFilter === "ALL") return true;
    if (corrFilter === "EUNA") return row.corridor === "NA" || row.corridor === "EU" || row.corridor === "UK";
    return row.corridor === corrFilter;
  }

  function matchCommonFilters(row, ignoreCorridor, ignoreCarrierLock, ignoreDelta) {
    if (!ignoreCorridor && !matchCorridorScope(row, state.corridor)) return false;
    if (!ignoreCarrierLock && state.carrierLock && row.carrier !== state.carrierLock) return false;
    if (state.origin !== "ALL" && row.origin !== state.origin && row.co_load_cn !== state.origin) return false;
    if (state.cat !== "ALL" && row.cat !== state.cat) return false;
    if (state.door !== "ALL" && row.door_tier !== state.door) return false;
    if (state.day > 0) {
      if (!Array.isArray(row.days) || row.days.indexOf(state.day) === -1) return false;
    }
    if (!ignoreDelta && state.deltaFilter !== "ALL") {
      if (state.deltaFilter === "CHANGED") {
        if (row.eval_status === "STEADY") return false;
      } else if (state.deltaFilter === "UP") {
        if (row.eval_status !== "NEW" && row.eval_status !== "UP") return false;
      } else if (state.deltaFilter === "DOWN") {
        if (row.eval_status !== "DOWN") return false;
      } else if (state.deltaFilter === "STOP") {
        if (row.eval_status !== "STOP") return false;
      } else if (state.deltaFilter === "DOOR") {
        if (!row.door_alert) return false;
      }
    }
    if (state.query) {
      var q = state.query.trim().toUpperCase();
      var odMatch = q.match(/^([A-Z]{3})\s*[-–—/>\s]+\s*([A-Z]{3})$/);
      if (odMatch) {
        if ((row.origin !== odMatch[1] && row.co_load_cn !== odMatch[1]) || row.dest !== odMatch[2]) return false;
      } else {
        var hay = [
          row.carrier, row.carrier_cn, row.awb, row.origin, row.co_load_cn,
          row.via, row.dest, row.corridor, row.ac_str, row.fns_str, row.note
        ].join(" ").toUpperCase();
        if (hay.indexOf(q) === -1) return false;
      }
    }
    return true;
  }

  /* 1. 注入全球矢量世界地图底图（共享 world-map-geo.js） */
  function hydrateWorldMap() {
    var geo = window.WORLD_MAP_GEO;
    if (!geo) return;
    var lw = $("#land-world");
    var lb = $("#land-borders");
    var lc = $("#land-china");
    var jd = $("#jd");
    var isl = $("#china-islands");
    if (lw && geo.landWorld) lw.setAttribute("d", geo.landWorld);
    if (lb && geo.landBorders) lb.setAttribute("d", geo.landBorders);
    if (lc && geo.landChina) lc.setAttribute("d", geo.landChina);
    if (jd && geo.jd) jd.setAttribute("d", geo.jd);
    if (isl && geo.islandsHtml) isl.innerHTML = geo.islandsHtml;
  }

  /* 2. 初始化周次与大陆口岸下拉框 */
  function populateSelectors() {
    var wkSel = $("#weekSelect");
    wkSel.innerHTML = DATA.weeks.slice().reverse().map(function (w) {
      var tag = w.is_baseline_anchor ? " · 基准周" : "";
      return '<option value="' + esc(w.week_id) + '"' + (w.week_id === state.weekId ? " selected" : "") + ">" + esc(w.week_label + tag) + "</option>";
    }).join("");

    var evalRows = buildEvaluatedRows();
    var portStats = {};
    evalRows.forEach(function (r) {
      if (!portStats[r.origin]) portStats[r.origin] = { act: 0, delta: 0 };
      portStats[r.origin].act += r.freq_act;
      portStats[r.origin].delta += r.eval_delta;
    });
    var ports = Object.keys(portStats).sort(function (a, b) {
      return portStats[b].act - portStats[a].act || a.localeCompare(b);
    });
    var origSel = $("#fwOriginSelect");
    var prevVal = state.origin;
    var opts = ['<option value="ALL">全部 ' + ports.length + " 个大陆口岸</option>"];
    ports.forEach(function (p) {
      var st = portStats[p];
      var dTxt = Math.abs(st.delta) >= 0.5 ? " (" + fmtSigned(st.delta) + ")" : "";
      opts.push('<option value="' + p + '">' + p + " · " + fmtNum(st.act) + "/W" + dTxt + "</option>");
    });
    origSel.innerHTML = opts.join("");
    origSel.value = ports.indexOf(prevVal) !== -1 ? prevVal : "ALL";
  }

  function renderDeltaBadgeEl(el, deltaVal) {
    if (!el) return;
    var v = Math.round(Number(deltaVal || 0) * 10) / 10;
    el.className = "delta-badge " + (v > 0.05 ? "is-up" : (v < -0.05 ? "is-cut" : "is-flat"));
    el.textContent = (v > 0.05 ? "+" : "") + fmtNum(v) + "/W";
  }

  /* 3. 渲染顶部对账桥摘要与五格走廊记分牌 */
  function renderTopSummary(evalRows) {
    var wk = getWeekObj(state.weekId);
    var subtabPill = $("#subtabLivePill");
    if (subtabPill) {
      var shortWk = String(wk.week_id || "").replace(/^20\d\d-/, "");
      subtabPill.textContent = shortWk + " · " + fmtNum(wk.summary.total_flights) + "/W";
    }
    var batchTag = $("#patrolBatchTag");
    if (batchTag) {
      batchTag.textContent = "CAPACITY PATROL · " + wk.week_label + " 巡检批次";
    }
    var scopeTag = $("#patrolScopeTag");
    if (scopeTag && wk.summary && wk.summary.cn_ports) {
      scopeTag.textContent = "大陆 " + wk.summary.cn_ports + " 口岸 → 美加 / 欧陆 / 英国 / 墨西哥 ｜ 每周滚动更新";
    }

    // 记分牌按除走廊外的其它通用筛选动态聚合，保证分母 100% 闭合
    var scopedForCards = evalRows.filter(function (r) {
      return matchCommonFilters(r, true, false, true);
    });

    function sumBucket(list) {
      var act = 0, base = 0, delta = 0, routes = 0, payload = 0;
      list.forEach(function (r) {
        act += r.freq_act;
        base += r.eval_base;
        delta += r.eval_delta;
        payload += r.weekly_payload_t || 0;
        if (r.freq_act > 0) routes += 1;
      });
      return {
        act: Math.round(act * 10) / 10,
        base: Math.round(base * 10) / 10,
        delta: Math.round(delta * 10) / 10,
        routes: routes,
        payload: Math.round(payload)
      };
    }

    var allS = sumBucket(scopedForCards);
    var naS = sumBucket(scopedForCards.filter(function (r) { return r.corridor === "NA"; }));
    var euS = sumBucket(scopedForCards.filter(function (r) { return r.corridor === "EU"; }));
    var ukS = sumBucket(scopedForCards.filter(function (r) { return r.corridor === "UK"; }));
    var mxS = sumBucket(scopedForCards.filter(function (r) { return r.corridor === "MX"; }));
    var eunaAct = Math.round((naS.act + euS.act + ukS.act) * 10) / 10;

    $("#kpiAllVal").textContent = fmtNum(allS.act) + "/W";
    $("#kpiAllSub").textContent = "欧美 " + fmtNum(eunaAct) + "/W ｜ 墨线 " + fmtNum(mxS.act) + "/W";
    renderDeltaBadgeEl($("#kpiAllDelta"), allS.delta);

    $("#kpiNaVal").textContent = fmtNum(naS.act) + "/W";
    $("#kpiNaSub").textContent = naS.routes + " 条在飞 ｜ 基线 " + fmtNum(naS.base) + "/W";
    renderDeltaBadgeEl($("#kpiNaDelta"), naS.delta);

    $("#kpiEuVal").textContent = fmtNum(euS.act) + "/W";
    $("#kpiEuSub").textContent = euS.routes + " 条在飞 ｜ 基线 " + fmtNum(euS.base) + "/W";
    renderDeltaBadgeEl($("#kpiEuDelta"), euS.delta);

    $("#kpiUkVal").textContent = fmtNum(ukS.act) + "/W";
    $("#kpiUkSub").textContent = ukS.routes + " 条在飞 ｜ 基线 " + fmtNum(ukS.base) + "/W";
    renderDeltaBadgeEl($("#kpiUkDelta"), ukS.delta);

    $("#kpiMxVal").textContent = fmtNum(mxS.act) + "/W";
    $("#kpiMxSub").textContent = mxS.routes + " 条在飞 (NLU/GDL) ｜ 基线 " + fmtNum(mxS.base) + "/W";
    renderDeltaBadgeEl($("#kpiMxDelta"), mxS.delta);

    $$("[data-corr-card]").forEach(function (btn) {
      btn.classList.toggle("is-active", btn.getAttribute("data-corr-card") === state.corridor);
    });

    // 更新走廊芯片实时计数
    var corrChipLabels = {
      ALL: "全部四走廊 (" + fmtNum(allS.act) + "/W)",
      EUNA: "欧美三走廊合计 (" + fmtNum(eunaAct) + "/W)",
      NA: "北美 NA (" + fmtNum(naS.act) + "/W)",
      EU: "欧陆 EU (" + fmtNum(euS.act) + "/W)",
      UK: "英国 UK (" + fmtNum(ukS.act) + "/W)",
      MX: "墨西哥 NLU/GDL (" + fmtNum(mxS.act) + "/W)"
    };
    $$("[data-corr]").forEach(function (ch) {
      var k = ch.getAttribute("data-corr");
      if (corrChipLabels[k]) ch.textContent = corrChipLabels[k];
      ch.classList.toggle("is-active", k === state.corridor);
    });

    // 顶部对账公式芯片栏（动态跟随当前目标走廊）
    var scopeRows = evalRows.filter(function (r) { return matchCommonFilters(r, false, false, true); });
    var scBase = 0, scUp = 0, scDown = 0, scStop = 0, scAct = 0;
    var upCnt = 0, downCnt = 0, stopCnt = 0;
    scopeRows.forEach(function (r) {
      scBase += r.eval_base;
      scAct += r.freq_act;
      if (r.eval_delta > 0.05) { scUp += r.eval_delta; upCnt += 1; }
      else if (r.eval_status === "STOP") { scStop += r.eval_delta; stopCnt += 1; }
      else if (r.eval_delta < -0.05) { scDown += r.eval_delta; downCnt += 1; }
    });

    var selfBaseMode = state.cmpMode === "baseline" && wk.week_id === DATA.baselineWeekId;
    var eqBar = $("#takeawayEqBar");
    if (selfBaseMode) {
      eqBar.innerHTML =
        '<span class="eq-chip is-total">起始基准周 ' + esc(wk.week_id) + "</span>" +
        '<span class="eq-chip">四走廊总计 ' + fmtNum(scAct) + "/W</span>" +
        '<span class="eq-chip">欧美三走廊 ' + fmtNum(eunaAct) + "/W</span>" +
        '<span class="eq-chip">墨西哥 NLU/GDL ' + fmtNum(mxS.act) + "/W</span>";
      $("#takeawayText").textContent =
        "当前查看的 2026-W51（12/14–12/20）为本板块起始基准周。如需查看 2026-W51 当周对比 12 月航季常态排班的新增、加密与减班红绿榜，请点击右上「对比上期 / 12月常态基线」；自 2026-W52 更新起，本模式将自动对比 W51 基准周计算累计运力涨跌。";
    } else {
      eqBar.innerHTML =
        '<span class="eq-chip">对比基线 ' + fmtNum(scBase) + "/W</span>" +
        '<span class="eq-chip is-up">新开/加密 +' + fmtNum(scUp) + "/W (" + upCnt + "条)</span>" +
        '<span class="eq-chip is-cut">在飞减班 ' + fmtNum(scDown) + "/W (" + downCnt + "条)</span>" +
        '<span class="eq-chip is-stop">当周暂停 ' + fmtNum(scStop) + "/W (" + stopCnt + "条)</span>" +
        '<span class="eq-chip is-total">= 当周实飞 ' + fmtNum(scAct) + "/W (净 " + fmtSigned(scAct - scBase) + "/W)</span>";
      $("#takeawayText").textContent = wk.headline_takeaway;
    }
  }

  /* 4. 渲染第二层：首屏红绿增减瀑布榜与航司异动胶囊 */
  function renderDeltaBoard(evalRows) {
    // 航司异动胶囊（忽略 carrierLock 自身以便自由切换航司）
    var rowsForCarrierBar = evalRows.filter(function (r) {
      return matchCommonFilters(r, false, true, true);
    });
    var byCar = {};
    rowsForCarrierBar.forEach(function (r) {
      if (!byCar[r.carrier]) {
        byCar[r.carrier] = { carrier: r.carrier, cn: r.carrier_cn, act: 0, base: 0, delta: 0, pos: 0, neg: 0, changed: 0 };
      }
      var b = byCar[r.carrier];
      b.act += r.freq_act;
      b.base += r.eval_base;
      b.delta += r.eval_delta;
      if (r.eval_delta > 0.05) { b.pos += r.eval_delta; b.changed += 1; }
      if (r.eval_delta < -0.05) { b.neg += r.eval_delta; b.changed += 1; }
      if (r.door_alert) b.changed += 1;
    });

    var movers = Object.keys(byCar).map(function (k) { return byCar[k]; })
      .filter(function (m) { return m.changed > 0; })
      .sort(function (a, b) {
        return Math.abs(b.delta) - Math.abs(a.delta) || (b.pos + Math.abs(b.neg)) - (a.pos + Math.abs(a.neg));
      });

    var moverBar = $("#carrierMoversBar");
    var resetCarBtn = $("#btnResetCarrierMover");
    if (resetCarBtn) resetCarBtn.hidden = !state.carrierLock;

    if (movers.length === 0) {
      moverBar.innerHTML = '<span class="mover-label">当前对比基准下暂无航司班频异动</span>';
    } else {
      var chipsHtml = ['<span class="mover-label">航司异动快筛：</span>'];
      movers.forEach(function (m) {
        var net = Math.round(m.delta * 10) / 10;
        var cls = "mover-chip" + (state.carrierLock === m.carrier ? " is-active" : "") + (net < -0.05 ? " is-neg" : (net > 0.05 ? " is-pos" : ""));
        var detail = Math.abs(net) < 0.05 && m.pos > 0
          ? "调仓 +" + fmtNum(m.pos) + "/-" + fmtNum(Math.abs(m.neg))
          : fmtSigned(net) + "/W";
        chipsHtml.push(
          '<button type="button" class="' + cls + '" data-lock-carrier="' + esc(m.carrier) + '">' +
            "<span>" + esc(m.carrier) + "</span>" +
            '<span class="mc-d">' + esc(detail) + "</span>" +
          "</button>"
        );
      });
      moverBar.innerHTML = chipsHtml.join("");
    }

    // 两侧瀑布列表
    var boardRows = evalRows.filter(function (r) {
      return matchCommonFilters(r, false, false, true);
    });

    var upRows = boardRows.filter(function (r) {
      return r.eval_status === "NEW" || r.eval_status === "UP";
    }).sort(function (a, b) {
      return b.eval_delta - a.eval_delta || b.freq_act - a.freq_act;
    });

    var allCutRows = boardRows.filter(function (r) {
      return r.eval_status === "STOP" || r.eval_status === "DOWN" || r.door_alert;
    }).sort(function (a, b) {
      return a.eval_delta - b.eval_delta || (b.door_alert ? 1 : 0) - (a.door_alert ? 1 : 0);
    });

    var filteredCutRows = allCutRows.filter(function (r) {
      if (state.cutSubTab === "STOP") return r.eval_status === "STOP";
      if (state.cutSubTab === "DOWN") return r.eval_status === "DOWN";
      if (state.cutSubTab === "DOOR") return Boolean(r.door_alert);
      return true;
    });

    var upSum = upRows.reduce(function (acc, r) { return acc + r.eval_delta; }, 0);
    $("#upColTitle").textContent = "新开与加密航线（" + upRows.length + " 条）";
    $("#upColBadge").textContent = "+" + fmtNum(upSum) + "/W";

    var cutSum = allCutRows.reduce(function (acc, r) { return acc + (r.eval_delta < 0 ? r.eval_delta : 0); }, 0);
    var freqCutCnt = allCutRows.filter(function (r) { return r.eval_status === "STOP" || r.eval_status === "DOWN"; }).length;
    var doorAlertCnt = allCutRows.filter(function (r) { return Boolean(r.door_alert); }).length;
    $("#cutColTitle").textContent = "减班与暂停（" + freqCutCnt + " 条 ｜ " + fmtNum(cutSum) + "/W）" + (doorAlertCnt ? " ＋ 舱门锁号 " + doorAlertCnt + " 条" : "");

    function buildDeltaCard(r) {
      var viaTxt = r.via ? " → " + r.via + " → " : " → ";
      var typeBadge = "";
      var cardCls = "delta-item";
      if (r.eval_status === "NEW") {
        typeBadge = '<span class="delta-badge is-up">新飞 +' + fmtNum(r.eval_delta) + "/W</span>";
      } else if (r.eval_status === "UP") {
        typeBadge = '<span class="delta-badge is-up">' + (r.recent_launch ? "新线加密 " : "加密 ") + "+" + fmtNum(r.eval_delta) + "/W</span>";
      } else if (r.eval_status === "STOP") {
        cardCls += " is-stop";
        typeBadge = '<span class="delta-badge is-stop">暂停 ' + fmtNum(r.eval_delta) + "/W</span>";
      } else if (r.eval_status === "DOWN") {
        cardCls += " is-down";
        typeBadge = '<span class="delta-badge is-cut">减班 ' + fmtNum(r.eval_delta) + "/W</span>";
      } else if (r.door_alert) {
        cardCls += " is-door";
        typeBadge = '<span class="delta-badge is-stop">混飞侧门锁号</span>';
      }

      var doorWarn = r.door_alert && r.eval_status !== "EQUIP"
        ? ' <span class="tag-pill door-PURE_NOSE">混飞侧门BDSF</span>'
        : "";

      return (
        '<button type="button" class="' + cardCls + '" data-jump-row="' + esc(r.id) + '">' +
          '<div class="di-top">' +
            '<span class="di-route">' +
              '<span class="di-car">' + esc(r.carrier) + "</span>" +
              '<span class="di-od">' + esc(r.origin + viaTxt + r.dest) + "</span>" +
              '<span class="di-corr corr-' + esc(r.corridor) + '">' + esc(r.corridor) + "</span>" +
              doorWarn +
            "</span>" +
            '<span class="di-change">' +
              "<span>" + fmtNum(r.eval_base) + " → " + fmtNum(r.freq_act) + "/W</span>" +
              typeBadge +
            "</span>" +
          "</div>" +
          '<div class="di-sub">' +
            "<span>" + esc(r.ac_str) + " ｜ " + esc(r.days_str) + "</span>" +
            "<span>" + esc(r.fns_str) + "</span>" +
          "</div>" +
        "</button>"
      );
    }

    var LIMIT = 8;
    var visUp = state.showAllUp ? upRows : upRows.slice(0, LIMIT);
    $("#upDeltaList").innerHTML = visUp.length
      ? visUp.map(buildDeltaCard).join("")
      : '<div class="delta-empty">当前筛选条件下无新开或加密航线</div>';
    var btnUpMore = $("#btnToggleUpMore");
    if (upRows.length > LIMIT) {
      btnUpMore.hidden = false;
      btnUpMore.textContent = state.showAllUp ? "收起至前 " + LIMIT + " 条 ↑" : "展开全部 " + upRows.length + " 条新增与加密航线 ↓";
    } else {
      btnUpMore.hidden = true;
    }

    var visCut = state.showAllCut ? filteredCutRows : filteredCutRows.slice(0, LIMIT);
    $("#cutDeltaList").innerHTML = visCut.length
      ? visCut.map(buildDeltaCard).join("")
      : '<div class="delta-empty">当前细分条件下无减班、暂停或舱门预警记录</div>';
    var btnCutMore = $("#btnToggleCutMore");
    if (filteredCutRows.length > LIMIT) {
      btnCutMore.hidden = false;
      btnCutMore.textContent = state.showAllCut ? "收起至前 " + LIMIT + " 条 ↑" : "展开全部 " + filteredCutRows.length + " 条缩减与预警航线 ↓";
    } else {
      btnCutMore.hidden = true;
    }
  }

  /* 5. 渲染真实经停球面航路与二维标签碰撞避让地图 */
  var flowAnimId = null;
  var flowOffset = 0;

  function buildPolylineD(points) {
    var segs = [];
    for (var i = 0; i < points.length - 1; i++) {
      var p0 = points[i];
      var p1 = points[i + 1];
      var dx = p1[0] - p0[0];
      var dy = p1[1] - p0[1];
      var dist = Math.hypot(dx, dy);
      var lift = Math.min(95, dist * 0.14);
      var mx = (p0[0] + p1[0]) / 2;
      var my = (p0[1] + p1[1]) / 2 - lift;
      if (i === 0) segs.push("M" + p0[0].toFixed(1) + "," + p0[1].toFixed(1));
      segs.push("Q" + mx.toFixed(1) + "," + my.toFixed(1) + " " + p1[0].toFixed(1) + "," + p1[1].toFixed(1));
    }
    return segs.join(" ");
  }

  function renderMap(filteredRows) {
    var svg = $("#fwMap");
    if (!svg) return;
    var vb = MAP_VIEWS[state.mapView] || MAP_VIEWS.GLOBAL;
    svg.setAttribute("viewBox", vb.join(" "));

    var legendEl = $("#mapLegendBar");
    if (state.mapColorMode === "DELTA") {
      legendEl.innerHTML =
        '<span class="legend-item"><span class="legend-swatch" style="background:var(--up)"></span>新开/加密</span>' +
        '<span class="legend-item"><span class="legend-swatch" style="background:var(--cut)"></span>在飞减班</span>' +
        '<span class="legend-item"><span class="legend-swatch is-dashed"></span>当周暂停</span>' +
        '<span class="legend-item"><span class="legend-swatch" style="background:var(--map-steady)"></span>班频持平</span>';
    } else {
      legendEl.innerHTML =
        '<span class="legend-item"><span class="legend-swatch" style="background:var(--na)"></span>北美 NA</span>' +
        '<span class="legend-item"><span class="legend-swatch" style="background:var(--eu)"></span>欧陆 EU</span>' +
        '<span class="legend-item"><span class="legend-swatch" style="background:var(--uk)"></span>英国 UK</span>' +
        '<span class="legend-item"><span class="legend-swatch" style="background:var(--mx)"></span>墨西哥 MX</span>';
    }

    var rect = svg.getBoundingClientRect();
    var svgPxW = rect.width || (window.innerWidth < 720 ? 360 : 1320);
    var scale = vb[2] / svgPxW;

    // 岛礁随视口反缩放，保持清晰可见
    $$("#china-islands .geo-isl").forEach(function (c) {
      c.setAttribute("r", (2.3 * (vb[2] / 3600)).toFixed(2));
    });

    var arcsHtml = [];
    var flowHtml = [];
    var portTraffic = {};

    function touchPort(code, role, w) {
      if (!DATA.airports[code]) return;
      if (!portTraffic[code]) portTraffic[code] = { code: code, role: role, flights: 0 };
      portTraffic[code].flights += w;
      if (role === "ORIG" || role === "DEST") portTraffic[code].role = role;
    }

    filteredRows.forEach(function (r) {
      var cOrig = DATA.airports[r.origin];
      var cDest = DATA.airports[r.dest];
      if (!cOrig || !cDest) return;

      var pts = [proj(cOrig[0], cOrig[1])];
      if (r.via) {
        r.via.split("/").forEach(function (v) {
          var cv = DATA.airports[v];
          if (cv) {
            pts.push(proj(cv[0], cv[1]));
            touchPort(v, "VIA", Math.max(0.5, r.freq_act * 0.25));
          }
        });
      }
      pts.push(proj(cDest[0], cDest[1]));
      touchPort(r.origin, "ORIG", Math.max(1, r.freq_act));
      touchPort(r.dest, "DEST", Math.max(1, r.freq_act));

      var dPath = buildPolylineD(pts);
      var strokeColor = "var(--map-steady)";
      var opacity = 0.36;
      var width = Math.min(3.4, 1.15 + r.freq_act * 0.14) * (vb[2] / 3600);
      var dash = "";

      if (state.mapColorMode === "DELTA") {
        if (r.eval_status === "NEW" || r.eval_status === "UP") {
          strokeColor = "var(--up)";
          opacity = 0.86;
          width *= 1.3;
        } else if (r.eval_status === "DOWN") {
          strokeColor = "var(--cut)";
          opacity = 0.82;
          width *= 1.22;
        } else if (r.eval_status === "STOP") {
          strokeColor = "var(--stop)";
          opacity = 0.82;
          dash = ' stroke-dasharray="' + (8 * vb[2] / 3600).toFixed(1) + " " + (6 * vb[2] / 3600).toFixed(1) + '"';
        }
      } else {
        var cMap = { NA: "var(--na)", EU: "var(--eu)", UK: "var(--uk)", MX: "var(--mx)" };
        strokeColor = cMap[r.corridor] || "var(--accent)";
        opacity = r.eval_status === "STOP" ? 0.45 : 0.62;
        if (r.eval_status === "STOP") {
          dash = ' stroke-dasharray="' + (7 * vb[2] / 3600).toFixed(1) + " " + (5 * vb[2] / 3600).toFixed(1) + '"';
        }
      }

      arcsHtml.push(
        '<path d="' + dPath + '" fill="none" stroke="' + strokeColor + '" stroke-width="' + width.toFixed(2) + '" stroke-opacity="' + opacity + '" stroke-linecap="round"' + dash + "/>"
      );

      // 对高频及异动在飞航线挂载轻量慢速流光层（0% 速度时自动隐藏暂停）
      if (r.freq_act > 0 && (r.freq_act >= 4 || r.eval_status === "NEW" || r.eval_status === "UP" || filteredRows.length <= 45)) {
        flowHtml.push(
          '<path class="fw-flow-arc" d="' + dPath + '" fill="none" stroke="' + strokeColor + '" stroke-width="' + (width * 1.15).toFixed(2) + '" stroke-opacity="0.92" stroke-linecap="round" stroke-dasharray="' + (10 * vb[2] / 3600).toFixed(1) + " " + (46 * vb[2] / 3600).toFixed(1) + '"/>'
        );
      }
    });

    $("#fwMapArcs").innerHTML = arcsHtml.join("");
    $("#fwMapFlow").innerHTML = flowHtml.join("");
    $("#mapStatsReadout").textContent = "当前视图绘制 " + filteredRows.length + " 条航线 ｜ 覆盖 " + Object.keys(portTraffic).length + " 座机场节点";

    // 机场图钉屏幕微间距排斥（保证 elementFromPoint 100% 无遮挡命中）
    var portList = Object.keys(portTraffic).map(function (k) {
      var info = portTraffic[k];
      var ll = DATA.airports[k];
      var xy = proj(ll[0], ll[1]);
      return {
        code: k,
        role: info.role,
        flights: info.flights,
        x: xy[0],
        y: xy[1]
      };
    }).filter(function (p) {
      return p.x >= vb[0] - 20 && p.x <= vb[0] + vb[2] + 20 && p.y >= vb[1] - 20 && p.y <= vb[1] + vb[3] + 20;
    }).sort(function (a, b) {
      return a.flights - b.flights; // 主枢纽最后绘制置顶
    });

    var minPinDist = 11.5 * scale;
    for (var pass = 0; pass < 4; pass++) {
      for (var i = 0; i < portList.length; i++) {
        for (var j = i + 1; j < portList.length; j++) {
          var dx = portList[j].x - portList[i].x;
          var dy = portList[j].y - portList[i].y;
          var dist = Math.hypot(dx, dy) || 0.01;
          if (dist < minPinDist) {
            var push = (minPinDist - dist) * 0.52;
            var ux = dx / dist;
            var uy = dy / dist;
            portList[i].x -= ux * push;
            portList[i].y -= uy * push;
            portList[j].x += ux * push;
            portList[j].y += uy * push;
          }
        }
      }
    }

    var pinsHtml = [];
    portList.forEach(function (p) {
      var rPx = p.role === "VIA" ? 3.4 : Math.min(6.4, 4.0 + Math.sqrt(p.flights) * 0.25);
      var rSvg = (rPx * scale).toFixed(2);
      var fill = p.role === "ORIG" ? "var(--accent)" : (p.role === "DEST" ? "var(--up)" : "var(--muted)");
      pinsHtml.push(
        '<circle class="geo-pin" data-pin-code="' + p.code + '" data-pin-role="' + p.role + '" cx="' + p.x.toFixed(1) + '" cy="' + p.y.toFixed(1) + '" r="' + rSvg + '" fill="' + fill + '" stroke="var(--map-halo)" stroke-width="' + (1.4 * scale).toFixed(2) + '"><title>' + p.code + " (" + fmtNum(p.flights) + ")</title></circle>"
      );
    });
    $("#fwMapPins").innerHTML = pinsHtml.join("");

    // 二维包围盒 8 方向防碰撞标签排布（实绘字号严格 >= 13px）
    var fontPx = window.innerWidth < 720 ? 13.2 : 13.5;
    var fontSvg = fontPx * scale;
    var labelCandidates = portList.slice().sort(function (a, b) { return b.flights - a.flights; });
    var maxLabels = window.innerWidth < 720 ? 13 : 36;

    var occupied = portList.map(function (p) {
      var pad = 4.5 * scale;
      return { x0: p.x - pad, y0: p.y - pad, x1: p.x + pad, y1: p.y + pad };
    });

    var offsets = [
      [8, -6], [8, 11], [-34, -6], [-34, 11],
      [-13, -11], [-13, 17], [12, 3], [-38, 3]
    ];

    var labelsHtml = [];
    var placedCount = 0;
    for (var k = 0; k < labelCandidates.length && placedCount < maxLabels; k++) {
      var pt = labelCandidates[k];
      if (pt.role === "VIA" && pt.code !== "ANC" && pt.code !== "SEA" && filteredRows.length > 35) continue;
      var boxW = 28 * scale;
      var boxH = 14.5 * scale;
      var chosen = null;

      for (var oi = 0; oi < offsets.length; oi++) {
        var ox = pt.x + offsets[oi][0] * scale;
        var oy = pt.y + offsets[oi][1] * scale;
        var rectBox = { x0: ox - 2 * scale, y0: oy - boxH + 3 * scale, x1: ox + boxW, y1: oy + 3 * scale };
        if (rectBox.x0 < vb[0] + 6 * scale || rectBox.x1 > vb[0] + vb[2] - 6 * scale ||
            rectBox.y0 < vb[1] + 6 * scale || rectBox.y1 > vb[1] + vb[3] - 6 * scale) {
          continue;
        }
        var hit = false;
        for (var bi = 0; bi < occupied.length; bi++) {
          var b = occupied[bi];
          if (!(rectBox.x1 < b.x0 || rectBox.x0 > b.x1 || rectBox.y1 < b.y0 || rectBox.y0 > b.y1)) {
            hit = true;
            break;
          }
        }
        if (!hit) {
          chosen = { x: ox, y: oy, box: rectBox };
          break;
        }
      }

      if (chosen) {
        occupied.push(chosen.box);
        placedCount += 1;
        labelsHtml.push(
          '<text x="' + chosen.x.toFixed(1) + '" y="' + chosen.y.toFixed(1) + '" font-size="' + fontSvg.toFixed(2) + '" font-weight="800" font-family="ui-monospace, SFMono-Regular, Menlo, monospace" fill="var(--ink)" paint-order="stroke" stroke="var(--map-halo)" stroke-width="' + (3.2 * scale).toFixed(2) + '" stroke-linejoin="round">' + pt.code + "</text>"
        );
      }
    }
    $("#fwMapLabels").innerHTML = labelsHtml.join("");
    syncFlowAnimation();
  }

  function syncFlowAnimation() {
    var flowGroup = $("#fwMapFlow");
    if (!flowGroup) return;
    if (state.flowSpeed <= 0) {
      flowGroup.style.display = "none";
      if (flowAnimId) { cancelAnimationFrame(flowAnimId); flowAnimId = null; }
      return;
    }
    flowGroup.style.display = "";
    if (!flowAnimId) {
      var step = function () {
        if (state.flowSpeed <= 0) { flowAnimId = null; return; }
        var vb = MAP_VIEWS[state.mapView] || MAP_VIEWS.GLOBAL;
        flowOffset = (flowOffset - (state.flowSpeed * 0.018 * (vb[2] / 3600))) % 1000;
        $$("#fwMapFlow .fw-flow-arc").forEach(function (el) {
          el.setAttribute("stroke-dashoffset", flowOffset.toFixed(1));
        });
        flowAnimId = requestAnimationFrame(step);
      };
      flowAnimId = requestAnimationFrame(step);
    }
  }

  /* 6. 渲染主数据表与底部两道隔离抽屉 */
  function renderTable(filteredRows) {
    // 默认仅展示在飞航线；当用户显式筛选 CHANGED 或 STOP 时把暂停转零行也一并在主表高亮对比展示
    var includeStopsInMain = state.deltaFilter === "CHANGED" || state.deltaFilter === "STOP" || Boolean(state.carrierLock) || Boolean(state.query);
    var tableRows = filteredRows.filter(function (r) {
      return includeStopsInMain ? true : r.freq_act > 0;
    });

    var corrRank = { NA: 0, EU: 1, UK: 2, MX: 3 };
    tableRows.sort(function (a, b) {
      if (state.sortBy === "DELTA_ABS") {
        return Math.abs(b.eval_delta) - Math.abs(a.eval_delta) || b.freq_act - a.freq_act;
      }
      if (state.sortBy === "DELTA_UP") {
        return b.eval_delta - a.eval_delta || b.freq_act - a.freq_act;
      }
      if (state.sortBy === "DELTA_CUT") {
        return a.eval_delta - b.eval_delta || b.eval_base - a.eval_base;
      }
      if (state.sortBy === "ORIGIN") {
        return a.origin.localeCompare(b.origin) || b.freq_act - a.freq_act;
      }
      return (corrRank[a.corridor] - corrRank[b.corridor]) || (b.freq_act - a.freq_act) || a.origin.localeCompare(b.origin);
    });

    var sumAct = tableRows.reduce(function (acc, r) { return acc + r.freq_act; }, 0);
    $("#tableCountPill").textContent = tableRows.length + " 条航线 ｜ " + fmtNum(sumAct) + " 班/周";

    var tbody = $("#fwTableBody");
    if (tableRows.length === 0) {
      tbody.innerHTML = '<tr><td colspan="8" style="text-align:center;padding:28px 12px;color:var(--muted);">当前筛选组合下无匹配航线，请点击「重置全部筛选」恢复全网四走廊视图。</td></tr>';
      return;
    }

    tbody.innerHTML = tableRows.map(function (r) {
      var trCls = r.eval_status === "STOP" ? "is-row-stop" : ((r.eval_status === "NEW" || r.eval_status === "UP") ? "is-row-up" : "");
      var portalHtml = r.portal
        ? '<a class="portal-link" href="carriers/' + esc(r.portal) + '">专馆↗</a>'
        : "";

      var viaSub = r.via ? "经停 " + esc(r.via) : "直飞无经停";
      if (r.co_load_cn) viaSub += " ｜ 共舱 " + esc(r.co_load_cn);

      var deltaHtml = "";
      if (r.eval_status === "NEW") {
        deltaHtml = '<span class="delta-badge is-up">新飞 +' + fmtNum(r.eval_delta) + "</span>";
      } else if (r.eval_status === "UP") {
        deltaHtml = '<span class="delta-badge is-up">+' + fmtNum(r.eval_delta) + "</span>";
      } else if (r.eval_status === "DOWN") {
        deltaHtml = '<span class="delta-badge is-cut">' + fmtNum(r.eval_delta) + "</span>";
      } else if (r.eval_status === "STOP") {
        deltaHtml = '<span class="delta-badge is-stop">暂停 ' + fmtNum(r.eval_delta) + "</span>";
      } else {
        deltaHtml = '<span class="delta-badge is-flat">持平</span>';
      }

      var dowBoxes = [];
      for (var d = 1; d <= 7; d++) {
        var on = Array.isArray(r.days) && r.days.indexOf(d) !== -1;
        dowBoxes.push('<span class="dow-sq' + (on ? " is-on" : "") + '">' + d + "</span>");
      }

      var doorExtra = r.door_alert
        ? '<div style="margin-top:3px"><span class="tag-pill door-PURE_NOSE">混飞侧门BDSF须锁号</span></div>'
        : "";

      return (
        '<tr id="row-' + esc(r.id) + '" class="' + trCls + '">' +
          "<td>" +
            '<div class="car-main"><span class="car-code">' + esc(r.carrier) + "</span><span>" + esc(r.carrier_cn) + "</span></div>" +
            '<div class="car-sub">' + (r.awb ? "<span>" + esc(r.awb) + "</span>" : "") + portalHtml + "</div>" +
          "</td>" +
          "<td>" +
            '<div class="od-main"><span>' + esc(r.origin) + " → " + esc(r.dest) + '</span><span class="di-corr corr-' + esc(r.corridor) + '">' + esc(r.corridor) + "</span></div>" +
            '<div class="od-sub"><span>' + viaSub + "</span></div>" +
          "</td>" +
          '<td><span class="tag-pill cat-' + esc(r.cat) + '">' + esc(r.cat_cn) + "</span></td>" +
          "<td>" +
            '<div style="font-weight:700;font-size:12.5px;">' + esc(r.ac_str) + "</div>" +
            '<div style="margin-top:3px;"><span class="tag-pill door-' + esc(r.door_tier) + '">' + esc(r.door_tag) + "</span></div>" +
            doorExtra +
          "</td>" +
          "<td>" +
            '<div class="frq-main"><span>' + fmtNum(r.freq_act) + "/W</span>" + deltaHtml + "</div>" +
            '<div class="frq-sub">基线 ' + fmtNum(r.eval_base) + "/W</div>" +
          "</td>" +
          "<td>" +
            (r.freq_act > 0
              ? '<div class="dow-strip">' + dowBoxes.join("") + '</div><div class="dow-sub">' + esc(r.days_str) + "</div>"
              : '<div class="dow-sub" style="color:var(--stop);font-weight:700;">' + esc(r.days_str) + "</div>") +
          "</td>" +
          "<td>" +
            '<div style="font-family:var(--font-mono);font-weight:750;">' + Math.round(r.weekly_payload_t).toLocaleString() + " t</div>" +
            '<div class="frq-sub">单班 ' + fmtNum(r.unit_payload_t) + " t</div>" +
          "</td>" +
          "<td>" +
            '<div class="fn-line">' + esc(r.fns_str) + "</div>" +
            '<div class="note-line">' + esc(r.note) + "</div>" +
          "</td>" +
        "</tr>"
      );
    }).join("");
  }

  function renderDrawers(evalRows) {
    var wk = getWeekObj(state.weekId);
    var stops = evalRows.filter(function (r) { return r.eval_status === "STOP"; });
    var filings = wk.filing_only_rows || [];
    $("#suspendedCountPill").textContent = "暂停 " + stops.length + " 条 ｜ 备案分流 " + filings.length + " 条";

    var suspCards = stops.map(function (r) {
      return (
        '<div class="mini-card">' +
          '<div style="display:flex;justify-content:space-between;gap:6px;font-weight:750;">' +
            "<span><code>" + esc(r.carrier) + "</code> " + esc(r.origin) + " → " + esc(r.dest) + " (" + esc(r.corridor) + ")</span>" +
            '<span class="delta-badge is-stop">' + fmtNum(r.eval_base) + " → 0/W</span>" +
          "</div>" +
          '<div style="margin-top:4px;font-size:12px;color:var(--muted);">' + esc(r.ac_str) + " ｜ " + esc(r.fns_str) + "</div>" +
          '<div style="margin-top:3px;font-size:12px;color:var(--ink-sec);">' + esc(r.note) + "</div>" +
        "</div>"
      );
    }).concat(filings.map(function (f) {
      return (
        '<div class="mini-card">' +
          '<div style="display:flex;justify-content:space-between;gap:6px;font-weight:750;">' +
            "<span><code>" + esc(f.carrier) + "</code> " + esc(f.origin) + " → " + esc(f.dest) + "</span>" +
            '<span class="delta-badge is-flat">枢纽分流</span>' +
          "</div>" +
          '<div style="margin-top:4px;font-size:12px;color:var(--muted);">备案 ' + fmtNum(f.filing_freq) + "/W ｜ " + esc(f.fns_str) + "</div>" +
          '<div style="margin-top:3px;font-size:12px;color:var(--ink-sec);">' + esc(f.note) + "</div>" +
        "</div>"
      );
    }));
    $("#suspendedGrid").innerHTML = suspCards.join("");

    var sixth = wk.sixth_freedom_rows || [];
    var sixthSum = sixth.reduce(function (acc, r) { return acc + r.freq; }, 0);
    $("#sixthCountPill").textContent = sixth.length + " 条头程 ｜ " + fmtNum(sixthSum) + " 班/周";
    $("#sixthGrid").innerHTML = sixth.map(function (s) {
      return (
        '<div class="mini-card">' +
          '<div style="display:flex;justify-content:space-between;gap:6px;font-weight:750;">' +
            "<span><code>" + esc(s.carrier) + "</code> " + esc(s.origin) + " → <code>" + esc(s.hub) + "</code></span>" +
            '<span class="delta-badge is-flat">' + fmtNum(s.freq) + "/W</span>" +
          "</div>" +
          '<div style="margin-top:4px;font-size:12px;color:var(--muted);">' + esc(s.hub_group) + " ｜ " + esc(s.ac_str) + "</div>" +
          '<div style="margin-top:2px;font-size:11.5px;color:var(--ink-sec);">' + esc(s.days_str) + (s.fns_str ? " ｜ " + esc(s.fns_str) : "") + "</div>" +
        "</div>"
      );
    }).join("");
  }

  /* 7. URL Hash 双向同步（支持首页与分享链接直达指定走廊或红绿榜状态） */
  function readUrlHash() {
    var raw = (window.location.hash || "").replace(/^#/, "");
    if (!raw) return;
    var p = new URLSearchParams(raw);
    if (p.get("corr") && ["ALL", "EUNA", "NA", "EU", "UK", "MX"].indexOf(p.get("corr")) !== -1) {
      state.corridor = p.get("corr");
    }
    if (p.get("delta") && ["ALL", "CHANGED", "UP", "DOWN", "STOP", "DOOR"].indexOf(p.get("delta")) !== -1) {
      state.deltaFilter = p.get("delta");
    }
    if (p.get("origin")) state.origin = p.get("origin").toUpperCase();
    if (p.get("carrier")) state.carrierLock = p.get("carrier").toUpperCase();
    if (p.get("q")) {
      state.query = p.get("q");
      var inp = $("#fwSearchInput");
      if (inp) inp.value = state.query;
    }
  }

  function writeUrlHash() {
    var p = new URLSearchParams();
    if (state.corridor !== "ALL") p.set("corr", state.corridor);
    if (state.deltaFilter !== "ALL") p.set("delta", state.deltaFilter);
    if (state.origin !== "ALL") p.set("origin", state.origin);
    if (state.carrierLock) p.set("carrier", state.carrierLock);
    if (state.query) p.set("q", state.query);
    var s = p.toString();
    try {
      history.replaceState(null, "", s ? "#" + s : window.location.pathname + window.location.search);
    } catch (e) {}
  }

  function syncChipUI() {
    $$("[data-delta]").forEach(function (b) { b.classList.toggle("is-active", b.getAttribute("data-delta") === state.deltaFilter); });
    $$("[data-cat]").forEach(function (b) { b.classList.toggle("is-active", b.getAttribute("data-cat") === state.cat); });
    $$("[data-door]").forEach(function (b) { b.classList.toggle("is-active", b.getAttribute("data-door") === state.door); });
    $$("[data-day]").forEach(function (b) { b.classList.toggle("is-active", Number(b.getAttribute("data-day")) === state.day); });
    $$("[data-cmp-mode]").forEach(function (b) { b.classList.toggle("is-active", b.getAttribute("data-cmp-mode") === state.cmpMode); });
    $$("[data-cut-tab]").forEach(function (b) { b.classList.toggle("is-active", b.getAttribute("data-cut-tab") === state.cutSubTab); });
    $$("[data-map-view]").forEach(function (b) { b.classList.toggle("is-active", b.getAttribute("data-map-view") === state.mapView); });
    $$("[data-map-color]").forEach(function (b) { b.classList.toggle("is-active", b.getAttribute("data-map-color") === state.mapColorMode); });
    var origSel = $("#fwOriginSelect");
    if (origSel && origSel.value !== state.origin) origSel.value = state.origin;
  }

  function renderAll() {
    syncChipUI();
    var evalRows = buildEvaluatedRows();
    renderTopSummary(evalRows);
    renderDeltaBoard(evalRows);
    var filtered = evalRows.filter(function (r) { return matchCommonFilters(r, false, false, false); });
    renderMap(filtered);
    renderTable(filtered);
    renderDrawers(evalRows);
    writeUrlHash();
  }

  /* 8. 事件绑定 */
  function bindEvents() {
    var themeBtn = $("#btnThemeToggle");
    var syncThemeLabel = function () {
      var cur = document.documentElement.getAttribute("data-theme") === "dark" ? "dark" : "light";
      if (themeBtn) themeBtn.textContent = cur === "light" ? "深海夜航视图" : "浅色商务视图";
    };
    syncThemeLabel();
    if (themeBtn) {
      themeBtn.addEventListener("click", function () {
        var next = document.documentElement.getAttribute("data-theme") === "dark" ? "light" : "dark";
        document.documentElement.setAttribute("data-theme", next);
        var metaCs = document.querySelector('meta[name="color-scheme"]');
        if (metaCs) metaCs.content = next;
        try { localStorage.setItem("frz-routes-theme", next); } catch (e) {}
        syncThemeLabel();
      });
    }

    $("#weekSelect").addEventListener("change", function (e) {
      state.weekId = e.target.value;
      populateSelectors();
      renderAll();
    });

    $("#fwOriginSelect").addEventListener("change", function (e) {
      state.origin = e.target.value;
      renderAll();
    });

    $("#fwSortSelect").addEventListener("change", function (e) {
      state.sortBy = e.target.value;
      renderAll();
    });

    $("#fwSearchInput").addEventListener("input", function (e) {
      state.query = e.target.value;
      renderAll();
    });

    $("#btnClearSearch").addEventListener("click", function () {
      state.query = "";
      $("#fwSearchInput").value = "";
      renderAll();
    });

    $("#btnResetAll").addEventListener("click", function () {
      state.corridor = "ALL";
      state.deltaFilter = "ALL";
      state.cat = "ALL";
      state.door = "ALL";
      state.day = 0;
      state.origin = "ALL";
      state.carrierLock = "";
      state.query = "";
      state.cutSubTab = "ALL";
      $("#fwSearchInput").value = "";
      renderAll();
    });

    $("#btnResetCarrierMover").addEventListener("click", function () {
      state.carrierLock = "";
      renderAll();
    });

    $("#btnToggleUpMore").addEventListener("click", function () {
      state.showAllUp = !state.showAllUp;
      renderAll();
    });

    $("#btnToggleCutMore").addEventListener("click", function () {
      state.showAllCut = !state.showAllCut;
      renderAll();
    });

    $("#btnCopyShare").addEventListener("click", function () {
      var hash = window.location.hash || "";
      var shareUrl = "https://fengruizhi.cc/freighter-weekly.html" + hash;
      var btn = $("#btnCopyShare");
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(shareUrl).then(function () {
          btn.textContent = "已复制分享链接 ✓";
          setTimeout(function () { btn.textContent = "复制当前视图链接"; }, 1800);
        }).catch(function () {
          window.prompt("请复制当前筛选链接：", shareUrl);
        });
      } else {
        window.prompt("请复制当前筛选链接：", shareUrl);
      }
    });

    var mobToggle = $("#btnMobAdvToggle");
    var advDrawer = $("#advFilterDrawer");
    if (window.innerWidth <= 720 && advDrawer) {
      advDrawer.classList.remove("is-open");
    }
    if (mobToggle && advDrawer) {
      mobToggle.addEventListener("click", function () {
        var open = advDrawer.classList.toggle("is-open");
        mobToggle.setAttribute("aria-expanded", open ? "true" : "false");
        mobToggle.textContent = open ? "收起商业三轨 / 鼻门等级 / 班期筛选 ↑" : "展开商业三轨 / 鼻门等级 / 班期高级筛选";
      });
    }

    var flowRange = $("#fwFlowSpeed");
    if (flowRange) {
      flowRange.addEventListener("input", function (e) {
        state.flowSpeed = Number(e.target.value || 0);
        $("#fwFlowSpeedVal").textContent = state.flowSpeed === 0 ? "暂停" : state.flowSpeed + "%";
        syncFlowAnimation();
      });
    }

    document.body.addEventListener("click", function (e) {
      var corrCard = e.target.closest("[data-corr-card]");
      if (corrCard) {
        var c = corrCard.getAttribute("data-corr-card");
        state.corridor = (state.corridor === c && c !== "ALL") ? "ALL" : c;
        renderAll();
        return;
      }
      var corrBtn = e.target.closest("[data-corr]");
      if (corrBtn) {
        state.corridor = corrBtn.getAttribute("data-corr");
        renderAll();
        return;
      }
      var deltaBtn = e.target.closest("[data-delta]");
      if (deltaBtn) {
        state.deltaFilter = deltaBtn.getAttribute("data-delta");
        renderAll();
        return;
      }
      var catBtn = e.target.closest("[data-cat]");
      if (catBtn) {
        state.cat = catBtn.getAttribute("data-cat");
        renderAll();
        return;
      }
      var doorBtn = e.target.closest("[data-door]");
      if (doorBtn) {
        state.door = doorBtn.getAttribute("data-door");
        renderAll();
        return;
      }
      var dayBtn = e.target.closest("[data-day]");
      if (dayBtn) {
        var d = Number(dayBtn.getAttribute("data-day"));
        state.day = state.day === d ? 0 : d;
        renderAll();
        return;
      }
      var cmpBtn = e.target.closest("[data-cmp-mode]");
      if (cmpBtn) {
        state.cmpMode = cmpBtn.getAttribute("data-cmp-mode");
        renderAll();
        return;
      }
      var cutTab = e.target.closest("[data-cut-tab]");
      if (cutTab) {
        state.cutSubTab = cutTab.getAttribute("data-cut-tab");
        state.showAllCut = false;
        renderAll();
        return;
      }
      var lockCar = e.target.closest("[data-lock-carrier]");
      if (lockCar) {
        var car = lockCar.getAttribute("data-lock-carrier");
        state.carrierLock = state.carrierLock === car ? "" : car;
        renderAll();
        return;
      }
      var jumpRow = e.target.closest("[data-jump-row]");
      if (jumpRow) {
        var rid = jumpRow.getAttribute("data-jump-row");
        if (rid.indexOf("_STOP") !== -1 && state.deltaFilter === "ALL") {
          state.deltaFilter = "CHANGED";
          renderAll();
        }
        var tr = document.getElementById("row-" + rid);
        if (tr) {
          tr.scrollIntoView({ behavior: "smooth", block: "center" });
          tr.classList.add("is-row-flash");
          setTimeout(function () { tr.classList.remove("is-row-flash"); }, 2200);
        }
        return;
      }
      var mapViewBtn = e.target.closest("[data-map-view]");
      if (mapViewBtn) {
        state.mapView = mapViewBtn.getAttribute("data-map-view");
        renderAll();
        return;
      }
      var mapColBtn = e.target.closest("[data-map-color]");
      if (mapColBtn) {
        state.mapColorMode = mapColBtn.getAttribute("data-map-color");
        renderAll();
        return;
      }
      var pin = e.target.closest(".geo-pin");
      if (pin) {
        var code = pin.getAttribute("data-pin-code");
        var role = pin.getAttribute("data-pin-role");
        if (role === "ORIG") {
          state.origin = state.origin === code ? "ALL" : code;
        } else {
          state.query = state.query === code ? "" : code;
          $("#fwSearchInput").value = state.query;
        }
        renderAll();
      }
    });

    window.addEventListener("hashchange", function () {
      readUrlHash();
      renderAll();
    });
  }

  hydrateWorldMap();
  populateSelectors();
  readUrlHash();
  bindEvents();
  renderAll();
})();
