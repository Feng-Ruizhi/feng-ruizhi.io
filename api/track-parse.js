// Vercel Serverless / Boston VPS Worker Reference Endpoint: /api/track-parse
// 用于服务端安全持有 GEMINI_API_KEY 调用 Google Gemini 2.5 Flash 解析 5 家绿灯航司 (CV/EK/TK/CI/D0) 原始运单报文，
// 并在缺省 GEMINI_API_KEY 时无缝回退至 track.js 的确定性 FSU 解析与双锁状态机。

const TrackCore = require('../track.js');

const ALLOWED_ORIGIN_RE =
  /^https:\/\/(?:(?:www\.)?fengruizhi\.cc|feng-ruizhi-io(?:-[a-z0-9-]+)?\.vercel\.app)$|^http:\/\/(?:localhost|127\.0\.0\.1)(?::\d+)?$/i;

const GEMINI_MODEL = process.env.GEMINI_MODEL || 'gemini-2.5-flash';

async function parseWithServerGemini(rawText, apiKey) {
  const prompt = [
    '你是国际空运主单(MAWB) FSU报文结构化提取器。请仅针对一期5家绿灯航司(172 CV / 176 EK / 235 TK / 297 CI / 936 D0)原始运单流水与物理航班状态提取 JSON。',
    '严格约束：1) 严禁编造未出现的时刻或航班号；2) 机场一律只输出3字IATA代码（严禁加中文城市名括号）；3) summaryCn 为一句简明中文业务摘要，明确件数分母是否闭合、是否分批滞留及二程衔接状态，严禁使用任何无序列表圆点符号。',
    'JSON 字段：mawb, carrierCode, route(数组), totalPieces(整数), weightKg(数字), firstFlight, secondFlight, secondStatus, physicalDeparted(布尔), physicalAtd, physicalEtd, elapsedSinceAtdMin(整数), hasRcs(布尔), hasDep(布尔), depFlight, depPieces(整数), isSplitShipment(布尔), summaryCn。',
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
    throw new Error('Upstream Gemini API HTTP ' + resp.status);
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
    throw new Error('Empty JSON response from Gemini');
  }
  const parsed = JSON.parse(rawJson);
  const mawbCheck = TrackCore.validateMawb(parsed.mawb || '');
  if (!mawbCheck.validFormat || !mawbCheck.isGreenLight) {
    throw new Error(mawbCheck.reason || '非一期 5 家直连绿灯航司主单');
  }
  return {
    parsed,
    verdict: TrackCore.evaluateDualLockState(parsed),
    engine: 'server-gemini-' + GEMINI_MODEL
  };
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

  try {
    const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {});
    const rawText = String(body.rawText || '').trim();
    if (!rawText || rawText.length > 12000) {
      return res.status(400).json({ ok: false, error: '请输入 1–12000 字符以内的航司原始运单报文文本。' });
    }

    const serverKey = process.env.GEMINI_API_KEY || '';
    const result = serverKey
      ? await parseWithServerGemini(rawText, serverKey)
      : TrackCore.parseRawCargoPayloadDeterministic(rawText);

    return res.status(200).json({ ok: true, ...result });
  } catch (err) {
    return res.status(422).json({
      ok: false,
      error: (err && err.message) || '报文解析异常'
    });
  }
};

module.exports.parseWithServerGemini = parseWithServerGemini;
