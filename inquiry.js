(function () {
  "use strict";

  var STORAGE_KEY = "lwl_inquiry_archive_v1";
  var DIRECT_AJAX_ENDPOINT = "https://formsubmit.co/ajax/bill.feng@lucky-way.com";
  var API_ENDPOINT = "/api/inquiry";

  var form = document.getElementById("inquiry-form");
  var submitBtn = document.getElementById("inq-submit-btn");
  var receiptBox = document.getElementById("inquiry-receipt");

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

  function setCheckedValue(name, val) {
    var radios = document.querySelectorAll('input[name="' + name + '"]');
    radios.forEach(function (r) {
      if (r.value.toUpperCase() === val.toUpperCase()) {
        r.checked = true;
      }
    });
  }

  /* Pre-fill from URL parameters (?origin=SZX&dest=FRA&ref=...) */
  (function applyUrlPrefill() {
    var params = new URLSearchParams(window.location.search);
    var origin = params.get("origin");
    var dest = params.get("dest");
    var ref = params.get("ref");
    if (origin) setCheckedValue("origin_port", origin);
    if (dest && destInput) destInput.value = dest.toUpperCase();
    if (ref && remarkInput && !remarkInput.value) {
      remarkInput.value = "关联市场公告方向：" + ref;
    }
    if (readyDateInput && !readyDateInput.value) {
      var tomorrow = new Date(Date.now() + 86400000);
      var yyyy = tomorrow.getFullYear();
      var mm = String(tomorrow.getMonth() + 1).padStart(2, "0");
      var dd = String(tomorrow.getDate()).padStart(2, "0");
      readyDateInput.value = yyyy + "-" + mm + "-" + dd;
    }
  })();

  function parseMaxHeightCm(dimStr) {
    if (!dimStr) return 0;
    var nums = String(dimStr).match(/\d+(?:\.\d+)?/g);
    if (!nums || nums.length < 3) return 0;
    return parseFloat(nums[2]) || 0;
  }

  function computeMetrics() {
    var origin = getCheckedValue("origin_port", "SZX");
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

    var heightCm = parseMaxHeightCm(dimsInput && dimsInput.value);
    if (doorAlert) {
      doorAlert.hidden = !(heightCm > 160);
    }

    if (sumRoute) sumRoute.textContent = origin + " → " + (dest || "待填目的港");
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
      try { localStorage.removeItem(STORAGE_KEY); } catch (e) {}
      renderArchive();
    });
  }

  async function pushOnlineInquiry(record) {
    if (window.location.protocol === "file:") {
      return { ok: false, mode: "local_file" };
    }

    var payload = {
      _subject: "【网站实单询价】" + record.origin + "→" + record.dest + " | " + record.chargeableWeight + "kg | " + record.cargoType + " (" + record.refId + ")",
      _template: "table",
      _captcha: "false",
      询价单号: record.refId,
      提交时间: record.submittedAt,
      航段: record.origin + " → " + record.dest,
      预计交货日期: record.readyDate || "未填",
      货物性质: record.cargoType,
      品名: record.commodity,
      包装方式: record.packing,
      件数: record.pieces || "未填",
      总实重_kg: record.gross,
      总体积_CBM: record.cbm,
      折算体积重_kg: record.volWeight,
      基准计费重_kg: record.chargeableWeight,
      比重与货型: record.densityText,
      最大单件尺寸_cm: record.maxDims || "常规尺寸",
      时效偏好: record.servicePref,
      联系人: record.contactName,
      微信或电话: record.contactInfo,
      回执邮箱: record.contactEmail || "未填",
      补充说明: record.remark || "无"
    };
    if (record.contactEmail) {
      payload._replyto = record.contactEmail;
    }

    /* 1. Prefer Vercel serverless endpoint /api/inquiry when deployed */
    try {
      var apiRes = await fetch(API_ENDPOINT, {
        method: "POST",
        headers: { "Content-Type": "application/json", "Accept": "application/json" },
        body: JSON.stringify({ record: record, formPayload: payload })
      });
      if (apiRes.ok) {
        var apiJson = await apiRes.json();
        if (apiJson && apiJson.ok) {
          return { ok: true, mode: apiJson.channel || "vercel_api" };
        }
      }
    } catch (err) {
      /* Fall through to direct browser AJAX push */
    }

    /* 2. Direct browser AJAX fallback to FormSubmit */
    try {
      var directRes = await fetch(DIRECT_AJAX_ENDPOINT, {
        method: "POST",
        headers: { "Content-Type": "application/json", "Accept": "application/json" },
        body: JSON.stringify(payload)
      });
      if (directRes.ok) {
        return { ok: true, mode: "direct_email_push" };
      }
    } catch (err2) {}

    return { ok: false, mode: "network_fallback" };
  }

  function showReceipt(record, pushResult) {
    if (!receiptBox) return;
    var plainText = formatPlainSummary(record);
    var mailtoHref =
      "mailto:bill.feng@lucky-way.com?subject=" +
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
          '<a class="inline-link" href="' + esc(mailtoHref) + '">备用：用本地邮件客户端再发一份 ↗</a>' +
        "</div>";
    } else if (pushResult.mode === "local_file") {
      receiptBox.className = "receipt-banner is-warn";
      receiptBox.innerHTML =
        "<h2>已在本地预览生成询价留档（单号：" + esc(record.refId) + "）</h2>" +
        "<p>当前处于本地离线 <code>file://</code> 预览环境，未向公网静默发包；正式部署至 <strong>fengruizhi.cc</strong> 后提交将直接推送至工作邮箱。您现在可一键复制标准询价单或唤起本地邮件发送。</p>" +
        '<div class="receipt-actions">' +
          '<button type="button" id="receipt-copy-btn" class="primary-btn">一键复制标准询价单</button>' +
          '<a class="inline-link" href="' + esc(mailtoHref) + '">唤起邮件客户端发送至 bill.feng@lucky-way.com ↗</a>' +
        "</div>";
    } else {
      receiptBox.className = "receipt-banner is-warn";
      receiptBox.innerHTML =
        "<h2>已生成询价单并保存在本机留档（单号：" + esc(record.refId) + "）</h2>" +
        "<p>当前网络未能完成自动直投（或首次上线尚未点击邮箱激活确认信），请点击下方按钮一键唤起邮件直发或复制发微信，确保不漏单。</p>" +
        '<div class="receipt-actions">' +
          '<a class="primary-btn" href="' + esc(mailtoHref) + '">直接发送邮件至 bill.feng@lucky-way.com →</a>' +
          '<button type="button" id="receipt-copy-btn" class="text-action">复制标准询价文本</button>' +
        "</div>";
    }

    var copyBtn = document.getElementById("receipt-copy-btn");
    if (copyBtn) {
      copyBtn.addEventListener("click", function () {
        copyText(plainText, copyBtn, "已复制询价单全文");
      });
    }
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

      if (!metrics.dest || !commodity || !(metrics.gross > 0) || !(metrics.cbm > 0) || !contactName || !contactInfo) {
        if (receiptBox) {
          receiptBox.hidden = false;
          receiptBox.className = "receipt-banner is-warn";
          receiptBox.innerHTML =
            "<h2>请补全必填询价要素</h2>" +
            "<p>目的机场三字码、品名、总实重 (kg)、总体积 (CBM)、联系人及微信/电话为核舱报价必填项。</p>";
          receiptBox.scrollIntoView({ behavior: "smooth", block: "nearest" });
        }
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
        contactEmail: (emailInput && emailInput.value.trim()) || "",
        remark: (remarkInput && remarkInput.value.trim()) || ""
      };

      if (submitBtn) {
        submitBtn.disabled = true;
        submitBtn.textContent = "正在推送询价单...";
      }

      saveToArchive(record);
      var pushRes = await pushOnlineInquiry(record);

      if (submitBtn) {
        submitBtn.disabled = false;
        submitBtn.textContent = "提交在线询价单 →";
      }

      showReceipt(record, pushRes);
    });
  }

  renderArchive();
})();
