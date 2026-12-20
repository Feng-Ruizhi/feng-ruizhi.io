(function () {
  'use strict';

  var SCHEMA = window.AIRPORTS_GROUND_SCHEMA || { auditDimensions: [], ratingLegend: {}, storageTiers: {}, comparePresets: [] };
  var AIRPORTS = Array.isArray(window.AIRPORTS_GROUND_DATA) ? window.AIRPORTS_GROUND_DATA : [];

  var RATING_META = [
    { key: 'facility', label: '格局' },
    { key: 'breakdown', label: '拆板' },
    { key: 'rfs', label: 'RFS' },
    { key: 'peak', label: '旺季' },
    { key: 'customs', label: '清关' },
    { key: 'storage', label: '仓储' }
  ];

  var AUDIT_STATUS_META = {
    verified: { label: '已核验', cls: 'is-verified' },
    in_review: { label: '复核中', cls: 'is-review' },
    pending: { label: '待逐项核查', cls: 'is-pending' }
  };

  var state = {
    activeTab: 'directory',
    query: '',
    region: '',
    auditFilter: '',
    tagFilter: '',
    selectedIata: AIRPORTS.length ? AIRPORTS[0].iata : '',
    unlistedIata: '',
    comparePorts: ['FRA', 'AMS', 'LGG'],
    storageAirport: 'ORD'
  };

  function byIata(code) {
    var upper = String(code || '').trim().toUpperCase();
    for (var i = 0; i < AIRPORTS.length; i++) {
      if (AIRPORTS[i].iata === upper) return AIRPORTS[i];
    }
    return null;
  }

  function esc(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function fmtNum(val, digits) {
    var n = Number(val);
    if (!isFinite(n)) return '0';
    return n.toLocaleString('zh-CN', {
      minimumFractionDigits: digits || 0,
      maximumFractionDigits: digits == null ? 2 : digits
    });
  }

  function copyText(text, onDone) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(function () {
        if (onDone) onDone(true);
      }, function () {
        fallbackCopy(text, onDone);
      });
    } else {
      fallbackCopy(text, onDone);
    }
  }

  function fallbackCopy(text, onDone) {
    try {
      var ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.left = '-9999px';
      document.body.appendChild(ta);
      ta.focus();
      ta.select();
      var ok = document.execCommand('copy');
      document.body.removeChild(ta);
      if (onDone) onDone(ok);
    } catch (e) {
      if (onDone) onDone(false);
    }
  }

  function flashBtn(btn, msg) {
    if (!btn) return;
    var orig = btn.getAttribute('data-orig-text') || btn.textContent;
    btn.setAttribute('data-orig-text', orig);
    btn.textContent = msg;
    window.clearTimeout(btn._flashTimer);
    btn._flashTimer = window.setTimeout(function () {
      btn.textContent = orig;
    }, 1800);
  }

  function renderKpis() {
    var total = AIRPORTS.length;
    var verified = AIRPORTS.filter(function (a) { return a.auditStatus === 'verified'; }).length;
    var pending = total - verified;
    var elTotal = document.getElementById('ag-kpi-total');
    var elVerified = document.getElementById('ag-kpi-verified');
    var elPending = document.getElementById('ag-kpi-pending');
    if (elTotal) elTotal.textContent = total + ' 座';
    if (elVerified) elVerified.textContent = verified + ' 座';
    if (elPending) elPending.textContent = pending + ' 座';
  }

  function renderRatingPill(key, tone, showLabel) {
    var meta = null;
    for (var i = 0; i < RATING_META.length; i++) {
      if (RATING_META[i].key === key) { meta = RATING_META[i]; break; }
    }
    var legend = (SCHEMA.ratingLegend && SCHEMA.ratingLegend[tone]) || { label: '待核定', tone: 'pending' };
    var label = meta ? meta.label : key;
    return (
      '<span class="ag-light is-' + esc(legend.tone) + '" title="' + esc(label + '：' + legend.label) + '">' +
        '<i class="ag-dot" aria-hidden="true"></i>' +
        '<span>' + esc(label) + (showLabel ? ' · ' + esc(legend.label) : '') + '</span>' +
      '</span>'
    );
  }

  function renderAuditBadge(status) {
    var meta = AUDIT_STATUS_META[status] || AUDIT_STATUS_META.pending;
    return '<span class="ag-audit-badge ' + esc(meta.cls) + '">' + esc(meta.label) + '</span>';
  }

  function renderStorageTierBadge(tierKey) {
    var t = (SCHEMA.storageTiers && SCHEMA.storageTiers[tierKey]) || SCHEMA.storageTiers.pending;
    var cls = tierKey === 'A' ? 'is-tier-a' : tierKey === 'B' ? 'is-tier-b' : tierKey === 'C' ? 'is-tier-c' : tierKey === 'D' ? 'is-tier-d' : 'is-tier-pending';
    return '<span class="ag-tier-badge ' + cls + '" title="' + esc(t.range + ' · ' + t.desc) + '">' + esc(t.label) + '</span>';
  }

  function getFilteredAirports() {
    var q = state.query.trim().toLowerCase();
    var filtered = AIRPORTS.filter(function (a) {
      if (state.region && a.region !== state.region) return false;
      if (state.auditFilter && a.auditStatus !== state.auditFilter) return false;
      if (state.tagFilter && (!a.tags || a.tags.indexOf(state.tagFilter) === -1)) return false;
      if (!q) return true;
      var hay = [
        a.iata,
        a.nameZh,
        a.nameEn,
        a.country,
        a.region,
        a.hubType,
        a.oneLiner,
        (a.tags || []).join(' '),
        (a.alternatives || []).join(' ')
      ].join(' ').toLowerCase();
      return hay.indexOf(q) !== -1;
    });
    if (q) {
      function scoreAirport(a) {
        var iata = (a.iata || '').toLowerCase();
        var zh = (a.nameZh || '').toLowerCase();
        var en = (a.nameEn || '').toLowerCase();
        if (iata === q) return 0;
        if (zh === q || en === q) return 1;
        if (iata.indexOf(q) === 0 || zh.indexOf(q) === 0 || en.indexOf(q) === 0) return 2;
        if (zh.indexOf(q) !== -1 || en.indexOf(q) !== -1) return 3;
        return 4;
      }
      filtered.sort(function (a, b) {
        return scoreAirport(a) - scoreAirport(b);
      });
    }
    return filtered;
  }

  function renderDirectoryCards() {
    var grid = document.getElementById('ag-cards-grid');
    var countEl = document.getElementById('ag-filter-count');
    if (!grid) return;

    var list = getFilteredAirports();
    if (countEl) {
      countEl.textContent = '当前显示 ' + list.length + ' / ' + AIRPORTS.length + ' 座口岸';
    }

    if (!list.length) {
      grid.innerHTML =
        '<div class="ag-empty-box">' +
          '<p>未找到匹配的机场地面档案。</p>' +
          '<button type="button" class="secondary-btn is-sm" id="ag-reset-filters-inline">重置全部筛选条件</button>' +
        '</div>';
      var resetInline = document.getElementById('ag-reset-filters-inline');
      if (resetInline) resetInline.addEventListener('click', resetFilters);
      return;
    }

    var html = '';
    for (var i = 0; i < list.length; i++) {
      var a = list[i];
      var isSelected = a.iata === state.selectedIata;
      var inCompare = state.comparePorts.indexOf(a.iata) !== -1;
      var lightsHtml = RATING_META.map(function (m) {
        return renderRatingPill(m.key, (a.ratings && a.ratings[m.key]) || 'pending', false);
      }).join('');
      var altHtml = (a.alternatives || []).slice(0, 3).map(function (code) {
        return '<span class="ag-alt-chip">' + esc(code) + '</span>';
      }).join('');

      html +=
        '<article class="ag-airport-card' + (isSelected ? ' is-selected' : '') + '" data-iata="' + esc(a.iata) + '">' +
          '<div class="ag-card-head">' +
            '<div class="ag-card-title-group">' +
              '<span class="ag-iata-pill">' + esc(a.iata) + '</span>' +
              '<div>' +
                '<h3>' + esc(a.nameZh) + '</h3>' +
                '<div class="ag-card-sub">' + esc(a.country) + ' · ' + esc(a.region) + '</div>' +
              '</div>' +
            '</div>' +
            renderAuditBadge(a.auditStatus) +
          '</div>' +
          '<div class="ag-card-hub">' + esc(a.hubType) + '</div>' +
          '<p class="ag-card-desc">' + esc(a.oneLiner) + '</p>' +
          '<div class="ag-lights-row" aria-label="五维地面风险指示灯">' + lightsHtml + '</div>' +
          '<div class="ag-card-meta-row">' +
            renderStorageTierBadge(a.storageTier) +
            '<div class="ag-alts-inline"><span class="ag-alts-lbl">替代参考：</span>' + (altHtml || '<span class="ag-muted">待补充</span>') + '</div>' +
          '</div>' +
          '<div class="ag-card-actions">' +
            '<button type="button" class="ag-action-primary" data-action="select" data-iata="' + esc(a.iata) + '">' + (isSelected ? '正在下方查看 ↓' : '查看 6 维档案 →') + '</button>' +
            '<button type="button" class="ag-action-ghost' + (inCompare ? ' is-picked' : '') + '" data-action="toggle-compare" data-iata="' + esc(a.iata) + '">' + (inCompare ? '✓ 已入对比' : '+ 加入对比') + '</button>' +
          '</div>' +
        '</article>';
    }
    grid.innerHTML = html;
  }

  function renderDetailPanel() {
    var box = document.getElementById('ag-detail-panel');
    if (!box) return;
    var a = byIata(state.selectedIata) || AIRPORTS[0];
    if (!a) {
      box.innerHTML = '';
      return;
    }

    var isPending = a.auditStatus !== 'verified';
    var lightsHtml = RATING_META.map(function (m) {
      return renderRatingPill(m.key, (a.ratings && a.ratings[m.key]) || 'pending', true);
    }).join('');

    var altButtonsHtml = (a.alternatives || []).map(function (code) {
      var exists = !!byIata(code);
      if (exists) {
        return '<button type="button" class="ag-mini-chip is-link" data-action="jump-airport" data-iata="' + esc(code) + '">切换看 ' + esc(code) + '</button>';
      }
      return '<a class="ag-mini-chip" href="routes.html#q=' + encodeURIComponent(code) + '" title="暂未建地面档案，可先查航线库">' + esc(code) + '（查航线 ↗）</a>';
    }).join('');

    var modulesHtml = SCHEMA.auditDimensions.map(function (dim) {
      var mod = (a.modules && a.modules[dim.key]) || { status: 'pending', summary: '待核查', fields: [] };
      var modPending = mod.status !== 'verified';
      var fieldsHtml = (mod.fields || []).map(function (f) {
        return (
          '<div class="ag-mod-field">' +
            '<dt>' + esc(f.label) + '</dt>' +
            '<dd class="' + (modPending ? 'is-pending-text' : '') + '">' + esc(f.value) + '</dd>' +
          '</div>'
        );
      }).join('');

      var checkHtml = '';
      if (modPending && dim.checklist && dim.checklist.length) {
        checkHtml =
          '<div class="ag-mod-checklist">' +
            '<div class="ag-mod-check-title">本模块待复核要点：</div>' +
            '<ul>' + dim.checklist.map(function (c) { return '<li>' + esc(c) + '</li>'; }).join('') + '</ul>' +
          '</div>';
      }

      return (
        '<section class="ag-module-card' + (modPending ? ' is-pending-mod' : '') + '">' +
          '<div class="ag-mod-head">' +
            '<div class="ag-mod-title-row">' +
              '<span class="ag-mod-num">' + esc(dim.num) + '</span>' +
              '<h4>' + esc(dim.title) + '</h4>' +
            '</div>' +
            renderAuditBadge(mod.status) +
          '</div>' +
          '<p class="ag-mod-summary">' + esc(mod.summary) + '</p>' +
          '<dl class="ag-mod-dl">' + fieldsHtml + '</dl>' +
          checkHtml +
        '</section>'
      );
    }).join('');

    var sourcesHtml = '';
    if (a.sources && a.sources.length) {
      sourcesHtml =
        '<ul class="ag-sources-list">' +
          a.sources.map(function (s) {
            return '<li><a href="' + esc(s.url) + '" target="_blank" rel="noopener noreferrer">' + esc(s.title) + ' ↗</a>' + (s.note ? ' <span>（' + esc(s.note) + '）</span>' : '') + '</li>';
          }).join('') +
        '</ul>';
    } else {
      sourcesHtml = '<p class="ag-sources-empty">尚未挂载一手核验来源链接。完成官方核查（机场运营官网、现行 GHA 价目表 PDF、海关预申报公告）后，所有关键字段将附可追溯引用出处与核查日期。</p>';
    }

    var unlistedBannerHtml = state.unlistedIata
      ? (
        '<div role="alert" style="margin-bottom:14px;padding:12px 14px;border-radius:10px;border:1px solid #F59E0B;background:#FFFBEB;color:#92400E;font-size:0.875rem;line-height:1.55;">' +
          '<strong>口岸 ' + esc(state.unlistedIata) + ' 暂未纳入首批 12 座地面实操档案库：</strong>当前下方展示的是默认口岸 <code>' + esc(a.iata) + '</code>，切勿将下方参数误作 <code>' + esc(state.unlistedIata) + '</code> 口径。' +
          ' <a href="routes.html#q=' + encodeURIComponent(state.unlistedIata) + '" style="color:#B45309;font-weight:700;text-decoration:underline;margin-left:6px;">去航线库检索 ' + esc(state.unlistedIata) + ' 直飞/中转时刻 →</a>' +
        '</div>'
      )
      : '';

    box.innerHTML =
      unlistedBannerHtml +
      '<div class="ag-detail-head">' +
        '<div class="ag-detail-id">' +
          '<div class="ag-detail-title-row">' +
            '<span class="ag-iata-pill is-lg">' + esc(a.iata) + '</span>' +
            '<div>' +
              '<h2>' + esc(a.nameZh) + ' <span class="ag-en-sub">' + esc(a.nameEn) + '</span></h2>' +
              '<div class="ag-detail-sub">' + esc(a.country) + ' · ' + esc(a.region) + ' · ' + esc(a.hubType) + '</div>' +
            '</div>' +
          '</div>' +
          '<div class="ag-detail-badges">' +
            renderAuditBadge(a.auditStatus) +
            renderStorageTierBadge(a.storageTier) +
            '<span class="ag-prio-badge">' + esc(a.auditPriority || '排期中') + '</span>' +
            '<span class="ag-date-badge">核验日期：' + esc(a.verifiedDate || '待核验') + '</span>' +
          '</div>' +
        '</div>' +
        '<div class="ag-detail-actions">' +
          '<a class="primary-btn is-sm" href="routes.html#q=' + encodeURIComponent(a.iata) + '">去航线库查 ' + esc(a.iata) + ' 航班时刻 →</a>' +
          '<button type="button" class="secondary-btn is-sm" id="ag-detail-open-storage" data-iata="' + esc(a.iata) + '">滞仓费试算</button>' +
          '<button type="button" class="secondary-btn is-sm" id="ag-detail-copy-brief" data-iata="' + esc(a.iata) + '">复制核查提纲</button>' +
        '</div>' +
      '</div>' +

      (isPending
        ? '<div class="ag-pending-banner" role="status">' +
            '<strong>本口岸地面细则处于「待逐项核查」状态：</strong>当前已建立基础枢纽定位与 6 维核查骨架，暂不展示未经一手复核的 GHA 费率、拆板小时数或细则。待逐一核对机场及地勤官方最新公示后，将切换为「已核验」并附公开引用出处。' +
          '</div>'
        : '') +

      '<div class="ag-detail-lights-bar">' +
        '<span class="ag-bar-lbl">六维地面评估：</span>' +
        '<div class="ag-lights-row">' + lightsHtml + '</div>' +
      '</div>' +

      '<div class="ag-detail-alts-bar">' +
        '<span class="ag-bar-lbl">相邻 / 替代分流口岸：</span>' +
        '<div class="ag-alts-btns">' + altButtonsHtml + '</div>' +
      '</div>' +

      '<div class="ag-modules-grid">' + modulesHtml + '</div>' +

      '<div class="ag-sources-box">' +
        '<div class="ag-sources-head">' +
          '<strong>一手证据来源与核验口径</strong>' +
          '<span>提示：机场货站操作时长、免仓期与仓储费率均可能随航季与 GHA 合同调整，实际执行请以承运人及当地 GHA 当期公示为准。</span>' +
        '</div>' +
        sourcesHtml +
      '</div>';

    var btnStorage = document.getElementById('ag-detail-open-storage');
    if (btnStorage) {
      btnStorage.addEventListener('click', function () {
        state.storageAirport = a.iata;
        var sel = document.getElementById('ag-storage-airport');
        if (sel) sel.value = a.iata;
        setActiveTab('storage');
        updateStorageAirportBanner();
        recalcStorage();
      });
    }

    var btnCopy = document.getElementById('ag-detail-copy-brief');
    if (btnCopy) {
      btnCopy.addEventListener('click', function () {
        var text = buildBriefText(a);
        copyText(text, function (ok) {
          flashBtn(btnCopy, ok ? '已复制到剪贴板' : '复制失败，请手动选中');
        });
      });
    }
  }

  function buildBriefText(a) {
    var lines = [
      '【机场地面实操档案】' + a.iata + ' ' + a.nameZh + '（' + a.country + ' · ' + a.hubType + '）',
      '核验状态：' + (AUDIT_STATUS_META[a.auditStatus] ? AUDIT_STATUS_META[a.auditStatus].label : '待逐项核查') + (a.verifiedDate ? '（' + a.verifiedDate + '）' : ''),
      '替代参考口岸：' + ((a.alternatives && a.alternatives.length) ? a.alternatives.join(' / ') : '待补充'),
      ''
    ];
    SCHEMA.auditDimensions.forEach(function (dim) {
      var mod = a.modules && a.modules[dim.key];
      lines.push(dim.num + '. ' + dim.title + '：' + (mod ? mod.summary : '待核查'));
      if (mod && mod.fields) {
        mod.fields.forEach(function (f) {
          lines.push('   - ' + f.label + '：' + f.value);
        });
      }
    });
    lines.push('');
    lines.push('注：实际操作时限与费率以对应航司及当地 GHA 当期公示为准。');
    return lines.join('\n');
  }

  function renderCompareSection() {
    var bar = document.getElementById('ag-compare-presets');
    var picker = document.getElementById('ag-compare-picker');
    var wrap = document.getElementById('ag-compare-table-wrap');
    var badge = document.getElementById('ag-compare-count-badge');
    if (badge) badge.textContent = state.comparePorts.length + '/3';

    if (bar) {
      bar.innerHTML = SCHEMA.comparePresets.map(function (p) {
        var active = p.ports.join(',') === state.comparePorts.join(',');
        return '<button type="button" class="ag-preset-btn' + (active ? ' is-active' : '') + '" data-preset="' + esc(p.ports.join(',')) + '">' + esc(p.label) + '</button>';
      }).join('');
    }

    if (picker) {
      picker.innerHTML = AIRPORTS.map(function (a) {
        var picked = state.comparePorts.indexOf(a.iata) !== -1;
        return '<button type="button" class="ag-pick-chip' + (picked ? ' is-picked' : '') + '" data-compare-toggle="' + esc(a.iata) + '">' + esc(a.iata) + ' ' + esc(a.nameZh.replace(/国际机场|机场/g, '')) + '</button>';
      }).join('');
    }

    if (!wrap) return;
    var items = state.comparePorts.map(byIata).filter(Boolean);
    if (!items.length) {
      wrap.innerHTML = '<div class="ag-empty-box"><p>请在上方至少勾选 1–3 个机场进行同屏对比。</p></div>';
      return;
    }

    var headCols = items.map(function (a) {
      return (
        '<th>' +
          '<div class="ag-cmp-th">' +
            '<span class="ag-iata-pill">' + esc(a.iata) + '</span>' +
            '<div>' +
              '<strong>' + esc(a.nameZh) + '</strong>' +
              '<div class="ag-cmp-sub">' + esc(a.country) + ' · ' + esc(a.hubType) + '</div>' +
            '</div>' +
          '</div>' +
          '<div class="ag-cmp-th-foot">' +
            renderAuditBadge(a.auditStatus) +
            '<a class="inline-link" href="routes.html#q=' + encodeURIComponent(a.iata) + '">查航线 →</a>' +
          '</div>' +
        '</th>'
      );
    }).join('');

    var rows = [];
    rows.push(
      '<tr>' +
        '<th>五维风险灯与仓储等级</th>' +
        items.map(function (a) {
          var lights = RATING_META.map(function (m) {
            return renderRatingPill(m.key, (a.ratings && a.ratings[m.key]) || 'pending', false);
          }).join('');
          return '<td><div class="ag-lights-row">' + lights + '</div><div style="margin-top:8px;">' + renderStorageTierBadge(a.storageTier) + '</div></td>';
        }).join('') +
      '</tr>'
    );

    rows.push(
      '<tr>' +
        '<th>替代分流参考港</th>' +
        items.map(function (a) {
          return '<td>' + ((a.alternatives && a.alternatives.length) ? a.alternatives.map(function (c) { return '<span class="ag-alt-chip">' + esc(c) + '</span>'; }).join(' ') : '—') + '</td>';
        }).join('') +
      '</tr>'
    );

    SCHEMA.auditDimensions.forEach(function (dim) {
      rows.push(
        '<tr>' +
          '<th>' + esc(dim.num + ' · ' + dim.short) + '<div class="ag-th-note">' + esc(dim.title) + '</div></th>' +
          items.map(function (a) {
            var mod = a.modules && a.modules[dim.key];
            var isPend = !mod || mod.status !== 'verified';
            var listHtml = mod && mod.fields
              ? '<ul class="ag-cmp-list">' + mod.fields.map(function (f) { return '<li><strong>' + esc(f.label) + '：</strong>' + esc(f.value) + '</li>'; }).join('') + '</ul>'
              : '';
            return '<td class="' + (isPend ? 'is-pending-cell' : '') + '"><div class="ag-cmp-sum">' + esc(mod ? mod.summary : '待核查') + '</div>' + listHtml + '</td>';
          }).join('') +
        '</tr>'
      );
    });

    wrap.innerHTML =
      '<table class="ag-cmp-table" aria-label="多机场地面实操对比表">' +
        '<thead><tr><th>对比维度</th>' + headCols + '</tr></thead>' +
        '<tbody>' + rows.join('') + '</tbody>' +
      '</table>';
  }

  function populateStorageSelect() {
    var sel = document.getElementById('ag-storage-airport');
    if (!sel) return;
    sel.innerHTML = AIRPORTS.map(function (a) {
      var tag = a.auditStatus === 'verified' ? '已核验公式' : '待核查 · 自定义参数';
      return '<option value="' + esc(a.iata) + '">' + esc(a.iata + ' · ' + a.nameZh + '（' + tag + '）') + '</option>';
    }).join('');
    if (byIata(state.storageAirport)) {
      sel.value = state.storageAirport;
    }
  }

  var DEFAULT_CURRENCY_BY_IATA = {
    FRA: 'EUR', AMS: 'EUR', LGG: 'EUR', CDG: 'EUR',
    LHR: 'GBP',
    HKG: 'HKD', SIN: 'SGD', DXB: 'AED',
    LAX: 'USD', ORD: 'USD', JFK: 'USD', MIA: 'USD'
  };

  function updateStorageAirportBanner() {
    var banner = document.getElementById('ag-storage-status-banner');
    var a = byIata(state.storageAirport);
    if (!banner || !a) return;
    // #10: 始终强制同步下拉框选中值，确保初次带参加载、链接切换与浏览器后退时下拉框、费率横幅、话术口岸三处完全一致
    var sel = document.getElementById('ag-storage-airport');
    if (sel && sel.value !== a.iata) {
      sel.value = a.iata;
    }

    if (a.auditStatus === 'verified' && a.storageProfile) {
      var p = a.storageProfile;
      setVal('ag-st-currency', p.currency || DEFAULT_CURRENCY_BY_IATA[a.iata] || 'USD');
      setVal('ag-st-free-days', p.freeDays != null ? p.freeDays : 2);
      setVal('ag-st-rate1', p.baseRate != null ? p.baseRate : '');
      setVal('ag-st-step-day', p.stepAfterDay != null ? p.stepAfterDay : 0);
      setVal('ag-st-rate2', p.stepRate != null ? p.stepRate : 0);
      setVal('ag-st-min-fee', p.minFee != null ? p.minFee : '');
      banner.className = 'ag-storage-banner is-verified';
      banner.innerHTML = '<strong>已加载 ' + esc(a.iata) + ' 核验参考费率：</strong>' + esc(p.note || '') + '（核查日期：' + esc(a.verifiedDate || '') + '；你仍可手动微调参数做情景推演）。';
    } else {
      setVal('ag-st-currency', DEFAULT_CURRENCY_BY_IATA[a.iata] || 'USD');
      setVal('ag-st-free-days', '');
      setVal('ag-st-rate1', '');
      setVal('ag-st-min-fee', '');
      setVal('ag-st-step-day', '0');
      setVal('ag-st-rate2', '0');
      banner.className = 'ag-storage-banner is-pending';
      banner.innerHTML =
        '<strong>' + esc(a.iata + ' ' + a.nameZh) + ' 官方 GHA 费率待核查：</strong>' +
        '为避免误导，系统<strong>不会自动填入未经审核的免仓期或旧底稿费率</strong>。请在下方填入该票对应货站（GHA）价目表里的免费仓期与逾期单价（及选填最低收费），立即测算滞仓风险并生成客户提醒话术。';
    }
  }

  function setVal(id, v) {
    var el = document.getElementById(id);
    if (el) {
      el.value = String(v);
      el.classList.remove('is-invalid');
    }
  }

  function readFieldNumber(id) {
    var el = document.getElementById(id);
    if (!el) return { raw: '', val: 0, empty: true, invalid: false, el: null };
    var raw = String(el.value == null ? '' : el.value).trim();
    if (raw === '') {
      el.classList.remove('is-invalid');
      return { raw: '', val: 0, empty: true, invalid: false, el: el };
    }
    var n = Number(raw);
    var bad = !isFinite(n) || n < 0;
    el.classList.toggle('is-invalid', bad);
    return { raw: raw, val: bad ? 0 : n, empty: false, invalid: bad, el: el };
  }

  function recalcStorage() {
    var a = byIata(state.storageAirport);
    var curEl = document.getElementById('ag-st-currency');
    var currency = curEl ? curEl.value : 'USD';

    var fCw = readFieldNumber('ag-st-cw');
    var fFree = readFieldNumber('ag-st-free-days');
    var fDwell = readFieldNumber('ag-st-dwell');
    var fRate1 = readFieldNumber('ag-st-rate1');
    var fMin = readFieldNumber('ag-st-min-fee');
    var fStep = readFieldNumber('ag-st-step-day');
    var fRate2 = readFieldNumber('ag-st-rate2');

    var outDays = document.getElementById('ag-out-days');
    var outTotal = document.getElementById('ag-out-total');
    var outUnit = document.getElementById('ag-out-unit');
    var outBreakdown = document.getElementById('ag-out-breakdown');
    var outScript = document.getElementById('ag-out-script');
    var copyBtn = document.getElementById('ag-copy-script');

    var hasNegativeOrNaN = fCw.invalid || fFree.invalid || fDwell.invalid || fRate1.invalid || fMin.invalid || fStep.invalid || fRate2.invalid || (!fCw.empty && fCw.val <= 0);
    if (!fCw.empty && fCw.val <= 0 && fCw.el) {
      fCw.el.classList.add('is-invalid');
    }

    if (hasNegativeOrNaN) {
      if (outDays) outDays.textContent = '—';
      if (outTotal) outTotal.textContent = '参数有误';
      if (outUnit) outUnit.textContent = '—';
      if (outBreakdown) {
        outBreakdown.setAttribute('role', 'alert');
        outBreakdown.innerHTML = '<strong>输入参数有误：</strong>计费重量须大于 0，且免仓天数、停留天数、逾期单价及最低收费均不能为负数，请修正标红字段。';
      }
      if (outScript) {
        outScript.value = '';
        outScript.placeholder = '请先修正左侧标红的异常输入项';
      }
      if (copyBtn) copyBtn.disabled = true;
      return;
    }

    if (outBreakdown) outBreakdown.removeAttribute('role');

    if (fCw.empty) {
      if (outDays) outDays.textContent = '—';
      if (outTotal) outTotal.textContent = '待补计费重';
      if (outUnit) outUnit.textContent = '—';
      if (outBreakdown) {
        outBreakdown.innerHTML = '请填写大于 0 的<strong>计费重 (kg)</strong> 后测算最终滞仓费。';
      }
      if (outScript) {
        outScript.value = '';
        outScript.placeholder = '请先填写大于 0 的计费重 (kg)，补齐后自动生成对客清关提醒话术';
      }
      if (copyBtn) copyBtn.disabled = true;
      return;
    }

    if (fFree.empty || fDwell.empty) {
      if (outDays) outDays.textContent = '—';
      if (outTotal) outTotal.textContent = '待补仓期天数';
      if (outUnit) outUnit.textContent = '—';
      if (outBreakdown) {
        outBreakdown.innerHTML = '请填写<strong>免费仓期</strong>与<strong>预计停留天数</strong>后测算计费天数。';
      }
      if (outScript) {
        outScript.value = '';
        outScript.placeholder = '请补齐免费仓期与预计停留天数';
      }
      if (copyBtn) copyBtn.disabled = true;
      return;
    }

    var cw = fCw.val;
    var freeDays = fFree.val;
    var dwellDays = fDwell.val;
    var rate1 = fRate1.val;
    var minFee = fMin.val;
    var stepDay = fStep.val;
    var rate2 = fRate2.val;

    var chargeableDays = Math.max(0, Math.ceil(dwellDays - freeDays));
    var tier1Days = chargeableDays;
    var tier2Days = 0;
    if (stepDay > 0 && rate2 > 0 && chargeableDays > stepDay) {
      tier1Days = stepDay;
      tier2Days = chargeableDays - stepDay;
    }

    if (outDays) outDays.textContent = chargeableDays + ' 天';

    // #11: 严格区分空白 (fRate1.empty)、负数 (已在上方 hasNegativeOrNaN 拦截) 与显式填写的 0
    if (chargeableDays > 0 && fRate1.empty) {
      if (outTotal) outTotal.textContent = '待填逾期单价';
      if (outUnit) outUnit.textContent = '—';
      if (outBreakdown) {
        outBreakdown.innerHTML = '当前预计产生 <strong>' + chargeableDays + ' 天</strong>逾期计费仓期；请在左侧填入该口岸对应货站（GHA）价目表的<strong>基础逾期单价（每 kg·天）</strong>后核算金额并生成对客话术。';
      }
      if (outScript) {
        outScript.value = '';
        outScript.placeholder = '请在左侧输入基础逾期单价（每 kg·天），避免未填费率误报账单';
      }
      if (copyBtn) copyBtn.disabled = true;
      return;
    }

    if (copyBtn) copyBtn.disabled = false;

    var weightFee = cw * (tier1Days * rate1 + tier2Days * rate2);
    var finalFee = chargeableDays > 0 ? Math.max(weightFee, minFee) : 0;
    var hitMin = chargeableDays > 0 && minFee > weightFee;

    if (outTotal) outTotal.textContent = currency + ' ' + fmtNum(finalFee, 2);
    if (outUnit) {
      var perKg = cw > 0 ? finalFee / cw : 0;
      outUnit.textContent = currency + ' ' + fmtNum(perKg, 2) + ' / kg';
    }

    var isVerifiedPort = Boolean(a && a.auditStatus === 'verified' && a.storageProfile);
    var isOfficialFreeDays = Boolean(isVerifiedPort && Number(a.storageProfile.freeDays) === freeDays);

    if (outBreakdown) {
      if (chargeableDays <= 0) {
        var freeSourceNote = isOfficialFreeDays
          ? ('当前货站参考免仓期（' + fmtNum(freeDays, 1) + ' 天）')
          : ('当前手填免仓期（' + fmtNum(freeDays, 1) + ' 天' + (isVerifiedPort ? '' : '，该口岸官方货站条款待核') + '）');
        outBreakdown.innerHTML = '预计停留 <strong>' + fmtNum(dwellDays, 1) + ' 天</strong>，未超过' + freeSourceNote + '，按当前输入口径<strong>暂不产生逾期仓储费</strong>。仍需核对交单货站免仓期起算节点（ATA vs RCF）及是否计入周末节假日。';
      } else {
        var detail = '预计产生 <strong>' + chargeableDays + ' 天</strong>计费仓期';
        if (tier2Days > 0) {
          detail += '（前 ' + tier1Days + ' 天 × ' + rate1 + ' + 后 ' + tier2Days + ' 天 × ' + rate2 + '）';
        } else {
          detail += '（' + tier1Days + ' 天 × ' + rate1 + ' ' + currency + '/kg·天）';
        }
        detail += '；按重测算为 ' + currency + ' ' + fmtNum(weightFee, 2);
        if (hitMin) {
          detail += '，<strong>触发最低收费 ' + currency + ' ' + fmtNum(minFee, 2) + '</strong>。';
        } else if (minFee > 0) {
          detail += '（高于最低收费 ' + currency + ' ' + fmtNum(minFee, 2) + '）。';
        } else {
          detail += '。';
        }
        outBreakdown.innerHTML = detail;
      }
    }

    if (outScript) {
      var portLabel = a ? (a.iata + '（' + a.nameZh + '）') : '目的港';
      if (chargeableDays <= 0) {
        var scriptFreeClause = isOfficialFreeDays
          ? ('按当前货站参考免仓期 ' + fmtNum(freeDays, 1) + ' 天测算')
          : ('按手填免仓期 ' + fmtNum(freeDays, 1) + ' 天测算（该口岸实际交单货站免仓期请以当日 GHA 价目表为准）');
        outScript.value =
          '【目的港提货免仓窗口提醒】目的港 ' + portLabel + ' 货重约 ' + fmtNum(cw, 0) + 'kg，' + scriptFreeClause + '，若在落地拆板后 ' + fmtNum(dwellDays, 1) + ' 天内完成清关提货，暂不产生逾期仓储费。建议航班起飞前备齐商业发票、装箱单、税号/POA 及预申报资料，并留意当地货站免仓期是否计入周末及节假日。';
      } else {
        outScript.value =
          '【目的港仓储风险提醒】目的港 ' + portLabel + ' 货重约 ' + fmtNum(cw, 0) + 'kg，按输入口径（免仓 ' + fmtNum(freeDays, 1) + ' 天，逾期 ' + rate1 + ' ' + currency + '/kg·天' +
          (tier2Days > 0 ? '，计费超 ' + stepDay + ' 天后阶梯 ' + rate2 + ' ' + currency + '/kg·天' : '') +
          (minFee > 0 ? '，最低收费 ' + currency + ' ' + fmtNum(minFee, 2) : '') +
          '），若因清关资料或预约延迟导致滞留 ' + fmtNum(dwellDays, 1) + ' 天（计费 ' + chargeableDays + ' 天），预计将产生约 ' + currency + ' ' + fmtNum(finalFee, 2) + ' 滞仓费。建议航班起飞前备齐商业发票、装箱单、税号/POA 及预申报信息，避免落地后被动产生高额仓储账单（具体以当地货站实际账单为准）。';
      }
    }
  }

  function renderAuditProtocol() {
    var listEl = document.getElementById('ag-protocol-grid');
    var queueEl = document.getElementById('ag-audit-queue-body');
    if (listEl) {
      listEl.innerHTML = SCHEMA.auditDimensions.map(function (dim) {
        return (
          '<article class="ag-proto-card">' +
            '<div class="ag-mod-title-row">' +
              '<span class="ag-mod-num">' + esc(dim.num) + '</span>' +
              '<h3>' + esc(dim.title) + '</h3>' +
            '</div>' +
            '<ul>' + dim.checklist.map(function (item) { return '<li>' + esc(item) + '</li>'; }).join('') + '</ul>' +
          '</article>'
        );
      }).join('');
    }
    if (queueEl) {
      queueEl.innerHTML = AIRPORTS.map(function (a) {
        return (
          '<tr>' +
            '<td><span class="ag-iata-pill">' + esc(a.iata) + '</span> <strong>' + esc(a.nameZh) + '</strong></td>' +
            '<td>' + esc(a.region) + ' / ' + esc(a.country) + '</td>' +
            '<td>' + esc(a.auditPriority || '排期中') + '</td>' +
            '<td>' + renderAuditBadge(a.auditStatus) + '</td>' +
            '<td>' + esc(a.verifiedDate || '—') + '</td>' +
            '<td><button type="button" class="ag-text-link" data-action="jump-airport" data-iata="' + esc(a.iata) + '">查看骨架 →</button></td>' +
          '</tr>'
        );
      }).join('');
    }
  }

  function setActiveTab(tabName) {
    state.activeTab = tabName;
    var buttons = document.querySelectorAll('.ag-tab-btn');
    for (var i = 0; i < buttons.length; i++) {
      var b = buttons[i];
      var match = b.getAttribute('data-tab') === tabName;
      b.classList.toggle('is-active', match);
      b.setAttribute('aria-selected', match ? 'true' : 'false');
    }
    var panels = document.querySelectorAll('.ag-panel');
    for (var j = 0; j < panels.length; j++) {
      var p = panels[j];
      p.hidden = p.getAttribute('data-panel') !== tabName;
    }
    if (tabName === 'compare') renderCompareSection();
    if (tabName === 'storage') {
      updateStorageAirportBanner();
      recalcStorage();
    }
  }

  function toggleComparePort(iata) {
    var code = String(iata || '').toUpperCase();
    var idx = state.comparePorts.indexOf(code);
    if (idx !== -1) {
      state.comparePorts.splice(idx, 1);
    } else {
      if (state.comparePorts.length >= 3) {
        state.comparePorts.shift();
      }
      state.comparePorts.push(code);
    }
    renderDirectoryCards();
    renderCompareSection();
  }

  function resetFilters() {
    state.query = '';
    state.region = '';
    state.auditFilter = '';
    state.tagFilter = '';
    var searchEl = document.getElementById('ag-search');
    if (searchEl) searchEl.value = '';
    var radios = document.querySelectorAll('input[name="ag-region"]');
    for (var i = 0; i < radios.length; i++) radios[i].checked = radios[i].value === '';
    var auditSel = document.getElementById('ag-audit-filter');
    if (auditSel) auditSel.value = '';
    var tagChips = document.querySelectorAll('.ag-tag-chip');
    for (var j = 0; j < tagChips.length; j++) tagChips[j].classList.toggle('is-active', tagChips[j].getAttribute('data-tag') === '');
    renderDirectoryCards();
  }

  function applyHash() {
    var raw = (window.location.hash || '').replace(/^#/, '');
    if (!raw) {
      state.unlistedIata = '';
      state.selectedIata = AIRPORTS.length ? AIRPORTS[0].iata : '';
      state.storageAirport = 'ORD';
      var defSel = document.getElementById('ag-storage-airport');
      if (defSel) defSel.value = 'ORD';
      setActiveTab('directory');
      return false;
    }
    var params = new URLSearchParams(raw);
    var airport = params.get('airport') || params.get('port') || params.get('q');
    var tab = params.get('tab');
    var ports = params.get('ports');
    var matchedAirport = false;
    state.unlistedIata = '';

    if (airport) {
      var cleanCode = airport.trim().toUpperCase();
      if (byIata(cleanCode)) {
        state.selectedIata = cleanCode;
        state.storageAirport = cleanCode;
        var storageSel = document.getElementById('ag-storage-airport');
        if (storageSel) storageSel.value = cleanCode;
        matchedAirport = true;
      } else if (/^[A-Z]{3}$/.test(cleanCode)) {
        state.unlistedIata = cleanCode;
        matchedAirport = true;
      }
    }
    if (ports) {
      var arr = ports.split(',').map(function (x) { return x.trim().toUpperCase(); }).filter(byIata).slice(0, 3);
      if (arr.length) state.comparePorts = arr;
    }
    if (tab && ['directory', 'compare', 'storage', 'protocol'].indexOf(tab) !== -1) {
      setActiveTab(tab);
    } else if (matchedAirport) {
      setActiveTab('directory');
    }
    return matchedAirport;
  }

  function bindEvents() {
    document.addEventListener('click', function (e) {
      var tabBtn = e.target.closest('.ag-tab-btn');
      if (tabBtn) {
        setActiveTab(tabBtn.getAttribute('data-tab'));
        return;
      }

      var actionBtn = e.target.closest('[data-action]');
      if (actionBtn) {
        var action = actionBtn.getAttribute('data-action');
        var iata = actionBtn.getAttribute('data-iata');
        if (action === 'select' && iata) {
          state.unlistedIata = '';
          state.selectedIata = iata;
          renderDirectoryCards();
          renderDetailPanel();
          var detail = document.getElementById('ag-detail-panel');
          if (detail) detail.scrollIntoView({ behavior: 'smooth', block: 'start' });
          return;
        }
        if (action === 'jump-airport' && iata && byIata(iata)) {
          state.selectedIata = iata;
          setActiveTab('directory');
          renderDirectoryCards();
          renderDetailPanel();
          var detail2 = document.getElementById('ag-detail-panel');
          if (detail2) detail2.scrollIntoView({ behavior: 'smooth', block: 'start' });
          return;
        }
        if (action === 'toggle-compare' && iata) {
          toggleComparePort(iata);
          return;
        }
      }

      var presetBtn = e.target.closest('[data-preset]');
      if (presetBtn) {
        var ports = presetBtn.getAttribute('data-preset').split(',').filter(byIata).slice(0, 3);
        if (ports.length) {
          state.comparePorts = ports;
          renderDirectoryCards();
          renderCompareSection();
        }
        return;
      }

      var pickBtn = e.target.closest('[data-compare-toggle]');
      if (pickBtn) {
        toggleComparePort(pickBtn.getAttribute('data-compare-toggle'));
        return;
      }

      var tagChip = e.target.closest('.ag-tag-chip');
      if (tagChip) {
        state.tagFilter = tagChip.getAttribute('data-tag') || '';
        var all = document.querySelectorAll('.ag-tag-chip');
        for (var i = 0; i < all.length; i++) {
          all[i].classList.toggle('is-active', all[i] === tagChip);
        }
        renderDirectoryCards();
      }
    });

    var searchEl = document.getElementById('ag-search');
    if (searchEl) {
      searchEl.addEventListener('input', function () {
        state.query = searchEl.value;
        renderDirectoryCards();
      });
    }

    var regionRadios = document.querySelectorAll('input[name="ag-region"]');
    for (var i = 0; i < regionRadios.length; i++) {
      regionRadios[i].addEventListener('change', function (ev) {
        if (ev.target.checked) {
          state.region = ev.target.value;
          renderDirectoryCards();
        }
      });
    }

    var auditSel = document.getElementById('ag-audit-filter');
    if (auditSel) {
      auditSel.addEventListener('change', function () {
        state.auditFilter = auditSel.value;
        renderDirectoryCards();
      });
    }

    var storageSel = document.getElementById('ag-storage-airport');
    if (storageSel) {
      storageSel.addEventListener('change', function () {
        state.storageAirport = storageSel.value;
        updateStorageAirportBanner();
        recalcStorage();
      });
    }

    var storageInputs = ['ag-st-currency', 'ag-st-cw', 'ag-st-dwell', 'ag-st-free-days', 'ag-st-rate1', 'ag-st-step-day', 'ag-st-rate2', 'ag-st-min-fee'];
    storageInputs.forEach(function (id) {
      var el = document.getElementById(id);
      if (el) {
        el.addEventListener('input', recalcStorage);
        el.addEventListener('change', recalcStorage);
      }
    });

    var copyScriptBtn = document.getElementById('ag-copy-script');
    if (copyScriptBtn) {
      copyScriptBtn.addEventListener('click', function () {
        var ta = document.getElementById('ag-out-script');
        if (!ta) return;
        copyText(ta.value, function (ok) {
          flashBtn(copyScriptBtn, ok ? '已复制提醒话术' : '复制失败');
        });
      });
    }

    var copyCmpBtn = document.getElementById('ag-copy-compare');
    if (copyCmpBtn) {
      copyCmpBtn.addEventListener('click', function () {
        var items = state.comparePorts.map(byIata).filter(Boolean);
        var txt = '【机场地面同屏对比】' + items.map(function (x) { return x.iata + ' ' + x.nameZh; }).join(' vs ') + '\n\n' +
          items.map(buildBriefText).join('\n--------------------\n');
        copyText(txt, function (ok) {
          flashBtn(copyCmpBtn, ok ? '已复制对比摘要' : '复制失败');
        });
      });
    }

    window.addEventListener('hashchange', function () {
      var jumped = applyHash();
      renderDirectoryCards();
      renderDetailPanel();
      renderCompareSection();
      updateStorageAirportBanner();
      recalcStorage();
      if (jumped && state.activeTab === 'directory') {
        var detail = document.getElementById('ag-detail-panel');
        if (detail) detail.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    });
  }

  function initMobileSiteNav() {
    var nav = document.querySelector('.site-nav');
    if (!nav || nav.dataset.navReady) return;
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

  function init() {
    initMobileSiteNav();
    renderKpis();
    var hasInitialHash = Boolean((window.location.hash || '').replace(/^#/, ''));
    var jumped = hasInitialHash ? applyHash() : false;
    populateStorageSelect();
    if (hasInitialHash && byIata(state.storageAirport)) {
      var stSel = document.getElementById('ag-storage-airport');
      if (stSel) stSel.value = state.storageAirport;
    }
    renderDirectoryCards();
    renderDetailPanel();
    renderCompareSection();
    renderAuditProtocol();
    updateStorageAirportBanner();
    recalcStorage();
    bindEvents();
    if (jumped && state.activeTab === 'directory') {
      window.setTimeout(function () {
        var detail = document.getElementById('ag-detail-panel');
        if (detail) detail.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 60);
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
