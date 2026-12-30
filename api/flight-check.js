const crypto = require('crypto');

const VARIFLIGHT_API_URL =
  process.env.VARIFLIGHT_API_URL || 'https://mcp.variflight.com/api/v1/mcp/data';

const ALLOWED_ORIGIN_RE =
  /^https:\/\/(?:(?:www\.)?fengruizhi\.cc|feng-ruizhi-io(?:-[a-z0-9-]+)?\.vercel\.app)$|^http:\/\/(?:localhost|127\.0\.0\.1)(?::\d+)?$/i;

// 货代日常时刻表常见 3 字 ICAO 航司码 → 飞常准要求的 2 字 IATA 航司码映射
const ICAO_TO_IATA = {
  CCA: 'CA', CAO: 'CA',
  CKK: 'CK', CES: 'MU',
  CSN: 'CZ',
  CSS: 'O3',
  YZR: 'Y8', CHH: 'HU',
  CSC: '3U', CXA: 'MF', JDL: 'JG', HYT: 'YG', CYZ: 'CF',
  CPA: 'CX', AHK: 'LD',
  CAL: 'CI', EVA: 'BR',
  CLX: 'CV', ICV: 'C8', AZG: '7L',
  GEC: 'LH', DLH: 'LH', BOX: '3S',
  AFR: 'AF', KLM: 'KL', MPH: 'MP',
  BAW: 'BA', IBE: 'IB', EIN: 'EI', AAL: 'AA',
  THY: 'TK', QTR: 'QR', UAE: 'EK', ETD: 'EY', SVA: 'SV', KAC: 'KU', ETH: 'ET', MSR: 'MS', MSX: 'MS',
  SIA: 'SQ', MAS: 'MH', KAL: 'KE', AAR: 'OZ', AZP: 'KJ',
  NCA: 'KZ', ANA: 'NH', JAL: 'JL',
  GTI: '5Y', DHK: 'D0', BCS: 'QY',
  FDX: 'FX', UPS: '5X', PAC: 'PO', CKS: 'K4', ICH: 'I9', WIN: 'A7', CMA: '2C', ABB: 'CB', MFX: 'C6', MAA: 'M7',
  LCO: 'UC', LAE: 'L7', LTG: 'M3', LNE: 'XL', LAN: 'LA', TAM: 'JJ', LPE: 'LP',
  QFA: 'QF', EFA: 'QF',
  AEA: 'UX', OVA: 'UX'
};

// 进程内缓存与滑动窗口限流（Vercel 热实例共享，大幅节省飞常准积分消耗）
const FLIGHT_CACHE = new Map();
const MAX_CACHE_SIZE = 1000;
const IP_RATE_MAP = new Map();

const TTL_TERMINAL_MS = 12 * 60 * 60 * 1000; // 已到达/取消：缓存 12 小时
const TTL_ACTIVE_MS = 15 * 60 * 1000;        // 计划/起飞/延误：缓存 15 分钟
const TTL_EMPTY_MS = 10 * 60 * 1000;         // 未查到计划：缓存 10 分钟

const PUBLIC_MAX_BATCH = 5;
const UNLOCKED_MAX_BATCH = 30;
const PUBLIC_WINDOW_LIMIT = 25;              // 访客每 10 分钟最多查 25 趟航班
const UNLOCKED_WINDOW_LIMIT = 300;           // 口令解锁后每 10 分钟可查 300 趟
const RATE_WINDOW_MS = 10 * 60 * 1000;

function safeComparePasscode(input, expected) {
  if (!input || !expected) return false;
  const a = Buffer.from(String(input).trim(), 'utf8');
  const b = Buffer.from(String(expected).trim(), 'utf8');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

function getClientIp(req) {
  const xff = req.headers['x-forwarded-for'];
  if (typeof xff === 'string' && xff.trim()) {
    return xff.split(',')[0].trim();
  }
  return (req.socket && req.socket.remoteAddress) || 'unknown';
}

function checkRateLimit(ip, count, isUnlocked) {
  const now = Date.now();
  const limit = isUnlocked ? UNLOCKED_WINDOW_LIMIT : PUBLIC_WINDOW_LIMIT;
  const bucketKey = `${isUnlocked ? 'U' : 'P'}:${ip}`;
  let record = IP_RATE_MAP.get(bucketKey);
  if (!record || now - record.windowStart > RATE_WINDOW_MS) {
    record = { windowStart: now, used: 0 };
  }
  if (record.used + count > limit) {
    return { allowed: false, remaining: Math.max(0, limit - record.used), limit };
  }
  record.used += count;
  IP_RATE_MAP.set(bucketKey, record);
  if (IP_RATE_MAP.size > 2000) {
    for (const [k, v] of IP_RATE_MAP.entries()) {
      if (now - v.windowStart > RATE_WINDOW_MS) IP_RATE_MAP.delete(k);
    }
  }
  return { allowed: true, remaining: Math.max(0, limit - record.used), limit };
}

function normalizeFlightToken(raw) {
  if (!raw || typeof raw !== 'string') return null;
  let s = raw.toUpperCase().trim();
  // 剔除时刻表常见班期尾注与中文括号，例如 CK221(7)、KE8313[加班]
  s = s.replace(/\([^)]*\)/g, '').replace(/\[[^\]]*\]/g, '').replace(/（[^）]*）/g, '');
  s = s.replace(/[\s\-_]+/g, '');
  if (!s) return null;

  const m3 = s.match(/^([A-Z]{3})(\d{1,4})([A-Z])?$/);
  if (m3 && ICAO_TO_IATA[m3[1]]) {
    s = ICAO_TO_IATA[m3[1]] + m3[2] + (m3[3] || '');
  }

  // 严格校验 IATA 2字码(两字母或字母数字组合) + 1~4位数字(不可全0) + 可选1位后缀字母，或未映射的 3字母 ICAO 码
  const validIata = /^(?:[A-Z]{2}|[A-Z]\d|\d[A-Z])0*[1-9]\d{0,3}[A-Z]?$/;
  const validIcao = /^[A-Z]{3}0*[1-9]\d{0,3}[A-Z]?$/;
  if (!validIata.test(s) && !validIcao.test(s)) {
    return null;
  }
  // 排除总数字位超过 4 位（如 CA12345 误匹配 [A-Z]\d 开头后仍有 4 位）
  const digitTail = s.replace(/^(?:[A-Z]{3}|[A-Z]{2}|[A-Z]\d|\d[A-Z])/, '').replace(/[A-Z]$/, '');
  if (digitTail.length < 1 || digitTail.length > 4) {
    return null;
  }
  return s;
}

function parseWallClockMs(str) {
  if (!str || typeof str !== 'string') return null;
  const clean = str.trim();
  const m = clean.match(/^(\d{4})-(\d{2})-(\d{2})\s+(\d{2}):(\d{2})(?::(\d{2}))?$/);
  if (!m) return null;
  return Date.UTC(
    Number(m[1]),
    Number(m[2]) - 1,
    Number(m[3]),
    Number(m[4]),
    Number(m[5]),
    Number(m[6] || '0')
  );
}

function diffMinutes(actualOrEstStr, planStr) {
  const t1 = parseWallClockMs(actualOrEstStr);
  const t0 = parseWallClockMs(planStr);
  if (t1 === null || t0 === null) return null;
  return Math.round((t1 - t0) / 60000);
}

function shiftDateDays(dateStr, deltaDays) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr);
  if (!m) return dateStr;
  const d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
  d.setUTCDate(d.getUTCDate() + deltaDays);
  return d.toISOString().slice(0, 10);
}

function isTerminalState(stateStr, ataStr) {
  if (ataStr && String(ataStr).trim()) return true;
  const st = String(stateStr || '').trim();
  return st === '到达' || st === '取消' || st === '备降' || st === '返航';
}

function normalizeLeg(item) {
  const std = item.FlightDeptimePlanDate || '';
  const etd = item.FlightDeptimeReadyDate || '';
  const atd = item.FlightDeptimeDate || '';
  const sta = item.FlightArrtimePlanDate || '';
  const eta = item.FlightArrtimeReadyDate || '';
  const ata = item.FlightArrtimeDate || '';
  const state = String(item.FlightState || '').trim() || (ata ? '到达' : atd ? '起飞' : '计划');

  const depDelayMin = atd ? diffMinutes(atd, std) : (etd ? diffMinutes(etd, std) : null);
  const arrDelayMin = ata ? diffMinutes(ata, sta) : (eta ? diffMinutes(eta, sta) : null);

  return {
    flightNo: String(item.FlightNo || '').toUpperCase(),
    company: String(item.FlightCompany || ''),
    aircraft: String(item.ftype || item.generic || ''),
    regNo: String(item.anum || item.FlightNoReg || ''),
    dep: String(item.FlightDepcode || '').toUpperCase(),
    arr: String(item.FlightArrcode || '').toUpperCase(),
    depTerminal: String(item.FlightHTerminal || ''),
    arrTerminal: String(item.FlightTerminal || ''),
    stopFlag: String(item.StopFlag || '0'),
    shareFlag: String(item.ShareFlag || '0'),
    shareFlightNo: String(item.ShareFlightNo || ''),
    std,
    etd,
    atd,
    sta,
    eta,
    ata,
    state,
    depDelayMin,
    arrDelayMin,
    isDeparted: Boolean(atd && String(atd).trim()) || state === '起飞' || state === '到达',
    isArrived: Boolean(ata && String(ata).trim()) || state === '到达',
    isCancelled: state === '取消'
  };
}

function extractUpstreamArray(raw) {
  if (!raw) return [];
  if (Array.isArray(raw)) return raw;
  if (Array.isArray(raw.data)) return raw.data;
  if (raw.data && Array.isArray(raw.data.list)) return raw.data.list;
  if (Array.isArray(raw.result)) return raw.result;
  return [];
}

function setCache(key, value, ttlMs) {
  if (FLIGHT_CACHE.size >= MAX_CACHE_SIZE) {
    const firstKey = FLIGHT_CACHE.keys().next().value;
    if (firstKey) FLIGHT_CACHE.delete(firstKey);
  }
  FLIGHT_CACHE.set(key, {
    value,
    expiresAt: Date.now() + ttlMs,
    cachedAt: new Date().toISOString()
  });
}

function getCache(key) {
  const hit = FLIGHT_CACHE.get(key);
  if (!hit) return null;
  if (Date.now() > hit.expiresAt) {
    FLIGHT_CACHE.delete(key);
    return null;
  }
  return hit;
}

async function queryVariflightSingle(apiKey, fnum, date, forceRefresh) {
  const cacheKey = `${fnum}|${date}`;
  if (!forceRefresh) {
    const cached = getCache(cacheKey);
    if (cached) {
      return { ...cached.value, fromCache: true, cachedAt: cached.cachedAt };
    }
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 9500);
  let resp;
  try {
    resp = await fetch(VARIFLIGHT_API_URL, {
      method: 'POST',
      headers: {
        'X-VARIFLIGHT-KEY': apiKey,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        endpoint: 'flight',
        params: { fnum, date }
      }),
      signal: controller.signal
    });
  } finally {
    clearTimeout(timer);
  }

  if (!resp.ok) {
    const status = resp.status;
    let upstreamMsg = '';
    try {
      const errJson = await resp.json();
      upstreamMsg = String(errJson.message || errJson.error || '');
    } catch (_) {}

    if (status === 403 && /insufficient balance|余额不足/i.test(upstreamMsg)) {
      const err = new Error('飞常准 API Key 验证已通过，但当前账户积分余额不足，请前往 https://ai.variflight.com/billing 充值或领取体验额度');
      err.statusCode = 402;
      err.fatalAuthOrBilling = true;
      throw err;
    }
    if (status === 401 || status === 403) {
      const err = new Error(upstreamMsg ? `飞常准鉴权提示：${upstreamMsg}` : '飞常准 API Key 无效或无权限，请检查密钥');
      err.statusCode = 502;
      err.fatalAuthOrBilling = true;
      throw err;
    }
    const err = new Error(`飞常准上游接口响应异常 (HTTP ${status})`);
    err.statusCode = 502;
    throw err;
  }

  const raw = await resp.json();
  // 处理飞常准业务层错误码（如积分耗尽或 Key 错误）
  if (raw && (raw.error_code || raw.code) && Number(raw.error_code || raw.code) >= 400 && !raw.data) {
    const msg = raw.error || raw.message || raw.msg || '上游返回业务错误';
    const err = new Error(`飞常准接口提示：${msg}`);
    err.statusCode = 502;
    throw err;
  }

  const list = extractUpstreamArray(raw).map(normalizeLeg).filter((l) => l.dep || l.arr || l.std || l.atd);

  // 若类似 BA032 带前导 0 查不到，自动剥离前导 0 试一次 BA32（排除 D093 这类航司码本身带 0 的情况）
  if (list.length === 0) {
    const leadZeroMatch = fnum.match(/^([A-Z0-9]{2})0+([1-9]\d*)$/);
    if (leadZeroMatch) {
      const altFnum = leadZeroMatch[1] + leadZeroMatch[2];
      if (altFnum !== fnum) {
        const altRes = await queryVariflightSingle(apiKey, altFnum, date, forceRefresh);
        if (altRes.legs && altRes.legs.length > 0) {
          const merged = { ...altRes, queriedFnum: fnum, resolvedFnum: altFnum };
          const allTerminal = merged.legs.every((l) => isTerminalState(l.state, l.ata));
          setCache(cacheKey, merged, allTerminal ? TTL_TERMINAL_MS : TTL_ACTIVE_MS);
          return merged;
        }
      }
    }
  }

  const payload = {
    queriedFnum: fnum,
    resolvedFnum: fnum,
    queriedDate: date,
    matchedDate: date,
    isPrevDayFallback: false,
    legs: list
  };

  let ttl = TTL_EMPTY_MS;
  if (list.length > 0) {
    const allTerminal = list.every((l) => isTerminalState(l.state, l.ata));
    ttl = allTerminal ? TTL_TERMINAL_MS : TTL_ACTIVE_MS;
  }
  setCache(cacheKey, payload, ttl);
  return { ...payload, fromCache: false, cachedAt: new Date().toISOString() };
}

async function runWithConcurrency(items, concurrency, worker) {
  const results = new Array(items.length);
  let idx = 0;
  async function next() {
    while (idx < items.length) {
      const cur = idx++;
      results[cur] = await worker(items[cur], cur);
    }
  }
  const runners = [];
  for (let i = 0; i < Math.min(concurrency, items.length); i++) {
    runners.push(next());
  }
  await Promise.all(runners);
  return results;
}

module.exports = async function handler(req, res) {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Cache-Control', 'no-store');

  const isLocalLoopback =
    !process.env.VERCEL &&
    (req.socket &&
      (req.socket.remoteAddress === '127.0.0.1' ||
        req.socket.remoteAddress === '::1' ||
        req.socket.remoteAddress === '::ffff:127.0.0.1'));

  const origin = req.headers.origin || '';
  const referer = req.headers.referer || '';
  let refererOrigin = '';
  if (referer) {
    try { refererOrigin = new URL(referer).origin; } catch (_) {}
  }

  if (origin) {
    if (origin === 'null' && isLocalLoopback) {
      res.setHeader('Access-Control-Allow-Origin', '*');
    } else if (!ALLOWED_ORIGIN_RE.test(origin)) {
      return res.status(403).json({ ok: false, error: '非法来源域名请求已拦截' });
    } else {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Vary', 'Origin');
    }
  } else if (!isLocalLoopback) {
    // 生产环境拒绝无 Origin 且无合法同源 Referer 的直接脚本调用，防恶意消耗额度
    if (!refererOrigin || !ALLOWED_ORIGIN_RE.test(refererOrigin)) {
      return res.status(403).json({ ok: false, error: '缺少合法页面来源，请通过本站航班核查页发起查询' });
    }
  }

  if (req.method === 'OPTIONS') {
    res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, X-FRZ-Client');
    return res.status(204).end();
  }

  if (req.method !== 'POST') {
    return res.status(405).json({ ok: false, error: '仅支持 POST 请求' });
  }

  if (!isLocalLoopback && req.headers['x-frz-client'] !== 'flight-check-web') {
    return res.status(403).json({ ok: false, error: '客户端标识校验未通过，请刷新航班核查页后重试' });
  }

  let body = req.body;
  if (typeof body === 'string') {
    try {
      body = JSON.parse(body);
    } catch (_) {
      return res.status(400).json({ ok: false, error: 'JSON 请求体格式错误' });
    }
  }
  if (!body || typeof body !== 'object') {
    return res.status(400).json({ ok: false, error: '缺少请求参数' });
  }

  // 蜜罐防机器人静默丢弃
  if (body._honey) {
    return res.status(200).json({ ok: true, results: [], mode: 'public' });
  }

  const apiKey = (process.env.VARIFLIGHT_API_KEY || process.env.X_VARIFLIGHT_KEY || '').trim();
  if (!apiKey) {
    return res.status(503).json({
      ok: false,
      code: 'MISSING_API_KEY',
      error: '服务端尚未配置 VARIFLIGHT_API_KEY 环境变量（请在本地 .env.local 或 Vercel 环境变量中填入后重试）'
    });
  }

  const date = String(body.date || '').trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    return res.status(400).json({ ok: false, error: '查询日期格式须为 YYYY-MM-DD' });
  }

  const expectedPasscode = (process.env.FLIGHT_CHECK_PASSCODE || '').trim();
  const inputPasscode = String(body.passcode || '').trim();
  let isUnlocked = false;
  if (inputPasscode) {
    if (!expectedPasscode) {
      return res.status(401).json({
        ok: false,
        code: 'BAD_PASSCODE',
        error: '服务端未启用批量口令解锁，请清空口令后按公开访客模式（单次 5 班）查询'
      });
    }
    if (!safeComparePasscode(inputPasscode, expectedPasscode)) {
      return res.status(401).json({
        ok: false,
        code: 'BAD_PASSCODE',
        error: '批量核查口令不正确（清空口令可按公开访客模式单次查 5 个航班）'
      });
    }
    isUnlocked = true;
  }

  const rawList = Array.isArray(body.flights) ? body.flights : [];
  const seen = new Set();
  const normalizedList = [];
  const invalidTokens = [];

  for (const item of rawList) {
    const rawStr = String(item || '').trim();
    if (!rawStr) continue;
    const norm = normalizeFlightToken(rawStr);
    if (!norm) {
      invalidTokens.push(rawStr.slice(0, 24));
      continue;
    }
    if (!seen.has(norm)) {
      seen.add(norm);
      normalizedList.push({ input: rawStr, fnum: norm });
    }
  }

  if (normalizedList.length === 0) {
    return res.status(400).json({
      ok: false,
      error: '未识别到有效航班号（请输入包含 2 字航司码的航班号，如 CZ2543、CK221、CA1059）',
      invalidTokens
    });
  }

  const maxBatch = isUnlocked ? UNLOCKED_MAX_BATCH : PUBLIC_MAX_BATCH;
  if (normalizedList.length > maxBatch) {
    return res.status(429).json({
      ok: false,
      code: 'BATCH_LIMIT_EXCEEDED',
      error: isUnlocked
        ? `单次批量核查上限为 ${UNLOCKED_MAX_BATCH} 个航班，当前提交了 ${normalizedList.length} 个，请分批查询`
        : `公开访客模式单次限查 ${PUBLIC_MAX_BATCH} 个航班（当前 ${normalizedList.length} 个）。请在右上角输入批量口令解锁单次 ${UNLOCKED_MAX_BATCH} 班批量核查。`
    });
  }

  const ip = getClientIp(req);
  const rate = checkRateLimit(ip, normalizedList.length, isUnlocked);
  if (!rate.allowed) {
    return res.status(429).json({
      ok: false,
      code: 'RATE_LIMITED',
      error: isUnlocked
        ? '10 分钟内批量查询次数已达保护上限，请稍后再试'
        : `公开访客每 10 分钟限查 ${PUBLIC_WINDOW_LIMIT} 趟航班，输入批量口令可解锁高频核查`
    });
  }

  const fallbackPrevDay = Boolean(body.fallbackPrevDay);
  const forceRefresh = Boolean(body.forceRefresh && isUnlocked);

  try {
    let fatalError = null;
    const results = await runWithConcurrency(normalizedList, 4, async (entry) => {
      if (fatalError) {
        return {
          input: entry.input,
          queriedFnum: entry.fnum,
          resolvedFnum: entry.fnum,
          queriedDate: date,
          matchedDate: date,
          isPrevDayFallback: false,
          legs: [],
          ok: false,
          error: fatalError.message
        };
      }
      try {
        let resItem = await queryVariflightSingle(apiKey, entry.fnum, date, forceRefresh);
        if (resItem.legs.length === 0 && fallbackPrevDay) {
          const prevDate = shiftDateDays(date, -1);
          const prevRes = await queryVariflightSingle(apiKey, entry.fnum, prevDate, forceRefresh);
          if (prevRes.legs.length > 0) {
            const crossesMidnight = prevRes.legs.some((l) => {
              const tsList = [l.ata, l.eta, l.sta, l.atd, l.etd, l.std];
              for (const ts of tsList) {
                const m = String(ts || '').trim().match(/^(\d{4}-\d{2}-\d{2})/);
                if (m && m[1] >= date) return true;
              }
              return Boolean(l.isDeparted && !l.isArrived && !isTerminalState(l.state, l.ata));
            });
            resItem = {
              ...prevRes,
              queriedDate: date,
              matchedDate: prevDate,
              isPrevDayFallback: true,
              isOvernightTouch: crossesMidnight
            };
          }
        }
        return {
          input: entry.input,
          ...resItem,
          ok: true
        };
      } catch (err) {
        if (err.fatalAuthOrBilling) fatalError = err;
        return {
          input: entry.input,
          queriedFnum: entry.fnum,
          resolvedFnum: entry.fnum,
          queriedDate: date,
          matchedDate: date,
          isPrevDayFallback: false,
          legs: [],
          ok: false,
          error: err.message || '查询失败'
        };
      }
    });

    if (fatalError) {
      return res.status(fatalError.statusCode || 502).json({
        ok: false,
        code: 'UPSTREAM_AUTH_OR_BILLING',
        error: fatalError.message
      });
    }

    return res.status(200).json({
      ok: true,
      mode: isUnlocked ? 'unlocked' : 'public',
      maxBatch,
      remainingQuotaInWindow: rate.remaining,
      invalidTokens,
      results
    });
  } catch (err) {
    return res.status(err.statusCode || 500).json({
      ok: false,
      error: err.message || '航班动态服务暂时不可用'
    });
  }
};
