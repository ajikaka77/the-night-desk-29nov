// THE NIGHT DESK — a deterministic visual digest for 29 November 2026.
// This file is the complete renderer and depends only on Node 22's built-ins.
import * as zlib from "node:zlib";
import * as fs from "node:fs";
import * as path from "node:path";

// Render at twice the output resolution, then average each four-pixel block.
const SS = 2;
const W = 1024 * SS, H = 1024 * SS;
const img = new Float64Array(W * H * 3);

// ---------- deterministic noise ----------
function makeRandom(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const rnd = makeRandom(20261129);

// ---------- color helpers ----------
function color(c: string): [number, number, number] {
  return [parseInt(c.slice(1, 3), 16), parseInt(c.slice(3, 5), 16), parseInt(c.slice(5, 7), 16)];
}
function blend(a: number[], b: number[], t: number): number[] {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
}
function paint(x: number, y: number, c: number[], alpha = 1) {
  if (x < 0 || y < 0 || x >= W || y >= H) return;
  const i = (y * W + x) * 3;
  img[i] = img[i] * (1 - alpha) + c[0] * alpha;
  img[i + 1] = img[i + 1] * (1 - alpha) + c[1] * alpha;
  img[i + 2] = img[i + 2] * (1 - alpha) + c[2] * alpha;
}
// ---------- raster primitives ----------
function rectangle(x0: number, y0: number, x1: number, y1: number, c: number[], alpha = 1) {
  const xa = Math.max(0, Math.round(x0)), xb = Math.min(W - 1, Math.round(x1));
  const ya = Math.max(0, Math.round(y0)), yb = Math.min(H - 1, Math.round(y1));
  for (let y = ya; y <= yb; y++) for (let x = xa; x <= xb; x++) paint(x, y, c, alpha);
}
function stroke(x0: number, y0: number, x1: number, y1: number, c: number[], w = 1, alpha = 1) {
  const steps = Math.ceil(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0))) || 1;
  for (let s = 0; s <= steps; s++) {
    const t = s / steps;
    const x = x0 + (x1 - x0) * t, y = y0 + (y1 - y0) * t;
    const r = w / 2;
    for (let dy = -Math.ceil(r); dy <= Math.ceil(r); dy++)
      for (let dx = -Math.ceil(r); dx <= Math.ceil(r); dx++) {
        const d = Math.hypot(dx, dy);
        if (d <= r) paint(Math.round(x + dx), Math.round(y + dy), c, alpha * (d > r - 0.7 ? (r - d) / 0.7 : 1));
      }
  }
}
function circle(cx: number, cy: number, r: number, c: number[], alpha = 1) {
  for (let y = Math.floor(cy - r); y <= Math.ceil(cy + r); y++)
    for (let x = Math.floor(cx - r); x <= Math.ceil(cx + r); x++) {
      if (x < 0 || y < 0 || x >= W || y >= H) continue;
      const d = Math.hypot(x - cx, y - cy);
      if (d <= r) paint(x, y, c, alpha * (d > r - 1 ? (r - d) : 1));
    }
}
function fillPolygon(pts: number[][], c: number[], alpha = 1) {
  let miny = 1e9, maxy = -1e9;
  for (const p of pts) { miny = Math.min(miny, p[1]); maxy = Math.max(maxy, p[1]); }
  for (let y = Math.floor(miny); y <= Math.ceil(maxy); y++) {
    const xs: number[] = [];
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i], b = pts[(i + 1) % pts.length];
      if ((a[1] <= y && b[1] > y) || (b[1] <= y && a[1] > y))
        xs.push(a[0] + ((y - a[1]) / (b[1] - a[1])) * (b[0] - a[0]));
    }
    xs.sort((m, n) => m - n);
    for (let k = 0; k + 1 < xs.length; k += 2)
      for (let x = Math.ceil(xs[k]); x <= Math.floor(xs[k + 1]); x++) paint(x, y, c, alpha);
  }
}

// ---------- 5x7 font ----------
const FONT: Record<string, string[]> = {
  A: ["01110","10001","10001","11111","10001","10001","10001"],
  B: ["11110","10001","10001","11110","10001","10001","11110"],
  C: ["01110","10001","10000","10000","10000","10001","01110"],
  D: ["11110","10001","10001","10001","10001","10001","11110"],
  E: ["11111","10000","10000","11110","10000","10000","11111"],
  F: ["11111","10000","10000","11110","10000","10000","10000"],
  G: ["01110","10001","10000","10111","10001","10001","01110"],
  H: ["10001","10001","10001","11111","10001","10001","10001"],
  I: ["11111","00100","00100","00100","00100","00100","11111"],
  J: ["00111","00010","00010","00010","00010","10010","01100"],
  K: ["10001","10010","10100","11000","10100","10010","10001"],
  L: ["10000","10000","10000","10000","10000","10000","11111"],
  M: ["10001","11011","10101","10101","10001","10001","10001"],
  N: ["10001","11001","10101","10011","10001","10001","10001"],
  O: ["01110","10001","10001","10001","10001","10001","01110"],
  P: ["11110","10001","10001","11110","10000","10000","10000"],
  Q: ["01110","10001","10001","10001","10101","10010","01101"],
  R: ["11110","10001","10001","11110","10100","10010","10001"],
  S: ["01111","10000","10000","01110","00001","00001","11110"],
  T: ["11111","00100","00100","00100","00100","00100","00100"],
  U: ["10001","10001","10001","10001","10001","10001","01110"],
  V: ["10001","10001","10001","10001","10001","01010","00100"],
  W: ["10001","10001","10001","10101","10101","11011","10001"],
  X: ["10001","10001","01010","00100","01010","10001","10001"],
  Y: ["10001","10001","01010","00100","00100","00100","00100"],
  Z: ["11111","00001","00010","00100","01000","10000","11111"],
  "0": ["01110","10001","10011","10101","11001","10001","01110"],
  "1": ["00100","01100","00100","00100","00100","00100","01110"],
  "2": ["01110","10001","00001","00110","01000","10000","11111"],
  "3": ["11110","00001","00001","01110","00001","00001","11110"],
  "4": ["00010","00110","01010","10010","11111","00010","00010"],
  "5": ["11111","10000","11110","00001","00001","10001","01110"],
  "6": ["00110","01000","10000","11110","10001","10001","01110"],
  "7": ["11111","00001","00010","00100","01000","01000","01000"],
  "8": ["01110","10001","10001","01110","10001","10001","01110"],
  "9": ["01110","10001","10001","01111","00001","00010","01100"],
  " ": ["00000","00000","00000","00000","00000","00000","00000"],
  "-": ["00000","00000","00000","11111","00000","00000","00000"],
  "—": ["00000","00000","00000","11111","00000","00000","00000"],
  ".": ["00000","00000","00000","00000","00000","01100","01100"],
  ",": ["00000","00000","00000","00000","00110","00100","01000"],
  ":": ["00000","01100","01100","00000","01100","01100","00000"],
  "!": ["00100","00100","00100","00100","00100","00000","00100"],
  "·": ["00000","00000","00000","01100","01100","00000","00000"],
  "'": ["00100","00100","00000","00000","00000","00000","00000"],
  "%": ["10001","00010","00100","01000","10000","00001","10001"],
  "/": ["00001","00010","00010","00100","01000","01000","10000"],
  "&": ["01100","10010","10100","01000","10101","10010","01101"],
  "(": ["00010","00100","01000","01000","01000","00100","00010"],
  ")": ["01000","00100","00010","00010","00010","00100","01000"],
  "+": ["00000","00100","00100","11111","00100","00100","00000"],
};
function drawText(str: string, x: number, y: number, scale: number, c: number[], alpha = 1, bold = 0) {
  let cx = x;
  for (const ch of str.toUpperCase()) {
    const g = FONT[ch] || FONT["?"] || FONT["·"];
    if (g) {
      for (let r = 0; r < 7; r++)
        for (let col = 0; col < 5; col++)
          if (g[r][col] === "1") rectangle(cx + col * scale, y + r * scale, cx + (col + 1) * scale - 1, y + (r + 1) * scale - 1, c, alpha);
      if (bold) for (let r = 0; r < 7; r++)
        for (let col = 0; col < 5; col++)
          if (g[r][col] === "1") rectangle(cx + col * scale + bold, y + r * scale, cx + (col + 1) * scale - 1 + bold, y + (r + 1) * scale - 1, c, alpha);
    }
    cx += (5 + 1) * scale + (bold ? bold : 0);
  }
  return cx - x;
}
function textWidth(str: string, scale: number, bold = 0) { return str.length * 6 * scale - scale + (bold ? bold : 0); }
function centerText(str: string, cx: number, y: number, scale: number, c: number[], alpha = 1, bold = 0) {
  drawText(str, Math.round(cx - textWidth(str, scale, bold) / 2), y, scale, c, alpha, bold);
}

// ---------- world geography ----------
// land fillPolygons: rough [lon, lat] outstrokes (stylised but recognizable)
const LAND: number[][][] = [
  // North America
  [[-168,66],[-156,71],[-140,70],[-125,70],[-110,68],[-95,72],[-80,73],[-62,60],[-56,52],[-66,45],[-70,42],[-76,36],[-81,26],[-90,29],[-97,26],[-104,22],[-110,24],[-114,30],[-124,36],[-130,52],[-140,58],[-152,58],[-165,55],[-168,66]],
  // Greenland
  [[-45,83],[-30,82],[-20,75],[-22,70],[-35,66],[-50,60],[-55,66],[-52,72],[-58,76],[-55,80],[-45,83]],
  // South America
  [[-80,9],[-72,11],[-60,9],[-52,5],[-42,-3],[-35,-7],[-38,-13],[-48,-25],[-57,-35],[-65,-41],[-71,-48],[-75,-52],[-72,-46],[-73,-38],[-71,-30],[-70,-18],[-76,-6],[-80,0],[-80,9]],
  // Europe
  [[-9,44],[-9,38],[-6,36],[0,39],[3,42],[8,44],[13,38],[16,41],[19,42],[23,36],[27,41],[30,45],[40,47],[40,55],[30,55],[28,59],[24,60],[21,56],[13,55],[8,57],[4,53],[-2,50],[-5,48],[-9,44]],
  // Africa
  [[-17,15],[-16,22],[-10,30],[0,36],[10,37],[20,33],[30,31],[34,28],[38,18],[43,11],[51,12],[48,5],[41,-2],[40,-12],[35,-20],[32,-29],[26,-34],[19,-34],[14,-22],[12,-14],[9,-1],[9,4],[3,6],[-5,5],[-10,6],[-13,9],[-17,15]],
  // Asia (with India/SE Asia)
  [[40,47],[52,47],[60,45],[70,42],[80,42],[90,46],[100,48],[110,48],[120,50],[130,48],[140,54],[150,60],[160,62],[170,66],[180,68],[178,70],[160,70],[140,72],[120,74],[100,76],[80,74],[70,72],[60,70],[52,68],[44,66],[40,55],[40,47]],
  [[62,25],[68,24],[72,20],[73,15],[77,8],[80,10],[80,16],[87,21],[90,22],[88,25],[80,25],[70,25],[62,25]],
  [[95,15],[100,14],[102,8],[100,3],[104,2],[106,10],[109,13],[105,16],[98,17],[95,15]],
  // Australia
  [[114,-22],[114,-30],[116,-34],[122,-34],[129,-32],[135,-35],[140,-38],[147,-38],[150,-36],[153,-28],[150,-22],[146,-18],[142,-11],[136,-12],[130,-12],[126,-14],[122,-17],[114,-22]],
  // Japan
  [[130,32],[135,34],[140,36],[142,40],[141,44],[138,42],[134,37],[130,34],[130,32]],
  // Britain
  [[-5,50],[-2,51],[1,52],[0,55],[-2,58],[-5,58],[-6,54],[-5,50]],
  // Indonesia / New Guinea
  [[95,5],[105,5],[118,7],[128,7],[135,7],[135,3],[128,3],[118,3],[105,3],[95,5]],
  // New Zealand
  [[173,-35],[176,-37],[178,-38],[176,-40],[172,-42],[170,-45],[168,-45],[171,-41],[173,-35]],
];
// cities: [name, lon, lat]
const CITIES: [string, number, number][] = [
  ["MADRID", -3.7, 40.4], ["KYIV", 30.5, 50.4], ["TAIPEI", 121.5, 25.0],
  ["HORMUZ", 56.3, 26.6], ["WASHINGTON", -77, 38.9], ["BRASILIA", -47.9, -15.8],
  ["DOHA", 51.5, 25.3], ["SYDNEY", 151.2, -33.9], ["TOKYO", 139.7, 35.7],
  ["LAGOS", 3.4, 6.5],
];
function ortho(lon: number, lat: number, rot: number): [number, number, number] | null {
  const la = (lat * Math.PI) / 180, lo = ((lon - rot) * Math.PI) / 180;
  const x = Math.cos(la) * Math.sin(lo), y = Math.sin(la), z = Math.cos(la) * Math.cos(lo);
  return [x, y, z];
}

// ---------- background ----------
const SKY_TOP = color("#070b1e"), SKY_MID = color("#101838"), SKY_LOW = color("#1a2348"), GLOW = color("#5a3d1e");
for (let y = 0; y < H; y++) {
  const t = y / H;
  let c: number[];
  if (t < 0.62) c = blend(SKY_TOP, SKY_MID, t / 0.62);
  else if (t < 0.82) c = blend(SKY_MID, SKY_LOW, (t - 0.62) / 0.2);
  else c = blend(SKY_LOW, color("#241f38"), (t - 0.82) / 0.18);
  // warm newsroom glow rising from bottom edge
  const g = Math.max(0, (t - 0.75) / 0.25) * 0.35;
  c = blend(c, GLOW, g);
  for (let x = 0; x < W; x++) {
    const i = (y * W + x) * 3;
    img[i] = c[0]; img[i + 1] = c[1]; img[i + 2] = c[2];
  }
}
// vignette
for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
  const d = Math.hypot(x - W / 2, y - H / 2) / (W / 2);
  const v = 1 - Math.max(0, d - 0.55) * 0.9;
  if (v < 1) { const i = (y * W + x) * 3; img[i] *= v; img[i + 1] *= v; img[i + 2] *= v; }
}
// stars
for (let s = 0; s < 260; s++) {
  const x = Math.floor(rnd() * W), y = Math.floor(rnd() * H * 0.52);
  const b = 0.25 + rnd() * 0.55;
  paint(x, y, [235, 238, 255], b * (y > 340 * SS ? 0.4 : 1));
  if (rnd() < 0.12) paint(x + 1, y, [220, 228, 255], b * 0.6);
}

// ---------- hero globe ----------
const GCX = W / 2, GCY = 352 * SS, GR = 212 * SS;
const ROT = 18; // centre on Europe/Africa/Asia edge
const L = [-0.52, -0.42, 0.74]; const Lm = Math.hypot(...L);
const LD = L.map((v) => v / Lm);
const OC_DEEP = color("#06132d"), OC_LIT = color("#163858");
const LAND_DARK = color("#182a2d"), LAND_LIT = color("#466044"), LAND_WARM = color("#7b6338");
const ATM = color("#7fb4ff");
// atmosphere halo
for (let y = Math.floor(GCY - GR - 26); y <= Math.ceil(GCY + GR + 26); y++)
  for (let x = Math.floor(GCX - GR - 26); x <= Math.ceil(GCX + GR + 26); x++) {
    const d = Math.hypot(x - GCX, y - GCY);
    if (d > GR && d < GR + 26) {
      const t = 1 - (d - GR) / 26;
      paint(x, y, ATM, 0.32 * t * t);
    }
  }
// land lookup cache per pixel is expensive; instead: draw globe shading, then land via per-pixel membership using sampling of fillPolygons
function inLand(lon: number, lat: number): boolean {
  // point-in-fillPolygon on lon/lat (works near equator/mid lats)
  for (const poly of LAND) {
    let inside = false;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      const [xi, yi] = poly[i], [xj, yj] = poly[j];
      if (yi > lat !== yj > lat && lon < ((xj - xi) * (lat - yi)) / (yj - yi) + xi) inside = !inside;
    }
    if (inside) return true;
  }
  return false;
}
for (let y = Math.floor(GCY - GR); y <= Math.ceil(GCY + GR); y++)
  for (let x = Math.floor(GCX - GR); x <= Math.ceil(GCX + GR); x++) {
    const dx = (x - GCX) / GR, dy = (y - GCY) / GR;
    const d2 = dx * dx + dy * dy;
    if (d2 > 1) continue;
    const nz = Math.sqrt(1 - d2);
    // normal -> rotate so globe tilt: lat = asin(ny), lon from nx,nz
    const lat = (Math.asin(-dy) * 180) / Math.PI;
    const lon = (Math.atan2(dx, nz) * 180) / Math.PI + ROT;
    let diff = nz * LD[2] + dx * LD[0] + (-dy) * LD[1];
    diff = Math.max(0, diff);
    const spec = Math.pow(diff, 24) * 0.5;
    const night = Math.max(0, 0.15 - diff) * 2;
    const depth = 1 - nz;
    let c = blend(OC_DEEP, OC_LIT, diff * 0.85 + 0.1);
    if (inLand(lon, lat)) {
      const warm = lat > 55 || lat < -40 ? 0 : 0.25;
      c = blend(LAND_DARK, LAND_LIT, diff);
      c = blend(c, LAND_WARM, warm * diff * 0.5);
    }
    // city lights on night side
  c = blend(c, [255, 200, 120], night * 0.35);
    // terminator softness + spec
    c = blend(c, [255, 244, 214], spec);
    const rim = Math.pow(1 - nz, 3) * 0.4;
    c = blend(c, ATM, rim);
    paint(x, y, c, 1);
  }
// graticule
for (let lat = -60; lat <= 60; lat += 30)
  for (let s = 0; s < 720; s++) {
    const lo = s / 2 - 180;
    const p = ortho(lo, lat, ROT);
    if (p && p[2] > 0.02) paint(Math.round(GCX + p[0] * GR), Math.round(GCY - p[1] * GR), [140, 170, 220], 0.10);
  }
for (let lon = -180; lon < 180; lon += 30)
  for (let s = -90; s <= 90; s += 0.5) {
    const p = ortho(lon, s, ROT);
    if (p && p[2] > 0.02) paint(Math.round(GCX + p[0] * GR), Math.round(GCY - p[1] * GR), [140, 170, 220], 0.10);
  }

// news arcs across the globe (the day's wires)
const ARCS: [number, number][][] = [
  [CITIES[0], CITIES[4]],  // Madrid - Washington (election / alliance)
  [CITIES[0], CITIES[7]],  // Madrid - Sydney
  [CITIES[1], CITIES[2]],  // Kyiv - Taipei
  [CITIES[3], CITIES[6]],  // Hormuz - Doha
  [CITIES[3], CITIES[8]],  // Hormuz - Tokyo
  [CITIES[4], CITIES[9]],  // Washington - Lagos
  [CITIES[1], CITIES[0]],  // Kyiv - Madrid
];
function slerp(a: number[], b: number[], t: number): number[] {
  let dot = a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  dot = Math.min(1, Math.max(-1, dot));
  const th = Math.acos(dot);
  if (th < 1e-4) return a;
  const s1 = Math.sin((1 - t) * th) / Math.sin(th), s2 = Math.sin(t * th) / Math.sin(th);
  return [a[0] * s1 + b[0] * s2, a[1] * s1 + b[1] * s2, a[2] * s1 + b[2] * s2];
}
function vecOf(c: [string, number, number]): number[] {
  const p = ortho(c[1], c[2], ROT)!;
  return p;
}
for (let ai = 0; ai < ARCS.length; ai++) {
  const a = vecOf(ARCS[ai][0]), b = vecOf(ARCS[ai][1]);
  const lift = 1.045 + 0.03 * Math.sin(ai * 2.1);
  let prev: number[] | null = null;
  for (let s = 0; s <= 64; s++) {
    const t = s / 64;
    const v = slerp(a, b, t);
    const m = Math.hypot(...v);
    const k = (lift + 0.06 * Math.sin(t * Math.PI)) / m;
    const x = GCX + v[0] * k * GR, y = GCY - v[1] * k * GR, z = v[2] * k / Math.hypot(...v);
    if (prev && z > 0) {
      const yA = GCY - v[1] * k * GR;
      if (yA < 150 * SS) { prev = [x, y]; continue; } // keep arcs out of the masthead
      const glow = 0.55 + 0.45 * Math.sin(t * Math.PI);
      stroke(prev[0], prev[1], x, y, color("#ffb347"), 3.4 * SS * 0.9, 0.28 * glow);
      stroke(prev[0], prev[1], x, y, color("#ffe9b0"), 1.2 * SS, 0.85 * glow);
    }
    prev = [x, y];
  }
}
// city markers
const AMBER = color("#ffb347"), PAPER = color("#f3ead8"), INK = color("#0a0e20");
for (const c of CITIES) {
  const p = ortho(c[1], c[2], ROT)!;
  if (p[2] < 0.03) continue;
  const x = GCX + p[0] * GR, y = GCY - p[1] * GR;
  circle(x, y, 3.4 * SS, [255, 220, 150], 0.95);
  circle(x, y, 6.5 * SS, AMBER, 0.30);
  circle(x, y, 11 * SS, AMBER, 0.12);
}

// ---------- masthead ----------
const MY = 26 * SS;
rectangle(0, 0, W, 4, AMBER, 0.9);
centerText("THE NIGHT DESK", W / 2, MY, 9, PAPER, 1, 3);
stroke(64 * SS, MY + 74 * SS, W - 64 * SS, MY + 74 * SS, AMBER, 2, 0.85);
stroke(64 * SS, MY + 79 * SS, W - 64 * SS, MY + 79 * SS, color("#9d7a3d"), 1, 0.75);
centerText("THE WORLD AFTER DARK · SUNDAY 29 NOVEMBER 2026", W / 2, MY + 88 * SS, 3, color("#d9c98f"), 1);
centerText("ELECTIONS IN SPAIN · TANKER STRUCK AT HORMUZ · TAIWAN COUNTS A NUCLEAR VOTE", W / 2, MY + 112 * SS, 2, color("#8fa3d6"), 0.95);

// ---------- stat band under globe ----------
const SB = 588 * SS;
const stats = "10 STORIES · 8 REGIONS · ONE SUNDAY";
centerText(stats, W / 2, SB, 3, color("#c9b57a"), 1, 1);
stroke(200 * SS, SB + 30 * SS, W - 200 * SS, SB + 30 * SS, color("#3a4570"), 1.5, 0.8);

// ---------- story vignettes (the desk) ----------
type Story = { h: string[]; draw: (x: number, y: number, s: number) => void };
const stories: Story[] = [
  { h: ["SPAIN VOTES IN A", "SNAP ELECTION"], draw: (x, y, s) => { // ballot box
    stroke(x + 10 * s, y + 40 * s, x + 54 * s, y + 40 * s, AMBER, 2 * s / 2);
    rectangle(x + 14 * s, y + 40 * s, x + 50 * s, y + 56 * s, color("#22315e"), 1);
    rectangle(x + 28 * s, y + 24 * s, x + 36 * s, y + 40 * s, PAPER, 0.9);
    drawText("X", x + 29 * s, y + 27 * s, s, INK, 1);
    stroke(x + 10 * s, y + 56 * s, x + 54 * s, y + 56 * s, AMBER, 2, 0.8);
  } },
  { h: ["IRAN CLAIMS MINE", "HIT A TANKER"], draw: (x, y, s) => { // strait + blast
    circle(x + 32 * s, y + 34 * s, 12 * s, color("#7a2c18"), 0.85);
    circle(x + 32 * s, y + 34 * s, 7 * s, color("#ffb347"), 0.95);
    stroke(x + 12 * s, y + 52 * s, x + 52 * s, y + 52 * s, color("#3c6ea5"), 3, 0.9);
    fillPolygon([[x + 22 * s, y + 50 * s], [x + 44 * s, y + 50 * s], [x + 40 * s, y + 46 * s], [x + 26 * s, y + 46 * s]], color("#101a33"), 1);
    for (let i = 0; i < 7; i++) paint(x + 32 * s + (i - 3) * 3 * s, y + 20 * s - i * 3 * s, [255, 200, 120], 0.8 - i * 0.1);
  } },
  { h: ["TAIWAN COUNTS ITS", "NUCLEAR BALLOTS"], draw: (x, y, s) => {
    rectangle(x + 16 * s, y + 30 * s, x + 62 * s, y + 56 * s, color("#22315e"), 1);
    drawText("NUCLEAR", x + 18 * s, y + 34 * s, 2, AMBER, 1);
    stroke(x + 16 * s, y + 30 * s, x + 16 * s, y + 56 * s, AMBER, 2, 0.9);
    stroke(x + 62 * s, y + 30 * s, x + 62 * s, y + 56 * s, AMBER, 2, 0.9);
    for (let i = 0; i < 5; i++) rectangle(x + 20 * s + i * 6 * s, y + 53 * s - i * 2 * s, x + 23 * s + i * 6 * s, y + 55 * s - i * 2 * s, PAPER, 0.9);
  } },
  { h: ["KYIV HIT BY AN", "OVERNIGHT BARRAGE"], draw: (x, y, s) => { // skystroke + flares
    const base = y + 56 * s;
    rectangle(x + 7 * s, y + 10 * s, x + 58 * s, base, color("#0b122b"), 1);
    rectangle(x + 10 * s, base - 22 * s, x + 18 * s, base, color("#111d3b"), 1);
    rectangle(x + 20 * s, base - 34 * s, x + 30 * s, base, color("#152344"), 1);
    rectangle(x + 32 * s, base - 26 * s, x + 44 * s, base, color("#111d3b"), 1);
    rectangle(x + 46 * s, base - 16 * s, x + 54 * s, base, color("#152344"), 1);
    for (const [wx, wy] of [[12, -17], [15, -10], [23, -28], [27, -19], [35, -20], [40, -12], [49, -10]])
      rectangle(x + wx * s, base + wy * s, x + (wx + 2) * s, base + (wy + 3) * s, [244, 190, 91], 0.9);
    stroke(x + 5 * s, base, x + 58 * s, base, color("#3d527b"), 1.5, 0.9);
    circle(x + 40 * s, y + 14 * s, 4 * s, [218, 42, 48], 1);
    circle(x + 40 * s, y + 14 * s, 8 * s, [218, 42, 48], 0.18);
    stroke(x + 40 * s, y + 19 * s, x + 36 * s, base - 30 * s, [244, 62, 54], 1, 0.7);
  } },
  { h: ["TANKER BURNS IN", "THE RED SEA"], draw: (x, y, s) => {
    stroke(x + 8 * s, y + 52 * s, x + 56 * s, y + 52 * s, color("#3c6ea5"), 3, 0.9);
    fillPolygon([[x + 14 * s, y + 50 * s], [x + 50 * s, y + 50 * s], [x + 46 * s, y + 42 * s], [x + 18 * s, y + 42 * s]], color("#101a33"), 1);
    fillPolygon([[x + 30 * s, y + 34 * s], [x + 44 * s, y + 30 * s], [x + 46 * s, y + 42 * s], [x + 32 * s, y + 42 * s]], color("#1a2748"), 1);
    circle(x + 34 * s, y + 26 * s, 8 * s, color("#ff8c42"), 0.9);
    circle(x + 34 * s, y + 24 * s, 4 * s, [255, 230, 160], 0.95);
  } },
  { h: ["NATO MOVES TANKS", "TO THE EAST"], draw: (x, y, s) => {
    rectangle(x + 12 * s, y + 34 * s, x + 46 * s, y + 48 * s, color("#2a3a2e"), 1);
    fillPolygon([[x + 46 * s, y + 34 * s], [x + 54 * s, y + 40 * s], [x + 46 * s, y + 40 * s]], color("#2a3a2e"), 1);
    rectangle(x + 24 * s, y + 26 * s, x + 36 * s, y + 34 * s, color("#31462f"), 1);
    stroke(x + 38 * s, y + 28 * s, x + 56 * s, y + 24 * s, AMBER, 2, 0.9);
    circle(x + 18 * s, y + 50 * s, 5 * s, color("#101a33"), 1);
    circle(x + 40 * s, y + 50 * s, 5 * s, color("#101a33"), 1);
  } },
  { h: ["ANTONELLI WINS", "THE QATAR GP"], draw: (x, y, s) => { // car
    fillPolygon([[x + 12 * s, y + 44 * s], [x + 52 * s, y + 44 * s], [x + 48 * s, y + 34 * s], [x + 26 * s, y + 34 * s], [x + 16 * s, y + 38 * s]], color("#b03434"), 1);
    circle(x + 22 * s, y + 46 * s, 6 * s, color("#0a0e20"), 1);
    circle(x + 42 * s, y + 46 * s, 6 * s, color("#0a0e20"), 1);
    stroke(x + 8 * s, y + 54 * s, x + 56 * s, y + 54 * s, color("#3a4570"), 2, 0.8);
    stroke(x + 48 * s, y + 36 * s, x + 56 * s, y + 30 * s, AMBER, 2, 0.9);
  } },
  { h: ["DAVIS CUP FINAL", "PLAYED TONIGHT"], draw: (x, y, s) => { // trophy
    fillPolygon([[x + 24 * s, y + 16 * s], [x + 40 * s, y + 16 * s], [x + 36 * s, y + 34 * s], [x + 28 * s, y + 34 * s]], AMBER, 0.95);
    rectangle(x + 28 * s, y + 34 * s, x + 36 * s, y + 42 * s, AMBER, 0.7);
    rectangle(x + 22 * s, y + 42 * s, x + 42 * s, y + 46 * s, AMBER, 0.9);
    circle(x + 18 * s, y + 24 * s, 6 * s, color("#22315e"), 0.9);
    circle(x + 46 * s, y + 24 * s, 6 * s, color("#22315e"), 0.9);
  } },
  { h: ["SPACE CREW RETURNS", "FROM THE STATION"], draw: (x, y, s) => { // capsule descent
    fillPolygon([[x + 26 * s, y + 22 * s], [x + 38 * s, y + 22 * s], [x + 44 * s, y + 44 * s], [x + 20 * s, y + 44 * s]], color("#7fb4ff"), 0.8);
    circle(x + 32 * s, y + 26 * s, 6 * s, color("#e8e2d0"), 1);
    stroke(x + 14 * s, y + 54 * s, x + 50 * s, y + 54 * s, color("#3c6ea5"), 2, 0.7);
    for (let i = 0; i < 4; i++) paint(x + 20 * s + i * 8 * s, y + 48 * s, [255, 200, 120], 0.7);
  } },
  { h: ["OIL PRICES JUMP ON", "STRAIT FEARS"], draw: (x, y, s) => { // chart
    stroke(x + 10 * s, y + 54 * s, x + 54 * s, y + 54 * s, color("#3a4570"), 2, 0.8);
    const pts = [[12, 46], [20, 42], [28, 44], [36, 30], [44, 24], [52, 16]];
    for (let i = 0; i + 1 < pts.length; i++)
      stroke(x + pts[i][0] * s, y + pts[i][1] * s, x + pts[i + 1][0] * s, y + pts[i + 1][1] * s, [255, 120, 90], 2.4, 1);
    for (let i = 0; i < 5; i++) rectangle(x + (16 + i * 8) * s, y + (50 - i * 6) * s, x + (19 + i * 8) * s, y + 54 * s, color("#22315e"), 1);
  } },
];
// desk panels: 2 rows x 5
const PW = 178 * SS, PH = 128 * SS, GAPX = 20 * SS, GAPY = 22 * SS;
const P0X = (W - 5 * PW - 4 * GAPX) / 2, P0Y = 622 * SS;
const PANEL = color("#131a36"), PANEL_HI = color("#1b2350");
for (let i = 0; i < 10; i++) {
  const col = i % 5, row = (i / 5) | 0;
  const x = P0X + col * (PW + GAPX), y = P0Y + row * (PH + GAPY);
  rectangle(x, y, x + PW, y + PH, PANEL, 0.96);
  rectangle(x, y, x + PW, y + 4, AMBER, 0.65);
  rectangle(x, y, x + 4, y + PH, PANEL_HI, 0.9);
  stories[i].draw(x + 58 * SS, y + 14 * SS, SS);
  drawText(stories[i].h[0], x + 12 * SS, y + 76 * SS, 2, PAPER, 0.95);
  drawText(stories[i].h[1], x + 12 * SS, y + 76 * SS + 16 * SS, 2, color("#cbd6f2"), 0.9);
  drawText(String(i + 1).padStart(2, "0"), x + PW - 22 * SS, y + PH - 18 * SS, 2, color("#6c7aa8"), 0.85);
}

// ---------- bottom map strip ----------
const MAPY = 908 * SS, MAPH = 64 * SS, MAPX0 = 60 * SS, MAPW = W - 120 * SS;
rectangle(0, MAPY - 10 * SS, W, MAPY - 6 * SS, AMBER, 0.5);
function eq(lon: number, lat: number): [number, number] {
  return [MAPX0 + ((lon + 180) / 360) * MAPW, MAPY + ((90 - lat) / 180) * MAPH * 2 - MAPH * 0.5];
}
for (const poly of LAND) {
  const pts = poly.map(([lo, la]) => { const p = eq(lo, la); return [p[0], Math.max(MAPY, Math.min(MAPY + MAPH, p[1]))]; });
  fillPolygon(pts, color("#3b4d82"), 0.95);
}
// graticule dots for the map
for (let lon = -150; lon <= 180; lon += 30) stroke(eq(lon, -60)[0], MAPY, eq(lon, -60)[0], MAPY + MAPH, color("#22305c"), 1, 0.35);
for (const c of CITIES) {
  const p = eq(c[1], c[2]);
  if (p[1] < MAPY || p[1] > MAPY + MAPH) continue;
  circle(p[0], p[1], 4 * SS, AMBER, 0.9);
  circle(p[0], p[1], 8 * SS, AMBER, 0.25);
}
const datestrokeY = MAPY + MAPH + 8 * SS;
const datestroke = "MADRID  KYIV  TAIPEI  HORMUZ  WASHINGTON  BRASILIA  DOHA  SYDNEY  TOKYO  LAGOS";
drawText(datestroke, MAPX0, datestrokeY, 1, color("#7486bd"), 0.9);
const mapLabel = "THE WORLD 29 NOV 2026";
drawText(mapLabel, W - MAPX0 - textWidth(mapLabel, 2, 1), datestrokeY, 2, color("#d9c98f"), 0.95, 1);

// ---------- footer ----------
const FY = MAPY + MAPH + 34 * SS;
stroke(64 * SS, FY, W - 64 * SS, FY, color("#3a4570"), 1.5, 0.7);
centerText("FILED 23:58 UTC · ONE DAY · TEN DESKS · EIGHT REGIONS", W / 2, FY + 10 * SS, 2, color("#6c7aa8"), 0.9);

// ---------- downsample SS -> 1024 and encode PNG ----------
const OUT = 1024;
const out = new Uint8Array(OUT * OUT * 3);
for (let y = 0; y < OUT; y++)
  for (let x = 0; x < OUT; x++) {
    let r = 0, g = 0, b = 0;
    for (let dy = 0; dy < SS; dy++) for (let dx = 0; dx < SS; dx++) {
      const i = ((y * SS + dy) * W + x * SS + dx) * 3;
      r += img[i]; g += img[i + 1]; b += img[i + 2];
    }
    const n = SS * SS, o = (y * OUT + x) * 3;
    out[o] = Math.max(0, Math.min(255, Math.round(r / n)));
    out[o + 1] = Math.max(0, Math.min(255, Math.round(g / n)));
    out[o + 2] = Math.max(0, Math.min(255, Math.round(b / n)));
  }
// PNG
function crc32(buf: Uint8Array): number {
  let c = ~0;
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i];
    for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (0xedb88320 & -(c & 1));
  }
  return ~c >>> 0;
}
function chunk(type: string, data: Uint8Array): Buffer {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
  const t = Buffer.from(type, "ascii");
  const crcBuf = Buffer.concat([t, Buffer.from(data)]);
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(new Uint8Array(crcBuf)));
  return Buffer.concat([len, crcBuf, crc]);
}
const ihdr = Buffer.alloc(13);
ihdr.writeUInt32BE(OUT, 0); ihdr.writeUInt32BE(OUT, 4);
ihdr[8] = 8; ihdr[9] = 2; ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;
const raw = Buffer.alloc(OUT * (OUT * 3 + 1));
for (let y = 0; y < OUT; y++) {
  raw[y * (OUT * 3 + 1)] = 0;
  Buffer.from(out.buffer, y * OUT * 3, OUT * 3).copy(raw, y * (OUT * 3 + 1) + 1);
}
const png = Buffer.concat([
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
  chunk("IHDR", new Uint8Array(ihdr)),
  chunk("IDAT", new Uint8Array(zlib.deflateSync(raw, { level: 9 }))),
  chunk("IEND", new Uint8Array(0)),
]);
const outDir = process.env.MAKEFUN_OUTPUT_DIR || "/outpaint";
fs.mkdirSync(outDir, { recursive: true });
fs.writeFileSync(path.join(outDir, "entry.png"), png);
console.log("wrote", path.join(outDir, "entry.png"), png.length, "bytes");
