// Vercel Serverless Endpoint: POST /api/track-submit
// 职责：1) 严格校验来源域与站内请求头，阻断跨站与脚本直调；
//       2) action='session' / 'logout' 管理 24 小时 HMAC 签名 HttpOnly 会话 Cookie，避免他人凭已知邮箱冒名提交或探测额度；
//       3) action='send_otp' 发送 6 位邮箱验证码（含 60 秒单邮箱防刷冷却）并将邮箱记入 Supabase track_subscribers；
//       4) action='submit' 核验 24h 会话 Cookie 或 6 位验证码，校验 117 家外资及港澳台航司（拦截中国大陆航司）与 Mod 7，硬卡单邮箱自然日 30 票上限。

const crypto = require('crypto');
const TrackCore = require('../track.js');

const ALLOWED_ORIGIN_RE =
  /^https:\/\/(?:(?:www\.)?fengruizhi\.cc|feng-ruizhi-io(?:-[a-z0-9-]+)?\.vercel\.app)$|^http:\/\/(?:localhost|127\.0\.0\.1)(?::\d+)?$/i;

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const DAILY_LIMIT = TrackCore.DAILY_LIMIT_PER_EMAIL || 30;

const IP_WINDOW_MS = 10 * 60 * 1000;
const IP_MAX_REQ = 30;
const IP_MAP = new Map();

const OTP_COOLDOWN_MS = 60 * 1000;
const OTP_TTL_MS = 15 * 60 * 1000;
const EMAIL_COOLDOWN_MAP = new Map();

const SESSION_COOKIE_NAME = 'frz_track_session';
const SESSION_TTL_SEC = 24 * 60 * 60;

function getSessionSecret() {
  const base =
    (process.env.TRACK_SESSION_SECRET || '').trim() ||
    (process.env.OTP_HMAC_SECRET || '').trim() ||
    (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim() ||
    (process.env.RESEND_API_KEY || '').trim() ||
    'frz-track-session-dev';
  return crypto.createHmac('sha256', base).update('frz-track-session-v1').digest('hex');
}

function hashOtp(email, otp, secret) {
  return crypto.createHmac('sha256', secret || 'frz-track-otp').update(email + ':' + otp).digest('hex');
}

function signSessionToken(email) {
  const payload = {
    e: String(email || '').trim().toLowerCase(),
    exp: Date.now() + SESSION_TTL_SEC * 1000
  };
  const data = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', getSessionSecret()).update(data).digest('base64url');
  return { token: data + '.' + sig, exp: payload.exp };
}

function parseCookies(cookieHeader) {
  const out = {};
  const raw = String(cookieHeader || '');
  if (!raw) return out;
  raw.split(';').forEach((part) => {
    const idx = part.indexOf('=');
    if (idx <= 0) return;
    const k = part.slice(0, idx).trim();
    const v = part.slice(idx + 1).trim();
    if (k) out[k] = v;
  });
  return out;
}

function verifySessionCookie(req) {
  const cookies = parseCookies(req.headers && req.headers.cookie);
  const raw = cookies[SESSION_COOKIE_NAME];
  if (!raw || raw.indexOf('.') === -1) return null;
  const parts = raw.split('.');
  if (parts.length !== 2) return null;
  const [data, sig] = parts;
  if (!data || !sig) return null;

  const expectedSig = crypto.createHmac('sha256', getSessionSecret()).update(data).digest('base64url');
  const expectedBuf = Buffer.from(expectedSig, 'utf8');
  const actualBuf = Buffer.from(sig, 'utf8');
  if (expectedBuf.length !== actualBuf.length || !crypto.timingSafeEqual(expectedBuf, actualBuf)) {
    return null;
  }

  try {
    const payload = JSON.parse(Buffer.from(data, 'base64url').toString('utf8'));
    if (!payload || typeof payload.e !== 'string' || !EMAIL_RE.test(payload.e)) return null;
    if (!Number.isFinite(payload.exp) || payload.exp <= Date.now()) return null;
    return { email: payload.e.toLowerCase(), exp: payload.exp };
  } catch (e) {
    return null;
  }
}

function isHttpsRequest(req) {
  const proto = String((req.headers && req.headers['x-forwarded-proto']) || '').toLowerCase();
  const origin = String((req.headers && req.headers.origin) || '').toLowerCase();
  return proto === 'https' || origin.startsWith('https://');
}

function buildSessionCookieHeader(req, email) {
  const signed = signSessionToken(email);
  const attrs = [
    SESSION_COOKIE_NAME + '=' + signed.token,
    'Path=/api',
    'Max-Age=' + SESSION_TTL_SEC,
    'HttpOnly',
    'SameSite=Lax'
  ];
  if (isHttpsRequest(req)) attrs.push('Secure');
  return { header: attrs.join('; '), exp: signed.exp };
}

function buildClearCookieHeader(req) {
  const attrs = [
    SESSION_COOKIE_NAME + '=',
    'Path=/api',
    'Max-Age=0',
    'HttpOnly',
    'SameSite=Lax'
  ];
  if (isHttpsRequest(req)) attrs.push('Secure');
  return attrs.join('; ');
}

function checkOriginGuard(req) {
  const origin = String((req.headers && req.headers.origin) || '').trim();
  const referer = String((req.headers && req.headers.referer) || '').trim();
  const clientHdr = String((req.headers && req.headers['x-frz-client']) || '').trim();

  if (origin) {
    if (!ALLOWED_ORIGIN_RE.test(origin)) {
      return { ok: false, error: '非法来源域名请求已拦截。' };
    }
  } else if (referer) {
    try {
      const refOrigin = new URL(referer).origin;
      if (!ALLOWED_ORIGIN_RE.test(refOrigin)) {
        return { ok: false, error: '非法页面来源请求已拦截。' };
      }
    } catch (e) {
      return { ok: false, error: '页面来源格式无效，请求已拦截。' };
    }
  } else {
    return { ok: false, error: '缺少合法页面来源，请通过本站主单起飞通知页发起提交。' };
  }

  if (clientHdr !== 'track-web') {
    return { ok: false, error: '请通过本站页面正常提交，勿直接调用接口。' };
  }
  return { ok: true, origin };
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
    throw new Error('CONFIG_MISSING:SUPABASE');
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
    const err = new Error('UPSTREAM_SUPABASE_' + resp.status);
    err.detail = text.slice(0, 200);
    throw err;
  }
  return text ? JSON.parse(text) : [];
}

async function sendOtpEmailViaResend(toEmail, code) {
  const resendKey = (process.env.RESEND_API_KEY || '').trim();
  const fromAddr = process.env.RESEND_FROM_EMAIL || '空运起飞通知 <notify@track.fengruizhi.cc>';
  if (!resendKey) {
    throw new Error('CONFIG_MISSING:RESEND');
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
        '<p style="font-size:13px;color:#46586B;">验证通过后，当前浏览器 24 小时内提交主单无需重复输入验证码。若非您本人操作，请直接忽略本邮件。</p>' +
        '</div>'
    })
  });
  if (!resp.ok) {
    throw new Error('UPSTREAM_RESEND_' + resp.status);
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
    if (rowObj && Object.prototype.hasOwnProperty.call(rowObj, 'company_note') && /company_note/i.test(String(err.detail || err.message))) {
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
  const origin = String((req.headers && req.headers.origin) || '').trim();
  if (origin && ALLOWED_ORIGIN_RE.test(origin)) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Access-Control-Allow-Credentials', 'true');
    res.setHeader('Vary', 'Origin');
  }
  res.setHeader('Cache-Control', 'no-store');

  if (req.method === 'OPTIONS') {
    if (origin && !ALLOWED_ORIGIN_RE.test(origin)) {
      return res.status(403).json({ ok: false, error: '非法来源域名请求已拦截。' });
    }
    res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, X-FRZ-Client');
    return res.status(204).end();
  }
  if (req.method !== 'POST') {
    return res.status(405).json({ ok: false, error: 'Method Not Allowed' });
  }

  const guard = checkOriginGuard(req);
  if (!guard.ok) {
    return res.status(403).json({ ok: false, error: guard.error });
  }

  const ip =
    String((req.headers && (req.headers['x-real-ip'] || req.headers['x-forwarded-for'])) || '')
      .split(',')[0]
      .trim() || 'unknown';
  if (!checkIpLimit(ip)) {
    return res.status(429).json({ ok: false, error: '请求过于频繁，请 10 分钟后再试。' });
  }

  try {
    const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {});
    if (body._hp) {
      return res.status(200).json({ ok: true, ignored: true });
    }

    const action = String(body.action || 'submit').trim();
    const dayKey = TrackCore.getTodayUtc8Key();
    const session = verifySessionCookie(req);

    // 动作 0a：查询当前浏览器的 24h 签名会话状态（绝不泄露未鉴权邮箱信息）
    if (action === 'session') {
      if (!session) {
        return res.status(200).json({ ok: true, authenticated: false });
      }
      const reqEmail = String(body.email || '').trim().toLowerCase();
      if (reqEmail && reqEmail !== session.email) {
        return res.status(200).json({ ok: true, authenticated: false });
      }
      const todayRows = await supabaseFetch(
        'track_jobs?email=eq.' + encodeURIComponent(session.email) + '&day_utc8=eq.' + encodeURIComponent(dayKey) + '&select=mawb'
      );
      return res.status(200).json({
        ok: true,
        authenticated: true,
        email: session.email,
        remainAfter: Math.max(0, DAILY_LIMIT - todayRows.length),
        expiresAt: session.exp
      });
    }

    // 动作 0b：退出当前邮箱会话（「换邮箱」时清除 HttpOnly Cookie）
    if (action === 'logout') {
      res.setHeader('Set-Cookie', buildClearCookieHeader(req));
      return res.status(200).json({ ok: true });
    }

    const email = String(body.email || '').trim().toLowerCase();
    const companyNote = String(body.companyNote || '').trim().slice(0, 60);
    if (!EMAIL_RE.test(email) || email.length > 120) {
      return res.status(400).json({ ok: false, error: '请输入有效的邮箱地址。' });
    }

    const hasValidSession = Boolean(session && session.email === email);

    // 动作 2 预校验：提交主单前先做纯内存校验与会话/验证码存在性拦截，避免无效请求触发 Supabase 查询
    if (action !== 'send_otp') {
      const preBatch = TrackCore.parseBatchAwbInput(String(body.mawbText || ''));
      if (preBatch.tokens.length === 0 || preBatch.invalidItems.length > 0) {
        return res.status(400).json({ ok: false, error: '请确认所有主单均为当前支持的航司前缀（含外资/港澳台航司及大陆 999 · 112 · 880 · 871 · 921 五家航司）且通过第 11 位 Mod 7 校验。' });
      }
      if (!hasValidSession && !String(body.otpCode || '').trim()) {
        return res.status(401).json({
          ok: false,
          requireOtp: true,
          error: '当前浏览器会话未验证或已超过 24 小时，请先点击「获取验证码」并输入邮箱收到的 6 位验证码。'
        });
      }
    }

    const otpSecret = process.env.OTP_HMAC_SECRET || process.env.SUPABASE_SERVICE_ROLE_KEY || 'frz-secret';
    const subRows = await supabaseFetch('track_subscribers?email=eq.' + encodeURIComponent(email) + '&select=*');
    const sub = subRows[0] || null;

    // 动作 1：点击「获取验证码」按钮
    if (action === 'send_otp') {
      // 仅当当前浏览器已持有该邮箱有效 24h 签名 Cookie 时才允许免重发并返回余量
      if (hasValidSession && !body.forceOtp) {
        const todayRows = await supabaseFetch(
          'track_jobs?email=eq.' + encodeURIComponent(email) + '&day_utc8=eq.' + encodeURIComponent(dayKey) + '&select=mawb'
        );
        return res.status(200).json({
          ok: true,
          alreadyVerified: true,
          remainAfter: Math.max(0, DAILY_LIMIT - todayRows.length)
        });
      }

      // 60 秒单邮箱防刷冷却（内存 + Supabase otp_expires_at 双重校验，跨冷启动仍生效）
      const lastSentMem = EMAIL_COOLDOWN_MAP.get(email) || 0;
      const lastSentDb =
        sub && sub.otp_expires_at
          ? new Date(sub.otp_expires_at).getTime() - OTP_TTL_MS
          : 0;
      const lastSent = Math.max(lastSentMem, Number.isFinite(lastSentDb) ? lastSentDb : 0);
      if (lastSent > 0 && Date.now() - lastSent < OTP_COOLDOWN_MS) {
        const waitSec = Math.max(1, Math.ceil((OTP_COOLDOWN_MS - (Date.now() - lastSent)) / 1000));
        return res.status(429).json({
          ok: false,
          error: '验证码刚刚已发送，请 ' + waitSec + ' 秒后再试。'
        });
      }

      const otpCode = String(crypto.randomInt(100000, 1000000));
      const expiresAt = new Date(Date.now() + OTP_TTL_MS).toISOString();
      const subPayload = {
        email,
        verified: Boolean(sub && sub.verified),
        otp_hash: hashOtp(email, otpCode, otpSecret),
        otp_expires_at: expiresAt
      };
      if (companyNote) subPayload.company_note = companyNote;
      await upsertSubscriberSafe(subPayload, false);
      await sendOtpEmailViaResend(email, otpCode);
      EMAIL_COOLDOWN_MAP.set(email, Date.now());
      return res.status(200).json({ ok: true, otpSent: true });
    }

    // 动作 2：提交主单（必须具备有效 24h 签名 Cookie，或提交有效 6 位验证码并签发 24h Cookie）
    const batch = TrackCore.parseBatchAwbInput(String(body.mawbText || ''));
    if (batch.tokens.length === 0 || batch.invalidItems.length > 0) {
      return res.status(400).json({ ok: false, error: '请确认所有主单均为当前支持的航司前缀（含外资/港澳台航司及大陆 999 · 112 · 880 · 871 · 921 五家航司）且通过第 11 位 Mod 7 校验。' });
    }

    const otpInput = String(body.otpCode || '').trim();
    if (!hasValidSession) {
      if (!otpInput) {
        return res.status(400).json({
          ok: false,
          requireOtp: true,
          error: '当前浏览器会话未验证或已超过 24 小时，请先点击「获取验证码」并输入邮箱收到的 6 位验证码。'
        });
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

      // 验证通过：签发 24 小时 HttpOnly 签名 Cookie，本机 24h 内免重输验证码
      const cookie = buildSessionCookieHeader(req, email);
      res.setHeader('Set-Cookie', cookie.header);
    } else if (companyNote && sub && companyNote !== (sub.company_note || '')) {
      await upsertSubscriberSafe({ company_note: companyNote }, true, email);
    }

    // 核查单邮箱东八区当日已提交票数（硬上限 30 票）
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
        remainAfter: remain,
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
      newlyAcceptedCount: newItems.length,
      alreadyTrackedCount: batch.validItems.length - newItems.length,
      remainAfter,
      sessionAuthenticated: true
    });
  } catch (err) {
    console.error('[track-submit] error:', err && err.message, err && err.detail ? err.detail : '');
    const msg = String((err && err.message) || '');
    if (msg.startsWith('CONFIG_MISSING:')) {
      return res.status(503).json({ ok: false, error: '收单或发信服务暂未就绪，请稍后重试。' });
    }
    if (msg.startsWith('UPSTREAM_RESEND_')) {
      return res.status(502).json({ ok: false, error: '验证码邮件发送暂时受限，请稍后重试。' });
    }
    return res.status(500).json({
      ok: false,
      error: '服务暂时繁忙，请稍后重试。'
    });
  }
};

module.exports._internals = {
  signSessionToken,
  verifySessionCookie,
  checkOriginGuard
};
