/* Bot 增量快讯前端交互（纯静态零依赖，URL Hash 双向状态恢复，与 daily-news.js 完全独立） */
(function () {
  "use strict";

  var BOT_ORDER = [
    "me-airspace",
    "x-aircargo",
    "linkedin",
    "aircargo-morning",
    "acnews-loadstar",
    "x-aviation7"
  ];

  var CATEGORY_ORDER = [
    "突发与异常",
    "航线与运力",
    "航司与机队",
    "机场与口岸",
    "GHA 与货站",
    "海关与合规",
    "市场与货代"
  ];

  var REGION_ORDER = [
    "中国与亚太",
    "欧洲",
    "北美",
    "中东与中亚",
    "拉美",
    "非洲",
    "全球"
  ];

  var VERIFICATION_ORDER = ["官方证实", "媒体报道"];
  var PUBLISHABLE_VERIFICATION = { "官方证实": true, "媒体报道": true };

  var state = {
    q: "",
    bot: "",
    cat: "",
    region: "",
    ver: "",
    focusId: "",
    items: [],
    bots: [],
    botNameById: {},
    stats: {},
    updatedAtBjt: ""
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

  function parseBjtTs(text) {
    var m = String(text || "").match(/^(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{2}):(\d{2}))?/);
    if (!m) return 0;
    var iso = m[1] + "-" + m[2] + "-" + m[3] + "T" + (m[4] || "00") + ":" + (m[5] || "00") + ":00+08:00";
    var ts = Date.parse(iso);
    return isFinite(ts) ? ts : 0;
  }

  function isPublishableItem(item) {
    return Boolean(item && PUBLISHABLE_VERIFICATION[item.verification]);
  }

  function verificationTone(ver) {
    if (ver === "媒体报道") return "media";
    return "ok";
  }

  function parseHashToState() {
    var raw = (window.location.hash || "").replace(/^#/, "");
    if (!raw) {
      state.q = "";
      state.bot = "";
      state.cat = "";
      state.region = "";
      state.ver = "";
      state.focusId = "";
      return true;
    }
    if (raw.indexOf("=") === -1) {
      return false;
    }
    var params = new URLSearchParams(raw);
    state.q = (params.get("q") || "").trim();
    state.bot = (params.get("bot") || "").trim();
    state.cat = (params.get("cat") || "").trim();
    state.region = (params.get("region") || "").trim();
    state.ver = (params.get("ver") || "").trim();
    if (state.ver && !PUBLISHABLE_VERIFICATION[state.ver]) state.ver = "";
    state.focusId = (params.get("id") || "").trim();
    return true;
  }

  function syncStateToHash() {
    var params = new URLSearchParams();
    if (state.q) params.set("q", state.q);
    if (state.bot) params.set("bot", state.bot);
    if (state.cat) params.set("cat", state.cat);
    if (state.region) params.set("region", state.region);
    if (state.ver) params.set("ver", state.ver);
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

  function itemHasBot(item, botId) {
    if (!botId) return true;
    var ids = Array.isArray(item.botIds) ? item.botIds : [];
    if (ids.indexOf(botId) !== -1) return true;
    var names = Array.isArray(item.bots) ? item.bots : [];
    var botName = state.botNameById[botId] || "";
    return Boolean(botName && names.indexOf(botName) !== -1);
  }

  function matchesBaseFilters(item, ignore) {
    ignore = ignore || {};
    if (!ignore.bot && state.bot && !itemHasBot(item, state.bot)) return false;
    if (!ignore.cat && state.cat && item.category !== state.cat) return false;
    if (!ignore.region && state.region && item.region !== state.region) return false;
    if (!ignore.ver && state.ver && item.verification !== state.ver) return false;

    if (state.q) {
      var tokens = state.q.toLowerCase().split(/\s+/).filter(Boolean);
      var hay = [
        item.title || "",
        item.summary || "",
        item.category || "",
        item.region || "",
        item.verification || "",
        (item.bots || []).join(" "),
        (item.sources || []).map(function (s) { return s.name || ""; }).join(" ")
      ].join(" ").toLowerCase();
      for (var t = 0; t < tokens.length; t++) {
        if (hay.indexOf(tokens[t]) === -1) return false;
      }
    }
    return true;
  }

  function uniqueOrdered(values, preferred) {
    var seen = {};
    var out = [];
    (preferred || []).forEach(function (v) {
      if (values.indexOf(v) !== -1 && !seen[v]) {
        seen[v] = true;
        out.push(v);
      }
    });
    values.forEach(function (v) {
      if (v && !seen[v]) {
        seen[v] = true;
        out.push(v);
      }
    });
    return out;
  }

  function fillSelect(selectEl, allLabel, values, current) {
    if (!selectEl) return;
    var keep = current || "";
    selectEl.textContent = "";
    var allOpt = document.createElement("option");
    allOpt.value = "";
    allOpt.textContent = allLabel;
    selectEl.appendChild(allOpt);
    values.forEach(function (v) {
      var opt = document.createElement("option");
      opt.value = v;
      opt.textContent = v;
      selectEl.appendChild(opt);
    });
    var has = Array.prototype.some.call(selectEl.options, function (o) { return o.value === keep; });
    selectEl.value = has ? keep : "";
    return selectEl.value;
  }

  function renderChipBar(barId, entries, activeKey, onPick) {
    var bar = document.getElementById(barId);
    if (!bar) return;
    bar.textContent = "";
    entries.forEach(function (entry) {
      var btn = document.createElement("button");
      btn.type = "button";
      btn.className = "bi-chip" + (activeKey === entry.key ? " is-active" : "");
      btn.setAttribute("role", "tab");
      btn.setAttribute("aria-selected", activeKey === entry.key ? "true" : "false");
      btn.dataset.key = entry.key;

      var lbl = document.createElement("span");
      lbl.textContent = entry.label;
      var badge = document.createElement("span");
      badge.className = "bi-chip-count";
      badge.textContent = String(entry.count || 0);
      btn.append(lbl, badge);
      btn.addEventListener("click", function () {
        onPick(entry.key);
      });
      bar.appendChild(btn);
    });
  }

  function renderBotBar() {
    var counts = { "": 0 };
    state.bots.forEach(function (b) { counts[b.id] = 0; });
    state.items.forEach(function (it) {
      if (!matchesBaseFilters(it, { bot: true })) return;
      counts[""] += 1;
      state.bots.forEach(function (b) {
        if (itemHasBot(it, b.id)) counts[b.id] += 1;
      });
    });

    var entries = [{ key: "", label: "全部", count: counts[""] || 0 }];
    state.bots.forEach(function (b) {
      entries.push({ key: b.id, label: b.name, count: counts[b.id] || 0 });
    });
    renderChipBar("bi-bot-bar", entries, state.bot, function (key) {
      state.bot = key;
      state.focusId = "";
      syncStateToHash();
      renderAll();
    });
  }

  function renderCategoryBar() {
    var present = [];
    state.items.forEach(function (it) {
      if (it.category && present.indexOf(it.category) === -1) present.push(it.category);
    });
    var cats = uniqueOrdered(present, CATEGORY_ORDER);
    var counts = { "": 0 };
    cats.forEach(function (c) { counts[c] = 0; });
    state.items.forEach(function (it) {
      if (!matchesBaseFilters(it, { cat: true })) return;
      counts[""] += 1;
      if (counts[it.category] !== undefined) counts[it.category] += 1;
    });
    var entries = [{ key: "", label: "全部板块", count: counts[""] || 0 }];
    cats.forEach(function (c) {
      entries.push({ key: c, label: c, count: counts[c] || 0 });
    });
    renderChipBar("bi-cat-bar", entries, state.cat, function (key) {
      state.cat = key;
      state.focusId = "";
      syncStateToHash();
      renderAll();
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

    (item.bots || []).forEach(function (name) {
      var bBot = document.createElement("span");
      bBot.className = "bi-badge is-bot";
      bBot.textContent = name;
      badges.appendChild(bBot);
    });

    if (item.category) {
      var bCat = document.createElement("span");
      bCat.className = "bi-badge is-cat";
      bCat.textContent = item.category;
      badges.appendChild(bCat);
    }

    if (item.region) {
      var bReg = document.createElement("span");
      bReg.className = "bi-badge is-region";
      bReg.textContent = item.region;
      badges.appendChild(bReg);
    }

    if (ver) {
      var bVer = document.createElement("span");
      bVer.className = "bi-badge is-ver";
      bVer.dataset.tone = verificationTone(ver);
      bVer.textContent = ver;
      badges.appendChild(bVer);
    }

    var timeEl = document.createElement("time");
    timeEl.className = "bi-time";
    var stamp = item.publishedBjt || item.date || "";
    timeEl.setAttribute("datetime", stamp ? stamp.replace(" ", "T") + "+08:00" : "");
    timeEl.textContent = stamp ? (stamp + " 北京时间") : "北京时间待补";

    top.append(badges, timeEl);

    var h3 = document.createElement("h3");
    h3.className = "bi-title";
    h3.textContent = item.title || "";

    var sum = document.createElement("p");
    sum.className = "bi-summary";
    sum.textContent = item.summary || "";

    card.append(top, h3, sum);

    var foot = document.createElement("div");
    foot.className = "bi-card-foot";
    var srcs = document.createElement("div");
    srcs.className = "bi-sources";
    if (Array.isArray(item.sources) && item.sources.length) {
      var lead = document.createElement("span");
      lead.textContent = item.sources.length > 1 ? ("出处（" + item.sources.length + "）：") : "出处：";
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
    foot.appendChild(srcs);
    card.appendChild(foot);
    return card;
  }

  function getFilteredItems() {
    return state.items.filter(function (it) {
      return matchesBaseFilters(it, {});
    });
  }

  function emptyMessage(filtered) {
    if (filtered.length) return "";
    if (state.bot) {
      var botName = state.botNameById[state.bot] || "该 Bot";
      var botTotal = state.items.filter(function (it) { return itemHasBot(it, state.bot); }).length;
      if (botTotal === 0) {
        return "「" + botName + "」本期没有可上站的增量条目。未获官方或主流媒体证实的线索不会发布，可切换其他 Bot 或点击“重置”查看全部已证实增量。";
      }
    }
    return "当前筛选条件下没有匹配的增量快讯，可点击“重置”查看全部 Bot 增量情报。";
  }

  function renderFeedList(filtered) {
    var container = document.getElementById("bi-feed-container");
    var summaryEl = document.getElementById("bi-result-summary");
    if (!container) return;
    container.textContent = "";

    var filterParts = [];
    if (state.bot) filterParts.push(state.botNameById[state.bot] || state.bot);
    if (state.cat) filterParts.push(state.cat);
    if (state.region) filterParts.push(state.region);
    if (state.ver) filterParts.push(state.ver);
    if (state.q) filterParts.push("关键词“" + state.q + "”");

    if (summaryEl) {
      summaryEl.textContent = "";
      var prefix = filterParts.length ? ("筛选条件 [" + filterParts.join(" · ") + "] 下共命中 ") : "当前视图共展示 ";
      var strong = document.createElement("strong");
      strong.textContent = filtered.length + " 条";
      summaryEl.append(document.createTextNode(prefix), strong, document.createTextNode(" 增量快讯（按北京时间倒序）"));
    }

    if (!filtered.length) {
      var empty = document.createElement("div");
      empty.className = "bi-empty";
      empty.textContent = emptyMessage(filtered);
      container.appendChild(empty);
      return;
    }

    var groups = [];
    var groupMap = {};
    filtered.forEach(function (it) {
      var d = it.date || (it.publishedBjt || "").slice(0, 10) || "近期";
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
    var catSel = document.getElementById("bi-cat-select");
    var regSel = document.getElementById("bi-region-select");
    var verSel = document.getElementById("bi-ver-select");

    if (qInput && qInput.value !== state.q) qInput.value = state.q;
    if (catSel) state.cat = fillSelect(catSel, "全部板块", uniqueOrdered(
      state.items.map(function (it) { return it.category; }).filter(Boolean),
      CATEGORY_ORDER
    ), state.cat);
    if (regSel) state.region = fillSelect(regSel, "全部区域", uniqueOrdered(
      state.items.map(function (it) { return it.region; }).filter(Boolean),
      REGION_ORDER
    ), state.region);
    if (verSel) state.ver = fillSelect(verSel, "全部核验状态", uniqueOrdered(
      state.items.map(function (it) { return it.verification; }).filter(Boolean),
      VERIFICATION_ORDER
    ), state.ver);

    if (state.bot && !state.botNameById[state.bot]) state.bot = "";

    renderBotBar();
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

  function orderedBots(rawBots) {
    var byId = {};
    (rawBots || []).forEach(function (b) {
      if (b && b.id) byId[b.id] = b;
    });
    var out = [];
    BOT_ORDER.forEach(function (id) {
      if (byId[id]) {
        out.push(byId[id]);
        delete byId[id];
      }
    });
    Object.keys(byId).forEach(function (id) {
      out.push(byId[id]);
    });
    return out;
  }

  function init() {
    syncMobileNavMask();

    var data = window.BOT_NEWS_DATA || {};
    state.items = Array.isArray(data.items) ? data.items.filter(isPublishableItem) : [];
    state.items.forEach(function (it) {
      it._ts = parseBjtTs(it.publishedBjt || it.date);
    });
    state.items.sort(function (a, b) { return (b._ts || 0) - (a._ts || 0); });
    state.bots = orderedBots(data.bots);
    state.botNameById = {};
    state.bots.forEach(function (b) {
      state.botNameById[b.id] = b.name || b.id;
    });
    state.stats = data.stats || {};
    state.updatedAtBjt = data.updatedAtBjt || "";

    var kept = state.items.length;
    var hidden = state.stats.hiddenAsDuplicate != null ? state.stats.hiddenAsDuplicate : 0;
    var unverified = state.stats.filteredUnverified != null ? state.stats.filteredUnverified : 0;

    var elUpdated = document.getElementById("bi-kpi-updated");
    var elShown = document.getElementById("bi-kpi-shown");
    var elHidden = document.getElementById("bi-kpi-hidden");
    var elUnverified = document.getElementById("bi-kpi-unverified");
    var elNote = document.getElementById("bi-dedup-note");
    if (elUpdated) elUpdated.textContent = (state.updatedAtBjt || "--") + " 北京时间";
    if (elShown) elShown.textContent = kept + " 条增量";
    if (elHidden) elHidden.textContent = hidden + " 条重复";
    if (elUnverified) elUnverified.textContent = unverified + " 条未核实";
    if (elNote) {
      elNote.textContent = "当前展示 " + kept + " 条经官方或主流媒体证实的增量，已自动隐藏 " + hidden + " 条与每日新闻重复条目，并剔除 " + unverified + " 条未核实线索。未核实线索不上站。";
    }

    parseHashToState();
    syncStateToHash();

    var qInput = document.getElementById("bi-search-input");
    var catSel = document.getElementById("bi-cat-select");
    var regSel = document.getElementById("bi-region-select");
    var verSel = document.getElementById("bi-ver-select");
    var resetBtn = document.getElementById("bi-btn-reset");
    var shareBtn = document.getElementById("bi-btn-share");

    if (qInput) {
      qInput.addEventListener("input", function () {
        state.q = qInput.value.trim();
        state.focusId = "";
        syncStateToHash();
        renderAll();
      });
    }
    if (catSel) {
      catSel.addEventListener("change", function () {
        state.cat = catSel.value;
        state.focusId = "";
        syncStateToHash();
        renderAll();
      });
    }
    if (regSel) {
      regSel.addEventListener("change", function () {
        state.region = regSel.value;
        state.focusId = "";
        syncStateToHash();
        renderAll();
      });
    }
    if (verSel) {
      verSel.addEventListener("change", function () {
        state.ver = verSel.value;
        state.focusId = "";
        syncStateToHash();
        renderAll();
      });
    }
    if (resetBtn) {
      resetBtn.addEventListener("click", function () {
        state.q = "";
        state.bot = "";
        state.cat = "";
        state.region = "";
        state.ver = "";
        state.focusId = "";
        syncStateToHash();
        renderAll();
      });
    }
    if (shareBtn) {
      shareBtn.addEventListener("click", function () {
        syncStateToHash();
        var shareUrl = window.location.href.split("#")[0] + (window.location.hash || "");
        var toast = document.getElementById("bi-toast");
        function show(msg) {
          if (!toast) return;
          toast.textContent = msg;
          toast.hidden = false;
          clearTimeout(show._timer);
          show._timer = setTimeout(function () { toast.hidden = true; }, 2800);
        }
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(shareUrl).then(function () {
            show("已复制当前筛选分享链接");
          }).catch(function () {
            show("请手动复制地址栏链接");
          });
        } else {
          show("请手动复制地址栏链接");
        }
      });
    }

    ["bi-bot-bar", "bi-cat-bar"].forEach(function (id) {
      var bar = document.getElementById(id);
      if (!bar) return;
      var syncMask = function () {
        var atEnd = bar.scrollWidth <= bar.clientWidth + 3 || bar.scrollLeft + bar.clientWidth >= bar.scrollWidth - 4;
        bar.classList.toggle("is-at-end", atEnd);
      };
      bar.addEventListener("scroll", syncMask, { passive: true });
      window.addEventListener("resize", syncMask);
      setTimeout(syncMask, 60);
    });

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
      syncStateToHash();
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
