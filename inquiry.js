(function () {
  "use strict";

  var STORAGE_KEY = "lwl_inquiry_archive_v1";
  var API_ENDPOINT = "/api/inquiry";
  var FALLBACK_MAIL = ["bill.feng", "lucky-way.com"].join("@");

  var form = document.getElementById("inquiry-form");
  var submitBtn = document.getElementById("inq-submit-btn");
  var receiptBox = document.getElementById("inquiry-receipt");

  var originCustomWrap = document.getElementById("inq-origin-custom-wrap");
  var originCustomInput = document.getElementById("inq-origin-custom");
  var destInput = document.getElementById("inq-dest");
  var readyDateInput = document.getElementById("inq-ready-date");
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
  var doorAlert = document.getElementById("inq-door-alert");

  var sumRoute = document.getElementById("sum-route");
  var sumGross = document.getElementById("sum-gross");
  var sumVol = document.getElementById("sum-vol");
  var sumCw = document.getElementById("sum-cw");
  var sumDensity = document.getElementById("sum-density");

  var archiveSection = document.getElementById("inquiry-archive-section");
  var archiveBody = document.getElementById("inquiry-archive-body");
  var btnExportCsv = document.getElementById("btn-export-csv");
  var btnClearArchive = document.getElementById("btn-clear-archive");

  function esc(str) {
    return String(str || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function getCheckedValue(name, fallback) {
    var node = document.querySelector('input[name="' + name + '"]:checked');
    return node ? node.value : fallback;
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

  /* Pre-fill from URL parameters (?origin=PEK&dest=DUB&carrier=HU&ref=...) */
  (function applyUrlPrefill() {
    var params = new URLSearchParams(window.location.search);
    var origin = params.get("origin");
    var dest = params.get("dest");
    var carrier = params.get("carrier");
    var ref = params.get("ref");
    var from = params.get("from");
    if (origin) setOriginPort(origin);
    if (dest && destInput) destInput.value = dest.trim().toUpperCase();
    if (remarkInput && !remarkInput.value) {
      if (from === "routes" && (carrier || ref)) {
        remarkInput.value = "关联航线库方案：" + [carrier, ref].filter(Boolean).join(" · ");
      } else if (ref) {
        remarkInput.value = "关联市场公告方向：" + ref;
      } else if (carrier) {
        remarkInput.value = "意向航司：" + carrier;
      }
    }
    if (readyDateInput && !readyDateInput.value) {
      var tomorrow = new Date(Date.now() + 86400000);
      var yyyy = tomorrow.getFullYear();
      var mm = String(tomorrow.getMonth() + 1).padStart(2, "0");
      var dd = String(tomorrow.getDate()).padStart(2, "0");
      readyDateInput.value = yyyy + "-" + mm + "-" + dd;
    }
  })();

  function inspectDimsCm(dimStr) {
    if (!dimStr) return { level: "none", height: 0, maxEdge: 0 };
    var nums = String(dimStr).match(/\d+(?:\.\d+)?/g);
    if (!nums || !nums.length) return { level: "none", height: 0, maxEdge: 0 };
    var vals = nums.map(function (n) { return parseFloat(n) || 0; });
    var height = vals.length >= 3 ? vals[2] : 0;
    var maxEdge = Math.max.apply(null, vals);
    if (height > 160) {
      return { level: "height", height: height, maxEdge: maxEdge };
    }
    if (maxEdge > 160) {
      return { level: "edge", height: height, maxEdge: maxEdge };
    }
    return { level: "none", height: height, maxEdge: maxEdge };
  }

  function computeMetrics() {
    syncOriginCustomVisibility();
    var origin = getEffectiveOrigin();
    var dest = (destInput && destInput.value.trim().toUpperCase()) || "";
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
    if (doorAlert) {
      if (dimCheck.level === "height") {
        doorAlert.hidden = false;
        doorAlert.innerHTML =
          "检测到单件高度 <strong>" + esc(dimCheck.height) + " cm</strong>（超过 160 cm），常规客机 widebody belly 下货舱限高受限，需核查 Freighter main-deck 舱门。可同步打开 " +
          '<a class="inline-link" href="uld.html" target="_blank" rel="noopener">ULD 与客/货机舱门看板 ↗</a> 预审。';
      } else if (dimCheck.level === "edge") {
        doorAlert.hidden = false;
        doorAlert.innerHTML =
          "检测到单件最大边长 <strong>" + esc(dimCheck.maxEdge) + " cm</strong>（超过 160 cm）：若该边为实际放置高度或货物不可倒置，常规客机腹舱将受限，请留意主舱门与板型尺寸，可前往 " +
          '<a class="inline-link" href="uld.html" target="_blank" rel="noopener">ULD 与客/货机舱门看板 ↗</a> 预审。';
      } else {
        doorAlert.hidden = true;
        doorAlert.innerHTML = "";
      }
    }

    if (sumRoute) sumRoute.textContent = (origin || "待填起运港") + " → " + (dest || "待填目的港");
    if (sumGross) sumGross.textContent = gross > 0 ? gross.toFixed(1) + " kg" : "待输入";
    if (sumVol) sumVol.textContent = volWeight > 0 ? volWeight.toFixed(1) + " kg" : "待输入";
    if (sumCw) sumCw.textContent = cw > 0 ? Math.ceil(cw) + " kg" : "待输入";
    if (sumDensity) {
      sumDensity.textContent = ratio > 0 ? "1:" + ratio + " kg/CBM · " + cargoClass : "待输入";
    }

    return {
      origin: origin,
      dest: dest,
      gross: gross,
      cbm: cbm,
      volWeight: volWeight,
      chargeableWeight: cw > 0 ? Math.ceil(cw) : 0,
      densityText: ratio > 0 ? "1:" + ratio + " kg/CBM (" + cargoClass + ")" : "未测算"
    };
  }

  if (form) {
    form.addEventListener("input", computeMetrics);
    form.addEventListener("change", computeMetrics);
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

  function formatPlainSummary(rec) {
    return [
      "【深圳大运 · 网站实单询价】" + rec.refId,
      "航段：" + rec.origin + " → " + rec.dest + "（预计交货：" + (rec.readyDate || "待定") + "）",
      "品名与性质：" + rec.commodity + " ｜ " + rec.cargoType + " ｜ " + rec.packing,
      "件重尺：" + (rec.pieces ? rec.pieces + " pcs / " : "") + rec.gross + " kg / " + rec.cbm + " CBM" + (rec.maxDims ? "（最大单件 " + rec.maxDims + " cm）" : ""),
      "系统折算：1:167 体积重 " + rec.volWeight + " kg ｜ 基准计费重 " + rec.chargeableWeight + " kg ｜ " + rec.densityText,
      "航线偏好：" + rec.servicePref,
      "联系人：" + rec.contactName + "（" + rec.contactInfo + (rec.contactEmail ? " / " + rec.contactEmail : "") + "）",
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

  function copyText(text, btnNode, doneLabel) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(function () {
        if (btnNode) {
          var prev = btnNode.textContent;
          btnNode.textContent = doneLabel || "已复制";
          setTimeout(function () { btnNode.textContent = prev; }, 1800);
        }
      });
    }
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
      return (
        "<tr>" +
          '<td class="dispatch-scope"><strong>' + esc(item.refId) + "</strong><br>" + esc(item.submittedAt) + "</td>" +
          "<td>" +
            '<div class="dispatch-route">' + esc(item.origin) + " → " + esc(item.dest) + "</div>" +
            '<div class="dispatch-spec">' + esc(item.cargoType) + " · " + esc(item.commodity) + "</div>" +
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
      var headers = ["询价单号", "提交时间", "起运港", "目的港", "预计交货日", "货性", "品名", "包装", "件数", "实重kg", "体积CBM", "基准计费重kg", "比重", "联系人", "联系方式", "备注"];
      var csvRows = [headers.join(",")];
      list.forEach(function (r) {
        var cols = [
          r.refId, r.submittedAt, r.origin, r.dest, r.readyDate, r.cargoType,
          r.commodity, r.packing, r.pieces, r.gross, r.cbm, r.chargeableWeight,
          r.densityText, r.contactName, r.contactInfo, r.remark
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

  function resetCargoFields() {
    if (destInput) destInput.value = "";
    if (commodityInput) commodityInput.value = "";
    if (pcsInput) pcsInput.value = "";
    if (grossInput) grossInput.value = "";
    if (cbmInput) cbmInput.value = "";
    if (dimsInput) dimsInput.value = "";
    if (remarkInput) remarkInput.value = "";
    computeMetrics();
    if (destInput) destInput.focus();
  }

  async function pushOnlineInquiry(record) {
    if (window.location.protocol === "file:") {
      return { ok: false, mode: "local_file" };
    }

    try {
      var apiRes = await fetch(API_ENDPOINT, {
        method: "POST",
        headers: { "Content-Type": "application/json", "Accept": "application/json" },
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
      /* Network unavailable */
    }

    return { ok: false, mode: "network_fallback" };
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
        "<p>当前处于本地离线 <code>file://</code> 预览环境，未向公网静默发包；正式部署至 <strong>fengruizhi.cc</strong> 后提交将直接推送至工作邮箱。您现在可一键复制标准询价单或唤起本地邮件发送。</p>" +
        '<div class="receipt-actions">' +
          '<button type="button" id="receipt-copy-btn" class="primary-btn">一键复制标准询价单</button>' +
          '<button type="button" id="receipt-next-btn" class="text-action">清空货物明细，询下一票</button>' +
          '<a class="inline-link" href="' + esc(mailtoHref) + '">唤起邮件客户端发送 ↗</a>' +
        "</div>";
    } else if (pushResult.mode === "rate_limited") {
      receiptBox.className = "receipt-banner is-warn";
      receiptBox.innerHTML =
        "<h2>短时间内提交次数过多，已保存在本机留档（单号：" + esc(record.refId) + "）</h2>" +
        "<p>为防止重复推送，系统暂缓本次自动发信。请稍后再试，或直接点击下方按钮复制发微信/邮件发送。</p>" +
        '<div class="receipt-actions">' +
          '<button type="button" id="receipt-copy-btn" class="primary-btn">复制标准询价文本</button>' +
          '<a class="inline-link" href="' + esc(mailtoHref) + '">直接唤起邮件发送 ↗</a>' +
        "</div>";
    } else {
      receiptBox.className = "receipt-banner is-warn";
      receiptBox.innerHTML =
        "<h2>已生成询价单并保存在本机留档（单号：" + esc(record.refId) + "）</h2>" +
        "<p>当前网络未能完成自动直投，请点击下方按钮一键唤起邮件直发或复制发微信，确保不漏单。</p>" +
        '<div class="receipt-actions">' +
          '<a class="primary-btn" href="' + esc(mailtoHref) + '">直接发送邮件至工作邮箱 →</a>' +
          '<button type="button" id="receipt-copy-btn" class="text-action">复制标准询价文本</button>' +
        "</div>";
    }

    var copyBtn = document.getElementById("receipt-copy-btn");
    if (copyBtn) {
      copyBtn.addEventListener("click", function () {
        copyText(plainText, copyBtn, "已复制询价单全文");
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

      if (!metrics.dest || !commodity || !(metrics.gross > 0) || !(metrics.cbm > 0) || !contactName || !contactInfo) {
        showValidationError("请补全必填询价要素", "目的机场三字码、品名、总实重 (kg)、总体积 (CBM)、联系人及微信/电话为核舱报价必填项。");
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
        cargoType: getCheckedValue("cargo_type", "普货"),
        commodity: commodity,
        packing: (packingSelect && packingSelect.value) || "纸箱 (CTN)",
        pieces: (pcsInput && pcsInput.value.trim()) || "",
        gross: metrics.gross,
        cbm: metrics.cbm,
        volWeight: metrics.volWeight,
        chargeableWeight: metrics.chargeableWeight,
        densityText: metrics.densityText,
        maxDims: (dimsInput && dimsInput.value.trim()) || "",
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
