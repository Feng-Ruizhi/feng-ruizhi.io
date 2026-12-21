/* 全球空运每日动态前端交互脚本（纯静态零依赖，支持 URL Hash 双向状态恢复、按月异步归档与纯文本简报复制） */
(function () {
  "use strict";

  var CATEGORIES = [
    { key: "", label: "全部动态" },
    { key: "突发与异常", label: "突发与异常" },
    { key: "航线与运力", label: "航线与运力" },
    { key: "航司与机队", label: "航司与机队" },
    { key: "机场与口岸", label: "机场与口岸" },
    { key: "GHA 与货站", label: "GHA 与货站" },
    { key: "海关与合规", label: "海关与合规" },
    { key: "市场与货代", label: "市场与货代" }
  ];

  var state = {
    q: "",
    cat: "",
    region: "",
    status: "",
    win: "all",
    focusId: "",
    activeItems: [],
    archiveByMonth: {},
    archiveLoaded: {},
    updatedTs: 0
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

  function statusTone(statusTag) {
    if (statusTag === "社媒线索/待核") return "social";
    if (statusTag === "运行预警") return "warn";
    if (statusTag === "意向/规划") return "plan";
    if (statusTag === "数据/财报") return "data";
    return "ok";
  }

  function isSafeHttpUrl(rawUrl) {
    var u = String(rawUrl || "").trim();
    if (!/^https?:\/\/[^/\s]+/i.test(u)) return false;
    try {
      var parsed = new URL(u);
      return parsed.protocol === "http:" || parsed.protocol === "https:";
    } catch (_e) {
      return false;
    }
  }

  function isSafeSiteJumpHref(rawHref) {
    var h = String(rawHref || "").trim();
    if (!h) return false;
    if (/^https?:\/\//i.test(h)) return isSafeHttpUrl(h);
    if (/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(h) || h.indexOf("//") === 0) return false;
    return true;
  }

  function parseHashToState() {
    var raw = (window.location.hash || "").replace(/^#/, "");
    if (!raw) {
      state.q = "";
      state.cat = "";
      state.region = "";
      state.status = "";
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
    state.status = (params.get("status") || "").trim();
    state.focusId = (params.get("id") || "").trim();
    var w = (params.get("win") || "all").trim();
    state.win = w || "all";
    return true;
  }

  function syncStateToHash() {
    var params = new URLSearchParams();
    if (state.q) params.set("q", state.q);
    if (state.cat) params.set("cat", state.cat);
    if (state.region) params.set("region", state.region);
    if (state.status) params.set("status", state.status);
    if (state.win && state.win !== "all") params.set("win", state.win);
    if (state.focusId) params.set("id", state.focusId);

    var nextStr = params.toString();
    var curHash = (window.location.hash || "").replace(/^#/, "");
    if (!nextStr) {
      // 若当前是普通 DOM 锚点（不含 =），不要覆盖，防止跳锚点失效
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

  function getReferenceNowTs() {
    var nowSec = Math.floor(Date.now() / 1000);
    // 始终按真实当前时间衡量 24h / 3d / 7d（仅在本机系统时钟明显落后于数据生成时间时回退至数据时间戳）
    if (state.updatedTs && nowSec < state.updatedTs - 3600) {
      return state.updatedTs;
    }
    return nowSec;
  }

  function getCurrentPool() {
    if (state.win.indexOf("month:") === 0) {
      var monthKey = state.win.slice(6);
      if (Array.isArray(state.archiveByMonth[monthKey]) && state.archiveByMonth[monthKey].length) {
        return state.archiveByMonth[monthKey];
      }
    }
    return state.activeItems;
  }

  function matchesBaseFilters(item, ignoreCat) {
    var refTs = getReferenceNowTs();
    if (state.win === "24h" && (item.pubTs || 0) < refTs - 24 * 3600) return false;
    if (state.win === "3d" && (item.pubTs || 0) < refTs - 72 * 3600) return false;
    if (state.win === "7d" && (item.pubTs || 0) < refTs - 7 * 24 * 3600) return false;
    if (state.win.indexOf("month:") === 0) {
      var targetMonth = state.win.slice(6);
      if ((item.publishedDate || "").slice(0, 7) !== targetMonth) return false;
    }

    if (!ignoreCat && state.cat && item.category !== state.cat) return false;
    if (state.region && item.region !== state.region) return false;
    if (state.status) {
      if (state.status.indexOf("svc:") === 0) {
        if ((item.serviceType || "") !== state.status.slice(4)) return false;
      } else if (item.statusTag !== state.status) {
        return false;
      }
    }

    if (state.q) {
      var tokens = state.q.toLowerCase().split(/\s+/).filter(Boolean);
      var hay = [
        item.title || "",
        item.rawTitle || "",
        item.summary || "",
        item.highlight || "",
        item.category || "",
        item.region || "",
        item.statusTag || "",
        item.serviceType || "",
        (item.airports || []).join(" "),
        (item.carriers || []).join(" "),
        (item.ghas || []).join(" "),
        (item.sources || []).map(function (s) { return s.name || ""; }).join(" ")
      ].join(" ").toLowerCase();

      for (var t = 0; t < tokens.length; t++) {
        if (hay.indexOf(tokens[t]) === -1) return false;
      }
    }
    return true;
  }

  function showToast(msg) {
    var el = document.getElementById("dn-toast");
    if (!el) return;
    el.textContent = msg;
    el.hidden = false;
    clearTimeout(showToast._timer);
    showToast._timer = setTimeout(function () {
      el.hidden = true;
    }, 3200);
  }

  function renderCategoryBar() {
    var bar = document.getElementById("dn-cat-bar");
    if (!bar) return;
    bar.textContent = "";

    var counts = { "": 0 };
    CATEGORIES.forEach(function (c) {
      if (c.key) counts[c.key] = 0;
    });

    var pool = getCurrentPool();
    pool.forEach(function (it) {
      if (matchesBaseFilters(it, true)) {
        counts[""] += 1;
        if (counts[it.category] !== undefined) {
          counts[it.category] += 1;
        }
      }
    });

    CATEGORIES.forEach(function (c) {
      var btn = document.createElement("button");
      btn.type = "button";
      btn.className = "dn-cat-chip" + (state.cat === c.key ? " is-active" : "");
      btn.setAttribute("role", "tab");
      btn.setAttribute("aria-selected", state.cat === c.key ? "true" : "false");
      btn.dataset.cat = c.key;

      var lbl = document.createElement("span");
      lbl.textContent = c.label;

      var badge = document.createElement("span");
      badge.className = "dn-cat-count";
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
    var card = document.createElement("article");
    card.className = "dn-card" + (state.focusId && state.focusId === item.id ? " is-target-flash" : "");
    card.id = "news-" + item.id;
    card.dataset.cat = item.category || "市场与货代";
    var isSocialLead = Boolean(item.isSocialLead || item.statusTag === "社媒线索/待核");
    if (isSocialLead) {
      card.dataset.socialLead = "1";
    } else if (item.statusTag === "运行预警") {
      card.dataset.alert = "1";
    }

    var top = document.createElement("div");
    top.className = "dn-card-top";

    var badges = document.createElement("div");
    badges.className = "dn-badges";

    var bCat = document.createElement("span");
    bCat.className = "dn-badge is-cat";
    bCat.textContent = item.category || "行业动态";
    badges.appendChild(bCat);

    var bStatus = document.createElement("span");
    bStatus.className = "dn-badge is-status";
    bStatus.dataset.tone = statusTone(item.statusTag);
    bStatus.textContent = item.statusTag || "已生效/实飞";
    badges.appendChild(bStatus);

    if (item.serviceType === "定期正班" || item.serviceType === "包机/加班") {
      var bSvc = document.createElement("span");
      bSvc.className = "dn-badge is-service";
      bSvc.dataset.svc = item.serviceType === "包机/加班" ? "charter" : "scheduled";
      bSvc.textContent = item.serviceType;
      badges.appendChild(bSvc);
    }

    if (item.region) {
      var bReg = document.createElement("span");
      bReg.className = "dn-badge is-region";
      bReg.textContent = item.region;
      badges.appendChild(bReg);
    }

    var timeEl = document.createElement("time");
    timeEl.className = "dn-time";
    timeEl.setAttribute("datetime", item.publishedUtc || item.publishedDate || "");
    timeEl.textContent = (item.publishedBjt || item.publishedDate || "") + " BJT";

    top.append(badges, timeEl);

    var h3 = document.createElement("h3");
    h3.className = "dn-title";
    h3.textContent = item.title || item.rawTitle || "";

    var sum = document.createElement("p");
    sum.className = "dn-summary";
    sum.textContent = item.summary || "";

    card.append(top, h3, sum);

    if (item.highlight) {
      var hl = document.createElement("p");
      hl.className = "dn-highlight";
      var strong = document.createElement("strong");
      strong.textContent = isSocialLead ? "线索待核：" : (item.statusTag === "运行预警" ? "运行提示：" : "实务看点：");
      hl.append(strong, document.createTextNode(item.highlight));
      card.appendChild(hl);
    }

    var foot = document.createElement("div");
    foot.className = "dn-card-foot";

    var leftTags = document.createElement("div");
    leftTags.className = "dn-tags-jumps";

    var codeTokens = [];
    if (Array.isArray(item.airports) && item.airports.length) {
      codeTokens.push("口岸 " + item.airports.join(" · "));
    }
    if (Array.isArray(item.carriers) && item.carriers.length) {
      codeTokens.push("航司 " + item.carriers.join(" · "));
    }
    if (Array.isArray(item.ghas) && item.ghas.length) {
      codeTokens.push("GHA " + item.ghas.join(" · "));
    }

    codeTokens.forEach(function (txt) {
      var sp = document.createElement("span");
      sp.className = "dn-code-tag";
      sp.textContent = txt;
      leftTags.appendChild(sp);
    });

    if (Array.isArray(item.jumps) && item.jumps.length) {
      item.jumps.forEach(function (jp) {
        if (!jp || !jp.href || !jp.label || !isSafeSiteJumpHref(jp.href)) return;
        var a = document.createElement("a");
        a.className = "dn-jump-link";
        a.href = jp.href;
        a.textContent = jp.label + " →";
        leftTags.appendChild(a);
      });
    }

    var rightSrcs = document.createElement("div");
    rightSrcs.className = "dn-sources";
    var validSources = Array.isArray(item.sources)
      ? item.sources.filter(function (s) { return s && isSafeHttpUrl(s.url); })
      : [];
    if (validSources.length) {
      var srcLead = document.createElement("span");
      var totalSrc = validSources.length;
      var indepSrc = Math.min(totalSrc, item.independentSourceCount || totalSrc);
      if (isSocialLead) {
        srcLead.textContent = "社媒线索源：";
      } else if (indepSrc >= 2) {
        srcLead.textContent = "多源印证(" + totalSrc + ")：";
      } else if (totalSrc >= 2) {
        srcLead.className = "dn-src-lead-repost";
        srcLead.title = "多平台同源电报或门户转载，计为 1 个独立信源";
        srcLead.textContent = "同源转载(" + totalSrc + ")：";
      } else {
        srcLead.textContent = "来源：";
      }
      rightSrcs.appendChild(srcLead);

      validSources.forEach(function (src) {
        var sa = document.createElement("a");
        sa.className = "dn-src-link" + (src.social ? " is-social-src" : "");
        sa.href = String(src.url).trim();
        sa.target = "_blank";
        sa.rel = "noopener noreferrer";
        sa.textContent = (src.name || "原文") + " ↗";
        rightSrcs.appendChild(sa);
      });
    }

    foot.append(leftTags, rightSrcs);
    card.appendChild(foot);
    return card;
  }

  function getFilteredItems() {
    return getCurrentPool().filter(function (it) {
      return matchesBaseFilters(it, false);
    });
  }

  function renderFeedList(filtered) {
    var container = document.getElementById("dn-feed-container");
    var summaryEl = document.getElementById("dn-result-summary");
    var copyBtn = document.getElementById("dn-btn-copy");
    if (!container) return;

    container.textContent = "";

    var filterParts = [];
    if (state.cat) filterParts.push(state.cat);
    if (state.region) filterParts.push(state.region);
    if (state.status) filterParts.push(state.status.indexOf("svc:") === 0 ? ("班型：" + state.status.slice(4)) : state.status);
    if (state.q) filterParts.push("关键词“" + state.q + "”");

    if (summaryEl) {
      summaryEl.textContent = "";
      var prefix = filterParts.length ? ("筛选条件 [" + filterParts.join(" · ") + "] 下共命中 ") : "当前视图共展示 ";
      var strong = document.createElement("strong");
      strong.textContent = filtered.length + " 条";
      summaryEl.append(document.createTextNode(prefix), strong, document.createTextNode(" 全球空运动态（按发布时间倒序）"));
    }

    if (copyBtn) {
      copyBtn.disabled = filtered.length === 0;
    }

    if (!filtered.length) {
      var empty = document.createElement("div");
      empty.className = "dn-empty";
      empty.textContent = "当前筛选条件下未命中动态，可点击右上角“重置”查看全部全球空运新闻。";
      container.appendChild(empty);
      return;
    }

    // 按日期分组渲染
    var groups = [];
    var groupMap = {};
    filtered.forEach(function (it) {
      var d = it.publishedDate || "近期";
      if (!groupMap[d]) {
        groupMap[d] = { date: d, list: [] };
        groups.push(groupMap[d]);
      }
      groupMap[d].list.push(it);
    });

    groups.forEach(function (grp) {
      var sec = document.createElement("section");
      sec.className = "dn-day-group";
      sec.setAttribute("aria-label", grp.date + " 空运动态");

      var head = document.createElement("h2");
      head.className = "dn-day-header";

      var badge = document.createElement("span");
      badge.className = "dn-day-badge";
      badge.textContent = grp.date;

      var line = document.createElement("span");
      line.className = "dn-day-line";
      line.setAttribute("aria-hidden", "true");

      var cnt = document.createElement("span");
      cnt.className = "dn-day-count";
      cnt.textContent = grp.list.length + " 条动态";

      head.append(badge, line, cnt);

      var stack = document.createElement("div");
      stack.className = "dn-cards-stack";
      grp.list.forEach(function (it) {
        stack.appendChild(createCardElement(it));
      });

      sec.append(head, stack);
      container.appendChild(sec);
    });
  }

  function renderAll() {
    var qInput = document.getElementById("dn-search-input");
    var regSel = document.getElementById("dn-region-select");
    var stSel = document.getElementById("dn-status-select");
    var winSel = document.getElementById("dn-window-select");

    if (state.cat && !CATEGORIES.some(function (c) { return c.key === state.cat; })) {
      state.cat = "";
    }
    if (qInput && qInput.value !== state.q) qInput.value = state.q;
    if (regSel) {
      if (state.region && !Array.prototype.some.call(regSel.options, function (o) { return o.value === state.region; })) {
        state.region = "";
      }
      if (regSel.value !== state.region) regSel.value = state.region;
    }
    if (stSel) {
      if (state.status && !Array.prototype.some.call(stSel.options, function (o) { return o.value === state.status; })) {
        state.status = "";
      }
      if (stSel.value !== state.status) stSel.value = state.status;
    }
    if (winSel && winSel.value !== state.win) {
      // 如果 URL 传了未知值，回退到 all
      var hasOpt = Array.prototype.some.call(winSel.options, function (o) { return o.value === state.win; });
      if (!hasOpt) state.win = "all";
      winSel.value = state.win;
    }

    renderCategoryBar();
    var filtered = getFilteredItems();
    renderFeedList(filtered);
    if (state.focusId) {
      var targetEl = document.getElementById("news-" + state.focusId);
      if (targetEl) {
        setTimeout(function () {
          targetEl.scrollIntoView({ behavior: "smooth", block: "center" });
        }, 60);
      }
    }
  }

  function buildPlainBriefText(filtered) {
    var data = window.DAILY_CARGO_NEWS || {};
    var topList = filtered.slice(0, 15);
    var header = "【全球空运每日动态简报】更新于 " + (data.updatedAtBjt || "") + "（北京时间）";
    var scope = [];
    if (state.cat) scope.push(state.cat);
    if (state.region) scope.push(state.region);
    if (state.status) scope.push(state.status.indexOf("svc:") === 0 ? ("班型：" + state.status.slice(4)) : state.status);
    if (state.q) scope.push("检索：" + state.q);
    if (scope.length) {
      header += "｜范围：" + scope.join(" / ");
    }

    var lines = [header, ""];
    topList.forEach(function (it, idx) {
      var svcPart = it.serviceType ? (" · " + it.serviceType) : "";
      var meta = "[" + (it.category || "动态") + " · " + (it.statusTag || "实飞") + svcPart + "]";
      var codes = (it.airports && it.airports.length) ? ("（口岸 " + it.airports.join("/") + "）") : "";
      lines.push((idx + 1) + ". " + meta + " " + it.title + codes);
      lines.push("   摘要：" + it.summary);
      if (it.highlight) {
        lines.push("   看点：" + it.highlight);
      }
    });
    lines.push("");
    if (filtered.length > topList.length) {
      lines.push("（注：当前筛选共命中 " + filtered.length + " 条，简报仅摘录最新 " + topList.length + " 条）");
    }
    lines.push("在线检索与原始出处核验：https://fengruizhi.cc/daily-news.html" + (window.location.hash || ""));
    return lines.join("\n");
  }

  function nextMonthKey(ym) {
    var parts = String(ym || "").split("-");
    if (parts.length !== 2) return "";
    var y = parseInt(parts[0], 10);
    var m = parseInt(parts[1], 10);
    if (!y || !m) return "";
    m += 1;
    if (m > 12) {
      y += 1;
      m = 1;
    }
    return y + "-" + (m < 10 ? "0" + m : String(m));
  }

  function maybeLoadArchiveMonth(monthKey, probeNextForFocus) {
    if (!monthKey || state.archiveLoaded[monthKey]) {
      var loadedList = state.archiveByMonth[monthKey] || [];
      if (probeNextForFocus && state.focusId && !loadedList.some(function (x) { return x && x.id === state.focusId; })) {
        var nm = nextMonthKey(monthKey);
        var winSel = document.getElementById("dn-window-select");
        if (nm && winSel && Array.prototype.some.call(winSel.options, function (o) { return o.value === "month:" + nm; })) {
          state.win = "month:" + nm;
          maybeLoadArchiveMonth(nm, false);
          return;
        }
      }
      renderAll();
      return;
    }
    fetch("data/daily-news/" + encodeURIComponent(monthKey) + ".json")
      .then(function (r) {
        if (!r.ok) throw new Error("HTTP " + r.status);
        return r.json();
      })
      .then(function (payload) {
        state.archiveLoaded[monthKey] = true;
        var seen = {};
        var list = [];
        (payload.items || []).forEach(function (x) {
          if (x && x.id && !seen[x.id]) {
            list.push(x);
            seen[x.id] = true;
          }
        });
        list.sort(function (a, b) { return (b.pubTs || 0) - (a.pubTs || 0); });
        state.archiveByMonth[monthKey] = list;
        if (probeNextForFocus && state.focusId && !list.some(function (x) { return x && x.id === state.focusId; })) {
          var nm = nextMonthKey(monthKey);
          var winSel = document.getElementById("dn-window-select");
          if (nm && winSel && Array.prototype.some.call(winSel.options, function (o) { return o.value === "month:" + nm; })) {
            state.win = "month:" + nm;
            maybeLoadArchiveMonth(nm, false);
            return;
          }
        }
        renderAll();
      })
      .catch(function () {
        // file:// 本地直接双击时 fetch 受浏览器同源限制，锁定退回内嵌数据；线上 http(s) 保留 false 以便网络恢复后重试
        state.archiveLoaded[monthKey] = (window.location.protocol === "file:");
        state.archiveByMonth[monthKey] = state.activeItems.filter(function (x) {
          return (x.publishedDate || "").slice(0, 7) === monthKey;
        });
        renderAll();
      });
  }

  function renderViewForCurrentState() {
    if (state.focusId && state.win === "all") {
      var inActive = state.activeItems.some(function (x) { return x && x.id === state.focusId; });
      if (!inActive) {
        var m = state.focusId.match(/^(\d{4}-\d{2})-/);
        var winSel = document.getElementById("dn-window-select");
        if (m && winSel) {
          var targetVal = "month:" + m[1];
          var exists = Array.prototype.some.call(winSel.options, function (o) { return o.value === targetVal; });
          if (exists) {
            state.win = targetVal;
            maybeLoadArchiveMonth(m[1], true);
            return;
          }
          // 若首发月末已归并入次月归档且首月文件已清空，自动顺延尝试次月归档
          var nm = nextMonthKey(m[1]);
          if (nm && Array.prototype.some.call(winSel.options, function (o) { return o.value === "month:" + nm; })) {
            state.win = "month:" + nm;
            maybeLoadArchiveMonth(nm, false);
            return;
          }
        }
      }
    }
    if (state.win.indexOf("month:") === 0) {
      maybeLoadArchiveMonth(state.win.slice(6), false);
    } else {
      renderAll();
    }
  }

  function init() {
    syncMobileNavMask();

    var data = window.DAILY_CARGO_NEWS || {};
    state.activeItems = Array.isArray(data.items) ? data.items.slice() : [];
    state.activeItems.sort(function (a, b) { return (b.pubTs || 0) - (a.pubTs || 0); });
    var parsedUpdated = data.updatedAtUtc ? Date.parse(data.updatedAtUtc) : NaN;
    state.updatedTs = isFinite(parsedUpdated) ? Math.floor(parsedUpdated / 1000) : 0;

    // 填充 KPI 指标条（动态校验云端同步鲜度，避免停更仍常亮绿灯；24h 严格按真实当前时间衡量）
    var elHealthPill = document.getElementById("dn-kpi-health");
    var elHealthText = document.getElementById("dn-kpi-health-text");
    var elLiveDot = document.getElementById("dn-live-dot");
    var elUpdated = document.getElementById("dn-kpi-updated");
    var elTotal = document.getElementById("dn-kpi-total");
    var el24h = document.getElementById("dn-kpi-24h");
    var elMulti = document.getElementById("dn-kpi-multi");

    var nowSec = Math.floor(Date.now() / 1000);
    var refTs = getReferenceNowTs();
    var healthObj = data.health || {};
    var maxShiftSec = ((healthObj.maxShiftIntervalHours || 18) * 3600);
    var ageSec = state.updatedTs ? Math.max(0, nowSec - state.updatedTs) : Infinity;
    var ageHours = isFinite(ageSec) ? Math.floor(ageSec / 3600) : 0;
    var feedsOk = Number(healthObj.feedsSucceeded || 0);
    var feedsTot = Number(healthObj.feedsTotal || 0);
    var isStale = !state.updatedTs || (ageSec > maxShiftSec);
    var isDegradedFeeds = !isStale && ((feedsTot > 0 && feedsOk < Math.ceil(feedsTot * 0.75)) || (healthObj.status && healthObj.status !== "healthy"));
    var showWarn = isStale || isDegradedFeeds;
    if (elHealthPill && elHealthText) {
      elHealthPill.classList.toggle("is-warn", showWarn);
      if (elLiveDot) elLiveDot.classList.toggle("is-warn", showWarn);
      if (!state.activeItems.length) {
        elHealthText.textContent = "数据源待加载";
      } else if (isStale) {
        elHealthText.textContent = state.updatedTs
          ? ("班次同步延迟（距今 " + ageHours + "h 未更新）")
          : "同步状态待核查";
      } else if (isDegradedFeeds) {
        elHealthText.textContent = feedsTot
          ? ("部分信源受限（" + feedsOk + "/" + feedsTot + " 源接通）")
          : "部分信源受限 · 请留意更新";
      } else {
        elHealthText.textContent = feedsTot
          ? ("云端巡检正常 · " + feedsOk + "/" + feedsTot + " 源畅通")
          : "云端定时运行正常";
      }
    }

    var cnt24h = state.activeItems.filter(function (it) { return (it.pubTs || 0) >= refTs - 24 * 3600; }).length;
    var cntMulti = state.activeItems.filter(function (it) {
      var indep = it.independentSourceCount !== undefined ? it.independentSourceCount : (it.sourceCount || 1);
      return indep >= 2;
    }).length;

    if (elUpdated) elUpdated.textContent = (data.updatedAtBjt || "--") + " BJT";
    if (elTotal) elTotal.textContent = state.activeItems.length + " 条";
    if (el24h) el24h.textContent = cnt24h + " 条";
    if (elMulti) elMulti.textContent = cntMulti + " 起事件";

    // 动态注入按月归档下拉项
    var winSel = document.getElementById("dn-window-select");
    if (winSel && Array.isArray(data.archiveMonths)) {
      data.archiveMonths.forEach(function (m) {
        if (!m || !m.month) return;
        var opt = document.createElement("option");
        opt.value = "month:" + m.month;
        opt.textContent = m.month + " 月度归档（" + (m.count || 0) + " 条）";
        winSel.appendChild(opt);
      });
    }

    parseHashToState();

    var qInput = document.getElementById("dn-search-input");
    var regSel = document.getElementById("dn-region-select");
    var stSel = document.getElementById("dn-status-select");
    var resetBtn = document.getElementById("dn-btn-reset");
    var shareBtn = document.getElementById("dn-btn-share");
    var copyBtn = document.getElementById("dn-btn-copy");
    var drawer = document.getElementById("dn-copy-drawer");
    var drawerClose = document.getElementById("dn-copy-close");
    var textarea = document.getElementById("dn-copy-textarea");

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

    if (stSel) {
      stSel.addEventListener("change", function () {
        state.status = stSel.value;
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
        renderViewForCurrentState();
      });
    }

    if (resetBtn) {
      resetBtn.addEventListener("click", function () {
        state.q = "";
        state.cat = "";
        state.region = "";
        state.status = "";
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
        var shareUrl = "https://fengruizhi.cc/daily-news.html" + (window.location.hash || "");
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
            showToast("已复制 " + Math.min(15, filtered.length) + " 条纯文本动态简报");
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

    var catBarEl = document.getElementById("dn-cat-bar");
    if (catBarEl) {
      var syncCatMask = function () {
        var atEnd = catBarEl.scrollWidth <= catBarEl.clientWidth + 3 || catBarEl.scrollLeft + catBarEl.clientWidth >= catBarEl.scrollWidth - 4;
        catBarEl.classList.toggle("is-at-end", atEnd);
      };
      catBarEl.addEventListener("scroll", syncCatMask, { passive: true });
      window.addEventListener("resize", syncCatMask);
      setTimeout(syncCatMask, 60);
    }

    var mobileToggle = document.getElementById("dn-mobile-filter-toggle");
    var subFilters = document.getElementById("dn-sub-filters");
    var mobileArrow = document.getElementById("dn-mobile-filter-arrow");
    if (mobileToggle && subFilters) {
      mobileToggle.addEventListener("click", function () {
        var collapsed = subFilters.classList.toggle("is-mobile-collapsed");
        mobileToggle.setAttribute("aria-expanded", collapsed ? "false" : "true");
        if (mobileArrow) mobileArrow.textContent = collapsed ? "展开 ▾" : "收起 ▴";
      });
    }

    window.addEventListener("hashchange", function () {
      parseHashToState();
      renderViewForCurrentState();
    });

    renderViewForCurrentState();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
