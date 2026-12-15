(function () {
  "use strict";

  var root = document.getElementById("bulletin-root");
  var issueDateEl = document.getElementById("bulletin-issue-date");

  function esc(str) {
    return String(str || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  /* 移动端顶导自动将当前激活项 [aria-current="page"] 滚入视口中央并更新渐隐遮罩 */
  function initTopNavAutoCenter() {
    var nav = document.querySelector(".site-nav");
    if (!nav) return;

    function updateFadeState() {
      var maxScroll = nav.scrollWidth - nav.clientWidth;
      if (maxScroll <= 2) {
        nav.setAttribute("data-nav-fade", "none");
        return;
      }
      var atStart = nav.scrollLeft <= 3;
      var atEnd = nav.scrollLeft >= maxScroll - 3;
      var mode = (!atStart && !atEnd) ? "both" : (!atEnd ? "right" : (!atStart ? "left" : "none"));
      nav.setAttribute("data-nav-fade", mode);
    }

    function centerActive() {
      var active = nav.querySelector('[aria-current="page"]');
      var maxScroll = nav.scrollWidth - nav.clientWidth;
      if (active && maxScroll > 1) {
        var navRect = nav.getBoundingClientRect();
        var actRect = active.getBoundingClientRect();
        var offsetInNav = (actRect.left - navRect.left) + nav.scrollLeft;
        var target = offsetInNav - (nav.clientWidth - actRect.width) / 2;
        nav.scrollLeft = Math.max(0, Math.min(maxScroll, Math.round(target)));
      }
      updateFadeState();
    }

    centerActive();
    requestAnimationFrame(centerActive);
    window.addEventListener("load", centerActive, { once: true });
    nav.addEventListener("scroll", updateFadeState, { passive: true });
    window.addEventListener("resize", updateFadeState, { passive: true });
  }

  initTopNavAutoCenter();
  if (!root) return;

  function getTodayIsoLocal() {
    if (typeof window.__NOTICES_TODAY_ISO === "string" && /^\d{4}-\d{2}-\d{2}$/.test(window.__NOTICES_TODAY_ISO)) {
      return window.__NOTICES_TODAY_ISO;
    }
    var d = new Date();
    var y = d.getFullYear();
    var m = d.getMonth() + 1;
    var day = d.getDate();
    return y + "-" + (m < 10 ? "0" + m : m) + "-" + (day < 10 ? "0" + day : day);
  }

  function normalizeNoticeDests(notice) {
    var list = [];
    if (Array.isArray(notice.dests)) {
      notice.dests.forEach(function (d) {
        var clean = String(d || "").trim().toUpperCase();
        if (/^[A-Z]{3}$/.test(clean) && list.indexOf(clean) === -1) list.push(clean);
      });
    }
    if (!list.length && notice.dest) {
      var single = String(notice.dest || "").trim().toUpperCase();
      if (/^[A-Z]{3}$/.test(single)) list.push(single);
    }
    if (!list.length && notice.route && !notice.origin) {
      var matches = String(notice.route).toUpperCase().match(/\b[A-Z]{3}\b/g) || [];
      matches.forEach(function (m) {
        if (list.indexOf(m) === -1) list.push(m);
      });
    }
    return list;
  }

  /* 全站统一跳 inquiry.html 带参协议：未锁起运口岸时绝不传 origin */
  function buildInquiryHref(notice, overrideDest) {
    var params = new URLSearchParams();
    var origin = String(notice.origin || "").trim().toUpperCase();
    if (/^[A-Z]{3}$/.test(origin)) {
      params.set("origin", origin);
    }
    var dest = String(overrideDest || notice.dest || "").trim().toUpperCase();
    if (/^[A-Z]{3}$/.test(dest)) {
      params.set("dest", dest);
    }
    var carrier = String(notice.carrier || "").trim().toUpperCase();
    if (carrier) {
      params.set("carrier", carrier);
    }
    var summaryLabel = [carrier, dest ? (origin ? origin + "-" + dest : dest) : notice.route].filter(Boolean).join(" ");
    var noteText = [summaryLabel ? ("【市场公告 " + summaryLabel + "】") : "", String(notice.text || "").trim()].filter(Boolean).join("");
    if (noteText) {
      params.set("note", noteText);
    }
    params.set("from", "notices");
    return "inquiry.html?" + params.toString();
  }

  /* 全站统一跳 routes.html Hash 协议：#q=LAX 或 #q=SZX-FRA + 可选 #carriers= */
  var KNOWN_ROUTE_CARRIERS = {
    CA: "CA", MU: "MU_CK", CK: "MU_CK", MU_CK: "MU_CK",
    CZ: "CZ", HU: "HU_Y8", Y8: "HU_Y8", HU_Y8: "HU_Y8",
    "3U": "3U", O3: "O3", CX: "CX", TK: "TK", EK: "EK",
    QR: "QR", EY: "EY", SV: "SV", SQ: "SQ", KE: "KE",
    KJ: "KJ", NH: "NH_KZ", KZ: "NH_KZ", NH_KZ: "NH_KZ",
    CI: "CI", BR: "BR", D0: "D0", CV: "CV",
    "5Y": "5Y", LH: "LH", ET: "ET"
  };

  function buildRoutesHref(notice, overrideDest) {
    var hashParams = new URLSearchParams();
    var origin = String(notice.origin || "").trim().toUpperCase();
    var dests = normalizeNoticeDests(notice);
    var primaryDest = String(overrideDest || notice.dest || (dests.length ? dests[0] : "")).trim().toUpperCase();

    var q = "";
    if (/^[A-Z]{3}$/.test(origin) && /^[A-Z]{3}$/.test(primaryDest)) {
      q = origin + "-" + primaryDest;
    } else if (/^[A-Z]{3}$/.test(primaryDest)) {
      q = primaryDest;
    } else if (/^[A-Z]{3}$/.test(origin)) {
      q = origin;
    }
    if (q) hashParams.set("q", q);

    var rawCarrier = String(notice.carrier || "").trim().toUpperCase().replace("-", "_");
    if (rawCarrier && KNOWN_ROUTE_CARRIERS[rawCarrier]) {
      hashParams.set("carriers", KNOWN_ROUTE_CARRIERS[rawCarrier]);
    }

    var hs = hashParams.toString();
    return hs ? ("routes.html#" + hs) : "routes.html";
  }

  function evaluateValidity(validUntil) {
    var v = String(validUntil || "").trim();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(v)) return { state: "none", validUntil: "", html: "" };
    var today = getTodayIsoLocal();
    if (v < today) {
      return {
        state: "expired",
        validUntil: v,
        html: '<span class="bulletin-validity is-expired">本批收货窗已截止（截至 ' + esc(v) + "）</span>"
      };
    }
    return {
      state: "valid",
      validUntil: v,
      html: '<span class="bulletin-validity is-valid">在收有效 · 截至 ' + esc(v) + "</span>"
    };
  }

  function renderPinned(pinned) {
    if (!pinned || !pinned.title) return "";
    var kpHtml = "";
    if (Array.isArray(pinned.keyPoints) && pinned.keyPoints.length) {
      kpHtml =
        '<dl class="bulletin-keypoints">' +
        pinned.keyPoints.map(function (kp) {
          return "<div><dt>" + esc(kp.label) + "</dt><dd>" + esc(kp.value) + "</dd></div>";
        }).join("") +
        "</dl>";
    }

    var bodyHtml = "";
    if (Array.isArray(pinned.paragraphs) && pinned.paragraphs.length) {
      bodyHtml =
        '<div class="bulletin-prose">' +
        pinned.paragraphs.map(function (p) {
          return "<p>" + esc(p) + "</p>";
        }).join("") +
        "</div>";
    }

    var imgHtml = "";
    if (pinned.image) {
      imgHtml =
        '<details class="bulletin-source">' +
          "<summary>查看通知原件</summary>" +
          '<a href="' + esc(pinned.image) + '" target="_blank" rel="noopener"><img src="' + esc(pinned.image) + '" alt="' + esc(pinned.title) + '" loading="lazy"></a>' +
        "</details>";
    }

    var valInfo = evaluateValidity(pinned.validUntil);

    return (
      '<section class="bulletin-card is-pinned">' +
        (pinned.label ? '<p class="bulletin-tag">' + esc(pinned.label) + "</p>" : "") +
        "<h2>" + esc(pinned.title) + "</h2>" +
        ((pinned.meta || valInfo.html)
          ? '<p class="bulletin-meta">' + esc(pinned.meta || "") + (pinned.meta && valInfo.html ? " · " : "") + valInfo.html + "</p>"
          : "") +
        kpHtml +
        bodyHtml +
        imgHtml +
      "</section>"
    );
  }

  function renderAlert(alertItem) {
    var itemsHtml = (alertItem.items || []).map(function (it) {
      return (
        '<div class="bulletin-alert-item">' +
          (it.heading ? "<h3>" + esc(it.heading) + "</h3>" : "") +
          "<p>" + esc(it.text) + "</p>" +
        "</div>"
      );
    }).join("");

    var valInfo = evaluateValidity(alertItem.validUntil);

    return (
      '<section class="bulletin-card is-alert">' +
        (alertItem.label ? '<p class="bulletin-tag is-ink">' + esc(alertItem.label) + "</p>" : "") +
        "<h2>" + esc(alertItem.title) + "</h2>" +
        ((alertItem.date || valInfo.html)
          ? '<p class="bulletin-meta">' + (alertItem.date ? ("通告日期：" + esc(alertItem.date)) : "") + (alertItem.date && valInfo.html ? " " : "") + valInfo.html + "</p>"
          : "") +
        '<div class="bulletin-alert-grid">' + itemsHtml + "</div>" +
      "</section>"
    );
  }

  function renderNoticeRow(n, opts) {
    var options = opts || {};
    var isExpiredArchive = !!options.isExpiredArchive;
    var regionPrefix = options.region ? ('<span class="bulletin-expired-region-tag">' + esc(options.region) + "</span>") : "";
    var valInfo = evaluateValidity(n.validUntil);
    var hasExplicitOrigin = /^[A-Z]{3}$/.test(String(n.origin || "").trim().toUpperCase());
    var originBadgeHtml = (!hasExplicitOrigin && !isExpiredArchive)
      ? '<span class="bulletin-origin-tbd">多口岸 · 询价选起运港</span>'
      : "";

    var dests = normalizeNoticeDests(n);
    var pillsHtml = "";
    if (!isExpiredArchive && dests.length > 1) {
      pillsHtml =
        '<div class="bulletin-dest-pills" aria-label="单目的港快捷询价">' +
          '<span class="bulletin-dest-hint">选目的港直询：</span>' +
          dests.map(function (code) {
            return (
              '<a class="bulletin-dest-pill" data-dest-pill="' + esc(code) + '" href="' + esc(buildInquiryHref(n, code)) + '">' +
                esc(code) + "<span>询价 →</span>" +
              "</a>"
            );
          }).join("") +
        "</div>";
    }

    var actionsHtml = isExpiredArchive
      ? (
          '<div class="bulletin-actions">' +
            '<a class="bulletin-routes-link" href="' + esc(buildRoutesHref(n)) + '">查时刻 →</a>' +
          "</div>"
        )
      : (
          '<div class="bulletin-actions">' +
            '<a class="bulletin-routes-link" href="' + esc(buildRoutesHref(n)) + '">查时刻 →</a>' +
            '<a class="bulletin-ask" href="' + esc(buildInquiryHref(n)) + '">询价 →</a>' +
          "</div>"
        );

    return (
      '<article class="bulletin-row' + (valInfo.state === "expired" ? " is-expired-row" : "") + '">' +
        '<div class="bulletin-route-wrap">' +
          '<h3 class="bulletin-route">' +
            regionPrefix +
            (n.carrier ? '<span class="bulletin-carrier">' + esc(n.carrier) + "</span> " : "") +
            "<span>" + esc(n.route) + "</span>" +
          "</h3>" +
          '<div style="display:inline-flex;align-items:center;gap:6px;flex-wrap:wrap;">' +
            originBadgeHtml +
            valInfo.html +
          "</div>" +
        "</div>" +
        '<div class="bulletin-content-col">' +
          '<div class="bulletin-body">' +
            "<p>" + esc(n.text) + "</p>" +
            actionsHtml +
          "</div>" +
          pillsHtml +
        "</div>" +
      "</article>"
    );
  }

  function renderSection(sec) {
    var notices = sec.notices || [];
    var rowsHtml = notices.map(function (n) {
      return renderNoticeRow(n, { isExpiredArchive: false });
    }).join("");

    return (
      '<section class="bulletin-region" id="' + esc(sec.id || "") + '">' +
        '<div class="bulletin-region-head">' +
          "<h2>" + esc(sec.region) + "</h2>" +
          '<span class="bulletin-count">' + notices.length + " 条在收通知</span>" +
        "</div>" +
        '<div class="bulletin-list">' + rowsHtml + "</div>" +
      "</section>"
    );
  }

  /* 未来 window.CARGO_NEWS_DATA 外部情报流三重安全闸门：
   * 1. runStatus 存在且 !== "failed"（仅接受 success / partial）
   * 2. pageUpdated 距当前时间 <= 72 小时
   * 3. 单条事件发生/取证日期在近 14 天内（过滤旧闻）
   * 未挂载或任一条件不满足时 100% 零痕迹静默返回 ""
   */
  function renderVerifiedCargoNews(newsData) {
    if (!newsData || typeof newsData !== "object") return "";
    var status = String(newsData.runStatus || "").trim().toLowerCase();
    if (!status || status === "failed") return "";

    var nowMs = Date.now();
    if (typeof window.__NOTICES_NOW_MS === "number" && isFinite(window.__NOTICES_NOW_MS)) {
      nowMs = window.__NOTICES_NOW_MS;
    }

    var updatedMs = Date.parse(String(newsData.pageUpdated || ""));
    if (!isFinite(updatedMs)) return "";
    var ageHours = (nowMs - updatedMs) / (3600 * 1000);
    if (ageHours > 72 || ageHours < -2) return "";

    var rawItems = Array.isArray(newsData.items) ? newsData.items : [];
    var maxEventAgeMs = 14 * 24 * 3600 * 1000;
    var freshItems = rawItems.filter(function (it) {
      if (!it || !it.title) return false;
      var dateCandidate = String(it.evidenceThrough || it.occurred || it.date || "");
      var m = dateCandidate.match(/\d{4}-\d{2}-\d{2}/);
      if (!m) return false;
      var evMs = Date.parse(m[0] + "T00:00:00+08:00");
      if (!isFinite(evMs)) return false;
      var diff = nowMs - evMs;
      return diff >= -86400000 && diff <= maxEventAgeMs;
    }).slice(0, 6);

    if (!freshItems.length) return "";

    var cardsHtml = freshItems.map(function (it) {
      var iataMatch = String(it.airports || "").toUpperCase().match(/\b[A-Z]{3}\b/);
      var firstIata = iataMatch ? iataMatch[0] : "";
      var dateMatch = String(it.evidenceThrough || it.occurred || "").match(/\d{4}-\d{2}-\d{2}/);
      var dateStr = dateMatch ? dateMatch[0] : "";

      var srcLinks = "";
      if (Array.isArray(it.sources) && it.sources.length) {
        srcLinks =
          '<span class="cargo-news-sources">' +
          it.sources.slice(0, 2).map(function (pair) {
            if (!Array.isArray(pair) || pair.length < 2) return "";
            var u = String(pair[1] || "");
            if (!/^https?:\/\//i.test(u)) return "";
            return '<a href="' + esc(u) + '" target="_blank" rel="noopener noreferrer">' + esc(pair[0] || "官方信源") + " ↗</a>";
          }).filter(Boolean).join("") +
          "</span>";
      }

      var actionLinks = firstIata
        ? (
            '<span class="bulletin-actions">' +
              '<a class="bulletin-routes-link" href="routes.html#q=' + esc(firstIata) + '">查替代航线 →</a>' +
              '<a class="bulletin-ask" href="inquiry.html?dest=' + esc(firstIata) + '&from=notices">询舱位 →</a>' +
            "</span>"
          )
        : '<a class="bulletin-ask" href="inquiry.html?from=notices">询舱位 →</a>';

      return (
        '<article class="cargo-news-item">' +
          '<div class="cargo-news-meta">' +
            "<span>" + esc([it.region, it.type, firstIata].filter(Boolean).join(" · ")) + "</span>" +
            (dateStr ? "<span>" + esc(dateStr) + "</span>" : "") +
          "</div>" +
          "<h3>" + esc(it.title) + "</h3>" +
          "<p>" + esc(it.fact || it.impact || "") + "</p>" +
          '<div class="cargo-news-foot">' + srcLinks + actionLinks + "</div>" +
        "</article>"
      );
    }).join("");

    return (
      '<section class="bulletin-card is-cargo-news" id="verified-cargo-news">' +
        '<p class="bulletin-tag">行业口岸运行动态 · 公开信源核验</p>' +
        "<h2>近期全球空运口岸与航司运行异动</h2>" +
        '<p class="bulletin-meta">最近巡检更新：' + esc(String(newsData.pageUpdated).slice(0, 16).replace("T", " ")) + " · 仅展示近 14 天内经公开信源核实的运行动态</p>" +
        '<div class="cargo-news-list">' + cardsHtml + "</div>" +
      "</section>"
    );
  }

  function render() {
    var data = window.NOTICES_DATA || {};
    var rawPinned = (data.pinned && data.pinned.title) ? data.pinned : null;
    var rawAlerts = Array.isArray(data.alerts) ? data.alerts : [];
    var rawSections = Array.isArray(data.sections) ? data.sections.filter(function (s) {
      return s && Array.isArray(s.notices) && s.notices.length > 0;
    }) : [];
    var newsHtml = renderVerifiedCargoNews(window.CARGO_NEWS_DATA);

    var activePinned = null;
    var expiredBlocks = [];
    var expiredCount = 0;

    if (rawPinned) {
      if (evaluateValidity(rawPinned.validUntil).state === "expired") {
        expiredBlocks.push(renderPinned(rawPinned));
        expiredCount++;
      } else {
        activePinned = rawPinned;
      }
    }

    var activeAlerts = [];
    rawAlerts.forEach(function (a) {
      if (!a) return;
      if (evaluateValidity(a.validUntil).state === "expired") {
        expiredBlocks.push(renderAlert(a));
        expiredCount++;
      } else {
        activeAlerts.push(a);
      }
    });

    var activeSections = [];
    var expiredNoticeRowsHtml = [];
    rawSections.forEach(function (sec) {
      var actList = [];
      (sec.notices || []).forEach(function (n) {
        if (!n) return;
        if (evaluateValidity(n.validUntil).state === "expired") {
          expiredNoticeRowsHtml.push(renderNoticeRow(n, { isExpiredArchive: true, region: sec.region }));
          expiredCount++;
        } else {
          actList.push(n);
        }
      });
      if (actList.length > 0) {
        activeSections.push({
          id: sec.id,
          region: sec.region,
          notices: actList
        });
      }
    });

    var hasAnyConfigured = !!(rawPinned || rawAlerts.length || rawSections.length);
    var hasAnyActive = !!(activePinned || activeAlerts.length || activeSections.length);

    if (issueDateEl) {
      if (data.issueDate && hasAnyConfigured) {
        issueDateEl.hidden = false;
        issueDateEl.innerHTML = "板报更新日期：<strong>" + esc(data.issueDate) + "</strong>" +
          (!hasAnyActive && expiredCount > 0 ? " · 本期通告收货窗口均已截止" : "");
      } else {
        issueDateEl.hidden = true;
      }
    }

    if (!hasAnyConfigured && !newsHtml) {
      root.innerHTML =
        '<section class="bulletin-standby" aria-label="公告板当前状态">' +
          '<div class="bulletin-standby-head">' +
            "<h2>日常通知板</h2>" +
            "<span>当前暂无新通告</span>" +
          "</div>" +
          "<p>口岸交仓与仓储服务通知、航班货邮装载调整及各航向日常收货通告发布后，将按板报形式在此即时张贴。具体航线当期舱位与单票方案可直接发起在线询价确认。</p>" +
        "</section>";
      return;
    }

    var html = [];
    if (activePinned) html.push(renderPinned(activePinned));
    activeAlerts.forEach(function (a) { html.push(renderAlert(a)); });

    if (activeSections.length === 1) {
      html.push('<div class="bulletin-board is-single">' + renderSection(activeSections[0]) + "</div>");
    } else if (activeSections.length > 1) {
      var primary = renderSection(activeSections[0]);
      var secondary = activeSections.slice(1).map(renderSection).join("");
      html.push(
        '<div class="bulletin-board">' +
          '<div class="bulletin-col-main">' + primary + "</div>" +
          '<div class="bulletin-col-side">' + secondary + "</div>" +
        "</div>"
      );
    } else if (!hasAnyActive && expiredCount > 0) {
      html.push(
        '<section class="bulletin-standby" aria-label="当期在收状态">' +
          '<div class="bulletin-standby-head">' +
            "<h2>当期在收通知板</h2>" +
            "<span>上期批次已截止归档</span>" +
          "</div>" +
          "<p>上一批收货窗口已过截止日期并自动收起至下方历史归档区（不再开放旧批次直询入口）。如需查询最新航班时刻或今日实单舱位，请进入航线库或直接发起实单询价。</p>" +
        "</section>"
      );
    }

    if (newsHtml) html.push(newsHtml);

    if (expiredCount > 0) {
      var expiredBodyInner = expiredBlocks.join("") +
        (expiredNoticeRowsHtml.length
          ? ('<div class="bulletin-list">' + expiredNoticeRowsHtml.join("") + "</div>")
          : "");
      html.push(
        '<details class="bulletin-expired-archive" id="bulletin-expired-archive">' +
          "<summary>" +
            "<span>已截止历史通告（" + expiredCount + " 条）</span>" +
            "<span>点击展开回查历史口径 ↓</span>" +
          "</summary>" +
          '<div class="bulletin-expired-body">' + expiredBodyInner + "</div>" +
        "</details>"
      );
    }

    root.innerHTML = html.join("");
  }

  window.renderNoticesBoard = render;
  render();
})();
