(function () {
  'use strict';

  const notes = Array.isArray(window.NOTES_DATA) ? window.NOTES_DATA : [];
  const defaultTitle = document.title;
  const el = (tag, text, className) => {
    const node = document.createElement(tag);
    if (text !== undefined) node.textContent = text;
    if (className) node.className = className;
    return node;
  };

  const totals = new Map();
  const endpoint = '/api/note-readers';
  function paint(node) {
    const n = totals.get(node.dataset.readers);
    if (n === undefined) return;
    node.textContent = n.toLocaleString('zh-CN') + ' 人浏览';
    node.hidden = false;
  }
  function badge(id) {
    const node = el('small', '', 'note-readers');
    node.hidden = true;
    node.dataset.readers = id;
    node.title = '自 2026 年 12 月 29 日起，同一浏览器每篇计一次';
    paint(node);
    return node;
  }
  async function refresh(options) {
    try {
      const r = await fetch(endpoint, options);
      if (!r.ok) return false;
      const data = await r.json();
      for (const [id,n] of Object.entries(data)) {
        if (Number.isSafeInteger(n) && n >= 0) totals.set(id, Math.max(n, totals.get(id) || 0));
      }
      document.querySelectorAll('[data-readers]').forEach(paint);
      return true;
    } catch { return false; }
  }
  async function countReader(id) {
    try {
      if (navigator.webdriver || localStorage.getItem('umami.disabled') === '1' ||
          !['fengruizhi.cc','www.fengruizhi.cc'].includes(location.hostname)) return;
      const key = 'frz.read.v1.' + id;
      let token = localStorage.getItem(key);
      if (token?.startsWith('ok:')) return;
      if (!token) {
        token = crypto.randomUUID().replace(/-/g,'');
        localStorage.setItem(key,token);
      }
      if (await refresh({method:'POST',headers:{'Content-Type':'application/json'},
          body:JSON.stringify({id,token}),keepalive:true})) localStorage.setItem(key,'ok:'+token);
    } catch { /* No persistent storage, skip counting. */ }
  }
  refresh();

  function extractBlockSearchText(block) {
    if (!block) return '';
    const parts = [];
    if (block.text) parts.push(block.text);
    if (block.title) parts.push(block.title);
    if (block.caption) parts.push(block.caption);
    if (block.alt) parts.push(block.alt);
    if (Array.isArray(block.images)) {
      block.images.forEach(im => {
        if (im && im.caption) parts.push(im.caption);
        if (im && im.alt) parts.push(im.alt);
      });
    }
    if (Array.isArray(block.headers)) parts.push(block.headers.join(' '));
    if (Array.isArray(block.rows)) {
      block.rows.forEach(row => {
        if (Array.isArray(row)) parts.push(row.join(' '));
      });
    }
    if (Array.isArray(block.items)) {
      block.items.forEach(it => {
        if (typeof it === 'string') parts.push(it);
        else if (it && typeof it === 'object') {
          if (it.lead) parts.push(it.lead);
          if (it.text) parts.push(it.text);
        }
      });
    }
    if (Array.isArray(block.blocks)) {
      block.blocks.forEach(child => parts.push(extractBlockSearchText(child)));
    }
    return parts.join(' ');
  }

  function isBlankTargetHref(href) {
    return /^https?:\/\//i.test(href) || /\.pdf($|[?#])/i.test(href);
  }

  function applyLinkAttrs(anchor, href, downloadName) {
    anchor.href = href;
    if (downloadName) {
      anchor.setAttribute('download', downloadName === true ? '' : String(downloadName));
    } else if (isBlankTargetHref(href)) {
      anchor.target = '_blank';
      anchor.rel = 'noopener noreferrer';
    }
  }

  function buildEmptyState(isFiltered) {
    const box = el('div', undefined, 'ledger-empty');
    if (isFiltered) {
      box.append(
        el('h3', '未找到匹配的笔记'),
        el('p', '请尝试更换关键词，或切换至「全部分类」查看。')
      );
      return box;
    }
    box.append(
      el('h3', '笔记栏目已就绪，新篇目整理归档中'),
      el('p', '旧版栏目内容已清空。后续公开发布的航线运力拆解、口岸实操复盘与市场手记将统一在此沉淀。')
    );
    const list = el('ul', undefined, 'ledger-tracks');
    [
      ['航线与运力', '记录核心货带出港航点、全货机与宽体客机腹舱结构变化。'],
      ['口岸实操', '梳理交仓标准、安检尺寸限制、报关衔接与异常单处置细节。'],
      ['市场观察', '沉淀跨航季运力节奏、清关政策变动与一线业务方法论。']
    ].forEach(([title, desc]) => {
      const li = document.createElement('li');
      li.append(el('strong', title), el('span', desc));
      list.append(li);
    });
    box.append(list);
    return box;
  }

  let savedArchiveState = {
    cat: '',
    query: '',
    scrollY: 0,
    fromArchive: false
  };

  function renderNoteRow(item, linkPrefix, extraParams) {
    const link = el('a', undefined, 'note-row');
    const hp = new URLSearchParams();
    hp.set('note', item.id);
    if (extraParams && extraParams.cat) hp.set('cat', extraParams.cat);
    if (extraParams && extraParams.q) hp.set('q', extraParams.q);
    link.href = `${linkPrefix}#${hp.toString()}`;
    if (extraParams && extraParams.trackArchive) {
      link.addEventListener('click', () => {
        savedArchiveState = {
          cat: getSelectedCategory(),
          query: (document.getElementById('note-search')?.value || '').trim(),
          scrollY: window.scrollY || 0,
          fromArchive: true
        };
      });
    }
    link.append(
      el('p', `${item.date || ''} · ${item.category || '笔记'}`, 'note-row-meta'),
      el('h3', item.title || '未命名笔记'),
      el('p', item.summary || ''), badge(item.id)
    );
    return link;
  }

  // Homepage preview mount
  const homeMount = document.getElementById('home-notes-list');
  if (homeMount) {
    homeMount.replaceChildren();
    if (!notes.length) {
      homeMount.append(buildEmptyState(false));
    } else {
      const ledger = el('div', undefined, 'notes-ledger');
      notes.slice(0, 4).forEach(item => ledger.append(renderNoteRow(item, 'notes.html')));
      homeMount.append(ledger);
    }
  }

  // Dedicated notes archive & reader page mount
  const archiveView = document.getElementById('notes-archive-view');
  const readerView = document.getElementById('notes-reader-view');
  const listMount = document.getElementById('notes-list');
  if (!archiveView || !listMount) return;

  function getSelectedCategory() {
    const checked = document.querySelector('input[name="note-category"]:checked');
    return checked ? checked.value : '';
  }

  function renderArchive() {
    const rawQuery = (document.getElementById('note-search')?.value || '').trim().toLowerCase();
    const tokens = rawQuery ? rawQuery.split(/\s+/).filter(Boolean) : [];
    const category = getSelectedCategory();
    const filtered = notes.filter(item => {
      const matchCategory = !category || item.category === category;
      const bodyText = Array.isArray(item.blocks)
        ? item.blocks.map(extractBlockSearchText).join(' ')
        : '';
      const airportsText = Array.isArray(item.airports) ? item.airports.join(' ') : '';
      const tagsText = Array.isArray(item.tags) ? item.tags.join(' ') : '';
      const haystack = [item.title, item.summary, item.category, item.date, airportsText, tagsText, bodyText].join(' ').toLowerCase();
      const matchQuery = !tokens.length || tokens.every(tok => haystack.includes(tok));
      return matchCategory && matchQuery;
    });

    listMount.replaceChildren();
    if (!notes.length) {
      listMount.append(buildEmptyState(false));
      return;
    }
    if (!filtered.length) {
      listMount.append(buildEmptyState(true));
      return;
    }
    const ledger = el('div', undefined, 'notes-ledger');
    const rawQ = (document.getElementById('note-search')?.value || '').trim();
    filtered.forEach(item => ledger.append(renderNoteRow(item, 'notes.html', { cat: category, q: rawQ, trackArchive: true })));
    listMount.append(ledger);
  }

  function appendBlock(body, block) {
    if (!block) return;
    if (block.type === 'h2' && block.text) {
      body.append(el('h2', block.text));
      return;
    }
    if (block.type === 'link' && block.text && block.href) {
      const wrap = el('p', undefined, 'reader-cta-wrap');
      const cta = el('a', block.text, 'reader-cta');
      applyLinkAttrs(cta, block.href, block.download);
      wrap.append(cta);
      body.append(wrap);
      return;
    }
    if (block.type === 'links' && Array.isArray(block.items) && block.items.length) {
      const row = el('div', undefined, 'reader-cta-row');
      block.items.forEach(item => {
        if (!item || !item.text || !item.href) return;
        const cls = item.variant === 'secondary' ? 'reader-cta is-secondary' : 'reader-cta';
        const cta = el('a', item.text, cls);
        applyLinkAttrs(cta, item.href, item.download);
        row.append(cta);
      });
      if (row.childNodes.length) body.append(row);
      return;
    }
    if (block.type === 'details' && Array.isArray(block.blocks) && block.blocks.length) {
      const details = document.createElement('details');
      details.className = 'reader-details';
      const summary = document.createElement('summary');
      summary.textContent = block.title || '展开阅读全文';
      details.append(summary);
      const inner = el('div', undefined, 'reader-details-body');
      block.blocks.forEach(child => appendBlock(inner, child));
      details.append(inner);
      body.append(details);
      return;
    }
    if (block.type === 'list' && Array.isArray(block.items) && block.items.length) {
      const list = el(block.ordered ? 'ol' : 'ul', undefined, 'reader-list');
      block.items.forEach(item => {
        const li = document.createElement('li');
        if (typeof item === 'string') {
          li.textContent = item;
        } else if (item && typeof item === 'object') {
          if (item.lead) li.append(el('strong', item.lead));
          if (item.text) li.append(document.createTextNode(item.text));
        }
        list.append(li);
      });
      body.append(list);
      return;
    }
    if (block.type === 'table' && Array.isArray(block.headers) && Array.isArray(block.rows)) {
      const wrap = el('div', undefined, 'reader-table-wrap');
      const table = el('table', undefined, 'reader-table');
      if (block.headers.length >= 5) {
        wrap.classList.add('is-wide-table');
        table.classList.add('is-wide-table');
      } else if (block.compact || (block.headers.length <= 3 && block.rows.every(r => Array.isArray(r) && r.every(c => String(c || '').length <= 14)))) {
        table.style.minWidth = '0';
      }
      const appendMultiline = (cellNode, raw) => {
        const lines = String(raw ?? '').split('\n');
        lines.forEach((ln, idx) => {
          if (idx > 0) cellNode.append(document.createElement('br'));
          const isEn = idx === lines.length - 1 && lines.length > 1 && /^[A-Za-z0-9("'≥(]/.test(ln.trim());
          if (isEn) {
            const sub = el('span', ln, 'reader-cell-sub');
            cellNode.append(sub);
          } else {
            cellNode.append(document.createTextNode(ln));
          }
        });
      };

      const thead = document.createElement('thead');
      const headTr = document.createElement('tr');
      block.headers.forEach(h => {
        const th = document.createElement('th');
        appendMultiline(th, h);
        headTr.append(th);
      });
      thead.append(headTr);
      table.append(thead);

      const tbody = document.createElement('tbody');
      block.rows.forEach(r => {
        if (!Array.isArray(r)) return;
        const tr = document.createElement('tr');
        r.forEach(cell => {
          const td = document.createElement('td');
          appendMultiline(td, cell);
          tr.append(td);
        });
        tbody.append(tr);
      });
      table.append(tbody);
      wrap.append(table);
      body.append(wrap);
      return;
    }
    if (block.type === 'callout') {
      const tone = block.tone === 'danger' ? 'is-danger' : (block.tone === 'warn' ? 'is-warn' : 'is-info');
      const box = el('div', undefined, `reader-callout ${tone}`);
      if (block.title) box.append(el('p', block.title, 'reader-callout-title'));
      if (block.text) box.append(el('p', block.text, 'reader-callout-text'));
      if (Array.isArray(block.items) && block.items.length) {
        const ul = el('ul', undefined, 'reader-callout-list');
        block.items.forEach(it => ul.append(el('li', typeof it === 'string' ? it : (it.text || ''))));
        box.append(ul);
      }
      body.append(box);
      return;
    }
    if ((block.type === 'image' || block.type === 'figure') && block.src) {
      const fig = el('figure', undefined, 'reader-figure');
      const img = document.createElement('img');
      img.src = block.src;
      img.alt = block.alt || block.caption || '';
      if (block.width) img.width = block.width;
      if (block.height) img.height = block.height;
      img.loading = 'lazy';
      img.decoding = 'async';
      fig.append(img);
      if (block.caption) {
        fig.append(el('figcaption', block.caption, 'reader-figcaption'));
      }
      body.append(fig);
      return;
    }
    if (block.type === 'gallery' && Array.isArray(block.images) && block.images.length) {
      const toneCls = block.tone === 'reject' ? 'is-reject' : (block.tone === 'accept' ? 'is-accept' : '');
      const panel = el('div', undefined, `reader-gallery ${toneCls}`.trim());
      if (block.title) {
        const head = el('div', undefined, 'reader-gallery-head');
        if (block.badge) head.append(el('span', block.badge, 'reader-gallery-icon'));
        head.append(el('strong', block.title));
        panel.append(head);
      }
      const grid = el('div', undefined, `reader-gallery-grid cols-${Math.min(block.cols || block.images.length, 3)}`);
      block.images.forEach(item => {
        if (!item || !item.src) return;
        const card = el('figure', undefined, item.tall ? 'reader-gallery-item is-tall' : 'reader-gallery-item');
        const frame = el('div', undefined, 'reader-gallery-frame');
        const img = document.createElement('img');
        img.src = item.src;
        img.alt = item.alt || item.caption || block.title || '';
        if (item.width) img.width = item.width;
        if (item.height) img.height = item.height;
        img.loading = 'lazy';
        img.decoding = 'async';
        frame.append(img);
        if (block.badge) {
          frame.append(el('span', block.badge, 'reader-corner-mark'));
        }
        card.append(frame);
        if (item.caption) {
          card.append(el('figcaption', item.caption, 'reader-gallery-cap'));
        }
        grid.append(card);
      });
      panel.append(grid);
      body.append(panel);
      return;
    }
    if (block.text) {
      body.append(el('p', block.text));
    }
  }

  function renderReader(noteId, catParam, qParam) {
    const target = notes.find(item => item.id === noteId);
    if (!target || !readerView) {
      if (readerView) readerView.hidden = true;
      archiveView.hidden = false;
      document.title = defaultTitle;
      renderArchive();
      return;
    }
    archiveView.hidden = true;
    readerView.hidden = false;
    readerView.replaceChildren();
    document.title = `${target.title || '实务笔记'}｜冯瑞智`;

    const returnCat = catParam || (savedArchiveState.fromArchive ? savedArchiveState.cat : '');
    const returnQuery = qParam || (savedArchiveState.fromArchive ? savedArchiveState.query : '');
    const backHp = new URLSearchParams();
    if (returnCat) backHp.set('cat', returnCat);
    if (returnQuery) backHp.set('q', returnQuery);
    const backHash = backHp.toString() ? `#${backHp.toString()}` : '';

    const back = el('a', '← 返回笔记列表', 'reader-back');
    back.href = backHash || (window.location.pathname + window.location.search);
    back.addEventListener('click', event => {
      event.preventDefault();
      const restoreY = savedArchiveState.fromArchive ? savedArchiveState.scrollY : 0;
      const shouldRestoreScroll = savedArchiveState.fromArchive;
      savedArchiveState.fromArchive = false;
      history.pushState('', defaultTitle, window.location.pathname + window.location.search + backHash);
      syncRoute(shouldRestoreScroll ? restoreY : null);
    });

    const meta = el('p', `${target.date || ''} · ${target.category || '笔记'}`, 'reader-meta');
    const title = document.createElement('h1');
    const rawTitle = target.title || '';
    const phraseRe = /(202[0-9]|国内|货航|固定|舱位：?|燃油|联动|锚点|对齐|实运|比价|宽体|腹舱|整板|航线|运力|国际|出口|干线|定价)/g;
    let lastIdx = 0;
    let m;
    while ((m = phraseRe.exec(rawTitle)) !== null) {
      if (m.index > lastIdx) {
        title.append(document.createTextNode(rawTitle.slice(lastIdx, m.index)));
      }
      title.append(el('span', m[0], 'h1-phrase'));
      lastIdx = phraseRe.lastIndex;
    }
    if (lastIdx < rawTitle.length) {
      title.append(document.createTextNode(rawTitle.slice(lastIdx)));
    }
    const body = el('div', undefined, 'reader-body');

    (Array.isArray(target.blocks) ? target.blocks : []).forEach(block => appendBlock(body, block));

    readerView.append(back, meta, title, badge(target.id), body);
    const record = () => {
      if (readerView.contains(title) && !readerView.hidden) countReader(target.id);
    };
    if (document.hidden) document.addEventListener('visibilitychange', record, {once:true});
    else record();
    window.scrollTo({ top: 0, behavior: 'auto' });
  }

  function syncRoute(restoreScrollY) {
    const rawHash = (window.location.hash || '').replace(/^#/, '');
    let noteId = '';
    let catParam = '';
    let qParam = '';
    if (rawHash) {
      try {
        const hp = new URLSearchParams(rawHash);
        noteId = (hp.get('note') || '').trim();
        catParam = (hp.get('cat') || '').trim();
        qParam = (hp.get('q') || '').trim();
      } catch {
        const match = rawHash.match(/(?:^|&)note=([^&]+)/);
        noteId = match ? decodeURIComponent(match[1]).trim() : '';
        const cMatch = rawHash.match(/(?:^|&)cat=([^&]+)/);
        catParam = cMatch ? decodeURIComponent(cMatch[1]).trim() : '';
        const qMatch = rawHash.match(/(?:^|&)q=([^&]+)/);
        qParam = qMatch ? decodeURIComponent(qMatch[1]).trim() : '';
      }
    }
    if (noteId) {
      renderReader(noteId, catParam, qParam);
    } else {
      document.querySelectorAll('input[name="note-category"]').forEach(r => {
        r.checked = catParam ? (r.value === catParam) : (r.value === '');
      });
      const searchInp = document.getElementById('note-search');
      if (searchInp && (qParam || !rawHash)) {
        searchInp.value = qParam;
      }
      if (readerView) readerView.hidden = true;
      archiveView.hidden = false;
      document.title = defaultTitle;
      renderArchive();
      if (typeof restoreScrollY === 'number' && restoreScrollY > 0) {
        requestAnimationFrame(() => window.scrollTo({ top: restoreScrollY, behavior: 'auto' }));
      }
    }
  }

  function syncCategoryHash() {
    const category = getSelectedCategory();
    const q = (document.getElementById('note-search')?.value || '').trim();
    const hp = new URLSearchParams();
    if (category) hp.set('cat', category);
    if (q) hp.set('q', q);
    const nextHash = hp.toString() ? `#${hp.toString()}` : '';
    const nextUrl = window.location.pathname + window.location.search + nextHash;
    if (window.location.hash !== nextHash) {
      try {
        history.replaceState(null, '', nextUrl);
      } catch {}
    }
  }

  document.querySelectorAll('input[name="note-category"]').forEach(radio => {
    radio.addEventListener('change', () => {
      syncCategoryHash();
      renderArchive();
    });
  });
  document.getElementById('note-search')?.addEventListener('input', () => {
    syncCategoryHash();
    renderArchive();
  });
  window.addEventListener('hashchange', () => syncRoute(null));

  function syncSiteNavCenter() {
    const nav = document.querySelector('.site-nav');
    if (!nav) return;
    const active = nav.querySelector('[aria-current="page"]');
    if (active && nav.scrollWidth > nav.clientWidth + 4) {
      nav.scrollLeft = Math.max(0, active.offsetLeft - (nav.clientWidth - active.offsetWidth) / 2);
    }
    const updateEnd = () => nav.classList.toggle('is-at-end', nav.scrollWidth <= nav.clientWidth + 3 || nav.scrollLeft + nav.clientWidth >= nav.scrollWidth - 4);
    nav.addEventListener('scroll', updateEnd, { passive: true });
    updateEnd();
  }

  syncRoute();
  syncSiteNavCenter();
})();
