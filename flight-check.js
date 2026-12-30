(function () {
  'use strict';

  var PASS_STORAGE_KEY = 'frz_flight_check_passcode_v1';

  var ICAO_TO_IATA = {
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

  var els = {
    modeBadge: document.getElementById('fc-mode-badge'),
    modeDesc: document.getElementById('fc-mode-desc'),
    passInput: document.getElementById('fc-pass-input'),
    passSave: document.getElementById('fc-pass-save'),
    passClear: document.getElementById('fc-pass-clear'),
    forceWrap: document.getElementById('fc-force-wrap'),
    forceRefresh: document.getElementById('fc-force-refresh'),
    form: document.getElementById('fc-form'),
    flightsInput: document.getElementById('fc-flights-input'),
    tokenCount: document.getElementById('fc-token-count'),
    parsedPreview: document.getElementById('fc-parsed-preview'),
    dateInput: document.getElementById('fc-date-input'),
    prevdayFallback: document.getElementById('fc-prevday-fallback'),
    honey: document.getElementById('fc-honey'),
    submitBtn: document.getElementById('fc-submit-btn'),
    clearBtn: document.getElementById('fc-clear-btn'),
    loadDemoBtn: document.getElementById('fc-load-demo'),
    alertBox: document.getElementById('fc-alert-box'),
    resultsWrap: document.getElementById('fc-results-wrap'),
    resultsTitle: document.getElementById('fc-results-title'),
    tbody: document.getElementById('fc-tbody'),
    kpiTotal: document.getElementById('kpi-total'),
    kpiDeparted: document.getElementById('kpi-departed'),
    kpiArrived: document.getElementById('kpi-arrived'),
    kpiAbnormal: document.getElementById('kpi-abnormal'),
    kpiMissing: document.getElementById('kpi-missing'),
    kpiError: document.getElementById('kpi-error'),
    retryErrors: document.getElementById('fc-retry-errors'),
    copySummary: document.getElementById('fc-copy-summary'),
    manualCopy: document.getElementById('fc-manual-copy'),
    manualTa: document.getElementById('fc-manual-ta'),
    closeCopy: document.getElementById('fc-close-copy')
  };

  var state = {
    passcode: '',
    lastResults: [],
    lastDate: '',
    isDemo: false,
    activeFilter: 'all'
  };

  function getBeijingDateString(offsetDays) {
    var bj = new Date(Date.now() + 8 * 3600 * 1000 + (offsetDays || 0) * 86400 * 1000);
    var y = bj.getUTCFullYear();
    var m = String(bj.getUTCMonth() + 1).padStart(2, '0');
    var d = String(bj.getUTCDate()).padStart(2, '0');
    return y + '-' + m + '-' + d;
  }

  function resolveApiEndpoint() {
    if (window.location.protocol === 'file:') {
      return 'http://127.0.0.1:8788/api/flight-check';
    }
    return '/api/flight-check';
  }

  function normalizeOneToken(raw) {
    if (!raw) return null;
    var clean = String(raw).toUpperCase().trim();
    clean = clean
      .replace(/\([^)]*\)/g, '')
      .replace(/\[[^\]]*\]/g, '')
      .replace(/（[^）]*）/g, '')
      .replace(/[\s\-_]+/g, '');
    if (!clean) return null;
    var m3 = clean.match(/^([A-Z]{3})(\d{1,4})([A-Z])?$/);
    if (m3 && ICAO_TO_IATA[m3[1]]) {
      var converted = ICAO_TO_IATA[m3[1]] + m3[2] + (m3[3] || '');
      if (/^([A-Z]{2}|[A-Z]\d|\d[A-Z])0*[1-9]\d{0,3}[A-Z]?$/.test(converted)) {
        return { raw: raw.trim(), fnum: converted, convertedFrom: clean };
      }
      return null;
    }
    var validIata = /^(?:[A-Z]{2}|[A-Z]\d|\d[A-Z])0*[1-9]\d{0,3}[A-Z]?$/;
    var validIcao = /^[A-Z]{3}0*[1-9]\d{0,3}[A-Z]?$/;
    if (!validIata.test(clean) && !validIcao.test(clean)) {
      return null;
    }
    var digitTail = clean.replace(/^(?:[A-Z]{3}|[A-Z]{2}|[A-Z]\d|\d[A-Z])/, '').replace(/[A-Z]$/, '');
    if (digitTail.length < 1 || digitTail.length > 4) {
      return null;
    }
    return { raw: raw.trim(), fnum: clean, convertedFrom: '' };
  }

  function parseInputTokens(text) {
    // 1. 先剔除成对的班期/备注括号，避免括号内的逗号/顿号/空格（如 CZ2543(D1,D3,D5)、CK221（周一、三、五））拆断航班号
    var pre = String(text || '')
      .replace(/\([^)]*\)/g, ' ')
      .replace(/\[[^\]]*\]/g, ' ')
      .replace(/（[^）]*）/g, ' ')
      .replace(/【[^】]*】/g, ' ');

    // 2. 先按强分隔符（换行/逗号/顿号/分号/斜杠/竖线）切段，段内合并「航司码 + 空格/连字符 + 1~4位数字」
    var segments = pre.split(/[\n\r,，、;；/|]+/);
    var chunks = [];
    segments.forEach(function (seg) {
      var s = seg.toUpperCase().trim();
      if (!s) return;
      // 循环合并同一行里多个带空格航班号（如 "CZ 2543 CK 221 LH 8401"）
      var prev = '';
      while (s !== prev) {
        prev = s;
        s = s.replace(/(^|[\s\t])([A-Z]{2,3}|[A-Z]\d|\d[A-Z])[\s\-_]+(0*[1-9]\d{0,3}[A-Z]?)(?=$|[\s\t])/g, '$1$2$3');
      }
      s.split(/[\s\t+]+/).forEach(function (tok) {
        var t = tok.trim();
        if (t) chunks.push(t);
      });
    });

    var seen = {};
    var valid = [];
    var invalid = [];
    chunks.forEach(function (c) {
      var res = normalizeOneToken(c);
      if (!res) {
        invalid.push(c);
        return;
      }
      if (!seen[res.fnum]) {
        seen[res.fnum] = true;
        valid.push(res);
      }
    });
    return { valid: valid, invalid: invalid };
  }

  function updatePasscodeUI() {
    var unlocked = Boolean(state.passcode);
    if (unlocked) {
      els.modeBadge.textContent = '批量模式已解锁 · 单次可核 30 班';
      els.modeBadge.classList.add('is-unlocked');
      els.modeDesc.textContent = '口令已保存在当前浏览器，支持跨夜回溯与跳过缓存强制刷新。';
      els.passInput.hidden = true;
      els.passSave.hidden = true;
      els.passClear.hidden = false;
      els.forceWrap.hidden = false;
    } else {
      els.modeBadge.textContent = '公开访客模式 · 单次限查 5 班';
      els.modeBadge.classList.remove('is-unlocked');
      els.modeDesc.textContent = '输入批量口令可解锁单次 30 班批量核查；相同航班共享服务端缓存防重复扣费。';
      els.passInput.hidden = false;
      els.passSave.hidden = false;
      els.passClear.hidden = true;
      els.forceWrap.hidden = true;
      if (els.forceRefresh) els.forceRefresh.checked = false;
    }
    renderParsedPreview();
  }

  function renderParsedPreview() {
    var parsed = parseInputTokens(els.flightsInput.value);
    var limit = state.passcode ? 30 : 5;
    els.tokenCount.textContent = '已识别 ' + parsed.valid.length + ' / 上限 ' + limit + ' 班';
    els.tokenCount.style.color = parsed.valid.length > limit ? 'var(--status-err)' : 'var(--accent)';

    els.parsedPreview.textContent = '';
    if (parsed.valid.length === 0 && parsed.invalid.length === 0) {
      els.parsedPreview.textContent = '粘贴航班号后自动清洗括号班期与空格，自动去重。';
      return;
    }

    parsed.valid.slice(0, 18).forEach(function (t) {
      var pill = document.createElement('span');
      pill.className = 'fc-parsed-pill';
      pill.textContent = t.fnum;
      if (t.convertedFrom) {
        var sub = document.createElement('small');
        sub.textContent = '←' + t.convertedFrom;
        pill.appendChild(sub);
      }
      els.parsedPreview.appendChild(pill);
    });
    if (parsed.valid.length > 18) {
      var more = document.createElement('span');
      more.textContent = '等共 ' + parsed.valid.length + ' 班';
      els.parsedPreview.appendChild(more);
    }
    if (parsed.invalid.length > 0) {
      var bad = document.createElement('span');
      bad.style.color = 'var(--status-warn)';
      bad.textContent = '（已忽略非航班号字符：' + parsed.invalid.slice(0, 3).join('、') + '）';
      els.parsedPreview.appendChild(bad);
    }
  }

  function showAlert(msg, level) {
    if (!msg) {
      els.alertBox.hidden = true;
      els.alertBox.textContent = '';
      return;
    }
    els.alertBox.className = 'fc-alert' + (level ? ' is-' + level : '');
    els.alertBox.textContent = msg;
    els.alertBox.hidden = false;
  }

  function formatShortTime(ts, refDate) {
    if (!ts) return '—';
    var m = String(ts).trim().match(/^(\d{4})-(\d{2})-(\d{2})\s+(\d{2}:\d{2})/);
    if (!m) return String(ts);
    var dStr = m[1] + '-' + m[2] + '-' + m[3];
    if (refDate && dStr !== refDate) {
      return m[2] + '-' + m[3] + ' ' + m[4];
    }
    return m[4];
  }

  function formatDelayText(min) {
    if (min === null || min === undefined || isNaN(min)) return null;
    if (min >= 30) {
      var h = Math.floor(min / 60);
      var r = min % 60;
      return {
        text: '晚点 +' + (h > 0 ? h + 'h ' + r + 'm' : r + 'm'),
        cls: 'is-late'
      };
    }
    if (min >= 15) {
      return { text: '轻微晚点 +' + min + 'm', cls: 'is-minor' };
    }
    if (min <= -10) {
      return { text: '提前 ' + Math.abs(min) + 'm', cls: 'is-ontime' };
    }
    return { text: '准点', cls: 'is-ontime' };
  }

  function doesPrevFlightCrossIntoDate(item) {
    if (!item || !item.isPrevDayFallback) return false;
    if (typeof item.isOvernightTouch === 'boolean') return item.isOvernightTouch;
    var qDate = String(item.queriedDate || state.lastDate || '').trim();
    var legs = item.legs || [];
    return legs.some(function (l) {
      var tsList = [l.ata, l.eta, l.sta, l.atd, l.etd, l.std];
      for (var i = 0; i < tsList.length; i++) {
        var m = String(tsList[i] || '').trim().match(/^(\d{4}-\d{2}-\d{2})/);
        if (m && qDate && m[1] >= qDate) return true;
      }
      var st = String(l.state || '');
      return Boolean(l.isDeparted && !l.isArrived && st !== '到达' && st !== '取消' && st !== '返航');
    });
  }

  function classifyFlightItem(item) {
    if (!item || !item.ok) {
      return 'error';
    }
    // 前一日回溯仅作参考展示（所查基准日当天无出港计划），绝不混入所查基准日的已起飞/已落地统计！
    if (!item.legs || item.legs.length === 0 || item.isPrevDayFallback) {
      return 'missing';
    }
    var hasCancelOrDivert = item.legs.some(function (l) {
      return l.state === '取消' || l.state === '备降' || l.state === '返航';
    });
    var hasMajorDelay = item.legs.some(function (l) {
      return l.state === '延误' || (typeof l.depDelayMin === 'number' && l.depDelayMin >= 30) || (typeof l.arrDelayMin === 'number' && l.arrDelayMin >= 30);
    });
    var allArrived = item.legs.every(function (l) { return l.isArrived; });
    var anyDeparted = item.legs.some(function (l) { return l.isDeparted; });

    return {
      isMissing: false,
      isAbnormal: hasCancelOrDivert || hasMajorDelay,
      isArrived: allArrived,
      isDeparted: anyDeparted
    };
  }

  function matchesActiveFilter(item, filter) {
    if (filter === 'all') return true;
    var cls = classifyFlightItem(item);
    if (filter === 'error') return cls === 'error';
    if (filter === 'missing') return cls === 'missing';
    if (cls === 'error' || cls === 'missing') return false;
    if (filter === 'abnormal') return cls.isAbnormal;
    if (filter === 'arrived') return cls.isArrived;
    if (filter === 'departed') return cls.isDeparted;
    return true;
  }

  function statePillClass(stateText) {
    if (stateText === '到达') return 'st-arrived';
    if (stateText === '起飞') return 'st-departed';
    if (stateText === '取消' || stateText === '备降' || stateText === '返航') return 'st-cancel';
    if (stateText === '延误') return 'st-delay';
    return 'st-plan';
  }

  function renderTimeCell(td, planStr, estStr, actStr, delayMin, refDate, isArr) {
    var main = document.createElement('div');
    main.className = 'fc-time-primary';
    if (actStr) {
      main.classList.add('is-actual');
      main.textContent = (isArr ? 'ATA ' : 'ATD ') + formatShortTime(actStr, refDate);
    } else if (estStr) {
      main.classList.add('is-est');
      main.textContent = (isArr ? 'ETA ' : 'ETD ') + formatShortTime(estStr, refDate);
    } else if (planStr) {
      main.textContent = (isArr ? 'STA ' : 'STD ') + formatShortTime(planStr, refDate);
    } else {
      main.textContent = '—';
    }
    td.appendChild(main);

    if (planStr && (actStr || estStr)) {
      var plan = document.createElement('div');
      plan.className = 'fc-time-plan';
      plan.textContent = (isArr ? '计划 STA ' : '计划 STD ') + formatShortTime(planStr, refDate);
      td.appendChild(plan);
    }

    var dInfo = formatDelayText(delayMin);
    if (dInfo && (actStr || estStr)) {
      var badge = document.createElement('span');
      badge.className = 'fc-delay-tag ' + dInfo.cls;
      badge.textContent = dInfo.text;
      td.appendChild(badge);
    }
  }

  function renderResultsTable() {
    var results = state.lastResults;
    if (!results || results.length === 0) {
      els.resultsWrap.hidden = true;
      if (els.copySummary) els.copySummary.disabled = true;
      if (els.retryErrors) els.retryErrors.hidden = true;
      return;
    }
    els.resultsWrap.hidden = false;
    if (els.copySummary) els.copySummary.disabled = false;

    var cntDeparted = 0;
    var cntArrived = 0;
    var cntAbnormal = 0;
    var cntMissing = 0;
    var cntPrevRef = 0;
    var cntError = 0;

    results.forEach(function (item) {
      var c = classifyFlightItem(item);
      if (c === 'error') {
        cntError++;
      } else if (c === 'missing') {
        cntMissing++;
        if (item && item.isPrevDayFallback && item.legs && item.legs.length > 0) {
          cntPrevRef++;
        }
      } else {
        if (c.isDeparted) cntDeparted++;
        if (c.isArrived) cntArrived++;
        if (c.isAbnormal) cntAbnormal++;
      }
    });

    els.kpiTotal.textContent = String(results.length);
    els.kpiDeparted.textContent = String(cntDeparted);
    els.kpiArrived.textContent = String(cntArrived);
    els.kpiAbnormal.textContent = String(cntAbnormal);
    els.kpiMissing.textContent = String(cntMissing);
    if (els.kpiError) els.kpiError.textContent = String(cntError);
    if (els.retryErrors) {
      els.retryErrors.hidden = cntError === 0;
      els.retryErrors.textContent = '仅重试异常航班（' + cntError + ' 班）';
    }

    var missingNote = cntMissing > 0
      ? (' · ' + cntMissing + ' 班未查到当日计划' + (cntPrevRef > 0 ? '（附 ' + cntPrevRef + ' 班前日参考）' : ''))
      : '';
    var summaryTail = '（共 ' + results.length + ' 班' +
      (cntError > 0 ? ' · ' + cntError + ' 班查询异常' : '') +
      missingNote +
      '）';
    els.resultsTitle.textContent =
      (state.isDemo ? '【演示样板数据 · 零扣费预览】' : '核查基准日期：' + state.lastDate) +
      summaryTail;

    els.tbody.textContent = '';

    var filtered = results.filter(function (item) {
      return matchesActiveFilter(item, state.activeFilter);
    });

    if (filtered.length === 0) {
      var emptyTr = document.createElement('tr');
      var emptyTd = document.createElement('td');
      emptyTd.colSpan = 6;
      emptyTd.style.textAlign = 'center';
      emptyTd.style.color = 'var(--muted)';
      emptyTd.style.padding = '22px';
      emptyTd.textContent = '当前筛选条件下无对应航班，点击上方「全部核查航班」查看完整清单。';
      emptyTr.appendChild(emptyTd);
      els.tbody.appendChild(emptyTr);
      return;
    }

    filtered.forEach(function (item) {
      if (!item.ok || !item.legs || item.legs.length === 0) {
        var tr = document.createElement('tr');
        tr.className = 'is-abnormal-row';

        var tdF = document.createElement('td');
        var fMain = document.createElement('div');
        fMain.className = 'fc-fnum-main';
        fMain.textContent = item.queriedFnum;
        tdF.appendChild(fMain);
        els.tbody.appendChild(tr);
        tr.appendChild(tdF);

        var tdOd = document.createElement('td');
        tdOd.textContent = '—';
        tr.appendChild(tdOd);

        var tdSt = document.createElement('td');
        var pill = document.createElement('span');
        pill.className = item.ok ? 'fc-state-pill st-delay' : 'fc-state-pill st-cancel';
        pill.textContent = item.ok ? '未查到计划' : '接口报错';
        tdSt.appendChild(pill);
        tr.appendChild(tdSt);

        var tdMsg = document.createElement('td');
        tdMsg.colSpan = 3;
        tdMsg.style.color = 'var(--muted)';
        if (item.ok) {
          tdMsg.textContent = '当日（' + item.queriedDate + '）未检索到公开航班动态；若为纯货运包机或非执飞班期，请对照航线库周班期或航司官网。';
        } else {
          var errSpan = document.createElement('span');
          errSpan.textContent = (item.error || '上游接口查询异常') + '（非无航班结论） ';
          var retryBtn = document.createElement('button');
          retryBtn.type = 'button';
          retryBtn.className = 'fc-mini-btn';
          retryBtn.style.marginLeft = '6px';
          retryBtn.textContent = '重试此班';
          retryBtn.addEventListener('click', function () {
            els.flightsInput.value = item.queriedFnum;
            if (item.queriedDate) els.dateInput.value = item.queriedDate;
            renderParsedPreview();
            submitFlightCheck();
          });
          tdMsg.appendChild(errSpan);
          tdMsg.appendChild(retryBtn);
        }
        tr.appendChild(tdMsg);
        return;
      }

      var totalLegs = item.legs.length;
      item.legs.forEach(function (leg, legIdx) {
        var tr = document.createElement('tr');
        if (leg.state === '取消' || leg.state === '备降' || leg.state === '返航') {
          tr.className = 'is-cancel-row';
        } else if (
          leg.state === '延误' ||
          (typeof leg.depDelayMin === 'number' && leg.depDelayMin >= 30) ||
          (typeof leg.arrDelayMin === 'number' && leg.arrDelayMin >= 30)
        ) {
          tr.className = 'is-abnormal-row';
        }

        // 1. 航班号 / 机型
        var td1 = document.createElement('td');
        var fnDiv = document.createElement('div');
        fnDiv.className = 'fc-fnum-main';
        fnDiv.textContent = leg.flightNo || item.resolvedFnum;
        td1.appendChild(fnDiv);

        var metaDiv = document.createElement('div');
        metaDiv.className = 'fc-sub-meta';
        if (leg.aircraft) {
          var acTag = document.createElement('span');
          acTag.className = 'fc-mini-tag';
          acTag.textContent = leg.aircraft;
          metaDiv.appendChild(acTag);
        }
        if (leg.regNo) {
          var regTag = document.createElement('span');
          regTag.className = 'fc-mini-tag';
          regTag.textContent = leg.regNo;
          metaDiv.appendChild(regTag);
        }
        if (item.isPrevDayFallback) {
          var isOvernight = doesPrevFlightCrossIntoDate(item);
          var prevTag = document.createElement('span');
          prevTag.className = 'fc-mini-tag' + (isOvernight ? ' is-prevday' : '');
          prevTag.textContent = isOvernight
            ? ('跨夜参考 ' + item.matchedDate.slice(5) + ' 起飞')
            : ('前日参考 ' + item.matchedDate.slice(5) + '（未跨夜）');
          metaDiv.appendChild(prevTag);
        }
        if (totalLegs > 1) {
          var segTag = document.createElement('span');
          segTag.className = 'fc-mini-tag';
          segTag.textContent = '第 ' + (legIdx + 1) + '/' + totalLegs + ' 段';
          metaDiv.appendChild(segTag);
        }
        td1.appendChild(metaDiv);
        tr.appendChild(td1);

        // 2. 航段（严格只输出三字 IATA 代码，不附中文城市括号）
        var td2 = document.createElement('td');
        var odDiv = document.createElement('div');
        odDiv.className = 'fc-od-code';
        odDiv.textContent = (leg.dep || '---') + ' → ' + (leg.arr || '---');
        td2.appendChild(odDiv);
        tr.appendChild(td2);

        // 3. 状态
        var td3 = document.createElement('td');
        if (item.isPrevDayFallback) {
          var noPlanPill = document.createElement('span');
          noPlanPill.className = 'fc-state-pill st-plan';
          noPlanPill.textContent = '当日无计划';
          td3.appendChild(noPlanPill);
          var prevStateSub = document.createElement('div');
          prevStateSub.style.fontSize = '0.75rem';
          prevStateSub.style.color = 'var(--muted)';
          prevStateSub.style.marginTop = '3px';
          prevStateSub.textContent = item.matchedDate.slice(5) + '：' + (leg.state || '计划');
          td3.appendChild(prevStateSub);
        } else {
          var stPill = document.createElement('span');
          stPill.className = 'fc-state-pill ' + statePillClass(leg.state);
          stPill.textContent = leg.state || '计划';
          td3.appendChild(stPill);
        }
        tr.appendChild(td3);

        // 4. 起飞时刻 (STD / ETD / ATD) — 回溯行统一以所查基准日做日期对照，显式保留前一日 MM-DD
        var refForTime = item.isPrevDayFallback ? (item.queriedDate || state.lastDate) : item.matchedDate;
        var td4 = document.createElement('td');
        renderTimeCell(td4, leg.std, leg.etd, leg.atd, leg.depDelayMin, refForTime, false);
        tr.appendChild(td4);

        // 5. 落地时刻 (STA / ETA / ATA)
        var td5 = document.createElement('td');
        renderTimeCell(td5, leg.sta, leg.eta, leg.ata, leg.arrDelayMin, refForTime, true);
        tr.appendChild(td5);

        // 6. 来源备注
        var td6 = document.createElement('td');
        td6.style.fontSize = '0.75rem';
        td6.style.color = 'var(--muted)';
        td6.textContent = state.isDemo
          ? '本地样板'
          : (item.fromCache ? '服务端缓存' : '实时查询');
        tr.appendChild(td6);

        els.tbody.appendChild(tr);
      });
    });
  }

  function buildPlainBriefingText() {
    var lines = [];
    var errCount = 0;
    var missCount = 0;
    state.lastResults.forEach(function (it) {
      if (!it.ok) errCount++;
      else if (!it.legs || it.legs.length === 0 || it.isPrevDayFallback) missCount++;
    });
    var statNotes = [];
    if (errCount > 0) statNotes.push(errCount + ' 班接口查询异常');
    if (missCount > 0) statNotes.push(missCount + ' 班未查到计划');
    lines.push(
      '【航班起降动态核查简报｜基准日 ' + state.lastDate +
      (state.isDemo ? ' · 样板演示' : '') +
      (statNotes.length ? ('｜' + statNotes.join('、')) : '') +
      '】'
    );
    var idx = 1;
    state.lastResults.forEach(function (item) {
      if (!item.ok) {
        lines.push(idx + '. ' + item.queriedFnum + '：接口查询异常（' + (item.error || '暂未获取到实时结果') + '，非无航班计划结论，待复查）');
        idx++;
        return;
      }
      if (!item.legs || item.legs.length === 0) {
        lines.push(idx + '. ' + item.queriedFnum + '：当日未查到公开航班计划');
        idx++;
        return;
      }
      item.legs.forEach(function (leg) {
        var refForBrief = item.isPrevDayFallback ? (item.queriedDate || state.lastDate) : item.matchedDate;
        var depPart = leg.atd
          ? ('ATD ' + formatShortTime(leg.atd, refForBrief))
          : (leg.etd ? ('ETD ' + formatShortTime(leg.etd, refForBrief)) : ('STD ' + formatShortTime(leg.std, refForBrief)));
        var arrPart = leg.ata
          ? ('ATA ' + formatShortTime(leg.ata, refForBrief))
          : (leg.eta ? ('ETA ' + formatShortTime(leg.eta, refForBrief)) : ('STA ' + formatShortTime(leg.sta, refForBrief)));
        var depDInfo = formatDelayText(leg.depDelayMin);
        var arrDInfo = formatDelayText(leg.arrDelayMin);
        var delayParts = [];
        if (depDInfo && depDInfo.cls !== 'is-ontime') delayParts.push('起飞' + depDInfo.text);
        if (arrDInfo && arrDInfo.cls !== 'is-ontime') delayParts.push('落地' + arrDInfo.text);
        var delayNote = delayParts.length ? ('（' + delayParts.join('，') + '）') : '';
        if (item.isPrevDayFallback) {
          var ovn = doesPrevFlightCrossIntoDate(item);
          lines.push(
            idx + '. ' + (leg.flightNo || item.resolvedFnum) + '：当日（' + (item.queriedDate || state.lastDate) + '）未查到出港计划｜' +
            (ovn ? ('跨夜参考 ' + item.matchedDate.slice(5) + ' 起飞：') : ('前日 ' + item.matchedDate.slice(5) + ' 已结束参考：')) +
            (leg.dep || '---') + '→' + (leg.arr || '---') +
            (leg.aircraft ? ' [' + leg.aircraft + ']' : '') +
            '｜' + (leg.state || '计划') + delayNote + '（' + depPart + ' / ' + arrPart + '）'
          );
        } else {
          lines.push(
            idx + '. ' + (leg.flightNo || item.resolvedFnum) + ' ' +
            (leg.dep || '---') + '→' + (leg.arr || '---') +
            (leg.aircraft ? ' [' + leg.aircraft + ']' : '') +
            '｜状态：' + leg.state + delayNote +
            '｜' + depPart + ' / ' + arrPart
          );
        }
        idx++;
      });
    });
    return lines.join('\n');
  }

  function loadDemoData() {
    var d = els.dateInput.value || getBeijingDateString(0);
    state.isDemo = true;
    state.lastDate = d;
    state.activeFilter = 'all';
    state.lastResults = [
      {
        queriedFnum: 'CK221',
        resolvedFnum: 'CK221',
        queriedDate: d,
        matchedDate: d,
        isPrevDayFallback: false,
        ok: true,
        legs: [
          {
            flightNo: 'CK221',
            aircraft: 'B777F',
            dep: 'PVG',
            arr: 'LAX',
            state: '起飞',
            std: d + ' 03:05:00',
            etd: d + ' 03:20:00',
            atd: d + ' 03:18:00',
            sta: d + ' 23:10:00',
            eta: d + ' 23:15:00',
            ata: '',
            depDelayMin: 13,
            arrDelayMin: 5,
            isDeparted: true,
            isArrived: false
          }
        ]
      },
      {
        queriedFnum: 'CZ2543',
        resolvedFnum: 'CZ2543',
        queriedDate: d,
        matchedDate: d,
        isPrevDayFallback: false,
        ok: true,
        legs: [
          {
            flightNo: 'CZ2543',
            aircraft: 'B777F',
            dep: 'CAN',
            arr: 'ANC',
            state: '到达',
            std: d + ' 02:10:00',
            etd: '',
            atd: d + ' 02:14:00',
            sta: d + ' 18:25:00',
            eta: '',
            ata: d + ' 18:19:00',
            depDelayMin: 4,
            arrDelayMin: -6,
            isDeparted: true,
            isArrived: true
          },
          {
            flightNo: 'CZ2543',
            aircraft: 'B777F',
            dep: 'ANC',
            arr: 'JFK',
            state: '起飞',
            std: d + ' 20:10:00',
            etd: '',
            atd: d + ' 20:22:00',
            sta: d + ' 06:50:00',
            eta: d + ' 06:58:00',
            ata: '',
            depDelayMin: 12,
            arrDelayMin: 8,
            isDeparted: true,
            isArrived: false
          }
        ]
      },
      {
        queriedFnum: 'LH8401',
        resolvedFnum: 'LH8401',
        queriedDate: d,
        matchedDate: d,
        isPrevDayFallback: false,
        ok: true,
        legs: [
          {
            flightNo: 'LH8401',
            aircraft: 'B777F',
            dep: 'PVG',
            arr: 'FRA',
            state: '延误',
            std: d + ' 11:20:00',
            etd: d + ' 13:35:00',
            atd: '',
            sta: d + ' 17:15:00',
            eta: d + ' 19:25:00',
            ata: '',
            depDelayMin: 135,
            arrDelayMin: 130,
            isDeparted: false,
            isArrived: false
          }
        ]
      },
      {
        queriedFnum: 'BA168',
        resolvedFnum: 'BA168',
        queriedDate: d,
        matchedDate: d,
        isPrevDayFallback: false,
        ok: true,
        legs: [
          {
            flightNo: 'BA168',
            aircraft: 'B789',
            dep: 'PVG',
            arr: 'LHR',
            state: '到达',
            std: d + ' 11:00:00',
            etd: '',
            atd: d + ' 11:08:00',
            sta: d + ' 16:55:00',
            eta: '',
            ata: d + ' 16:48:00',
            depDelayMin: 8,
            arrDelayMin: -7,
            isDeparted: true,
            isArrived: true
          }
        ]
      }
    ];
    showAlert('当前展示为本地零扣费演示样板（涵盖直飞、经停 ANC 双航段、预计晚点 +2h15m 与已落地 ATA 四种典型实操状态）。填入真实航班号点「立即核查」即可调飞常准实时接口。', 'info');
    syncFilterCards();
    renderResultsTable();
  }

  function syncFilterCards() {
    var btns = document.querySelectorAll('.fc-kpi-card');
    btns.forEach(function (b) {
      b.classList.toggle('is-active', b.getAttribute('data-filter') === state.activeFilter);
    });
  }

  function syncQueryHash(flightCodes, dateVal, prevChecked) {
    try {
      var cleanPath = window.location.pathname || 'flight-check.html';
      if (!flightCodes || !flightCodes.length) {
        window.history.replaceState(null, '', cleanPath);
        return;
      }
      var hp = new URLSearchParams();
      hp.set('flights', flightCodes.join(','));
      if (dateVal && /^\d{4}-\d{2}-\d{2}$/.test(dateVal)) {
        hp.set('date', dateVal);
      }
      hp.set('prev', prevChecked ? '1' : '0');
      window.history.replaceState(null, '', cleanPath + '#' + hp.toString());
    } catch (_) {}
  }

  function syncDayButtonsForDate(dateStr) {
    document.querySelectorAll('.fc-day-btn').forEach(function (b) {
      var off = Number(b.getAttribute('data-day-offset') || '0');
      b.classList.toggle('is-active', dateStr === getBeijingDateString(off));
    });
  }

  async function submitFlightCheck(e) {
    if (e) e.preventDefault();
    showAlert('');
    els.manualCopy.hidden = true;

    // #07: 发起新请求时立即撤销上一批次结果与复制入口，严防新批次报错（如 429/500）后误复制上一日期/上一批航班简报！
    state.lastResults = [];
    state.lastDate = '';
    state.isDemo = false;
    state.activeFilter = 'all';
    syncFilterCards();
    renderResultsTable();

    var parsed = parseInputTokens(els.flightsInput.value);
    if (parsed.valid.length === 0) {
      showAlert('请先输入至少 1 个有效航班号（包含 2 字航司代码，例如 CZ2543、CK221、BA168）。', 'warn');
      return;
    }

    var maxBatch = state.passcode ? 30 : 5;
    if (parsed.valid.length > maxBatch) {
      showAlert(
        state.passcode
          ? '单次批量核查最多支持 30 个航班，当前已识别 ' + parsed.valid.length + ' 个，请分两批核查。'
          : '公开访客模式单次限查 5 个航班（当前已输入 ' + parsed.valid.length + ' 个）。请在上方输入批量口令解锁单次 30 班批量核查。',
        'warn'
      );
      return;
    }

    var dateVal = els.dateInput.value || getBeijingDateString(0);
    var prevChecked = Boolean(els.prevdayFallback && els.prevdayFallback.checked);
    var flightList = parsed.valid.map(function (t) { return t.fnum; });
    // #26: 将航班清单、查询基准日期与跨夜回溯开关同步写入 URL hash（绝不写入解锁口令），确保刷新与分享后日期一致
    syncQueryHash(flightList, dateVal, prevChecked);

    els.submitBtn.disabled = true;
    var oldBtnText = els.submitBtn.textContent;
    els.submitBtn.textContent = '正在核查实时动态...';

    try {
      var resp = await fetch(resolveApiEndpoint(), {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-FRZ-Client': 'flight-check-web'
        },
        body: JSON.stringify({
          flights: flightList,
          date: dateVal,
          passcode: state.passcode,
          fallbackPrevDay: prevChecked,
          forceRefresh: Boolean(state.passcode && els.forceRefresh && els.forceRefresh.checked),
          _honey: els.honey ? els.honey.value : ''
        })
      });

      var data = await resp.json();
      if (!resp.ok || !data.ok) {
        if (data && data.code === 'BAD_PASSCODE') {
          state.passcode = '';
          try { localStorage.removeItem(PASS_STORAGE_KEY); } catch (_) {}
          updatePasscodeUI();
        }
        showAlert((data && data.error) || ('请求未成功 (HTTP ' + resp.status + ')'), 'warn');
        return;
      }

      state.isDemo = false;
      state.lastDate = dateVal;
      state.lastResults = data.results || [];
      state.activeFilter = 'all';
      syncFilterCards();
      renderResultsTable();
    } catch (err) {
      if (window.location.protocol === 'file:') {
        showAlert(
          '当前为本地离线文件预览模式（file://），本地接口测试服务未开启或尚未填入 API Key。你可点击上方「预览演示样板」查看界面排版，或在本地 .env.local 填入 Key 后通过本地服务 / 部署上线后实时查询。',
          'info'
        );
      } else {
        showAlert('网络连接异常或接口暂不可达，请稍后重试。', 'warn');
      }
    } finally {
      els.submitBtn.disabled = false;
      els.submitBtn.textContent = oldBtnText;
    }
  }

  function hydrateFromUrl() {
    var sp = new URLSearchParams(window.location.search);
    var hp = new URLSearchParams((window.location.hash || '').replace(/^#/, ''));
    var hasHashParams = hp.has('flights') || hp.has('date') || hp.has('prev');
    var src = hasHashParams ? hp : sp;
    var rawQuery = src.get('flights') || '';
    var rawDate = src.get('date') || '';
    var rawPrev = src.get('prev');

    if (rawDate && /^\d{4}-\d{2}-\d{2}$/.test(rawDate)) {
      els.dateInput.value = rawDate;
      syncDayButtonsForDate(rawDate);
    }
    if (rawPrev === '0' || rawPrev === '1') {
      if (els.prevdayFallback) els.prevdayFallback.checked = (rawPrev === '1');
    }
    if (rawQuery) {
      els.flightsInput.value = rawQuery;
      renderParsedPreview();
    }
    // 若入口携带旧式 ?search 参数，统一归并到单一 #hash 参数，防止刷新或复制分享链接还原旧日期/旧清单
    if (window.location.search) {
      var parsedNow = parseInputTokens(els.flightsInput.value);
      syncQueryHash(
        parsedNow.valid.map(function (v) { return v.fnum; }),
        els.dateInput.value,
        els.prevdayFallback ? els.prevdayFallback.checked : true
      );
    }
  }

  function init() {
    els.dateInput.value = getBeijingDateString(0);

    try {
      var saved = localStorage.getItem(PASS_STORAGE_KEY);
      if (saved) state.passcode = saved;
    } catch (_) {}
    updatePasscodeUI();

    els.flightsInput.addEventListener('input', renderParsedPreview);

    els.passSave.addEventListener('click', function () {
      var val = els.passInput.value.trim();
      if (!val) {
        showAlert('请先在口令框内输入批量解锁口令。', 'warn');
        return;
      }
      state.passcode = val;
      els.passInput.value = '';
      try { localStorage.setItem(PASS_STORAGE_KEY, val); } catch (_) {}
      showAlert('');
      updatePasscodeUI();
    });

    els.passInput.addEventListener('keydown', function (e) {
      if (e.key === 'Enter') {
        e.preventDefault();
        els.passSave.click();
      }
    });

    els.passClear.addEventListener('click', function () {
      state.passcode = '';
      try { localStorage.removeItem(PASS_STORAGE_KEY); } catch (_) {}
      updatePasscodeUI();
    });

    document.querySelectorAll('.fc-chip-btn[data-preset]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        els.flightsInput.value = btn.getAttribute('data-preset') || '';
        showAlert('');
        renderParsedPreview();
      });
    });

    document.querySelectorAll('.fc-day-btn').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var offset = Number(btn.getAttribute('data-day-offset') || '0');
        els.dateInput.value = getBeijingDateString(offset);
        document.querySelectorAll('.fc-day-btn').forEach(function (b) {
          b.classList.toggle('is-active', b === btn);
        });
      });
    });

    els.dateInput.addEventListener('change', function () {
      var cur = els.dateInput.value;
      document.querySelectorAll('.fc-day-btn').forEach(function (b) {
        var off = Number(b.getAttribute('data-day-offset') || '0');
        b.classList.toggle('is-active', cur === getBeijingDateString(off));
      });
    });

    els.clearBtn.addEventListener('click', function () {
      els.flightsInput.value = '';
      state.lastResults = [];
      state.lastDate = '';
      state.isDemo = false;
      var todayStr = getBeijingDateString(0);
      els.dateInput.value = todayStr;
      syncDayButtonsForDate(todayStr);
      if (els.prevdayFallback) els.prevdayFallback.checked = true;
      els.resultsWrap.hidden = true;
      els.manualCopy.hidden = true;
      showAlert('');
      renderParsedPreview();
      syncQueryHash([], '', true);
    });

    els.loadDemoBtn.addEventListener('click', loadDemoData);

    if (els.retryErrors) {
      els.retryErrors.addEventListener('click', function () {
        var errFnums = (state.lastResults || []).filter(function (it) { return !it.ok; }).map(function (it) { return it.queriedFnum; });
        if (!errFnums.length) return;
        els.flightsInput.value = errFnums.join(', ');
        if (state.lastDate) els.dateInput.value = state.lastDate;
        renderParsedPreview();
        submitFlightCheck();
      });
    }

    document.querySelectorAll('.fc-kpi-card').forEach(function (card) {
      card.addEventListener('click', function () {
        state.activeFilter = card.getAttribute('data-filter') || 'all';
        syncFilterCards();
        renderResultsTable();
      });
    });

    els.copySummary.addEventListener('click', async function () {
      if (!state.lastResults || state.lastResults.length === 0) return;
      var txt = buildPlainBriefingText();
      try {
        await navigator.clipboard.writeText(txt);
        var orig = els.copySummary.textContent;
        els.copySummary.textContent = '已复制编号简报 ✓';
        setTimeout(function () { els.copySummary.textContent = orig; }, 2000);
      } catch (_) {
        els.manualTa.value = txt;
        els.manualCopy.hidden = false;
        els.manualTa.focus();
        els.manualTa.select();
      }
    });

    els.closeCopy.addEventListener('click', function () {
      els.manualCopy.hidden = true;
    });

    els.form.addEventListener('submit', submitFlightCheck);

    hydrateFromUrl();

    var nav = document.querySelector('.site-nav');
    if (nav && !nav.dataset.navReady) {
      nav.dataset.navReady = '1';
      var syncMask = function () {
        var atEnd = nav.scrollWidth <= nav.clientWidth + 3 || (nav.scrollLeft + nav.clientWidth >= nav.scrollWidth - 4);
        nav.classList.toggle('is-at-end', atEnd);
      };
      nav.addEventListener('scroll', syncMask, { passive: true });
      window.addEventListener('resize', syncMask);
      var active = nav.querySelector('[aria-current="page"]');
      if (active && nav.scrollWidth > nav.clientWidth + 3) {
        nav.scrollLeft = Math.max(0, active.offsetLeft - (nav.clientWidth - active.offsetWidth) / 2);
      }
      syncMask();
    }
  }

  init();
})();
