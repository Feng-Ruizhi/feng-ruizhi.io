(function () {
  "use strict";

  if (window.FRZAnalytics) return;

  var UMAMI_WEBSITE_ID = "7513916c-ca36-46a7-8f87-7964dea6a8f5";
  var UMAMI_SCRIPT_SRC = "/_m/lib.js";
  var UMAMI_HOST_URL = "/_m";
  var CLARITY_PROJECT_ID = "zvyy1cfy72";

  var loc = window.location || {};
  var hostname = String(loc.hostname || "").toLowerCase();
  var pathname = String(loc.pathname || "/");
  var isLiveDomain = hostname === "fengruizhi.cc" || hostname === "www.fengruizhi.cc";
  var isAutomated = false;
  try {
    isAutomated = Boolean(window.navigator && window.navigator.webdriver);
  } catch (e) {}

  var isOwnerOptOut = false;
  try {
    isOwnerOptOut = window.localStorage && window.localStorage.getItem("umami.disabled") === "1";
  } catch (e) {}

  var forceEnable = window.__FRZ_ANALYTICS_FORCE__ === true;
  var shouldSendBeacons = forceEnable || (isLiveDomain && !isAutomated && !isOwnerOptOut);

  function detectSection(path) {
    var p = String(path || "/").toLowerCase();
    var carrierMatch = p.match(/\/carriers\/([a-z0-9-]+)\.html$/);
    if (carrierMatch) return "航司专馆:" + carrierMatch[1].toUpperCase();
    if (p === "/" || p.endsWith("/index.html")) return "首页";
    if (p.indexOf("daily-news.html") !== -1) return "每日新闻动态";
    if (p.indexOf("bot-intel.html") !== -1) return "增量快讯";
    if (p.indexOf("notes.html") !== -1) return "实务笔记";
    if (p.indexOf("routes.html") !== -1) return "全球航线库";
    if (p.indexOf("tools.html") !== -1) return "学习工具总台";
    if (p.indexOf("track.html") !== -1) return "工具01:主单起飞通知";
    if (p.indexOf("calculator.html") !== -1) return "工具02:分泡靠级计算器";
    if (p.indexOf("uld.html") !== -1) return "工具03:ULD舱门看板";
    if (p.indexOf("winds.html") !== -1) return "工具05:四季高空风向";
    if (p.indexOf("flight-check.html") !== -1) return "工具06:航班动态核查";
    if (p.indexOf("battery-check.html") !== -1) return "工具07:带电合规自检";
    if (p.indexOf("awb.html") !== -1) return "工具08:AWB与词典";
    if (p.indexOf("airports.html") !== -1) return "工具09:机场地面档案";
    if (p.indexOf("dual-use.html") !== -1) return "工具10:两用物项自查";
    if (p.indexOf("szx-iccs-ct.html") !== -1) return "专题工具:深圳货站过机自检";
    if (p.indexOf("fuel-anchor-2027.html") !== -1) return "专题看板:2027燃油联动比价台";
    if (p.indexOf("ca-cargo-2027.html") !== -1) return "专题看板:国货航2027舱位看板";
    if (p.indexOf("hkg-widebody.html") !== -1) return "专题看板:香港宽体航司盘点";
    if (p.indexOf("cv-bup-guidelines.html") !== -1) return "专题看板:卢森堡货运BUP核查";
    if (p.indexOf("oversize-aog-3d.html") !== -1) return "专题看板:超大货与航材3D初筛";
    if (p.indexOf("freighter-weekly.html") !== -1) return "专题看板:欧美全货机周班期台";
    if (p.indexOf("freedoms.html") !== -1) return "专题图解:航权图解看板";
    if (p.indexOf("cz-can-") !== -1) return "专题图解:南航整板看板";
    if (p.indexOf("hu-belly-") !== -1) return "专题图解:海航腹舱看板";
    if (p.indexOf("wechat.html") !== -1) return "关于与联系";
    return "其他页面";
  }

  function resolveToolName(href) {
    var h = String(href || "").toLowerCase();
    if (h.indexOf("track.html") !== -1) return "01-主单起飞通知";
    if (h.indexOf("calculator.html") !== -1) return "02-分泡靠级计算器";
    if (h.indexOf("uld.html") !== -1) return "03-ULD舱门看板";
    if (h.indexOf("routes.html") !== -1) return "04-全球航线库";
    if (h.indexOf("winds.html") !== -1) return "05-四季高空风向";
    if (h.indexOf("flight-check.html") !== -1) return "06-航班动态核查";
    if (h.indexOf("battery-check.html") !== -1) return "07-带电合规自检";
    if (h.indexOf("awb.html") !== -1) return "08-AWB与词典";
    if (h.indexOf("airports.html") !== -1) return "09-机场地面档案";
    if (h.indexOf("dual-use.html") !== -1) return "10-两用物项自查";
    if (h.indexOf("szx-iccs-ct.html") !== -1) return "专题-深圳货站过机自检";
    if (h.indexOf("tools.html") !== -1) return "学习工具总台";
    return "";
  }

  function sanitizeQuery(raw) {
    var s = String(raw || "").trim().replace(/\s+/g, " ");
    if (!s || s.length < 2) return "";
    if (/@/.test(s)) return "";
    var awbMatch = s.match(/^(\d{3})[-\s]?\d{7,8}$/);
    if (awbMatch) return "AWB前缀:" + awbMatch[1];
    if (/^\d{5,}$/.test(s.replace(/[-\s]/g, ""))) return "";
    return s.slice(0, 24);
  }

  var currentSection = detectSection(pathname);
  var pendingEvents = [];
  var recordedEvents = [];

  function flushUmamiQueue() {
    if (!window.umami || typeof window.umami.track !== "function") return false;
    while (pendingEvents.length > 0) {
      var item = pendingEvents.shift();
      try {
        window.umami.track(item.name, item.data);
      } catch (e) {}
    }
    return true;
  }

  function trackEvent(name, data) {
    if (!name) return;
    var payload = {};
    if (data && typeof data === "object") {
      Object.keys(data).forEach(function (k) {
        var v = data[k];
        if (v !== undefined && v !== null && v !== "") {
          payload[k] = String(v).slice(0, 60);
        }
      });
    }
    if (!payload.section) payload.section = currentSection;

    if (recordedEvents.length < 50) {
      recordedEvents.push({ name: name, data: payload });
    }

    if (!shouldSendBeacons) return;

    if (window.umami && typeof window.umami.track === "function") {
      try {
        window.umami.track(name, payload);
      } catch (e) {}
    } else if (pendingEvents.length < 20) {
      pendingEvents.push({ name: name, data: payload });
    }
  }

  function applyClarityPrivacyMask() {
    try {
      var sensitiveSelectors = [
        "input",
        "textarea",
        "#trackStatusPanel",
        "#subscriberCard",
        "#trackJobsWrap",
        "#calcResultSheet",
        "#fcResultsWrap",
        "[data-sensitive]"
      ];
      var nodes = document.querySelectorAll(sensitiveSelectors.join(","));
      for (var i = 0; i < nodes.length; i++) {
        nodes[i].setAttribute("data-clarity-mask", "true");
      }
    } catch (e) {}
  }

  function mountTrackers() {
    applyClarityPrivacyMask();
    if (!shouldSendBeacons) return;

    /* 1. Umami (via first-party Vercel rewrite /_m/* for Mainland China & WeChat reliability) */
    try {
      window.umamiConfig = {
        websiteId: UMAMI_WEBSITE_ID,
        hostUrl: UMAMI_HOST_URL,
        domains: "fengruizhi.cc,www.fengruizhi.cc",
        excludeHash: true
      };
      var u = document.createElement("script");
      u.defer = true;
      u.src = UMAMI_SCRIPT_SRC;
      u.setAttribute("data-website-id", UMAMI_WEBSITE_ID);
      u.setAttribute("data-host-url", UMAMI_HOST_URL);
      u.setAttribute("data-domains", "fengruizhi.cc,www.fengruizhi.cc");
      u.setAttribute("data-exclude-hash", "true");
      u.addEventListener("load", function () {
        flushUmamiQueue();
        setTimeout(flushUmamiQueue, 400);
      });
      document.head.appendChild(u);
    } catch (e) {}

    /* 2. Microsoft Clarity (heatmaps & active dwell time) */
    try {
      (function (c, l, a, r, i, t, y) {
        c[a] =
          c[a] ||
          function () {
            (c[a].q = c[a].q || []).push(arguments);
          };
        t = l.createElement(r);
        t.async = 1;
        t.src = "https://www.clarity.ms/tag/" + i;
        y = l.getElementsByTagName(r)[0];
        if (y && y.parentNode) {
          y.parentNode.insertBefore(t, y);
        } else {
          l.head.appendChild(t);
        }
      })(window, document, "clarity", "script", CLARITY_PROJECT_ID);

      if (typeof window.clarity === "function") {
        window.clarity("set", "section", currentSection);
      }
    } catch (e) {}
  }

  function bindInteractionEvents() {
    document.addEventListener(
      "click",
      function (ev) {
        try {
          var target = ev.target;
          if (!target || typeof target.closest !== "function") return;

          /* 1. 企业画册弹窗 / PDF */
          var profileTrigger = target.closest("[data-open-profile], a[href*='lucky-way-profile.pdf']");
          if (profileTrigger) {
            trackEvent("查看大运企业画册", { from: currentSection });
            return;
          }

          /* 2. 校准与纠错反馈看板 */
          var fbTrigger = target.closest("[data-open-feedback]");
          if (fbTrigger) {
            trackEvent("打开校准与反馈看板", {
              tab: fbTrigger.getAttribute("data-fb-tab") || "board"
            });
            return;
          }

          /* 3. 复制工作邮箱或联系方式按钮 */
          var copyBtn = target.closest("[data-pm-copy]");
          if (copyBtn) {
            trackEvent("商务联系互动", { action: "复制工作邮箱" });
            return;
          }

          /* 4. 航线库芯片筛选（高频航点、航司、出港货带、货型） */
          var chip = target.closest("button.chip");
          if (chip) {
            var qd = chip.getAttribute("data-quick-dest");
            if (qd) {
              trackEvent("航线库检索", { query: qd, source: "高频航点芯片" });
              return;
            }
            var cr = chip.getAttribute("data-carrier");
            if (cr && cr !== "ALL") {
              trackEvent("航线库筛选", { type: "航司", value: cr });
              return;
            }
            var belt = chip.getAttribute("data-belt");
            if (belt && belt !== "ALL_CN") {
              trackEvent("航线库筛选", { type: "出港货带", value: belt });
              return;
            }
            var fit = chip.getAttribute("data-fit");
            if (fit && fit !== "ALL") {
              trackEvent("航线库筛选", { type: "货型舱门", value: fit });
              return;
            }
          }

          /* 5. 各类链接点击 */
          var link = target.closest("a[href]");
          if (!link) return;
          var href = link.getAttribute("href") || "";

          /* 5a. 商务联系动作 */
          if (href.indexOf("mailto:") === 0) {
            trackEvent("商务联系互动", { action: "点击发送邮件" });
            return;
          }
          if (link.hasAttribute("download")) {
            var dlLabel = href.indexOf("official") !== -1 ? "保存公众号二维码" : "保存个人微信二维码";
            trackEvent("商务联系互动", { action: dlLabel });
            return;
          }
          if (href.indexOf("linkedin.com") !== -1) {
            trackEvent("商务联系互动", { action: "访问LinkedIn" });
            return;
          }

          /* 5b. 顶部主导航与情报子标签 */
          if (link.closest(".site-nav, .site-nav-links, .intel-subtabs")) {
            var navLabel = (link.textContent || "").trim().slice(0, 20);
            if (navLabel) {
              trackEvent("板块导航点击", { target: navLabel });
            }
            return;
          }

          /* 5c. 首页航线速查热门标签 */
          if (link.classList.contains("hot-chip")) {
            var chipLabel = (link.textContent || "").trim().slice(0, 24);
            if (chipLabel) {
              trackEvent("航线库检索", { query: chipLabel, source: "首页速查标签" });
            }
            return;
          }

          /* 5d. 44家航司时刻专馆点击 */
          var carrierHrefMatch = href.match(/(?:^|\/|carriers\/)([a-z0-9-]+)\.html(?:[#?]|$)/i);
          var isCarrierLink =
            href.indexOf("carriers/") !== -1 ||
            (pathname.indexOf("/carriers/") !== -1 &&
              carrierHrefMatch &&
              href.indexOf("../") !== 0 &&
              href.indexOf("http") !== 0);
          if (isCarrierLink && carrierHrefMatch) {
            var slug = carrierHrefMatch[1].toUpperCase();
            if (slug !== "INDEX" && slug !== "ROUTES") {
              trackEvent("打开航司专馆", { carrier: slug });
              return;
            }
          }

          /* 5e. 十大实务工具卡片与切换栏 */
          if (link.closest(".home-tools-bento, .tools-switcher, .hero-tools-bar, .home-stat-grid")) {
            var toolName = resolveToolName(href);
            if (toolName) {
              var entry = link.closest(".home-tools-bento")
                ? "首页九宫格"
                : link.closest(".tools-switcher")
                  ? pathname.indexOf("tools.html") !== -1
                    ? "学习工具总台"
                    : "工具底部切换栏"
                  : "快捷入口";
              trackEvent("点击实务工具", { tool: toolName, entry: entry });
              return;
            }
          }

          /* 5f. 首页每日动态与笔记卡片 */
          if (link.closest("#home-daily-news-grid, .home-topic-links")) {
            var newsTitle = "";
            var h3 = link.querySelector("h3");
            newsTitle = ((h3 ? h3.textContent : link.textContent) || "").trim().slice(0, 32);
            trackEvent("点击每日动态", { item: newsTitle || "进入每日动态" });
            return;
          }
          if (link.closest("#home-notes-showcase")) {
            var noteH3 = link.querySelector("h3");
            var noteTitle = ((noteH3 ? noteH3.textContent : link.textContent) || "").trim().slice(0, 32);
            trackEvent("点击实务笔记", { item: noteTitle || "进入笔记" });
          }
        } catch (e) {}
      },
      true
    );

    /* 首页航线快查搜索框提交 */
    var homeForm = document.getElementById("home-route-form");
    if (homeForm) {
      homeForm.addEventListener("submit", function () {
        try {
          var qEl = document.getElementById("home-route-q");
          var q = sanitizeQuery(qEl ? qEl.value : "");
          if (q) {
            trackEvent("航线库检索", { query: q, source: "首页搜索框" });
          }
        } catch (e) {}
      });
    }

    /* 航线库出港口岸下拉框与搜索框防抖统计 */
    var originSelect = document.getElementById("originPortSelect");
    if (originSelect) {
      originSelect.addEventListener("change", function () {
        try {
          var val = String(originSelect.value || "").trim();
          if (val && val !== "ALL") {
            trackEvent("航线库筛选", { type: "出港口岸", value: val });
          }
        } catch (e) {}
      });
    }

    var routeSearch = document.getElementById("searchInput");
    if (routeSearch && pathname.indexOf("routes.html") !== -1) {
      var searchTimer = null;
      var lastLoggedQuery = "";
      routeSearch.addEventListener("input", function () {
        if (searchTimer) clearTimeout(searchTimer);
        searchTimer = setTimeout(function () {
          try {
            var clean = sanitizeQuery(routeSearch.value);
            if (clean && clean !== lastLoggedQuery) {
              lastLoggedQuery = clean;
              var port = originSelect && originSelect.value ? originSelect.value : "ALL";
              trackEvent("航线库检索", { query: clean, origin: port });
            }
          } catch (e) {}
        }, 1400);
      });
    }
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", function () {
      mountTrackers();
      bindInteractionEvents();
    });
  } else {
    mountTrackers();
    bindInteractionEvents();
  }

  window.FRZAnalytics = {
    section: currentSection,
    active: shouldSendBeacons,
    track: trackEvent,
    events: recordedEvents
  };
})();
