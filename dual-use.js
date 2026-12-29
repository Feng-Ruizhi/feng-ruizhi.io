(function (root, factory) {
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = factory();
  } else {
    root.FRZDualUse = factory();
  }
})(typeof window !== 'undefined' ? window : globalThis, function () {
  'use strict';

  function normalizeHs(raw) {
    return String(raw || '').replace(/[\s\.\-]/g, '');
  }

  function decodeControlCode(rawCode, db) {
    var s = String(rawCode || '').trim().toUpperCase();
    var m = s.match(/^([0-9])([A-E])([0-9])([0-9]{2})(?:\.([A-Z0-9\.]+))?$/i);
    if (!m) return null;
    var cats = (db && db.catNames) || {};
    var types = (db && db.typeNames) || {};
    var reasons = (db && db.reasonNames) || {};
    return {
      baseCode: m[1] + m[2] + m[3] + m[4],
      catDigit: m[1],
      catName: cats[m[1]] || ('第' + m[1] + '类'),
      typeLetter: m[2],
      typeName: types[m[2]] || m[2],
      reasonDigit: m[3],
      reasonName: reasons[m[3]] || m[3],
      seq: m[4],
      subItem: m[5] || ''
    };
  }

  function scoreItemMatch(item, rawQuery) {
    var q = String(rawQuery || '').trim();
    if (!q) return null;
    var qLower = q.toLowerCase();
    var qHs = normalizeHs(q);
    var isNumericHs = /^\d{4,10}$/.test(qHs);
    var tokens = qLower.split(/[\s,，、\/;；]+/).filter(Boolean);
    if (!tokens.length) return null;

    var codeLower = String(item.code || '').toLowerCase();
    var idLower = String(item.id || '').toLowerCase();
    var titleLower = String(item.title || '').toLowerCase();
    var refsLower = (item.refNames || []).join(' ').toLowerCase();
    var aliasLower = String(item.aliases || '').toLowerCase();
    var fullLower = String(item.fullText || '').toLowerCase();
    var hsList = item.hsCodes || [];

    // 1. Direct HS code match (exact 8/10-digit, prefix 4-8 digit, or same 8-digit tariff heading)
    if (isNumericHs) {
      var exactHs = [];
      var prefixHs = [];
      var heading8Hs = [];
      for (var i = 0; i < hsList.length; i++) {
        var h = normalizeHs(hsList[i]);
        if (h === qHs) {
          exactHs.push(hsList[i]);
        } else if (qHs.length < h.length && h.indexOf(qHs) === 0) {
          prefixHs.push(hsList[i]);
        } else if (qHs.length === 10 && h.length >= 8 && qHs.slice(0, 8) === h.slice(0, 8)) {
          heading8Hs.push(hsList[i]);
        }
      }
      if (exactHs.length) {
        return { score: 120, matchType: 'hs_exact', matchedHs: exactHs };
      }
      if (prefixHs.length) {
        return { score: 105, matchType: 'hs_prefix', matchedHs: prefixHs };
      }
      if (heading8Hs.length) {
        return { score: 92, matchType: 'hs_heading8', matchedHs: heading8Hs };
      }
    }

    // 2. Direct 5-digit control code match (e.g. 2B905 or 2B905.a.1)
    var qCodeBase = qLower.match(/^([0-9][a-e][0-9]{3})(?:\.[a-z0-9\.]+)?$/);
    if (qCodeBase) {
      if (idLower === qCodeBase[1] || codeLower.indexOf(qCodeBase[1]) === 0) {
        return { score: 130, matchType: 'code_exact', matchedHs: [] };
      }
      if (fullLower.indexOf(qCodeBase[1]) !== -1) {
        return { score: 70, matchType: 'code_ref', matchedHs: [] };
      }
    }

    // 3. Multi-token keyword / colloquial synonym match (all tokens must hit somewhere in record)
    var totalScore = 0;
    var bestField = 'full';
    for (var t = 0; t < tokens.length; t++) {
      var tok = tokens[t];
      var tokHs = normalizeHs(tok);
      var hsHit = false;
      if (/^\d{4,10}$/.test(tokHs)) {
        for (var j = 0; j < hsList.length; j++) {
          var hj = normalizeHs(hsList[j]);
          if (hj.indexOf(tokHs) === 0 || (tokHs.length === 10 && hj.slice(0, 8) === tokHs.slice(0, 8))) {
            hsHit = true;
            break;
          }
        }
      }
      if (hsHit) {
        totalScore += 95;
        bestField = 'hs_token';
      } else if (idLower === tok || codeLower === tok) {
        totalScore += 110;
        bestField = 'code';
      } else if (titleLower.indexOf(tok) !== -1) {
        totalScore += (titleLower === tok ? 95 : 78);
        bestField = 'title';
      } else if (refsLower.indexOf(tok) !== -1) {
        totalScore += 72;
        if (bestField === 'full') bestField = 'ref';
      } else if (aliasLower.indexOf(tok) !== -1) {
        totalScore += 68;
        if (bestField === 'full') bestField = 'alias';
      } else if (fullLower.indexOf(tok) !== -1) {
        totalScore += 36;
      } else {
        return null;
      }
    }

    // Boost newly active & high-frequency equipment/material records slightly over pure software/tech derivatives
    if (item.status === 'new_today') totalScore += 6;
    if (item.typeLetter === 'A' || item.typeLetter === 'B' || item.typeLetter === 'C') totalScore += 4;

    return { score: totalScore, matchType: bestField, matchedHs: [] };
  }

  function evaluateDualUseQuery(db, rawQuery, destCode) {
    var q = String(rawQuery || '').trim();
    var dest = String(destCode || 'ALL').toUpperCase();
    var countryAlert = (db.countryAlerts && db.countryAlerts[dest]) || null;

    if (!q) {
      return {
        query: '',
        dest: dest,
        verdict: 'idle',
        countryAlert: countryAlert,
        codeInfo: null,
        matches: [],
        primaryCardKey: '',
        primaryCard: null,
        suggestBatteryTool: false,
        suggestUldTool: false
      };
    }

    var codeInfo = decodeControlCode(q, db);
    var scored = [];
    var items = db.items || [];
    for (var i = 0; i < items.length; i++) {
      var res = scoreItemMatch(items[i], q);
      if (res) {
        scored.push({
          item: items[i],
          score: res.score,
          matchType: res.matchType,
          matchedHs: res.matchedHs
        });
      }
    }

    scored.sort(function (a, b) {
      if (b.score !== a.score) return b.score - a.score;
      var rank = { red: 3, yellow: 2, amber_pause: 1 };
      return (rank[b.item.riskTier] || 0) - (rank[a.item.riskTier] || 0);
    });

    var topMatches = scored.slice(0, 24);
    var hasRed = false;
    var hasYellow = false;
    var hasPaused = false;
    var primaryCardKey = '';

    for (var k = 0; k < topMatches.length; k++) {
      var it = topMatches[k].item;
      if (it.riskTier === 'red') hasRed = true;
      else if (it.riskTier === 'yellow') hasYellow = true;
      else if (it.riskTier === 'amber_pause') hasPaused = true;
      if (!primaryCardKey && it.cardKey && db.paramCards && db.paramCards[it.cardKey]) {
        primaryCardKey = it.cardKey;
      }
    }
    if (/^(?:8501|850440)/.test(normalizeHs(q)) && db.paramCards && db.paramCards.motor_esc) {
      primaryCardKey = 'motor_esc';
    }

    // Determine initial overall verdict before user ticks interactive parameter card
    var verdict = 'green';
    if (!topMatches.length) {
      verdict = 'green';
    } else if (topMatches[0].item.riskTier === 'red' && !topMatches[0].item.cardKey) {
      verdict = 'red';
    } else if (hasRed && !hasYellow && !primaryCardKey) {
      verdict = 'red';
    } else if (hasYellow || primaryCardKey) {
      // If pure direct-control metal/chemical sits at #1 with score >= 95 and tier === 'red', show red while keeping param card available
      if (topMatches[0].item.riskTier === 'red' && topMatches[0].score >= 65) {
        verdict = 'red';
      } else if (!hasRed && !hasYellow && hasPaused) {
        verdict = 'amber_pause';
      } else {
        verdict = 'yellow';
      }
    } else if (hasPaused) {
      verdict = 'amber_pause';
    }

    // Special check for Precursor Group (二): if destination is NOT US/MX/CA or MM/LA/AF, refine note
    var suggestBatteryTool = /电池|电芯|锂|钠|battery|8507|er14/i.test(q);
    var suggestUldTool = /机器人|机器狗|盾构|掘进|挖掘|机床|挖泥|发动机|8479|8430|8429/i.test(q);

    return {
      query: q,
      dest: dest,
      verdict: verdict,
      countryAlert: countryAlert,
      codeInfo: codeInfo,
      matches: topMatches,
      totalHitCount: scored.length,
      primaryCardKey: primaryCardKey,
      primaryCard: primaryCardKey ? db.paramCards[primaryCardKey] : null,
      suggestBatteryTool: suggestBatteryTool,
      suggestUldTool: suggestUldTool
    };
  }

  function evaluateParamCard(card, checkedIds, confirmedAllClear) {
    if (!card) return null;
    var set = {};
    (checkedIds || []).forEach(function (id) { set[id] = true; });
    var activeHits = [];
    var pauseHits = [];
    (card.checks || []).forEach(function (chk) {
      if (set[chk.id]) {
        if (chk.isPauseWarn) pauseHits.push(chk);
        else activeHits.push(chk);
      }
    });

    if (activeHits.length > 0) {
      var codes = [];
      activeHits.forEach(function (h) {
        if (codes.indexOf(h.hitCode) === -1) codes.push(h.hitCode);
      });
      return {
        state: 'controlled_red',
        hitCodes: codes,
        activeHits: activeHits,
        pauseHits: pauseHits,
        declarationNote: '属于两用物项，两用物项出口管制编码：' + codes.join(' / ')
      };
    }
    if (pauseHits.length > 0) {
      var pCodes = [];
      pauseHits.forEach(function (h) {
        if (pCodes.indexOf(h.hitCode) === -1) pCodes.push(h.hitCode);
      });
      return {
        state: 'paused_amber',
        hitCodes: pCodes,
        activeHits: [],
        pauseHits: pauseHits,
        declarationNote: '当前涉 2026 年第 58 号公告继续暂停实施条目（暂停期至 2027-01-10），跨 1 月 10 日出运航班请紧盯商务部后续公告；报关建议如实备齐参数：' + (card.clearTemplate || '')
      };
    }
    if (confirmedAllClear) {
      return {
        state: 'cleared_green',
        hitCodes: [],
        activeHits: [],
        pauseHits: [],
        declarationNote: card.clearTemplate || '不属于管制物项，具体参数：（请填入厂家实测核心参数指标）'
      };
    }
    return {
      state: 'pending_yellow',
      hitCodes: [],
      activeHits: [],
      pauseHits: [],
      declarationNote: ''
    };
  }

  function searchEntities(db, rawQuery, regionFilter, listFilter) {
    var list = (db && db.entities) || [];
    var q = String(rawQuery || '').trim().toLowerCase();
    var reg = String(regionFilter || 'ALL').toUpperCase();
    var lf = String(listFilter || 'ALL');
    return list.filter(function (ent) {
      if (reg !== 'ALL' && ent.region !== reg) return false;
      if (lf === 'control_active' && !(ent.listType === 'control_list' && ent.status === 'active')) return false;
      if (lf === 'watch_active' && !(ent.listType === 'watch_list' && ent.status === 'active')) return false;
      if (lf === 'adjusted' && ent.status === 'active') return false;
      if (!q) return true;
      var hay = (ent.cn + ' ' + ent.en + ' ' + ent.notice + ' ' + ent.region).toLowerCase();
      var toks = q.split(/\s+/).filter(Boolean);
      for (var i = 0; i < toks.length; i++) {
        if (hay.indexOf(toks[i]) === -1) return false;
      }
      return true;
    });
  }

  // ---------------- Browser UI Hydration ----------------
  function initBrowserUI() {
    if (typeof document === 'undefined' || !window.DUAL_USE_DB) return;
    var DB = window.DUAL_USE_DB;

    var tabBtns = Array.prototype.slice.call(document.querySelectorAll('.du-tab-btn'));
    var panels = {
      check: document.getElementById('du-panel-check'),
      entities: document.getElementById('du-panel-entities'),
      catalog: document.getElementById('du-panel-catalog')
    };

    var searchForm = document.getElementById('du-check-form');
    var searchInput = document.getElementById('du-search-input');
    var destSelect = document.getElementById('du-dest-select');
    var clearBtn = document.getElementById('du-clear-btn');
    var stageEl = document.getElementById('du-result-stage');
    var presetBtns = Array.prototype.slice.call(document.querySelectorAll('[data-du-preset]'));

    var entInput = document.getElementById('du-ent-input');
    var entRegSelect = document.getElementById('du-ent-region');
    var entTypeSelect = document.getElementById('du-ent-type');
    var entClearBtn = document.getElementById('du-ent-clear');
    var entCountEl = document.getElementById('du-ent-count');
    var entGridEl = document.getElementById('du-ent-grid');

    var catInput = document.getElementById('du-cat-input');
    var catScopeSelect = document.getElementById('du-cat-scope');
    var catClearBtn = document.getElementById('du-cat-clear');
    var catCountEl = document.getElementById('du-cat-count');
    var catTbody = document.getElementById('du-cat-tbody');

    if (!searchInput || !stageEl) return;

    var uiState = {
      tab: 'check',
      checkedParamIds: [],
      confirmedAllClear: false,
      customClearNote: '',
      lastCardKey: '',
      suppressHash: false
    };

    function esc(s) {
      return String(s == null ? '' : s)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
    }

    function bindImeSafeEnter(inputEl, onTrigger) {
      if (!inputEl) return;
      var lastCompEnd = null;
      inputEl.addEventListener('compositionend', function (e) {
        lastCompEnd = e.timeStamp;
      });
      inputEl.addEventListener('keydown', function (e) {
        if (e.key === 'Enter') {
          if (e.isComposing || e.keyCode === 229) {
            e.preventDefault();
            return;
          }
          if (lastCompEnd !== null && Math.abs(e.timeStamp - lastCompEnd) < 50) {
            e.preventDefault();
            return;
          }
          e.preventDefault();
          onTrigger();
        }
      });
    }

    function copyWithFallback(text, btnEl, fallbackWrapId) {
      var origLabel = btnEl ? btnEl.textContent : '';
      function showFallback() {
        var wrap = document.getElementById(fallbackWrapId);
        if (!wrap) return;
        wrap.hidden = false;
        var ta = wrap.querySelector('textarea');
        if (ta) {
          ta.value = text;
          ta.focus();
          ta.select();
        }
      }
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text).then(function () {
          if (btnEl) {
            btnEl.textContent = '已复制到剪贴板 ✓';
            setTimeout(function () { btnEl.textContent = origLabel; }, 1800);
          }
        }).catch(function () {
          showFallback();
        });
      } else {
        showFallback();
      }
    }

    function switchTab(tabName) {
      if (!panels[tabName]) tabName = 'check';
      uiState.tab = tabName;
      tabBtns.forEach(function (b) {
        var active = b.getAttribute('data-du-tab') === tabName;
        b.classList.toggle('is-active', active);
        b.setAttribute('aria-selected', active ? 'true' : 'false');
      });
      Object.keys(panels).forEach(function (k) {
        if (panels[k]) panels[k].hidden = (k !== tabName);
      });
      syncHash();
    }

    function buildCustomerScript(evalRes, cardEval) {
      var lines = [];
      var qLabel = evalRes.query || '待核查货物';
      var destName = (evalRes.countryAlert && evalRes.countryAlert.name) || '常规目的国';
      lines.push('【空运出口两用物项与许可证合规初筛意见】');
      lines.push('1. 核查查询词：' + qLabel + '（目的国/地区：' + destName + '，核查基准：2026-12-29 现行清单）');

      if (cardEval && cardEval.state === 'controlled_red') {
        lines.push('2. 初筛结论：【红灯受控 · 必办许可证】货物参数已触发管制编码 ' + cardEval.hitCodes.join(' / ') + '。');
        lines.push('3. 订舱与报关要求：出运前必须向商务部申领《两用物项和技术出口许可证》；报关单备注栏法定必填：“' + cardEval.declarationNote + '”。未取证前请勿盲目交仓锁板位，以免触发海关扣货与亏舱。');
      } else if (cardEval && cardEval.state === 'cleared_green') {
        var noteStr = uiState.customClearNote || cardEval.declarationNote;
        lines.push('2. 初筛结论：【核参未达阈值 · 建议规范备注申报】经对照清单技术指标，未达受控门槛。');
        lines.push('3. 防海关质疑报关备注栏建议填报：“' + noteStr + '”。');
        lines.push('4. 随附留存单证：请贵司提供厂家盖章的《产品技术参数非涉管说明》（附规格书/成分检测单），以备海关依 2026 年第 52 号公告查验核对。');
      } else if ((cardEval && cardEval.state === 'paused_amber') || evalRes.verdict === 'amber_pause') {
        lines.push('2. 初筛结论：【短期暂停期到期预警】命中商务部 2026 年第 58 号公告继续暂停实施条目（当前暂停期至 2027-01-10）。');
        lines.push('3. 操作提示：2027-01-10 前报关暂免按该专项公告申领两用许可证，但距窗口届满仅十余天，跨 1 月 10 日起飞航班请提前确认最新政策动态，并如实备好技术参数资料。');
      } else if (evalRes.verdict === 'red') {
        var topCode = evalRes.matches[0] ? evalRes.matches[0].item.code : '';
        lines.push('2. 初筛结论：【红灯高敏直管】命中现行管制或出口许可目录（对应编码/目录：' + topCode + '）。');
        lines.push('3. 订舱与报关要求：须依法申领《两用物项和技术出口许可证》并在报关单备注栏注明“属于两用物项”及管制编码；无证请勿安排入仓。');
      } else if (evalRes.verdict === 'yellow') {
        var card = evalRes.primaryCard;
        lines.push('2. 初筛结论：【黄灯同码混装 · 需请厂家核对技术参数】该品名/税号涉及两用物项临界区间，请贵司对照以下指标逐项确认是否踩线：');
        if (card && card.checks) {
          card.checks.forEach(function (c, idx) {
            lines.push('   (' + (idx + 1) + ') ' + c.label);
          });
        }
        lines.push('3. 后续动作：若任一指标踩线须申领商务部出口许可证；若全部未达阈值，报关单备注栏须注明“不属于管制物项”并如实填报具体参数指标，防海关质疑卡仓。');
      } else {
        lines.push('2. 初筛结论：【绿灯常规初筛】所查品名/税号暂未直接命中现行《两用物项出口管制清单》、核出口清单及易制毒出口目录。');
        lines.push('3. 合规兜底提醒：请确认申报品名非笼统俗称（不含受控重稀土磁材、特种石墨或监控化学品组分），且境外最终收货人非涉军用户、未列入商务部出口管制管控名单/关注名单。');
      }

      if (evalRes.countryAlert) {
        lines.push('5. 目的国专项红线（' + evalRes.countryAlert.name + '）：' + evalRes.countryAlert.summary);
      }
      lines.push('（注：以上为依据商务部公开清单的空运接单前置初筛，最终定性以商务部官方鉴别与海关审单为准。）');
      return lines.join('\n');
    }

    function renderCheckStage() {
      var q = searchInput.value;
      var dest = destSelect ? destSelect.value : 'ALL';
      var res = evaluateDualUseQuery(DB, q, dest);

      if (res.primaryCardKey !== uiState.lastCardKey) {
        uiState.checkedParamIds = [];
        uiState.confirmedAllClear = false;
        uiState.customClearNote = '';
        uiState.lastCardKey = res.primaryCardKey;
      }

      var cardEval = res.primaryCard
        ? evaluateParamCard(res.primaryCard, uiState.checkedParamIds, uiState.confirmedAllClear)
        : null;

      var htmlParts = [];

      // Country redline banner if specific destination selected
      if (res.countryAlert) {
        var cTone = res.countryAlert.tone === 'red' ? 'is-err' : 'is-warn';
        htmlParts.push(
          '<div class="du-alert-banner ' + cTone + '">' +
            '<div class="du-alert-head"><strong>' + esc(res.countryAlert.badge) + '</strong><span>目的国专项合规锁</span></div>' +
            '<p>' + esc(res.countryAlert.summary) + '</p>' +
          '</div>'
        );
      }

      if (res.verdict === 'idle') {
        htmlParts.push(
          '<div class="du-idle-guide">' +
            '<div class="du-idle-grid">' +
              '<div class="du-idle-step">' +
                '<span class="du-step-badge is-red">红灯直管</span>' +
                '<h3>纯受控金属 / 易制毒 / 军规软硬件</h3>' +
                '<p>无复杂豁免门槛（如金属镓/锗/锑/铟/铋/碲、7类中重稀土纯品、监控及全球易制毒化学品），必须凭商务部《两用物项和技术出口许可证》接单入仓。</p>' +
              '</div>' +
              '<div class="du-idle-step">' +
                '<span class="du-step-badge is-warn">黄灯核参</span>' +
                '<h3>同税号混装工业品（占空运询盘大头）</h3>' +
                '<p>无人机、四足机器狗、钕铁硼磁钢、热像仪、芯片、耐腐泵阀等同一 HS 编码下民用与受控混装，勾选参数卡即可一键生成<strong>发客户核参单</strong>与<strong>报关单备注栏防质疑话术</strong>。</p>' +
              '</div>' +
              '<div class="du-idle-step">' +
                '<span class="du-step-badge is-info">双名单 + 到期窗</span>' +
                '<h3>收货人黑名单与 2027-01-10 暂停窗口</h3>' +
                '<p>上方可切换模块 02 筛查美/日/欧/台 170 家管控与关注实体；同时自动预警将于 <strong>2027-01-10</strong> 与 <strong>2027-01-27</strong> 届满的锂电池、超硬材料及涉美条款暂停窗口。</p>' +
              '</div>' +
            '</div>' +
          '</div>'
        );
        stageEl.innerHTML = htmlParts.join('');
        return;
      }

      // Decode 5-digit ECCN box if user typed an exact 5-digit code structure
      if (res.codeInfo) {
        htmlParts.push(
          '<div class="du-code-decode">' +
            '<span class="du-decode-pill">五位编码拆解：<code>' + esc(res.codeInfo.baseCode) + '</code></span>' +
            '<span><strong>' + esc(res.codeInfo.catDigit) + '</strong> = ' + esc(res.codeInfo.catName) + '</span>' +
            '<span><strong>' + esc(res.codeInfo.typeLetter) + '</strong> = ' + esc(res.codeInfo.typeName) + '</span>' +
            '<span><strong>' + esc(res.codeInfo.reasonDigit) + '</strong> = 管控原因：' + esc(res.codeInfo.reasonName) + '</span>' +
          '</div>'
        );
      }

      // Effective verdict (combining initial verdict + interactive param card choices)
      var effVerdict = res.verdict;
      if (cardEval) {
        if (cardEval.state === 'controlled_red') effVerdict = 'red';
        else if (cardEval.state === 'paused_amber') effVerdict = 'amber_pause';
        else if (cardEval.state === 'cleared_green' && res.verdict !== 'red') effVerdict = 'cleared_green';
      }

      var vMeta = {
        red: {
          cls: 'is-red',
          badge: '红灯 · 命中管制 / 出口许可红线',
          title: cardEval && cardEval.state === 'controlled_red'
            ? ('参数踩线触发管制（编码：' + cardEval.hitCodes.join(' / ') + '），必须申领商务部出口许可证')
            : '命中现行受控物项或法定出口许可证目录，无证严禁入仓锁舱',
          sub: '报关单备注栏法定必填：“属于两用物项”并列明 5 位两用物项出口管制编码；未获商务部签发许可证前请勿安排空运交仓（CCO），避免海关扣货与包板死舱。'
        },
        yellow: {
          cls: 'is-yellow',
          badge: '黄灯 · 同码混装 / 取决于技术参数（共命中 ' + res.totalHitCount + ' 条关联记录）',
          title: '该品名或税号处于两用物项监管敏感区，请先完成下方“技术参数勾选核对”',
          sub: '不可仅凭 HS 编码直接判放行或判禁运！若参数踩线须办许可证；若核实未达阈值，必须在报关单备注栏注明“不属于管制物项”并填报具体参数，防范海关依 2026 年第 52 号公告下发质疑通知卡仓（质疑期 7+15 个工作日内货物不予放行）。'
        },
        amber_pause: {
          cls: 'is-amber',
          badge: '琥珀预警 · 当前处于短期继续暂停实施期（至 2027-01-10 窗口届满）',
          title: '命中 2026 年第 58 号公告继续暂停实施物项，距 2027-01-10 窗口期满仅十余天',
          sub: '当期报关暂免按 2025 年第 55/56/57/58 号专项公告申领许可证，但预订 2027 年 1 月 10 日前后跨期航班务必紧盯商务部是否恢复执行或延期，并核对是否同时触及现行其他有效管制条目。'
        },
        cleared_green: {
          cls: 'is-green',
          badge: '黄转绿 · 已核实参数未达管制阈值（附报关防质疑备注模板）',
          title: '经勾选核对未触发所列技术门槛，请按下方模板规范填报海关报关单备注栏',
          sub: '切勿空白申报！参数接近管制边界的非受控货物，必须在报关单备注栏主动写明“不属于管制物项”及实测参数，并留存厂家盖章参数说明备查。'
        },
        green: {
          cls: 'is-green',
          badge: '绿灯初筛 · 未命中现行两用物项、核出口及易制毒目录',
          title: '当前输入的品名 / 税号未在 489 条现行官方目录中检出直接匹配项',
          sub: '接单前仍请完成 3 项防漏兜底：1. 若客户使用笼统品名（如“五金配件/磁铁/电机模块/化工助剂”），请换搜具体材质或 8/10 位 HS 编码复查；2. 切换至“模块 02”核查国外收货人是否上榜；3. 严禁用于境外军事用途或大规模杀伤性武器用途。'
        }
      }[effVerdict];

      htmlParts.push(
        '<div class="du-verdict-card ' + vMeta.cls + '">' +
          '<div class="du-verdict-top">' +
            '<span class="du-verdict-pill">' + esc(vMeta.badge) + '</span>' +
            '<div class="du-verdict-links">' +
              (res.suggestBatteryTool ? '<a class="du-jump-pill" href="battery-check.html">联动：带电空运 PAX/CAO 合规自检 →</a>' : '') +
              (res.suggestUldTool ? '<a class="du-jump-pill" href="uld.html">联动：大件 ULD 与客货机舱门核载 →</a>' : '') +
            '</div>' +
          '</div>' +
          '<h2>' + esc(vMeta.title) + '</h2>' +
          '<p>' + esc(vMeta.sub) + '</p>' +
        '</div>'
      );

      // Interactive Parameter Check-Card (if matched)
      if (res.primaryCard) {
        var card = res.primaryCard;
        var checksHtml = (card.checks || []).map(function (chk) {
          var isChecked = uiState.checkedParamIds.indexOf(chk.id) !== -1;
          return (
            '<label class="du-chk-row' + (isChecked ? (chk.isPauseWarn ? ' is-pause-hit' : ' is-hit') : '') + '">' +
              '<input type="checkbox" data-du-chk="' + esc(chk.id) + '"' + (isChecked ? ' checked' : '') + '>' +
              '<span class="du-chk-body">' +
                '<span class="du-chk-txt">' + esc(chk.label) + '</span>' +
                '<code class="du-chk-code">' + esc(chk.hitCode) + '</code>' +
              '</span>' +
            '</label>'
          );
        }).join('');

        var declText = '';
        if (cardEval && cardEval.state === 'controlled_red') {
          declText = cardEval.declarationNote;
        } else if (cardEval && cardEval.state === 'cleared_green') {
          declText = uiState.customClearNote || cardEval.declarationNote;
        } else if (cardEval && cardEval.state === 'paused_amber') {
          declText = cardEval.declarationNote;
        }

        htmlParts.push(
          '<div class="du-param-card">' +
            '<div class="du-param-head">' +
              '<div>' +
                '<span class="du-param-eyebrow">空运一线接单核参卡 · ' + esc(card.codeHint) + '</span>' +
                '<h3>' + esc(card.title) + '</h3>' +
              '</div>' +
              '<button type="button" class="du-btn-subtle" id="du-mark-all-clear-btn">' +
                (uiState.confirmedAllClear && !uiState.checkedParamIds.length ? '已确认全部未踩线 ✓' : '经厂家核实：以上均未踩线') +
              '</button>' +
            '</div>' +
            '<p class="du-param-tip">' + esc(card.tip) + '</p>' +
            '<div class="du-chk-list">' + checksHtml + '</div>' +
            (declText ? (
              '<div class="du-decl-box">' +
                '<label for="du-decl-input">海关报关单【备注栏】规范填报模板（可直接修改横线处实测参数后复制）：</label>' +
                '<textarea id="du-decl-input" rows="2">' + esc(declText) + '</textarea>' +
              '</div>'
            ) : '') +
          '</div>'
        );
      }

      // Action bar: Copy customer assessment script + Copy shareable URL
      htmlParts.push(
        '<div class="du-action-bar">' +
          '<button type="button" class="primary-btn is-sm" id="du-copy-script-btn">复制【发客户核参确认与报关备注话术】</button>' +
          '<button type="button" class="secondary-btn is-sm" id="du-copy-link-btn">复制当前核查直达链接</button>' +
        '</div>' +
        '<div id="du-copy-fallback" class="du-copy-fallback" hidden>' +
          '<label for="du-copy-fallback-ta">当前浏览器限制自动写入剪贴板，请长按或按 Ctrl/Cmd+C 复制以下内容：</label>' +
          '<textarea id="du-copy-fallback-ta" rows="6" readonly></textarea>' +
        '</div>'
      );

      // Matched catalog records list
      if (res.matches.length > 0) {
        var cardsHtml = res.matches.map(function (m) {
          var it = m.item;
          var tierBadge = it.riskTier === 'red'
            ? '<span class="du-tier-tag is-red">红灯直管</span>'
            : (it.riskTier === 'amber_pause'
              ? '<span class="du-tier-tag is-amber">暂停至 2027-01-10</span>'
              : '<span class="du-tier-tag is-yellow">黄灯核参</span>');
          var newTag = it.status === 'new_today'
            ? '<span class="du-new-tag is-today">2026-12-29 今日生效</span>'
            : (it.status === 'new_202611' ? '<span class="du-new-tag">2026-11 新规</span>' : '');
          var matchNote = '';
          if (m.matchType === 'hs_exact') matchNote = '<span class="du-match-pill">10位参考税号精准命中</span>';
          else if (m.matchType === 'hs_prefix') matchNote = '<span class="du-match-pill">税号前缀命中</span>';
          else if (m.matchType === 'hs_heading8') matchNote = '<span class="du-match-pill">同8位税目关联命中</span>';

          var hsHtml = (it.hsCodes && it.hsCodes.length)
            ? it.hsCodes.slice(0, 10).map(function (h) {
                var isHit = m.matchedHs && m.matchedHs.indexOf(h) !== -1;
                return '<code class="du-hs-chip' + (isHit ? ' is-hit' : '') + '">' + esc(h) + '</code>';
              }).join(' ') + (it.hsCodes.length > 10 ? '<span class="du-more-hs">等 ' + it.hsCodes.length + ' 个参考税号</span>' : '')
            : '<span class="du-no-hs">目录未单列固定参考税号（按物项实质与技术指标判定）</span>';

          return (
            '<article class="du-hit-card">' +
              '<div class="du-hit-head">' +
                '<div class="du-hit-codes">' +
                  '<code class="du-eccn-badge">' + esc(it.code) + '</code>' +
                  tierBadge +
                  newTag +
                  matchNote +
                '</div>' +
                '<span class="du-hit-src">' + esc(it.sourceNotice) + '</span>' +
              '</div>' +
              '<h3 class="du-hit-title">' + esc(it.title) + '</h3>' +
              '<div class="du-hit-hs-row"><span class="du-hit-lbl">参考海关商品编号：</span>' + hsHtml + '</div>' +
              (it.refNames && it.refNames.length ? '<div class="du-hit-ref">官方参考品名：' + esc(it.refNames.join(' · ')) + (it.unit ? '（计量单位：' + esc(it.unit) + '）' : '') + '</div>' : '') +
              '<details class="du-hit-details">' +
                '<summary>展开商务部官方完整技术参数与管制条文</summary>' +
                '<pre class="du-full-text">' + esc(it.fullText) + '</pre>' +
              '</details>' +
            '</article>'
          );
        }).join('');

        htmlParts.push(
          '<div class="du-hits-wrap">' +
            '<div class="du-hits-bar">' +
              '<strong>命中官方清单与许可证目录条目（显示前 ' + res.matches.length + ' / 共 ' + res.totalHitCount + ' 条）</strong>' +
              '<span>注：清单所附海关商品编号仅供通关申报参考，最终以技术指标定性为准</span>' +
            '</div>' +
            '<div class="du-hits-list">' + cardsHtml + '</div>' +
          '</div>'
        );
      }

      stageEl.innerHTML = htmlParts.join('');

      // Wire interactive events inside stageEl
      Array.prototype.slice.call(stageEl.querySelectorAll('[data-du-chk]')).forEach(function (cb) {
        cb.addEventListener('change', function () {
          var id = cb.getAttribute('data-du-chk');
          var idx = uiState.checkedParamIds.indexOf(id);
          if (cb.checked && idx === -1) uiState.checkedParamIds.push(id);
          if (!cb.checked && idx !== -1) uiState.checkedParamIds.splice(idx, 1);
          if (uiState.checkedParamIds.length > 0) uiState.confirmedAllClear = false;
          uiState.customClearNote = '';
          renderCheckStage();
        });
      });

      var allClearBtn = document.getElementById('du-mark-all-clear-btn');
      if (allClearBtn) {
        allClearBtn.addEventListener('click', function () {
          uiState.checkedParamIds = [];
          uiState.confirmedAllClear = !uiState.confirmedAllClear;
          uiState.customClearNote = '';
          renderCheckStage();
        });
      }

      var declInput = document.getElementById('du-decl-input');
      if (declInput) {
        declInput.addEventListener('input', function () {
          uiState.customClearNote = declInput.value;
        });
      }

      var copyScriptBtn = document.getElementById('du-copy-script-btn');
      if (copyScriptBtn) {
        copyScriptBtn.addEventListener('click', function () {
          var latestEval = res.primaryCard
            ? evaluateParamCard(res.primaryCard, uiState.checkedParamIds, uiState.confirmedAllClear)
            : null;
          var txt = buildCustomerScript(res, latestEval);
          copyWithFallback(txt, copyScriptBtn, 'du-copy-fallback');
        });
      }

      var copyLinkBtn = document.getElementById('du-copy-link-btn');
      if (copyLinkBtn) {
        copyLinkBtn.addEventListener('click', function () {
          var params = ['tab=check'];
          if (res.query) params.push('q=' + encodeURIComponent(res.query));
          if (res.dest && res.dest !== 'ALL') params.push('dest=' + encodeURIComponent(res.dest));
          var shareUrl = 'https://fengruizhi.cc/dual-use.html#' + params.join('&');
          copyWithFallback(shareUrl, copyLinkBtn, 'du-copy-fallback');
        });
      }
    }

    function renderEntitiesPanel() {
      if (!entGridEl) return;
      var q = entInput ? entInput.value : '';
      var reg = entRegSelect ? entRegSelect.value : 'ALL';
      var lf = entTypeSelect ? entTypeSelect.value : 'ALL';
      var list = searchEntities(DB, q, reg, lf);
      if (entCountEl) entCountEl.textContent = '共匹配 ' + list.length + ' 家境外实体';

      if (!list.length) {
        entGridEl.innerHTML = '<div class="du-empty-box">当前筛选条件下未匹配到已列单境外实体。接单前仍请核实收货人是否属于美国/日本军方机构或涉军防务承包商下属控股 50% 及以上子公司。</div>';
        return;
      }

      entGridEl.innerHTML = list.map(function (e) {
        var badge = '';
        var cls = '';
        if (e.status === 'removed') {
          badge = '2026-12-14 已移出管控名单';
          cls = 'is-removed';
        } else if (e.status === 'paused_20270109') {
          badge = '管控暂停中（至 2027-01-09 须单项申请）';
          cls = 'is-paused';
        } else if (e.listType === 'control_list') {
          badge = '出口管制管控名单（禁止出口）';
          cls = 'is-control';
        } else {
          badge = '出口管制关注名单（禁通用许可·从严审查）';
          cls = 'is-watch';
        }
        var regMap = { US: '美国 US', JP: '日本 JP', EU: '欧盟 EU', TW: '中国台湾地区' };
        return (
          '<article class="du-ent-card ' + cls + '">' +
            '<div class="du-ent-top">' +
              '<span class="du-ent-region">' + esc(regMap[e.region] || e.region) + '</span>' +
              '<span class="du-ent-badge">' + esc(badge) + '</span>' +
            '</div>' +
            '<h3>' + esc(e.cn) + '</h3>' +
            (e.en ? '<p class="du-ent-en">' + esc(e.en) + '</p>' : '') +
            '<p class="du-ent-note">' + esc(e.note) + '</p>' +
            '<div class="du-ent-foot">' +
              '<span>依据：' + esc(e.notice) + '</span>' +
              '<span>发布：' + esc(e.date) + '</span>' +
            '</div>' +
          '</article>'
        );
      }).join('');
    }

    function renderCatalogPanel() {
      if (!catTbody) return;
      var q = catInput ? String(catInput.value || '').trim().toLowerCase() : '';
      var sc = catScopeSelect ? catScopeSelect.value : 'ALL';
      var qHs = normalizeHs(q);
      var rows = (DB.items || []).filter(function (it) {
        if (sc !== 'ALL') {
          if (sc.length === 1 && it.catDigit !== sc) return false;
          if (sc.length > 1 && it.scope !== sc) return false;
        }
        if (!q) return true;
        var hay = (it.code + ' ' + it.title + ' ' + (it.refNames || []).join(' ') + ' ' + it.aliases + ' ' + (it.hsCodes || []).join(' ')).toLowerCase();
        if (hay.indexOf(q) !== -1) return true;
        if (/^\d{4,10}$/.test(qHs)) {
          for (var i = 0; i < (it.hsCodes || []).length; i++) {
            if (normalizeHs(it.hsCodes[i]).indexOf(qHs) === 0) return true;
          }
        }
        return false;
      });

      if (catCountEl) catCountEl.textContent = '当前显示 ' + rows.length + ' / ' + DB.items.length + ' 条官方记录';
      if (!rows.length) {
        catTbody.innerHTML = '<tr><td colspan="5" style="text-align:center;padding:24px;color:var(--muted);">未找到匹配的编码或目录条目，请尝试清空类别筛选。</td></tr>';
        return;
      }

      catTbody.innerHTML = rows.map(function (it) {
        var tierSpan = it.riskTier === 'red'
          ? '<span class="du-tbl-tier is-red">红灯直管</span>'
          : (it.riskTier === 'amber_pause'
            ? '<span class="du-tbl-tier is-amber">暂停至27-01-10</span>'
            : '<span class="du-tbl-tier is-yellow">黄灯核参</span>');
        var catShort = (DB.catNames && DB.catNames[it.catDigit]) || it.scope;
        var hsTxt = (it.hsCodes && it.hsCodes.length)
          ? it.hsCodes.slice(0, 3).map(function (h) { return '<code>' + esc(h) + '</code>'; }).join(' ') + (it.hsCodes.length > 3 ? ' <small>+' + (it.hsCodes.length - 3) + '</small>' : '')
          : '<span style="color:var(--muted);font-size:0.78rem;">按技术指标定性</span>';
        return (
          '<tr>' +
            '<th><button type="button" class="du-tbl-jump" data-du-jump="' + esc(it.code) + '"><code>' + esc(it.code) + '</code></button></th>' +
            '<td>' + tierSpan + '</td>' +
            '<td><strong>' + esc(it.title) + '</strong>' + (it.status === 'new_today' ? ' <span class="du-mini-new">12/29生效</span>' : '') + '</td>' +
            '<td>' + hsTxt + '</td>' +
            '<td><span class="du-tbl-cat">' + esc(catShort) + '</span></td>' +
          '</tr>'
        );
      }).join('');

      Array.prototype.slice.call(catTbody.querySelectorAll('[data-du-jump]')).forEach(function (btn) {
        btn.addEventListener('click', function () {
          var c = btn.getAttribute('data-du-jump') || '';
          searchInput.value = c.replace(/\(暂停\)$/, '').replace(/^.*#/, '');
          if (c.indexOf('核清单#') === 0 || c.indexOf('易制毒') === 0 || c.indexOf('(暂停)') !== -1) {
            var targetItem = (DB.items || []).filter(function (x) { return x.code === c; })[0];
            if (targetItem) searchInput.value = targetItem.hsCodes[0] || targetItem.title.slice(0, 12);
          }
          switchTab('check');
          renderCheckStage();
          window.scrollTo({ top: 0, behavior: 'smooth' });
        });
      });
    }

    function syncHash() {
      if (uiState.suppressHash) return;
      var parts = [];
      if (uiState.tab !== 'check') parts.push('tab=' + encodeURIComponent(uiState.tab));
      if (uiState.tab === 'check') {
        var q = searchInput.value.trim();
        var d = destSelect ? destSelect.value : 'ALL';
        if (q) parts.push('q=' + encodeURIComponent(q));
        if (d && d !== 'ALL') parts.push('dest=' + encodeURIComponent(d));
      } else if (uiState.tab === 'entities') {
        var eq = entInput ? entInput.value.trim() : '';
        var er = entRegSelect ? entRegSelect.value : 'ALL';
        if (eq) parts.push('eq=' + encodeURIComponent(eq));
        if (er && er !== 'ALL') parts.push('ereg=' + encodeURIComponent(er));
      } else if (uiState.tab === 'catalog') {
        var cq = catInput ? catInput.value.trim() : '';
        var cs = catScopeSelect ? catScopeSelect.value : 'ALL';
        if (cq) parts.push('cq=' + encodeURIComponent(cq));
        if (cs && cs !== 'ALL') parts.push('cat=' + encodeURIComponent(cs));
      }
      var nextHash = parts.length ? ('#' + parts.join('&')) : '';
      if (window.location.hash !== nextHash) {
        try {
          history.replaceState(null, '', window.location.pathname + window.location.search + nextHash);
        } catch (e) {}
      }
    }

    function applyHash() {
      uiState.suppressHash = true;
      var raw = String(window.location.hash || '').replace(/^#/, '');
      var map = {};
      raw.split('&').forEach(function (kv) {
        var idx = kv.indexOf('=');
        if (idx > 0) {
          map[decodeURIComponent(kv.slice(0, idx))] = decodeURIComponent(kv.slice(idx + 1));
        }
      });
      if (map.q !== undefined) searchInput.value = map.q;
      if (map.dest && destSelect) destSelect.value = map.dest;
      if (map.eq !== undefined && entInput) entInput.value = map.eq;
      if (map.ereg && entRegSelect) entRegSelect.value = map.ereg;
      if (map.cq !== undefined && catInput) catInput.value = map.cq;
      if (map.cat && catScopeSelect) catScopeSelect.value = map.cat;
      var targetTab = map.tab || (map.eq || map.ereg ? 'entities' : (map.cq || map.cat ? 'catalog' : 'check'));
      switchTab(targetTab);
      renderCheckStage();
      renderEntitiesPanel();
      renderCatalogPanel();
      uiState.suppressHash = false;
    }

    // Bind events
    tabBtns.forEach(function (btn) {
      btn.addEventListener('click', function () {
        switchTab(btn.getAttribute('data-du-tab'));
      });
    });

    if (searchForm) {
      searchForm.addEventListener('submit', function (e) {
        e.preventDefault();
        renderCheckStage();
        syncHash();
      });
    }
    bindImeSafeEnter(searchInput, function () {
      renderCheckStage();
      syncHash();
    });
    searchInput.addEventListener('input', function () {
      renderCheckStage();
      syncHash();
    });
    if (destSelect) {
      destSelect.addEventListener('change', function () {
        renderCheckStage();
        syncHash();
      });
    }
    if (clearBtn) {
      clearBtn.addEventListener('click', function () {
        searchInput.value = '';
        if (destSelect) destSelect.value = 'ALL';
        uiState.checkedParamIds = [];
        uiState.confirmedAllClear = false;
        uiState.customClearNote = '';
        renderCheckStage();
        syncHash();
        searchInput.focus();
      });
    }
    presetBtns.forEach(function (btn) {
      btn.addEventListener('click', function () {
        searchInput.value = btn.getAttribute('data-du-preset') || '';
        var pDest = btn.getAttribute('data-du-dest');
        if (destSelect) destSelect.value = pDest || 'ALL';
        uiState.checkedParamIds = [];
        uiState.confirmedAllClear = false;
        uiState.customClearNote = '';
        switchTab('check');
        renderCheckStage();
        syncHash();
      });
    });

    if (entInput) {
      entInput.addEventListener('input', function () { renderEntitiesPanel(); syncHash(); });
      bindImeSafeEnter(entInput, function () { renderEntitiesPanel(); syncHash(); });
    }
    if (entRegSelect) entRegSelect.addEventListener('change', function () { renderEntitiesPanel(); syncHash(); });
    if (entTypeSelect) entTypeSelect.addEventListener('change', function () { renderEntitiesPanel(); });
    if (entClearBtn) {
      entClearBtn.addEventListener('click', function () {
        if (entInput) entInput.value = '';
        if (entRegSelect) entRegSelect.value = 'ALL';
        if (entTypeSelect) entTypeSelect.value = 'ALL';
        renderEntitiesPanel();
        syncHash();
      });
    }

    if (catInput) {
      catInput.addEventListener('input', function () { renderCatalogPanel(); syncHash(); });
      bindImeSafeEnter(catInput, function () { renderCatalogPanel(); syncHash(); });
    }
    if (catScopeSelect) catScopeSelect.addEventListener('change', function () { renderCatalogPanel(); syncHash(); });
    if (catClearBtn) {
      catClearBtn.addEventListener('click', function () {
        if (catInput) catInput.value = '';
        if (catScopeSelect) catScopeSelect.value = 'ALL';
        renderCatalogPanel();
        syncHash();
      });
    }

    window.addEventListener('hashchange', applyHash);
    applyHash();
  }

  if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', initBrowserUI);
    } else {
      initBrowserUI();
    }
  }

  return {
    normalizeHs: normalizeHs,
    decodeControlCode: decodeControlCode,
    scoreItemMatch: scoreItemMatch,
    evaluateDualUseQuery: evaluateDualUseQuery,
    evaluateParamCard: evaluateParamCard,
    searchEntities: searchEntities
  };
});
