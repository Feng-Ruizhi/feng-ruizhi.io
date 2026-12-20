/* ==========================================================================
 * 深圳机场国际货站（ICCS）大型 CT 安检过机与超规选港合规自检引擎
 * 法规与参数依据：
 *   1. 《民用航空安全检查规则》（交通运输部令 2016 年第 76 号）第 48、49 条
 *   2. 深圳机场国际货站（ICCS）官网公示《设施设备》《安全管理》《国际货物交运协议（2025-03版）》
 *   3. 香港民航处（CAD）RACSF FAQs 第 13–14 问及 Notice to RACSF 1/2023
 * ========================================================================== */
(function (root, factory) {
  if (typeof module !== "undefined" && module.exports) {
    module.exports = factory();
  } else {
    root.SzxIccsCtEngine = factory();
  }
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  var ICCS_SPECS = {
    normalXray: {
      name: "ICCS 常规大通道 X 光安检机",
      count: 10,
      tunnelW: 160,
      tunnelH: 190,
      maxW: 153,
      maxH: 180,
      maxKg: 2500,
      practicalLenWarn: 317
    },
    largeCt: {
      name: "ICCS 大型 CT 安检机（同方威视 CTitan）",
      count: 1,
      maxL: 317,
      maxW: 244,
      maxH: 300,
      maxKg: 6800,
      edgeMarginCm: 5,
      edgeMarginKg: 150,
      vendorQ7: { L: 318, W: 244, H: 300, kg: 7000 },
      vendorW2: { L: 473, W: 244, H: 162, kg: 7000 }
    },
    uldPresets: {
      PMC: { code: "PMC", label: "PMC 96板 (125×96 in)", L: 317.5, W: 243.8, plateThickCm: 2.0, tareKg: 120, mainMgw: 6804, bellyMgw: 4626 },
      PAG: { code: "PAG", label: "PAG 88板 (125×88 in)", L: 317.5, W: 223.5, plateThickCm: 2.0, tareKg: 110, mainMgw: 6804, bellyMgw: 4626 },
      PLA: { code: "PLA", label: "PLA 腹舱半板 (125×60.4 in)", L: 317.5, W: 153.4, plateThickCm: 2.0, tareKg: 85, mainMgw: 3175, bellyMgw: 3175 }
    }
  };

  var PRESET_CASES = {
    std_pallet: {
      label: "常规托盘直过普通机 (120×100×145cm / 650kg)",
      measureMode: "packed",
      L: 120, W: 100, H: 145, kg: 650, pcs: 2,
      allowRotate: true,
      terminal: "iccs_t1",
      density: "normal",
      openBox: "allow"
    },
    belly_bonus: {
      label: "低矮宽重件·过CT上客机腹舱 (210×185×142cm / 2850kg)",
      measureMode: "packed",
      L: 210, W: 185, H: 142, kg: 2850, pcs: 1,
      allowRotate: true,
      terminal: "iccs_t1",
      density: "normal",
      openBox: "allow"
    },
    semi_ct_t1: {
      label: "半导体精密机台·严禁开箱 (265×210×232cm / 4200kg)",
      measureMode: "packed",
      L: 265, W: 210, H: 232, kg: 4200, pcs: 1,
      allowRotate: true,
      terminal: "iccs_t1",
      density: "normal",
      openBox: "forbid"
    },
    mold_art48: {
      label: "实心厚模具+禁开箱·第48条预警 (220×175×195cm / 5600kg)",
      measureMode: "packed",
      L: 220, W: 175, H: 195, kg: 5600, pcs: 1,
      allowRotate: true,
      terminal: "iccs_t3",
      density: "high_density",
      openBox: "forbid"
    },
    pmc_bup_q7: {
      label: "PMC 整板 Q7 预组板·5mm临界 (310×238×292cm / 净货6400kg)",
      measureMode: "bup",
      uldCode: "PMC",
      L: 310, W: 238, H: 292, kg: 6400, shoringKg: 60, pcs: 1,
      allowRotate: true,
      terminal: "iccs_t1",
      density: "normal",
      openBox: "allow"
    },
    over_ct_49: {
      label: "4.2m 超长设备·触发24h隔离/HKG比选 (420×195×215cm / 5200kg)",
      measureMode: "packed",
      L: 420, W: 195, H: 215, kg: 5200, pcs: 1,
      allowRotate: true,
      terminal: "iccs_t1",
      density: "normal",
      openBox: "allow"
    },
    shenchang_trap: {
      label: "深畅货站混票超限·三条件拦截 (230×180×200cm / 2900kg)",
      measureMode: "packed",
      L: 230, W: 180, H: 200, kg: 2900, pcs: 1,
      allowRotate: true,
      terminal: "shenchang",
      density: "normal",
      openBox: "allow",
      scAllOversize: false,
      scSingleName: true,
      scWoodCrate: true
    }
  };

  function cleanNum(n, digits) {
    var d = typeof digits === "number" ? digits : 2;
    var v = Number(n);
    if (!Number.isFinite(v)) return 0;
    var f = Math.pow(10, d);
    return Math.round(v * f) / f;
  }

  function parseUnitScale(unitToken) {
    if (!unitToken) return 1;
    var u = String(unitToken).toLowerCase().trim();
    if (u === "m" || u === "米") return 100;
    if (u === "mm" || u === "毫米") return 0.1;
    if (u === "in" || u === "inch" || u === "inches" || u === '"' || u === "寸" || u === "英寸") return 2.54;
    return 1; // cm
  }

  function parseWeightKg(valStr, unitStr) {
    var v = Number(valStr);
    if (!Number.isFinite(v) || v <= 0) return 0;
    var u = String(unitStr || "").toLowerCase().trim();
    if (u === "t" || u === "ton" || u === "tons" || u === "吨") return cleanNum(v * 1000, 6);
    return cleanNum(v, 6);
  }

  /**
   * 评估多行箱单中每一行的普通机 / 大型 CT 包络与缺失毛重情况，确保任何超限项（如超高 350cm）永不被其他行综合分覆盖
   */
  function analyzeMultiRows(rows, allowRotate, decisions) {
    var rot = allowRotate !== false;
    var nx = ICCS_SPECS.normalXray;
    var ct = ICCS_SPECS.largeCt;
    var items = [];
    var hasSmallNormalPiece = false;
    var hasOversizePiece = false;
    var totalPcs = 0;

    for (var i = 0; i < rows.length; i++) {
      var r = rows[i];
      var L_in = rot ? Math.max(r.L, r.W) : r.L;
      var W_in = rot ? Math.min(r.L, r.W) : r.W;
      var H_in = r.H;
      var kg = r.kg > 0 ? r.kg : 0;
      var pcs = Math.max(1, parseInt(r.pcs, 10) || 1);
      totalPcs += pcs;

      var nxFails = [];
      if (W_in > nx.maxW) nxFails.push("宽 " + W_in + "cm>" + nx.maxW);
      if (H_in > nx.maxH) nxFails.push("高 " + H_in + "cm>" + nx.maxH);
      if (kg > nx.maxKg) nxFails.push("重 " + kg + "kg>" + nx.maxKg);

      var ctFails = [];
      if (L_in > ct.maxL) ctFails.push("长 " + L_in + "cm>" + ct.maxL);
      if (W_in > ct.maxW) ctFails.push("宽 " + W_in + "cm>" + ct.maxW);
      if (H_in > ct.maxH) ctFails.push("高 " + H_in + "cm>" + ct.maxH);
      if (kg > ct.maxKg) ctFails.push("重 " + kg + "kg>" + ct.maxKg);

      // 预组板临界尺寸等例外与单件判定共用同一结果。
      if (decisions) {
        nxFails = decisions[i].nxFailReasons;
        ctFails = decisions[i].ctFailReasons;
      }
      var overNormal = nxFails.length > 0;
      var overCt = ctFails.length > 0;
      if (overNormal) hasOversizePiece = true;
      else hasSmallNormalPiece = true;

      var maxRatio = Math.max(L_in / ct.maxL, W_in / ct.maxW, H_in / ct.maxH, kg / ct.maxKg);
      var sumScore = (L_in / ct.maxL) + (W_in / ct.maxW) + (H_in / ct.maxH) + (kg / ct.maxKg);
      // 超出两种通道的货物优先于仅需核实滚筒长度的货物。
      var severityTier = overCt && overNormal ? 4 : (overCt ? 3 : (overNormal ? 2 : 1));

      items.push({
        index: i,
        row: r,
        L_in: L_in,
        W_in: W_in,
        H_in: H_in,
        kg: kg,
        pcs: pcs,
        weightMissing: kg <= 0,
        overNormal: overNormal,
        overCt: overCt,
        nxFails: nxFails,
        ctFails: ctFails,
        severityTier: severityTier,
        maxRatio: maxRatio,
        sumScore: sumScore
      });
    }

    var govIdx = 0;
    for (var j = 1; j < items.length; j++) {
      var cur = items[j];
      var best = items[govIdx];
      if (
        cur.severityTier > best.severityTier ||
        (cur.severityTier === best.severityTier && cur.maxRatio > best.maxRatio + 1e-6) ||
        (cur.severityTier === best.severityTier && Math.abs(cur.maxRatio - best.maxRatio) <= 1e-6 && cur.sumScore > best.sumScore)
      ) {
        govIdx = j;
      }
    }

    var overCtItems = items.filter(function (it) { return it.overCt; });
    var missingWeightItems = items.filter(function (it) { return it.weightMissing; });

    return {
      items: items,
      governingIndex: govIdx,
      governing: rows[govIdx],
      totalPcs: totalPcs,
      overCtItems: overCtItems,
      missingWeightItems: missingWeightItems,
      isMixedNormalAndOversize: hasSmallNormalPiece && hasOversizePiece
    };
  }

  /**
   * 解析微信 / Excel 单行或多行箱单文本
   * 支持示例：
   *   "240*185*215cm 3,200kg" / "240*185*215cm 7200公斤"
   *   "2.4*1.85*2.15m 3.2t"
   *   "2件 210x180x195cm 总重8000kg"
   *   "120*100*145*2托 650kg"
   */
  function normalizeFullwidthForCargo(str) {
    return String(str || "")
      .replace(/[０-９Ａ-Ｚａ-ｚ]/g, function (ch) { return String.fromCharCode(ch.charCodeAt(0) - 0xFEE0); })
      .replace(/．/g, ".")
      .replace(/／/g, "/")
      .replace(/＊/g, "*")
      .replace(/：/g, ":")
      .replace(/＝/g, "=")
      .replace(/\u3000/g, " ");
  }

  function parseCargoQuickText(rawText) {
    var text = normalizeFullwidthForCargo(rawText).trim();
    if (!text) return { rows: [], error: "请输入或粘贴尺寸与重量文本" };

    // 先剔除半角与全角数字千分位逗号（如 7,200kg / 7，200kg -> 7200kg），同时绝不误吞尺寸分隔逗号（如 100*100*100,120*100*350）
    var normalizedText = text.replace(/(^|[^\d*xX×])(\d{1,3}(?:[,，]\d{3})+)(?!\d|\s*[*xX×])/g, function (_, pre, num) {
      return pre + num.replace(/[,，]/g, "");
    });

    var dimCoreRe = /\d+(?:\.\d+)?\s*(?:cm|mm|m|in|inch|米|厘米|毫米|英寸)?\s*[*xX×]\s*\d+(?:\.\d+)?\s*(?:cm|mm|m|in|inch|米|厘米|毫米|英寸)?\s*[*xX×]\s*\d+(?:\.\d+)?/gi;
    var rawLines = normalizedText
      .split(/[\r\n;；]+/)
      .map(function (s) { return s.trim(); })
      .filter(Boolean);

    // 同一行内含多组尺寸（如中文逗号/英文逗号/顿号分隔）时逐组拆开，防只取首组漏掉后续超高超重件
    var lines = [];
    var unparsedLines = [];
    for (var li = 0; li < rawLines.length; li++) {
      var rl = rawLines[li];
      var coreHits = rl.match(dimCoreRe);
      if (coreHits && coreHits.length >= 2) {
        var subSegs = rl.split(/[,，、|]+/).map(function (s) { return s.trim(); }).filter(Boolean);
        if (subSegs.length >= coreHits.length) {
          for (var si = 0; si < subSegs.length; si++) lines.push(subSegs[si]);
        } else {
          unparsedLines.push(rl + "（同一行含多组尺寸但分隔符不足，请用换行或逗号/分号隔开）");
        }
      } else {
        lines.push(rl);
      }
    }

    var dimRegex = /(\d+(?:\.\d+)?)\s*(cm|mm|m|in|inch|米|厘米|毫米|英寸)?\s*[*xX×]\s*(\d+(?:\.\d+)?)\s*(cm|mm|m|in|inch|米|厘米|毫米|英寸)?\s*[*xX×]\s*(\d+(?:\.\d+)?)\s*(cm|mm|m|in|inch|米|厘米|毫米|英寸)?(?:\s*[*xX×/]\s*(\d+)(?![.\d]|\s*(?:cm|mm|m|in|inch|米|厘米|毫米|英寸|kgs?|g|lbs?|tons?|t|cbm|公斤|千克|吨|磅|立方|方))\s*(?:件|箱|托|板|台|pcs|ctns|plts)?)?/i;
    var unitWtRe = /(?:单件毛重|单件重|单件|单重|每件|每箱|每托|每板)\s*[:=]?\s*(\d+(?:\.\d+)?)\s*(kgs?|公斤|千克|tons?|t|吨)(?![a-zA-Z])/i;
    var totalWtRe = /(?:总毛重|总重|共重|合计|总计|整票重?)\s*[:=]?\s*(\d+(?:\.\d+)?)\s*(kgs?|公斤|千克|tons?|t|吨)(?![a-zA-Z])/i;
    var genericWtRe = /(?:毛重|重|wt|gw)?\s*[:=]?\s*(\d+(?:\.\d+)?)\s*(kgs?|公斤|千克|tons?|t|吨)(?![a-zA-Z])/i;

    var rows = [];
    for (var i = 0; i < lines.length; i++) {
      var original = lines[i];
      if (/[-−－]\s*\d/.test(original)) {
        unparsedLines.push("第 " + (i + 1) + " 行存在负值或不明确的连字符：" + original);
        continue;
      }
      var line = lines[i].replace(/[,，]/g, " ");
      // 显式 0 件、负件数或小数件数（如 "0件 100x100x100cm"、"1.5件"、"*0pcs"）严禁静默改成 1 件
      var badLeadPcs = line.match(/^\s*([+-]?\d+(?:\.\d+)?)\s*(?:件|箱|托|板|台|pcs|ctns|plts)(?![a-zA-Z])/i);
      if (badLeadPcs) {
        var lpVal = Number(badLeadPcs[1]);
        if (!Number.isFinite(lpVal) || !Number.isInteger(lpVal) || lpVal < 1) {
          return {
            rows: [],
            error: "件数必须为大于等于 1 的正整数，检测到无效件数「" + badLeadPcs[0].trim() + "」，请核对后重试"
          };
        }
      }
      var badInlinePcs = line.match(/(?:[*xX×/]\s*|(?:^|\s))([+-]?\d+(?:\.\d+)?)\s*(?:件|箱|托|板|台|pcs|ctns|plts)(?![a-zA-Z])/i);
      if (badInlinePcs) {
        var ipVal = Number(badInlinePcs[1]);
        if (!Number.isFinite(ipVal) || !Number.isInteger(ipVal) || ipVal < 1) {
          return {
            rows: [],
            error: "件数必须为大于等于 1 的正整数，检测到无效件数「" + badInlinePcs[0].trim() + "」，请核对后重试"
          };
        }
      }

      var leadPcs = 1;
      var hasExplicitPcs = false;
      var leadMatch = line.match(/^\s*(\d+)\s*(?:件|箱|托|板|台|pcs|ctns|plts)(?![a-zA-Z])/i);
      if (leadMatch) {
        leadPcs = parseInt(leadMatch[1], 10);
        hasExplicitPcs = true;
        line = line.slice(leadMatch[0].length);
      }

      var dm = line.match(dimRegex);
      if (!dm) {
        unparsedLines.push(lines[i]);
        continue;
      }

      var tail = line.slice(dm.index + dm[0].length);
      var counts = Array.from(line.matchAll(/(\d+(?:\.\d+)?)\s*(?:件|箱|托|板|台|pcs?|ctns?|plts?)(?![a-zA-Z])/gi), function (m) { return Number(m[1]); });
      if (hasExplicitPcs) counts.push(leadPcs);
      if (dm[7]) counts.push(Number(dm[7]));
      if (counts.some(function (n) { return !Number.isSafeInteger(n) || n < 1 || n !== counts[0]; }) ||
          /^\s*[*xX×/]\s*\d/.test(tail.replace(/^\s*\/\s*\d+(?:\.\d+)?\s*(?:kgs?|公斤|千克|tons?|t|吨)(?![a-z])/i, ""))) {
        unparsedLines.push("第 " + (i + 1) + " 行件数冲突或尺寸不明确，请写成 2件 100×100×100cm：" + original);
        continue;
      }
      var sharedUnit = dm[6] || dm[4] || dm[2] || "";
      var n1 = Number(dm[1]), n2 = Number(dm[3]), n3 = Number(dm[5]);
      var autoScale = (!sharedUnit && n1 <= 12 && n2 <= 12 && n3 <= 12 && (String(dm[1]).indexOf(".") !== -1 || String(dm[3]).indexOf(".") !== -1 || String(dm[5]).indexOf(".") !== -1)) ? 100 : 1;

      var s1 = dm[2] ? parseUnitScale(dm[2]) : (sharedUnit ? parseUnitScale(sharedUnit) : autoScale);
      var s2 = dm[4] ? parseUnitScale(dm[4]) : (sharedUnit ? parseUnitScale(sharedUnit) : autoScale);
      var s3 = dm[6] ? parseUnitScale(dm[6]) : (sharedUnit ? parseUnitScale(sharedUnit) : autoScale);

      // 比较门槛前保留原始输入完整精度（至 6 位小数），禁止提前四舍五入至 1 位小数导致 2500.04kg / 317.04cm 漏判
      var L = cleanNum(n1 * s1, 6);
      var W = cleanNum(n2 * s2, 6);
      var H = cleanNum(n3 * s3, 6);
      var pcs = counts.length ? counts[0] : leadPcs;
      var rest = line.replace(dm[0], " ");

      // 若残留疑似未合并的异常数字+空格+数字+重量单位（如非标准千分位），防静默截断
      if (/(?:^|\s)\d+\s+\d{3}\s*(?:kgs?|公斤|千克|tons?|t|吨)(?![a-zA-Z])/i.test(rest)) {
        return {
          rows: [],
          error: "检测到疑似被分隔截断的重量数值（如千分位格式异常），为防误读重量已拦截，请检查原文后重试：" + lines[i]
        };
      }

      var kg = 0;
      var weightAssumedUniform = false;
      var totalRawKg = 0;
      var unitWtMatch = rest.match(unitWtRe);
      var totalWtMatch = rest.match(totalWtRe);
      var parsedUnitKg = unitWtMatch ? parseWeightKg(unitWtMatch[1], unitWtMatch[2]) : 0;
      var parsedTotalKg = totalWtMatch ? parseWeightKg(totalWtMatch[1], totalWtMatch[2]) : 0;

      if (parsedUnitKg > 0 && parsedTotalKg > 0) {
        var expectedTotal = cleanNum(parsedUnitKg * pcs, 9);
        var tol = 1e-6;
        if (Math.abs(expectedTotal - parsedTotalKg) > tol) {
          return {
            rows: [],
            weightConflict: true,
            error: "检测到总重（" + parsedTotalKg + " kg）与件数×单重（" + pcs + " × " + parsedUnitKg + " = " + expectedTotal + " kg）不一致，已暂停填入与跨页传参，请核对原文后重试。"
          };
        }
        kg = parsedUnitKg;
        totalRawKg = parsedTotalKg;
      } else if (parsedUnitKg > 0) {
        kg = parsedUnitKg;
      } else if (parsedTotalKg > 0) {
        totalRawKg = parsedTotalKg;
        if (pcs > 1) {
          kg = parsedTotalKg / pcs;
          weightAssumedUniform = true;
        } else {
          kg = parsedTotalKg;
        }
      } else {
        var wtMatch = rest.match(genericWtRe);
        if (wtMatch) {
          kg = parseWeightKg(wtMatch[1], wtMatch[2]);
        }
      }

      if (L > 0 && W > 0 && H > 0) {
        rows.push({
          L: L,
          W: W,
          H: H,
          kg: kg,
          pcs: pcs,
          weightAssumedUniform: weightAssumedUniform,
          totalRawKg: totalRawKg
        });
      } else {
        unparsedLines.push("第 " + (i + 1) + " 行长宽高须大于 0：" + original);
      }
    }

    if (!rows.length) {
      return { rows: [], error: unparsedLines.length ? unparsedLines.join("；") : "未识别出有效长×宽×高尺寸（支持格式如 240*185*215cm 3,200kg 或 2.4*1.85*2.15m 3.2吨）" };
    }

    var multi = analyzeMultiRows(rows, true);

    return {
      rows: rows,
      governing: multi.governing,
      governingIndex: multi.governingIndex,
      isMixedNormalAndOversize: multi.isMixedNormalAndOversize,
      multiAnalysis: multi,
      unparsedLines: unparsedLines
    };
  }

  /**
   * 评估 5 档航空器舱门与集装板轮廓匹配度
   */
  function evaluateAircraftTiers(effL, effW, effH, effKg, passNormalXray, passLargeCt) {
    var L = Math.max(effL, effW);
    var W = Math.min(effL, effW);
    var H = effH;
    var kg = effKg;

    var bellyBonus = (!passNormalXray && passLargeCt && H <= 160 && W <= 244 && L <= 318 && kg > 0 && kg <= 4626);

    var tiers = [
      {
        id: "wb_belly",
        name: "宽体客机腹舱（Widebody Belly）",
        example: "B777-300ER / A350 / A330 / B787",
        limitText: "打板总高 ≤160 cm（裸箱建议 ≤150 cm）· 板位 ≤4,626 kg",
        acLink: "uld.html#mode=aircraft&ac=B777_PAX",
        status: (H <= 150 && W <= 244 && L <= 318 && kg <= 4626)
          ? "ok"
          : ((H <= 160 && W <= 244 && L <= 318 && kg <= 4626) ? "edge" : "no"),
        note: H > 160
          ? "高度超 160 cm 下舱门红线，须转全货机主舱"
          : (H > 150 ? "总高处于 151–160 cm 腹舱临界区，须确认能否免垫木直装" : (kg > 4626 ? "单件超腹舱 PMC 4,626 kg 锁位上限" : (bellyBonus ? "隐藏红利：过大型 CT 后可配宽体客机腹舱大板！" : "符合宽体下舱平板包络")))
      },
      {
        id: "nb_freighter",
        name: "窄体全货机主舱",
        example: "B737-800BCF / A321P2F（如 SC · 2Y）",
        limitText: "单排圆拱 ≤205 cm · 88\" PAG 板 · 板位 ≤4,536 kg",
        acLink: "uld.html#mode=aircraft&ac=B737F",
        status: (H <= 195 && W <= 223.5 && L <= 317.5 && kg <= 4536)
          ? "ok"
          : ((H <= 205 && W <= 223.5 && L <= 317.5 && kg <= 4536) ? "edge" : "no"),
        note: H > 205
          ? "超 205 cm 窄体圆拱顶限"
          : (W > 223.5 ? "宽度超 88 英寸 PAG 板（223.5 cm）" : (kg > 4536 ? "毛重超窄体主舱板位上限" : "可做窄体支线货机初筛候选"))
      },
      {
        id: "b767f",
        name: "中型宽体货机（B767F）",
        example: "B767-300F（如 HY · C6 · TH · 5X 亚太线）",
        limitText: "常规双排 88\" 板 ≤208 cm（单排特批 ≤240 cm）",
        acLink: "uld.html#mode=aircraft&ac=B767F",
        status: (H <= 208 && W <= 223.5 && L <= 317.5 && kg <= 6000)
          ? "ok"
          : ((H <= 240 && W <= 244 && L <= 318 && kg <= 6800) ? "edge" : "no"),
        note: H > 240
          ? "超 B767F 主舱上限（禁排 >2.4 m 高货）"
          : ((H > 208 || W > 223.5) ? "超常规双排 88\" 板包络，须申请单排跨中线特批" : "适配 B767F 常规双排 PAG 主舱")
      },
      {
        id: "a330f_nose",
        name: "A330F 主舱 / B747F 鼻门",
        example: "A330-200F / P2F（TK · T5）及原厂 B747F 鼻门",
        limitText: "严限 Q6 ≤244 cm（A330F 净高 >235 cm 慎排）",
        acLink: "uld.html#mode=aircraft&ac=A330F",
        status: (H <= 235 && W <= 244 && L <= 318 && kg <= 6804)
          ? "ok"
          : ((H <= 244 && W <= 244 && L <= 606 && kg <= 11340) ? "edge" : "no"),
        note: H > 244
          ? "超 Q6（244 cm）红线，禁排 A330F 及 747F 鼻门"
          : (L > 318 ? "超长件须申连板/长板，>4.8 m 优先原厂 747F 鼻门" : (H > 235 ? "贴近 Q6 244 cm 舱顶弧线，须核轮廓削肩" : "符合 Q6 主舱高度包络"))
      },
      {
        id: "heavy_q7",
        name: "重型宽体主舱侧门（Q7）",
        example: "B777F / B747F 侧门（LH · 3S · D0 · CZ · CA · CK · I9 · QR · SV · BR · CI）",
        limitText: "侧门净高 ~305 cm · Q7 建板 ≤300 cm · 板位 ≤6,804 kg",
        acLink: "uld.html#mode=aircraft&ac=B777F",
        status: (H <= 292 && W <= 244 && L <= 318 && kg <= 6804)
          ? "ok"
          : ((H <= 300 && W <= 300 && L <= 450 && kg <= 11340) ? "edge" : "no"),
        note: H > 300
          ? "超 300 cm 常规 Q7 上限，须单票申请特种配载"
          : (L > 318 ? "超单块 PMC（3.18 m），侧门进舱须核转弯余量" : (H > 292 ? "逼近 300 cm Q7 极值，须航司配载书面确认" : "匹配重型宽体 Q7 主舱侧门包络"))
      }
    ];

    // Recommended routes.html cargo filter
    var routeCargoFilter = "WIDE_ULD";
    if (L > 450 && H <= 244) routeCargoFilter = "NOSE_DOOR";
    else if (H > 240) routeCargoFilter = "HIGH_DECK";
    else if (H > 160 || kg > 4626 || L > 318) routeCargoFilter = "MAIN_DECK";

    return {
      bellyBonus: bellyBonus,
      tiers: tiers,
      routeCargoFilter: routeCargoFilter
    };
  }

  /**
   * 依据 ICCS《国际货物交运协议（2025-03版）》第 6、7 项及 09:00-23:00 营业窗倒推交运时限
   */
  function computeIccsDeadlines(etdIso, needs24hHold) {
    if (!etdIso) return null;
    var etd = new Date(etdIso);
    if (isNaN(etd.getTime())) return null;

    function fmt(dt) {
      var y = dt.getFullYear();
      var m = String(dt.getMonth() + 1).padStart(2, "0");
      var d = String(dt.getDate()).padStart(2, "0");
      var hh = String(dt.getHours()).padStart(2, "0");
      var mm = String(dt.getMinutes()).padStart(2, "0");
      return y + "-" + m + "-" + d + " " + hh + ":" + mm;
    }

    // 1. 协议第 6 项：航班起飞前一天 17:00 前再次确认
    var dMinus1Confirm = new Date(etd.getTime());
    dMinus1Confirm.setDate(dMinus1Confirm.getDate() - 1);
    dMinus1Confirm.setHours(17, 0, 0, 0);

    // 2. 协议第 7 项：普货起飞前 6 小时办妥货单交运 + 09:00-23:00 收货窗校准
    var rawCutoff = new Date(etd.getTime() - 6 * 3600 * 1000);
    var effectiveGate = new Date(rawCutoff.getTime());
    var windowAdjusted = false;
    var h = effectiveGate.getHours() + effectiveGate.getMinutes() / 60;
    if (h >= 23) {
      effectiveGate.setHours(23, 0, 0, 0);
      windowAdjusted = true;
    } else if (h < 9) {
      effectiveGate.setDate(effectiveGate.getDate() - 1);
      effectiveGate.setHours(23, 0, 0, 0);
      windowAdjusted = true;
    }

    // 3. 法定第 49 条 24h 隔离参考最晚入库（至少 D-30h = 24h 库内隔离 + 6h 结载缓冲，并校准 09:00-23:00）
    var rawHoldIn = new Date(etd.getTime() - 30 * 3600 * 1000);
    var effectiveHoldIn = new Date(rawHoldIn.getTime());
    var hhHold = effectiveHoldIn.getHours() + effectiveHoldIn.getMinutes() / 60;
    var holdWindowAdjusted = false;
    if (hhHold >= 23) {
      effectiveHoldIn.setHours(23, 0, 0, 0);
      holdWindowAdjusted = true;
    } else if (hhHold < 9) {
      effectiveHoldIn.setDate(effectiveHoldIn.getDate() - 1);
      effectiveHoldIn.setHours(23, 0, 0, 0);
      holdWindowAdjusted = true;
    }

    var savedHours = Math.max(0, Math.round((effectiveGate.getTime() - effectiveHoldIn.getTime()) / 3600000));

    return {
      etdText: fmt(etd),
      d1ConfirmText: fmt(dMinus1Confirm),
      rawCutoffText: fmt(rawCutoff),
      effectiveGateText: fmt(effectiveGate),
      windowAdjusted: windowAdjusted,
      holdInText: fmt(effectiveHoldIn),
      holdWindowAdjusted: holdWindowAdjusted,
      savedHours: savedHours,
      needs24hHold: !!needs24hHold
    };
  }

  /**
   * 主审查函数：输出地面安检四级结论、尺寸余量、法规红线、航司机型分层与复制模板
   */
  function evaluateIccsScreening(rawInput) {
    var inp = Object.assign({
      measureMode: "packed", // packed | bare | bup
      L: 0,
      W: 0,
      H: 0,
      kg: 0,
      pcs: 1,
      padLW: 8,
      padH: 12,
      padKg: 60,
      uldCode: "PMC",
      shoringKg: 0,
      allowRotate: true,
      terminal: "iccs_t1", // iccs_t1 | iccs_t3 | shenchang | tbd
      density: "normal",   // normal | high_density
      openBox: "allow",    // allow | forbid
      scAllOversize: true,
      scSingleName: true,
      scWoodCrate: true,
      etdIso: ""
    }, rawInput || {});

    var rawL = cleanNum(inp.L, 6);
    var rawW = cleanNum(inp.W, 6);
    var rawH = cleanNum(inp.H, 6);
    var rawKg = Number.isFinite(Number(inp.kg)) ? Number(inp.kg) : 0;
    var rawPcsNum = Number(inp.pcs);
    if (inp.pcsInvalid || !Number.isFinite(rawPcsNum) || !Number.isInteger(rawPcsNum) || rawPcsNum < 1) {
      if (rawL > 0 || rawW > 0 || rawH > 0 || inp.pcsInvalid) {
        return {
          valid: false,
          message: "件数必须为大于等于 1 的正整数（不可填 0、负数、空白或小数）"
        };
      }
    }
    var pcs = Math.max(1, parseInt(inp.pcs, 10) || 1);

    if (rawL <= 0 || rawW <= 0 || rawH <= 0) {
      return {
        valid: false,
        message: "请输入大于 0 的货物长、宽、高尺寸"
      };
    }

    var effL = rawL;
    var effW = rawW;
    var effH = rawH;
    var effKg = rawKg;
    var modeNote = "";
    var bupMeta = null;

    if (inp.measureMode === "bare") {
      var pLW = Math.max(0, cleanNum(inp.padLW, 6));
      var pH = Math.max(0, cleanNum(inp.padH, 6));
      var pKg = Math.max(0, cleanNum(inp.padKg, 6));
      effL = cleanNum(rawL + pLW, 6);
      effW = cleanNum(rawW + pLW, 6);
      effH = cleanNum(rawH + pH, 6);
      effKg = rawKg > 0 ? cleanNum(rawKg + pKg, 12) : 0;
      modeNote = "已按裸机尺寸叠算预估木箱/底座增量（长宽 +" + pLW + " cm、总高 +" + pH + " cm" + (rawKg > 0 ? "、包装垫木 +" + pKg + " kg" : "") + "）；装车前须复测打托后真实外廓。";
    } else if (inp.measureMode === "bup") {
      var uld = ICCS_SPECS.uldPresets[inp.uldCode] || ICCS_SPECS.uldPresets.PMC;
      var shKg = Math.max(0, cleanNum(inp.shoringKg, 6));
      var cargoMaxHoriz = Math.max(rawL, rawW);
      var cargoMinHoriz = Math.min(rawL, rawW);
      var overhangL = cleanNum(Math.max(0, cargoMaxHoriz - uld.L), 4);
      var overhangW = cleanNum(Math.max(0, cargoMinHoriz - uld.W), 4);
      effL = cleanNum(Math.max(uld.L, cargoMaxHoriz), 6);
      effW = cleanNum(Math.max(uld.W, cargoMinHoriz), 6);
      effH = cleanNum(rawH + uld.plateThickCm, 6);
      effKg = rawKg > 0 ? cleanNum(rawKg + uld.tareKg + shKg, 12) : 0;
      bupMeta = {
        uld: uld,
        overhangL: overhangL,
        overhangW: overhangW,
        hasOverhang: overhangL > 0 || overhangW > 0,
        shoringKg: shKg,
        netLimitOnCtKg: Math.max(0, cleanNum(ICCS_SPECS.largeCt.maxKg - uld.tareKg - shKg, 4))
      };
      modeNote = "预组板（" + uld.code + "）模式：已按底板 " + uld.L + "×" + uld.W + " cm、铝板厚 +" + uld.plateThickCm + " cm、板网皮重 +" + uld.tareKg + " kg" + (shKg > 0 ? "、垫木 +" + shKg + " kg" : "") + " 折算过机总外廓与总毛重。";
    } else {
      modeNote = "已按包装完毕的实测最外廓总尺寸与单件总毛重核算（严禁重复扣减底部木托/垫木高度）。";
    }

    var weightMissing = effKg <= 0;

    // Orientation into tunnel:
    // allowRotate=true -> narrower horizontal side enters width (W_in = min(effL, effW), L_in = max(effL, effW))
    var L_in = inp.allowRotate ? Math.max(effL, effW) : effL;
    var W_in = inp.allowRotate ? Math.min(effL, effW) : effW;
    var H_in = effH;
    var rotated = inp.allowRotate && (effW > effL);

    var nx = ICCS_SPECS.normalXray;
    var ct = ICCS_SPECS.largeCt;

    // 1. Check Normal X-ray (10 units)
    var nxFailReasons = [];
    if (inp.measureMode === "bup") {
      nxFailReasons.push("预组板 ULD（底宽 " + W_in + " cm）超出常规 X 光机 153 cm 限宽，传统流程须拆板单件过检");
    } else {
      if (W_in > nx.maxW) nxFailReasons.push("入机宽 " + W_in + " cm > 普通机上限 153 cm（超 " + cleanNum(W_in - nx.maxW, 9) + " cm）");
      if (H_in > nx.maxH) nxFailReasons.push("总高 " + H_in + " cm > 普通机上限 180 cm（超 " + cleanNum(H_in - nx.maxH, 9) + " cm）");
      if (!weightMissing && effKg > nx.maxKg) nxFailReasons.push("单件毛重 " + effKg + " kg > 普通机上限 2,500 kg（超 " + cleanNum(effKg - nx.maxKg, 9) + " kg）");
    }
    var passNormalDim = nxFailReasons.length === 0;
    var normalLongPieceWarn = passNormalDim && L_in > nx.practicalLenWarn;

    // 2. Check Large CT (1 unit, 317 x 244 x 300 cm / 6800 kg)
    // Note on standard 125-inch ULD base (317.5 cm vs published 317 cm):
    var isStandardUld5mmDiff = (inp.measureMode === "bup" && bupMeta && !bupMeta.hasOverhang && L_in === 317.5);
    var ctFailReasons = [];
    if (!isStandardUld5mmDiff && L_in > ct.maxL) {
      ctFailReasons.push("总长 " + L_in + " cm > ICCS 大型 CT 公示上限 317 cm（超 " + cleanNum(L_in - ct.maxL, 9) + " cm）");
    }
    if (inp.measureMode === "bup" && bupMeta && bupMeta.hasOverhang && L_in > ct.maxL) {
      ctFailReasons.push("货物探出 " + bupMeta.uld.code + " 底板边缘（总长 " + L_in + " cm > 317 cm 公示限值）");
    }
    if (W_in > ct.maxW) {
      ctFailReasons.push("入机宽 " + W_in + " cm > 大型 CT 公示上限 244 cm（超 " + cleanNum(W_in - ct.maxW, 9) + " cm）");
    }
    if (H_in > ct.maxH) {
      ctFailReasons.push("总高 " + H_in + " cm > 大型 CT 公示上限 300 cm（超 " + cleanNum(H_in - ct.maxH, 9) + " cm）");
    }
    if (!weightMissing && effKg > ct.maxKg) {
      ctFailReasons.push("过机总毛重 " + effKg + " kg > 大型 CT 公示限重 6,800 kg（超 " + cleanNum(effKg - ct.maxKg, 9) + " kg）");
    }

    var passLargeCtDim = ctFailReasons.length === 0;

    // Check if falls into vendor W2 (317 < L <= 473, W <= 244, H <= 162, kg <= 7000)
    var inVendorW2Range = (!passLargeCtDim && L_in > ct.maxL && L_in <= ct.vendorW2.L && W_in <= ct.vendorW2.W && H_in <= ct.vendorW2.H && (weightMissing || effKg <= ct.vendorW2.kg));

    // Edge proximity checks inside CT envelope
    var ctEdgeNotes = [];
    if (passLargeCtDim) {
      if (isStandardUld5mmDiff) {
        ctEdgeNotes.push("标准 125 in 集装板精确长度为 317.5 cm，与 ICCS 网页公示 3.17 m 存在 5 mm 舍入差值，严禁货物超板外探（Overhang），交运前须向货站确认预组板排程");
      } else if (ct.maxL - L_in <= ct.edgeMarginCm) {
        ctEdgeNotes.push("长度距 317 cm 上限仅余 " + cleanNum(ct.maxL - L_in, 9) + " cm");
      }
      if (ct.maxW - W_in <= ct.edgeMarginCm) {
        ctEdgeNotes.push("宽度距 244 cm 上限仅余 " + cleanNum(ct.maxW - W_in, 9) + " cm");
      }
      if (ct.maxH - H_in <= ct.edgeMarginCm) {
        ctEdgeNotes.push("高度距 300 cm 上限仅余 " + cleanNum(ct.maxH - H_in, 9) + " cm");
      }
      if (!weightMissing && ct.maxKg - effKg <= ct.edgeMarginKg) {
        ctEdgeNotes.push("总毛重距 6,800 kg 限值仅余 " + cleanNum(ct.maxKg - effKg, 9) + " kg");
      }
    }

    // 3. Regulatory & Terminal Branching
    var warnings = [];
    if (weightMissing) {
      warnings.push({
        tone: "warn",
        title: "待补录单件/整板总毛重",
        text: "当前仅校验了三维几何包络；正式判断前请补齐含包装/集装板总毛重（普通机限 ≤2.5 t、大型 CT 限 ≤6.8 t）。"
      });
    }
    if (rotated) {
      warnings.push({
        tone: "info",
        title: "已按水平调头 90° 取较窄边（" + W_in + " cm）入机核算",
        text: "请确认木箱/托盘底部在 " + W_in + " cm 正面方向留有叉车铲齿插孔或可上滚筒平台；若只能按宽面（" + L_in + " cm）正进，请切换上方「固定宽边进机」。"
      });
    }

    var art48HighRisk = (inp.density === "high_density" && inp.openBox === "forbid");
    if (inp.density === "high_density") {
      warnings.push({
        tone: art48HighRisk ? "danger" : "warn",
        title: "《民用航空安全检查规则》第 48 条 · 高密度穿透与开箱排疑红线",
        text: art48HighRisk
          ? "高危组合（实心高密度 + 严禁开箱）：即便尺寸能进大型 CT，一旦厚金属/屏蔽腔体造成射线穿透不足或图像疑点，安检依法必须开箱排疑；合同禁开箱导致无法排除疑点的，法定结果是「加注退运标识作退运处理」，绝不可转 24 小时静置蒙混放行！发运前必须与货站及客户敲定退运预案。"
          : "实心模具/厚壁金属件即使尺寸在大型 CT 包络内，若现场扫描出现高衰减暗区或伪影疑点，仍须按第 48 条由代理在场配合开箱包检查排疑，不可向客户承诺「过 CT 绝对免开箱」。"
      });
    } else if (inp.openBox === "forbid") {
      warnings.push({
        tone: "warn",
        title: "禁开箱精密件 · 须前置确认排疑退运预案（第 48 条）",
        text: "真空/无尘精密设备虽可借大型 CT 降低拆箱概率，但任何过机图像若出现遮挡或货证不符疑点且无法开箱排清，依法须作退运处理。"
      });
    }

    if (inp.terminal === "iccs_t3" && !passNormalDim && passLargeCtDim) {
      warnings.push({
        tone: "warn",
        title: "ICCS T3 交仓跨区调拨待确认（全场仅 1 台大型 CT）",
        text: "2026-03 历史班表将 CZ、CA、TH、SC 等全货机划在国际货站 T3 交仓，而外航全货机多在 T1。公开资料未证实不同交仓区均可无条件调拨至该台大型 CT，订舱前必须向 ICCS 运行部确认当班交仓区及跨区过大机排程。"
      });
    } else if (inp.terminal === "tbd" && !passNormalDim) {
      warnings.push({
        tone: "info",
        title: "请先锁定当班航司在 SZX 的实际地面代理（GHA）",
        text: "该台大型 CT 仅部署于 ICCS 库区；顺丰华南转运中心、深畅国际货站、东区快件枢纽及快件监管中心均与 ICCS 物理隔离。"
      });
    }

    // Primary Verdict Classification
    var verdict = {
      code: "",
      tone: "", // ok | info | warn | danger
      badge: "",
      headline: "",
      detail: ""
    };

    if (inp.terminal === "shenchang") {
      // Shenchang terminal branch
      if (passNormalDim && !normalLongPieceWarn) {
        verdict.code = "SC_NORMAL_CHECK";
        verdict.tone = "info";
        verdict.badge = "常规尺寸 · 核深畅本场机口";
        verdict.headline = "尺寸处于常规大口 X 光机量级（≤1.53×1.80 m / ≤2.5 t），请核深畅货站本场通道限值";
        verdict.detail = "注意：深畅国际货站与 ICCS 物理隔离，无法跨站借用 ICCS 大型 CT；当前尺寸无需大型 CT，直接按深畅货站本场常规安检机标准核认即可。";
      } else {
        var scMissing = [];
        if (!inp.scAllOversize) scMissing.push("① 整票货物必须全部是超大超重（不可大小件混票）");
        if (!inp.scSingleName) scMissing.push("② 单件必须是单一品名");
        if (!inp.scWoodCrate) scMissing.push("③ 必须为木箱包装");

        if (scMissing.length > 0) {
          verdict.code = "SC_BLOCKED";
          verdict.tone = "danger";
          verdict.badge = "深畅货站阻断 · 不可调拨大机";
          verdict.headline = "深畅货站无法调拨去 ICCS 过大型 CT，且当前不满足深畅 24 小时静置三项硬条件";
          verdict.detail = "缺少条件：" + scMissing.join("；") + "。建议改订由 ICCS 代理的全货机航班（满足大型 CT 包络可预约过机），或拆单将超大件单独出单并改木箱包装，亦或比选 HKG 出港。";
        } else {
          verdict.code = "SC_24H_HOLD";
          verdict.tone = "warn";
          verdict.badge = "深畅货站 · 走 24h 隔离静置";
          verdict.headline = "深畅货站无法调拨过 ICCS 大型 CT；已满足三项前置条件，须按「≥24 小时隔离停放 + 防爆检测」排期";
          verdict.detail = "请至少按起飞前 30 小时以上安排入仓，并向深畅货站现场确认隔离起算节点；若急件无法接受 24h 静置，可改选 ICCS 代理航司（在 3.17×2.44×3.00 m / 6.8 t 内预约大型 CT）或转 HKG 出港。";
        }
      }
    } else {
      // ICCS (T1 / T3 / TBD) branch
      if (passNormalDim) {
        if (normalLongPieceWarn || weightMissing) {
          verdict.code = "NORMAL_XRAY_CHECK";
          verdict.tone = "warn";
          verdict.badge = "普通机截面达标 · 核长度/毛重";
          verdict.headline = "宽×高在 ICCS 10 台常规大口 X 光机范围内（≤1.53×1.80 m），" + (normalLongPieceWarn ? "但单件长 " + L_in + " cm 较长，须确认滚筒/升降台转弯余量" : "请补齐单件毛重（限 ≤2.5 t）");
          verdict.detail = "若现场常规通道滚筒顺畅且单件 ≤2.5 t，无需占用唯一 1 台大型 CT；若因超长无法上普通机滚筒且 ≤3.17 m，可转申大型 CT。";
        } else {
          verdict.code = "NORMAL_XRAY_OK";
          verdict.tone = "ok";
          verdict.badge = "常规大口 X 光机可过（10 台）";
          verdict.headline = "满足 ICCS 常规大通道 X 光机公示上限（宽 ≤1.53 m × 高 ≤1.80 m、重 ≤2.5 t），无需预约大型 CT";
          verdict.detail = "可直接走常规散货/托盘安检通道过机；如图像出现重叠或高密度疑点，仍须按《民用航空安全检查规则》第 48 条配合排疑。";
        }
      } else if (passLargeCtDim) {
        var isEdgeOrRisk = ctEdgeNotes.length > 0 || art48HighRisk || inp.terminal === "iccs_t3" || weightMissing;
        verdict.code = weightMissing ? "LARGE_CT_PENDING_WEIGHT" : (isEdgeOrRisk ? "LARGE_CT_CONDITIONAL" : "LARGE_CT_ELIGIBLE");
        verdict.tone = art48HighRisk ? "danger" : (isEdgeOrRisk ? "warn" : "info");
        verdict.badge = weightMissing
          ? "待补单件毛重 · 仅几何尺寸落入 CT"
          : (art48HighRisk
            ? "尺寸进 CT · 第 48 条退运高危"
            : (ctEdgeNotes.length > 0 ? "大型 CT 临界贴边 · 必做双确认" : "超出普通机 · 落入大型 CT 公示包络"));
        verdict.headline = weightMissing
          ? "几何尺寸超出常规 X 光机（" + nxFailReasons.join("；") + "）但暂在大型 CT 尺寸范围内，须补填含包装单件毛重（限 ≤6.8 t）方可定论"
          : "超出常规 X 光机（" + nxFailReasons.join("；") + "），但处于 ICCS 大型 CT 公示规格（3.17×2.44×3.00 m / 6.8 t）内";
        verdict.detail = (weightMissing ? "【毛重缺失已暂停最终放行结论：请先补录含外箱/集装板总毛重，若单件 >6,800 kg 将触发第 49 条 24 小时隔离。】" : "") +
          (ctEdgeNotes.length > 0 ? "【临界提示：" + ctEdgeNotes.join("；") + "】" : "") +
          "若当班由 ICCS 受理大型 CT 检查且三维图像清晰无疑点，无需因超普通机尺寸转入 24 小时隔离；但须在订舱前联系 ICCS 预约，并于航班起飞前一日 17:00 前完成二次确认。";
      } else {
        verdict.code = "OVER_CT_24H_HOLD";
        verdict.tone = "warn";
        verdict.badge = "超出大型 CT · 法定 ≥24h 隔离";
        verdict.headline = "超出 ICCS 大型 CT 公示上限（" + ctFailReasons.join("；") + "），触发第 49 条法定隔离程序";
        verdict.detail = (inVendorW2Range
          ? "注：该尺寸虽落在同方威视 CTitan 原厂 W2 宣传指标（4.73×2.44×1.62 m / 7.0 t）内，但已超出 ICCS 官网公示的 3.17 m / 6.8 t 收运限值，默认不能按过机排期，除非货站单票书面特批。"
          : "物理尺寸或总毛重已超出 ICCS 现役全部安检设备公示上限。") +
          "按《民用航空安全检查规则》第 49 条及 ICCS《安全管理》1.1.2，须执行入库前开箱/认可查验 + 爆炸物探测 + 入库隔离存放至少 24 小时；急件可同步比选 HKG（无固定 24h 静置条款，不可拆解超规单件可询 CTO/RACSF 走 ETD 等替代安检，但无法排疑同样须拒运）。";
      }
    }

    // Clearances (positive = remaining room, negative = exceeded by)
    var clearances = {
      normalW: cleanNum(nx.maxW - W_in, 9),
      normalH: cleanNum(nx.maxH - H_in, 9),
      normalKg: weightMissing ? null : cleanNum(nx.maxKg - effKg, 9),
      ctL: cleanNum((isStandardUld5mmDiff ? 317.5 : ct.maxL) - L_in, 4),
      ctW: cleanNum(ct.maxW - W_in, 9),
      ctH: cleanNum(ct.maxH - H_in, 9),
      ctKg: weightMissing ? null : cleanNum(ct.maxKg - effKg, 9)
    };
    verdict.copyDisabled = Boolean(weightMissing);

    var acEval = evaluateAircraftTiers(L_in, W_in, H_in, weightMissing ? 0 : effKg, passNormalDim, passLargeCtDim);
    var needsHold = (verdict.code === "OVER_CT_24H_HOLD" || verdict.code === "SC_24H_HOLD");
    var deadlines = computeIccsDeadlines(inp.etdIso, needsHold);

    // Build Copy Templates
    var sizeSummary = L_in + " × " + W_in + " × " + H_in + " cm" + (weightMissing ? "（毛重待补）" : " / 单件总毛重 " + effKg + " kg") + (pcs > 1 ? "（共 " + pcs + " 件）" : "");
    var clientCopy = buildClientCopyText(inp, sizeSummary, verdict, acEval, deadlines, {
      L_in: L_in,
      normalLongPieceWarn: normalLongPieceWarn,
      weightMissing: weightMissing
    });
    var ghaCopy = buildGhaChecklistText(inp, sizeSummary, verdict, deadlines, bupMeta);

      // Cross-tool URLs (preserve stackable flag!)
      var rowStackBit = inp.stackable === false ? 0 : 1;
      var totalKg = weightMissing ? 0 : cleanNum(effKg * pcs, 9);
      var totalCbm = cleanNum((L_in * W_in * H_in * pcs) / 1000000, 12);
      var uldHash = new URLSearchParams();
      uldHash.set("wb", "1");
      uldHash.set("rows", [L_in, W_in, H_in, weightMissing ? 0 : effKg, pcs, rowStackBit].join("x"));
      if (inp.measureMode === "bup" && inp.uldCode) uldHash.set("pal", inp.uldCode);

      var calcQuery = new URLSearchParams();
      if (totalKg > 0) calcQuery.set("gross", String(totalKg));
      if (totalCbm > 0) calcQuery.set("cbm", String(totalCbm));
      calcQuery.set("dims", L_in + "x" + W_in + "x" + H_in + "cm*" + pcs + "pcs");
      calcQuery.set("rows", [L_in, W_in, H_in, weightMissing ? 0 : effKg, pcs, rowStackBit].join("x"));

    var routeOrigin = (verdict.code === "OVER_CT_24H_HOLD" || verdict.code === "SC_BLOCKED") ? "SZX" : "SZX";
    var routesSzxHref = "routes.html#origin=" + routeOrigin + "&cargo=" + acEval.routeCargoFilter;
    var routesHkgHref = "routes.html#origin=HKG&cargo=" + acEval.routeCargoFilter;

    return {
      valid: true,
      input: inp,
      effective: {
        L: effL,
        W: effW,
        H: effH,
        kg: effKg,
        L_in: L_in,
        W_in: W_in,
        H_in: H_in,
        pcs: pcs,
        totalKg: totalKg,
        totalCbm: totalCbm,
        rotated: rotated,
        weightMissing: weightMissing,
        modeNote: modeNote,
        bupMeta: bupMeta
      },
      passNormalDim: passNormalDim,
      passLargeCtDim: passLargeCtDim,
      inVendorW2Range: inVendorW2Range,
      nxFailReasons: nxFailReasons,
      ctFailReasons: ctFailReasons,
      ctEdgeNotes: ctEdgeNotes,
      clearances: clearances,
      verdict: verdict,
      warnings: warnings,
      aircraft: acEval,
      deadlines: deadlines,
      copy: {
        client: clientCopy,
        gha: ghaCopy
      },
      links: {
        uldHref: "uld.html#" + uldHash.toString(),
        calcHref: "calculator.html?" + calcQuery.toString(),
        routesSzxHref: routesSzxHref,
        routesHkgHref: routesHkgHref
      }
    };
  }

  function buildClientCopyText(inp, sizeSummary, verdict, acEval, deadlines, meta) {
    var m = meta || {};
    var lines = [];
    lines.push("【深圳 SZX 大件安检与出运合规初筛反馈】");
    lines.push("• 核算外廓/毛重：" + sizeSummary + "（按含底座包装最外廓总尺寸计）");

    if (verdict.code === "NORMAL_XRAY_OK") {
      lines.push("• 地面安检初筛：处于深圳国际货站（ICCS）常规大口 X 光机公示尺寸上限（宽1.53×高1.80m / 2.5t）内，正常情况下可直接走常规过机通道。");
    } else if (verdict.code === "NORMAL_XRAY_CHECK") {
      var pendingParts = [];
      if (m.normalLongPieceWarn) {
        pendingParts.push("单件长度 " + m.L_in + " cm 较长（>3.17 m），须先向货站确认常规通道滚筒与升降台转弯余量");
      }
      if (m.weightMissing) {
        pendingParts.push("单件含包装毛重待补齐（常规机限重 ≤2.5 t）");
      }
      lines.push("• 地面安检初筛（待核实）：宽×高虽处于常规大口 X 光机截面内（≤1.53×1.80m），但暂不可按常规件直接承诺放行——" + (pendingParts.length ? pendingParts.join("；") : "请先核实长度与单件毛重") + "。");
    } else if (verdict.code === "SC_NORMAL_CHECK") {
      lines.push("• 地面安检初筛：尺寸处于常规大口 X 光机量级（≤1.53×1.80m / ≤2.5t），无需借用 ICCS 大型 CT（深畅国际货站与 ICCS 物理隔离），直接按深畅货站本场常规安检机通道标准核认即可。");
    } else if (verdict.code === "LARGE_CT_PENDING_WEIGHT") {
      lines.push("• 地面安检初筛（毛重待补）：几何尺寸超出常规 X 光机，暂落入深圳 ICCS 大型 CT 尺寸规格（3.17×2.44×3.00m）内，但因缺少单件毛重暂无法定论；须补齐含包装/集装板总毛重（限 ≤6.8t）后确认是否触发 24 小时隔离。");
    } else if (verdict.code === "LARGE_CT_ELIGIBLE" || verdict.code === "LARGE_CT_CONDITIONAL") {
      lines.push("• 地面安检初筛：已超常规 X 光机上限，但处于深圳 ICCS 大型 CT 安检机公示规格（长3.17×宽2.44×高3.00m / 6.8t）内。");
      lines.push("• 免静置前置条件：须锁定由 ICCS 地面代理且支持调拨大型 CT 的航班，提前预约并于起飞前一日 17:00 前完成货站二次确认；若现场 CT 射线可清晰穿透且无疑点，无需转入 24 小时隔离存放。");
    } else if (verdict.code === "SC_BLOCKED" || verdict.code === "SC_24H_HOLD") {
      lines.push("• 地面安检提示：深畅国际货站与 ICCS 物理隔离，无法调拨借用大型 CT；走深畅 24 小时静置须同时满足「整票全超大超重 + 单件单品名 + 木箱包装」，否则建议改配 ICCS 代理全货机或比选香港 HKG 直飞方案。");
    } else if (verdict.code === "OVER_CT_24H_HOLD") {
      lines.push("• 地面安检初筛：单件已超出深圳 ICCS 大型 CT 公示规格上限（3.17×2.44×3.00m / 6.8t）。内地口岸出港须按《民用航空安全检查规则》第 49 条执行爆炸物探测及至少 24 小时库内隔离停放；若时效紧急，可同步比选香港 HKG 合规替代安检方案。");
    } else {
      lines.push("• 地面安检初筛：当前状态待人工核实，请先与实际交仓货站书面确认后再向客户答复。");
    }

    if (inp.density === "high_density" || inp.openBox === "forbid") {
      lines.push("• 法定排疑提醒（民航安检规则第 48 条）：高密度金属/精密设备过机时若出现穿透不足或图像疑点，安检须执行现场开箱排疑（隔离静置不能替代过机排疑）；若合同严禁开箱导致无法排疑将触发退运，发运前需提前确认包装与排疑预案。");
    }

    if (acEval.bellyBonus) {
      lines.push("• 机型选舱建议：高度符合宽体客机腹舱限制（≤1.60m），确认大型 CT 排程后可同步比选宽体客机腹舱平板与全货机主舱。");
    }
    if (deadlines) {
      lines.push("• 参考时间节点（以计划起飞 " + deadlines.etdText + " 倒推）：ICCS 协议二次确认截止时间 " + deadlines.d1ConfirmText + "；" + (deadlines.needs24hHold ? "24h 隔离参考最晚入仓 " + deadlines.holdInText : "过机普货建议最晚办妥货单 " + deadlines.effectiveGateText) + "。");
    }
    lines.push("（注：以上为口岸公开参数初筛，最终免拆/免隔离及装机可行性以实际交仓货站与执飞航司配载书面双确认为准。）");
    return lines.join("\n");
  }

  function buildGhaChecklistText(inp, sizeSummary, verdict, deadlines, bupMeta) {
    var lines = [];
    lines.push("【SZX 超规货 / 预组板 货站+航司双确认核实单】");
    lines.push("1. 货物实测参数：" + sizeSummary + (bupMeta ? "（" + bupMeta.uld.code + " 预组板交运）" : ""));
    lines.push("2. 内部材质/开箱条件：" + (inp.density === "high_density" ? "高密度金属/模具类（请核 CT 穿透可行性）" : "常规机电/普通密度") + " · " + (inp.openBox === "forbid" ? "精密禁开箱（请确认图像存疑时的排疑/退运机制）" : "可派员在场配合开箱排疑"));
    lines.push("3. 问承运航司配载：① 当班在 SZX 地面代理是否为 ICCS、指定交 T1 还是 T3？② 舱门净尺寸、板位轮廓码、地板承压（是否需垫木分压）及是否接受 BUP 预组板？");
    lines.push("4. 问 ICCS 运行部（400-0520-109 / 0755-29982543）：① 当班交仓区能否预约大型 CT 过机（含 T3 跨区驳运规则）？② 最迟到仓过机时间" + (deadlines ? "（已排定前一日 " + deadlines.d1ConfirmText + " 前二次确认）" : "（记住落实起飞前一日 17:00 前二次确认）") + "及集装器操作费标准？");
    return lines.join("\n");
  }

  /* ========================================================================
   * 浏览器端交互渲染器（仅在 DOM 环境激活，不影响 Node 单元测试导出）
   * ======================================================================== */
  function initBrowserApp() {
    if (typeof window === "undefined" || typeof document === "undefined") return;
    var rootEl = document.getElementById("ct-workbench-root");
    if (!rootEl) return;

    function $(id) { return document.getElementById(id); }
    function esc(s) {
      return String(s == null ? "" : s)
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;");
    }

    // Mobile top nav end-fade parity (.is-at-end defined in style.css)
    var nav = document.querySelector(".site-nav");
    if (nav) {
      var updateEnd = function () {
        nav.classList.toggle("is-at-end", nav.scrollWidth <= nav.clientWidth + 3 || nav.scrollLeft + nav.clientWidth >= nav.scrollWidth - 4);
      };
      updateEnd();
      nav.addEventListener("scroll", updateEnd, { passive: true });
      window.addEventListener("resize", updateEnd, { passive: true });
    }

    var state = {
      measureMode: "packed",
      L: 245,
      W: 185,
      H: 215,
      kg: 3200,
      pcs: 1,
      padLW: 8,
      padH: 12,
      padKg: 60,
      uldCode: "PMC",
      shoringKg: 40,
      allowRotate: true,
      terminal: "iccs_t1",
      density: "normal",
      openBox: "allow",
      scAllOversize: true,
      scSingleName: true,
      scWoodCrate: true,
      stackable: true,
      etdIso: "",
      lotHint: "",
      multiRows: [],
      activeRowIndex: 0,
      multiNote: "",
      unparsedLines: [],
      hasParseIncomplete: false,
      pcsInvalid: false,
      incomingLotGross: 0,
      incomingLotCbm: 0
    };

    var latestEval = null;
    var suppressHash = false;

    function fmtDelta(val, unit) {
      if (val === null || typeof val === "undefined") return "待补毛重";
      if (val >= 0) return "余 +" + val + " " + unit;
      return "超 " + Math.abs(val) + " " + unit;
    }

    var lastLotBannerHtml = "";
    function bindLotBannerDelegation() {
      var lotBanner = $("ct-lot-banner");
      if (!lotBanner || lotBanner.dataset.delegated) return;
      lotBanner.dataset.delegated = "1";
      lotBanner.addEventListener("click", function (e) {
        var rowBtn = e.target.closest("[data-ct-row-idx]");
        if (rowBtn) {
          var idx = parseInt(rowBtn.getAttribute("data-ct-row-idx"), 10);
          if (idx >= 0 && idx < state.multiRows.length) {
            state.activeRowIndex = idx;
            var target = state.multiRows[idx];
            state.L = target.L;
            state.W = target.W;
            state.H = target.H;
            state.kg = target.kg > 0 ? target.kg : 0;
            state.pcs = target.pcs >= 1 ? target.pcs : 1;
            state.pcsInvalid = !(target.pcs >= 1 && Number.isInteger(target.pcs));
            state.stackable = target.stackable !== false;
            syncInputsFromState();
            renderAll();
          }
          return;
        }
        if (e.target.closest("#ct-keep-single-row-btn")) {
          state.multiRows = [];
          state.activeRowIndex = 0;
          state.multiNote = "";
          state.lotHint = "已切换为仅核当前单行规格。";
          renderMultiRowsBanner();
          renderAll();
          return;
        }
        if (e.target.closest("#ct-ignore-unparsed-btn")) {
          state.unparsedLines = [];
          state.hasParseIncomplete = false;
          var msgEl = $("ct-parse-msg");
          if (msgEl && !msgEl.hidden) {
            msgEl.className = "ct-parse-msg is-ok";
            msgEl.textContent = "✓ 已确认忽略未识别片段，按当前已识别货物测算。";
          }
          renderMultiRowsBanner();
          renderAll();
        }
      });
    }

    function renderMultiRowsBanner() {
      var lotBanner = $("ct-lot-banner");
      if (!lotBanner) return;
      bindLotBannerDelegation();
      var partsHtml = [];
      if (state.lotHint) {
        partsHtml.push('<div>' + esc(state.lotHint) + '</div>');
      }
      if (state.multiRows.length > 1) {
        var rowBtns = state.multiRows.map(function (r, idx) {
          var isAct = idx === state.activeRowIndex;
          var wtTxt = r.kg > 0 ? (r.kg + "kg") : "毛重待补";
          var pcsTxt = (r.pcs >= 1 ? r.pcs : 0) + "件";
          var style = isAct
            ? "padding:3px 8px;border-radius:6px;border:1px solid #1D4ED8;background:#DBEAFE;color:#1E3A8A;font-weight:700;font-size:12px;cursor:pointer;"
            : (r.kg > 0
              ? "padding:3px 8px;border-radius:6px;border:1px solid #CBD5E1;background:#FFFFFF;color:#334155;font-size:12px;cursor:pointer;"
              : "padding:3px 8px;border-radius:6px;border:1px solid #F59E0B;background:#FFFBEB;color:#B45309;font-weight:650;font-size:12px;cursor:pointer;");
          return '<button type="button" data-ct-row-idx="' + idx + '" style="' + style + '">第' + (idx + 1) + '行 ' + esc(r.L + "×" + r.W + "×" + r.H + "cm · " + pcsTxt + " · " + wtTxt) + '</button>';
        }).join(" ");
        partsHtml.push(
          '<div style="margin-top:6px;display:flex;flex-wrap:wrap;gap:6px;align-items:center;">' +
          '<span style="font-size:12px;font-weight:650;">点选分箱行可逐行补填/修改尺寸与单重（保留其余行）：</span>' +
          rowBtns +
          '<button type="button" id="ct-keep-single-row-btn" style="padding:3px 8px;border-radius:6px;border:1px dashed #94A3B8;background:transparent;color:#475569;font-size:11.5px;cursor:pointer;">仅核当前单行（移除其余行）</button>' +
          '</div>'
        );
      }
      if (state.hasParseIncomplete && state.unparsedLines.length > 0) {
        partsHtml.push(
          '<div style="margin-top:6px;display:flex;flex-wrap:wrap;gap:8px;align-items:center;color:#B91C1C;font-weight:600;">' +
          '<span>存在未识别片段：' + esc(state.unparsedLines.join(" / ")) + '（已暂停整票复制与跨工具跳转）</span>' +
          '<button type="button" id="ct-ignore-unparsed-btn" style="padding:3px 9px;border-radius:6px;border:1px solid #FCA5A5;background:#FFFFFF;color:#B91C1C;font-size:12px;font-weight:650;cursor:pointer;">确认忽略未识别片段，仅按已识别货物继续</button>' +
          '</div>'
        );
      }
      if (partsHtml.length > 0) {
        var nextHtml = partsHtml.join("");
        lotBanner.hidden = false;
        if (nextHtml !== lastLotBannerHtml) {
          lotBanner.innerHTML = nextHtml;
          lastLotBannerHtml = nextHtml;
        }
      } else {
        lotBanner.hidden = true;
        if (lastLotBannerHtml !== "") {
          lotBanner.textContent = "";
          lastLotBannerHtml = "";
        }
      }
    }

    function syncInputsFromState() {
      $("ct-L").value = state.L > 0 ? state.L : "";
      $("ct-W").value = state.W > 0 ? state.W : "";
      $("ct-H").value = state.H > 0 ? state.H : "";
      $("ct-kg").value = state.kg > 0 ? state.kg : "";
      $("ct-pcs").value = (!state.pcsInvalid && state.pcs >= 1) ? state.pcs : "";
      $("ct-pad-lw").value = state.padLW;
      $("ct-pad-h").value = state.padH;
      $("ct-pad-kg").value = state.padKg;
      $("ct-uld-code").value = state.uldCode;
      $("ct-shoring-kg").value = state.shoringKg;
      $("ct-terminal").value = state.terminal;
      $("ct-sc-all").checked = !!state.scAllOversize;
      $("ct-sc-single").checked = !!state.scSingleName;
      $("ct-sc-wood").checked = !!state.scWoodCrate;

      document.querySelectorAll("[data-mode]").forEach(function (btn) {
        btn.classList.toggle("is-active", btn.getAttribute("data-mode") === state.measureMode);
      });
      $("ct-bare-box").hidden = state.measureMode !== "bare";
      $("ct-bup-box").hidden = state.measureMode !== "bup";
      $("ct-sc-box").hidden = state.terminal !== "shenchang";

      document.querySelectorAll("[data-rotate]").forEach(function (btn) {
        var isRot = btn.getAttribute("data-rotate") === "1";
        btn.classList.toggle("is-active", isRot === state.allowRotate);
      });
      document.querySelectorAll("[data-density]").forEach(function (btn) {
        btn.classList.toggle("is-active", btn.getAttribute("data-density") === state.density);
      });
      document.querySelectorAll("[data-openbox]").forEach(function (btn) {
        btn.classList.toggle("is-active", btn.getAttribute("data-openbox") === state.openBox);
      });

      var hLabel = $("ct-h-label");
      var kgLabel = $("ct-kg-label");
      if (state.measureMode === "bare") {
        hLabel.textContent = "裸机净高 H (cm)";
        kgLabel.textContent = "裸机净重 (kg)";
      } else if (state.measureMode === "bup") {
        hLabel.textContent = "板上货高 H (cm)";
        kgLabel.textContent = "板上净货毛重 (kg)";
      } else {
        hLabel.textContent = "外廓总高 H (cm)";
        kgLabel.textContent = "单件含包装毛重 (kg)";
      }

      renderMultiRowsBanner();
    }

    function readStateFromInputs() {
      state.L = cleanNum($("ct-L").value, 6);
      state.W = cleanNum($("ct-W").value, 6);
      state.H = cleanNum($("ct-H").value, 6);
      state.kg = Number($("ct-kg").value) || 0;
      var rawPcsStr = String($("ct-pcs").value == null ? "" : $("ct-pcs").value).trim();
      var rawPcsNum = rawPcsStr === "" ? NaN : Number(rawPcsStr);
      if (rawPcsStr !== "" && Number.isFinite(rawPcsNum) && Number.isInteger(rawPcsNum) && rawPcsNum >= 1) {
        state.pcs = rawPcsNum;
        state.pcsInvalid = false;
      } else {
        state.pcs = 0;
        state.pcsInvalid = (rawPcsStr !== "" || state.L > 0 || state.W > 0 || state.H > 0);
      }
      state.padLW = Math.max(0, cleanNum($("ct-pad-lw").value, 6));
      state.padH = Math.max(0, cleanNum($("ct-pad-h").value, 6));
      state.padKg = Math.max(0, cleanNum($("ct-pad-kg").value, 6));
      state.uldCode = $("ct-uld-code").value || "PMC";
      state.shoringKg = Math.max(0, cleanNum($("ct-shoring-kg").value, 6));
      state.terminal = $("ct-terminal").value || "iccs_t1";
      state.scAllOversize = $("ct-sc-all").checked;
      state.scSingleName = $("ct-sc-single").checked;
      state.scWoodCrate = $("ct-sc-wood").checked;
      $("ct-sc-box").hidden = state.terminal !== "shenchang";

      // #03: 多行箱单下编辑当前选中行（如补填单重）仅原地更新该行，完整保留其余分箱行！
      if (state.multiRows.length > 1) {
        var idx = (state.activeRowIndex >= 0 && state.activeRowIndex < state.multiRows.length) ? state.activeRowIndex : 0;
        var row = state.multiRows[idx];
        row.L = state.L;
        row.W = state.W;
        row.H = state.H;
        row.kg = state.kg > 0 ? state.kg : 0;
        row.pcs = (!state.pcsInvalid && state.pcs >= 1) ? state.pcs : 0;
        row.pcsInvalid = state.pcsInvalid;
      }
    }

    function buildUrlHash() {
      // 不在分享链接中保留未核实的半票数据或粘贴原文。
      if (state.hasParseIncomplete || state.pcsInvalid || (!(state.L > 0 && state.W > 0 && state.H > 0) && !state.incomingLotGross && !state.incomingLotCbm) ||
          state.multiRows.some(function (r) { return !(r.L > 0 && r.W > 0 && r.H > 0 && r.pcs >= 1); })) return "#pending=1";
      var p = new URLSearchParams();
      if (state.measureMode !== "packed") p.set("mode", state.measureMode);
      if (state.multiRows.length > 1) {
        p.set("rows", state.multiRows.map(function (r) {
          return [r.L, r.W, r.H, r.kg > 0 ? r.kg : 0, (!r.pcsInvalid && r.pcs >= 1) ? r.pcs : 0, r.stackable === false ? 0 : 1].join("x");
        }).join(";"));
      } else if (state.L > 0 && state.W > 0 && state.H > 0 && !state.pcsInvalid && state.pcs >= 1) {
        p.set("rows", [state.L, state.W, state.H, state.kg > 0 ? state.kg : 0, state.pcs, state.stackable === false ? 0 : 1].join("x"));
      } else {
        if (state.incomingLotGross > 0) p.set("lot_gross", String(state.incomingLotGross));
        if (state.incomingLotCbm > 0) p.set("lot_cbm", String(state.incomingLotCbm));
      }
      if (state.measureMode === "bare") {
        p.set("pad_lw", String(state.padLW));
        p.set("pad_h", String(state.padH));
        p.set("pad_kg", String(state.padKg));
      }
      if (state.measureMode === "bup") {
        p.set("uld", state.uldCode);
        p.set("shoring", String(state.shoringKg));
      }
      if (!state.allowRotate) p.set("rot", "0");
      if (state.terminal !== "iccs_t1") p.set("term", state.terminal);
      if (state.terminal === "shenchang" || !state.scAllOversize || !state.scSingleName || !state.scWoodCrate) {
        p.set("sc_all", state.scAllOversize ? "1" : "0");
        p.set("sc_single", state.scSingleName ? "1" : "0");
        p.set("sc_wood", state.scWoodCrate ? "1" : "0");
      }
      if (state.density !== "normal") p.set("den", state.density);
      if (state.openBox !== "allow") p.set("open", state.openBox);
      var qs = p.toString();
      return qs ? ("#" + qs) : "";
    }

    function buildMultiRowSummaryText(multi) {
      if (!multi || multi.items.length <= 1) return "";
      var parts = [];
      if (multi.overCtItems.length > 0) {
        var overStr = multi.overCtItems.map(function (it) {
          return "第" + (it.index + 1) + "行(" + it.row.L + "×" + it.row.W + "×" + it.row.H + "cm" + (it.kg > 0 ? "/" + it.kg + "kg" : "") + "：" + it.ctFails.join("、") + ")";
        }).join("；");
        parts.push("共 " + multi.overCtItems.length + " 组规格超出大型 CT 上限：" + overStr);
      }
      if (multi.missingWeightItems.length > 0) {
        var missStr = multi.missingWeightItems.map(function (it) {
          return "第" + (it.index + 1) + "行(" + it.row.L + "×" + it.row.W + "×" + it.row.H + "cm)";
        }).join("、");
        parts.push("以下规格缺少单件毛重待补：" + missStr);
      }
      if (multi.isMixedNormalAndOversize) {
        parts.push("检测到普通件与超限件混票（已自动取消深畅「整票全超限」勾选）");
      }
      return parts.join("；");
    }

    function applyInitialUrlParams() {
      var rawSearch = (window.location.search || "").replace(/^\?/, "");
      var rawHash = (window.location.hash || "").replace(/^#/, "");
      if (!rawSearch && !rawHash) return;
      var sp = new URLSearchParams(rawSearch);
      var hp = new URLSearchParams(rawHash.indexOf("=") !== -1 ? rawHash : "");

      function getParam(k) {
        var v = hp.get(k);
        return v !== null ? v : sp.get(k);
      }

      state.hasParseIncomplete = false;
      state.unparsedLines = [];
      state.multiRows = [];
      state.multiNote = "";
      state.lotHint = "";
      if (getParam("pending") === "1") {
        state.L = state.W = state.H = state.kg = state.pcs = 0;
        state.pcsInvalid = true;
        state.hasParseIncomplete = true;
        state.lotHint = "上次箱单尚未核对完整，请重新粘贴整票或填写完整参数。";
        return;
      }
      var mode = getParam("mode");
      if (mode === "packed" || mode === "bare" || mode === "bup") state.measureMode = mode;
      var padLwParam = getParam("pad_lw");
      if (padLwParam !== null && padLwParam !== "") state.padLW = Math.max(0, cleanNum(padLwParam, 9));
      var padHParam = getParam("pad_h");
      if (padHParam !== null && padHParam !== "") state.padH = Math.max(0, cleanNum(padHParam, 9));
      var padKgParam = getParam("pad_kg");
      if (padKgParam !== null && padKgParam !== "") state.padKg = Math.max(0, cleanNum(padKgParam, 9));

      var uld = getParam("uld") || getParam("pal");
      if (uld && ICCS_SPECS.uldPresets[uld.toUpperCase()]) state.uldCode = uld.toUpperCase();
      var shoringParam = getParam("shoring");
      if (shoringParam !== null && shoringParam !== "") state.shoringKg = Math.max(0, cleanNum(shoringParam, 9));
      if (getParam("rot") === "0") state.allowRotate = false;
      else if (getParam("rot") === "1") state.allowRotate = true;

      var term = getParam("term");
      if (["iccs_t1", "iccs_t3", "shenchang", "tbd"].indexOf(term) !== -1) state.terminal = term;

      var scAllParam = getParam("sc_all");
      var scSingleParam = getParam("sc_single");
      var scWoodParam = getParam("sc_wood");
      if (scAllParam === "0" || scAllParam === "1") state.scAllOversize = scAllParam === "1";
      if (scSingleParam === "0" || scSingleParam === "1") state.scSingleName = scSingleParam === "1";
      if (scWoodParam === "0" || scWoodParam === "1") state.scWoodCrate = scWoodParam === "1";

      if (getParam("den") === "high_density") state.density = "high_density";
      if (getParam("open") === "forbid") state.openBox = "forbid";

      var lotGross = Number(getParam("lot_gross") || 0);
      var lotCbm = Number(getParam("lot_cbm") || 0);
      state.incomingLotGross = lotGross > 0 ? cleanNum(lotGross, 9) : 0;
      state.incomingLotCbm = lotCbm > 0 ? cleanNum(lotCbm, 9) : 0;

      var rowsParam = getParam("rows");
      if (rowsParam) {
        var segs = rowsParam.split(";").map(function (s) { return s.trim(); }).filter(Boolean);
        var parsedRows = [];
        segs.forEach(function (seg) {
          var toks = seg.split(/[*xX×,]/);
          if (toks.length >= 3) {
            var L = cleanNum(toks[0], 6);
            var W = cleanNum(toks[1], 6);
            var H = cleanNum(toks[2], 6);
            var kg = Number.isFinite(Number(toks[3])) ? Number(toks[3]) : 0;
            var rawP = toks.length >= 5 ? Number(toks[4]) : 1;
            var pcsOk = Number.isFinite(rawP) && Number.isInteger(rawP) && rawP >= 1;
            var pcs = pcsOk ? rawP : 0;
            var stackable = toks.length >= 6 ? Number(toks[5]) !== 0 : true;
            if (L > 0 && W > 0 && H > 0) parsedRows.push({ L: L, W: W, H: H, kg: kg, pcs: pcs, pcsInvalid: !pcsOk, stackable: stackable });
          }
        });
        if (parsedRows.length !== segs.length || !parsedRows.length) {
          state.L = state.W = state.H = state.kg = state.pcs = 0;
          state.pcsInvalid = true;
          state.hasParseIncomplete = true;
          state.lotHint = "链接包含不完整的箱规，请补全后重新带入。";
          return;
        }
        if (parsedRows.length > 0) {
          var multi = analyzeMultiRows(parsedRows, state.allowRotate);
          var gov = multi.governing;
          state.multiRows = parsedRows.length > 1 ? parsedRows : [];
          state.activeRowIndex = parsedRows.length > 1 ? multi.governingIndex : 0;
          state.L = gov.L;
          state.W = gov.W;
          state.H = gov.H;
          state.kg = gov.kg > 0 ? gov.kg : (parsedRows.length === 1 && lotGross > 0 && gov.pcs >= 1 ? lotGross / gov.pcs : 0);
          state.pcs = gov.pcs;
          state.pcsInvalid = Boolean(gov.pcsInvalid);
          state.stackable = gov.stackable !== false;
          if (multi.isMixedNormalAndOversize && scAllParam === null) state.scAllOversize = false;
          state.multiNote = buildMultiRowSummaryText(multi);
          if (parsedRows.length > 1) {
            state.lotHint = "已带入 " + parsedRows.length + " 组箱规（共 " + multi.totalPcs + " 件），默认显示主控单件第 " + (multi.governingIndex + 1) + " 行 " + gov.L + "×" + gov.W + "×" + gov.H + " cm" + (state.multiNote ? "｜" + state.multiNote : "") + (state.kg <= 0 && lotGross > 0 ? "（整票总毛重 " + lotGross + " kg，请逐行补填单件实重）" : "") + "。";
          } else if (parsedRows.length === 1 && gov.kg <= 0 && lotGross > 0 && gov.pcs > 1) {
            state.lotHint = "已按同规 " + gov.pcs + " 件均分整票实重 " + lotGross + " kg → 估算单件 " + state.kg + " kg；若各件不等重请改填最重单件实重。";
          }
        }
      } else if (getParam("l") && getParam("w") && getParam("h")) {
        state.multiRows = [];
        state.activeRowIndex = 0;
        state.multiNote = "";
        state.L = cleanNum(getParam("l"), 6);
        state.W = cleanNum(getParam("w"), 6);
        state.H = cleanNum(getParam("h"), 6);
        state.kg = getParam("kg") ? cleanNum(getParam("kg"), 6) : 0;
        var pRaw = getParam("pcs") !== null ? Number(getParam("pcs")) : 1;
        state.pcsInvalid = !(Number.isFinite(pRaw) && Number.isInteger(pRaw) && pRaw >= 1);
        state.pcs = state.pcsInvalid ? 0 : pRaw;
      } else if (lotGross > 0 || lotCbm > 0) {
        // Cross-page jump from calculator without box dimensions: clear default example & pause verdict until user enters real piece dimensions
        state.multiRows = [];
        state.multiNote = "";
        state.L = 0;
        state.W = 0;
        state.H = 0;
        state.kg = 0;
        state.pcs = 0;
        var lotParts = [];
        if (lotGross > 0) lotParts.push("整票总实重 " + state.incomingLotGross + " kg");
        if (lotCbm > 0) lotParts.push("整票总体积 " + state.incomingLotCbm + " CBM");
        state.lotHint = "已从运费计算器带入" + lotParts.join("、") + "（来源页未录入单箱箱规）。为防误判，系统已清空默认示例尺寸且不把整票总重当作单件重；请在下方补填单件实测长×宽×高、件数与单件毛重后再查看过机结论。";
      }
    }

    function renderTunnelSvg(res) {
      var svg = $("ct-tunnel-svg");
      if (!svg) return;
      if (!res || !res.valid) {
        svg.innerHTML = '<text x="310" y="135" text-anchor="middle" fill="#64748B" font-size="13">输入长×宽×高后实时绘制 1:1 双通道包络对比</text>';
        return;
      }

      var W_in = res.effective.W_in;
      var H_in = res.effective.H_in;
      var L_in = res.effective.L_in;

      // Scale: fit up to 340 cm height / 490 cm length cleanly in two side-by-side viewports
      var maxScaleH = Math.max(325, H_in * 1.08);
      var maxScaleL = Math.max(345, L_in * 1.06);
      var scaleFront = Math.min(185 / maxScaleH, 210 / Math.max(265, W_in * 1.08));
      var scaleSide = Math.min(185 / maxScaleH, 265 / maxScaleL);
      var scale = Math.min(scaleFront, scaleSide);

      var baseY = 224;
      // Left viewport: Front Cross-Section (Width x Height), center X = 148
      var cx1 = 148;
      var ctW = 244 * scale, ctH = 300 * scale;
      var nxW = 153 * scale, nxH = 180 * scale;
      var cgW = W_in * scale, cgH = H_in * scale;

      // Right viewport: Side Profile (Length x Height), left X = 324
      var sx0 = 318;
      var ctL = 317 * scale;
      var cgL = L_in * scale;

      var cargoFill = res.verdict.tone === "ok"
        ? "rgba(4, 108, 78, 0.20)"
        : (res.verdict.tone === "info" ? "rgba(0, 82, 204, 0.20)" : (res.verdict.tone === "warn" ? "rgba(217, 119, 6, 0.22)" : "rgba(180, 35, 24, 0.22)"));
      var cargoStroke = res.verdict.tone === "ok"
        ? "#046C4E"
        : (res.verdict.tone === "info" ? "#0052CC" : (res.verdict.tone === "warn" ? "#D97706" : "#B42318"));

      var w2Html = "";
      if (L_in > 317 && L_in <= 480) {
        var w2L = 473 * scale, w2H = 162 * scale;
        w2Html = '<rect x="' + sx0 + '" y="' + (baseY - w2H) + '" width="' + w2L + '" height="' + w2H + '" fill="none" stroke="#94A3B8" stroke-width="1.2" stroke-dasharray="3 3"/>' +
          '<text x="' + (sx0 + w2L - 4) + '" y="' + (baseY - w2H - 5) + '" text-anchor="end" fill="#64748B" font-size="10">厂商 W2 (473×162cm·非货站承诺)</text>';
      }

      var bupPlateFront = "";
      var bupPlateSide = "";
      if (res.input.measureMode === "bup") {
        var pH = Math.max(3, 2 * scale);
        bupPlateFront = '<rect x="' + (cx1 - cgW / 2) + '" y="' + (baseY - pH) + '" width="' + cgW + '" height="' + pH + '" fill="#475569"/>';
        bupPlateSide = '<rect x="' + sx0 + '" y="' + (baseY - pH) + '" width="' + cgL + '" height="' + pH + '" fill="#475569"/>';
      }

      svg.innerHTML = [
        '<!-- Titles -->',
        '<text x="' + cx1 + '" y="20" text-anchor="middle" fill="#0F1C2E" font-size="12" font-weight="700">正面过机截面（宽 × 高 1:1）</text>',
        '<text x="' + (sx0 + Math.max(ctL, cgL) / 2) + '" y="20" text-anchor="middle" fill="#0F1C2E" font-size="12" font-weight="700">侧面纵向包络（长 × 高 1:1）</text>',

        '<!-- Roller bed baselines -->',
        '<line x1="28" y1="' + baseY + '" x2="268" y2="' + baseY + '" stroke="#94A3B8" stroke-width="2"/>',
        '<line x1="' + (sx0 - 10) + '" y1="' + baseY + '" x2="602" y2="' + baseY + '" stroke="#94A3B8" stroke-width="2"/>',

        '<!-- Front: Large CT outer frame (244 x 300) -->',
        '<rect x="' + (cx1 - ctW / 2) + '" y="' + (baseY - ctH) + '" width="' + ctW + '" height="' + ctH + '" fill="rgba(0, 82, 204, 0.04)" stroke="#0052CC" stroke-width="2" rx="2"/>',
        '<text x="' + (cx1 - ctW / 2 + 4) + '" y="' + (baseY - ctH + 13) + '" fill="#0052CC" font-size="10.5" font-weight="700">大型 CT 244×300</text>',

        '<!-- Front: Normal X-ray inner dashed frame (153 x 180) -->',
        '<rect x="' + (cx1 - nxW / 2) + '" y="' + (baseY - nxH) + '" width="' + nxW + '" height="' + nxH + '" fill="rgba(4, 108, 78, 0.04)" stroke="#046C4E" stroke-width="1.5" stroke-dasharray="5 4" rx="2"/>',
        '<text x="' + (cx1 - nxW / 2 + 4) + '" y="' + (baseY - nxH + 13) + '" fill="#046C4E" font-size="10" font-weight="600">普通机 153×180</text>',

        '<!-- Front: Cargo box -->',
        '<rect x="' + (cx1 - cgW / 2) + '" y="' + (baseY - cgH) + '" width="' + cgW + '" height="' + cgH + '" fill="' + cargoFill + '" stroke="' + cargoStroke + '" stroke-width="2.2"/>',
        bupPlateFront,
        '<text x="' + cx1 + '" y="244" text-anchor="middle" fill="' + cargoStroke + '" font-size="11.5" font-weight="700">入机宽 ' + W_in + ' × 高 ' + H_in + ' cm</text>',

        '<!-- Side: Large CT length frame (317 x 300) -->',
        w2Html,
        '<rect x="' + sx0 + '" y="' + (baseY - ctH) + '" width="' + ctL + '" height="' + ctH + '" fill="rgba(0, 82, 204, 0.04)" stroke="#0052CC" stroke-width="2" rx="2"/>',
        '<text x="' + (sx0 + 5) + '" y="' + (baseY - ctH + 13) + '" fill="#0052CC" font-size="10.5" font-weight="700">大型 CT 公示长 317 × 高 300</text>',

        '<!-- Side: Cargo box -->',
        '<rect x="' + sx0 + '" y="' + (baseY - cgH) + '" width="' + cgL + '" height="' + cgH + '" fill="' + cargoFill + '" stroke="' + cargoStroke + '" stroke-width="2.2"/>',
        bupPlateSide,
        '<text x="' + (sx0 + Math.max(ctL, cgL) / 2) + '" y="244" text-anchor="middle" fill="' + cargoStroke + '" font-size="11.5" font-weight="700">总长 ' + L_in + ' × 高 ' + H_in + ' cm</text>'
      ].join("");
    }

    function renderAll() {
      readStateFromInputs();

      var multiAnalysis = null;
      var rowResults = [];
      function evaluateRow(row) {
        return evaluateIccsScreening(Object.assign({}, state, row));
      }
      var effectiveRows = [];
      $("ct-manual-copy-box").hidden = true;
      var anyMultiRowInvalidDimOrPcs = false;
      var anyMultiRowMissingKg = false;
      if (state.multiRows.length > 1) {
        anyMultiRowInvalidDimOrPcs = state.multiRows.some(function (r) {
          return !(r.L > 0 && r.W > 0 && r.H > 0) || r.pcsInvalid || !(r.pcs >= 1);
        });
        if (!anyMultiRowInvalidDimOrPcs) {
          // 先逐行套用同一套包装、底板和摆放规则。原始输入只用于编辑及恢复分享链接。
          rowResults = state.multiRows.map(evaluateRow);
          effectiveRows = rowResults.map(function (result, idx) {
            var e = result.effective;
            return { L: e.L, W: e.W, H: e.H, kg: e.kg, pcs: e.pcs, stackable: state.multiRows[idx].stackable };
          });
          multiAnalysis = analyzeMultiRows(effectiveRows, state.allowRotate, rowResults);
          if (multiAnalysis.isMixedNormalAndOversize && state.scAllOversize) {
            state.scAllOversize = false;
            $("ct-sc-all").checked = false;
            if (state.terminal === "shenchang") {
              rowResults = state.multiRows.map(evaluateRow);
            }
          }
          state.multiNote = buildMultiRowSummaryText(multiAnalysis);
          anyMultiRowMissingKg = multiAnalysis.missingWeightItems.length > 0;
          state.lotHint = "共 " + multiAnalysis.totalPcs + " 件，按包装后外廓核算，主控为第 " +
            (multiAnalysis.governingIndex + 1) + " 行。" + state.multiNote;
          if (state.incomingLotGross > 0 && anyMultiRowMissingKg) state.lotHint += " 参考总重 " + state.incomingLotGross + " kg，请补各行单重。";
        } else {
          state.multiNote = "";
          state.lotHint = "存在未完成的箱规，请逐行补齐。";
        }
      }
      if (multiAnalysis && !anyMultiRowMissingKg && !state.hasParseIncomplete) {
        var parseMsgEl = $("ct-parse-msg");
        if (parseMsgEl && !parseMsgEl.hidden && parseMsgEl.className.indexOf("is-err") !== -1) {
          var sumReadyKg = cleanNum(effectiveRows.reduce(function (s, r) { return s + r.kg * r.pcs; }, 0), 9);
          parseMsgEl.className = "ct-parse-msg is-ok";
          parseMsgEl.textContent = "✓ 已补齐全部 " + state.multiRows.length + " 组箱规毛重（共 " + multiAnalysis.totalPcs + " 件 · 总毛重 " + sumReadyKg + " kg）";
        }
      }
      renderMultiRowsBanner();

      if (!suppressHash) {
        var nh = buildUrlHash();
        if (window.location.hash !== nh) {
          try { history.replaceState(null, "", window.location.pathname + window.location.search + nh); } catch (_) {}
        }
      }

      var res = anyMultiRowInvalidDimOrPcs
        ? { valid: false, message: "多行箱单中存在未填完整的长/宽/高或无效件数，请点选对应行补全" }
        : multiAnalysis ? rowResults[multiAnalysis.governingIndex] : evaluateIccsScreening(state);
      if (state.hasParseIncomplete) {
        res = { valid: false, message: state.unparsedLines.length
          ? "存在未识别片段，暂停整票结论。请重新识别，或明确确认忽略未识别行。"
          : state.lotHint || "请核对完整箱规后再试。" };
      }
      latestEval = res;

      var vCard = $("ct-verdict-card");
      var copyClientBtn = $("ct-copy-client");
      var copyLinkBtn = $("ct-copy-link");
      if (!res.valid) {
        vCard.className = "ct-verdict-card is-warn";
        $("ct-verdict-badge").textContent = state.hasParseIncomplete ? "待核对 · 暂停整票结论" : "等待补全有效参数";
        $("ct-verdict-title").textContent = res.message;
        $("ct-verdict-detail").textContent = state.hasParseIncomplete ? "核对前不可复制、分享或带入其他工具。" : state.lotHint
          ? "已保留上方带入的整票参考信息，未用默认示例替代；请补填单件实测长、宽、高、正整数件数与毛重后立即出结论。"
          : "在左侧填入单件长、宽、高、正整数件数与毛重（或点击上方典型场景预设），即刻输出过机结论。";
        $("ct-eff-strip").textContent = "";
        renderTunnelSvg(null);
        ["ct-clr-nx", "ct-clr-l", "ct-clr-w", "ct-clr-hkg"].forEach(function (id) {
          var box = $(id);
          if (box) box.className = "ct-clr-box";
        });
        $("ct-clr-nx-val").textContent = "待补尺寸";
        $("ct-clr-l-val").textContent = "待补尺寸";
        $("ct-clr-w-val").textContent = "待补尺寸";
        $("ct-clr-hkg-val").textContent = "待补尺寸/毛重";
        $("ct-warnings-list").hidden = true;
        $("ct-warnings-list").innerHTML = "";
        $("ct-belly-bonus").hidden = true;
        $("ct-ac-tiers").innerHTML = '<div class="ct-callout is-info" style="grid-column:1/-1;"><strong>等待输入有效单件尺寸与件数</strong><p>补全单件尺寸、≥1 正整数件数与毛重后，将自动对照 5 档客/货机舱门与集装板包络。</p></div>';
        if (copyClientBtn) copyClientBtn.disabled = true;
        if (copyLinkBtn) copyLinkBtn.disabled = true;
        $("ct-manual-copy-box").hidden = true;
        // 清空下游跨页链接，绝不残留上一票货物的尺寸与毛重参数
        var resetUldHash = new URLSearchParams();
        resetUldHash.set("wb", "1");
        if (state.incomingLotGross > 0 || state.incomingLotCbm > 0) {
          resetUldHash.set("rows", "0x0x0x" + (state.incomingLotGross > 0 ? state.incomingLotGross : 0) + "x1x1");
          if (state.incomingLotCbm > 0) resetUldHash.set("lot_cbm", String(state.incomingLotCbm));
        }
        $("ct-to-uld").href = "uld.html#" + resetUldHash.toString();
        $("ct-to-calc").href = "calculator.html";
        $("ct-to-routes-szx").href = "routes.html#origin=SZX";
        $("ct-to-routes-hkg").href = "routes.html#origin=HKG";
        return;
      }
      if (copyLinkBtn) copyLinkBtn.disabled = false;

      var needsWeightBeforeCopy = Boolean(res.effective.weightMissing || res.verdict.copyDisabled || anyMultiRowMissingKg);
      if (copyClientBtn) copyClientBtn.disabled = needsWeightBeforeCopy;


      vCard.className = "ct-verdict-card is-" + (needsWeightBeforeCopy && res.verdict.tone === "ok" ? "warn" : res.verdict.tone);
      $("ct-verdict-badge").textContent = anyMultiRowMissingKg ? "部分箱规缺毛重 · 待补全" : res.verdict.badge;
      $("ct-verdict-title").textContent = anyMultiRowMissingKg ? "请点选待补行并填写单件毛重。" : res.verdict.headline;
      $("ct-verdict-detail").textContent = needsWeightBeforeCopy ? "请补全单件毛重后再确认整票结果。" : res.verdict.detail;

      var eff = res.effective;
      var lotTotalPcs = multiAnalysis ? multiAnalysis.totalPcs : eff.pcs;
      var lotTotalCbm = multiAnalysis
        ? cleanNum(effectiveRows.reduce(function (s, r) { return s + r.L * r.W * r.H * r.pcs; }, 0) / 1e6, 12)
        : eff.totalCbm;
      var lotTotalKg = multiAnalysis
        ? (anyMultiRowMissingKg ? 0 : cleanNum(effectiveRows.reduce(function (s, r) { return s + r.kg * r.pcs; }, 0), 9))
        : eff.totalKg;
      var effParts = [
        (multiAnalysis ? "主控单件过机外廓：" : "核算过机外廓：") + "长 " + eff.L_in + " × 宽 " + eff.W_in + " × 高 " + eff.H_in + " cm",
        eff.weightMissing ? "主控单件毛重待补" : ("主控过机单重 " + eff.kg + " kg" + (eff.bupMeta ? "（该板 CT 净货上限约 " + eff.bupMeta.netLimitOnCtKg + " kg）" : "")),
        "整票合计 " + lotTotalPcs + " 件" + (lotTotalKg > 0 ? (" · 总毛重 " + lotTotalKg + " kg") : (anyMultiRowMissingKg ? " · 部分行毛重待补" : "")) + " · " + lotTotalCbm + " CBM"
      ];
      $("ct-eff-strip").textContent = effParts.join(" ｜ ") + " —— " + eff.modeNote;

      if (multiAnalysis && !needsWeightBeforeCopy && res.copy) {
        var multiLotLine = "• 整票箱单汇总：共 " + state.multiRows.length + " 组规格 / 合计 " + lotTotalPcs + " 件 / 总毛重 " + lotTotalKg + " kg / 总体积 " + lotTotalCbm + " CBM（以下按最严苛主控单件第 " + (multiAnalysis.governingIndex + 1) + " 行核定安检通道）。";
        rowResults.forEach(function (result, idx) {
          var e = result.effective;
          var reasons = result.ctFailReasons.slice();
          if (result.verdict.code === "NORMAL_XRAY_CHECK") reasons.push("超长，须核实滚筒及转弯余量");
          if (reasons.length || result.verdict.tone === "danger" || result.ctEdgeNotes.length) {
            multiLotLine += "\n• 第" + (idx + 1) + "行 " + e.L_in + "×" + e.W_in + "×" + e.H_in + "cm / " +
              e.kg + "kg，" + result.verdict.badge + "。" + reasons.concat(result.ctEdgeNotes).join("；");
          }
        });
        if (res.copy.client.indexOf("• 整票箱单汇总：") === -1) {
          res.copy.client = res.copy.client.replace("【深圳 SZX 大件安检与出运合规初筛反馈】", "【深圳 SZX 大件安检与出运合规初筛反馈】\n" + multiLotLine);
        }
      }

      renderTunnelSvg(res);

      // Clearances 4-cell strip
      var cl = res.clearances;
      $("ct-clr-nx").className = "ct-clr-box " + ((cl.normalW >= 0 && cl.normalH >= 0 && (cl.normalKg === null || cl.normalKg >= 0) && state.measureMode !== "bup") ? "is-ok" : "is-over");
      $("ct-clr-nx-val").textContent = state.measureMode === "bup"
        ? "整板不进普通机"
        : ("宽 " + fmtDelta(cl.normalW, "cm") + " · 高 " + fmtDelta(cl.normalH, "cm"));

      $("ct-clr-l").className = "ct-clr-box " + (cl.ctL >= 5 ? "is-ok" : (cl.ctL >= 0 ? "is-edge" : "is-over"));
      $("ct-clr-l-val").textContent = (eff.bupMeta && !eff.bupMeta.hasOverhang && eff.L_in === 317.5)
        ? "317.5cm (与3.17m差5mm)"
        : fmtDelta(cl.ctL, "cm");

      $("ct-clr-w").className = "ct-clr-box " + (cl.ctW >= 5 ? "is-ok" : (cl.ctW >= 0 ? "is-edge" : "is-over"));
      $("ct-clr-w-val").textContent = fmtDelta(cl.ctW, "cm");

      var hKgOk = cl.ctH >= 5 && (cl.ctKg === null || cl.ctKg >= 150);
      var hKgOver = cl.ctH < 0 || (cl.ctKg !== null && cl.ctKg < 0);
      $("ct-clr-hkg").className = "ct-clr-box " + (hKgOver ? "is-over" : (hKgOk ? "is-ok" : "is-edge"));
      $("ct-clr-hkg-val").textContent = "高 " + fmtDelta(cl.ctH, "cm") + " · 重 " + fmtDelta(cl.ctKg, "kg");

      // Warnings list (include multi-row aggregate findings if any)
      var allWarnings = res.warnings.slice();
      if (state.multiNote) {
        allWarnings.unshift({
          tone: state.multiNote.indexOf("超出大型 CT") !== -1 ? "danger" : "warn",
          title: "多规格整票逐行汇总校验（共 " + state.multiRows.length + " 组箱规）",
          text: state.multiNote
        });
      }
      var wWrap = $("ct-warnings-list");
      if (allWarnings.length === 0) {
        wWrap.hidden = true;
        wWrap.innerHTML = "";
      } else {
        wWrap.hidden = false;
        wWrap.innerHTML = allWarnings.map(function (w) {
          return '<div class="ct-callout is-' + esc(w.tone) + '"><strong>' + esc(w.title) + '</strong><p>' + esc(w.text) + '</p></div>';
        }).join("");
      }

      // Belly bonus & 5 Aircraft tiers
      var bonusEl = $("ct-belly-bonus");
      bonusEl.hidden = !res.aircraft.bellyBonus;

      $("ct-ac-tiers").innerHTML = res.aircraft.tiers.map(function (t) {
        var stBadge = t.status === "ok" ? "🟢 包络匹配" : (t.status === "edge" ? "🟡 临界/特批" : "🔴 超限禁排");
        return [
          '<a class="ct-ac-card is-' + esc(t.status) + '" href="' + esc(t.acLink) + '" title="点击在 ULD 3D 看板查看该机型 1:1 舱门模拟">',
          '  <div class="ct-ac-top">',
          '    <strong>' + esc(t.name) + '</strong>',
          '    <span class="ct-ac-badge">' + stBadge + '</span>',
          '  </div>',
          '  <div class="ct-ac-ex">' + esc(t.example) + '</div>',
          '  <div class="ct-ac-lim">' + esc(t.limitText) + '</div>',
          '  <div class="ct-ac-note">' + esc(t.note) + '</div>',
          '</a>'
        ].join("");
      }).join("");


      // Cross-tool action links: block incomplete/unparsed multi-spec shipments from leaking partial piece counts (#15), and preserve ALL multiRows end-to-end (#03)
      if (multiAnalysis) {
        var mrUld = new URLSearchParams();
        mrUld.set("wb", "1");
        var rowsText = effectiveRows.map(function (r) {
          return [r.L, r.W, r.H, r.kg, r.pcs, r.stackable === false ? 0 : 1].join("x");
        }).join(";");
        mrUld.set("rows", rowsText);
        if (state.measureMode === "bup" && state.uldCode) mrUld.set("pal", state.uldCode);
        $("ct-to-uld").href = "uld.html#" + mrUld.toString();

        var mrCalc = new URLSearchParams();
        if (lotTotalKg > 0) mrCalc.set("gross", String(lotTotalKg));
        else if (state.incomingLotGross > 0) mrCalc.set("gross", String(state.incomingLotGross));
        mrCalc.set("cbm", String(lotTotalCbm));
        mrCalc.set("dims", effectiveRows.map(function (r) {
          return r.L + "x" + r.W + "x" + r.H + "cm*" + r.pcs + "pcs";
        }).join("; "));
        mrCalc.set("rows", rowsText);
        $("ct-to-calc").href = "calculator.html?" + mrCalc.toString();
      } else {
        $("ct-to-uld").href = res.links.uldHref;
        $("ct-to-calc").href = res.links.calcHref;
      }
      $("ct-to-routes-szx").href = res.links.routesSzxHref;
      $("ct-to-routes-hkg").href = res.links.routesHkgHref;
    }

    function copyWithFallback(text, btn, okLabel, titleLabel) {
      var orig = btn.textContent;
      function showManual() {
        var box = $("ct-manual-copy-box");
        var ta = $("ct-manual-copy-ta");
        $("ct-manual-copy-title").textContent = "已生成【" + titleLabel + "】，请按 ⌘C / Ctrl+C 复制：";
        ta.value = text;
        box.hidden = false;
        ta.focus();
        ta.select();
      }
      if (navigator.clipboard && typeof navigator.clipboard.writeText === "function") {
        navigator.clipboard.writeText(text).then(function () {
          btn.textContent = okLabel;
          setTimeout(function () { btn.textContent = orig; }, 1800);
        }).catch(showManual);
      } else {
        showManual();
      }
    }

    // Bind Preset buttons
    document.querySelectorAll("[data-ct-preset]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        var key = btn.getAttribute("data-ct-preset");
        var p = PRESET_CASES[key];
        if (!p) return;
        state.measureMode = p.measureMode || "packed";
        state.L = p.L;
        state.W = p.W;
        state.H = p.H;
        state.kg = p.kg;
        state.pcs = p.pcs || 1;
        state.pcsInvalid = false;
        state.uldCode = p.uldCode || "PMC";
        state.shoringKg = typeof p.shoringKg === "number" ? p.shoringKg : 40;
        state.allowRotate = p.allowRotate !== false;
        state.terminal = p.terminal || "iccs_t1";
        state.density = p.density || "normal";
        state.openBox = p.openBox || "allow";
        state.scAllOversize = p.scAllOversize !== false;
        state.scSingleName = p.scSingleName !== false;
        state.scWoodCrate = p.scWoodCrate !== false;
        state.stackable = true;
        state.lotHint = "";
        state.multiRows = [];
        state.activeRowIndex = 0;
        state.multiNote = "";
        state.unparsedLines = [];
        state.hasParseIncomplete = false;
        state.incomingLotGross = 0;
        state.incomingLotCbm = 0;
        $("ct-quick-paste").value = "";
        var msgEl = $("ct-parse-msg");
        if (msgEl) msgEl.hidden = true;
        syncInputsFromState();
        renderAll();
      });
    });

    // Bind Segmented buttons
    document.querySelectorAll("[data-mode]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        state.measureMode = btn.getAttribute("data-mode");
        syncInputsFromState();
        renderAll();
      });
    });
    document.querySelectorAll("[data-rotate]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        state.allowRotate = btn.getAttribute("data-rotate") === "1";
        syncInputsFromState();
        renderAll();
      });
    });
    document.querySelectorAll("[data-density]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        state.density = btn.getAttribute("data-density");
        syncInputsFromState();
        renderAll();
      });
    });
    document.querySelectorAll("[data-openbox]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        state.openBox = btn.getAttribute("data-openbox");
        syncInputsFromState();
        renderAll();
      });
    });

    // Bind numeric & select inputs (#15: never silently clear state.hasParseIncomplete while unparsedLines remain unconfirmed!)
    ["ct-L", "ct-W", "ct-H", "ct-kg", "ct-pcs", "ct-pad-lw", "ct-pad-h", "ct-pad-kg", "ct-uld-code", "ct-shoring-kg", "ct-terminal", "ct-sc-all", "ct-sc-single", "ct-sc-wood"].forEach(function (id) {
      var el = $(id);
      if (!el) return;
      el.addEventListener("input", function () {
        if (!state.unparsedLines.length && (id === "ct-L" || id === "ct-W" || id === "ct-H" || id === "ct-kg" || id === "ct-pcs")) {
          if (state.hasParseIncomplete || !state.multiRows.length) state.lotHint = "";
          state.hasParseIncomplete = false;
          $("ct-parse-msg").hidden = true;
        }
        renderAll();
      });
      el.addEventListener("change", function () {
        if (!state.unparsedLines.length && (id === "ct-L" || id === "ct-W" || id === "ct-H" || id === "ct-kg" || id === "ct-pcs")) {
          if (state.hasParseIncomplete || !state.multiRows.length) state.lotHint = "";
          state.hasParseIncomplete = false;
          $("ct-parse-msg").hidden = true;
        }
        renderAll();
      });
    });

    // Quick paste parser
    $("ct-parse-btn").addEventListener("click", function () {
      var raw = $("ct-quick-paste").value;
      var parsed = parseCargoQuickText(raw);
      var msgEl = $("ct-parse-msg");
      if (parsed.error) {
        // 解析报错或总重/单重/件数冲突时清空旧票并暂停结论与跨页传参，绝不沿用上一票数据
        state.L = 0;
        state.W = 0;
        state.H = 0;
        state.kg = 0;
        state.pcs = 0;
        state.pcsInvalid = true;
        state.multiRows = [];
        state.activeRowIndex = 0;
        state.multiNote = "";
        state.unparsedLines = [];
        state.hasParseIncomplete = true;
        state.incomingLotGross = 0;
        state.incomingLotCbm = 0;
        state.lotHint = parsed.error;
        msgEl.hidden = false;
        msgEl.className = "ct-parse-msg is-err";
        msgEl.textContent = parsed.error;
        syncInputsFromState();
        renderAll();
        return;
      }
      var multi = analyzeMultiRows(parsed.rows, state.allowRotate);
      var g = multi.governing;
      // 如果主控行已有毛重但存在另一行缺毛重，自动聚焦到首条缺毛重的分箱行方便立即补填，同时总结论仍按主控行严审
      var firstMissingIdx = -1;
      if (parsed.rows.length > 1) {
        for (var mi = 0; mi < parsed.rows.length; mi++) {
          if (!(parsed.rows[mi].kg > 0)) { firstMissingIdx = mi; break; }
        }
      }
      var focusIdx = (parsed.rows.length > 1 && firstMissingIdx !== -1 && g.kg > 0) ? firstMissingIdx : multi.governingIndex;
      var focusRow = parsed.rows[focusIdx] || g;
      state.stackable = true;
      state.L = focusRow.L;
      state.W = focusRow.W;
      state.H = focusRow.H;
      // 未识别到新重量时必须清空旧毛重，绝不沿用上一票或默认示例的 3200 kg
      state.kg = focusRow.kg > 0 ? focusRow.kg : 0;
      state.pcs = focusRow.pcs;
      state.pcsInvalid = false;
      state.incomingLotGross = 0;
      state.incomingLotCbm = 0;
      state.multiRows = parsed.rows.length > 1 ? parsed.rows : [];
      state.activeRowIndex = parsed.rows.length > 1 ? focusIdx : 0;
      state.multiNote = buildMultiRowSummaryText(multi);
      state.unparsedLines = (parsed.unparsedLines && parsed.unparsedLines.length > 0) ? parsed.unparsedLines.slice() : [];
      state.hasParseIncomplete = state.unparsedLines.length > 0;
      if (multi.isMixedNormalAndOversize) state.scAllOversize = false;

      var hintParts = [];
      if (parsed.rows.length > 1) {
        hintParts.push("已逐行校验 " + parsed.rows.length + " 组箱规（共 " + multi.totalPcs + " 件），最严苛主控单件为第 " + (multi.governingIndex + 1) + " 行 " + g.L + "×" + g.W + "×" + g.H + " cm");
        if (state.multiNote) hintParts.push(state.multiNote);
      }
      if (focusRow.weightAssumedUniform && focusRow.totalRawKg > 0) {
        hintParts.push("按同规 " + focusRow.pcs + " 件均分总重 " + focusRow.totalRawKg + " kg → 估算单件 " + focusRow.kg + " kg（假设各件等重；若不等重请改填最重单件实重）");
      }
      if (focusRow.kg <= 0) {
        hintParts.push((parsed.rows.length > 1 ? ("第 " + (focusIdx + 1) + " 行") : "文本中") + "未识别到有效重量，已定位到该行并清空毛重框，请补填单件毛重后再定论");
      }
      state.lotHint = hintParts.join("；");

      msgEl.hidden = false;
      var allRowsHaveKg = parsed.rows.every(function (r) { return r.kg > 0; });
      msgEl.className = (allRowsHaveKg && !state.hasParseIncomplete) ? "ct-parse-msg is-ok" : "ct-parse-msg is-err";
      msgEl.textContent = (allRowsHaveKg ? "✓ 已填入：" : "⚠ 已填入尺寸（毛重待补）：") + focusRow.L + " × " + focusRow.W + " × " + focusRow.H + " cm" + (focusRow.pcs > 1 ? " × " + focusRow.pcs + " 件" : "") + (focusRow.kg > 0 ? " / 单件 " + focusRow.kg + " kg" + (focusRow.weightAssumedUniform ? "（总重均分估算）" : "") : " / 未识别重量（已清旧值）") + (state.hasParseIncomplete ? "（存在未完整解析段，已暂停复制与跨页传参）" : "");
      syncInputsFromState();
      renderAll();
    });

    $("ct-quick-paste").addEventListener("keydown", function (e) {
      if (e.key === "Enter") {
        e.preventDefault();
        $("ct-parse-btn").click();
      }
    });

    // Copy buttons
    $("ct-copy-client").addEventListener("click", function () {
      if (!latestEval || !latestEval.valid) return;
      copyWithFallback(latestEval.copy.client, $("ct-copy-client"), "✓ 已复制客户评估话术", "发客户稳健评估话术");
    });
    $("ct-copy-link").addEventListener("click", function () {
      copyWithFallback(window.location.href, $("ct-copy-link"), "✓ 已复制带参链接", "当前审查分享链接");
    });
    $("ct-manual-copy-close").addEventListener("click", function () {
      $("ct-manual-copy-box").hidden = true;
    });

    window.addEventListener("hashchange", function () {
      suppressHash = true;
      applyInitialUrlParams();
      syncInputsFromState();
      renderAll();
      suppressHash = false;
    });

    suppressHash = true;
    applyInitialUrlParams();
    syncInputsFromState();
    renderAll();
    suppressHash = false;
  }

  if (typeof document !== "undefined") {
    if (document.readyState === "loading") {
      document.addEventListener("DOMContentLoaded", initBrowserApp);
    } else {
      initBrowserApp();
    }
  }

  return {
    ICCS_SPECS: ICCS_SPECS,
    PRESET_CASES: PRESET_CASES,
    cleanNum: cleanNum,
    parseCargoQuickText: parseCargoQuickText,
    evaluateAircraftTiers: evaluateAircraftTiers,
    computeIccsDeadlines: computeIccsDeadlines,
    evaluateIccsScreening: evaluateIccsScreening
  };
});
