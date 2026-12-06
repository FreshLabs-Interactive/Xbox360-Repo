/* FreshLabs store front-end. Reads data/apps.json (built by scripts/build-apps.mjs). */
(() => {
  'use strict';

  const $ = (s, el = document) => el.querySelector(s);
  const state = { data: null, apps: [], category: 'All', query: '', sort: 'updated' };

  // ---------- helpers ----------
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  function fmtBytes(n) {
    if (!n && n !== 0) return '';
    const u = ['B', 'KB', 'MB', 'GB'];
    let i = 0;
    while (n >= 1024 && i < u.length - 1) { n /= 1024; i++; }
    return `${n >= 10 || i === 0 ? Math.round(n) : n.toFixed(1)} ${u[i]}`;
  }
  function fmtCount(n) {
    n = n || 0;
    if (n >= 1e6) return (n / 1e6).toFixed(n >= 1e7 ? 0 : 1).replace(/\.0$/, '') + 'M';
    if (n >= 1e3) return (n / 1e3).toFixed(n >= 1e4 ? 0 : 1).replace(/\.0$/, '') + 'k';
    return String(n);
  }
  function timeAgo(iso) {
    if (!iso) return '';
    const s = (Date.now() - new Date(iso)) / 1000;
    const steps = [[60, 'second'], [60, 'minute'], [24, 'hour'], [7, 'day'], [4.345, 'week'], [12, 'month'], [Infinity, 'year']];
    let v = s;
    for (const [div, unit] of steps) {
      if (Math.abs(v) < div) {
        const r = Math.max(1, Math.round(v));
        return unit === 'second' ? 'just now' : `${r} ${unit}${r === 1 ? '' : 's'} ago`;
      }
      v /= div;
    }
    return '';
  }
  const fmtDate = (iso) => iso ? new Date(iso).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' }) : '';
  const isNew = (app) => {
    const days = state.data?.site?.newBadgeDays ?? 21;
    return app.release && (Date.now() - new Date(app.release.publishedAt)) / 864e5 <= days;
  };

  function hash(str) { let h = 0; for (const c of str) h = (h * 31 + c.charCodeAt(0)) | 0; return Math.abs(h); }
  const GRADIENTS = [
    ['#5dc21e', '#0d6b0d'], ['#2fb8a0', '#0b5a55'], ['#3c8dde', '#173f7a'], ['#8d6bdc', '#3b2477'],
    ['#e0663c', '#7a2412'], ['#e2b13a', '#7a5410'], ['#d84f8c', '#6e1b45'], ['#56c7e0', '#14566b'],
  ];
  function iconHtml(app) {
    if (app.icon) {
      return `<span class="icon"><img src="${esc(app.icon)}" alt="" loading="lazy" onerror="this.parentNode.replaceWith(window.__genIcon(${esc(JSON.stringify(app.name))}))"></span>`;
    }
    return genIconHtml(app.name);
  }
  function genIconHtml(name) {
    const [a, b] = GRADIENTS[hash(name) % GRADIENTS.length];
    const initials = name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join('').toUpperCase() || '?';
    return `<span class="icon gen" style="background:linear-gradient(140deg,${a},${b})">${esc(initials)}</span>`;
  }
  window.__genIcon = (name) => { const t = document.createElement('template'); t.innerHTML = genIconHtml(name); return t.content.firstChild; };

  const primary = (app) => app.release && app.release.assets?.length ? app.release.assets[Math.max(0, app.release.primaryAsset ?? 0)] : null;
  const downloadUrl = (app) => primary(app)?.url || app.downloadUrl || null;

  const ICONS = {
    download: '<svg viewBox="0 0 24 24"><path d="M12 4v11m0 0-4.5-4.5M12 15l4.5-4.5M5 19h14"/></svg>',
    github: '<svg viewBox="0 0 24 24"><path d="M9 19c-4.3 1.4-4.3-2.5-6-3m12 5v-3.5c0-1 .1-1.4-.5-2 2.8-.3 5.5-1.4 5.5-6a4.6 4.6 0 0 0-1.3-3.2 4.2 4.2 0 0 0-.1-3.2s-1.1-.3-3.5 1.3a12.3 12.3 0 0 0-6.2 0C6.5 2.8 5.4 3.1 5.4 3.1a4.2 4.2 0 0 0-.1 3.2A4.6 4.6 0 0 0 4 9.5c0 4.6 2.7 5.7 5.5 6-.6.6-.6 1.2-.5 2V21"/></svg>',
    clock: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>',
    arrow: '<svg viewBox="0 0 24 24"><path d="M12 4v11m0 0-4.5-4.5M12 15l4.5-4.5"/></svg>',
    tag: '<svg viewBox="0 0 24 24"><path d="M20 12 12 20 4 12V4h8z"/><circle cx="8.5" cy="8.5" r="1.2"/></svg>',
    link: '<svg viewBox="0 0 24 24"><path d="M10 14a5 5 0 0 0 7 0l3-3a5 5 0 0 0-7-7l-1 1M14 10a5 5 0 0 0-7 0l-3 3a5 5 0 0 0 7 7l1-1"/></svg>',
  };

  function downloadButton(app, cls = '') {
    const url = downloadUrl(app);
    const a = primary(app);
    if (!url) {
      return `<a class="btn btn-ghost ${cls}" href="${esc(app.releasesUrl || app.repoUrl || '#')}" target="_blank" rel="noopener" data-stop>Coming soon</a>`;
    }
    const size = a?.size ? ` <small>${fmtBytes(a.size)}</small>` : '';
    return `<a class="btn btn-primary ${cls}" href="${esc(url)}" data-stop data-dl="${esc(app.id)}">${ICONS.download}Download${size}</a>`;
  }

  // ---------- render ----------
  function renderSite() {
    const s = state.data.site || {};
    if (s.title) { $('#siteTitle').textContent = s.title; $('#footerTitle').textContent = s.title; }
    if (s.subtitle) $('#siteSubtitle').textContent = s.subtitle;
    if (s.tagline) $('#tagline').textContent = s.tagline;
    document.title = [s.title, s.subtitle].filter(Boolean).join(' · ') || document.title;
    const nav = $('#topLinks');
    for (const l of s.links || []) {
      const a = document.createElement('a');
      a.href = l.url; a.textContent = l.label; a.target = '_blank'; a.rel = 'noopener';
      nav.appendChild(a);
    }
    const apps = state.apps;
    $('#statApps').textContent = apps.length;
    $('#statDownloads').textContent = fmtCount(apps.reduce((n, a) => n + (a.totalDownloads || 0), 0));
    const latest = apps.map((a) => a.updatedAt).filter(Boolean).sort().pop();
    $('#statUpdated').textContent = latest ? timeAgo(latest).replace(' ago', '') : '–';
    if (state.data.generatedAt) $('#generated').textContent = `List refreshed ${timeAgo(state.data.generatedAt)}`;
  }

  function renderSpotlight() {
    const el = $('#spotlight');
    const pool = state.apps.filter((a) => a.featured);
    pool.sort((a, b) => (a.order ?? 999) - (b.order ?? 999));
    const app = pool[0] || state.apps.find((a) => a.release);
    if (!app) { el.hidden = true; return; }
    const label = app.featured ? 'Featured' : 'Latest release';
    el.hidden = false;
    el.classList.toggle('has-banner', !!app.banner);
    el.style.backgroundImage = app.banner
      ? `linear-gradient(90deg, rgba(10,18,12,.95) 25%, rgba(10,18,12,.55)), url("${app.banner.replace(/"/g, '%22')}")`
      : '';
    el.innerHTML = `
      ${iconHtml(app)}
      <div>
        <span class="spot-label">${label}</span>
        <h2>${esc(app.name)}</h2>
        <p>${esc(app.tagline)}</p>
        <div class="card-meta">
          ${app.release ? `<span>${ICONS.tag}${esc(app.release.tag)}</span>` : ''}
          ${app.updatedAt ? `<span>${ICONS.clock}${timeAgo(app.updatedAt)}</span>` : ''}
          <span>${ICONS.arrow}${fmtCount(app.totalDownloads)} downloads</span>
        </div>
      </div>
      <div class="spot-actions">
        ${downloadButton(app)}
        <button class="btn btn-ghost" type="button">View details</button>
      </div>`;
    el.onclick = (e) => { if (!e.target.closest('[data-stop]')) openApp(app.id); };
  }

  function renderChips() {
    const counts = new Map([['All', state.apps.length]]);
    for (const a of state.apps) counts.set(a.category, (counts.get(a.category) || 0) + 1);
    const chips = $('#chips');
    if (counts.size <= 2) { chips.innerHTML = ''; return; } // only one category: no point filtering
    chips.innerHTML = [...counts].map(([c, n]) =>
      `<button class="chip" role="tab" type="button" aria-selected="${c === state.category}" data-cat="${esc(c)}">${esc(c)}<span class="count">${n}</span></button>`
    ).join('');
  }

  function filtered() {
    const q = state.query.trim().toLowerCase();
    let list = state.apps.filter((a) => state.category === 'All' || a.category === state.category);
    if (q) {
      list = list.filter((a) => [a.name, a.tagline, a.description, a.category, ...(a.tags || [])].join(' ').toLowerCase().includes(q));
    }
    const by = {
      updated: (a, b) => (a.order ?? 1e9) - (b.order ?? 1e9) || new Date(b.updatedAt || 0) - new Date(a.updatedAt || 0),
      downloads: (a, b) => (b.totalDownloads || 0) - (a.totalDownloads || 0),
      name: (a, b) => a.name.localeCompare(b.name),
    }[state.sort];
    return list.sort(by);
  }

  function cardHtml(app, i) {
    const badge = app.release?.prerelease ? '<span class="badge beta">Beta</span>' : isNew(app) ? '<span class="badge">New</span>' : '';
    return `
      <article class="card" tabindex="0" data-id="${esc(app.id)}" style="animation-delay:${Math.min(i, 12) * 35}ms" aria-label="${esc(app.name)}">
        ${badge}
        <div class="card-head">
          ${iconHtml(app)}
          <div class="card-title">
            <h3>${esc(app.name)}</h3>
            <div class="sub">${esc(app.category)}${app.release ? ` · ${esc(app.release.tag)}` : ''}</div>
          </div>
        </div>
        <p class="tag">${esc(app.tagline || 'No description yet.')}</p>
        <div class="card-meta">
          ${app.updatedAt ? `<span title="${esc(fmtDate(app.updatedAt))}">${ICONS.clock}${timeAgo(app.updatedAt)}</span>` : ''}
          <span>${ICONS.arrow}${fmtCount(app.totalDownloads)} downloads</span>
        </div>
        <div class="card-foot">${downloadButton(app)}</div>
      </article>`;
  }

  function renderGrid() {
    const list = filtered();
    $('#grid').innerHTML = list.map(cardHtml).join('');
    const empty = $('#empty');
    if (list.length) { empty.hidden = true; return; }
    empty.hidden = false;
    empty.innerHTML = state.apps.length
      ? `<h3>No apps match “${esc(state.query)}”</h3><p>Try a different word or clear the search.</p>`
      : `<h3>No apps yet</h3><p>Check back soon. New apps show up here automatically.</p>`;
  }

  function renderSkeletons() {
    $('#grid').innerHTML = Array.from({ length: 6 }, () => `
      <div class="card skeleton">
        <div class="card-head"><span class="icon sk"></span><div style="flex:1"><div class="sk" style="height:18px;width:70%"></div><div class="sk" style="height:12px;width:40%;margin-top:8px"></div></div></div>
        <div class="sk" style="height:12px"></div><div class="sk" style="height:12px;width:80%"></div>
        <div class="sk" style="height:44px;border-radius:12px"></div>
      </div>`).join('');
  }

  // ---------- detail modal ----------
  let lastFocus = null;
  function renderMarkdown(md) {
    if (!md) return '';
    if (window.marked && window.DOMPurify) {
      return DOMPurify.sanitize(marked.parse(md, { gfm: true, breaks: true }));
    }
    return esc(md).replace(/\n/g, '<br>');
  }

  function openApp(id, { push = true } = {}) {
    const app = state.apps.find((a) => a.id === id);
    if (!app) return;
    if (push && location.hash !== `#/app/${id}`) history.pushState(null, '', `#/app/${id}`);
    lastFocus = document.activeElement;
    const r = app.release;
    const facts = [
      r && ['Version', r.tag],
      r && ['Released', fmtDate(r.publishedAt)],
      primary(app)?.size && ['Size', fmtBytes(primary(app).size)],
      ['Downloads', fmtCount(app.totalDownloads)],
      app.license && ['License', app.license],
      app.language && ['Built with', app.language],
    ].filter(Boolean);

    const shots = (app.screenshots || []).filter(Boolean);
    const assets = r?.assets || [];
    const heroBg = app.banner ? ` has-banner" style="background-image:linear-gradient(180deg,rgba(18,27,21,.55),rgba(18,27,21,.98)),url(&quot;${esc(app.banner)}&quot;)` : '';

    $('#modalBody').innerHTML = `
      <header class="m-hero${heroBg}">
        <div class="m-head">
          ${iconHtml(app)}
          <div>
            <h2 id="modalTitle">${esc(app.name)}</h2>
            <div class="sub">${esc(app.category)}${r?.prerelease ? ' · <b style="color:var(--amber)">Beta</b>' : ''}</div>
          </div>
        </div>
        ${app.tagline ? `<p class="m-tagline">${esc(app.tagline)}</p>` : '<div style="height:20px"></div>'}
        <div class="m-actions">
          ${downloadButton(app)}
          ${app.repoUrl ? `<a class="btn btn-ghost" href="${esc(app.repoUrl)}" target="_blank" rel="noopener">${ICONS.github}Source</a>` : ''}
          <button class="btn btn-ghost btn-icon" type="button" data-share title="Copy link to this app" aria-label="Copy link to this app">${ICONS.link}</button>
        </div>
        <div class="m-facts">${facts.map(([k, v]) => `<span class="fact">${esc(k)} <b>${esc(v)}</b></span>`).join('')}</div>
      </header>
      <div class="m-body">
        ${shots.length ? `<section class="m-section"><h3>Screenshots</h3><div class="shots">${shots.map((s) => `<img src="${esc(s)}" alt="Screenshot of ${esc(app.name)}" loading="lazy">`).join('')}</div></section>` : ''}
        ${app.description && app.description !== app.tagline ? `<section class="m-section"><h3>About</h3><div class="notes">${renderMarkdown(app.description)}</div></section>` : ''}
        ${app.requirements?.length ? `<section class="m-section"><h3>Requirements</h3><div class="req">${app.requirements.map((x) => `<span>${esc(x)}</span>`).join('')}</div></section>` : ''}
        ${app.install ? `<section class="m-section"><h3>How to install</h3><div class="notes">${renderMarkdown(app.install)}</div></section>` : ''}
        ${r?.notes ? `<section class="m-section"><h3>What's new in ${esc(r.tag)}</h3><div class="notes">${renderMarkdown(r.notes)}</div></section>` : ''}
        ${assets.length > 1 ? `<section class="m-section"><h3>All files</h3><ul class="files">${assets.map((a) => `
          <li><span class="fname" title="${esc(a.name)}">${esc(a.name)}</span><span class="fmeta">${fmtBytes(a.size)} · ${fmtCount(a.downloads)}↓</span><a class="btn btn-ghost" href="${esc(a.url)}">${ICONS.download}Get</a></li>`).join('')}</ul></section>` : ''}
        ${r ? `<p class="muted" style="margin-top:26px;font-size:.9rem">Looking for an older version? <a href="${esc(app.releasesUrl)}" target="_blank" rel="noopener">See all releases on GitHub</a>.</p>` : ''}
        ${!r && !downloadUrl(app) ? `<p class="muted" style="margin-top:26px">No download yet. This app is still being worked on.</p>` : ''}
      </div>`;

    const modal = $('#modal');
    modal.hidden = false;
    document.body.classList.add('locked');
    const panel = $('.modal-panel', modal);
    panel.scrollTop = 0;
    panel.focus();
  }

  function closeModal({ push = true } = {}) {
    const modal = $('#modal');
    if (modal.hidden) return;
    modal.hidden = true;
    document.body.classList.remove('locked');
    if (push && location.hash.startsWith('#/app/')) history.pushState(null, '', location.pathname + location.search);
    lastFocus?.focus?.();
  }

  function route() {
    const m = /^#\/app\/(.+)$/.exec(location.hash);
    if (m) openApp(decodeURIComponent(m[1]), { push: false });
    else closeModal({ push: false });
  }

  function toast(msg) {
    const t = $('#toast');
    t.textContent = msg; t.hidden = false;
    clearTimeout(toast.t); toast.t = setTimeout(() => (t.hidden = true), 2200);
  }

  // ---------- events ----------
  function bind() {
    $('#search').addEventListener('input', (e) => { state.query = e.target.value; renderGrid(); });
    $('#sort').addEventListener('change', (e) => { state.sort = e.target.value; renderGrid(); });
    $('#chips').addEventListener('click', (e) => {
      const b = e.target.closest('[data-cat]');
      if (!b) return;
      state.category = b.dataset.cat;
      renderChips(); renderGrid();
    });
    $('#grid').addEventListener('click', (e) => {
      if (e.target.closest('[data-stop]')) return;
      const card = e.target.closest('.card[data-id]');
      if (card) openApp(card.dataset.id);
    });
    $('#grid').addEventListener('keydown', (e) => {
      const card = e.target.closest('.card[data-id]');
      if (card && (e.key === 'Enter' || e.key === ' ') && e.target === card) { e.preventDefault(); openApp(card.dataset.id); }
    });
    $('#modal').addEventListener('click', async (e) => {
      if (e.target.closest('[data-close]')) return closeModal();
      if (e.target.closest('[data-share]')) {
        try { await navigator.clipboard.writeText(location.href); toast('Link copied'); }
        catch { toast(location.href); }
        return;
      }
      const img = e.target.closest('.shots img');
      if (img) {
        const lb = document.createElement('div');
        lb.className = 'lightbox';
        lb.innerHTML = `<img src="${esc(img.src)}" alt="">`;
        lb.onclick = () => lb.remove();
        document.body.appendChild(lb);
      }
    });
    document.addEventListener('click', (e) => {
      if (e.target.closest('[data-dl]')) toast('Download starting…');
    });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        const lb = $('.lightbox');
        if (lb) return lb.remove();
        closeModal();
      }
      if (e.key === '/' && document.activeElement?.tagName !== 'INPUT') {
        e.preventDefault(); $('#search').focus();
      }
    });
    window.addEventListener('popstate', route);
  }

  // ---------- boot ----------
  async function load() {
    if (window.__STORE_DATA__) return window.__STORE_DATA__;
    const res = await fetch('data/apps.json', { cache: 'no-cache' });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return res.json();
  }

  renderSkeletons();
  bind();
  load()
    .then((data) => {
      state.data = data;
      state.apps = (data.apps || []).filter((a) => a && a.name);
      for (const a of state.apps) { a.category = a.category || 'App'; a.id = a.id || a.name.toLowerCase(); }
      renderSite();
      renderSpotlight();
      renderChips();
      renderGrid();
      route();
    })
    .catch((err) => {
      console.error(err);
      $('#grid').innerHTML = '';
      const empty = $('#empty');
      empty.hidden = false;
      empty.innerHTML = '<h3>Couldn’t load the app list</h3><p>Please refresh the page in a moment.</p>';
    });
})();
