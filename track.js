(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.TrackWorkbench = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var DAILY_LIMIT_PER_EMAIL = 10;

  var GREEN_CARRIERS = {
    '172': {
      prefix: '172',
      iata: 'CV',
      icao: 'CLX',
      cn: '卢森堡货运航空',
      en: 'Cargolux',
      page: 'carriers/cv.html',
      portalUrl: 'https://www.cargolux.com/',
      portalName: 'Cargolux 官方 Track & Trace'
    },
    '176': {
      prefix: '176',
      iata: 'EK',
      icao: 'UAE',
      cn: '阿联酋航空货运',
      en: 'Emirates SkyCargo',
      page: 'carriers/ek.html',
      portalUrl: 'https://eskycargo.emirates.com/',
      portalName: 'e-SkyCargo 官方运单门户'
    },
    '235': {
      prefix: '235',
      iata: 'TK',
      icao: 'THY',
      cn: '土耳其航空货运',
      en: 'Turkish Cargo',
      page: 'carriers/tk.html',
      portalUrl: 'https://www.turkishcargo.com/en/cargo-tracking',
      portalName: 'Turkish Cargo 官方运单追踪'
    },
    '297': {
      prefix: '297',
      iata: 'CI',
      icao: 'CAL',
      cn: '中华航空货运',
      en: 'China Airlines Cargo',
      page: 'carriers/ci.html',
      portalUrl: 'https://icargowebportal.china-airlines.com/icargoneoportal/app/#/app',
      portalName: '华航 iCargo 官方门户'
    },
    '936': {
      prefix: '936',
      iata: 'D0',
      icao: 'DHK',
      cn: 'DHL 英国航空',
      en: 'DHL Aviation',
      page: 'carriers/d0.html',
      portalUrl: 'https://aviationcargo.dhl.com/track',
      portalName: 'DHL Aviation 官方运单追踪'
    }
  };

  var CARRIER_BY_IATA = {
    CV: GREEN_CARRIERS['172'],
    EK: GREEN_CARRIERS['176'],
    TK: GREEN_CARRIERS['235'],
    CI: GREEN_CARRIERS['297'],
    D0: GREEN_CARRIERS['936']
  };

  var KNOWN_NON_GREEN_PREFIXES = {
    '999': 'CA 国货航 / 中国国际航空',
    '784': 'CZ 南航物流 / 中国南方航空',
    '112': 'CK 中国货运航空（中货航）',
    '781': 'MU 东方航空物流',
    '880': 'HU 海航货运',
    '921': 'O3 顺丰航空',
    '695': 'BR 长荣航空货运',
    '180': 'KE 大韩航空货运',
    '157': 'QR 卡塔尔航空货运',
    '160': 'CX 国泰货运',
    '020': 'LH 汉莎货运',
    '406': '5X UPS 航空',
    '023': 'FX 联邦快递航空'
  };

  var ICAO_TO_IATA = {
    CLX: 'CV',
    ICV: 'C8',
    UAE: 'EK',
    THY: 'TK',
    CAL: 'CI',
    DHK: 'D0',
    BCS: 'QY'
  };

  var STATIC_MAIL_TEMPLATES = {
    departed: {
      mawb: '172-48291036',
      carrierCode: 'CV',
      route: ['HKG', 'LUX', 'FRA'],
      totalPieces: 4,
      weightKg: 1860,
      firstFlight: 'CV9733',
      secondFlight: 'CV7104',
      secondStatus: 'RFS Confirmed',
      physicalDeparted: true,
      physicalAtd: '12/19 13:42',
      elapsedSinceAtdMin: 95,
      hasRcs: true,
      hasDep: true,
      depFlight: 'CV9733',
      depPieces: 4,
      sentAt: '12/19 15:17 (东八区)',
      summaryCn: 'HKG 货站收运 4 件 / 1860 KG 与当班 CV9733 DEP 出运件数 4/4 完全闭合，无分批滞留；二程 LUX -> FRA 卡车航班 CV7104 已确认衔接。'
    },
    split: {
      mawb: '176-62048151',
      carrierCode: 'EK',
      route: ['PVG', 'DWC', 'FRA'],
      totalPieces: 10,
      weightKg: 2650,
      firstFlight: 'EK9873',
      secondFlight: 'EK9903',
      secondStatus: 'Queued',
      physicalDeparted: true,
      physicalAtd: '12/19 05:48',
      elapsedSinceAtdMin: 75,
      hasRcs: true,
      hasDep: true,
      depFlight: 'EK9873',
      depPieces: 6,
      sentAt: '12/19 07:03 (东八区)',
      summaryCn: '总单于 PVG 收运 10 件 / 2650 KG，但首段 EK9873 仅刷出 6 件 (1590 KG) DEP 离港报文，余 4 件滞留 PVG 待改配后续航班；二程 EK9903 处于 Queued 排队中。'
    },
    offloaded: {
      mawb: '235-39482100',
      carrierCode: 'TK',
      route: ['PVG', 'IST', 'GRU'],
      totalPieces: 2,
      weightKg: 760,
      firstFlight: 'TK6329',
      secondFlight: 'TK6511',
      secondStatus: 'Queued',
      physicalDeparted: true,
      physicalAtd: '12/19 15:45',
      elapsedSinceAtdMin: 155,
      hasRcs: true,
      hasDep: false,
      depFlight: '',
      depPieces: 0,
      sentAt: '12/19 18:20 (东八区)',
      summaryCn: 'PVG 货站已于 11:10 收运 2 件 / 760 KG，但首段预订航班 TK6329 实际起飞已满 155 分钟（超过 120 分钟回传宽限期），官网仍未见 DEP 离港节点，建议立即联系交单代理核实舱位是否被拉下。'
    }
  };

  function getTodayUtc8Key() {
    var bj = new Date(Date.now() + 8 * 3600 * 1000);
    var y = bj.getUTCFullYear();
    var m = String(bj.getUTCMonth() + 1).padStart(2, '0');
    var day = String(bj.getUTCDate()).padStart(2, '0');
    return y + '-' + m + '-' + day;
  }

  function normalizeFullwidthAwbText(raw) {
    return String(raw || '')
      .replace(/[０-９]/g, function (ch) { return String.fromCharCode(ch.charCodeAt(0) - 0xFEE0); })
      .replace(/[－—–−﹣]/g, '-')
      .replace(/\u3000/g, ' ');
  }

  function maskMawbForWebReceipt(formatted) {
    var s = String(formatted || '');
    var m = s.match(/^(\d{3})-(\d{4})(\d{4})$/);
    if (!m) return s;
    return m[1] + '-****' + m[3];
  }

  function normalizeFlightNo(raw) {
    var clean = String(raw || '').trim().toUpperCase().replace(/\s+/g, '');
    var m = clean.match(/^([A-Z]{3})(\d{1,4}[A-Z]?)$/);
    if (m && ICAO_TO_IATA[m[1]]) {
      return ICAO_TO_IATA[m[1]] + m[2];
    }
    return clean;
  }

  function validateMawb(raw) {
    var token = normalizeFullwidthAwbText(raw).trim();
    if (!/^(?:\d+|\d{3}(?:[ \t]*-[ \t]*|[ \t]+)\d{4}(?:[ \t]+\d{4})?|\d{3}(?:[ \t]*-[ \t]*|[ \t]+)\d+)$/.test(token)) {
      return { rawToken: token, validFormat: false, reason: '格式错误，请输入 11 位主单号（支持 172-48291036 / 172 48291036 / 172-4829 1036 / 17248291036）。' };
    }
    var digits = token.replace(/[ \t-]/g, '');
    if (digits.length < 3) {
      return {
        rawToken: token,
        validFormat: false,
        prefix: digits,
        reason: '位数不足（需 3 位前缀 + 8 位单号，共 11 位数字）'
      };
    }
    var prefix = digits.slice(0, 3);
    var green = GREEN_CARRIERS[prefix] || null;
    var nonGreenName = KNOWN_NON_GREEN_PREFIXES[prefix] || null;

    if (digits.length !== 11) {
      return {
        rawToken: token,
        validFormat: false,
        prefix: prefix,
        isGreenLight: Boolean(green),
        carrier: green,
        otherCarrierName: nonGreenName,
        reason: '长度须为 11 位数字（当前为 ' + digits.length + ' 位）'
      };
    }

    var serial7 = digits.slice(3, 10);
    var checkDigit = Number(digits.slice(10, 11));
    var expectedCheck = Number(serial7) % 7;
    var formatted = prefix + '-' + digits.slice(3);
    var expectedFormatted = prefix + '-' + serial7 + String(expectedCheck);
    var mod7Ok = checkDigit === expectedCheck;

    if (!green) {
      return {
        rawToken: token,
        validFormat: true,
        prefix: prefix,
        serial8: digits.slice(3),
        formatted: formatted,
        mod7Ok: mod7Ok,
        expectedFormatted: expectedFormatted,
        isGreenLight: false,
        carrier: null,
        otherCarrierName: nonGreenName,
        reason: nonGreenName
          ? nonGreenName + '（暂未接入，一期仅支持 172 CV · 176 EK · 235 TK · 297 CI · 936 D0）'
          : '前缀 ' + prefix + ' 暂未接入（一期支持 172 CV · 176 EK · 235 TK · 297 CI · 936 D0）'
      };
    }

    if (!mod7Ok) {
      return {
        rawToken: token,
        validFormat: true,
        prefix: prefix,
        serial8: digits.slice(3),
        formatted: formatted,
        mod7Ok: false,
        expectedFormatted: expectedFormatted,
        isGreenLight: true,
        carrier: green,
        otherCarrierName: null,
        reason: '第 11 位校验码有误（Mod 7 应为 ' + expectedFormatted + '）'
      };
    }

    return {
      rawToken: token,
      validFormat: true,
      prefix: prefix,
      serial8: digits.slice(3),
      formatted: formatted,
      mod7Ok: true,
      expectedFormatted: expectedFormatted,
      isGreenLight: true,
      carrier: green,
      otherCarrierName: null,
      reason: green.iata + ' ' + green.cn + ' · Mod 7 校验通过'
    };
  }

  function parseBatchAwbInput(rawText) {
    var text = normalizeFullwidthAwbText(rawText).trim();
    if (!text) return { tokens: [], validItems: [], invalidItems: [] };

    // 兼容货代常见写法：172-48291036 / 172 - 48291036 / 172 48291036 / 172-4829 1036 / 172 4829 1036
    var normalized = text
      .replace(/(^|[\n,;/|，；、\s])(\d{3})(?:[ \t]*-[ \t]*|[ \t]+)(\d{4})[ \t]+(\d{4})(?=$|[\n,;/|，；、\s])/g, '$1$2-$3$4')
      .replace(/(^|[\n,;/|，；、\s])(\d{3})(?:[ \t]*-[ \t]*|[ \t]+)(\d{8})(?=$|[\n,;/|，；、\s])/g, '$1$2-$3');

    var rough = normalized
      .split(/[\n,;/|，；、\s]+/)
      .map(function (s) { return s.trim(); })
      .filter(Boolean);

    var seen = {};
    var tokens = [];
    var validItems = [];
    var invalidItems = [];

    rough.forEach(function (tok) {
      var res = validateMawb(tok);
      var dedupKey = res.formatted || tok;
      if (seen[dedupKey]) return;
      seen[dedupKey] = true;
      tokens.push(res);
      if (res.validFormat && res.isGreenLight && res.mod7Ok) {
        validItems.push(res);
      } else {
        invalidItems.push(res);
      }
    });

    if (validItems.length + invalidItems.length !== tokens.length) {
      throw new Error('批量主单解析分母校验失败');
    }

    return {
      tokens: tokens,
      validItems: validItems,
      invalidItems: invalidItems
    };
  }

  function evaluateDualLockState(item) {
    var firstFlt = normalizeFlightNo(item.firstFlight);
    var depFlt = normalizeFlightNo(item.depFlight || item.firstFlight);
    var totalPcs = Math.max(1, Number(item.totalPieces) || 1);
    var depPcs = Number(item.depPieces) || 0;
    var elapsed = Number(item.elapsedSinceAtdMin) || 0;

    if (item.physicalDeparted) {
      if (item.hasDep && depFlt === firstFlt) {
        if (depPcs > 0 && depPcs < totalPcs) {
          var leftPcs = totalPcs - depPcs;
          return {
            state: 'split',
            tone: 'warn',
            badgeText: '分批起飞 (' + depPcs + '/' + totalPcs + ' 件)',
            mailTag: '[分批起飞]',
            flightVerdict: firstFlt + ' 已起飞 · ATD ' + (item.physicalAtd || '已离港'),
            cargoVerdict: '仅飞 ' + depPcs + '/' + totalPcs + ' 件（余 ' + leftPcs + ' 件待配）',
            ruleNote: '当班装机件数少于总单收货件数。'
          };
        }
        return {
          state: 'departed',
          tone: 'ok',
          badgeText: '已起飞',
          mailTag: '[起飞通知]',
          flightVerdict: firstFlt + ' 已起飞 · ATD ' + (item.physicalAtd || '已离港'),
          cargoVerdict: '已出 DEP · ' + firstFlt + '（' + totalPcs + '/' + totalPcs + ' 件已装机）',
          ruleNote: '航班实际起飞且官网已出同航班足额 DEP。'
        };
      }

      if (elapsed >= 120) {
        return {
          state: 'offloaded',
          tone: 'err',
          badgeText: '疑似拉货',
          mailTag: '[拉货提醒]',
          flightVerdict: firstFlt + ' 已起飞 ' + elapsed + ' 分钟 · ATD ' + (item.physicalAtd || '已离港'),
          cargoVerdict: '起飞满 2 小时仍停留在 RCS（无 DEP）',
          ruleNote: '航班起飞超 2 小时官网仍无离港记录，建议核查是否改配。'
        };
      }

      return {
        state: 'pending_dep',
        tone: 'warn',
        badgeText: '待出 DEP',
        mailTag: '[待确认]',
        flightVerdict: firstFlt + ' 已起飞 ' + elapsed + ' 分钟 · ATD ' + (item.physicalAtd || '已离港'),
        cargoVerdict: '已收货进仓 · 等待官网回传 DEP',
        ruleNote: '起飞未满 2 小时，后台继续每 15 分钟复查。'
      };
    }

    return {
      state: 'rcs',
      tone: 'info',
      badgeText: '已进仓待飞',
      mailTag: '[已开始跟进]',
      flightVerdict: firstFlt + ' 未起飞 · ' + (item.physicalEtd ? '预计 ETD ' + item.physicalEtd : '等待起飞'),
      cargoVerdict: (item.hasRcs ? '已收货进仓 (RCS)' : '已订舱') + ' · ' + firstFlt,
      ruleNote: '起飞或异常时将自动发送邮件。'
    };
  }

  function parseRawCargoPayloadDeterministic(rawText) {
    var text = String(rawText || '').trim();
    if (!text) {
      throw new Error('请输入有效的航司原始运单报文文本。');
    }

    var mawbMatch = text.match(/\b(172|176|235|297|936)[-\s]?(\d{8})\b/);
    if (!mawbMatch) {
      var anyMawb = text.match(/\b(\d{3})[-\s]?(\d{8})\b/);
      if (anyMawb) {
        var chk = validateMawb(anyMawb[1] + anyMawb[2]);
        throw new Error(chk.reason || '该主单前缀暂不在支持范围内。');
      }
      throw new Error('未识别到支持航司（172 / 176 / 235 / 297 / 936）的 11 位主单号。');
    }

    var fullDigits = mawbMatch[1] + mawbMatch[2];
    var mawbCheck = validateMawb(fullDigits);
    var carrier = GREEN_CARRIERS[mawbMatch[1]];

    var originMatch = text.match(/Origin:\s*([A-Z]{3})/i);
    var transitMatch = text.match(/Transit:\s*([A-Z]{3})/i);
    var destMatch = text.match(/Destination:\s*([A-Z]{3})/i);
    var route = [];
    if (originMatch && destMatch) {
      route.push(originMatch[1].toUpperCase());
      if (transitMatch) route.push(transitMatch[1].toUpperCase());
      route.push(destMatch[1].toUpperCase());
    } else {
      var arrowRoute = text.match(/\b([A-Z]{3})\s*(?:->|→|-)\s*([A-Z]{3})(?:\s*(?:->|→|-)\s*([A-Z]{3}))?\b/);
      route = arrowRoute ? [arrowRoute[1], arrowRoute[2]].concat(arrowRoute[3] ? [arrowRoute[3]] : []) : ['HKG', 'LUX'];
    }

    var totalMatch = text.match(/(?:Total Consignment|RCS[^:\n]*:[^,\n]*,)\s*(\d+)\s*PCS\s*\/\s*([\d.]+)\s*KG/i) ||
      text.match(/(\d+)\s*PCS\s*\/\s*([\d.]+)\s*KG/i);
    var totalPieces = totalMatch ? Number(totalMatch[1]) : 1;
    var weightKg = totalMatch ? Number(totalMatch[2]) : 500;

    var fltRegex = new RegExp('\\b(' + carrier.iata + '\\d{2,4})\\b', 'gi');
    var fltHits = [];
    var fm;
    while ((fm = fltRegex.exec(text)) !== null) {
      var fUp = fm[1].toUpperCase();
      if (fltHits.indexOf(fUp) === -1) fltHits.push(fUp);
    }
    var firstFlight = fltHits[0] || (carrier.iata + '9001');
    var secondFlight = fltHits[1] || '';
    var secondStatus = /Queued/i.test(text) ? 'Queued' : (/Confirmed/i.test(text) && secondFlight ? 'Confirmed' : '');

    var hasRcs = /\bRCS\b|Received from Shipper|Freight Accepted|Freight Received/i.test(text);
    var depLineMatch = text.match(/\bDEP\b[^\n]*/i);
    var hasDep = Boolean(depLineMatch) && !/No MAN or DEP/i.test(text);
    var depPieces = 0;
    var depFlight = '';
    if (hasDep && depLineMatch) {
      var depLine = depLineMatch[0];
      var dpMatch = depLine.match(/(\d+)\s*PCS/i);
      depPieces = dpMatch ? Number(dpMatch[1]) : totalPieces;
      var dfMatch = depLine.match(/\b([A-Z0-9]{2}\d{2,4})\b/i);
      depFlight = dfMatch ? dfMatch[1].toUpperCase() : firstFlight;
    }

    var physicalDeparted = /actual takeoff\s*\(ATD\)/i.test(text) && !/Not Departed/i.test(text);
    var atdMatch = text.match(/ATD\)?\s*(\d{2}\/\d{2}\s+\d{2}:\d{2})/i);
    var etdMatch = text.match(/ETD\s*(\d{2}\/\d{2}\s+\d{2}:\d{2})/i);
    var elapsedMatch = text.match(/elapsed\s+(\d+)\s*min/i);
    var elapsedSinceAtdMin = elapsedMatch ? Number(elapsedMatch[1]) : (physicalDeparted ? 60 : 0);

    var isSplitShipment = hasDep && depPieces > 0 && depPieces < totalPieces;
    var summaryParts = [];
    if (hasRcs) {
      summaryParts.push(route[0] + ' 货站已收运 ' + totalPieces + ' 件 / ' + weightKg + ' KG');
    }
    if (hasDep) {
      if (isSplitShipment) {
        summaryParts.push('首段 ' + depFlight + ' 仅刷出 ' + depPieces + ' 件 DEP 离港，余 ' + (totalPieces - depPieces) + ' 件滞留 ' + route[0] + ' 待改配');
      } else {
        summaryParts.push('首段 ' + depFlight + ' 已刷出 ' + depPieces + '/' + totalPieces + ' 件足额 DEP 离港（件重分母闭合）');
      }
    } else if (physicalDeparted) {
      summaryParts.push('物理航班 ' + firstFlight + ' 已起飞 ' + elapsedSinceAtdMin + ' 分钟，官网暂未见 DEP 报文');
    } else {
      summaryParts.push('官网已返回预订首段航班 ' + firstFlight + '，正等待起飞');
    }
    if (secondFlight) {
      summaryParts.push('二程 ' + secondFlight + (secondStatus === 'Queued' ? ' 处于 Queued 排队中' : ' 已确认衔接'));
    }

    var parsed = {
      mawb: mawbCheck.formatted,
      mod7Valid: mawbCheck.mod7Ok,
      carrierCode: carrier.iata,
      route: route,
      totalPieces: totalPieces,
      weightKg: weightKg,
      firstFlight: firstFlight,
      secondFlight: secondFlight,
      secondStatus: secondStatus,
      physicalDeparted: physicalDeparted,
      physicalAtd: atdMatch ? atdMatch[1] : '',
      physicalEtd: etdMatch ? etdMatch[1] : '',
      elapsedSinceAtdMin: elapsedSinceAtdMin,
      hasRcs: hasRcs,
      hasDep: hasDep,
      depFlight: depFlight,
      depPieces: depPieces,
      isSplitShipment: isSplitShipment,
      sentAt: '12/19 18:25 (东八区)',
      summaryCn: summaryParts.join('；') + '。'
    };

    return {
      parsed: parsed,
      verdict: evaluateDualLockState(parsed),
      engine: 'deterministic-local-v3'
    };
  }

  function escapeHtml(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function buildPureOperationalEmailHtml(item, toEmail) {
    var verdict = evaluateDualLockState(item);
    var carrier = CARRIER_BY_IATA[item.carrierCode] || GREEN_CARRIERS['172'];
    var routeStr = (item.route || []).join(' -> ');
    var recipient = toEmail || 'ops@forwarder.com';
    var subject = verdict.mailTag + ' ' + item.mawb + ' (' + routeStr + ') ' + item.firstFlight + ' ' + verdict.badgeText;

    return (
      '<div class="tk-mail-header">' +
        '<div class="tk-mail-meta-row">' +
          '<span><strong>发件人：</strong>空运起飞通知 &lt;notify@track.fengruizhi.cc&gt;</span>' +
          '<span><strong>时间：</strong>' + escapeHtml(item.sentAt || '12/19 18:20 (东八区)') + '</span>' +
        '</div>' +
        '<div class="tk-mail-meta-row">' +
          '<span><strong>收件人：</strong>' + escapeHtml(recipient) + '</span>' +
          '<span class="tk-state-badge tone-' + escapeHtml(verdict.tone) + '">' + escapeHtml(verdict.badgeText) + '</span>' +
        '</div>' +
        '<div class="tk-mail-subject">邮件主题：' + escapeHtml(subject) + '</div>' +
      '</div>' +
      '<div class="tk-mail-body">' +
        '<div class="tk-mail-dual-grid">' +
          '<div class="tk-mail-col">' +
            '<span class="tk-mail-col-label">航班动态</span>' +
            '<span class="tk-mail-col-val">' + escapeHtml(verdict.flightVerdict) + '</span>' +
          '</div>' +
          '<div class="tk-mail-col">' +
            '<span class="tk-mail-col-label">运单状态</span>' +
            '<span class="tk-mail-col-val tone-' + escapeHtml(verdict.tone) + '">' + escapeHtml(verdict.cargoVerdict) + '</span>' +
          '</div>' +
        '</div>' +
        '<table class="tk-mail-table" aria-label="运单状态明细">' +
          '<tbody>' +
            '<tr><th>主单号与航司</th><td><strong>' + escapeHtml(item.mawb) + '</strong> · ' + escapeHtml(carrier.cn) + ' (' + escapeHtml(carrier.iata) + ')</td></tr>' +
            '<tr><th>航线与件重</th><td><code>' + escapeHtml(routeStr) + '</code> · 总单 ' + escapeHtml(item.totalPieces) + ' 件 / ' + escapeHtml(item.weightKg) + ' KG' + (item.secondFlight ? '（二程 <code>' + escapeHtml(item.secondFlight) + '</code> ' + escapeHtml(item.secondStatus || '衔接') + '）' : '') + '</td></tr>' +
            '<tr><th>状态说明</th><td>' + escapeHtml(item.summaryCn || verdict.ruleNote) + '</td></tr>' +
          '</tbody>' +
        '</table>' +
        '<div class="tk-mail-pure-foot">' +
          '<div class="tk-mail-pure-links">' +
            '<a href="' + escapeHtml(carrier.page) + '">查看站内 ' + escapeHtml(carrier.iata) + ' 时刻专馆 →</a>' +
            '<a href="' + escapeHtml(carrier.portalUrl) + '" target="_blank" rel="noopener noreferrer">直达 ' + escapeHtml(carrier.portalName) + ' ↗</a>' +
          '</div>' +
        '</div>' +
      '</div>'
    );
  }

  function initBrowserUi() {
    if (typeof document === 'undefined') return;
    var form = document.getElementById('tk-delegate-form');
    if (!form) return;

    if (typeof HTMLDialogElement !== 'undefined' && !('closedBy' in HTMLDialogElement.prototype)) {
      Array.prototype.slice.call(document.querySelectorAll('dialog[closedby="any"]')).forEach(function (dlg) {
        dlg.addEventListener('click', function (ev) {
          if (ev.target !== dlg) return;
          var r = dlg.getBoundingClientRect();
          var inside = r.top <= ev.clientY && ev.clientY <= r.top + r.height &&
                       r.left <= ev.clientX && ev.clientX <= r.left + r.width;
          if (!inside) dlg.close();
        });
      });
    }

    var isLocalPreview = typeof window !== 'undefined' && window.location.protocol === 'file:';
    var isHttpMode = typeof window !== 'undefined' && /^https?:$/i.test(window.location.protocol);

    // 同步移动端导航右侧渐变遮罩
    (function bindNavScrollMask() {
      var nav = document.querySelector('.site-nav');
      if (!nav) return;
      var syncMask = function () {
        var atEnd = nav.scrollWidth <= nav.clientWidth + 3 || nav.scrollLeft + nav.clientWidth >= nav.scrollWidth - 4;
        nav.classList.toggle('is-at-end', atEnd);
      };
      nav.addEventListener('scroll', syncMask, { passive: true });
      window.addEventListener('resize', syncMask);
      syncMask();
    })();

    var STORAGE_QUOTA_KEY = 'frz_track_daily_v2';
    var store = {
      dayKey: getTodayUtc8Key(),
      verifiedEmails: {},
      usageByEmail: {},
      lastEmail: ''
    };
    try {
      var rawStore = localStorage.getItem(STORAGE_QUOTA_KEY);
      if (rawStore) {
        var parsedStore = JSON.parse(rawStore);
        if (parsedStore && typeof parsedStore === 'object') {
          if (parsedStore.dayKey === getTodayUtc8Key()) {
            store = Object.assign(store, parsedStore);
          } else {
            store.verifiedEmails = {};
            store.lastEmail = parsedStore.lastEmail || '';
            store.lastCompany = parsedStore.lastCompany || '';
          }
        }
      }
    } catch (e) {
      // Ignore private mode errors
    }
    // 生产 HTTP 模式下始终以服务端 24h HttpOnly 签名会话为准，不轻信旧 localStorage verified 缓存
    if (isHttpMode) {
      store.verifiedEmails = {};
    }

    var els = {
      quotaBadge: document.getElementById('tk-quota-badge'),
      resetDaily: document.getElementById('tk-reset-daily'),
      awbTextarea: document.getElementById('tk-awb-textarea'),
      validCount: document.getElementById('tk-valid-count'),
      tokenFeedback: document.getElementById('tk-token-feedback'),
      emailInput: document.getElementById('tk-email-input'),
      emailErr: document.getElementById('tk-email-err'),
      sendOtpBtn: document.getElementById('tk-send-otp-btn'),
      otpFieldWrap: document.getElementById('tk-otp-field-wrap'),
      otpHint: document.getElementById('tk-otp-hint'),
      otpInput: document.getElementById('tk-otp-input'),
      verifiedPill: document.getElementById('tk-verified-pill'),
      verifiedText: document.getElementById('tk-verified-text'),
      switchEmailBtn: document.getElementById('tk-switch-email-btn'),
      companyInput: document.getElementById('tk-company-input'),
      hpInput: form.querySelector('input[name="_hp"]'),
      submitBtn: document.getElementById('tk-submit-btn'),
      clearBtn: document.getElementById('tk-clear-btn'),
      receiptBox: document.getElementById('tk-receipt-box'),
      staticMailWindow: document.getElementById('tk-static-mail-window'),
      baselineDialog: document.getElementById('tk-baseline-dialog'),
      baselineBody: document.getElementById('tk-baseline-body')
    };

    if (store.lastEmail) {
      els.emailInput.value = store.lastEmail;
    }
    if (store.lastCompany && els.companyInput) {
      els.companyInput.value = store.lastCompany;
    }

    var lastAcceptedBatch = null;
    var otpCountdownTimer = null;
    var otpSentToEmail = '';
    var localDemoOtp = '618402';
    var isSubmitting = false;

    function syncEmailErrorState(showWhenInvalid) {
      if (!els.emailInput || !els.emailErr) return;
      var val = els.emailInput.value.trim();
      var bad = Boolean(val) && !els.emailInput.checkValidity();
      if (showWhenInvalid) {
        els.emailInput.classList.toggle('user-invalid-fallback', bad);
        els.emailErr.classList.toggle('is-visible', bad);
      } else if (!bad) {
        els.emailInput.classList.remove('user-invalid-fallback');
        els.emailErr.classList.remove('is-visible');
      }
    }

    function setSubmitLoading(loading) {
      isSubmitting = Boolean(loading);
      if (!els.submitBtn) return;
      els.submitBtn.disabled = isSubmitting;
      els.submitBtn.textContent = isSubmitting ? '正在提交主单…' : '开启起飞通知（发至邮箱）→';
    }

    function clearOtpTimer() {
      if (otpCountdownTimer) {
        clearInterval(otpCountdownTimer);
        otpCountdownTimer = null;
      }
      if (els.sendOtpBtn) {
        els.sendOtpBtn.disabled = false;
        els.sendOtpBtn.textContent = '获取验证码';
      }
    }

    function startOtpCountdown(sec) {
      clearOtpTimer();
      var left = sec;
      els.sendOtpBtn.disabled = true;
      els.sendOtpBtn.textContent = left + 's 后重发';
      otpCountdownTimer = setInterval(function () {
        left -= 1;
        if (left <= 0) {
          clearOtpTimer();
        } else {
          els.sendOtpBtn.textContent = left + 's 后重发';
        }
      }, 1000);
    }

    function persistStore() {
      try {
        store.dayKey = getTodayUtc8Key();
        localStorage.setItem(STORAGE_QUOTA_KEY, JSON.stringify(store));
      } catch (e) {
        // ignore
      }
    }

    function getRemainingForEmail(email) {
      var key = String(email || '').trim().toLowerCase();
      if (!key) return DAILY_LIMIT_PER_EMAIL;
      var used = Number(store.usageByEmail[key]) || 0;
      return Math.max(0, DAILY_LIMIT_PER_EMAIL - used);
    }

    function syncEmailVerificationUi() {
      var email = els.emailInput.value.trim().toLowerCase();
      var isVerified = Boolean(email && store.verifiedEmails[email]);
      if (isVerified) {
        els.otpFieldWrap.hidden = true;
        els.sendOtpBtn.hidden = true;
        els.emailInput.readOnly = true;
        els.verifiedPill.hidden = false;
        els.verifiedText.textContent = '当前浏览器已通过验证（24 小时免输码 · 今日剩余 ' + getRemainingForEmail(email) + '/' + DAILY_LIMIT_PER_EMAIL + ' 票）';
      } else {
        els.otpFieldWrap.hidden = false;
        els.sendOtpBtn.hidden = false;
        els.emailInput.readOnly = false;
        els.verifiedPill.hidden = true;
      }
    }

    function updateQuotaBadge() {
      var email = els.emailInput.value.trim().toLowerCase();
      var remain = getRemainingForEmail(email);
      var isVerified = Boolean(email && store.verifiedEmails[email]);
      var usedAny = Object.keys(store.usageByEmail).some(function (k) { return store.usageByEmail[k] > 0; });
      // 仅本地 file:/// 离线预览允许显示「重置今日额度」演示按钮，线上生产环境永远隐藏
      els.resetDaily.hidden = !(isLocalPreview && usedAny);
      syncEmailVerificationUi();

      if (!email) {
        els.quotaBadge.className = 'tk-quota-badge';
        els.quotaBadge.textContent = '单邮箱每日限 ' + DAILY_LIMIT_PER_EMAIL + ' 票 · 今日剩余 ' + DAILY_LIMIT_PER_EMAIL + ' / ' + DAILY_LIMIT_PER_EMAIL + ' 票';
        return;
      }
      if (remain === 0) {
        els.quotaBadge.className = 'tk-quota-badge is-full';
        els.quotaBadge.textContent = email + ' · 今日额度已满 (0 / ' + DAILY_LIMIT_PER_EMAIL + ' 票，00:00 重置)';
        return;
      }
      els.quotaBadge.className = 'tk-quota-badge' + (isVerified ? ' is-verified' : '');
      els.quotaBadge.textContent = (isVerified ? '24h 已验证会话 · ' : '待验证码确认 · ') + '今日剩余 ' + remain + ' / ' + DAILY_LIMIT_PER_EMAIL + ' 票';
    }

    function renderLiveTokens() {
      var res = parseBatchAwbInput(els.awbTextarea.value);
      els.validCount.textContent = '已通过校验 ' + res.validItems.length + ' 票';

      if (res.tokens.length === 0) {
        els.tokenFeedback.innerHTML = '<span style="color:var(--muted);">输入单号后自动识别航司前缀（支持 172 · 176 · 235 · 297 · 936 等等航司）并核验第 11 位 Mod 7 校验码，但是<strong style="color:var(--status-err);font-weight:700;">目前暂时不支持中国大陆航司</strong>。</span>';
        return res;
      }

      els.tokenFeedback.innerHTML = res.tokens.map(function (tok) {
        if (tok.validFormat && tok.isGreenLight && tok.mod7Ok) {
          return (
            '<div class="tk-token-item">' +
              '<code>' + escapeHtml(tok.formatted) + '</code>' +
              '<span class="tk-tok-ok">' + escapeHtml(tok.reason) + '</span>' +
            '</div>'
          );
        }
        var fixBtnHtml = (tok.validFormat && tok.isGreenLight && !tok.mod7Ok)
          ? ' <button type="button" class="tk-btn-ghost" style="min-height:26px;padding:1px 8px;" data-fix-from="' + escapeHtml(tok.rawToken) + '" data-fix-to="' + escapeHtml(tok.expectedFormatted) + '">修正为 ' + escapeHtml(tok.expectedFormatted) + '</button>'
          : '';
        return (
          '<div class="tk-token-item">' +
            '<code>' + escapeHtml(tok.formatted || tok.rawToken) + '</code>' +
            '<span class="tk-tok-err">' + escapeHtml(tok.reason) + fixBtnHtml + '</span>' +
          '</div>'
        );
      }).join('');

      return res;
    }

    els.tokenFeedback.addEventListener('click', function (ev) {
      var btn = ev.target.closest('button[data-fix-to]');
      if (!btn) return;
      var fromRaw = btn.getAttribute('data-fix-from');
      var toFixed = btn.getAttribute('data-fix-to');
      var from = validateMawb(fromRaw);
      var normalizedBox = normalizeFullwidthAwbText(els.awbTextarea.value);
      els.awbTextarea.value = normalizedBox.replace(
        /(^|[\n,;\/|，；、\s])(\d{3}(?:[ \t]*-[ \t]*|[ \t]+)\d{4}[ \t]+\d{4}|\d{3}(?:[ \t]*-[ \t]*|[ \t]+)\d{8}|\d{11})(?=$|[\n,;\/|，；、\s])/g,
        function (whole, sep, token) {
          return validateMawb(token).formatted === from.formatted ? sep + toFixed : whole;
        }
      );
      els.receiptBox.hidden = true;
      renderLiveTokens();
    });

    els.awbTextarea.addEventListener('input', function () {
      els.receiptBox.hidden = true;
      renderLiveTokens();
    });
    els.emailInput.addEventListener('input', function () {
      els.otpHint.textContent = '验证后本机 24h 免输码';
      els.otpHint.style.color = 'var(--muted)';
      els.receiptBox.hidden = true;
      syncEmailErrorState(false);
      updateQuotaBadge();
    });
    els.emailInput.addEventListener('blur', function () {
      syncEmailErrorState(true);
    });

    els.switchEmailBtn.addEventListener('click', function () {
      var cur = els.emailInput.value.trim().toLowerCase();
      if (cur) delete store.verifiedEmails[cur];
      store.lastEmail = '';
      persistStore();
      clearOtpTimer();
      els.emailInput.value = '';
      els.otpInput.value = '';
      els.otpHint.textContent = '验证后本机 24h 免输码';
      els.otpHint.style.color = 'var(--muted)';
      els.receiptBox.hidden = true;
      syncEmailErrorState(false);
      if (isHttpMode) {
        fetch('/api/track-submit', {
          method: 'POST',
          credentials: 'same-origin',
          headers: { 'Content-Type': 'application/json', 'X-FRZ-Client': 'track-web' },
          body: JSON.stringify({ action: 'logout' })
        }).catch(function () {});
      }
      updateQuotaBadge();
      els.emailInput.focus();
    });

    els.sendOtpBtn.addEventListener('click', function () {
      var emailKey = els.emailInput.value.trim().toLowerCase();
      if (!els.emailInput.checkValidity() || !emailKey) {
        syncEmailErrorState(true);
        showErrorReceipt('请先输入有效的邮箱地址，再点击「获取验证码」。');
        els.emailInput.focus();
        return;
      }

      if (isHttpMode) {
        els.sendOtpBtn.disabled = true;
        els.sendOtpBtn.textContent = '发送中...';
        fetch('/api/track-submit', {
          method: 'POST',
          credentials: 'same-origin',
          headers: { 'Content-Type': 'application/json', 'X-FRZ-Client': 'track-web' },
          body: JSON.stringify({
            action: 'send_otp',
            email: emailKey,
            companyNote: els.companyInput ? els.companyInput.value.trim() : '',
            _hp: els.hpInput ? els.hpInput.value : ''
          })
        }).then(function (r) { return r.json(); })
          .then(function (d) {
            if (!d || !d.ok) {
              clearOtpTimer();
              showErrorReceipt((d && d.error) || '验证码发送失败，请稍后重试。');
              return;
            }
            if (d.alreadyVerified) {
              store.verifiedEmails[emailKey] = true;
              store.lastEmail = emailKey;
              if (typeof d.remainAfter === 'number') {
                store.usageByEmail[emailKey] = Math.max(0, DAILY_LIMIT_PER_EMAIL - d.remainAfter);
              }
              persistStore();
              clearOtpTimer();
              updateQuotaBadge();
              els.receiptBox.className = 'tk-receipt-box';
              els.receiptBox.textContent = '当前浏览器 24 小时会话有效，无需重复输入验证码，可直接提交主单。';
              els.receiptBox.hidden = false;
              return;
            }
            otpSentToEmail = emailKey;
            startOtpCountdown(60);
            els.otpHint.textContent = '验证码已发至邮箱，15 分钟内有效';
            els.otpHint.style.color = 'var(--status-ok)';
            els.receiptBox.hidden = true;
            els.otpInput.focus();
          }).catch(function () {
            clearOtpTimer();
            showErrorReceipt('连接发信接口失败，请检查网络后重试。');
          });
        return;
      }

      // 本地 file:/// 离线预览模式
      otpSentToEmail = emailKey;
      startOtpCountdown(60);
      els.otpHint.textContent = '本地预览测试码：' + localDemoOtp;
      els.otpHint.style.color = 'var(--accent)';
      els.otpInput.value = localDemoOtp;
      els.receiptBox.className = 'tk-receipt-box';
      els.receiptBox.textContent = '本地离线预览：已模拟向 ' + emailKey + ' 发送 6 位验证码 ' + localDemoOtp + '（已自动填入），上线后将由 notify@track.fengruizhi.cc 真实发信并签发 24h 安全会话。';
      els.receiptBox.hidden = false;
    });

    els.clearBtn.addEventListener('click', function () {
      els.awbTextarea.value = '';
      els.otpInput.value = '';
      els.receiptBox.hidden = true;
      renderLiveTokens();
    });

    els.resetDaily.addEventListener('click', function () {
      if (!isLocalPreview) return;
      store.usageByEmail = {};
      persistStore();
      updateQuotaBadge();
      els.receiptBox.className = 'tk-receipt-box';
      els.receiptBox.textContent = '本地离线预览：已重置演示额度。';
      els.receiptBox.hidden = false;
    });

    function showErrorReceipt(msg) {
      els.receiptBox.className = 'tk-receipt-box is-err';
      els.receiptBox.textContent = msg;
      els.receiptBox.hidden = false;
    }

    function finalizeAcceptedDelegation(emailKey, validItems, serverRemain, newlyAcceptedCount, alreadyTrackedCount) {
      var usedBefore = Number(store.usageByEmail[emailKey]) || 0;
      if (typeof serverRemain === 'number') {
        store.usageByEmail[emailKey] = Math.max(0, DAILY_LIMIT_PER_EMAIL - serverRemain);
      } else {
        store.usageByEmail[emailKey] = usedBefore + validItems.length;
      }
      store.verifiedEmails[emailKey] = true;
      store.lastEmail = emailKey;
      if (els.companyInput && els.companyInput.value.trim()) {
        store.lastCompany = els.companyInput.value.trim();
      }
      persistStore();
      clearOtpTimer();
      updateQuotaBadge();

      var remainAfter = getRemainingForEmail(emailKey);
      var maskedList = validItems.map(function (it) {
        return maskMawbForWebReceipt(it.formatted) + ' (' + it.carrier.iata + ')';
      }).join('、');

      lastAcceptedBatch = {
        email: emailKey,
        items: validItems,
        remainAfter: remainAfter
      };

      els.awbTextarea.value = '';
      els.otpInput.value = '';
      renderLiveTokens();

      var countLead = '已提交 ' + validItems.length + ' 票运单';
      if (typeof alreadyTrackedCount === 'number' && alreadyTrackedCount > 0) {
        if (newlyAcceptedCount === 0) {
          countLead = '该 ' + validItems.length + ' 票运单今日已在跟进队列中（未重复扣减额度）';
        } else {
          countLead = '本次新增 ' + newlyAcceptedCount + ' 票运单（另 ' + alreadyTrackedCount + ' 票今日已在队列中）';
        }
      }

      els.receiptBox.className = 'tk-receipt-box';
      els.receiptBox.innerHTML =
        '<div><strong>' + escapeHtml(countLead) + '：</strong><code>' + escapeHtml(maskedList) + '</code></div>' +
        '<div>接收邮箱 <strong>' + escapeHtml(emailKey) + '</strong> 今日剩余额度 <strong>' + remainAfter + ' / ' + DAILY_LIMIT_PER_EMAIL + ' 票</strong>（本机 24 小时内免重输验证码），起飞或异常时将发送邮件通知。</div>' +
        '<div><button type="button" id="tk-open-baseline-mail" class="tk-btn-secondary">查看《运单跟进已开启》邮件示例 →</button></div>';
      els.receiptBox.hidden = false;

      var openBtn = document.getElementById('tk-open-baseline-mail');
      if (openBtn) {
        openBtn.addEventListener('click', function () {
          openBaselineDialog(lastAcceptedBatch);
        });
      }
    }

    function openBaselineDialog(batch) {
      if (!batch || !batch.items || !batch.items.length) return;
      var first = batch.items[0];
      var demoBaselineItem = {
        mawb: first.formatted,
        carrierCode: first.carrier.iata,
        route: ['HKG', first.carrier.iata === 'CV' ? 'LUX' : (first.carrier.iata === 'EK' ? 'DWC' : (first.carrier.iata === 'TK' ? 'IST' : (first.carrier.iata === 'CI' ? 'TPE' : 'LEJ')))],
        totalPieces: 4,
        weightKg: 1250,
        firstFlight: first.carrier.iata + '901',
        secondFlight: '',
        secondStatus: '',
        physicalDeparted: false,
        physicalEtd: '今日排班待飞',
        elapsedSinceAtdMin: 0,
        hasRcs: true,
        hasDep: false,
        sentAt: '受理后自动投递',
        summaryCn: '已接入 15 分钟定时核查队列（本邮箱今日已提交 ' + batch.items.length + ' 票，剩余额度 ' + batch.remainAfter + '/10 票）。后续起飞或异常将自动发送邮件。'
      };
      els.baselineBody.innerHTML = '<div class="tk-mail-window">' + buildPureOperationalEmailHtml(demoBaselineItem, batch.email) + '</div>';
      if (typeof els.baselineDialog.showModal === 'function') {
        els.baselineDialog.showModal();
      }
    }

    form.addEventListener('submit', function (ev) {
      ev.preventDefault();
      if (isSubmitting) return;

      var parsed = renderLiveTokens();
      if (parsed.tokens.length === 0) {
        showErrorReceipt('请先输入至少 1 票 11 位主单号。');
        els.awbTextarea.focus();
        return;
      }
      if (parsed.invalidItems.length > 0) {
        showErrorReceipt('存在 ' + parsed.invalidItems.length + ' 票未通过校验或暂不支持的单号，请先修正或移除红色项后再提交。');
        els.awbTextarea.focus();
        return;
      }
      var emailKey = els.emailInput.value.trim().toLowerCase();
      if (!els.emailInput.checkValidity() || !emailKey) {
        syncEmailErrorState(true);
        showErrorReceipt('请输入有效的邮箱地址以接收通知。');
        els.emailInput.focus();
        return;
      }

      var isAlreadyVerified = Boolean(store.verifiedEmails[emailKey]);
      var otpVal = els.otpInput.value.trim();

      if (!isAlreadyVerified && !/^\d{6}$/.test(otpVal)) {
        showErrorReceipt('请先点击「获取验证码」并输入邮箱收到的 6 位数字验证码（验证后本机 24h 免重输）。');
        els.otpInput.focus();
        return;
      }

      var remain = getRemainingForEmail(emailKey);
      if (isLocalPreview && parsed.validItems.length > remain) {
        showErrorReceipt('超出单邮箱每日 10 票限额：该邮箱今日剩余 ' + remain + ' / ' + DAILY_LIMIT_PER_EMAIL + ' 票，本次提交了 ' + parsed.validItems.length + ' 票。');
        return;
      }

      if (isHttpMode) {
        setSubmitLoading(true);
        fetch('/api/track-submit', {
          method: 'POST',
          credentials: 'same-origin',
          headers: { 'Content-Type': 'application/json', 'X-FRZ-Client': 'track-web' },
          body: JSON.stringify({
            action: 'submit',
            email: emailKey,
            companyNote: els.companyInput ? els.companyInput.value.trim() : '',
            mawbText: els.awbTextarea.value,
            otpCode: isAlreadyVerified ? '' : otpVal,
            _hp: els.hpInput ? els.hpInput.value : ''
          })
        }).then(function (r) { return r.json(); })
          .then(function (d) {
            setSubmitLoading(false);
            if (!d || !d.ok) {
              if (d && d.requireOtp) {
                delete store.verifiedEmails[emailKey];
                persistStore();
                updateQuotaBadge();
              }
              if (d && typeof d.remainAfter === 'number') {
                store.usageByEmail[emailKey] = Math.max(0, DAILY_LIMIT_PER_EMAIL - d.remainAfter);
                persistStore();
                updateQuotaBadge();
              }
              showErrorReceipt((d && d.error) || '提交未成功，请稍后重试。');
              return;
            }
            finalizeAcceptedDelegation(emailKey, parsed.validItems, d.remainAfter, d.newlyAcceptedCount, d.alreadyTrackedCount);
          }).catch(function () {
            setSubmitLoading(false);
            showErrorReceipt('连接收单服务失败，请检查网络后重试。');
          });
        return;
      }

      // 本地 file:/// 预览校验
      if (!isAlreadyVerified) {
        if (otpSentToEmail !== emailKey) {
          showErrorReceipt('请先点击邮箱右侧的「获取验证码」按钮。');
          els.sendOtpBtn.focus();
          return;
        }
        if (otpVal !== localDemoOtp) {
          showErrorReceipt('6 位验证码不正确，本地预览请输入 ' + localDemoOtp + '。');
          els.otpInput.focus();
          return;
        }
      }

      finalizeAcceptedDelegation(emailKey, parsed.validItems);
    });

    // 页面初始化：HTTP 环境下静默校验本机是否持有有效 24h HttpOnly 签名 Cookie
    if (isHttpMode) {
      fetch('/api/track-submit', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json', 'X-FRZ-Client': 'track-web' },
        body: JSON.stringify({ action: 'session' })
      }).then(function (r) { return r.ok ? r.json() : null; })
        .then(function (d) {
          if (d && d.ok && d.authenticated && d.email) {
            store.verifiedEmails[d.email] = true;
            store.lastEmail = d.email;
            if (typeof d.remainAfter === 'number') {
              store.usageByEmail[d.email] = Math.max(0, DAILY_LIMIT_PER_EMAIL - d.remainAfter);
            }
            els.emailInput.value = d.email;
            persistStore();
            updateQuotaBadge();
          }
        }).catch(function () {});
    }

    function renderStaticSampleEmail(sampleKey) {
      var tpl = STATIC_MAIL_TEMPLATES[sampleKey] || STATIC_MAIL_TEMPLATES.departed;
      els.staticMailWindow.innerHTML = buildPureOperationalEmailHtml(tpl, 'ops@forwarder.com');
      Array.prototype.slice.call(document.querySelectorAll('[data-mail-sample]')).forEach(function (tab) {
        var active = tab.getAttribute('data-mail-sample') === sampleKey;
        tab.classList.toggle('is-active', active);
        tab.setAttribute('aria-selected', active ? 'true' : 'false');
      });
    }

    Array.prototype.slice.call(document.querySelectorAll('[data-mail-sample]')).forEach(function (tab) {
      tab.addEventListener('click', function () {
        renderStaticSampleEmail(tab.getAttribute('data-mail-sample'));
      });
    });

    updateQuotaBadge();
    renderStaticSampleEmail('departed');
  }

  if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', initBrowserUi);
    } else {
      initBrowserUi();
    }
  }

  return {
    DAILY_LIMIT_PER_EMAIL: DAILY_LIMIT_PER_EMAIL,
    GREEN_CARRIERS: GREEN_CARRIERS,
    STATIC_MAIL_TEMPLATES: STATIC_MAIL_TEMPLATES,
    getTodayUtc8Key: getTodayUtc8Key,
    maskMawbForWebReceipt: maskMawbForWebReceipt,
    normalizeFlightNo: normalizeFlightNo,
    validateMawb: validateMawb,
    parseBatchAwbInput: parseBatchAwbInput,
    evaluateDualLockState: evaluateDualLockState,
    parseRawCargoPayloadDeterministic: parseRawCargoPayloadDeterministic,
    buildPureOperationalEmailHtml: buildPureOperationalEmailHtml
  };
});
