(function () {
  'use strict';

  var carriersEl = document.getElementById('awb-carriers-json');
  var CARRIERS = [];
  var PREFIX_MAP = {};
  try {
    CARRIERS = JSON.parse(carriersEl ? carriersEl.textContent : '[]');
    CARRIERS.forEach(function (c) {
      PREFIX_MAP[c.prefix] = c;
    });
  } catch (e) {
    CARRIERS = [];
  }

  var REGION_LABELS = {
    cn: '中国及港澳台',
    apac: '亚太',
    eu: '欧洲',
    mea: '中东与非洲',
    am: '美洲'
  };

  var KIND_LABELS = {
    both: '客腹 + 货机',
    freighter: '全货机 / 集成商',
    belly: '客机腹舱为主'
  };

  var els = {
    tabBtns: Array.prototype.slice.call(document.querySelectorAll('.awb-tab-btn')),
    panels: {
      awb: document.getElementById('panel-awb'),
      shc: document.getElementById('panel-shc'),
      glossary: document.getElementById('panel-glossary')
    },
    // Module 1: AWB
    awbForm: document.getElementById('awb-form'),
    awbInput: document.getElementById('awb-input'),
    awbClear: document.getElementById('awb-clear'),
    awbResult: document.getElementById('awb-result-stage'),
    awbFilterBtns: Array.prototype.slice.call(document.querySelectorAll('[data-awb-filter]')),
    awbRows: Array.prototype.slice.call(document.querySelectorAll('#awb-tbody tr.awb-row')),
    awbCount: document.getElementById('awb-count-badge'),
    awbEmpty: document.getElementById('awb-empty'),
    // Module 2: SHC
    shcSearch: document.getElementById('shc-search'),
    shcClear: document.getElementById('shc-clear'),
    shcCatBtns: Array.prototype.slice.call(document.querySelectorAll('[data-shc-cat]')),
    shcCards: Array.prototype.slice.call(document.querySelectorAll('#shc-grid .shc-card')),
    shcCount: document.getElementById('shc-count-badge'),
    shcEmpty: document.getElementById('shc-empty'),
    // Module 3: Glossary
    glossSearch: document.getElementById('gloss-search'),
    glossClear: document.getElementById('gloss-clear'),
    glossCatBtns: Array.prototype.slice.call(document.querySelectorAll('[data-gloss-cat]')),
    glossCards: Array.prototype.slice.call(document.querySelectorAll('#gloss-grid .gloss-card')),
    glossCount: document.getElementById('gloss-count-badge'),
    glossEmpty: document.getElementById('gloss-empty')
  };

  var state = {
    activeTab: 'awb',
    awbFilter: 'all',
    shcCat: 'all',
    glossCat: 'all',
    suppressHash: false
  };

  function esc(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function showAwbManualCopyBox(text, anchorBtn) {
    var box = document.getElementById('awb-manual-copy-box');
    if (!box) {
      box = document.createElement('div');
      box.id = 'awb-manual-copy-box';
      box.setAttribute('role', 'status');
      box.style.cssText = 'margin:10px 0;padding:10px 12px;border-radius:9px;border:1px solid #F59E0B;background:#FFFBEB;color:#92400E;font-size:0.8125rem;display:flex;flex-wrap:wrap;align-items:center;gap:8px;';
      box.innerHTML =
        '<strong style="flex:1 1 220px;">当前环境限制自动复制，已选中文本，请按 ⌘C / Ctrl+C 手动复制：</strong>' +
        '<input id="awb-manual-copy-input" type="text" readonly aria-label="手动复制内容" style="flex:2 1 200px;padding:6px 10px;border-radius:6px;border:1px solid #D97706;background:#FFFFFF;color:#111827;font-family:monospace;font-size:0.85rem;">' +
        '<button id="awb-manual-copy-close" type="button" class="awb-chip" style="padding:4px 10px;">收起</button>';
      box.querySelector('#awb-manual-copy-close').addEventListener('click', function () {
        box.hidden = true;
      });
    }
    var host = (anchorBtn && anchorBtn.closest('.mod7-banner, .awb-result-card, .shc-card, .gloss-card, .awb-lookup-box')) || els.resultStage;
    if (host && host.parentNode) {
      if (host.id === 'awb-result-stage') {
        host.appendChild(box);
      } else {
        host.insertAdjacentElement('afterend', box);
      }
    } else if (document.body && !box.parentNode) {
      document.body.appendChild(box);
    }
    box.hidden = false;
    var inp = box.querySelector('#awb-manual-copy-input');
    if (inp) {
      inp.value = text;
      inp.focus();
      inp.select();
    }
  }

  function hideAwbManualCopyBox() {
    var box = document.getElementById('awb-manual-copy-box');
    if (box) box.hidden = true;
  }

  function copyText(text, btn) {
    var finish = function (ok) {
      if (ok) {
        hideAwbManualCopyBox();
      } else {
        showAwbManualCopyBox(text, btn);
      }
      if (!btn) return;
      var orig = btn.dataset.origLabel || btn.textContent;
      btn.dataset.origLabel = orig;
      btn.textContent = ok ? '已复制' : '请手动复制 ↓';
      clearTimeout(btn._copyTimer);
      btn._copyTimer = setTimeout(function () {
        btn.textContent = orig;
      }, 1800);
    };

    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(function () {
        finish(true);
      }, function () {
        fallbackCopy(text, finish);
      });
    } else {
      fallbackCopy(text, finish);
    }
  }

  function fallbackCopy(text, onDone) {
    var ok = false;
    try {
      var ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.top = '-9999px';
      document.body.appendChild(ta);
      ta.focus();
      ta.select();
      ok = Boolean(document.execCommand && document.execCommand('copy'));
      document.body.removeChild(ta);
    } catch (e) {
      ok = false;
    }
    if (onDone) onDone(ok);
  }

  // ==================== TAB NAVIGATION ====================
  function setActiveTab(tab, updateHash) {
    if (!els.panels[tab]) tab = 'awb';
    state.activeTab = tab;

    els.tabBtns.forEach(function (btn) {
      var active = btn.dataset.tab === tab;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-selected', active ? 'true' : 'false');
    });

    Object.keys(els.panels).forEach(function (k) {
      els.panels[k].hidden = (k !== tab);
    });

    if (updateHash && !state.suppressHash) {
      syncHash();
    }
  }

  // ==================== MODULE 1: AWB LOOKUP & MOD 7 ====================
  function parseAwbInput(raw) {
    var trimmed = String(raw || '').trim();
    if (!trimmed) return { mode: 'empty', raw: '' };

    // Check if input is numeric-like (digits, hyphens, spaces only)
    if (/^[\d\s\-–—_]+$/.test(trimmed)) {
      var digits = trimmed.replace(/\D/g, '');
      if (digits.length === 11) {
        var prefix = digits.slice(0, 3);
        var serialStr = digits.slice(3, 10);
        var checkDigit = parseInt(digits.slice(10, 11), 10);
        var serialNum = parseInt(serialStr, 10);
        var expected = serialNum % 7;
        var quotient = Math.floor(serialNum / 7);
        return {
          mode: 'awb11',
          raw: trimmed,
          digits: digits,
          prefix: prefix,
          serialStr: serialStr,
          checkDigit: checkDigit,
          expected: expected,
          quotient: quotient,
          valid: checkDigit === expected,
          formatted: prefix + '-' + serialStr + String(checkDigit),
          suggested: prefix + '-' + serialStr + String(expected)
        };
      }
      if (digits.length === 10) {
        var p10 = digits.slice(0, 3);
        var s10 = digits.slice(3, 10);
        var sNum = parseInt(s10, 10);
        var exp10 = sNum % 7;
        var q10 = Math.floor(sNum / 7);
        return {
          mode: 'awb10',
          raw: trimmed,
          digits: digits,
          prefix: p10,
          serialStr: s10,
          expected: exp10,
          quotient: q10,
          completed: p10 + '-' + s10 + String(exp10)
        };
      }
      if (digits.length === 3) {
        return { mode: 'prefix3', raw: trimmed, prefix: digits };
      }
      if (digits.length > 3) {
        return {
          mode: 'badlen',
          raw: trimmed,
          digits: digits,
          prefix: digits.slice(0, 3),
          len: digits.length
        };
      }
      return { mode: 'text', raw: trimmed, query: digits };
    }

    return { mode: 'text', raw: trimmed, query: trimmed };
  }

  function findCarriersByText(q) {
    var up = String(q || '').trim().toUpperCase();
    var low = up.toLowerCase();
    if (!up) return [];

    // Exact 3-digit prefix
    if (/^\d{3}$/.test(up) && PREFIX_MAP[up]) {
      return [PREFIX_MAP[up]];
    }

    // Exact 2-letter IATA or 3-letter ICAO first
    var exact = CARRIERS.filter(function (c) {
      if (c.iata.toUpperCase() === up) return true;
      var icaos = c.icao.toUpperCase().split(/[^A-Z0-9]+/).filter(Boolean);
      return icaos.indexOf(up) !== -1;
    });
    if (exact.length > 0) return exact;

    // Fuzzy Chinese / English / alias / hub match
    return CARRIERS.filter(function (c) {
      var blob = [c.prefix, c.iata, c.icao, c.cn, c.en, c.hub, c.aliases].join(' ').toLowerCase();
      return blob.indexOf(low) !== -1;
    });
  }

  function renderCarrierCard(c) {
    var featured = Boolean(c.page);
    var siteBadge = featured
      ? '<span class="awb-pill-site">站内已建时刻专馆</span>'
      : '<span class="dict-cat-tag">IATA 全球前缀库</span>';

    var actionsHtml = '';
    if (featured) {
      actionsHtml =
        '<a class="awb-btn is-primary" href="' + esc(c.page) + '">进入该航司时刻专馆 →</a>' +
        '<a class="awb-btn" href="routes.html#q=' + esc(c.routeQ || c.prefix) + '">去航线库查该航司全球航点 →</a>';
    } else {
      actionsHtml =
        '<a class="awb-btn" href="routes.html">去全球航线库查同区域航线 →</a>' +
        '<a class="awb-btn" href="wechat.html">咨询该航司舱位与走法 →</a>';
    }

    return (
      '<div class="carrier-hit-card' + (featured ? ' is-featured' : '') + '">' +
        '<div class="carrier-hit-top">' +
          '<div>' +
            '<div class="carrier-hit-codes">' +
              '<span class="carrier-prefix-badge">' + esc(c.prefix) + '</span>' +
              '<span class="carrier-iata-badge">' + esc(c.iata) + ' · ' + esc(c.icao) + '</span>' +
              siteBadge +
            '</div>' +
            '<h3>' + esc(c.cn) + '</h3>' +
            '<p class="carrier-hit-en">' + esc(c.en) + '</p>' +
          '</div>' +
          '<button type="button" class="copy-mini-btn" data-copy-text="' +
            esc(c.prefix + ' / ' + c.iata + ' — ' + c.cn + ' (' + c.en + ') · 枢纽 ' + c.hub) +
          '">复制航司信息</button>' +
        '</div>' +
        '<div class="carrier-hit-meta">' +
          '<div><span>核心枢纽：</span><strong>' + esc(c.hub) + '</strong></div>' +
          '<div><span>所属区域：</span><strong>' + esc(REGION_LABELS[c.region] || c.region) + '</strong></div>' +
          '<div><span>运力结构：</span><strong>' + esc(KIND_LABELS[c.kind] || c.kind) + '</strong></div>' +
        '</div>' +
        '<p class="carrier-hit-note">' + esc(c.note) + '</p>' +
        '<div class="carrier-hit-actions">' + actionsHtml + '</div>' +
      '</div>'
    );
  }

  function renderMod7Banner(parsed) {
    if (parsed.mode === 'awb11') {
      if (parsed.valid) {
        return (
          '<div class="mod7-banner is-ok">' +
            '<div class="mod7-head">' +
              '<div class="mod7-title">✓ Mod 7 校验通过 · 11 位主单号格式有效</div>' +
              '<button type="button" class="copy-mini-btn" data-copy-text="' + esc(parsed.formatted) + '">复制标准格式 ' + esc(parsed.formatted) + '</button>' +
            '</div>' +
            '<div class="mod7-segments">' +
              '<span class="mod7-seg"><small>3 位航司前缀</small><strong>' + esc(parsed.prefix) + '</strong></span>' +
              '<span class="mod7-dash">−</span>' +
              '<span class="mod7-seg"><small>7 位流水号</small><strong>' + esc(parsed.serialStr) + '</strong></span>' +
              '<span class="mod7-seg is-good"><small>第 11 位校验码</small><strong>' + esc(parsed.checkDigit) + '</strong></span>' +
            '</div>' +
            '<p class="mod7-formula">校验算式：<code>' + esc(parsed.serialStr) + ' ÷ 7 = ' + esc(parsed.quotient) + ' …… 余 ' + esc(parsed.expected) + '</code>，与末位 <code>' + esc(parsed.checkDigit) + '</code> 一致。</p>' +
          '</div>'
        );
      }
      return (
        '<div class="mod7-banner is-err">' +
          '<div class="mod7-head">' +
            '<div class="mod7-title">✕ Mod 7 校验未通过 · 疑似录错单号</div>' +
            '<button type="button" class="copy-mini-btn" data-copy-text="' + esc(parsed.suggested) + '">复制参考修正号 ' + esc(parsed.suggested) + '</button>' +
          '</div>' +
          '<div class="mod7-segments">' +
            '<span class="mod7-seg"><small>3 位航司前缀</small><strong>' + esc(parsed.prefix) + '</strong></span>' +
            '<span class="mod7-dash">−</span>' +
            '<span class="mod7-seg"><small>7 位流水号</small><strong>' + esc(parsed.serialStr) + '</strong></span>' +
            '<span class="mod7-seg is-bad"><small>输入末位（有误）</small><strong>' + esc(parsed.checkDigit) + '</strong></span>' +
            '<span class="mod7-dash">→</span>' +
            '<span class="mod7-seg is-good"><small>应为校验码</small><strong>' + esc(parsed.expected) + '</strong></span>' +
          '</div>' +
          '<p class="mod7-formula">校验算式：<code>' + esc(parsed.serialStr) + ' ÷ 7 = ' + esc(parsed.quotient) + ' …… 余 ' + esc(parsed.expected) + '</code>，但输入的第 11 位为 <code>' + esc(parsed.checkDigit) + '</code>。请对照原始主单核查是否末位或流水号录错一位（若前 7 位无误，正确单号应为 <code>' + esc(parsed.suggested) + '</code>）。</p>' +
        '</div>'
      );
    }

    if (parsed.mode === 'awb10') {
      return (
        '<div class="mod7-banner is-info">' +
          '<div class="mod7-head">' +
            '<div class="mod7-title">已输入 10 位（前缀 + 7 位流水号），自动补算第 11 位校验码</div>' +
            '<button type="button" class="copy-mini-btn" data-copy-text="' + esc(parsed.completed) + '">复制完整单号 ' + esc(parsed.completed) + '</button>' +
          '</div>' +
          '<div class="mod7-segments">' +
            '<span class="mod7-seg"><small>3 位航司前缀</small><strong>' + esc(parsed.prefix) + '</strong></span>' +
            '<span class="mod7-dash">−</span>' +
            '<span class="mod7-seg"><small>7 位流水号</small><strong>' + esc(parsed.serialStr) + '</strong></span>' +
            '<span class="mod7-seg is-good"><small>补算校验码</small><strong>' + esc(parsed.expected) + '</strong></span>' +
          '</div>' +
          '<p class="mod7-formula">校验算式：<code>' + esc(parsed.serialStr) + ' ÷ 7 = ' + esc(parsed.quotient) + ' …… 余 ' + esc(parsed.expected) + '</code> → 完整 11 位主单号为 <code>' + esc(parsed.completed) + '</code>。</p>' +
        '</div>'
      );
    }

    if (parsed.mode === 'badlen') {
      return (
        '<div class="mod7-banner is-err">' +
          '<div class="mod7-title">位数不完整：当前包含 ' + esc(parsed.len) + ' 位数字（标准主单号为 11 位，纯前缀为 3 位）</div>' +
          '<p class="mod7-formula">标准格式示例：<code>020-12345675</code>（3 位航司前缀 + 8 位运单号）。下方已先按前 3 位 <code>' + esc(parsed.prefix) + '</code> 为您反查对应航司。</p>' +
        '</div>'
      );
    }

    return '';
  }

  function renderUnknownPrefixCard(prefix) {
    return (
      '<div class="carrier-hit-card">' +
        '<div class="carrier-hit-top">' +
          '<div>' +
            '<div class="carrier-hit-codes">' +
              '<span class="carrier-prefix-badge">' + esc(prefix) + '</span>' +
              '<span class="dict-cat-tag">暂未收录</span>' +
            '</div>' +
            '<h3>前缀 ' + esc(prefix) + ' 暂未在当前 ' + esc(CARRIERS.length) + ' 家常用航司前缀库中匹配到</h3>' +
          '</div>' +
        '</div>' +
        '<p class="carrier-hit-note">可能是区域支线航司、新颁 IATA 编码或旧停运前缀。建议核对原始主单前 3 位是否录错，或点击下方联系确认承运航司与走法。</p>' +
        '<div class="carrier-hit-actions">' +
          '<a class="awb-btn" href="routes.html">去全球航线库查主力航司 →</a>' +
          '<a class="awb-btn is-primary" href="wechat.html">联系冯瑞智协助核查 →</a>' +
        '</div>' +
      '</div>'
    );
  }

  function filterAwbDirectory(queryText) {
    var q = String(queryText || '').trim().toLowerCase();
    // If 10/11-digit AWB number, filter directory by its 3-digit prefix
    var digitsOnly = /^[\d\s\-–—_]+$/.test(q) ? q.replace(/\D/g, '') : '';
    var effectiveQ = digitsOnly.length >= 3 ? digitsOnly.slice(0, 3) : q;

    var shown = 0;
    els.awbRows.forEach(function (row) {
      var passFilter = true;
      if (state.awbFilter === 'featured') {
        passFilter = row.dataset.featured === '1';
      } else if (state.awbFilter === 'freighter') {
        passFilter = row.dataset.kind === 'freighter';
      } else if (state.awbFilter !== 'all') {
        passFilter = row.dataset.region === state.awbFilter;
      }

      var passQuery = !effectiveQ || (row.dataset.search || '').indexOf(effectiveQ) !== -1;
      var visible = passFilter && passQuery;
      row.hidden = !visible;
      if (visible) shown += 1;
    });

    if (els.awbCount) {
      els.awbCount.textContent = '显示 ' + shown + ' / ' + els.awbRows.length + ' 条';
    }
    if (els.awbEmpty) {
      els.awbEmpty.hidden = shown > 0;
    }
    return shown;
  }

  function awbCarrierMatchesFilter(c) {
    if (state.awbFilter === 'featured') return Boolean(c.page);
    if (state.awbFilter === 'freighter') return c.kind === 'freighter';
    if (state.awbFilter !== 'all') return c.region === state.awbFilter;
    return true;
  }

  function runAwbLookup(updateHash, preserveFilter) {
    var raw = els.awbInput ? els.awbInput.value : '';
    var parsed = parseAwbInput(raw);

    if (!preserveFilter && parsed.mode !== 'empty' && state.awbFilter !== 'all') {
      state.awbFilter = 'all';
      els.awbFilterBtns.forEach(function (b) {
        b.classList.toggle('is-active', (b.dataset.awbFilter || 'all') === 'all');
      });
    }

    var shownCount = filterAwbDirectory(raw);

    if (parsed.mode === 'empty') {
      els.awbResult.hidden = true;
      els.awbResult.innerHTML = '';
      if (updateHash && !state.suppressHash) syncHash();
      return;
    }

    var blocks = [];
    if (parsed.mode === 'awb11' || parsed.mode === 'awb10' || parsed.mode === 'badlen') {
      blocks.push(renderMod7Banner(parsed));
      var hit = PREFIX_MAP[parsed.prefix];
      blocks.push(hit ? renderCarrierCard(hit) : renderUnknownPrefixCard(parsed.prefix));
    } else if (parsed.mode === 'prefix3') {
      var hit3 = PREFIX_MAP[parsed.prefix];
      blocks.push(hit3 ? renderCarrierCard(hit3) : renderUnknownPrefixCard(parsed.prefix));
    } else {
      var allHits = findCarriersByText(parsed.query);
      var scopedHits = state.awbFilter === 'all' ? allHits : allHits.filter(awbCarrierMatchesFilter);
      if (scopedHits.length > 0 && scopedHits.length <= 4 && shownCount === scopedHits.length) {
        scopedHits.forEach(function (c) {
          blocks.push(renderCarrierCard(c));
        });
      } else if (shownCount > 0) {
        blocks.push(
          '<div class="mod7-banner is-info">' +
            '<div class="mod7-title">已在下方目录筛选出 ' + shownCount + ' 家相关航司</div>' +
            '<p class="mod7-formula">点击表格左侧任意 3 位前缀即可查看完整航司定位与专馆入口。</p>' +
          '</div>'
        );
      } else if (allHits.length > 0 && state.awbFilter !== 'all') {
        blocks.push(
          '<div class="mod7-banner is-info">' +
            '<div class="mod7-title">当前分类胶囊下命中 0 家（全目录共匹配 ' + allHits.length + ' 家相关航司）</div>' +
            '<p class="mod7-formula">点击下方目录顶部的“全部”筛选胶囊即可查看完整匹配结果。</p>' +
          '</div>'
        );
      } else {
        blocks.push(
          '<div class="mod7-banner is-err">' +
            '<div class="mod7-title">未匹配到“' + esc(parsed.raw) + '”对应的航司或主单前缀</div>' +
            '<p class="mod7-formula">可输入 3 位数字前缀（如 <code>020</code>、<code>176</code>）、11 位主单号、2 字 IATA 码（如 <code>LH</code>）或中文简称（如 <code>汉莎</code>）。</p>' +
          '</div>'
        );
      }
    }

    els.awbResult.innerHTML = blocks.join('');
    els.awbResult.hidden = false;

    if (updateHash && !state.suppressHash) {
      syncHash();
    }
  }

  // ==================== MODULE 2: SHC CODES ====================
  function filterShc(updateHash) {
    var q = (els.shcSearch ? els.shcSearch.value : '').trim().toLowerCase();
    var shown = 0;

    els.shcCards.forEach(function (card) {
      var passCat = state.shcCat === 'all' || card.dataset.cat === state.shcCat;
      var passQ = !q || (card.dataset.search || '').indexOf(q) !== -1;
      var visible = passCat && passQ;
      card.hidden = !visible;
      if (visible) shown += 1;
    });

    if (els.shcCount) {
      els.shcCount.textContent = '显示 ' + shown + ' / ' + els.shcCards.length + ' 条';
    }
    if (els.shcEmpty) {
      els.shcEmpty.hidden = shown > 0;
    }
    if (updateHash && !state.suppressHash) {
      syncHash();
    }
  }

  // ==================== MODULE 3: GLOSSARY ====================
  function filterGlossary(updateHash) {
    var q = (els.glossSearch ? els.glossSearch.value : '').trim().toLowerCase();
    var shown = 0;

    els.glossCards.forEach(function (card) {
      var passCat = state.glossCat === 'all' || card.dataset.cat === state.glossCat;
      var passQ = !q || (card.dataset.search || '').indexOf(q) !== -1;
      var visible = passCat && passQ;
      card.hidden = !visible;
      if (visible) shown += 1;
    });

    if (els.glossCount) {
      els.glossCount.textContent = '显示 ' + shown + ' / ' + els.glossCards.length + ' 条';
    }
    if (els.glossEmpty) {
      els.glossEmpty.hidden = shown > 0;
    }
    if (updateHash && !state.suppressHash) {
      syncHash();
    }
  }

  // ==================== URL HASH SYNC ====================
  function syncHash() {
    var parts = [];
    if (state.activeTab !== 'awb') {
      parts.push('tab=' + encodeURIComponent(state.activeTab));
    }
    if (state.activeTab === 'awb' && els.awbInput && els.awbInput.value.trim()) {
      parts.push('q=' + encodeURIComponent(els.awbInput.value.trim()));
    } else if (state.activeTab === 'shc' && els.shcSearch && els.shcSearch.value.trim()) {
      parts.push('shc=' + encodeURIComponent(els.shcSearch.value.trim()));
    } else if (state.activeTab === 'glossary' && els.glossSearch && els.glossSearch.value.trim()) {
      parts.push('term=' + encodeURIComponent(els.glossSearch.value.trim()));
    }

    var newHash = parts.length ? '#' + parts.join('&') : '';
    if (window.location.hash !== newHash) {
      if (window.history && window.history.replaceState) {
        window.history.replaceState(null, '', window.location.pathname + window.location.search + newHash);
      } else {
        window.location.hash = newHash;
      }
    }
  }

  function applyHash() {
    var raw = (window.location.hash || '').replace(/^#/, '');
    if (!raw) return;

    var params = {};
    raw.split('&').forEach(function (kv) {
      var idx = kv.indexOf('=');
      if (idx === -1) return;
      var k = decodeURIComponent(kv.slice(0, idx));
      var v = decodeURIComponent(kv.slice(idx + 1));
      params[k] = v;
    });

    state.suppressHash = true;
    try {
      if (params.shc) {
        setActiveTab('shc', false);
        if (els.shcSearch) els.shcSearch.value = params.shc;
        filterShc(false);
      } else if (params.term) {
        setActiveTab('glossary', false);
        if (els.glossSearch) els.glossSearch.value = params.term;
        filterGlossary(false);
      } else if (params.tab && els.panels[params.tab]) {
        setActiveTab(params.tab, false);
        if (params.tab === 'awb' && params.q && els.awbInput) {
          els.awbInput.value = params.q;
          runAwbLookup(false);
        }
      } else if (params.q) {
        setActiveTab('awb', false);
        if (els.awbInput) els.awbInput.value = params.q;
        runAwbLookup(false);
      }
    } finally {
      state.suppressHash = false;
    }
  }

  // ==================== EVENT BINDINGS ====================
  els.tabBtns.forEach(function (btn) {
    btn.addEventListener('click', function () {
      setActiveTab(btn.dataset.tab, true);
    });
  });

  if (els.awbForm) {
    els.awbForm.addEventListener('submit', function (e) {
      e.preventDefault();
      runAwbLookup(true);
    });
  }

  if (els.awbInput) {
    els.awbInput.addEventListener('input', function () {
      runAwbLookup(true);
    });
  }

  if (els.awbClear) {
    els.awbClear.addEventListener('click', function () {
      if (els.awbInput) {
        els.awbInput.value = '';
        els.awbInput.focus();
      }
      runAwbLookup(true);
    });
  }

  els.awbFilterBtns.forEach(function (btn) {
    btn.addEventListener('click', function () {
      state.awbFilter = btn.dataset.awbFilter || 'all';
      els.awbFilterBtns.forEach(function (b) {
        b.classList.toggle('is-active', b === btn);
      });
      runAwbLookup(false, true);
    });
  });

  // Example chips & table prefix click & copy buttons (event delegation)
  document.addEventListener('click', function (e) {
    var tryBtn = e.target.closest('[data-try]');
    if (tryBtn) {
      setActiveTab('awb', false);
      if (els.awbInput) {
        els.awbInput.value = tryBtn.dataset.try;
      }
      runAwbLookup(true);
      return;
    }

    var pickPrefix = e.target.closest('[data-pick-prefix]');
    if (pickPrefix) {
      if (els.awbInput) {
        els.awbInput.value = pickPrefix.dataset.pickPrefix;
      }
      runAwbLookup(true);
      if (els.awbResult && els.awbResult.scrollIntoView) {
        els.awbResult.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      }
      return;
    }

    var shcPick = e.target.closest('[data-shc-pick]');
    if (shcPick) {
      state.shcCat = 'all';
      els.shcCatBtns.forEach(function (b) {
        b.classList.toggle('is-active', b.dataset.shcCat === 'all');
      });
      if (els.shcSearch) {
        els.shcSearch.value = shcPick.dataset.shcPick;
      }
      filterShc(true);
      return;
    }

    var copyBtn = e.target.closest('[data-copy-text]');
    if (copyBtn) {
      copyText(copyBtn.dataset.copyText || '', copyBtn);
    }
  });

  // Module 2 bindings
  if (els.shcSearch) {
    els.shcSearch.addEventListener('input', function () {
      filterShc(true);
    });
  }
  if (els.shcClear) {
    els.shcClear.addEventListener('click', function () {
      if (els.shcSearch) {
        els.shcSearch.value = '';
        els.shcSearch.focus();
      }
      filterShc(true);
    });
  }
  els.shcCatBtns.forEach(function (btn) {
    btn.addEventListener('click', function () {
      state.shcCat = btn.dataset.shcCat || 'all';
      els.shcCatBtns.forEach(function (b) {
        b.classList.toggle('is-active', b === btn);
      });
      filterShc(true);
    });
  });

  // Module 3 bindings
  if (els.glossSearch) {
    els.glossSearch.addEventListener('input', function () {
      filterGlossary(true);
    });
  }
  if (els.glossClear) {
    els.glossClear.addEventListener('click', function () {
      if (els.glossSearch) {
        els.glossSearch.value = '';
        els.glossSearch.focus();
      }
      filterGlossary(true);
    });
  }
  els.glossCatBtns.forEach(function (btn) {
    btn.addEventListener('click', function () {
      state.glossCat = btn.dataset.glossCat || 'all';
      els.glossCatBtns.forEach(function (b) {
        b.classList.toggle('is-active', b === btn);
      });
      filterGlossary(true);
    });
  });

  (function initMobileSiteNav() {
    var nav = document.querySelector('.site-nav');
    if (!nav || nav.dataset.navReady) return;
    nav.dataset.navReady = '1';
    function syncMask() {
      var atEnd = nav.scrollWidth <= nav.clientWidth + 3 || (nav.scrollLeft + nav.clientWidth >= nav.scrollWidth - 4);
      nav.classList.toggle('is-at-end', atEnd);
    }
    nav.addEventListener('scroll', syncMask, { passive: true });
    window.addEventListener('resize', syncMask);
    var active = nav.querySelector('[aria-current="page"]');
    if (active && nav.scrollWidth > nav.clientWidth + 3) {
      nav.scrollLeft = Math.max(0, active.offsetLeft - (nav.clientWidth - active.offsetWidth) / 2);
    }
    syncMask();
  })();

  window.addEventListener('hashchange', applyHash);
  applyHash();
})();
