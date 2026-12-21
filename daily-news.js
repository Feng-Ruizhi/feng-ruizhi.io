/* 全球空运每日动态前端交互脚本（纯静态零依赖，支持今日核心速览、Glance 预警与热词看板、URL Hash 双向状态恢复、按月异步归档与简报复制） */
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

  // airports.html 已建模 12 座海外与枢纽口岸白名单（未建模口岸一律导向 routes.html#q=XXX）
  var MODELED_GROUND_AIRPORTS = {
    FRA: 1, AMS: 1, LGG: 1, CDG: 1, LHR: 1,
    LAX: 1, ORD: 1, JFK: 1, MIA: 1,
    HKG: 1, SIN: 1, DXB: 1
  };

  var CHINA_GATEWAYS = {
    PVG: 1, SHA: 1, SZX: 1, CAN: 1, HKG: 1, MFM: 1, TPE: 1, KHH: 1, EHU: 1,
    PEK: 1, PKX: 1, TFU: 1, CTU: 1, CGO: 1, NGB: 1, HGH: 1, XMN: 1, URC: 1,
    WUX: 1, NKG: 1, TAO: 1, CKG: 1, XIY: 1, DLC: 1, TSN: 1, FOC: 1, KMG: 1, CSX: 1, WUH: 1
  };

  var state = {
    q: "",
    cat: "",
    region: "",
    status: "",
    win: "all",
    focusId: "",
    hotWin: "72h",
    digestCollapsed: false,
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

  function digestTone(item) {
    if (!item) return "route";
    if (item.statusTag === "运行预警" || item.category === "突发与异常") return "warn";
    if (item.category === "海关与合规") return "customs";
    if (item.category === "GHA 与货站" || item.category === "机场与口岸") return "port";
    if (item.category === "航线与运力") return "route";
    return "fleet";
  }

  function shortCategoryLabel(item) {
    if (!item) return "重点";
    if (item.statusTag === "运行预警") return "运行预警";
    var c = item.category || "";
    if (c === "突发与异常") return "异常通报";
    if (c === "航线与运力") return item.serviceType ? ("航线 · " + item.serviceType) : "航线运力";
    if (c === "海关与合规") return "海关合规";
    if (c === "GHA 与货站") return "GHA 货站";
    if (c === "机场与口岸") return "机场口岸";
    if (c === "航司与机队") return "航司机队";
    return "市场看点";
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

  function itemMatchesQuery(item, qStr) {
    if (!qStr) return true;
    var tokens = qStr.toLowerCase().split(/\s+/).filter(Boolean);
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
    return true;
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

    if (state.q && !itemMatchesQuery(item, state.q)) return false;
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

  /* ================= #1 今日 3 条核心看点速览（Folo Timeline Digest） ================= */
  function selectDigestItems() {
    var basePool = state.win.indexOf("month:") === 0 ? getCurrentPool() : state.activeItems;
    if (!basePool.length) return { list: [], scopeLabel: "暂无动态" };

    var cleanPool = basePool.filter(function (x) {
      if (!x || !x.title) return false;
      if (/空缺正文|泛标题/.test(x.title)) return false;
      return true;
    });
    if (!cleanPool.length) cleanPool = basePool.slice();

    var maxTs = cleanPool.reduce(function (m, x) { return Math.max(m, x.pubTs || 0); }, 0);
    var scopeLabel = "近 36h 多维提炼 · 点卡片定位原文";
    var candidates = cleanPool.filter(function (x) { return (x.pubTs || 0) >= maxTs - 36 * 3600; });
    if (state.win.indexOf("month:") === 0) {
      scopeLabel = state.win.slice(6) + " 归档核心提炼 · 点卡片定位原文";
      candidates = cleanPool.slice(0, 40);
    } else if (candidates.length < 5) {
      candidates = cleanPool.filter(function (x) { return (x.pubTs || 0) >= maxTs - 72 * 3600; });
      scopeLabel = "近 72h 多维提炼 · 点卡片定位原文";
      if (candidates.length < 4) {
        candidates = cleanPool.slice(0, 15);
        scopeLabel = "当期重点提炼 · 点卡片定位原文";
      }
    }

    function scoreDigest(x) {
      var isSocial = Boolean(x.isSocialLead || x.statusTag === "社媒线索/待核");
      var indep = x.independentSourceCount !== undefined ? x.independentSourceCount : (x.sourceCount || 1);
      var hasCnPort = Array.isArray(x.airports) && x.airports.some(function (a) { return Boolean(CHINA_GATEWAYS[a]); });
      var s = 0;
      if (x.statusTag === "运行预警" || x.category === "突发与异常") s += 9;
      else if (x.category === "海关与合规") s += 7;
      else if (x.category === "航线与运力" && (x.statusTag === "已生效/实飞" || x.statusTag === "官宣定档")) s += 7;
      else if (x.category === "GHA 与货站" || x.category === "航司与机队") s += 5;
      else if (x.category === "机场与口岸") s += 4;
      else s += 2;

      if (x.serviceType === "定期正班" || x.serviceType === "包机/加班") s += 2;
      if (hasCnPort) s += 3;
      if (indep >= 2) s += 4;
      if (indep >= 3) s += 1;
      if ((x.airports && x.airports.length) || (x.carriers && x.carriers.length)) s += 2;
      if ((x.pubTs || 0) >= maxTs - 18 * 3600) s += 3;
      else if ((x.pubTs || 0) >= maxTs - 26 * 3600) s += 1;

      if (x.statusTag === "意向/规划") s -= 3;
      if (/任命|董事会|更替|首席|副总裁/.test(x.title || "")) s -= 5;
      if (isSocial) s -= 9;
      return s;
    }

    var ranked = candidates.slice().sort(function (a, b) {
      var d = scoreDigest(b) - scoreDigest(a);
      if (d !== 0) return d;
      return (b.pubTs || 0) - (a.pubTs || 0);
    });

    var picked = [];
    var usedCats = {};
    var usedAirports = {};
    var usedCatRegion = {};

    function hasOverlapPort(it) {
      var aps = Array.isArray(it.airports) ? it.airports : [];
      for (var i = 0; i < aps.length; i++) {
        if (usedAirports[aps[i]]) return true;
      }
      return false;
    }

    function markPicked(it) {
      picked.push(it);
      usedCats[it.category || ""] = true;
      usedCatRegion[(it.category || "") + "|" + (it.region || "")] = true;
      (it.airports || []).forEach(function (a) { usedAirports[a] = true; });
    }

    // 第一轮：严格要求 3 条覆盖 3 个不同业务板块且口岸不撞车（杜绝同一场暴雪占 2 席）
    ranked.forEach(function (it) {
      if (picked.length >= 3) return;
      var isSocial = Boolean(it.isSocialLead || it.statusTag === "社媒线索/待核");
      if (isSocial && ranked.length > 3) return;
      if (usedCats[it.category || ""]) return;
      if (hasOverlapPort(it)) return;
      markPicked(it);
    });

    // 第二轮兜底：放宽同板块限制，但仍防同区域同板块与同口岸重复
    if (picked.length < 3) {
      ranked.forEach(function (it) {
        if (picked.length >= 3 || picked.indexOf(it) !== -1) return;
        var crKey = (it.category || "") + "|" + (it.region || "");
        if (usedCatRegion[crKey] || hasOverlapPort(it)) return;
        markPicked(it);
      });
    }

    if (picked.length < 3) {
      ranked.forEach(function (it) {
        if (picked.length < 3 && picked.indexOf(it) === -1) {
          markPicked(it);
        }
      });
    }

    // 按晨会看盘固定阅读动线排序：01 运行预警/突发 → 02 海关合规 → 03 航线运力 → 口岸货站/机队
    var TONE_ORDER = { warn: 1, customs: 2, route: 3, port: 4, fleet: 5 };
    picked.sort(function (a, b) {
      var oa = TONE_ORDER[digestTone(a)] || 9;
      var ob = TONE_ORDER[digestTone(b)] || 9;
      if (oa !== ob) return oa - ob;
      return (b.pubTs || 0) - (a.pubTs || 0);
    });

    return { list: picked, scopeLabel: scopeLabel };
  }

  function focusNewsCardById(targetId) {
    if (!targetId) return;
    var pool = getCurrentPool();
    var targetItem = null;
    for (var i = 0; i < pool.length; i++) {
      if (pool[i] && pool[i].id === targetId) {
        targetItem = pool[i];
        break;
      }
    }
    if (!targetItem) {
      for (var j = 0; j < state.activeItems.length; j++) {
        if (state.activeItems[j] && state.activeItems[j].id === targetId) {
          targetItem = state.activeItems[j];
          state.win = "all";
          break;
        }
      }
    }

    var unlockedFilter = false;
    if (targetItem && !matchesBaseFilters(targetItem, false)) {
      state.q = "";
      state.cat = "";
      state.region = "";
      state.status = "";
      if (state.win === "24h" || state.win === "3d" || state.win === "7d") {
        state.win = "all";
      }
      unlockedFilter = true;
    }

    state.focusId = targetId;
    syncStateToHash();
    renderAll();
    if (unlockedFilter) {
      showToast("已重置筛选并定位至该重点动态");
    }
  }

  function renderDigestPanel() {
    var section = document.getElementById("dn-digest");
    var grid = document.getElementById("dn-digest-grid");
    var scopeEl = document.getElementById("dn-digest-scope");
    var toggleBtn = document.getElementById("dn-digest-toggle");
    if (!section || !grid) return;

    var res = selectDigestItems();
    if (!res.list.length) {
      section.hidden = true;
      return;
    }
    section.hidden = false;
    if (scopeEl) scopeEl.textContent = res.scopeLabel;

    section.classList.toggle("is-collapsed", state.digestCollapsed);
    grid.hidden = state.digestCollapsed;
    if (toggleBtn) {
      toggleBtn.setAttribute("aria-expanded", state.digestCollapsed ? "false" : "true");
      toggleBtn.textContent = state.digestCollapsed ? "展开 ▾" : "收起 ▴";
    }

    grid.textContent = "";
    res.list.forEach(function (it, idx) {
      var btn = document.createElement("button");
      btn.type = "button";
      btn.className = "dn-digest-card" + (state.focusId === it.id ? " is-focused" : "");
      btn.dataset.tone = digestTone(it);

      var meta = document.createElement("div");
      meta.className = "dn-digest-meta";

      var metaLeft = document.createElement("div");
      metaLeft.className = "dn-digest-meta-left";

      var num = document.createElement("span");
      num.className = "dn-digest-num";
      num.textContent = "0" + (idx + 1);

      var tag = document.createElement("span");
      tag.className = "dn-digest-tag";
      tag.textContent = shortCategoryLabel(it);

      metaLeft.append(num, tag);

      var tm = document.createElement("span");
      tm.className = "dn-digest-time";
      var bjt = String(it.publishedBjt || it.publishedDate || "");
      tm.textContent = bjt.length >= 16 ? bjt.slice(5, 16) : bjt;

      meta.append(metaLeft, tm);

      var titleEl = document.createElement("div");
      titleEl.className = "dn-digest-card-title";
      titleEl.textContent = it.title || "";

      var pointEl = document.createElement("div");
      pointEl.className = "dn-digest-card-point";
      pointEl.textContent = it.highlight || it.summary || "";

      var foot = document.createElement("div");
      foot.className = "dn-digest-foot";

      var tokens = [];
      if (Array.isArray(it.airports) && it.airports.length) {
        tokens.push(it.airports.slice(0, 3).join(" · "));
      }
      if (Array.isArray(it.carriers) && it.carriers.length) {
        tokens.push(it.carriers.slice(0, 2).join(" · "));
      }
      if (!tokens.length && Array.isArray(it.ghas) && it.ghas.length) {
        tokens.push(it.ghas.slice(0, 2).join(" · "));
      }
      if (!tokens.length && it.region) {
        tokens.push(it.region);
      }
      var indep = it.independentSourceCount !== undefined ? it.independentSourceCount : (it.sourceCount || 1);
      if (indep >= 2) {
        tokens.push("多源(" + indep + ")");
      }

      var codesEl = document.createElement("span");
      codesEl.className = "dn-digest-codes";
      codesEl.textContent = tokens.join(" ｜ ");

      var ctaEl = document.createElement("span");
      ctaEl.className = "dn-digest-cta";
      ctaEl.textContent = "定位 ↓";

      foot.append(codesEl, ctaEl);
      btn.append(meta, titleEl, pointEl, foot);

      btn.addEventListener("click", function () {
        focusNewsCardById(it.id);
      });

      grid.appendChild(btn);
    });
  }

  /* ================= #2 Glance 运行预警口岸挂牌 & 高频三字码快筛 ================= */
  function extractAffectedAlertPorts(item) {
    var aps = Array.isArray(item.airports) ? item.airports : [];
    if (!aps.length) return [];
    var title = String(item.title || "");
    var inTitle = aps.filter(function (code) {
      if (title.indexOf(code) === -1) return false;
      // 排除“飞往DEL / 直飞XXX”中仅作为正常出港目的站提及的三字码
      var destOnlyRe = new RegExp("(?:飞往|发往|前往|直飞)\\s*" + code + "(?![A-Z])");
      if (destOnlyRe.test(title) && aps.length > 1) return false;
      return true;
    });
    return inTitle.length ? inTitle : [aps[0]];
  }

  function compactAlertReason(rawTitle, code) {
    var s = String(rawTitle || "").trim();
    if (code) {
      s = s.replace(new RegExp("^[^，,]{0,6}" + code + "(?:机场|口岸)?"), "");
    }
    s = s.replace(/^[，,、：\s]+/, "");
    return s || String(rawTitle || "");
  }

  function shortMobileAlertTag(rawTitle) {
    var t = String(rawTitle || "");
    if (/地面停飞|流控/.test(t)) return "地面停飞";
    if (/暴雪|大雪|除冰|冰雪/.test(t)) return "冰雪受阻";
    if (/罢工/.test(t)) return "罢工预警";
    if (/冲出.*跑道|单跑道|跑道/.test(t)) return "跑道受限";
    if (/空域|停航|关闭/.test(t)) return "空域受限";
    if (/台风|飓风|暴雨|大雾/.test(t)) return "天气预警";
    return "运行预警";
  }

  function collectGlanceAlerts(pool) {
    var refTs = getReferenceNowTs();
    var cutoff7d = refTs - 7 * 24 * 3600;
    var allAlertsCount = 0;
    var recentAlerts = [];

    pool.forEach(function (it) {
      if (!it || it.statusTag !== "运行预警") return;
      allAlertsCount += 1;
      var isSocial = Boolean(it.isSocialLead || it.statusTag === "社媒线索/待核");
      if (!isSocial && (it.pubTs || 0) >= cutoff7d) {
        recentAlerts.push(it);
      }
    });

    if (!recentAlerts.length) {
      recentAlerts = pool.filter(function (it) {
        return it && it.statusTag === "运行预警" && !it.isSocialLead;
      }).slice(0, 6);
    }

    var portMap = {};
    var portRows = [];
    var regionalRows = [];

    recentAlerts.forEach(function (it) {
      var ports = extractAffectedAlertPorts(it);
      if (ports.length) {
        ports.forEach(function (code) {
          if (!portMap[code]) {
            portMap[code] = {
              kind: "port",
              code: code,
              leadItem: it,
              count: 1,
              shortReason: compactAlertReason(it.title, code),
              mobileTag: shortMobileAlertTag(it.title),
              dateStr: String(it.publishedDate || "").slice(5)
            };
            portRows.push(portMap[code]);
          } else {
            portMap[code].count += 1;
          }
        });
      } else if (it.category === "突发与异常" && regionalRows.length < 2) {
        regionalRows.push({
          kind: "region",
          code: it.region && it.region.length <= 3 ? it.region : "区域",
          leadItem: it,
          count: 1,
          shortReason: it.title || "",
          mobileTag: shortMobileAlertTag(it.title),
          dateStr: String(it.publishedDate || "").slice(5)
        });
      }
    });

    var combined = portRows.slice(0, 6);
    if (combined.length < 6 && regionalRows.length) {
      combined = combined.concat(regionalRows.slice(0, 6 - combined.length));
    }

    return {
      totalAlertCount: allAlertsCount,
      rows: combined,
      alertPortSet: portMap
    };
  }

  function collectGlanceHotspots(pool) {
    var maxTs = pool.reduce(function (m, x) { return Math.max(m, x.pubTs || 0); }, 0);
    var use72h = state.hotWin === "72h" && state.win.indexOf("month:") !== 0;
    var subPool = use72h
      ? pool.filter(function (x) { return (x.pubTs || 0) >= maxTs - 72 * 3600; })
      : pool;
    if (use72h && subPool.length < 6) {
      subPool = pool;
    }

    var apCounts = {};
    var crCounts = {};
    subPool.forEach(function (it) {
      (it.airports || []).forEach(function (ap) {
        apCounts[ap] = (apCounts[ap] || 0) + 1;
      });
      (it.carriers || []).forEach(function (cr) {
        crCounts[cr] = (crCounts[cr] || 0) + 1;
      });
    });

    var topAirports = Object.keys(apCounts)
      .map(function (k) { return { code: k, count: apCounts[k] }; })
      .sort(function (a, b) { return b.count - a.count || a.code.localeCompare(b.code); })
      .slice(0, 8);

    var topCarriers = Object.keys(crCounts)
      .map(function (k) { return { code: k, count: crCounts[k] }; })
      .sort(function (a, b) { return b.count - a.count || a.code.localeCompare(b.code); })
      .slice(0, 8);

    return {
      airports: topAirports,
      carriers: topCarriers
    };
  }

  function toggleAlertPortFilter(code) {
    var isSame = state.q.trim().toUpperCase() === code.toUpperCase() && state.status === "运行预警";
    if (isSame) {
      state.q = "";
      state.status = "";
    } else {
      state.q = code;
      state.status = "运行预警";
      state.cat = "";
      state.region = "";
      if (state.win === "24h" || state.win === "3d") {
        state.win = "all";
      }
    }
    state.focusId = "";
    syncStateToHash();
    renderAll();
  }

  function toggleAllAlertsFilter() {
    if (state.status === "运行预警" && !state.q) {
      state.status = "";
    } else {
      state.status = "运行预警";
      state.q = "";
      state.cat = "";
      if (state.win === "24h") {
        state.win = "all";
      }
    }
    state.focusId = "";
    syncStateToHash();
    renderAll();
  }

  function toggleHotCodeFilter(code) {
    var curQ = state.q.trim().toUpperCase();
    if (curQ === code.toUpperCase() && state.status !== "运行预警") {
      state.q = "";
      state.focusId = "";
      syncStateToHash();
      renderAll();
      return;
    }

    state.q = code;
    state.focusId = "";
    if (state.hotWin === "72h" && state.win === "24h") {
      state.win = "all";
    }
    // 若原先锁了“运行预警”或窄板块导致该热门三字码命中 0 条，自动解开冲突过滤条件
    var hitWithCurrent = getCurrentPool().filter(function (it) { return matchesBaseFilters(it, false); });
    if (!hitWithCurrent.length) {
      state.cat = "";
      state.region = "";
      state.status = "";
      if (state.win === "24h" || state.win === "3d" || state.win === "7d") {
        state.win = "all";
      }
    }
    syncStateToHash();
    renderAll();
  }

  function renderGlanceRail() {
    var pool = getCurrentPool();
    var alertInfo = collectGlanceAlerts(pool);
    var hotInfo = collectGlanceHotspots(pool);

    var onlyAlertsBtn = document.getElementById("dn-btn-only-alerts");
    var alertListEl = document.getElementById("dn-alert-list");
    var hotAirportsEl = document.getElementById("dn-hot-airports");
    var hotCarriersEl = document.getElementById("dn-hot-carriers");
    var gmAlertsRow = document.getElementById("dn-gm-alerts-row");
    var gmHotRow = document.getElementById("dn-gm-hot-row");

    var isAllAlertsActive = state.status === "运行预警" && !state.q;
    if (onlyAlertsBtn) {
      onlyAlertsBtn.textContent = "全部预警 (" + alertInfo.totalAlertCount + ")";
      onlyAlertsBtn.classList.toggle("is-active", isAllAlertsActive);
    }

    // 同步近 72h / 当期 tab 状态
    var hotTabs = document.querySelectorAll(".dn-hot-tab[data-hot-win]");
    Array.prototype.forEach.call(hotTabs, function (tab) {
      var active = tab.dataset.hotWin === state.hotWin;
      tab.classList.toggle("is-active", active);
      tab.setAttribute("aria-selected", active ? "true" : "false");
    });

    if (alertListEl) {
      alertListEl.textContent = "";
      if (!alertInfo.rows.length) {
        var emptyEl = document.createElement("div");
        emptyEl.className = "dn-alert-empty";
        emptyEl.textContent = "近 7 天暂无口岸运行预警";
        alertListEl.appendChild(emptyEl);
      } else {
        alertInfo.rows.forEach(function (row) {
          var rowActive = row.kind === "port"
            ? (state.q.trim().toUpperCase() === row.code.toUpperCase() && state.status === "运行预警")
            : (state.focusId === row.leadItem.id);

          var wrap = document.createElement("div");
          wrap.className = "dn-alert-row" + (rowActive ? " is-active" : "");

          var mainBtn = document.createElement("button");
          mainBtn.type = "button";
          mainBtn.className = "dn-alert-main";
          mainBtn.title = (row.leadItem.title || "") + (row.leadItem.highlight ? ("\n提示：" + row.leadItem.highlight) : "");

          var codeBadge = document.createElement("span");
          codeBadge.className = "dn-alert-code" + (row.kind === "region" ? " is-region-code" : "");
          codeBadge.textContent = row.code;

          var infoBox = document.createElement("span");
          infoBox.className = "dn-alert-info";

          var reasonEl = document.createElement("span");
          reasonEl.className = "dn-alert-reason";
          reasonEl.textContent = row.shortReason;

          var dateEl = document.createElement("span");
          dateEl.className = "dn-alert-date";
          dateEl.textContent = (row.dateStr || "近期") + (row.count > 1 ? (" · " + row.count + " 条通报") : "");

          infoBox.append(reasonEl, dateEl);
          mainBtn.append(codeBadge, infoBox);

          mainBtn.addEventListener("click", function () {
            if (row.kind === "port") {
              toggleAlertPortFilter(row.code);
            } else {
              focusNewsCardById(row.leadItem.id);
            }
          });

          wrap.appendChild(mainBtn);

          if (row.kind === "port") {
            var jumpLink = document.createElement("a");
            jumpLink.className = "dn-alert-jump";
            if (MODELED_GROUND_AIRPORTS[row.code]) {
              jumpLink.href = "airports.html#airport=" + encodeURIComponent(row.code);
              jumpLink.textContent = "档案 ↗";
              jumpLink.title = "查看 " + row.code + " 机场地面实操档案";
            } else {
              jumpLink.href = "routes.html#q=" + encodeURIComponent(row.code);
              jumpLink.textContent = "航线 ↗";
              jumpLink.title = "检索 " + row.code + " 直飞与中转航线";
            }
            wrap.appendChild(jumpLink);
          }

          alertListEl.appendChild(wrap);
        });
      }
    }

    function fillHotChips(container, items, checkAlertSet) {
      if (!container) return;
      container.textContent = "";
      if (!items.length) {
        var none = document.createElement("span");
        none.style.fontSize = "0.75rem";
        none.style.color = "var(--muted)";
        none.textContent = "暂无高频标签";
        container.appendChild(none);
        return;
      }
      var curQ = state.q.trim().toUpperCase();
      items.forEach(function (entry) {
        var btn = document.createElement("button");
        btn.type = "button";
        var isActive = curQ === entry.code.toUpperCase() && state.status !== "运行预警";
        btn.className = "dn-hot-chip" + (isActive ? " is-active" : "");

        if (checkAlertSet && alertInfo.alertPortSet[entry.code]) {
          var warnDot = document.createElement("span");
          warnDot.className = "dn-hot-chip-warn";
          warnDot.title = entry.code + " 近 7 天存在运行预警";
          btn.appendChild(warnDot);
        }

        var codeSpan = document.createElement("span");
        codeSpan.textContent = entry.code;

        var cntSpan = document.createElement("span");
        cntSpan.className = "dn-hot-chip-cnt";
        cntSpan.textContent = String(entry.count);

        btn.append(codeSpan, cntSpan);
        btn.addEventListener("click", function () {
          toggleHotCodeFilter(entry.code);
        });
        container.appendChild(btn);
      });
    }

    fillHotChips(hotAirportsEl, hotInfo.airports, true);
    fillHotChips(hotCarriersEl, hotInfo.carriers, false);

    // 移动端紧凑双横滑条（确保 390×844 首屏即见且不撑爆高度）
    if (gmAlertsRow) {
      gmAlertsRow.textContent = "";
      var leadWarn = document.createElement("span");
      leadWarn.className = "dn-gm-lead is-warn";
      leadWarn.textContent = "预警";
      gmAlertsRow.appendChild(leadWarn);

      alertInfo.rows.forEach(function (row) {
        var pill = document.createElement("button");
        pill.type = "button";
        var active = row.kind === "port"
          ? (state.q.trim().toUpperCase() === row.code.toUpperCase() && state.status === "运行预警")
          : (state.focusId === row.leadItem.id);
        pill.className = "dn-gm-pill is-alert-pill" + (active ? " is-active" : "");
        pill.textContent = row.code + " · " + row.mobileTag;
        pill.addEventListener("click", function () {
          if (row.kind === "port") {
            toggleAlertPortFilter(row.code);
          } else {
            focusNewsCardById(row.leadItem.id);
          }
        });
        gmAlertsRow.appendChild(pill);
      });

      var allBtn = document.createElement("button");
      allBtn.type = "button";
      allBtn.className = "dn-gm-pill is-alert-pill" + (isAllAlertsActive ? " is-active" : "");
      allBtn.textContent = "全部预警(" + alertInfo.totalAlertCount + ")";
      allBtn.addEventListener("click", toggleAllAlertsFilter);
      gmAlertsRow.appendChild(allBtn);
    }

    if (gmHotRow) {
      gmHotRow.textContent = "";
      var leadHot = document.createElement("span");
      leadHot.className = "dn-gm-lead is-hot";
      leadHot.textContent = "热词";
      gmHotRow.appendChild(leadHot);

      var curUpper = state.q.trim().toUpperCase();
      var mergedHot = hotInfo.airports.slice(0, 6).concat(hotInfo.carriers.slice(0, 4));
      mergedHot.forEach(function (entry) {
        var pill = document.createElement("button");
        pill.type = "button";
        var active = curUpper === entry.code.toUpperCase() && state.status !== "运行预警";
        pill.className = "dn-gm-pill is-hot-pill" + (active ? " is-active" : "");
        pill.textContent = entry.code + " " + entry.count;
        pill.addEventListener("click", function () {
          toggleHotCodeFilter(entry.code);
        });
        gmHotRow.appendChild(pill);
      });
    }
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
      var hasOpt = Array.prototype.some.call(winSel.options, function (o) { return o.value === state.win; });
      if (!hasOpt) state.win = "all";
      winSel.value = state.win;
    }

    renderDigestPanel();
    renderGlanceRail();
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

    try {
      if (window.sessionStorage && sessionStorage.getItem("frz_dn_digest_collapsed") === "1") {
        state.digestCollapsed = true;
      }
    } catch (_e) {}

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
    var digestToggle = document.getElementById("dn-digest-toggle");
    var onlyAlertsBtn = document.getElementById("dn-btn-only-alerts");

    if (digestToggle) {
      digestToggle.addEventListener("click", function () {
        state.digestCollapsed = !state.digestCollapsed;
        try {
          if (window.sessionStorage) {
            sessionStorage.setItem("frz_dn_digest_collapsed", state.digestCollapsed ? "1" : "0");
          }
        } catch (_e) {}
        renderDigestPanel();
      });
    }

    if (onlyAlertsBtn) {
      onlyAlertsBtn.addEventListener("click", toggleAllAlertsFilter);
    }

    var hotTabs = document.querySelectorAll(".dn-hot-tab[data-hot-win]");
    Array.prototype.forEach.call(hotTabs, function (tab) {
      tab.addEventListener("click", function () {
        state.hotWin = tab.dataset.hotWin || "72h";
        renderGlanceRail();
      });
    });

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
