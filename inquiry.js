(function () {
  "use strict";

  var STORAGE_KEY = "lwl_inquiry_archive_v1";
  var DRAFT_KEY = "lwl_inquiry_draft_v2";
  var SAVE_OPT_SESSION_KEY = "lwl_inquiry_save_opt_v1";
  var API_ENDPOINT = "/api/inquiry";
  var API_TIMEOUT_MS = 12000;
  var FALLBACK_MAIL = ["bill.feng", "lucky-way.com"].join("@");

  var FIT_REQUIREMENT_LABELS = {
    NOSE_DOOR: "原厂 B747F 掀头鼻门 (Nose Door) main-deck",
    HIGH_DECK: ">240–300 cm Freighter 超高主舱 (Q7 main-deck)",
    HIGH_CONTOUR: ">240–300 cm Freighter 超高主舱 (Q7 main-deck)",
    MAIN_DECK: "Freighter main-deck 货机主舱",
    WIDE_ULD: "宽体集装 ULD（Freighter 或 widebody belly）"
  };

  /* Mobile horizontal top-nav right-fade mask & active link centering */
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

  var form = document.getElementById("inquiry-form");
  var submitBtn = document.getElementById("inq-submit-btn");
  var copyWechatBtn = document.getElementById("inq-copy-wechat-btn");
  var receiptBox = document.getElementById("inquiry-receipt");

  var originFieldWrap = document.getElementById("inq-origin-field");
  var originPendingHint = document.getElementById("inq-origin-pending-hint");
  var originCustomWrap = document.getElementById("inq-origin-custom-wrap");
  var originCustomInput = document.getElementById("inq-origin-custom");
  var destInput = document.getElementById("inq-dest");
  var readyDateInput = document.getElementById("inq-ready-date");
  var carrierInput = document.getElementById("inq-carrier");
  var commodityInput = document.getElementById("inq-commodity");
  var packingSelect = document.getElementById("inq-packing");
  var pcsInput = document.getElementById("inq-pcs");
  var grossInput = document.getElementById("inq-gross");
  var cbmInput = document.getElementById("inq-cbm");
  var dimsInput = document.getElementById("inq-dims");
  var dimsTbdCheckbox = document.getElementById("inq-dims-tbd");
  var serviceSelect = document.getElementById("inq-service");
  var nameInput = document.getElementById("inq-name");
  var contactInput = document.getElementById("inq-contact");
  var emailInput = document.getElementById("inq-email");
  var remarkInput = document.getElementById("inq-remark");
  var remarkStaleAlert = document.getElementById("inq-remark-stale-alert");
  var saveLocalOptCheckbox = document.getElementById("inq-save-local-opt");
  var honeyInput = document.getElementById("inq-honey");

  var batteryPanel = document.getElementById("inq-battery-panel");
  var specialPanel = document.getElementById("inq-special-panel");
  var stackablePanel = document.getElementById("inq-stackable-panel");
  var forceShowStackable = false;

  var btnAddDimRow = document.getElementById("btn-add-dim-row");
  var btnTogglePaste = document.getElementById("btn-toggle-paste");
  var pastePanel = document.getElementById("inq-paste-panel");
  var pasteTextarea = document.getElementById("inq-packing-paste");
  var pasteErrorAlert = document.getElementById("inq-paste-error-alert");
  var btnParsePacking = document.getElementById("btn-parse-packing");
  var dimRowsList = document.getElementById("inq-dim-rows");
  var dimSummaryEl = document.getElementById("inq-dim-summary");
  var cbmMismatchAlert = document.getElementById("inq-cbm-mismatch-alert");
  var doorAlert = document.getElementById("inq-door-alert");
  var asideCopyEmailBtn = document.getElementById("aside-copy-email-btn");

  var sumRoute = document.getElementById("sum-route");
  var sumGross = document.getElementById("sum-gross");
  var sumVol = document.getElementById("sum-vol");
  var sumCw = document.getElementById("sum-cw");
  var sumDensity = document.getElementById("sum-density");

  var archiveSection = document.getElementById("inquiry-archive-section");
  var archiveBody = document.getElementById("inquiry-archive-body");
  var btnExportCsv = document.getElementById("btn-export-csv");
  var btnClearArchive = document.getElementById("btn-clear-archive");

  /* Persistent auto-sync & draft integrity state */
  var lastAutoFilledCbm = null;
  var lastAutoFilledPcs = null;
  var lastAutoFilledDims = null;
  var cbmIsAuto = false;
  var pcsIsAuto = false;
  var dimsIsAuto = false;
  var confirmedMismatchSig = "";
  var unconfirmedPasteErrors = [];
  var activeFitRequirement = "";
  var prefillContext = null; // { origin, dest, carrier, remarkPrefix, confirmedKeep }
  var pendingRefId = "";
  var pendingPayloadSig = "";

  function esc(str) {
    return String(str == null ? "" : str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function cleanNum(n) {
    var v = Number(n);
    return Number.isFinite(v) ? Number(v.toFixed(4)) : 0;
  }

  function formatDateYmd(dateObj) {
    var yyyy = dateObj.getFullYear();
    var mm = String(dateObj.getMonth() + 1).padStart(2, "0");
    var dd = String(dateObj.getDate()).padStart(2, "0");
    return yyyy + "-" + mm + "-" + dd;
  }

  function getCheckedValue(name, fallback) {
    var node = document.querySelector('input[name="' + name + '"]:checked');
    return node ? node.value : (fallback !== undefined ? fallback : "");
  }

  function setRadioValue(name, val) {
    if (!val) return false;
    var matched = false;
    document.querySelectorAll('input[name="' + name + '"]').forEach(function (r) {
      if (r.value === val) {
        r.checked = true;
        matched = true;
      }
    });
    return matched;
  }

  function clearOriginSelection(showPendingBanner) {
    document.querySelectorAll('input[name="origin_port"]').forEach(function (r) {
      r.checked = false;
    });
    if (originCustomInput) originCustomInput.value = "";
    syncOriginCustomVisibility();
    if (originPendingHint) {
      originPendingHint.hidden = !showPendingBanner;
    }
  }

  function getCheckedList(name) {
    var out = [];
    document.querySelectorAll('input[name="' + name + '"]:checked').forEach(function (el) {
      out.push(el.value);
    });
    return out;
  }

  function setCheckedList(name, values) {
    if (!Array.isArray(values)) return;
    var set = {};
    values.forEach(function (v) { set[v] = true; });
    document.querySelectorAll('input[name="' + name + '"]').forEach(function (el) {
      el.checked = !!set[el.value];
    });
  }

  /* Cargo Type Multi-Select & Dynamic Sub-panel Logic */
  function handleCargoTypeClick(changedInput) {
    var boxes = Array.prototype.slice.call(document.querySelectorAll('input[name="cargo_type_multi"]'));
    var generalBox = boxes.find(function (b) { return b.value === "普货"; });
    var specialBoxes = boxes.filter(function (b) { return b.value !== "普货"; });

    if (changedInput && changedInput.value === "普货" && changedInput.checked) {
      specialBoxes.forEach(function (b) { b.checked = false; });
    } else if (changedInput && changedInput.value !== "普货" && changedInput.checked) {
      if (generalBox) generalBox.checked = false;
    }

    var anyChecked = boxes.some(function (b) { return b.checked; });
    if (!anyChecked && generalBox) {
      generalBox.checked = true;
    }
    syncDynamicPanels();
  }

  function isPalletOrCrateSelected() {
    var p = (packingSelect && packingSelect.value) || "";
    return p === "卡板 (PLT)" || p === "木箱 (PLY)" || p === "裸装 / 异形件";
  }

  function syncDynamicPanels() {
    var types = getCheckedList("cargo_type_multi");
    var hasBattery = types.indexOf("带电货物") !== -1;
    var hasSpecial = types.indexOf("敏感 / 特货") !== -1;

    if (batteryPanel) batteryPanel.hidden = !hasBattery;
    if (specialPanel) specialPanel.hidden = !hasSpecial;
    if (stackablePanel) {
      stackablePanel.hidden = !(isPalletOrCrateSelected() || forceShowStackable);
    }
  }

  document.querySelectorAll('input[name="cargo_type_multi"]').forEach(function (box) {
    box.addEventListener("change", function () {
      handleCargoTypeClick(box);
    });
  });

  document.querySelectorAll('input[name="origin_port"]').forEach(function (radio) {
    radio.addEventListener("change", function () {
      if (radio.checked && originPendingHint) {
        originPendingHint.hidden = true;
      }
      syncOriginCustomVisibility();
    });
  });

  /* Track manual user edits on pcs / cbm / dims so auto-sync knows whether user overrode */
  if (cbmInput) {
    cbmInput.addEventListener("input", function () {
      var v = cbmInput.value.trim();
      if (!v) {
        cbmIsAuto = false;
        lastAutoFilledCbm = null;
      } else if (lastAutoFilledCbm === null || Number(v) !== Number(lastAutoFilledCbm)) {
        cbmIsAuto = false;
      }
    });
  }

  if (pcsInput) {
    pcsInput.addEventListener("input", function () {
      var v = pcsInput.value.trim();
      if (!v) {
        pcsIsAuto = false;
        lastAutoFilledPcs = null;
      } else if (lastAutoFilledPcs === null || Number(v) !== Number(lastAutoFilledPcs)) {
        pcsIsAuto = false;
      }
    });
  }

  if (dimsInput) {
    dimsInput.addEventListener("input", function () {
      var v = dimsInput.value.trim();
      if (!v) {
        dimsIsAuto = false;
        lastAutoFilledDims = null;
      } else if (v !== String(lastAutoFilledDims || "")) {
        dimsIsAuto = false;
        if (dimsTbdCheckbox && dimsTbdCheckbox.checked) {
          dimsTbdCheckbox.checked = false;
        }
      }
    });
  }

  if (saveLocalOptCheckbox) {
    try {
      var savedOpt = sessionStorage.getItem(SAVE_OPT_SESSION_KEY);
      if (savedOpt === "0") saveLocalOptCheckbox.checked = false;
    } catch (e) {}
    saveLocalOptCheckbox.addEventListener("change", function () {
      try {
        sessionStorage.setItem(SAVE_OPT_SESSION_KEY, saveLocalOptCheckbox.checked ? "1" : "0");
      } catch (e) {}
    });
  }

  function getCargoTypesSummary() {
    var types = getCheckedList("cargo_type_multi");
    return types.length ? types.join(" + ") : "普货";
  }

  function getCargoSubtagsSummary() {
    var types = getCheckedList("cargo_type_multi");
    var subtags = [];
    if (types.indexOf("带电货物") !== -1) {
      subtags = subtags.concat(getCheckedList("battery_subtag"));
    }
    if (types.indexOf("敏感 / 特货") !== -1) {
      subtags = subtags.concat(getCheckedList("special_subtag"));
    }
    return subtags.join(" · ");
  }

  function getStackableSummary(rowAgg) {
    if (rowAgg && rowAgg.validRows && rowAgg.validRows.length > 0) {
      if (rowAgg.hasMixedStack) {
        return "混合叠放（部分禁压，详见箱规明细）";
      }
      if (rowAgg.allExplicitNonStack) {
        return "不可叠放禁压 (Non-stackable)";
      }
      if (rowAgg.allExplicitStack) {
        return "可叠放 (Stackable)";
      }
    }
    if (stackablePanel && !stackablePanel.hidden) {
      return getCheckedValue("stackable_pref", "可叠放 (Stackable)");
    }
    return "";
  }

  function setOriginPort(rawOrigin) {
    if (!rawOrigin) return;
    var val = String(rawOrigin).trim().toUpperCase();
    if (!val) return;
    var radios = document.querySelectorAll('input[name="origin_port"]');
    var matched = false;
    radios.forEach(function (r) {
      if (r.value.toUpperCase() === val && r.value !== "OTHER") {
        r.checked = true;
        matched = true;
      }
    });
    if (!matched) {
      var otherRadio = document.querySelector('input[name="origin_port"][value="OTHER"]');
      if (otherRadio) otherRadio.checked = true;
      if (originCustomInput) originCustomInput.value = val;
    }
    if (originPendingHint) originPendingHint.hidden = true;
    syncOriginCustomVisibility();
  }

  function syncOriginCustomVisibility() {
    var selected = getCheckedValue("origin_port", "");
    if (originCustomWrap) {
      originCustomWrap.hidden = selected !== "OTHER";
    }
  }

  function getEffectiveOrigin() {
    var selected = getCheckedValue("origin_port", "");
    if (!selected) return "";
    if (selected === "OTHER") {
      return (originCustomInput && originCustomInput.value.trim().toUpperCase()) || "";
    }
    return selected;
  }

  /* Unit helpers */
  function unitToCmScale(unitToken) {
    if (!unitToken) return 1;
    var u = String(unitToken).trim().toLowerCase();
    if (u === "mm" || u === "毫米") return 0.1;
    if (u === "cm" || u === "厘米" || u === "公分") return 1;
    if (u === "m" || u === "米") return 100;
    if (u === '"' || u === "in" || u === "inch" || u === "inches" || u === "英寸") return 2.54;
    return 1;
  }

  function detectGroupUnitScale(groupStr) {
    var sanitized = String(groupStr || "").replace(/cbm|m[3³2²]/gi, " ");
    var m = sanitized.match(/(毫米|厘米|公分|英寸|mm|cm|inches|inch|\bin\b|米|(?:^|[^a-zA-Z])m(?![a-zA-Z0-9³²]))/i);
    if (!m) {
      if (/\d\s*"/.test(sanitized)) return 2.54;
      return 1;
    }
    var token = m[1].replace(/^[^a-zA-Z\u4e00-\u9fa5"]+/, "");
    return unitToCmScale(token);
  }

  /* Dynamic Multi-Specification Packing List Rows (supports per-row unitKg & stackable) */
  function createDimRowElement(data) {
    var d = data || {};
    var row = document.createElement("div");
    row.className = "dim-row-item";
    var unitVal = d.unit || "cm";
    var stackVal = "";
    if (d.stackable === false || d.stackable === 0 || d.stackable === "0") stackVal = "0";
    else if (d.stackable === true || d.stackable === 1 || d.stackable === "1") stackVal = "1";
    var unitKgVal = (d.unitKg != null && d.unitKg !== "" && Number(d.unitKg) > 0) ? cleanNum(d.unitKg) : "";

    row.innerHTML =
      '<input type="number" class="dim-l" min="0.01" step="any" placeholder="长 L" aria-label="单件长" value="' + esc(d.l != null ? d.l : "") + '">' +
      '<span class="dim-sep">×</span>' +
      '<input type="number" class="dim-w" min="0.01" step="any" placeholder="宽 W" aria-label="单件宽" value="' + esc(d.w != null ? d.w : "") + '">' +
      '<span class="dim-sep">×</span>' +
      '<input type="number" class="dim-h" min="0.01" step="any" placeholder="高 H" aria-label="单件高" value="' + esc(d.h != null ? d.h : "") + '">' +
      '<select class="dim-unit" aria-label="尺寸单位">' +
        '<option value="cm"' + (unitVal === "cm" ? " selected" : "") + ">cm</option>" +
        '<option value="mm"' + (unitVal === "mm" ? " selected" : "") + ">mm</option>" +
        '<option value="inch"' + (unitVal === "inch" ? " selected" : "") + ">inch</option>" +
      "</select>" +
      '<span class="dim-sep">×</span>' +
      '<input type="number" class="dim-qty" min="1" step="1" placeholder="件数" aria-label="该规格件数" value="' + esc(d.qty != null ? d.qty : 1) + '">' +
      '<input type="number" class="dim-kg" min="0.01" step="any" placeholder="单件kg(选填)" aria-label="该行单件重量kg" value="' + esc(unitKgVal) + '">' +
      '<select class="dim-stack" aria-label="该行叠放属性">' +
        '<option value=""' + (stackVal === "" ? " selected" : "") + ">叠放随整票</option>" +
        '<option value="1"' + (stackVal === "1" ? " selected" : "") + ">可叠放</option>" +
        '<option value="0"' + (stackVal === "0" ? " selected" : "") + ">不可叠禁压</option>" +
      "</select>" +
      '<span class="dim-row-sub">0 CBM</span>' +
      '<button type="button" class="dim-remove-btn" aria-label="删除此箱规行" title="删除此行">✕</button>';

    row.querySelector(".dim-remove-btn").addEventListener("click", function () {
      row.remove();
      syncFromDimRows(true);
      handleFormMutate();
    });

    row.querySelectorAll("input, select").forEach(function (inp) {
      inp.addEventListener("input", function () {
        syncFromDimRows(false);
        handleFormMutate();
      });
      inp.addEventListener("change", function () {
        syncFromDimRows(false);
        handleFormMutate();
      });
    });

    return row;
  }

  function collectDimRowsData() {
    var emptyRes = {
      rows: [],
      validRows: [],
      totalPcs: 0,
      totalCbm: 0,
      rawTotalCbm: 0,
      maxHeightCm: 0,
      maxEdgeCm: 0,
      maxUnitKg: 0,
      allRowsHaveUnitKg: false,
      totalExplicitRowKg: 0,
      hasMixedStack: false,
      allExplicitNonStack: false,
      allExplicitStack: false,
      maxPieceDimsText: "",
      detailText: ""
    };
    if (!dimRowsList) return emptyRes;

    var nodes = dimRowsList.querySelectorAll(".dim-row-item");
    var rows = [];
    var validRows = [];
    var totalPcs = 0;
    var totalCbm = 0;
    var maxHeightCm = 0;
    var maxEdgeCm = 0;
    var maxUnitKg = 0;
    var explicitKgRowsCount = 0;
    var totalExplicitRowKg = 0;
    var nonStackCount = 0;
    var explicitStackCount = 0;
    var defaultStackCount = 0;
    var bestPieceDimsText = "";
    var bestPieceScore = -1;

    nodes.forEach(function (node) {
      var lValStr = node.querySelector(".dim-l").value;
      var wValStr = node.querySelector(".dim-w").value;
      var hValStr = node.querySelector(".dim-h").value;
      var unit = node.querySelector(".dim-unit").value || "cm";
      var qtyValStr = node.querySelector(".dim-qty").value;
      var kgNode = node.querySelector(".dim-kg");
      var stackNode = node.querySelector(".dim-stack");
      var unitKgStr = kgNode ? kgNode.value : "";
      var stackVal = stackNode ? stackNode.value : "";
      var subNode = node.querySelector(".dim-row-sub");

      var lRaw = parseFloat(lValStr) || 0;
      var wRaw = parseFloat(wValStr) || 0;
      var hRaw = parseFloat(hValStr) || 0;
      var qtyNum = Number(qtyValStr);
      var qty = (Number.isInteger(qtyNum) && qtyNum >= 1) ? qtyNum : 0;
      var unitKgRaw = parseFloat(unitKgStr);
      var unitKg = (Number.isFinite(unitKgRaw) && unitKgRaw > 0) ? cleanNum(unitKgRaw) : 0;

      rows.push({
        l: lValStr,
        w: wValStr,
        h: hValStr,
        unit: unit,
        qty: qtyValStr,
        unitKg: unitKgStr,
        stackable: stackVal
      });

      if (lRaw > 0 && wRaw > 0 && hRaw > 0 && qty >= 1) {
        var sc = unitToCmScale(unit);
        var lCm = cleanNum(lRaw * sc);
        var wCm = cleanNum(wRaw * sc);
        var hCm = cleanNum(hRaw * sc);
        var rowCbm = (lCm * wCm * hCm * qty) / 1000000;
        totalPcs += qty;
        totalCbm += rowCbm;
        if (hCm > maxHeightCm) maxHeightCm = hCm;
        var localEdge = Math.max(lCm, wCm, hCm);
        if (localEdge > maxEdgeCm) maxEdgeCm = localEdge;
        if (unitKg > 0) {
          explicitKgRowsCount++;
          totalExplicitRowKg += unitKg * qty;
          if (unitKg > maxUnitKg) maxUnitKg = unitKg;
        }
        if (stackVal === "0") nonStackCount++;
        else if (stackVal === "1") explicitStackCount++;
        else defaultStackCount++;

        var score = hCm * 1000 + localEdge;
        if (score > bestPieceScore) {
          bestPieceScore = score;
          bestPieceDimsText = lCm + "×" + wCm + "×" + hCm + "cm";
        }
        var dispRowCbm = Number(rowCbm.toFixed(3));
        if (subNode) {
          subNode.textContent = dispRowCbm + " CBM" + (unitKg > 0 ? (" · " + cleanNum(unitKg * qty) + " kg") : "");
        }

        var metaTags = [];
        if (unitKg > 0) metaTags.push("单件" + unitKg + "kg");
        if (stackVal === "0") metaTags.push("不可叠放");
        else if (stackVal === "1") metaTags.push("可叠放");
        var baseLabel = lCm + "×" + wCm + "×" + hCm + "cm×" + qty + "pcs";
        var fullLabel = metaTags.length ? (baseLabel + "（" + metaTags.join(" · ") + "）") : baseLabel;

        validRows.push({
          lCm: lCm,
          wCm: wCm,
          hCm: hCm,
          qty: qty,
          unitKg: unitKg,
          stackable: stackVal,
          rowCbm: dispRowCbm,
          label: fullLabel
        });
      } else if (subNode) {
        subNode.textContent = "待填";
      }
    });

    var roundedTotalCbm = Number(totalCbm.toFixed(4));
    var displayTotalCbm = Number(totalCbm.toFixed(3));
    var allRowsHaveUnitKg = validRows.length > 0 && explicitKgRowsCount === validRows.length;
    var defaultIsNonStack = getCheckedValue("stackable_pref", "可叠放 (Stackable)").indexOf("不可") !== -1 && stackablePanel && !stackablePanel.hidden;
    var effNonStackRows = nonStackCount + (defaultIsNonStack ? defaultStackCount : 0);
    var effStackRows = explicitStackCount + (!defaultIsNonStack ? defaultStackCount : 0);
    var hasMixedStack = validRows.length > 1 && effNonStackRows > 0 && effStackRows > 0;
    var allExplicitNonStack = validRows.length > 0 && nonStackCount === validRows.length;
    var allExplicitStack = validRows.length > 0 && explicitStackCount === validRows.length;

    if (dimSummaryEl) {
      if (validRows.length > 0) {
        var rawVolWt = totalCbm * 167;
        var extraKgNote = allRowsHaveUnitKg ? (" · 行单重合计 <strong>" + cleanNum(totalExplicitRowKg) + " kg</strong>") : "";
        dimSummaryEl.hidden = false;
        dimSummaryEl.innerHTML =
          "箱规汇总：共 <strong>" + validRows.length + "</strong> 组规格 · 合计 <strong>" + totalPcs + " pcs</strong>" + extraKgNote +
          " · 折算总体积 <strong>" + displayTotalCbm + " CBM</strong>（1:167 体积重 <strong>" + Number(rawVolWt.toFixed(2)) + " kg</strong>）";
      } else {
        dimSummaryEl.hidden = true;
        dimSummaryEl.innerHTML = "";
      }
    }

    return {
      rows: rows,
      validRows: validRows,
      totalPcs: totalPcs,
      totalCbm: roundedTotalCbm,
      displayTotalCbm: displayTotalCbm,
      rawTotalCbm: totalCbm,
      maxHeightCm: maxHeightCm,
      maxEdgeCm: maxEdgeCm,
      maxUnitKg: maxUnitKg,
      allRowsHaveUnitKg: allRowsHaveUnitKg,
      totalExplicitRowKg: cleanNum(totalExplicitRowKg),
      hasMixedStack: hasMixedStack,
      allExplicitNonStack: allExplicitNonStack,
      allExplicitStack: allExplicitStack,
      maxPieceDimsText: bestPieceDimsText,
      detailText: validRows.map(function (r) { return r.label; }).join("; ")
    };
  }

  function syncFromDimRows(forceOverwrite) {
    var agg = collectDimRowsData();
    var curCbmStr = cbmInput ? cbmInput.value.trim() : "";
    var curPcsStr = pcsInput ? pcsInput.value.trim() : "";
    var curDimsStr = dimsInput ? dimsInput.value.trim() : "";

    /* Fix #35: When last row is deleted or cleared, also clear values that were auto-filled from dim rows */
    if (!agg.validRows.length) {
      if (cbmInput && (cbmIsAuto || (lastAutoFilledCbm !== null && curCbmStr === String(lastAutoFilledCbm)))) {
        cbmInput.value = "";
      }
      lastAutoFilledCbm = null;
      cbmIsAuto = false;

      if (pcsInput && (pcsIsAuto || (lastAutoFilledPcs !== null && curPcsStr === String(lastAutoFilledPcs)))) {
        pcsInput.value = "";
      }
      lastAutoFilledPcs = null;
      pcsIsAuto = false;

      if (dimsInput && (dimsIsAuto || (lastAutoFilledDims !== null && curDimsStr === String(lastAutoFilledDims)))) {
        dimsInput.value = "";
      }
      lastAutoFilledDims = null;
      dimsIsAuto = false;
      return agg;
    }

    var shouldSyncCbm =
      forceOverwrite ||
      !curCbmStr ||
      cbmIsAuto ||
      (lastAutoFilledCbm !== null && Number(curCbmStr) === Number(lastAutoFilledCbm));
    if (cbmInput && shouldSyncCbm) {
      cbmInput.value = String(agg.totalCbm);
      lastAutoFilledCbm = agg.totalCbm;
      cbmIsAuto = true;
    }

    var shouldSyncPcs =
      forceOverwrite ||
      !curPcsStr ||
      pcsIsAuto ||
      (lastAutoFilledPcs !== null && Number(curPcsStr) === Number(lastAutoFilledPcs));
    if (pcsInput && shouldSyncPcs) {
      pcsInput.value = String(agg.totalPcs);
      lastAutoFilledPcs = agg.totalPcs;
      pcsIsAuto = true;
    }

    var shouldSyncDims =
      forceOverwrite ||
      !curDimsStr ||
      dimsIsAuto ||
      (lastAutoFilledDims !== null && curDimsStr === String(lastAutoFilledDims));
    if (dimsInput && agg.maxPieceDimsText && shouldSyncDims) {
      dimsInput.value = agg.maxPieceDimsText;
      lastAutoFilledDims = agg.maxPieceDimsText;
      dimsIsAuto = true;
      if (dimsTbdCheckbox && dimsTbdCheckbox.checked) {
        dimsTbdCheckbox.checked = false;
      }
    }

    if (agg.allRowsHaveUnitKg && agg.totalExplicitRowKg > 0 && grossInput && (forceOverwrite || !grossInput.value.trim())) {
      grossInput.value = String(agg.totalExplicitRowKg);
    }

    return agg;
  }

  /* Fix #34: Strict unit-aware packing list parser (never treats kg/cbm as piece count; supports Excel tabs & flags unparsed lines) */
  function isHeaderOnlyLine(text) {
    if (!/\d/.test(text)) return true;
    return /^(?:序号|箱号|品名|规格|尺寸|长|宽|高|件数|数量|单重|毛重|净重|总重|体积|L|W|H|QTY|PCS|CTNS?|PLTS?|GW|NW|CBM|UNIT|\s|[\t|,，/()（）])+$/i.test(text);
  }

  function parsePackingListWithDiagnostics(rawText) {
    var cleaned = String(rawText || "").replace(/(\d),(?=\d{3}(?:\D|$))/g, "$1");
    var rawLines = cleaned.split(/[\r\n;；]+/);
    var parsed = [];
    var unparsed = [];

    var unitPat = "(毫米|厘米|公分|英寸|mm|cm|inches|inch|in|\"|米|m(?![a-zA-Z0-9³²]))";
    var dimTripleRe = new RegExp(
      "(\\d+(?:\\.\\d+)?)\\s*" + unitPat + "?\\s*[xX×*＊\\/]\\s*(\\d+(?:\\.\\d+)?)\\s*" + unitPat + "?\\s*[xX×*＊\\/]\\s*(\\d+(?:\\.\\d+)?)\\s*" + unitPat + "?",
      "i"
    );
    var multQtyRe = /^\s*[xX×*＊\/]\s*(\d+)\s*(?:ctns?|cartons?|pcs?|plts?|pallets?|pkgs?|boxes?|箱|件|托|板|卡板)?(?![a-zA-Z.\d\u4e00-\u9fa5])/i;
    var unitTaggedQtyRe = /(?:共\s*)?(\d+)\s*(?:ctns?|cartons?|pcs?|plts?|pallets?|pkgs?|boxes?|箱|件|托|板|卡板)(?![a-zA-Z])/i;
    var bareTailQtyRe = /^\s*(?:[,，\-]\s*)?(\d+)\s*$/;

    rawLines.forEach(function (rawLine, idx) {
      var text = rawLine.trim();
      if (!text) return;
      if (isHeaderOnlyLine(text)) return;

      /* Extract optional per-row stackable flag & explicit per-piece unit weight */
      var rowStack = "";
      if (/(?:不可叠放?|禁叠|禁压|勿压|non[-\s]?stack(?:able)?)/i.test(text)) {
        rowStack = "0";
      } else if (/(?:^|[^不])(?:可叠放?|\bstackable\b)/i.test(text)) {
        rowStack = "1";
      }

      var explicitUnitKg = "";
      var perPieceKgMatch = text.match(/(?:单件重?|单重)\s*[:：=]?\s*(\d+(?:\.\d+)?)\s*(?:kgs?|公斤|千克)?|(\d+(?:\.\d+)?)\s*(?:kgs?|公斤|千克)\s*\/\s*(?:件|箱|托|板|pc|ctn|plt)s?/i);
      if (perPieceKgMatch) {
        var uKg = parseFloat(perPieceKgMatch[1] || perPieceKgMatch[2]);
        if (Number.isFinite(uKg) && uKg > 0) explicitUnitKg = cleanNum(uKg);
      }

      /* Strip bracketed stack tags and ALL weight / volume tokens (kg, g, lb, ton, cbm, m³) BEFORE matching dimensions or piece counts */
      var workText = text
        .replace(/[（(\[][^）)\]]*(?:不可叠|可叠|禁压|单件|单重|stack)[^）)\]]*[）)\]]/gi, " ")
        .replace(/(?:单件重?|单重|总重|毛重|净重|实重|重量|体积|方数|GW|NW|CW|VW|WT)?\s*[:：=]?\s*\d+(?:\.\d+)?\s*(?:kgs?|grams?|g|lbs?|pounds?|tons?|mt|cbm|cu\.?\s*m|m3|m³|立方米?|公斤|千克|磅|吨)(?:\s*\/\s*(?:件|箱|托|板|pc|ctn|plt)s?)?(?![a-zA-Z\u4e00-\u9fa5])/gi, " ");

      var lVal = 0;
      var wVal = 0;
      var hVal = 0;
      var groupScale = 1;
      var qty = 0;
      var matched = false;

      var m = workText.match(dimTripleRe);
      if (m) {
        var unitRaw = m[6] || m[4] || m[2] || "";
        groupScale = unitRaw ? unitToCmScale(unitRaw) : detectGroupUnitScale(workText);
        var sc1 = m[2] ? unitToCmScale(m[2]) : groupScale;
        var sc2 = m[4] ? unitToCmScale(m[4]) : groupScale;
        var sc3 = m[6] ? unitToCmScale(m[6]) : groupScale;

        var beforeStr = workText.slice(0, m.index);
        var afterStr = workText.slice(m.index + m[0].length);

        var mq = afterStr.match(multQtyRe);
        if (mq) {
          qty = parseInt(mq[1], 10);
        } else {
          var uqAfter = afterStr.match(unitTaggedQtyRe);
          var uqBefore = beforeStr.match(unitTaggedQtyRe);
          if (uqAfter) {
            qty = parseInt(uqAfter[1], 10);
          } else if (uqBefore) {
            qty = parseInt(uqBefore[1], 10);
          } else if (!/\d/.test(beforeStr)) {
            var bq = afterStr.match(bareTailQtyRe);
            qty = bq ? parseInt(bq[1], 10) : 1;
          } else {
            qty = 1;
          }
        }

        var rawL = parseFloat(m[1]) || 0;
        var rawW = parseFloat(m[3]) || 0;
        var rawH = parseFloat(m[5]) || 0;
        if (sc1 === sc2 && sc2 === sc3 && (sc1 === 1 || sc1 === 0.1 || sc1 === 2.54)) {
          lVal = cleanNum(rawL);
          wVal = cleanNum(rawW);
          hVal = cleanNum(rawH);
          groupScale = sc1;
        } else {
          lVal = cleanNum(rawL * sc1);
          wVal = cleanNum(rawW * sc2);
          hVal = cleanNum(rawH * sc3);
          groupScale = 1;
        }
        matched = lVal > 0 && wVal > 0 && hVal > 0 && qty >= 1;
      } else if (workText.indexOf("\t") !== -1 || /\d+(?:\.\d+)?\s+\d+(?:\.\d+)?\s+\d+(?:\.\d+)?/.test(workText)) {
        /* Pattern B: Excel Tab-delimited (or whitespace multi-column) L | W | H | [QTY] */
        var cols = workText.indexOf("\t") !== -1
          ? workText.split(/\t+/).map(function (c) { return c.trim(); }).filter(Boolean)
          : workText.split(/\s+/).map(function (c) { return c.trim(); }).filter(Boolean);
        var explicitColQty = 0;
        var dimCols = [];
        var colDimRe = new RegExp("^(\\d+(?:\\.\\d+)?)\\s*" + unitPat + "?$", "i");
        var colQtyRe = /^(?:共\s*)?(\d+)\s*(?:ctns?|cartons?|pcs?|plts?|pallets?|pkgs?|boxes?|箱|件|托|板|卡板)$/i;

        cols.forEach(function (col) {
          var cq = col.match(colQtyRe);
          if (cq && !explicitColQty) {
            explicitColQty = parseInt(cq[1], 10);
            return;
          }
          var cd = col.match(colDimRe);
          if (cd) {
            dimCols.push({
              val: parseFloat(cd[1]),
              unit: cd[2] || ""
            });
          }
        });

        if (dimCols.length >= 3) {
          var rowDefaultScale = detectGroupUnitScale(workText);
          var c1Scale = dimCols[0].unit ? unitToCmScale(dimCols[0].unit) : rowDefaultScale;
          var c2Scale = dimCols[1].unit ? unitToCmScale(dimCols[1].unit) : rowDefaultScale;
          var c3Scale = dimCols[2].unit ? unitToCmScale(dimCols[2].unit) : rowDefaultScale;

          if (c1Scale === c2Scale && c2Scale === c3Scale && (c1Scale === 1 || c1Scale === 0.1 || c1Scale === 2.54)) {
            lVal = cleanNum(dimCols[0].val);
            wVal = cleanNum(dimCols[1].val);
            hVal = cleanNum(dimCols[2].val);
            groupScale = c1Scale;
          } else {
            lVal = cleanNum(dimCols[0].val * c1Scale);
            wVal = cleanNum(dimCols[1].val * c2Scale);
            hVal = cleanNum(dimCols[2].val * c3Scale);
            groupScale = 1;
          }

          if (explicitColQty >= 1) {
            qty = explicitColQty;
          } else if (dimCols.length >= 4 && !dimCols[3].unit && Number.isInteger(dimCols[3].val) && dimCols[3].val >= 1) {
            qty = dimCols[3].val;
          } else {
            qty = 1;
          }
          matched = lVal > 0 && wVal > 0 && hVal > 0 && qty >= 1;
        }
      }

      if (!matched) {
        unparsed.push({ lineNo: idx + 1, raw: text });
        return;
      }

      var targetUnit = "cm";
      if (groupScale === 0.1) targetUnit = "mm";
      else if (groupScale === 2.54) targetUnit = "inch";
      else if (groupScale === 100) {
        lVal = cleanNum(lVal * 100);
        wVal = cleanNum(wVal * 100);
        hVal = cleanNum(hVal * 100);
        targetUnit = "cm";
      }

      parsed.push({
        l: lVal,
        w: wVal,
        h: hVal,
        unit: targetUnit,
        qty: qty,
        unitKg: explicitUnitKg,
        stackable: rowStack
      });
    });

    return { items: parsed, unparsed: unparsed };
  }

  function parsePackingListText(rawText) {
    return parsePackingListWithDiagnostics(rawText).items;
  }

  function parseUldRowsParam(rawUldRows) {
    if (!rawUldRows) return [];
    var out = [];
    String(rawUldRows).split(";").forEach(function (seg) {
      var trimmed = seg.trim();
      if (!trimmed) return;
      var parts = trimmed.split(/[*xX×,]/);
      if (parts.length < 3) return;
      var L = cleanNum(parts[0]);
      var W = cleanNum(parts[1]);
      var H = cleanNum(parts[2]);
      if (!(L > 0 && W > 0 && H > 0)) return;
      var uKgRaw = parts.length >= 4 ? Number(parts[3]) : 0;
      var uKg = (Number.isFinite(uKgRaw) && uKgRaw > 0) ? cleanNum(uKgRaw) : "";
      var pcsRaw = parts.length >= 5 ? Number(parts[4]) : 1;
      var pcs = (Number.isFinite(pcsRaw) && pcsRaw >= 1) ? Math.round(pcsRaw) : 1;
      var stackStr = "";
      if (parts.length >= 6 && String(parts[5]).trim() !== "") {
        stackStr = Number(parts[5]) === 0 ? "0" : "1";
      }
      out.push({
        l: L,
        w: W,
        h: H,
        unit: "cm",
        qty: pcs,
        unitKg: uKg,
        stackable: stackStr
      });
    });
    return out;
  }

  function renderPasteErrorBanner() {
    if (!pasteErrorAlert) return;
    if (!unconfirmedPasteErrors.length) {
      pasteErrorAlert.hidden = true;
      pasteErrorAlert.innerHTML = "";
      return;
    }
    var detailHtml = unconfirmedPasteErrors.map(function (err) {
      return "第 " + err.lineNo + " 行：「" + esc(err.raw) + "」";
    }).join("；");
    pasteErrorAlert.hidden = false;
    pasteErrorAlert.innerHTML =
      "<strong>检测到 " + unconfirmedPasteErrors.length + " 行箱单文本未能识别（已暂停直接用于询价以防漏算）：</strong>" +
      detailHtml +
      ' <button type="button" id="btn-dismiss-paste-err" class="text-action">已核对并忽略未识别行</button>';
  }

  if (pasteErrorAlert) {
    pasteErrorAlert.addEventListener("click", function (e) {
      if (e.target && e.target.closest("#btn-dismiss-paste-err")) {
        unconfirmedPasteErrors = [];
        renderPasteErrorBanner();
      }
    });
  }

  if (btnAddDimRow && dimRowsList) {
    btnAddDimRow.addEventListener("click", function () {
      var row = createDimRowElement({ unit: "cm", qty: 1 });
      dimRowsList.appendChild(row);
      var firstInp = row.querySelector(".dim-l");
      if (firstInp) firstInp.focus();
      collectDimRowsData();
      saveDraft();
    });
  }

  if (btnTogglePaste && pastePanel) {
    btnTogglePaste.addEventListener("click", function () {
      var nextHidden = !pastePanel.hidden;
      pastePanel.hidden = nextHidden;
      btnTogglePaste.setAttribute("aria-expanded", nextHidden ? "false" : "true");
      if (!nextHidden && pasteTextarea) pasteTextarea.focus();
    });
  }

  if (btnParsePacking && pasteTextarea && dimRowsList) {
    btnParsePacking.addEventListener("click", function () {
      var diag = parsePackingListWithDiagnostics(pasteTextarea.value);
      unconfirmedPasteErrors = diag.unparsed;
      renderPasteErrorBanner();
      if (!diag.items.length) {
        showValidationError(
          "未识别到有效箱规行",
          "请按「长×宽×高×件数」或 Excel 多列格式粘贴（例如 60*40*50*25ctns 或 2件 100×100×100cm 80kg），并修正上方标红的未识别行。"
        );
        return;
      }
      dimRowsList.innerHTML = "";
      diag.items.forEach(function (it) {
        dimRowsList.appendChild(createDimRowElement(it));
      });
      confirmedMismatchSig = "";
      syncFromDimRows(true);
      handleFormMutate();
    });
  }

  /* Extract ONLY the first 3 dimensions [L, W, H] per line/group and normalize mm/m/inch -> cm without precision loss */
  function inspectDimsCm(dimStr) {
    if (!dimStr) return { level: "none", height: 0, maxEdge: 0, singlePieceCbm: 0, groupCount: 0 };
    var cleaned = String(dimStr).replace(/(\d),(?=\d{3}(?:\D|$))/g, "$1");
    var groups = cleaned.split(/[\r\n;；，+]+|,\s*(?=\d)/);
    var maxHeight = 0;
    var maxEdge = 0;
    var singlePieceCbm = 0;
    var groupCount = 0;
    var foundAny = false;

    var tripleRe = /(\d+(?:\.\d+)?)\s*(毫米|厘米|公分|英寸|mm|cm|inches|inch|in|"|米|m(?![a-zA-Z0-9³²]))?\s*[xX×*＊\/]\s*(\d+(?:\.\d+)?)\s*(毫米|厘米|公分|英寸|mm|cm|inches|inch|in|"|米|m(?![a-zA-Z0-9³²]))?\s*[xX×*＊\/]\s*(\d+(?:\.\d+)?)\s*(毫米|厘米|公分|英寸|mm|cm|inches|inch|in|"|米|m(?![a-zA-Z0-9³²]))?/i;

    groups.forEach(function (grp) {
      var text = grp.trim();
      if (!text) return;
      var fallbackScale = detectGroupUnitScale(text);
      var m = text.match(tripleRe);
      if (m) {
        var sharedScale = m[6]
          ? unitToCmScale(m[6])
          : (m[4] ? unitToCmScale(m[4]) : (m[2] ? unitToCmScale(m[2]) : fallbackScale));
        var lCm = cleanNum((parseFloat(m[1]) || 0) * (m[2] ? unitToCmScale(m[2]) : sharedScale));
        var wCm = cleanNum((parseFloat(m[3]) || 0) * (m[4] ? unitToCmScale(m[4]) : sharedScale));
        var hCm = cleanNum((parseFloat(m[5]) || 0) * (m[6] ? unitToCmScale(m[6]) : sharedScale));
        foundAny = true;
        groupCount++;
        var pcCbm = (lCm * wCm * hCm) / 1000000;
        if (pcCbm > singlePieceCbm) singlePieceCbm = pcCbm;
        if (hCm > maxHeight) maxHeight = hCm;
        var localMax = Math.max(lCm, wCm, hCm);
        if (localMax > maxEdge) maxEdge = localMax;
        return;
      }

      var noCounts = text
        .replace(/cbm|m[3³2²]/gi, " ")
        .replace(/\d+(?:\.\d+)?\s*(?:kgs?|grams?|g|lbs?|tons?|公斤|千克)(?![a-zA-Z])/gi, " ")
        .replace(/[xX×*＊\/]?\s*\d+(?:\.\d+)?\s*(?:件|箱|托|板|卡板|pcs?|ctns?|cartons?|plts?|pallets?|pkgs?|boxes?)(?![a-zA-Z])/gi, " ");
      var tokenRe = /(\d+(?:\.\d+)?)\s*(毫米|厘米|公分|英寸|mm|cm|inches|inch|in|"|米|m(?![a-zA-Z0-9³²]))?/gi;
      var vals = [];
      var tm;
      while ((tm = tokenRe.exec(noCounts)) !== null && vals.length < 3) {
        var sc = tm[2] ? unitToCmScale(tm[2]) : fallbackScale;
        vals.push(cleanNum((parseFloat(tm[1]) || 0) * sc));
      }
      if (!vals.length) return;
      foundAny = true;
      groupCount++;
      if (vals.length >= 3 && vals[2] > maxHeight) {
        maxHeight = vals[2];
      } else if (vals.length === 1 && /(?:高|height|\bh\b)/i.test(noCounts) && vals[0] > maxHeight) {
        maxHeight = vals[0];
      }
      var partMax = Math.max.apply(null, vals);
      if (partMax > maxEdge) maxEdge = partMax;
    });

    if (!foundAny) return { level: "none", height: 0, maxEdge: 0, singlePieceCbm: 0, groupCount: 0 };
    var lvl = "none";
    if (maxHeight > 300) lvl = "maindeck_over";
    else if (maxHeight > 244) lvl = "nose_over";
    else if (maxHeight > 160) lvl = "height";
    else if (maxEdge > 160) lvl = "edge";
    return {
      level: lvl,
      height: maxHeight,
      maxEdge: maxEdge,
      singlePieceCbm: Number(singlePieceCbm.toFixed(4)),
      groupCount: groupCount
    };
  }

  /* sessionStorage real-time draft auto-save & restore (includes auto-sync source flags & prefillContext) */
  function saveDraft() {
    try {
      var agg = collectDimRowsData();
      var draft = {
        originPort: getCheckedValue("origin_port", ""),
        originPending: !!(originPendingHint && !originPendingHint.hidden),
        originCustom: (originCustomInput && originCustomInput.value) || "",
        dest: (destInput && destInput.value) || "",
        readyDate: (readyDateInput && readyDateInput.value) || "",
        preferredCarrier: (carrierInput && carrierInput.value) || "",
        cargoTypes: getCheckedList("cargo_type_multi"),
        batterySubtags: getCheckedList("battery_subtag"),
        specialSubtags: getCheckedList("special_subtag"),
        commodity: (commodityInput && commodityInput.value) || "",
        packing: (packingSelect && packingSelect.value) || "纸箱 (CTN)",
        stackablePref: getCheckedValue("stackable_pref", "可叠放 (Stackable)"),
        forceShowStackable: forceShowStackable,
        pieces: (pcsInput && pcsInput.value) || "",
        gross: (grossInput && grossInput.value) || "",
        cbm: (cbmInput && cbmInput.value) || "",
        maxDims: (dimsInput && dimsInput.value) || "",
        dimsTbd: !!(dimsTbdCheckbox && dimsTbdCheckbox.checked),
        dimRows: agg.rows,
        lastAutoFilledCbm: lastAutoFilledCbm,
        lastAutoFilledPcs: lastAutoFilledPcs,
        lastAutoFilledDims: lastAutoFilledDims,
        cbmIsAuto: cbmIsAuto,
        pcsIsAuto: pcsIsAuto,
        dimsIsAuto: dimsIsAuto,
        confirmedMismatchSig: confirmedMismatchSig,
        activeFitRequirement: activeFitRequirement,
        prefillContext: prefillContext,
        pendingRefId: pendingRefId,
        pendingPayloadSig: pendingPayloadSig,
        servicePref: (serviceSelect && serviceSelect.value) || "直飞与高性价比中转皆可",
        contactName: (nameInput && nameInput.value) || "",
        contactInfo: (contactInput && contactInput.value) || "",
        contactEmail: (emailInput && emailInput.value) || "",
        remark: (remarkInput && remarkInput.value) || ""
      };
      sessionStorage.setItem(DRAFT_KEY, JSON.stringify(draft));
    } catch (e) {}
  }

  function restoreDraft() {
    try {
      var raw = sessionStorage.getItem(DRAFT_KEY);
      if (!raw) return false;
      var d = JSON.parse(raw);
      if (!d || typeof d !== "object") return false;

      if (d.originPort === "") {
        clearOriginSelection(!!d.originPending);
      } else if (d.originPort) {
        setRadioValue("origin_port", d.originPort);
        if (originPendingHint) originPendingHint.hidden = true;
      }
      if (originCustomInput && typeof d.originCustom === "string") originCustomInput.value = d.originCustom;
      syncOriginCustomVisibility();

      if (destInput && typeof d.dest === "string") destInput.value = d.dest;
      if (readyDateInput && d.readyDate) readyDateInput.value = d.readyDate;
      if (carrierInput && typeof d.preferredCarrier === "string") carrierInput.value = d.preferredCarrier;
      if (Array.isArray(d.cargoTypes) && d.cargoTypes.length) setCheckedList("cargo_type_multi", d.cargoTypes);
      if (Array.isArray(d.batterySubtags)) setCheckedList("battery_subtag", d.batterySubtags);
      if (Array.isArray(d.specialSubtags)) setCheckedList("special_subtag", d.specialSubtags);
      if (commodityInput && typeof d.commodity === "string") commodityInput.value = d.commodity;
      if (packingSelect && d.packing) packingSelect.value = d.packing;
      if (d.stackablePref) setRadioValue("stackable_pref", d.stackablePref);
      forceShowStackable = !!d.forceShowStackable;
      if (dimsTbdCheckbox) dimsTbdCheckbox.checked = !!d.dimsTbd;
      syncDynamicPanels();

      lastAutoFilledCbm = d.lastAutoFilledCbm !== undefined ? d.lastAutoFilledCbm : null;
      lastAutoFilledPcs = d.lastAutoFilledPcs !== undefined ? d.lastAutoFilledPcs : null;
      lastAutoFilledDims = d.lastAutoFilledDims !== undefined ? d.lastAutoFilledDims : null;
      cbmIsAuto = !!d.cbmIsAuto;
      pcsIsAuto = !!d.pcsIsAuto;
      dimsIsAuto = !!d.dimsIsAuto;
      confirmedMismatchSig = typeof d.confirmedMismatchSig === "string" ? d.confirmedMismatchSig : "";
      activeFitRequirement = typeof d.activeFitRequirement === "string" ? d.activeFitRequirement : "";
      prefillContext = (d.prefillContext && typeof d.prefillContext === "object") ? d.prefillContext : null;
      pendingRefId = typeof d.pendingRefId === "string" ? d.pendingRefId : "";
      pendingPayloadSig = typeof d.pendingPayloadSig === "string" ? d.pendingPayloadSig : "";

      if (dimRowsList && Array.isArray(d.dimRows)) {
        dimRowsList.innerHTML = "";
        d.dimRows.forEach(function (r) {
          dimRowsList.appendChild(createDimRowElement(r));
        });
      }
      if (pcsInput && typeof d.pieces === "string") pcsInput.value = d.pieces;
      if (grossInput && typeof d.gross === "string") grossInput.value = d.gross;
      if (cbmInput && typeof d.cbm === "string") cbmInput.value = d.cbm;
      if (dimsInput && typeof d.maxDims === "string") dimsInput.value = d.maxDims;
      if (serviceSelect && d.servicePref) serviceSelect.value = d.servicePref;
      if (nameInput && typeof d.contactName === "string") nameInput.value = d.contactName;
      if (contactInput && typeof d.contactInfo === "string") contactInput.value = d.contactInfo;
      if (emailInput && typeof d.contactEmail === "string") emailInput.value = d.contactEmail;
      if (remarkInput && typeof d.remark === "string") remarkInput.value = d.remark;
      return true;
    } catch (e) {
      return false;
    }
  }

  /* Fix #13: Completely clear all cargo, packing, date, service, and auto-sync draft fields, keeping ONLY contact fields */
  function clearCargoDraft(keepOriginState) {
    try {
      var tomorrow = formatDateYmd(new Date(Date.now() + 86400000));
      var raw = sessionStorage.getItem(DRAFT_KEY);
      var d = raw ? JSON.parse(raw) : {};
      if (!d || typeof d !== "object") d = {};

      var cleanDraft = {
        originPort: keepOriginState ? getCheckedValue("origin_port", "SZX") : "SZX",
        originPending: false,
        originCustom: keepOriginState ? ((originCustomInput && originCustomInput.value) || "") : "",
        dest: "",
        readyDate: tomorrow,
        preferredCarrier: "",
        cargoTypes: ["普货"],
        batterySubtags: [],
        specialSubtags: [],
        commodity: "",
        packing: "纸箱 (CTN)",
        stackablePref: "可叠放 (Stackable)",
        forceShowStackable: false,
        pieces: "",
        gross: "",
        cbm: "",
        maxDims: "",
        dimsTbd: false,
        dimRows: [],
        lastAutoFilledCbm: null,
        lastAutoFilledPcs: null,
        lastAutoFilledDims: null,
        cbmIsAuto: false,
        pcsIsAuto: false,
        dimsIsAuto: false,
        confirmedMismatchSig: "",
        activeFitRequirement: "",
        prefillContext: null,
        pendingRefId: "",
        pendingPayloadSig: "",
        servicePref: "直飞与高性价比中转皆可",
        contactName: (nameInput && nameInput.value) || d.contactName || "",
        contactInfo: (contactInput && contactInput.value) || d.contactInfo || "",
        contactEmail: (emailInput && emailInput.value) || d.contactEmail || "",
        remark: ""
      };
      sessionStorage.setItem(DRAFT_KEY, JSON.stringify(cleanDraft));
    } catch (e) {}
  }

  /* Initialize date constraint, restore session draft, then overlay unified cross-page URL prefill */
  (function applyUrlPrefill() {
    if (readyDateInput) {
      readyDateInput.min = formatDateYmd(new Date());
    }
    restoreDraft();

    var params = new URLSearchParams(window.location.search);
    var crossPageKeys = ["origin", "dest", "carrier", "ref", "note", "from", "pcs", "gross", "cbm", "dims", "stackable", "fit", "cargo", "uld_rows"];
    var hasAnyUrlParam = crossPageKeys.some(function (k) {
      var v = params.get(k);
      return v !== null && String(v).trim() !== "";
    });

    if (hasAnyUrlParam) {
      var origin = params.get("origin");
      var dest = params.get("dest");
      var carrier = params.get("carrier");
      var ref = params.get("ref");
      var note = params.get("note");
      var from = params.get("from");
      var pcsParam = params.get("pcs");
      var grossParam = params.get("gross");
      var cbmParam = params.get("cbm");
      var dimsParam = params.get("dims");
      var uldRowsParam = params.get("uld_rows");
      var stackableParam = params.get("stackable");
      var fitParam = (params.get("fit") || params.get("cargo") || "").trim().toUpperCase();

      /* Fix #28 / #07 / #18 / #21: Never silently default to SZX or reuse stale sessionStorage origin when cross-page URL omits origin */
      if (origin && origin.trim()) {
        setOriginPort(origin);
      } else {
        clearOriginSelection(true);
      }

      if (dest !== null && destInput) {
        destInput.value = dest.trim().toUpperCase();
      }
      if (carrier !== null && carrierInput) {
        carrierInput.value = carrier.trim();
      }
      if (pcsParam && pcsInput) {
        pcsInput.value = pcsParam.trim();
        pcsIsAuto = false;
      }
      if (grossParam && grossInput) {
        grossInput.value = grossParam.trim();
      }
      if (cbmParam && cbmInput) {
        cbmInput.value = cbmParam.trim();
        cbmIsAuto = false;
      }

      /* Fix #39: Priority parse structured uld_rows=L*W*H*unitKg*pcs*stack(1|0);... preserving per-row unit weight & stackable */
      var structuredUldRows = parseUldRowsParam(uldRowsParam);
      if (structuredUldRows.length > 0 && dimRowsList) {
        dimRowsList.innerHTML = "";
        structuredUldRows.forEach(function (it) {
          dimRowsList.appendChild(createDimRowElement(it));
        });
        syncFromDimRows(!cbmParam);
      } else if (dimsParam) {
        var multiParsed = parsePackingListText(dimsParam);
        if (multiParsed.length >= 1 && dimRowsList && (multiParsed.length > 1 || multiParsed[0].unitKg || multiParsed[0].stackable !== "")) {
          dimRowsList.innerHTML = "";
          multiParsed.forEach(function (it) {
            dimRowsList.appendChild(createDimRowElement(it));
          });
          syncFromDimRows(!cbmParam);
        } else if (dimsInput) {
          dimsInput.value = dimsParam.trim();
          dimsIsAuto = false;
        }
      }

      if (stackableParam !== null && stackableParam !== "") {
        var stLower = String(stackableParam).trim().toLowerCase();
        forceShowStackable = true;
        if (stLower === "0" || stLower === "false" || stLower === "no" || stLower.indexOf("不可") !== -1 || stLower.indexOf("non") !== -1) {
          if (packingSelect && packingSelect.value === "纸箱 (CTN)") {
            packingSelect.value = "卡板 (PLT)";
          }
          setRadioValue("stackable_pref", "不可叠放禁压 (Non-stackable)");
        } else {
          setRadioValue("stackable_pref", "可叠放 (Stackable)");
        }
      }

      /* Fix #22: Support fit=NOSE_DOOR | HIGH_DECK | MAIN_DECK | WIDE_ULD */
      if (fitParam && FIT_REQUIREMENT_LABELS[fitParam]) {
        activeFitRequirement = fitParam;
        if (fitParam === "NOSE_DOOR" || fitParam === "HIGH_DECK" || fitParam === "HIGH_CONTOUR") {
          var curTypes = getCheckedList("cargo_type_multi").filter(function (t) { return t !== "普货"; });
          if (curTypes.indexOf("超大超重件") === -1) curTypes.push("超大超重件");
          setCheckedList("cargo_type_multi", curTypes);
        }
      }

      var fitLabelForNote = activeFitRequirement && FIT_REQUIREMENT_LABELS[activeFitRequirement]
        ? ("装载条件：需 " + FIT_REQUIREMENT_LABELS[activeFitRequirement])
        : "";

      if (remarkInput && (carrier || ref || note || fitLabelForNote)) {
        var sourceMap = {
          routes: "关联航线库方案",
          carrier: "关联航司专馆",
          calculator: "关联分泡测算",
          uld: "关联 ULD 审单台",
          notices: "关联市场公告方向",
          profile: "关联企业画册询价",
          home: "关联首页询价"
        };
        var prefix = sourceMap[from] || (ref ? "关联市场公告方向" : "意向方案");
        var parts = [carrier, ref, note, fitLabelForNote].filter(Boolean);
        var nextRemark = prefix + "：" + parts.join(" · ");
        remarkInput.value = nextRemark;
        prefillContext = {
          origin: origin ? origin.trim().toUpperCase() : "",
          dest: dest ? dest.trim().toUpperCase() : "",
          carrier: carrier ? carrier.trim().toUpperCase() : "",
          remarkText: nextRemark,
          confirmedKeep: false
        };
      }

      pendingRefId = "";
      pendingPayloadSig = "";
      saveDraft();
    }

    if (readyDateInput && !readyDateInput.value) {
      readyDateInput.value = formatDateYmd(new Date(Date.now() + 86400000));
    }
    syncDynamicPanels();
  })();

  /* Fix #11: Detect stale notice/route prefill remark when user changes origin, destination, or carrier */
  function syncStaleRemarkAlert(curOrigin, curDest, curCarrier) {
    if (!remarkStaleAlert || !remarkInput) return false;
    var curRem = remarkInput.value.trim();
    if (!prefillContext || prefillContext.confirmedKeep || !curRem || !prefillContext.remarkText) {
      remarkStaleAlert.hidden = true;
      remarkStaleAlert.innerHTML = "";
      return false;
    }
    if (curRem.indexOf(prefillContext.remarkText) === -1 && !/^(关联市场公告方向|关联航线库方案|关联航司专馆)：/.test(curRem)) {
      remarkStaleAlert.hidden = true;
      remarkStaleAlert.innerHTML = "";
      return false;
    }

    var changedParts = [];
    if (prefillContext.origin && curOrigin && curOrigin !== prefillContext.origin) {
      changedParts.push("起运港已由 " + prefillContext.origin + " 改为 " + curOrigin);
    }
    if (prefillContext.dest && curDest && curDest !== prefillContext.dest) {
      changedParts.push("目的港已由 " + prefillContext.dest + " 改为 " + curDest);
    }
    if (prefillContext.carrier && curCarrier && curCarrier.toUpperCase() !== prefillContext.carrier) {
      changedParts.push("意向航司已由 " + prefillContext.carrier + " 改为 " + curCarrier);
    }

    if (!changedParts.length) {
      remarkStaleAlert.hidden = true;
      remarkStaleAlert.innerHTML = "";
      return false;
    }

    remarkStaleAlert.hidden = false;
    remarkStaleAlert.innerHTML =
      "<strong>关联备注核对提醒（" + esc(changedParts.join("，")) + "）：</strong>下方补充说明仍带有原跳转方案备注，请确认是否清除或保留。 " +
      '<button type="button" id="btn-clear-stale-remark" class="text-action">一键清除旧关联备注</button> ' +
      '<button type="button" id="btn-keep-stale-remark" class="text-action">确认保留</button>';
    return true;
  }

  if (remarkStaleAlert) {
    remarkStaleAlert.addEventListener("click", function (e) {
      if (e.target && e.target.closest("#btn-clear-stale-remark")) {
        if (remarkInput && prefillContext && prefillContext.remarkText) {
          var nextVal = remarkInput.value.replace(prefillContext.remarkText, "").trim();
          remarkInput.value = nextVal;
        } else if (remarkInput) {
          remarkInput.value = "";
        }
        prefillContext = null;
        activeFitRequirement = "";
        handleFormMutate();
      } else if (e.target && e.target.closest("#btn-keep-stale-remark")) {
        if (prefillContext) prefillContext.confirmedKeep = true;
        handleFormMutate();
      }
    });
  }

  function parsePiecesStrict() {
    if (!pcsInput) return { raw: "", valid: true, value: 0 };
    var raw = String(pcsInput.value || "").trim();
    var badNative = !!(pcsInput.validity && pcsInput.validity.badInput);
    if (badNative) return { raw: raw, valid: false, value: 0 };
    if (raw === "") return { raw: "", valid: true, value: 0 };
    var n = Number(raw);
    if (!Number.isInteger(n) || n < 1 || n > 1000000 || !/^\+?\d+$/.test(raw)) {
      return { raw: raw, valid: false, value: 0 };
    }
    return { raw: raw, valid: true, value: n };
  }

  function computeMetrics() {
    syncOriginCustomVisibility();
    syncDynamicPanels();

    var rowAgg = collectDimRowsData();
    var origin = getEffectiveOrigin();
    var dest = (destInput && destInput.value.trim().toUpperCase()) || "";
    var pcsInfo = parsePiecesStrict();
    var pcs = pcsInfo.valid ? pcsInfo.value : 0;
    var grossRaw = parseFloat(grossInput && grossInput.value);
    var cbmRaw = parseFloat(cbmInput && cbmInput.value);
    var gross = (Number.isFinite(grossRaw) && grossRaw > 0) ? cleanNum(grossRaw) : 0;
    var cbm = (Number.isFinite(cbmRaw) && cbmRaw > 0) ? cleanNum(cbmRaw) : 0;

    /* Fix #12: Use unrounded raw values for cargo density classification & direct upward integer ceiling */
    var rawVolWeight = cbm > 0 ? cbm * 167 : 0;
    var volWeight = cbm > 0 ? Number(rawVolWeight.toFixed(3)) : 0;
    var rawCw = Math.max(gross, rawVolWeight);
    var chargeableWeight = rawCw > 0 ? Math.ceil(rawCw - 1e-9) : 0;
    var rawDensity = (gross > 0 && cbm > 0) ? (gross / cbm) : 0;
    var ratioDisp = rawDensity > 0 ? Number(rawDensity.toFixed(1)) : 0;
    var cargoClass = "";
    if (rawDensity > 0) {
      if (rawDensity >= 250 - 1e-9) cargoClass = "重货";
      else if (rawDensity >= 167 - 1e-9) cargoClass = "平重货";
      else if (rawDensity >= 100 - 1e-9) cargoClass = "常规泡货";
      else cargoClass = "高泡货（建议核分泡）";
    }

    var dimCheck = inspectDimsCm(dimsInput && dimsInput.value);
    var effHeight = Math.max(dimCheck.height, rowAgg.maxHeightCm);
    var effEdge = Math.max(dimCheck.maxEdge, rowAgg.maxEdgeCm);

    /* Fix #35: Bidirectional piece count & CBM mismatch check between top totals and packing list rows */
    var hasActiveDimMismatch = false;
    var currentMismatchSig = "";
    if (cbmMismatchAlert) {
      var suggestedCbm = 0;
      var suggestedPcs = 0;
      var mismatchReason = "";

      if (rowAgg.validRows.length > 0 && rowAgg.totalCbm > 0) {
        var cbmDiff = cbm > 0 ? Math.abs(cbm - rowAgg.totalCbm) : 0;
        var cbmTol = Math.max(0.005, rowAgg.totalCbm * 0.02);
        var pcsMismatch = pcs > 0 && pcs !== rowAgg.totalPcs;
        var cbmMismatch = cbm > 0 && cbmDiff > cbmTol;

        if (pcsMismatch || cbmMismatch) {
          suggestedCbm = rowAgg.totalCbm;
          suggestedPcs = rowAgg.totalPcs;
          currentMismatchSig = [pcs, cbm, rowAgg.totalPcs, rowAgg.totalCbm, rowAgg.detailText].join("|");
          if (confirmedMismatchSig !== currentMismatchSig) {
            hasActiveDimMismatch = true;
            mismatchReason =
              "检测到上方总件数 / 总体积（<strong>" + esc(pcs > 0 ? pcs + " pcs" : "未填件数") + " / " + esc(cbm > 0 ? cbm + " CBM" : "未填体积") +
              "</strong>）与下方箱规明细折算汇总（<strong>" + esc(rowAgg.totalPcs) + " pcs / " + esc(rowAgg.displayTotalCbm) + " CBM</strong>）不一致。";
          }
        }
      } else if (
        rowAgg.validRows.length === 0 &&
        dimCheck.groupCount === 1 &&
        dimCheck.singlePieceCbm > 0 &&
        cbm > 0
      ) {
        if (cbm < dimCheck.singlePieceCbm * 0.96) {
          suggestedCbm = pcs > 1 ? cleanNum(dimCheck.singlePieceCbm * pcs) : dimCheck.singlePieceCbm;
          mismatchReason = "当前所填总体积 <strong>" + esc(cbm) + " CBM</strong> 小于单件尺寸折算体积（单件约 <strong>" + esc(Number(dimCheck.singlePieceCbm.toFixed(3))) + " CBM</strong>）。";
        } else if (pcs > 1 && Math.abs(cbm - dimCheck.singlePieceCbm) <= dimCheck.singlePieceCbm * 0.08) {
          suggestedCbm = cleanNum(dimCheck.singlePieceCbm * pcs);
          mismatchReason = "检测到所填总体积 <strong>" + esc(cbm) + " CBM</strong> 仅相当于 1 件体积，若全部 <strong>" + esc(pcs) + " pcs</strong> 均为该尺寸（疑似漏乘件数），总体积应约为 <strong>" + esc(Number(suggestedCbm.toFixed(3))) + " CBM</strong>。";
        }
      }

      if (mismatchReason) {
        cbmMismatchAlert.hidden = false;
        cbmMismatchAlert.innerHTML =
          mismatchReason + " " +
          '<button type="button" id="btn-adopt-calc-cbm" class="text-action" data-adopt-cbm="' + esc(suggestedCbm) + '" data-adopt-pcs="' + esc(suggestedPcs || "") + '">一键采用箱规汇总（' + (suggestedPcs ? esc(suggestedPcs) + " pcs / " : "") + esc(Number(suggestedCbm.toFixed(3))) + " CBM）→</button>" +
          (hasActiveDimMismatch ? ' <button type="button" id="btn-confirm-manual-cbm" class="text-action" data-mismatch-sig="' + esc(currentMismatchSig) + '">确认保留手填总计</button>' : "");
      } else {
        cbmMismatchAlert.hidden = true;
        cbmMismatchAlert.innerHTML = "";
      }
    }

    /* Full-tier Door / Overhang / Single-Piece Weight Operational Alerts */
    var alertParts = [];
    if (activeFitRequirement && FIT_REQUIREMENT_LABELS[activeFitRequirement]) {
      alertParts.push(
        "<strong>已关联装载筛选条件：</strong>需锁定 <strong>" + esc(FIT_REQUIREMENT_LABELS[activeFitRequirement]) + "</strong> 航线舱位核实。"
      );
    }
    if (effHeight > 300) {
      alertParts.push(
        "<strong>超高硬顶预警（" + esc(effHeight) + " cm &gt; 300 cm）：</strong>已超出常规 widebody belly（160 cm）及主流 Freighter main-deck 侧舱门约 300 cm 限高硬顶，须专项核查装载倾角或特种包机。"
      );
    } else if (effHeight > 244) {
      alertParts.push(
        "<strong>主舱高板预警（" + esc(effHeight) + " cm &gt; 244 cm）：</strong>已超出 widebody belly（160 cm）及 B747F 鼻门限高（约 244 cm），须走 Freighter main-deck 主侧门并申请中后段高板位。"
      );
    } else if (effHeight > 160) {
      alertParts.push(
        "<strong>货机主舱预警（" + esc(effHeight) + " cm &gt; 160 cm）：</strong>常规客机 widebody belly 下舱限高受限，须锁定 Freighter main-deck 舱位。"
      );
    } else if (effEdge > 160 && effEdge <= 318) {
      alertParts.push(
        "<strong>单边超 160 cm 提示（最大边 " + esc(effEdge) + " cm）：</strong>若该边为实际立放高度或货物禁倒置，常规 widebody belly 将受限。"
      );
    }

    if (effEdge > 318) {
      alertParts.push(
        "<strong>超标跨板预警（单边 " + esc(effEdge) + " cm &gt; 318 cm）：</strong>已超标准 PMC 集装板底盘长（317.5 cm），需按双连板跨装或 20ft 大板配载，超长件请留意侧门转弯净空或锁定 B747F 鼻门。"
      );
    }

    var effPcs = pcs > 0 ? pcs : rowAgg.totalPcs;
    /* Fix #39: Prioritize true per-row maxUnitKg over total-weight averaging */
    var refSingleKg = 0;
    var singleKgModeLabel = "均重 ";
    if (rowAgg.maxUnitKg > 0) {
      refSingleKg = rowAgg.maxUnitKg;
      singleKgModeLabel = "最大单件 ";
    } else if (effPcs >= 1 && gross > 0) {
      refSingleKg = Number((gross / effPcs).toFixed(1));
      singleKgModeLabel = "均重 ";
    }

    if (refSingleKg >= 1000) {
      alertParts.push(
        "<strong>单件重板扩压预警（" + singleKgModeLabel + esc(refSingleKg) + " kg/件 ≥ 1,000 kg）：</strong>需向航司申请 heavy/overweight allotment，并核算舱底压强加铺扩压垫木。"
      );
    } else if (refSingleKg >= 150) {
      alertParts.push(
        "<strong>单件超 150 kg 提示（" + singleKgModeLabel + esc(refSingleKg) + " kg/件）：</strong>窄体客机散舱禁收，须走宽体 ULD 集装板或 Freighter 并确认口岸大机安检。"
      );
    }

    /* Fix #37 & #38: Build ULD workbench link WITHOUT fake 500kg, fake 100cm width, total-weight multi-row averaging, or Math.round truncation */
    if (doorAlert) {
      if (alertParts.length > 0) {
        var defaultNonStack = getCheckedValue("stackable_pref", "可叠放 (Stackable)").indexOf("不可") !== -1 && stackablePanel && !stackablePanel.hidden;
        var defaultStackFlag = defaultNonStack ? 0 : 1;
        var uldRowsArr = [];

        if (rowAgg.validRows.length > 0) {
          var isSingleRowWithTotal = rowAgg.validRows.length === 1 && gross > 0 && rowAgg.validRows[0].qty > 0;
          rowAgg.validRows.forEach(function (vr) {
            var rowKg = 0;
            if (vr.unitKg > 0) {
              rowKg = cleanNum(vr.unitKg);
            } else if (isSingleRowWithTotal) {
              rowKg = cleanNum(gross / vr.qty);
            }
            var rowStackBit = vr.stackable === "0" ? 0 : (vr.stackable === "1" ? 1 : defaultStackFlag);
            uldRowsArr.push(cleanNum(vr.lCm) + "x" + cleanNum(vr.wCm) + "x" + cleanNum(vr.hCm) + "x" + rowKg + "x" + vr.qty + "x" + rowStackBit);
          });
        } else {
          var parsedSingle = parsePackingListText(dimsInput && dimsInput.value);
          if (parsedSingle.length > 0) {
            var singleOnly = parsedSingle.length === 1;
            parsedSingle.forEach(function (it, idx) {
              var sc = unitToCmScale(it.unit);
              var q = (idx === 0 && singleOnly && it.qty === 1 && pcs > 1) ? pcs : (it.qty || 1);
              var rowKg = 0;
              if (it.unitKg > 0) {
                rowKg = cleanNum(it.unitKg);
              } else if (singleOnly && gross > 0 && q > 0) {
                rowKg = cleanNum(gross / q);
              }
              var stBit = it.stackable === "0" ? 0 : (it.stackable === "1" ? 1 : defaultStackFlag);
              uldRowsArr.push(cleanNum(it.l * sc) + "x" + cleanNum(it.w * sc) + "x" + cleanNum(it.h * sc) + "x" + rowKg + "x" + q + "x" + stBit);
            });
          }
          /* When full L×W×H is absent, do NOT fabricate fake 100cm width or 500kg weight */
        }

        var uldParams = new URLSearchParams();
        uldParams.set("wb", "1");
        if (uldRowsArr.length > 0) {
          uldParams.set("rows", uldRowsArr.join(";"));
        }
        var uldHref = "uld.html#" + uldParams.toString();

        doorAlert.hidden = false;
        doorAlert.innerHTML =
          alertParts.join("<br>") +
          ' <a class="inline-link" id="inq-door-uld-link" href="' + esc(uldHref) + '" target="_blank" rel="noopener">打开 ULD 与客/货机舱门看板预审 ↗</a>';
      } else {
        doorAlert.hidden = true;
        doorAlert.innerHTML = "";
      }
    }

    var asideCalcLink = document.getElementById("aside-calc-link");
    if (asideCalcLink) {
      var cp = new URLSearchParams();
      if (gross > 0) cp.set("gross", String(gross));
      if (cbm > 0) cp.set("cbm", String(cbm));
      if (rowAgg.validRows.length > 0) {
        var rawDimsForCalc = rowAgg.validRows.map(function (vr) {
          return vr.lCm + "x" + vr.wCm + "x" + vr.hCm + "cm*" + vr.qty + "pcs";
        }).join("; ");
        cp.set("dims", rawDimsForCalc);
      }
      var cqs = cp.toString();
      asideCalcLink.href = cqs ? ("calculator.html?" + cqs) : "calculator.html";
    }

    var carrierText = (carrierInput && carrierInput.value.trim()) || "";
    var hasStaleRemark = syncStaleRemarkAlert(origin, dest, carrierText);
    var routeText = (origin || "待选起运港") + " → " + (dest || "待填目的港") + (carrierText ? " · " + carrierText : "");
    if (sumRoute) sumRoute.textContent = routeText;
    if (sumGross) sumGross.textContent = gross > 0 ? cleanNum(gross) + " kg" : "待输入";
    if (sumVol) sumVol.textContent = volWeight > 0 ? volWeight + " kg" : "待输入";
    if (sumCw) sumCw.textContent = chargeableWeight > 0 ? chargeableWeight + " kg" : "待输入";
    if (sumDensity) {
      sumDensity.textContent = rawDensity > 0 ? "1:" + ratioDisp + " kg/CBM · " + cargoClass : "待输入";
    }

    var rawDimsField = (dimsInput && dimsInput.value.trim()) || "";
    var isDimsTbd = !!(dimsTbdCheckbox && dimsTbdCheckbox.checked);
    var effectiveMaxDims = rawDimsField || rowAgg.maxPieceDimsText || (isDimsTbd ? "尺寸待补（待核舱门限高与垫木）" : "");
    var hasAny3dDims = rowAgg.validRows.length > 0 || dimCheck.groupCount > 0;

    return {
      origin: origin,
      originRadioSelected: getCheckedValue("origin_port", "") !== "",
      dest: dest,
      preferredCarrier: carrierText,
      pieces: effPcs > 0 ? String(effPcs) : "",
      pcsValid: pcsInfo.valid,
      pcsRaw: pcsInfo.raw,
      gross: gross,
      cbm: cbm,
      volWeight: volWeight,
      chargeableWeight: chargeableWeight,
      densityText: rawDensity > 0 ? "1:" + ratioDisp + " kg/CBM (" + cargoClass + ")" : "未测算",
      dimDetails: rowAgg.detailText,
      maxDims: effectiveMaxDims,
      hasAny3dDims: hasAny3dDims,
      isDimsTbd: isDimsTbd,
      refSingleKg: refSingleKg,
      hasActiveDimMismatch: hasActiveDimMismatch,
      hasStaleRemark: hasStaleRemark,
      rowAgg: rowAgg
    };
  }

  function handleFormMutate() {
    computeMetrics();
    saveDraft();
  }

  if (cbmMismatchAlert) {
    cbmMismatchAlert.addEventListener("mousedown", function (e) {
      if (e.target && (e.target.closest("#btn-adopt-calc-cbm") || e.target.closest("#btn-confirm-manual-cbm"))) {
        e.preventDefault();
      }
    });
    cbmMismatchAlert.addEventListener("click", function (e) {
      var btn = e.target && e.target.closest("#btn-adopt-calc-cbm");
      if (btn) {
        var adoptCbm = parseFloat(btn.getAttribute("data-adopt-cbm")) || 0;
        var adoptPcs = parseInt(btn.getAttribute("data-adopt-pcs"), 10) || 0;
        if (adoptCbm > 0 && cbmInput) {
          cbmInput.value = String(cleanNum(adoptCbm));
          lastAutoFilledCbm = cleanNum(adoptCbm);
          cbmIsAuto = true;
        }
        if (adoptPcs > 0 && pcsInput) {
          pcsInput.value = String(adoptPcs);
          lastAutoFilledPcs = adoptPcs;
          pcsIsAuto = true;
        }
        confirmedMismatchSig = "";
        handleFormMutate();
        return;
      }
      var keepBtn = e.target && e.target.closest("#btn-confirm-manual-cbm");
      if (keepBtn) {
        confirmedMismatchSig = keepBtn.getAttribute("data-mismatch-sig") || "";
        handleFormMutate();
      }
    });
  }

  if (form) {
    form.addEventListener("input", handleFormMutate);
    form.addEventListener("change", handleFormMutate);
  }
  computeMetrics();

  function generateRefId() {
    var now = new Date();
    var y = now.getFullYear();
    var m = String(now.getMonth() + 1).padStart(2, "0");
    var d = String(now.getDate()).padStart(2, "0");
    var hh = String(now.getHours()).padStart(2, "0");
    var mm = String(now.getMinutes()).padStart(2, "0");
    var rand = String(Math.floor(10 + Math.random() * 90));
    return "LWL-" + y + m + d + "-" + hh + mm + rand;
  }

  function buildPayloadSignature(metrics, commodity) {
    return [
      metrics.origin,
      metrics.dest,
      (readyDateInput && readyDateInput.value) || "",
      metrics.preferredCarrier,
      getCargoTypesSummary(),
      commodity,
      metrics.pieces,
      metrics.gross,
      metrics.cbm,
      metrics.dimDetails,
      metrics.maxDims
    ].join("|");
  }

  function getOrAssignDraftRefId(sig) {
    if (pendingRefId && (!pendingPayloadSig || pendingPayloadSig === sig)) {
      return pendingRefId;
    }
    if (!pendingRefId) {
      pendingRefId = generateRefId();
    }
    pendingPayloadSig = sig;
    saveDraft();
    return pendingRefId;
  }

  function validateSharedBeforeOut(metrics, isOnlineSubmit) {
    /* 1. Unconfirmed packing paste errors (#34) */
    if (unconfirmedPasteErrors.length > 0) {
      if (pastePanel) pastePanel.hidden = false;
      showValidationError(
        "请先处理未识别的箱单行",
        "粘贴箱单中有 " + unconfirmedPasteErrors.length + " 行未能识别，请修正格式后重新点击「一键识别并回填汇总」，或点击「已核对并忽略未识别行」防止漏算。"
      );
      if (pasteErrorAlert) pasteErrorAlert.scrollIntoView({ behavior: "smooth", block: "center" });
      return false;
    }

    /* 2. Origin port selection & strict 3-letter IATA validation (#28 & #11) */
    if (!metrics.origin) {
      if (!metrics.originRadioSelected) {
        if (originPendingHint) originPendingHint.hidden = false;
        showValidationError(
          "请先点选起运口岸",
          "当前询价尚未指定起运口岸，请在顶部「起运口岸」栏点选实际出港机场（如 SZX / CAN / HKG / PEK / PVG / CTU 或其他口岸）。"
        );
        if (originFieldWrap) originFieldWrap.scrollIntoView({ behavior: "smooth", block: "center" });
        var firstOriginRadio = document.querySelector('input[name="origin_port"]');
        if (firstOriginRadio) firstOriginRadio.focus();
      } else {
        showValidationError("请填写自定义起运口岸三字码", "选择「其他口岸」时，请输入 3 位标准 IATA 起运机场三字码（如 CGO / EHU / XMN）。");
        if (originCustomInput) originCustomInput.focus();
      }
      return false;
    }

    if (!/^[A-Z]{3}$/.test(metrics.origin)) {
      showValidationError(
        "起运口岸须为 3 位标准 IATA 三字码",
        "当前输入「" + metrics.origin + "」不是有效的 3 位英文字母机场三字码（例如 CGO / EHU / XMN / CKG）。"
      );
      if (originCustomInput) originCustomInput.focus();
      return false;
    }

    /* 3. Destination strict 3-letter IATA validation (#11) */
    if (isOnlineSubmit || metrics.dest) {
      if (!metrics.dest || !/^[A-Z]{3}$/.test(metrics.dest)) {
        showValidationError(
          "目的机场须为 3 位标准 IATA 三字码",
          "请填写有效的 3 位英文目的机场代码（如 FRA / ORD / LHR / LAX），当前输入「" + (metrics.dest || "未填") + "」无法通过核验。"
        );
        if (destInput) destInput.focus();
        return false;
      }
      if (metrics.origin === metrics.dest) {
        showValidationError("起运口岸与目的机场不能相同", "请检查起运口岸与目的机场三字码（当前均为 " + metrics.origin + "）。");
        if (destInput) destInput.focus();
        return false;
      }
    }

    /* 4. Pieces positive integer validation (#11) */
    if (!metrics.pcsValid) {
      showValidationError(
        "总件数须为大于等于 1 的正整数",
        "当前总件数输入「" + (metrics.pcsRaw || "无效值") + "」不合规；请填入 ≥ 1 的正整数（如 10），或留空待确认，不可填入负数、0 或小数。"
      );
      if (pcsInput) pcsInput.focus();
      return false;
    }

    /* 5. Ready date cannot be in the past (#11) */
    var readyVal = (readyDateInput && readyDateInput.value.trim()) || "";
    var todayYmd = formatDateYmd(new Date());
    if (readyVal && (!/^\d{4}-\d{2}-\d{2}$/.test(readyVal) || readyVal < todayYmd)) {
      showValidationError(
        "预计交货日期不能早于今日",
        "当前所选交货日期（" + readyVal + "）早于今日（" + todayYmd + "），请调整为今日或之后的预计交仓日期。"
      );
      if (readyDateInput) readyDateInput.focus();
      return false;
    }

    /* 6. Unresolved bidirectional mismatch between totals and packing rows (#35) */
    if (metrics.hasActiveDimMismatch) {
      showValidationError(
        "总件数 / 总体积与下方箱规明细不一致",
        "上方所填总计与下方箱规汇总存在冲突，请点击尺寸区提示条中的「一键采用箱规汇总」或「确认保留手填总计」后再继续，避免发出矛盾的计费重。"
      );
      if (cbmMismatchAlert) cbmMismatchAlert.scrollIntoView({ behavior: "smooth", block: "center" });
      return false;
    }

    /* 7. Oversize / overweight / pallet missing dimensions check (#11) */
    var cargoTypes = getCheckedList("cargo_type_multi");
    var isOversizeOrHeavy =
      cargoTypes.indexOf("超大超重件") !== -1 ||
      isPalletOrCrateSelected() ||
      metrics.refSingleKg >= 150;
    if (isOnlineSubmit && isOversizeOrHeavy && !metrics.hasAny3dDims && !metrics.isDimsTbd) {
      showValidationError(
        "超大超重件 / 卡板木箱请补充单件尺寸（或勾选尺寸待补）",
        "大件货物与卡板/木箱受客货机舱门限高及垫木压强约束，请填写最大单件长×宽×高（或添加多规箱单行）；若暂未量尺，请勾选尺寸框下方的「具体单件尺寸待补」后再提交。"
      );
      if (dimsInput) {
        dimsInput.scrollIntoView({ behavior: "smooth", block: "center" });
        dimsInput.focus();
      }
      return false;
    }

    /* 8. Unconfirmed stale notice/route prefill remark (#11) */
    if (metrics.hasStaleRemark) {
      showValidationError(
        "请确认补充说明中的旧航段关联备注",
        "您已修改起讫航段或意向航司，但补充说明中仍保留着原跳转方案备注；请点击补充说明上方的「一键清除旧关联备注」或「确认保留」后再继续。"
      );
      if (remarkStaleAlert) remarkStaleAlert.scrollIntoView({ behavior: "smooth", block: "center" });
      return false;
    }

    return true;
  }

  function buildDraftRecordForCopy(existingMetrics) {
    var metrics = existingMetrics || computeMetrics();
    var commodity = (commodityInput && commodityInput.value.trim()) || "待确认品名";
    var sig = buildPayloadSignature(metrics, commodity);
    var refId = getOrAssignDraftRefId(sig);
    var nowStr = new Intl.DateTimeFormat("zh-CN", {
      year: "numeric", month: "2-digit", day: "2-digit",
      hour: "2-digit", minute: "2-digit", hour12: false
    }).format(new Date());

    var fitNote = (activeFitRequirement && FIT_REQUIREMENT_LABELS[activeFitRequirement])
      ? FIT_REQUIREMENT_LABELS[activeFitRequirement]
      : "";

    return {
      refId: refId,
      submittedAt: nowStr,
      origin: metrics.origin || "待选起运港",
      dest: metrics.dest || "待定目的港",
      readyDate: (readyDateInput && readyDateInput.value) || "",
      preferredCarrier: metrics.preferredCarrier,
      cargoType: getCargoTypesSummary(),
      cargoSubtags: getCargoSubtagsSummary(),
      commodity: commodity,
      packing: (packingSelect && packingSelect.value) || "纸箱 (CTN)",
      stackable: getStackableSummary(metrics.rowAgg),
      pieces: metrics.pieces,
      gross: metrics.gross,
      cbm: metrics.cbm,
      volWeight: metrics.volWeight,
      chargeableWeight: metrics.chargeableWeight,
      densityText: metrics.densityText,
      maxDims: metrics.maxDims,
      dimDetails: metrics.dimDetails,
      fitRequirement: fitNote,
      servicePref: (serviceSelect && serviceSelect.value) || "",
      contactName: (nameInput && nameInput.value.trim()) || "",
      contactInfo: (contactInput && contactInput.value.trim()) || "",
      contactEmail: (emailInput && emailInput.value.trim()) || "",
      remark: (remarkInput && remarkInput.value.trim()) || ""
    };
  }

  function formatPlainSummary(rec) {
    var cargoDesc = [rec.commodity, rec.cargoType, rec.cargoSubtags].filter(Boolean).join(" ｜ ");
    var packDesc = [rec.packing, rec.stackable].filter(Boolean).join(" · ");
    var contactLine = "";
    if (rec.contactName || rec.contactInfo || rec.contactEmail) {
      contactLine = "联系人：" + [rec.contactName, rec.contactInfo, rec.contactEmail].filter(Boolean).join(" / ");
    }
    var fitLine = "";
    if (rec.fitRequirement && (!rec.remark || rec.remark.indexOf(rec.fitRequirement) === -1)) {
      fitLine = "装载要求：需 " + rec.fitRequirement;
    }
    return [
      "【深圳大运 · 空运实单询盘】" + (rec.refId || ""),
      "航段：" + rec.origin + " → " + rec.dest + (rec.preferredCarrier ? " ｜ 意向航司：" + rec.preferredCarrier : "") + "（预计交货：" + (rec.readyDate || "待定") + "）",
      "品名与货性：" + cargoDesc + " ｜ " + packDesc,
      "件毛体：" + (rec.pieces ? rec.pieces + " pcs / " : "") + (rec.gross > 0 ? rec.gross + " kg" : "待填实重") + " / " + (rec.cbm > 0 ? rec.cbm + " CBM" : "待填体积") + (rec.maxDims ? "（最大单件 " + rec.maxDims + "）" : ""),
      rec.dimDetails ? "箱规明细：" + rec.dimDetails : "",
      "1:167 参考测算：体积重 " + (rec.volWeight || 0) + " kg ｜ 预估计费重 " + (rec.chargeableWeight || 0) + " kg ｜ " + (rec.densityText || "待测算"),
      fitLine,
      rec.servicePref ? "航线偏好：" + rec.servicePref : "",
      contactLine,
      rec.remark ? "补充说明：" + rec.remark : ""
    ].filter(Boolean).join("\n");
  }

  function loadArchive() {
    try {
      var raw = localStorage.getItem(STORAGE_KEY);
      var parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch (e) {
      return [];
    }
  }

  /* Fix #04, #19, #27: Respect user opt-in switch, upsert by refId (prevent duplicates), and read-back verify localStorage persistence */
  function saveToArchive(record) {
    if (saveLocalOptCheckbox && !saveLocalOptCheckbox.checked) {
      renderArchive();
      return { attempted: false, saved: false };
    }
    var list = loadArchive();
    var existingIdx = -1;
    for (var i = 0; i < list.length; i++) {
      if (list[i] && list[i].refId === record.refId) {
        existingIdx = i;
        break;
      }
    }
    if (existingIdx !== -1) {
      list[existingIdx] = record;
    } else {
      list.unshift(record);
    }
    if (list.length > 30) list = list.slice(0, 30);

    var savedOk = false;
    try {
      var serialized = JSON.stringify(list);
      localStorage.setItem(STORAGE_KEY, serialized);
      var verifyRaw = localStorage.getItem(STORAGE_KEY);
      var verifyList = verifyRaw ? JSON.parse(verifyRaw) : [];
      savedOk = Array.isArray(verifyList) && verifyList.some(function (it) {
        return it && it.refId === record.refId && it.deliveryStatus === record.deliveryStatus;
      });
    } catch (e) {
      savedOk = false;
    }
    renderArchive();
    return { attempted: true, saved: savedOk };
  }

  function flashButtonLabel(btnNode, doneLabel) {
    if (!btnNode) return;
    var prev = btnNode.getAttribute("data-orig-label") || btnNode.textContent;
    btnNode.setAttribute("data-orig-label", prev);
    btnNode.textContent = doneLabel;
    setTimeout(function () {
      btnNode.textContent = prev;
    }, 2200);
  }

  function fallbackExecCopy(text) {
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

  /* Fix #26: Strictly verify clipboard write or execCommand === true; never falsely report success */
  async function tryCopyToClipboard(text) {
    if (navigator.clipboard && typeof navigator.clipboard.writeText === "function") {
      try {
        await navigator.clipboard.writeText(text);
        return true;
      } catch (err) {
        /* Fall through to execCommand fallback */
      }
    }
    return fallbackExecCopy(text);
  }

  function showManualCopyReceiptBox(text, titleText) {
    if (!receiptBox) return;
    receiptBox.hidden = false;
    receiptBox.className = "receipt-banner is-warn";
    receiptBox.innerHTML =
      "<h2>" + esc(titleText || "当前浏览器限制自动写入剪贴板，请手动复制下方文本") + "</h2>" +
      "<p>已为您自动全选下方文本框内容，请直接按 <strong>⌘C</strong>（Windows 按 <strong>Ctrl+C</strong>）或手机长按复制。</p>" +
      '<textarea readonly class="copied-preview-box is-selectable" id="inq-manual-copy-ta" aria-label="手动复制询价文本"></textarea>' +
      renderFallbackContactStrip();
    var ta = document.getElementById("inq-manual-copy-ta");
    if (ta) {
      ta.value = text;
      ta.focus();
      ta.select();
      if (typeof ta.setSelectionRange === "function") {
        ta.setSelectionRange(0, ta.value.length);
      }
    }
    receiptBox.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }

  async function copyTextWithFeedback(text, btnNode, doneLabel, manualTitle) {
    var ok = await tryCopyToClipboard(text);
    if (ok) {
      flashButtonLabel(btnNode, doneLabel || "已复制");
      return true;
    }
    flashButtonLabel(btnNode, "自动复制受限 · 请手动复制");
    showManualCopyReceiptBox(text, manualTitle);
    return false;
  }

  if (asideCopyEmailBtn) {
    asideCopyEmailBtn.addEventListener("click", function () {
      copyTextWithFeedback(FALLBACK_MAIL, asideCopyEmailBtn, "已复制邮箱", "自动复制邮箱受限，请手动复制下方工作邮箱地址");
    });
  }

  /* Zero-contact-friction 1-click Copy Standard WeChat Inquiry Summary */
  if (copyWechatBtn) {
    copyWechatBtn.addEventListener("click", async function () {
      var metrics = computeMetrics();
      if (!validateSharedBeforeOut(metrics, false)) return;

      var draftRec = buildDraftRecordForCopy(metrics);
      var summary = formatPlainSummary(draftRec);
      var ok = await tryCopyToClipboard(summary);

      if (ok) {
        flashButtonLabel(copyWechatBtn, "已复制标准询盘 · 请去微信粘贴");
        if (receiptBox) {
          receiptBox.hidden = false;
          receiptBox.className = "receipt-banner";
          receiptBox.innerHTML =
            "<h2>已复制标准化空运询盘文本（免填网页联系方式）</h2>" +
            "<p>您可以直接切换到微信对话框粘贴发送给冯瑞智核舱；若尚未添加微信，请直接扫描下方二维码。</p>" +
            '<pre class="copied-preview-box">' + esc(summary) + "</pre>" +
            renderFallbackContactStrip();
          receiptBox.scrollIntoView({ behavior: "smooth", block: "nearest" });
        }
      } else {
        flashButtonLabel(copyWechatBtn, "自动复制受限 · 请手动复制");
        showManualCopyReceiptBox(summary, "自动复制受限，请按 ⌘C / Ctrl+C 或长按手动复制下方标准询盘文本");
      }
    });
  }

  function getDeliveryBadgeHtml(item) {
    var st = item && item.deliveryStatus;
    if (st === "sent") {
      return '<span class="inq-status-badge is-ok">已在线送达</span>';
    }
    if (st === "rate_limited") {
      return '<span class="inq-status-badge is-warn">限流未送达 · 待补发</span>';
    }
    if (st === "local_only") {
      return '<span class="inq-status-badge is-warn">本地预览未外发</span>';
    }
    if (st === "failed") {
      return '<span class="inq-status-badge is-err">发送失败 · 仅本机暂存</span>';
    }
    return '<span class="inq-status-badge is-ok">历史本机记录</span>';
  }

  function renderArchive() {
    var list = loadArchive();
    if (!archiveSection || !archiveBody) return;
    if (!list.length) {
      archiveSection.hidden = true;
      archiveBody.innerHTML = "";
      return;
    }
    archiveSection.hidden = false;
    archiveBody.innerHTML = list.map(function (item, idx) {
      var routeLabel = item.origin + " → " + item.dest + (item.preferredCarrier ? " · " + item.preferredCarrier : "");
      var cargoLabel = [item.cargoType, item.cargoSubtags, item.commodity].filter(Boolean).join(" · ");
      return (
        "<tr>" +
          '<td class="dispatch-scope"><strong>' + esc(item.refId) + "</strong><br>" + esc(item.submittedAt) + "<br>" + getDeliveryBadgeHtml(item) + "</td>" +
          "<td>" +
            '<div class="dispatch-route">' + esc(routeLabel) + "</div>" +
            '<div class="dispatch-spec">' + esc(cargoLabel) + "</div>" +
          "</td>" +
          "<td>" +
            esc((item.pieces ? item.pieces + " pcs / " : "") + item.gross + " kg / " + item.cbm + " CBM") +
            '<div class="dispatch-spec">基准计费重 ' + esc(item.chargeableWeight) + " kg · " + esc(item.densityText) + "</div>" +
          "</td>" +
          '<td class="dispatch-action-cell">' +
            '<div class="archive-row-actions">' +
              '<button type="button" class="text-action" data-copy-idx="' + idx + '">复制询价单</button>' +
              '<button type="button" class="text-action" data-remove-idx="' + idx + '">移除</button>' +
            "</div>" +
          "</td>" +
        "</tr>"
      );
    }).join("");
  }

  if (archiveBody) {
    archiveBody.addEventListener("click", function (e) {
      var copyBtnNode = e.target.closest("[data-copy-idx]");
      if (copyBtnNode) {
        var idx = parseInt(copyBtnNode.getAttribute("data-copy-idx"), 10);
        var list = loadArchive();
        if (list[idx]) {
          copyTextWithFeedback(formatPlainSummary(list[idx]), copyBtnNode, "已复制全文", "自动复制受限，请手动复制下方历史询价单文本");
        }
        return;
      }
      var removeBtnNode = e.target.closest("[data-remove-idx]");
      if (removeBtnNode) {
        var rIdx = parseInt(removeBtnNode.getAttribute("data-remove-idx"), 10);
        var curList = loadArchive();
        if (rIdx >= 0 && rIdx < curList.length) {
          curList.splice(rIdx, 1);
          try {
            if (curList.length) {
              localStorage.setItem(STORAGE_KEY, JSON.stringify(curList));
            } else {
              localStorage.removeItem(STORAGE_KEY);
            }
          } catch (err) {}
          renderArchive();
        }
      }
    });
  }

  if (btnExportCsv) {
    btnExportCsv.addEventListener("click", function () {
      var list = loadArchive();
      if (!list.length) return;
      var headers = ["询价单号", "提交时间", "送达状态", "起运港", "目的港", "意向航司", "预计交货日", "货性", "细分标签", "品名", "包装", "叠放属性", "件数", "实重kg", "体积CBM", "基准计费重kg", "比重", "箱规明细", "联系人", "联系方式", "备注"];
      var csvRows = [headers.join(",")];
      list.forEach(function (r) {
        var cols = [
          r.refId, r.submittedAt, r.deliveryLabel || "历史记录", r.origin, r.dest, r.preferredCarrier, r.readyDate,
          r.cargoType, r.cargoSubtags, r.commodity, r.packing, r.stackable, r.pieces,
          r.gross, r.cbm, r.chargeableWeight, r.densityText, r.dimDetails || r.maxDims,
          r.contactName, r.contactInfo, r.remark
        ].map(function (v) {
          return '"' + String(v || "").replace(/"/g, '""') + '"';
        });
        csvRows.push(cols.join(","));
      });
      var blob = new Blob(["\uFEFF" + csvRows.join("\n")], { type: "text/csv;charset=utf-8;" });
      var url = URL.createObjectURL(blob);
      var a = document.createElement("a");
      a.href = url;
      a.download = "深圳大运询价记录.csv";
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    });
  }

  if (btnClearArchive) {
    btnClearArchive.addEventListener("click", function () {
      var list = loadArchive();
      if (!list.length) return;
      if (!window.confirm("确定清空本机全部 " + list.length + " 条询价记录吗？清空后无法恢复。")) {
        return;
      }
      try { localStorage.removeItem(STORAGE_KEY); } catch (e) {}
      renderArchive();
    });
  }

  /* Fix #13: Reset all shipment attributes cleanly; optionally reuse previous route/packing only when explicitly chosen */
  function resetCargoFields(modeOrEvent) {
    var reuseRouteAndPacking = modeOrEvent === "reuse_route";
    var tomorrow = formatDateYmd(new Date(Date.now() + 86400000));

    if (!reuseRouteAndPacking) {
      setRadioValue("origin_port", "SZX");
      if (originCustomInput) originCustomInput.value = "";
      if (originPendingHint) originPendingHint.hidden = true;
      syncOriginCustomVisibility();
      if (destInput) destInput.value = "";
      if (carrierInput) carrierInput.value = "";
      if (readyDateInput) readyDateInput.value = tomorrow;
      if (packingSelect) packingSelect.value = "纸箱 (CTN)";
      setRadioValue("stackable_pref", "可叠放 (Stackable)");
      forceShowStackable = false;
      if (serviceSelect) serviceSelect.value = "直飞与高性价比中转皆可";
    }

    setCheckedList("cargo_type_multi", ["普货"]);
    setCheckedList("battery_subtag", []);
    setCheckedList("special_subtag", []);
    if (commodityInput) commodityInput.value = "";
    if (pcsInput) pcsInput.value = "";
    if (grossInput) grossInput.value = "";
    if (cbmInput) cbmInput.value = "";
    if (dimsInput) dimsInput.value = "";
    if (dimsTbdCheckbox) dimsTbdCheckbox.checked = false;
    if (dimRowsList) dimRowsList.innerHTML = "";
    if (pasteTextarea) pasteTextarea.value = "";
    unconfirmedPasteErrors = [];
    renderPasteErrorBanner();
    if (remarkInput) remarkInput.value = "";
    if (receiptBox) {
      receiptBox.hidden = true;
      receiptBox.innerHTML = "";
    }

    lastAutoFilledCbm = null;
    lastAutoFilledPcs = null;
    lastAutoFilledDims = null;
    cbmIsAuto = false;
    pcsIsAuto = false;
    dimsIsAuto = false;
    confirmedMismatchSig = "";
    activeFitRequirement = "";
    prefillContext = null;
    pendingRefId = "";
    pendingPayloadSig = "";

    try {
      if (window.location.search) {
        history.replaceState(null, "", window.location.pathname + window.location.hash);
      }
    } catch (e) {}

    clearCargoDraft(reuseRouteAndPacking);
    saveDraft();
    computeMetrics();

    var focusTarget = reuseRouteAndPacking ? commodityInput : destInput;
    if (focusTarget) {
      focusTarget.scrollIntoView({ behavior: "smooth", block: "center" });
      focusTarget.focus();
    }
  }

  document.querySelectorAll(".js-inq-reset-form").forEach(function (btn) {
    btn.addEventListener("click", function () {
      resetCargoFields("full");
    });
  });

  async function pushOnlineInquiry(record) {
    if (window.location.protocol === "file:") {
      return { ok: false, mode: "local_file" };
    }

    var ctrl = typeof AbortController !== "undefined" ? new AbortController() : null;
    var timer = ctrl ? setTimeout(function () { ctrl.abort(); }, API_TIMEOUT_MS) : null;

    try {
      var apiRes = await fetch(API_ENDPOINT, {
        method: "POST",
        headers: { "Content-Type": "application/json", "Accept": "application/json" },
        signal: ctrl ? ctrl.signal : undefined,
        body: JSON.stringify({
          _honey: (honeyInput && honeyInput.value) || "",
          record: record
        })
      });
      if (apiRes.status === 429) {
        return { ok: false, mode: "rate_limited" };
      }
      if (apiRes.status >= 400 && apiRes.status < 500) {
        var errJson = null;
        try { errJson = await apiRes.json(); } catch (e) {}
        return { ok: false, mode: "client_rejected", error: (errJson && errJson.error) || ("HTTP " + apiRes.status) };
      }
      if (apiRes.ok) {
        var apiJson = await apiRes.json();
        if (apiJson && apiJson.ok) {
          return { ok: true, mode: apiJson.channel || "vercel_api" };
        }
      }
    } catch (err) {
      /* Network unavailable or request timed out */
    } finally {
      if (timer) clearTimeout(timer);
    }

    return { ok: false, mode: "network_fallback" };
  }

  function renderFallbackContactStrip() {
    return (
      '<div class="mini-qr-row receipt-qr-row">' +
        '<a class="mini-qr-link" href="wechat.html" title="查看高清微信二维码">' +
          '<img src="wechat-qr.jpg" alt="冯瑞智个人微信二维码" width="82" height="82">' +
        "</a>" +
        "<p><strong>微信扫码直发不漏单：</strong>复制上方标准询盘文本后，扫码添加个人微信直接粘贴发送；或复制工作邮箱 <strong>" + esc(FALLBACK_MAIL) + "</strong> 发送邮件。</p>" +
      "</div>"
    );
  }

  /* Fix #04 & #27: 4-quadrant honest feedback separating online delivery vs verified localStorage persistence */
  function showReceipt(record, pushResult, archiveRes) {
    if (!receiptBox) return;
    var plainText = formatPlainSummary(record);
    var localSaved = !!(archiveRes && archiveRes.saved);
    var localAttempted = !!(archiveRes && archiveRes.attempted);
    var mailtoHref =
      "mailto:" + FALLBACK_MAIL + "?subject=" +
      encodeURIComponent("【网站实单询价】" + record.origin + "→" + record.dest + " | " + record.chargeableWeight + "kg (" + record.refId + ")") +
      "&body=" +
      encodeURIComponent(plainText);

    receiptBox.hidden = false;

    if (pushResult.ok) {
      var localNote = localSaved
        ? "，并已同步保存在下方本机询价记录中"
        : (!localAttempted ? "（已按您的选择未在本机浏览器保留记录）" : "（当前浏览器存储受限，未写入本机历史，建议一键复制备份）");
      receiptBox.className = "receipt-banner";
      receiptBox.innerHTML =
        "<h2>询价单已在线送达（单号：" + esc(record.refId) + "）</h2>" +
        "<p>系统已将 <strong>" + esc(record.origin + " → " + record.dest) + "</strong>（预估基准计费重 <strong>" + esc(record.chargeableWeight) + " kg</strong>）在线推送至核舱通道" + localNote + "。工作时间将尽快与您核实舱位（保留当前联系人信息，新单将默认恢复初始属性）。</p>" +
        '<div class="receipt-actions">' +
          '<button type="button" id="receipt-copy-btn" class="primary-btn">一键复制询价单（可同步发微信）</button>' +
          '<button type="button" id="receipt-next-btn" class="secondary-btn is-sm">清空全部货物属性，询下一票</button>' +
          '<button type="button" id="receipt-reuse-route-btn" class="text-action">复用本票航段与包装询新货</button>' +
          '<a class="inline-link" href="' + esc(mailtoHref) + '">备用：邮件客户端再发一份 ↗</a>' +
        "</div>";
    } else if (!localSaved) {
      /* Fix #27: BOTH online push AND localStorage write failed (or localStorage disabled) — NEVER claim saved locally! */
      var failReasonDesc = pushResult.mode === "rate_limited"
        ? "短时间内在线提交触发频次限制（HTTP 429），且"
        : (pushResult.mode === "local_file" ? "当前处于离线 file:// 预览未外发，且" : "当前在线通道未能送达，且");
      var storageReasonDesc = localAttempted
        ? "浏览器本地存储写入失败（无痕配额或隐私限制），本单尚未写入本机记录！"
        : "您未开启本机浏览器记录保存，本单尚未落盘留档！";
      receiptBox.className = "receipt-banner is-err";
      receiptBox.innerHTML =
        "<h2>在线推送与本机浏览器留档均未成功（临时单号：" + esc(record.refId) + " · 请勿直接关闭页面）</h2>" +
        "<p>" + esc(failReasonDesc + storageReasonDesc) + " 已在下方直接展开完整询盘文本，请立即全选复制发微信、点击重试提交或唤起邮件客户端发送，防止数据丢失。</p>" +
        '<textarea readonly class="copied-preview-box is-selectable" id="receipt-emergency-ta" aria-label="未留档询价单备份文本"></textarea>' +
        '<div class="receipt-actions">' +
          '<button type="button" id="receipt-retry-btn" class="primary-btn">立即重试在线提交</button>' +
          '<button type="button" id="receipt-copy-btn" class="secondary-btn">复制标准询价文本</button>' +
          '<a class="inline-link" href="' + esc(mailtoHref) + '">直接唤起邮件发送 →</a>' +
          '<button type="button" id="receipt-copy-email-btn" class="text-action">复制工作邮箱</button>' +
        "</div>" +
        renderFallbackContactStrip();
      var emTa = document.getElementById("receipt-emergency-ta");
      if (emTa) {
        emTa.value = plainText;
      }
    } else if (pushResult.mode === "local_file") {
      receiptBox.className = "receipt-banner is-warn";
      receiptBox.innerHTML =
        "<h2>离线预览未在线外发 · 已暂存至本机记录（单号：" + esc(record.refId) + "）</h2>" +
        "<p>当前处于本地离线 <code>file://</code> 预览环境，未向公网发送；记录已暂存在下方本机记录（标注「本地预览未外发」）。您可一键复制标准询价单发微信，或唤起邮件客户端发送。</p>" +
        '<div class="receipt-actions">' +
          '<button type="button" id="receipt-copy-btn" class="primary-btn">一键复制标准询价单</button>' +
          '<button type="button" id="receipt-copy-email-btn" class="text-action">复制工作邮箱</button>' +
          '<a class="inline-link" href="' + esc(mailtoHref) + '">唤起邮件客户端发送 ↗</a>' +
          '<button type="button" id="receipt-next-btn" class="text-action">清空货物明细，询下一票</button>' +
        "</div>" +
        renderFallbackContactStrip();
    } else if (pushResult.mode === "rate_limited") {
      receiptBox.className = "receipt-banner is-warn";
      receiptBox.innerHTML =
        "<h2>在线推送触发限流未送达 · 仅暂存至本机记录（单号：" + esc(record.refId) + "）</h2>" +
        "<p>短时间内请求较密，本次<strong>尚未在线送达</strong>（下方本机记录已标为「限流未送达 · 待补发」）。请稍后点击重试，或直接复制下方标准询价文本发微信 / 邮件。</p>" +
        '<div class="receipt-actions">' +
          '<button type="button" id="receipt-copy-btn" class="primary-btn">复制标准询价文本</button>' +
          '<button type="button" id="receipt-retry-btn" class="secondary-btn">稍后重试同一单号推送</button>' +
          '<button type="button" id="receipt-copy-email-btn" class="text-action">复制工作邮箱</button>' +
          '<a class="inline-link" href="' + esc(mailtoHref) + '">直接唤起邮件发送 ↗</a>' +
        "</div>" +
        renderFallbackContactStrip();
    } else {
      receiptBox.className = "receipt-banner is-warn";
      receiptBox.innerHTML =
        "<h2>在线自动推送未成功 · 仅暂存至本机记录（单号：" + esc(record.refId) + "）</h2>" +
        "<p>当前网络或上游通知通道未能确认接收，本次<strong>尚未在线送达</strong>（下方本机记录已标为「发送失败 · 仅本机暂存」）。您可以点击重试同一单号推送，或复制询价文本扫码发微信 / 邮件直发确保不漏单。</p>" +
        '<div class="receipt-actions">' +
          '<button type="button" id="receipt-retry-btn" class="primary-btn">重试在线提交（复用同单号）</button>' +
          '<button type="button" id="receipt-copy-btn" class="secondary-btn">一键复制标准询价文本</button>' +
          '<a class="inline-link" href="' + esc(mailtoHref) + '">直接发送邮件至工作邮箱 →</a>' +
          '<button type="button" id="receipt-copy-email-btn" class="text-action">复制工作邮箱</button>' +
        "</div>" +
        renderFallbackContactStrip();
    }

    var copyBtn = document.getElementById("receipt-copy-btn");
    if (copyBtn) {
      copyBtn.addEventListener("click", function () {
        copyTextWithFeedback(plainText, copyBtn, "已复制询价单全文", "自动复制受限，请手动全选下方询价单全文复制");
      });
    }
    var copyMailBtn = document.getElementById("receipt-copy-email-btn");
    if (copyMailBtn) {
      copyMailBtn.addEventListener("click", function () {
        copyTextWithFeedback(FALLBACK_MAIL, copyMailBtn, "已复制邮箱", "自动复制受限，请手动复制下方工作邮箱地址");
      });
    }
    var retryBtn = document.getElementById("receipt-retry-btn");
    if (retryBtn && form) {
      retryBtn.addEventListener("click", function () {
        if (typeof form.requestSubmit === "function") form.requestSubmit();
        else form.dispatchEvent(new Event("submit", { cancelable: true }));
      });
    }
    var nextBtn = document.getElementById("receipt-next-btn");
    if (nextBtn) {
      nextBtn.addEventListener("click", function () {
        resetCargoFields("full");
      });
    }
    var reuseBtn = document.getElementById("receipt-reuse-route-btn");
    if (reuseBtn) {
      reuseBtn.addEventListener("click", function () {
        resetCargoFields("reuse_route");
      });
    }
    receiptBox.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }

  function showValidationError(title, detail) {
    if (!receiptBox) return;
    receiptBox.hidden = false;
    receiptBox.className = "receipt-banner is-warn";
    receiptBox.innerHTML = "<h2>" + esc(title) + "</h2><p>" + esc(detail) + "</p>";
    receiptBox.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }

  if (form) {
    form.addEventListener("submit", async function (e) {
      e.preventDefault();
      if (honeyInput && honeyInput.value) return;

      var metrics = computeMetrics();
      if (!validateSharedBeforeOut(metrics, true)) return;

      var commodity = commodityInput ? commodityInput.value.trim() : "";
      var contactName = nameInput ? nameInput.value.trim() : "";
      var contactInfo = contactInput ? contactInput.value.trim() : "";
      var contactEmail = emailInput ? emailInput.value.trim() : "";

      if (!commodity || !(metrics.gross > 0) || !(metrics.cbm > 0)) {
        showValidationError("请补全货物必填要素", "品名、总实重 (kg) 与总体积 (CBM) 为核舱报价必填项（总实重与总体积须大于 0）。");
        if (!commodity && commodityInput) commodityInput.focus();
        else if (!(metrics.gross > 0) && grossInput) grossInput.focus();
        else if (cbmInput) cbmInput.focus();
        return;
      }

      if (!contactName || !contactInfo) {
        showValidationError("在线直投需填写联系方式（或直接点复制发微信）", "在线提交需填写联系人及微信/电话；若不希望在网页留资，可直接点击下方「免填联系方式 · 一键复制标准询盘发微信」按钮。");
        if (!contactName && nameInput) nameInput.focus();
        else if (contactInput) contactInput.focus();
        return;
      }

      if (contactEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contactEmail)) {
        showValidationError("回执邮箱格式有误", "请检查回执邮箱地址（如 name@company.com），或留空后再提交。");
        if (emailInput) emailInput.focus();
        return;
      }

      var sig = buildPayloadSignature(metrics, commodity);
      var refId = getOrAssignDraftRefId(sig);
      var nowStr = new Intl.DateTimeFormat("zh-CN", {
        year: "numeric", month: "2-digit", day: "2-digit",
        hour: "2-digit", minute: "2-digit", hour12: false
      }).format(new Date());

      var fitNote = (activeFitRequirement && FIT_REQUIREMENT_LABELS[activeFitRequirement])
        ? FIT_REQUIREMENT_LABELS[activeFitRequirement]
        : "";
      var finalRemark = (remarkInput && remarkInput.value.trim()) || "";
      if (fitNote && finalRemark.indexOf(fitNote) === -1) {
        finalRemark = [finalRemark, "装载要求：需 " + fitNote].filter(Boolean).join(" · ");
      }

      var record = {
        refId: refId,
        submittedAt: nowStr,
        origin: metrics.origin,
        dest: metrics.dest,
        readyDate: (readyDateInput && readyDateInput.value) || "",
        preferredCarrier: metrics.preferredCarrier,
        cargoType: getCargoTypesSummary(),
        cargoSubtags: getCargoSubtagsSummary(),
        commodity: commodity,
        packing: (packingSelect && packingSelect.value) || "纸箱 (CTN)",
        stackable: getStackableSummary(metrics.rowAgg),
        pieces: metrics.pieces,
        gross: metrics.gross,
        cbm: metrics.cbm,
        volWeight: metrics.volWeight,
        chargeableWeight: metrics.chargeableWeight,
        densityText: metrics.densityText,
        maxDims: metrics.maxDims,
        dimDetails: metrics.dimDetails,
        fitRequirement: fitNote,
        servicePref: (serviceSelect && serviceSelect.value) || "",
        contactName: contactName,
        contactInfo: contactInfo,
        contactEmail: contactEmail,
        remark: finalRemark,
        deliveryStatus: "pending",
        deliveryLabel: "推送中"
      };

      if (submitBtn) {
        submitBtn.disabled = true;
        submitBtn.textContent = "正在推送询价单...";
      }

      /* Fix #04: Push first, then persist with honest deliveryStatus & verified storage result */
      var pushRes = await pushOnlineInquiry(record);

      if (pushRes.mode === "client_rejected") {
        if (submitBtn) {
          submitBtn.disabled = false;
          submitBtn.textContent = "提交在线询价单 →";
        }
        showValidationError("询价字段未通过服务端核验", String(pushRes.error || "请检查起目的港三字码、件数、交货日期与重量体积后重试。"));
        return;
      }

      if (pushRes.ok) {
        record.deliveryStatus = "sent";
        record.deliveryLabel = "已在线送达";
      } else if (pushRes.mode === "rate_limited") {
        record.deliveryStatus = "rate_limited";
        record.deliveryLabel = "限流未送达";
      } else if (pushRes.mode === "local_file") {
        record.deliveryStatus = "local_only";
        record.deliveryLabel = "本地预览未外发";
      } else {
        record.deliveryStatus = "failed";
        record.deliveryLabel = "发送失败仅暂存";
      }

      var archiveRes = saveToArchive(record);

      if (pushRes.ok) {
        pendingRefId = "";
        pendingPayloadSig = "";
        clearCargoDraft(false);
      } else {
        saveDraft();
      }

      showReceipt(record, pushRes, archiveRes);

      if (submitBtn) {
        if (pushRes.ok) {
          submitBtn.textContent = "已在线送达（3秒后可继续）";
          setTimeout(function () {
            submitBtn.disabled = false;
            submitBtn.textContent = "提交在线询价单 →";
          }, 3000);
        } else if (pushRes.mode === "rate_limited") {
          submitBtn.textContent = "触发限流未送达（3秒后可重试）";
          setTimeout(function () {
            submitBtn.disabled = false;
            submitBtn.textContent = "未送达 · 点击重试在线提交 →";
          }, 3000);
        } else {
          submitBtn.textContent = "推送未成功（可立即重试）";
          setTimeout(function () {
            submitBtn.disabled = false;
            submitBtn.textContent = "推送未成功 · 点击重试提交 →";
          }, 1000);
        }
      }
    });
  }

  renderArchive();
})();
