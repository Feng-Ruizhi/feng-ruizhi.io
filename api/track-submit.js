// Vercel Serverless Endpoint: POST /api/track-submit
// 职责：1) 支持 action='send_otp' 独立发送 6 位邮箱验证码并将潜客邮箱记入 Supabase track_subscribers 总表；
//       2) 校验 5 家支持航司 (172/176/235/297/936) 与第 11 位 Mod 7 校验码；
//       3) 核验 6 位验证码（验证通过即写入 verified=true 沉淀为正式订阅邮箱），硬卡单邮箱自然日 10 票上限。

const crypto = require('crypto');
const TrackCore = require('../track.js');

const ALLOWED_ORIGIN_RE =
  /^https:\/\/(?:(?:www\.)?fengruizhi\.cc|feng-ruizhi-io(?:-[a-z0-9-]+)?\.vercel\.app)$|^http:\/\/(?:localhost|127\.0\.0\.1)(?::\d+)?$/i;

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const DAILY_LIMIT = TrackCore.DAILY_LIMIT_PER_EMAIL || 10;

const IP_WINDOW_MS = 10 * 60 * 1000;
const IP_MAX_REQ = 30;
const IP_MAP = new Map();

function hashOtp(email, otp, secret) {
  return crypto.createHmac('sha256', secret || 'frz-track-otp').update(email + ':' + otp).digest('hex');
}

function checkIpLimit(ip) {
  const now = Date.now();
  let rec = IP_MAP.get(ip);
  if (!rec || now - rec.start > IP_WINDOW_MS) {
    rec = { start: now, count: 0 };
  }
  rec.count += 1;
  IP_MAP.set(ip, rec);
  return rec.count <= IP_MAX_REQ;
}

async function supabaseFetch(path, options) {
  const baseUrl = (process.env.SUPABASE_URL || '').trim().replace(/\/+$/, '').replace(/\/rest\/v1$/i, '');
  const key = (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
  if (!baseUrl || !key) {
    throw new Error('服务端尚未配置 SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY');
  }
  const resp = await fetch(baseUrl + '/rest/v1/' + path, {
    ...options,
    headers: {
      apikey: key,
      Authorization: 'Bearer ' + key,
      'Content-Type': 'application/json',
      Prefer: 'return=representation',
      ...(options && options.headers ? options.headers : {})
    }
  });
  const text = await resp.text();
  if (!resp.ok) {
    throw new Error('Supabase HTTP ' + resp.status + ': ' + text.slice(0, 200));
  }
  return text ? JSON.parse(text) : [];
}

async function sendOtpEmailViaResend(toEmail, code) {
  const resendKey = (process.env.RESEND_API_KEY || '').trim();
  const fromAddr = process.env.RESEND_FROM_EMAIL || '空运起飞通知 <notify@track.fengruizhi.cc>';
  if (!resendKey) {
    throw new Error('服务端尚未配置 RESEND_API_KEY');
  }
  const resp = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: 'Bearer ' + resendKey,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      from: fromAddr,
      to: [toEmail],
      subject: '[验证码 ' + code + '] 空运主单起飞通知邮箱确认',
      html:
        '<div style="font-family:-apple-system,BlinkMacSystemFont,sans-serif;color:#0F1C2E;line-height:1.6;">' +
        '<p>您好，您的空运主单起飞通知订阅 6 位验证码如下（15 分钟内有效）：</p>' +
        '<p style="font-size:24px;font-weight:800;letter-spacing:3px;color:#0052CC;">' + code + '</p>' +
        '<p style="font-size:13px;color:#46586B;">若非您本人操作，请直接忽略本邮件。</p>' +
        '</div>'
    })
  });
  if (!resp.ok) {
    throw new Error('发信通道返回 HTTP ' + resp.status);
  }
}

async function upsertSubscriberSafe(rowObj, isPatch, emailForPatch) {
  try {
    if (isPatch) {
      return await supabaseFetch('track_subscribers?email=eq.' + encodeURIComponent(emailForPatch), {
        method: 'PATCH',
        body: JSON.stringify(rowObj)
      });
    }
    return await supabaseFetch('track_subscribers?on_conflict=email', {
      method: 'POST',
      headers: { Prefer: 'resolution=merge-duplicates,return=representation' },
      body: JSON.stringify([rowObj])
    });
  } catch (err) {
    // 兼容云端表尚未执行 ADD COLUMN company_note 时的平滑降级，绝不报错中断
    if (rowObj && Object.prototype.hasOwnProperty.call(rowObj, 'company_note') && /company_note/i.test(String(err.message))) {
      const copy = { ...rowObj };
      delete copy.company_note;
      if (isPatch) {
        return await supabaseFetch('track_subscribers?email=eq.' + encodeURIComponent(emailForPatch), {
          method: 'PATCH',
          body: JSON.stringify(copy)
        });
      }
      return await supabaseFetch('track_subscribers?on_conflict=email', {
        method: 'POST',
        headers: { Prefer: 'resolution=merge-duplicates,return=representation' },
        body: JSON.stringify([copy])
      });
    }
    throw err;
  }
}

module.exports = async function handler(req, res) {
  const origin = req.headers && req.headers.origin;
  if (origin && ALLOWED_ORIGIN_RE.test(origin)) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
  }
  if (req.method === 'OPTIONS') {
    res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
    return res.status(204).end();
  }
  if (req.method !== 'POST') {
    return res.status(405).json({ ok: false, error: 'Method Not Allowed' });
  }

  const ip = ((req.headers && req.headers['x-forwarded-for']) || '').split(',')[0].trim() || 'unknown';
  if (!checkIpLimit(ip)) {
    return res.status(429).json({ ok: false, error: '请求过于频繁，请 10 分钟后再试。' });
  }

  try {
    const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {});
    if (body._hp) {
      return res.status(200).json({ ok: true, ignored: true });
    }

    const action = String(body.action || 'submit').trim();
    const email = String(body.email || '').trim().toLowerCase();
    const companyNote = String(body.companyNote || '').trim().slice(0, 60);
    if (!EMAIL_RE.test(email) || email.length > 120) {
      return res.status(400).json({ ok: false, error: '请输入有效的邮箱地址。' });
    }

    const dayKey = TrackCore.getTodayUtc8Key();
    const otpSecret = process.env.OTP_HMAC_SECRET || process.env.SUPABASE_SERVICE_ROLE_KEY || 'frz-secret';
    const subRows = await supabaseFetch('track_subscribers?email=eq.' + encodeURIComponent(email) + '&select=*');
    const sub = subRows[0] || null;

    // 动作 1：点击「获取验证码」按钮
    if (action === 'send_otp') {
      if (sub && sub.verified && !body.forceOtp) {
        const todayRows = await supabaseFetch(
          'track_jobs?email=eq.' + encodeURIComponent(email) + '&day_utc8=eq.' + encodeURIComponent(dayKey) + '&select=mawb'
        );
        return res.status(200).json({
          ok: true,
          alreadyVerified: true,
          remainAfter: Math.max(0, DAILY_LIMIT - todayRows.length)
        });
      }

      const otpCode = String(crypto.randomInt(100000, 999999));
      const expiresAt = new Date(Date.now() + 15 * 60 * 1000).toISOString();
      const subPayload = {
        email,
        verified: Boolean(sub && sub.verified),
        otp_hash: hashOtp(email, otpCode, otpSecret),
        otp_expires_at: expiresAt
      };
      if (companyNote) subPayload.company_note = companyNote;
      await upsertSubscriberSafe(subPayload, false);
      await sendOtpEmailViaResend(email, otpCode);
      return res.status(200).json({ ok: true, otpSent: true });
    }

    // 动作 2：提交主单（含首次验证码核验）
    const batch = TrackCore.parseBatchAwbInput(String(body.mawbText || ''));
    if (batch.tokens.length === 0 || batch.invalidItems.length > 0) {
      return res.status(400).json({ ok: false, error: '请确认所有主单均为支持前缀（172/176/235/297/936）且通过 Mod 7 校验。' });
    }

    const otpInput = String(body.otpCode || '').trim();
    if (!sub || !sub.verified) {
      if (!otpInput) {
        return res.status(400).json({ ok: false, requireOtp: true, error: '首次使用该邮箱，请先点击「获取验证码」并输入邮件收到的 6 位验证码。' });
      }
      if (!sub || !sub.otp_hash || new Date(sub.otp_expires_at).getTime() < Date.now()) {
        return res.status(400).json({ ok: false, error: '验证码已过期或未发送，请重新点击「获取验证码」。' });
      }
      const expectedBuf = Buffer.from(sub.otp_hash, 'utf8');
      const actualBuf = Buffer.from(hashOtp(email, otpInput, otpSecret), 'utf8');
      if (expectedBuf.length !== actualBuf.length || !crypto.timingSafeEqual(expectedBuf, actualBuf)) {
        return res.status(400).json({ ok: false, error: '6 位验证码不正确，请核对邮件内容。' });
      }

      const patchObj = {
        verified: true,
        otp_hash: null,
        verified_at: new Date().toISOString()
      };
      if (companyNote) patchObj.company_note = companyNote;
      await upsertSubscriberSafe(patchObj, true, email);
    } else if (companyNote && companyNote !== (sub.company_note || '')) {
      await upsertSubscriberSafe({ company_note: companyNote }, true, email);
    }

    // 核查单邮箱东八区当日已提交票数（硬上限 10 票）
    const todayRows = await supabaseFetch(
      'track_jobs?email=eq.' + encodeURIComponent(email) +
      '&day_utc8=eq.' + encodeURIComponent(dayKey) +
      '&select=mawb'
    );
    const existingSet = new Set(todayRows.map((r) => r.mawb));
    const newItems = batch.validItems.filter((it) => !existingSet.has(it.formatted));

    if (todayRows.length + newItems.length > DAILY_LIMIT) {
      const remain = Math.max(0, DAILY_LIMIT - todayRows.length);
      return res.status(429).json({
        ok: false,
        error: '超出单邮箱每日 ' + DAILY_LIMIT + ' 票限额：该邮箱今日剩余 ' + remain + ' / ' + DAILY_LIMIT + ' 票。'
      });
    }

    if (newItems.length > 0) {
      const payload = newItems.map((it) => ({
        day_utc8: dayKey,
        email,
        mawb: it.formatted,
        prefix: it.prefix,
        carrier_code: it.carrier.iata,
        dual_lock_state: 'queued'
      }));
      await supabaseFetch('track_jobs?on_conflict=email,mawb,day_utc8', {
        method: 'POST',
        headers: { Prefer: 'resolution=merge-duplicates,return=representation' },
        body: JSON.stringify(payload)
      });
    }

    const remainAfter = Math.max(0, DAILY_LIMIT - (todayRows.length + newItems.length));
    return res.status(200).json({
      ok: true,
      acceptedCount: batch.validItems.length,
      remainAfter
    });
  } catch (err) {
    return res.status(500).json({
      ok: false,
      error: (err && err.message) || '服务器处理请求时出现异常'
    });
  }
};
