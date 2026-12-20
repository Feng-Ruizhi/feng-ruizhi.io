(function (root) {
  'use strict';

  // Strictly monotonic by bubble charge ratio (20% -> 30% -> 33.33% -> 40% -> 50% -> 60% -> 70% -> 100% baseline)
  const methods = [
    ['分8成', 0.2],
    ['分7成', 0.3],
    ['分2/3 VOL', 1 / 3],
    ['分6成', 0.4],
    ['分1/2 VOL', 0.5],
    ['分4成', 0.6],
    ['分3成', 0.7],
    ['不分泡基准', 1]
  ];

  const ADDON_BASIS_LABELS = {
    volume: '按不分泡计费重（实重与体积重取大）',
    shared: '同分泡计费重',
    gross: '按实重'
  };

  const VOL_STANDARD_LABELS = {
    '167': 'CBM × 167（市场庄家口径）',
    '6000': 'L×W×H÷6000（IATA 主单 166.67 + 0.5kg 进位）'
  };

  const TIER_BRACKETS = [
    { key: 'n', label: 'N (<45kg)', minKg: 0, maxKg: 45 },
    { key: '45', label: '+45kg', minKg: 45, maxKg: 100 },
    { key: '100', label: '+100kg', minKg: 100, maxKg: 300 },
    { key: '300', label: '+300kg', minKg: 300, maxKg: 500 },
    { key: '500', label: '+500kg', minKg: 500, maxKg: 1000 },
    { key: '1000', label: '+1000kg', minKg: 1000, maxKg: Infinity }
  ];

  function cleanNum(v) {
    const n = Number(v);
    return Number.isFinite(n) ? Number(n.toFixed(12)) : 0;
  }

  const presets = {
    ecommerce: { gross: '320', cbm: '4.5', rate: '28', addon: '1.5' },
    general: { gross: '500', cbm: '6', rate: '32', addon: '0' },
    heavy: { gross: '1200', cbm: '4', rate: '25', addon: '0' }
  };

  function normalizeAddonBasis(addonBasis) {
    return Object.prototype.hasOwnProperty.call(ADDON_BASIS_LABELS, addonBasis) ? addonBasis : 'volume';
  }

  function normalizeVolStandard(std) {
    return String(std) === '6000' ? '6000' : '167';
  }

  function roundHalfKg(w) {
    return Math.ceil((w - 1e-9) * 2) / 2;
  }

  function calculate(gross, cbm, rate, addon, addonBasisOrOpts) {
    if (![gross, cbm, rate, addon].every(Number.isFinite) || gross <= 0 || cbm <= 0 || rate <= 0 || addon < 0) {
      throw new Error('请填写大于 0 的实重、体积与单价，附加单价须为 0 或正数。');
    }
    let basisKey = 'volume';
    let volStandard = '167';
    let customRatio = null;
    if (typeof addonBasisOrOpts === 'string') {
      basisKey = normalizeAddonBasis(addonBasisOrOpts);
    } else if (addonBasisOrOpts && typeof addonBasisOrOpts === 'object') {
      basisKey = normalizeAddonBasis(addonBasisOrOpts.addonBasis);
      volStandard = normalizeVolStandard(addonBasisOrOpts.volStandard);
      if (Number.isFinite(addonBasisOrOpts.customRatio) && addonBasisOrOpts.customRatio >= 0 && addonBasisOrOpts.customRatio <= 1) {
        customRatio = addonBasisOrOpts.customRatio;
      }
    }

    const divisorPerCbm = volStandard === '6000' ? (1000 / 6) : 167;
    const rawVolume = cbm * divisorPerCbm;
    const volume = volStandard === '6000' ? roundHalfKg(rawVolume) : rawVolume;
    const bubble = rawVolume > gross + 1e-9;
    const roundedGross = volStandard === '6000' ? roundHalfKg(gross) : gross;
    const fullWeight = bubble ? Math.max(volume, roundedGross) : roundedGross;
    const baselineAddonWeight = basisKey === 'gross' ? roundedGross : fullWeight;
    const baselineCost = rate * fullWeight + addon * baselineAddonWeight;

    const methodList = customRatio === null
      ? methods.map(([name, ratio]) => ({ name, ratio, isCustom: false }))
      : [{ name: '自定义分泡', ratio: customRatio, isCustom: true }, ...methods.map(([name, ratio]) => ({ name, ratio, isCustom: false }))];

    const rows = methodList.map(({ name, ratio, isCustom }) => {
      const isBaseline = !isCustom && ratio === 1;
      const rawShared = bubble ? gross + (volume - gross) * ratio : gross;
      const weight = volStandard === '6000' ? roundHalfKg(rawShared) : rawShared;
      const addonWeight = basisKey === 'shared'
        ? weight
        : (basisKey === 'gross' ? roundedGross : fullWeight);
      const baseCost = rate * weight;
      const addonCost = addon * addonWeight;
      const totalCost = baseCost + addonCost;
      const savedCost = Math.max(0, baselineCost - totalCost);
      const converted = bubble ? baseCost / volume : rate;
      const total = totalCost / fullWeight;
      return {
        name,
        ratio,
        isBaseline,
        isCustom,
        weight,
        addonWeight,
        converted,
        total,
        baseCost,
        addonCost,
        totalCost,
        savedCost
      };
    });

    const densityKgPerCbm = gross / cbm;
    const maxFlatCbm = gross / divisorPerCbm;
    const freeBubbleCbm = Math.max(0, maxFlatCbm - cbm);
    const freeBubbleWeightKg = Math.max(0, gross - volume);

    if (
      !Number.isFinite(volume) ||
      !Number.isFinite(baselineCost) ||
      rows.some(r => ![r.weight, r.converted, r.total, r.totalCost, r.savedCost].every(Number.isFinite))
    ) {
      throw new Error('输入数值超出计算范围，请核对后重试。');
    }

    return {
      gross,
      cbm,
      rate,
      addon,
      volStandard,
      volStandardLabel: VOL_STANDARD_LABELS[volStandard],
      divisorPerCbm,
      addonBasis: basisKey,
      addonBasisLabel: ADDON_BASIS_LABELS[basisKey],
      volume,
      fullWeight,
      baselineCost,
      bubble,
      heavyMetrics: {
        densityKgPerCbm,
        maxFlatCbm,
        freeBubbleCbm,
        freeBubbleWeightKg
      },
      rows
    };
  }

  function parseInputs(values, addonBasisOrOpts) {
    const normalized = values.map((v, idx) => {
      const s = String(v ?? '').trim();
      if (idx === 3 && s === '') return 0;
      if (s === '') throw new Error('请填齐实重、体积与参与分泡单价。');
      return Number(s);
    });
    return calculate(normalized[0], normalized[1], normalized[2], normalized[3], addonBasisOrOpts);
  }

  function unitTokenToCmScale(unitToken, fallbackScale) {
    if (!unitToken) return fallbackScale;
    const u = String(unitToken).trim().toLowerCase();
    if (u === 'mm' || u === '毫米') return 0.1;
    if (u === 'cm' || u === '厘米' || u === '公分') return 1;
    if (u === 'm' || u === '米') return 100;
    if (u === '"' || u === 'in' || u === 'inch' || u === 'inches' || u === '英寸') return 2.54;
    return fallbackScale;
  }

  function detectLineUnitScale(lineText, defaultScale) {
    const sanitized = String(lineText || '').replace(/cbm|m[3³2²]/gi, ' ');
    const m = sanitized.match(/(毫米|厘米|公分|英寸|mm|cm|inches|inch|\bin\b|米|(?:^|[^a-zA-Z])m(?![a-zA-Z0-9³²]))/i);
    if (!m) {
      if (/\d\s*"/.test(sanitized)) return 2.54;
      return defaultScale;
    }
    const token = m[1].replace(/^[^a-zA-Z\u4e00-\u9fa5"]+/, '');
    return unitTokenToCmScale(token, defaultScale);
  }

  function stripWeightAndVolumeTokens(text) {
    return String(text || '')
      .replace(/(?:单件重|单重|毛重|净重|总重|实重|weight|g\.?w\.?|n\.?w\.?)?\s*[:：=]?\s*\d+(?:\.\d+)?\s*(?:kgs?|g|lbs?|tons?|t|公斤|千克|吨|磅)(?:\s*\/\s*(?:ctns?|pcs?|plts?|箱|件|托|板))?(?![a-zA-Z])/gi, ' ')
      .replace(/(?:总体积|体积|方数|vol(?:ume)?)?\s*[:：=]?\s*\d+(?:\.\d+)?\s*(?:cbm|m3|m³|立方米?|方)(?![a-zA-Z])/gi, ' ');
  }

  function isLikelyHeaderLine(line, isFirstNonEmpty) {
    const s = String(line || '').trim();
    if (!s) return true;
    if (!isFirstNonEmpty) return false;
    return /^(?:序号|箱号|品名|货物|唛头|长|宽|高|尺寸|箱规|规格|件数|箱数|托数|数量|单重|毛重|净重|重量|总重|实重|体积|方数|单位|备注|no\.?|item|cargo|length|width|height|l|w|h|dim(?:ension)?s?|size|qty|quantity|pcs|ctns?|cartons?|plts?|pallets?|weight|g\.?w\.?|n\.?w\.?|cbm|vol(?:ume)?|m3|m³|cm|mm|m|inch|in|kg|kgs|[\s\t,，/|()（）[\]【】*×xX:：_-])+$/i.test(s);
  }

  function parseHeaderColumnSpec(line) {
    if (!line || !line.includes('\t')) return null;
    const cells = line.split('\t').map(c => c.trim());
    const spec = {
      lIdx: -1, wIdx: -1, hIdx: -1,
      pcsIdx: -1, weightIdx: -1, volIdx: -1, dimsIdx: -1,
      lScale: null, wScale: null, hScale: null,
      sharedScale: null,
      colCount: cells.length
    };
    let matchedCols = 0;

    function detectCellUnitScale(c) {
      const m = c.match(/(毫米|厘米|公分|英寸|mm|cm|inches|inch|\bin\b|米|(?<![a-zA-Z])m(?![a-zA-Z0-9³²]))/i);
      if (!m) return null;
      return unitTokenToCmScale(m[1], null);
    }

    cells.forEach((cell, idx) => {
      const c = cell.trim();
      const lower = c.toLowerCase();
      const sc = detectCellUnitScale(c);
      if (sc && !spec.sharedScale) spec.sharedScale = sc;

      if (/^(?:尺寸|箱规|规格|外箱尺寸|dim(?:ension)?s?|size|l\s*[*xX×]\s*w\s*[*xX×]\s*h)/i.test(c)) {
        spec.dimsIdx = idx;
        matchedCols++;
        return;
      }
      if (spec.lIdx === -1 && /^(?:长|长度|length|l)(?:[\s(/（【-]|$)/i.test(c) && !/^(?:lbs?)/i.test(lower)) {
        spec.lIdx = idx;
        if (sc) spec.lScale = sc;
        matchedCols++;
        return;
      }
      if (spec.wIdx === -1 && /^(?:宽|宽度|width|w)(?:[\s(/（【-]|$)/i.test(c) && !/^(?:weight|wt)/i.test(lower)) {
        spec.wIdx = idx;
        if (sc) spec.wScale = sc;
        matchedCols++;
        return;
      }
      if (spec.hIdx === -1 && /^(?:高|高度|height|h)(?:[\s(/（【-]|$)/i.test(c)) {
        spec.hIdx = idx;
        if (sc) spec.hScale = sc;
        matchedCols++;
        return;
      }
      if (spec.pcsIdx === -1 && /(?:件数|箱数|托数|板数|数量|qty|quantity|pcs|ctns?|cartons?|plts?|pallets?|pkgs?|boxes?)/i.test(c)) {
        spec.pcsIdx = idx;
        matchedCols++;
        return;
      }
      if (spec.weightIdx === -1 && /(?:毛重|净重|单重|单件重|总重|实重|重量|weight|g\.?w\.?|n\.?w\.?|kg|kgs)/i.test(c)) {
        spec.weightIdx = idx;
        matchedCols++;
        return;
      }
      if (spec.volIdx === -1 && /(?:体积|方数|cbm|vol(?:ume)?|m3|m³)/i.test(c)) {
        spec.volIdx = idx;
        matchedCols++;
        return;
      }
    });

    if (matchedCols >= 2 && (spec.dimsIdx !== -1 || (spec.lIdx !== -1 && spec.wIdx !== -1 && spec.hIdx !== -1))) {
      return spec;
    }
    return null;
  }

  // Parse multi-line WeChat / Excel packing list strings with strict weight-exclusion, header-aware tab-column support, same-line multi-spec splitting, and unparsed line tracking
  function parseChinesePositiveInt(cnStr) {
    const s = String(cnStr || '').trim();
    if (!s) return null;
    const digitMap = {
      '零': 0, '〇': 0,
      '一': 1, '壹': 1,
      '二': 2, '贰': 2, '两': 2, '兩': 2,
      '三': 3, '叁': 3,
      '四': 4, '肆': 4,
      '五': 5, '伍': 5,
      '六': 6, '陆': 6,
      '七': 7, '柒': 7,
      '八': 8, '捌': 8,
      '九': 9, '玖': 9
    };
    const unitMap = { '十': 10, '拾': 10, '百': 100, '佰': 100, '千': 1000, '仟': 1000, '万': 10000, '萬': 10000 };
    // Pure digit sequence like "一五" -> 15
    if (/^[零〇一二三四五六七八九壹贰叁肆伍陆柒捌玖]+$/.test(s) && s.length > 1) {
      let seq = 0;
      for (const ch of s) seq = seq * 10 + digitMap[ch];
      return seq;
    }
    let total = 0;
    let section = 0;
    let cur = 0;
    let hasUnitOrDigit = false;
    for (const ch of s) {
      if (Object.prototype.hasOwnProperty.call(digitMap, ch)) {
        cur = digitMap[ch];
        hasUnitOrDigit = true;
      } else if (Object.prototype.hasOwnProperty.call(unitMap, ch)) {
        const u = unitMap[ch];
        hasUnitOrDigit = true;
        if (u === 10000) {
          section = (section + (cur || 1)) * u;
          total += section;
          section = 0;
          cur = 0;
        } else {
          section += (cur === 0 ? 1 : cur) * u;
          cur = 0;
        }
      } else {
        return null;
      }
    }
    return hasUnitOrDigit ? (total + section + cur) : null;
  }

  function normalizeChinesePieceTokens(str) {
    return String(str || '').replace(
      /([零〇一二两兩三四五六七八九十百千万壹贰叁肆伍陆柒捌玖拾佰仟萬]+)(?=\s*(?:ctns?|cartons?|pcs?|plts?|pallets?|pkgs?|boxes?|sets?|纸箱|木箱|铁箱|胶箱|塑料箱|木托|卡板|托盘|箱|件|托|板|包|捆)(?![a-zA-Z]))/gi,
      (m) => {
        const n = parseChinesePositiveInt(m);
        return n !== null ? String(n) : m;
      }
    );
  }

  function parsePackingListDetailed(rawText, defaultUnit) {
    const defScale = defaultUnit === 'mm' ? 0.1 : (defaultUnit === 'inch' ? 2.54 : 1);
    const cleaned = normalizeChinesePieceTokens(
      String(rawText || '').normalize('NFKC')
        .replace(/(\d),(?=\d{3}(?:,\d{3})*(?:\.\d+)?\s*(?:kgs?|公斤|千克|吨|lbs?|t)(?![a-z]))/gi, '$1')
    );
    const rawLines = cleaned.split(/[\r\n;；]+/);
    const parsedRows = [];
    const unparsed = [];

    const tripleCoreRe = /\d+(?:\.\d+)?\s*(?:毫米|厘米|公分|英寸|mm|cm|inches|inch|in|"|米|m(?![a-zA-Z0-9³²]))?\s*[xX×*＊\/]\s*\d+(?:\.\d+)?\s*(?:毫米|厘米|公分|英寸|mm|cm|inches|inch|in|"|米|m(?![a-zA-Z0-9³²]))?\s*[xX×*＊\/]\s*\d+(?:\.\d+)?/gi;
    const tripleRe = /(\d+(?:\.\d+)?)\s*(毫米|厘米|公分|英寸|mm|cm|inches|inch|in|"|米|m(?![a-zA-Z0-9³²]))?\s*[xX×*＊\/]\s*(\d+(?:\.\d+)?)\s*(毫米|厘米|公分|英寸|mm|cm|inches|inch|in|"|米|m(?![a-zA-Z0-9³²]))?\s*[xX×*＊\/]\s*(\d+(?:\.\d+)?)\s*(毫米|厘米|公分|英寸|mm|cm|inches|inch|in|"|米|m(?![a-zA-Z0-9³²]))?(?:\s*[xX×*＊]\s*(\d+)(?![.\d]|\s*(?:毫米|厘米|公分|英寸|mm|cm|inches|inch|in|"|米|m|kgs?|g|lbs?|tons?|t|cbm|公斤|千克|吨|磅|立方|方))\s*(?:ctns?|cartons?|pcs?|plts?|pallets?|pkgs?|boxes?|sets?|箱|件|托|板|卡板|包|捆)?|\s*(?:[\/／,，]|共|-|\s)\s*(\d+)\s*(?:ctns?|cartons?|pcs?|plts?|pallets?|pkgs?|boxes?|sets?|箱|件|托|板|卡板|包|捆))?/i;
    const pcsTokenRe = /(\d+)\s*(?:ctns?|cartons?|pcs?|plts?|pallets?|pkgs?|boxes?|sets?|纸箱|木箱|铁箱|胶箱|塑料箱|木托|卡板|箱|件|托|板|包|捆)(?![a-zA-Z])/i;
    const wtVolCellRe = /^(?:单件重|单重|毛重|净重|总重|实重|体积|方数|weight|gw|nw|vol(?:ume)?)?\s*[:：=]?\s*\d+(?:\.\d+)?\s*(?:kgs?|g|lbs?|tons?|t|cbm|m3|m³|公斤|千克|吨|磅|立方米?|方)(?:\s*\/\s*(?:ctns?|pcs?|plts?|箱|件|托|板))?$/i;
    const pcsCellRe = /^(\d+)\s*(?:ctns?|cartons?|pcs?|plts?|pallets?|pkgs?|boxes?|sets?|纸箱|木箱|铁箱|胶箱|塑料箱|木托|卡板|箱|件|托|板|包|捆)$/i;
    const dimCellRe = /^(\d+(?:\.\d+)?)\s*(毫米|厘米|公分|英寸|mm|cm|inches|inch|in|"|米|m(?![a-zA-Z0-9³²]))?$/i;

    let seenFirstNonEmpty = false;
    let headerSpec = null;

    function parseSingleTripleSegment(segLine, lineNo, fallbackScale) {
      const stripped = stripWeightAndVolumeTokens(segLine);
      const m = stripped.match(tripleRe);
      if (!m) {
        unparsed.push({ lineNo, raw: segLine });
        return false;
      }
      const tail = stripped.slice(m.index + m[0].length);
      const counts = Array.from(stripped.matchAll(new RegExp(pcsTokenRe.source, 'gi')), match => Number(match[1]));
      if (m[7] || m[8]) counts.push(Number(m[7] || m[8]));
      if (/^\s*[x×*]\s*\d/i.test(tail) || /\d+\.\d+\s*(?:件|箱|托|板|pcs?|ctns?|plts?)/i.test(stripped) ||
          counts.some(n => !Number.isSafeInteger(n) || n < 1 || n !== counts[0])) {
        unparsed.push({lineNo, raw: segLine, reason: '件数冲突或格式不明确，请写成 2件 100×100×100cm'});
        return false;
      }
      const rawL = Number(m[1]);
      const rawW = Number(m[3]);
      const rawH = Number(m[5]);
      if (![rawL, rawW, rawH].every(n => Number.isFinite(n) && n > 0)) {
        unparsed.push({ lineNo, raw: segLine, reason: '长宽高必须大于 0' });
        return false;
      }

      const explicitUnit = m[6] || m[4] || m[2] || '';
      const sharedScale = explicitUnit
        ? unitTokenToCmScale(explicitUnit, fallbackScale)
        : detectLineUnitScale(stripped, fallbackScale);
      const scL = m[2] ? unitTokenToCmScale(m[2], sharedScale) : sharedScale;
      const scW = m[4] ? unitTokenToCmScale(m[4], sharedScale) : sharedScale;
      const scH = m[6] ? unitTokenToCmScale(m[6], sharedScale) : sharedScale;

      let pcs = null;
      let explicitZeroPcs = false;
      if (m[7] !== undefined) {
        const nPcs = Math.round(Number(m[7]));
        if (nPcs <= 0) explicitZeroPcs = true;
        else pcs = nPcs;
      } else if (m[8] !== undefined) {
        const nPcs = Math.round(Number(m[8]));
        if (nPcs <= 0) explicitZeroPcs = true;
        else pcs = nPcs;
      }

      if (explicitZeroPcs) {
        unparsed.push({ lineNo, raw: segLine, reason: '件数为 0，请修正为大于 0 的整数件数' });
        return false;
      }

      const rest = (stripped.slice(0, m.index) + ' ' + stripped.slice(m.index + m[0].length)).trim();
      if (pcs === null) {
        const qMatch = rest.match(pcsTokenRe);
        if (qMatch) {
          const nPcs = Math.round(Number(qMatch[1]));
          if (nPcs <= 0) {
            unparsed.push({ lineNo, raw: segLine, reason: '件数为 0，请修正为大于 0 的整数件数' });
            return false;
          }
          pcs = nPcs;
        } else if (segLine.includes('\t')) {
          const tailTabs = stripped.slice(m.index + m[0].length).split(/\t+/).map(s => s.trim()).filter(Boolean);
          const bareNums = tailTabs.filter(c => /^\d+(?:\.\d+)?$/.test(c));
          if (bareNums.length > 1) {
            unparsed.push({ lineNo, raw: segLine, reason: '尺寸后存在多个未标明单位的数字，请加表头或注明件数单位（如 25件）与重量单位（如 kg）' });
            return false;
          }
          if (bareNums.length === 1) {
            if (bareNums[0].includes('.')) {
              unparsed.push({ lineNo, raw: segLine, reason: `尺寸后「${bareNums[0]}」未标明单位且非整数件数，请补充单位（如 kg / 件）` });
              return false;
            }
            const nPcs = Math.round(Number(bareNums[0]));
            if (nPcs <= 0) {
              unparsed.push({ lineNo, raw: segLine, reason: '件数为 0，请修正为大于 0 的整数件数' });
              return false;
            }
            pcs = nPcs;
          } else {
            pcs = 1;
          }
        } else {
          const tailStr = stripped.slice(m.index + m[0].length).trim();
          const bareTailMatch = tailStr.match(/^(?:[\/／,，\-:：\s]|共)*(\d+(?:\.\d+)?)(?!\s*(?:毫米|厘米|公分|英寸|mm|cm|inches|inch|in|"|米|m(?![a-zA-Z0-9³²])|kgs?|g|lbs?|tons?|t|cbm|公斤|千克|吨|磅|立方|方))(?=$|[\s,，\/／\-;；()（）])/i);
          if (bareTailMatch) {
            const numToken = bareTailMatch[1];
            const afterToken = tailStr.slice(bareTailMatch[0].length);
            const extraBareNum = /(?:^|[\s,，\/／\-:：])\d+(?:\.\d+)?(?=$|[\s,，\/／\-;；()（）])/.test(afterToken);
            if (extraBareNum) {
              unparsed.push({ lineNo, raw: segLine, reason: '尺寸后存在多个未标明单位的数字，请注明件数单位（如 25件 / 25ctns）及重量单位（如 kg）' });
              return false;
            }
            if (numToken.includes('.')) {
              unparsed.push({ lineNo, raw: segLine, reason: `尺寸后「${numToken}」未标明单位且非整数件数，请补充单位（如 kg / 件）` });
              return false;
            }
            const nPcs = Math.round(Number(numToken));
            if (nPcs <= 0) {
              unparsed.push({ lineNo, raw: segLine, reason: '件数为 0，请修正为大于 0 的整数件数' });
              return false;
            }
            pcs = nPcs;
          } else {
            const hasAmbiguousQty =
              /(?:几|若干|多|数|半|待定|未知|[?？]+)\s*(?:ctns?|cartons?|pcs?|plts?|pallets?|pkgs?|boxes?|sets?|纸箱|木箱|铁箱|胶箱|塑料箱|木托|卡板|托盘|箱|件|托|板|包|捆)(?![a-zA-Z])/i.test(rest) ||
              /(?:^|[\s,，\/／\-:：*×xX])(?!纸箱|木箱|铁箱|胶箱|塑料箱|航空箱|木托|胶托|塑料托|卡板|托盘|散装|裸装)[^\d\s,，\/／\-:：*×xX()（）]{1,4}\s*(?:箱|件|托|板|包|捆)(?![a-zA-Z])/i.test(rest);
            if (hasAmbiguousQty) {
              unparsed.push({ lineNo, raw: segLine, reason: '件数未明确识别，请填写具体整数件数（如 5箱 / 5件）' });
              return false;
            }
            pcs = 1;
          }
        }
      }

      parsedRows.push({
        L: cleanNum(rawL * scL),
        W: cleanNum(rawW * scW),
        H: cleanNum(rawH * scH),
        pcs
      });
      return true;
    }

    rawLines.forEach((origLine, idx) => {
      // Excel 的行首、行尾制表符代表空单元格。先保留列位，再由各字段单独 trim。
      if (!origLine.trim()) return;
      const line = origLine.includes('\t') ? origLine : origLine.trim();
      const isFirst = !seenFirstNonEmpty;
      seenFirstNonEmpty = true;

      if (isFirst && line.includes('\t')) {
        const hs = parseHeaderColumnSpec(line);
        if (hs) {
          headerSpec = hs;
          return;
        }
      }
      if (isLikelyHeaderLine(line, isFirst)) {
        // Also capture unit hint from non-tab header if present (e.g. "长(mm) 宽(mm) 高(mm) 件数")
        const hdrScale = detectLineUnitScale(line, null);
        if (hdrScale) headerSpec = { sharedScale: hdrScale, lIdx: -1, wIdx: -1, hIdx: -1, pcsIdx: -1, weightIdx: -1, dimsIdx: -1 };
        return;
      }

      const lineNo = idx + 1;
      if (/(?:^|[\s:*×xX\/=,])[-−]\s*\d/.test(line) || /[-−]\s*\d+(?:\.\d+)?\s*(?:kgs?|公斤|千克|吨|cm|mm|米)/i.test(line)) {
        unparsed.push({lineNo, raw: line, reason: '存在负值，请检查箱规和重量'});
        return;
      }
      const rowDefaultScale = (headerSpec && headerSpec.sharedScale) ? headerSpec.sharedScale : defScale;

      // 1. Header-mapped Excel Tab-delimited row (highest accuracy: never misreads 毛重 as 件数, applies header mm/cm/inch units!)
      if (headerSpec && headerSpec.lIdx !== -1 && headerSpec.wIdx !== -1 && headerSpec.hIdx !== -1 && line.includes('\t')) {
        const cells = line.split('\t').map(c => c.trim());
        const lCell = cells[headerSpec.lIdx] || '';
        const wCell = cells[headerSpec.wIdx] || '';
        const hCell = cells[headerSpec.hIdx] || '';
        const lm = lCell.match(dimCellRe);
        const wm = wCell.match(dimCellRe);
        const hm = hCell.match(dimCellRe);
        if (lm && wm && hm) {
          const rawL = Number(lm[1]);
          const rawW = Number(wm[1]);
          const rawH = Number(hm[1]);
          if (rawL > 0 && rawW > 0 && rawH > 0) {
            // If header has a weight column (e.g. 毛重) and NO pcs column, block and ask user to enter pcs instead of treating weight as pcs or silently assuming 1!
            if (headerSpec.pcsIdx === -1) {
              unparsed.push({
                lineNo,
                raw: line,
                reason: headerSpec.weightIdx !== -1
                  ? 'Excel 表头含「毛重/重量」列但缺少「件数」列，为防把毛重误当件数已拦截，请补「件数」列后重试'
                  : 'Excel 表头缺少「件数」列，请补充件数列或改用「长*宽*高*件数」格式'
              });
              return;
            }
            const pcsCell = (cells[headerSpec.pcsIdx] || '').trim();
            const pm = pcsCell.match(pcsCellRe) || pcsCell.match(/^(\d+)$/);
            if (!pm) {
              unparsed.push({ lineNo, raw: line, reason: '件数列未填写有效整数件数' });
              return;
            }
            const pcsVal = Math.round(Number(pm[1]));
            if (pcsVal <= 0) {
              unparsed.push({ lineNo, raw: line, reason: '件数为 0，请修正为大于 0 的整数件数' });
              return;
            }
            const scL = lm[2] ? unitTokenToCmScale(lm[2], rowDefaultScale) : (headerSpec.lScale || rowDefaultScale);
            const scW = wm[2] ? unitTokenToCmScale(wm[2], rowDefaultScale) : (headerSpec.wScale || rowDefaultScale);
            const scH = hm[2] ? unitTokenToCmScale(hm[2], rowDefaultScale) : (headerSpec.hScale || rowDefaultScale);
            parsedRows.push({
              L: cleanNum(rawL * scL),
              W: cleanNum(rawW * scW),
              H: cleanNum(rawH * scH),
              pcs: pcsVal
            });
            return;
          }
        }
        unparsed.push({ lineNo, raw: line, reason: '与 Excel 表头列位不匹配，请核对长/宽/高/件数列' });
        return;
      }

      // 1b. Header-mapped Excel Tab-delimited row with merged 尺寸 column (e.g. "尺寸\t毛重\t件数" -> "100*100*100\t80\t2")
      if (headerSpec && headerSpec.dimsIdx !== -1 && line.includes('\t')) {
        const cells = line.split('\t').map(c => c.trim());
        const dimCell = cells[headerSpec.dimsIdx] || '';
        const dm = stripWeightAndVolumeTokens(dimCell).match(tripleRe);
        if (!dm || /^\s*[x×*]\s*\d/i.test(dimCell.slice(dm.index + dm[0].length))) {
          unparsed.push({ lineNo, raw: line, reason: '「尺寸」列未能识别有效长×宽×高，请核对格式' });
          return;
        }
        const rawL = Number(dm[1]);
        const rawW = Number(dm[3]);
        const rawH = Number(dm[5]);
        if (![rawL, rawW, rawH].every(n => Number.isFinite(n) && n > 0)) {
          unparsed.push({ lineNo, raw: line, reason: '长宽高必须大于 0' });
          return;
        }
        const explicitUnit = dm[6] || dm[4] || dm[2] || '';
        const sharedScale = explicitUnit
          ? unitTokenToCmScale(explicitUnit, rowDefaultScale)
          : detectLineUnitScale(dimCell, rowDefaultScale);
        const scL = dm[2] ? unitTokenToCmScale(dm[2], sharedScale) : sharedScale;
        const scW = dm[4] ? unitTokenToCmScale(dm[4], sharedScale) : sharedScale;
        const scH = dm[6] ? unitTokenToCmScale(dm[6], sharedScale) : sharedScale;

        let pcsVal = null;
        if (dm[7] !== undefined || dm[8] !== undefined) {
          const inlinePcs = Math.round(Number(dm[7] !== undefined ? dm[7] : dm[8]));
          if (inlinePcs <= 0) {
            unparsed.push({ lineNo, raw: line, reason: '件数为 0，请修正为大于 0 的整数件数' });
            return;
          }
          if (headerSpec.pcsIdx !== -1) {
            const cell = cells[headerSpec.pcsIdx] || '';
            const found = cell.match(pcsCellRe) || cell.match(/^(\d+)$/);
            if (!found || Number(found[1]) !== inlinePcs) {
              unparsed.push({lineNo, raw: line, reason: '尺寸内件数和件数列不一致'});
              return;
            }
          }
          pcsVal = inlinePcs;
        } else if (headerSpec.pcsIdx !== -1) {
          const pcsCell = (cells[headerSpec.pcsIdx] || '').trim();
          const pm = pcsCell.match(pcsCellRe) || pcsCell.match(/^(\d+)$/);
          if (!pm) {
            unparsed.push({ lineNo, raw: line, reason: '件数列未填写有效整数件数' });
            return;
          }
          pcsVal = Math.round(Number(pm[1]));
          if (pcsVal <= 0) {
            unparsed.push({ lineNo, raw: line, reason: '件数为 0，请修正为大于 0 的整数件数' });
            return;
          }
        } else {
          unparsed.push({
            lineNo,
            raw: line,
            reason: headerSpec.weightIdx !== -1
              ? 'Excel 表头含「毛重/重量」列但缺少「件数」列，为防把毛重误当件数已拦截，请补「件数」列后重试'
              : 'Excel 表头缺少「件数」列，请补充件数列或在尺寸列注明件数（如 100*100*100*2件）'
          });
          return;
        }

        parsedRows.push({
          L: cleanNum(rawL * scL),
          W: cleanNum(rawW * scW),
          H: cleanNum(rawH * scH),
          pcs: pcsVal
        });
        return;
      }

      // 2. Check if a single line contains MULTIPLE L*W*H specs (e.g. "100*100*100cm*2件，100*100*100cm*3件")
      const strippedLine = stripWeightAndVolumeTokens(line);
      const allTriples = strippedLine.match(tripleCoreRe);
      if (allTriples && allTriples.length >= 2) {
        const subSegs = line.split(/[,，、|]+/).map(s => s.trim()).filter(Boolean);
        if (subSegs.length >= 2) {
          subSegs.forEach(seg => {
            parseSingleTripleSegment(seg, lineNo, rowDefaultScale);
          });
          return;
        }
        // Multiple dimension groups on one line with no comma separator -> flag to prevent silent drop
        unparsed.push({ lineNo, raw: line, reason: '同一行包含多组尺寸但缺少逗号或换行分隔，请分行粘贴以防漏算' });
        return;
      }

      // 3. Single L*W*H expression
      if (allTriples && allTriples.length === 1) {
        parseSingleTripleSegment(line, lineNo, rowDefaultScale);
        return;
      }

      // 4. Headerless Excel Tab-delimited multi-column fallback (e.g. "100\t80\t60\t5" or "50cm\t40cm\t35cm\t20件\t80kg")
      if (line.includes('\t')) {
        const cells = line.split(/\t+/).map(c => c.trim()).filter(Boolean);
        let explicitPcs = null;
        let explicitZeroPcs = false;
        const dimCells = [];
        let hasUnexpectedNumeric = false;

        cells.forEach(cell => {
          if (wtVolCellRe.test(cell)) return;
          const pm = cell.match(pcsCellRe);
          if (pm && explicitPcs === null) {
            const nPcs = Math.round(Number(pm[1]));
            if (nPcs <= 0) explicitZeroPcs = true;
            else explicitPcs = nPcs;
            return;
          }
          const dm = cell.match(dimCellRe);
          if (dm) {
            dimCells.push({ val: Number(dm[1]), unit: dm[2] || '' });
            return;
          }
          if (/\d/.test(cell) && !/^(?:#?\d+|箱号\d+|item\s*\d+|no\.?\s*\d+)$/i.test(cell)) {
            const subStripped = stripWeightAndVolumeTokens(cell).trim();
            const subPcs = subStripped.match(pcsCellRe);
            if (subPcs && explicitPcs === null) {
              const nPcs = Math.round(Number(subPcs[1]));
              if (nPcs <= 0) explicitZeroPcs = true;
              else explicitPcs = nPcs;
            } else if (/\d/.test(subStripped)) {
              hasUnexpectedNumeric = true;
            }
          }
        });

        if (explicitZeroPcs) {
          unparsed.push({ lineNo, raw: line, reason: '件数为 0，请修正为大于 0 的整数件数' });
          return;
        }

        if (!hasUnexpectedNumeric && dimCells.length >= 3 && dimCells.length <= 4) {
          let pcs = explicitPcs;
          let dimsUse = dimCells;
          if (pcs === null && dimCells.length === 4 && !dimCells[3].unit && Number.isInteger(dimCells[3].val)) {
            if (dimCells[3].val <= 0) {
              unparsed.push({ lineNo, raw: line, reason: '件数为 0，请修正为大于 0 的整数件数' });
              return;
            }
            pcs = dimCells[3].val;
            dimsUse = dimCells.slice(0, 3);
          } else if (pcs === null && dimCells.length === 3) {
            pcs = 1;
          }
          if (dimsUse.length === 3 && pcs >= 1 && dimsUse.every(d => Number.isFinite(d.val) && d.val > 0)) {
            const explicitU = dimsUse[2].unit || dimsUse[1].unit || dimsUse[0].unit || '';
            const sharedScale = explicitU ? unitTokenToCmScale(explicitU, rowDefaultScale) : detectLineUnitScale(strippedLine, rowDefaultScale);
            const sc0 = dimsUse[0].unit ? unitTokenToCmScale(dimsUse[0].unit, sharedScale) : sharedScale;
            const sc1 = dimsUse[1].unit ? unitTokenToCmScale(dimsUse[1].unit, sharedScale) : sharedScale;
            const sc2 = dimsUse[2].unit ? unitTokenToCmScale(dimsUse[2].unit, sharedScale) : sharedScale;
            parsedRows.push({
              L: cleanNum(dimsUse[0].val * sc0),
              W: cleanNum(dimsUse[1].val * sc1),
              H: cleanNum(dimsUse[2].val * sc2),
              pcs
            });
            return;
          }
        }
      }

      unparsed.push({ lineNo, raw: line });
    });

    return { rows: parsedRows, unparsed };
  }

  function parsePackingListText(rawText, defaultUnit) {
    return parsePackingListDetailed(rawText, defaultUnit).rows;
  }

  // Evaluate IATA Weight Break-point optimization (M / N / +45 / +100 / +300 / +500 / +1000kg)
  function evaluateTierBreakpoint(cw, tierRates) {
    if (!Number.isFinite(cw) || cw <= 0 || !tierRates) return null;
    const rateKeys = ['m', 'n', '45', '100', '300', '500', '1000'];
    const negativeKeys = rateKeys.filter(k => Number.isFinite(tierRates[k]) && tierRates[k] < 0);
    if (negativeKeys.length > 0) {
      return { error: 'negative_rate', invalidKeys: negativeKeys };
    }
    const minCharge = Number.isFinite(tierRates.m) && tierRates.m > 0 ? tierRates.m : 0;
    const activeTiers = TIER_BRACKETS
      .filter(t => Number.isFinite(tierRates[t.key]) && tierRates[t.key] > 0)
      .map(t => ({ ...t, rate: tierRates[t.key] }));

    if (!activeTiers.length) return null;

    // Locate the exact standard IATA bracket that cw belongs to (e.g. 80kg -> +45kg; 32kg -> N (<45kg))
    const expectedBracket = TIER_BRACKETS.find(b => cw >= b.minKg && cw < b.maxKg) || TIER_BRACKETS[TIER_BRACKETS.length - 1];
    const directFilledTier = activeTiers.find(t => t.key === expectedBracket.key) || null;
    const higherFilledTiers = activeTiers.filter(t => t.minKg > cw);
    const lowerCommercialTiers = activeTiers.filter(t => t.minKg >= 45 && t.minKg <= cw);

    // Never borrow N (<45kg) for cw >= 45kg; for cw >= 45kg when an intermediate bracket (e.g. +100kg) is omitted in a tariff,
    // inherit the nearest lower filled commercial bracket (>=45kg, e.g. +45kg) per standard IATA tariff rules, then compare bumping up.
    let naturalTier = directFilledTier;
    if (!naturalTier && expectedBracket.key !== 'n' && lowerCommercialTiers.length > 0) {
      naturalTier = lowerCommercialTiers[lowerCommercialTiers.length - 1];
    }

    // Case 1: Applicable bracket for cw is missing — never multiply cw by N(<45kg) or by +100kg rate!
    if (!naturalTier) {
      const hasSkippedLowerN = expectedBracket.key !== 'n' && activeTiers.some(t => t.key === 'n');
      const thresholdCandidates = higherFilledTiers.map(nextT => {
        const rawCost = nextT.minKg * nextT.rate;
        const cost = Math.max(minCharge, rawCost);
        return {
          tier: nextT,
          billedCw: nextT.minKg,
          rate: nextT.rate,
          cost,
          minTriggered: minCharge > 0 && rawCost < minCharge
        };
      });

      if (!thresholdCandidates.length) {
        return {
          inputCw: cw,
          underMinBracket: true,
          missingBracket: expectedBracket,
          hasSkippedLowerN,
          minCharge,
          naturalTier: null,
          naturalCost: null,
          minTriggered: false,
          bestOption: {
            type: 'missing_tier',
            missingBracket: expectedBracket
          },
          nextCandidate: null,
          higherCandidates: []
        };
      }

      let bestThreshold = thresholdCandidates[0];
      for (const cand of thresholdCandidates) {
        if (cand.cost + 1e-6 < bestThreshold.cost) {
          bestThreshold = cand;
        }
      }

      return {
        inputCw: cw,
        underMinBracket: true,
        missingBracket: expectedBracket,
        hasSkippedLowerN,
        minCharge,
        naturalTier: bestThreshold.tier,
        naturalCost: bestThreshold.cost,
        minTriggered: bestThreshold.minTriggered,
        bestOption: {
          type: 'threshold',
          tier: bestThreshold.tier,
          billedCw: bestThreshold.billedCw,
          rate: bestThreshold.rate,
          cost: bestThreshold.cost,
          minTriggered: bestThreshold.minTriggered,
          missingBracket: expectedBracket
        },
        nextCandidate: thresholdCandidates[1] || null,
        higherCandidates: thresholdCandidates
      };
    }

    // Case 2: Applicable natural tier rate is present
    const naturalRawCost = cw * naturalTier.rate;
    const naturalCost = Math.max(minCharge, naturalRawCost);
    const minTriggered = minCharge > 0 && naturalRawCost < minCharge;

    let bestOption = {
      type: 'natural',
      tier: naturalTier,
      billedCw: cw,
      rate: naturalTier.rate,
      cost: naturalCost,
      minTriggered
    };

    const higherCandidates = [];
    for (const nextT of higherFilledTiers) {
      const rawBumpCost = nextT.minKg * nextT.rate;
      const bumpCost = Math.max(minCharge, rawBumpCost);
      const bumpMinTriggered = minCharge > 0 && rawBumpCost < minCharge;
      const breakPointKg = nextT.rate < naturalTier.rate
        ? (bumpCost / naturalTier.rate)
        : nextT.minKg;
      const isTie = Math.abs(bumpCost - naturalCost) <= 1e-6;
      higherCandidates.push({
        tier: nextT,
        billedCw: nextT.minKg,
        rate: nextT.rate,
        rawCost: rawBumpCost,
        cost: bumpCost,
        breakPointKg,
        minTriggered: bumpMinTriggered,
        minConstrained: minCharge > 0 && rawBumpCost <= minCharge,
        isTie
      });
      if (bumpCost + 1e-6 < bestOption.cost) {
        bestOption = {
          type: 'bump',
          tier: nextT,
          billedCw: nextT.minKg,
          rate: nextT.rate,
          rawCost: rawBumpCost,
          cost: bumpCost,
          minTriggered: bumpMinTriggered,
          breakPointKg,
          saved: naturalCost - bumpCost
        };
      }
    }

    return {
      inputCw: cw,
      underMinBracket: false,
      missingBracket: null,
      hasSkippedLowerN: false,
      minCharge,
      naturalTier,
      naturalCost,
      minTriggered,
      bestOption,
      nextCandidate: higherCandidates[0] || null,
      higherCandidates
    };
  }

  // Evaluate Dual-Channel A vs B Total Cost PK
  function evaluateChannelPk(gross, cbm, volStandard, chA, chB, addonBasis) {
    if (!Number.isFinite(gross) || gross <= 0 || !Number.isFinite(cbm) || cbm <= 0) return null;
    if (!Number.isFinite(chA.rate) || chA.rate <= 0 || !Number.isFinite(chB.rate) || chB.rate <= 0) return null;
    // Reject negative surcharges or fixed fees rather than silently clamping them to 0
    if ((Number.isFinite(chA.addon) && chA.addon < 0) || (Number.isFinite(chA.flat) && chA.flat < 0) ||
        (Number.isFinite(chB.addon) && chB.addon < 0) || (Number.isFinite(chB.flat) && chB.flat < 0)) {
      return null;
    }
    const std = normalizeVolStandard(volStandard);
    const basisKey = normalizeAddonBasis(addonBasis);
    const div = std === '6000' ? (1000 / 6) : 167;
    const rawVol = cbm * div;
    const volWt = std === '6000' ? roundHalfKg(rawVol) : rawVol;
    const isBubble = rawVol > gross + 1e-9;
    const roundedGross = std === '6000' ? roundHalfKg(gross) : gross;
    const fullWt = isBubble ? Math.max(volWt, roundedGross) : roundedGross;

    function calcOne(ch) {
      const ratio = Number.isFinite(ch.ratio) ? ch.ratio : 1;
      const rawCw = isBubble ? gross + (volWt - gross) * ratio : gross;
      const cw = std === '6000' ? roundHalfKg(rawCw) : rawCw;
      const addon = Number.isFinite(ch.addon) && ch.addon >= 0 ? ch.addon : 0;
      const flat = Number.isFinite(ch.flat) && ch.flat >= 0 ? ch.flat : 0;
      const addonWt = basisKey === 'shared' ? cw : (basisKey === 'gross' ? roundedGross : fullWt);
      const totalCost = cw * ch.rate + addonWt * addon + flat;
      const eqAllInPerFullKg = totalCost / fullWt;
      return { cw, addonWt, ratio, rate: ch.rate, addon, flat, totalCost, eqAllInPerFullKg };
    }

    const resA = calcOne(chA);
    const resB = calcOne(chB);
    const diff = Math.abs(resA.totalCost - resB.totalCost);
    const winner = diff < 0.01 ? 'tie' : (resA.totalCost < resB.totalCost ? 'A' : 'B');
    return { gross, cbm, volWt, fullWt, isBubble, addonBasis: basisKey, addonBasisLabel: ADDON_BASIS_LABELS[basisKey], resA, resB, diff, winner };
  }

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = {
      calculate,
      parseInputs,
      parsePackingListText,
      parsePackingListDetailed,
      evaluateTierBreakpoint,
      evaluateChannelPk,
      methods,
      ADDON_BASIS_LABELS
    };
    return;
  }

  const $ = id => document.getElementById(id);
  const fmt = n => n.toFixed(2);
  const fmtMoney = n => n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const form = $('calculator');
  if (!form) return;

  let currentResult = null;
  let copyToken = 0;
  // Canonical packing rows in CM: [{ L, W, H, pcs }]
  let packRowsCm = [];
  let lastUnparsedLines = [];
  let unparsedConfirmed = true;
  let cbmFromPack = false;
  let latestTierCopyText = '';
  let latestAbCopyText = '';

  function formatCbmDisplay(cbm) {
    if (!Number.isFinite(cbm) || cbm <= 0) return 0;
    return cleanNum(cbm);
  }

  function getSelectedRadio(name, fallback) {
    const checked = document.querySelector(`input[name="${name}"]:checked`);
    return checked ? checked.value : fallback;
  }

  function getSelectedAddonBasis() {
    return normalizeAddonBasis(getSelectedRadio('addon-basis', 'volume'));
  }

  function getSelectedVolStandard() {
    return normalizeVolStandard(getSelectedRadio('vol-standard', '167'));
  }

  function getSelectedPackUnit() {
    const u = getSelectedRadio('pack-unit', 'cm');
    return u === 'mm' || u === 'inch' ? u : 'cm';
  }

  function tryFallbackExecCopy(text) {
    let ta = null;
    try {
      ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.top = '-9999px';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      const ok = document.execCommand('copy') === true;
      document.body.removeChild(ta);
      return ok;
    } catch {
      if (ta && ta.parentNode) ta.parentNode.removeChild(ta);
      return false;
    }
  }

  async function copyTextToClipboard(text, onDone) {
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      try {
        await navigator.clipboard.writeText(text);
        if (onDone) onDone(true);
        return true;
      } catch {
        const ok = tryFallbackExecCopy(text);
        if (onDone) onDone(ok);
        return ok;
      }
    }
    const ok = tryFallbackExecCopy(text);
    if (onDone) onDone(ok);
    return ok;
  }

  function showManualCopyFallback(boxId, taId, text) {
    const box = $(boxId);
    const ta = $(taId);
    if (!box || !ta) return;
    box.hidden = false;
    ta.value = text;
    setTimeout(() => {
      ta.focus();
      ta.select();
    }, 20);
  }

  function hideManualCopyFallback(boxId) {
    const box = $(boxId);
    if (box) box.hidden = true;
  }

  document.querySelectorAll('[data-close-manual]').forEach(btn => {
    btn.addEventListener('click', () => hideManualCopyFallback(btn.dataset.closeManual));
  });

  function flashBtnText(btn, msg) {
    if (!btn) return;
    const prev = btn.dataset.origText || btn.textContent;
    btn.dataset.origText = prev;
    btn.textContent = msg;
    setTimeout(() => { btn.textContent = prev; }, 2200);
  }

  function hidePackParseAlert() {
    const alertEl = $('pack-parse-alert');
    if (alertEl) {
      alertEl.hidden = true;
      alertEl.replaceChildren();
    }
  }

  function renderPackParseAlert() {
    const alertEl = $('pack-parse-alert');
    if (!alertEl) return;
    if (!lastUnparsedLines.length) {
      hidePackParseAlert();
      return;
    }
    alertEl.hidden = false;
    alertEl.replaceChildren();

    const title = document.createElement('strong');
    title.textContent = `检测到 ${lastUnparsedLines.length} 行格式无法自动识别长×宽×高：`;
    alertEl.append(title, document.createElement('br'));

    const detail = document.createElement('span');
    detail.textContent = lastUnparsedLines
      .map(u => `第 ${u.lineNo} 行「${u.raw}」${u.reason ? `（${u.reason}）` : ''}`)
      .join('；') + (unparsedConfirmed ? '（已确认忽略未识别行，仅按已识别行汇总）' : '（为防漏算，已拦截并暂停沿用旧体积报价，请修正上方文本后重新识别，或确认仅按已识别行汇总）');
    alertEl.append(detail);

    if (!unparsedConfirmed && packRowsCm.length > 0) {
      const actions = document.createElement('div');
      actions.className = 'pack-parse-alert-actions';
      const confirmBtn = document.createElement('button');
      confirmBtn.type = 'button';
      confirmBtn.className = 'mini-btn is-primary';
      confirmBtn.id = 'btn-confirm-partial-pack';
      confirmBtn.textContent = `确认忽略未识别行，仅按已识别 ${packRowsCm.length} 行填入总 CBM`;
      confirmBtn.addEventListener('click', () => {
        unparsedConfirmed = true;
        renderPackParseAlert();
        syncPackingSummary(true);
      });
      actions.append(confirmBtn);
      alertEl.append(actions);
    }
  }

  /* ===================== PACKING LIST MULTI-ROW PANEL ===================== */
  function isCompletePackRow(r) {
    return !!(r && Number.isFinite(r.L) && r.L > 0 && Number.isFinite(r.W) && r.W > 0 && Number.isFinite(r.H) && r.H > 0 && Number.isInteger(r.pcs) && r.pcs >= 1);
  }

  function getPackingStats() {
    let totalPcs = 0;
    let totalCbm = 0;
    const activeRows = (lastUnparsedLines.length > 0 && !unparsedConfirmed) ? [] : packRowsCm;
    const incompleteRowNos = [];
    activeRows.forEach((r, idx) => {
      if (!isCompletePackRow(r)) incompleteRowNos.push(idx + 1);
    });
    const hasIncomplete = incompleteRowNos.length > 0;
    const valid = hasIncomplete ? [] : activeRows.filter(isCompletePackRow);
    valid.forEach(r => {
      totalPcs += r.pcs;
      totalCbm += ((r.L * r.W * r.H) / 1e6) * r.pcs;
    });
    const dimsStr = valid
      .map(r => `${cleanNum(r.L)}x${cleanNum(r.W)}x${cleanNum(r.H)}cm*${r.pcs}pcs`)
      .join('; ');
    return { valid, totalPcs, totalCbm, dimsStr, hasIncomplete, incompleteRowNos };
  }

  function renderPackRows() {
    const listEl = $('pack-rows-list');
    if (!listEl) return;
    const unit = getSelectedPackUnit();
    const factorFromCm = unit === 'mm' ? 10 : (unit === 'inch' ? (1 / 2.54) : 1);
    const toCm = unit === 'mm' ? 0.1 : (unit === 'inch' ? 2.54 : 1);

    listEl.replaceChildren();
    packRowsCm.forEach((row, idx) => {
      const div = document.createElement('div');
      div.className = 'pack-row';
      div.innerHTML = `
        <span class="pack-row-idx">#${idx + 1}</span>
        <input type="number" min="0" step="any" data-pfield="L" placeholder="长 (${unit})" value="${row.L ? cleanNum(row.L * factorFromCm) : ''}">
        <input type="number" min="0" step="any" data-pfield="W" placeholder="宽 (${unit})" value="${row.W ? cleanNum(row.W * factorFromCm) : ''}">
        <input type="number" min="0" step="any" data-pfield="H" placeholder="高 (${unit})" value="${row.H ? cleanNum(row.H * factorFromCm) : ''}">
        <input type="number" min="1" step="1" data-pfield="pcs" placeholder="件数" value="${row.pcs > 0 ? row.pcs : ''}">
        <button type="button" class="mini-btn" data-pdel="${idx}">删除</button>
      `;
        div.querySelectorAll('input').forEach(inp => {
        inp.addEventListener('input', () => {
          const f = inp.dataset.pfield;
          const rawStr = String(inp.value || '').trim();
          if (f === 'pcs') {
            const n = Number(rawStr);
            packRowsCm[idx].pcs = (rawStr !== '' && Number.isInteger(n) && n >= 1) ? n : 0;
          } else {
            const n = Number(rawStr);
            packRowsCm[idx][f] = (rawStr !== '' && Number.isFinite(n) && n > 0) ? cleanNum(n * toCm) : 0;
          }
          // 箱规或件数发生变化后，使原先带入的单件固定毛重失效，交由下游重新分配
          packRowsCm[idx].kg = 0;
          syncPackingSummary(unparsedConfirmed);
        });
      });
      div.querySelector('[data-pdel]').addEventListener('click', () => {
        packRowsCm.splice(idx, 1);
        renderPackRows();
        syncPackingSummary(unparsedConfirmed);
      });
      listEl.append(div);
    });
    syncPackingSummary(false);
  }

  function syncPackingSummary(autoWriteCbm) {
    const rawValid = packRowsCm.filter(isCompletePackRow);
    const rawTotalPcs = rawValid.reduce((s, r) => s + r.pcs, 0);
    const rawTotalCbm = rawValid.reduce((s, r) => s + ((r.L * r.W * r.H) / 1e6) * r.pcs, 0);
    const readout = $('pack-total-readout');
    const pill = $('pack-summary-pill');

    if (lastUnparsedLines.length > 0 && !unparsedConfirmed) {
      renderPackingConflictBanner();
      const partFmt = formatCbmDisplay(rawTotalCbm);
      if (readout) {
        readout.textContent = rawValid.length
          ? `存在 ${lastUnparsedLines.length} 行未识别（已暂停沿用旧报价）：已识别 ${rawValid.length} 组 · ${rawTotalPcs} 件 · ${partFmt} CBM，请先修正未识别行或点击上方确认按钮。`
          : `共 ${lastUnparsedLines.length} 行未识别到有效长×宽×高格式，请核对上方红色提示。`;
      }
      if (pill) {
        pill.textContent = `含 ${lastUnparsedLines.length} 行未识别 · 待确认`;
      }
      if (cbmFromPack) {
        $('cbm').value = '';
        cbmFromPack = false;
      }
      if (autoWriteCbm || currentResult) {
        resetResults('箱单含未识别或待确认行，已清除旧报价防误复制；请修正后重新识别或确认忽略。', true);
      } else {
        updateCrossPageLinks();
      }
      return;
    }

    const { valid, totalPcs, totalCbm, hasIncomplete, incompleteRowNos } = getPackingStats();
    renderPackingConflictBanner();
    if (hasIncomplete) {
      const rowLabels = incompleteRowNos.map(n => `#${n}`).join('、');
      if (readout) {
        readout.textContent = `第 ${rowLabels} 行箱规未填完整（长/宽/高/正整数件数均须填写），已暂停汇总报价与跨页传参；请补全该行，或点击该行右侧「删除」移除整行。`;
      }
      if (pill) {
        pill.textContent = `第 ${rowLabels} 行待补全 · 暂停报价`;
      }
      if (cbmFromPack) {
        $('cbm').value = '';
        cbmFromPack = false;
      }
      if (autoWriteCbm || currentResult) {
        resetResults(`箱规明细第 ${rowLabels} 行未填完整，已暂停报价复制与跨页传参；请补全该行或删除整行。`, true);
      } else {
        updateCrossPageLinks();
      }
      return;
    }

    if (!valid.length) {
      if (readout) readout.textContent = '尚未录入有效分箱尺寸（可在上方粘贴箱单或点击「+ 添加箱规行」）。';
      if (pill) pill.textContent = $('packing-panel')?.open ? '收起面板 ↑' : '点击展开 ↓';
      if (autoWriteCbm && cbmFromPack) {
        $('cbm').value = '';
        cbmFromPack = false;
        resetResults('箱规明细已清空，原自动汇总的体积与旧报价已作废，请重新录入箱规或手填总体积 (CBM)。', false);
        return;
      }
      updateCrossPageLinks();
      return;
    }
    const cbmDisplay = formatCbmDisplay(totalCbm);
    const tinyPrecisionNote = (totalCbm > 0 && totalCbm < 0.001) ? '（保留箱规计算精度）' : '';
    if (readout) {
      readout.textContent = `已汇总 ${valid.length} 组箱规 · 共 ${totalPcs} 件 · 合计 ${cbmDisplay} CBM${tinyPrecisionNote}`;
    }
    if (pill) {
      pill.textContent = `已汇总 ${totalPcs} 件 / ${cbmDisplay} CBM`;
    }
    if (autoWriteCbm && totalCbm > 0) {
      $('cbm').value = String(cbmDisplay);
      cbmFromPack = true;
      renderPackingConflictBanner();
      tryLiveCalculate();
    } else {
      renderPackingConflictBanner();
    }
    updateCrossPageLinks();
  }

  function getPackingConflictState() {
    if (lastUnparsedLines.length > 0 && !unparsedConfirmed) {
      return {
        blocked: true,
        kind: 'unparsed',
        message: `箱单含 ${lastUnparsedLines.length} 行未识别文本，已暂停全部计费、报价复制与跨页传参；请先在上方确认忽略未识别行，或清空箱规改用纯手填总体积。`
      };
    }
    const stats = getPackingStats();
    if (stats.hasIncomplete) {
      const rowLabels = stats.incompleteRowNos.map(n => `#${n}`).join('、');
      return {
        blocked: true,
        kind: 'incomplete',
        message: `箱规明细第 ${rowLabels} 行未填完整（长/宽/高/正整数件数均须填写），已暂停报价计算、复制与跨页传参；请补全或删除该行。`
      };
    }
    const cStr = String($('cbm')?.value || '').trim();
    const cNum = cStr === '' ? NaN : Number(cStr);
    if (stats.valid.length > 0 && stats.totalCbm > 0 && Number.isFinite(cNum) && cNum > 0) {
      const packDisp = formatCbmDisplay(stats.totalCbm);
      const packDispNum = Number(packDisp);
      const diffRaw = Math.abs(cNum - stats.totalCbm);
      const diffDisp = Number.isFinite(packDispNum) ? Math.abs(cNum - packDispNum) : diffRaw;
      if (diffRaw > 0.005 && diffDisp > 0.005) {
        return {
          blocked: true,
          kind: 'cbm_mismatch',
          enteredCbm: cNum,
          packCbmDisp: packDisp,
          packPcs: stats.totalPcs,
          message: `总体积冲突已拦截：分箱明细合计为 ${packDisp} CBM（${stats.totalPcs} 件），但总体积框被手改为 ${cStr} CBM；为防同一份报价单和跨页链接同时出现两套体积，请选择「剥离旧箱规按手填 ${cStr} CBM 计费」或「恢复按分箱明细 ${packDisp} CBM 重算」。`
        };
      }
    }
    return { blocked: false, kind: '', message: '' };
  }

  function renderPackingConflictBanner() {
    const box = $('pack-cbm-conflict-alert');
    if (!box) return;
    const conflict = getPackingConflictState();
    if (!conflict.blocked) {
      box.hidden = true;
      box.replaceChildren();
      return;
    }
    if (conflict.kind === 'incomplete') {
      // Incomplete row alert is shown inside open packing panel + status line
      box.hidden = false;
      box.replaceChildren();
      const st = document.createElement('strong');
      st.textContent = conflict.message;
      box.append(st);
      return;
    }
    box.hidden = false;
    box.replaceChildren();

    const title = document.createElement('strong');
    const detail = document.createElement('span');
    const actions = document.createElement('div');
    actions.className = 'pack-parse-alert-actions';

    if (conflict.kind === 'cbm_mismatch') {
      title.textContent = `总体积（${conflict.enteredCbm} CBM）与当前分箱明细（${conflict.packCbmDisp} CBM · ${conflict.packPcs} 件）不一致：`;
      detail.textContent = '已暂停报价复制与带箱规跨页跳转，防止同一份测算单同时写出 2 套互相矛盾的方数与箱规。请选择以下任一方式继续：';

      const detachBtn = document.createElement('button');
      detachBtn.type = 'button';
      detachBtn.className = 'mini-btn is-primary';
      detachBtn.id = 'btn-detach-pack-use-manual-cbm';
      detachBtn.textContent = `仅按手填 ${conflict.enteredCbm} CBM 计费（剥离旧箱规）`;
      detachBtn.addEventListener('click', () => {
        packRowsCm = [];
        lastUnparsedLines = [];
        unparsedConfirmed = true;
        cbmFromPack = false;
        if ($('pack-paste-input')) $('pack-paste-input').value = '';
        hidePackParseAlert();
        renderPackRows();
        renderPackingConflictBanner();
        tryLiveCalculate(false);
      });

      const restoreBtn = document.createElement('button');
      restoreBtn.type = 'button';
      restoreBtn.className = 'mini-btn';
      restoreBtn.id = 'btn-restore-pack-cbm';
      restoreBtn.textContent = `恢复按分箱明细 ${conflict.packCbmDisp} CBM 重算`;
      restoreBtn.addEventListener('click', () => {
        $('cbm').value = String(conflict.packCbmDisp);
        cbmFromPack = true;
        renderPackingConflictBanner();
        tryLiveCalculate(false);
      });

      actions.append(detachBtn, restoreBtn);
    } else if (conflict.kind === 'unparsed') {
      title.textContent = `箱单中存在 ${lastUnparsedLines.length} 行未识别文本，已锁定暂停计费与复制：`;
      detail.textContent = '仅修改单价或实重不会解除该安全拦截；请先展开上方箱单修正文本，或选择以下任一处理方式：';

      if (packRowsCm.length > 0) {
        const ignoreBtn = document.createElement('button');
        ignoreBtn.type = 'button';
        ignoreBtn.className = 'mini-btn is-primary';
        ignoreBtn.id = 'btn-inline-confirm-partial-pack';
        ignoreBtn.textContent = `确认忽略未识别行，按已识别 ${packRowsCm.length} 组箱规填入总 CBM`;
        ignoreBtn.addEventListener('click', () => {
          unparsedConfirmed = true;
          renderPackParseAlert();
          renderPackingConflictBanner();
          syncPackingSummary(true);
        });
        actions.append(ignoreBtn);
      }

      const clearPackBtn = document.createElement('button');
      clearPackBtn.type = 'button';
      clearPackBtn.className = 'mini-btn';
      clearPackBtn.id = 'btn-inline-clear-pack-use-manual';
      clearPackBtn.textContent = '清空箱单明细，仅按上方手填总体积继续';
      clearPackBtn.addEventListener('click', () => {
        packRowsCm = [];
        lastUnparsedLines = [];
        unparsedConfirmed = true;
        cbmFromPack = false;
        if ($('pack-paste-input')) $('pack-paste-input').value = '';
        hidePackParseAlert();
        renderPackRows();
        renderPackingConflictBanner();
        tryLiveCalculate(false);
      });
      actions.append(clearPackBtn);
    }

    box.append(title, document.createElement('br'), detail, actions);
  }

  /* ===================== CROSS-PAGE CONVERSION LINKS ===================== */
  function updateCrossPageLinks() {
    const grossVal = String($('gross')?.value || '').trim();
    const cbmVal = String($('cbm')?.value || '').trim();
    const { valid, hasIncomplete } = getPackingStats();
    const conflict = getPackingConflictState();
    const totalGross = Number(grossVal) > 0 ? cleanNum(grossVal) : 0;
    const totalCbmNum = Number(cbmVal) > 0 ? cleanNum(cbmVal) : 0;

    // 存在未填完整的半行箱规、未确认解析行、或手改总 CBM 与分箱明细冲突时，重置跨页链接防传残缺/冲突箱单
    if (hasIncomplete || conflict.blocked || (lastUnparsedLines.length > 0 && !unparsedConfirmed)) {
      if ($('calc-to-uld')) $('calc-to-uld').href = 'uld.html#wb=1';
      if ($('calc-to-iccs-ct')) $('calc-to-iccs-ct').href = 'szx-iccs-ct.html';
      return;
    }

    // #19: 若多行箱单自带逐行单件重量 r.kg > 0，且其加权总毛重与当前实重框一致（或实重框未另改），原样无损带回逐行单重！
    const allMultiCarryRowKg = valid.length > 1 && valid.every(r => Number(r.kg) > 0);
    const sumRowKg = allMultiCarryRowKg
      ? valid.reduce((s, r) => s + Number(r.kg) * r.pcs, 0)
      : 0;
    const preserveMultiRowKg = allMultiCarryRowKg && (totalGross <= 0 || Math.abs(sumRowKg - totalGross) <= 0.05);

    const uldLink = $('calc-to-uld');
    if (uldLink) {
      const uldHash = new URLSearchParams();
      uldHash.set('wb', '1');
      if (valid.length === 1) {
        const r = valid[0];
        const perPieceKg = totalGross > 0 && r.pcs > 0
          ? cleanNum(totalGross / r.pcs)
          : (Number(r.kg) > 0 ? cleanNum(r.kg) : 0);
        const stBit = r.stackable === false ? 0 : 1;
        uldHash.set('rows', `${cleanNum(r.L)}x${cleanNum(r.W)}x${cleanNum(r.H)}x${perPieceKg}x${r.pcs}x${stBit}`);
      } else if (valid.length > 1) {
        const rowsParam = valid
          .map(r => `${cleanNum(r.L)}x${cleanNum(r.W)}x${cleanNum(r.H)}x${preserveMultiRowKg ? cleanNum(r.kg) : 0}x${r.pcs}x${r.stackable === false ? 0 : 1}`)
          .join(';');
        uldHash.set('rows', rowsParam);
        if (!preserveMultiRowKg && totalGross > 0) uldHash.set('lot_gross', String(totalGross));
      } else if (totalCbmNum > 0 || totalGross > 0) {
        uldHash.set('rows', `0x0x0x${totalGross > 0 ? totalGross : 0}x1x1`);
        if (totalCbmNum > 0) uldHash.set('lot_cbm', String(totalCbmNum));
      }
      uldLink.href = `uld.html#${uldHash.toString()}`;
    }

    const iccsCtLink = $('calc-to-iccs-ct');
    if (iccsCtLink) {
      const ctHash = new URLSearchParams();
      if (valid.length === 1) {
        const r = valid[0];
        const perPieceKg = totalGross > 0 && r.pcs > 0
          ? cleanNum(totalGross / r.pcs)
          : (Number(r.kg) > 0 ? cleanNum(r.kg) : 0);
        const stBit = r.stackable === false ? 0 : 1;
        ctHash.set('rows', `${cleanNum(r.L)}x${cleanNum(r.W)}x${cleanNum(r.H)}x${perPieceKg}x${r.pcs}x${stBit}`);
      } else if (valid.length > 1) {
        ctHash.set('rows', valid.map(r => `${cleanNum(r.L)}x${cleanNum(r.W)}x${cleanNum(r.H)}x${preserveMultiRowKg ? cleanNum(r.kg) : 0}x${r.pcs}x${r.stackable === false ? 0 : 1}`).join(';'));
        if (!preserveMultiRowKg && totalGross > 0) ctHash.set('lot_gross', String(totalGross));
      } else if (totalGross > 0 || totalCbmNum > 0) {
        if (totalGross > 0) ctHash.set('lot_gross', String(totalGross));
        if (totalCbmNum > 0) ctHash.set('lot_cbm', String(totalCbmNum));
      }
      const ctQs = ctHash.toString();
      iccsCtLink.href = ctQs ? `szx-iccs-ct.html#${ctQs}` : 'szx-iccs-ct.html';
    }
  }

  /* ===================== MAIN BUBBLE SHARING RENDERER ===================== */
  function renderEmptyRow(message) {
    const tbody = $('calc-results');
    tbody.replaceChildren();
    const tr = document.createElement('tr');
    tr.className = 'empty-row';
    const td = document.createElement('td');
    td.colSpan = 7;
    td.textContent = message;
    tr.append(td);
    tbody.append(tr);
  }

  function resetResults(statusText, isError) {
    currentResult = null;
    copyToken++;
    renderEmptyRow('填写上方实重、体积与单价（或点选右上角试算示例），实时生成分泡方案与 100% 不分泡基准总运费对比。');
    $('calc-output').value = '';
    $('calc-copy').disabled = true;
    const heavyPanel = $('heavy-cargo-panel');
    if (heavyPanel) heavyPanel.hidden = true;
    const status = $('calc-status');
    status.textContent = statusText;
    status.className = isError ? 'status-line is-error' : 'status-line is-muted';
    const meter = $('weight-meter');
    if (meter) meter.hidden = true;
    updateTierSection();
    updateAbSection();
    updateCrossPageLinks();
  }

  function buildSingleRowCustomerQuote(result, row) {
    const { totalPcs, dimsStr } = getPackingStats();
    const basis = result.bubble ? '全泡计费重' : '实重';
    const pcsPart = totalPcs > 0 ? `${totalPcs} 件｜` : '';
    const dimsPart = dimsStr ? `（箱规：${dimsStr}）` : '';
    const lines = [
      '【国际空运运费测算单】',
      `货物参数：${pcsPart}实重 ${fmt(result.gross)} kg｜体积 ${result.cbm} CBM${dimsPart}`,
      `体积重：${fmt(result.volume)} kg（${result.volStandardLabel}）`,
      result.bubble
        ? `计费方案：${row.name}（计费重 ${fmt(row.weight)} kg）`
        : `计费方案：重货按实重计费（计费重 ${fmt(result.fullWeight)} kg）`,
      `单价明细：空运单价 ${fmt(result.rate)}/kg${result.bubble && !row.isBaseline ? `（折合全泡等效 ${fmt(row.converted)}/kg）` : ''}${result.addon > 0 ? ` + 附加费 ${fmt(result.addon)}/kg（${result.addonBasisLabel}，基数 ${fmt(row.addonWeight)} kg）` : ''}`,
      `预计总运费：${fmtMoney(row.totalCost)}${result.bubble && !row.isBaseline && row.savedCost > 0.004 ? `（较 100% 不分泡省 ${fmtMoney(row.savedCost)}，折合${basis}全包 ${fmt(row.total)}/kg）` : ''}`,
      '注：未含最低收费及报关/提单等单票固定杂费，实际舱位与结算口径以正式订舱确认为准。'
    ];
    return lines.join('\n');
  }

  function renderCalculation(result) {
    currentResult = result;
    const basis = result.bubble ? '全泡体积重' : '实重';
    const diff = result.volume - result.gross;
    const addonNote = result.addon > 0 ? ` · 附加费${result.addonBasisLabel}` : '';
    const stdShort = result.volStandard === '6000' ? '÷6000 主单口径' : '1:167 市场口径';

    const status = $('calc-status');
    status.className = 'status-line';
    status.textContent = result.bubble
      ? `体积重 ${fmt(result.volume)} kg（${stdShort}）· 泡货（泡重差 +${fmt(diff)} kg，按收泡 20%→100% 单调对比${addonNote}）`
      : `体积重 ${fmt(result.volume)} kg（${stdShort}）· 高比重重货（实重 ≥ 体积重，按实重 ${fmt(result.fullWeight)} kg 直计，已自动展开下方配泡空间${addonNote}）`;

    const meter = $('weight-meter');
    if (meter) {
      meter.hidden = false;
      const maxWeight = Math.max(result.gross, result.volume);
      const grossPct = Math.min(100, (result.gross / maxWeight) * 100);
      const bubblePct = result.bubble ? Math.max(0, 100 - grossPct) : 0;
      $('meter-gross').style.width = grossPct.toFixed(2) + '%';
      $('meter-bubble').style.width = bubblePct.toFixed(2) + '%';
      $('legend-gross').textContent = `实重 ${fmt(result.gross)} kg`;
      $('legend-volume').textContent = result.bubble
        ? `泡重差 +${fmt(diff)} kg（100% 体积重 ${fmt(result.volume)} kg）`
        : `体积重 ${fmt(result.volume)} kg（无泡重差 · 可吃泡余量 ${fmt(result.heavyMetrics.freeBubbleWeightKg)} kg）`;
    }

    const tbody = $('calc-results');
    tbody.replaceChildren();

    const heavyPanel = $('heavy-cargo-panel');
    if (!result.bubble) {
      // Heavy cargo: render 1 clean direct-gross billing row instead of 6 duplicate rows, plus rich heavy-cargo absorption panel!
      const baseRow = result.rows[result.rows.length - 1];
      const tr = document.createElement('tr');
      const cells = [
        { text: '重货按实重直计（实重 ≥ 体积重，免分泡）', cls: '' },
        { text: `${fmt(baseRow.weight)} kg`, cls: 'num' },
        { text: fmt(baseRow.converted), cls: 'num' },
        { text: fmt(baseRow.total), cls: 'num strong-val' },
        { text: fmtMoney(baseRow.totalCost), cls: 'num cost-val' },
        { text: `可配泡 +${result.heavyMetrics.freeBubbleCbm.toFixed(2)} CBM`, cls: 'num save-val' }
      ];
      cells.forEach(c => {
        const td = document.createElement('td');
        if (c.cls) td.className = c.cls;
        td.textContent = c.text;
        tr.append(td);
      });
      const actTd = document.createElement('td');
      actTd.className = 'num';
      const cpBtn = document.createElement('button');
      cpBtn.type = 'button';
      cpBtn.className = 'row-copy-btn';
      cpBtn.textContent = '复制报价';
      cpBtn.addEventListener('click', () => {
        const quoteTxt = buildSingleRowCustomerQuote(result, baseRow);
        copyTextToClipboard(quoteTxt, ok => {
          if (ok) {
            hideManualCopyFallback('calc-row-manual-copy');
            flashBtnText(cpBtn, '✓ 已复制');
          } else {
            flashBtnText(cpBtn, '请手动复制 ↓');
            showManualCopyFallback('calc-row-manual-copy', 'calc-row-manual-ta', quoteTxt);
          }
        });
      });
      actTd.append(cpBtn);
      tr.append(actTd);
      tbody.append(tr);

      if (heavyPanel) {
        heavyPanel.hidden = false;
        const hm = result.heavyMetrics;
        const ratioInt = Math.round(hm.densityKgPerCbm);
        const tierHint = hm.densityKgPerCbm >= 500 ? '1:500 超高比重区间' : (hm.densityKgPerCbm >= 300 ? '1:300 重货区间' : '平重货区间');
        const flatLbl = $('heavy-flat-cbm-label');
        if (flatLbl) {
          flatLbl.textContent = result.volStandard === '6000' ? '÷6000 平货临界总体积' : '1:167 平货临界总体积';
        }
        $('heavy-density-val').textContent = `1 : ${ratioInt}（${hm.densityKgPerCbm.toFixed(1)} kg/CBM）`;
        $('heavy-flat-cbm-val').textContent = `${hm.maxFlatCbm.toFixed(2)} CBM（当前仅 ${result.cbm} CBM）`;
        $('heavy-free-cbm-val').textContent = hm.freeBubbleCbm > 0.005
          ? `+${hm.freeBubbleCbm.toFixed(2)} CBM（约 ${fmt(hm.freeBubbleWeightKg)} kg 泡差）`
          : (result.volStandard === '6000' ? '刚好 ÷6000 平货临界点' : '刚好 1:167 平货临界点');
        $('heavy-panel-tip').textContent = hm.freeBubbleCbm > 0.005
          ? `实操策略：① 该货处于 ${tierHint}，占重不占方；② 在原实重不变时外包装放大不超过 +${hm.freeBubbleCbm.toFixed(2)} CBM 均不增加主单 ${fmt(result.fullWeight)} kg 计费重；若拿去与轻泡货合票对冲，真实可吃平的泡货总方数见上方反推栏。`
          : `当前货物刚好处于平货平衡线（${tierHint}），按实重 ${fmt(result.fullWeight)} kg 计收，无额外净泡重差损耗。`;
        updateHeavyMixReadout(result);
      }
    } else {
      if (heavyPanel) heavyPanel.hidden = true;
      result.rows.forEach(r => {
        const tr = document.createElement('tr');
        if (r.isBaseline) tr.className = 'is-baseline-row';
        else if (r.isCustom) tr.className = 'is-custom-row';
        const saveText = r.isBaseline
          ? '基准对照'
          : (r.savedCost > 0.004 ? `省 ${fmtMoney(r.savedCost)}` : '0.00');
        const cells = [
          { text: `${r.name}（收泡 ${(r.ratio * 100).toFixed(2)}%）`, cls: '' },
          { text: `${fmt(r.weight)} kg`, cls: 'num' },
          { text: fmt(r.converted), cls: 'num' },
          { text: fmt(r.total), cls: 'num strong-val' },
          { text: fmtMoney(r.totalCost), cls: 'num cost-val' },
          { text: saveText, cls: 'num save-val' }
        ];
        cells.forEach(c => {
          const td = document.createElement('td');
          if (c.cls) td.className = c.cls;
          td.textContent = c.text;
          tr.append(td);
        });
        const actTd = document.createElement('td');
        actTd.className = 'num';
        const cpBtn = document.createElement('button');
        cpBtn.type = 'button';
        cpBtn.className = 'row-copy-btn';
        cpBtn.textContent = '复制本档';
        cpBtn.addEventListener('click', () => {
          const quoteTxt = buildSingleRowCustomerQuote(result, r);
          copyTextToClipboard(quoteTxt, ok => {
            if (ok) {
              hideManualCopyFallback('calc-row-manual-copy');
              flashBtnText(cpBtn, '✓ 已复制');
            } else {
              flashBtnText(cpBtn, '请手动复制 ↓');
              showManualCopyFallback('calc-row-manual-copy', 'calc-row-manual-ta', quoteTxt);
            }
          });
        });
        actTd.append(cpBtn);
        tr.append(actTd);
        tbody.append(tr);
      });
    }

    if (!result.bubble) {
      const hm = result.heavyMetrics;
      const baseRow = result.rows[result.rows.length - 1];
      $('calc-output').value = [
        '重货计费与配泡空间测算（不替代渠道正式报价）',
        `实重 ${fmt(result.gross)} kg｜体积 ${result.cbm} CBM｜体积重 ${fmt(result.volume)} kg（${result.volStandardLabel}）`,
        `实测比重 1:${Math.round(hm.densityKgPerCbm)}（${hm.densityKgPerCbm.toFixed(1)} kg/CBM）｜计费重 ${fmt(baseRow.weight)} kg（重货按实重）`,
        `单价 ${fmt(result.rate)}/kg + 附加单价 ${fmt(result.addon)}/kg（${result.addonBasisLabel}，基数 ${fmt(baseRow.addonWeight)} kg） → 预计总运费 ${fmtMoney(baseRow.totalCost)}`,
        `配泡空间：平货临界总体积 ${hm.maxFlatCbm.toFixed(2)} CBM，可免费混拼 +${hm.freeBubbleCbm.toFixed(2)} CBM 净泡空间（折合 ${fmt(hm.freeBubbleWeightKg)} kg 泡重余量）而不增加主单计费重。`
      ].join('\n');
    } else {
      $('calc-output').value = [
        '分泡测算（不替代渠道正式报价）',
        `实重 ${fmt(result.gross)} kg｜体积 ${result.cbm} CBM｜体积重 ${fmt(result.volume)} kg（${result.volStandardLabel}）`,
        `参与分泡单价 ${fmt(result.rate)}/kg｜附加单价 ${fmt(result.addon)}/kg（附加费基数：${result.addonBasisLabel}）`,
        ...result.rows.map((r, idx) => {
          const saveDesc = r.isBaseline
            ? '基准对照'
            : (r.savedCost > 0.004 ? `较不分泡省 ${fmtMoney(r.savedCost)}` : '无分泡差额');
          return `${idx + 1}. ${r.name}（收泡 ${(r.ratio * 100).toFixed(2)}%）：计费重 ${fmt(r.weight)} kg｜等效单价 ${fmt(r.converted)}/kg｜含附加折算 ${fmt(r.total)}/kg（按${basis}）｜预计总运费 ${fmtMoney(r.totalCost)}（${saveDesc}）`;
        }),
        '注：预计总运费 = 参与分泡单价 × 分泡计费重 + 附加单价 × 所选附加费基数重（请勿用分泡计费重重复乘折算单价）；未含最低收费及其他单票固定杂费，实际计费口径以承运渠道确认为准。'
      ].join('\n');
    }
    $('calc-copy').disabled = false;

    updateTierSection();
    updateAbSection();
    updateCrossPageLinks();
  }

  let latestHeavyMixCandidate = null;

  function updateHeavyMixReadout(result) {
    const readoutEl = $('heavy-mix-readout');
    const applyBtn = $('btn-apply-heavy-mix');
    if (!readoutEl) return;
    if (!result || result.bubble) {
      latestHeavyMixCandidate = null;
      readoutEl.textContent = '';
      if (applyBtn) applyBtn.disabled = true;
      return;
    }
    const hm = result.heavyMetrics;
    const rhoSelect = $('heavy-light-rho');
    const targetRho = Number(rhoSelect?.value || 100);
    const k = result.divisorPerCbm;
    if (!(hm.freeBubbleWeightKg > 0.5) || !(targetRho > 0 && targetRho < k - 1)) {
      latestHeavyMixCandidate = null;
      if (applyBtn) applyBtn.disabled = true;
      readoutEl.innerHTML = '当前已处于平货平衡临界线（无多余吃泡余量）；可打开右上角 <a href="notes.html#note=2026-12-freighter-density-mixing-logic" style="color:var(--accent);font-weight:600;">《Freighter 泡重比与重泡混拼底层逻辑》</a> 查阅各机型满舱平衡密度与物理装板边界。';
      return;
    }
    const exactLightCbm = hm.freeBubbleWeightKg / (k - targetRho);
    const lightCbm = Math.floor(exactLightCbm * 100 + 1e-6) / 100;
    const lightGross = +(lightCbm * targetRho).toFixed(2);
    const mixGross = +(result.gross + lightGross).toFixed(2);
    const mixCbm = +(result.cbm + lightCbm).toFixed(2);
    const savedCw = +((k * lightCbm) - lightGross).toFixed(2);
    latestHeavyMixCandidate = { mixGross, mixCbm };
    if (applyBtn) applyBtn.disabled = false;

    readoutEl.innerHTML = `若与 <strong>1:${targetRho}</strong> 轻泡货合票对冲：最多可满额吃平 <strong>${lightCbm.toFixed(2)} CBM</strong>（实重 <strong>${fmt(lightGross)} kg</strong>）泡货 → 合票共 <strong>${fmt(mixGross)} kg / ${mixCbm.toFixed(2)} CBM</strong> 刚好踩准平泡线，物理抵消 <strong>${fmt(savedCw)} kg</strong> 泡重差（装板前须同步核查单板 <code>MGW</code> 与可叠放性）。`;
  }

  function getCustomRatioState() {
    const inputEl = $('custom-bubble-pct');
    const raw = String(inputEl?.value ?? '').trim();
    if (raw === '') {
      // Native number input can return empty value when user types non-numeric text (validity.badInput)
      if (inputEl && inputEl.validity && inputEl.validity.badInput) {
        return {
          valid: false,
          ratio: null,
          raw: '',
          error: '自定义收泡比例须填写 0～100 之间的数字（如 45 表示收泡 45%），已忽略无效输入（其余 8 档正常测算）。'
        };
      }
      return { valid: true, ratio: null, raw: '', error: '' };
    }
    const pct = Number(raw);
    if (!Number.isFinite(pct) || pct < 0 || pct > 100) {
      return {
        valid: false,
        ratio: null,
        raw,
        error: `自定义收泡比例需在 0%～100% 之间（如 45 表示收泡 45%），当前输入「${raw}%」超出范围，已忽略自定义档位（其余 8 档正常测算）。`
      };
    }
    return { valid: true, ratio: pct / 100, raw, error: '' };
  }

  function syncCustomRatioValidation() {
    const state = getCustomRatioState();
    const inputEl = $('custom-bubble-pct');
    const errEl = $('custom-bubble-error');
    if (inputEl) {
      inputEl.classList.toggle('is-invalid', !state.valid);
      if (!state.valid) inputEl.setAttribute('aria-invalid', 'true');
      else inputEl.removeAttribute('aria-invalid');
    }
    if (errEl) {
      if (!state.valid) {
        errEl.textContent = state.error;
        errEl.hidden = false;
      } else {
        errEl.textContent = '';
        errEl.hidden = true;
      }
    }
    return state;
  }

  function getOptionalCustomRatio() {
    return getCustomRatioState().ratio;
  }

  function tryLiveCalculate(showValidationError) {
    const customState = syncCustomRatioValidation();
    renderPackingConflictBanner();
    const packConflict = getPackingConflictState();
    if (packConflict.blocked) {
      resetResults(packConflict.message, true);
      return;
    }
    const gStr = String($('gross').value || '').trim();
    const cStr = String($('cbm').value || '').trim();
    const rStr = String($('rate').value || '').trim();
    const aStr = String($('addon').value || '').trim();

    if (!gStr || !cStr || !rStr) {
      if (showValidationError) {
        resetResults('请填齐大于 0 的实重、体积与参与分泡单价。', true);
      } else if (gStr && cStr && Number(gStr) > 0 && Number(cStr) > 0) {
        const std = getSelectedVolStandard();
        const div = std === '6000' ? (1000 / 6) : 167;
        const vol = std === '6000' ? roundHalfKg(Number(cStr) * div) : Number(cStr) * div;
        const stdTag = std === '6000' ? '÷6000 主单口径' : '1:167 市场口径';
        resetResults(`已带入实重 ${fmt(Number(gStr))} kg / 体积 ${Number(cStr)} CBM（${stdTag}体积重 ${fmt(vol)} kg），输入上方「参与分泡单价」即刻生成各档总运费。`, false);
      } else {
        resetResults('填写货物实重、体积与单价即可实时显示分泡总价、靠级与配泡结果。', false);
      }
      return;
    }

    try {
      const parsed = parseInputs([gStr, cStr, rStr, aStr === '' ? '0' : aStr], {
        addonBasis: getSelectedAddonBasis(),
        volStandard: getSelectedVolStandard(),
        customRatio: customState.ratio
      });
      renderCalculation(parsed);
    } catch (error) {
      resetResults(error.message, Boolean(showValidationError));
    }
  }

  /* ===================== TIER BREAK-POINT UI ===================== */
  function getEffectiveTierCw() {
    const src = $('tier-cw-source')?.value || '0.3333';
    const customWrap = $('tier-custom-cw-wrap');
    if (customWrap) customWrap.style.display = src === 'custom' ? 'inline-flex' : 'none';
    if (src === 'custom') {
      return Number($('tier-custom-cw')?.value || 0);
    }
    const g = Number($('gross')?.value || 0);
    const c = Number($('cbm')?.value || 0);
    if (!(g > 0 && c > 0)) return 0;
    const std = getSelectedVolStandard();
    const div = std === '6000' ? (1000 / 6) : 167;
    const vol = std === '6000' ? roundHalfKg(c * div) : c * div;
    const gRounded = std === '6000' ? roundHalfKg(g) : g;
    if (vol <= g || src === 'full') return Math.max(gRounded, vol);
    let ratio = 1;
    if (src === 'custom_ratio') {
      const cr = getOptionalCustomRatio();
      ratio = cr !== null ? cr : 1;
    } else {
      ratio = src === '0.3333' ? (1 / 3) : Number(src);
    }
    const rawCw = g + (vol - g) * ratio;
    return std === '6000' ? roundHalfKg(rawCw) : rawCw;
  }

  function updateTierSection() {
    const verdictEl = $('tier-verdict');
    const copyBtn = $('btn-tier-copy');
    if (!verdictEl) return;

    const packConflict = getPackingConflictState();
    if (packConflict.blocked) {
      verdictEl.className = 'verdict-banner';
      verdictEl.textContent = '上方箱单明细存在未识别或总体积冲突，已同步暂停靠级测算与复制；请先在上方确认箱单或体积来源。';
      if (copyBtn) copyBtn.disabled = true;
      latestTierCopyText = '';
      return;
    }

    const customState = syncCustomRatioValidation();
    if (($('tier-cw-source')?.value || '') === 'custom_ratio' && !customState.valid) {
      verdictEl.className = 'verdict-banner';
      verdictEl.innerHTML = '<strong>自定义收泡比例超出范围（已暂停靠级测算）：</strong>上方「自定义收泡比例」须填写 <strong>0%～100%</strong> 之间的有效数值，请修正后再测算。';
      if (copyBtn) copyBtn.disabled = true;
      latestTierCopyText = '';
      return;
    }

    const cw = getEffectiveTierCw();
    const tierFieldDefs = [
      { key: 'm', id: 'tier-m', label: '最低收费 M', allowZero: true },
      { key: 'n', id: 'tier-n', label: 'N (<45kg)', allowZero: false },
      { key: '45', id: 'tier-45', label: '+45kg', allowZero: false },
      { key: '100', id: 'tier-100', label: '+100kg', allowZero: false },
      { key: '300', id: 'tier-300', label: '+300kg', allowZero: false },
      { key: '500', id: 'tier-500', label: '+500kg', allowZero: false },
      { key: '1000', id: 'tier-1000', label: '+1000kg', allowZero: false }
    ];
    const tierRates = {};
    const badTierLabels = [];
    for (const fd of tierFieldDefs) {
      const el = $(fd.id);
      const rawStr = el ? String(el.value || '').trim() : '';
      if (!rawStr) {
        if (el) el.classList.remove('is-invalid');
        tierRates[fd.key] = 0;
        continue;
      }
      const numVal = Number(rawStr);
      const invalid = !Number.isFinite(numVal) || (fd.allowZero ? numVal < 0 : numVal <= 0);
      if (el) el.classList.toggle('is-invalid', invalid);
      if (invalid) {
        badTierLabels.push(`${fd.label}（当前填 ${rawStr}）`);
      }
      tierRates[fd.key] = numVal;
    }
    if (badTierLabels.length > 0) {
      verdictEl.className = 'verdict-banner is-warn';
      verdictEl.setAttribute('role', 'alert');
      verdictEl.innerHTML = `<strong>阶梯运价输入有误（已暂停靠级测算）：</strong>${badTierLabels.join('、')} 须为有效正数（最低收费 M 可留空或填 ≥ 0），请修正后再复制靠级结果。`;
      if (copyBtn) copyBtn.disabled = true;
      latestTierCopyText = '';
      return;
    }
    verdictEl.removeAttribute('role');

    const filledCount = TIER_BRACKETS.filter(t => tierRates[t.key] > 0).length;
    if (!(cw > 0) || filledCount === 0) {
      verdictEl.className = 'verdict-banner';
      verdictEl.textContent = '填写上方货物重量体积（或切为手动指定计费重）并输入至少两档阶梯单价，即可自动算出靠级临界点与立省金额。';
      if (copyBtn) copyBtn.disabled = true;
      latestTierCopyText = '';
      return;
    }

    const res = evaluateTierBreakpoint(cw, tierRates);
    if (!res || res.error) {
      if (copyBtn) copyBtn.disabled = true;
      latestTierCopyText = '';
      return;
    }

    if (res.bestOption.type === 'missing_tier') {
      verdictEl.className = 'verdict-banner is-info';
      const missLbl = res.missingBracket ? res.missingBracket.label : '对应重量档';
      const skipNote = res.hasSkippedLowerN ? '（已填的 N (<45kg) 散货价仅适用于 45kg 以下，严禁跨空档直乘当前计费重）' : '';
      verdictEl.innerHTML = `<strong>缺少本档 ${missLbl} 及更高档有效单价：</strong>当前计费重 <strong>${fmt(res.inputCw)} kg</strong> 归属 <strong>${missLbl}</strong> 档${skipNote}，请补填上方 <strong>${missLbl}</strong> 或更高门槛档单价后再测算。`;
      latestTierCopyText = '';
      if (copyBtn) copyBtn.disabled = true;
      return;
    }

    if (res.bestOption.type === 'bump') {
      verdictEl.className = 'verdict-banner is-win';
      const rawNaturalProd = res.inputCw * res.naturalTier.rate;
      const baseDesc = res.minTriggered
        ? `按本档 ${res.naturalTier.label} 实算 ${fmt(res.inputCw)} × ${fmt(res.naturalTier.rate)} = ${fmtMoney(rawNaturalProd)}（触发最低收费 M 实收 ${fmtMoney(res.naturalCost)}）`
        : `按本档 ${res.naturalTier.label} 实算需 ${fmt(res.inputCw)} × ${fmt(res.naturalTier.rate)} = ${fmtMoney(res.naturalCost)}`;
      const bumpHtmlDesc = res.bestOption.minTriggered
        ? `靠 ${res.bestOption.tier.label}（${res.bestOption.billedCw} kg × ${fmt(res.bestOption.rate)}/kg = ${fmtMoney(res.bestOption.rawCost)}，触发最低收费 M = ${fmtMoney(res.minCharge)} → 实收 ${fmtMoney(res.bestOption.cost)}）`
        : `靠 ${res.bestOption.billedCw} kg 等级按 ${fmt(res.bestOption.rate)}/kg 计收仅需 ${fmtMoney(res.bestOption.cost)}`;
      const bumpPlainDesc = res.bestOption.minTriggered
        ? `靠 ${res.bestOption.tier.label}（${res.bestOption.billedCw} kg × ${fmt(res.bestOption.rate)}/kg = ${fmtMoney(res.bestOption.rawCost)}，触发最低收费 M 实收 ${fmtMoney(res.bestOption.cost)}）`
        : `靠 ${res.bestOption.tier.label}（${res.bestOption.billedCw} kg × ${fmt(res.bestOption.rate)}/kg）计收仅 ${fmtMoney(res.bestOption.cost)}`;
      verdictEl.innerHTML = `<strong>触发自动靠级优惠（立省 ${fmtMoney(res.bestOption.saved)}）：</strong>当前计费重 <strong>${fmt(res.inputCw)} kg</strong> 已越过 <strong>${res.bestOption.tier.label}</strong> 靠级临界点（<strong>${fmt(res.bestOption.breakPointKg)} kg</strong>）——${baseDesc}；<strong>${bumpHtmlDesc}</strong>！`;
      latestTierCopyText = `【阶梯运价靠级测算】当前计费重 ${fmt(res.inputCw)} kg（超靠级临界点 ${fmt(res.bestOption.breakPointKg)} kg）：原档 ${res.naturalTier.label} 实算为 ${fmtMoney(res.naturalCost)}，${bumpPlainDesc}，立省 ${fmtMoney(res.bestOption.saved)}。`;
    } else if (res.bestOption.type === 'threshold') {
      verdictEl.className = 'verdict-banner is-info';
      const missLbl = res.missingBracket ? res.missingBracket.label : '适用低档';
      const skipNote = res.hasSkippedLowerN ? '（注：已填 N (<45kg) 仅适用于 <45kg 散货，不跨空档套用）' : '';
      const rawThreshProd = res.bestOption.billedCw * res.bestOption.rate;
      const threshFormula = res.minTriggered
        ? `${res.bestOption.billedCw} kg × ${fmt(res.bestOption.rate)}/kg = ${fmtMoney(rawThreshProd)}，低于最低收费 M → 实收 ${fmtMoney(res.bestOption.cost)}`
        : `${res.bestOption.billedCw} kg × ${fmt(res.bestOption.rate)}/kg = ${fmtMoney(res.bestOption.cost)}`;
      const otherThresholds = res.higherCandidates.length > 1
        ? `；其余已填高档门槛候选：${res.higherCandidates.filter(c => c.tier.key !== res.bestOption.tier.key).map(c => {
            const p = c.billedCw * c.rate;
            return c.minTriggered
              ? `${c.tier.label} 门槛 ${c.billedCw} kg × ${fmt(c.rate)} = ${fmtMoney(p)}（取最低收费 ${fmtMoney(c.cost)}）`
              : `${c.tier.label} 门槛 ${c.billedCw} kg × ${fmt(c.rate)} = ${fmtMoney(c.cost)}`;
          }).join('、')}`
        : '';
      verdictEl.innerHTML = `<strong>未填本档 ${missLbl} 单价，仅展示按已填高档门槛起算方案：</strong>当前计费重 <strong>${fmt(res.inputCw)} kg</strong> 所属 <strong>${missLbl}</strong> 单价未填${skipNote}，不得直接用 ${res.bestOption.tier.label} 单价乘 ${fmt(res.inputCw)} kg；按已填更高档门槛计收最优为 <strong>${res.bestOption.tier.label}（${threshFormula}）</strong>${otherThresholds}。请补填上方 <strong>${missLbl}</strong> 单价后再对比本档实算。`;
      latestTierCopyText = `【阶梯运价靠级测算】当前计费重 ${fmt(res.inputCw)} kg（未填本档 ${missLbl} 单价），按已填高档 ${res.bestOption.tier.label} 门槛（${threshFormula}）起算。`;
    } else {
      verdictEl.className = 'verdict-banner is-info';
      const rawNaturalProd = res.inputCw * res.naturalTier.rate;
      const naturalExprHtml = res.minTriggered
        ? `当前计费重 <strong>${fmt(res.inputCw)} kg</strong> × ${fmt(res.naturalTier.rate)}/kg = ${fmtMoney(rawNaturalProd)}，低于最低收费 M → <strong>实收 ${fmtMoney(res.naturalCost)}</strong>`
        : `当前计费重 <strong>${fmt(res.inputCw)} kg</strong> × ${fmt(res.naturalTier.rate)}/kg = <strong>${fmtMoney(res.naturalCost)}</strong>`;
      const naturalExprPlain = res.minTriggered
        ? `原价 ${fmt(res.inputCw)} kg × ${fmt(res.naturalTier.rate)}/kg = ${fmtMoney(rawNaturalProd)}，触发最低收费 M 实收 ${fmtMoney(res.naturalCost)}`
        : `${fmt(res.inputCw)} kg × ${fmt(res.naturalTier.rate)}/kg = ${fmtMoney(res.naturalCost)}`;
      const tieCand = res.higherCandidates.find(c => c.isTie) || null;
      if (tieCand) {
        const tieDetail = tieCand.minTriggered
          ? `${tieCand.billedCw} kg × ${fmt(tieCand.rate)}/kg = ${fmtMoney(tieCand.rawCost)}，同样触发最低收费 M = ${fmtMoney(res.minCharge)} 实收 ${fmtMoney(tieCand.cost)}`
          : `${tieCand.billedCw} kg × ${fmt(tieCand.rate)}/kg = ${fmtMoney(tieCand.cost)}`;
        verdictEl.innerHTML = `<strong>本档 ${res.naturalTier.label} 与靠 ${tieCand.tier.label} 计收持平（均为 ${fmtMoney(res.naturalCost)}）：</strong>${naturalExprHtml}；靠 ${tieCand.tier.label}（${tieDetail}）总价相同。`;
        latestTierCopyText = `【阶梯运价靠级测算】当前计费重 ${fmt(res.inputCw)} kg：本档 ${res.naturalTier.label}（${naturalExprPlain}）与靠 ${tieCand.tier.label}（${tieDetail}）计收持平，均为 ${fmtMoney(res.naturalCost)}。`;
      } else {
        let nextHint = '（已处最高填报重量档）';
        if (res.nextCandidate) {
          if (res.minTriggered && res.nextCandidate.minConstrained) {
            nextHint = `；下一档 ${res.nextCandidate.tier.label} 门槛费亦受最低收费 M = ${fmtMoney(res.minCharge)} 约束，无需靠级`;
          } else {
            nextHint = `；下一档 ${res.nextCandidate.tier.label}（${fmt(res.nextCandidate.rate)}/kg）靠级临界点为 <strong>${fmt(res.nextCandidate.breakPointKg)} kg</strong>（还差 ${fmt(Math.max(0, res.nextCandidate.breakPointKg - res.inputCw))} kg 触发靠级，硬靠需 ${fmtMoney(res.nextCandidate.cost)} 不划算）`;
          }
        }
        verdictEl.innerHTML = `<strong>按本档 ${res.naturalTier.label} 实算最优：</strong>${naturalExprHtml}${nextHint}。`;
        latestTierCopyText = `【阶梯运价靠级测算】当前计费重 ${fmt(res.inputCw)} kg，按本档 ${res.naturalTier.label} 实算最优（${naturalExprPlain}）${res.nextCandidate ? `；下一档 ${res.nextCandidate.tier.label} 靠级临界点为 ${fmt(res.nextCandidate.breakPointKg)} kg` : ''}。`;
      }
    }
    if (copyBtn) copyBtn.disabled = false;
  }

  /* ===================== DUAL-CHANNEL A vs B PK UI ===================== */
  function updateAbSection() {
    const verdictEl = $('ab-verdict');
    const copyBtn = $('btn-ab-copy');
    const cardA = $('ab-card-a');
    const cardB = $('ab-card-b');
    if (!verdictEl) return;

    const packConflict = getPackingConflictState();
    if (packConflict.blocked) {
      cardA?.classList.remove('is-winner');
      cardB?.classList.remove('is-winner');
      $('ab-badge-a').textContent = '待确认';
      $('ab-badge-b').textContent = '待确认';
      $('ab-a-cw').textContent = '计费重：—';
      $('ab-a-total').textContent = '总价：—';
      $('ab-b-cw').textContent = '计费重：—';
      $('ab-b-total').textContent = '总价：—';
      verdictEl.className = 'verdict-banner';
      verdictEl.textContent = '上方箱单明细存在未识别或总体积冲突，已同步暂停双渠道比价与复制；请先在上方确认箱单或体积来源。';
      if (copyBtn) copyBtn.disabled = true;
      latestAbCopyText = '';
      return;
    }

    const gross = Number($('gross')?.value || 0);
    const cbm = Number($('cbm')?.value || 0);
    const customState = syncCustomRatioValidation();
    const optCr = customState.ratio;
    if (!customState.valid && ($('ab-a-ratio')?.value === 'custom_ratio' || $('ab-b-ratio')?.value === 'custom_ratio')) {
      cardA?.classList.remove('is-winner');
      cardB?.classList.remove('is-winner');
      $('ab-badge-a').textContent = '待修正';
      $('ab-badge-b').textContent = '待修正';
      $('ab-a-cw').textContent = '计费重：—';
      $('ab-a-total').textContent = '总价：—';
      $('ab-b-cw').textContent = '计费重：—';
      $('ab-b-total').textContent = '总价：—';
      verdictEl.className = 'verdict-banner';
      verdictEl.innerHTML = '<strong>自定义收泡比例超出范围（已暂停比价）：</strong>上方「自定义收泡比例」须填写 <strong>0%～100%</strong> 之间的有效数值，请修正后再比价。';
      if (copyBtn) copyBtn.disabled = true;
      latestAbCopyText = '';
      return;
    }
    function resolveAbChannelRatio(selectId) {
      const sel = $(selectId);
      const rawVal = sel?.value || '1';
      if (rawVal === 'custom_ratio') {
        const eff = optCr !== null ? optCr : 1;
        return {
          ratio: eff,
          policyText: optCr !== null ? `自定义收泡 ${(eff * 100).toFixed(1).replace(/\.0$/, '')}%` : '自定义未填（暂按100%全泡）'
        };
      }
      return {
        ratio: Number(rawVal || 1),
        policyText: sel?.selectedOptions?.[0]?.textContent || ''
      };
    }
    const ratioA = resolveAbChannelRatio('ab-a-ratio');
    const ratioB = resolveAbChannelRatio('ab-b-ratio');
    const chA = {
      rate: Number($('ab-a-rate')?.value || 0),
      ratio: ratioA.ratio,
      addon: Number($('ab-a-addon')?.value || 0),
      flat: Number($('ab-a-flat')?.value || 0),
      policyText: ratioA.policyText
    };
    const chB = {
      rate: Number($('ab-b-rate')?.value || 0),
      ratio: ratioB.ratio,
      addon: Number($('ab-b-addon')?.value || 0),
      flat: Number($('ab-b-flat')?.value || 0),
      policyText: ratioB.policyText
    };

    const curAddonBasis = getSelectedAddonBasis();
    const curAddonLbl = ADDON_BASIS_LABELS[curAddonBasis] || '按不分泡计费重（实重与体积重取大）';
    if ($('ab-a-addon-lbl')) $('ab-a-addon-lbl').textContent = `附加单价 (/kg, ${curAddonLbl})`;
    if ($('ab-b-addon-lbl')) $('ab-b-addon-lbl').textContent = `附加单价 (/kg, ${curAddonLbl})`;

    const rawAbFields = [
      { id: 'ab-a-rate', label: '方案 A 空运单价', allowZero: false },
      { id: 'ab-a-addon', label: '方案 A 附加单价', allowZero: true },
      { id: 'ab-a-flat', label: '方案 A 单票杂费', allowZero: true },
      { id: 'ab-b-rate', label: '方案 B 空运单价', allowZero: false },
      { id: 'ab-b-addon', label: '方案 B 附加单价', allowZero: true },
      { id: 'ab-b-flat', label: '方案 B 单票杂费', allowZero: true }
    ];
    const invalidAbField = rawAbFields.find(f => {
      const el = $(f.id);
      if (!el) return false;
      const s = String(el.value || '').trim();
      if (s === '') return false;
      const n = Number(s);
      if (!Number.isFinite(n)) return true;
      return f.allowZero ? n < 0 : n <= 0;
    });
    if (invalidAbField) {
      cardA?.classList.remove('is-winner');
      cardB?.classList.remove('is-winner');
      $('ab-badge-a').textContent = '待修正';
      $('ab-badge-b').textContent = '待修正';
      $('ab-a-cw').textContent = '计费重：—';
      $('ab-a-total').textContent = '总价：—';
      $('ab-b-cw').textContent = '计费重：—';
      $('ab-b-total').textContent = '总价：—';
      verdictEl.className = 'verdict-banner';
      verdictEl.innerHTML = `<strong>输入费用无效（已暂停比价）：</strong>「${invalidAbField.label}」不可为负数${invalidAbField.allowZero ? '' : '或 0'}，请修正为有效数值后再比价（如需折让请直接折算至单价或单列说明）。`;
      if (copyBtn) copyBtn.disabled = true;
      latestAbCopyText = '';
      return;
    }

    const pk = evaluateChannelPk(gross, cbm, getSelectedVolStandard(), chA, chB, curAddonBasis);
    if (!pk) {
      cardA?.classList.remove('is-winner');
      cardB?.classList.remove('is-winner');
      $('ab-badge-a').textContent = '待测算';
      $('ab-badge-b').textContent = '待测算';
      $('ab-a-cw').textContent = '计费重：—';
      $('ab-a-total').textContent = '总价：—';
      $('ab-b-cw').textContent = '计费重：—';
      $('ab-b-total').textContent = '总价：—';
      verdictEl.className = 'verdict-banner';
      verdictEl.textContent = '在上方填写货物实重与体积后，输入 A / B 两家渠道报价即可实时比出总运费胜负。';
      if (copyBtn) copyBtn.disabled = true;
      latestAbCopyText = '';
      return;
    }

    $('ab-a-cw').textContent = `计费重：${fmt(pk.resA.cw)} kg（全包折合 ${fmt(pk.resA.eqAllInPerFullKg)}/kg）`;
    $('ab-a-total').textContent = `总价：${fmtMoney(pk.resA.totalCost)}`;
    $('ab-b-cw').textContent = `计费重：${fmt(pk.resB.cw)} kg（全包折合 ${fmt(pk.resB.eqAllInPerFullKg)}/kg）`;
    $('ab-b-total').textContent = `总价：${fmtMoney(pk.resB.totalCost)}`;

    cardA.classList.toggle('is-winner', pk.winner === 'A');
    cardB.classList.toggle('is-winner', pk.winner === 'B');
    $('ab-badge-a').textContent = pk.winner === 'A' ? '总价更省 ✓' : (pk.winner === 'tie' ? '总价持平' : `贵 +${fmtMoney(pk.diff)}`);
    $('ab-badge-b').textContent = pk.winner === 'B' ? '总价更省 ✓' : (pk.winner === 'tie' ? '总价持平' : `贵 +${fmtMoney(pk.diff)}`);

    verdictEl.className = 'verdict-banner is-win';
    if (pk.winner === 'tie') {
      verdictEl.innerHTML = `<strong>两方案总运费完全持平（${fmtMoney(pk.resA.totalCost)}）：</strong>可优先选择直飞班期更稳或 CCO 截单更充裕的渠道。`;
    } else {
      const winName = pk.winner === 'A' ? '方案 A' : '方案 B';
      const loseName = pk.winner === 'A' ? '方案 B' : '方案 A';
      const winRes = pk.winner === 'A' ? pk.resA : pk.resB;
      const perKgSave = pk.diff / pk.fullWt;
      verdictEl.innerHTML = `<strong>${winName} 总价胜出（比 ${loseName} 立省 ${fmtMoney(pk.diff)}）：</strong>${winName} 落地总费用 <strong>${fmtMoney(winRes.totalCost)}</strong>（按全泡 ${fmt(pk.fullWt)} kg 折算全包单价 <strong>${fmt(winRes.eqAllInPerFullKg)}/kg</strong>，每 kg 省 ${fmt(perKgSave)}）。`;
    }
    latestAbCopyText = [
      `【空运双渠道总价对比】实重 ${fmt(pk.gross)} kg｜体积 ${pk.cbm} CBM｜全泡重 ${fmt(pk.volWt)} kg（附加费口径：${pk.addonBasisLabel}）`,
      `1. 方案 A（${chA.policyText}，单价 ${fmt(chA.rate)}/kg + 附加 ${fmt(chA.addon)}/kg + 杂费 ${fmt(chA.flat)}）：计费重 ${fmt(pk.resA.cw)} kg，总费用 ${fmtMoney(pk.resA.totalCost)}（折全泡 ${fmt(pk.resA.eqAllInPerFullKg)}/kg）`,
      `2. 方案 B（${chB.policyText}，单价 ${fmt(chB.rate)}/kg + 附加 ${fmt(chB.addon)}/kg + 杂费 ${fmt(chB.flat)}）：计费重 ${fmt(pk.resB.cw)} kg，总费用 ${fmtMoney(pk.resB.totalCost)}（折全泡 ${fmt(pk.resB.eqAllInPerFullKg)}/kg）`,
      pk.winner === 'tie' ? '结论：两渠道总价持平。' : `结论：方案 ${pk.winner} 总价更优，立省 ${fmtMoney(pk.diff)}。`
    ].join('\n');
    if (copyBtn) copyBtn.disabled = false;
  }

  /* ===================== EVENT BINDINGS ===================== */
  form.addEventListener('input', event => {
    const t = event.target;
    if (t && (t.name === 'preset' || t.name === 'addon-basis' || t.name === 'vol-standard' || t.name === 'pack-unit')) return;
    if (t && t.closest('#packing-panel')) return;
    if (t && t.id === 'cbm') cbmFromPack = false;
    const manualRadio = document.querySelector('input[name="preset"][value="custom"]');
    if (manualRadio && !manualRadio.checked) manualRadio.checked = true;
    tryLiveCalculate(false);
  });

  form.addEventListener('submit', event => {
    event.preventDefault();
    tryLiveCalculate(true);
  });

  function clearPackingMemoryAndUrl() {
    packRowsCm = [];
    lastUnparsedLines = [];
    unparsedConfirmed = true;
    cbmFromPack = false;
    if ($('pack-paste-input')) $('pack-paste-input').value = '';
    hidePackParseAlert();
    hideManualCopyFallback('calc-row-manual-copy');
    hideManualCopyFallback('tier-manual-copy');
    hideManualCopyFallback('ab-manual-copy');
    renderPackRows();
    syncPackingSummary(false);
    try {
      if (window.location.search || window.location.hash) {
        history.replaceState(null, '', window.location.pathname);
      }
    } catch {}
  }

  $('calc-reset-btn')?.addEventListener('click', () => {
    ['gross', 'cbm', 'rate'].forEach(id => { $(id).value = ''; });
    $('addon').value = '0';
    if ($('custom-bubble-pct')) $('custom-bubble-pct').value = '';
    syncCustomRatioValidation();
    const manualRadio = document.querySelector('input[name="preset"][value="custom"]');
    if (manualRadio) manualRadio.checked = true;
    clearPackingMemoryAndUrl();
    resetResults('已清空参数与箱规明细，请重新填写货物实重、体积与单价。', false);
    $('gross').focus();
  });

  document.querySelectorAll('input[name="addon-basis"], input[name="vol-standard"]').forEach(radio => {
    radio.addEventListener('change', () => tryLiveCalculate(false));
  });

  document.querySelectorAll('input[name="preset"]').forEach(radio => {
    radio.addEventListener('change', () => {
      clearPackingMemoryAndUrl();
      const preset = presets[radio.value];
      if (!preset) {
        resetResults('已切换至手动输入，请填写货物参数。', false);
        $('gross').focus();
        return;
      }
      $('gross').value = preset.gross;
      $('cbm').value = preset.cbm;
      $('rate').value = preset.rate;
      $('addon').value = preset.addon;
      tryLiveCalculate(true);
    });
  });

  $('heavy-light-rho')?.addEventListener('change', () => {
    if (currentResult && !currentResult.bubble) {
      updateHeavyMixReadout(currentResult);
    }
  });
  $('btn-apply-heavy-mix')?.addEventListener('click', () => {
    if (!latestHeavyMixCandidate) return;
    const mixGross = latestHeavyMixCandidate.mixGross;
    const mixCbm = latestHeavyMixCandidate.mixCbm;
    // 模拟合票新增的轻泡货暂无单箱尺寸：必须清离原单箱箱规，避免跨页到 ULD/ICCS 时把合票总重压在原重货箱上、体积丢失！
    packRowsCm = [];
    lastUnparsedLines = [];
    unparsedConfirmed = true;
    cbmFromPack = false;
    if ($('pack-paste-input')) $('pack-paste-input').value = '';
    hidePackParseAlert();
    renderPackRows();
    if ($('pack-total-readout')) {
      $('pack-total-readout').textContent = `已切入重泡合票模拟（总重 ${mixGross} kg / 总体积 ${mixCbm} CBM）：因模拟拼入的轻泡货暂无单箱尺寸，已清空原单箱箱规，防止跨页把合票总重误压在原箱上。`;
    }
    $('gross').value = String(mixGross);
    $('cbm').value = String(mixCbm);
    const manualRadio = document.querySelector('input[name="preset"][value="custom"]');
    if (manualRadio) manualRadio.checked = true;
    tryLiveCalculate(true);
  });

  // Packing panel events
  $('packing-panel')?.addEventListener('toggle', () => syncPackingSummary(false));
  document.querySelectorAll('input[name="pack-unit"]').forEach(r => {
    r.addEventListener('change', () => renderPackRows());
  });
  $('btn-add-pack-row')?.addEventListener('click', () => {
    packRowsCm.push({ L: 0, W: 0, H: 0, pcs: 0 });
    renderPackParseAlert();
    renderPackRows();
    syncPackingSummary(true);
  });
  $('btn-parse-pack')?.addEventListener('click', () => {
    const raw = $('pack-paste-input')?.value || '';
    const { rows, unparsed } = parsePackingListDetailed(raw, getSelectedPackUnit());
    lastUnparsedLines = unparsed;
    if (!rows.length) {
      packRowsCm = [];
      unparsedConfirmed = false;
      renderPackRows();
      if (!unparsed.length && String(raw).trim()) {
        lastUnparsedLines = [{ lineNo: 1, raw: String(raw).trim().slice(0, 60) }];
      }
      renderPackParseAlert();
      $('pack-total-readout').textContent = '未识别到有效长×宽×高格式，请按「60*40*50 25ctns」或 Excel 四列「长 宽 高 件数」格式输入。';
      syncPackingSummary(true);
      return;
    }
    packRowsCm = rows;
    unparsedConfirmed = unparsed.length === 0;
    renderPackParseAlert();
    renderPackRows();
    if (unparsedConfirmed) {
      syncPackingSummary(true);
    } else {
      if ($('packing-panel')) $('packing-panel').open = true;
      syncPackingSummary(true);
    }
  });
  $('btn-apply-pack')?.addEventListener('click', () => {
    renderPackParseAlert();
    syncPackingSummary(true);
  });
  $('btn-clear-pack')?.addEventListener('click', () => {
    packRowsCm = [];
    lastUnparsedLines = [];
    unparsedConfirmed = true;
    if ($('pack-paste-input')) $('pack-paste-input').value = '';
    hidePackParseAlert();
    renderPackRows();
    syncPackingSummary(true);
  });

  // Tier Break-point events
  ['tier-cw-source', 'tier-custom-cw', 'tier-m', 'tier-n', 'tier-45', 'tier-100', 'tier-300', 'tier-500', 'tier-1000'].forEach(id => {
    $(id)?.addEventListener('input', updateTierSection);
    $(id)?.addEventListener('change', updateTierSection);
  });
  $('btn-tier-preset')?.addEventListener('click', () => {
    if (!String($('gross').value).trim() || !String($('cbm').value).trim()) {
      $('gross').value = '180';
      $('cbm').value = '2.4';
      $('rate').value = '28';
      $('addon').value = '0';
    }
    const tierDefaults = { 'tier-m': '350', 'tier-n': '42', 'tier-45': '34', 'tier-100': '28', 'tier-300': '24.5', 'tier-500': '22', 'tier-1000': '20.5' };
    Object.entries(tierDefaults).forEach(([id, v]) => { if ($(id)) $(id).value = v; });
    tryLiveCalculate(false);
    updateTierSection();
  });
  $('btn-tier-copy')?.addEventListener('click', () => {
    if (!latestTierCopyText) return;
    const btn = $('btn-tier-copy');
    copyTextToClipboard(latestTierCopyText, ok => {
      if (ok) {
        hideManualCopyFallback('tier-manual-copy');
        flashBtnText(btn, '✓ 已复制');
      } else {
        flashBtnText(btn, '请手动复制 ↓');
        showManualCopyFallback('tier-manual-copy', 'tier-manual-ta', latestTierCopyText);
      }
    });
  });

  // Dual-Channel A/B PK events
  ['ab-a-rate', 'ab-a-ratio', 'ab-a-addon', 'ab-a-flat', 'ab-b-rate', 'ab-b-ratio', 'ab-b-addon', 'ab-b-flat'].forEach(id => {
    $(id)?.addEventListener('input', updateAbSection);
    $(id)?.addEventListener('change', updateAbSection);
  });
  $('btn-ab-preset')?.addEventListener('click', () => {
    if (!String($('gross').value).trim() || !String($('cbm').value).trim()) {
      $('gross').value = '320';
      $('cbm').value = '4.5';
      $('rate').value = '31';
      $('addon').value = '0';
    }
    $('ab-a-rate').value = '31';
    $('ab-a-ratio').value = String(1 / 3);
    $('ab-a-addon').value = '0';
    $('ab-a-flat').value = '300';
    $('ab-b-rate').value = '20.5';
    $('ab-b-ratio').value = '1';
    $('ab-b-addon').value = '2.0';
    $('ab-b-flat').value = '200';
    tryLiveCalculate(false);
    updateAbSection();
  });
  $('btn-ab-copy')?.addEventListener('click', () => {
    if (!latestAbCopyText) return;
    const btn = $('btn-ab-copy');
    copyTextToClipboard(latestAbCopyText, ok => {
      if (ok) {
        hideManualCopyFallback('ab-manual-copy');
        flashBtnText(btn, '✓ 已复制');
      } else {
        flashBtnText(btn, '请手动复制 ↓');
        showManualCopyFallback('ab-manual-copy', 'ab-manual-ta', latestAbCopyText);
      }
    });
  });

  $('calc-copy').addEventListener('click', async () => {
    if (!currentResult) return;
    const token = ++copyToken;
    const text = $('calc-output').value;
    await copyTextToClipboard(text, ok => {
      if (token !== copyToken) return;
      if (ok) {
        flashBtnText($('calc-copy'), '✓ 已复制全档文本');
        $('calc-status').textContent = '测算说明已复制到剪贴板，可直接粘贴发送。';
        $('calc-status').className = 'status-line';
      } else {
        flashBtnText($('calc-copy'), '自动复制受限 · 请手动复制');
        $('calc-output').focus();
        $('calc-output').select();
        $('calc-status').textContent = '当前环境限制自动复制，已全选下方测算文本，请按 ⌘C（Windows 按 Ctrl+C）或长按手动复制。';
        $('calc-status').className = 'status-line is-error';
      }
    });
  });

  (function syncSiteNavCenter() {
    const nav = document.querySelector('.site-nav');
    if (!nav) return;
    const active = nav.querySelector('[aria-current="page"]');
    if (active && nav.scrollWidth > nav.clientWidth + 4) {
      nav.scrollLeft = Math.max(0, active.offsetLeft - (nav.clientWidth - active.offsetWidth) / 2);
    }
    const updateEnd = () => nav.classList.toggle('is-at-end', nav.scrollWidth <= nav.clientWidth + 3 || nav.scrollLeft + nav.clientWidth >= nav.scrollWidth - 4);
    nav.addEventListener('scroll', updateEnd, { passive: true });
    updateEnd();
  })();

  (function applyInitialUrlParams() {
    const rawSearch = (window.location.search || '').replace(/^\?/, '');
    const rawHash = (window.location.hash || '').replace(/^#/, '');
    const wantsHeavyScroll = rawHash === 'heavy-cargo-panel' || /(?:^|&)heavy-cargo-panel(?:=|$)/.test(rawHash);
    const cleanHashParams = rawHash === 'heavy-cargo-panel' ? '' : rawHash;
    const merged = [rawSearch, cleanHashParams].filter(Boolean).join('&');
    if (!merged && !wantsHeavyScroll) return;
    let params;
    try {
      params = new URLSearchParams(merged);
    } catch {
      return;
    }

    const presetP = (params.get('preset') || '').trim();
    const grossP = (params.get('gross') || '').trim();
    const cbmP = (params.get('cbm') || '').trim();
    const rateP = (params.get('rate') || '').trim();
    const addonP = (params.get('addon') || '').trim();
    const stdP = (params.get('std') || '').trim();
    const customPctP = (params.get('custom_pct') || '').trim();
    const dimsP = (params.get('dims') || '').trim();
    const rowsP = (params.get('rows') || '').trim();
    const mixRhoP = (params.get('mix_rho') || '').trim();

    if (presetP && Object.prototype.hasOwnProperty.call(presets, presetP)) {
      const pr = document.querySelector(`input[name="preset"][value="${presetP}"]`);
      if (pr) pr.checked = true;
      const pObj = presets[presetP];
      $('gross').value = pObj.gross;
      $('cbm').value = pObj.cbm;
      $('rate').value = pObj.rate;
      $('addon').value = pObj.addon;
    }
    if (stdP === '6000' || stdP === '167') {
      const r = document.querySelector(`input[name="vol-standard"][value="${stdP}"]`);
      if (r) r.checked = true;
    }
    if (mixRhoP && $('heavy-light-rho')) {
      const opt = Array.from($('heavy-light-rho').options).find(o => o.value === mixRhoP);
      if (opt) $('heavy-light-rho').value = mixRhoP;
    }
    if (customPctP && $('custom-bubble-pct') && Number.isFinite(Number(customPctP))) {
      $('custom-bubble-pct').value = customPctP;
      syncCustomRatioValidation();
    }
    if (rowsP) {
      const parsedFromRows = [];
      rowsP.split(';').forEach(seg => {
        const toks = seg.trim().split(/[*xX×,]/);
        if (toks.length >= 3) {
          const L = cleanNum(toks[0]);
          const W = cleanNum(toks[1]);
          const H = cleanNum(toks[2]);
          const kg = toks.length >= 4 && Number(toks[3]) > 0 ? cleanNum(toks[3]) : 0;
          const pcs = toks.length >= 5 ? Number(toks[4]) : 1;
          const stackable = toks.length >= 6 ? Number(toks[5]) !== 0 : true;
          if (L > 0 && W > 0 && H > 0 && Number.isSafeInteger(pcs) && pcs >= 1) {
            parsedFromRows.push({ L, W, H, kg, pcs, stackable });
          }
        }
      });
      if (parsedFromRows.length !== rowsP.split(';').length) {
        lastUnparsedLines = [{lineNo: 1, raw: rowsP, reason: '带入的箱规中有无效尺寸或件数，请重新核对'}];
        unparsedConfirmed = false;
        renderPackParseAlert();
      }
      if (parsedFromRows.length) {
        packRowsCm = parsedFromRows;
        if ($('pack-paste-input')) {
          $('pack-paste-input').value = dimsP
            ? dimsP.replace(/;\s*/g, '\n')
            : parsedFromRows.map(r => `${r.L}x${r.W}x${r.H}cm*${r.pcs}pcs`).join('\n');
        }
        renderPackRows();
        syncPackingSummary(!cbmP);
      }
    } else if (dimsP) {
      const {rows, unparsed} = parsePackingListDetailed(dimsP, 'cm');
      lastUnparsedLines = unparsed;
      unparsedConfirmed = unparsed.length === 0;
      renderPackParseAlert();
      if (rows.length) {
        packRowsCm = rows;
        if ($('pack-paste-input')) $('pack-paste-input').value = dimsP.replace(/;\s*/g, '\n');
        renderPackRows();
        syncPackingSummary(!cbmP);
      }
    }
    if (grossP && Number(grossP) > 0) $('gross').value = grossP;
    if (cbmP && Number(cbmP) > 0) $('cbm').value = cbmP;
    if (rateP && Number(rateP) > 0) $('rate').value = rateP;
    if (addonP && Number(addonP) >= 0) $('addon').value = addonP;

    if (presetP || grossP || cbmP || rateP || dimsP) {
      tryLiveCalculate(false);
      if ((grossP || cbmP) && !rateP && !presetP && $('rate')) {
        $('rate').focus();
      } else if (wantsHeavyScroll || params.get('focus') === 'heavy') {
        const hp = $('heavy-cargo-panel');
        if (hp && !hp.hidden) {
          requestAnimationFrame(() => hp.scrollIntoView({ behavior: 'smooth', block: 'center' }));
        }
      }
    }
  })();

  updateCrossPageLinks();
})(typeof globalThis !== 'undefined' ? globalThis : this);
