(function () {
  "use strict";

  var STORAGE_KEY = "lwl_inquiry_archive_v1";
  var DRAFT_KEY = "lwl_inquiry_draft_v2";
  var API_ENDPOINT = "/api/inquiry";
  var API_TIMEOUT_MS = 12000;
  var FALLBACK_MAIL = ["bill.feng", "lucky-way.com"].join("@");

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
  var serviceSelect = document.getElementById("inq-service");
  var nameInput = document.getElementById("inq-name");
  var contactInput = document.getElementById("inq-contact");
  var emailInput = document.getElementById("inq-email");
  var remarkInput = document.getElementById("inq-remark");
  var honeyInput = document.getElementById("inq-honey");

  var batteryPanel = document.getElementById("inq-battery-panel");
  var specialPanel = document.getElementById("inq-special-panel");
  var stackablePanel = document.getElementById("inq-stackable-panel");
  var forceShowStackable = false;

  var btnAddDimRow = document.getElementById("btn-add-dim-row");
  var btnTogglePaste = document.getElementById("btn-toggle-paste");
  var pastePanel = document.getElementById("inq-paste-panel");
  var pasteTextarea = document.getElementById("inq-packing-paste");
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

  var lastAutoFilledCbm = null;
  var lastAutoFilledPcs = null;
  var lastAutoFilledDims = null;

  function esc(str) {
    return String(str || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function formatDateYmd(dateObj) {
    var yyyy = dateObj.getFullYear();
    var mm = String(dateObj.getMonth() + 1).padStart(2, "0");
    var dd = String(dateObj.getDate()).padStart(2, "0");
    return yyyy + "-" + mm + "-" + dd;
  }

  function getCheckedValue(name, fallback) {
    var node = document.querySelector('input[name="' + name + '"]:checked');
    return node ? node.value : fallback;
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

  function getStackableSummary() {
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
    syncOriginCustomVisibility();
  }

  function syncOriginCustomVisibility() {
    var selected = getCheckedValue("origin_port", "SZX");
    if (originCustomWrap) {
      originCustomWrap.hidden = selected !== "OTHER";
    }
  }

  function getEffectiveOrigin() {
    var selected = getCheckedValue("origin_port", "SZX");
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

  function normalizeUnitSelectVal(unitToken) {
    var sc = unitToCmScale(unitToken);
    if (sc === 0.1) return "mm";
    if (sc === 2.54) return "inch";
    return "cm";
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

  /* Dynamic Multi-Specification Packing List Rows */
  function createDimRowElement(data) {
    var d = data || {};
    var row = document.createElement("div");
    row.className = "dim-row-item";
    var unitVal = d.unit || "cm";
    row.innerHTML =
      '<input type="number" class="dim-l" min="0.1" step="any" placeholder="长 L" aria-label="单件长" value="' + esc(d.l != null ? d.l : "") + '">' +
      '<span class="dim-sep">×</span>' +
      '<input type="number" class="dim-w" min="0.1" step="any" placeholder="宽 W" aria-label="单件宽" value="' + esc(d.w != null ? d.w : "") + '">' +
      '<span class="dim-sep">×</span>' +
      '<input type="number" class="dim-h" min="0.1" step="any" placeholder="高 H" aria-label="单件高" value="' + esc(d.h != null ? d.h : "") + '">' +
      '<select class="dim-unit" aria-label="尺寸单位">' +
        '<option value="cm"' + (unitVal === "cm" ? " selected" : "") + ">cm</option>" +
        '<option value="mm"' + (unitVal === "mm" ? " selected" : "") + ">mm</option>" +
        '<option value="inch"' + (unitVal === "inch" ? " selected" : "") + ">inch</option>" +
      "</select>" +
      '<span class="dim-sep">×</span>' +
      '<input type="number" class="dim-qty" min="1" step="1" placeholder="件数" aria-label="该规格件数" value="' + esc(d.qty != null ? d.qty : 1) + '">' +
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
    if (!dimRowsList) return { rows: [], validRows: [], totalPcs: 0, totalCbm: 0, maxHeightCm: 0, maxEdgeCm: 0, maxPieceDimsText: "", detailText: "" };
    var nodes = dimRowsList.querySelectorAll(".dim-row-item");
    var rows = [];
    var validRows = [];
    var totalPcs = 0;
    var totalCbm = 0;
    var maxHeightCm = 0;
    var maxEdgeCm = 0;
    var bestPieceDimsText = "";
    var bestPieceScore = -1;

    nodes.forEach(function (node) {
      var lRaw = parseFloat(node.querySelector(".dim-l").value) || 0;
      var wRaw = parseFloat(node.querySelector(".dim-w").value) || 0;
      var hRaw = parseFloat(node.querySelector(".dim-h").value) || 0;
      var unit = node.querySelector(".dim-unit").value || "cm";
      var qty = parseInt(node.querySelector(".dim-qty").value, 10) || 0;
      var subNode = node.querySelector(".dim-row-sub");

      rows.push({
        l: node.querySelector(".dim-l").value,
        w: node.querySelector(".dim-w").value,
        h: node.querySelector(".dim-h").value,
        unit: unit,
        qty: node.querySelector(".dim-qty").value
      });

      if (lRaw > 0 && wRaw > 0 && hRaw > 0 && qty > 0) {
        var sc = unitToCmScale(unit);
        var lCm = Math.round(lRaw * sc * 10) / 10;
        var wCm = Math.round(wRaw * sc * 10) / 10;
        var hCm = Math.round(hRaw * sc * 10) / 10;
        var rowCbm = (lCm * wCm * hCm * qty) / 1000000;
        totalPcs += qty;
        totalCbm += rowCbm;
        if (hCm > maxHeightCm) maxHeightCm = hCm;
        var localEdge = Math.max(lCm, wCm, hCm);
        if (localEdge > maxEdgeCm) maxEdgeCm = localEdge;
        var score = hCm * 1000 + localEdge;
        if (score > bestPieceScore) {
          bestPieceScore = score;
          bestPieceDimsText = lCm + "×" + wCm + "×" + hCm + "cm";
        }
        if (subNode) subNode.textContent = (Math.round(rowCbm * 1000) / 1000) + " CBM";
        validRows.push({
          lCm: lCm,
          wCm: wCm,
          hCm: hCm,
          qty: qty,
          rowCbm: Math.round(rowCbm * 1000) / 1000,
          label: lCm + "×" + wCm + "×" + hCm + "cm×" + qty + "pcs"
        });
      } else if (subNode) {
        subNode.textContent = "待填";
      }
    });

    var roundedTotalCbm = Math.round(totalCbm * 1000) / 1000;
    if (dimSummaryEl) {
      if (validRows.length > 0) {
        dimSummaryEl.hidden = false;
        dimSummaryEl.innerHTML =
          "箱规汇总：共 <strong>" + validRows.length + "</strong> 组规格 · 合计 <strong>" + totalPcs + " pcs</strong> · 折算总体积 <strong>" + roundedTotalCbm + " CBM</strong>（1:167 体积重 <strong>" + (Math.round(roundedTotalCbm * 167 * 10) / 10) + " kg</strong>）";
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
      maxHeightCm: maxHeightCm,
      maxEdgeCm: maxEdgeCm,
      maxPieceDimsText: bestPieceDimsText,
      detailText: validRows.map(function (r) { return r.label; }).join("; ")
    };
  }

  function syncFromDimRows(forceOverwrite) {
    var agg = collectDimRowsData();
    if (!agg.validRows.length) return agg;

    var curCbmStr = cbmInput ? cbmInput.value.trim() : "";
    if (cbmInput && (forceOverwrite || !curCbmStr || curCbmStr === String(lastAutoFilledCbm))) {
      cbmInput.value = String(agg.totalCbm);
      lastAutoFilledCbm = agg.totalCbm;
    }

    var curPcsStr = pcsInput ? pcsInput.value.trim() : "";
    if (pcsInput && (forceOverwrite || !curPcsStr || curPcsStr === String(lastAutoFilledPcs))) {
      pcsInput.value = String(agg.totalPcs);
      lastAutoFilledPcs = agg.totalPcs;
    }

    var curDimsStr = dimsInput ? dimsInput.value.trim() : "";
    if (dimsInput && agg.maxPieceDimsText && (forceOverwrite || !curDimsStr || curDimsStr === String(lastAutoFilledDims))) {
      dimsInput.value = agg.maxPieceDimsText;
      lastAutoFilledDims = agg.maxPieceDimsText;
    }
    return agg;
  }

  /* Parse raw multi-line packing list text such as:
   * 60*40*50*25ctns
   * 1200*1000*1450mm * 2plts
   * 20箱 50x40x35cm
   */
  function parsePackingListText(rawText) {
    var cleaned = String(rawText || "").replace(/(\d),(?=\d{3}(?:\D|$))/g, "$1");
    var lines = cleaned.split(/[\r\n;；]+/);
    var parsed = [];
    var lineRe = /(\d+(?:\.\d+)?)\s*(毫米|厘米|公分|英寸|mm|cm|inches|inch|in|"|米|m(?![a-zA-Z0-9³²]))?\s*[xX×*＊\/]\s*(\d+(?:\.\d+)?)\s*(毫米|厘米|公分|英寸|mm|cm|inches|inch|in|"|米|m(?![a-zA-Z0-9³²]))?\s*[xX×*＊\/]\s*(\d+(?:\.\d+)?)\s*(毫米|厘米|公分|英寸|mm|cm|inches|inch|in|"|米|m(?![a-zA-Z0-9³²]))?(?:\s*(?:[xX×*＊\/]|共|-|,|\s)\s*(\d+)\s*(?:ctns?|cartons?|pcs?|plts?|pallets?|pkgs?|箱|件|托|板|卡板)?)?/i;

    lines.forEach(function (line) {
      var text = line.trim();
      if (!text) return;
      var m = text.match(lineRe);
      if (!m) return;
      var unitRaw = m[6] || m[4] || m[2] || "";
      var groupScale = unitRaw ? unitToCmScale(unitRaw) : detectGroupUnitScale(text);

      var qty = m[7] ? parseInt(m[7], 10) : 0;
      if (!qty) {
        var rest = text.slice(0, m.index) + " " + text.slice(m.index + m[0].length);
        var qMatch = rest.match(/(\d+)\s*(?:ctns?|cartons?|pcs?|plts?|pallets?|pkgs?|箱|件|托|板|卡板)/i);
        qty = qMatch ? parseInt(qMatch[1], 10) : 1;
      }

      var lVal = parseFloat(m[1]) || 0;
      var wVal = parseFloat(m[3]) || 0;
      var hVal = parseFloat(m[5]) || 0;
      var targetUnit = "cm";
      if (groupScale === 0.1) {
        targetUnit = "mm";
      } else if (groupScale === 2.54) {
        targetUnit = "inch";
      } else if (groupScale === 100) {
        /* Convert meters directly to cm for standard row display */
        lVal = Math.round(lVal * 100 * 10) / 10;
        wVal = Math.round(wVal * 100 * 10) / 10;
        hVal = Math.round(hVal * 100 * 10) / 10;
        targetUnit = "cm";
      }

      if (lVal > 0 && wVal > 0 && hVal > 0 && qty > 0) {
        parsed.push({ l: lVal, w: wVal, h: hVal, unit: targetUnit, qty: qty });
      }
    });
    return parsed;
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
      var items = parsePackingListText(pasteTextarea.value);
      if (!items.length) {
        showValidationError("未识别到有效箱规行", "请按「长*宽*高*件数」格式粘贴，例如 60*40*50*25ctns 或 120*100*145cm*2托。");
        return;
      }
      dimRowsList.innerHTML = "";
      items.forEach(function (it) {
        dimRowsList.appendChild(createDimRowElement(it));
      });
      syncFromDimRows(true);
      handleFormMutate();
    });
  }

  /* Extract ONLY the first 3 dimensions [L, W, H] per line/group and normalize mm/m/inch -> cm */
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
        var d1 = (parseFloat(m[1]) || 0) * (m[2] ? unitToCmScale(m[2]) : sharedScale);
        var d2 = (parseFloat(m[3]) || 0) * (m[4] ? unitToCmScale(m[4]) : sharedScale);
        var d3 = (parseFloat(m[5]) || 0) * (m[6] ? unitToCmScale(m[6]) : sharedScale);
        var lCm = Math.round(d1 * 10) / 10;
        var wCm = Math.round(d2 * 10) / 10;
        var hCm = Math.round(d3 * 10) / 10;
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
        .replace(/[xX×*＊\/]?\s*\d+(?:\.\d+)?\s*(?:件|箱|托|板|卡板|pcs?|ctns?|cartons?|plts?|pallets?|pkgs?)(?![a-zA-Z])/gi, " ");
      var tokenRe = /(\d+(?:\.\d+)?)\s*(毫米|厘米|公分|英寸|mm|cm|inches|inch|in|"|米|m(?![a-zA-Z0-9³²]))?/gi;
      var vals = [];
      var tm;
      while ((tm = tokenRe.exec(noCounts)) !== null && vals.length < 3) {
        var sc = tm[2] ? unitToCmScale(tm[2]) : fallbackScale;
        vals.push(Math.round((parseFloat(tm[1]) || 0) * sc * 10) / 10);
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
      singlePieceCbm: Math.round(singlePieceCbm * 1000) / 1000,
      groupCount: groupCount
    };
  }

  /* sessionStorage real-time draft auto-save & restore */
  function saveDraft() {
    try {
      var agg = collectDimRowsData();
      var draft = {
        originPort: getCheckedValue("origin_port", "SZX"),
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
        dimRows: agg.rows,
        servicePref: (serviceSelect && serviceSelect.value) || "",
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
      if (d.originPort) setRadioValue("origin_port", d.originPort);
      if (originCustomInput && typeof d.originCustom === "string") originCustomInput.value = d.originCustom;
      syncOriginCustomVisibility();
      if (destInput && d.dest) destInput.value = d.dest;
      if (readyDateInput && d.readyDate) readyDateInput.value = d.readyDate;
      if (carrierInput && d.preferredCarrier) carrierInput.value = d.preferredCarrier;
      if (Array.isArray(d.cargoTypes) && d.cargoTypes.length) setCheckedList("cargo_type_multi", d.cargoTypes);
      if (Array.isArray(d.batterySubtags)) setCheckedList("battery_subtag", d.batterySubtags);
      if (Array.isArray(d.specialSubtags)) setCheckedList("special_subtag", d.specialSubtags);
      if (commodityInput && d.commodity) commodityInput.value = d.commodity;
      if (packingSelect && d.packing) packingSelect.value = d.packing;
      if (d.stackablePref) setRadioValue("stackable_pref", d.stackablePref);
      forceShowStackable = !!d.forceShowStackable;
      syncDynamicPanels();

      if (dimRowsList && Array.isArray(d.dimRows) && d.dimRows.length) {
        dimRowsList.innerHTML = "";
        d.dimRows.forEach(function (r) {
          dimRowsList.appendChild(createDimRowElement(r));
        });
      }
      if (pcsInput && d.pieces) pcsInput.value = d.pieces;
      if (grossInput && d.gross) grossInput.value = d.gross;
      if (cbmInput && d.cbm) cbmInput.value = d.cbm;
      if (dimsInput && d.maxDims) dimsInput.value = d.maxDims;
      if (serviceSelect && d.servicePref) serviceSelect.value = d.servicePref;
      if (nameInput && d.contactName) nameInput.value = d.contactName;
      if (contactInput && d.contactInfo) contactInput.value = d.contactInfo;
      if (emailInput && d.contactEmail) emailInput.value = d.contactEmail;
      if (remarkInput && d.remark) remarkInput.value = d.remark;
      return true;
    } catch (e) {
      return false;
    }
  }

  function clearCargoDraft() {
    try {
      var raw = sessionStorage.getItem(DRAFT_KEY);
      if (!raw) return;
      var d = JSON.parse(raw);
      if (!d || typeof d !== "object") {
        sessionStorage.removeItem(DRAFT_KEY);
        return;
      }
      d.dest = "";
      d.preferredCarrier = "";
      d.cargoTypes = ["普货"];
      d.batterySubtags = [];
      d.specialSubtags = [];
      d.commodity = "";
      d.pieces = "";
      d.gross = "";
      d.cbm = "";
      d.maxDims = "";
      d.dimRows = [];
      d.remark = "";
      d.forceShowStackable = false;
      sessionStorage.setItem(DRAFT_KEY, JSON.stringify(d));
    } catch (e) {}
  }

  /* Initialize date constraint, restore session draft, then overlay unified cross-page URL prefill */
  (function applyUrlPrefill() {
    if (readyDateInput) {
      readyDateInput.min = formatDateYmd(new Date());
    }
    restoreDraft();

    var params = new URLSearchParams(window.location.search);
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
    var stackableParam = params.get("stackable");

    if (origin) setOriginPort(origin);
    if (dest && destInput) destInput.value = dest.trim().toUpperCase();
    if (carrier && carrierInput) carrierInput.value = carrier.trim();
    if (pcsParam && pcsInput) pcsInput.value = pcsParam.trim();
    if (grossParam && grossInput) grossInput.value = grossParam.trim();
    if (cbmParam && cbmInput) cbmInput.value = cbmParam.trim();

    if (dimsParam) {
      var multiParsed = parsePackingListText(dimsParam);
      if (multiParsed.length > 1 && dimRowsList) {
        dimRowsList.innerHTML = "";
        multiParsed.forEach(function (it) {
          dimRowsList.appendChild(createDimRowElement(it));
        });
        syncFromDimRows(!cbmParam);
      } else if (dimsInput) {
        dimsInput.value = dimsParam.trim();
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

    if (remarkInput && (carrier || ref || note)) {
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
      var parts = [carrier, ref, note].filter(Boolean);
      var nextRemark = prefix + "：" + parts.join(" · ");
      if (!remarkInput.value || /^(关联|意向)/.test(remarkInput.value)) {
        remarkInput.value = nextRemark;
      }
    }

    if (readyDateInput && !readyDateInput.value) {
      readyDateInput.value = formatDateYmd(new Date(Date.now() + 86400000));
    }
    syncDynamicPanels();
  })();

  function computeMetrics() {
    syncOriginCustomVisibility();
    syncDynamicPanels();

    var rowAgg = collectDimRowsData();
    var origin = getEffectiveOrigin();
    var dest = (destInput && destInput.value.trim().toUpperCase()) || "";
    var pcs = parseInt(pcsInput && pcsInput.value, 10) || 0;
    var gross = parseFloat(grossInput && grossInput.value) || 0;
    var cbm = parseFloat(cbmInput && cbmInput.value) || 0;
    var volWeight = cbm > 0 ? Math.round(cbm * 167 * 10) / 10 : 0;
    var cw = Math.max(gross, volWeight);
    var ratio = gross > 0 && cbm > 0 ? Math.round(gross / cbm) : 0;
    var cargoClass = "";
    if (ratio > 0) {
      if (ratio >= 250) cargoClass = "重货";
      else if (ratio >= 167) cargoClass = "平重货";
      else if (ratio >= 100) cargoClass = "常规泡货";
      else cargoClass = "高泡货（建议核分泡）";
    }

    var dimCheck = inspectDimsCm(dimsInput && dimsInput.value);
    var effHeight = Math.max(dimCheck.height, rowAgg.maxHeightCm);
    var effEdge = Math.max(dimCheck.maxEdge, rowAgg.maxEdgeCm);

    /* CBM under-fill / missed piece multiplier sanity check */
    if (cbmMismatchAlert) {
      var suggestedCbm = 0;
      var suggestedPcs = 0;
      var mismatchReason = "";
      if (rowAgg.validRows.length > 0 && rowAgg.totalCbm > 0 && cbm > 0 && cbm < rowAgg.totalCbm * 0.92) {
        suggestedCbm = rowAgg.totalCbm;
        suggestedPcs = rowAgg.totalPcs;
        mismatchReason = "当前所填总体积 <strong>" + esc(cbm) + " CBM</strong> 明显小于箱规明细折算汇总 <strong>" + esc(suggestedCbm) + " CBM</strong>（" + esc(rowAgg.totalPcs) + " pcs，疑似漏乘件数）。";
      } else if (
        rowAgg.validRows.length === 0 &&
        dimCheck.groupCount === 1 &&
        dimCheck.singlePieceCbm > 0 &&
        cbm > 0
      ) {
        if (cbm < dimCheck.singlePieceCbm * 0.96) {
          suggestedCbm = pcs > 1 ? Math.round(dimCheck.singlePieceCbm * pcs * 1000) / 1000 : dimCheck.singlePieceCbm;
          mismatchReason = "当前所填总体积 <strong>" + esc(cbm) + " CBM</strong> 小于单件尺寸折算体积（单件约 <strong>" + esc(dimCheck.singlePieceCbm) + " CBM</strong>）。";
        } else if (pcs > 1 && Math.abs(cbm - dimCheck.singlePieceCbm) <= dimCheck.singlePieceCbm * 0.08) {
          suggestedCbm = Math.round(dimCheck.singlePieceCbm * pcs * 1000) / 1000;
          mismatchReason = "检测到所填总体积 <strong>" + esc(cbm) + " CBM</strong> 仅相当于 1 件体积，若全部 <strong>" + esc(pcs) + " pcs</strong> 均为该尺寸（疑似漏乘件数），总体积应约为 <strong>" + esc(suggestedCbm) + " CBM</strong>。";
        }
      }

      if (suggestedCbm > 0) {
        cbmMismatchAlert.hidden = false;
        cbmMismatchAlert.innerHTML =
          mismatchReason + " " +
          '<button type="button" id="btn-adopt-calc-cbm" class="text-action" data-adopt-cbm="' + esc(suggestedCbm) + '" data-adopt-pcs="' + esc(suggestedPcs || "") + '">一键采用汇总值 ' + esc(suggestedCbm) + " CBM →</button>";
      } else {
        cbmMismatchAlert.hidden = true;
        cbmMismatchAlert.innerHTML = "";
      }
    }

    /* Full-tier Door / Overhang / Single-Piece Weight Operational Alerts */
    var alertParts = [];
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
    var avgPieceKg = (effPcs >= 1 && gross > 0) ? Math.round((gross / effPcs) * 10) / 10 : 0;
    if (avgPieceKg >= 1000) {
      alertParts.push(
        "<strong>单件重板扩压预警（均重 " + esc(avgPieceKg) + " kg/件 ≥ 1,000 kg）：</strong>需向航司申请 heavy/overweight allotment，并核算舱底压强加铺扩压垫木。"
      );
    } else if (avgPieceKg >= 150) {
      alertParts.push(
        "<strong>单件超 150 kg 提示（均重 " + esc(avgPieceKg) + " kg/件）：</strong>窄体客机散舱禁收，须走宽体 ULD 集装板或 Freighter 并确认口岸大机安检。"
      );
    }

    if (doorAlert) {
      if (alertParts.length > 0) {
        var isNonStack = getStackableSummary().indexOf("不可") !== -1;
        var stackFlag = isNonStack ? 0 : 1;
        var uldRowsArr = [];
        if (rowAgg.validRows.length > 0) {
          var rowPerKg = (gross > 0 && rowAgg.totalPcs > 0) ? Math.max(1, Math.round(gross / rowAgg.totalPcs)) : 500;
          rowAgg.validRows.forEach(function (vr) {
            uldRowsArr.push(Math.round(vr.lCm) + "x" + Math.round(vr.wCm) + "x" + Math.round(vr.hCm) + "x" + rowPerKg + "x" + vr.qty + "x" + stackFlag);
          });
        } else {
          var parsedSingle = parsePackingListText(dimsInput && dimsInput.value);
          if (parsedSingle.length > 0) {
            var totSinglePcs = parsedSingle.reduce(function (acc, it) { return acc + (it.qty || 1); }, 0);
            var effTotPcs = pcs > 0 && parsedSingle.length === 1 && parsedSingle[0].qty === 1 ? pcs : totSinglePcs;
            var perKg = (gross > 0 && effTotPcs > 0) ? Math.max(1, Math.round(gross / effTotPcs)) : 500;
            parsedSingle.forEach(function (it, idx) {
              var sc = unitToCmScale(it.unit);
              var q = (idx === 0 && parsedSingle.length === 1 && it.qty === 1 && pcs > 1) ? pcs : (it.qty || 1);
              uldRowsArr.push(Math.round(it.l * sc) + "x" + Math.round(it.w * sc) + "x" + Math.round(it.h * sc) + "x" + perKg + "x" + q + "x" + stackFlag);
            });
          } else if (effHeight > 0 || effEdge > 0) {
            var estL = Math.round(effEdge || 120);
            var estH = Math.round(effHeight || 165);
            var estQ = effPcs > 0 ? effPcs : 1;
            var estKg = (gross > 0 && estQ > 0) ? Math.max(1, Math.round(gross / estQ)) : 500;
            uldRowsArr.push(estL + "x100x" + estH + "x" + estKg + "x" + estQ + "x" + stackFlag);
          }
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
          ' <a class="inline-link" id="inq-door-uld-link" href="' + esc(uldHref) + '" target="_blank" rel="noopener">打开 ULD 与客/货机舱门看板带参预审 ↗</a>';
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
      if (rowAgg.detailText) cp.set("dims", rowAgg.detailText);
      var cqs = cp.toString();
      asideCalcLink.href = cqs ? ("calculator.html?" + cqs) : "calculator.html";
    }

    var carrierText = (carrierInput && carrierInput.value.trim()) || "";
    var routeText = (origin || "待填起运港") + " → " + (dest || "待填目的港") + (carrierText ? " · " + carrierText : "");
    if (sumRoute) sumRoute.textContent = routeText;
    if (sumGross) sumGross.textContent = gross > 0 ? gross.toFixed(1) + " kg" : "待输入";
    if (sumVol) sumVol.textContent = volWeight > 0 ? volWeight.toFixed(1) + " kg" : "待输入";
    if (sumCw) sumCw.textContent = cw > 0 ? Math.ceil(cw) + " kg" : "待输入";
    if (sumDensity) {
      sumDensity.textContent = ratio > 0 ? "1:" + ratio + " kg/CBM · " + cargoClass : "待输入";
    }

    return {
      origin: origin,
      dest: dest,
      preferredCarrier: carrierText,
      pieces: effPcs > 0 ? String(effPcs) : "",
      gross: gross,
      cbm: cbm,
      volWeight: volWeight,
      chargeableWeight: cw > 0 ? Math.ceil(cw) : 0,
      densityText: ratio > 0 ? "1:" + ratio + " kg/CBM (" + cargoClass + ")" : "未测算",
      dimDetails: rowAgg.detailText,
      maxDims: (dimsInput && dimsInput.value.trim()) || rowAgg.maxPieceDimsText || ""
    };
  }

  function handleFormMutate() {
    computeMetrics();
    saveDraft();
  }

  if (cbmMismatchAlert) {
    cbmMismatchAlert.addEventListener("mousedown", function (e) {
      if (e.target && e.target.closest("#btn-adopt-calc-cbm")) {
        e.preventDefault();
      }
    });
    cbmMismatchAlert.addEventListener("click", function (e) {
      var btn = e.target && e.target.closest("#btn-adopt-calc-cbm");
      if (!btn) return;
      var adoptCbm = parseFloat(btn.getAttribute("data-adopt-cbm")) || 0;
      var adoptPcs = parseInt(btn.getAttribute("data-adopt-pcs"), 10) || 0;
      if (adoptCbm > 0 && cbmInput) {
        cbmInput.value = String(adoptCbm);
        lastAutoFilledCbm = adoptCbm;
      }
      if (adoptPcs > 0 && pcsInput) {
        pcsInput.value = String(adoptPcs);
        lastAutoFilledPcs = adoptPcs;
      }
      handleFormMutate();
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

  function buildDraftRecordForCopy() {
    var metrics = computeMetrics();
    var nowStr = new Intl.DateTimeFormat("zh-CN", {
      year: "numeric", month: "2-digit", day: "2-digit",
      hour: "2-digit", minute: "2-digit", hour12: false
    }).format(new Date());

    return {
      refId: generateRefId(),
      submittedAt: nowStr,
      origin: metrics.origin || "待定起运港",
      dest: metrics.dest || "待定目的港",
      readyDate: (readyDateInput && readyDateInput.value) || "",
      preferredCarrier: metrics.preferredCarrier,
      cargoType: getCargoTypesSummary(),
      cargoSubtags: getCargoSubtagsSummary(),
      commodity: (commodityInput && commodityInput.value.trim()) || "待确认品名",
      packing: (packingSelect && packingSelect.value) || "纸箱 (CTN)",
      stackable: getStackableSummary(),
      pieces: metrics.pieces,
      gross: metrics.gross,
      cbm: metrics.cbm,
      volWeight: metrics.volWeight,
      chargeableWeight: metrics.chargeableWeight,
      densityText: metrics.densityText,
      maxDims: metrics.maxDims,
      dimDetails: metrics.dimDetails,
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
    return [
      "【深圳大运 · 空运实单询盘】" + (rec.refId || ""),
      "航段：" + rec.origin + " → " + rec.dest + (rec.preferredCarrier ? " ｜ 意向航司：" + rec.preferredCarrier : "") + "（预计交货：" + (rec.readyDate || "待定") + "）",
      "品名与货性：" + cargoDesc + " ｜ " + packDesc,
      "件毛体：" + (rec.pieces ? rec.pieces + " pcs / " : "") + (rec.gross > 0 ? rec.gross + " kg" : "待填实重") + " / " + (rec.cbm > 0 ? rec.cbm + " CBM" : "待填体积") + (rec.maxDims ? "（最大单件 " + rec.maxDims + "）" : ""),
      rec.dimDetails ? "箱规明细：" + rec.dimDetails : "",
      "1:167 测算：体积重 " + (rec.volWeight || 0) + " kg ｜ 基准计费重 " + (rec.chargeableWeight || 0) + " kg ｜ " + (rec.densityText || "待测算"),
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

  function saveToArchive(record) {
    var list = loadArchive();
    list.unshift(record);
    if (list.length > 30) list = list.slice(0, 30);
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(list));
    } catch (e) {}
    renderArchive();
  }

  function flashButtonLabel(btnNode, doneLabel) {
    if (!btnNode) return;
    var prev = btnNode.getAttribute("data-orig-label") || btnNode.textContent;
    btnNode.setAttribute("data-orig-label", prev);
    btnNode.textContent = doneLabel || "已复制";
    setTimeout(function () {
      btnNode.textContent = prev;
    }, 2000);
  }

  function fallbackExecCopy(text) {
    try {
      var ta = document.createElement("textarea");
      ta.value = text;
      ta.setAttribute("readonly", "");
      ta.style.position = "fixed";
      ta.style.top = "-9999px";
      ta.style.opacity = "0";
      document.body.appendChild(ta);
      ta.select();
      var ok = document.execCommand("copy");
      document.body.removeChild(ta);
      return !!ok;
    } catch (e) {
      return false;
    }
  }

  function copyText(text, btnNode, doneLabel) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(function () {
        flashButtonLabel(btnNode, doneLabel);
      }).catch(function () {
        if (fallbackExecCopy(text)) {
          flashButtonLabel(btnNode, doneLabel);
        }
      });
      return;
    }
    if (fallbackExecCopy(text)) {
      flashButtonLabel(btnNode, doneLabel);
    }
  }

  if (asideCopyEmailBtn) {
    asideCopyEmailBtn.addEventListener("click", function () {
      copyText(FALLBACK_MAIL, asideCopyEmailBtn, "已复制邮箱");
    });
  }

  /* Zero-contact-friction 1-click Copy Standard WeChat Inquiry Summary */
  if (copyWechatBtn) {
    copyWechatBtn.addEventListener("click", function () {
      var draftRec = buildDraftRecordForCopy();
      var summary = formatPlainSummary(draftRec);
      copyText(summary, copyWechatBtn, "已复制标准询盘 · 请去微信粘贴");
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
    });
  }

  function renderArchive() {
    var list = loadArchive();
    if (!archiveSection || !archiveBody) return;
    if (!list.length) {
      archiveSection.hidden = true;
      return;
    }
    archiveSection.hidden = false;
    archiveBody.innerHTML = list.map(function (item, idx) {
      var routeLabel = item.origin + " → " + item.dest + (item.preferredCarrier ? " · " + item.preferredCarrier : "");
      var cargoLabel = [item.cargoType, item.cargoSubtags, item.commodity].filter(Boolean).join(" · ");
      return (
        "<tr>" +
          '<td class="dispatch-scope"><strong>' + esc(item.refId) + "</strong><br>" + esc(item.submittedAt) + "</td>" +
          "<td>" +
            '<div class="dispatch-route">' + esc(routeLabel) + "</div>" +
            '<div class="dispatch-spec">' + esc(cargoLabel) + "</div>" +
          "</td>" +
          "<td>" +
            esc((item.pieces ? item.pieces + " pcs / " : "") + item.gross + " kg / " + item.cbm + " CBM") +
            '<div class="dispatch-spec">基准计费重 ' + esc(item.chargeableWeight) + " kg · " + esc(item.densityText) + "</div>" +
          "</td>" +
          '<td class="dispatch-action-cell">' +
            '<button type="button" class="text-action" data-copy-idx="' + idx + '">复制询价单</button>' +
          "</td>" +
        "</tr>"
      );
    }).join("");
  }

  if (archiveBody) {
    archiveBody.addEventListener("click", function (e) {
      var btn = e.target.closest("[data-copy-idx]");
      if (!btn) return;
      var idx = parseInt(btn.getAttribute("data-copy-idx"), 10);
      var list = loadArchive();
      if (list[idx]) {
        copyText(formatPlainSummary(list[idx]), btn, "已复制全文");
      }
    });
  }

  if (btnExportCsv) {
    btnExportCsv.addEventListener("click", function () {
      var list = loadArchive();
      if (!list.length) return;
      var headers = ["询价单号", "提交时间", "起运港", "目的港", "意向航司", "预计交货日", "货性", "细分标签", "品名", "包装", "叠放属性", "件数", "实重kg", "体积CBM", "基准计费重kg", "比重", "箱规明细", "联系人", "联系方式", "备注"];
      var csvRows = [headers.join(",")];
      list.forEach(function (r) {
        var cols = [
          r.refId, r.submittedAt, r.origin, r.dest, r.preferredCarrier, r.readyDate,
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
      a.download = "深圳大运询价留档.csv";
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
      if (!window.confirm("确定清空本机全部 " + list.length + " 条询价留档记录吗？清空后无法恢复。")) {
        return;
      }
      try { localStorage.removeItem(STORAGE_KEY); } catch (e) {}
      renderArchive();
    });
  }

  function resetCargoFields(alsoResetOrigin) {
    var fullReset = alsoResetOrigin === true;
    if (fullReset) {
      setRadioValue("origin_port", "SZX");
      if (originCustomInput) originCustomInput.value = "";
      syncOriginCustomVisibility();
    }
    if (destInput) destInput.value = "";
    if (carrierInput) carrierInput.value = "";
    setCheckedList("cargo_type_multi", ["普货"]);
    setCheckedList("battery_subtag", []);
    setCheckedList("special_subtag", []);
    if (packingSelect) packingSelect.value = "纸箱 (CTN)";
    setRadioValue("stackable_pref", "可叠放 (Stackable)");
    forceShowStackable = false;
    if (commodityInput) commodityInput.value = "";
    if (pcsInput) pcsInput.value = "";
    if (grossInput) grossInput.value = "";
    if (cbmInput) cbmInput.value = "";
    if (dimsInput) dimsInput.value = "";
    if (dimRowsList) dimRowsList.innerHTML = "";
    if (pasteTextarea) pasteTextarea.value = "";
    if (remarkInput) remarkInput.value = "";
    if (receiptBox) receiptBox.hidden = true;
    lastAutoFilledCbm = null;
    lastAutoFilledPcs = null;
    lastAutoFilledDims = null;
    clearCargoDraft();
    if (fullReset) {
      saveDraft();
      try {
        if (window.location.search) {
          history.replaceState(null, "", window.location.pathname + window.location.hash);
        }
      } catch (e) {}
    }
    computeMetrics();
    if (destInput) {
      destInput.scrollIntoView({ behavior: "smooth", block: "center" });
      destInput.focus();
    }
  }

  document.querySelectorAll(".js-inq-reset-form").forEach(function (btn) {
    btn.addEventListener("click", function () {
      resetCargoFields(true);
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

  function showReceipt(record, pushResult) {
    if (!receiptBox) return;
    var plainText = formatPlainSummary(record);
    var mailtoHref =
      "mailto:" + FALLBACK_MAIL + "?subject=" +
      encodeURIComponent("【网站实单询价】" + record.origin + "→" + record.dest + " | " + record.chargeableWeight + "kg (" + record.refId + ")") +
      "&body=" +
      encodeURIComponent(plainText);

    receiptBox.hidden = false;
    if (pushResult.ok) {
      receiptBox.className = "receipt-banner";
      receiptBox.innerHTML =
        "<h2>询价单已在线提交并推送提醒（单号：" + esc(record.refId) + "）</h2>" +
        "<p>系统已将 <strong>" + esc(record.origin + " → " + record.dest) + "</strong>（基准计费重 <strong>" + esc(record.chargeableWeight) + " kg</strong>）推送至工作邮箱留档，同时保存在下方本机记录中。工作时间将尽快与您核实舱位。</p>" +
        '<div class="receipt-actions">' +
          '<button type="button" id="receipt-copy-btn" class="primary-btn">一键复制询价单（可同步发微信）</button>' +
          '<button type="button" id="receipt-next-btn" class="text-action">清空货物明细，询下一票</button>' +
          '<a class="inline-link" href="' + esc(mailtoHref) + '">备用：邮件客户端再发一份 ↗</a>' +
        "</div>";
    } else if (pushResult.mode === "local_file") {
      receiptBox.className = "receipt-banner is-warn";
      receiptBox.innerHTML =
        "<h2>已在本地预览生成询价留档（单号：" + esc(record.refId) + "）</h2>" +
        "<p>当前处于本地离线 <code>file://</code> 预览环境，未向公网静默发包；正式部署至 <strong>fengruizhi.cc</strong> 后提交将直接推送至工作邮箱。您现在可一键复制标准询价单发微信，或复制工作邮箱发送。</p>" +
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
        "<h2>短时间内提交次数过多，已保存在本机留档（单号：" + esc(record.refId) + "）</h2>" +
        "<p>为防止重复推送，系统暂缓本次自动发信。请直接点击下方按钮复制询价文本发微信，或发送至工作邮箱。</p>" +
        '<div class="receipt-actions">' +
          '<button type="button" id="receipt-copy-btn" class="primary-btn">复制标准询价文本</button>' +
          '<button type="button" id="receipt-copy-email-btn" class="text-action">复制工作邮箱</button>' +
          '<a class="inline-link" href="' + esc(mailtoHref) + '">直接唤起邮件发送 ↗</a>' +
        "</div>" +
        renderFallbackContactStrip();
    } else {
      receiptBox.className = "receipt-banner is-warn";
      receiptBox.innerHTML =
        "<h2>已生成询价单并保存在本机留档（单号：" + esc(record.refId) + "）</h2>" +
        "<p>当前网络或上游通道未能确认自动直投，请点击下方按钮复制询价文本扫码发微信，或一键唤起邮件直发工作邮箱，确保 100% 不漏单。</p>" +
        '<div class="receipt-actions">' +
          '<button type="button" id="receipt-copy-btn" class="primary-btn">一键复制标准询价文本</button>' +
          '<a class="inline-link" href="' + esc(mailtoHref) + '">直接发送邮件至工作邮箱 →</a>' +
          '<button type="button" id="receipt-copy-email-btn" class="text-action">复制工作邮箱</button>' +
        "</div>" +
        renderFallbackContactStrip();
    }

    var copyBtn = document.getElementById("receipt-copy-btn");
    if (copyBtn) {
      copyBtn.addEventListener("click", function () {
        copyText(plainText, copyBtn, "已复制询价单全文");
      });
    }
    var copyMailBtn = document.getElementById("receipt-copy-email-btn");
    if (copyMailBtn) {
      copyMailBtn.addEventListener("click", function () {
        copyText(FALLBACK_MAIL, copyMailBtn, "已复制邮箱");
      });
    }
    var nextBtn = document.getElementById("receipt-next-btn");
    if (nextBtn) {
      nextBtn.addEventListener("click", resetCargoFields);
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
      var commodity = commodityInput ? commodityInput.value.trim() : "";
      var contactName = nameInput ? nameInput.value.trim() : "";
      var contactInfo = contactInput ? contactInput.value.trim() : "";
      var contactEmail = emailInput ? emailInput.value.trim() : "";

      if (!metrics.origin) {
        showValidationError("请填写自定义起运口岸", "选择「其他口岸」时，请补充实际起运机场三字码（如 CGO / EHU / XMN）。");
        if (originCustomInput) originCustomInput.focus();
        return;
      }

      if (!metrics.dest || !commodity || !(metrics.gross > 0) || !(metrics.cbm > 0)) {
        showValidationError("请补全货物必填要素", "目的机场三字码、品名、总实重 (kg) 与总体积 (CBM) 为核舱报价必填项。");
        return;
      }

      if (!contactName || !contactInfo) {
        showValidationError("在线直投需填写联系方式（或直接点复制发微信）", "在线提交留档需填写联系人及微信/电话；若不希望在网页留资，可直接点击下方「免填联系方式 · 一键复制标准询盘发微信」按钮。");
        if (!contactName && nameInput) nameInput.focus();
        else if (contactInput) contactInput.focus();
        return;
      }

      if (contactEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contactEmail)) {
        showValidationError("回执邮箱格式有误", "请检查回执邮箱地址（如 name@company.com），或留空后再提交。");
        if (emailInput) emailInput.focus();
        return;
      }

      var nowStr = new Intl.DateTimeFormat("zh-CN", {
        year: "numeric", month: "2-digit", day: "2-digit",
        hour: "2-digit", minute: "2-digit", hour12: false
      }).format(new Date());

      var record = {
        refId: generateRefId(),
        submittedAt: nowStr,
        origin: metrics.origin,
        dest: metrics.dest,
        readyDate: (readyDateInput && readyDateInput.value) || "",
        preferredCarrier: metrics.preferredCarrier,
        cargoType: getCargoTypesSummary(),
        cargoSubtags: getCargoSubtagsSummary(),
        commodity: commodity,
        packing: (packingSelect && packingSelect.value) || "纸箱 (CTN)",
        stackable: getStackableSummary(),
        pieces: metrics.pieces,
        gross: metrics.gross,
        cbm: metrics.cbm,
        volWeight: metrics.volWeight,
        chargeableWeight: metrics.chargeableWeight,
        densityText: metrics.densityText,
        maxDims: metrics.maxDims,
        dimDetails: metrics.dimDetails,
        servicePref: (serviceSelect && serviceSelect.value) || "",
        contactName: contactName,
        contactInfo: contactInfo,
        contactEmail: contactEmail,
        remark: (remarkInput && remarkInput.value.trim()) || ""
      };

      if (submitBtn) {
        submitBtn.disabled = true;
        submitBtn.textContent = "正在推送询价单...";
      }

      saveToArchive(record);
      var pushRes = await pushOnlineInquiry(record);
      if (pushRes.ok) {
        clearCargoDraft();
      }
      showReceipt(record, pushRes);

      if (submitBtn) {
        submitBtn.textContent = "已提交（3秒后可继续）";
        setTimeout(function () {
          submitBtn.disabled = false;
          submitBtn.textContent = "提交在线询价单 →";
        }, 3000);
      }
    });
  }

  renderArchive();
})();
