// Lantern Tide — a complete day of fishing in one offline page.
// Loop: aim and charge a cast, read the nibbles, strike on the bite, then
// fight the fish by reeling against its surges without snapping the line.
// Catches fill the creel and the logbook; sell them at the shop, upgrade
// rod, line, lure and lamp, and finish the day before the lamps come on.

import { SPECIES, SPOTS, GEAR, WEATHERS, RARITIES, DAY_START, DAY_END, speciesById } from "./data.js";
import { ensureAudio, toggleMute, isMuted, sfx } from "./audio.js";
import {
  W, H, SCENE_W, WATER_Y, DECK_Y, rr, label,
  drawSky, drawWater, drawShore, drawPier, drawAngler, drawFish,
  drawBobber, drawLine, drawSplash, drawRain, anglerPose,
} from "./render.js";

const canvas = document.getElementById("lake");
const ctx = canvas.getContext("2d");
const params = new URLSearchParams(location.search);

// ---------- deterministic rng (seeded days, reproducible screenshots) ----
function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
let rng = mulberry32(Number(params.get("seed") || 20261213));
const rand = (lo, hi) => lo + rng() * (hi - lo);
const pick = (arr) => arr[Math.floor(rng() * arr.length)];

// ---------- game state ----------------------------------------------------
const g = {
  state: "idle",           // idle | charging | casting | waiting | bite | fighting | caught | dayend
  overlay: null,           // null | shop | log | help
  time: 0,
  day: 1,
  minutes: DAY_START + 70, // 07:10, mist still on the water
  spot: 0,
  weather: WEATHERS[0],
  weatherAt: 0,
  coins: 24,
  gear: { rod: 0, line: 0, lure: 0, lamp: 0 },
  creel: [],               // today's unsold catches
  dayCatches: [],          // every catch today (for the settlement)
  log: {},                 // species id -> {count, bestKg}
  aim: 0.62,               // 0..1 across the water
  charge: 0,
  chargeDir: 1,
  castT: 0,
  bobber: null,            // {x, y, depth, dist}
  biteAt: 0,
  nibbleAt: 0,
  biteWindow: 0,
  hooked: null,            // the fish on the line
  fight: null,             // {dist, tension, stamina, mood, moodT, leapT}
  reeling: false,
  held: false,
  message: "",
  messageT: 0,
  toast: "",
  toastT: 0,
  particles: [],
  buttons: [],
  bestToday: null,
  casts: 0,
  perfects: 0,
  snapped: 0,
  escaped: 0,
  frozen: params.has("scene"),
};

function say(text, seconds = 3.2) {
  g.message = text;
  g.messageT = seconds;
}
function toast(text) {
  g.toast = text;
  g.toastT = 2.6;
}
function clock(minutes = g.minutes) {
  const h = Math.floor(minutes / 60);
  const m = Math.floor(minutes % 60);
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}
function creelValue() {
  return g.creel.reduce((sum, c) => sum + c.value, 0);
}
function dayValue() {
  return g.dayCatches.reduce((sum, c) => sum + c.value, 0);
}
function speciesSeen() {
  return Object.keys(g.log).length;
}

// ---------- the bite table -------------------------------------------------
// Which fish is down there depends on the spot, the cast depth, the hour,
// the weather and the lure — the same table the logbook hints at.
function rollSpecies(depth) {
  const hour = g.minutes / 60;
  const lureBoost = 1 + g.gear.lure * 0.45;
  const pool = [];
  for (const sp of SPECIES) {
    if (!sp.spots.includes(g.spot)) continue;
    let w = [26, 13, 6, 2.2, 0.7][sp.rarity];
    if (sp.rarity >= 2) w *= lureBoost * g.weather.rare;
    w *= sp.depth === depth ? 2.6 : sp.depth === depth + 1 || sp.depth === depth - 1 ? 0.8 : 0.22;
    const inHours = hour >= sp.hours[0] - 0.4 && hour <= sp.hours[1] + g.gear.lamp * 0.25;
    w *= inHours ? 2.2 : 0.12;
    if (sp.rarity >= 3 && hour < 17.4 && g.spot !== 2) w *= 0.35;
    pool.push([sp, w]);
  }
  let total = pool.reduce((s, [, w]) => s + w, 0);
  let roll = rng() * total;
  for (const [sp, w] of pool) {
    roll -= w;
    if (roll <= 0) return sp;
  }
  return pool[0][0];
}

function makeCatch(sp, quality) {
  const sizeRoll = Math.pow(rng(), 0.72); // big fish are rarer than small
  const kg = sp.kg[0] + (sp.kg[1] - sp.kg[0]) * sizeRoll;
  const cm = sp.cm[0] + (sp.cm[1] - sp.cm[0]) * sizeRoll;
  const trophy = sizeRoll > 0.9;
  let value = Math.round(sp.base * (0.55 + sizeRoll * 1.15));
  if (quality === "PERFECT") value = Math.round(value * 1.15);
  if (trophy) value = Math.round(value * 1.5);
  return { species: sp, kg, cm, value, quality, trophy, at: clock() };
}

// ---------- flow ------------------------------------------------------------
function startCharge() {
  if (g.state !== "idle" || g.overlay) return;
  ensureAudio();
  g.state = "charging";
  g.charge = 0;
  g.chargeDir = 1;
}

function releaseCast() {
  if (g.state !== "charging") return;
  const power = 0.25 + g.charge * 0.75;
  const reach = 300 + power * (430 + g.gear.rod * 46);
  const x = 300 + (reach - 300) * (0.55 + g.aim * 0.55) + rand(-14, 14);
  const depthFloat = power * 2.15 + SPOTS[g.spot].depthBias * 0.5;
  const depth = Math.max(0, Math.min(2, Math.round(depthFloat)));
  g.bobber = {
    x: Math.min(SCENE_W - 36, x),
    y: WATER_Y + 34 + power * 128 + rand(-8, 14),
    depth,
    dist: Math.round(6 + power * (22 + g.gear.rod * 3)),
    fromX: anglerPose(g).tip.x,
    fromY: anglerPose(g).tip.y,
  };
  g.state = "casting";
  g.castT = 0;
  g.casts++;
  sfx.cast();
}

function landBobber() {
  g.state = "waiting";
  const lureSpeed = 1 + g.gear.lure * 0.22;
  const wait = rand(2.2, 6.5) / (g.weather.bite * lureSpeed);
  g.biteAt = g.time + wait;
  g.nibbleAt = g.time + wait * rand(0.35, 0.7);
  sfx.plop();
  splash(g.bobber.x, g.bobber.y + 4, 0.8);
  const depthName = ["the shallows", "mid-water", "the deep"][g.bobber.depth];
  say(`Cast ${g.bobber.dist} m into ${depthName}. Watch the bobber…`, 2.6);
  advanceTime(4);
}

function strike() {
  if (g.state === "waiting") {
    // struck at a nibble: the fish spooks
    g.state = "idle";
    g.bobber = null;
    g.escaped++;
    sfx.escape();
    say("Too eager — that was only a nibble. The fish is gone.", 3);
    advanceTime(3);
    return;
  }
  if (g.state !== "bite") return;
  const left = g.biteWindow - g.time;
  const span = g.biteWindowSpan || 1;
  const quality = left > span * 0.62 ? "PERFECT" : left > span * 0.28 ? "GOOD" : "LATE";
  if (quality === "PERFECT") g.perfects++;
  const sp = rollSpecies(g.bobber.depth);
  g.hooked = makeCatch(sp, quality);
  const fightPower = sp.fight * (0.75 + g.hooked.kg / Math.max(1, sp.kg[1]) * 0.6);
  g.fight = {
    dist: g.bobber.dist,
    maxDist: g.bobber.dist + 6,
    tension: 34,
    stamina: 46 + fightPower * 34 - (quality === "PERFECT" ? 10 : 0),
    power: fightPower,
    mood: "calm",
    moodT: rand(0.9, 1.6),
    leapT: rand(1.6, 3.2),
    leap: 0,
    dangerT: 0,
    quality,
  };
  g.state = "fighting";
  sfx.hook();
  splash(g.bobber.x, g.bobber.y + 4, 1.3);
  say(quality === "PERFECT" ? "PERFECT strike! Something heavy is on." :
      quality === "GOOD" ? "Hooked! Read its surges — reel, then ease off." :
      "Just hooked it. Careful now.", 3);
}

function landFish() {
  const c = g.hooked;
  g.creel.push(c);
  g.dayCatches.push(c);
  const entry = g.log[c.species.id] || { count: 0, bestKg: 0 };
  entry.count++;
  entry.bestKg = Math.max(entry.bestKg, c.kg);
  g.log[c.species.id] = entry;
  if (!g.bestToday || c.value > g.bestToday.value) g.bestToday = c;
  g.state = "caught";
  g.caughtAt = g.time;
  sfx.splash(true);
  sfx.fanfare(c.species.rarity);
  splash(330, WATER_Y + 118, 1.6);
  advanceTime(6);
}

function loseFish(reason) {
  if (reason === "snap") {
    g.snapped++;
    sfx.snap();
    say("The line snapped! Ease off when the meter runs red.", 3.4);
  } else {
    g.escaped++;
    sfx.escape();
    say("It shook the hook and is gone. The water settles.", 3.2);
  }
  g.hooked = null;
  g.fight = null;
  g.bobber = null;
  g.state = "idle";
  advanceTime(5);
}

function advanceTime(minutes) {
  g.minutes += minutes;
  if (g.minutes >= DAY_END && g.state !== "dayend") {
    g.minutes = DAY_END;
    if (["idle", "charging"].includes(g.state)) endDay();
  }
}

function endDay() {
  g.state = "dayend";
  g.overlay = null;
  sfx.dayEnd();
}

function nextDay() {
  g.day++;
  g.minutes = DAY_START + 40;
  g.creel = [];
  g.dayCatches = [];
  g.bestToday = null;
  g.casts = 0;
  g.perfects = 0;
  g.state = "idle";
  g.overlay = null;
  g.weather = pick(WEATHERS.slice(0, 4));
  say(`Day ${g.day} on the lake. ${g.weather.name} — the fish are thinking about it.`, 4);
}

function travelTo(spot) {
  if (spot === g.spot || g.overlay) return;
  if (!["idle"].includes(g.state)) {
    toast("Finish this cast before moving spots.");
    return;
  }
  g.spot = spot;
  advanceTime(SPOTS[spot].travel);
  say(`${SPOTS[spot].name}. ${SPOTS[spot].note}`, 4);
  sfx.plop();
}

function sellCreel() {
  if (g.creel.length === 0) return;
  const total = creelValue();
  g.coins += total;
  g.creel = [];
  sfx.coin();
  toast(`Sold the creel for ${total} coins.`);
}

function buyGear(id) {
  const track = GEAR.find((t) => t.id === id);
  const tier = g.gear[id];
  if (tier >= 3) return;
  const price = track.prices[tier];
  if (g.coins < price) {
    toast(`Need ${price} coins for the ${track.tiers[tier + 1]}.`);
    return;
  }
  g.coins -= price;
  g.gear[id]++;
  sfx.buy();
  toast(`${track.tiers[tier + 1]} — yours. Feel it on the next cast.`);
}

function splash(x, y, strength = 1) {
  for (let i = 0; i < 16 * strength; i++) {
    g.particles.push({
      x, y,
      vx: rand(-70, 70) * strength,
      vy: rand(-190, -60) * strength,
      life: rand(0.4, 0.85),
      r: rand(1.6, 3.6),
    });
  }
}

// ---------- simulation -------------------------------------------------------
function update(dt) {
  g.time += dt;
  if (g.messageT > 0) g.messageT -= dt;
  if (g.toastT > 0) g.toastT -= dt;
  for (const p of g.particles) {
    p.life -= dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vy += 620 * dt;
  }
  g.particles = g.particles.filter((p) => p.life > 0);
  if (g.frozen) return;

  // the day drifts on while you fish; weather turns every couple of hours
  if (g.state !== "dayend" && !g.overlay) {
    g.minutes += dt * 0.55;
    if (g.minutes >= DAY_END) {
      g.minutes = DAY_END;
      if (g.state === "idle") endDay();
    }
    if (g.minutes - g.weatherAt > 130) {
      g.weatherAt = g.minutes;
      const hour = g.minutes / 60;
      g.weather = hour > 17.3 ? WEATHERS[4] : pick(WEATHERS.slice(0, 4));
      toast(`Weather turns: ${g.weather.name}.`);
    }
  }

  if (g.state === "charging") {
    g.charge += g.chargeDir * dt * 0.85;
    if (g.charge >= 1) { g.charge = 1; g.chargeDir = -1; }
    if (g.charge <= 0) { g.charge = 0; g.chargeDir = 1; }
  } else if (g.state === "casting") {
    g.castT += dt / 0.85;
    if (g.castT >= 1) landBobber();
  } else if (g.state === "waiting") {
    if (g.nibbleAt && g.time >= g.nibbleAt) {
      g.nibbleAt = 0;
      g.nibblePulse = g.time;
      sfx.nibble();
      splash(g.bobber.x, g.bobber.y + 4, 0.35);
    }
    if (g.time >= g.biteAt) {
      g.state = "bite";
      const rarity = rollSpecies(g.bobber.depth).rarity;
      g.biteWindowSpan = Math.max(0.55, 1.25 - rarity * 0.14 + g.gear.lure * 0.06);
      g.biteWindow = g.time + g.biteWindowSpan;
      sfx.bite();
      splash(g.bobber.x, g.bobber.y + 4, 1.1);
    }
  } else if (g.state === "bite") {
    if (g.time > g.biteWindow) {
      g.state = "idle";
      g.bobber = null;
      g.escaped++;
      sfx.escape();
      say("It tasted the lure and left. Strike the moment the bobber dives.", 3.2);
      advanceTime(3);
    }
  } else if (g.state === "fighting") {
    updateFight(dt);
  }
}

// The fight: hold to reel (distance falls, tension climbs), release to let
// the fish run (tension bleeds off, distance grows). The fish telegraphs
// surges — splash, mood label, line colour — so winning is reading, not
// mashing. Stamina drains while it pulls against a tight line.
function updateFight(dt) {
  const f = g.fight;
  const lineCap = 100 + g.gear.line * 16;
  f.moodT -= dt;
  if (f.moodT <= 0) {
    const tired = f.stamina < 26;
    const roll = rng();
    f.mood = tired ? (roll < 0.62 ? "calm" : "pull")
      : roll < 0.34 ? "calm" : roll < 0.72 ? "pull" : "surge";
    f.moodT = f.mood === "surge" ? rand(0.8, 1.3) : rand(1.1, 2.1);
    if (f.mood === "surge") {
      splash(fishPoint().x, WATER_Y + 52, 1.2);
      sfx.splash(false);
    }
  }
  f.leapT -= dt;
  if (f.leapT <= 0) {
    f.leap = 1;
    f.leapT = rand(2.2, 4.2);
    sfx.splash(false);
  }
  if (f.leap > 0) f.leap = Math.max(0, f.leap - dt / 0.9);

  const pull = { calm: 0.25, pull: 1, surge: 2.05 }[f.mood] * f.power;
  if (g.reeling) {
    const gain = (2.6 + g.gear.rod * 0.7) * (f.mood === "surge" ? 0.32 : f.mood === "pull" ? 0.72 : 1.15);
    f.dist -= gain * dt;
    f.tension += (17 + pull * 13) * dt;
    f.stamina -= (f.mood === "calm" ? 3.2 : 6.5) * dt;
    if (Math.random() < dt * 14) sfx.reelTick();
  } else {
    f.dist += pull * 1.55 * dt;
    f.tension -= 34 * dt;
    f.stamina -= pull * 1.1 * dt;
  }
  f.tension = Math.max(4, Math.min(lineCap + 26, f.tension));
  f.stamina = Math.max(0, f.stamina);
  if (f.stamina <= 0) {
    // spent fish: it comes in almost willingly
    f.dist -= 3.4 * dt;
    f.tension = Math.min(f.tension, 58);
  }
  if (f.tension > lineCap) {
    f.dangerT += dt;
    if (f.dangerT > 0.65) return loseFish("snap");
  } else {
    f.dangerT = Math.max(0, f.dangerT - dt * 2);
  }
  if (f.dist > f.maxDist + 14) return loseFish("escape");
  if (f.dist <= 0.4) {
    g.bobber = null;
    landFish();
  }
}

function fishPoint() {
  // where the hooked fish is, for the line and the leap
  const f = g.fight;
  const frac = f ? Math.max(0, Math.min(1, f.dist / Math.max(8, f.maxDist))) : 0.5;
  const x = 352 + frac * 430;
  const leapY = f && f.leap > 0 ? Math.sin(f.leap * Math.PI) * 118 : 0;
  const y = WATER_Y + 66 + frac * 60 - leapY;
  return { x, y, leapY, frac };
}

// ---------- drawing ------------------------------------------------------------
function button(x, y, w, h, text, action, opts = {}) {
  const active = opts.active;
  ctx.fillStyle = active ? "#e8a34c" : opts.primary ? "#2e7d6b" : "rgba(255,246,224,0.12)";
  rr(ctx, x, y, w, h, 9);
  ctx.fill();
  ctx.strokeStyle = active ? "#ffd9a0" : "rgba(255,233,189,0.35)";
  ctx.lineWidth = 1.4;
  ctx.stroke();
  label(ctx, text, x + w / 2, y + h / 2 + 1, opts.size || 15,
    active ? "#3a2410" : "#f6ecd4", "center", 700);
  g.buttons.push({ x, y, w, h, action });
}

function meter(x, y, w, h, frac, color, back = "rgba(10,26,34,0.55)") {
  ctx.fillStyle = back;
  rr(ctx, x, y, w, h, h / 2);
  ctx.fill();
  if (frac > 0) {
    ctx.fillStyle = color;
    rr(ctx, x + 2, y + 2, Math.max(h - 4, (w - 4) * Math.min(1, frac)), h - 4, (h - 4) / 2);
    ctx.fill();
  }
}

function drawScene(t) {
  const sky = drawSky(ctx, g, t);
  drawWater(ctx, g, sky, t);
  drawShore(ctx, g, sky, t);
  if (g.weather.glyph === "rain") drawRain(ctx, t, 1);
  drawPier(ctx, g, sky, t);
  const { tip } = drawAngler(ctx, g, t);

  // aim guide while idle / charging: where the cast will land
  if (g.state === "idle" || g.state === "charging") {
    const power = g.state === "charging" ? 0.25 + g.charge * 0.75 : 0.55;
    const reach = 300 + power * (430 + g.gear.rod * 46);
    const tx = Math.min(SCENE_W - 36, 300 + (reach - 300) * (0.55 + g.aim * 0.55));
    const ty = WATER_Y + 34 + power * 128;
    ctx.save();
    ctx.strokeStyle = "rgba(255,244,210,0.65)";
    ctx.setLineDash([5, 7]);
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(tip.x, tip.y);
    ctx.quadraticCurveTo((tip.x + tx) / 2, Math.min(tip.y, ty) - 130 - power * 70, tx, ty);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.strokeStyle = "rgba(255,214,120,0.9)";
    ctx.beginPath();
    ctx.ellipse(tx, ty + 5, 20 + Math.sin(t * 3) * 2.5, 7, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
    const depthName = ["SHALLOW", "MID-WATER", "DEEP"][Math.max(0, Math.min(2, Math.round(power * 2.15 + SPOTS[g.spot].depthBias * 0.5)))];
    label(ctx, depthName, tx, ty + 26, 13, "rgba(255,238,196,0.95)", "center", 800, "Verdana, sans-serif");
  }

  if (g.state === "casting" && g.bobber) {
    const p = Math.min(1, g.castT);
    const x = g.bobber.fromX + (g.bobber.x - g.bobber.fromX) * p;
    const y = g.bobber.fromY + (g.bobber.y - g.bobber.fromY) * p - Math.sin(p * Math.PI) * 150;
    drawLine(ctx, tip, { x, y }, 8, 0);
    drawBobber(ctx, x, y, t, 0);
  }

  if ((g.state === "waiting" || g.state === "bite") && g.bobber) {
    const sinking = g.state === "bite" ? 1 : (g.nibblePulse && g.time - g.nibblePulse < 0.45 ? 0.45 : 0);
    drawLine(ctx, tip, { x: g.bobber.x, y: g.bobber.y - 8 }, 30, 0);
    // a shadow circling under the bobber as the bite approaches
    const near = g.state === "bite" ? 1 : Math.max(0, 1 - (g.biteAt - g.time) / 3);
    if (near > 0.15) {
      const a = t * 1.7;
      const sx = g.bobber.x + Math.cos(a) * (46 - near * 22);
      const sy = g.bobber.y + 34 + Math.sin(a) * 12;
      ctx.fillStyle = "rgba(8,34,44,0.45)";
      ctx.beginPath();
      ctx.ellipse(sx, sy, 30, 8, Math.sin(a) * 0.4, 0, Math.PI * 2);
      ctx.fill();
    }
    drawBobber(ctx, g.bobber.x, g.bobber.y, t, sinking);
    if (g.state === "bite") {
      const pulse = 1 + Math.sin(t * 16) * 0.14;
      ctx.save();
      ctx.translate(g.bobber.x, g.bobber.y - 58);
      ctx.scale(pulse, pulse);
      ctx.fillStyle = "#ffd166";
      ctx.beginPath();
      ctx.arc(0, 0, 21, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "#8a5a14";
      ctx.lineWidth = 2.5;
      ctx.stroke();
      label(ctx, "!", 0, 2, 30, "#5c3a08", "center", 900, "Verdana, sans-serif");
      ctx.restore();
      label(ctx, "STRIKE!  SPACE", g.bobber.x, g.bobber.y - 96, 19, "#ffe9a8", "center", 900, "Verdana, sans-serif");
    }
  }

  if (g.state === "fighting" && g.hooked) {
    const fp = fishPoint();
    drawLine(ctx, tip, { x: fp.x + 34, y: fp.y - 4 }, 14, g.fight.tension);
    if (fp.leapY > 6) {
      drawSplash(ctx, fp.x, WATER_Y + 74 + fp.frac * 60, t, 1.25);
      drawFish(ctx, g.hooked.species, fp.x, fp.y, 118 + g.hooked.kg * 7, -0.62, false, 1, t);
      label(ctx, g.hooked.species.name, fp.x, fp.y - 62, 17, "#fff3cf", "center", 800);
    } else {
      drawSplash(ctx, fp.x, fp.y + 8, t, g.fight.mood === "surge" ? 1.35 : 0.9);
      drawFish(ctx, g.hooked.species, fp.x, fp.y + 16, 108 + g.hooked.kg * 7, 0.12, false, 0.92, t);
    }
    drawFightHud(t);
  }

  if (g.state === "caught" && g.hooked) {
    drawLine(ctx, tip, { x: 356, y: DECK_Y - 128 }, 18, 20);
    drawFish(ctx, g.hooked.species, 330, DECK_Y - 118 + Math.sin(t * 3) * 4,
      128 + g.hooked.kg * 8, -0.34, false, 1, t);
  }

  // particles
  ctx.fillStyle = "rgba(244,252,250,0.9)";
  for (const p of g.particles) {
    ctx.globalAlpha = Math.max(0, Math.min(1, p.life * 1.8));
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  drawSceneHud(t);
}

function drawFightHud(t) {
  const f = g.fight;
  const x = 296, y = 36, w = 508;
  ctx.fillStyle = "rgba(8,28,38,0.78)";
  rr(ctx, x, y, w, 104, 14);
  ctx.fill();
  ctx.strokeStyle = "rgba(255,214,150,0.4)";
  ctx.lineWidth = 1.4;
  ctx.stroke();
  const moodText = f.stamina <= 0 ? "SPENT — bring it in!" :
    f.mood === "surge" ? "SURGE! Ease off the reel!" :
    f.mood === "pull" ? "Pulling hard — short reels" : "Calm — reel now";
  const moodColor = f.mood === "surge" && f.stamina > 0 ? "#ff9a7a" : "#ffe9a8";
  label(ctx, `${g.hooked.species.name}  ·  ${f.dist.toFixed(1)} m out`, x + 18, y + 24, 19, "#fff3cf", "left", 800);
  label(ctx, moodText, x + w - 18, y + 24, 16, moodColor, "right", 800, "Verdana, sans-serif");
  label(ctx, "LINE TENSION", x + 18, y + 52, 12, "#b9d4cc", "left", 800, "Verdana, sans-serif");
  const cap = 100 + g.gear.line * 16;
  const frac = f.tension / cap;
  const color = frac > 0.92 ? (Math.sin(t * 18) > 0 ? "#ff5a3c" : "#ffb03c") :
    frac > 0.72 ? "#ffb03c" : frac > 0.45 ? "#ffd166" : "#7fd6a4";
  meter(x + 128, y + 44, w - 146, 16, frac, color);
  // safe-zone tick at 72%
  ctx.fillStyle = "rgba(255,255,255,0.75)";
  ctx.fillRect(x + 128 + (w - 146) * 0.72, y + 42, 2, 20);
  label(ctx, "FISH STAMINA", x + 18, y + 82, 12, "#b9d4cc", "left", 800, "Verdana, sans-serif");
  meter(x + 128, y + 74, w - 146, 16, f.stamina / 130, "#6fc3ff");
  label(ctx, g.reeling ? "REELING…" : "hold SPACE / mouse to reel", x + w / 2, y + 124, 15,
    "rgba(255,240,205,0.92)", "center", 700, "Verdana, sans-serif");
}

function drawSceneHud(t) {
  // spot + weather ribbon, top-left of the scene
  ctx.fillStyle = "rgba(8,28,38,0.66)";
  rr(ctx, 18, 18, 252, 58, 12);
  ctx.fill();
  label(ctx, SPOTS[g.spot].name, 36, 40, 20, "#fff3cf", "left", 800);
  label(ctx, `${g.weather.name} · Day ${g.day}`, 36, 62, 14, "#b9d4cc", "left", 600, "Verdana, sans-serif");

  // charge meter
  if (g.state === "charging") {
    const x = 284, y = H - 64, w = 300;
    label(ctx, "CAST POWER", x, y - 18, 13, "#ffe9a8", "left", 800, "Verdana, sans-serif");
    meter(x, y, w, 20, g.charge, g.charge > 0.82 ? "#ffd166" : "#7fd6a4", "rgba(8,28,38,0.7)");
    label(ctx, g.charge > 0.82 ? "DEEP!" : g.charge > 0.45 ? "mid-water" : "shallows",
      x + w + 14, y + 10, 15, "#fff3cf", "left", 800, "Verdana, sans-serif");
  }

  // contextual hint along the bottom of the scene
  const hints = {
    idle: "← → aim · hold SPACE to charge · release to cast · 1/2/3 spots · B shop · L log",
    charging: "Release to cast — fuller power reaches deeper, rarer water",
    casting: "…",
    waiting: "Wait for the bobber to dive. A nibble is not a bite.",
    bite: "NOW! Press SPACE to strike!",
    fighting: "Hold to reel in the calm, release through the surge",
    caught: "Into the creel it goes — SPACE to cast again",
    dayend: "The lamps are lit. Time to count the day.",
  };
  if (!g.overlay) {
    ctx.fillStyle = "rgba(8,28,38,0.62)";
    const text = hints[g.state] || "";
    ctx.font = "600 15px Verdana, sans-serif";
    const tw = ctx.measureText(text).width + 36;
    rr(ctx, SCENE_W / 2 - tw / 2, H - 40, tw, 30, 15);
    ctx.fill();
    label(ctx, text, SCENE_W / 2, H - 24, 15, "#eef3ea", "center", 600, "Verdana, sans-serif");
  }

  if (g.messageT > 0 && g.message) {
    ctx.font = "700 19px Georgia, serif";
    const tw = Math.min(SCENE_W - 60, ctx.measureText(g.message).width + 44);
    const my = g.state === "fighting" ? 168 : 92;
    ctx.fillStyle = "rgba(20,36,30,0.85)";
    rr(ctx, SCENE_W / 2 - tw / 2, my, tw, 42, 12);
    ctx.fill();
    ctx.strokeStyle = "rgba(255,214,150,0.45)";
    ctx.stroke();
    label(ctx, g.message, SCENE_W / 2, my + 22, 19, "#fff3cf", "center", 700);
  }
  void t;
}

// The right-hand ledger is always on screen: clock, coins, the counted
// catch, what the creel is worth, recent fish, gear and the spot buttons.
function drawPanel(t) {
  const x = SCENE_W;
  const grad = ctx.createLinearGradient(x, 0, W, 0);
  grad.addColorStop(0, "#17303a");
  grad.addColorStop(1, "#0d222c");
  ctx.fillStyle = grad;
  ctx.fillRect(x, 0, W - x, H);
  ctx.fillStyle = "rgba(255,214,150,0.5)";
  ctx.fillRect(x, 0, 2, H);
  const px = x + 22;
  const pw = W - x - 44;

  label(ctx, "LANTERN TIDE", px, 34, 27, "#ffe9a8", "left", 800);
  label(ctx, "a day of fishing", px + pw, 36, 14, "#9fc4b8", "right", 600);

  // clock with sun arc
  ctx.fillStyle = "rgba(255,246,224,0.07)";
  rr(ctx, px, 56, pw, 74, 12);
  ctx.fill();
  label(ctx, clock(), px + 16, 88, 34, "#fff3cf", "left", 800, "Verdana, sans-serif");
  label(ctx, `Day ${g.day}`, px + 16, 114, 14, "#9fc4b8", "left", 700, "Verdana, sans-serif");
  const frac = (g.minutes - DAY_START) / (DAY_END - DAY_START);
  ctx.strokeStyle = "rgba(255,233,189,0.35)";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(px + pw - 62, 116, 44, Math.PI, Math.PI * 2);
  ctx.stroke();
  const sx = px + pw - 62 + Math.cos(Math.PI + frac * Math.PI) * 44;
  const sy = 116 + Math.sin(Math.PI + frac * Math.PI) * 44;
  ctx.fillStyle = "#ffd166";
  ctx.beginPath();
  ctx.arc(sx, sy, 7, 0, Math.PI * 2);
  ctx.fill();
  label(ctx, "06:00", px + pw - 116, 122, 11, "#9fc4b8", "center", 600, "Verdana, sans-serif");
  label(ctx, "19:00 lamps", px + pw - 34, 122, 11, "#9fc4b8", "center", 600, "Verdana, sans-serif");

  // coins, counted catch, creel worth
  const stats = [
    ["COINS", `${g.coins}`, "#ffd166"],
    ["CAUGHT TODAY", `${g.dayCatches.length}`, "#7fd6a4"],
    ["CREEL WORTH", `${creelValue()}`, "#6fc3ff"],
  ];
  stats.forEach(([name, value, color], i) => {
    const bx = px + i * (pw / 3);
    ctx.fillStyle = "rgba(255,246,224,0.07)";
    rr(ctx, bx + (i ? 5 : 0), 142, pw / 3 - (i ? 5 : 0), 62, 11);
    ctx.fill();
    label(ctx, name, bx + pw / 6 + (i ? 2 : 0), 160, 11, "#9fc4b8", "center", 800, "Verdana, sans-serif");
    label(ctx, value, bx + pw / 6 + (i ? 2 : 0), 186, 27, color, "center", 800, "Verdana, sans-serif");
  });

  // spots
  label(ctx, "FISHING SPOT", px, 228, 12, "#9fc4b8", "left", 800, "Verdana, sans-serif");
  SPOTS.forEach((spot, i) => {
    button(px + i * (pw / 3 + 2), 240, pw / 3 - 4, 36, `${i + 1} ${spot.short}`,
      () => travelTo(i), { active: g.spot === i, size: 15 });
  });

  // today's log: recent catches with values
  label(ctx, "TODAY'S CATCH LOG", px, 300, 12, "#9fc4b8", "left", 800, "Verdana, sans-serif");
  label(ctx, `day worth ${dayValue()} coins`, px + pw, 300, 13, "#ffe9a8", "right", 700, "Verdana, sans-serif");
  ctx.fillStyle = "rgba(255,246,224,0.06)";
  rr(ctx, px, 312, pw, 168, 12);
  ctx.fill();
  if (g.dayCatches.length === 0) {
    label(ctx, "Nothing yet — the first cast is", px + pw / 2, 372, 16, "#cfe0d4", "center", 600);
    label(ctx, "always the luckiest.", px + pw / 2, 396, 16, "#cfe0d4", "center", 600);
  } else {
    const recent = g.dayCatches.slice(-5).reverse();
    recent.forEach((c, i) => {
      const y = 338 + i * 30;
      drawFish(ctx, c.species, px + 34, y, 46, 0, false, 1, t + i);
      label(ctx, c.species.name, px + 68, y - 7, 15, "#f6ecd4", "left", 700);
      label(ctx, `${c.kg.toFixed(2)} kg · ${Math.round(c.cm)} cm · ${c.at}`, px + 68, y + 10, 12, "#9fc4b8", "left", 600, "Verdana, sans-serif");
      label(ctx, `${c.value}`, px + pw - 14, y, 17, RARITIES[c.species.rarity].color, "right", 800, "Verdana, sans-serif");
    });
  }

  // logbook progress + gear summary
  label(ctx, `LOGBOOK  ${speciesSeen()} / ${SPECIES.length} species`, px, 504, 12, "#9fc4b8", "left", 800, "Verdana, sans-serif");
  meter(px, 516, pw, 12, speciesSeen() / SPECIES.length, "#c99aff");
  const gearText = GEAR.map((track) => `${track.name} ${"●".repeat(g.gear[track.id])}${"○".repeat(3 - g.gear[track.id])}`).join("   ");
  label(ctx, gearText, px, 546, 13.5, "#cfe0d4", "left", 600, "Verdana, sans-serif");

  button(px, 566, pw / 2 - 5, 46, "SHOP  (B)", () => { g.overlay = g.overlay === "shop" ? null : "shop"; }, { primary: true, size: 16 });
  button(px + pw / 2 + 5, 566, pw / 2 - 5, 46, "LOGBOOK  (L)", () => { g.overlay = g.overlay === "log" ? null : "log"; }, { size: 16 });
  button(px, 622, pw / 2 - 5, 40, "HOW TO PLAY  (H)", () => { g.overlay = g.overlay === "help" ? null : "help"; }, { size: 13 });
  button(px + pw / 2 + 5, 622, pw / 2 - 5, 40, isMuted() ? "SOUND OFF  (M)" : "SOUND ON  (M)",
    () => { ensureAudio(); toggleMute(); }, { size: 13 });

  if (g.toastT > 0 && g.toast) {
    ctx.fillStyle = "rgba(46,125,107,0.92)";
    rr(ctx, px, H - 46, pw, 34, 10);
    ctx.fill();
    label(ctx, g.toast, px + pw / 2, H - 28, 14.5, "#ffffff", "center", 700, "Verdana, sans-serif");
  }
}

function overlayCard(w, h) {
  ctx.fillStyle = "rgba(6,20,28,0.55)";
  ctx.fillRect(0, 0, SCENE_W, H);
  const x = SCENE_W / 2 - w / 2;
  const y = H / 2 - h / 2;
  ctx.fillStyle = "#fdf6e3";
  rr(ctx, x, y, w, h, 18);
  ctx.fill();
  ctx.strokeStyle = "#c9a45c";
  ctx.lineWidth = 3;
  ctx.stroke();
  return { x, y, w, h };
}

function drawCatchCard(t) {
  const c = g.hooked;
  const sp = c.species;
  const rarity = RARITIES[sp.rarity];
  const { x, y, w } = overlayCard(520, 430);
  label(ctx, c.quality === "PERFECT" ? "PERFECT CATCH!" : "CAUGHT!", x + w / 2, y + 42, 30, "#7a4a16", "center", 800);
  // rarity ribbon
  ctx.fillStyle = rarity.color;
  rr(ctx, x + w / 2 - 86, y + 64, 172, 30, 15);
  ctx.fill();
  label(ctx, `${rarity.name.toUpperCase()}  ${"★".repeat(rarity.stars)}`, x + w / 2, y + 80, 15, "#22303a", "center", 800, "Verdana, sans-serif");
  // the fish, big
  ctx.fillStyle = "rgba(46,125,140,0.14)";
  rr(ctx, x + 36, y + 108, w - 72, 132, 14);
  ctx.fill();
  drawFish(ctx, sp, x + w / 2, y + 174 + Math.sin(t * 2.4) * 3, 300, -0.05, false, 1, t);
  label(ctx, sp.name, x + w / 2, y + 272, 30, "#22303a", "center", 800);
  label(ctx, sp.blurb, x + w / 2, y + 300, 15.5, "#5c6a62", "center", 600);
  const stats = [
    [`${c.kg.toFixed(2)} kg`, "weight"],
    [`${Math.round(c.cm)} cm`, "length"],
    [`${c.value} coins`, c.trophy ? "TROPHY value" : "value"],
    [`#${g.dayCatches.length} today`, "counted"],
  ];
  stats.forEach(([value, name], i) => {
    const bx = x + 36 + i * ((w - 72) / 4);
    ctx.fillStyle = "rgba(201,164,92,0.16)";
    rr(ctx, bx + 3, y + 322, (w - 72) / 4 - 6, 56, 10);
    ctx.fill();
    label(ctx, value, bx + (w - 72) / 8, y + 342, 17, "#7a4a16", "center", 800, "Verdana, sans-serif");
    label(ctx, name, bx + (w - 72) / 8, y + 364, 12, "#8a7a58", "center", 600, "Verdana, sans-serif");
  });
  label(ctx, `Creel now holds ${g.creel.length} fish worth ${creelValue()} coins · SPACE to cast again`,
    x + w / 2, y + 404, 15, "#5c6a62", "center", 700, "Verdana, sans-serif");
}

function drawShop(t) {
  const { x, y, w, h } = overlayCard(640, 560);
  label(ctx, "THE LANTERN SHOP", x + w / 2, y + 40, 29, "#7a4a16", "center", 800);
  label(ctx, `Coins ${g.coins} · creel ${g.creel.length} fish worth ${creelValue()} coins`,
    x + w / 2, y + 70, 16, "#5c6a62", "center", 700, "Verdana, sans-serif");
  button(x + 36, y + 88, w - 72, 48,
    g.creel.length ? `SELL THE CREEL  ·  +${creelValue()} coins` : "CREEL IS EMPTY — GO FISH",
    () => sellCreel(), { primary: g.creel.length > 0, size: 17 });
  GEAR.forEach((track, i) => {
    const gy = y + 154 + i * 88;
    const tier = g.gear[track.id];
    ctx.fillStyle = "rgba(201,164,92,0.13)";
    rr(ctx, x + 36, gy, w - 72, 78, 12);
    ctx.fill();
    label(ctx, `${track.name}: ${track.tiers[tier]}`, x + 56, gy + 24, 19, "#22303a", "left", 800);
    label(ctx, track.blurb, x + 56, gy + 50, 14, "#5c6a62", "left", 600, "Verdana, sans-serif");
    for (let p = 0; p < 3; p++) {
      ctx.fillStyle = p < tier ? "#e8a34c" : "rgba(92,106,98,0.3)";
      ctx.beginPath();
      ctx.arc(x + w - 196 + p * 22, gy + 24, 7, 0, Math.PI * 2);
      ctx.fill();
    }
    if (tier < 3) {
      button(x + w - 168, gy + 38, 132, 34, `BUY · ${track.prices[tier]}`,
        () => buyGear(track.id), { primary: g.coins >= track.prices[tier], size: 14 });
    } else {
      label(ctx, "BEST IN CLASS", x + w - 102, gy + 55, 13, "#7a4a16", "center", 800, "Verdana, sans-serif");
    }
  });
  label(ctx, "Esc / B to close — the fish will not wait forever", x + w / 2, y + h - 24, 14, "#8a7a58", "center", 600, "Verdana, sans-serif");
  void t;
}

function drawLog(t) {
  const { x, y, w, h } = overlayCard(700, 580);
  label(ctx, "THE LOGBOOK", x + w / 2, y + 38, 29, "#7a4a16", "center", 800);
  label(ctx, `${speciesSeen()} of ${SPECIES.length} species found · today ${g.dayCatches.length} fish worth ${dayValue()} coins`,
    x + w / 2, y + 66, 15.5, "#5c6a62", "center", 700, "Verdana, sans-serif");
  const cols = 3;
  const cellW = (w - 64) / cols;
  const cellH = 104;
  SPECIES.forEach((sp, i) => {
    const cx = x + 32 + (i % cols) * cellW;
    const cy = y + 86 + Math.floor(i / cols) * cellH;
    const entry = g.log[sp.id];
    ctx.fillStyle = entry ? "rgba(201,164,92,0.14)" : "rgba(92,106,98,0.10)";
    rr(ctx, cx + 4, cy, cellW - 8, cellH - 10, 11);
    ctx.fill();
    if (entry) {
      drawFish(ctx, sp, cx + cellW / 2, cy + 34, 118, 0, false, 1, t + i * 0.7);
      label(ctx, sp.name, cx + cellW / 2, cy + 66, 15.5, "#22303a", "center", 800);
      label(ctx, `×${entry.count} · best ${entry.bestKg.toFixed(2)} kg`, cx + cellW / 2, cy + 84, 12.5,
        RARITIES[sp.rarity].color === "#b9c9c2" ? "#5c6a62" : "#7a4a16", "center", 700, "Verdana, sans-serif");
    } else {
      ctx.fillStyle = "rgba(34,48,58,0.35)";
      ctx.beginPath();
      ctx.ellipse(cx + cellW / 2, cy + 34, 46, 13, 0, 0, Math.PI * 2);
      ctx.fill();
      label(ctx, "? ? ?", cx + cellW / 2, cy + 34, 18, "#fdf6e3", "center", 800, "Verdana, sans-serif");
      label(ctx, `${RARITIES[sp.rarity].name} · ${SPOTS[sp.spots[0]].short} · ${["shallow", "mid", "deep"][sp.depth]}`,
        cx + cellW / 2, cy + 66, 13, "#5c6a62", "center", 700, "Verdana, sans-serif");
      label(ctx, `feeds ${sp.hours[0]}:00–${sp.hours[1]}:00`, cx + cellW / 2, cy + 84, 12.5, "#8a7a58", "center", 600, "Verdana, sans-serif");
    }
  });
  label(ctx, "Esc / L to close", x + w / 2, y + h - 20, 14, "#8a7a58", "center", 600, "Verdana, sans-serif");
}

function drawHelp() {
  const { x, y, w, h } = overlayCard(620, 520);
  label(ctx, "HOW TO FISH", x + w / 2, y + 42, 29, "#7a4a16", "center", 800);
  const lines = [
    ["Aim", "← → or move the mouse across the water"],
    ["Cast", "Hold SPACE / mouse to charge, release to throw"],
    ["Depth", "Full power = deep water = rarer, heavier fish"],
    ["Bite", "A nibble wiggles; a bite DIVES with a ! — strike then"],
    ["Strike", "SPACE the instant the bobber goes under"],
    ["Fight", "Hold to reel in the calm; RELEASE through a surge"],
    ["Tension", "Red meter for too long snaps the line. Read the fish"],
    ["Spots", "1 Pier · 2 Reed Cove · 3 Deep Channel (travel costs time)"],
    ["Shop", "B — sell the creel, upgrade rod / line / lure / lamp"],
    ["Logbook", "L — every species, where and when it feeds"],
    ["Day", "06:00–19:00. Dusk brings the legendary fish out"],
  ];
  lines.forEach(([key, text], i) => {
    const ly = y + 92 + i * 36;
    label(ctx, key, x + 52, ly, 17, "#7a4a16", "left", 800);
    label(ctx, text, x + 150, ly, 16, "#33424a", "left", 600, "Verdana, sans-serif");
  });
  label(ctx, "Esc / H to close · M for sound", x + w / 2, y + h - 26, 14, "#8a7a58", "center", 600, "Verdana, sans-serif");
}

function dayGrade() {
  const v = dayValue();
  if (v >= 420) return ["S", "A day they will sing about at the pier."];
  if (v >= 260) return ["A", "A fine, full creel. The shopkeeper bows."];
  if (v >= 150) return ["B", "A respectable day on the water."];
  if (v >= 70) return ["C", "Supper is sorted, at least."];
  return ["D", "The fish won today. Tomorrow, then."];
}

function drawDayEnd(t) {
  const { x, y, w, h } = overlayCard(600, 540);
  const [grade, verdict] = dayGrade();
  label(ctx, `DAY ${g.day} — THE LAMPS ARE LIT`, x + w / 2, y + 44, 27, "#7a4a16", "center", 800);
  label(ctx, verdict, x + w / 2, y + 76, 16, "#5c6a62", "center", 600);
  ctx.fillStyle = "#e8a34c";
  ctx.beginPath();
  ctx.arc(x + w / 2, y + 152, 52, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = "#b57f24";
  ctx.lineWidth = 4;
  ctx.stroke();
  label(ctx, grade, x + w / 2, y + 156, 58, "#5c3a08", "center", 900, "Verdana, sans-serif");
  const rows = [
    ["Fish caught", `${g.dayCatches.length}`],
    ["Day's catch worth", `${dayValue()} coins`],
    ["Best fish", g.bestToday ? `${g.bestToday.species.name} · ${g.bestToday.kg.toFixed(2)} kg · ${g.bestToday.value} coins` : "—"],
    ["Species in logbook", `${speciesSeen()} / ${SPECIES.length}`],
    ["Perfect strikes", `${g.perfects}`],
    ["Coins in purse", `${g.coins}`],
  ];
  rows.forEach(([name, value], i) => {
    const ry = y + 240 + i * 34;
    label(ctx, name, x + 64, ry, 16.5, "#5c6a62", "left", 700, "Verdana, sans-serif");
    label(ctx, value, x + w - 64, ry, 16.5, "#22303a", "right", 800, "Verdana, sans-serif");
  });
  if (g.bestToday) drawFish(ctx, g.bestToday.species, x + w / 2, y + 224, 150, 0, false, 1, t);
  button(x + w / 2 - 150, y + h - 74, 300, 50, `START DAY ${g.day + 1}  (Enter)`,
    () => nextDay(), { primary: true, size: 17 });
}

// ---------- input ---------------------------------------------------------------
function press() {
  ensureAudio();
  if (g.overlay) return;
  if (g.state === "idle") startCharge();
  else if (g.state === "waiting" || g.state === "bite") strike();
  else if (g.state === "fighting") g.reeling = true;
  else if (g.state === "caught") {
    g.hooked = null;
    g.state = g.minutes >= DAY_END ? "dayend" : "idle";
    if (g.state === "dayend") sfx.dayEnd();
  }
}
function release() {
  if (g.state === "charging") releaseCast();
  g.reeling = false;
}

window.addEventListener("keydown", (e) => {
  if (e.repeat) return;
  const key = e.key.toLowerCase();
  if (key === " " || key === "enter") {
    e.preventDefault();
    if (g.state === "dayend" && key === "enter") { nextDay(); return; }
    if (!g.held) { g.held = true; press(); }
  } else if (key === "arrowleft" || key === "a") g.aim = Math.max(0, g.aim - 0.09);
  else if (key === "arrowright" || key === "d") g.aim = Math.min(1, g.aim + 0.09);
  else if (key === "1" || key === "2" || key === "3") travelTo(Number(key) - 1);
  else if (key === "b") g.overlay = g.overlay === "shop" ? null : "shop";
  else if (key === "l") g.overlay = g.overlay === "log" ? null : "log";
  else if (key === "h") g.overlay = g.overlay === "help" ? null : "help";
  else if (key === "m") { ensureAudio(); toggleMute(); }
  else if (key === "escape") g.overlay = null;
});
window.addEventListener("keyup", (e) => {
  if (e.key === " ") {
    g.held = false;
    release();
  }
});

function canvasPoint(e) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: (e.clientX - rect.left) / rect.width * W,
    y: (e.clientY - rect.top) / rect.height * H,
  };
}
canvas.addEventListener("mousemove", (e) => {
  const p = canvasPoint(e);
  if (p.x < SCENE_W && (g.state === "idle" || g.state === "charging")) {
    g.aim = Math.max(0, Math.min(1, (p.x - 330) / (SCENE_W - 400)));
  }
});
canvas.addEventListener("mousedown", (e) => {
  const p = canvasPoint(e);
  for (const b of [...g.buttons].reverse()) {
    if (p.x >= b.x && p.x <= b.x + b.w && p.y >= b.y && p.y <= b.y + b.h) {
      ensureAudio();
      b.action();
      return;
    }
  }
  if (p.x < SCENE_W && !g.held) {
    g.held = true;
    press();
  }
});
window.addEventListener("mouseup", () => {
  if (g.held) {
    g.held = false;
    release();
  }
});

// ---------- seeded showcase scenes (real renders for screenshots) --------------
function seedDay() {
  const haul = [
    ["perch", 0.82, 27, 11, "07:42"], ["sprat", 0.24, 14, 4, "08:05"],
    ["bream", 1.9, 41, 24, "09:31"], ["trout", 1.35, 44, 31, "10:12"],
    ["bass", 2.4, 52, 44, "11:48"], ["koi", 2.9, 63, 96, "17:26"],
  ];
  for (const [id, kg, cm, value, at] of haul) {
    const c = { species: speciesById(id), kg, cm, value, quality: "GOOD", trophy: false, at };
    g.creel.push(c);
    g.dayCatches.push(c);
    g.log[id] = { count: (g.log[id]?.count || 0) + 1, bestKg: kg };
    if (!g.bestToday || value > g.bestToday.value) g.bestToday = c;
  }
  g.log.dace = { count: 2, bestKg: 0.41 };
  g.log.catfish = { count: 1, bestKg: 3.8 };
  g.coins = 186;
  g.gear = { rod: 1, line: 1, lure: 1, lamp: 1 };
}

function setupScene(name) {
  seedDay();
  if (name === "cover") {
    // golden hour, a Moonfish leaping on the line, ledger full beside it
    g.minutes = 18 * 60 + 24;
    g.weather = WEATHERS[4];
    g.spot = 0;
    const sp = speciesById("moonfish");
    g.hooked = { species: sp, kg: 1.86, cm: 47, value: 118, quality: "PERFECT", trophy: false, at: "18:24" };
    g.fight = { dist: 11.5, maxDist: 24, tension: 68, stamina: 54, power: 1.45,
      mood: "pull", moodT: 9, leapT: 9, leap: 0.52, dangerT: 0, quality: "PERFECT" };
    g.state = "fighting";
    g.reeling = true;
    say("PERFECT strike! A Moonfish on the line!", 99);
  } else if (name === "bite") {
    g.minutes = 9 * 60 + 18;
    g.weather = WEATHERS[1];
    g.spot = 1;
    g.state = "bite";
    g.bobber = { x: 618, y: WATER_Y + 96, depth: 1, dist: 17 };
    g.biteWindowSpan = 1.1;
    g.biteWindow = 99;
    say("The bobber dives — strike!", 99);
  } else if (name === "catch") {
    g.minutes = 17 * 60 + 42;
    g.weather = WEATHERS[4];
    g.spot = 0;
    const sp = speciesById("koi");
    g.hooked = { species: sp, kg: 3.42, cm: 68, value: 131, quality: "PERFECT", trophy: true, at: "17:42" };
    g.creel.push(g.hooked);
    g.dayCatches.push(g.hooked);
    g.log.koi = { count: 2, bestKg: 3.42 };
    g.bestToday = g.hooked;
    g.state = "caught";
  } else if (name === "shop") {
    g.minutes = 16 * 60 + 5;
    g.weather = WEATHERS[2];
    g.spot = 2;
    g.state = "idle";
    g.overlay = "shop";
    g.aim = 0.72;
  } else if (name === "log") {
    g.minutes = 12 * 60 + 30;
    g.overlay = "log";
  } else if (name === "dayend") {
    g.minutes = DAY_END;
    g.state = "dayend";
  }
  g.messageT = Math.max(g.messageT, 0);
}

const scene = params.get("scene");
if (scene) {
  setupScene(scene);
} else {
  say("Morning mist, calm water. Hold SPACE to charge your first cast.", 5);
}

// ---------- main loop --------------------------------------------------------------
let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  update(dt);
  g.buttons = [];
  const t = g.time;
  ctx.clearRect(0, 0, W, H);
  drawScene(t);
  drawPanel(t);
  if (g.state === "caught" && !g.overlay) drawCatchCard(t);
  if (g.state === "dayend") drawDayEnd(t);
  if (g.overlay === "shop") drawShop(t);
  if (g.overlay === "log") drawLog(t);
  if (g.overlay === "help") drawHelp();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
