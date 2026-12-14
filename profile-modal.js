(function () {
  "use strict";

  var PDF_URL = "lucky-way-profile.pdf";
  var TOTAL_PAGES = 28;
  var CHAPTERS = [
    { label: "封面", start: 1, end: 2 },
    { label: "关于我们", start: 3, end: 9 },
    { label: "经营业务", start: 10, end: 13 },
    { label: "科技赋能", start: 14, end: 19 },
    { label: "解决方案", start: 20, end: 24 },
    { label: "选择我们", start: 25, end: 27 },
    { label: "联系我们", start: 28, end: 28 }
  ];

  var modal = null;
  var currentPage = 1;
  var viewMode = "slide"; // "slide" | "scroll"
  var lastFocusedEl = null;

  function pad2(n) {
    return n < 10 ? "0" + n : String(n);
  }

  function slideSrc(pageNo) {
    return "media/profile/page-" + pad2(pageNo) + ".webp";
  }

  function preloadAround(pageNo) {
    [pageNo - 1, pageNo + 1, pageNo + 2].forEach(function (n) {
      if (n >= 1 && n <= TOTAL_PAGES) {
        var img = new Image();
        img.src = slideSrc(n);
      }
    });
  }

  function ensureModal() {
    if (modal) return modal;

    var wrap = document.createElement("div");
    wrap.className = "profile-modal-backdrop";
    wrap.id = "lwl-profile-modal";
    wrap.setAttribute("role", "dialog");
    wrap.setAttribute("aria-modal", "true");
    wrap.setAttribute("aria-labelledby", "lwl-modal-title");
    wrap.hidden = true;

    var chapterBtnsHtml = CHAPTERS.map(function (ch, idx) {
      return (
        '<button type="button" class="pm-chapter-tab" data-jump-page="' + ch.start + '" data-ch-idx="' + idx + '">' +
        ch.label +
        "</button>"
      );
    }).join("");

    var scrollListHtml = [];
    for (var i = 1; i <= TOTAL_PAGES; i++) {
      scrollListHtml.push(
        '<figure class="pm-scroll-page" id="pm-scroll-p' + i + '">' +
          '<img loading="lazy" src="' + slideSrc(i) + '" alt="深圳市大运国际货运企业画册 第 ' + i + ' 页">' +
          "<figcaption>第 " + i + " / " + TOTAL_PAGES + " 页</figcaption>" +
        "</figure>"
      );
    }

    wrap.innerHTML =
      '<div class="profile-modal-dialog">' +
        '<header class="pm-header">' +
          '<div class="pm-title-group">' +
            '<h2 id="lwl-modal-title">深圳市大运国际货运有限公司 · 企业画册</h2>' +
            '<span class="pm-page-badge" id="pm-page-indicator">第 1 / 28 页</span>' +
          "</div>" +
          '<div class="pm-header-actions">' +
            '<div class="pm-mode-switch" role="radiogroup" aria-label="浏览模式">' +
              '<button type="button" class="pm-mode-btn is-active" data-pm-mode="slide">翻页浏览</button>' +
              '<button type="button" class="pm-mode-btn" data-pm-mode="scroll">长卷通览</button>' +
            "</div>" +
            '<a class="pm-link-btn" href="' + PDF_URL + '" target="_blank" rel="noopener">新窗口打开 PDF ↗</a>' +
            '<a class="pm-link-btn" href="' + PDF_URL + '" download="深圳市大运国际货运-企业画册.pdf">下载 PDF ↓</a>' +
            '<button type="button" class="pm-close-btn" id="pm-close-btn" aria-label="关闭企业画册预览">关闭 ✕</button>' +
          "</div>" +
        "</header>" +

        '<nav class="pm-chapters" aria-label="画册章节快速跳转">' +
          chapterBtnsHtml +
        "</nav>" +

        '<div class="pm-stage-slide" id="pm-stage-slide">' +
          '<button type="button" class="pm-nav-arrow is-prev" id="pm-prev-btn" aria-label="上一页">←</button>' +
          '<div class="pm-slide-frame">' +
            '<img id="pm-slide-img" src="' + slideSrc(1) + '" alt="深圳市大运国际货运企业画册 第 1 页">' +
          "</div>" +
          '<button type="button" class="pm-nav-arrow is-next" id="pm-next-btn" aria-label="下一页">→</button>' +
        "</div>" +

        '<div class="pm-stage-scroll" id="pm-stage-scroll" hidden>' +
          scrollListHtml.join("") +
        "</div>" +

        '<footer class="pm-footer" id="pm-footer">' +
          "<span>支持键盘 ← / → 方向键翻页，按 Esc 关闭预览</span>" +
          '<div class="pm-pager-controls">' +
            '<button type="button" class="pm-step-btn" id="pm-foot-prev">上一页</button>' +
            '<span id="pm-foot-count">1 / 28</span>' +
            '<button type="button" class="pm-step-btn" id="pm-foot-next">下一页</button>' +
          "</div>" +
        "</footer>" +
      "</div>";

    document.body.appendChild(wrap);
    modal = wrap;

    /* Event bindings */
    wrap.addEventListener("click", function (e) {
      if (e.target === wrap) closeModal();
    });

    document.getElementById("pm-close-btn").addEventListener("click", closeModal);
    document.getElementById("pm-prev-btn").addEventListener("click", function () { goToPage(currentPage - 1); });
    document.getElementById("pm-next-btn").addEventListener("click", function () { goToPage(currentPage + 1); });
    document.getElementById("pm-foot-prev").addEventListener("click", function () { goToPage(currentPage - 1); });
    document.getElementById("pm-foot-next").addEventListener("click", function () { goToPage(currentPage + 1); });

    wrap.querySelectorAll("[data-jump-page]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        var target = parseInt(btn.getAttribute("data-jump-page"), 10) || 1;
        goToPage(target, true);
      });
    });

    wrap.querySelectorAll("[data-pm-mode]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        setMode(btn.getAttribute("data-pm-mode"));
      });
    });

    /* Touch swipe support in slide mode */
    var touchStartX = 0;
    var slideStage = document.getElementById("pm-stage-slide");
    slideStage.addEventListener("touchstart", function (e) {
      if (e.touches && e.touches.length === 1) {
        touchStartX = e.touches[0].clientX;
      }
    }, { passive: true });
    slideStage.addEventListener("touchend", function (e) {
      if (!touchStartX || !e.changedTouches || !e.changedTouches.length) return;
      var dx = e.changedTouches[0].clientX - touchStartX;
      touchStartX = 0;
      if (Math.abs(dx) > 44) {
        if (dx < 0) goToPage(currentPage + 1);
        else goToPage(currentPage - 1);
      }
    }, { passive: true });

    return modal;
  }

  function setMode(mode) {
    viewMode = mode === "scroll" ? "scroll" : "slide";
    var slideStage = document.getElementById("pm-stage-slide");
    var scrollStage = document.getElementById("pm-stage-scroll");
    var footer = document.getElementById("pm-footer");

    modal.querySelectorAll("[data-pm-mode]").forEach(function (btn) {
      btn.classList.toggle("is-active", btn.getAttribute("data-pm-mode") === viewMode);
    });

    if (viewMode === "scroll") {
      slideStage.hidden = true;
      footer.hidden = true;
      scrollStage.hidden = false;
      var targetFig = document.getElementById("pm-scroll-p" + currentPage);
      if (targetFig) targetFig.scrollIntoView({ behavior: "instant", block: "start" });
    } else {
      scrollStage.hidden = true;
      slideStage.hidden = false;
      footer.hidden = false;
      renderSlideState();
    }
  }

  function renderSlideState() {
    var img = document.getElementById("pm-slide-img");
    if (img) {
      img.src = slideSrc(currentPage);
      img.alt = "深圳市大运国际货运企业画册 第 " + currentPage + " 页";
    }

    var badge = document.getElementById("pm-page-indicator");
    if (badge) badge.textContent = "第 " + currentPage + " / " + TOTAL_PAGES + " 页";

    var footCount = document.getElementById("pm-foot-count");
    if (footCount) footCount.textContent = currentPage + " / " + TOTAL_PAGES;

    var atFirst = currentPage <= 1;
    var atLast = currentPage >= TOTAL_PAGES;
    document.getElementById("pm-prev-btn").disabled = atFirst;
    document.getElementById("pm-foot-prev").disabled = atFirst;
    document.getElementById("pm-next-btn").disabled = atLast;
    document.getElementById("pm-foot-next").disabled = atLast;

    modal.querySelectorAll(".pm-chapter-tab").forEach(function (btn) {
      var idx = parseInt(btn.getAttribute("data-ch-idx"), 10);
      var ch = CHAPTERS[idx];
      var active = ch && currentPage >= ch.start && currentPage <= ch.end;
      btn.classList.toggle("is-active", !!active);
    });

    preloadAround(currentPage);
  }

  function goToPage(pageNo, scrollIfNeeded) {
    if (pageNo < 1) pageNo = 1;
    if (pageNo > TOTAL_PAGES) pageNo = TOTAL_PAGES;
    currentPage = pageNo;
    renderSlideState();
    if (viewMode === "scroll" && scrollIfNeeded) {
      var targetFig = document.getElementById("pm-scroll-p" + currentPage);
      if (targetFig) targetFig.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  }

  function openModal(startPage) {
    lastFocusedEl = document.activeElement;
    ensureModal();
    currentPage = startPage || 1;
    modal.hidden = false;
    document.body.style.overflow = "hidden";
    renderSlideState();
    document.getElementById("pm-close-btn").focus();
  }

  function closeModal() {
    if (!modal || modal.hidden) return;
    modal.hidden = true;
    document.body.style.overflow = "";
    if (lastFocusedEl && typeof lastFocusedEl.focus === "function") {
      lastFocusedEl.focus();
    }
  }

  document.addEventListener("click", function (e) {
    var trigger = e.target.closest("[data-open-profile]");
    if (!trigger) return;
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button === 1) return;
    e.preventDefault();
    var p = parseInt(trigger.getAttribute("data-profile-page") || "1", 10) || 1;
    openModal(p);
  });

  document.addEventListener("keydown", function (e) {
    if (!modal || modal.hidden) return;
    if (e.key === "Escape") {
      e.preventDefault();
      closeModal();
    } else if (viewMode === "slide" && e.key === "ArrowRight") {
      e.preventDefault();
      goToPage(currentPage + 1);
    } else if (viewMode === "slide" && e.key === "ArrowLeft") {
      e.preventDefault();
      goToPage(currentPage - 1);
    }
  });
})();
