// Browser port of Lab9HMain.cpp (ECE 319H Lab 9, Teo Kim & Kell Harpole).
// The game logic below is a line-for-line translation of the MSPM0 code. The hardware it
// ran on is emulated: ST7735 128x160 LCD (BGR565), 4 switches, slide pot, 3 LEDs, 5-bit DAC.
// Change from hardware: the slide pot is replaced by the Left/Right arrow keys.

const W = 128, H = 160;
const canvas = document.getElementById('lcd');
const ctx = canvas.getContext('2d');
const frame = ctx.createImageData(W, H);
const fb = new Uint32Array(frame.data.buffer);

// BGR565 -> RGBA lookup
const LUT = new Uint32Array(65536);
for (let c = 0; c < 65536; c++) {
  const b = (c >> 11) & 31, g = (c >> 5) & 63, r = c & 31;
  LUT[c] = (255 << 24) | (((b << 3) | (b >> 2)) << 16) | (((g << 2) | (g >> 4)) << 8) | ((r << 3) | (r >> 2));
}

// ---------------------- assets (extracted from images.h / sounds.h / ST7735.cpp) ----------------------
const [man, buf] = await Promise.all([fetch('assets.json').then(r => r.json()), fetch('assets.bin').then(r => r.arrayBuffer())]);
const IMG = {}; for (const [k, [off, w, h]] of Object.entries(man.images)) IMG[k] = new Uint16Array(buf, off, w * h);
const SND = {}; for (const [k, [off, n]] of Object.entries(man.sounds)) SND[k] = new Uint8Array(buf, off, n);
const Font = new Uint8Array(buf, man.font[0], man.font[1]);
const { rockethub, mushroombiome, astronaut, bug, cat, shroom, greensprite, purpleboss } = IMG;

// ---------------------- ST7735 emulation ----------------------
const ST7735_BLACK = 0x0000, ST7735_RED = 0x001F, ST7735_YELLOW = 0x07FF;
let StX = 0, StY = 0, StTextColor = ST7735_YELLOW;
const px = (x, y, c) => { if (x >= 0 && x < W && y >= 0 && y < H) fb[y * W + x] = LUT[c & 0xFFFF]; };
function ST7735_FillScreen(c) { fb.fill(LUT[c]); }
function ST7735_DrawBitmap(x, y, image, w, h) {
  if (x >= W || (y - h + 1) >= H || (x + w) <= 0 || y < 0) return;
  for (let r = 0; r < h; r++) for (let c = 0; c < w; c++) px(x + c, y - r, image[r * w + c]);
}
function ST7735_DrawCharS(x, y, ch, textColor, bgColor) {
  if (x >= W || y >= H || (x + 5) < 0 || (y + 7) < 0) return;
  for (let i = 0; i < 6; i++) {
    let line = i === 5 ? 0 : Font[ch * 5 + i];
    for (let j = 0; j < 8; j++) {
      if (line & 1) px(x + i, y + j, textColor);
      else if (bgColor !== textColor) px(x + i, y + j, bgColor);
      line >>= 1;
    }
  }
}
function ST7735_SetCursor(x, y) { if (x > 20 || y > 15) return; StX = x; StY = y; }
function ST7735_OutChar(ch) {
  ST7735_DrawCharS(StX * 6, StY * 10, ch.charCodeAt(0), StTextColor, ST7735_BLACK);
  StX++;
  if (StX > 20) { StX = 20; ST7735_DrawCharS(StX * 6, StY * 10, 42, ST7735_RED, ST7735_BLACK); }
}
function ST7735_OutString(s) { for (const ch of s) ST7735_OutChar(ch); }
function ST7735_OutUDec(n) {
  const s = String(n >>> 0);
  let x = StX;
  for (const ch of s) { if (x > 20) break; ST7735_DrawCharS(x * 6, StY * 10, ch.charCodeAt(0), StTextColor, ST7735_BLACK); x++; }
  StX += s.length;
  if (StX > 20) { StX = 20; ST7735_DrawCharS(StX * 6, StY * 10, 42, ST7735_RED, ST7735_BLACK); }
}

// ---------------------- LEDs ----------------------
const LED_GREEN = 1, LED_YELLOW = 2, LED_RED = 4, LED_ALL = 7;
let ledState = 0;
const LED_On = m => { ledState |= m; }, LED_Off = m => { ledState &= ~m; };
const ledEls = [[LED_GREEN, document.getElementById('led-g')], [LED_YELLOW, document.getElementById('led-y')], [LED_RED, document.getElementById('led-r')]];

// ---------------------- sound: 8-bit samples -> 5-bit DAC @ 11.025 kHz ----------------------
let actx = null, cur = null, muted = false;
const audioBufs = {};
function audioUnlock() {
  if (actx) { actx.resume(); return; }
  try {
    actx = new (window.AudioContext || window.webkitAudioContext)();
    for (const [k, data] of Object.entries(SND)) {
      const ab = actx.createBuffer(1, data.length, 11025), ch = ab.getChannelData(0);
      for (let i = 0; i < data.length; i++) ch[i] = ((data[i] >> 3) - 16) / 16; // DAC5_Out(v>>3), centered
      audioBufs[k] = ab;
    }
  } catch { actx = null; }
}
function Sound_Start(name) {
  if (!actx || muted || !audioBufs[name]) return;
  try { cur?.stop(); } catch {}
  const s = actx.createBufferSource(), g = actx.createGain();
  g.gain.value = 0.35; s.buffer = audioBufs[name]; s.connect(g).connect(actx.destination); s.start(); cur = s;
}
const Sound_Shoot = () => Sound_Start('shoot');
const Sound_Killed = () => Sound_Start('invaderkilled');
const Sound_Explosion = () => Sound_Start('explosion');
const Sound_Fastinvader1 = () => Sound_Start('fastinvader1');

// ---------------------- input: switches (PA25-28) + pot replacement ----------------------
const held = { up: 0, down: 0, left: 0, right: 0 }, tapped = { up: 0, down: 0, left: 0, right: 0 };
const KEYMAP = { ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down', ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right' };
const press = k => { held[k] = 1; tapped[k] = 1; padEl(k)?.classList.add('on'); };
const release = k => { held[k] = 0; padEl(k)?.classList.remove('on'); };
const padEl = k => document.querySelector(`[data-k="${k}"]`);
// a key counts as down for the tick after it was pressed, so quick taps are never missed at 30 Hz
const sample = () => { const s = {}; for (const k in held) { s[k] = held[k] || tapped[k]; tapped[k] = 0; } return s; };
// Switch_In(): bit0 right(1), bit1 down(2), bit2 left(4), bit3 up(8)
const switchesAll = s => (s.right ? 1 : 0) | (s.down ? 2 : 0) | (s.left ? 4 : 0) | (s.up ? 8 : 0);
const switchesUpDown = s => (s.down ? 2 : 0) | (s.up ? 8 : 0); // left/right act as the pot here

// ====================================================================================
//                        Lab9HMain.cpp (translated)
// ====================================================================================
let loseFlashCount = 0, loseFlashDone = 0, ledFrame = 0, winRunwayPhase = 0, loseBlinkPhase = 0;

let M = 1;
function Random32() { M = (Math.imul(1664525, M) + 1013904223) >>> 0; return M; }
function Random(n) { return (Random32() >>> 16) % n; }

const LANG_ENGLISH = 0, LANG_SPANISH = 1;
let currentLanguage = LANG_ENGLISH;
let languageSelectLock = 0, languageNeedsRedraw = 1;

const TXT_SELECT_LANGUAGE = ["Select Language", "Selecciona idioma"];
const TXT_ENGLISH = ["English", "Ingles"];
const TXT_SPANISH = ["Spanish", "Espanol"];
const TXT_PRESS_UP = ["Press UP to start", "UP para empezar"];
const TXT_WILD_BUG = ["Wild Carapax", "Carapax Salvaje"];
const TXT_WILD_SHROOM = ["Wild Bloomit", "Bloomit Salvaje"];
const TXT_CAT = ["Astra", "Astra"];
const TXT_POINTS = ["Pt ", "Pt "];
const TXT_BITE = ["Bite", "Mordida"];
const TXT_SCRATCH = ["Scratch", "Aranazo"];
const TXT_YOUR_TURN = ["Your turn", "Tu turno"];
const TXT_ENEMY_TURN = ["Enemy turn", "Turno rival"];
const TXT_YOU_DID = ["You did ", "Tu hiciste "];
const TXT_ENEMY_DID = ["Enemy did ", "Rival hizo "];
const TXT_WILD_GREEN = ["Wild Thornip", "Thornip Salvaje"];
const TXT_BOSS_PURPLE = ["Boss", "Jefe"];
const TXT_GREEN = ["Thornip", "Thornip"];
const TXT_BUG_NAME = ["Carapax", "Carapax"];
const TXT_SHROOM_NAME = ["Bloomit", "Bloomit"];
const TXT_POUNCE = ["Pounce", "Salto"];
const TXT_STING = ["Sting", "Picadura"];
const TXT_POISON = ["Poison", "Veneno"];
const TXT_SPORE = ["Spore", "Espora"];
const TXT_BLOOM = ["Bloom", "Florecer"];
const TXT_BOUNCE = ["Bounce", "Rebote"];
const TXT_VINE = ["Vine", "Vid"];
const TXT_SEED = ["Seed", "Semilla"];
const TXT_SLAM = ["Slam", "Golpe"];
const TXT_DMGPTS_LEFT = ["2DMG/4PTS", "2DAN/4PTS"];
const TXT_DMGPTS_MID = ["4DMG/6PTS", "4DAN/6PTS"];
const TXT_DMGPTS_BIG = ["8DMG/7PTS", "8DAN/7PTS"];
const TXT_YOU_WON = ["YOU WON!", "GANASTE!"];
const TXT_BOSS_DEFEATED = ["Boss defeated", "Jefe vencido"];
const TXT_UP_RESTART = ["UP to restart", "UP reinicia"];
const TXT_YOU_LOSE_BIG = ["YOU LOSE!", "PERDISTE!"];
const TXT_TRY_AGAIN = ["Try again", "Intenta otra vez"];

const STATE_GREEN = 1, STATE_BLACK = 2, STATE_WHITE = 3, STATE_OVERWORLD = 4, STATE_BATTLE = 5, STATE_LOSE = 6;
let background_state = STATE_BLACK;
let last = 0;
const BLACKKEY = 0x0000;

const astroW = 24, astroH = 24;
let x = 12, y = 148, oldx = 12, oldy = 148, needRedraw = 0;
const astroBuf = new Uint16Array(24 * 24), oldBgBuf = new Uint16Array(24 * 24);
const astroSpawnBottomX = (128 - astroW) / 2, astroSpawnBottomY = 159;
const astroSpawnTopX = (128 - astroW) / 2, astroSpawnTopY = astroH - 1;
let sceneCooldown = 0;
let playerPoints = 6, playerMaxPoints = 20;

const catW = 16, catH = 16;
let catX = 40, catY = 145, catOldX = 40, catOldY = 145;
const catBuf = new Uint16Array(256), catOldBgBuf = new Uint16Array(256);

let bugX = 20, bugY = 40, bugOldX = 20, bugOldY = 40, bugDir = 1, bugAlive = 1;
const bugW = 16, bugH = 16;
const bugBuf = new Uint16Array(256), bugOldBgBuf = new Uint16Array(256);
let bugFollower = 0;

let shroomX = 25, shroomY = 96, shroomOldX = 25, shroomDir = 1, shroomAlive = 1;
const shroomW = 16, shroomH = 16;
const shroomBuf = new Uint16Array(256), shroomOldBgBuf = new Uint16Array(256);

let greenX = 88, greenY = 140, greenOldX = 88, greenOldY = 140, greenDir = 1, greenAlive = 1, greenFollower = 0;
const greenW = 16, greenH = 16;
const greenBuf = new Uint16Array(256), greenOldBgBuf = new Uint16Array(256);

let purpleX = 84, purpleY = 48, purpleOldX = 84, purpleOldY = 48, purpleDir = 1, purpleAlive = 1;
const purpleW = 24, purpleH = 24;
const purpleBuf = new Uint16Array(576), purpleOldBgBuf = new Uint16Array(576);

let shroomFollower = 0, shroomOldY = 40;

let battleNeedsRedraw = 0, selectedAttack = 0;
let playerHP = 20, playerMaxHP = 20;
let enemyHP = 15, enemyMaxHP = 15;
let battleTurn = 0, battleButtonLock = 0, battleDelay = 0, battleEnemyType = 0;
let lastPlayerDamage = 0, lastEnemyDamage = 0;

const F_CAT = 0, F_BUG = 1, F_SHROOM = 2, F_GREEN = 3;
const E_BUG = 0, E_GREEN = 1, E_SHROOM = 2, E_PURPLE = 3;

const teamOwned = [1, 0, 0, 0];
const teamHP = [25, 25, 20, 30];
const teamMaxHP = [20, 25, 30, 20];
let activeIndex = 0;
let playerTurnCount = 0;

const movement_speed = 5;

function FindNextAliveFighter(start) {
  for (let i = start + 1; i < 4; i++) if (teamOwned[i] && teamHP[i] > 0) return i;
  return -1;
}
function FighterBitmap(idx) {
  if (idx === F_CAT) return cat;
  if (idx === F_BUG) return bug;
  if (idx === F_SHROOM) return shroom;
  return greensprite;
}
function FighterName(idx) {
  if (idx === F_CAT) return TXT_CAT[currentLanguage];
  if (idx === F_BUG) return TXT_BUG_NAME[currentLanguage];
  if (idx === F_SHROOM) return TXT_SHROOM_NAME[currentLanguage];
  return TXT_GREEN[currentLanguage];
}
function GrabBackground(bg, sbg, x, y, w, h) {
  for (let row = 0; row < h; row++) for (let col = 0; col < w; col++) {
    const bgRow = (159 - y + row), bgCol = x + col;
    sbg[row * w + col] = bg[bgRow * 128 + bgCol];
  }
}
function MergeSprite(sbg, sprite, w, h, transparentColor) {
  for (let row = 0; row < h; row++) for (let col = 0; col < w; col++) {
    const pixel = sprite[row * w + col];
    if (pixel !== transparentColor) sbg[row * w + col] = pixel;
  }
}

function StartBattle(enemyType) {
  playerTurnCount = 0;
  background_state = STATE_BATTLE;
  selectedAttack = 0;
  activeIndex = 0;
  teamHP[F_CAT] = teamMaxHP[F_CAT];
  if (teamOwned[F_BUG]) teamHP[F_BUG] = teamMaxHP[F_BUG];
  if (teamOwned[F_SHROOM]) teamHP[F_SHROOM] = teamMaxHP[F_SHROOM];
  if (teamOwned[F_GREEN]) teamHP[F_GREEN] = teamMaxHP[F_GREEN];
  if (enemyType === E_BUG) enemyMaxHP = 20;
  else if (enemyType === E_GREEN) enemyMaxHP = 15;
  else if (enemyType === E_SHROOM) enemyMaxHP = 25;
  else enemyMaxHP = 45;
  enemyHP = enemyMaxHP;
  playerPoints = 6;
  battleNeedsRedraw = 1;
  battleTurn = 0;
  battleButtonLock = 1; // web: the arrow that walked into the enemy must be released first
  battleDelay = 0;
  battleEnemyType = enemyType;
  lastPlayerDamage = 0;
  lastEnemyDamage = 0;
}

function DrawHPBarText(hp, maxhp, col, row) {
  ST7735_SetCursor(col, row);
  ST7735_OutUDec(hp);
  ST7735_OutChar('/');
  ST7735_OutUDec(maxhp);
  ST7735_OutString("   ");
}

function DrawLanguageScreen() {
  ST7735_FillScreen(ST7735_BLACK);
  ST7735_SetCursor(1, 2);
  ST7735_OutString(TXT_SELECT_LANGUAGE[currentLanguage]);
  ST7735_SetCursor(2, 6);
  ST7735_OutString(currentLanguage === LANG_ENGLISH ? "> " : "  ");
  ST7735_OutString(TXT_ENGLISH[currentLanguage]);
  ST7735_SetCursor(2, 8);
  ST7735_OutString(currentLanguage === LANG_SPANISH ? "> " : "  ");
  ST7735_OutString(TXT_SPANISH[currentLanguage]);
  ST7735_SetCursor(1, 12);
  ST7735_OutString(TXT_PRESS_UP[currentLanguage]);
}

function DrawBattleScreen() {
  ST7735_FillScreen(ST7735_BLACK);
  const specialReady = ((playerTurnCount % 2) === 1);

  ST7735_SetCursor(1, 1);
  if (battleEnemyType === E_BUG) { ST7735_OutString(TXT_WILD_BUG[currentLanguage]); ST7735_DrawBitmap(20, 60, bug, bugW, bugH); }
  else if (battleEnemyType === E_GREEN) { ST7735_OutString(TXT_WILD_GREEN[currentLanguage]); ST7735_DrawBitmap(20, 60, greensprite, greenW, greenH); }
  else if (battleEnemyType === E_SHROOM) { ST7735_OutString(TXT_WILD_SHROOM[currentLanguage]); ST7735_DrawBitmap(20, 60, shroom, shroomW, shroomH); }
  else { ST7735_OutString(TXT_BOSS_PURPLE[currentLanguage]); ST7735_DrawBitmap(20, 60, purpleboss, purpleW, purpleH); }
  DrawHPBarText(enemyHP, enemyMaxHP, 1, 2);

  ST7735_SetCursor(10, 8);
  ST7735_OutString(FighterName(activeIndex));
  DrawHPBarText(teamHP[activeIndex], teamMaxHP[activeIndex], 10, 9);
  ST7735_DrawBitmap(75, 75, FighterBitmap(activeIndex), 16, 16);

  ST7735_SetCursor(10, 10);
  ST7735_OutString(TXT_POINTS[currentLanguage]);
  ST7735_SetCursor(15, 10);
  ST7735_OutUDec(playerPoints);
  ST7735_OutChar('/');
  ST7735_OutUDec(playerMaxPoints);
  ST7735_OutString("   ");

  ST7735_SetCursor(1, 10);
  if (battleTurn === 0) { ST7735_OutString(TXT_YOUR_TURN[currentLanguage]); ST7735_OutString("   "); }
  else { ST7735_OutString(TXT_ENEMY_TURN[currentLanguage]); ST7735_OutString("  "); }

  ST7735_SetCursor(1, 12);
  ST7735_OutString(selectedAttack === 0 ? "> " : "  ");
  if (activeIndex === F_CAT) ST7735_OutString(TXT_BITE[currentLanguage]);
  else if (activeIndex === F_BUG) ST7735_OutString(TXT_STING[currentLanguage]);
  else if (activeIndex === F_SHROOM) ST7735_OutString(TXT_SPORE[currentLanguage]);
  else ST7735_OutString(TXT_VINE[currentLanguage]);

  ST7735_SetCursor(10, 12);
  ST7735_OutString(selectedAttack === 1 ? "> " : "  ");
  if (activeIndex === F_CAT) ST7735_OutString(specialReady ? TXT_POUNCE[currentLanguage] : TXT_SCRATCH[currentLanguage]);
  else if (activeIndex === F_BUG) ST7735_OutString(specialReady ? TXT_POISON[currentLanguage] : TXT_BITE[currentLanguage]);
  else if (activeIndex === F_SHROOM) ST7735_OutString(specialReady ? TXT_BLOOM[currentLanguage] : TXT_BOUNCE[currentLanguage]);
  else ST7735_OutString(specialReady ? TXT_SEED[currentLanguage] : TXT_SLAM[currentLanguage]);

  ST7735_SetCursor(1, 13);
  ST7735_OutString(TXT_DMGPTS_LEFT[currentLanguage]);
  ST7735_SetCursor(12, 13);
  ST7735_OutString(specialReady ? TXT_DMGPTS_BIG[currentLanguage] : TXT_DMGPTS_MID[currentLanguage]);

  ST7735_SetCursor(1, 14);
  ST7735_OutString(TXT_YOU_DID[currentLanguage]);
  ST7735_OutUDec(lastPlayerDamage);
  ST7735_OutString("   ");

  ST7735_SetCursor(1, 15);
  ST7735_OutString(TXT_ENEMY_DID[currentLanguage]);
  ST7735_OutUDec(lastEnemyDamage);
  ST7735_OutString("   ");
}

function ResetGame() {
  background_state = STATE_BLACK; last = 0;
  x = 12; y = 148; oldx = x; oldy = y;
  catX = 40; catY = 145; catOldX = catX; catOldY = catY;
  bugX = 20; bugY = 40; bugOldX = bugX; bugOldY = bugY; bugDir = 1; bugAlive = 1; bugFollower = 0;
  shroomX = 25; shroomY = 96; shroomOldX = shroomX; shroomOldY = shroomY; shroomDir = 1; shroomAlive = 1; shroomFollower = 0;
  greenX = 88; greenY = 140; greenOldX = greenX; greenOldY = greenY; greenDir = 1; greenAlive = 1; greenFollower = 0;
  purpleX = 84; purpleY = 48; purpleOldX = purpleX; purpleOldY = purpleY; purpleDir = 1; purpleAlive = 1;
  selectedAttack = 0; battleNeedsRedraw = 0; battleTurn = 0; battleButtonLock = 0; battleDelay = 0; battleEnemyType = 0;
  lastPlayerDamage = 0; lastEnemyDamage = 0; activeIndex = 0;
  teamOwned[F_CAT] = 1; teamOwned[F_BUG] = 0; teamOwned[F_SHROOM] = 0; teamOwned[F_GREEN] = 0;
  teamHP[F_CAT] = teamMaxHP[F_CAT]; teamHP[F_BUG] = teamMaxHP[F_BUG]; teamHP[F_SHROOM] = teamMaxHP[F_SHROOM]; teamHP[F_GREEN] = teamMaxHP[F_GREEN];
  playerHP = teamHP[F_CAT]; playerMaxHP = teamMaxHP[F_CAT];
  enemyHP = 15; enemyMaxHP = 15; playerPoints = 6; playerTurnCount = 0;
  sceneCooldown = 0;
  languageSelectLock = 1; // web: UP that restarted must be released before it starts a new game
  languageNeedsRedraw = 1; needRedraw = 1;
  winRunwayPhase = 0; loseBlinkPhase = 0;
  LED_Off(LED_ALL);
}

function LED_UpdatePartyStatus() {
  LED_Off(LED_ALL);
  if (teamOwned[F_GREEN]) LED_On(LED_GREEN);
  if (teamOwned[F_BUG]) LED_On(LED_YELLOW);
  if (teamOwned[F_SHROOM]) LED_On(LED_RED);
}
function LED_WinRunwayStep() {
  LED_Off(LED_ALL);
  if (winRunwayPhase === 0) LED_On(LED_GREEN);
  else if (winRunwayPhase === 1) LED_On(LED_YELLOW);
  else if (winRunwayPhase === 2) LED_On(LED_RED);
  else LED_On(LED_YELLOW);
  winRunwayPhase = (winRunwayPhase + 1) & 0x03;
}
function LED_LoseBlinkStep() {
  if (loseBlinkPhase) { LED_Off(LED_ALL); loseBlinkPhase = 0; }
  else { LED_On(LED_ALL); loseBlinkPhase = 1; }
}

const overlaps = (aL, aR, aT, aB, bL, bR, bT, bB) => (aL <= bR) && (aR >= bL) && (aT <= bB) && (aB >= bT);

// ---------------------- timer interrupt (TIMG12, 30 Hz) ----------------------
function TIMG12_IRQHandler() {
  ledFrame++;
  const s = sample();

  if (background_state === STATE_BLACK) {
    const buttons = switchesUpDown(s);
    const oldLanguage = currentLanguage;
    // pot -> arrows: Left = English, Right = Spanish
    if (s.left && !s.right) currentLanguage = LANG_ENGLISH;
    else if (s.right && !s.left) currentLanguage = LANG_SPANISH;
    if (currentLanguage !== oldLanguage) languageNeedsRedraw = 1;
    if (buttons === 0) languageSelectLock = 0;
    if ((languageSelectLock === 0) && (buttons === 8)) {
      languageSelectLock = 1;
      background_state = STATE_OVERWORLD;
      last = 0;
      needRedraw = 1;
    }
  }
  else if ((background_state === STATE_GREEN) || (background_state === STATE_LOSE)) {
    const buttons = switchesAll(s);
    if (buttons === 0) languageSelectLock = 0;
    if ((languageSelectLock === 0) && (buttons === 8)) { languageSelectLock = 1; ResetGame(); }
  }
  else if ((background_state === STATE_OVERWORLD) || (background_state === STATE_WHITE)) {
    const buttons = switchesAll(s);

    oldx = x; oldy = y;
    catOldX = catX; catOldY = catY;
    bugOldX = bugX; bugOldY = bugY;
    shroomOldX = shroomX; shroomOldY = shroomY;
    greenOldX = greenX; greenOldY = greenY;
    purpleOldX = purpleX; purpleOldY = purpleY;

    if (buttons === 4) x -= movement_speed;
    else if (buttons === 8) y -= movement_speed;
    else if (buttons === 1) x += movement_speed;
    else if (buttons === 2) y += movement_speed;

    if (x < 0) x = 0;
    if (x > (128 - astroW)) x = 128 - astroW;
    if (y < (astroH - 1)) y = astroH - 1;
    if (y > 159) y = 159;

    catX = x - 10; catY = y;
    if (catX < 0) catX = 0;
    if (catX > (128 - catW)) catX = 128 - catW;
    if (catY < (catH - 1)) catY = catH - 1;
    if (catY > 159) catY = 159;

    if (bugFollower) {
      bugX = x + 18; bugY = y;
      if (bugX < 0) bugX = 0;
      if (bugX > (128 - bugW)) bugX = 128 - bugW;
      if (bugY < (bugH - 1)) bugY = bugH - 1;
      if (bugY > 159) bugY = 159;
    }
    if (greenFollower) {
      greenX = catX; greenY = catY + catH;
      if (greenX < 0) greenX = 0;
      if (greenX > (128 - greenW)) greenX = 128 - greenW;
      if (greenY < (greenH - 1)) greenY = greenH - 1;
      if (greenY > 159) greenY = 159;
    }
    if (shroomFollower) {
      shroomX = bugX; shroomY = bugY + bugH;
      if (shroomX < 0) shroomX = 0;
      if (shroomX > (128 - shroomW)) shroomX = 128 - shroomW;
      if (shroomY < (shroomH - 1)) shroomY = shroomH - 1;
      if (shroomY > 159) shroomY = 159;
    }

    if (background_state === STATE_OVERWORLD) {
      if (!bugFollower && bugAlive) {
        bugX += bugDir * 2; bugY = 40;
        if (bugX <= 70) { bugX = 70; bugDir = 1; }
        if (bugX >= 100) { bugX = 100; bugDir = -1; }
      }
      if (!greenFollower && greenAlive) {
        greenX += greenDir * 2; greenY = 140;
        if (greenX <= 84) { greenX = 84; greenDir = 1; }
        if (greenX >= 100) { greenX = 100; greenDir = -1; }
      }
    }
    if (background_state === STATE_WHITE) {
      if (!shroomFollower && shroomAlive) {
        shroomX = 25; shroomY += shroomDir * 2;
        if (shroomY <= 78) { shroomY = 78; shroomDir = 1; }
        if (shroomY >= 112) { shroomY = 112; shroomDir = -1; }
      }
      if (purpleAlive) {
        purpleX += purpleDir * 2; purpleY = 48;
        if (purpleX <= 80) { purpleX = 80; purpleDir = 1; }
        if (purpleX >= 92) { purpleX = 92; purpleDir = -1; }
      }
    }

    if (sceneCooldown > 0) sceneCooldown--;

    if ((background_state === STATE_OVERWORLD) && (sceneCooldown === 0)) {
      const astroLeft = x, astroRight = x + astroW - 1, astroTop = y - astroH + 1;
      if ((astroLeft <= 78) && (astroRight >= 50) && (astroTop <= 20)) {
        background_state = STATE_WHITE;
        x = astroSpawnBottomX; y = astroSpawnBottomY; oldx = x; oldy = y;
        catX = x - 20; catY = y; catOldX = catX; catOldY = catY;
        last = 0; needRedraw = 1; sceneCooldown = 20;
      }
    }
    else if ((background_state === STATE_WHITE) && (sceneCooldown === 0)) {
      const astroLeft = x, astroRight = x + astroW - 1, astroBottom = y;
      if ((astroLeft <= 78) && (astroRight >= 50) && (astroBottom >= 150)) {
        background_state = STATE_OVERWORLD;
        x = astroSpawnTopX; y = astroSpawnTopY; oldx = x; oldy = y;
        catX = x - 20; catY = y; catOldX = catX; catOldY = catY;
        last = 0; needRedraw = 1; sceneCooldown = 20;
      }
    }

    // collisions
    const aL = x, aR = x + astroW - 1, aT = y - astroH + 1, aB = y;
    if ((background_state === STATE_OVERWORLD) && bugAlive && !bugFollower &&
        overlaps(aL, aR, aT, aB, bugX, bugX + bugW - 1, bugY - bugH + 1, bugY)) StartBattle(E_BUG);
    if ((background_state === STATE_OVERWORLD) && greenAlive && !greenFollower &&
        overlaps(aL, aR, aT, aB, greenX, greenX + greenW - 1, greenY - greenH + 1, greenY)) StartBattle(E_GREEN);
    if ((background_state === STATE_WHITE) && shroomAlive && !shroomFollower &&
        overlaps(aL, aR, aT, aB, shroomX, shroomX + shroomW - 1, shroomY - shroomH + 1, shroomY)) StartBattle(E_SHROOM);
    if ((background_state === STATE_WHITE) && purpleAlive &&
        overlaps(aL, aR, aT, aB, purpleX, purpleX + purpleW - 1, purpleY - purpleH + 1, purpleY)) StartBattle(E_PURPLE);

    needRedraw = 1;
  }
  else if (background_state === STATE_BATTLE) {
    const buttons = switchesUpDown(s);

    // pot -> arrows: Left picks the left attack, Right picks the right attack
    const oldAttack = selectedAttack;
    if (s.left && !s.right) selectedAttack = 0;
    else if (s.right && !s.left) selectedAttack = 1;
    if (selectedAttack !== oldAttack) battleNeedsRedraw = 1;

    if (buttons === 0) battleButtonLock = 0;

    if (battleTurn === 0) {
      if ((battleButtonLock === 0) && (buttons === 8)) {
        battleButtonLock = 1;
        let attackCost = 0, attackDamage = 0;
        const specialReady = ((playerTurnCount % 2) === 1);
        // every fighter shares the same cost/damage table
        if (selectedAttack === 0) { attackCost = 4; attackDamage = 2; }
        else if (specialReady) { attackCost = 7; attackDamage = 8; }
        else { attackCost = 6; attackDamage = 4; }

        if (playerPoints >= attackCost) {
          playerPoints -= attackCost;
          lastPlayerDamage = attackDamage;
          enemyHP -= attackDamage;
          if (enemyHP < 0) enemyHP = 0;
          Sound_Shoot();
          playerTurnCount++;
        } else {
          lastPlayerDamage = 0;
        }
        lastEnemyDamage = 0;
        battleNeedsRedraw = 1;

        if (enemyHP <= 0) {
          Sound_Killed();
          if (battleEnemyType === E_BUG) { teamOwned[F_BUG] = 1; bugFollower = 1; background_state = STATE_OVERWORLD; needRedraw = 1; }
          else if (battleEnemyType === E_GREEN) { teamOwned[F_GREEN] = 1; greenFollower = 1; background_state = STATE_OVERWORLD; needRedraw = 1; }
          else if (battleEnemyType === E_SHROOM) { teamOwned[F_SHROOM] = 1; shroomFollower = 1; background_state = STATE_WHITE; needRedraw = 1; }
          else if (battleEnemyType === E_PURPLE) { purpleAlive = 0; background_state = STATE_GREEN; }
          last = 0;
        } else {
          battleTurn = 1;
          battleDelay = 30;
        }
      }
    }
    else if (battleTurn === 1) {
      if (battleDelay > 0) battleDelay--;
      else {
        if (battleEnemyType === E_PURPLE) lastEnemyDamage = 8 + Random(4);
        else if (battleEnemyType === E_SHROOM) lastEnemyDamage = 7 + Random(6);
        else if (battleEnemyType === E_GREEN) lastEnemyDamage = 3 + Random(3);
        else lastEnemyDamage = 6 + Random(5);

        teamHP[activeIndex] -= lastEnemyDamage;
        if (teamHP[activeIndex] < 0) teamHP[activeIndex] = 0;
        Sound_Fastinvader1();
        battleNeedsRedraw = 1;

        if (teamHP[activeIndex] <= 0) {
          const next = FindNextAliveFighter(activeIndex);
          if (next >= 0) {
            activeIndex = next; battleTurn = 0;
            playerPoints += 5; if (playerPoints > playerMaxPoints) playerPoints = playerMaxPoints;
            battleNeedsRedraw = 1;
          } else {
            Sound_Explosion();
            background_state = STATE_LOSE;
            last = 0;
          }
        } else {
          battleTurn = 0;
          playerPoints += 5; if (playerPoints > playerMaxPoints) playerPoints = playerMaxPoints;
          battleNeedsRedraw = 1;
        }
      }
    }
  }
}

// ---------------------- main loop body ----------------------
function drawSprite(bg, buf, bgbuf, sx, sy, sprite, w, h) {
  GrabBackground(bg, bgbuf, sx, sy, w, h);
  buf.set(bgbuf);
  MergeSprite(buf, sprite, w, h, BLACKKEY);
  ST7735_DrawBitmap(sx, sy, buf, w, h);
}
function eraseSprite(bg, bgbuf, sx, sy, w, h) {
  GrabBackground(bg, bgbuf, sx, sy, w, h);
  ST7735_DrawBitmap(sx, sy, bgbuf, w, h);
}
let lastWinFrame = 0, lastLoseFrame = 0;

function mainLoop() {
  if (background_state !== last) {
    if (background_state === STATE_GREEN) {
      winRunwayPhase = 0; LED_Off(LED_ALL);
      ST7735_FillScreen(ST7735_BLACK);
      ST7735_SetCursor(4, 6); ST7735_OutString(TXT_YOU_WON[currentLanguage]);
      ST7735_SetCursor(2, 8); ST7735_OutString(TXT_BOSS_DEFEATED[currentLanguage]);
      ST7735_SetCursor(1, 12); ST7735_OutString(TXT_UP_RESTART[currentLanguage]);
      last = STATE_GREEN;
    }
    else if (background_state === STATE_BLACK) {
      DrawLanguageScreen(); languageNeedsRedraw = 0; last = STATE_BLACK;
    }
    else if (background_state === STATE_WHITE) {
      ST7735_DrawBitmap(0, 159, mushroombiome, 128, 160);
      drawSprite(mushroombiome, astroBuf, oldBgBuf, x, y, astronaut, astroW, astroH);
      drawSprite(mushroombiome, catBuf, catOldBgBuf, catX, catY, cat, catW, catH);
      if (bugFollower) drawSprite(mushroombiome, bugBuf, bugOldBgBuf, bugX, bugY, bug, bugW, bugH);
      if (shroomAlive || shroomFollower) drawSprite(mushroombiome, shroomBuf, shroomOldBgBuf, shroomX, shroomY, shroom, shroomW, shroomH);
      if (greenFollower) drawSprite(mushroombiome, greenBuf, greenOldBgBuf, greenX, greenY, greensprite, greenW, greenH);
      if (purpleAlive) drawSprite(mushroombiome, purpleBuf, purpleOldBgBuf, purpleX, purpleY, purpleboss, purpleW, purpleH);
      last = STATE_WHITE;
    }
    else if (background_state === STATE_OVERWORLD) {
      ST7735_DrawBitmap(0, 159, rockethub, 128, 160);
      drawSprite(rockethub, astroBuf, oldBgBuf, x, y, astronaut, astroW, astroH);
      drawSprite(rockethub, catBuf, catOldBgBuf, catX, catY, cat, catW, catH);
      if (bugAlive || bugFollower) drawSprite(rockethub, bugBuf, bugOldBgBuf, bugX, bugY, bug, bugW, bugH);
      if (greenAlive || greenFollower) drawSprite(rockethub, greenBuf, greenOldBgBuf, greenX, greenY, greensprite, greenW, greenH);
      last = STATE_OVERWORLD;
    }
    else if (background_state === STATE_BATTLE) {
      DrawBattleScreen(); last = STATE_BATTLE;
    }
    else if (background_state === STATE_LOSE) {
      loseBlinkPhase = 0; LED_Off(LED_ALL);
      ST7735_FillScreen(ST7735_BLACK);
      ST7735_SetCursor(4, 6); ST7735_OutString(TXT_YOU_LOSE_BIG[currentLanguage]);
      ST7735_SetCursor(1, 8); ST7735_OutString(TXT_TRY_AGAIN[currentLanguage]);
      ST7735_SetCursor(1, 12); ST7735_OutString(TXT_UP_RESTART[currentLanguage]);
      last = STATE_LOSE;
    }
  }

  // LED effects
  if (background_state === STATE_GREEN) {
    if ((ledFrame - lastWinFrame) >= 4) { lastWinFrame = ledFrame; LED_WinRunwayStep(); }
  } else if (background_state === STATE_LOSE) {
    if ((ledFrame - lastLoseFrame) >= 8) { lastLoseFrame = ledFrame; LED_LoseBlinkStep(); }
  } else {
    LED_UpdatePartyStatus();
  }

  if (background_state === STATE_BLACK) {
    if (languageNeedsRedraw) { DrawLanguageScreen(); languageNeedsRedraw = 0; last = STATE_BLACK; }
  }
  else if ((background_state === STATE_OVERWORLD) || (background_state === STATE_WHITE)) {
    if (needRedraw) {
      needRedraw = 0;
      const bg = background_state === STATE_OVERWORLD ? rockethub : mushroombiome;
      const ow = background_state === STATE_OVERWORLD, wh = !ow;

      eraseSprite(bg, oldBgBuf, oldx, oldy, astroW, astroH);
      eraseSprite(bg, catOldBgBuf, catOldX, catOldY, catW, catH);
      if ((ow && (bugAlive || bugFollower)) || (wh && bugFollower)) eraseSprite(bg, bugOldBgBuf, bugOldX, bugOldY, bugW, bugH);
      if ((ow && (greenAlive || greenFollower)) || (wh && greenFollower)) eraseSprite(bg, greenOldBgBuf, greenOldX, greenOldY, greenW, greenH);
      if (wh && (shroomAlive || shroomFollower)) eraseSprite(bg, shroomOldBgBuf, shroomOldX, shroomOldY, shroomW, shroomH);
      if (wh && purpleAlive) eraseSprite(bg, purpleOldBgBuf, purpleOldX, purpleOldY, purpleW, purpleH);

      drawSprite(bg, astroBuf, oldBgBuf, x, y, astronaut, astroW, astroH);
      drawSprite(bg, catBuf, catOldBgBuf, catX, catY, cat, catW, catH);
      if ((ow && (bugAlive || bugFollower)) || (wh && bugFollower)) drawSprite(bg, bugBuf, bugOldBgBuf, bugX, bugY, bug, bugW, bugH);
      if ((ow && (greenAlive || greenFollower)) || (wh && greenFollower)) drawSprite(bg, greenBuf, greenOldBgBuf, greenX, greenY, greensprite, greenW, greenH);
      if (wh && (shroomAlive || shroomFollower)) drawSprite(bg, shroomBuf, shroomOldBgBuf, shroomX, shroomY, shroom, shroomW, shroomH);
      if (wh && purpleAlive) drawSprite(bg, purpleBuf, purpleOldBgBuf, purpleX, purpleY, purpleboss, purpleW, purpleH);
    }
  }
  else if (background_state === STATE_BATTLE) {
    if (battleNeedsRedraw) { battleNeedsRedraw = 0; DrawBattleScreen(); }
  }
}

// ---------------------- run: 30 Hz timer like TimerG12_IntArm(80000000/30) ----------------------
function present() {
  ctx.putImageData(frame, 0, 0);
  for (const [m, el] of ledEls) el.classList.toggle('on', !!(ledState & m));
}
mainLoop(); present();
setInterval(() => { TIMG12_IRQHandler(); mainLoop(); present(); }, 1000 / 30);

// ---------------------- UI wiring ----------------------
const start = document.getElementById('start');
const begin = () => { audioUnlock(); start.classList.add('gone'); document.getElementById('device').focus(); };
start.addEventListener('click', begin);
addEventListener('keydown', e => {
  const k = KEYMAP[e.code];
  if (!k) return;
  e.preventDefault();
  if (!start.classList.contains('gone')) begin();
  if (!e.repeat) press(k);
});
addEventListener('keyup', e => { const k = KEYMAP[e.code]; if (k) release(k); });
addEventListener('blur', () => Object.keys(held).forEach(release));
document.querySelectorAll('[data-k]').forEach(b => {
  const k = b.dataset.k;
  b.addEventListener('pointerdown', e => { e.preventDefault(); if (!start.classList.contains('gone')) begin(); audioUnlock(); b.setPointerCapture(e.pointerId); press(k); });
  b.addEventListener('pointerup', () => release(k));
  b.addEventListener('pointercancel', () => release(k));
});
const muteBtn = document.getElementById('mute');
muteBtn.addEventListener('click', () => { muted = !muted; muteBtn.textContent = muted ? 'sound: off' : 'sound: on'; if (muted) try { cur?.stop(); } catch {} });
document.getElementById('reset').addEventListener('click', () => { ResetGame(); languageSelectLock = 0; });
