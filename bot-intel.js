/* FRZ- Bot 增量快讯前端交互（纯静态零依赖，实时联动 daily-news-data.js 动态隐藏重复项，URL Hash 双向同步） */
(function () {
  "use strict";

  var CATEGORIES = [
    { key: "", label: "全部板块" },
    { key: "突发与异常", label: "突发与异常" },
    { key: "航线与运力", label: "航线与运力" },
    { key: "航司与机队", label: "航司与机队" },
    { key: "机场与口岸", label: "机场与口岸" },
    { key: "GHA 与货站", label: "GHA 与货站" },
    { key: "海关与合规", label: "海关与合规" },
    { key: "市场与货代", label: "市场与货代" }
  ];

  var PUBLISHABLE_VERIFICATION = { "官方证实": true, "媒体报道": true };
  var STOP_WORDS = {
    "the": 1, "and": 1, "for": 1, "with": 1, "from": 1, "into": 1, "air": 1, "cargo": 1,
    "freight": 1, "airline": 1, "airlines": 1, "airport": 1, "flights": 1, "flight": 1,
    "2026": 1, "2027": 1, "12": 1
  };

  var state = {
    q: "",
    cat: "",
    region: "",
    ver: "",
    win: "all",
    focusId: "",
    items: [],
    stats: {},
    updatedAtBjt: "",
    updatedTs: 0,
    liveAutoHidden: 0
  };

  function syncMobileNavMask() {
    var nav = document.querySelector(".site-nav");
    if (!nav) return;
    var updateEnd = function () {
      var atEnd = nav.scrollWidth <= nav.clientWidth + 3 || nav.scrollLeft + nav.clientWidth >= nav.scrollWidth - 4;
      nav.classList.toggle("is-at-end", atEnd);
    };
    var activeLink = nav.querySelector('[aria-current="page"]');
    if (activeLink && nav.scrollWidth > nav.clientWidth + 4) {
      var targetLeft = activeLink.offsetLeft - (nav.clientWidth - activeLink.offsetWidth) / 2;
      nav.scrollLeft = Math.max(0, targetLeft);
    }
    updateEnd();
    nav.addEventListener("scroll", updateEnd, { passive: true });
    window.addEventListener("resize", updateEnd);
  }

  function parseBjtSec(text) {
    var m = String(text || "").match(/^(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{2}):(\d{2}))?/);
    if (!m) return 0;
    var iso = m[1] + "-" + m[2] + "-" + m[3] + "T" + (m[4] || "00") + ":" + (m[5] || "00") + ":00+08:00";
    var ms = Date.parse(iso);
    return isFinite(ms) ? Math.floor(ms / 1000) : 0;
  }

  function normalizeUrl(u) {
    var s = String(u || "").trim().toLowerCase();
    if (!s) return "";
    s = s.replace(/^https?:\/\/(www\.)?/, "");
    s = s.replace(/[?&](oc=5|utm_[a-z_]+=[^&]+)/g, "");
    return s.replace(/[?&/]+$/, "");
  }

  function tokenizeEventText(text) {
    var raw = String(text || "").toLowerCase().replace(/(\d),(\d{3})/g, "$1$2");
    var map = {};
    var en = raw.match(/[a-z0-9-]{2,}/g) || [];
    for (var i = 0; i < en.length; i++) {
      var w = en[i];
      if (/^b?777/.test(w)) w = "777f";
      if (/^b?747/.test(w)) w = "747f";
      if (!STOP_WORDS[w]) map[w] = true;
    }
    var zh = raw.replace(/[^\u4e00-\u9fff]/g, "");
    for (var j = 0; j < zh.length - 1; j++) {
      var bg = zh.slice(j, j + 2);
      if (bg !== "航空" && bg !== "货运" && bg !== "空运" && bg !== "机场" && bg !== "航司" && bg !== "宣布" && bg !== "报道") {
        map[bg] = true;
      }
    }
    return Object.keys(map);
  }

  function intersectCount(arrA, arrB) {
    if (!arrA.length || !arrB.length) return 0;
    var setB = {};
    for (var i = 0; i < arrB.length; i++) setB[arrB[i]] = true;
    var c = 0;
    for (var j = 0; j < arrA.length; j++) {
      if (setB[arrA[j]]) c++;
    }
    return c;
  }

  function isDuplicatedInDailyNews(botItem, dailyPool) {
    if (!dailyPool || !dailyPool.length) return false;
    var bUrls = {};
    var hasBUrl = false;
    (botItem.sources || []).forEach(function (s) {
      var nu = normalizeUrl(s && s.url);
      if (nu && nu.indexOf("x.com/") !== 0) {
        bUrls[nu] = true;
        hasBUrl = true;
      }
    });

    var bTs = botItem._ts || 0;
    var bAps = botItem.airports || [];
    var bCrs = botItem.carriers || [];
    var bTitleToks = tokenizeEventText(botItem.title || "");

    for (var i = 0; i < dailyPool.length; i++) {
      var d = dailyPool[i];
      if (!d) continue;
      // 1. 同一原始报道 URL 直接判定为已收录重复
      if (hasBUrl && Array.isArray(d.sources)) {
        for (var k = 0; k < d.sources.length; k++) {
          var du = normalizeUrl(d.sources[k] && d.sources[k].url);
          if (du && bUrls[du]) return true;
        }
      }
      // 2. 96h 内同实体 + 标题核心事件特征高度重合判定
      var dTs = d.pubTs || parseBjtSec(d.publishedBjt || d.publishedDate);
      if (bTs && dTs && Math.abs(bTs - dTs) > 96 * 3600) continue;

      var dAps = d.airports || [];
      var dCrs = d.carriers || [];
      if (bAps.length && dAps.length && intersectCount(bAps, dAps) === 0) continue;
      if (bCrs.length && dCrs.length && intersectCount(bCrs, dCrs) === 0) continue;

      var dTitleToks = d._dedupTitleToks || (d._dedupTitleToks = tokenizeEventText(d.title || ""));
      if (!bTitleToks.length || !dTitleToks.length) continue;
      var inter = intersectCount(bTitleToks, dTitleToks);
      if (inter < 4) continue;
      var union = bTitleToks.length + dTitleToks.length - inter;
      var jaccard = union > 0 ? (inter / union) : 0;
      var overlap = inter / Math.min(bTitleToks.length, dTitleToks.length);
      if (jaccard >= 0.34 || overlap >= 0.50) return true;
    }
    return false;
  }

  function isPublishableItem(item) {
    return Boolean(item && PUBLISHABLE_VERIFICATION[item.verification]);
  }

  function verificationTone(ver) {
    return ver === "媒体报道" ? "media" : "ok";
  }

  function getReferenceNowSec() {
    var nowSec = Math.floor(Date.now() / 1000);
    if (state.updatedTs && nowSec < state.updatedTs - 3600) {
      return state.updatedTs;
    }
    return nowSec;
  }

  function parseHashToState() {
    var raw = (window.location.hash || "").replace(/^#/, "");
    if (!raw) {
      state.q = "";
      state.cat = "";
      state.region = "";
      state.ver = "";
      state.win = "all";
      state.focusId = "";
      return true;
    }
    if (raw.indexOf("=") === -1) {
      return false;
    }
    var params = new URLSearchParams(raw);
    state.q = (params.get("q") || "").trim();
    state.cat = (params.get("cat") || "").trim();
    state.region = (params.get("region") || "").trim();
    state.ver = (params.get("ver") || "").trim();
    if (state.ver && !PUBLISHABLE_VERIFICATION[state.ver]) state.ver = "";
    state.win = (params.get("win") || "all").trim() || "all";
    state.focusId = (params.get("id") || "").trim();
    return true;
  }

  function syncStateToHash() {
    var params = new URLSearchParams();
    if (state.q) params.set("q", state.q);
    if (state.cat) params.set("cat", state.cat);
    if (state.region) params.set("region", state.region);
    if (state.ver) params.set("ver", state.ver);
    if (state.win && state.win !== "all") params.set("win", state.win);
    if (state.focusId) params.set("id", state.focusId);

    var nextStr = params.toString();
    var curHash = (window.location.hash || "").replace(/^#/, "");
    if (!nextStr) {
      if (curHash && curHash.indexOf("=") === -1) return;
      if (curHash) {
        history.replaceState(null, "", window.location.pathname + window.location.search);
      }
      return;
    }
    if (curHash !== nextStr) {
      history.replaceState(null, "", "#" + nextStr);
    }
  }

  function matchesBaseFilters(item, ignoreCat) {
    var refSec = getReferenceNowSec();
    if (state.win === "24h" && (item._ts || 0) < refSec - 24 * 3600) return false;
    if (state.win === "3d" && (item._ts || 0) < refSec - 72 * 3600) return false;
    if (state.win === "7d" && (item._ts || 0) < refSec - 7 * 24 * 3600) return false;

    if (!ignoreCat && state.cat && item.category !== state.cat) return false;
    if (state.region && item.region !== state.region) return false;
    if (state.ver && item.verification !== state.ver) return false;

    if (state.q) {
      var tokens = state.q.toLowerCase().split(/\s+/).filter(Boolean);
      var hay = [
        item.title || "",
        item.summary || "",
        item.highlight || "",
        item.category || "",
        item.region || "",
        item.verification || "",
        item.serviceType || "",
        (item.airports || []).join(" "),
        (item.carriers || []).join(" "),
        (item.sources || []).map(function (s) { return s.name || ""; }).join(" ")
      ].join(" ").toLowerCase();
      for (var t = 0; t < tokens.length; t++) {
        if (hay.indexOf(tokens[t]) === -1) return false;
      }
    }
    return true;
  }

  function showToast(msg) {
    var toast = document.getElementById("bi-toast");
    if (!toast) return;
    toast.textContent = msg;
    toast.hidden = false;
    clearTimeout(showToast._timer);
    showToast._timer = setTimeout(function () {
      toast.hidden = true;
    }, 3200);
  }

  function renderCategoryBar() {
    var bar = document.getElementById("bi-cat-bar");
    if (!bar) return;
    bar.textContent = "";

    var counts = { "": 0 };
    CATEGORIES.forEach(function (c) {
      if (c.key) counts[c.key] = 0;
    });
    state.items.forEach(function (it) {
      if (!matchesBaseFilters(it, true)) return;
      counts[""] += 1;
      if (counts[it.category] !== undefined) counts[it.category] += 1;
    });

    CATEGORIES.forEach(function (c) {
      var btn = document.createElement("button");
      btn.type = "button";
      btn.className = "bi-chip" + (state.cat === c.key ? " is-active" : "");
      btn.setAttribute("role", "tab");
      btn.setAttribute("aria-selected", state.cat === c.key ? "true" : "false");
      btn.dataset.cat = c.key;

      var lbl = document.createElement("span");
      lbl.textContent = c.label;
      var badge = document.createElement("span");
      badge.className = "bi-chip-count";
      badge.textContent = String(counts[c.key] || 0);
      btn.append(lbl, badge);
      btn.addEventListener("click", function () {
        state.cat = c.key;
        state.focusId = "";
        syncStateToHash();
        renderAll();
      });
      bar.appendChild(btn);
    });
  }

  function createCardElement(item) {
    var ver = item.verification || "";
    var card = document.createElement("article");
    card.className = "bi-card" + (state.focusId && state.focusId === item.id ? " is-target-flash" : "");
    card.id = "intel-" + item.id;
    card.dataset.cat = item.category || "市场与货代";

    var top = document.createElement("div");
    top.className = "bi-card-top";

    var badges = document.createElement("div");
    badges.className = "bi-badges";

    if (item.category) {
      var bCat = document.createElement("span");
      bCat.className = "bi-badge is-cat";
      bCat.textContent = item.category;
      badges.appendChild(bCat);
    }

    if (ver) {
      var bVer = document.createElement("span");
      bVer.className = "bi-badge is-ver";
      bVer.dataset.tone = verificationTone(ver);
      bVer.textContent = ver;
      badges.appendChild(bVer);
    }

    if (item.serviceType === "定期正班" || item.serviceType === "包机/加班") {
      var bSvc = document.createElement("span");
      bSvc.className = "bi-badge is-service";
      bSvc.dataset.svc = item.serviceType === "包机/加班" ? "charter" : "scheduled";
      bSvc.textContent = item.serviceType;
      badges.appendChild(bSvc);
    }

    if (item.region) {
      var bReg = document.createElement("span");
      bReg.className = "bi-badge is-region";
      bReg.textContent = item.region;
      badges.appendChild(bReg);
    }

    var timeEl = document.createElement("time");
    timeEl.className = "bi-time";
    var stamp = item.publishedBjt || item.date || "";
    timeEl.setAttribute("datetime", stamp ? stamp.replace(" ", "T") + "+08:00" : "");
    timeEl.textContent = stamp ? (stamp + " BJT") : "--";

    top.append(badges, timeEl);

    var h3 = document.createElement("h3");
    h3.className = "bi-title";
    h3.textContent = item.title || "";

    var sum = document.createElement("p");
    sum.className = "bi-summary";
    sum.textContent = item.summary || "";

    card.append(top, h3, sum);

    if (item.highlight) {
      var hl = document.createElement("p");
      hl.className = "bi-highlight";
      var strong = document.createElement("strong");
      strong.textContent = item.category === "突发与异常" ? "运行提示：" : "实务看点：";
      hl.append(strong, document.createTextNode(item.highlight));
      card.appendChild(hl);
    }

    var foot = document.createElement("div");
    foot.className = "bi-card-foot";

    var leftTags = document.createElement("div");
    leftTags.className = "bi-tags-jumps";
    var codeTokens = [];
    if (Array.isArray(item.airports) && item.airports.length) {
      codeTokens.push("口岸 " + item.airports.join(" · "));
    }
    if (Array.isArray(item.carriers) && item.carriers.length) {
      codeTokens.push("航司 " + item.carriers.join(" · "));
    }
    codeTokens.forEach(function (txt) {
      var sp = document.createElement("span");
      sp.className = "bi-code-tag";
      sp.textContent = txt;
      leftTags.appendChild(sp);
    });
    if (Array.isArray(item.jumps) && item.jumps.length) {
      item.jumps.forEach(function (jp) {
        if (!jp || !jp.href || !jp.label) return;
        var ja = document.createElement("a");
        ja.className = "bi-jump-link";
        ja.href = jp.href;
        ja.textContent = jp.label + " →";
        leftTags.appendChild(ja);
      });
    }

    var srcs = document.createElement("div");
    srcs.className = "bi-sources";
    if (Array.isArray(item.sources) && item.sources.length) {
      var lead = document.createElement("span");
      lead.textContent = item.sources.length > 1 ? ("多源(" + item.sources.length + ")：") : "来源：";
      srcs.appendChild(lead);
      item.sources.forEach(function (src) {
        if (!src || !src.url) return;
        var a = document.createElement("a");
        a.className = "bi-src-link";
        a.href = src.url;
        a.target = "_blank";
        a.rel = "noopener noreferrer";
        a.textContent = (src.name || "原文") + " ↗";
        srcs.appendChild(a);
      });
    }
    foot.append(leftTags, srcs);
    card.appendChild(foot);
    return card;
  }

  function getFilteredItems() {
    return state.items.filter(function (it) {
      return matchesBaseFilters(it, false);
    });
  }

  function buildPlainBriefText(filtered) {
    var topList = filtered.slice(0, 15);
    var header = "【FRZ- Bot 空运增量快讯简报】整理于 " + (state.updatedAtBjt || "") + "（北京时间）";
    var scope = [];
    if (state.cat) scope.push(state.cat);
    if (state.region) scope.push(state.region);
    if (state.ver) scope.push(state.ver);
    if (state.q) scope.push("检索：" + state.q);
    if (scope.length) {
      header += "｜范围：" + scope.join(" / ");
    }
    var lines = [header, ""];
    topList.forEach(function (it, idx) {
      var svcPart = it.serviceType ? (" · " + it.serviceType) : "";
      var meta = "[" + (it.category || "增量") + " · " + (it.verification || "已核实") + svcPart + "]";
      var codes = (it.airports && it.airports.length) ? ("（口岸 " + it.airports.join("/") + "）") : "";
      lines.push((idx + 1) + ". " + meta + " " + it.title + codes);
      lines.push("   摘要：" + it.summary);
      if (it.highlight) {
        lines.push("   看点：" + it.highlight);
      }
    });
    lines.push("");
    lines.push("在线检索与原始出处核验：https://fengruizhi.cc/bot-intel.html" + (window.location.hash || ""));
    return lines.join("\n");
  }

  function renderFeedList(filtered) {
    var container = document.getElementById("bi-feed-container");
    var summaryEl = document.getElementById("bi-result-summary");
    var copyBtn = document.getElementById("bi-btn-copy");
    if (!container) return;
    container.textContent = "";

    var filterParts = [];
    if (state.cat) filterParts.push(state.cat);
    if (state.region) filterParts.push(state.region);
    if (state.ver) filterParts.push(state.ver);
    if (state.win && state.win !== "all") filterParts.push("时间：" + state.win);
    if (state.q) filterParts.push("关键词“" + state.q + "”");

    if (summaryEl) {
      summaryEl.textContent = "";
      var prefix = filterParts.length ? ("筛选条件 [" + filterParts.join(" · ") + "] 下共命中 ") : "当前视图共展示 ";
      var strong = document.createElement("strong");
      strong.textContent = filtered.length + " 条";
      summaryEl.append(document.createTextNode(prefix), strong, document.createTextNode(" 已核实空运增量快讯（按发布时间倒序）"));
    }

    if (copyBtn) {
      copyBtn.disabled = filtered.length === 0;
    }

    if (!filtered.length) {
      var empty = document.createElement("div");
      empty.className = "bi-empty";
      empty.textContent = "当前筛选条件下未命中增量快讯，可点击右上角“重置”查看全部已核实增量，或前往“每日新闻动态”检索全量主库。";
      container.appendChild(empty);
      return;
    }

    var groups = [];
    var groupMap = {};
    filtered.forEach(function (it) {
      // 严格以实际发布时间的日期前缀归组，杜绝跨天归组错位
      var d = (it.publishedBjt || "").slice(0, 10) || it.date || "近期";
      if (!groupMap[d]) {
        groupMap[d] = { date: d, list: [] };
        groups.push(groupMap[d]);
      }
      groupMap[d].list.push(it);
    });

    groups.forEach(function (grp) {
      var sec = document.createElement("section");
      sec.className = "bi-day-group";
      sec.setAttribute("aria-label", grp.date + " 增量快讯");

      var head = document.createElement("h2");
      head.className = "bi-day-header";
      var badge = document.createElement("span");
      badge.className = "bi-day-badge";
      badge.textContent = grp.date;
      var line = document.createElement("span");
      line.className = "bi-day-line";
      line.setAttribute("aria-hidden", "true");
      var cnt = document.createElement("span");
      cnt.className = "bi-day-count";
      cnt.textContent = grp.list.length + " 条增量";
      head.append(badge, line, cnt);

      var stack = document.createElement("div");
      stack.className = "bi-cards-stack";
      grp.list.forEach(function (it) {
        stack.appendChild(createCardElement(it));
      });
      sec.append(head, stack);
      container.appendChild(sec);
    });
  }

  function renderAll() {
    var qInput = document.getElementById("bi-search-input");
    var regSel = document.getElementById("bi-region-select");
    var verSel = document.getElementById("bi-ver-select");
    var winSel = document.getElementById("bi-window-select");

    if (qInput && qInput.value !== state.q) qInput.value = state.q;
    if (regSel) {
      var hasReg = Array.prototype.some.call(regSel.options, function (o) { return o.value === state.region; });
      regSel.value = hasReg ? state.region : "";
    }
    if (verSel) {
      var hasVer = Array.prototype.some.call(verSel.options, function (o) { return o.value === state.ver; });
      verSel.value = hasVer ? state.ver : "";
    }
    if (winSel) {
      var hasWin = Array.prototype.some.call(winSel.options, function (o) { return o.value === state.win; });
      if (!hasWin) state.win = "all";
      winSel.value = state.win;
    }

    renderCategoryBar();
    var filtered = getFilteredItems();
    renderFeedList(filtered);
    if (state.focusId) {
      var targetEl = document.getElementById("intel-" + state.focusId);
      if (targetEl) {
        setTimeout(function () {
          targetEl.scrollIntoView({ behavior: "smooth", block: "center" });
        }, 60);
      }
    }
  }

  function init() {
    syncMobileNavMask();

    var data = window.BOT_NEWS_DATA || {};
    var dailyData = window.DAILY_CARGO_NEWS || {};
    var dailyItems = Array.isArray(dailyData.items) ? dailyData.items : [];

    var rawItems = Array.isArray(data.items) ? data.items.filter(isPublishableItem) : [];
    rawItems.forEach(function (it) {
      it._ts = parseBjtSec(it.publishedBjt || it.date);
    });

    // 前端实时动态去重：一旦某条增量已被每日新闻主库收录，打开页面即自动隐藏
    var liveAutoHidden = 0;
    state.items = rawItems.filter(function (it) {
      if (isDuplicatedInDailyNews(it, dailyItems)) {
        liveAutoHidden += 1;
        return false;
      }
      return true;
    });
    state.items.sort(function (a, b) { return (b._ts || 0) - (a._ts || 0); });

    state.stats = data.stats || {};
    state.updatedAtBjt = data.updatedAtBjt || "";
    state.liveAutoHidden = liveAutoHidden;
    var parsedUtc = data.updatedAtUtc ? Date.parse(data.updatedAtUtc) : NaN;
    state.updatedTs = isFinite(parsedUtc) ? Math.floor(parsedUtc / 1000) : parseBjtSec(state.updatedAtBjt);

    var kept = state.items.length;
    var baseHidden = state.stats.baselineDedupHidden != null
      ? state.stats.baselineDedupHidden
      : (state.stats.hiddenAsDuplicate || 0);
    var totalHidden = baseHidden + liveAutoHidden;

    var elHealthPill = document.getElementById("bi-kpi-health");
    var elHealthText = document.getElementById("bi-kpi-health-text");
    var elLiveDot = document.getElementById("bi-live-dot");
    var elUpdated = document.getElementById("bi-kpi-updated");
    var elShown = document.getElementById("bi-kpi-shown");
    var elHidden = document.getElementById("bi-kpi-hidden");

    var nowSec = Math.floor(Date.now() / 1000);
    var maxFreshSec = ((data.maxFreshnessHours || 36) * 3600);
    var ageSec = state.updatedTs ? Math.max(0, nowSec - state.updatedTs) : Infinity;
    var isStale = !state.updatedTs || (ageSec > maxFreshSec);
    if (elHealthPill && elHealthText) {
      elHealthPill.classList.toggle("is-warn", isStale);
      if (elLiveDot) elLiveDot.classList.toggle("is-warn", isStale);
      if (isStale) {
        var ageH = isFinite(ageSec) ? Math.floor(ageSec / 3600) : 0;
        elHealthText.textContent = state.updatedTs ? ("增量快照待刷新（距今 " + ageH + "h）") : "状态待核查";
      } else {
        elHealthText.textContent = dailyItems.length
          ? "已核实增量 · 主库实时去重"
          : "已核实增量快照";
      }
    }

    if (elUpdated) elUpdated.textContent = (state.updatedAtBjt || "--") + " BJT";
    if (elShown) elShown.textContent = kept + " 条";
    if (elHidden) elHidden.textContent = totalHidden + " 条" + (liveAutoHidden > 0 ? ("（含实时隐藏 " + liveAutoHidden + "）") : "");

    parseHashToState();

    var qInput = document.getElementById("bi-search-input");
    var regSel = document.getElementById("bi-region-select");
    var verSel = document.getElementById("bi-ver-select");
    var winSel = document.getElementById("bi-window-select");
    var resetBtn = document.getElementById("bi-btn-reset");
    var shareBtn = document.getElementById("bi-btn-share");
    var copyBtn = document.getElementById("bi-btn-copy");
    var drawer = document.getElementById("bi-copy-drawer");
    var drawerClose = document.getElementById("bi-copy-close");
    var textarea = document.getElementById("bi-copy-textarea");

    if (qInput) {
      qInput.addEventListener("input", function () {
        state.q = qInput.value.trim();
        state.focusId = "";
        if (drawer) drawer.hidden = true;
        syncStateToHash();
        renderAll();
      });
    }
    if (regSel) {
      regSel.addEventListener("change", function () {
        state.region = regSel.value;
        state.focusId = "";
        if (drawer) drawer.hidden = true;
        syncStateToHash();
        renderAll();
      });
    }
    if (verSel) {
      verSel.addEventListener("change", function () {
        state.ver = verSel.value;
        state.focusId = "";
        if (drawer) drawer.hidden = true;
        syncStateToHash();
        renderAll();
      });
    }
    if (winSel) {
      winSel.addEventListener("change", function () {
        state.win = winSel.value;
        state.focusId = "";
        if (drawer) drawer.hidden = true;
        syncStateToHash();
        renderAll();
      });
    }
    if (resetBtn) {
      resetBtn.addEventListener("click", function () {
        state.q = "";
        state.cat = "";
        state.region = "";
        state.ver = "";
        state.win = "all";
        state.focusId = "";
        if (drawer) drawer.hidden = true;
        syncStateToHash();
        renderAll();
      });
    }
    if (shareBtn) {
      shareBtn.addEventListener("click", function () {
        syncStateToHash();
        var shareUrl = "https://fengruizhi.cc/bot-intel.html" + (window.location.hash || "");
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(shareUrl).then(function () {
            showToast("已复制当前筛选分享链接");
          }).catch(function () {
            if (textarea && drawer) {
              textarea.value = shareUrl;
              drawer.hidden = false;
              textarea.select();
            }
          });
        } else if (textarea && drawer) {
          textarea.value = shareUrl;
          drawer.hidden = false;
          textarea.select();
        }
      });
    }
    if (copyBtn) {
      copyBtn.addEventListener("click", function () {
        var filtered = getFilteredItems();
        if (!filtered.length) return;
        var text = buildPlainBriefText(filtered);
        if (textarea) textarea.value = text;
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(text).then(function () {
            showToast("已复制 " + Math.min(15, filtered.length) + " 条纯文本增量简报");
          }).catch(function () {
            if (drawer) {
              drawer.hidden = false;
              if (textarea) textarea.select();
            }
          });
        } else if (drawer) {
          drawer.hidden = false;
          if (textarea) textarea.select();
        }
      });
    }
    if (drawerClose && drawer) {
      drawerClose.addEventListener("click", function () {
        drawer.hidden = true;
      });
    }

    var catBar = document.getElementById("bi-cat-bar");
    if (catBar) {
      var syncMask = function () {
        var atEnd = catBar.scrollWidth <= catBar.clientWidth + 3 || catBar.scrollLeft + catBar.clientWidth >= catBar.scrollWidth - 4;
        catBar.classList.toggle("is-at-end", atEnd);
      };
      catBar.addEventListener("scroll", syncMask, { passive: true });
      window.addEventListener("resize", syncMask);
      setTimeout(syncMask, 60);
    }

    var mobileToggle = document.getElementById("bi-mobile-filter-toggle");
    var subFilters = document.getElementById("bi-sub-filters");
    var mobileArrow = document.getElementById("bi-mobile-filter-arrow");
    if (mobileToggle && subFilters) {
      mobileToggle.addEventListener("click", function () {
        var collapsed = subFilters.classList.toggle("is-mobile-collapsed");
        mobileToggle.setAttribute("aria-expanded", collapsed ? "false" : "true");
        if (mobileArrow) mobileArrow.textContent = collapsed ? "展开 ▾" : "收起 ▴";
      });
    }

    window.addEventListener("hashchange", function () {
      parseHashToState();
      renderAll();
    });

    renderAll();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
