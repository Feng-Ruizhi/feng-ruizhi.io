(function () {
  "use strict";

  /* Shared mobile top-nav right-fade mask & active item auto-center */
  (function initMobileSiteNav() {
    var nav = document.querySelector(".site-nav");
    if (!nav || nav.dataset.navReady) return;
    nav.dataset.navReady = "1";
    function syncMask() {
      var atEnd = nav.scrollWidth <= nav.clientWidth + 3 || (nav.scrollLeft + nav.clientWidth >= nav.scrollWidth - 4);
      nav.classList.toggle("is-at-end", atEnd);
    }
    nav.addEventListener("scroll", syncMask, { passive: true });
    window.addEventListener("resize", syncMask);
    var active = nav.querySelector('[aria-current="page"]');
    if (active && nav.scrollWidth > nav.clientWidth + 3) {
      var targetLeft = active.offsetLeft - (nav.clientWidth - active.offsetWidth) / 2;
      nav.scrollLeft = Math.max(0, targetLeft);
    }
    syncMask();
  })();

  /* Shared clipboard helper for [data-pm-copy] buttons (wechat.html & profile modal) */
  function flashCopyBtn(btn, doneText) {
    if (!btn) return;
    var prev = btn.getAttribute("data-orig-label") || btn.textContent;
    btn.setAttribute("data-orig-label", prev);
    btn.textContent = doneText || "已复制";
    setTimeout(function () {
      btn.textContent = prev;
    }, 1800);
  }

  function execFallbackCopy(text) {
    try {
      if (document.queryCommandSupported && document.queryCommandSupported("copy") === false) {
        return false;
      }
      var ta = document.createElement("textarea");
      ta.value = text;
      ta.setAttribute("readonly", "");
      ta.style.position = "fixed";
      ta.style.top = "-9999px";
      ta.style.opacity = "0";
      document.body.appendChild(ta);
      ta.focus();
      ta.select();
      if (typeof ta.setSelectionRange === "function") {
        ta.setSelectionRange(0, ta.value.length);
      }
      var ok = document.execCommand("copy");
      document.body.removeChild(ta);
      return ok === true;
    } catch (e) {
      return false;
    }
  }

  function showManualCopyFallback(btn, text) {
    var host =
      (btn && (btn.closest(".pm-contact-drawer") || btn.closest(".contact-meta-strip") || btn.parentElement)) ||
      document.body;
    var bar = host.querySelector(".pm-manual-copy-bar");
    if (!bar) {
      bar = document.createElement("div");
      bar.className = "pm-manual-copy-bar";
      bar.setAttribute("role", "status");
      var label = document.createElement("span");
      label.textContent = "自动复制受限，请按 ⌘C / Ctrl+C 或长按复制：";
      var inp = document.createElement("input");
      inp.type = "text";
      inp.readOnly = true;
      inp.className = "pm-manual-copy-input";
      inp.setAttribute("aria-label", "手动复制内容");
      bar.appendChild(label);
      bar.appendChild(inp);
      host.appendChild(bar);
    }
    var inputEl = bar.querySelector(".pm-manual-copy-input");
    if (inputEl) {
      inputEl.value = text;
      inputEl.focus();
      inputEl.select();
      if (typeof inputEl.setSelectionRange === "function") {
        inputEl.setSelectionRange(0, inputEl.value.length);
      }
    }
  }

  function handleCopyFailure(text, btn) {
    flashCopyBtn(btn, "复制受限 · 请手动复制");
    showManualCopyFallback(btn, text);
  }

  function copyString(text, btn, doneText) {
    if (navigator.clipboard && typeof navigator.clipboard.writeText === "function") {
      navigator.clipboard.writeText(text).then(function () {
        var host = btn && (btn.closest(".pm-contact-drawer") || btn.closest(".contact-meta-strip") || btn.parentElement);
        var oldBar = host && host.querySelector(".pm-manual-copy-bar");
        if (oldBar) oldBar.remove();
        flashCopyBtn(btn, doneText);
      }).catch(function () {
        if (execFallbackCopy(text)) {
          flashCopyBtn(btn, doneText);
        } else {
          handleCopyFailure(text, btn);
        }
      });
      return;
    }
    if (execFallbackCopy(text)) {
      flashCopyBtn(btn, doneText);
    } else {
      handleCopyFailure(text, btn);
    }
  }

  document.addEventListener("click", function (e) {
    var copyBtn = e.target.closest("[data-pm-copy]");
    if (!copyBtn) return;
    var val = copyBtn.getAttribute("data-pm-copy") || "";
    var label = copyBtn.getAttribute("data-pm-copy-done") || "已复制";
    if (val) copyString(val, copyBtn, label);
  });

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

  /* 100% verbatim addresses verified from media/profile/page-28.webp */
  var VERIFIED_ADDRESSES = [
    "深圳市深圳宝安机场联检综合楼416、417室",
    "深圳市宝安区新安街道22区勤诚达大厦1001、1002、1005-1012室",
    "广州市花都区花东镇九一村空港大道9号空港电商国际产业园A2栋203室",
    "成都市简阳市天府机场国际货运区中航货站东辅楼202室"
  ];

  var modal = null;
  var currentPage = 1;
  var viewMode = "slide"; // "slide" | "scroll"
  var isZoomed = false;
  var manualContactOpen = false;
  var lastFocusedEl = null;
  var scrollObserver = null;
  var scrollRafPending = false;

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

  function isViewportPinched() {
    return !!(window.visualViewport && window.visualViewport.scale > 1.05);
  }

  function syncContactDrawerVisibility(pageNo) {
    var drawer = document.getElementById("pm-contact-drawer");
    var toggleBtn = document.getElementById("pm-toggle-contact-btn");
    if (!drawer) return;
    var show = pageNo === TOTAL_PAGES || manualContactOpen;
    drawer.hidden = !show;
    if (toggleBtn) {
      toggleBtn.setAttribute("aria-expanded", show ? "true" : "false");
      toggleBtn.classList.toggle("is-active", show);
    }
  }

  function updateIndicatorsAndChapters(pageNo) {
    var badge = document.getElementById("pm-page-indicator");
    if (badge) badge.textContent = "第 " + pageNo + " / " + TOTAL_PAGES + " 页";

    var footCount = document.getElementById("pm-foot-count");
    if (footCount) footCount.textContent = pageNo + " / " + TOTAL_PAGES;

    var atFirst = pageNo <= 1;
    var atLast = pageNo >= TOTAL_PAGES;
    var prevBtn = document.getElementById("pm-prev-btn");
    var nextBtn = document.getElementById("pm-next-btn");
    var footPrev = document.getElementById("pm-foot-prev");
    var footNext = document.getElementById("pm-foot-next");
    if (prevBtn) prevBtn.disabled = atFirst;
    if (footPrev) footPrev.disabled = atFirst;
    if (nextBtn) nextBtn.disabled = atLast;
    if (footNext) footNext.disabled = atLast;

    if (modal) {
      modal.querySelectorAll(".pm-chapter-tab").forEach(function (btn) {
        var idx = parseInt(btn.getAttribute("data-ch-idx"), 10);
        var ch = CHAPTERS[idx];
        var active = ch && pageNo >= ch.start && pageNo <= ch.end;
        btn.classList.toggle("is-active", !!active);
      });
    }

    syncContactDrawerVisibility(pageNo);
  }

  function setSlideZoom(enable, focusClientX, focusClientY) {
    var slideFrame = document.getElementById("pm-slide-frame");
    var slideImg = document.getElementById("pm-slide-img");
    var zoomBtn = document.getElementById("pm-zoom-btn");
    if (!slideFrame || !slideImg) return;

    var ratioX = 0.5;
    var ratioY = 0.5;
    if (enable && typeof focusClientX === "number" && typeof focusClientY === "number") {
      var rect = slideImg.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        ratioX = Math.min(1, Math.max(0, (focusClientX - rect.left) / rect.width));
        ratioY = Math.min(1, Math.max(0, (focusClientY - rect.top) / rect.height));
      }
    }

    isZoomed = !!enable;
    slideFrame.classList.toggle("is-zoomed", isZoomed);

    if (zoomBtn) {
      zoomBtn.setAttribute("aria-pressed", isZoomed ? "true" : "false");
      zoomBtn.textContent = isZoomed ? "还原 1×" : "放大 2×";
    }

    if (isZoomed) {
      slideFrame.scrollLeft = Math.max(0, slideImg.offsetWidth * ratioX - slideFrame.clientWidth / 2);
      slideFrame.scrollTop = Math.max(0, slideImg.offsetHeight * ratioY - slideFrame.clientHeight / 2);
    } else {
      slideFrame.scrollLeft = 0;
      slideFrame.scrollTop = 0;
    }
  }

  function syncScrollCurrentPage() {
    if (viewMode !== "scroll") return;
    var scrollStage = document.getElementById("pm-stage-scroll");
    if (!scrollStage || scrollStage.hidden) return;
    var bestPage = currentPage;
    if (scrollStage.scrollHeight > scrollStage.clientHeight &&
        scrollStage.scrollTop + scrollStage.clientHeight >= scrollStage.scrollHeight - 12) {
      bestPage = TOTAL_PAGES;
    } else {
      var probeY = scrollStage.scrollTop + Math.min(72, Math.max(24, scrollStage.clientHeight * 0.12));
      var figures = scrollStage.querySelectorAll(".pm-scroll-page");
      var minDist = Infinity;
      for (var i = 0; i < figures.length; i++) {
        var fig = figures[i];
        var top = fig.offsetTop;
        var bottom = top + fig.offsetHeight;
        var pNo = parseInt(fig.getAttribute("data-pm-page"), 10) || (i + 1);
        if (probeY >= top && probeY <= bottom) {
          bestPage = pNo;
          minDist = 0;
          break;
        }
        var dist = Math.min(Math.abs(probeY - top), Math.abs(probeY - bottom));
        if (dist < minDist) {
          minDist = dist;
          bestPage = pNo;
        }
      }
    }
    if (bestPage !== currentPage) {
      currentPage = bestPage;
      updateIndicatorsAndChapters(currentPage);
    }
  }

  function attachScrollObserver(scrollStage) {
    if (scrollObserver || typeof IntersectionObserver === "undefined") return;
    scrollObserver = new IntersectionObserver(function () {
      if (viewMode !== "scroll" || scrollStage.hidden) return;
      syncScrollCurrentPage();
    }, {
      root: scrollStage,
      rootMargin: "0px 0px -65% 0px",
      threshold: [0, 0.25, 0.5, 0.75, 1]
    });

    scrollStage.querySelectorAll(".pm-scroll-page").forEach(function (fig) {
      scrollObserver.observe(fig);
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
        '<figure class="pm-scroll-page" id="pm-scroll-p' + i + '" data-pm-page="' + i + '">' +
          '<img loading="lazy" decoding="async" width="1800" height="1013" src="' + slideSrc(i) + '" alt="深圳市大运国际货运企业画册 第 ' + i + ' 页">' +
          "<figcaption>第 " + i + " / " + TOTAL_PAGES + " 页</figcaption>" +
        "</figure>"
      );
    }

    var addrRowsHtml = VERIFIED_ADDRESSES.map(function (addr, idx) {
      return (
        '<div class="pm-addr-item">' +
          "<span>" + (idx + 1) + ". " + addr + "</span>" +
          '<button type="button" class="pm-copy-chip" data-pm-copy="' + addr + '" data-pm-copy-done="已复制地址">复制</button>' +
        "</div>"
      );
    }).join("");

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
            '<a class="pm-link-btn" href="wechat.html">微信交流</a>' +
            '<button type="button" class="pm-link-btn" id="pm-toggle-contact-btn" aria-expanded="false">联系信息</button>' +
            '<a class="pm-link-btn pm-pdf-open-link" href="' + PDF_URL + '" target="_blank" rel="noopener">新窗口打开 PDF ↗</a>' +
            '<a class="pm-link-btn" href="' + PDF_URL + '" download="深圳市大运国际货运-企业画册.pdf">下载 PDF ↓</a>' +
            '<button type="button" class="pm-close-btn" id="pm-close-btn" aria-label="关闭企业画册预览">关闭 ✕</button>' +
          "</div>" +
        "</header>" +

        '<nav class="pm-chapters" aria-label="画册章节快速跳转">' +
          chapterBtnsHtml +
        "</nav>" +

        '<div class="pm-stage-slide" id="pm-stage-slide">' +
          '<button type="button" class="pm-nav-arrow is-prev" id="pm-prev-btn" aria-label="上一页">←</button>' +
          '<div class="pm-slide-frame" id="pm-slide-frame">' +
            '<img id="pm-slide-img" width="1800" height="1013" src="' + slideSrc(1) + '" alt="深圳市大运国际货运企业画册 第 1 页">' +
          "</div>" +
          '<button type="button" class="pm-nav-arrow is-next" id="pm-next-btn" aria-label="下一页">→</button>' +
        "</div>" +

        '<div class="pm-stage-scroll" id="pm-stage-scroll" hidden>' +
          scrollListHtml.join("") +
        "</div>" +

        '<section class="pm-contact-drawer" id="pm-contact-drawer" aria-label="企业画册第28页核实联系信息与地址" hidden>' +
          '<div class="pm-contact-top">' +
            "<div><strong>业务联系：</strong>" +
              '<a href="tel:0755-29910682">0755-29910682</a>、<a href="tel:' + ["+86", "136", "8245", "9811"].join("") + '">' + ["+86 ", "136", "8245", "9811"].join("") + '</a>' +
              ' ｜ <a href="mailto:bill.feng@lucky-way.com">bill.feng@lucky-way.com</a> ' +
              '<button type="button" class="pm-copy-chip" data-pm-copy="bill.feng@lucky-way.com" data-pm-copy-done="已复制邮箱">复制邮箱</button>' +
            "</div>" +
            '<div class="pm-contact-sub"><strong>投诉建议：</strong>' +
              '<a href="tel:0755-29910709">0755-29910709</a>、<a href="tel:0755-29910218">0755-29910218</a> ｜ <a href="mailto:cm@lucky-way.com">cm@lucky-way.com</a>' +
            "</div>" +
          "</div>" +
          '<div class="pm-addr-grid">' + addrRowsHtml + "</div>" +
        "</section>" +

        '<footer class="pm-footer" id="pm-footer">' +
          '<div class="pm-footer-left">' +
            '<span class="pm-kbd-hint">支持 ← / → 翻页，双击画面切换 2× 放大</span>' +
            '<a class="inline-link" href="wechat.html">关于与联系 →</a>' +
          "</div>" +
          '<div class="pm-pager-controls">' +
            '<button type="button" class="pm-step-btn" id="pm-zoom-btn" aria-pressed="false">放大 2×</button>' +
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
    document.getElementById("pm-zoom-btn").addEventListener("click", function () {
      setSlideZoom(!isZoomed);
    });
    document.getElementById("pm-toggle-contact-btn").addEventListener("click", function () {
      var drawer = document.getElementById("pm-contact-drawer");
      var toggleBtn = document.getElementById("pm-toggle-contact-btn");
      if (currentPage === TOTAL_PAGES) {
        manualContactOpen = false;
        if (drawer) {
          drawer.hidden = !drawer.hidden;
          var isOpen = !drawer.hidden;
          if (toggleBtn) {
            toggleBtn.setAttribute("aria-expanded", isOpen ? "true" : "false");
            toggleBtn.classList.toggle("is-active", isOpen);
          }
        }
      } else {
        manualContactOpen = !manualContactOpen;
        syncContactDrawerVisibility(currentPage);
      }
    });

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

    var slideStage = document.getElementById("pm-stage-slide");
    var slideFrame = document.getElementById("pm-slide-frame");
    var scrollStage = document.getElementById("pm-stage-scroll");

    /* Scroll sync on long-scroll mode */
    attachScrollObserver(scrollStage);
    scrollStage.addEventListener("scroll", function () {
      if (scrollRafPending) return;
      scrollRafPending = true;
      window.requestAnimationFrame(function () {
        scrollRafPending = false;
        syncScrollCurrentPage();
      });
    }, { passive: true });

    /* Desktop double-click 2x zoom toggle */
    slideFrame.addEventListener("dblclick", function (e) {
      e.preventDefault();
      setSlideZoom(!isZoomed, e.clientX, e.clientY);
    });

    /* Touch swipe + multi-touch / visualViewport pinch guard + double-tap 2x zoom */
    var touchStartX = 0;
    var touchStartY = 0;
    var touchMoved = false;
    var touchGestureLocked = false;
    var lastTapTs = 0;
    var lastTapX = 0;
    var lastTapY = 0;

    slideStage.addEventListener("touchstart", function (e) {
      if (!e.touches || e.touches.length > 1 || isViewportPinched()) {
        touchGestureLocked = true;
        touchStartX = 0;
        touchStartY = 0;
        lastTapTs = 0;
        return;
      }
      if (e.touches.length === 1) {
        touchGestureLocked = false;
        touchMoved = false;
        touchStartX = e.touches[0].clientX;
        touchStartY = e.touches[0].clientY;
      }
    }, { passive: true });

    slideStage.addEventListener("touchmove", function (e) {
      if (!e.touches || e.touches.length > 1 || isViewportPinched()) {
        touchGestureLocked = true;
        touchStartX = 0;
        touchStartY = 0;
        return;
      }
      if (touchStartX && e.touches.length === 1) {
        var moveDx = Math.abs(e.touches[0].clientX - touchStartX);
        var moveDy = Math.abs(e.touches[0].clientY - touchStartY);
        if (moveDx > 12 || moveDy > 12) {
          touchMoved = true;
        }
      }
    }, { passive: true });

    slideStage.addEventListener("touchcancel", function () {
      touchGestureLocked = true;
      touchStartX = 0;
      touchStartY = 0;
    }, { passive: true });

    slideStage.addEventListener("touchend", function (e) {
      if (touchGestureLocked || isViewportPinched()) {
        if (!e.touches || e.touches.length === 0) {
          touchGestureLocked = false;
        }
        touchStartX = 0;
        touchStartY = 0;
        return;
      }
      if (!touchStartX || !e.changedTouches || !e.changedTouches.length) return;
      if (e.target && e.target.closest("button")) {
        touchStartX = 0;
        touchStartY = 0;
        return;
      }

      var endX = e.changedTouches[0].clientX;
      var endY = e.changedTouches[0].clientY;
      var dx = endX - touchStartX;
      var dy = endY - touchStartY;
      touchStartX = 0;
      touchStartY = 0;

      /* Double-tap detection for 2x zoom toggle */
      if (!touchMoved && Math.abs(dx) < 16 && Math.abs(dy) < 16) {
        var now = Date.now();
        if (now - lastTapTs < 320 && Math.abs(endX - lastTapX) < 28 && Math.abs(endY - lastTapY) < 28) {
          lastTapTs = 0;
          setSlideZoom(!isZoomed, endX, endY);
          return;
        }
        lastTapTs = now;
        lastTapX = endX;
        lastTapY = endY;
        return;
      }

      /* Single-finger horizontal swipe page flip (disabled while zoomed 2x so user can pan freely) */
      if (isZoomed) return;
      if (Math.abs(dx) > 48 && Math.abs(dx) > Math.abs(dy) * 1.25) {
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
    var zoomBtn = document.getElementById("pm-zoom-btn");
    var footPrev = document.getElementById("pm-foot-prev");
    var footNext = document.getElementById("pm-foot-next");

    if (isZoomed) setSlideZoom(false);

    modal.querySelectorAll("[data-pm-mode]").forEach(function (btn) {
      btn.classList.toggle("is-active", btn.getAttribute("data-pm-mode") === viewMode);
    });

    if (viewMode === "scroll") {
      slideStage.hidden = true;
      scrollStage.hidden = false;
      if (zoomBtn) zoomBtn.hidden = true;
      if (footPrev) footPrev.hidden = true;
      if (footNext) footNext.hidden = true;
      var targetFig = document.getElementById("pm-scroll-p" + currentPage);
      if (targetFig) targetFig.scrollIntoView({ behavior: "instant", block: "start" });
      updateIndicatorsAndChapters(currentPage);
    } else {
      scrollStage.hidden = true;
      slideStage.hidden = false;
      if (zoomBtn) zoomBtn.hidden = false;
      if (footPrev) footPrev.hidden = false;
      if (footNext) footNext.hidden = false;
      renderSlideState();
    }
  }

  function renderSlideState() {
    if (isZoomed) setSlideZoom(false);
    var img = document.getElementById("pm-slide-img");
    if (img) {
      img.src = slideSrc(currentPage);
      img.alt = "深圳市大运国际货运企业画册 第 " + currentPage + " 页";
    }
    updateIndicatorsAndChapters(currentPage);
    preloadAround(currentPage);
  }

  function goToPage(pageNo, scrollIfNeeded) {
    if (pageNo < 1) pageNo = 1;
    if (pageNo > TOTAL_PAGES) pageNo = TOTAL_PAGES;
    currentPage = pageNo;
    if (viewMode === "scroll") {
      updateIndicatorsAndChapters(currentPage);
      if (scrollIfNeeded) {
        var targetFig = document.getElementById("pm-scroll-p" + currentPage);
        if (targetFig) targetFig.scrollIntoView({ behavior: "smooth", block: "start" });
      }
    } else {
      renderSlideState();
    }
  }

  function openModal(startPage) {
    lastFocusedEl = document.activeElement;
    ensureModal();
    manualContactOpen = false;
    currentPage = startPage || 1;
    modal.hidden = false;
    document.body.style.overflow = "hidden";
    if (viewMode === "scroll") {
      var targetFig = document.getElementById("pm-scroll-p" + currentPage);
      if (targetFig) targetFig.scrollIntoView({ behavior: "instant", block: "start" });
      updateIndicatorsAndChapters(currentPage);
    } else {
      renderSlideState();
    }
    document.getElementById("pm-close-btn").focus();
  }

  function closeModal() {
    if (!modal || modal.hidden) return;
    if (isZoomed) setSlideZoom(false);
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
      if (isZoomed) {
        setSlideZoom(false);
      } else {
        closeModal();
      }
    } else if (viewMode === "slide" && e.key === "ArrowRight") {
      e.preventDefault();
      goToPage(currentPage + 1);
    } else if (viewMode === "slide" && e.key === "ArrowLeft") {
      e.preventDefault();
      goToPage(currentPage - 1);
    }
  });
})();
