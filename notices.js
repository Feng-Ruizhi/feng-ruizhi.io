(function () {
  "use strict";

  var root = document.getElementById("bulletin-root");
  var issueDateEl = document.getElementById("bulletin-issue-date");
  if (!root) return;

  function esc(str) {
    return String(str || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function buildInquiryHref(notice) {
    var params = new URLSearchParams();
    if (notice.origin) params.set("origin", notice.origin);
    if (notice.dest) params.set("dest", notice.dest);
    var ref = [notice.carrier, notice.route].filter(Boolean).join(" ");
    if (ref) params.set("ref", ref);
    var qs = params.toString();
    return qs ? "inquiry.html?" + qs : "inquiry.html";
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

    return (
      '<section class="bulletin-card is-pinned">' +
        (pinned.label ? '<p class="bulletin-tag">' + esc(pinned.label) + "</p>" : "") +
        "<h2>" + esc(pinned.title) + "</h2>" +
        (pinned.meta ? '<p class="bulletin-meta">' + esc(pinned.meta) + "</p>" : "") +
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

    return (
      '<section class="bulletin-card is-alert">' +
        (alertItem.label ? '<p class="bulletin-tag is-ink">' + esc(alertItem.label) + "</p>" : "") +
        "<h2>" + esc(alertItem.title) + "</h2>" +
        (alertItem.date ? '<p class="bulletin-meta">通告日期：' + esc(alertItem.date) + "</p>" : "") +
        '<div class="bulletin-alert-grid">' + itemsHtml + "</div>" +
      "</section>"
    );
  }

  function renderSection(sec) {
    var notices = sec.notices || [];
    var rowsHtml = notices.map(function (n) {
      return (
        '<article class="bulletin-row">' +
          '<h3 class="bulletin-route">' +
            (n.carrier ? '<span class="bulletin-carrier">' + esc(n.carrier) + "</span> " : "") +
            "<span>" + esc(n.route) + "</span>" +
          "</h3>" +
          '<div class="bulletin-body">' +
            "<p>" + esc(n.text) + "</p>" +
            '<a class="bulletin-ask" href="' + esc(buildInquiryHref(n)) + '">询价 →</a>' +
          "</div>" +
        "</article>"
      );
    }).join("");

    return (
      '<section class="bulletin-region" id="' + esc(sec.id || "") + '">' +
        '<div class="bulletin-region-head">' +
          "<h2>" + esc(sec.region) + "</h2>" +
          '<span class="bulletin-count">' + notices.length + " 条通知</span>" +
        "</div>" +
        '<div class="bulletin-list">' + rowsHtml + "</div>" +
      "</section>"
    );
  }

  function render() {
    var data = window.NOTICES_DATA || {};
    var hasPinned = !!(data.pinned && data.pinned.title);
    var alerts = Array.isArray(data.alerts) ? data.alerts : [];
    var sections = Array.isArray(data.sections) ? data.sections.filter(function (s) {
      return s && Array.isArray(s.notices) && s.notices.length > 0;
    }) : [];

    if (issueDateEl) {
      if (data.issueDate && (hasPinned || alerts.length || sections.length)) {
        issueDateEl.hidden = false;
        issueDateEl.innerHTML = "板报更新日期：<strong>" + esc(data.issueDate) + "</strong>";
      } else {
        issueDateEl.hidden = true;
      }
    }

    if (!hasPinned && !alerts.length && !sections.length) {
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
    if (hasPinned) html.push(renderPinned(data.pinned));
    alerts.forEach(function (a) { html.push(renderAlert(a)); });

    if (sections.length === 1) {
      html.push('<div class="bulletin-board is-single">' + renderSection(sections[0]) + "</div>");
    } else if (sections.length > 1) {
      var primary = renderSection(sections[0]);
      var secondary = sections.slice(1).map(renderSection).join("");
      html.push(
        '<div class="bulletin-board">' +
          '<div class="bulletin-col-main">' + primary + "</div>" +
          '<div class="bulletin-col-side">' + secondary + "</div>" +
        "</div>"
      );
    }

    root.innerHTML = html.join("");
  }

  render();
})();
