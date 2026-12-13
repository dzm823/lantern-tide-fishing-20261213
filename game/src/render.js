// Lantern Tide renderer: a painted lake scene drawn entirely with canvas
// paths — sky by time of day, layered hills, animated water, the pier and
// angler, and every fish species from its field-guide colours.

import { SPOTS } from "./data.js";

export const W = 1280;
export const H = 720;
export const SCENE_W = 868;
export const WATER_Y = 336;
export const DECK_Y = 452;

export function rr(ctx, x, y, w, h, r) {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.arcTo(x + w, y, x + w, y + h, rad);
  ctx.arcTo(x + w, y + h, x, y + h, rad);
  ctx.arcTo(x, y + h, x, y, rad);
  ctx.arcTo(x, y, x + w, y, rad);
  ctx.closePath();
}

export function label(ctx, text, x, y, size = 16, color = "#eef3ea", align = "left", weight = 600, font = "Georgia, serif") {
  ctx.fillStyle = color;
  ctx.font = `${weight} ${size}px ${font}`;
  ctx.textAlign = align;
  ctx.textBaseline = "middle";
  ctx.fillText(text, x, y);
}

function mix(a, b, t) {
  const pa = [1, 3, 5].map((i) => parseInt(a.slice(i, i + 2), 16));
  const pb = [1, 3, 5].map((i) => parseInt(b.slice(i, i + 2), 16));
  const c = pa.map((v, i) => Math.round(v + (pb[i] - v) * t));
  return `rgb(${c[0]},${c[1]},${c[2]})`;
}

// Sky palettes keyed by hour: dawn, morning, noon, afternoon, dusk.
const SKIES = [
  { h: 6, top: "#7d8fc4", mid: "#e8a37c", low: "#f7d9a8", sun: "#ffb36b", hill: "#4d6472", water: "#2b6a7d", deep: "#123c4d" },
  { h: 9, top: "#6fb6d9", mid: "#a8d8e2", low: "#eef0d2", sun: "#fff2c4", hill: "#5d8468", water: "#2e8a96", deep: "#155263" },
  { h: 13, top: "#4f9fd0", mid: "#93cfe4", low: "#e6f2dc", sun: "#fff8d8", hill: "#527a5e", water: "#2b8aa0", deep: "#124f66" },
  { h: 16.5, top: "#6d9ec9", mid: "#c9c9a8", low: "#f4d9a0", sun: "#ffe3a1", hill: "#556b58", water: "#2d7d8c", deep: "#14424f" },
  { h: 19, top: "#3d3f6e", mid: "#b45f6d", low: "#f2a65e", sun: "#ff9a52", hill: "#33404e", water: "#27586e", deep: "#0d2c3e" },
];

export function skyAt(minutes) {
  const h = minutes / 60;
  let a = SKIES[0], b = SKIES[SKIES.length - 1];
  for (let i = 0; i < SKIES.length - 1; i++) {
    if (h >= SKIES[i].h && h <= SKIES[i + 1].h) { a = SKIES[i]; b = SKIES[i + 1]; break; }
  }
  const t = Math.max(0, Math.min(1, (h - a.h) / Math.max(0.01, b.h - a.h)));
  const out = {};
  for (const k of ["top", "mid", "low", "sun", "hill", "water", "deep"]) out[k] = mix(a[k], b[k], t);
  out.sunX = 120 + (h - 6) / 13 * (SCENE_W - 240);
  out.sunY = WATER_Y - 46 - Math.sin(Math.max(0, Math.min(1, (h - 6) / 13)) * Math.PI) * 190;
  out.dusk = Math.max(0, Math.min(1, (h - 17.2) / 1.8));
  return out;
}

export function drawSky(ctx, g, t) {
  const sky = skyAt(g.minutes);
  const grad = ctx.createLinearGradient(0, 0, 0, WATER_Y + 30);
  grad.addColorStop(0, sky.top);
  grad.addColorStop(0.55, sky.mid);
  grad.addColorStop(1, sky.low);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, SCENE_W, WATER_Y + 2);

  // sun with a soft halo
  const halo = ctx.createRadialGradient(sky.sunX, sky.sunY, 4, sky.sunX, sky.sunY, 130);
  halo.addColorStop(0, "rgba(255,240,200,0.85)");
  halo.addColorStop(0.25, "rgba(255,220,160,0.35)");
  halo.addColorStop(1, "rgba(255,220,160,0)");
  ctx.fillStyle = halo;
  ctx.fillRect(sky.sunX - 140, sky.sunY - 140, 280, 280);
  ctx.fillStyle = sky.sun;
  ctx.beginPath();
  ctx.arc(sky.sunX, sky.sunY, 27, 0, Math.PI * 2);
  ctx.fill();

  // drifting clouds
  ctx.fillStyle = "rgba(255,252,244,0.75)";
  for (let i = 0; i < 5; i++) {
    const cx = ((i * 230 + t * (4 + i)) % (SCENE_W + 240)) - 120;
    const cy = 52 + (i % 3) * 44;
    const s = 0.7 + (i % 3) * 0.28;
    ctx.beginPath();
    ctx.ellipse(cx, cy, 58 * s, 17 * s, 0, 0, Math.PI * 2);
    ctx.ellipse(cx + 36 * s, cy + 5 * s, 42 * s, 13 * s, 0, 0, Math.PI * 2);
    ctx.ellipse(cx - 38 * s, cy + 6 * s, 38 * s, 12 * s, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // far hills and a tree line
  ctx.fillStyle = mix(sky.hill.startsWith("#") ? sky.hill : "#5d8468", "#ffffff", 0.18);
  ctx.beginPath();
  ctx.moveTo(0, WATER_Y);
  for (let x = 0; x <= SCENE_W; x += 24) {
    ctx.lineTo(x, WATER_Y - 64 - Math.sin(x * 0.006 + 1.4) * 34 - Math.sin(x * 0.017) * 12);
  }
  ctx.lineTo(SCENE_W, WATER_Y);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = sky.hill;
  ctx.beginPath();
  ctx.moveTo(0, WATER_Y);
  for (let x = 0; x <= SCENE_W; x += 20) {
    ctx.lineTo(x, WATER_Y - 26 - Math.sin(x * 0.011 + 4.2) * 20 - Math.sin(x * 0.031) * 6);
  }
  ctx.lineTo(SCENE_W, WATER_Y);
  ctx.closePath();
  ctx.fill();
  // pine silhouettes on the near shore
  ctx.fillStyle = "rgba(24,44,38,0.85)";
  for (let i = 0; i < 26; i++) {
    const x = 18 + i * 34 + ((i * 37) % 13);
    const base = WATER_Y - 22 - Math.sin(x * 0.011 + 4.2) * 20;
    const hgt = 26 + ((i * 53) % 22);
    ctx.beginPath();
    ctx.moveTo(x, base - hgt);
    ctx.lineTo(x + 8, base);
    ctx.lineTo(x - 8, base);
    ctx.closePath();
    ctx.fill();
  }
  return sky;
}

export function drawWater(ctx, g, sky, t) {
  const grad = ctx.createLinearGradient(0, WATER_Y, 0, H);
  grad.addColorStop(0, sky.water);
  grad.addColorStop(0.35, mix("#2e7d8c", "#0d2c3e", 0.35));
  grad.addColorStop(1, sky.deep);
  ctx.fillStyle = grad;
  ctx.fillRect(0, WATER_Y, SCENE_W, H - WATER_Y);

  // sun glitter path
  ctx.save();
  ctx.globalCompositeOperation = "lighter";
  for (let i = 0; i < 46; i++) {
    const y = WATER_Y + 8 + i * 8.2;
    const spread = 14 + i * 3.4;
    const wob = Math.sin(t * 1.7 + i * 1.93) * spread * 0.55;
    const w = 16 + ((i * 29) % 40) * (0.5 + i / 60);
    ctx.fillStyle = `rgba(255,226,160,${0.20 - i * 0.0035})`;
    rr(ctx, sky.sunX + wob - w / 2, y, w, 3, 2);
    ctx.fill();
  }
  ctx.restore();

  // moving wavelets
  ctx.strokeStyle = "rgba(235,250,246,0.28)";
  ctx.lineWidth = 1.6;
  for (let row = 0; row < 9; row++) {
    const y = WATER_Y + 26 + row * 40;
    ctx.beginPath();
    for (let x = 0; x <= SCENE_W; x += 16) {
      const yy = y + Math.sin(x * 0.02 + t * (1.1 + row * 0.12) + row * 2.1) * 2.6;
      if (x === 0) ctx.moveTo(x, yy); else ctx.lineTo(x, yy);
    }
    ctx.globalAlpha = 0.5 - row * 0.04;
    ctx.stroke();
  }
  ctx.globalAlpha = 1;

  // underwater silhouettes: fish shadows cruising the depths
  ctx.fillStyle = "rgba(8,34,44,0.35)";
  for (let i = 0; i < 6; i++) {
    const speed = 12 + i * 5;
    const x = ((i * 173 + t * speed) % (SCENE_W + 160)) - 80;
    const y = WATER_Y + 90 + (i % 4) * 62 + Math.sin(t + i * 2) * 8;
    const len = 34 + (i % 3) * 20;
    ctx.beginPath();
    ctx.ellipse(x, y, len / 2, len / 7, 0, 0, Math.PI * 2);
    ctx.moveTo(x - len / 2, y);
    ctx.lineTo(x - len / 2 - 12, y - 8);
    ctx.lineTo(x - len / 2 - 12, y + 8);
    ctx.closePath();
    ctx.fill();
  }
}

export function drawShore(ctx, g, sky, t) {
  const spot = SPOTS[g.spot];
  if (g.spot === 1) {
    // reed beds framing the cove
    for (const side of [0, 1]) {
      for (let i = 0; i < 30; i++) {
        const x = side === 0 ? 6 + i * 7 : SCENE_W - 6 - i * 7;
        const hgt = 90 + ((i * 41) % 90);
        const sway = Math.sin(t * 1.3 + i * 0.7) * 5;
        ctx.strokeStyle = i % 3 ? "#3f6d4a" : "#5d8a52";
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(x, H - 60);
        ctx.quadraticCurveTo(x + sway * 0.4, H - 60 - hgt * 0.6, x + sway, H - 60 - hgt);
        ctx.stroke();
        if (i % 4 === 0) {
          ctx.fillStyle = "#7a5a36";
          ctx.beginPath();
          ctx.ellipse(x + sway, H - 66 - hgt, 4, 13, sway * 0.02, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }
  }
  if (g.spot === 2) {
    // channel markers and a distant buoy line
    for (let i = 0; i < 3; i++) {
      const x = 420 + i * 170;
      const y = WATER_Y + 44 + Math.sin(t * 1.6 + i * 2) * 3;
      ctx.fillStyle = i % 2 ? "#c94f42" : "#e8e2d2";
      ctx.beginPath();
      ctx.moveTo(x, y - 16);
      ctx.lineTo(x + 11, y + 6);
      ctx.lineTo(x - 11, y + 6);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = "rgba(240,250,246,0.5)";
      ctx.beginPath();
      ctx.ellipse(x, y + 9, 20 + Math.sin(t * 2 + i) * 3, 4, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
  }
  // lily pads near the pier
  ctx.fillStyle = "rgba(62,120,80,0.9)";
  const pads = [[330, 620, 26], [392, 652, 19], [286, 668, 22], [760, 636, 24], [806, 676, 17]];
  for (const [x, y, r] of pads) {
    ctx.beginPath();
    ctx.ellipse(x, y + Math.sin(t * 1.2 + x) * 2, r, r * 0.36, 0, 0.35, Math.PI * 2 - 0.35);
    ctx.lineTo(x, y);
    ctx.closePath();
    ctx.fill();
  }
  ctx.fillStyle = "#f2b8c6";
  ctx.beginPath();
  ctx.arc(330, 614 + Math.sin(t * 1.2 + 330) * 2, 6, 0, Math.PI * 2);
  ctx.fill();
  void spot;
}

export function drawPier(ctx, g, sky, t) {
  // posts
  ctx.fillStyle = "#4a3826";
  for (const x of [26, 96, 166, 236]) {
    ctx.fillRect(x, DECK_Y, 13, H - DECK_Y - 26);
    ctx.fillStyle = "rgba(255,255,255,0.10)";
    ctx.fillRect(x, DECK_Y, 4, H - DECK_Y - 26);
    ctx.fillStyle = "#4a3826";
  }
  // deck planks with perspective
  const deckGrad = ctx.createLinearGradient(0, DECK_Y - 16, 0, DECK_Y + 26);
  deckGrad.addColorStop(0, "#8a6844");
  deckGrad.addColorStop(1, "#5d422a");
  ctx.fillStyle = deckGrad;
  ctx.beginPath();
  ctx.moveTo(0, DECK_Y - 14);
  ctx.lineTo(292, DECK_Y - 14);
  ctx.lineTo(316, DECK_Y + 22);
  ctx.lineTo(0, DECK_Y + 22);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = "rgba(40,26,14,0.55)";
  ctx.lineWidth = 2;
  for (let i = 0; i < 9; i++) {
    const x = 8 + i * 34;
    ctx.beginPath();
    ctx.moveTo(x, DECK_Y - 14);
    ctx.lineTo(x + 8, DECK_Y + 22);
    ctx.stroke();
  }
  ctx.fillStyle = "rgba(255,230,180,0.16)";
  ctx.fillRect(0, DECK_Y - 14, 292, 4);

  // lantern post: lit stronger as dusk falls and with better lamps
  const lampX = 262, lampTop = DECK_Y - 128;
  ctx.strokeStyle = "#3c2c1c";
  ctx.lineWidth = 7;
  ctx.beginPath();
  ctx.moveTo(lampX, DECK_Y - 12);
  ctx.lineTo(lampX, lampTop + 16);
  ctx.stroke();
  const glow = 0.25 + sky.dusk * 0.75 + g.gear.lamp * 0.12;
  const halo = ctx.createRadialGradient(lampX, lampTop, 2, lampX, lampTop, 92);
  halo.addColorStop(0, `rgba(255,196,96,${0.75 * glow})`);
  halo.addColorStop(1, "rgba(255,196,96,0)");
  ctx.fillStyle = halo;
  ctx.fillRect(lampX - 96, lampTop - 96, 192, 192);
  ctx.fillStyle = "#2e2114";
  rr(ctx, lampX - 13, lampTop - 17, 26, 34, 5);
  ctx.fill();
  const flicker = 0.9 + Math.sin(t * 11) * 0.06 + Math.sin(t * 23) * 0.04;
  ctx.fillStyle = `rgba(255,${Math.round(196 * flicker)},96,${0.55 + 0.45 * glow})`;
  rr(ctx, lampX - 8, lampTop - 12, 16, 24, 4);
  ctx.fill();

  // creel basket with today's catch peeking out
  const bx = 196, by = DECK_Y - 14;
  ctx.fillStyle = "#7a5a34";
  ctx.beginPath();
  ctx.moveTo(bx - 30, by - 30);
  ctx.lineTo(bx + 30, by - 30);
  ctx.lineTo(bx + 22, by);
  ctx.lineTo(bx - 22, by);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = "rgba(46,32,16,0.6)";
  ctx.lineWidth = 2;
  for (let i = 0; i < 4; i++) {
    ctx.beginPath();
    ctx.moveTo(bx - 29 + i * 2, by - 24 + i * 7);
    ctx.lineTo(bx + 29 - i * 2, by - 24 + i * 7);
    ctx.stroke();
  }
  if (g.creel.length > 0) {
    const last = g.creel[g.creel.length - 1];
    drawFish(ctx, last.species, bx + 2, by - 34, 52, -0.5 + Math.sin(t * 2.2) * 0.08, false, 1, t);
  }
  label(ctx, `${g.creel.length}`, bx, by - 13, 15, "#ffe9bd", "center", 800);
}

export function anglerPose(g) {
  // returns hand and rod-tip points for the current state
  const hip = { x: 128, y: DECK_Y - 66 };
  let hand = { x: 158, y: DECK_Y - 92 };
  let tip = { x: 300, y: DECK_Y - 178 };
  if (g.state === "charging") {
    const p = g.charge;
    hand = { x: 150 - p * 16, y: DECK_Y - 88 - p * 10 };
    tip = { x: 286 - p * 120, y: DECK_Y - 196 - p * 34 };
  } else if (g.state === "casting") {
    const p = Math.min(1, g.castT * 2.6);
    tip = { x: 190 + p * 150, y: DECK_Y - 226 + p * 52 };
    hand = { x: 158 + p * 18, y: DECK_Y - 100 + p * 8 };
  } else if (g.state === "fighting") {
    const bend = Math.min(1, (g.fight ? g.fight.tension : 40) / 110);
    tip = { x: 312 - bend * 58, y: DECK_Y - 196 + bend * 66 };
    hand = { x: 162, y: DECK_Y - 96 };
  } else if (g.state === "waiting" || g.state === "bite") {
    tip = { x: 306, y: DECK_Y - 172 + Math.sin(g.time * 1.4) * 3 };
  }
  return { hip, hand, tip };
}

export function drawAngler(ctx, g, t) {
  const { hip, hand, tip } = anglerPose(g);
  const bob = Math.sin(t * 1.8) * 1.6;
  // legs and boots
  ctx.strokeStyle = "#37455c";
  ctx.lineWidth = 13;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(hip.x, hip.y);
  ctx.lineTo(hip.x - 14, DECK_Y - 16);
  ctx.moveTo(hip.x, hip.y);
  ctx.lineTo(hip.x + 20, DECK_Y - 16);
  ctx.stroke();
  ctx.fillStyle = "#2b2118";
  rr(ctx, hip.x - 30, DECK_Y - 22, 26, 10, 4); ctx.fill();
  rr(ctx, hip.x + 8, DECK_Y - 22, 28, 10, 4); ctx.fill();
  // coat
  const coat = ctx.createLinearGradient(hip.x - 24, hip.y - 62, hip.x + 26, hip.y + 8);
  coat.addColorStop(0, "#c96f3d");
  coat.addColorStop(1, "#9c4f27");
  ctx.fillStyle = coat;
  ctx.beginPath();
  ctx.moveTo(hip.x - 22, hip.y + 6);
  ctx.quadraticCurveTo(hip.x - 28, hip.y - 44 + bob, hip.x - 6, hip.y - 60 + bob);
  ctx.quadraticCurveTo(hip.x + 22, hip.y - 58 + bob, hip.x + 24, hip.y - 30 + bob);
  ctx.quadraticCurveTo(hip.x + 26, hip.y - 4, hip.x + 18, hip.y + 6);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = "#f2d492";
  ctx.fillRect(hip.x - 3, hip.y - 56 + bob, 7, 58);
  // head, hat and scarf
  const headY = hip.y - 78 + bob;
  ctx.fillStyle = "#eebd93";
  ctx.beginPath();
  ctx.arc(hip.x + 4, headY, 16, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#5d7a4a";
  ctx.beginPath();
  ctx.ellipse(hip.x + 4, headY - 11, 27, 7, -0.06, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(hip.x + 2, headY - 17, 16, 10, 0, Math.PI, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#31435c";
  ctx.beginPath();
  ctx.arc(hip.x + 13, headY + 1, 2.4, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = "#a85f3a";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(hip.x + 12, headY + 6, 5, 0.2, 1.5);
  ctx.stroke();
  ctx.fillStyle = "#d94f4f";
  rr(ctx, hip.x - 12, headY + 13, 32, 9, 4);
  ctx.fill();
  // arms to the rod grip
  ctx.strokeStyle = "#b45f31";
  ctx.lineWidth = 11;
  ctx.beginPath();
  ctx.moveTo(hip.x + 14, hip.y - 46 + bob);
  ctx.quadraticCurveTo(hip.x + 34, hip.y - 40, hand.x, hand.y);
  ctx.stroke();
  ctx.strokeStyle = "#9c4f27";
  ctx.beginPath();
  ctx.moveTo(hip.x + 8, hip.y - 40 + bob);
  ctx.quadraticCurveTo(hip.x + 30, hip.y - 26, hand.x - 14, hand.y + 12);
  ctx.stroke();
  ctx.fillStyle = "#eebd93";
  ctx.beginPath();
  ctx.arc(hand.x, hand.y, 7, 0, Math.PI * 2);
  ctx.arc(hand.x - 14, hand.y + 12, 6.5, 0, Math.PI * 2);
  ctx.fill();
  // rod: a tapered curve that bends under load
  const bend = g.state === "fighting" ? Math.min(1, (g.fight ? g.fight.tension : 40) / 110) : g.state === "charging" ? g.charge * 0.5 : 0.08;
  const mid = {
    x: (hand.x + tip.x) / 2 + 14,
    y: (hand.y + tip.y) / 2 - 26 + bend * 40,
  };
  ctx.strokeStyle = "#4a3220";
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(hand.x - 26, hand.y + 20);
  ctx.quadraticCurveTo(mid.x, mid.y, tip.x, tip.y);
  ctx.stroke();
  ctx.strokeStyle = "#7a5a34";
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(hand.x, hand.y);
  ctx.quadraticCurveTo(mid.x, mid.y, tip.x, tip.y);
  ctx.stroke();
  // reel
  ctx.fillStyle = "#31435c";
  ctx.beginPath();
  ctx.arc(hand.x - 8, hand.y + 16, 9, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = "#c9d4d8";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(hand.x - 8, hand.y + 16, 5.5, t * (g.reeling ? 9 : 0.6), t * (g.reeling ? 9 : 0.6) + 4.4);
  ctx.stroke();
  return { hand, tip };
}

export function drawFish(ctx, sp, x, y, len, angle = 0, flip = false, alpha = 1, t = 0) {
  const hgt = len * 0.36;
  const wiggle = Math.sin(t * 7 + x * 0.05) * 0.06;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle + wiggle);
  if (flip) ctx.scale(-1, 1);
  ctx.globalAlpha = alpha;
  // tail
  ctx.fillStyle = sp.fin;
  ctx.beginPath();
  ctx.moveTo(-len * 0.42, 0);
  ctx.quadraticCurveTo(-len * 0.66, -hgt * 0.62, -len * 0.6, -hgt * 0.1);
  ctx.quadraticCurveTo(-len * 0.54, 0, -len * 0.6, hgt * 0.1);
  ctx.quadraticCurveTo(-len * 0.66, hgt * 0.62, -len * 0.42, 0);
  ctx.closePath();
  ctx.fill();
  // body
  const body = ctx.createLinearGradient(0, -hgt / 2, 0, hgt / 2);
  body.addColorStop(0, sp.body);
  body.addColorStop(0.62, sp.body);
  body.addColorStop(1, sp.belly);
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.moveTo(-len * 0.46, 0);
  ctx.quadraticCurveTo(-len * 0.18, -hgt * 0.58, len * 0.22, -hgt * 0.4);
  ctx.quadraticCurveTo(len * 0.48, -hgt * 0.2, len * 0.52, 0);
  ctx.quadraticCurveTo(len * 0.48, hgt * 0.24, len * 0.2, hgt * 0.42);
  ctx.quadraticCurveTo(-len * 0.18, hgt * 0.58, -len * 0.46, 0);
  ctx.closePath();
  ctx.fill();
  ctx.save();
  ctx.clip();
  // patterns
  ctx.globalAlpha = alpha * 0.55;
  if (sp.pattern === "bars") {
    ctx.fillStyle = sp.fin;
    for (let i = 0; i < 5; i++) {
      ctx.save();
      ctx.translate(-len * 0.3 + i * len * 0.16, 0);
      ctx.rotate(0.18);
      ctx.fillRect(-len * 0.035, -hgt * 0.6, len * 0.07, hgt * 1.2);
      ctx.restore();
    }
  } else if (sp.pattern === "stripe") {
    ctx.fillStyle = sp.fin;
    ctx.fillRect(-len * 0.5, -hgt * 0.09, len, hgt * 0.18);
  } else if (sp.pattern === "spots" || sp.pattern === "speckle") {
    ctx.fillStyle = sp.fin;
    const n = sp.pattern === "spots" ? 14 : 30;
    for (let i = 0; i < n; i++) {
      const px = -len * 0.42 + ((i * 37) % 90) / 100 * len * 0.92;
      const py = -hgt * 0.34 + ((i * 53) % 70) / 100 * hgt * 0.68;
      ctx.beginPath();
      ctx.arc(px, py, sp.pattern === "spots" ? len * 0.028 : len * 0.014, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (sp.pattern === "patches") {
    ctx.fillStyle = sp.fin;
    for (const [px, py, r] of [[-0.28, -0.16, 0.2], [0.02, 0.14, 0.24], [0.3, -0.18, 0.17]]) {
      ctx.beginPath();
      ctx.ellipse(px * len, py * hgt * 2, r * len * 0.62, r * hgt * 0.95, 0.4, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (sp.pattern === "scales") {
    ctx.strokeStyle = sp.fin;
    ctx.lineWidth = Math.max(1, len * 0.012);
    for (let row = 0; row < 4; row++) {
      for (let col = 0; col < 7; col++) {
        ctx.beginPath();
        ctx.arc(-len * 0.36 + col * len * 0.13 + (row % 2) * len * 0.06, -hgt * 0.3 + row * hgt * 0.2, len * 0.075, 0.15, Math.PI - 0.15);
        ctx.stroke();
      }
    }
  } else if (sp.pattern === "glow") {
    ctx.globalAlpha = alpha;
    for (let i = 0; i < 6; i++) {
      const px = -len * 0.36 + i * len * 0.15;
      const halo = ctx.createRadialGradient(px, hgt * 0.08, 1, px, hgt * 0.08, len * 0.09);
      halo.addColorStop(0, "rgba(255,214,120,0.95)");
      halo.addColorStop(1, "rgba(255,214,120,0)");
      ctx.fillStyle = halo;
      ctx.fillRect(px - len * 0.1, hgt * 0.08 - len * 0.1, len * 0.2, len * 0.2);
    }
  }
  // sheen
  ctx.globalAlpha = alpha * 0.35;
  ctx.fillStyle = "#ffffff";
  ctx.beginPath();
  ctx.ellipse(len * 0.05, -hgt * 0.3, len * 0.34, hgt * 0.14, -0.08, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  // dorsal + pectoral fins
  ctx.globalAlpha = alpha;
  ctx.fillStyle = sp.fin;
  ctx.beginPath();
  ctx.moveTo(-len * 0.12, -hgt * 0.44);
  ctx.quadraticCurveTo(len * 0.06, -hgt * 0.86, len * 0.24, -hgt * 0.4);
  ctx.quadraticCurveTo(len * 0.05, -hgt * 0.34, -len * 0.12, -hgt * 0.44);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(len * 0.16, hgt * 0.24);
  ctx.quadraticCurveTo(len * 0.02, hgt * 0.62, -len * 0.08, hgt * 0.5);
  ctx.quadraticCurveTo(len * 0.04, hgt * 0.3, len * 0.16, hgt * 0.24);
  ctx.closePath();
  ctx.fill();
  // gill curve, eye and mouth
  ctx.strokeStyle = "rgba(30,40,44,0.45)";
  ctx.lineWidth = Math.max(1.2, len * 0.016);
  ctx.beginPath();
  ctx.arc(len * 0.3, 0, hgt * 0.34, -1.1, 1.1);
  ctx.stroke();
  ctx.fillStyle = "#ffffff";
  ctx.beginPath();
  ctx.arc(len * 0.38, -hgt * 0.14, Math.max(2.4, len * 0.045), 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#1c2a30";
  ctx.beginPath();
  ctx.arc(len * 0.395, -hgt * 0.14, Math.max(1.4, len * 0.026), 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = "rgba(30,40,44,0.6)";
  ctx.beginPath();
  ctx.arc(len * 0.5, hgt * 0.06, len * 0.045, 2.4, 4.2);
  ctx.stroke();
  ctx.restore();
}

export function drawBobber(ctx, x, y, t, sinking = 0) {
  const bob = Math.sin(t * 2.6 + x * 0.05) * 2.2 + sinking * 7;
  ctx.strokeStyle = "rgba(240,250,246,0.55)";
  ctx.lineWidth = 1.6;
  for (let i = 0; i < 3; i++) {
    const r = 12 + i * 11 + Math.sin(t * 2.2 - i) * 2.5;
    ctx.globalAlpha = 0.55 - i * 0.15;
    ctx.beginPath();
    ctx.ellipse(x, y + 5, r, r * 0.3, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
  ctx.fillStyle = "#f4efe2";
  ctx.beginPath();
  ctx.arc(x, y + bob, 7.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#d94f4f";
  ctx.beginPath();
  ctx.arc(x, y + bob, 7.5, Math.PI, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = "#31435c";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(x, y + bob - 7);
  ctx.lineTo(x, y + bob - 15);
  ctx.stroke();
  ctx.fillStyle = "#ffd166";
  ctx.beginPath();
  ctx.arc(x, y + bob - 16, 3, 0, Math.PI * 2);
  ctx.fill();
}

export function drawLine(ctx, tip, end, sag = 26, tension = 0) {
  const midX = (tip.x + end.x) / 2;
  const midY = Math.max(tip.y, end.y) + sag * (1 - Math.min(1, tension / 120) * 0.85);
  ctx.strokeStyle = tension > 82 ? "rgba(255,120,90,0.95)" : "rgba(248,252,246,0.92)";
  ctx.lineWidth = tension > 82 ? 2.6 : 2.1;
  ctx.beginPath();
  ctx.moveTo(tip.x, tip.y);
  ctx.quadraticCurveTo(midX, midY, end.x, end.y);
  ctx.stroke();
}

export function drawSplash(ctx, x, y, t, strength = 1) {
  ctx.strokeStyle = "rgba(240,252,248,0.85)";
  ctx.lineWidth = 2;
  for (let i = 0; i < 3; i++) {
    const r = (14 + i * 13) * strength + Math.sin(t * 5 - i * 1.4) * 3;
    ctx.globalAlpha = 0.8 - i * 0.22;
    ctx.beginPath();
    ctx.ellipse(x, y, r, r * 0.3, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
  ctx.fillStyle = "rgba(244,252,250,0.9)";
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI - Math.PI;
    const d = (16 + ((i * 29) % 22)) * strength;
    const px = x + Math.cos(a) * d;
    const py = y + Math.sin(a) * d * 0.55 - Math.abs(Math.sin(t * 6 + i)) * 8 * strength;
    ctx.beginPath();
    ctx.arc(px, py, 2 + (i % 3), 0, Math.PI * 2);
    ctx.fill();
  }
}

export function drawRain(ctx, t, amount = 1) {
  ctx.strokeStyle = "rgba(220,238,248,0.4)";
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  for (let i = 0; i < 90 * amount; i++) {
    const x = ((i * 97 + t * 260) % (SCENE_W + 80)) - 40;
    const y = ((i * 61 + t * 520) % (H + 40)) - 20;
    ctx.moveTo(x, y);
    ctx.lineTo(x - 5, y + 15);
  }
  ctx.stroke();
}
