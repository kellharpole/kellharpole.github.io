import { terrain } from './terrain.js';

const $ = (s, r = document) => r.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const getJSON = u => fetch(u, { cache: 'no-store' }).then(r => { if (!r.ok) throw new Error(u); return r.json(); });
const page = document.body.dataset.page;
const paras = s => String(s || '').split(/\n\s*\n/).map(p => `<p>${esc(p)}</p>`).join('');

const [site, { projects }] = await Promise.all([getJSON('data/site.json'), getJSON('data/projects.json')]);
const groups = site.groups || [];
const work = projects.filter(p => p.category !== 'personal');
const personal = projects.filter(p => p.category === 'personal');

/* ---------- icons ---------- */
const I = {
  arrow: '<svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M3 8h10M9 4l4 4-4 4"/></svg>',
  ne: '<svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M5 11l6-6M6 5h5v5"/></svg>',
  down: '<svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M8 3v9M4 8l4 4 4-4M3 14h10"/></svg>',
  spin: '<svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><path d="M13.5 8a5.5 5.5 0 1 1-1.6-3.9M13.5 2.5v2.2h-2.2"/></svg>',
  reset: '<svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><circle cx="8" cy="8" r="2"/><path d="M8 1.5v2.5M8 12v2.5M1.5 8H4M12 8h2.5"/></svg>',
  full: '<svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><path d="M2.5 6V2.5H6M10 2.5h3.5V6M13.5 10v3.5H10M6 13.5H2.5V10"/></svg>',
};
const mark = `<svg class="brand-mark" viewBox="0 0 32 32" aria-hidden="true"><rect x="1.5" y="1.5" width="29" height="29" rx="8" fill="none" stroke="#2a3b30"/><path d="M9 23v-8l6-6h8" fill="none" stroke="#d4924f" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/><circle cx="23" cy="9" r="3" fill="#0a0f0c" stroke="#d4924f" stroke-width="2"/><circle cx="9" cy="23" r="2.4" fill="#93c06e"/></svg>`;

/* ---------- nav + footer ---------- */
const tabs = [['index.html', 'about', 'About'], ['projects.html', 'projects', 'Projects'], ['personal.html', 'personal', 'Personal']];
const current = page === 'project' ? (projects.find(x => x.slug === new URLSearchParams(location.search).get('p'))?.category === 'personal' ? 'personal' : 'projects') : page;
$('#nav').outerHTML = `<header class="nav" id="nav"><div class="wrap">
  <a class="brand" href="index.html">${mark}<span>${esc(site.name)}</span></a>
  <nav aria-label="Main"><ul class="tabs-nav">${tabs.map(([h, k, n]) => `<li><a href="${h}" class="${current === k ? 'on' : ''}">${n}</a></li>`).join('')}</ul></nav>
  <a class="nav-cta" href="${esc(site.resume)}" target="_blank" rel="noopener">Résumé ${I.ne}</a>
</div></header>`;
const nav = $('#nav');
const onScroll = () => nav.classList.toggle('scrolled', scrollY > 10);
addEventListener('scroll', onScroll, { passive: true }); onScroll();

$('#footer').outerHTML = `<footer class="footer"><div class="wrap">
  ${page === 'about' ? `<div class="sea-selector" id="sea-selector" role="group" aria-label="Rare creatures">
    <p>Some creatures rarely swim by. Pick one to bring it into view.</p>
    <div class="sea-options">
      <button type="button" class="btn" data-creature="shark" aria-pressed="false">Greenland shark</button>
      <button type="button" class="btn" data-creature="humpback" aria-pressed="false">Humpback whale</button>
      <button type="button" class="btn" data-creature="whale" aria-pressed="false">Sperm whale</button>
      <button type="button" class="btn" data-creature="oarfish" aria-pressed="false">Oarfish</button>
      <button type="button" class="btn" data-creature="squid" aria-pressed="false">Giant squid</button>
      <button type="button" class="btn" data-creature="bigfin" aria-pressed="false">Bigfin squid</button>
    </div>
  </div>` : ''}
  <div class="footer-cta reveal"><h2>Contact me <em>at</em></h2><a class="mail" href="mailto:${esc(site.email)}">${esc(site.email)}</a></div>
  <div class="footer-base"><span>© ${new Date().getFullYear()} ${esc(site.name)}</span>
  <nav><a href="${esc(site.github)}" target="_blank" rel="noopener">GitHub</a><a href="${esc(site.linkedin)}" target="_blank" rel="noopener">LinkedIn</a><a href="${esc(site.resume)}" target="_blank" rel="noopener">Résumé</a></nav></div>
</div></footer>`;

/* ---------- card art: procedural traces + topo per project ---------- */
function rng(str) { let h = 2166136261; for (const c of str) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return () => ((h = Math.imul(h ^ (h >>> 15), 2246822507), h = Math.imul(h ^ (h >>> 13), 3266489909), (h ^= h >>> 16) >>> 0) / 4294967296); }
function cardArt(seed) {
  const r = rng(seed), W = 400, H = 170;
  let topo = '';
  const cx = 60 + r() * 280, cy = 30 + r() * 110, ph = r() * 6;
  for (let k = 1; k <= 9; k++) {
    let d = '';
    for (let a = 0; a <= 64; a++) {
      const t = a / 64 * Math.PI * 2, w = 1 + 0.18 * Math.sin(3 * t + ph + k * 0.3) + 0.1 * Math.cos(5 * t - ph);
      d += (a ? 'L' : 'M') + (cx + Math.cos(t) * k * 26 * w).toFixed(1) + ',' + (cy + Math.sin(t) * k * 15 * w).toFixed(1);
    }
    topo += `<path class="topo" d="${d}Z"/>`;
  }
  let traces = '';
  const n = 3 + Math.floor(r() * 2);
  for (let k = 0; k < n; k++) {
    const y1 = 30 + k * (110 / n) + r() * 16, dy = (r() > .5 ? 1 : -1) * (14 + r() * 26), x1 = 40 + r() * 140, x2 = x1 + Math.abs(dy), xe = Math.min(W - 40, x2 + 60 + r() * 140);
    const y2 = Math.max(18, Math.min(H - 18, y1 + dy));
    traces += `<path class="trace" d="M-10,${y1.toFixed(1)}H${x1.toFixed(1)}L${x2.toFixed(1)},${y2.toFixed(1)}H${xe.toFixed(1)}"/><circle class="pad" cx="${xe.toFixed(1)}" cy="${y2.toFixed(1)}" r="5"/>`;
  }
  return `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid slice" aria-hidden="true">${topo}${traces}</svg>`;
}
const statusEl = s => s ? `<span class="status" data-s="${esc(s.toLowerCase())}"><i class="dot"></i>${esc(s)}</span>` : '';
const cuiNotice = `<div class="cui-notice">
  <span class="cui-x" aria-hidden="true"></span>
  <div class="cui-copy"><strong>CUI</strong><span>Controlled Unclassified Information</span></div>
</div>`;
const card = (p, i) => `${p.cardStatus ? `<div class="card-slot"><div class="card-status-banner">${statusEl(p.cardStatus)}</div>` : ''}
  <a class="card reveal" href="project.html?p=${esc(p.slug)}" style="transition-delay:${i * 70}ms">
  <div class="card-art${p.status === 'CUI' ? ' cui-art' : ''}">${p.status === 'CUI' ? cuiNotice : p.thumb ? `<img src="${esc(p.thumb)}" alt="" loading="lazy">` : cardArt(p.slug)}
    <div class="flags">${p.models?.length ? `<span class="flag cu">3D model</span>` : ''}${p.game ? `<span class="flag cu">Playable</span>` : ''}${p.video ? `<span class="flag cu">Video</span>` : ''}${p.code?.length ? `<span class="flag">Code</span>` : ''}</div>
    <span class="go">${I.arrow}</span></div>
  <div class="card-body"><div class="card-meta">${p.status === 'CUI' ? '' : statusEl(p.status)}<span class="label">${esc(p.year || '')}</span></div>
    <h3>${esc(p.title)}</h3><p>${esc(p.blurb)}</p>
    <div class="chips">${(p.tags || []).map(t => `<span class="chip">${esc(t)}</span>`).join('')}</div></div></a>${p.cardStatus ? '</div>' : ''}`;

/* ---------- résumé: render the PDF page itself (no viewer toolbar or sidebar) ---------- */
async function renderResume(url, { left = 0, top = 0, right = 0, bottom = 0 } = {}) {
  const sheet = $('#resume-sheet'), cv = $('#resume-canvas'), links = $('#resume-links');
  sheet.onclick = e => { if (!e.target.closest('a')) open(url, '_blank', 'noopener'); };
  try {
    const pdfjs = await import('./vendor/pdf.min.mjs');
    pdfjs.GlobalWorkerOptions.workerSrc = new URL('./vendor/pdf.worker.min.mjs', import.meta.url).href;
    const doc = await pdfjs.getDocument(url).promise, page = await doc.getPage(1);
    const base = page.getViewport({ scale: 1 });
    const cropWidth = base.width - left - right, cropHeight = base.height - top - bottom;
    sheet.style.aspectRatio = `${cropWidth} / ${cropHeight}`;
    const renderWidth = () => Math.max(1, Math.min(
      Math.round(sheet.clientWidth * Math.max(2, devicePixelRatio || 1)),
      Math.floor(4096 * Math.min(1, cropWidth / cropHeight))
    ));
    const buffer = document.createElement('canvas');
    let drawnWidth = 0, drawing = false;
    const draw = async () => {
      if (drawing) return;
      drawing = true;
      try {
        let width;
        while ((width = renderWidth()) !== drawnWidth) {
          const scale = width / cropWidth;
          const viewport = page.getViewport({ scale });
          buffer.width = width;
          buffer.height = Math.ceil(cropHeight * scale);
          await page.render({
            canvasContext: buffer.getContext('2d'),
            viewport,
            transform: [1, 0, 0, 1, -left * scale, -top * scale],
          }).promise;
          cv.width = buffer.width;
          cv.height = buffer.height;
          cv.getContext('2d').drawImage(buffer, 0, 0);
          drawnWidth = width;
        }
      } finally {
        drawing = false;
      }
    };
    await draw();
    const redraw = () => draw().catch(err => console.warn('pdf resize failed', err));
    new ResizeObserver(redraw).observe(sheet);
    window.addEventListener('resize', redraw);
    // keep the PDF's own links clickable
    const annots = await page.getAnnotations();
    links.innerHTML = annots.filter(a => a.subtype === 'Link' && a.url).map(a => {
      const [x1, y1, x2, y2] = base.convertToViewportRectangle(a.rect);
      const position = {
        left: (Math.min(x1, x2) - left) / cropWidth,
        top: (Math.min(y1, y2) - top) / cropHeight,
        width: Math.abs(x2 - x1) / cropWidth,
        height: Math.abs(y2 - y1) / cropHeight,
      };
      const style = Object.entries(position).map(([key, value]) => `${key}:${(value * 100).toFixed(3)}%`).join(';');
      return `<a href="${esc(a.url)}" target="_blank" rel="noopener" style="${style}" aria-label="${esc(a.url)}"></a>`;
    }).join('');
  } catch (err) { // fall back to the browser viewer with its chrome hidden
    console.warn('pdf render failed', err);
    sheet.style.removeProperty('aspect-ratio');
    sheet.innerHTML = `<iframe src="${esc(url)}#toolbar=0&navpanes=0&view=FitH" title="Kell Harpole résumé"></iframe>`;
    sheet.classList.add('fallback');
  }
}

/* ---------- pages ---------- */
if (page === 'about') {
  $('#hero-name').innerHTML = esc(site.name).replace(/ (\S+)$/, ' <em>$1</em>');
  $('#hero-headline').textContent = site.headline;
  $('#hero-intro').innerHTML = String(site.intro || '').split(/\n\s*\n/).map(p => `<p>${esc(p).replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')}</p>`).join('');
  $('#hero-loc').textContent = site.location;
  $('#readout-rows').innerHTML = site.readout.map(([k, v]) => `<div class="row"><dt>${esc(k)}</dt><dd>${esc(v).replaceAll('\n', '<br>')}</dd></div>`).join('');
  const clock = $('#clock'), tick = () => clock.textContent = new Intl.DateTimeFormat('en-US', { timeZone: 'America/Chicago', hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false }).format(new Date());
  tick(); setInterval(tick, 1000);
  $('#resume-btn').href = site.resume;
  $('#resume-download').href = site.resume;

  renderResume(site.resume, site.resumePreviewMargins);
  const sea = $('#sea'); if (sea) import('./sea.js?v=26').then(m => m.sea(sea, $('#sea-selector')));
}

if (page === 'projects') {
  $('#jump').innerHTML = groups.map(g => `<a href="#${g.id}"><b>${esc(g.short)}</b>${esc(g.name)}</a>`).join('');
  $('#groups').innerHTML = groups.map((g, gi) => {
    const list = work.filter(p => p.group === g.id);
    return `<section class="group" id="${g.id}">
      <div class="group-head reveal">
        <div><div class="label"><span class="n">0${gi + 1}</span>${esc(g.short)}</div><h2 style="margin-top:14px">${esc(g.name)}</h2><p>${esc(g.blurb)}</p></div>
        <span class="count">${list.length} project${list.length === 1 ? '' : 's'}</span></div>
      <div class="grid">${list.map(card).join('') || '<div class="empty">Projects coming soon.</div>'}</div></section>`;
  }).join('');
}

if (page === 'personal') {
  $('#grid').innerHTML = personal.map(card).join('') || '<div class="empty">Nothing here yet.</div>';
  $('#ideas').innerHTML = (site.ideas || []).map(x => `<article class="card reveal"><div class="card-body"><h3>${esc(x.title)}</h3><p>${esc(x.note)}</p></div></article>`).join('');
}

if (page === 'project') {
  const slug = new URLSearchParams(location.search).get('p');
  const p = projects.find(x => x.slug === slug);
  const root = $('#project');
  if (!p) root.innerHTML = `<div class="wrap p-head"><div class="empty">Project not found. <a href="projects.html" style="color:var(--copper)">Back to projects</a></div></div>`;
  else {
    document.title = `${p.title} · ${site.name}`;
    const g = groups.find(x => x.id === p.group);
    const back = p.category === 'personal' ? ['personal.html', 'Personal'] : ['projects.html', 'Projects'];
    const specs = p.specs || [];
    const sec = (n, label, title, body) => `<section class="p-section reveal"><div class="label"><span class="n">${n}</span>${label}</div><h2>${title}</h2>${body}</section>`;
    let n = (p.story || []).length; const num = () => String(++n).padStart(2, '0');
    const codeViewer = p.code?.length ? `<div class="term"><div class="bar" id="ctabs"><span class="lights"><i></i><i></i><i></i></span></div>
        ${p.github ? `<div class="clone"><code>git clone ${esc(p.github)}.git</code><button class="btn" id="copy" style="padding:8px 14px">copy</button></div>` : ''}
        <pre><code id="src"></code></pre></div>` : '';
    const media = {
      game: p.game ? `<iframe class="game" src="${esc(p.game)}" allow="fullscreen" title="${esc(p.title)}"></iframe>` : '',
      video: p.video ? `<div class="vid-row"><div class="vid"><iframe src="https://www.youtube-nocookie.com/embed/${esc(p.video.youtube)}?rel=0" title="${esc(p.video.title || p.title)}" loading="lazy" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; fullscreen" allowfullscreen></iframe></div>
        ${p.video.photo ? `<figure class="vid-photo"><img src="${esc(p.video.photo.src)}" alt="${esc(p.video.photo.alt || '')}" data-cap="${esc(p.video.photo.caption || '')}">${p.video.photo.caption ? `<figcaption>${esc(p.video.photo.caption)}</figcaption>` : ''}</figure>` : ''}</div>` : '',
    };
    const storyMedia = new Set((p.story || []).flatMap(c => (c.blocks || []).filter(b => b.type === 'project-media').map(b => b.name)));
    const storyModule = p.story?.length ? await import('./story.js?v=15') : null;
    const story = storyModule?.storyHTML(p, media);

    root.innerHTML = `<div class="wrap">
      <div class="p-head">
        <div class="crumbs"><a href="${back[0]}">${back[1]}</a>${g ? `<i>/</i><a href="projects.html#${g.id}">${esc(g.short)}</a>` : ''}<i>/</i><span>${esc(p.breadcrumb || p.slug)}</span></div>
        <div class="p-title"><h1>${esc(p.title)}</h1>${p.status === 'CUI' ? '' : statusEl(p.status)}</div>
      </div>
      ${p.models?.length ? `<div class="viewer-wrap" id="vwrap">
        <div class="viewer" id="viewer"></div>
        <div class="v-bar">${p.models.length > 1 ? `<div class="seg" id="vseg">${p.models.map((m, i) => `<button data-i="${i}" class="${i ? '' : 'on'}">${esc(m.name)}</button>`).join('')}</div>` : `<div class="seg"><button class="on">${esc(p.models[0].name)}</button></div>`}
          <div class="v-tools"><button class="icon-btn on" id="vspin" title="Auto-rotate">${I.spin}</button><button class="icon-btn" id="vreset" title="Reset view">${I.reset}</button><button class="icon-btn" id="vfull" title="Fullscreen">${I.full}</button></div></div>
        <div class="v-load" id="vload"><div style="text-align:center">loading board…<div class="bar"><i id="vbar"></i></div></div></div>
        <div class="v-hint" id="vhint">drag to rotate · scroll to zoom · right-drag to pan</div>
      </div>` : ''}
      ${!p.models?.length && p.hero ? `<figure class="p-hero"><img src="${esc(p.hero.src)}" alt="${esc(p.hero.alt || '')}" data-cap="${esc(p.hero.caption || '')}">
        ${p.hero.caption ? `<figcaption>${esc(p.hero.caption)}</figcaption>` : ''}
        ${p.stats?.length ? `<div class="p-stats">${p.stats.map(([v, u, l]) => `<div><b>${esc(v)}<small>${esc(u || '')}</small></b><span>${esc(l)}</span></div>`).join('')}</div>` : ''}</figure>` : ''}
      ${p.status === 'CUI' ? `<div class="cui-banner">${cuiNotice}</div>` : ''}
      <div class="p-body${p.status === 'CUI' ? ' cui-body' : ''}">
        <div>
          <div class="p-summary">${paras(p.summary)}</div>
          ${p.video && !storyMedia.has('video') ? `<a class="btn primary watch" href="#video">▶ Watch it running on the board</a>` : ''}
          ${p.highlights?.length ? `<ul class="highlights">${p.highlights.map(h => `<li>${esc(h)}</li>`).join('')}</ul>` : ''}
        </div>
        ${p.status !== 'CUI' ? `<aside class="specs"${p.staticSpecs ? ' style="position:static"' : ''}><header><span>${esc(p.specTitle || 'Spec sheet')}</span><span>${esc(p.year || '')}</span></header>
          ${specs.length ? `<dl>${specs.map(([k, v]) => `<div class="row"><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl>` : ''}
          ${!p.hideSpecExtras && p.tags?.length ? `<div class="tags-row chips">${p.tags.map(t => `<span class="chip">${esc(t)}</span>`).join('')}</div>` : ''}
          ${!p.hideSpecExtras && p.downloads?.length ? `<div class="dl">${p.downloads.map(d => `<a href="${esc(d.path)}" download>${esc(d.name)}${I.down}</a>`).join('')}</div>` : ''}
          ${p.github ? `<div class="dl"><a href="${esc(p.github)}" target="_blank" rel="noopener">View on GitHub${I.ne}</a></div>` : ''}
        </aside>` : ''}
      </div>
      ${story ? story.nav + story.body : ''}
      ${media.video && !storyMedia.has('video') ? `<section class="p-section reveal" id="video"><div class="label"><span class="n">${num()}</span>Video</div><h2>See it on the real hardware</h2>${media.video}</section>` : ''}
      ${media.game && !storyMedia.has('game') ? sec(num(), 'Play', 'Try it in the browser', media.game) : ''}
      ${p.schematic || p.pcbImage ? sec(num(), 'KiCad', p.schematic && p.pcbImage ? 'Schematic & layout' : p.schematic ? 'Schematic' : 'Layout', `<div class="gallery wide">${[p.schematic, p.pcbImage].filter(Boolean).map(s => `<figure><img src="${esc(s)}" alt=""></figure>`).join('')}</div>`) : ''}
      ${codeViewer ? sec(num(), 'Firmware', 'Source', codeViewer) : ''}
      ${p.media?.length ? sec(num(), 'Gallery', 'Photos & video', `<div class="gallery">${p.media.map(m => /\.(mp4|webm|mov)$/i.test(m.src)
        ? `<figure><video src="${esc(m.src)}" controls preload="metadata"></video>${m.caption ? `<figcaption>${esc(m.caption)}</figcaption>` : ''}</figure>`
        : `<figure><img src="${esc(m.src)}" alt="${esc(m.caption || '')}" loading="lazy">${m.caption ? `<figcaption>${esc(m.caption)}</figcaption>` : ''}</figure>`).join('')}</div>`) : ''}
      <div class="back-out"><a class="btn" href="${back[0]}${g ? `#${g.id}` : ''}">← Back to ${back[1]}</a></div>
    </div>`;

    if (p.models?.length) import('./viewer.js').then(m => m.mountViewer(p.models));
    if (p.code?.length) {
      const bar = $('#ctabs'), src = $('#src');
      const show = async (f, btn) => {
        bar.querySelectorAll('button').forEach(b => b.classList.toggle('on', b === btn));
        const t = await fetch(f.path).then(r => r.ok ? r.text() : Promise.reject()).catch(() => '// could not load file');
        src.className = 'language-' + (f.lang || 'plaintext'); src.textContent = t; delete src.dataset.highlighted; window.hljs?.highlightElement(src);
      };
      p.code.forEach((f, i) => { const b = document.createElement('button'); b.textContent = f.name; b.onclick = () => show(f, b); bar.append(b); if (!i) show(f, b); });
      const cp = $('#copy'); if (cp) cp.onclick = () => { navigator.clipboard?.writeText(`git clone ${p.github}.git`); cp.textContent = 'copied ✓'; setTimeout(() => cp.textContent = 'copy', 1500); };
    }
    const lb = $('#lightbox'), lbImg = lb.querySelector('img');
    if (!lb.querySelector('figcaption')) lb.insertAdjacentHTML('beforeend', '<figcaption></figcaption><span class="lb-hint"></span>');
    const close = () => { lb.classList.remove('on', 'zoomable', 'zoomed'); document.body.style.overflow = ''; };
    window.__lightbox = i => {
      lbImg.src = i.currentSrc || i.src; lbImg.alt = i.alt;
      lb.querySelector('figcaption').textContent = i.dataset.cap || '';
      const z = i.hasAttribute('data-zoom');
      lb.querySelector('.lb-hint').textContent = z ? 'click image to zoom · esc to close' : 'click anywhere to close';
      lb.classList.toggle('zoomable', z); lb.classList.add('on'); lb.scrollTo(0, 0); document.body.style.overflow = 'hidden';
    };
    root.querySelectorAll('.gallery img, .s-img img, .p-hero img, .vid-photo img').forEach(i => i.onclick = () => window.__lightbox(i));
    lb.onclick = e => {
      if (e.target === lbImg && lb.classList.contains('zoomable')) {
        const r = lbImg.getBoundingClientRect(), fx = (e.clientX - r.left) / r.width, fy = (e.clientY - r.top) / r.height;
        lb.classList.toggle('zoomed');
        if (lb.classList.contains('zoomed')) requestAnimationFrame(() => lb.scrollTo(lbImg.offsetLeft + fx * lbImg.offsetWidth - innerWidth / 2, lbImg.offsetTop + fy * lbImg.offsetHeight - innerHeight / 2));
      } else close();
    };
    addEventListener('keydown', e => { if (e.key === 'Escape') close(); });
    storyModule?.mountStory(root);
  }
}

/* ---------- shared: terrain + reveal ---------- */
document.querySelectorAll('canvas.terrain').forEach((c, i) => terrain(c, { seed: 7 + i + (page.length * 3), cell: c.dataset.cell ? +c.dataset.cell : 12 }));
const io = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } }), { rootMargin: '0px 0px -8% 0px' });
document.querySelectorAll('.reveal').forEach(el => io.observe(el));
