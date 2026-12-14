/**
 * Vercel Serverless Function: Online Cargo Inquiry Direct Push & Notification
 * Endpoint: POST /api/inquiry
 *
 * Supported zero-config & optional channels (via Vercel Project Environment Variables):
 * 1. INQUIRY_WEBHOOK_URL (Optional): Enterprise WeChat / Feishu / Bark / Custom Sheet webhook
 * 2. RESEND_API_KEY (Optional): Transactional email straight to INQUIRY_TO_EMAIL (default: bill.feng@lucky-way.com)
 * 3. Default zero-config push: Forwards structured table payload to FormSubmit AJAX endpoint for bill.feng@lucky-way.com
 */
module.exports = async function handler(req, res) {
  if (req.method !== "POST") {
    res.status(405).json({ ok: false, error: "Method Not Allowed" });
    return;
  }

  try {
    const body = typeof req.body === "string" ? JSON.parse(req.body) : (req.body || {});
    const record = body.record || {};
    const formPayload = body.formPayload || {};

    if (!record.dest || !record.commodity || !record.contactName || !record.contactInfo) {
      res.status(400).json({ ok: false, error: "Missing required inquiry fields" });
      return;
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
      const htmlRows = Object.entries(formPayload)
        .filter(([k]) => !k.startsWith("_"))
        .map(([k, v]) => `<tr><td style="padding:8px 12px;border:1px solid #d0d7de;font-weight:600;background:#f6f8fa;">${String(k)}</td><td style="padding:8px 12px;border:1px solid #d0d7de;">${String(v)}</td></tr>`)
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
          subject: formPayload._subject || `【网站实单询价】${record.origin}→${record.dest}`,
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
        body: JSON.stringify(formPayload)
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
