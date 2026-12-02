/* Long-form "build story" renderer for project pages.
   A project opts in with `story: [chapter, ...]` in data/projects.json.
   chapter = { id, label, title, lede, blocks: [ { type, ... } ] }            */

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const paras = s => String(s || '').split(/\n\s*\n/).map(p => `<p>${inline(p)}</p>`).join('');
// tiny inline markup: **bold**, [text](url)
const inline = s => esc(s)
  .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
  .replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (_, t, u) => `<a class="ilink" href="${u}"${/^https?:/.test(u) ? ' target="_blank" rel="noopener"' : ''}>${t}</a>`);
const ne = '<svg width="13" height="13" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M5 11l6-6M6 5h5v5"/></svg>';
const dn = '<svg width="13" height="13" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M8 3v9M4 8l4 4 4-4M3 14h10"/></svg>';

const fig = (f, cls = '') => {
  if (!f) return '';
  const crop = f.crop;
  const viewport = crop ? ` style="aspect-ratio:${crop.width}/${crop.height}"` : '';
  const imageStyle = crop
    ? ` style="width:${crop.imageWidth / crop.width * 100}%;left:${-crop.x / crop.width * 100}%;top:${-crop.y / crop.height * 100}%"`
    : f.ratio ? ` style="aspect-ratio:${esc(f.ratio)}"` : '';
  return `<figure class="s-fig ${cls} ${f.fit === 'contain' ? 'contain' : ''}${f.light ? ' light' : ''}">
    <div class="s-img${crop ? ' crop' : ''}"${viewport}><img src="${esc(f.src)}" alt="${esc(f.alt || f.caption || '')}" loading="lazy" data-cap="${esc(f.caption || '')}"${f.zoom ? ' data-zoom' : ''}${imageStyle}>
    ${f.tag ? `<span class="s-tag">${esc(f.tag)}</span>` : ''}</div>
    ${f.caption ? `<figcaption>${inline(f.caption)}${f.note ? `<small>${inline(f.note)}</small>` : ''}</figcaption>` : ''}</figure>`;
};

const facts = rows => rows?.length ? `<dl class="s-facts">${rows.map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl>` : '';
const subhead = title => title ? `<div class="s-text"><h3>${esc(title)}</h3></div>` : '';

const blocks = {
  text: b => `<div class="s-text">${b.title ? `<h3>${esc(b.title)}</h3>` : ''}${b.body ? paras(b.body) : ''}${b.points?.length ? `<ul class="s-points">${b.points.map(point => `<li>${inline(point)}</li>`).join('')}</ul>` : ''}${facts(b.facts)}</div>`,
  figure: b => `${subhead(b.title)}${fig(b, 'solo')}`,
  video: b => `<figure class="s-fig s-video"><video src="${esc(b.src)}" aria-label="${esc(b.title)}" controls playsinline preload="metadata"></video>${b.caption ? `<figcaption>${inline(b.caption)}</figcaption>` : ''}</figure>`,
  'project-media': (b, media) => `${subhead(b.title)}${media[b.name] || ''}`,
  split: b => {
    const figure = fig(b.figure);
    if (b.callout) {
      const callout = blocks.callout(b.callout);
      return `<div class="s-split">${b.reverse ? callout + figure : figure + callout}</div>`;
    }
    return `<div class="s-split${b.reverse ? ' rev' : ''}">${figure}<div class="s-text">${b.title ? `<h3>${esc(b.title)}</h3>` : ''}${paras(b.body)}${b.points ? `<ul class="s-points">${b.points.map(x => `<li>${inline(x)}</li>`).join('')}</ul>` : ''}</div></div>`;
  },
  pair: b => `<div class="s-pair">${b.figures.map(f => fig(f)).join('')}</div>${b.caption ? `<p class="s-note">${inline(b.caption)}</p>` : ''}`,
  stats: b => `${subhead(b.title)}<div class="s-stats">${b.items.map(([v, u, l]) => `<div><b>${esc(v)}<small>${esc(u || '')}</small></b><span>${esc(l)}</span></div>`).join('')}</div>`,
  callout: b => `<aside class="s-callout${b.tone ? ' ' + esc(b.tone) : ''}"><div class="label">${esc(b.label || 'Note')}</div>${b.title ? `<h3>${esc(b.title)}</h3>` : ''}${paras(b.body)}${facts(b.facts)}${b.note ? `<p class="s-note">${inline(b.note)}</p>` : ''}</aside>`,
  steps: b => `<ol class="s-steps">${b.items.map((s, i) => `<li class="reveal" style="transition-delay:${i * 50}ms"><span class="s-n">${String(i + 1).padStart(2, '0')}</span><div><h4>${esc(s.title)}${s.who ? `<em class="who ${s.who === 'I' ? 'me' : ''}">${s.who === 'I' ? 'me' : 'team'}</em>` : ''}</h4>${paras(s.body)}</div></li>`).join('')}</ol>`,
  timeline: b => `<ol class="s-time">${b.items.map(t => `<li class="reveal${t.milestone ? ' ms' : ''}"><span class="when">${esc(t.when)}</span><div><h4>${esc(t.title)}${t.who ? `<em class="who ${t.who === 'I' ? 'me' : ''}">${t.who === 'I' ? 'me' : 'team'}</em>` : ''}</h4>${paras(t.body)}</div></li>`).join('')}</ol>`,
  cards: b => `${subhead(b.title)}<div class="s-cards">${b.items.map((c, i) => `<div class="s-card reveal" style="transition-delay:${i * 60}ms">${c.k ? `<div class="label"><span class="n">${esc(c.k)}</span></div>` : ''}<h4>${esc(c.title)}</h4>${paras(c.body)}</div>`).join('')}</div>`,
  diagram: b => `<div class="s-diagram" data-diagram="${esc(b.name)}"${b.inrush ? ` data-inrush="${esc(JSON.stringify(b.inrush))}"` : ''}></div>${b.caption ? `<p class="s-note">${inline(b.caption)}</p>` : ''}`,
  drawing: b => `<div class="s-drawing">
    <button class="s-dprev" type="button" aria-label="View drawing full screen"><img src="${esc(b.preview)}" alt="${esc(b.alt || b.title)}" data-cap="${esc(b.title)}" data-zoom loading="lazy"><span class="s-view">View drawing</span></button>
    <div class="s-dside"><div class="label">${esc(b.label || 'Drawing')}</div><h3>${esc(b.title)}</h3>${b.body ? paras(b.body) : ''}
      ${facts(b.facts)}
      <div class="s-btns">${b.pdf ? `<a class="btn" href="${esc(b.pdf)}" target="_blank" rel="noopener">Open PDF ${ne}</a>` : ''}${(b.downloads || []).map(d => `<a class="btn" href="${esc(d.path)}" download>${esc(d.name)} ${dn}</a>`).join('')}</div></div></div>`,
  details: b => `<details class="s-details"><summary><span class="label">${esc(b.label || 'Archive')}</span><b>${esc(b.title)}</b><i></i></summary>
    <div class="s-dbody">${b.figure ? fig(b.figure) : ''}<div class="s-text">${paras(b.body)}${(b.downloads || []).length ? `<div class="s-btns">${b.downloads.map(d => `<a class="btn" href="${esc(d.path)}" download>${esc(d.name)} ${dn}</a>`).join('')}</div>` : ''}</div></div></details>`,
  links: b => `${b.label ? `<div class="label s-lab">${esc(b.label)}</div>` : ''}<ul class="s-links">${b.items.map(l => `<li><a href="${esc(l.url)}" target="_blank" rel="noopener"><span><b>${esc(l.name)}</b>${l.note ? `<small>${esc(l.note)}</small>` : ''}</span>${ne}</a></li>`).join('')}</ul>`,
};

export function storyHTML(p, media = {}) {
  const ch = p.story || [];
  const nav = `<nav class="s-nav" id="snav" aria-label="Sections"><div class="wrap"><div class="s-nav-in">${ch.map((c, i) => `<a href="#${esc(c.id)}"><b>${String(i + 1).padStart(2, '0')}</b>${esc(c.short || c.label)}</a>`).join('')}</div><i class="s-prog" id="sprog"></i></div></nav>`;
  const body = ch.map((c, i) => `<section class="s-ch" id="${esc(c.id)}">
    <header class="s-head reveal"><div class="label"><span class="n">${String(i + 1).padStart(2, '0')}</span>${esc(c.label)}</div><h2>${inline(c.title)}</h2>${c.lede ? `<p class="lede">${inline(c.lede)}</p>` : ''}</header>
    ${(c.blocks || []).map(b => `<div class="s-block reveal"${b.id ? ` id="${esc(b.id)}"` : ''}>${(blocks[b.type] || (() => ''))(b, media)}</div>`).join('')}
  </section>`).join('');
  return { nav, body };
}

/* ---------------- diagrams ---------------- */
const diagrams = {
  /* three independent strings → three trackers → HV bus */
  architecture(el) {
    const subs = [['A', 'var(--sky)', 'Rear deck'], ['B', '#e08a76', 'Canopy left'], ['C', 'var(--moss)', 'Canopy right']];
    const W = 960, H = 420, y0 = 96, gap = 120;
    let s = '';
    subs.forEach(([k, col, where], i) => {
      const y = y0 + i * gap;
      // cell grid icon (9 x 3)
      let cells = '';
      for (let r = 0; r < 3; r++) for (let c = 0; c < 9; c++) cells += `<rect x="${36 + c * 16}" y="${y - 22 + r * 16}" width="13" height="13" rx="2" class="cell" style="--d:${(c + r * 9) * 40}ms"/>`;
      s += `<g class="sub" style="--c:${col}">
        <rect x="20" y="${y - 40}" width="190" height="80" rx="10" class="box"/>${cells}
        <text x="226" y="${y - 12}" class="t1">Subarray ${k}</text><text x="226" y="${y + 8}" class="t2">99 cells in series</text><text x="226" y="${y + 26}" class="t3">${where}</text>
        <path d="M380 ${y} H450" class="wire"/><path d="M380 ${y} H450" class="flow"/>
        <rect x="450" y="${y - 32}" width="180" height="64" rx="10" class="mppt"/>
        <text x="540" y="${y - 6}" class="t1" text-anchor="middle">MPPT ${i + 1}</text><text x="540" y="${y + 14}" class="t3" text-anchor="middle">TPEE SEC-B175-7A</text>
        <path d="M630 ${y} H680 Q700 ${y} 700 ${y + (216 - y) * .5} Q700 ${216} 730 216" class="wire"/><path d="M630 ${y} H680 Q700 ${y} 700 ${y + (216 - y) * .5} Q700 ${216} 730 216" class="flow"/>
        <text x="415" y="${y - 10}" class="t4" text-anchor="middle">≈61 V</text>
      </g>`;
    });
    s += `<rect x="730" y="176" width="210" height="80" rx="12" class="bus"/><text x="835" y="212" class="t1" text-anchor="middle">HV BUS</text><text x="835" y="234" class="t3" text-anchor="middle">→ battery pack · motor</text>
      <text x="20" y="26" class="cap">ARRAY</text><text x="450" y="26" class="cap">POWER TRACKING</text><text x="730" y="26" class="cap">VEHICLE</text>`;
    el.innerHTML = `<div class="dg-scroll"><svg viewBox="0 0 ${W} ${H}" class="dg arch" role="img" aria-label="Three 99-cell subarrays at the rear deck, canopy left, and canopy right each feed one TPEE MPPT. The three MPPTs feed the high-voltage bus.">${s}</svg></div>`;
    const svg = el.querySelector('svg');
    el.querySelectorAll('.sub').forEach(g => {
      g.addEventListener('mouseenter', () => { svg.classList.add('focus'); g.classList.add('on'); });
      g.addEventListener('mouseleave', () => { svg.classList.remove('focus'); g.classList.remove('on'); });
    });
  },

  /* exploded lamination stack, in layup order */
  stackup(el) {
    const L = [
      ['FEP', 'front sheet', 'Transparent, weather-resistant front sheet.', '#9fc6d4', .55],
      ['EVA', 'encapsulant', 'Encapsulates and bonds the cells to the surrounding films.', '#e7ebe4', .35],
      ['Solar cells', 'sunny side down', 'Convert sunlight into electrical energy.', '#1b2a3a', 1],
      ['PET', 'back sheet', '', '#d4924f', .55],
    ];
    const W = 760, H = 330;
    let s = '';
    L.forEach(([n, sub, , col, op], i) => {
      const y = 60 + i * 62, sk = 70;
      const P = (u, v) => `${(120 + u * 400 + (1 - v) * sk).toFixed(1)},${(y + v * 26).toFixed(1)}`;
      const isCellLayer = n === 'Solar cells';
      const cells = isCellLayer ? [0, 1, 2, 3, 4].map(k => { const a = .03 + k * .19, b = a + .17; return `<polygon points="${P(a, .18)} ${P(b, .18)} ${P(b, .82)} ${P(a, .82)}" fill="#0d1620" stroke="#4a6a82" stroke-width="1"/>`; }).join('') : '';
      s += `<g class="ly" data-i="${i}" tabindex="0"><path d="M${120 + sk},${y} H${520 + sk} L520,${y + 26} H120 Z" fill="${col}" fill-opacity="${op}" class="slab"/>${cells}
        <path d="M520,${y + 26} L${520 + sk},${y} V${y + (isCellLayer ? 8 : 4)} L520,${y + (isCellLayer ? 34 : 30)} Z" fill="${col}" fill-opacity="${op * .6}"/>
        <path d="M${600},${y + 13} H630" class="lead"/><text x="640" y="${y + 12}" class="t1">${n}</text><text x="640" y="${y + 30}" class="t3">${sub}</text></g>`;
    });
    s += `<text x="120" y="32" class="cap">LAYUP ORDER</text>
      <path d="M70 70 V276" class="arrow"/><path d="M64 266 l6 10 l6 -10" class="arrow"/>`;
    el.innerHTML = `<div class="dg-scroll"><svg viewBox="0 0 ${W} ${H}" class="dg stack" role="img" aria-label="Exploded lamination stack: FEP, EVA, cells face down, PET">${s}</svg></div>
      <div class="dg-legend" id="stack-info"><b>Hover or tap a layer.</b></div>`;
    const info = el.querySelector('#stack-info');
    el.querySelectorAll('.ly').forEach(g => {
      const show = () => {
        el.querySelectorAll('.ly').forEach(x => x.classList.toggle('on', x === g));
        const [name, , description] = L[g.dataset.i];
        info.innerHTML = `<b>${esc(name)}</b>${description ? ' — ' + esc(description) : ''}`;
      };
      g.addEventListener('mouseenter', show); g.addEventListener('focus', show); g.addEventListener('click', show);
    });
  },

  /* I–V / P–V curve through the four PV48 readings */
  ivcurve(el) {
    const Isc = 5.373, Voc = 4.038, Vmp = 3.69, Imp = 5.0, Pmp = 18.45;
    const n = Imp / (Isc - Imp), c = (Imp - (Imp / Vmp) * (Voc - Vmp)) / ((Voc - Vmp) ** 2);
    const I = V => V <= Vmp ? Isc - (Isc - Imp) * (V / Vmp) ** n : Math.max(0, Imp - (Imp / Vmp) * (V - Vmp) - c * (V - Vmp) ** 2);
    const W = 760, H = 380, L = 64, R = 70, T = 30, B = 56, pw = W - L - R, ph = H - T - B;
    const x = v => L + v / 4.4 * pw, yi = i => T + ph - i / 6 * ph, yp = p => T + ph - p / 30 * ph;
    let di = '', dp = '';
    for (let k = 0; k <= 400; k++) { const v = k / 400 * Voc, i = I(v); di += (k ? 'L' : 'M') + x(v).toFixed(1) + ',' + yi(i).toFixed(1); dp += (k ? 'L' : 'M') + x(v).toFixed(1) + ',' + yp(v * i).toFixed(1); }
    let grid = '';
    for (let v = 0; v <= 4; v += 1) grid += `<line x1="${x(v)}" x2="${x(v)}" y1="${T}" y2="${T + ph}" class="g"/><text x="${x(v)}" y="${T + ph + 20}" class="ax" text-anchor="middle">${v} V</text>`;
    for (let i = 0; i <= 6; i += 2) grid += `<line x1="${L}" x2="${L + pw}" y1="${yi(i)}" y2="${yi(i)}" class="g"/><text x="${L - 10}" y="${yi(i) + 4}" class="ax" text-anchor="end">${i} A</text><text x="${L + pw + 10}" y="${yi(i) + 4}" class="ax pw">${i * 5} W</text>`;
    const pt = (vx, vy, cls, lab, dx = 10, dy = -10, anchor = 'start') => `<circle cx="${vx}" cy="${vy}" r="5" class="${cls}"/><text x="${vx + dx}" y="${vy + dy}" class="pl" text-anchor="${anchor}">${lab}</text>`;
    el.innerHTML = `<div class="dg-scroll"><svg viewBox="0 0 ${W} ${H}" class="dg iv" role="img" aria-label="I-V and P-V curve for one six-cell module, through Isc 5.373 A, maximum power 18.45 W at 3.69 V and 5.0 A, and Voc 4.038 V">
      ${grid}
      <path d="${dp}" class="pv"/><path d="${di}" class="ivl"/>
      <line x1="${x(Vmp)}" x2="${x(Vmp)}" y1="${T}" y2="${T + ph}" class="mpl"/>
      ${pt(x(0), yi(Isc), 'pi', 'Isc', 12, -12)}
      ${pt(x(Vmp), yi(Imp), 'pi', 'MPP', -10, 20, 'end')}
      ${pt(x(Voc), yi(0), 'pi', 'Voc', -10, -12, 'end')}
      ${pt(x(Vmp), yp(Pmp), 'pp', 'Pmax', -10, -10, 'end')}
      <line class="cur" x1="0" x2="0" y1="${T}" y2="${T + ph}" style="display:none"/><circle class="cur-i" r="4" style="display:none"/><circle class="cur-p" r="4" style="display:none"/>
      <rect x="${L}" y="${T}" width="${pw}" height="${ph}" fill="transparent" class="hit"/>
      <text x="${L}" y="${H - 8}" class="ax">current (copper) · power (moss)</text>
    </svg></div><div class="dg-legend mono" id="iv-read">move across the chart to read the curve</div>`;
    const svg = el.querySelector('svg'), read = el.querySelector('#iv-read'), cur = svg.querySelector('.cur'), ci = svg.querySelector('.cur-i'), cp = svg.querySelector('.cur-p');
    const move = e => {
      const r = svg.getBoundingClientRect(), px = (e.clientX - r.left) / r.width * W;
      const v = Math.max(0, Math.min(Voc, (px - L) / pw * 4.4)), i = I(v), X = x(v);
      [cur, ci, cp].forEach(n => n.style.display = '');
      cur.setAttribute('x1', X); cur.setAttribute('x2', X);
      ci.setAttribute('cx', X); ci.setAttribute('cy', yi(i)); cp.setAttribute('cx', X); cp.setAttribute('cy', yp(v * i));
      read.innerHTML = `V <b>${v.toFixed(2)} V</b> · I <b>${i.toFixed(2)} A</b> · P <b>${(v * i).toFixed(2)} W</b>${Math.abs(v - Vmp) < .04 ? ' · <b class="cu">← max power point</b>' : ''}`;
    };
    svg.querySelector('.hit').addEventListener('pointermove', move);
    svg.querySelector('.hit').addEventListener('pointerdown', move);
  },

  inrush(el) {
    const { railVolts, boards } = JSON.parse(el.dataset.inrush);
    const totalPeakAmps = boards.reduce((sum, board) => sum + board.peakMilliamps, 0) / 1000;
    const rowHeight = 64;
    const height = boards.length * rowHeight;
    const paths = boards.map((_, i) => {
      const y = (i + .5) * rowHeight;
      const route = `M0 ${y} H34 C88 ${y} 54 ${height / 2} 120 ${height / 2}`;
      return `<g><path class="wire" d="${route}"/><path class="flow" d="${route}"/></g>`;
    }).join('');

    el.innerHTML = `<div class="inrush-plot" role="group" aria-label="${railVolts} V board startup inrush">
      <div class="inrush-columns"><span>Board</span><span>Capacitance</span><span>Peak inrush</span></div>
      <div class="inrush-network" style="--row-height:${rowHeight}px">
        <div class="inrush-boards">
          ${boards.map(board => `<button class="inrush-board inrush-columns" type="button">
            <strong>${esc(board.name)}</strong>
            <span>${esc(board.capacitance)}</span>
            <span>${board.peakMilliamps} mA</span>
          </button>`).join('')}
        </div>
        <div class="inrush-routes" aria-hidden="true">
          <svg class="arch" viewBox="0 0 120 ${height}" preserveAspectRatio="none">${paths}</svg>
        </div>
        <div class="inrush-total">
          <span>${railVolts} V vehicle startup</span>
          <strong>≈${totalPeakAmps} A</strong>
          <span>≈${Number((totalPeakAmps * railVolts).toFixed(1))} W · summed peaks</span>
        </div>
      </div>
    </div>`;

    const buttons = [...el.querySelectorAll('.inrush-board')];
    const routes = [...el.querySelectorAll('.inrush-routes g')];
    const select = i => {
      buttons.forEach((button, j) => button.setAttribute('aria-pressed', i === j));
      routes.forEach((route, j) => route.classList.toggle('on', i === j));
    };
    buttons.forEach((button, i) => button.addEventListener('click', () => select(i)));
    select(boards.reduce((highest, board, i) => board.peakMilliamps > boards[highest].peakMilliamps ? i : highest, 0));
  },

  async mppt(el) {
    el.innerHTML = '<div class="dg-legend mono">Loading competition telemetry…</div>';
    let telemetry;
    try {
      const response = await fetch(new URL('../projects/solar-array/mppt-efficiency-2026.json?v=2', import.meta.url));
      if (!response.ok) throw new Error('MPPT telemetry request failed');
      telemetry = await response.json();
    } catch {
      el.innerHTML = '<div class="dg-legend mono">Competition telemetry could not be loaded.</div>';
      return;
    }

    const { startMinute, intervalMinutes, days } = telemetry;
    const dayName = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
    const dates = days.map(day => dayName.format(new Date(day.date)));
    const trackers = [
      { name: 'MPPT A', color: 'var(--copper)' },
      { name: 'MPPT B', color: 'var(--moss)' },
      { name: 'MPPT C', color: '#64ccd8' },
    ];
    const modes = [
      {
        label: 'Array power', title: 'Expected vs measured MPPT input power (W)', scale: 1, step: 100, unit: ' W',
        series: [
          { name: 'Expected per string', column: 0, color: 'var(--sky)', dashed: true },
          ...trackers.map((tracker, i) => ({ ...tracker, column: i + 1, name: tracker.name + ' input' })),
        ],
      },
      {
        label: 'MPPT efficiency', title: 'MPPT conversion efficiency (%)', scale: 100, step: 25, unit: '%',
        series: trackers.map((tracker, i) => ({ ...tracker, column: i + 4 })),
      },
    ];
    let dayIndex = 1, modeIndex = 0;
    const controls = (key, label, options) => `<div class="seg" role="group" aria-label="${label}">${options.map((name, i) => `<button type="button" data-${key}="${i}">${esc(name)}</button>`).join('')}</div>`;
    el.innerHTML = `<div class="dg-scroll" data-plot></div>
      <div class="dg-legend mono"><div data-day-summary></div><div data-read role="status"></div></div>
      <div class="dg-legend s-btns" style="margin-top:0">
        ${controls('mode', 'Telemetry metric', modes.map(mode => mode.label))}
        ${controls('day', 'Competition day', dates)}
      </div>`;
    const plot = el.querySelector('[data-plot]'), read = el.querySelector('[data-read]');
    const daySummary = el.querySelector('[data-day-summary]');
    const dayButtons = Array.from(el.querySelectorAll('[data-day]'));
    const modeButtons = Array.from(el.querySelectorAll('[data-mode]'));
    const timeLabel = minute => {
      const hour = Math.floor(minute / 60);
      const minutes = minute % 60;
      return `${hour % 12 || 12}${minutes ? ':' + String(minutes).padStart(2, '0') : ''} ${hour < 12 ? 'AM' : 'PM'}`;
    };
    const W = 760, H = 380, L = 64, R = 30, T = 32, B = 56, pw = W - L - R, ph = H - T - B;

    function render() {
      const { samples } = days[dayIndex];
      const mode = modes[modeIndex], efficiency = modeIndex === 1;
      const values = mode.series.map(({ column }) => samples.map(row => row[column] === null ? null : row[column] * mode.scale));
      const plotted = efficiency ? values : values.map(series => series.map(value => value ?? 0));
      const limits = plotted.flat().filter(value => value !== null);
      const low = Math.floor(Math.min(0, ...limits) / mode.step) * mode.step;
      const high = Math.ceil(Math.max(efficiency ? 100 : 0, ...limits) / mode.step) * mode.step;
      const x = i => L + i / (samples.length - 1) * pw;
      const y = value => T + ph - (value - low) / (high - low) * ph;
      const endMinute = startMinute + (samples.length - 1) * intervalMinutes;
      let grid = '';
      for (let minute = Math.ceil(startMinute / 120) * 120; minute <= endMinute; minute += 120) {
        const at = x((minute - startMinute) / intervalMinutes);
        grid += `<line x1="${at}" x2="${at}" y1="${T}" y2="${T + ph}" class="g"/><text x="${at}" y="${T + ph + 20}" class="ax" text-anchor="middle">${timeLabel(minute)}</text>`;
      }
      for (let value = low; value <= high; value += mode.step) {
        const at = y(value), line = (efficiency ? value === 100 : value === 0) ? 'mpl' : 'g';
        grid += `<line x1="${L}" x2="${L + pw}" y1="${at}" y2="${at}" class="${line}"/><text x="${L - 10}" y="${at + 4}" class="ax" text-anchor="end">${value}${mode.unit}</text>`;
      }
      const traces = mode.series.map(({ color, dashed }, j) => {
        const points = plotted[j];
        let path = '', markers = '';
        points.forEach((value, i) => {
          if (value === null) return;
          const at = x(i);
          const connected = points[i - 1] != null;
          path += `${connected ? 'L' : 'M'}${at.toFixed(1)},${y(value).toFixed(1)}`;
          if (!connected && points[i + 1] == null) markers += `<circle cx="${at}" cy="${y(value)}" r="3.5" fill="${color}"/>`;
        });
        return `<path d="${path}" class="${dashed ? 'pv' : 'ivl'}" style="stroke:${color}"/>${markers}`;
      }).join('');
      const faults = samples.map(row => row.slice(7));
      const faultMarks = faults.map((row, i) => row.some(value => value > 0)
        ? `<line x1="${x(i)}" x2="${x(i)}" y1="${T + ph - 7}" y2="${T + ph}" stroke="#e08a76" stroke-width="2"/>` : '').join('');
      plot.innerHTML = `<svg viewBox="0 0 ${W} ${H}" class="dg iv" role="group" aria-label="${mode.title} on ${dates[dayIndex]}">
        <text x="${L}" y="17" class="cap">${mode.title}</text>
        ${faultMarks ? `<text x="${L + pw}" y="17" class="ax" text-anchor="end"><tspan fill="#e08a76">▮</tspan> Fault recorded</text>` : ''}
        ${grid}${traces}${faultMarks}
        <line class="cur" y1="${T}" y2="${T + ph}" style="display:none"/>
        ${mode.series.map(({ color }) => `<circle data-cursor r="4" fill="${color}" style="display:none"/>`).join('')}
        <rect x="${L}" y="${T}" width="${pw}" height="${ph}" fill="transparent" class="hit" tabindex="0"
          role="slider" aria-label="Telemetry time (CDT)" aria-valuemin="0" aria-valuemax="${samples.length - 1}" aria-valuenow="0"
          aria-valuetext="${timeLabel(startMinute)} CDT"/>
        ${mode.series.map(({ name, color }, i) => `<text x="${L + i * 142}" y="${H - 8}" class="ax"><tspan fill="${color}">●</tspan> ${name}</text>`).join('')}
        <text x="${L + pw}" y="${H - 8}" class="ax" text-anchor="end">race time (CDT)</text>
      </svg>`;

      const svg = plot.querySelector('svg'), hit = svg.querySelector('.hit');
      const cur = svg.querySelector('.cur'), dots = Array.from(svg.querySelectorAll('[data-cursor]'));
      let current = Math.max(0, samples.findIndex(row => mode.series.some(({ column }) => column !== 0 && row[column] !== null)));
      const recorded = samples.filter(row => row[0] > 0 && row.slice(1, 4).some(value => value !== null));
      const measured = recorded.reduce((sum, row) => sum + row.slice(1, 4).reduce((total, value) => total + (value ?? 0), 0), 0);
      const modeled = recorded.reduce((sum, row) => sum + 3 * row[0], 0);
      daySummary.hidden = efficiency || modeled === 0;
      daySummary.innerHTML = daySummary.hidden ? '' : `<b>${dates[dayIndex]}</b> · Array input / model during recorded daylight intervals <b>${(100 * measured / modeled).toFixed(1)}%</b>`;
      read.textContent = 'Move across the chart or use the arrow keys to read the telemetry.';
      const show = index => {
        current = Math.max(0, Math.min(samples.length - 1, index));
        const at = x(current), time = timeLabel(startMinute + current * intervalMinutes);
        cur.style.display = '';
        cur.setAttribute('x1', at); cur.setAttribute('x2', at);
        hit.setAttribute('aria-valuenow', current);
        hit.setAttribute('aria-valuetext', `${time} CDT`);
        const details = mode.series.map(({ name }, i) => {
          const value = values[i][current], dot = dots[i];
          dot.style.display = value === null ? 'none' : '';
          if (value !== null) { dot.setAttribute('cx', at); dot.setAttribute('cy', y(value)); }
          const number = value === null ? '—' : `${value.toFixed(1)}${mode.unit}`;
          return `${name} <b>${number}</b>`;
        });
        faults[current].forEach((value, i) => {
          if (value > 0) details.push(`${trackers[i].name} fault <b>${(value * 100).toFixed(1)}%</b>`);
        });
        read.innerHTML = `<b>${time} CDT</b> · ${details.join(' · ')}`;
      };
      const move = e => {
        const rect = svg.getBoundingClientRect();
        const px = (e.clientX - rect.left) / rect.width * W;
        show(Math.round((px - L) / pw * (samples.length - 1)));
      };
      hit.addEventListener('pointermove', move);
      hit.addEventListener('pointerdown', move);
      hit.addEventListener('focus', () => show(current));
      hit.addEventListener('keydown', e => {
        const next = { ArrowLeft: current - 1, ArrowRight: current + 1, Home: 0, End: samples.length - 1 }[e.key];
        if (next === undefined) return;
        e.preventDefault();
        show(next);
      });

      for (const [buttons, selected] of [[dayButtons, dayIndex], [modeButtons, modeIndex]]) {
        buttons.forEach((button, i) => {
          button.classList.toggle('on', i === selected);
          button.setAttribute('aria-pressed', String(i === selected));
        });
      }
    }
    dayButtons.forEach((button, i) => button.addEventListener('click', () => { dayIndex = i; render(); }));
    modeButtons.forEach((button, i) => button.addEventListener('click', () => { modeIndex = i; render(); }));
    render();
  },
};

export function mountStory(root) {
  root.querySelectorAll('[data-diagram]').forEach(el => diagrams[el.dataset.diagram]?.(el));

  // drawing previews open in the lightbox
  root.querySelectorAll('.s-dprev').forEach(b => b.addEventListener('click', () => window.__lightbox?.(b.querySelector('img'))));

  // section nav: highlight current chapter + progress bar
  const nav = root.querySelector('#snav'); if (!nav) return;
  const links = [...nav.querySelectorAll('a')], secs = links.map(a => document.querySelector(a.getAttribute('href')));
  const prog = nav.querySelector('#sprog'), inner = nav.querySelector('.s-nav-in');
  const first = secs[0], last = secs[secs.length - 1];
  const update = () => {
    const y = scrollY + innerHeight * .35;
    let k = -1; secs.forEach((s, i) => { if (s && s.offsetTop <= y) k = i; });
    links.forEach((a, i) => a.classList.toggle('on', i === k));
    const a = first.offsetTop - innerHeight * .35, b = last.offsetTop + last.offsetHeight - innerHeight;
    prog.style.transform = `scaleX(${Math.max(0, Math.min(1, (scrollY - a) / Math.max(1, b - a)))})`;
    nav.classList.toggle('show', scrollY > first.offsetTop - innerHeight * .6);
    if (k >= 0 && links[k].dataset.k !== 'c') { links.forEach(l => delete l.dataset.k); links[k].dataset.k = 'c'; inner.scrollTo({ left: links[k].offsetLeft - 16, behavior: 'smooth' }); }
  };
  addEventListener('scroll', update, { passive: true }); addEventListener('resize', update); update();
}
