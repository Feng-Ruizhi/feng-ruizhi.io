// Vercel Serverless / Boston VPS Worker Reference Endpoint: /api/track-parse
// 用于服务端安全持有 GEMINI_API_KEY 调用 Google Gemini 2.5 Flash 解析 5 家直连航司 (CV/EK/TK/CI/D0) 原始运单报文，
// 并在缺省 GEMINI_API_KEY 时回退至 track.js 的确定性 FSU 解析与双锁状态机。
// 访问鉴权：仅放行持有有效 Bearer TRACK_PARSE_SECRET 的服务端 Worker，或携带合法来源域与 X-FRZ-Client 头的本站请求（限频）。

const crypto = require('crypto');
const TrackCore = require('../track.js');

const ALLOWED_ORIGIN_RE =
  /^https:\/\/(?:(?:www\.)?fengruizhi\.cc|feng-ruizhi-io(?:-[a-z0-9-]+)?\.vercel\.app)$|^http:\/\/(?:localhost|127\.0\.0\.1)(?::\d+)?$/i;

const GEMINI_MODEL = process.env.GEMINI_MODEL || 'gemini-2.5-flash';
const IP_WINDOW_MS = 10 * 60 * 1000;
const IP_MAX_REQ = 20;
const IP_MAP = new Map();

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

function hasValidWorkerBearer(req) {
  const secret = (process.env.TRACK_PARSE_SECRET || '').trim();
  if (!secret) return false;
  const auth = String((req.headers && req.headers.authorization) || '').trim();
  if (!auth.startsWith('Bearer ')) return false;
  const token = auth.slice(7).trim();
  const a = Buffer.from(token, 'utf8');
  const b = Buffer.from(secret, 'utf8');
  return a.length === b.length && crypto.timingSafeEqual(a, b);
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
    return { ok: false, error: '未授权访问，请通过本站或合法服务端凭证调用。' };
  }

  if (clientHdr !== 'track-web') {
    return { ok: false, error: '缺少合法客户端标识，请求已拦截。' };
  }
  return { ok: true };
}

async function parseWithServerGemini(rawText, apiKey) {
  const prompt = [
    '你是国际空运主单(MAWB) FSU报文结构化提取器。请针对本站支持的122家航司（含外航/港澳台及大陆 999 CA / 112 CK / 880 HU / 871 Y8 / 921 O3）原始运单流水与物理航班状态提取 JSON。',
    '只提取有明确原文依据的信息。缺失字段填 null。无 DEP、否定或待回传均不可确认离港，不得从总单复制 DEP 件数或用预订航班填充 DEP 航班。总单件数不能从 DEP 倒推。航班起飞必须有对应实际起飞记录。机场只输出 IATA 代码。',
    'JSON 字段：mawb, route(数组), totalPieces(整数), weightKg(数字), firstFlight, physicalDeparted(布尔), hasRcs(布尔), hasDep(布尔), depFlight, depPieces(整数)。',
    '待解析原始报文：\n' + rawText
  ].join('\n\n');

  const endpoint =
    'https://generativelanguage.googleapis.com/v1beta/models/' +
    encodeURIComponent(GEMINI_MODEL) +
    ':generateContent?key=' +
    encodeURIComponent(apiKey);

  const resp = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      contents: [{ parts: [{ text: prompt }] }],
      generationConfig: {
        temperature: 0.1,
        responseMimeType: 'application/json'
      }
    })
  });

  if (!resp.ok) {
    throw new Error('UPSTREAM_GEMINI_' + resp.status);
  }
  const payload = await resp.json();
  const rawJson =
    payload &&
    payload.candidates &&
    payload.candidates[0] &&
    payload.candidates[0].content &&
    payload.candidates[0].content.parts &&
    payload.candidates[0].content.parts[0] &&
    payload.candidates[0].content.parts[0].text;

  if (!rawJson) {
    throw new Error('EMPTY_GEMINI_RESPONSE');
  }
  const extracted = JSON.parse(rawJson);
  const mawbCheck = TrackCore.validateMawb(extracted.mawb || '');
  if (!mawbCheck.validFormat || !mawbCheck.isGreenLight) {
    throw new Error('INVALID_CARRIER:' + (mawbCheck.reason || '非当前支持航司主单'));
  }

  // 模型和原文规则必须交叉确认。模型不能单独补齐离港证据或生成相反的邮件摘要。
  const { parsed } = TrackCore.parseRawCargoPayloadDeterministic(rawText);
  if (mawbCheck.formatted !== parsed.mawb) throw new Error('MAWB_MISMATCH');
  const sameFlight = (a, b) => a && a === TrackCore.normalizeFlightNo(b);
  if (!sameFlight(parsed.firstFlight, extracted.firstFlight) || extracted.physicalDeparted !== true) {
    parsed.physicalDeparted = false;
    parsed.physicalAtd = '';
    parsed.elapsedSinceAtdMin = null;
  }
  parsed.hasRcs = parsed.hasRcs && extracted.hasRcs === true;
  if (parsed.hasDep !== extracted.hasDep) {
    // 分歧也不能作为“确认无 DEP”的拉货依据。
    parsed.hasDep = null;
    parsed.depFlight = '';
    parsed.depPieces = null;
  } else if (parsed.hasDep) {
    if (!sameFlight(parsed.depFlight, extracted.depFlight)) parsed.depFlight = '';
    if (parsed.depPieces !== extracted.depPieces) parsed.depPieces = null;
  }
  if (parsed.totalPieces !== extracted.totalPieces) parsed.totalPieces = null;
  return TrackCore.finalizeCargoStatus(parsed, 'server-gemini-' + GEMINI_MODEL);
}

module.exports = async function handler(req, res) {
  const origin = String((req.headers && req.headers.origin) || '').trim();
  if (origin && ALLOWED_ORIGIN_RE.test(origin)) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
  }
  res.setHeader('Cache-Control', 'no-store');

  if (req.method === 'OPTIONS') {
    if (origin && !ALLOWED_ORIGIN_RE.test(origin)) {
      return res.status(403).json({ ok: false, error: '非法来源域名请求已拦截。' });
    }
    res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, X-FRZ-Client, Authorization');
    return res.status(204).end();
  }
  if (req.method !== 'POST') {
    return res.status(405).json({ ok: false, error: 'Method Not Allowed' });
  }

  const isWorker = hasValidWorkerBearer(req);
  if (!isWorker) {
    const guard = checkOriginGuard(req);
    if (!guard.ok) {
      return res.status(403).json({ ok: false, error: guard.error });
    }
    const ip =
      String((req.headers && (req.headers['x-real-ip'] || req.headers['x-forwarded-for'])) || '')
        .split(',')[0]
        .trim() || 'unknown';
    if (!checkIpLimit(ip)) {
      return res.status(429).json({ ok: false, error: '解析请求过于频繁，请 10 分钟后再试。' });
    }
  }

  try {
    const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {});
    const rawText = String(body.rawText || '').trim();
    if (!rawText || rawText.length > 12000) {
      return res.status(400).json({ ok: false, error: '请输入 1–12000 字符以内的航司原始运单报文文本。' });
    }

    const serverKey = isWorker ? (process.env.GEMINI_API_KEY || '') : '';
    const result = serverKey
      ? await parseWithServerGemini(rawText, serverKey)
      : TrackCore.parseRawCargoPayloadDeterministic(rawText);

    return res.status(200).json({ ok: true, ...result });
  } catch (err) {
    console.error('[track-parse] error:', err && err.message);
    const msg = String((err && err.message) || '');
    if (msg.startsWith('INVALID_CARRIER:')) {
      return res.status(422).json({ ok: false, error: msg.slice('INVALID_CARRIER:'.length) });
    }
    return res.status(422).json({
      ok: false,
      error: '报文解析异常，请核对运单文本格式。'
    });
  }
};

module.exports.parseWithServerGemini = parseWithServerGemini;
