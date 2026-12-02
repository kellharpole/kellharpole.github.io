// Pixel-art deep sea that surrounds the résumé.
// Sprites are rasterized from shape functions (or hand-made grids) into tiny canvases, then drawn onto a low-res canvas
// that CSS scales up with `image-rendering: pixelated`. A "director" rotates the cast by rarity: common fish come and go,
// jellies and squids rise and sink along the walls, and once in a long while something huge goes by.

const TAU = Math.PI * 2;
const SWIM_FRAMES = 16;
const R = (a, b) => a + Math.random() * (b - a);
const RI = (a, b) => Math.floor(R(a, b + 1));
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const lerp = (a, b, t) => a + (b - a) * t;
const pick = a => a[(Math.random() * a.length) | 0];
const hex = h => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map(v => (v + .5) / 16);
const bay = (x, y) => BAYER[(y & 3) * 4 + (x & 3)];
const hit = (a, b, m = 0) => a.x - m < b.x + b.w && b.x - m < a.x + a.w && a.y - m < b.y + b.h && b.y - m < a.y + a.h;

/* ---------- sprite rasterizer ---------- */
const S = (...c) => ({ s: c.map(hex) });                                        // shaded: 4 tones dark → light
const F = (c, a = 255, o = true) => ({ flat: true, c: hex(c), a, outline: o }); // flat colour
function sprite(w, h, fn, mats, { outline, rim } = {}) {
  const pad = 1, cw = w + 2, ch = h + 2, g = new Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) g[y * w + x] = fn(x + .5, y + .5) || null;
  const at = (x, y) => (x < 0 || y < 0 || x >= w || y >= h ? null : g[y * w + x]);
  const top = new Array(w).fill(h), bot = new Array(w).fill(-1);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const k = at(x, y); if (k && !mats[k].flat) { top[x] = Math.min(top[x], y); bot[x] = Math.max(bot[x], y); } }
  const cv = document.createElement('canvas'); cv.width = cw; cv.height = ch;
  const c = cv.getContext('2d'), img = c.createImageData(cw, ch), d = img.data;
  const put = (x, y, col, a = 255) => { const i = ((y + pad) * cw + x + pad) * 4; d[i] = col[0]; d[i + 1] = col[1]; d[i + 2] = col[2]; d[i + 3] = a; };
  const rimC = rim && hex(rim);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const k = at(x, y); if (!k) continue;
    const m = mats[k];
    if (m.flat) { put(x, y, m.c, m.a); continue; }
    let i;
    if (!at(x, y - 1)) i = 3;
    else if (!at(x, y + 1)) i = 0;
    else { const t = (y - top[x]) / Math.max(1, bot[x] - top[x]); i = clamp(Math.floor((1 - t) * 2.2 + bay(x, y) - .1), 0, 2); }
    put(x, y, rimC && m.rim !== false && !at(x + 1, y) && y < h * .8 ? rimC : m.s[i]);
  }
  if (outline) { const o = hex(outline); for (let y = -1; y <= h; y++) for (let x = -1; x <= w; x++) if (!at(x, y) && [at(x + 1, y), at(x - 1, y), at(x, y + 1), at(x, y - 1)].some(k => k && mats[k].outline !== false)) put(x, y, o); }
  c.putImageData(img, 0, 0);
  return cv;
}
// sprites from a hand-made character grid ('.' = empty)
function gridSprite(rows, pal, outline) {
  const p = outline ? 1 : 0, h = rows.length, w = Math.max(...rows.map(r => r.length)), cw = w + p * 2, ch = h + p * 2, cv = document.createElement('canvas'); cv.width = cw; cv.height = ch;
  const c = cv.getContext('2d'), img = c.createImageData(cw, ch), d = img.data, at = (x, y) => pal[rows[y]?.[x]];
  const put = (x, y, col) => { const i = ((y + p) * cw + x + p) * 4, v = hex(col); d[i] = v[0]; d[i + 1] = v[1]; d[i + 2] = v[2]; d[i + 3] = 255; };
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (at(x, y)) put(x, y, at(x, y));
  if (outline) for (let y = -1; y <= h; y++) for (let x = -1; x <= w; x++) if (!at(x, y) && (at(x + 1, y) || at(x - 1, y) || at(x, y + 1) || at(x, y - 1))) put(x, y, outline);
  c.putImageData(img, 0, 0);
  return cv;
}
function flip(cv) { const f = document.createElement('canvas'); f.width = cv.width; f.height = cv.height; const c = f.getContext('2d'); c.scale(-1, 1); c.drawImage(cv, -cv.width, 0); return f; }
const both = (frames, scale = 1) => {
  if (scale !== 1) frames = frames.map(frame => {
    const cv = document.createElement('canvas');
    cv.width = Math.round(frame.width * scale);
    cv.height = Math.round(frame.height * scale);
    const c = cv.getContext('2d');
    c.imageSmoothingEnabled = false;
    c.drawImage(frame, 0, 0, cv.width, cv.height);
    return cv;
  });
  return { r: frames, l: frames.map(flip), w: frames[0].width, h: frames[0].height };
};
function strokes(...curves) { // rasterize quadratic curves into a pixel set
  const set = new Set();
  for (const [a, c, b] of curves) for (let t = 0; t <= 1; t += .006) {
    const u = 1 - t, x = u * u * a[0] + 2 * u * t * c[0] + t * t * b[0], y = u * u * a[1] + 2 * u * t * c[1] + t * t * b[1];
    set.add(`${x | 0},${y | 0}`);
  }
  return (x, y) => set.has(`${x | 0},${y | 0}`);
}
const ell = (x, y, cx, cy, rx, ry) => ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 < 1;

/* ---------- the rest of the cast ---------- */
function makeSprites() {
  const sp = {};
  // Humpback anglerfish traced on a pixel grid from the supplied reference.
  const anglerRows = [
    '..................lll.....',
    '..........lll....l...l....',
    '.........lbbl...m.....l...',
    '.......llbbbbl.m......l...',
    '.......mbbddddm.......l...',
    '.ll....dbdddmmmmmhh...g...',
    '.bl...mdmmmmmmmmmlhh.gCg..',
    '.mml...dmmmmbbbbmmhh..g...',
    'ldbbllbbmbbbbeTembmhh.....',
    'lmmmbbbbbbbbbeembmmmT.....',
    '.ddbbbbbbbbbbbmmmm.T.T....',
    '.mmdbbddbdbbbmm.T..T......',
    '.mdd..lldbbbmm..T.........',
    '.....llbbdbbm......T......',
    '.....lbbldbbm.T.T..T.T....',
    '......ll.ddbm.TmTmmmmT....',
    '........ddbbmmmmmmmmb.....',
    '.........dddbmmmmmbbd.....',
    '..........dddddddddd......',
    '...........ddddddd........',
  ];
  const anglerPalette = {
    d: '#101b39', b: '#1a315f', m: '#145787', l: '#2188ba', h: '#25add9',
    e: '#09263c', T: '#45bedc', g: '#42d0e7', C: '#a9f5ff',
  };
  const angler = (tailFlick, strike) => {
    const frame = Array.from({ length: 26 }, () => Array(34).fill('.'));
    anglerRows.forEach((row, y) => {
      [...row].forEach((pixel, x) => {
        if (pixel === '.') return;
        const tailOffset = tailFlick && x < 3 ? 1 : 0;
        const jawOffset = strike && x >= 13 && y >= 13 ? 1 : 0;
        frame[y + 2 + tailOffset + jawOffset][x + 2] = pixel;
      });
    });
    return gridSprite(frame.map(row => row.join('')), anglerPalette);
  };
  sp.angler = both([angler(false, false), angler(true, false), angler(false, true)]);
  sp.anglerLure = [24.5, 8.5];
  sp.anglerMouth = [19, 15];

  const lantern = f => sprite(13, 7, (x, y) => {
    if (x >= 9 && x < 10 && y >= 2 && y < 3) return 'e';
    if (y >= 4 && y < 5 && [3, 5, 7, 9].includes(x | 0)) return 'g';
    if (ell(x, y, 7.2, 3.5, 5, 2.3)) return 'b';
    if (x < 3) { const c = 3.5 + (f ? .8 : -.4), hw = (3 - x) * .9 + .4; if (Math.abs(y - c) < hw && Math.abs(y - c) > (3 - x) * .3 - .2) return 'f'; }
  }, { b: S('#173244', '#24526e', '#3a7c9c', '#86c8e0'), f: F('#2e6080'), e: F('#e8fbff'), g: F('#8affff') }, { outline: '#163246' });
  sp.lantern = both([lantern(0), lantern(1)]);

  const bristle = f => sprite(11, 5, (x, y) => {
    if (x >= 8 && x < 9 && y >= 1 && y < 2) return 'e';
    if (y >= 2.5 && y < 3.5 && [3, 6].includes(x | 0)) return 'g';
    if (ell(x, y, 6, 2.5, 4.6, 1.5)) return 'b';
    if (x < 2.2 && Math.abs(y - 2.5 - (f ? .6 : -.3)) < (2.2 - x) * .9 + .4) return 'b';
  }, { b: S('#1a1626', '#2a2440', '#40385e', '#625a86'), e: F('#d8e0f0'), g: F('#6ab0ff') }, { outline: '#2a2442' });
  sp.bristle = both([bristle(0), bristle(1)]);

  const belly = x => 2 + 6 * Math.sin(Math.PI * clamp((x - 2) / 8, 0, 1));
  const hatchet = f => sprite(11, 10, (x, y) => {
    if (x >= 7 && x < 9 && y >= 2.5 && y < 4.5) return x >= 7.5 && x < 8.5 && y >= 3 && y < 4 ? 'p' : 'e';
    if (x > 2 && x < 10.2 - (y > 4 ? (y - 4) * .5 : 0) && y > 2 && y < belly(x)) return y > belly(x) - 1 && (x | 0) % 2 ? 'g' : 'b';
    if (x < 2.6 && Math.abs(y - 3.5 - (f ? .7 : -.3)) < (2.6 - x) * .9 + .5) return 'b';
  }, { b: S('#3c4668', '#6878a6', '#a8bae0', '#f0f6ff'), e: F('#f6fbff'), p: F('#0a1018'), g: F('#7abcff') }, { outline: '#262e4c' });
  sp.hatchet = both([hatchet(0), hatchet(1)]);

  const loose = f => {
    const jaw = strokes([[16, 6], [20, 7.6], [24.4, 7]]);
    return sprite(25, 9, (x, y) => {
      if (x >= 20 && x < 21 && y >= 3 && y < 4) return 'e';
      if (x >= 20 && x < 21 && y >= 5 && y < 6) return 'R';
      if (x >= 17 && x < 18 && y >= 3 && y < 4) return 'B';
      if (ell(x, y, 12, 4.6, 10.5, 2.1) || ell(x, y, 19.5, 4.2, 4.5, 2.4)) return 'b';
      if (x < 2.5 && Math.abs(y - 4.6 - (f ? .6 : -.3)) < (2.5 - x) * 1.1 + .5) return 'b';
      if (x > 3 && x < 7 && y > 1.6 + (x - 3) * .3 && y < 3) return 'b';
      if (jaw(x, y)) return 'j';
    }, { b: S('#0a0a10', '#14141e', '#22222e', '#343448'), e: F('#d0d8e8'), R: F('#ff3a2a'), B: F('#58e8d0'), j: F('#44445a', 255, false) }, { outline: '#2c2640' });
  };
  sp.loosejaw = both([loose(0), loose(1)]);

  const barrel = f => sprite(17, 10, (x, y) => {
    if (ell(x, y, 11.5, 3.6, 4.2, 2.9)) {
      if (((x >= 10 && x < 11) || (x >= 12.5 && x < 13.5)) && y >= 2.6 && y < 4.6) return 'g';
      return ell(x, y, 11.5, 3.6, 3.2, 1.9) ? 'd' : 'D';
    }
    if (x >= 14 && x < 15 && y >= 6 && y < 7) return 'm';
    if (ell(x, y, 8.5, 6.2, 6.5, 2.5)) return 'b';
    if (x < 2.6 && Math.abs(y - 6.2 - (f ? .5 : -.3)) < (2.6 - x) * 1 + .5) return 'f';
    if (ell(x, y, 7, 8.6, 2.8, 1)) return 'f';
  }, { b: S('#22180f', '#3e2e1e', '#604832', '#8c6c4c'), f: S('#2c2016', '#4a382a', '#6e5440', '#927258'), d: F('#a8f0e0', 50, false), D: F('#c8fff2', 170, false), g: F('#62ff9a'), m: F('#100a06') }, { outline: '#3e3024' });
  sp.barreleye = both([barrel(0), barrel(1)]);

  // Purpleback flying squid (Sthenoteuthis): swims mantle-first, glowing dorsal patch
  const purple = f => {
    const arms = strokes([[6, 3.5], [3, 2 + f], [0, 2.5 + f]], [[6, 4], [3, 4.5], [0, 4.5 - f]], [[6, 4.5], [3, 6 - f], [.4, 6.5 - f]]);
    return sprite(21, 8, (x, y) => {
      if (x >= 7 && x < 8 && y >= 3 && y < 4) return 'e';
      if (x >= 15 && x < 21 && Math.abs(y - 4) < (1 - Math.abs(x - 18) / 3) * 3.6) return 'f';
      if (x >= 8 && x < 19) { const u = (x - 8) / 11, hw = 2.4 * (1 - u * u * .8); if (Math.abs(y - 4) < hw) return y < 4 ? 'b' : 's'; }
      if (ell(x, y, 7, 4, 1.8, 1.8)) return 'b';
      if (arms(x, y)) return 'a';
    }, { b: S('#2a0a3a', '#4a1a6a', '#7a3aa0', '#b072dc'), s: S('#7a8098', '#a4aac0', '#c8cee0', '#eef2fc'), f: S('#3a1450', '#5a2478', '#8044a8', '#a868d0'), a: F('#9a6ab8', 255, false), e: F('#f0f4ff') }, { outline: '#1c0828' });
  };
  sp.purpleback = both([purple(0), purple(1)]);

  // Atolla jellyfish
  const atolla = s => sprite(17, 21, (x, y) => {
    const rx = 7.5 * s, ry = 5 + (1 - s) * 5;
    if (y <= 7.5 && ell(x, y, 8.5, 7.5, rx, ry)) return (y >= 5 && y < 6) || ((x | 0) % 3 === 0 && y > 3.5) ? 'c' : 'b';
    if (y > 7.5 && y <= 8.6 && Math.abs(x - 8.5) < rx) return 'r';
    for (let k = 0; k < 8; k++) {
      const tx = 8.5 + (k - 3.5) * rx / 4, len = k === 5 ? 12 : 5 + (k * 7) % 4;
      if (y > 8.6 && y < 8.6 + len && Math.abs(x - (tx + Math.round(Math.sin(y * .6 + k + s * 9) * .8))) < .5) return 't';
    }
  }, { b: S('#4a0a2a', '#8a1840', '#c8305a', '#ff6a8a'), c: F('#64102e'), r: S('#36081e', '#5a0e2e', '#801a40', '#a82a56'), t: F('#b03a5e', 210, false) }, { outline: '#3e0c24' });
  sp.atolla = both([atolla(1), atolla(.9), atolla(.8), atolla(.9)]);

  // Helmet jellyfish (Periphylla)
  const helmet = f => sprite(13, 18, (x, y) => {
    const s = f ? .9 : 1;
    if (y >= 1 && y < 9) { const u = (y - 1) / 8, hw = (1.2 + 4.8 * Math.sqrt(u)) * s; if (Math.abs(x - 6.5) < hw) return Math.abs(x - 6.5) > hw - 1.2 ? 'o' : 'b'; }
    if (y >= 9 && y < 10.2 && Math.abs(x - 6.5) < 6 * s) return 'r';
    for (const k of [-5, -3, -1, 1, 3, 5]) { const tx = 6.5 + k * s; if (y >= 10.2 && y < 14.2 + (k * k) % 3 && Math.abs(x - (tx + Math.round(Math.sin(y * .7 + k + f) * .7))) < .5) return 't'; }
  }, { b: S('#3a0838', '#5e1058', '#8a1c7a', '#c03aa4'), o: F('#d27ad2', 150), r: S('#2a0628', '#46104a', '#6a1a68', '#902a88'), t: F('#c64ea6', 210, false) }, { outline: '#2a0a2c' });
  sp.helmet = both([helmet(0), helmet(1)]);

  // Comb jelly and bloody-belly comb jelly (Lampocteis): rainbow comb rows drawn live
  sp.comb = sprite(9, 13, (x, y) => ell(x, y, 4.5, 6.5, 3.9, 6.1) && 'j', { j: F('#8cc8f0', 55) }, { outline: '#7fb8e0' });
  const bloody = f => sprite(13, 15, (x, y) => {
    const lob = f ? 1 : 0;
    if (ell(x, y, 6.5, 7, 2, 3)) return 's';
    if (ell(x, y, 6.5, 6, 5, 5.6)) return 'b';
    if (y > 9 && (ell(x, y, 3.2 - lob * .4, 11 + lob, 2.6, 3) || ell(x, y, 9.8 + lob * .4, 11 + lob, 2.6, 3))) return 'b';
  }, { b: S('#3a040c', '#6e0a1c', '#a41a34', '#d6404e'), s: F('#1c0208') }, { outline: '#56101c' });
  sp.bloody = both([bloody(0), bloody(1)]);

  // Vampire squid
  const vampire = f => sprite(15, 15, (x, y) => {
    if (ell(x, y, 3.2, 3.2, 1.8, 1.1) || ell(x, y, 11.8, 3.2, 1.8, 1.1)) return 'f';
    if (((x >= 5 && x < 7) || (x >= 8 && x < 10)) && y >= 7 && y < 8.6) return 'e';
    if (y < 8 && ell(x, y, 7.5, 5, 3.6, 4.6)) return 'b';
    if (y >= 7.5 && y < 13.5) { const hw = 3.5 + (y - 7.5) * (f ? .9 : .55); if (Math.abs(x - 7.5) < hw && !(y >= 12.5 && (x | 0) % 3 === 1)) return 'c'; }
  }, { b: S('#2a0a16', '#4a1224', '#701c34', '#9a2c48'), c: S('#1e0610', '#360c1c', '#561428', '#7a2038'), f: S('#3a0e1e', '#5e1830', '#842444', '#ae3858'), e: F('#58c8ff') }, { outline: '#14040a' });
  sp.vampire = both([vampire(0), vampire(1)]);

  // Glass squid
  sp.glass = sprite(11, 17, (x, y) => {
    if (y >= 1 && y < 3 && (ell(x, y, 2.2, 2, 1.4, 1) || ell(x, y, 8.8, 2, 1.4, 1))) return 'f';
    if (y < 12 && ell(x, y, 5.5, 6.5, 3.6, 5.6)) return ((x * 7 + y * 13) | 0) % 11 === 0 ? 's' : 'j';
    if (y >= 11.5 && y < 13 && ((x | 0) === 4 || (x | 0) === 6)) return 'e';
    if (y >= 11 && y < 13.5 && Math.abs(x - 5.5) < 2.5) return 'h';
    if (y >= 13.5 && y < 16.5 && [3, 5, 6, 8].includes(x | 0)) return 'a';
  }, { j: F('#9fd8f4', 60), s: F('#ff9a6a', 220), f: F('#bfe6ff', 110), h: F('#d8eefa', 160), e: F('#14202c'), a: F('#bfe0f4', 140, false) }, { outline: '#5e9cc4' });

  // Bigfin squid: broad fins above thin filaments that trail from the elbows.
  const bigfin = f => {
    const scaleX = 1.2, scaleY = 1.32, leftPad = 2.5;
    const flap = [0, .8, 1.4, .8][f], arms = [];
    for (let k = 0; k < 8; k++) {
      const s = k < 4 ? -1 : 1, i = k % 4, ex = 7.5 + s * (2.5 + i * 1.6), sw = Math.sin(f * Math.PI / 2 + k * .8);
      arms.push(
        [[7.5 + s * (.3 + i * .25), 11], [ex, 12.5], [ex + s * .3, 14.5]],
        [[ex + s * .3, 14.5], [ex + sw * .5, 30], [ex + Math.sin(f * Math.PI / 2 + k + 1.5) * .7, 50 - (k * 7) % 6]],
      );
    }
    const A = strokes(...arms.map(c => c.map(([x, y]) => [(x + leftPad) * scaleX, y * scaleY])));
    return sprite(26, 69, (x, y) => {
      const X = x / scaleX - leftPad, Y = y / scaleY;
      if (ell(X, Y, 6.25, 7.35, .66, 1.05) || ell(X, Y, 8.75, 7.35, .66, 1.05)) return 'e';
      if (ell(X, Y, 7.5, 5.5, 2.4, 5)) return Y < 6 && (x | 0) % 3 === 0 && (y | 0) % 4 === 0 ? 's' : 'b';
      if (ell(X, Y, 7.5, 4 - flap * .6, 7.2 - flap * .4, 2.4 + flap * .5)) return 'f';
      if (ell(X, Y, 7.5, 9.8, 2.6, 1.6)) return 'b';
      if (A(x, y)) return 'a';
    }, { b: S('#7a2c2c', '#bc5a4e', '#ec927c', '#ffd2bc'), s: F('#8e3a36'), f: S('#9a4a44', '#d0786a', '#f2a490', '#ffd4c2'), a: F('#e6ac98', 255, false), e: F('#140606') }, { outline: '#3e1418' });
  };
  sp.bigfin = both([bigfin(0), bigfin(1), bigfin(2), bigfin(3)]);

  // Dumbo octopus traced from the reference in its spread-fin pose.
  const dumboRows = [
    '........ooooo........',
    '.......ohhhhho.......',
    '......lhhhhhhhl......',
    '......lhhhhhhll......',
    '..hhmmlllhhhhhlmmhh..',
    '.hmoomllllllhhlmoomh.',
    'mloomlllllllllllmoolm',
    'ommmmolllllllllommmmo',
    '.mmm.dllllllllld.mmm.',
    '.....doellllleod.....',
    '....domemmmmmemod....',
    '...oommmmmmmmmmmoo...',
    '..dmmoommmmmmmoommd..',
    '..olmoommmommmoomlo..',
    '.dmoddommooommoddomd.',
    '..ddddomodddomodddd..',
    '.....dood...dood.....',
    '......dd.....dd......',
  ];
  const dumboPalette = { h: '#ffd84e', l: '#ffb52d', m: '#fa9922', o: '#e8771b', d: '#97340d', e: '#061b2e' };
  const dumbo = f => {
    const phase = f * TAU / SWIM_FRAMES;
    const width = dumboRows[0].length;
    const rows = Array.from({ length: dumboRows.length + 2 }, (_, y) => Array.from({ length: width }, (_, x) => {
      if (y > 8) {
        const arm = clamp((y - 11) / 6, 0, 1);
        const ripple = Math.round(arm * 2 * Math.sin(phase - 1.2 - x * .45));
        return dumboRows[y - ripple]?.[x] ?? '.';
      }
      const edge = Math.min(x, width - 1 - x);
      if (edge >= 5) return dumboRows[y][x];
      const offset = x < width / 2 ? 0 : .35;
      const lift = Math.round((1 + Math.cos(phase - offset)) * (1 - edge / 5));
      return y + lift <= 8 ? dumboRows[y + lift][x] : '.';
    }).join(''));
    return gridSprite(rows, dumboPalette);
  };
  sp.dumbo = both(Array.from({ length: SWIM_FRAMES }, (_, f) => dumbo(f)));

  // Greenland shark (Somniosus microcephalus): heavy, mottled, and blunt-snouted.
  const sharkProfile = [
    [1, 9.5, 12.4], [3, 7.8, 13.7], [6, 6.7, 14.7], [10, 5.8, 15.4],
    [16, 5.3, 16.2], [21, 4.6, 16.8], [33, 4.6, 16.1], [35, 4, 16],
    [36, 3.4, 16], [39, 3.4, 15.5], [40.5, 4.1, 15.3], [42, 5.9, 14.8],
    [46.5, 6.5, 14], [47.5, 5.5, 13.9], [49.5, 5.5, 13.7], [50.5, 7, 13.6],
    [55, 7.5, 12.4], [58, 8.2, 11.9], [62, 8.2, 11.9],
  ];
  const sharkPalette = {
    b: F('#254e46'), d: F('#193e3a'), h: F('#578a74'), m: F('#315f53'),
    u: F('#3d6c5d'), k: F('#102f32'), e: F('#b4cbb0'),
  };
  const shark = f => {
    const phase = f * TAU / SWIM_FRAMES;
    return sprite(70, 21, (x, y) => {
      const rear = Math.max(0, (52 - x) / 52);
      // The tail sweeps laterally, so a side view shows the rear shortening and extending.
      const sweep = Math.sin(phase - rear * 1.6);
      const foreshortening = 4.4 * sweep ** 2 + .7 * sweep + .03;
      const nose = 70 - x + rear ** 1.7 * foreshortening;
      const tail = nose - 58.5;
      if (tail >= 0 && tail < 11) {
        const upper = 8.3 - tail * .52;
        const upperBottom = Math.min(11.8 - tail * .27, upper + (11 - tail) * 1.35 + .9);
        if (y >= upper && y < upperBottom) return y < upper + .95 ? 'h' : 'b';
        const lower = 12.3 + tail * .72;
        if (tail < 6.7 && y >= 11.3 && y < lower) return y > lower - 1.1 ? 'u' : 'd';
      }

      const fin = (y - 13.05) / 5.05;
      if (fin >= 0 && fin < 1 && nose >= 20.7 + 4 * fin && nose < 25.3 + 2.5 * fin) {
        return fin > .82 || nose < 21.35 + 4 * fin ? 'h' : 'b';
      }
      if (nose >= 39.5 && nose < 42 && y >= 14 && y < 16.1) return 'u';

      const station = sharkProfile.findIndex(([end]) => nose < end);
      if (station < 1) return;
      const [start, top, bottom] = sharkProfile[station - 1];
      const [end, nextTop, nextBottom] = sharkProfile[station];
      const u = (nose - start) / (end - start);
      const back = lerp(top, nextTop, u), belly = lerp(bottom, nextBottom, u);
      if (y < back || y >= belly) return;
      if (nose >= 11.5 && nose < 13.5 && y >= 11.4 && y < 13.1) return nose < 12.5 && y < 12.3 ? 'e' : 'k';
      if (y >= 11.7 && y < 14.7 && [16, 18, 20].includes(nose | 0)) return 'k';
      if (nose >= 5.5 && nose < 9.7 && y >= 14.25 && y < 15) return;
      if (y < back + .95) return 'h';
      if (y > belly - 1.6 - bay(nose | 0, y | 0) * .6) return 'u';
      if ((Math.floor(nose) * 13 + Math.floor(y) * 19) % 47 < 3) return 'm';
      return y > back + (belly - back) * .6 ? 'd' : 'b';
    }, sharkPalette, { outline: '#153333' });
  };
  sp.shark = both(Array.from({ length: SWIM_FRAMES }, (_, f) => shark(f)));

  // Humpback whale, traced nose to tail. Each station marks the top and bottom of the silhouette.
  const humpbackProfile = [
    [0, 15, 18], [3, 12, 20], [9, 10, 23], [16, 9, 25], [21, 8, 26],
    [29, 9.5, 28], [45, 9.5, 28], [51, 8.5, 27], [56, 5.5, 26], [60, 4, 25],
    [62, 4, 24.5], [63, 10, 24], [69, 11, 22], [76, 13.5, 20], [81, 15, 18.5], [85, 14, 18],
  ];
  const humpbackBounds = Array.from({ length: humpbackProfile.at(-1)[0] }, (_, col) => {
    const x = col + .5;
    const station = humpbackProfile.findIndex(([end]) => x < end);
    const [start, top, bottom] = humpbackProfile[station - 1];
    const [end, nextTop, nextBottom] = humpbackProfile[station];
    const u = (x - start) / (end - start);
    return [lerp(top, nextTop, u), lerp(bottom, nextBottom, u)];
  });
  const humpbackPalette = {
    b: F('#213451'), h: F('#3b5274'), d: F('#14233a'),
    p: F('#8498b1'), g: F('#516988'), e: F('#081827'),
  };
  const humpback = f => {
    const phase = f * TAU / SWIM_FRAMES, width = 96;
    const finSwing = Math.sin(phase - .9);
    return sprite(width, 39, (sx, y) => {
      const x = width - sx;
      const rear = Math.max(0, (x - 31) / (width - 31));
      y -= 5.4 * rear ** 1.55 * Math.sin(phase - rear * 1.4);

      const finDepth = (y - 22) / (12 + finSwing * 2);
      const finEdge = x - (38 + (9 + finSwing * 2) * finDepth);
      const finHalfWidth = 4.4 - 2.7 * finDepth;
      if (finDepth >= 0 && finDepth < 1 && Math.abs(finEdge) < finHalfWidth) {
        return finEdge < 1.8 - finHalfWidth || finDepth > .88 ? 'p' : 'b';
      }

      const bounds = humpbackBounds[Math.floor(x)];
      if (bounds) {
        const [back, belly] = bounds;
        if (y >= back && y < belly) {
          if (x >= 22 && x < 25 && y >= 17 && y < 20) {
            return x >= 23 && x < 24 && y >= 18 && y < 19 ? 'e' : 'p';
          }
          if (x < 18 && y >= 16.5 + x * .10 && y < 18 + x * .10) return 'd';
          if (x < 60 && y > belly - (x < 34 ? 5 : 2.5) && y > 18 + x * .095) {
            const pleat = y - 17 - x * .15;
            return x < 32 && (Math.abs(pleat - 2) < .6 || Math.abs(pleat - 4.5) < .6) ? 'g' : 'p';
          }
          if (y < back + 1.25) return 'h';
          if (y > back + (belly - back) * .68) return 'd';
          return 'b';
        }
      }

      const tail = x - 80;
      const upperTip = 15 - tail * .58, fork = Math.max(0, tail - 4);
      if (tail >= 0 && y >= upperTip && y < 18.5 + tail * .36) {
        if (y < 17 - fork * .46) return y < upperTip + 1.2 ? 'h' : 'b';
        if (tail < 13 && y >= 16 + fork * .26) return y < 18 + tail * .36 ? 'b' : 'd';
      }

      const farFinDepth = (y - 24) / (9 - finSwing);
      if (farFinDepth >= 0 && farFinDepth < 1 && Math.abs(x - (27 + farFinDepth * 6)) < 3 - farFinDepth) {
        return farFinDepth > .76 ? 'g' : 'd';
      }
    }, humpbackPalette, { outline: '#121e32' });
  };
  sp.humpback = both(Array.from({ length: SWIM_FRAMES }, (_, f) => humpback(f)), 1.25);

  // Giant squid — rare
  const squid = f => {
    const phase = f * TAU / 8;
    const squeeze = (.5 - .5 * Math.cos(phase)) ** 3;
    const spread = 1 - squeeze * .65;
    const mantleEnd = 59 - squeeze * 2;
    const finCenter = 55.5 - squeeze * 2;
    const finHeight = 4.2 + Math.cos(phase) * 1.5;
    const arms = [], tents = [];
    for (let k = 0; k < 8; k++) {
      const offset = k - 3.5, y0 = 9.5 + offset * .55;
      arms.push([[30, y0], [18, 9.5 + offset * spread + Math.sin(phase + k * .45) * 2],
        [7 + k % 3 - squeeze * 2, 9.5 + offset * 1.7 * spread + Math.sin(phase + k * .45 - 1) * 2]]);
    }
    const upperTip = 9.5 - 3.5 * spread + Math.sin(phase - 1) * 1.7;
    const lowerTip = 9.5 + 4 * spread + Math.sin(phase - 2) * 1.7;
    tents.push([[30, 9], [15, 9.5 - 6 * spread], [1.5, upperTip]],
      [[30, 10], [15, 9.5 + 6 * spread], [1.5, lowerTip]]);
    const A = strokes(...arms), T = strokes(...tents);
    return sprite(62, 20, (x, y) => {
      if (x >= 33 && x < 36 && y >= 8 && y < 11) return x >= 34 && x < 35 && y >= 9 && y < 10 ? 'p' : 'e';
      if (Math.abs(y - 9.5) < (1 - Math.abs(x - finCenter) / 5.5) * finHeight) return 'f';
      if (x >= 35 && x < mantleEnd) { const u = (x - 35) / (mantleEnd - 35), hw = (5.2 - squeeze * 1.4) * (1 - u * u * .85); if (Math.abs(y - 9.5) < hw) return 'b'; }
      if (ell(x, y, 32.5, 9.5, 4, 3.6)) return 'b';
      if (x < 3.5 && (Math.abs(y - upperTip) < 1.2 || Math.abs(y - lowerTip) < 1.2)) return 'a';
      if (T(x, y)) return 't';
      if (A(x, y)) return 'a';
    }, { b: S('#4a120a', '#842616', '#c0442a', '#f27a50'), f: S('#3e0e08', '#6a1c12', '#9c321e', '#cc5636'), a: F('#b03a28'), t: F('#c84a34', 255, false), e: F('#f0f4f8'), p: F('#05080c') }, { outline: '#24080a' });
  };
  sp.squid = both(Array.from({ length: 8 }, (_, f) => squid(f)));

  // Sperm whale — very rare, far in the background
  const whaleProfile = [
    [1, 12, 18], [2, 10, 21], [3, 9, 23], [5, 8, 24.5], [8, 8, 25],
    [15, 8, 25], [16, 8.7, 25], [29, 8.7, 25], [30, 9.3, 25],
    [41, 9.3, 24.2], [42, 8.4, 24.2], [51, 8.4, 23.1], [52, 7.3, 23],
    [54, 6, 22.6], [55, 5.2, 22.5], [59, 5.2, 22.1], [59.5, 8.2, 22],
    [61, 9.3, 21.7], [67, 10.5, 20.9], [75, 12.2, 19.7],
    [83, 14, 17.8], [86, 14.4, 16.8], [89, 13.9, 16.6],
  ];
  const whaleBounds = Array.from({ length: 89 }, (_, col) => {
    const x = col + .5;
    if (x < whaleProfile[0][0]) return null;
    const i = whaleProfile.findIndex(([end]) => x < end);
    const [start, top, bottom] = whaleProfile[i - 1];
    const [end, nextTop, nextBottom] = whaleProfile[i];
    const u = (x - start) / (end - start);
    return [lerp(top, nextTop, u), lerp(bottom, nextBottom, u)];
  });
  const whalePalette = {
    b: F('#192e48'), d: F('#102238'), h: F('#294363'), r: F('#536e92'),
    g: F('#345174'), j: F('#6680a0'), e: F('#091724'), p: F('#e0ebfa'),
  };
  const whaleDorsal = [8.4, 8.4, 7.7, 7, 6.3, 6.3, 6.3, 6.3, 6.3, 8.8, 9.3, 9.3];
  const whale = f => {
    const phase = f * TAU / SWIM_FRAMES;
    return sprite(100, 32, (x, y) => {
      const rear = Math.max(0, (57 - x) / 57);
      y -= 7 * rear ** 1.85 * Math.sin(phase - rear * 1.25);
      const nose = 100 - x;

      // The forked flukes share the same traveling bend as the caudal peduncle.
      const tail = nose - 85;
      const flare = .08 * Math.cos(phase - 1.25) * tail;
      const tip = 14.3 - tail * .43 - flare;
      const upperEdge = Math.min(17 - Math.max(0, tail - 4) * .56 + flare, tip + Math.max(1, (14 - tail) * 1.2));
      if (tail >= 0 && tail < 14 && y >= tip && y < upperEdge) return y < tip + 1 ? 'r' : 'b';
      const lowerEdge = 17.4 + tail * .68 + flare;
      if (tail >= 0 && tail < 10.5 && y >= 16.1 + Math.max(0, tail - 4) * .44 && y < lowerEdge) {
        return y > lowerEdge - 1 ? 'g' : 'b';
      }

      const fin = (y - 22) / 4.6;
      if (fin >= 0 && fin < 1 && Math.abs(nose - (39 + fin * 4.1)) < 2.2 - fin) {
        return fin > .78 || nose < 38.4 + fin * 4.1 ? 'g' : 'h';
      }

      const bounds = whaleBounds[Math.floor(nose)];
      if (!bounds) return;
      const [back, belly] = bounds;
      const crest = whaleDorsal[Math.floor(nose) - 51];
      if (crest !== undefined && y < 9.5) {
        if (y < crest) return;
        if (y < crest + .9) return 'r';
        return nose >= 55 && nose < 60 ? 'd' : 'h';
      }
      if (y < back || y >= belly) return;
      if (nose >= 24 && nose < 31 && y >= 18.5 && y < 23.2) {
        if (nose > 26 && nose < 29 && y >= 20 && y < 22.3) {
          return nose >= 27 && nose < 28 && y < 21 ? 'p' : 'e';
        }
        if (y < 19.4 || y > 22.5) return 'h';
      }
      if (nose >= 5 && nose < 29 && y > 22.7) {
        if (y < 23.7 && nose < 24) return 'e';
        return y < 24.5 && nose < 22 ? 'j' : 'g';
      }
      if (y < back + 1) return 'r';
      if (y < back + 3 + bay(nose | 0, y | 0) * 1.5) return 'h';
      if (y > back + (belly - back) * .67) return 'd';
      if ((Math.floor(nose) * 11 + Math.floor(y) * 17) % 107 === 0) return 'g';
      return 'b';
    }, whalePalette, { outline: '#0d1c2e' });
  };
  sp.whale = both(Array.from({ length: SWIM_FRAMES }, (_, f) => whale(f)), 1.25);

  // Krill (Euphausiacea): translucent, with blue photophores
  const krill = f => {
    const ant = strokes([[8, 1.5], [10, 0], [11.6, .2]]);
    return sprite(12, 5, (x, y) => {
      if (x >= 8 && x < 9 && y >= 1 && y < 2) return 'p';
      const yc = 2 + ((5.5 - Math.min(x, 5.5)) / 4) ** 2 * .9;
      if (x > 1.4 && x < 9.5 && Math.abs(y - yc) < 1.2 - Math.abs(x - 6) * .05) return (x | 0) === 4 || (x | 0) === 7 ? 'g' : 'b';
      if (x <= 1.6 && Math.abs(y - 3) < 1.2) return 'b';
      if (y >= 3 && y < 4.6 && [3, 5, 7].includes((x | 0) - (f ? 1 : 0))) return 'a';
      if (ant(x, y)) return 'a';
    }, { b: S('#7a2a2a', '#c05046', '#f08a6e', '#ffc4a8'), a: F('#e07a62', 220, false), g: F('#6ad0ff'), p: F('#120404') }, { outline: '#4a1414' });
  };
  sp.krill = both([krill(0), krill(1)]);

  // Sea pig, isopod, brittle star, glass sponge
  const seapig = f => sprite(13, 9, (x, y) => {
    if ((x >= 9 && x < 10 && y >= 0 && y < 2.5) || (x >= 7 && x < 8 && y >= 1 && y < 2.5)) return 'a';
    if (ell(x, y, 6.5, 4.6, 5.8, 2.4)) return 'b';
    if (y >= 6.5 && y < 8.4 && (f ? [2, 5, 8, 11] : [3, 6, 9]).includes(x | 0)) return 'l';
  }, { b: S('#6a3458', '#a8608e', '#d692ba', '#ffcce6'), l: S('#562a48', '#8c4c76', '#ba76a0', '#e09ec6'), a: F('#ffc0de') }, { outline: '#36182c' });
  sp.seapig = both([seapig(0), seapig(1)]);
  const isopod = f => {
    const ant = strokes([[13, 4.5], [15, 2], [16.5, 3]]);
    return sprite(17, 8, (x, y) => {
      if (x >= 12 && x < 13 && y >= 3.5 && y < 4.5) return 'p';
      if (y < 6.2 && ell(x, y, 7.5, 6.2, 6.8, 5)) return (x | 0) % 2 && y > 1.8 ? 's' : 'b';
      if (y >= 6.2 && y < 7.8 && (f ? [2, 4, 6, 8, 10, 12] : [3, 5, 7, 9, 11]).includes(x | 0)) return 'a';
      if (ant(x, y)) return 'a';
    }, { b: S('#34304a', '#5e5880', '#9690b8', '#d0cae8'), s: S('#26223a', '#48426a', '#76709c', '#aaa4cc'), a: F('#948cb4', 255, false), p: F('#0c1a10') }, { outline: '#1c1928' });
  };
  sp.isopod = both([isopod(0), isopod(1)]);
  const brittle = f => {
    const arm = strokes(...[0, 1, 2, 3, 4].map(i => { const a = -Math.PI / 2 + i * TAU / 5 + .25, c = .5 * Math.sin(f * 2.1 + i * 1.7);
      return [[6, 3], [6 + Math.cos(a) * 3, 3 + Math.sin(a) * 1.3], [6 + Math.cos(a + c) * 5.6, 3 + Math.sin(a + c) * 2.4]]; }));
    return sprite(12, 6, (x, y) => (ell(x, y, 6, 3, 1.4, 1) || arm(x, y)) && 'b', { b: S('#6a2c14', '#a85224', '#e48848', '#ffbc84') }, { outline: '#2a140c' });
  };
  sp.brittle = both([brittle(0), brittle(1), brittle(2), brittle(1)]);
  // Yeti crab (Kiwa hirsuta): pale, eyeless, with long arms covered in shaggy blond setae it waves to farm bacteria
  const yeti = f => {
    const lift = f === 1 ? -1.5 : f === 2 ? -.5 : 0;
    const arms = strokes([[7, 5], [3.5, 2.5 + lift], [.6, 3.5 + lift]], [[13, 5], [16.5, 2.5 + lift], [19.4, 3.5 + lift]]);
    return sprite(20, 11, (x, y) => {
      if (ell(x, y, 10, 6, 4.2, 2.6)) return (x | 0) % 3 === 0 && y < 5.5 ? 's' : 'b';
      if (ell(x, y, 10, 4.2, 2.2, 1)) return 'b';
      if (arms(x, y)) return 'a';
      // shaggy fur hanging under each arm
      for (const [x0, x1, s] of [[.6, 6.5, -1], [13.5, 19.4, 1]]) if (x >= x0 && x < x1) {
        const u = s < 0 ? (6.5 - x) / 5.9 : (x - 13.5) / 5.9, ay = 2.8 + lift + (1 - u) * 2 + 1, len = 2 + ((x * 7) | 0) % 3;
        if (y >= ay && y < ay + len) return ((x + y) | 0) % 2 ? 'h' : 'H';
      }
      if (y >= 8 && y < 10.6 && [6, 8, 12, 14].includes((x | 0) + (f % 2))) return 'l';
    }, { b: S('#8a8274', '#c0b8a6', '#e6e0d2', '#fffbf2'), s: F('#cfc6b4'), a: F('#efe6d2'), h: F('#f6e29a'), H: F('#e8c870'), l: F('#d0c6b0', 255, false) }, { outline: '#3a3226' });
  };
  sp.yeti = both([yeti(0), yeti(1), yeti(2), yeti(1)]);

  sp.sponge = sprite(12, 28, (x, y) => {
    const t = y / 28, hw = y < 2 ? 4.4 : 1.2 + 3.4 * Math.sin(Math.PI * (1 - t) * .92), dx = x - 6;
    if (Math.abs(dx) > hw) return null;
    if (y < 1.5 || Math.abs(dx) > hw - 1) return 'e';
    return ((x + y) | 0) % 4 === 0 || ((x - y + 40) | 0) % 4 === 0 ? 'l' : 'h';
  }, { l: F('#a9c4cc', 200), e: F('#d6e8ee'), h: F('#1e2e38', 110) }, { outline: '#16232a' });

  return sp;
}

/* ---------- scene ---------- */
export function sea(root, selector) {
  const canvas = root.querySelector('.sea-canvas'), ctx = canvas.getContext('2d');
  const resumeEl = root.querySelector('.resume'), sheetEl = root.querySelector('.sheet') || resumeEl;
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const SP = makeSprites();
  const FADE = 150, FLOOR = 118;

  let P = 4, W = 0, H = 0, t = 0, waterBg = null, sceneBg = null, floorY = [], bands = {}, lay = {}, rockGrid = null, wide = true;
  let movers = [], drifters = [], walkers = [], crawlers = [], decor = [], snow = [], angler = null, dumbo = null;
  const summoned = new Map(); // kind -> creature brought in by the buttons under the sea
  let feat = {};
  const cool = {};
  let dirT = 0, drT = 2;
  const floorAt = x => floorY[clamp(Math.round(x), 0, floorY.length - 1)] ?? H;
  const isRock = (x, y) => { x |= 0; y |= 0; return x >= 0 && y >= 0 && x < W && y < H && rockGrid[y * W + x] === 1; };

  function glow(x, y, r, c, a) {
    if (a <= .01 || r <= .5) return;
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, `rgba(${c},${a})`); g.addColorStop(.35, `rgba(${c},${a * .35})`); g.addColorStop(1, `rgba(${c},0)`);
    ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = g; ctx.fillRect(x - r, y - r, r * 2, r * 2);
    ctx.globalCompositeOperation = 'source-over';
  }
  const px = (x, y, c, w = 1, h = 1) => { ctx.fillStyle = c; ctx.fillRect(Math.round(x), Math.round(y), w, h); };
  const draw = (spr, frame, x, y, dir) => { const fr = dir < 0 ? spr.l : spr.r; ctx.drawImage(fr[((frame % fr.length) + fr.length) % fr.length], Math.round(x), Math.round(y)); };
  const stepA = a => Math.round(clamp(a, 0, 1) * 4) / 4;

  /* --- open water around the résumé --- */
  function measure() {
    const r = root.getBoundingClientRect(), rel = el => { const b = el.getBoundingClientRect(); return { x0: (b.left - r.left) / P, x1: (b.right - r.left) / P, y0: (b.top - r.top) / P, y1: (b.bottom - r.top) / P }; };
    const res = rel(sheetEl), fl = H - FLOOR / P;
    lay = { res, fl };
    bands = {
      top: { x0: 0, x1: W, y0: FADE * .55 / P, y1: res.y0 - 3 },
      mid: { x0: 0, x1: W, y0: res.y0 + 8, y1: res.y1 - 8 },            // swims behind the résumé and out the other side
      bottom: { x0: 0, x1: W, y0: res.y1 + 4, y1: fl - 8 },
      left: { x0: 2, x1: res.x0 - 3, y0: res.y0 - 24, y1: res.y1 + 6 },       // jellies & squids rise and sink here
      right: { x0: res.x1 + 3, x1: W - 2, y0: res.y0 - 24, y1: res.y1 + 6 },
    };
    for (const k in bands) if (bands[k].x1 - bands[k].x0 < 16 || bands[k].y1 - bands[k].y0 < 10) delete bands[k];
    bands.all = { x0: 0, x1: W, y0: FADE * .55 / P, y1: fl - 6 };
    if (bands.mid && !bands.left) delete bands.mid;
  }
  const waterNow = () => [...movers, ...drifters, angler, dumbo].filter(m => m && m.on && m.layer !== 'far');
  function pickLane(bn, h, self) {
    const b = bands[bn]; let best = b.y0, bestD = -1;
    const others = waterNow().filter(m => m !== self && !m.vertical);
    for (let k = 0; k < 12; k++) {
      const y = R(b.y0, Math.max(b.y0, b.y1 - h)); let d = 1e9;
      for (const m of others) { const o = m.box(); d = Math.min(d, Math.max(0, o.y - (y + h), y - (o.y + o.h))); }
      if (d > bestD) { bestD = d; best = y; }
    }
    return best;
  }
  function pickColumn(bn, w, self) {
    const b = bands[bn]; let best = b.x0, bestD = -1;
    const others = drifters.filter(m => m !== self && m.on && m.band === bn);
    for (let k = 0; k < 10; k++) {
      const x = R(b.x0, Math.max(b.x0, b.x1 - w)); let d = 1e9;
      for (const m of others) d = Math.min(d, Math.max(0, m.x - (x + w), x - (m.x + m.w)));
      if (d > bestD) { bestD = d; best = x; }
    }
    return best;
  }

  /* ---------- horizontal movers ---------- */
  class Mover {
    constructor(kind, def, band) {
      Object.assign(this, { kind, def, band, on: true, layer: def.layer || 'mid', mass: def.mass || 1, ph: R(0, TAU), yo: 0, ya: 0, want: 0, boost: 0, climb: 0 });
      this.spr = def.spr && SP[def.spr];
      this.w = this.spr ? this.spr.w : def.w; this.h = this.spr ? this.spr.h : def.h;
      this.speed = R(...def.speed); this.dir = Math.random() < .5 ? 1 : -1;
      this.x = this.dir > 0 ? -this.w - 2 : W + 2;
      this.y0 = pickLane(band, this.h, this); this.y = this.y0;
    }
    box() { return { x: this.x, y: this.y, w: this.w, h: this.h }; }
    update(dt) {
      this.ya = steer(this.ya, this.want, dt);
      this.boost = Math.max(0, this.boost - dt * .6);
      const phase = (t * this.def.fps + this.ph * 3) * TAU / (this.spr?.r.length || 1);
      let thrust = 1, lift = 0;
      if (this.kind === 'squid') thrust = .55 + 2 * (.5 - .5 * Math.cos(phase)) ** 3;
      if (this.def.stroke) {
        thrust += this.def.stroke.thrust * Math.cos(phase - 1.2);
        lift = this.def.stroke.lift * Math.sin(phase - 1.5);
      }
      this.x += this.dir * this.speed * (1 + this.boost) * thrust * dt;
      if (this.def.dive && Math.random() < dt / 9) this.climb = R(-6, 6); // squids angle up or down now and then
      this.climb *= Math.pow(.6, dt); this.yo += this.climb * dt;
      const b = bands[this.band] || { y0: 0, y1: H };
      this.y = clamp(this.y0 + this.yo + this.ya + lift + Math.sin(t * (this.def.bobF || .7) + this.ph) * (this.def.bob ?? 1.2), b.y0 - 2, Math.max(b.y0, b.y1 - this.h));
      if ((this.dir > 0 && this.x > W + 3) || (this.dir < 0 && this.x + this.w < -3)) this.on = false;
    }
    draw() {
      if (this.def.draw) return this.def.draw(this);
      if (this.def.alpha) ctx.globalAlpha = this.def.alpha;
      draw(this.spr, Math.floor(t * (this.def.fps || 5) + this.ph * 3), this.x, this.y, this.dir);
      ctx.globalAlpha = 1;
      this.def.after?.(this);
    }
  }
  class School extends Mover {
    constructor(kind, def, band) {
      const spr = SP[def.spr], n = RI(...def.n), rows = n > 4 ? 2 : 1, cols = Math.ceil(n / rows), sx = spr.w + 3, sy = spr.h + 3;
      super(kind, { ...def, w: cols * sx + sx / 2, h: rows * sy }, band);
      Object.assign(this, { spr, w: cols * sx + sx / 2, h: rows * sy, scatter: 0 });
      this.x = this.dir > 0 ? -this.w - 2 : W + 2; this.y0 = pickLane(band, this.h, this); this.y = this.y0;
      this.members = Array.from({ length: n }, (_, i) => {
        const row = i % rows, col = (i / rows) | 0;
        return { ox: col * sx + (row % 2) * sx / 2, oy: row * sy + R(0, 1), ph: R(0, TAU), curious: def.prey && Math.random() < .35, alive: true, eaten: false, x: 0, y: 0, dir: this.dir };
      });
      for (const m of this.members) { m.x = this.x + m.ox; m.y = this.y + m.oy; }
    }
    update(dt) {
      super.update(dt);
      this.on = true;
      this.scatter = Math.max(0, this.scatter - dt * .5);
      const a = angler && angler.on && angler.mode === 'cruise' && angler.cd <= 0 ? angler : null;
      let anyIn = false;
      for (const m of this.members) {
        if (!m.alive || m.eaten) { if (m.eaten) anyIn = true; continue; }
        const sp = 1 + this.scatter * 1.2;
        let tx = this.x + m.ox * sp + Math.sin(t * .9 + m.ph) * 1.5, ty = this.y + (m.oy - this.h / 2) * sp + this.h / 2 + Math.sin(t * 1.3 + m.ph) * 1;
        m.lured = false;
        if (a && m.curious && Math.hypot(a.lx - m.x, a.ly - m.y) < 55) { m.lured = true; tx = a.lx - (m.x < a.lx ? this.spr.w * .8 : -1); ty = a.ly - 1; }
        const k = Math.min(1, dt * (m.lured ? .8 : 2.2)), nx = lerp(m.x, tx, k);
        m.dir = Math.abs(nx - m.x) > .03 ? Math.sign(nx - m.x) : this.dir;
        m.x = nx; m.y = lerp(m.y, ty, k);
        if (!m.lured && angler && angler.on) { const o = angler.box(); if (hit({ x: m.x, y: m.y, w: this.spr.w, h: this.spr.h }, o, 1)) m.y += (m.y + this.spr.h / 2 < o.y + o.h / 2 ? -1 : 1) * 14 * dt; }
        if (m.x > -this.spr.w - 4 && m.x < W + 4) anyIn = true;
      }
      const past = (this.dir > 0 && this.x > W) || (this.dir < 0 && this.x + this.w < 0);
      if ((past && !anyIn) || !this.members.some(m => m.alive)) this.on = false;
    }
    draw() { for (const m of this.members) if (m.alive) draw(this.spr, Math.floor(t * 6 + m.ph * 3), m.x, m.y, m.dir); this.def.after?.(this); }
  }

  class Krill extends Mover {
    constructor(kind, def, band) {
      super(kind, { ...def, w: 40, h: 18 }, band);
      this.spr = SP.krill; this.w = 40; this.h = 18;
      this.x = this.dir > 0 ? -this.w - 2 : W + 2; this.y0 = pickLane(band, this.h, this); this.y = this.y0;
      this.members = Array.from({ length: RI(4, 7) }, () => ({ ox: R(0, 30), oy: R(0, 12), x: 0, y: 0, vx: 0, vy: 0, kick: R(0, .8), beat: 0, alive: true, ph: R(0, TAU) }));
      for (const m of this.members) { m.x = this.x + m.ox; m.y = this.y + m.oy; }
    }
    update(dt) {
      super.update(dt); this.on = true;
      let anyIn = false;
      for (const m of this.members) {
        m.kick -= dt; m.beat = Math.max(0, m.beat - dt);
        if (m.kick <= 0) {
          if (Math.random() < .12) { m.vx -= this.dir * R(22, 34); m.vy += R(-7, -2); m.kick = R(.6, 1.2); } // tail-flip backwards
          else { m.vx += this.dir * R(7, 13); m.vy += R(-3.5, 3.5); m.beat = .25; m.kick = R(.25, .9); }   // swimming burst
        }
        m.vx += ((this.x + m.ox) - m.x) * 1.2 * dt; m.vy += ((this.y + m.oy) - m.y) * 1.2 * dt;          // stay with the swarm
        const drag = Math.exp(-3.2 * dt); m.vx *= drag; m.vy *= drag;
        m.x += m.vx * dt; m.y += m.vy * dt;
        if (m.x > -14 && m.x < W + 14) anyIn = true;
      }
      const past = (this.dir > 0 && this.x > W) || (this.dir < 0 && this.x + this.w < 0);
      if (past && !anyIn) this.on = false;
    }
    box() { let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; for (const m of this.members) { x0 = Math.min(x0, m.x); y0 = Math.min(y0, m.y); x1 = Math.max(x1, m.x + 12); y1 = Math.max(y1, m.y + 6); } return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 }; }
    draw() {
      for (const m of this.members) {
        draw(this.spr, m.beat > 0 ? Math.floor(t * 18) : 0, m.x, m.y, this.dir); // they keep facing forward even mid-flip
        glow(m.x + (this.dir > 0 ? 5 : 7), m.y + 3, 2.5, '90,190,255', .35 + .25 * Math.sin(t * 3 + m.ph));
      }
    }
  }

  const drawGulper = m => {
    const d = m.dir, n = m.w - 6, hx = d > 0 ? m.x + m.w - 6 : m.x + 6, y = m.y + m.h / 2, pts = [];
    for (let i = 0; i < n; i++) pts.push([hx - d * i, y + Math.round(Math.sin(i * .32 - t * 2.4) * (.4 + i * .09))]);
    for (const [x, yy] of pts) px(x, yy - 1, '#433660', 1, 3);
    pts.forEach(([x, yy], i) => px(x, yy, '#211b30', 1, i < 6 ? 2 : 1));
    const g = Math.round(1.5 + Math.sin(t * .8 + m.ph) * 1.5);
    for (let i = 0; i < 6; i++) { px(hx + d * i, y - 1, '#5a4a78'); px(hx + d * i, y + 1 + Math.round(g * (1 - i / 6) + i * .3), '#5a4a78'); }
    for (let i = 1; i < 5; i++) for (let j = 0; j <= g; j++) px(hx + d * i, y + j, '#140f1e');
    px(hx + d * 4, y - 2, '#c9d8ff');
    const [tx, ty] = pts[pts.length - 1];
    px(tx, ty, '#ffb3d2'); glow(tx + .5, ty + .5, 5 + Math.sin(t * 3.3) * 1.5, '255,80,150', .8);
  };
  const drawSiph = m => {
    const d = m.dir, n = (m.w / 2) | 0, hx = d > 0 ? m.x + m.w : m.x, y = m.y + 3;
    for (let j = 0; j < 3; j++) px(hx + d * (1 + j * 2), y + (j % 2 ? 1 : -1), 'rgba(170,215,255,.6)', 2, 2);
    for (let i = 0; i < n; i++) {
      const x = hx - d * i * 2, yy = y + Math.round(Math.sin(i * .25 - t * 1.1) * (i / n) * 3 + i * .08);
      px(x, yy, 'rgba(150,200,255,.55)');
      if (i % 3 === 0) { px(x, yy + 1, 'rgba(150,200,255,.25)', 1, 3 + (i % 2)); glow(x + .5, yy + .5, 3, '120,190,255', .25 + .15 * Math.sin(t * 2 + i)); }
    }
  };
  const drawOarfish = m => {
    const d = m.dir, n = m.w - 4, hx = d > 0 ? m.x + m.w - 3 : m.x + 3, y = m.y + 7;
    const waveY = i => y + Math.round(Math.sin(i * .11 - t * 1.8) * 3);
    for (let i = 0; i < n; i++) {
      const x = hx - d * i, yy = waveY(i), th = i < 8 ? 3 : i > n - 20 ? 1 : 2;
      px(x, yy, i % 7 === 0 ? '#9aa8bc' : '#d6e0ec', 1, th); px(x, yy + th, '#6c7a90');
      if (i > 3) px(x, yy - 1 - ((i >> 1) % 2), ((i >> 1) % 3) ? '#ff4a5e' : '#ff8a96');
    }
    for (let j = 0; j < 5; j++) px(hx - d * j, waveY(j) - 3 - j % 2 * 2 - (j < 2 ? 2 : 0), '#ff3a50', 1, 2);
    px(hx - d, waveY(1) + 1, '#101820');
  };
  const purpleGlow = m => { for (const s of m.members) if (s.alive) { const gx = s.dir > 0 ? s.x + 13 : s.x + m.spr.w - 14; glow(gx, s.y + 3, 3, '255,230,150', .55 + .25 * Math.sin(t * 2 + s.ph)); } };

  // rarity tiers decide how often each species shows up
  const TIER = { common: { wt: 3 }, uncommon: { wt: 1.3 }, rare: { wt: .5, cd: [70, 160] }, legendary: { wt: .35, cd: [150, 320] }, scheduled: { wt: 0 } };
  const SPECIES = {
    lantern: { tier: 'common', school: true, spr: 'lantern', n: [4, 7], speed: [4, 6.5], bands: ['top', 'mid', 'bottom'], max: 2, prey: true },
    hatchet: { tier: 'common', school: true, spr: 'hatchet', n: [3, 5], speed: [3, 5], bands: ['top', 'mid'], max: 1, prey: true },
    bristle: { tier: 'common', school: true, spr: 'bristle', n: [3, 6], speed: [3, 4.5], bands: ['mid', 'bottom'], max: 1, prey: true },
    purpleback: { tier: 'uncommon', school: true, spr: 'purpleback', n: [2, 3], speed: [7, 10], bands: ['top', 'mid', 'bottom'], max: 1, dive: true, after: purpleGlow },
    loosejaw: { tier: 'uncommon', spr: 'loosejaw', speed: [5, 7], bands: ['top', 'mid', 'bottom'], max: 1, fps: 4, after: m => { const ex = m.dir > 0 ? m.x + 21 : m.x + m.w - 22; glow(ex + .5, m.y + 6.5, 4, '255,50,40', .85); glow(ex + m.dir * 7, m.y + 6.5, 9, '255,40,30', .1); } },
    barreleye: { tier: 'uncommon', spr: 'barreleye', speed: [2, 3], bands: ['top', 'mid', 'bottom'], max: 1, fps: 3, bob: 2 },
    gulper: { tier: 'common', w: 40, h: 10, speed: [3, 4], bands: ['top', 'mid', 'bottom'], max: 1, draw: drawGulper },
    siph: { tier: 'common', w: 60, h: 10, speed: [1.6, 2.2], bands: ['top', 'mid'], max: 1, draw: drawSiph, bob: .5 },
    krill: { tier: 'common', krill: true, speed: [2.5, 4], bands: ['top', 'mid', 'bottom'], max: 1, prey: true, mass: .8 },
    oarfish: { tier: 'rare', w: 120, h: 14, speed: [2.4, 3], bands: ['top', 'mid'], max: 1, mass: 8, draw: drawOarfish, bob: .6 },
    squid: { tier: 'rare', spr: 'squid', speed: [4, 6], bands: ['mid', 'top'], max: 1, predator: true, mass: 8, fps: 8 },
    shark: { tier: 'legendary', spr: 'shark', speed: [3, 3.8], bands: ['mid', 'bottom'], max: 1, predator: true, mass: 9, fps: 8, bob: .5, stroke: { thrust: .14, lift: .35 } },
    humpback: { tier: 'legendary', spr: 'humpback', layer: 'far', speed: [3.5, 4.5], bands: ['top', 'mid'], max: 1, mass: 99, fps: 6, alpha: .9, bob: .65, stroke: { thrust: .25, lift: 1.35 } },
    whale: { tier: 'legendary', spr: 'whale', layer: 'far', speed: [3, 4], bands: ['top', 'mid'], max: 1, mass: 99, fps: 5, alpha: .8, bob: .5, stroke: { thrust: .29, lift: 1.1 } },
  };

  /* ---------- vertical drifters: jellies and squids rise and sink beside the résumé ---------- */
  const DRIFT = {
    atolla: { tier: 'common', spr: 'atolla', speed: [1.4, 2.2], pulse: true },
    helmet: { tier: 'common', spr: 'helmet', speed: [1.2, 2], pulse: true },
    comb: { tier: 'common', spr: 'comb', speed: [1, 1.6], combs: 'comb' },
    bloody: { tier: 'uncommon', spr: 'bloody', speed: [.9, 1.5], combs: 'bloody' },
    glass: { tier: 'uncommon', spr: 'glass', speed: [.8, 1.3] },
    vampire: { tier: 'uncommon', spr: 'vampire', speed: [1, 1.8] },
    firefly: { tier: 'uncommon', w: 22, h: 14, speed: [1.5, 2.5] },
    bigfin: { tier: 'rare', spr: 'bigfin', speed: [.8, 1.2], finbeat: true },
  };
  class Drifter {
    constructor(kind, def, band) {
      Object.assign(this, { kind, def, band, on: true, vertical: true, mass: 2, ph: R(0, TAU), xa: 0, want: 0, alarm: 0 });
      this.spr = def.spr && SP[def.spr];
      this.w = this.spr ? (this.spr.w || this.spr.width) : def.w; this.h = this.spr ? (this.spr.h || this.spr.height) : def.h;
      const b = bands[band];
      this.dirY = Math.random() < .65 ? -1 : 1; // most rise
      this.speed = R(...def.speed);
      this.y = this.dirY < 0 ? b.y1 - this.h * .3 : b.y0 - this.h * .7;
      this.x0 = pickColumn(band, this.w, this); this.x = this.x0;
      if (kind === 'firefly') this.dots = Array.from({ length: 6 }, () => ({ x: R(0, 18), y: R(0, 11), ph: R(0, TAU) }));
    }
    box() { return { x: this.x, y: this.y, w: this.w, h: this.h }; }
    get a() { // fade in after appearing, fade out as it nears the end of its trip
      const b = bands[this.band]; if (!b) return 0;
      const span = b.y1 - b.y0, left = this.dirY < 0 ? this.y + this.h * .5 - b.y0 : b.y1 - (this.y + this.h * .5);
      return stepA(Math.min((this.age || 0) / 1.6, left / (span * .12), 1));
    }
    update(dt) {
      const b = bands[this.band]; if (!b) { this.on = false; return; }
      this.xa = steer(this.xa, this.want, dt);
      this.age = (this.age || 0) + dt;
      let v = this.speed;
      if (this.def.pulse) v *= Math.sin(t * 1.6 + this.ph) > .2 ? 1.8 : .25;
      if (this.def.finbeat) { v *= .5 + Math.max(0, Math.sin(t * 2.4 * Math.PI / 2 + this.ph)) * 1.4; this.sway = Math.sin(t * .45 + this.ph) * 5; }
      this.y += this.dirY * v * dt;
      this.x = clamp(this.x0 + this.xa + (this.sway || 0) + Math.sin(t * .3 + this.ph) * 2, b.x0 - 2, Math.max(b.x0, b.x1 - this.w + 2));
      if ((this.dirY < 0 && this.y + this.h < b.y0) || (this.dirY > 0 && this.y > b.y1)) this.on = false;
      this.alarm = Math.max(0, this.alarm - dt);
      if (this.kind === 'atolla' && !this.alarm && Math.random() < dt / 25) this.alarm = 2.6;
    }
    draw() {
      const a = this.a; if (a <= 0) return;
      const k = this.kind, pulse = Math.sin(t * 1.6 + this.ph);
      ctx.globalAlpha = a;
      if (k === 'atolla') draw(this.spr, pulse > .6 ? 2 : pulse > 0 ? 1 : 0, this.x, this.y, 1);
      else if (k === 'helmet' || k === 'bloody') draw(this.spr, pulse > .3 ? 1 : 0, this.x, this.y, 1);
      else if (k === 'bigfin') draw(this.spr, Math.floor(t * 2.4 + this.ph), this.x, this.y, 1);
      else if (k === 'vampire') draw(this.spr, Math.sin(t * .9 + this.ph) > 0 ? 1 : 0, this.x, this.y, 1);
      else if (this.spr) ctx.drawImage(this.spr, Math.round(this.x), Math.round(this.y));
      ctx.globalAlpha = 1;
      if (k === 'atolla' && this.alarm > 0) {
        const env = Math.min(1, this.alarm / .5, (2.6 - this.alarm) / .2) * a;
        for (let i = 0; i < 10; i++) {
          const ang = i / 10 * TAU, b = Math.max(0, Math.cos(ang - t * 6)) ** 4, gx = this.x + 9.5 + Math.cos(ang) * 7, gy = this.y + 9 + Math.sin(ang) * 2;
          if (b > .2) px(gx, gy, '#7fc4ff');
          glow(gx, gy, 4, '80,160,255', env * (b * .8 + .05));
        }
      }
      if (k === 'helmet') { const f = Math.max(0, Math.sin(t * .7 + this.ph)) ** 8; if (f > .05) for (let i = 0; i < 5; i++) glow(this.x + 3 + i * 1.8, this.y + 10, 3, '90,150,255', f * a * .8); }
      if (this.def.combs) {
        const bl = this.def.combs === 'bloody', cx = bl ? 7.5 : 5.5, cy = bl ? 7 : 7.5, rx = bl ? 4.4 : 3.2, ry = bl ? 5 : 6;
        for (const col of [-.66, -.22, .22, .66]) for (let j = 0; j < 11; j++) {
          const v = -.85 + j * .17, w = Math.sqrt(Math.max(0, 1 - v * v)), x = cx + col * rx * w, y = cy + v * ry, wave = Math.sin(t * 7 - j * .9 + col * 5);
          if (wave > .15) { ctx.globalAlpha = a; px(this.x + x, this.y + y, `hsl(${(t * 120 + j * 30 + col * 90 + 360) % 360},95%,${55 + wave * 15}%)`); ctx.globalAlpha = 1; }
        }
      }
      if (k === 'vampire') {
        const tw = (.5 + .5 * Math.sin(t * 2.4 + this.ph)) * a;
        for (let i = 0; i < 5; i++) glow(this.x + 3 + i * 2.6, this.y + 14, 2.6, '170,220,255', tw * .8);
        glow(this.x + 6.5, this.y + 8.5, 2.5, '80,180,255', .4 * a); glow(this.x + 9.5, this.y + 8.5, 2.5, '80,180,255', .4 * a);
      }
      
      if (k === 'firefly') for (const d of this.dots) {
        const x = this.x + d.x + Math.sin(t * .8 + d.ph) * 1.5, y = this.y + d.y + Math.cos(t * .6 + d.ph) * 1;
        ctx.globalAlpha = a * .7; px(x, y, '#d8c0f0', 2, 1); px(x + 1, y + 1, '#b8a0d8'); ctx.globalAlpha = 1;
        const tw = Math.max(0, Math.sin(t * 3 + d.ph * 3)) * a;
        glow(x + 1, y + .5, 3, '80,160,255', tw); if (tw > .5) px(x, y - 1, '#a8d8ff');
      }
    }
  }

  /* ---------- the anglerfish and the dumbo octopus visit regularly ---------- */
  class Angler {
    constructor() { Object.assign(this, { kind: 'angler', spr: SP.angler, on: false, wait: R(1, 4), mode: 'cruise', cd: 3, st: 0, prey: null, bright: 1, mass: 10, yo: 0, ya: 0, want: 0, speed: 3.6 }); this.w = this.spr.w; this.h = this.spr.h; }
    box() { return { x: this.x + 1, y: this.y + 1, w: this.w - 4, h: this.h - 2 }; }
    spawn() {
      if (dumbo && dumbo.on) { this.wait = R(4, 8); return; } // they share the bottom lane; take turns
      const bn = bands.bottom ? 'bottom' : bands.top ? 'top' : null; if (!bn) return;
      this.band = bn; this.dir = Math.random() < .5 ? 1 : -1; this.on = true; this.yo = 0; this.ya = 0;
      this.x = this.dir > 0 ? -this.w : W; this.y0 = pickLane(bn, this.h, this);
    }
    pt([sx, sy]) { return [this.x + (this.dir > 0 ? sx : this.w - sx), this.y + sy]; }
    update(dt) {
      if (!this.on) { if ((this.wait -= dt) > 0) return; this.spawn(); if (!this.on) return; }
      const watching = this.mode === 'cruise' && this.cd <= 0 && movers.some(s => s.members && s.members.some(m => m.lured));
      if (this.mode === 'cruise') this.x += this.dir * (watching ? .7 : 3.6) * dt;
      const b = bands[this.band];
      this.ya = steer(this.ya, this.want, dt);
      this.y = clamp(this.y0 + this.yo + this.ya + Math.sin(t * .35) * 2, b.y0 - 4, Math.max(b.y0, b.y1 - this.h + 6));
      [this.lx, this.ly] = this.pt([SP.anglerLure[0], SP.anglerLure[1] + Math.round(Math.sin(t * 1.6) * .6)]);
      this.cd -= dt;
      if (this.mode === 'cruise' && this.cd <= 0) {
        for (const s of movers) if (s.members && s.def.prey) for (const m of s.members) {
          if (!m.alive || m.eaten) continue;
          const mx = m.x + s.spr.w / 2, my = m.y + s.spr.h / 2;
          if (Math.abs(mx - this.lx) < 7 && Math.abs(my - this.ly - 4) < 8) { this.mode = 'strike'; this.st = 0; this.prey = m; m.eaten = true; m.sx = m.x; m.sy = m.y; break; }
        }
      }
      if (this.mode === 'strike') {
        this.st += dt;
        this.x += this.dir * (this.st < .25 ? 16 : 0) * dt;
        const m = this.prey, [mx, my] = this.pt(SP.anglerMouth);
        if (m) { const u = clamp(this.st / .22, 0, 1); m.x = lerp(m.sx, mx - 5, u); m.y = lerp(m.sy, my - 3, u); if (u >= 1) { m.alive = false; this.prey = null; } }
        if (this.st > .75) { this.mode = 'cruise'; this.cd = R(8, 16); }
      }
      this.bright = lerp(this.bright, this.cd > 3 ? .65 : 1, Math.min(1, dt));
      if ((this.dir > 0 && this.x > W + 2) || (this.dir < 0 && this.x < -this.w - 2)) { this.on = false; this.wait = R(6, 18); this.mode = 'cruise'; }
    }
    draw() {
      if (!this.on) return;
      const f = this.mode === 'strike' && this.st > .02 && this.st < .5 ? 2 : Math.floor(t * 2.2) % 2;
      draw(this.spr, f, this.x, this.y, this.dir);
      const p = .85 + .15 * Math.sin(t * 2.3);
      glow(this.lx, this.ly, 20 * p, '60,210,255', .32 * this.bright);
      glow(this.lx, this.ly, 6, '170,245,255', .85 * this.bright);
    }
  }
  const DUMBO_VISIT = 18;
  class Dumbo {
    constructor() {
      Object.assign(this, { kind: 'dumbo', spr: SP.dumbo, band: 'bottom', on: false, vertical: true, wait: R(6, 14), mass: 3, xa: 0, want: 0 });
      this.w = this.spr.w; this.h = this.spr.h;
    }
    box() { return { x: this.x, y: this.y, w: this.w, h: this.h }; }
    spawn() {
      if (!bands.bottom) { this.wait = R(6, 12); return; }
      this.on = true;
      this.age = 0; this.xa = 0; this.want = 0;
      const room = Math.max(0, W - this.w);
      this.x0 = R(room * .2, room * .8);
    }
    update(dt) {
      if (!this.on) {
        this.wait = Math.max(0, this.wait - dt);
        if (this.wait > 0 || angler.on) return;
        this.spawn();
        if (!this.on) return;
      }
      const b = bands.bottom;
      this.age += dt;
      if (!b || this.age >= DUMBO_VISIT) { this.on = false; this.wait = R(14, 34); return; }
      const phase = this.age * TAU / 2.8;
      const rise = .5 - .5 * Math.cos(this.age * 2 * TAU / DUMBO_VISIT);
      const strokeLift = .5 - .5 * Math.cos(phase - .7);
      const bottom = Math.max(b.y0, b.y1 - this.h);
      const travel = Math.min(16, bottom - b.y0);
      this.y = bottom - travel * (.9 * rise + .1 * strokeLift);
      this.xa = steer(this.xa, this.want, dt);
      this.x = clamp(this.x0 + this.xa + 2.2 * Math.sin(this.age * .65), 0, Math.max(0, W - this.w));
      this.frame = Math.floor(phase * this.spr.r.length / TAU);
    }
    draw() {
      if (!this.on) return;
      ctx.globalAlpha = clamp(Math.min(this.age / 1.3, (DUMBO_VISIT - this.age) / 1.7), 0, 1);
      draw(this.spr, this.frame, this.x, this.y, 1);
      ctx.globalAlpha = 1;
    }
  }

  /* ---------- the director ---------- */
  function weighted(list) { const tot = list.reduce((s, [, w]) => s + w, 0); let r = Math.random() * tot; for (const [k, w] of list) if ((r -= w) <= 0) return k; return list[0]?.[0]; }
  function spawnMover(kind, scatterX) {
    const def = SPECIES[kind], bs = def.bands.filter(b => bands[b]); if (!bs.length) return;
    const m = def.krill ? new Krill(kind, def, pick(bs)) : def.school ? new School(kind, def, pick(bs)) : new Mover(kind, def, pick(bs));
    if (scatterX) { const x = R(0, W - m.w); if (m.members) for (const mm of m.members) mm.x += x - m.x; m.x = x; }
    movers.push(m);
  }
  function spawnDrifter(kind, midway) {
    const bs = ['left', 'right'].filter(b => bands[b]); if (!bs.length) return;
    const d = new Drifter(kind, DRIFT[kind], pick(bs));
    if (midway) { const b = bands[d.band]; d.y = R(b.y0 + (b.y1 - b.y0) * .3, b.y0 + (b.y1 - b.y0) * .7); }
    drifters.push(d);
  }

  const eligible = (table, prefix, count) => Object.entries(table)
    .filter(([k, d]) => d.tier !== 'scheduled' && (!d.bands || d.bands.some(b => bands[b])) && (cool[prefix + k] ?? 0) <= t && count(k) < (d.max ?? 1))
    .map(([k, d]) => [k, TIER[d.tier].wt]);
  function cooldown(prefix, k, d) { const cd = TIER[d.tier].cd; cool[prefix + k] = t + (cd ? R(...cd) : R(4, 10)); }
  function direct(dt) {
    if ((dirT -= dt) <= 0) {
      dirT = R(1.5, 3.5);
      const swim = movers.filter(m => m.on && m.layer !== 'far').length;
      const target = (wide ? 4 : 2) + Math.round((wide ? 2 : 1) * (.5 + .5 * Math.sin(t / 37)));
      if (swim < target) {
        const k = weighted(eligible(SPECIES, 'm', k => movers.filter(m => m.kind === k).length));
        if (k) { spawnMover(k); cooldown('m', k, SPECIES[k]); }
      }
    }
    if ((drT -= dt) <= 0) {
      drT = R(3, 7);
      const target = wide ? 2 + Math.round(2 * (.5 + .5 * Math.sin(t / 29 + 1))) : 0;
      if (drifters.length < target && (bands.left || bands.right)) {
        const k = weighted(eligible(DRIFT, 'd', k => drifters.filter(m => m.kind === k).length));
        if (k) { spawnDrifter(k); cooldown('d', k, DRIFT[k]); }
      }
    }
  }
  function scare() {
    for (const p of movers) if (p.on && p.def.predator) {
      for (const m of movers) {
        if (!m.on || !m.def.prey) continue;
        const dx = (m.x + m.w / 2) - (p.x + p.w / 2), dy = (m.y + m.h / 2) - (p.y + p.h / 2);
        if (Math.abs(dx) < p.w * .9 + 30 && Math.abs(dy) < p.h + 20) { m.boost = 2.2; if (m.members) m.scatter = 1; if (Math.sign(dx) !== m.dir && Math.abs(dx) < 40) m.dir = Math.sign(dx) || m.dir; m.yo += Math.sign(dy || 1) * .4; }
      }
      for (const d of drifters) if (d.kind === 'atolla' && !d.alarm && Math.hypot(d.x - p.x - p.w / 2, d.y - p.y) < 90) d.alarm = 2.6;
    }
  }
  // Avoidance: look a few seconds ahead; if two swimmers are on course to meet, the lighter one picks a new height
  // that clears the other and glides there; once they've passed it drifts back to its own lane.
  function steer(cur, want, dt) { const d = want - cur, v = Math.min(Math.abs(d) * 1.8, 7) * dt; return cur + Math.sign(d) * Math.min(Math.abs(d), v); }
  function separate() {
    const list = waterNow(), vx = m => (m.vertical ? 0 : (m.dir || 0) * (m.speed || 3) * (1 + (m.boost || 0))), vy = m => (m.vertical ? (m.dirY || 0) * (m.speed || 1) : 0);
    for (const m of list) m.want = 0;
    const plan = new Map();
    for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) {
      const A = list[i], B = list[j];
      if ((A.kind === 'angler' && B.members && B.def.prey) || (B.kind === 'angler' && A.members && A.def.prey)) continue; // prey dodge the angler themselves
      const a = A.box(), b = B.box();
      let meet = false;
      for (const s of [0, .8, 1.6, 2.6, 3.6]) if (hit({ x: a.x + vx(A) * s, y: a.y + vy(A) * s, w: a.w, h: a.h }, { x: b.x + vx(B) * s, y: b.y + vy(B) * s, w: b.w, h: b.h }, 3)) { meet = true; break; }
      if (!meet) continue;
      let [m, o, mb, ob] = A.mass <= B.mass ? [A, B, a, b] : [B, A, b, a];
      if (m.vertical !== o.vertical && m.vertical) [m, o, mb, ob] = [o, m, ob, mb];           // a fish passing a rising jelly changes height; the jelly keeps its course
      const axis = m.vertical ? 'x' : 'y', size = axis === 'x' ? 'w' : 'h';
      const upNeed = (mb[axis] + mb[size] + 4) - ob[axis], downNeed = (ob[axis] + ob[size] + 4) - mb[axis];
      const bd = bands[m.band] || { x0: 0, x1: W, y0: 0, y1: H }, lo = axis === 'x' ? bd.x0 : bd.y0, hi = axis === 'x' ? bd.x1 : bd.y1;
      const roomUp = mb[axis] - lo, roomDown = hi - (mb[axis] + mb[size]);
      let off = upNeed <= downNeed ? -upNeed : downNeed;
      if (off < 0 && -off > roomUp) off = downNeed <= roomDown ? downNeed : -roomUp;
      if (off > 0 && off > roomDown) off = upNeed <= roomUp ? -upNeed : roomDown;
      const cur = m.vertical ? m.xa : m.ya, target = cur + off, prev = plan.get(m);
      if (prev === undefined || Math.abs(target) > Math.abs(prev)) plan.set(m, target);
    }
    for (const [m, target] of plan) m.want = clamp(target, -40, 40);
    for (const c of crawlers) for (const d of drifters) { // drifting jellies give the wall creatures room
      const cb = { x: c.x - c.spr.w / 2, y: c.y - c.spr.h + 2, w: c.spr.w, h: c.spr.h };
      if (hit(d.box(), cb, 3)) d.want = d.xa + (d.x + d.w / 2 < cb.x + cb.w / 2 ? -1 : 1) * (cb.w / 2 + 4);
    }
  }

  /* ---------- the floor & the walls ---------- */
  class Walker {
    constructor(spr, o = {}) {
      Object.assign(this, { spr, speed: o.speed ?? 1, fps: o.fps ?? 2, sink: o.sink ?? 1, home: o.home ?? null, range: o.range ?? 20, roam: o.roam ?? true, pauseEvery: o.pauseEvery ?? 12, ph: R(0, TAU), pause: 0, away: 0, kind: o.kind });
      this.w = spr.w; this.h = spr.h; this.dir = Math.random() < .5 ? 1 : -1;
      this.x = o.x ?? (this.home != null ? this.home + R(-this.range, this.range) : R(0, W - this.w));
    }
    box() { return { x: this.x, y: this.y, w: this.w, h: this.h }; }
    update(dt) {
      if (this.away > 0) { this.away -= dt; if (this.away <= 0) { this.dir = Math.random() < .5 ? 1 : -1; this.x = this.dir > 0 ? -this.w : W; } return; }
      if (this.pause > 0) this.pause -= dt;
      else {
        this.x += this.dir * this.speed * dt;
        if (Math.random() < dt / this.pauseEvery) this.pause = R(2, 6);
        if (Math.random() < dt / 30) this.dir *= -1;
        if (this.home != null && Math.abs(this.x + this.w / 2 - this.home) > this.range) this.dir = Math.sign(this.home - this.x - this.w / 2);
        if (this.roam && (this.x > W + 3 || this.x < -this.w - 3)) { this.away = R(8, 24); return; }
        if (!this.roam) this.x = clamp(this.x, -2, W - this.w + 2);
      }
      for (const o of walkers) {
        if (o === this || o.away > 0) continue;
        const gap = Math.abs((o.x + o.w / 2) - (this.x + this.w / 2)) - (o.w + this.w) / 2;
        if (gap < 2 && Math.sign(o.x - this.x) === this.dir) { this.pause = Math.max(this.pause, R(.5, 1.5)); if (Math.random() < .5) this.dir *= -1; }
      }
      this.y = floorAt(this.x + this.w / 2) - this.h + this.sink;
    }
    draw() { if (this.away <= 0) draw(this.spr, this.pause > 0 && this.kind !== 'yeti' ? 0 : Math.floor(t * this.fps + this.ph), this.x, this.y, this.dir); }
  }
  // creatures living on the sea walls pick spots on the rock surface and pick their way over to them
  class Crawler {
    constructor(spr, spots, o = {}) { Object.assign(this, { spr, spots, speed: o.speed ?? 1.2, fps: o.fps ?? 3, ph: R(0, TAU), pause: R(0, 4), dir: 1, kind: o.kind }); const s = pick(spots); this.x = s[0]; this.y = s[1]; this.tx = s[0]; this.ty = s[1]; }
    update(dt) {
      if (this.pause > 0) { this.pause -= dt; if (this.pause <= 0) { const near = this.spots.filter(([x, y]) => Math.hypot(x - this.x, y - this.y) < 40); const s = pick(near.length ? near : this.spots); this.tx = s[0]; this.ty = s[1]; } return; }
      const dx = this.tx - this.x, dy = this.ty - this.y, d = Math.hypot(dx, dy);
      if (d < .5) { this.pause = R(3, 9); return; }
      for (const o of crawlers) if (o !== this && Math.hypot(o.x - this.x, o.y - this.y) < 12 && Math.hypot(o.x - this.tx, o.y - this.ty) < 12) { this.pause = R(1, 3); return; }
      const st = Math.min(d, this.speed * dt); this.x += dx / d * st; this.y += dy / d * st;
      if (Math.abs(dx) > .3) this.dir = Math.sign(dx);
    }
    draw() { draw(this.spr, this.pause > 0 ? 0 : Math.floor(t * this.fps + this.ph), this.x - this.spr.w / 2, this.y - this.spr.h + 2, this.dir); }
  }
  class Hagfish {
    constructor(cx, span) { Object.assign(this, { cx, span, ph: R(0, TAU), trail: [] }); }
    update() { const x = this.cx + Math.sin(t * .35 + this.ph) * this.span, y = floorAt(x) - 4 - Math.abs(Math.sin(t * .7 + this.ph)) * 6; this.trail.unshift([x, y]); if (this.trail.length > 40) this.trail.pop(); }
    draw() {
      for (let i = this.trail.length - 1; i >= 0; i -= 3) { const [x, y] = this.trail[i]; px(x, y, i < 4 ? '#e0b0b4' : '#b88a94'); px(x, y + 1, '#7a5460'); }
      const [hx, hy] = this.trail[0] || [0, 0]; px(hx, hy - 1, '#f0c8cc'); px(hx + 1, hy + 1, '#f0c8cc');
    }
  }
  class TubeWorms {
    constructor(x, n) { this.tubes = Array.from({ length: n }, (_, i) => ({ x: x + i * 2 + RI(-1, 0), h: RI(4, 10), open: 1, shut: 0 })); }
    update(dt) {
      for (const w of this.tubes) {
        const near = walkers.some(o => o.away <= 0 && Math.abs(o.x + o.w / 2 - w.x) < 9) || waterNow().some(o => { const b = o.box(); return Math.abs(b.x + b.w / 2 - w.x) < b.w / 2 + 6 && b.y + b.h > floorAt(w.x) - w.h - 10; });
        if (near || Math.random() < dt / 40) w.shut = R(2, 4);
        w.shut = Math.max(0, w.shut - dt); w.open = lerp(w.open, w.shut ? 0 : 1, Math.min(1, dt * (w.shut ? 8 : 1.5)));
      }
    }
    draw() {
      for (const w of this.tubes) {
        const top = floorAt(w.x) - w.h;
        px(w.x, top, '#e8e4da', 1, w.h); px(w.x + 1, top + 1, '#a8a296', 1, w.h - 1);
        if (w.open > .6) { px(w.x - 1, top - 2, '#d81e32', 3, 2); px(w.x, top - 3, '#ff5a6a'); px(w.x - 1, top - 2, '#ff7a86'); }
        else if (w.open > .2) px(w.x, top - 1, '#d81e32', 2, 1);
      }
    }
  }
  class Plume {
    constructor(x, y) { Object.assign(this, { x, y, p: [] }); }
    update(dt) {
      if (Math.random() < dt * 8) this.p.push({ x: this.x + R(-1, 1), y: this.y, vx: R(-.6, .6), vy: R(-7, -4.5), age: 0, life: R(4, 7) });
      for (const q of this.p) { q.age += dt; q.x += (q.vx + Math.sin(t * .7 + q.age) * .4) * dt; q.y += q.vy * dt; q.vy *= Math.pow(.85, dt); }
      this.p = this.p.filter(q => q.age < q.life);
    }
    draw() {
      glow(this.x + .5, this.y + 2, 7, '255,130,50', .18 + .06 * Math.sin(t * 3));
      for (const q of this.p) { const u = q.age / q.life, s = 1 + Math.floor(u * 2.5); ctx.globalAlpha = stepA((1 - u) * .8); px(q.x - s / 2, q.y, u < .15 ? '#4a3a30' : '#262a32', s, s); }
      ctx.globalAlpha = 1;
    }
  }
  class Crinoid {
    constructor(x, base, h) { Object.assign(this, { x, base, h, ph: R(0, TAU) }); }
    update() {}
    draw() {
      const sw = Math.sin(t * .5 + this.ph);
      for (let i = 0; i < this.h; i++) px(this.x + Math.round(sw * i / this.h * 1.5), this.base - i, i % 2 ? '#b08a4a' : '#d4ac64');
      const cx = this.x + Math.round(sw * 1.5), cy = this.base - this.h;
      for (let k = 0; k < 5; k++) {
        const a0 = -Math.PI / 2 + (k - 2) * .55 + sw * .2;
        for (let j = 1; j <= 6; j++) {
          const a = a0 + (k - 2) * j * .06 + Math.sin(t * 1.1 + k + j * .4) * .08, x = cx + Math.cos(a) * j, y = cy + Math.sin(a) * j + j * j * .08;
          px(x, y, j > 4 ? '#ffe08a' : '#f2b84e'); if (j % 2 === 0) px(x + (k < 2 ? -1 : 1), y + 1, '#e89838');
        }
      }
    }
  }
  class Anemone {
    constructor(x, y, c) { Object.assign(this, { x, y, ph: R(0, TAU), c, shut: 0 }); }
    update(dt) { if (crawlers.some(o => Math.hypot(o.x - this.x, o.y - this.y) < 9) || Math.random() < dt / 50) this.shut = R(1.5, 3); this.shut = Math.max(0, this.shut - dt); }
    draw() {
      px(this.x - 1, this.y - 1, this.c[0], 3, 2);
      const len = this.shut ? 1 : 4;
      for (let k = 0; k < 7; k++) { const a = -Math.PI / 2 + (k - 3) * .35 + Math.sin(t * 1.4 + k + this.ph) * .25; for (let j = 1; j <= len; j++) px(this.x + .5 + Math.cos(a) * j, this.y - 1 + Math.sin(a) * j, j === len ? this.c[2] : this.c[1]); }
    }
  }
  class SeaPen {
    constructor(x, base) { Object.assign(this, { x, base, ph: R(0, TAU), wave: -1 }); }
    update(dt) { if (this.wave < 0 && Math.random() < dt / 14) this.wave = 0; if (this.wave >= 0) { this.wave += dt * 6; if (this.wave > 14) this.wave = -1; } }
    draw() {
      const sw = Math.round(Math.sin(t * .6 + this.ph) * .6);
      for (let i = 0; i < 11; i++) {
        const x = this.x + (i > 6 ? sw : 0), y = this.base - i;
        px(x, y, '#e0a860');
        if (i > 2) { px(x - 1 - (i % 2), y, '#f6cc84'); px(x + 1 + (i % 2), y, '#f6cc84'); }
        if (this.wave >= 0 && Math.abs(i - this.wave) < 1.5) glow(x + .5, y + .5, 3.5, '90,255,190', .8);
      }
    }
  }

  function buildWater() {
    waterBg = document.createElement('canvas'); waterBg.width = W; waterBg.height = H;
    const c = waterBg.getContext('2d'), img = c.createImageData(W, H), d = img.data;
    const water = ['#0a0f0c', '#0a171e', '#0b1d2a', '#0c2335', '#0c263a', '#0b2236', '#0a1e31', '#091a2c'].map(hex);
    const fade = Math.round(FADE / P), fl = lay.fl;
    const ridge = Array.from({ length: W }, (_, x) => fl - 10 - 14 * Math.abs(Math.sin(x / 47 + 1.3)) - 7 * Math.abs(Math.sin(x / 19 + .4)) - 3 * Math.sin(x / 7));
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const i = (y * W + x) * 4; let col, a = 255;
      if (y < fade && bay(x, y) > y / fade) { a = 0; col = water[0]; }
      else { const fi = clamp(y / Math.max(1, fl) * (water.length - 1), 0, water.length - 1), lo = Math.floor(fi); col = water[Math.min(water.length - 1, lo + (bay(x, y) < fi - lo ? 1 : 0))]; }
      if (y > ridge[x] && y < fl + 4) col = bay(x, y) < .5 ? hex('#0a1a2a') : hex('#0b1c2e');
      d[i] = col[0]; d[i + 1] = col[1]; d[i + 2] = col[2]; d[i + 3] = a;
    }
    c.putImageData(img, 0, 0);
  }

  function buildScene() {
    sceneBg = document.createElement('canvas'); sceneBg.width = W; sceneBg.height = H;
    const c = sceneBg.getContext('2d'), img = c.createImageData(W, H), d = img.data;
    const fl = lay.fl, ph = [R(0, TAU), R(0, TAU), R(0, TAU)];
    floorY = Array.from({ length: W }, (_, x) => Math.round(fl + 3 * Math.sin(x / 40 + ph[0]) + 1.6 * Math.sin(x / 13 + ph[1]) + .8 * Math.sin(x / 5 + ph[2])));

    // sea walls rising up both sides of the résumé, with ledges for things to live on
    const shapes = [], res = lay.res, tall = res.y1 - res.y0;
    const leftW = res.x0, rightW = W - res.x1;
    const wall = (side, w, top) => {
      const ledges = [top + (fl - top) * .22, top + (fl - top) * .5, top + (fl - top) * .76];
      return (x, y) => {
        if (y < top || y > fl + 6) return false;
        const u = (y - top) / (fl - top), lx = side < 0 ? x : W - 1 - x;
        let ww = w * (.32 + .68 * Math.pow(u, .55)) + 2.2 * Math.sin(y * .33 + side) + 1.2 * Math.sin(y * 1.3);
        for (const ly of ledges) { const dy = y - ly; if (dy > -1 && dy < 3.5) ww += 6 * (1 - dy / 3.5); }
        if (u < .05) ww *= u / .05 * .7 + .3;
        return lx < ww;
      };
    };
    feat = {};
    if (leftW >= 22) { const w = Math.min(leftW * .48, 44), top = res.y0 + tall * .34; shapes.push(wall(-1, w, top)); feat.left = { w, top }; }
    else shapes.push((x, y) => y > fl - 16 + Math.sin(x * .5) * 2 && x < 14 - (y < fl - 8 ? (fl - 8 - y) * 1.2 : 0));
    if (rightW >= 22) { const w = Math.min(rightW * .42, 38), top = res.y0 + tall * .5; shapes.push(wall(1, w, top)); feat.right = { w, top }; }
    else shapes.push((x, y) => y > fl - 12 + Math.sin(x * .7) * 2 && W - 1 - x < 12 - (y < fl - 6 ? (fl - 6 - y) * 1.3 : 0));
    const boulders = (wide ? [.42, .7] : [.55]).map(f => ({ x: W * f + R(-5, 5), w: R(5, 9), h: R(3, 5), s: R(0, 9) }));
    for (const b of boulders) shapes.push((x, y) => ell(x, y + .8 * Math.sin(x * .9 + b.s), b.x, floorY[clamp(b.x | 0, 0, W - 1)] + 1, b.w, b.h));
    rockGrid = new Uint8Array(W * H);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (shapes.some(f => f(x + .5, y + .5))) rockGrid[y * W + x] = 1;
    const stone = ['#0a0f16', '#121b26', '#1a2634', '#243446', '#33485e', '#46617a'].map(hex);
    const sed = ['#3a3848', '#2b2a38', '#22212e', '#1b1a26', '#15151e', '#101318', '#0a0f0c'].map(hex);
    const speck = [hex('#56706a'), hex('#d4dcc0'), hex('#8a5a3a'), hex('#6a4a7a')];
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const i = (y * W + x) * 4, fy = floorY[x];
      let col = null;
      if (isRock(x, y)) {
        let k;
        if (!isRock(x, y - 1)) k = 5; else if (!isRock(x - 1, y) || !isRock(x - 1, y - 1)) k = 4;
        else if (!isRock(x, y + 1) || !isRock(x + 1, y)) k = 1;
        else { const s0 = (y + 2.5 * Math.sin(x * .21) + 1.5 * Math.sin(x * .07)) / 5, strata = Math.floor(s0) % 3, edge = s0 - Math.floor(s0); k = strata === 0 ? 2 : 3; if (edge < .2 && bay(x, y) < .5) k--; }
        col = stone[k];
        const r = Math.random();
        if (k >= 4 && r < .08) col = speck[0]; else if (k === 5 && r < .12) col = speck[1]; else if (r < .003) col = speck[2]; else if (r < .005) col = speck[3];
      } else if ([[1, 0], [-1, 0], [0, 1], [0, -1]].some(([a, b]) => isRock(x + a, y + b))) col = stone[0];
      else if (y >= fy) {
        const dd = y - fy, span = H - fy;
        if (dd === 0) col = sed[0];
        else { const fi = 1 + (dd / span) * (sed.length - 2), lo = Math.floor(fi); col = sed[Math.min(sed.length - 1, lo + (bay(x, y) < fi - lo ? 1 : 0))]; }
        if (dd > 1 && dd < span * .55 && Math.random() < .02) col = hex('#4a4858');
      }
      if (col) { d[i] = col[0]; d[i + 1] = col[1]; d[i + 2] = col[2]; d[i + 3] = 255; }
    }
    c.putImageData(img, 0, 0);
    // surface spots on the walls (rock open to the water) for crawlers, and ledge tops for perching
    const wallSpots = side => { const s = []; for (let y = 0; y < fl - 2; y++) for (let x = 0; x < W; x++) if (isRock(x, y) && (side < 0 ? x < W / 2 : x > W / 2) && (!isRock(x + 1, y) || !isRock(x - 1, y) || !isRock(x, y - 1)) && (x + y) % 2 === 0) s.push([x, y]); return s; };
    const ledgeTops = side => { const s = []; for (let y = 2; y < fl - 4; y++) for (let x = 0; x < W; x++) if (isRock(x, y) && !isRock(x, y - 1) && !isRock(x, y - 2) && isRock(x - 1, y) && isRock(x + 1, y) && (side < 0 ? x < W / 2 : x > W / 2)) s.push([x, y]); return s; };
    feat.spotsL = feat.left ? wallSpots(-1) : []; feat.spotsR = feat.right ? wallSpots(1) : [];
    feat.ledgesL = feat.left ? ledgeTops(-1) : []; feat.ledgesR = feat.right ? ledgeTops(1) : [];

    // whale fall (center-left on the floor)
    if (W > 200) {
      const len = wide ? 52 : 40, wf = Math.round(W * (wide ? .3 : .22)); feat.whale = { x: wf, len };
      for (let i = 0; i < len; i += 3) { const x = wf + i, y = floorY[clamp(x, 0, W - 1)] - 2; c.fillStyle = '#cfc6ae'; c.fillRect(x, y, 2, 2); c.fillStyle = '#8a8270'; c.fillRect(x, y + 1, 2, 1); }
      for (let i = 6; i < len - 6; i += 4) {
        const x0 = wf + i, y0 = floorY[clamp(x0, 0, W - 1)] - 2, hgt = 7 + Math.sin(i / len * Math.PI) * 6;
        for (let j = 0; j <= hgt; j++) { const xx = x0 + Math.round(Math.sin(j / hgt * Math.PI * .5) * 3), yy = y0 - j; c.fillStyle = j > hgt - 1 ? '#efe8d4' : '#c8bea4'; c.fillRect(xx, yy, 1, 1); }
      }
      const kx = wf + len, ky = floorY[clamp(kx, 0, W - 1)];
      c.fillStyle = '#8a8270'; c.fillRect(kx - 1, ky - 6, 11, 6); c.fillStyle = '#d6ccb2'; c.fillRect(kx, ky - 7, 9, 5); c.fillStyle = '#efe6d0'; c.fillRect(kx + 1, ky - 7, 6, 1);
      c.fillStyle = '#2a2420'; c.fillRect(kx + 5, ky - 5, 2, 1);
      for (let i = 0; i < 22; i++) { const x = wf + R(-6, len + 10) | 0, y = floorY[clamp(x, 0, W - 1)]; c.fillStyle = Math.random() < .5 ? '#e6e2c0' : '#c8d0a0'; c.fillRect(x, y, RI(1, 3), 1); }
      for (let i = 0; i < 8; i++) { const x = wf + RI(4, len), y = floorY[clamp(x, 0, W - 1)] - RI(3, 8); c.fillStyle = '#ff5a6a'; c.fillRect(x, y, 1, 1); }
    }

    // one small vent at the foot of the right wall
    const vx = Math.round(W - (feat.right ? feat.right.w : 12) - (wide ? 14 : 8));
    feat.vent = { x: vx };
    { const base = floorY[clamp(vx, 0, W - 1)] + 2, h2 = Math.min(wide ? 22 : 14, base - lay.res.y1 - 4), hw = 3;
      for (let y = base - h2; y < base; y++) {
        const u = (base - y) / h2, w0 = hw * (1 - u * .55) + Math.sin(y * .9) * .8 + (y % 5 === 0 ? 1 : 0);
        for (let x = Math.round(vx - w0); x <= Math.round(vx + w0); x++) {
          c.fillStyle = x <= vx - w0 + 1 ? '#7a4c2a' : x >= vx + w0 - 1 ? '#24160e' : ((x + y) % 4 === 0 ? '#4a2e1c' : '#38231a');
          if (Math.random() < .05) c.fillStyle = '#d8c060';
          c.fillRect(x, y, 1, 1);
        }
      }
      c.fillStyle = '#120a06'; c.fillRect(vx - 1, base - h2, 3, 1);
      decor.push(new Plume(vx, base - h2), new TubeWorms(vx - 8, wide ? 4 : 3));
    }

    // life on the walls
    const coral = (x, y, h, cols) => {
      const br = (x0, y0, a, len, depth) => {
        let x = x0, y = y0;
        for (let i = 0; i < len; i++) { x += Math.cos(a); y += Math.sin(a); c.fillStyle = cols[0]; c.fillRect(Math.round(x), Math.round(y), 1, 1); }
        c.fillStyle = cols[1]; c.fillRect(Math.round(x), Math.round(y) - 1, 2, 2);
        if (depth > 0) { br(x, y, a - R(.4, .7), len * .7, depth - 1); br(x, y, a + R(.4, .7), len * .7, depth - 1); }
      };
      br(x, y, -Math.PI / 2, h, 2);
    };
    const PINK = ['#d84a6e', '#ff9ab4'], GOLD = ['#c8862e', '#ffd070'], WHITE = ['#a8b8c8', '#eef6ff'];
    const AN = [['#b03a6a', '#ff8ab0', '#ffe0ec'], ['#c86a20', '#ffb050', '#fff0c0'], ['#5a3ab0', '#a890ff', '#e8e0ff']];
    const spread = (list, n) => { const sorted = [...list].sort((a, b) => a[1] - b[1]), out = []; for (let i = 0; i < n && sorted.length; i++) out.push(sorted[Math.floor((i + .5) / n * sorted.length)]); return out; };
    for (const [ledges, side] of [[feat.ledgesL, -1], [feat.ledgesR, 1]]) {
      if (!ledges.length) continue;
      spread(ledges, wide ? 5 : 3).forEach(([x, y], i) => {
        if (i === 0) coral(x, y, RI(4, 6), side < 0 ? PINK : GOLD);
        else if (i === 1) decor.push(new Anemone(x, y + 1, AN[side < 0 ? 0 : 2]));
        else if (i === 2) decor.push(side < 0 ? new Crinoid(x, y, RI(10, 14)) : new SeaPen(x, y));
        else if (i === 3) coral(x, y, RI(3, 5), side < 0 ? GOLD : WHITE);
        else decor.push(new Anemone(x, y + 1, AN[1]));
      });
    }
    if (W > 200) { const x = Math.round((feat.left ? feat.left.w : 10) + 12); c.drawImage(SP.sponge, x - 6, floorY[clamp(x, 0, W - 1)] - SP.sponge.height + 2); }
  }

  function build() {
    wide = W * P >= 900;
    movers = []; drifters = []; walkers = []; crawlers = []; decor = [];
    buildWater(); buildScene();
    angler = new Angler(); dumbo = new Dumbo();
    walkers = [
      ...Array.from({ length: wide ? 2 : 1 }, (_, i) => new Walker(SP.seapig, { speed: .8, fps: 2.5, sink: 2, kind: 'seapig', x: W * .5 + i * 20, pauseEvery: 8 })),
      new Walker(SP.isopod, { speed: 1.3, fps: 4, sink: 2, kind: 'isopod', home: feat.whale ? feat.whale.x + feat.whale.len / 2 : null, range: 26, pauseEvery: 6 }),
      new Walker(SP.yeti, { speed: .6, fps: 2.2, sink: 2, kind: 'yeti', home: feat.vent.x - 22, range: 7, roam: false, pauseEvery: 4 }),
      ...(wide ? [new Walker(SP.brittle, { speed: .2, fps: 1.2, sink: 3, kind: 'brittle', pauseEvery: 5, x: W * .6 })] : []),
    ];
    if (wide && feat.ledgesL.length) crawlers.push(new Crawler(SP.brittle, feat.ledgesL, { speed: .3, fps: 1.2, kind: 'brittle' }));
    if (feat.whale) decor.push(new Hagfish(feat.whale.x + feat.whale.len * .4, feat.whale.len * .45));
    snow = Array.from({ length: Math.round(W * H / 300) }, () => ({ x: R(0, W), y: R(0, H), v: R(.6, 2), a: R(.12, .45), ph: R(0, TAU) }));
    for (const [table, p] of [[SPECIES, 'm'], [DRIFT, 'd']]) for (const k of Object.keys(table)) { const cd = TIER[table[k].tier].cd; if (cd) cool[p + k] = t + R(cd[0] * .35, cd[1]); }
    for (const k of wide ? ['lantern', 'hatchet'] : ['lantern']) spawnMover(k, true);
    if (wide) { spawnDrifter('atolla', true); spawnDrifter('comb', true); }
  }

  function resize() {
    const r = root.getBoundingClientRect();
    P = r.width >= 900 ? 4 : 3;
    const nw = Math.ceil(r.width / P), nh = Math.ceil(r.height / P);
    if (nw === W && Math.abs(nh - H) < 2 && rockGrid) { measure(); return; }
    W = nw; H = nh; canvas.width = W; canvas.height = H;
    measure(); build();
  }

  let raf = 0, prev = 0, running = false;
  function frame(now) {
    raf = requestAnimationFrame(frame);
    const dt = Math.min(.05, (now - (prev || now)) / 1000) * (reduce ? .3 : 1); prev = now; t += dt;
    direct(dt);
    for (const m of movers) m.update(dt);
    for (const d of drifters) d.update(dt);
    angler.update(dt); dumbo.update(dt);
    for (const w of walkers) w.update(dt);
    for (const c of crawlers) c.update(dt);
    for (const d of decor) d.update(dt);
    scare(); separate();
    movers = movers.filter(m => m.on); drifters = drifters.filter(d => d.on);

    ctx.imageSmoothingEnabled = false;
    ctx.clearRect(0, 0, W, H);
    ctx.drawImage(waterBg, 0, 0);
    for (const m of movers) if (m.layer === 'far') m.draw();
    ctx.drawImage(sceneBg, 0, 0);
    for (const s of snow) {
      s.y += s.v * dt; s.x += Math.sin(t * .4 + s.ph) * .3 * dt;
      if (s.y > floorAt(s.x)) { s.y = R(FADE * .4 / P, FADE / P); s.x = R(0, W); }
      ctx.globalAlpha = s.a * clamp(s.y / (FADE / P), 0, 1); px(s.x, s.y, '#9cc3d8');
    }
    ctx.globalAlpha = 1;
    for (const d of decor) d.draw();
    for (const c of crawlers) c.draw();
    for (const d of drifters) d.draw();
    for (const m of movers) if (m.layer !== 'far') m.draw();
    dumbo.draw(); angler.draw();
    for (const w of walkers) w.draw();
    for (const [kind, c] of summoned) if (!c.on) { summoned.delete(kind); selector?.querySelector(`[data-creature="${kind}"]`)?.setAttribute('aria-pressed', 'false'); }
  }
  const start = () => { if (!running) { running = true; prev = 0; raf = requestAnimationFrame(frame); } };
  const stop = () => { running = false; cancelAnimationFrame(raf); };

  resize();
  setTimeout(measure, 1200);
  function summon(kind) {
    if (summoned.get(kind)?.on) return summoned.get(kind);
    let c, band;
    if (DRIFT[kind]) {
      const sides = ['left', 'right'].filter(b => bands[b]);
      band = sides.length ? pick(sides) : 'all';
      c = new Drifter(kind, DRIFT[kind], band);
      c.dirY = -1; c.speed *= 4; c.y = bands[band].y1 - c.h * .35;   // rises up from the floor so you see the whole thing
      drifters.push(c);
    } else {
      const def = SPECIES[kind], h = def.spr ? SP[def.spr].h : def.h;
      band = ['bottom', 'top', 'mid'].find(b => bands[b] && bands[b].y1 - bands[b].y0 >= h * .8) || 'bottom';
      if (!bands[band]) return null;
      c = new Mover(kind, def, band);
      c.speed = Math.max(c.speed, W / 45);                                // crosses in well under a minute
      movers.push(c);
    }
    cool[(DRIFT[kind] ? 'd' : 'm') + kind] = t + 30;                     // the director won't double it up
    summoned.set(kind, c);
    // bring the lane it's using into view
    const b = bands[band], mid = root.getBoundingClientRect().top + ((b.y0 + b.y1) / 2) * P;
    if (mid < 80 || mid > innerHeight - 80) window.scrollBy({ top: mid - innerHeight * .5, behavior: reduce ? 'instant' : 'smooth' });
    return c;
  }
  selector?.addEventListener('click', event => {
    const button = event.target.closest('button[data-creature]');
    if (!button) return;
    if (summon(button.dataset.creature)) button.setAttribute('aria-pressed', 'true');
  });
  if (location.hash === '#seadebug') window.__sea = { spawnMover, spawnDrifter, summon, get movers() { return movers; }, get drifters() { return drifters; } }; // for previewing rare animals
  new ResizeObserver(() => resize()).observe(root);
  new IntersectionObserver(([e]) => (e.isIntersecting ? start() : stop())).observe(root);
}
