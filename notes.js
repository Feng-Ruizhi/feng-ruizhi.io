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

  function renderNoteRow(item, linkPrefix) {
    const link = el('a', undefined, 'note-row');
    link.href = `${linkPrefix}#note=${encodeURIComponent(item.id)}`;
    link.append(
      el('p', `${item.date || ''} · ${item.category || '笔记'}`, 'note-row-meta'),
      el('h3', item.title || '未命名笔记'),
      el('p', item.summary || '')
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
        ? item.blocks.map(b => (b && b.text) ? b.text : '').join(' ')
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
    filtered.forEach(item => ledger.append(renderNoteRow(item, 'notes.html')));
    listMount.append(ledger);
  }

  function renderReader(noteId) {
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

    const back = el('a', '← 返回笔记列表', 'reader-back');
    back.href = '#';
    back.addEventListener('click', event => {
      event.preventDefault();
      history.pushState('', defaultTitle, window.location.pathname + window.location.search);
      syncRoute();
    });

    const meta = el('p', `${target.date || ''} · ${target.category || '笔记'}`, 'reader-meta');
    const title = el('h1', target.title || '');
    const body = el('div', undefined, 'reader-body');

    (Array.isArray(target.blocks) ? target.blocks : []).forEach(block => {
      if (!block || !block.text) return;
      if (block.type === 'h2') {
        body.append(el('h2', block.text));
      } else if (block.type === 'link' && block.href) {
        const wrap = el('p', undefined, 'reader-cta-wrap');
        const cta = el('a', block.text, 'reader-cta');
        cta.href = block.href;
        wrap.append(cta);
        body.append(wrap);
      } else {
        body.append(el('p', block.text));
      }
    });

    readerView.append(back, meta, title, body);
    window.scrollTo({ top: 0, behavior: 'auto' });
  }

  function syncRoute() {
    const rawHash = (window.location.hash || '').replace(/^#/, '');
    let noteId = '';
    let catParam = '';
    if (rawHash) {
      try {
        const hp = new URLSearchParams(rawHash);
        noteId = (hp.get('note') || '').trim();
        catParam = (hp.get('cat') || '').trim();
      } catch {
        const match = rawHash.match(/(?:^|&)note=([^&]+)/);
        noteId = match ? decodeURIComponent(match[1]).trim() : '';
        const cMatch = rawHash.match(/(?:^|&)cat=([^&]+)/);
        catParam = cMatch ? decodeURIComponent(cMatch[1]).trim() : '';
      }
    }
    if (noteId) {
      renderReader(noteId);
    } else {
      if (catParam) {
        document.querySelectorAll('input[name="note-category"]').forEach(r => {
          if (r.value === catParam) r.checked = true;
        });
      }
      if (readerView) readerView.hidden = true;
      archiveView.hidden = false;
      document.title = defaultTitle;
      renderArchive();
    }
  }

  document.querySelectorAll('input[name="note-category"]').forEach(radio => {
    radio.addEventListener('change', renderArchive);
  });
  document.getElementById('note-search')?.addEventListener('input', renderArchive);
  window.addEventListener('hashchange', syncRoute);

  function syncSiteNavCenter() {
    const nav = document.querySelector('.site-nav');
    if (!nav) return;
    const active = nav.querySelector('[aria-current="page"]');
    if (active && nav.scrollWidth > nav.clientWidth + 4) {
      nav.scrollLeft = Math.max(0, active.offsetLeft - (nav.clientWidth - active.offsetWidth) / 2);
    }
    const updateEnd = () => nav.classList.toggle('is-scrolled-end', nav.scrollLeft + nav.clientWidth >= nav.scrollWidth - 6);
    nav.addEventListener('scroll', updateEnd, { passive: true });
    updateEnd();
  }

  syncRoute();
  syncSiteNavCenter();
})();
