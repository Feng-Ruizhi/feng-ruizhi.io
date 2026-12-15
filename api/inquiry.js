/**
 * Vercel Serverless Function: Online Cargo Inquiry Direct Push & Notification
 * Endpoint: POST /api/inquiry
 *
 * Security & reliability hardening:
 * - Strict application/json Content-Type & tightened Origin / Referer allowlist
 * - Honeypot field (_honey) check
 * - Best-effort per-IP sliding window rate limit
 * - Strict Number.isFinite validation, server-side 1:167 chargeable weight recomputation, and HTML escaping
 * - Per-channel independent try/catch + 6s timeout + upstream business JSON verification (zero false-200 silent drops)
 * - Rich air-cargo booking fields: preferredCarrier, cargoSubtags (battery UN/docs, DG/magnetic), stackable, dimDetails
 */

const RATE_WINDOW_MS = 10 * 60 * 1000;
const RATE_MAX_HITS = 8;
const UPSTREAM_TIMEOUT_MS = 6000;
const rateBuckets = new Map();

function escapeHtml(val) {
  return String(val == null ? "" : val)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function cleanStr(val, maxLen) {
  return String(val == null ? "" : val).trim().slice(0, maxLen || 200);
}

function isAllowedHostname(h) {
  if (!h) return false;
  return (
    h === "fengruizhi.cc" ||
    h === "www.fengruizhi.cc" ||
    h === "localhost" ||
    h === "127.0.0.1" ||
    h === "feng-ruizhi-io.vercel.app" ||
    (h.startsWith("feng-ruizhi-io-") && h.endsWith(".vercel.app"))
  );
}

function isAllowedOrigin(req) {
  const origin = String(req.headers.origin || "").toLowerCase();
  const referer = String(req.headers.referer || "").toLowerCase();
  const candidate = origin || referer;
  if (!candidate) {
    const host = String(req.headers.host || "").toLowerCase().split(":")[0];
    return !host || isAllowedHostname(host);
  }
  try {
    const u = new URL(candidate);
    return isAllowedHostname(u.hostname.toLowerCase());
  } catch (e) {
    return false;
  }
}

function isJsonContentType(req) {
  const ct = String((req.headers && req.headers["content-type"]) || "").toLowerCase();
  return ct.includes("application/json");
}

function isRateLimited(req) {
  const fwd = String(req.headers["x-forwarded-for"] || "");
  const ip = (fwd.split(",")[0] || req.socket?.remoteAddress || "unknown").trim();
  const now = Date.now();
  const bucket = (rateBuckets.get(ip) || []).filter((ts) => now - ts < RATE_WINDOW_MS);
  if (bucket.length >= RATE_MAX_HITS) {
    rateBuckets.set(ip, bucket);
    return true;
  }
  bucket.push(now);
  rateBuckets.set(ip, bucket);
  if (rateBuckets.size > 500) {
    for (const [k, v] of rateBuckets.entries()) {
      if (!v.some((ts) => now - ts < RATE_WINDOW_MS)) rateBuckets.delete(k);
    }
  }
  return false;
}

function createTimeoutSignal(ms) {
  if (typeof AbortSignal !== "undefined" && typeof AbortSignal.timeout === "function") {
    return { signal: AbortSignal.timeout(ms), cleanup: function () {} };
  }
  const ctrl = new AbortController();
  const timer = setTimeout(function () {
    ctrl.abort(new Error("Upstream request timed out"));
  }, ms);
  if (timer && typeof timer.unref === "function") timer.unref();
  return {
    signal: ctrl.signal,
    cleanup: function () { clearTimeout(timer); }
  };
}

async function fetchWithTimeout(url, options, timeoutMs) {
  const t = createTimeoutSignal(timeoutMs || UPSTREAM_TIMEOUT_MS);
  try {
    return await fetch(url, Object.assign({}, options, { signal: t.signal }));
  } finally {
    t.cleanup();
  }
}

function computeAuthoritativeMetrics(grossRaw, cbmRaw) {
  const gross = Math.round(grossRaw * 100) / 100;
  const cbm = Math.round(cbmRaw * 1000) / 1000;
  const volWeight = Math.round(cbm * 167 * 10) / 10;
  const chargeableWeight = Math.ceil(Math.max(gross, volWeight));
  const ratio = Math.round(gross / cbm);
  let cargoClass = "高泡货（建议核分泡）";
  if (ratio >= 250) cargoClass = "重货";
  else if (ratio >= 167) cargoClass = "平重货";
  else if (ratio >= 100) cargoClass = "常规泡货";
  return {
    gross: gross,
    cbm: cbm,
    volWeight: volWeight,
    chargeableWeight: chargeableWeight,
    densityText: `1:${ratio} kg/CBM (${cargoClass})`
  };
}

function isWebhookDelivered(whJson) {
  if (!whJson || typeof whJson !== "object") return false;
  if ("errcode" in whJson || "code" in whJson || "StatusCode" in whJson) {
    return whJson.errcode === 0 || whJson.code === 0 || whJson.StatusCode === 0;
  }
  return whJson.ok === true || whJson.success === true;
}

module.exports = async function handler(req, res) {
  if (req.method !== "POST") {
    res.status(405).json({ ok: false, error: "Method Not Allowed" });
    return;
  }

  if (!isAllowedOrigin(req)) {
    res.status(403).json({ ok: false, error: "Forbidden origin" });
    return;
  }

  if (!isJsonContentType(req)) {
    res.status(415).json({ ok: false, error: "Unsupported Content-Type, application/json required" });
    return;
  }

  if (isRateLimited(req)) {
    res.status(429).json({ ok: false, error: "Too many inquiry requests, please try again later" });
    return;
  }

  try {
    let body;
    if (typeof req.body === "string") {
      try {
        body = JSON.parse(req.body);
      } catch (parseErr) {
        res.status(400).json({ ok: false, error: "Invalid JSON payload" });
        return;
      }
    } else {
      body = req.body || {};
    }

    const honey = cleanStr(body._honey || (body.formPayload && body.formPayload._honey), 80);
    if (honey) {
      res.status(200).json({ ok: true, channel: "accepted" });
      return;
    }

    const rawRec = body.record || {};
    const grossNum = Number(rawRec.gross);
    const cbmNum = Number(rawRec.cbm);

    const origin = cleanStr(rawRec.origin, 24).toUpperCase();
    const dest = cleanStr(rawRec.dest, 24).toUpperCase();
    const commodity = cleanStr(rawRec.commodity, 100);
    const contactName = cleanStr(rawRec.contactName, 80);
    const contactInfo = cleanStr(rawRec.contactInfo, 80);
    const contactEmail = cleanStr(rawRec.contactEmail, 100);

    if (!origin || !dest || !commodity || !contactName || !contactInfo) {
      res.status(400).json({ ok: false, error: "Missing required inquiry fields" });
      return;
    }
    if (
      !Number.isFinite(grossNum) ||
      !Number.isFinite(cbmNum) ||
      grossNum <= 0 ||
      cbmNum <= 0 ||
      grossNum > 1000000 ||
      cbmNum > 10000
    ) {
      res.status(400).json({ ok: false, error: "Invalid gross weight or volume" });
      return;
    }
    if (contactEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contactEmail)) {
      res.status(400).json({ ok: false, error: "Invalid contact email format" });
      return;
    }

    const authoritative = computeAuthoritativeMetrics(grossNum, cbmNum);
    const record = {
      refId: cleanStr(rawRec.refId, 40),
      submittedAt: cleanStr(rawRec.submittedAt, 40),
      origin: origin,
      dest: dest,
      readyDate: cleanStr(rawRec.readyDate, 20),
      preferredCarrier: cleanStr(rawRec.preferredCarrier, 60),
      cargoType: cleanStr(rawRec.cargoType, 80) || "普货",
      cargoSubtags: cleanStr(rawRec.cargoSubtags, 200),
      commodity: commodity,
      packing: cleanStr(rawRec.packing, 40) || "纸箱 (CTN)",
      stackable: cleanStr(rawRec.stackable, 40),
      pieces: cleanStr(rawRec.pieces, 20),
      gross: authoritative.gross,
      cbm: authoritative.cbm,
      volWeight: authoritative.volWeight,
      chargeableWeight: authoritative.chargeableWeight,
      densityText: authoritative.densityText,
      maxDims: cleanStr(rawRec.maxDims, 120),
      dimDetails: cleanStr(rawRec.dimDetails, 400),
      servicePref: cleanStr(rawRec.servicePref, 60),
      contactName: contactName,
      contactInfo: contactInfo,
      contactEmail: contactEmail,
      remark: cleanStr(rawRec.remark, 600)
    };

    const cargoFullLabel = [record.cargoType, record.cargoSubtags].filter(Boolean).join(" · ");
    const packingFullLabel = [record.packing, record.stackable].filter(Boolean).join(" · ");

    const safePayload = {
      _subject: `【网站实单询价】${record.origin}→${record.dest}${record.preferredCarrier ? " | " + record.preferredCarrier : ""} | ${record.chargeableWeight}kg | ${record.cargoType} (${record.refId})`,
      _template: "table",
      _captcha: "false",
      询价单号: record.refId,
      提交时间: record.submittedAt,
      航段: `${record.origin} → ${record.dest}`,
      意向航司: record.preferredCarrier || "不限航司",
      预计交货日期: record.readyDate || "未填",
      货物性质与细项: cargoFullLabel,
      品名: record.commodity,
      包装与叠放属性: packingFullLabel,
      件数: record.pieces || "未填",
      总实重_kg: record.gross,
      总体积_CBM: record.cbm,
      折算体积重_kg: record.volWeight,
      基准计费重_kg: record.chargeableWeight,
      比重与货型: record.densityText,
      最大单件尺寸: record.maxDims || "常规尺寸",
      多行箱规明细: record.dimDetails || "未填明细",
      时效偏好: record.servicePref,
      联系人: record.contactName,
      微信或电话: record.contactInfo,
      回执邮箱: record.contactEmail || "未填",
      补充说明: record.remark || "无"
    };
    if (record.contactEmail) {
      safePayload._replyto = record.contactEmail;
    }

    const toEmail = process.env.INQUIRY_TO_EMAIL || "bill.feng@lucky-way.com";
    const deliveredChannels = [];
    const diagnostics = [];

    /* Channel A: Optional Enterprise WeChat / Feishu / Custom Webhook */
    if (process.env.INQUIRY_WEBHOOK_URL) {
      try {
        const summaryLines = [
          "【深圳大运 · 网站新实单询价】" + (record.refId || ""),
          "航段：" + record.origin + " → " + record.dest + (record.preferredCarrier ? "｜意向：" + record.preferredCarrier : "") + "（交货：" + (record.readyDate || "待定") + "）",
          "货物：" + record.commodity + " | " + cargoFullLabel + " | " + packingFullLabel,
          "件重尺：" + (record.pieces ? record.pieces + " pcs / " : "") + record.gross + " kg / " + record.cbm + " CBM" + (record.maxDims ? "（最大单件 " + record.maxDims + "）" : ""),
          record.dimDetails ? "箱规明细：" + record.dimDetails : "",
          "计费重：" + record.chargeableWeight + " kg (" + record.densityText + ")",
          "联系人：" + record.contactName + " (" + record.contactInfo + ")",
          record.remark ? "备注：" + record.remark : ""
        ].filter(Boolean).join("\n");

        const whRes = await fetchWithTimeout(process.env.INQUIRY_WEBHOOK_URL, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            msgtype: "text",
            msg_type: "text",
            text: { content: summaryLines },
            content: { text: summaryLines },
            record: record
          })
        }, UPSTREAM_TIMEOUT_MS);

        let whJson = null;
        try {
          whJson = await whRes.json();
        } catch (jsonErr) {
          whJson = null;
        }

        if (whRes.ok && isWebhookDelivered(whJson)) {
          deliveredChannels.push("webhook");
        } else {
          const codeHint = whJson && (whJson.errcode ?? whJson.code ?? whJson.StatusCode);
          diagnostics.push(`webhook:rejected_http_${whRes.status}${codeHint != null ? "_code_" + codeHint : ""}`);
        }
      } catch (whErr) {
        diagnostics.push("webhook:network_or_timeout");
      }
    }

    /* Channel B: Optional Resend API Direct Email */
    if (process.env.RESEND_API_KEY) {
      if (!process.env.RESEND_FROM_EMAIL) {
        diagnostics.push("resend:missing_verified_RESEND_FROM_EMAIL");
      } else {
        try {
          const htmlRows = Object.entries(safePayload)
            .filter(([k]) => !k.startsWith("_"))
            .map(([k, v]) => `<tr><td style="padding:8px 12px;border:1px solid #d0d7de;font-weight:600;background:#f6f8fa;">${escapeHtml(k)}</td><td style="padding:8px 12px;border:1px solid #d0d7de;">${escapeHtml(v)}</td></tr>`)
            .join("");

          const resendRes = await fetchWithTimeout("https://api.resend.com/emails", {
            method: "POST",
            headers: {
              "Authorization": `Bearer ${process.env.RESEND_API_KEY}`,
              "Content-Type": "application/json"
            },
            body: JSON.stringify({
              from: process.env.RESEND_FROM_EMAIL,
              to: [toEmail],
              reply_to: record.contactEmail || undefined,
              subject: safePayload._subject,
              html: `<div style="font-family:sans-serif;color:#0b1727;"><h2>深圳大运 · 网站实单询价</h2><table style="border-collapse:collapse;width:100%;max-width:640px;">${htmlRows}</table></div>`
            })
          }, UPSTREAM_TIMEOUT_MS);

          let resendJson = null;
          try {
            resendJson = await resendRes.json();
          } catch (jsonErr) {
            resendJson = null;
          }

          if (resendRes.ok && resendJson && typeof resendJson.id === "string" && resendJson.id.trim().length > 0) {
            deliveredChannels.push("resend");
          } else {
            diagnostics.push(`resend:rejected_http_${resendRes.status}`);
          }
        } catch (resendErr) {
          diagnostics.push("resend:network_or_timeout");
        }
      }
    }

    /* Channel C: Zero-config FormSubmit AJAX forward (fallback when A & B did not confirm delivery) */
    if (deliveredChannels.length === 0) {
      try {
        const fsRes = await fetchWithTimeout(`https://formsubmit.co/ajax/${encodeURIComponent(toEmail)}`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "Accept": "application/json",
            "Origin": "https://fengruizhi.cc",
            "Referer": "https://fengruizhi.cc/inquiry.html"
          },
          body: JSON.stringify(safePayload)
        }, UPSTREAM_TIMEOUT_MS);

        let fsJson = null;
        try {
          fsJson = await fsRes.json();
        } catch (jsonErr) {
          fsJson = null;
        }

        if (fsRes.ok && fsJson && (fsJson.success === true || fsJson.success === "true")) {
          deliveredChannels.push("formsubmit_email");
        } else {
          diagnostics.push(`formsubmit:unconfirmed_http_${fsRes.status}`);
        }
      } catch (fsErr) {
        diagnostics.push("formsubmit:network_or_timeout");
      }
    }

    if (deliveredChannels.length > 0) {
      res.status(200).json({
        ok: true,
        channel: deliveredChannels.join("+"),
        refId: record.refId,
        chargeableWeight: record.chargeableWeight,
        volWeight: record.volWeight
      });
      return;
    }

    res.status(502).json({
      ok: false,
      error: "Upstream delivery not confirmed",
      diagnostics: diagnostics
    });
  } catch (err) {
    res.status(500).json({ ok: false, error: "Internal Server Error" });
  }
};

module.exports._resetRateBucketsForTest = function () {
  rateBuckets.clear();
};
