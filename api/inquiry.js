/**
 * Vercel Serverless Function: Online Cargo Inquiry Direct Push & Notification
 * Endpoint: POST /api/inquiry
 *
 * Security hardening:
 * - Origin / Referer allowlist check
 * - Honeypot field (_honey) check
 * - Best-effort per-IP sliding window rate limit
 * - Strict field length capping, email validation, and HTML entity escaping
 */

const RATE_WINDOW_MS = 10 * 60 * 1000;
const RATE_MAX_HITS = 8;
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

function isAllowedOrigin(req) {
  const origin = String(req.headers.origin || "").toLowerCase();
  const referer = String(req.headers.referer || "").toLowerCase();
  const host = String(req.headers.host || "").toLowerCase();
  const candidate = origin || referer;
  if (!candidate) return true; // allow same-origin clients that omit headers
  try {
    const u = new URL(candidate);
    const h = u.hostname.toLowerCase();
    return (
      h === "fengruizhi.cc" ||
      h === "www.fengruizhi.cc" ||
      h.endsWith(".vercel.app") ||
      h === "localhost" ||
      h === "127.0.0.1" ||
      (host && h === host.split(":")[0])
    );
  } catch (e) {
    return false;
  }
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

module.exports = async function handler(req, res) {
  if (req.method !== "POST") {
    res.status(405).json({ ok: false, error: "Method Not Allowed" });
    return;
  }

  if (!isAllowedOrigin(req)) {
    res.status(403).json({ ok: false, error: "Forbidden origin" });
    return;
  }

  if (isRateLimited(req)) {
    res.status(429).json({ ok: false, error: "Too many inquiry requests, please try again later" });
    return;
  }

  try {
    const body = typeof req.body === "string" ? JSON.parse(req.body) : (req.body || {});
    const honey = cleanStr(body._honey || (body.formPayload && body.formPayload._honey), 80);
    if (honey) {
      res.status(200).json({ ok: true, channel: "accepted" });
      return;
    }

    const rawRec = body.record || {};
    const record = {
      refId: cleanStr(rawRec.refId, 40),
      submittedAt: cleanStr(rawRec.submittedAt, 40),
      origin: cleanStr(rawRec.origin, 24).toUpperCase(),
      dest: cleanStr(rawRec.dest, 24).toUpperCase(),
      readyDate: cleanStr(rawRec.readyDate, 20),
      cargoType: cleanStr(rawRec.cargoType, 40),
      commodity: cleanStr(rawRec.commodity, 100),
      packing: cleanStr(rawRec.packing, 40),
      pieces: cleanStr(rawRec.pieces, 20),
      gross: Number(rawRec.gross) || 0,
      cbm: Number(rawRec.cbm) || 0,
      volWeight: Number(rawRec.volWeight) || 0,
      chargeableWeight: Number(rawRec.chargeableWeight) || 0,
      densityText: cleanStr(rawRec.densityText, 60),
      maxDims: cleanStr(rawRec.maxDims, 60),
      servicePref: cleanStr(rawRec.servicePref, 60),
      contactName: cleanStr(rawRec.contactName, 80),
      contactInfo: cleanStr(rawRec.contactInfo, 80),
      contactEmail: cleanStr(rawRec.contactEmail, 100),
      remark: cleanStr(rawRec.remark, 600)
    };

    if (!record.origin || !record.dest || !record.commodity || !record.contactName || !record.contactInfo) {
      res.status(400).json({ ok: false, error: "Missing required inquiry fields" });
      return;
    }
    if (!(record.gross > 0) || !(record.cbm > 0)) {
      res.status(400).json({ ok: false, error: "Invalid gross weight or volume" });
      return;
    }
    if (record.contactEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(record.contactEmail)) {
      res.status(400).json({ ok: false, error: "Invalid contact email format" });
      return;
    }

    const safePayload = {
      _subject: `【网站实单询价】${record.origin}→${record.dest} | ${record.chargeableWeight}kg | ${record.cargoType} (${record.refId})`,
      _template: "table",
      _captcha: "false",
      询价单号: record.refId,
      提交时间: record.submittedAt,
      航段: `${record.origin} → ${record.dest}`,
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
      safePayload._replyto = record.contactEmail;
    }

    const toEmail = process.env.INQUIRY_TO_EMAIL || "bill.feng@lucky-way.com";
    let deliveredChannel = "";

    /* Channel A: Optional Enterprise WeChat / Feishu / Custom Webhook */
    if (process.env.INQUIRY_WEBHOOK_URL) {
      const summaryLines = [
        "【深圳大运 · 网站新实单询价】" + (record.refId || ""),
        "航段：" + record.origin + " → " + record.dest + "（交货：" + (record.readyDate || "待定") + "）",
        "货物：" + record.commodity + " | " + record.cargoType + " | " + record.packing,
        "件重尺：" + (record.pieces ? record.pieces + " pcs / " : "") + record.gross + " kg / " + record.cbm + " CBM",
        "计费重：" + record.chargeableWeight + " kg (" + record.densityText + ")",
        "联系人：" + record.contactName + " (" + record.contactInfo + ")",
        record.remark ? "备注：" + record.remark : ""
      ].filter(Boolean).join("\n");

      const whRes = await fetch(process.env.INQUIRY_WEBHOOK_URL, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          msgtype: "text",
          msg_type: "text",
          text: { content: summaryLines },
          content: { text: summaryLines },
          record: record
        })
      });
      if (whRes.ok) deliveredChannel = "webhook";
    }

    /* Channel B: Optional Resend API Direct Email */
    if (process.env.RESEND_API_KEY) {
      const htmlRows = Object.entries(safePayload)
        .filter(([k]) => !k.startsWith("_"))
        .map(([k, v]) => `<tr><td style="padding:8px 12px;border:1px solid #d0d7de;font-weight:600;background:#f6f8fa;">${escapeHtml(k)}</td><td style="padding:8px 12px;border:1px solid #d0d7de;">${escapeHtml(v)}</td></tr>`)
        .join("");

      const resendRes = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          "Authorization": `Bearer ${process.env.RESEND_API_KEY}`,
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          from: process.env.RESEND_FROM_EMAIL || "Inquiry <onboarding@resend.dev>",
          to: [toEmail],
          reply_to: record.contactEmail || undefined,
          subject: safePayload._subject,
          html: `<div style="font-family:sans-serif;color:#0b1727;"><h2>深圳大运 · 网站实单询价</h2><table style="border-collapse:collapse;width:100%;max-width:640px;">${htmlRows}</table></div>`
        })
      });
      if (resendRes.ok) deliveredChannel = deliveredChannel ? deliveredChannel + "+resend" : "resend";
    }

    /* Channel C: Zero-config FormSubmit AJAX forward */
    if (!deliveredChannel) {
      const fsRes = await fetch(`https://formsubmit.co/ajax/${encodeURIComponent(toEmail)}`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Accept": "application/json",
          "Origin": "https://fengruizhi.cc",
          "Referer": "https://fengruizhi.cc/inquiry.html"
        },
        body: JSON.stringify(safePayload)
      });
      if (fsRes.ok) {
        deliveredChannel = "formsubmit_email";
      }
    }

    if (deliveredChannel) {
      res.status(200).json({ ok: true, channel: deliveredChannel, refId: record.refId });
      return;
    }

    res.status(502).json({ ok: false, error: "Upstream delivery not confirmed" });
  } catch (err) {
    res.status(500).json({ ok: false, error: "Internal Server Error" });
  }
};
