#!/usr/bin/env node

// src/cli.mjs
import { readFileSync, writeFileSync, existsSync, mkdirSync, readdirSync } from "node:fs";
import { join as join2, resolve, dirname, relative } from "node:path";

// web/cars.js
var Hatchback = {
  // A compact hatchback with 150 hp: a VW Golf 8 1.5 eTSI DSG as measured by Auto Świat,
  // https://www.auto-swiat.pl/testy/testy-nowych-samochodow/nowy-volkswagen-golf-15-etsi-dsg-kompakt-cyfrowej-ery-test/lhkt4d1
  name: "Hatchback",
  body: "hatch",
  mass: 1436,
  front: 0.6,
  wheelbase: 2.62,
  track: 1.53,
  length: 4.28,
  width: 1.79,
  height: 1.46,
  drive: "fwd",
  grip: 1.279,
  gripSide: 0.79,
  scale: 0.986,
  tyre: "225/45 R17",
  kw: 110,
  nm: 250,
  turbo: true,
  idle: 800,
  powerAt: 5500,
  redline: 6400,
  gears: [3.5, 2.09, 1.34, 0.93, 0.7178, 0.6, 0.5],
  final: 4.4,
  shift: 0.12,
  cd: 0.244,
  area: 2.21,
  real: { to50: 3.2, to100: 8.4, to130: 13.2, top: 224, stop100: 34.7 }
};
var Sedan = {
  name: "Sedan",
  body: "sedan",
  mass: 1620,
  front: 0.5,
  wheelbase: 2.85,
  track: 1.58,
  length: 4.71,
  width: 1.83,
  height: 1.44,
  drive: "rwd",
  lsd: 0.15,
  grip: 1.24,
  gripSide: 0.74,
  tyre: "225/45 R18",
  kw: 140,
  nm: 310,
  turbo: true,
  idle: 750,
  powerAt: 5e3,
  redline: 6800,
  gears: [5.25, 3.36, 2.17, 1.72, 1.32, 1, 0.82, 0.64],
  final: 2.81,
  shift: 0.12,
  cd: 0.26,
  area: 2.22
};
var Van = {
  name: "Van",
  body: "van",
  mass: 2350,
  front: 0.55,
  wheelbase: 3.4,
  track: 1.73,
  length: 5.6,
  width: 2.02,
  height: 2.45,
  comHeight: 0.86,
  drive: "fwd",
  grip: 1.08,
  tyre: "215/75 R16",
  kw: 103,
  nm: 340,
  turbo: true,
  idle: 800,
  powerAt: 3600,
  redline: 4600,
  gears: [3.9, 2.1, 1.3, 0.92, 0.72, 0.6],
  final: 4.3,
  shift: 0.35,
  cd: 0.33,
  area: 4.2
};
var Tiny = {
  // A rear-engined city car from the seventies. No electronics, thin tyres.
  name: "Tiny",
  body: "hatch",
  mass: 675,
  front: 0.42,
  wheelbase: 1.84,
  track: 1.17,
  length: 3.05,
  width: 1.38,
  height: 1.34,
  comHeight: 0.5,
  drive: "rwd",
  grip: 0.92,
  tyre: "135/80 R12",
  kw: 17.7,
  nm: 42,
  idle: 850,
  powerAt: 4500,
  redline: 5400,
  gears: [3.25, 2.07, 1.3, 0.87],
  final: 4.33,
  shift: 0.45,
  cd: 0.42,
  area: 1.55,
  abs: false,
  tc: false,
  esc: false,
  airbag: false,
  crushFront: 0.75
};
var cars = { Hatchback, Sedan, Van, Tiny };

// web/vec.js
var V = (x = 0, y = 0, z = 0) => ({ x, y, z });
var add = (a, b) => V(a.x + b.x, a.y + b.y, a.z + b.z);
var sub = (a, b) => V(a.x - b.x, a.y - b.y, a.z - b.z);
var mul = (a, k) => V(a.x * k, a.y * k, a.z * k);
var dot = (a, b) => a.x * b.x + a.y * b.y + a.z * b.z;
var cross = (a, b) => V(a.y * b.z - a.z * b.y, a.z * b.x - a.x * b.z, a.x * b.y - a.y * b.x);
var len = (a) => Math.sqrt(a.x * a.x + a.y * a.y + a.z * a.z);
var unit = (a) => mul(a, 1 / len(a));
var clamp = (v, lo, hi) => Math.min(Math.max(v, lo), hi);
var turn = (b, l) => V(b.x.x * l.x + b.y.x * l.y + b.z.x * l.z, b.x.y * l.x + b.y.y * l.y + b.z.y * l.z, b.x.z * l.x + b.y.z * l.y + b.z.z * l.z);

// web/spec.js
var G = 9.81;
var RPM = 9.5493;
function tyre(size) {
  const m = /^(\d+)\/(\d+)\s*[ZR]+\s*(\d+)$/.exec(size);
  if (!m) throw new Error(`Write the tyre size like 225/45 R17, not "${size}".`);
  const width = m[1] / 1e3;
  return [m[3] * 0.0127 + width * m[2] / 100, width];
}
function curve(k) {
  if (k.torqueCurve) return k.torqueCurve;
  const red = k.redline, watts = k.kw * 1e3, full = watts / k.nm * RPM;
  if (k.electric) return [[1, k.nm], [full, k.nm], ...[1, 2, 3, 4, 5, 6].map((i) => {
    const n2 = full + (red - full) * i / 6;
    return [n2, watts * (1 - 0.1 * i / 6) / n2 * RPM];
  })];
  const at = k.powerAt ?? red * 0.88;
  if (k.turbo) {
    const from = Math.max(k.idle * 1.8, 1500), top = Math.max(at, full + 100);
    return [[k.idle, k.nm * 0.5], [from, k.nm], [Math.max(from + 200, Math.min(full, at)), k.nm], [top, watts / top * RPM], [red, watts / red * RPM * 0.92]];
  }
  const peak = k.torqueAt ?? red * 0.62;
  return [[k.idle, k.nm * 0.66], [peak * 0.55, k.nm * 0.88], [peak, k.nm], [at, watts / at * RPM], [red, watts / red * RPM * 0.9]];
}
var limits = { mass: [300, 4e4], wheelbase: [1.4, 7], track: [0.9, 2.6], length: [2, 13], width: [1.1, 2.6], height: [0.9, 4], kw: [5, 1500], nm: [20, 3e3], redline: [1500, 25e3], final: [0.5, 20] };
function checkCard(k) {
  if (typeof k?.tyre !== "string") return "tyre is missing or not a string.";
  if (!Array.isArray(k.gears) || !k.gears.length) return "A car needs at least one gear.";
  for (const [name2, [lo, hi]] of Object.entries(limits)) if (!(typeof k[name2] === "number" && k[name2] >= lo && k[name2] <= hi)) return `${name2} is ${k[name2]}. It has to lie between ${lo} and ${hi}. Lengths are in metres, mass in kilograms.`;
  if (k.wheelbase >= k.length) return "The wheelbase has to be shorter than the car.";
  if (k.drive !== void 0 && !["fwd", "rwd", "awd"].includes(k.drive)) return "drive is fwd, rwd or awd.";
  return null;
}
function deriveSpec(k) {
  const problem = checkCard(k);
  if (problem) throw new Error(`${k?.name ?? "Car"}: ${problem}`);
  const [radius, width] = tyre(k.tyre), share = k.front ?? 0.55, L = k.wheelbase, up = k.comHeight ?? clamp(k.height * 0.37, 0.4, 1.4);
  const zf = -L * (1 - share), zr = L * share, m = k.mass, hub = 32 + 20 * radius, grip = k.grip ?? 1.02, travel = k.travel ?? 0.09, electric = k.electric === true;
  const stiffness = k.tyreStiffness ?? 23e4, drive = k.drive ?? "fwd";
  const axle = (front2) => {
    const load = m * G * (front2 ? share : 1 - share) / 2, hz = (k.ride ?? 1.35) * (front2 ? 1 : 1.12), sprung = load / G - hub, spring = sprung * (2 * Math.PI * hz) ** 2, critical = 2 * Math.sqrt(spring * sprung), rest = 0.45;
    return {
      track: k.track,
      z: front2 ? zf : zr,
      mount: radius - load / stiffness - up + rest,
      rest,
      free: rest + sprung * G / spring,
      longest: rest + travel,
      shortest: rest - travel,
      spring,
      bump: critical * 0.24,
      rebound: critical * 0.42,
      bar: spring * (front2 ? k.barFront ?? 0.55 : k.barRear ?? (drive === "fwd" ? 0.7 : 0.3)),
      load,
      camber: 0.012,
      link: 0.12 * up,
      brake: 0
    };
  };
  const front = axle(true), rear = axle(false), shift = m * G * 1.1 * up / L / 2;
  front.brake = (front.load + shift) * grip * 1.35 * radius;
  rear.brake = Math.max(rear.load - shift, rear.load * 0.3) * grip * 1.35 * radius;
  const split = drive === "fwd" ? 1 : drive === "rwd" ? 0 : k.split ?? 0.4, torque = curve(k), peak = Math.max(...torque.map((t) => t[1])), lsd = k.lsd ?? 0, locks = [];
  if (split > 0) locks.push([0, 1, 15, drive === "fwd" ? lsd : lsd * 0.5]);
  if (split < 1) locks.push([2, 3, 15, lsd]);
  if (drive === "awd") locks.push([0, 2, 60, 0.12], [1, 3, 60, 0.12]);
  const v56 = 56 / 3.6, zone2 = (depth2, at, start) => {
    const base = start * m * G;
    return { depth: depth2, base, rate: Math.max(2e5, 2 * (0.5 * m * v56 * v56 - base * at) / (at * at)) };
  };
  const overhang = k.overhang ?? (k.length - L) * 0.47, size = Math.min(k.length / 4.3, 1.2);
  return {
    name: k.name ?? "Car",
    card: k,
    mass: m,
    wheelbase: L,
    comHeight: up,
    inertia: V(0.92 * m * zr * -zf * 1.02, m * zr * -zf * 1.02, m * (0.335 * k.width) ** 2),
    size: V(k.width, k.height, k.length),
    axles: { front, rear },
    tire: { radius, width, grip, slipX: 0.1, slipY: 0.135, sense: 0.09, side: k.gripSide ?? 0.86, load: m * G / 4, stiffness, pressure: 230, mass: hub, inertia: 0.75 * (hub * 0.5) * radius * radius },
    engine: {
      torque,
      peak,
      idle: electric ? 0 : k.idle ?? 800,
      redline: k.redline,
      launch: k.launch ?? (k.turbo ? 2300 : k.redline * 0.42),
      inertia: electric ? 0.06 : 0.11 + 2e-4 * peak,
      drag: electric ? [peak * 0.12, 0] : [8 + peak * 0.03, 45e-4 * (peak / 200)],
      lag: k.turbo ? 0.35 : 0,
      scale: k.scale ?? 1
    },
    gears: { ratios: k.gears, final: k.final, reverse: k.reverse ?? k.gears[0] * 0.95, shift: k.gears.length === 1 ? 0 : k.shift ?? 0.2, efficiency: k.efficiency ?? (drive === "awd" ? 0.9 : 0.93) },
    locks,
    driven: [split / 2, split / 2, (1 - split) / 2, (1 - split) / 2],
    brakes: { hand: rear.load * 1.25 * grip * radius },
    steer: { lock: (k.lock ?? 35) * Math.PI / 180, rate: (k.steerRate ?? 80) * Math.PI / 180, assist: k.assist ?? 0.55, ackermann: 0.8, calm: 27 },
    aero: { drag: (k.cd ?? 0.31) * (k.area ?? 0.83 * k.width * k.height), front: k.liftFront ?? 0.05, rear: k.liftRear ?? 0.08 },
    aids: { abs: k.abs !== false, tc: k.tc !== false, esc: k.esc !== false },
    crush: {
      width: k.width,
      height: k.height,
      nose: -zf + overhang,
      tail: k.length - L - overhang + zr,
      low: 0.5 - up,
      high: 0.82 - up,
      cellUp: 0.18 + k.height * 0.31 - up + 0.05,
      front: zone2((k.crushFront ?? 0.9) * size, k.crush56 ?? 0.6, 7),
      rear: zone2(0.75 * size, 0.65, 5),
      side: { depth: 0.24, base: 9 * m * G, rate: 11e5 }
    }
  };
}

// web/tire.js
var surf = (grip, slide, rolling, soft, rough, wet) => ({ grip, slide, rolling, soft, rough, wet });
var asphalt = surf(1, 0.82, 0.013, 1, 0, 0.72);
var slab = surf(0.97, 0.82, 0.013, 1, 1e-3, 0.75);
var cobble = surf(0.8, 0.85, 0.017, 1.1, 8e-3, 0.6);
var gravel = surf(0.7, 0.92, 0.03, 2, 0.01, 0.9);
var earth = surf(0.75, 0.93, 0.05, 1.8, 0.012, 0.65);
var grass = surf(0.55, 0.9, 0.07, 2, 0.012, 0.55);
var sand = surf(0.5, 0.97, 0.2, 3, 0.012, 1.1);
var snow = surf(0.24, 0.8, 0.025, 1.8, 4e-3, 0.8);
var ice = surf(0.12, 0.7, 0.014, 1, 0, 0.6);
var smooth = surf(0.75, 0.8, 0.013, 1, 0, 0.5);
var Surfaces = {
  Asphalt: asphalt,
  Concrete: slab,
  Pavement: slab,
  Limestone: slab,
  Slate: slab,
  Granite: slab,
  Sandstone: slab,
  Basalt: slab,
  Rock: cobble,
  Cobblestone: cobble,
  Brick: cobble,
  Pebble: gravel,
  Ground: earth,
  Mud: surf(0.4, 0.95, 0.15, 2.5, 0.015, 0.8),
  Grass: grass,
  LeafyGrass: grass,
  Sand: sand,
  Salt: sand,
  Snow: snow,
  Ice: ice,
  Glacier: ice,
  Metal: smooth,
  DiamondPlate: smooth,
  CorrodedMetal: smooth,
  Wood: smooth,
  WoodPlanks: smooth,
  Glass: surf(0.6, 0.8, 0.013, 1, 0, 0.3)
};
var surface = (name2) => Object.hasOwn(Surfaces, name2 ?? "") ? Surfaces[name2] : asphalt;
var curves = /* @__PURE__ */ new Map();
function curveOf(slide) {
  let k = curves.get(slide);
  if (!k) {
    const c = 2 - 2 / Math.PI * Math.asin(clamp(slide, 0.05, 0.999)), b = 2.3 / c, y = Math.tan(Math.PI / (2 * c));
    curves.set(slide, k = { b, c, e: (b - y) / (b - Math.atan(b)) });
  }
  return k;
}
function shape(slide, s) {
  const k = curveOf(slide), x = k.b * s;
  return Math.sin(k.c * Math.atan(x - k.e * (x - Math.atan(x))));
}
var newTire = () => ({ ux: 0, uy: 0, slip: 0, fx: 0, fy: 0, peakX: 0 });
function wetness(s, water, speed, pressure) {
  if (water <= 0) return 1;
  const wet = 1 + (s.wet - 1) * Math.min(water / 0.5, 1), float = 6.36 * Math.sqrt(pressure) / 3.6, depth2 = clamp((water - 2) / 3, 0, 1);
  return wet * (1 - depth2 * 0.85 * clamp((speed - float * 0.75) / (float * 0.4), 0, 1));
}
var RELAX_X = 0.15;
var RELAX_Y = 0.35;
function stepTire(t, k, s, mu, vx, vy, tread, fz, camber, dt) {
  if (fz <= 0) {
    t.ux = t.uy = t.slip = t.fx = t.fy = 0;
    return;
  }
  const roll = Math.abs(vx), load = fz / k.load, px = k.slipX * s.soft, py = k.slipY * s.soft * (0.8 + 0.2 * Math.min(load, 2.5)), vsx = vx - tread;
  t.ux = (t.ux - vsx * dt) / (1 + roll * dt / RELAX_X);
  t.uy = (t.uy - vy * dt) / (1 + roll * dt / RELAX_Y);
  let x = t.ux / RELAX_X / px, y = t.uy / RELAX_Y / py, slip = Math.sqrt(x * x + y * y);
  if (slip > 5) {
    const q = 5 / slip;
    t.ux *= q;
    t.uy *= q;
    x *= q;
    y *= q;
    slip = 5;
  }
  const slow = Math.max(0, 1 - roll / 3);
  if (slow > 0) {
    x -= 0.012 * slow * vsx / px;
    y -= 0.012 * slow * vy / py;
    slip = Math.sqrt(x * x + y * y);
  }
  const most = mu * clamp(1 - k.sense * (load - 1), 0.55, 1.12) * fz;
  t.slip = slip;
  t.peakX = px;
  if (slip < 1e-6) t.fx = t.fy = 0;
  else {
    const f = most * shape(s.slide, slip) / slip;
    t.fx = f * x;
    t.fy = f * y * k.side;
  }
  t.fy += camber * fz * Math.min(mu, 1);
}

// web/crush.js
function zone(name2, axis, side, face, depth2, width, base, rate, spots) {
  const sum = spots.reduce((n2, s) => n2 + s[2], 0);
  const columns = spots.map(([across, up, share]) => ({ at: add(add(mul(axis, face), mul(side, across * width)), V(0, up, 0)), across: across * width, up, share: share / sum, peak: 0, bent: 0, force: 0 }));
  return { name: name2, axis, side, face, depth: depth2, base, rate, columns };
}
function newCrush(k) {
  const x = V(1), y = V(0, 1), z = V(0, 0, 1);
  const face = [-0.42, -0.21, 0, 0.21, 0.42].flatMap((a) => [[a, k.low, 0.75], [a, k.high, 0.25]]);
  const flank = [-0.4, -0.13, 0.13, 0.4].flatMap((a) => [[a, k.low, 0.6], [a, k.high, 0.4]]);
  const half = k.width / 2 - k.side.depth, front = k.nose - k.front.depth, rear = k.tail - k.rear.depth;
  const zones = [
    zone("front", mul(z, -1), x, front, k.front.depth, k.width, k.front.base, k.front.rate, face),
    zone("rear", z, x, rear, k.rear.depth, k.width, k.rear.base, k.rear.rate, face),
    zone("right", x, z, half, k.side.depth, front + rear, k.side.base, k.side.rate, flank),
    zone("left", mul(x, -1), z, half, k.side.depth, front + rear, k.side.base, k.side.rate, flank)
  ];
  const mid = mul(z, (rear - front) / 2);
  for (const q of zones.slice(2)) for (const c of q.columns) c.at = add(c.at, mid);
  return { zones, cell: V(half * 2, k.height * 0.62, front + rear), middle: add(mid, mul(y, k.cellUp)), hardest: 0, worst: 0 };
}
var BACK = 8e-3;
function column(z, c, deep) {
  c.peak = Math.max(c.peak, deep);
  const d = c.peak, most = z.base * Math.min(1, d / 0.02) + z.rate * d + Math.max(0, d - z.depth * 0.85) * z.rate * 10;
  c.bent = clamp(d - BACK, c.bent, z.depth);
  return c.share * most * Math.max(0, 1 - (d - deep) / BACK);
}
function mine(z, o, way) {
  if (!o.depth) return way;
  const kb = o.rate ?? z.rate, fb = o.base ?? z.base;
  return clamp((way * kb + fb - z.base) / (z.rate + kb), 0, way);
}
var SPREAD = 1.1;
function stepCrush(s, hits, b, dt) {
  let force = V(), torque = V();
  const way = /* @__PURE__ */ new Map();
  for (const h of hits) {
    const o = h.body;
    if (o.broken) continue;
    const q = s.zones[h.zone], a = turn(b, q.axis), from = add(b.p, turn(b, q.columns[h.column].at)), facing = dot(a, h.normal);
    if (facing > -0.2) continue;
    const free = dot(sub(add(h.point, o.moved ?? V()), from), h.normal) / facing, deep = q.depth + (o.depth ?? 0) - free;
    if (deep > 0) {
      if (!way.has(h.zone)) way.set(h.zone, /* @__PURE__ */ new Map());
      const own2 = mine(q, o, deep);
      h.theirs = Math.max(h.theirs ?? 0, deep - own2);
      way.get(h.zone).set(h.column, { deep: own2, hit: h });
    }
  }
  s.hardest = 0;
  for (const [i, list] of way) {
    const q = s.zones[i], a = turn(b, q.axis);
    for (const c of q.columns) {
      let deep = 0, hit = null;
      for (const [n2, other] of list) {
        const d = other.deep - SPREAD * (Math.abs(q.columns[n2].across - c.across) + 0.6 * Math.abs(q.columns[n2].up - c.up));
        if (d > deep) {
          deep = d;
          hit = other.hit;
        }
      }
      c.force = 0;
      if (!hit) continue;
      const o = hit.body, f = column(q, c, deep);
      if (f <= 0) continue;
      c.force = f;
      s.hardest += f;
      o.force = (o.force ?? 0) + f;
      const arm = add(turn(b, c.at), mul(a, q.depth - deep));
      let slide = sub(add(b.v, cross(b.w, arm)), o.velocity);
      slide = sub(slide, mul(hit.normal, dot(slide, hit.normal)));
      const push = sub(mul(hit.normal, f * Math.max(0.3, -dot(a, hit.normal))), mul(slide, 0.35 * f / (len(slide) + 0.4)));
      force = add(force, push);
      torque = add(torque, cross(arm, push));
      o.impulse = sub(o.impulse ?? V(), mul(push, dt));
      if (o.mass < Infinity) o.velocity = sub(o.velocity, mul(push, dt / o.mass));
    }
  }
  for (const o of new Set(hits.map((h) => h.body))) {
    o.moved = add(o.moved ?? V(), mul(o.velocity, dt));
    if (o.strength && (o.force ?? 0) > o.strength) o.broken = true;
    o.force = 0;
  }
  for (const q of s.zones) for (const c of q.columns) s.worst = Math.max(s.worst, c.bent);
  return [force, torque];
}
function depth(s, name2) {
  let sum = 0, most = 0;
  for (const q of s.zones) if (q.name === name2) for (const c of q.columns) {
    sum += c.bent * c.share;
    most = Math.max(most, c.bent);
  }
  return [sum, most];
}
var writeDents = (s) => s.zones.flatMap((q) => q.columns).map((c) => clamp(Math.floor(c.bent * 100 + 0.5), 0, 255).toString(16).padStart(2, "0")).join("");

// web/occupant.js
var CHEST = 38;
var HEAD = 4.6;
var G2 = 9.81;
var STEP = 1 / 1920;
var WINDOW = 28;
function newOccupant({ belted = true, airbag = true, door = -1 } = {}) {
  return { belted, airbag, door, chest: V(), chestSpeed: V(), head: V(), headSpeed: V(), awake: 0, fired: -1, hic: 0, chestG: 0, headG: 0, trace: [], ejected: null, glass: false };
}
function pad(way, speed, stiff, limit) {
  if (way <= 0) return 0;
  const f = Math.min(stiff * way, limit);
  return speed > 0 ? f : f * 0.15;
}
function track(s, g) {
  const list = s.trace;
  list.push(g);
  if (list.length > WINDOW + 1) list.shift();
  if (g < 20 && s.headG < 20) return;
  let sum = 0;
  for (let i = list.length - 2; i >= 0; i--) {
    sum += (list[i] + list[i + 1]) / 2 * STEP;
    const t = (list.length - 1 - i) * STEP;
    s.hic = Math.max(s.hic, t * (sum / t) ** 2.5);
  }
}
function stepOccupant(s, a, dt, dent = 0) {
  if (len(a) > 3 * G2) s.awake = 0.25;
  if (s.awake <= 0 || s.ejected) return;
  s.awake -= dt;
  if (s.airbag && s.fired < 0 && a.z > 12 * G2) s.fired = 0;
  const steps = Math.max(1, Math.round(dt / STEP)), h = dt / steps;
  for (let n2 = 0; n2 < steps; n2++) {
    if (s.fired >= 0) s.fired += h;
    const bag = s.fired > 0.02, way = -s.chest.z, speed = -s.chestSpeed.z, side = s.chest.x * s.door, sideSpeed = s.chestSpeed.x * s.door;
    let fz = 0, fx = 0;
    if (s.belted) {
      fz += pad(way - 0.01, speed, 11e4, 10500);
      fx -= s.door * (pad(side - 0.03, sideSpeed, 25e3, 3e3) - pad(-side - 0.03, -sideSpeed, 25e3, 3e3));
      if (bag) fz += pad(way - 0.12, speed, 6e4, 6e3);
    } else fz += pad(way, speed, 5e3, 1e3) + pad(way - 0.3, speed, bag ? 95e3 : 16e4, bag ? 19e3 : 17e3);
    fz -= pad(-way, -speed, 8e4, 25e3);
    const gap = Math.max(0.02, 0.13 - dent);
    fx -= s.door * pad(side - gap, sideSpeed, 15e4, 2e4);
    fx += s.door * pad(-side - 0.6, -sideSpeed, 1e5, 15e3);
    const fy = -s.chest.y * 4e4 - s.chestSpeed.y * 900;
    const rel = sub(s.head, s.chest), neck = sub(mul(rel, -(900 + Math.max(0, len(rel) - 0.12) * 14e3)), mul(sub(s.headSpeed, s.chestSpeed), 28));
    let hz = 0, hx = 0;
    const headWay = -s.head.z, headSpeed = -s.headSpeed.z;
    if (bag) hz += pad(headWay - 0.12, headSpeed, 12e3, s.belted ? 2300 : 1600);
    if (headWay > 0.52) {
      if (!s.belted && headSpeed > 11 && !s.glass) s.glass = true;
      hz += pad(headWay - 0.52, headSpeed, 26e4, 9e3);
      if (s.glass && headWay > 0.6 && speed > 5) s.ejected = s.chestSpeed;
    }
    hz -= pad(-headWay - 0.05, -headSpeed, 4e4, 12e3);
    hx -= s.door * pad(s.head.x * s.door - (gap + 0.06), s.headSpeed.x * s.door, 22e4, 14e3);
    const push = sub(V(fx, fy, fz), neck), pull = add(V(hx, 0, hz), neck);
    s.chestSpeed = add(s.chestSpeed, mul(sub(mul(push, 1 / CHEST), a), h));
    s.headSpeed = add(s.headSpeed, mul(sub(mul(pull, 1 / HEAD), a), h));
    s.chest = add(s.chest, mul(s.chestSpeed, h));
    s.head = add(s.head, mul(s.headSpeed, h));
    s.chestG = Math.max(s.chestG, len(push) / CHEST / G2);
    const g = len(pull) / HEAD / G2;
    s.headG = Math.max(s.headG, g);
    track(s, g);
  }
  if (s.awake <= 0) {
    s.chest = V();
    s.chestSpeed = V();
    s.head = V();
    s.headSpeed = V();
    s.trace.length = 0;
    s.fired = -1;
    s.airbag = false;
  }
}

// web/car.js
var G3 = 9.81;
var STEP2 = 1 / 480;
var RPM2 = 9.5493;
var RAYS = [0, 0.6, -0.6];
var sign = Math.sign;
function newCar(spec) {
  const wheels = [0, 1, 2, 3].map((i) => {
    const front = i < 2, left = i % 2 ? 1 : -1, axle = front ? spec.axles.front : spec.axles.rear;
    return { mount: V(left * axle.track / 2, axle.mount, axle.z), front, left, reach: axle.rest, speed: 0, spin: 0, turn: 0, angle: 0, tire: newTire(), load: axle.load, abs: false, heat: 40, flat: false, bent: 0, jam: 0, drive: spec.driven[i], grounded: false, bump: 0, along: 0 };
  });
  return { spec, wheels, crush: newCrush(spec.crush), rpm: spec.engine.idle, gear: 1, shifting: 0, since: 1, wait: 0, throttle: 0, boost: 0, steer: 0, coolant: 1, temp: 90, alive: true, water: 0, gravity: V(0, -G3, 0), accel: V(), travelled: 0, occupants: {}, skid: 0, outside: null };
}
function setSpeed(s, speed) {
  const { tire, gears: box2, engine } = s.spec, turnRate = speed / tire.radius;
  for (const w of s.wheels) {
    w.spin = turnRate;
    w.along = speed;
  }
  if (speed <= 0) return;
  const at = (g) => turnRate * box2.ratios[g - 1] * box2.final * RPM2;
  s.gear = 1;
  while (s.gear < box2.ratios.length && at(s.gear) > engine.redline * 0.45) s.gear++;
  s.rpm = Math.max(engine.idle, at(s.gear));
}
function feelGround(s, b, cast) {
  return s.wheels.map((w) => {
    const axle = w.front ? s.spec.axles.front : s.spec.axles.rear, r = s.spec.tire.radius, top = add(b.p, turn(b, w.mount));
    const down = mul(b.y, -(axle.longest + r + 0.15 + Math.max(0, -dot(b.v, b.y)) / 30));
    let best = Infinity, hit = null;
    for (const part of RAYS) {
      const ahead2 = part * r, h = cast(sub(top, mul(b.z, ahead2)), down);
      if (h && dot(h.normal, b.y) > 0.3) {
        const bottom = h.t - Math.sqrt(r * r - ahead2 * ahead2) + r;
        if (bottom < best) {
          best = bottom;
          hit = h;
        }
      }
    }
    return hit && { point: sub(top, mul(b.y, best)), normal: hit.normal, surface: hit.surface ?? surface(), velocity: hit.velocity };
  });
}
function torqueAt(curve2, rpm) {
  if (rpm <= curve2[0][0]) return curve2[0][1] * Math.max(0, rpm / curve2[0][0]);
  for (let i = 1; i < curve2.length; i++) if (rpm <= curve2[i][0]) {
    const [x0, y0] = curve2[i - 1], [x1, y1] = curve2[i];
    return y0 + (y1 - y0) * (rpm - x0) / (x1 - x0);
  }
  return 0;
}
function ratio(s) {
  const g = s.gear, box2 = s.spec.gears;
  return g === 0 ? 0 : g < 0 ? -box2.reverse * box2.final : box2.ratios[g - 1] * box2.final;
}
function choose(s, speed, want, dt) {
  const e = s.spec.engine, box2 = s.spec.gears, n2 = box2.ratios.length;
  s.since += dt;
  if (s.shifting > 0) {
    s.shifting -= dt;
    return;
  }
  if (s.gear < 1 || n2 < 2 || s.since < 0.35) return;
  const at = (g2) => Math.abs(speed) / s.spec.tire.radius * box2.ratios[g2 - 1] * box2.final * RPM2, calm = e.idle * 2.1 + (e.redline * 0.955 - e.idle * 2.1) * want ** 1.3;
  let g = s.gear;
  if (g < n2 && at(g) > calm) g++;
  else if (g > 1 && at(g) < e.idle * 1.45 + (e.redline * 0.9 - e.idle * 1.45) * want ** 2.2 && at(g - 1) < Math.min(calm * 0.94, e.redline * 0.93)) g--;
  if (g !== s.gear) {
    s.gear = g;
    s.shifting = box2.shift;
    s.since = 0;
  }
}
function steering(s, b, i, speed, dt) {
  const k = s.spec.steer, v = Math.max(Math.abs(speed), 1), useful = s.spec.wheelbase * s.spec.tire.grip * G3 / (v * v) + s.spec.tire.slipY * 1.15;
  let want = clamp(i.steer ?? 0, -1, 1) * Math.min(k.lock, Math.max(useful, 0.035));
  if (speed > 4) {
    const slide = Math.atan2(dot(b.v, b.x) + dot(b.w, b.y) * s.spec.axles.front.z, speed);
    if (Math.abs(slide) > 0.05) want += slide * k.assist;
  }
  s.steer += clamp(clamp(want, -k.lock, k.lock) - s.steer, -k.rate * dt, k.rate * dt);
}
function stepCar(s, start, input, ground, hits, time) {
  const k = s.spec, n2 = Math.max(1, Math.ceil(time / STEP2 - 0.01)), dt = time / n2, b = { ...start }, e = k.engine, box2 = k.gears, r = k.tire.radius, wheels = s.wheels;
  let total = V(), twist = V();
  const fwd = -dot(b.v, b.z), hold = clamp(input.handbrake ?? 0, 0, 1), touching = !!hits?.length;
  let gas = clamp(input.throttle ?? 0, 0, 1), stop2 = clamp(input.brake ?? 0, 0, 1);
  const manual = input.gear !== void 0 && input.gear !== null;
  if (manual) {
    if (input.gear !== s.gear && s.shifting <= 0) {
      s.gear = clamp(Math.round(input.gear), -1, box2.ratios.length);
      s.shifting = box2.shift;
    }
  } else {
    s.wait = stop2 > 0 && gas === 0 && Math.abs(fwd) < 0.4 && hold === 0 ? s.wait + time : 0;
    if (s.wait > 0.35 && s.gear > 0) s.gear = -1;
    else if (gas > 0 && fwd > -0.6 && s.gear < 1) s.gear = 1;
    if (s.gear === -1) [gas, stop2] = [stop2, gas];
    choose(s, fwd, gas, time);
  }
  if (!s.alive) gas = 0;
  if (gas === 0 && stop2 === 0 && Math.abs(fwd) < 0.3 && !manual) stop2 = 0.4;
  steering(s, b, input, fwd, time);
  const gear = ratio(s), I = k.inertia, iw = k.tire.inertia, L = k.wheelbase, esc2 = [0, 0, 0, 0];
  s.skid = 0;
  for (let q = 0; q < n2; q++) {
    let force = V(), torque = V();
    const speed = -dot(b.v, b.z), yaw = dot(b.w, b.y);
    const locked = e.idle === 0 || Math.abs(wheels.reduce((sum, w) => sum + w.drive * w.spin, 0) * gear) * RPM2 >= e.idle * 1.6;
    let cap = Infinity;
    if (k.aids.tc && gear !== 0) {
      cap = 0;
      const heavy = iw + e.inertia * gear * gear / 2, way = sign(gear);
      for (const w of wheels) if (w.drive > 0) cap += Math.max(0, w.tire.fx * way * r + heavy * ((Math.max(w.along * way, 0) * (1 + 0.9 * k.tire.slipX) + 0.35) / r - w.spin * way) / 0.05);
      cap /= Math.abs(gear) * box2.efficiency;
    }
    s.throttle += (gas - s.throttle) * Math.min(1, dt / 0.06);
    s.boost += (s.throttle - s.boost) * Math.min(1, dt / (s.throttle > s.boost ? e.lag : 0.1));
    const rpm = s.rpm, now = s.shifting > 0 || rpm > e.redline ? 0 : s.throttle, drag = e.drag[0] + e.drag[1] * rpm;
    let te;
    if (s.alive) {
      te = Math.min(torqueAt(e.torque, rpm) * (e.lag > 0 ? 0.55 + 0.45 * s.boost : 1) * e.scale * now, locked ? cap : Infinity) - drag * (1 - now);
      if (e.idle > 0 && rpm < e.idle * 1.1) te += (e.idle * 1.1 - rpm) * 0.35;
    } else te = -drag - (rpm > 1 ? 20 : 0);
    esc2.fill(0);
    if (k.aids.esc && speed > 6 && hold === 0) {
      const most = 0.95 * k.tire.grip * G3 / speed, ask = clamp(-speed * s.steer / (L * (1 + (speed / k.steer.calm) ** 2)), -most, most), off = yaw - ask;
      if (Math.abs(off) > 0.09) {
        const press = Math.min((Math.abs(off) - 0.09) * 9e3, 2600);
        if (off * (Math.abs(ask) > 0.02 ? sign(ask) : sign(yaw)) > 0) esc2[yaw > 0 ? 1 : 0] = press;
        else esc2[ask > 0 ? 2 : 3] = press * 0.6;
      }
    }
    const roll = [(wheels[1].reach - wheels[0].reach) * k.axles.front.bar, (wheels[3].reach - wheels[2].reach) * k.axles.rear.bar];
    for (let i = 0; i < 4; i++) {
      const w = wheels[i], axle = w.front ? k.axles.front : k.axles.rear, arm = turn(b, w.mount), g = ground[i], tire = w.tire, radius = w.flat ? r * 0.75 : r, m = k.tire.mass;
      let angle = w.bent;
      if (w.front && s.steer !== 0) {
        const t2 = Math.tan(s.steer);
        angle += Math.atan(L * t2 / (L + k.steer.ackermann * w.left * -t2 * axle.track / 2));
      }
      w.angle = angle;
      let away = Infinity, up = 1;
      const moving = g?.velocity ?? V();
      if (g) {
        up = dot(b.y, g.normal);
        if (up > 0.2) away = dot(sub(add(b.p, arm), g.point), g.normal) / up - radius;
      }
      if (g && g.surface.rough > 0) {
        w.bump = g.surface.rough * (Math.sin(s.travelled * 9.7 + (i + 1) * 2.1) + 0.6 * Math.sin(s.travelled * 23.3 + (i + 1) * 4.3)) * 0.5;
        away -= w.bump;
      }
      const squeeze = w.reach - away;
      let fz = 0;
      if (g && squeeze > 0) fz = Math.max(0, k.tire.stiffness * squeeze + 350 * (w.speed - dot(sub(add(b.v, cross(b.w, arm)), moving), g.normal) / up));
      const damp = (w.speed < 0 ? axle.bump : axle.rebound) / (1 + Math.abs(w.speed) * 0.35), short = axle.shortest + 0.02 - w.reach;
      let fs = Math.max(0, axle.spring * (axle.free - w.reach)) + (w.front ? roll[0] : roll[1]) * -w.left;
      if (short > 0) fs += (short * 9e4 + short * short * 15e5) * (w.speed > 0 ? 0.3 : 1);
      w.speed += (fs + m * G3 - fz * up) / m * dt;
      w.speed /= 1 + damp * dt / m;
      fs -= damp * w.speed;
      w.reach += w.speed * dt;
      if (w.reach > axle.longest) {
        w.reach = axle.longest;
        w.speed = Math.min(0, w.speed);
        if (fz === 0) fs = 0;
      } else if (w.reach < axle.shortest - 0.03) {
        w.reach = axle.shortest - 0.03;
        w.speed = Math.max(0, w.speed);
      }
      const push = mul(b.y, fs + (fz > 0 ? m * G3 : 0));
      force = add(force, push);
      torque = add(torque, cross(arm, push));
      w.load = fz;
      w.grounded = fz > 0;
      let vx = 0;
      const rolling = r - clamp(squeeze, 0, 0.05) / 3;
      if (g && fz > 0) {
        let ahead2 = add(mul(b.z, -Math.cos(angle)), mul(b.x, Math.sin(angle)));
        ahead2 = unit(sub(ahead2, mul(g.normal, dot(ahead2, g.normal))));
        const right = cross(ahead2, g.normal), v = sub(add(b.v, cross(b.w, sub(arm, mul(b.y, w.reach + radius)))), moving);
        vx = dot(v, ahead2);
        const mu = k.tire.grip * g.surface.grip * wetness(g.surface, s.water, Math.abs(vx), k.tire.pressure) * (w.flat ? 0.45 : 1);
        stepTire(tire, k.tire, g.surface, mu, vx, dot(v, right), w.spin * rolling, fz, -w.left * axle.camber, dt);
        const f = add(mul(ahead2, tire.fx), mul(right, tire.fy));
        force = add(force, f);
        torque = add(torque, cross(sub(arm, mul(b.y, w.reach + radius - axle.link)), f));
        if (tire.slip > 1.6 && Math.abs(vx) + Math.abs(w.spin * r) > 2) s.skid = Math.max(s.skid, Math.min(1, (tire.slip - 1.6) / 2));
      } else stepTire(tire, k.tire, surface(), 0, 0, 0, 0, 0, 0, dt);
      w.spin -= tire.fx * rolling / iw * dt;
      w.along = vx;
      let want = stop2 * axle.brake * (1 - 0.5 * clamp((w.heat - 450) / 400, 0, 1));
      w.abs = false;
      if (k.aids.abs && Math.abs(vx) > 1.5 && fz > 0) {
        const way = sign(vx), goal = vx * (1 - 0.95 * Math.max(tire.peakX, 0.05)) / r, most = Math.max(0, -tire.fx * way * r + iw * (w.spin - goal) * way / 0.012);
        w.abs = want > most;
        want = Math.min(want, most);
      }
      want += esc2[i] + (w.front ? 0 : hold * k.brakes.hand) + w.jam;
      const slow = (want + (g && fz > 0 ? g.surface.rolling * (w.flat ? 6 : 1) * fz * r : 0.4)) / iw * dt;
      w.heat += (want * Math.abs(w.spin) / 4200 - (w.heat - 25) * (4e-3 + Math.abs(speed) * 6e-4)) * dt;
      w.spin = Math.abs(w.spin) <= slow ? 0 : w.spin - sign(w.spin) * slow;
    }
    let we = rpm / RPM2 + te / e.inertia * dt;
    if (gear !== 0) {
      let wg = 0, inv = 0;
      for (const w of wheels) {
        wg += w.drive * w.spin * gear;
        inv += w.drive * w.drive * gear * gear / iw;
      }
      let grab = e.peak * 1.6;
      if (s.shifting > 0) grab = 0;
      else if (!locked) grab = gas === 0 && !manual ? 0 : clamp((we * RPM2 - (e.idle * 1.05 + (e.launch - e.idle) * s.throttle)) * 1.1, gas > 0 ? 12 : 0, e.peak * 1.6);
      if (!locked) grab = Math.min(grab, Math.max(12, cap));
      if (wheels.some((w) => w.abs && w.drive > 0)) grab = 0;
      if (input.clutch) grab *= 1 - clamp(input.clutch, 0, 1);
      const pass = clamp((we - wg) / (1 / e.inertia + inv) / dt, -grab, grab), out = pass * gear * (pass > 0 ? box2.efficiency : 1);
      we -= pass / e.inertia * dt;
      for (const w of wheels) w.spin += out * w.drive / iw * dt;
      for (const [i, j, still, part] of k.locks) {
        const a2 = wheels[i], c = wheels[j], most = still + part * Math.abs(out), t2 = clamp((a2.spin - c.spin) * iw / 2 / dt, -most, most);
        a2.spin -= t2 / iw * dt;
        c.spin += t2 / iw * dt;
      }
    }
    s.rpm = clamp(we * RPM2, 0, e.redline * 1.15);
    const flow = len(b.v);
    if (flow > 1) {
      const lift = -0.6125 * speed * speed, f = mul(b.y, lift * k.aero.front), h = mul(b.y, lift * k.aero.rear);
      force = add(add(sub(force, mul(b.v, 0.6125 * k.aero.drag * flow)), f), h);
      torque = add(torque, add(cross(mul(b.z, k.axles.front.z), f), cross(mul(b.z, k.axles.rear.z), h)));
    }
    if (touching) {
      const [f, t2] = stepCrush(s.crush, hits, b, dt);
      force = add(force, f);
      torque = add(torque, t2);
    }
    if (s.outside) {
      force = add(force, s.outside.force);
      torque = add(torque, s.outside.torque);
    }
    total = add(total, force);
    twist = add(twist, torque);
    const a = mul(force, 1 / k.mass);
    b.v = add(b.v, mul(add(a, s.gravity), dt));
    b.p = add(b.p, mul(b.v, dt));
    let wb = V(dot(b.w, b.x), dot(b.w, b.y), dot(b.w, b.z));
    const t = sub(V(dot(torque, b.x), dot(torque, b.y), dot(torque, b.z)), cross(wb, V(wb.x * I.x, wb.y * I.y, wb.z * I.z)));
    wb = add(wb, V(t.x / I.x * dt, t.y / I.y * dt, t.z / I.z * dt));
    b.w = turn(b, wb);
    b.x = unit(add(b.x, mul(cross(b.w, b.x), dt)));
    const y = add(b.y, mul(cross(b.w, b.y), dt));
    b.y = unit(sub(y, mul(b.x, dot(y, b.x))));
    b.z = cross(b.x, b.y);
    s.travelled += Math.abs(speed) * dt;
    s.accel = V(dot(a, b.x), dot(a, b.y) - G3, dot(a, b.z));
    const people = Object.values(s.occupants);
    if (touching || len(s.accel) > 25) {
      const flat = V(s.accel.x, 0, s.accel.z);
      for (const o of people) stepOccupant(o, flat, dt, touching ? depth(s.crush, o.door > 0 ? "right" : "left")[1] : 0);
    } else for (const o of people) if (o.awake > 0) stepOccupant(o, V(), dt);
  }
  for (const w of wheels) w.turn = ((w.turn + w.spin * time) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI);
  s.outside = null;
  wear(s, time);
  return { force: mul(total, 1 / n2), torque: mul(twist, 1 / n2), body: b };
}
function wear(s, dt) {
  const c = s.crush;
  if (c.worst > 0.02) {
    const mean = depth(c, "front")[0], front = c.zones[0].columns;
    if (mean > 0.18) s.coolant = Math.max(0, s.coolant - dt * mean / 25);
    if (mean > 0.62) s.alive = false;
    for (let i = 0; i < 2; i++) {
      const deep = front[i ? 8 : 0].bent, w = s.wheels[i];
      w.bent = Math.max(Math.abs(w.bent), clamp((deep - 0.25) * 0.35, 0, 0.2)) * -w.left;
      if (deep > 0.5) {
        w.jam = 1500 * Math.min(1, (deep - 0.5) * 8);
        w.flat = true;
      }
    }
  }
  s.temp += (90 + (1 - s.coolant) * 160 - s.temp) * dt * (0.01 + 0.03 * s.rpm / 6e3);
  if (s.temp > 135) s.alive = false;
}

// web/body.js
var logistic = (a, b, x) => 1 / (1 + Math.exp(a - b * x));
function normal(z) {
  const t = 1 / (1 + 0.2316419 * Math.abs(z)), tail = 0.3989423 * Math.exp(-z * z / 2) * t * (0.3193815 + t * (-0.3565638 + t * (1.781478 + t * (-1.821256 + t * 1.330274))));
  return z > 0 ? 1 - tail : tail;
}
var from0 = (a, b, x) => Math.max(0, logistic(a, b, x) - logistic(a, b, 0));
var Injury = {
  head: (hic) => hic <= 1 ? 0 : normal((Math.log(hic) - 7.45231) / 0.73998),
  chest: (g) => from0(3.1493, 0.063, g),
  pedestrian: (kmh) => from0(5.06, 0.0759, kmh) / (1 - logistic(5.06, 0.0759, 0)),
  pedestrianSevere: (kmh) => from0(4.55, 0.0915, kmh) / (1 - logistic(4.55, 0.0915, 0)),
  fall: (speed) => from0(7.5, 0.444, speed),
  any: (a, b) => 1 - (1 - a) * (1 - b),
  damage: (death, serious) => Math.min(100, death * 200 + serious * 25)
};
function seated(o) {
  const serious = Injury.any(Injury.head(o.hic), Injury.chest(o.chestG));
  let death = Injury.any(Injury.head(o.hic * 0.45), Math.max(0, Injury.chest(o.chestG * 0.7) - 0.12));
  if (o.ejected) death = Injury.any(death, 0.35);
  return { damage: o.headG < 25 && o.chestG < 22 ? 0 : Injury.damage(death, serious), legs: 0, stunned: Math.min(6, o.hic / 250), down: false, death };
}

// src/track.mjs
var G4 = 9.81;
var ahead = (b) => -dot(b.v, b.z);
function run(car, body, road, seconds, each) {
  const dt = 1 / (road.hz ?? 60), s = surface(road.surface ?? "Asphalt"), up = V(0, 1);
  const cast = (from, down) => {
    const t2 = down.y < 0 ? from.y / -down.y * len(down) : -1;
    return t2 >= 0 && t2 <= len(down) ? { t: t2, normal: up, surface: s } : null;
  };
  car.water = road.water ?? 0;
  let t = 0;
  for (; t < seconds; t += dt) {
    const input = each(car, body, t);
    if (!input) break;
    body = stepCar(car, body, input, feelGround(car, body, cast), road.wall ? touch(car, body, road.wall, dt) : null, dt).body;
    const belly = body.p.y + (car.crush.middle.y - car.crush.cell.y / 2) * body.y.y;
    if (belly < 0 && body.v.y < 0) {
      body.v = V(body.v.x * 0.98, 0, body.v.z * 0.98);
      body.p = V(body.p.x, body.p.y - belly, body.p.z);
    }
  }
  return [t, body];
}
function touch(car, b, wall, dt) {
  const hits = [];
  car.crush.zones.forEach((q, zone2) => {
    const a = turn(b, q.axis), facing = dot(a, wall.normal);
    if (facing > -0.2 || wall.body.broken) return;
    q.columns.forEach((c, column2) => {
      const from = add(b.p, turn(b, c.at)), t = dot(sub(wall.point, from), wall.normal) / facing, at = add(from, mul(a, t));
      if (t < q.depth + len(b.v) * dt * 1.5 + 0.05 && (!wall.half || Math.abs(at.x - wall.point.x) < wall.half)) hits.push({ zone: zone2, column: column2, point: at, normal: wall.normal, body: wall.body });
    });
  });
  return hits.length ? hits : null;
}
var pedals = (throttle, brake, steer = 0) => ({ throttle, brake, steer, handbrake: 0 });
function ready(card, road = {}, speed = 0) {
  const spec = deriveSpec(card), car = newCar(spec);
  const [, b] = run(car, { p: V(0, spec.comHeight, 0), v: V(), w: V(), x: V(1), y: V(0, 1), z: V(0, 0, 1) }, { surface: road.surface }, 1.5, () => ({ throttle: 0, brake: 0, steer: 0, handbrake: 1 }));
  if (speed > 0) {
    b.v = mul(b.z, -speed);
    setSpeed(car, speed);
  }
  return [car, b];
}
function sprint(card, road = {}) {
  const [car, b] = ready(card, road), out = {}, goals = { to50: 50, to100: 100, to130: 130 };
  let last = 0, held = 0;
  run(car, b, road, 150, (_, now, t) => {
    const v = ahead(now) * 3.6;
    for (const [n2, goal] of Object.entries(goals)) if (!out[n2] && v >= goal) out[n2] = t;
    out.top = v;
    if (t - last >= 6) {
      if (v - held < 0.35) return null;
      last = t;
      held = v;
    }
    return pedals(1, 0);
  });
  return out;
}
function stop(card, kmh, road = {}) {
  const [car, b] = ready(card, road, kmh / 3.6), [, e] = run(car, b, road, 60, (_, now) => ahead(now) < 0.05 ? null : pedals(0, 1));
  return len(sub(e.p, b.p));
}
function circle(card, radius = 40, road = {}) {
  const [car, b] = ready(card, road, 8), mid = add(b.p, mul(b.x, -radius));
  let best = 0, sum = 0, n2 = 0;
  run(car, b, road, 60, (c, now, t) => {
    const out = sub(now.p, mid);
    out.y = 0;
    const r = len(out), v = len(now.v), dir = mul(out, 1 / r), goal = add(mid, mul(unit(add(mul(dir, radius), mul(V(dir.z, 0, -dir.x), Math.max(3, v * 0.35)))), radius)), to = sub(goal, now.p), angle = Math.atan2(dot(to, now.x), -dot(to, now.z));
    const k = c.spec, full = Math.max(0.035, Math.min(k.steer.lock, k.wheelbase * k.tire.grip * G4 / (v * v) + k.tire.slipY * 1.15));
    sum += v * v / r / G4;
    if (++n2 === 30) {
      if (Math.abs(r - radius) < 2.5) best = Math.max(best, sum / n2);
      sum = n2 = 0;
    }
    return Math.abs(r - radius) > 8 ? null : pedals(clamp((8 + t * 0.5 - v) * 0.6, 0, 1), 0, clamp(angle * 2.2 / full, -1, 1));
  });
  return best;
}
function crash(card, kmh, { overlap, post, strength, belted = true, hz } = {}) {
  const [car, b] = ready(card, {}, kmh / 3.6), k = car.spec, wall = { point: add(b.p, mul(b.z, -(k.crush.nose + 0.5))), normal: V(0, 0, 1), body: { velocity: V(), mass: Infinity, strength } };
  if (overlap) {
    wall.half = k.size.x / 2;
    wall.point = add(wall.point, V(-k.size.x * (1 - overlap)));
  } else if (post) wall.half = Math.max(post / 2, 0.19);
  const o = car.occupants.driver = newOccupant({ belted, airbag: card.airbag !== false });
  let peak = 0, deep = 0, first, last = 0;
  const [, e] = run(car, b, { wall, hz }, 2, (c, _, t) => {
    if (c.crush.hardest > 0) {
      first ??= t;
      last = t;
    }
    if (first !== void 0) peak = Math.max(peak, len(V(c.accel.x, 0, c.accel.z)) / G4);
    for (const q of c.crush.zones) for (const x of q.columns) deep = Math.max(deep, x.peak);
    return first !== void 0 && t > last + 0.35 ? null : pedals(0, 0);
  });
  const harm = seated(o);
  return { crush: deep, lasting: depth(car.crush, "front")[0], peak, hic: o.hic, chest: o.chestG, damage: harm.damage, death: harm.death, left: len(e.v) * 3.6, broke: !!wall.body.broken, runs: car.alive, dents: writeDents(car.crush) };
}
var measure = (card, road = {}) => ({ ...sprint(card, road), stop100: stop(card, 100, road), corner: circle(card, 40, road) });
function fit(card, rounds = 6) {
  const real = card.real ?? {}, k = { ...card, grip: card.grip ?? 1.02, scale: card.scale ?? 1, cd: card.cd ?? 0.31, gripSide: card.gripSide ?? 0.86 };
  for (let i = 0; i < rounds; i++) {
    if (real.stop100) k.grip = clamp(k.grip * (stop(k, 100) / real.stop100) ** 0.9, 0.4, 2);
    const m = real.to100 || real.top ? sprint(k) : {};
    if (real.to100 && m.to100) k.scale = clamp(k.scale * (m.to100 / real.to100) ** 0.8, 0.6, 1.6);
    if (real.top && m.top) k.cd = clamp(k.cd * (m.top / real.top) ** 1.5, 0.15, 0.9);
    if (real.corner) k.gripSide = clamp(k.gripSide * (real.corner / circle(k)) ** 0.8, 0.5, 1.2);
  }
  for (const n2 of ["grip", "scale", "cd", "gripSide"]) k[n2] = Math.round(k[n2] * 1e3) / 1e3;
  return k;
}

// web/shape.js
var mix = (a, b, t) => a + (b - a) * t;
var smooth2 = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
function line(points) {
  const n2 = points.length, d = [], m = [];
  for (let i = 0; i < n2 - 1; i++) d.push((points[i + 1][1] - points[i][1]) / (points[i + 1][0] - points[i][0]));
  for (let i = 0; i < n2; i++) m.push(i === 0 ? d[0] : i === n2 - 1 ? d[n2 - 2] : d[i - 1] * d[i] <= 0 ? 0 : 2 * d[i - 1] * d[i] / (d[i - 1] + d[i]));
  return (x) => {
    if (x <= points[0][0]) return points[0][1];
    if (x >= points[n2 - 1][0]) return points[n2 - 1][1];
    let i = 0;
    while (x > points[i + 1][0]) i++;
    const h = points[i + 1][0] - points[i][0], t = (x - points[i][0]) / h, t2 = t * t, t3 = t2 * t;
    return (2 * t3 - 3 * t2 + 1) * points[i][1] + (t3 - 2 * t2 + t) * h * m[i] + (-2 * t3 + 3 * t2) * points[i + 1][1] + (t3 - t2) * h * m[i + 1];
  };
}
var box = (x, y, cx, cy, hx, hy, r) => {
  const a = Math.abs(x - cx) - hx + r, b = Math.abs(y - cy) - hy + r;
  return Math.hypot(Math.max(a, 0), Math.max(b, 0)) + Math.min(Math.max(a, b), 0) - r;
};
function poly(x, y, p, r = 0) {
  let d = Infinity, s = 1;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
    const [ax, ay] = p[i], [bx, by] = p[j], ex = bx - ax, ey = by - ay, wx = x - ax, wy = y - ay, t = Math.min(1, Math.max(0, (wx * ex + wy * ey) / (ex * ex + ey * ey)));
    d = Math.min(d, (wx - ex * t) ** 2 + (wy - ey * t) ** 2);
    if (ay > y !== by > y && x < (bx - ax) * (y - ay) / (by - ay) + ax) s = -s;
  }
  return s * Math.sqrt(d) - r;
}
var Mesh = class {
  constructor(name2, material) {
    this.name = name2;
    this.material = material;
    this.position = [];
    this.normal = [];
    this.index = [];
  }
  vertex(p, n2) {
    this.position.push(p[0], p[1], p[2]);
    this.normal.push(n2[0], n2[1], n2[2]);
    return this.position.length / 3 - 1;
  }
  get triangles() {
    return this.index.length / 3;
  }
};
var Kit = class {
  constructor() {
    this.meshes = /* @__PURE__ */ new Map();
  }
  get(name2, material) {
    const k = name2 + "/" + material;
    if (!this.meshes.has(k)) this.meshes.set(k, new Mesh(name2, material));
    return this.meshes.get(k);
  }
  list() {
    return [...this.meshes.values()].filter((m) => m.index.length);
  }
};
var cross2 = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
var sub2 = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
var norm = (a) => {
  const l = Math.hypot(...a) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};
function sheet(kit, name2, S, us, vs, { cuts = [], pick: pick2, flip = false, round = false, lift = 0 }) {
  const nu = us.length, nv = vs.length, P = [], UV = [], step = (l, i) => l[Math.min(i + 1, l.length - 1)] - l[Math.max(i - 1, 0)], E = [];
  const point = (u, v, eu, ev) => {
    UV.push([u, v]);
    E.push([eu, ev]);
    return P.push(S(u, v)) - 1;
  };
  for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) point(us[i], vs[j], step(us, i) * 0.12, step(vs, j) * 0.12);
  let tris = [];
  for (let i = 0; i < nu - 1; i++) for (let j = 0; j < nv - 1; j++) {
    const a = i * nv + j, b = a + nv;
    tris.push([a, b, b + 1], [a, b + 1, a + 1]);
  }
  for (const cut of cuts) {
    const D = [], at = (k) => D[k] ??= ((d) => Math.abs(d) < 2e-5 ? 0 : d)(cut(P[k], ...UV[k])), made = /* @__PURE__ */ new Map(), next = [];
    const middle = (a, b) => {
      if (a > b) [a, b] = [b, a];
      const key = a * 1e6 + b;
      if (made.has(key)) return made.get(key);
      let lo = 0, hi = 1, dl = at(a), dh = at(b), t = 0.5;
      const [A, B] = [UV[a], UV[b]], go = (t2) => [mix(A[0], B[0], t2), mix(A[1], B[1], t2)];
      for (let k2 = 0; k2 < 5; k2++) {
        t = clampHalf(dl / (dl - dh)) * (hi - lo) + lo;
        const [u, v] = go(t), d = cut(S(u, v), u, v);
        if (Math.abs(d) < 1e-4) break;
        if (d < 0 === dl < 0) {
          lo = t;
          dl = d;
        } else {
          hi = t;
          dh = d;
        }
      }
      const k = point(...go(t), E[a][0], E[a][1]);
      D[k] = 0;
      made.set(key, k);
      return k;
    };
    for (const t of tris) {
      const d = t.map(at), low = d.filter((x) => x < 0).length, high = d.filter((x) => x > 0).length;
      if (!low || !high) {
        next.push(t);
        continue;
      }
      const lone = low === 1 && high === 2 ? d.findIndex((x) => x < 0) : high === 1 && low === 2 ? d.findIndex((x) => x > 0) : d.findIndex((x) => x === 0), [a, b, c] = [t[lone], t[(lone + 1) % 3], t[(lone + 2) % 3]];
      if (low + high === 2) {
        const m = middle(b, c);
        next.push([a, b, m], [a, m, c]);
      } else {
        const m = middle(a, b), n2 = middle(a, c);
        next.push([a, m, n2], [m, b, c], [m, c, n2]);
      }
    }
    tris = next;
  }
  const last = [us[nu - 1], vs[nv - 1]], normalAt = (k) => {
    const [u, v] = UV[k], [eu, ev] = E[k], lo = round ? -Infinity : us[0], hi = round ? Infinity : last[0];
    const n2 = norm(cross2(sub2(S(Math.min(u + eu, hi), v), S(Math.max(u - eu, lo), v)), sub2(S(u, Math.min(v + ev, last[1])), S(u, Math.max(v - ev, vs[0])))));
    return flip ? n2.map((x) => -x) : n2;
  };
  const N = [], maps = /* @__PURE__ */ new Map(), put2 = (mesh, k) => {
    let m = maps.get(mesh);
    if (!m) maps.set(mesh, m = /* @__PURE__ */ new Map());
    if (!m.has(k)) {
      const n2 = N[k] ??= normalAt(k);
      m.set(k, mesh.vertex(lift ? P[k].map((x, q) => x + n2[q] * lift) : P[k], n2));
    }
    return m.get(k);
  };
  for (const [a, b, c] of tris) {
    const u = (UV[a][0] + UV[b][0] + UV[c][0]) / 3, v = (UV[a][1] + UV[b][1] + UV[c][1]) / 3, m = pick2(S(u, v), u, v);
    if (!m || Math.hypot(...cross2(sub2(P[b], P[a]), sub2(P[c], P[a]))) < 1e-9) continue;
    const mesh = kit.get(name2, m), t = [put2(mesh, a), put2(mesh, b), put2(mesh, c)];
    mesh.index.push(...flip ? [t[0], t[2], t[1]] : t);
  }
}
var clampHalf = (t) => t > 0.05 && t < 0.95 ? t : 0.5;
function ribbon(kit, name2, material, path, normals, width, lift = 15e-4) {
  const mesh = kit.get(name2, material), ids = [];
  path.forEach((p, i) => {
    const t = norm(sub2(path[Math.min(i + 1, path.length - 1)], path[Math.max(i - 1, 0)])), n2 = norm(normals[i]), s = norm(cross2(t, n2)), h = width / 2;
    ids.push([mesh.vertex(p.map((x, q) => x + s[q] * h + n2[q] * lift), n2), mesh.vertex(p.map((x, q) => x - s[q] * h + n2[q] * lift), n2)]);
  });
  for (let i = 0; i < ids.length - 1; i++) mesh.index.push(ids[i][0], ids[i + 1][0], ids[i][1], ids[i + 1][0], ids[i + 1][1], ids[i][1]);
}
function lathe(kit, name2, material, profile, steps, at = [0, 0, 0], side = 1) {
  const mesh = kit.get(name2, material), n2 = profile.length, rows = [];
  for (let i = 0; i <= steps; i++) {
    const a = i / steps * 2 * Math.PI, c = Math.cos(a), s = Math.sin(a), row = [];
    for (let j = 0; j < n2; j++) {
      const p = profile[Math.max(j - 1, 0)], q = profile[Math.min(j + 1, n2 - 1)], tr = q[0] - p[0], tx = q[1] - p[1], l = Math.hypot(tr, tx) || 1;
      row.push(mesh.vertex([at[0] + side * profile[j][1], at[1] + profile[j][0] * c, at[2] + profile[j][0] * s], [side * (-tr / l), tx / l * c, tx / l * s]));
    }
    rows.push(row);
  }
  for (let i = 0; i < steps; i++) for (let j = 0; j < n2 - 1; j++) {
    const [a, b, c, d] = [rows[i][j], rows[i + 1][j], rows[i + 1][j + 1], rows[i][j + 1]];
    mesh.index.push(...side > 0 ? [a, b, c, a, c, d] : [a, c, b, a, d, c]);
  }
}
function block(kit, name2, material, at, size, bevel = 0.01, axes = [[1, 0, 0], [0, 1, 0], [0, 0, 1]]) {
  const mesh = kit.get(name2, material), h = size.map((s) => s / 2), e = Math.min(bevel, ...h.map((x) => x * 0.9));
  const at3 = (l, n2) => mesh.vertex([0, 1, 2].map((q) => at[q] + axes[0][q] * l[0] + axes[1][q] * l[1] + axes[2][q] * l[2]), norm([0, 1, 2].map((q) => axes[0][q] * n2[0] + axes[1][q] * n2[1] + axes[2][q] * n2[2])));
  const corner = {};
  for (const a of [-1, 1]) for (const b of [-1, 1]) for (const c of [-1, 1]) for (const q of [0, 1, 2]) {
    const s = [a, b, c], l = s.map((x, i) => x * (i === q ? h[i] : h[i] - e)), n2 = s.map((x, i) => i === q ? x : x * 0.25);
    corner[[a, b, c, q]] = at3(l, n2);
  }
  const tri = (p, q, r) => mesh.index.push(p, q, r), quad = (a, b, c, d) => {
    tri(a, b, c);
    tri(a, c, d);
  };
  for (const q of [0, 1, 2]) for (const s of [-1, 1]) {
    const i = (q + 1) % 3, j = (q + 2) % 3, k = (x, y) => {
      const v = [];
      v[q] = s;
      v[i] = x;
      v[j] = y;
      return corner[[...v, q]];
    };
    s > 0 ? quad(k(-1, -1), k(1, -1), k(1, 1), k(-1, 1)) : quad(k(-1, -1), k(-1, 1), k(1, 1), k(1, -1));
    for (const t of [-1, 1]) {
      const m = (z, w) => {
        const v = [];
        v[q] = s;
        v[i] = t;
        v[j] = z;
        return corner[[...v, w]];
      };
      s * t > 0 ? quad(m(-1, q), m(-1, i), m(1, i), m(1, q)) : quad(m(-1, q), m(1, q), m(1, i), m(-1, i));
    }
  }
  for (const a of [-1, 1]) for (const b of [-1, 1]) for (const c of [-1, 1]) {
    const [x, y, z] = [0, 1, 2].map((q) => corner[[a, b, c, q]]);
    a * b * c > 0 ? tri(x, y, z) : tri(x, z, y);
  }
}
function blob(kit, name2, material, at, size, power = 4, steps = 14, axes = [[1, 0, 0], [0, 1, 0], [0, 0, 1]]) {
  const mesh = kit.get(name2, material), rows = [], h = size.map((s) => s / 2);
  for (let i = 0; i <= steps; i++) {
    const row = [], f = i / steps * Math.PI;
    for (let j = 0; j <= steps * 2; j++) {
      const g = j / (steps * 2) * 2 * Math.PI, d = [Math.sin(f) * Math.cos(g), Math.cos(f), Math.sin(f) * Math.sin(g)], q = d.reduce((s, x) => s + Math.abs(x) ** power, 0) ** (-1 / power);
      const l = d.map((x, k) => x * q * h[k]), n2 = d.map((x, k) => Math.sign(x) * Math.abs(x * q) ** (power - 1) / h[k]);
      row.push(mesh.vertex([0, 1, 2].map((k) => at[k] + axes[0][k] * l[0] + axes[1][k] * l[1] + axes[2][k] * l[2]), norm([0, 1, 2].map((k) => axes[0][k] * n2[0] + axes[1][k] * n2[1] + axes[2][k] * n2[2]))));
    }
    rows.push(row);
  }
  for (let i = 0; i < steps; i++) for (let j = 0; j < steps * 2; j++) {
    const [a, b, c, d] = [rows[i][j], rows[i + 1][j], rows[i + 1][j + 1], rows[i][j + 1]];
    mesh.index.push(a, c, b, a, d, c);
  }
}

// web/carmodel.js
var STYLES = {
  hatch: { hood: [[0, 0.5], [0.03, 0.535], [0.1, 0.6], [0.2, 0.655], [0.275, 0.685]], belt: [[0, 0.5], [0.05, 0.545], [0.15, 0.605], [0.26, 0.64], [0.6, 0.66], [0.95, 0.695], [1, 0.69]], base: [0.262, 0.985], roof: [0.465, 0.905], crown: [[0.465, 0.965], [0.56, 0.995], [0.66, 1], [0.8, 0.985], [0.905, 0.945]], pillar: 0.585, rear: 0.83, tail: 0.69 },
  sedan: { hood: [[0, 0.48], [0.03, 0.52], [0.1, 0.59], [0.2, 0.65], [0.285, 0.685]], belt: [[0, 0.48], [0.05, 0.53], [0.15, 0.6], [0.27, 0.64], [0.6, 0.665], [0.9, 0.7], [1, 0.695]], base: [0.272, 0.875], roof: [0.46, 0.7], crown: [[0.46, 0.965], [0.53, 0.995], [0.6, 1], [0.7, 0.965]], pillar: 0.565, rear: 0.735, tail: 0.725 },
  van: { hood: [[0, 0.42], [0.02, 0.45], [0.06, 0.5], [0.12, 0.545], [0.17, 0.57]], belt: [[0, 0.42], [0.04, 0.46], [0.1, 0.52], [0.17, 0.555], [0.6, 0.56], [1, 0.56]], base: [0.155, 0.992], roof: [0.345, 0.965], crown: [[0.345, 0.965], [0.45, 0.99], [0.6, 1], [0.965, 0.985]], pillar: 0.4, rear: 0.4, tail: 0.56 }
};
var N3 = (S, u, v, eu, ev) => norm(cross2(sub2(S(u + eu, v), S(u - eu, v)), sub2(S(u, v + ev), S(u, v - ev))));
function carModel(spec, { detail = 1 } = {}) {
  const k = spec.card, L = k.length, H = k.height, W = k.width, style = STYLES[k.body ?? "hatch"] ?? STYLES.hatch, van = k.body === "van";
  const nose = spec.crush.nose, zOf = (s) => s * L - nose, yOf = (h2) => h2 - spec.comHeight;
  const hood = line(style.hood.map(([x, y]) => [x, y * H])), belt = line(style.belt.map(([x, y]) => [x, y * H]));
  const r = spec.tire.radius, wheelS = [(spec.axles.front.z + nose) / L, (spec.axles.rear.z + nose) / L], floor = 0.17, a = W / 2;
  const kit = new Kit();
  const outline = (t, hx, s02, s12, nf2, nr2) => {
    const c = Math.cos(t), s = Math.sin(t), n2 = c > 0 ? nf2 : nr2, q = (Math.abs(c) ** n2 + Math.abs(s) ** n2) ** (-1 / n2);
    return [s * q * hx, mix(s02, s12, 0.5 - 0.5 * c * q + (c > 0 ? 0.034 : -0.014) * (s * q) ** 2 * c * c)];
  };
  const evenly = (hx, s02, s12, nf2, nr2, n2) => {
    const m = 4e3, at = [0];
    let last = outline(0, hx, s02, s12, nf2, nr2);
    for (let i = 1; i <= m; i++) {
      const p = outline(i / m * 2 * Math.PI, hx, s02, s12, nf2, nr2);
      at.push(at[i - 1] + Math.hypot(p[0] - last[0], (p[1] - last[1]) * L));
      last = p;
    }
    const out = [];
    for (let i = 0, j = 0; i <= n2; i++) {
      const d = at[m] * i / n2;
      while (j < m && at[j] < d) j++;
      out.push(j / m * 2 * Math.PI);
    }
    out[n2] = 2 * Math.PI;
    return out;
  };
  const flank = line([[0, 0.075], [0.06, 0.03], [0.16, 0.016], [0.3, 0.012], [0.5, 4e-3], [0.63, 0], [0.7, 2e-3], [0.74, 0.012], [0.86, 0.022], [0.95, 0.048], [1, 0.092]]);
  const face = line([[0, 0.12], [0.1, 0.055], [0.25, 0.018], [0.42, 4e-3], [0.55, 0], [0.66, 0.012], [0.8, 0.034], [0.92, 0.07], [1, 0.135]]);
  const stern = line([[0, 0.1], [0.1, 0.04], [0.3, 4e-3], [0.42, 0], [0.47, 0.018], [0.7, 0.024], [0.9, 0.04], [1, 0.075]]);
  const nf = 5.2, nr = van ? 7 : 5;
  const top = (s) => s > 0.95 ? mix(belt(s), belt(0.95), 0.5) : belt(s);
  const shell = (t, v) => {
    const [x, s] = outline(t, a, 0, 1, nf, nr), e = 1e-3, [x1, s12] = outline(t + e, a, 0, 1, nf, nr), [x0, s02] = outline(t - e, a, 0, 1, nf, nr);
    let nx = (s12 - s02) * L, nz = -(x1 - x0);
    const l = Math.hypot(nx, nz) || 1;
    nx /= l;
    nz /= l;
    const front2 = smooth2(0.35, 0.9, -nz), back = smooth2(0.35, 0.9, nz);
    const swell = 0.042 * wheelS.reduce((q, w) => q + Math.exp(-(((s - w) * L) ** 2) / 0.12), 0) * Math.sin(Math.min(1, v * 1.25) * Math.PI) * Math.abs(nx);
    const inset = flank(v) * (1 - front2 - back) + face(v) * front2 + stern(v) * back + 0.016 - swell;
    return [x - nx * inset, yOf(mix(floor, top(s), v)), zOf(s) - nz * inset];
  };
  const D = Math.max(0.3, detail), nT = Math.round(330 * D), nV = Math.round(40 * D) + 8, ts = evenly(a, 0, 1, nf, nr, nT), vs = Array.from({ length: nV + 1 }, (_, i) => i / nV);
  const share = (p) => (p[2] + nose) / L, arch = r + 0.055;
  const archCut = (p) => Math.abs(p[0]) < a * 0.7 ? 9 : Math.min(...wheelS.map((w) => Math.hypot(p[2] - zOf(w), (p[1] - yOf(r + 5e-3)) * 0.98) - arch));
  const h = (p) => p[1] + spec.comHeight, isFront = (p) => p[2] < zOf(0.2), isRear = (p) => p[2] > zOf(0.86);
  const lampY = belt(0.03) - 0.085, lampF = (p) => isFront(p) ? poly(Math.abs(p[0]) + Math.max(0, share(p) - 0.03) * 1.6, h(p), [[0.4, lampY - 0.03], [0.44, lampY + 0.035], [0.98, lampY + 0.075], [1.02, lampY + 0], [0.72, lampY - 0.05]], 0.012) : 9;
  const tailY = van ? 0.95 : belt(0.97) - 0.13;
  const lampR = (p) => isRear(p) ? van ? box(Math.abs(p[0]) + (1 - share(p)) * 1.2, h(p), a - 0.02, tailY, 0.1, 0.19, 0.03) : poly(Math.abs(p[0]) + Math.max(0, 0.985 - share(p)) * 1.8, h(p), [[0.36, tailY - 0.02], [0.4, tailY + 0.055], [0.98, tailY + 0.075], [0.98, tailY - 0.05], [0.62, tailY - 0.06]], 0.012) : 9;
  const grille = (p) => isFront(p) && Math.abs(p[0]) < 0.8 ? box(p[0], h(p), 0, lampY + 0, 0.37, 0.026, 0.02) : 9;
  const intake = (p) => isFront(p) && Math.abs(p[0]) < 0.9 ? poly(Math.abs(p[0]), h(p), [[-0.1, 0.27], [-0.1, 0.43], [0.45, 0.43], [0.66, 0.4], [0.7, 0.3], [0.62, 0.27]], 0.012) : 9;
  const skirt = (p) => h(p) - (isRear(p) ? 0.36 : 0.215) - 0.02 * smooth2(0.3, 0.6, Math.abs(p[0]));
  sheet(kit, "body", shell, ts, vs, {
    cuts: [archCut, lampF, lampR, grille, intake, skirt],
    round: true,
    flip: true,
    pick: (p) => archCut(p) < 0 ? null : lampF(p) < 0 || lampR(p) < 0 || grille(p) < 0 || intake(p) < 0 ? null : skirt(p) < 0 ? "trim" : "paint"
  });
  const inner = (name2, material, cut, depth2, only = () => true) => sheet(kit, name2, shell, ts, vs, { cuts: [cut], round: true, flip: true, lift: depth2, pick: (p) => cut(p) < 5e-4 && only(p) ? material : null });
  inner("lampFront", "bowl", lampF, -0.03);
  inner("lampFront", "cover", lampF, 1e-3);
  inner("lampRear", "red", lampR, 1e-3);
  inner("grille", "black", grille, -0.012);
  inner("grille", "mesh", intake, -0.028);
  const along = (f, n2 = 40) => Array.from({ length: n2 + 1 }, (_, i) => f(i / n2));
  const strip = (name2, material, S, pts, width, lift) => {
    const e = 1e-3, path = pts.map(([u, v]) => S(u, v));
    ribbon(kit, name2, material, path, pts.map(([u, v]) => N3(S, u, v, e, e).map((x) => -x)), width, lift);
  };
  const T = Math.PI, seek = (goal, t0, t1) => {
    let lo2 = t0, hi2 = t1;
    for (let i = 0; i < 40; i++) {
      const m = (lo2 + hi2) / 2;
      goal(m) ? lo2 = m : hi2 = m;
    }
    return (lo2 + hi2) / 2;
  };
  const vAt = (t, y) => {
    const s = outline(t, a, 0, 1, nf, nr)[1];
    return Math.min(1, Math.max(0, (y - floor) / (top(s) - floor)));
  };
  const atX = (x, y, rear) => {
    const q = seek((t2) => Math.abs(shell(t2, vAt(t2, y))[0]) < Math.abs(x), 0, T * 0.35), t = rear ? T - q : q;
    return [x < 0 ? 2 * T - t : t, vAt(t, y)];
  };
  const atS = (s, y, side2) => {
    const t = seek((q) => share(shell(q, vAt(q, y))) < s, 0.02, T - 0.02);
    return [side2 < 0 ? 2 * T - t : t, vAt(t, y)];
  };
  for (const q of [-1, 1]) {
    strip("lampFront", "light", shell, along((i) => atX(q * mix(0.45, 0.79, i), lampY + mix(0.012, 0.042, i), false), 24), 0.014, -0.012);
    for (const x of [0.56, 0.66]) strip("lampFront", "beam", shell, along((i) => atX(q * mix(x - 0.032, x + 0.032, i), lampY - 6e-3, false), 4), 0.034, -0.018);
    if (!van) strip("lampRear", "glow", shell, along((i) => atX(q * mix(0.42, 0.78, i), tailY + mix(0.026, 0.036, i), true), 24), 0.013, 4e-3);
    else strip("lampRear", "glow", shell, along((i) => atX(q * (a - 0.09), tailY - 0.13 + i * 0.26, true), 12), 0.03, 4e-3);
    const d0 = wheelS[0] + (arch + 0.1) / L, d1 = style.pillar, d2 = van ? 0 : Math.min(wheelS[1] + 0.012, style.rear), y0 = 0.3;
    const gap = (s, lo2, hi2, bow = 0) => strip("body", "gap", shell, along((i) => atS(s + bow * Math.sin(i * T), mix(lo2, hi2, i), q), 26), 6e-3, 12e-4);
    gap(d0, y0, belt(d0) - 5e-3, -4e-3);
    gap(d1, y0, belt(d1) - 5e-3);
    if (d2) {
      strip("body", "gap", shell, along((i) => {
        const y = mix(belt(d2) - 5e-3, y0, i), bend = Math.max(0, y < r * 2 + 0.05 ? Math.sqrt(Math.max(0, (arch + 0.03) ** 2 - (y - r) ** 2)) / L : 0);
        return atS(Math.min(d2, wheelS[1] - bend), y, q);
      }, 60), 6e-3, 12e-4);
      strip("body", "gap", shell, along((i) => atS(mix(d1, wheelS[1] - (arch + 0.03) / L, i), y0, q), 24), 6e-3, 12e-4);
    }
    strip("body", "gap", shell, along((i) => atS(mix(d0, d1, i), y0, q), 24), 6e-3, 12e-4);
    for (const s of d2 ? [d1 - 0.055, d2 - 0.058] : [d1 - 0.055]) {
      const [t, v] = atS(s, belt(s) - 0.125, q), p = shell(t, v), n2 = N3(shell, t, v, 1e-3, 1e-3).map((x) => -x);
      block(kit, "body", "paint", p.map((x, i) => x + n2[i] * 0.022), [0.018, 0.026, 0.2], 8e-3);
      block(kit, "body", "black", p.map((x, i) => x + n2[i] * 4e-3), [0.012, 0.05, 0.13], 5e-3);
    }
    strip("body", "trim", shell, along((i) => atS(mix(wheelS[0] + (arch + 0.03) / L, wheelS[1] - (arch + 0.03) / L, i), 0.225, q), 30), 0.05, 4e-3);
    for (const w of wheelS) {
      const ring = kit.get("body", "trim"), tub = kit.get("under", "under"), path = along((i) => {
        const g = mix(-0.32, T + 0.32, i);
        return [Math.cos(g), Math.sin(g)];
      }, 48), ids = [];
      for (const [c, s] of path) {
        const y = yOf(r + 5e-3) + s * arch * 1, z = zOf(w) + c * arch, y1 = Math.max(y, yOf(floor + 0.03)), x = (() => {
          const [t, v] = atS((z + nose) / L, y1 + spec.comHeight, q);
          return Math.abs(shell(t, v)[0]);
        })();
        ids.push([ring.vertex([q * x, y1, z], [0, -s, -c]), ring.vertex([q * (x - 0.035), y1, z], [0, -s, -c]), tub.vertex([q * (x - 0.02), y1, z], [0, -s, -c]), tub.vertex([q * (a - 0.36), y1, z], [0, -s, -c]), tub.vertex([q * (a - 0.36), yOf(r), zOf(w)], [q, 0, 0])]);
      }
      for (let i = 0; i < ids.length - 1; i++) {
        const A = ids[i], B = ids[i + 1], put2 = (m, x, y, z) => m.index.push(...q > 0 ? [x, z, y] : [x, y, z]);
        put2(ring, A[0], A[1], B[1]);
        put2(ring, A[0], B[1], B[0]);
        put2(tub, A[2], A[3], B[3]);
        put2(tub, A[2], B[3], B[2]);
        put2(tub, A[3], A[4], B[3]);
      }
    }
  }
  const deck = (u, v) => {
    const [x, s] = outline(u, a, 0, 1, nf, nr), p = shell(u, 1), q = 1 - v, mid = s < 0.5 ? hood(s) : belt(0.97) + 0.012;
    const y = mix(yOf(mid) + 4e-3, p[1], q ** 2.4);
    const fold = s < 0.35 ? 7e-3 * Math.exp(-(((Math.abs(p[0] * q) - 0.52 * a * (0.8 + s)) / 0.035) ** 2)) * smooth2(0, 0.35, v) * smooth2(0.02, 0.1, s) : 0;
    return [p[0] * q, y + fold, p[2] + (s < 0.1 ? -0.012 * (1 - q * q) : 0)];
  };
  const half = (from, to) => ts.filter((t) => t >= from - 1e-9 && t <= to + 1e-9), rows = Array.from({ length: Math.round(16 * D) + 5 }, (_, i, l = Math.round(16 * D) + 4) => (i / l) ** 1.25);
  const s0 = style.base[0], s1 = style.base[1], cut0 = seek((t) => outline(t, a, 0, 1, nf, nr)[1] < s0 + 0.05, 0, T), cut1 = seek((t) => outline(t, a, 0, 1, nf, nr)[1] < s1 - 0.05, 0, T);
  const shut = (p) => Math.abs(p[2] - zOf(s0 - 0.012)) < 0.2 ? p[2] - zOf(s0 - 0.012 - 0.018 * (p[0] / a) ** 2) : 9;
  for (const [from, to, flip] of [[5e-4, cut0, true], [2 * T - cut0, 2 * T - 5e-4, true], [cut1, T, true], [T, 2 * T - cut1, true]]) sheet(kit, "body", deck, [from, ...half(from, to), to].filter((t, i, l) => !i || t > l[i - 1] + 1e-6), rows, { cuts: [shut], flip, pick: (p) => p[2] < 0 && shut(p) > 0 && shut(p) < 5 ? "black" : "paint" });
  for (const q of [-1, 1]) {
    const w = (t) => q > 0 ? t : 2 * T - t, g = along((i) => {
      const s = mix(0.035, s0 - 0.014, i), t = seek((x) => outline(x, a, 0, 1, nf, nr)[1] < s, 0, T);
      return [w(t), 0.1];
    }, 40);
    strip("body", "gap", deck, g, 6e-3, 12e-4);
  }
  const roofY = line(style.crown.map(([x, y]) => [x, y * H])), hb = a - 0.112, hr = van ? a - 0.13 : a - 0.235, [c0, c1] = style.roof, gf = 4.4, gr = van ? 7 : 5.2;
  const cabin = (t, v) => {
    const [bx, bs] = outline(t, hb, s0, s1, gf, gr), [rx, rs] = outline(t, hr, c0, c1, gf, gr);
    const side2 = Math.abs(Math.sin(t)) ** 0.7, bow = Math.sin(v * T) * (0.02 + 0.012 * side2), lean = v + 0 * v;
    const edge = 1 - Math.sqrt(Math.max(0, 1 - Math.max(0, (v - 0.86) / 0.14) ** 2)), k2 = Math.min(1, lean + edge * 0);
    const yb = bs < 0.5 ? mix(hood(Math.min(bs, 0.3)), belt(bs), Math.min(1, Math.abs(bx) / hb) ** 3) - 0.012 : belt(Math.min(bs, 0.97)) - 0.01, yr = roofY(rs) - 0.045;
    const x = mix(bx, rx, k2), s = mix(bs, rs, k2), out = Math.abs(bx) / hb;
    return [x + Math.sign(bx) * bow * out ** 3 - Math.sign(bx) * edge * 0.045 * out ** 3, yOf(mix(yb, yr, v) + 0 * edge), zOf(s) + (bs < 0.4 ? -bow : bs > 0.7 ? bow : 0) * (1 - out ** 6) * 1.4 + (bs < 0.4 ? 1 : bs > 0.7 ? -1 : 0) * edge * 0.05 * (1 - out ** 6)];
  };
  const nG = Math.round(260 * D), tg = evenly(hb, s0, s1, gf, gr, nG), vg = Array.from({ length: Math.round(22 * D) + 7 }, (_, i, l = Math.round(22 * D) + 6) => i / l);
  const heightAt = (p) => p, up = (u, v) => v * (H * (1 - 0.66)), side = (p) => share(p);
  const lead = (u) => outline(u, hb, s0, s1, gf, gr), G5 = up(0, 1);
  const wide = (u, v) => cabin(u, v)[0] / mix(hb, hr, v);
  const front = (p, u, v) => Math.cos(u) > 0 ? box(wide(u, v) * hb, up(u, v), 0, G5 * 0.48, hb * 0.925, G5 * 0.45, 0.05) : 9;
  const rearGlass = (p, u, v) => Math.cos(u) < 0 && !van ? box(wide(u, v) * hb, up(u, v), 0, G5 * 0.5, hb * 0.77, G5 * 0.38, 0.06) : 9;
  const lo = 0.06 * G5, hi = 0.87 * G5, mm = L;
  const sideGlass = (() => {
    const A = (x) => (s0 + (c0 - s0) * x) * mm, bp = style.pillar * mm, rp = style.rear * mm, slope = van ? 0 : (style.roof[1] - style.base[1]) * mm;
    const f = [[A(0.06) + 0.33, lo], [A(0.86) + 0.2, hi], [bp - 0.035, hi], [bp - 0.045, lo]], b = van ? null : [[bp + 0.045, lo], [bp + 0.035, hi], [rp - 0.12, hi], [rp + 0.02, lo + 0.03], [rp + 0.015, lo]];
    const q = van || k.body === "sedan" ? null : [[rp + 0.07, lo + 0.06], [rp - 0.055, hi], [rp + 0.06, hi - 0.01], [rp + 0.24, lo + 0.08]];
    return (p, u, v) => {
      if (Math.abs(p[0]) < a * 0.5 || Math.abs(Math.sin(u)) < 0.55) return 9;
      const x = share(p) * mm, y = up(u, v);
      return Math.min(poly(x, y, f, 0.015), b ? poly(x, y, b, 0.015) : 9, q ? poly(x, y, q, 0.012) : 9);
    };
  })();
  const band = (p, u, v) => {
    if (Math.abs(p[0]) < a * 0.5 || Math.abs(Math.sin(u)) < 0.55) return 9;
    const x = share(p) * mm, y = up(u, v), A = (s0 + (c0 - s0) * (y / G5)) * mm;
    return Math.max(A + 0.12 - x, x - (style.rear * mm + (van ? 0.02 : k.body === "sedan" ? 0.05 : 0.2) - y / G5 * 0.1), y - hi - 0.02, lo - 0.02 - y);
  };
  const glass = (p, u, v) => Math.min(front(p, u, v), rearGlass(p, u, v), sideGlass(p, u, v));
  const seal = (p, u, v) => Math.min(front(p, u, v) - 0.018, rearGlass(p, u, v) - 0.018, band(p, u, v));
  sheet(kit, "cabin", cabin, tg, vg, { cuts: [front, rearGlass, sideGlass, seal], round: true, flip: true, pick: (p, u, v) => glass(p, u, v) < 0 ? "glass" : seal(p, u, v) < 0 ? "black" : "paint" });
  const lid = (u, v) => {
    const p = cabin(u, 1), q = 1 - v, [, s] = outline(u, hr, c0, c1, gf, gr);
    return [p[0] * q, p[1] + 0.045 * (1 - Math.abs(q) ** 3) * smooth2(c0, c0 + 0.09, s) * smooth2(c1, c1 - 0.09, s), p[2]];
  };
  for (const [from, to] of [[5e-4, T], [T, 2 * T - 5e-4]]) sheet(kit, "roof", lid, tg.filter((t) => t >= from && t <= to).concat(to).filter((t, i, l) => !i || t > l[i - 1] + 1e-6), rows, { flip: true, pick: () => "paint" });
  for (const q of [-1, 1]) {
    const m = [q * (a + 0.075), yOf(belt(s0 + 0.06) + 0.07), zOf(s0 + 0.075)], cs = Math.cos(0.12), sn = Math.sin(0.12) * q, ax = [[cs, 0, sn], [0, 1, 0], [-sn, 0, cs]];
    blob(kit, "mirror", "paint", m, [0.215, 0.135, 0.105], 3.4, D > 0.6 ? 14 : 8, ax);
    block(kit, "mirror", "chrome", [m[0], m[1], m[2] + 0.05], [0.165, 0.092, 8e-3], 4e-3, ax);
    block(kit, "mirror", "black", [q * (a - 0.055), m[1] - 0.05, m[2] - 5e-3], [0.17, 0.03, 0.05], 0.012);
    block(kit, "under", "chrome", [q * 0.52, yOf(0.235), zOf(1) - 0.135], [0.095, 0.045, 0.1], 0.018);
  }
  const plate = (z, y, dir) => {
    block(kit, "plate", "plate", [0, yOf(y), z], [0.52, 0.112, 8e-3], 3e-3);
    block(kit, "plate", "eu", [dir * 0.243, yOf(y), z + dir * 6e-4], [0.032, 0.106, 85e-4], 2e-3);
  };
  plate(shell(5e-4, vAt(5e-4, 0.475))[2] - 6e-3, 0.475, -1);
  plate(shell(T, vAt(T, van ? 0.62 : 0.56))[2] + 8e-3, van ? 0.62 : 0.56, 1);
  block(kit, "under", "under", [0, yOf(floor + 0.07), zOf(0.5)], [W - 0.42, 0.12, L - 0.5], 0.04);
  for (const w of wheelS) block(kit, "under", "under", [0, yOf(r), zOf(w)], [k.track - 0.2, 0.09, 0.09], 0.03);
  const seat = (x, s, w = 0.48) => {
    const y = yOf(0.42), z = zOf(s), t = [[1, 0, 0], [0, 0.965, 0.26], [0, -0.26, 0.965]];
    const n2 = D > 0.6 ? 10 : 6;
    blob(kit, "inside", "cloth", [x, y + 0.06, z], [w, 0.19, 0.54], 5, n2);
    blob(kit, "inside", "cloth", [x, y + 0.4, z + 0.31], [w, 0.66, 0.17], 4, n2, t);
    blob(kit, "inside", "cloth", [x, y + 0.79, z + 0.41], [0.26, 0.18, 0.11], 3.5, n2, t);
  };
  const row = style.pillar - 0.035;
  seat(-0.37, row);
  seat(0.37, row);
  if (!van) for (const x of [-0.37, 0.37]) seat(x, Math.min(row + 0.2, style.rear - (k.body === "sedan" ? 0.115 : 0.03)), 0.6);
  block(kit, "inside", "black", [0, yOf(0.86), zOf(s0 + 0.09)], [W - 0.34, 0.2, 0.42], 0.06);
  block(kit, "inside", "black", [0, yOf(0.5), zOf((s0 + row) / 2)], [0.22, 0.26, 0.9], 0.05);
  block(kit, "inside", "under", [0, yOf(0.3), zOf((s0 + style.rear) / 2)], [W - 0.3, 0.05, (style.rear - s0) * L], 0.02);
  const rim = kit.get("steering", "black"), wheelAt = [-0.37, yOf(0.94), zOf(s0) + 0.62], tilt = 0.42;
  for (let i = 0; i <= 28; i++) for (let j = 0; j <= 8; j++) {
    const g = i / 28 * 2 * T, f = j / 8 * 2 * T, R = 0.18 + 0.016 * Math.cos(f), x = R * Math.cos(g), y = R * Math.sin(g), z = 0.016 * Math.sin(f), n2 = [Math.cos(f) * Math.cos(g), Math.cos(f) * Math.sin(g), Math.sin(f)], rot = ([p, q, w]) => [p, q * Math.cos(tilt) + w * Math.sin(tilt), -q * Math.sin(tilt) + w * Math.cos(tilt)];
    rim.vertex(rot([x, y, z]).map((c, m) => c + wheelAt[m]), rot(n2));
    if (i && j) {
      const b = i * 9 + j;
      rim.index.push(b - 10, b - 1, b, b - 10, b, b - 9);
    }
  }
  return { meshes: kit.list(), wheel: wheelModel(spec, detail), size: [W, H, L] };
}
function wheelModel(spec, detail = 1) {
  const kit = new Kit(), R = spec.tire.radius, w = spec.tire.width, rim = R - spec.card.tyre.match(/\/(\d+)/)[1] / 100 * w, h = w / 2, steps = Math.round(64 * Math.max(0.4, detail));
  lathe(kit, "tyre", "rubber", [[rim - 4e-3, -h * 0.82], [rim + 0.012, -h * 0.93], [mix(rim, R, 0.45), -h * 1.02], [R - 0.022, -h * 0.94], [R - 5e-3, -h * 0.8], [R, -h * 0.62], [R, h * 0.62], [R - 5e-3, h * 0.8], [R - 0.022, h * 0.94], [mix(rim, R, 0.45), h * 1.02], [rim + 0.012, h * 0.93], [rim - 4e-3, h * 0.82]], steps);
  for (const x of [-0.42, 0, 0.42]) lathe(kit, "tyre", "groove", [[R + 6e-4, x * h - 6e-3], [R + 6e-4, x * h + 6e-3]], steps);
  lathe(kit, "rim", "alloy", [[rim - 4e-3, -h * 0.82], [rim - 0.03, -h * 0.6], [rim - 0.034, h * 0.5], [rim - 0.018, h * 0.74], [rim - 2e-3, h * 0.84], [rim + 6e-3, h * 0.86]], steps);
  lathe(kit, "rim", "alloy", [[rim + 6e-3, h * 0.86], [rim - 8e-3, h * 0.8], [rim - 0.026, h * 0.66], [rim - 0.04, h * 0.4], [rim - 0.038, -h * 0.8]], steps);
  const spokes = 5;
  for (let i = 0; i < spokes; i++) for (const twin of [-1, 1]) {
    const g = i / spokes * 2 * Math.PI, mesh = kit.get("rim", "alloy"), n2 = 8, rows = [];
    for (let j = 0; j <= n2; j++) {
      const t = j / n2, q = mix(0.045, rim - 0.022, t), off = twin * mix(0.012, 0.052, t), half = mix(0.015, 0.0115, t), face = h * (0.52 + 0.2 * t - 0.1 * Math.sin(t * Math.PI)), back = face - 0.035;
      const at = (r2, o, x) => {
        const c2 = Math.cos(g), s2 = Math.sin(g);
        return [x, r2 * c2 - o * s2, r2 * s2 + o * c2];
      };
      const c = Math.cos(g), s = Math.sin(g);
      rows.push([[at(q, off - half, back), [0, s, -c]], [at(q, off - half, face - 5e-3), [0.3, s, -c]], [at(q, off - half + 5e-3, face), [1, 0, 0]], [at(q, off + half - 5e-3, face), [1, 0, 0]], [at(q, off + half, face - 5e-3), [0.3, -s, c]], [at(q, off + half, back), [0, -s, c]]].map(([p, m]) => mesh.vertex(p, norm(m))));
    }
    for (let j = 0; j < n2; j++) for (let q = 0; q < 5; q++) {
      const [A, B, C, E] = [rows[j][q], rows[j + 1][q], rows[j + 1][q + 1], rows[j][q + 1]];
      mesh.index.push(A, B, C, A, C, E);
    }
  }
  lathe(kit, "rim", "alloy", [[0.062, h * 0.3], [0.062, h * 0.5], [0.05, h * 0.57], [0.03, h * 0.58]], 24);
  lathe(kit, "rim", "black", [[0.03, h * 0.585], [0, h * 0.6]], 20);
  lathe(kit, "brake", "disc", [[0.06, h * 0.05], [0.06, h * 0.16], [rim * 0.74, h * 0.16], [rim * 0.74, h * 0.05]], Math.round(steps * 0.6));
  return kit.list();
}

// src/pack.mjs
var LIMIT = 19e3;
var CHUNK = 15e4;
function join(meshes) {
  const by = /* @__PURE__ */ new Map();
  for (const m of meshes) {
    const q = by.get(m.material) ?? by.set(m.material, { material: m.material, position: [], index: [] }).get(m.material), base = q.position.length / 3;
    for (const x of m.position) q.position.push(x);
    for (const i of m.index) q.index.push(i + base);
  }
  const out = [];
  for (const q of by.values()) for (let from = 0; from < q.index.length; from += LIMIT * 3) {
    const map = /* @__PURE__ */ new Map(), position = [], index = q.index.slice(from, from + LIMIT * 3).map((i) => {
      if (!map.has(i)) {
        map.set(i, position.length / 3);
        position.push(q.position[i * 3], q.position[i * 3 + 1], q.position[i * 3 + 2]);
      }
      return map.get(i);
    });
    out.push({ material: q.material, position, index });
  }
  return out;
}
function pack(card, detail = 0.4) {
  const model = carModel(deriveSpec(card), { detail }), list = [...join(model.meshes).map((m) => [0, m]), ...join(model.wheel).map((m) => [1, m])], out = [];
  const u16 = (n2) => {
    const b = Buffer.alloc(2);
    b.writeUInt16LE(n2);
    out.push(b);
  }, f32 = (n2) => {
    const b = Buffer.alloc(4);
    b.writeFloatLE(n2);
    out.push(b);
  };
  u16(list.length);
  let triangles = 0;
  for (const [wheel, m] of list) {
    const n2 = m.position.length / 3, lo = [0, 1, 2].map((a) => {
      let x = Infinity;
      for (let i = a; i < m.position.length; i += 3) x = Math.min(x, m.position[i]);
      return x;
    }), size = [0, 1, 2].map((a) => {
      let x = -Infinity;
      for (let i = a; i < m.position.length; i += 3) x = Math.max(x, m.position[i]);
      return Math.max(x - lo[a], 1e-4);
    });
    if (n2 > 65535) throw new Error(`${m.material} has too many points: ${n2}`);
    u16(wheel);
    u16(m.material.length);
    out.push(Buffer.from(m.material));
    lo.forEach(f32);
    size.forEach(f32);
    u16(n2);
    u16(m.index.length / 3);
    const p = Buffer.alloc(n2 * 6), f = Buffer.alloc(m.index.length * 2);
    m.position.forEach((x, i) => p.writeUInt16LE(Math.round((x - lo[i % 3]) / size[i % 3] * 65535), i * 2));
    m.index.forEach((x, i) => f.writeUInt16LE(x, i * 2));
    out.push(p, f);
    triangles += m.index.length / 3 * (wheel ? 4 : 1);
  }
  const text2 = Buffer.concat(out).toString("base64"), chunks = [];
  for (let i = 0; i < text2.length; i += CHUNK) chunks.push(text2.slice(i, i + CHUNK));
  return { chunks, triangles };
}

// src/luau.mjs
var word = /^[A-Za-z_]\w*$/;
var value = (v, tab) => Array.isArray(v) ? `{ ${v.map((x) => value(x, tab)).join(", ")} }` : v && typeof v === "object" ? `{
${Object.entries(v).map(([k, x]) => `${tab}	${word.test(k) ? k : `[${JSON.stringify(k)}]`} = ${value(x, tab + "	")},
`).join("")}${tab}}` : typeof v === "string" ? `"${v.replace(/[\\"]/g, "\\$&").replace(/[\n\r]/g, " ")}"` : typeof v === "number" && Number.isFinite(v) || typeof v === "boolean" ? String(v) : "nil";
var luau = (card, note = "") => `${note}return ${value(card, "")}
`;

// web/person.js
var BONES = [["LowerTorso", null, 0, 0.545], ["UpperTorso", "LowerTorso", 0, 0.61], ["Head", "UpperTorso", 0, 0.86], ...[["Left", -1], ["Right", 1]].flatMap(([s, k]) => [
  [s + "UpperArm", "UpperTorso", k * 0.115, 0.81],
  [s + "LowerArm", s + "UpperArm", k * 0.115, 0.63],
  [s + "Hand", s + "LowerArm", k * 0.115, 0.487],
  [s + "UpperLeg", "LowerTorso", k * 0.052, 0.52],
  [s + "LowerLeg", s + "UpperLeg", k * 0.052, 0.285],
  [s + "Foot", s + "LowerLeg", k * 0.052, 0.05]
])];
var boneIndex = Object.fromEntries(BONES.map((b, i) => [b[0], i]));
var smin = (a, b, k) => {
  const h = Math.max(k - Math.abs(a - b), 0) / k;
  return Math.min(a, b) - h * h * k * 0.25;
};
var smax = (a, b, k) => -smin(-a, -b, k);
var egg = (p, c, r) => {
  const x = (p[0] - c[0]) / r[0], y = (p[1] - c[1]) / r[1], z = (p[2] - c[2]) / r[2], k = Math.hypot(x, y, z), g = Math.hypot(x / r[0], y / r[1], z / r[2]);
  return k < 1e-6 ? -Math.min(...r) : k * (k - 1) / g;
};
var cone = (p, a, b, ra, rb) => {
  const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], w = [p[0] - a[0], p[1] - a[1], p[2] - a[2]], t = clamp((w[0] * d[0] + w[1] * d[1] + w[2] * d[2]) / (d[0] ** 2 + d[1] ** 2 + d[2] ** 2), 0, 1);
  return Math.hypot(w[0] - d[0] * t, w[1] - d[1] * t, w[2] - d[2] * t) - mix(ra, rb, t);
};
var oval = (x, z, w, d, n2 = 2.4) => {
  const q = (Math.abs(x / w) ** n2 + Math.abs(z / d) ** n2) ** (1 / n2);
  return (q - 1) * Math.min(w, d);
};
var gauss = (x, s) => Math.exp(-(x * x) / (s * s));
var wave = (x, y, z) => Math.sin(x + 1.7 * Math.sin(y * 0.6 + z * 0.4)) * Math.cos(y + 1.3 * Math.sin(z * 0.7 + x * 0.5));
function skin(f, lo, hi, cell) {
  const n2 = lo.map((l, i) => Math.ceil((hi[i] - l) / cell) + 1), at = (i, j, k) => (i * n2[1] + j) * n2[2] + k, F = new Float32Array(n2[0] * n2[1] * n2[2]), id = new Int32Array(F.length).fill(-1), position = [], normal2 = [], index = [];
  const M = 5, far = M * cell * 0.87 * 1.9;
  for (let i = 0; i < n2[0]; i += M) for (let j = 0; j < n2[1]; j += M) for (let k = 0; k < n2[2]; k += M) {
    const c = f([lo[0] + (i + 2) * cell, lo[1] + (j + 2) * cell, lo[2] + (k + 2) * cell]), skip = Math.abs(c) > far;
    for (let a = i; a < Math.min(i + M, n2[0]); a++) for (let b = j; b < Math.min(j + M, n2[1]); b++) for (let d = k; d < Math.min(k + M, n2[2]); d++) F[at(a, b, d)] = skip ? c : f([lo[0] + a * cell, lo[1] + b * cell, lo[2] + d * cell]);
  }
  const e = cell * 0.3;
  for (let i = 0; i < n2[0] - 1; i++) for (let j = 0; j < n2[1] - 1; j++) for (let k = 0; k < n2[2] - 1; k++) {
    let s = [0, 0, 0], c = 0;
    for (let a = 0; a < 3; a++) for (let q = 0; q < 4; q++) {
      const u = [0, 0, 0], v = (a + 1) % 3, w = (a + 2) % 3;
      u[v] = q & 1;
      u[w] = q >> 1;
      const f0 = F[at(i + u[0], j + u[1], k + u[2])], t = [...u];
      t[a] = 1;
      const f1 = F[at(i + t[0], j + t[1], k + t[2])];
      if (f0 < 0 !== f1 < 0) {
        u[a] = f0 / (f0 - f1);
        s = s.map((x, m) => x + u[m]);
        c++;
      }
    }
    if (!c) continue;
    let p = [lo[0] + (i + s[0] / c) * cell, lo[1] + (j + s[1] / c) * cell, lo[2] + (k + s[2] / c) * cell], g;
    for (let r = 0; r < 2; r++) {
      const d = f(p);
      g = norm([0, 1, 2].map((m) => {
        const h = [...p], l = [...p];
        h[m] += e;
        l[m] -= e;
        return f(h) - f(l);
      }));
      if (r === 0) p = p.map((x, m) => x - g[m] * clamp(d, -cell / 2, cell / 2));
    }
    id[at(i, j, k)] = position.length / 3;
    position.push(...p);
    normal2.push(...g);
  }
  for (let i = 1; i < n2[0] - 1; i++) for (let j = 1; j < n2[1] - 1; j++) for (let k = 1; k < n2[2] - 1; k++) for (let a = 0; a < 3; a++) {
    const o = [i, j, k], t = [i, j, k], v = (a + 1) % 3, w = (a + 2) % 3;
    t[a]++;
    const f0 = F[at(...o)], f1 = F[at(...t)];
    if (f0 < 0 === f1 < 0) continue;
    const c = (dv, dw) => {
      const q = [...o];
      q[v] -= dv;
      q[w] -= dw;
      return id[at(...q)];
    }, [A, B, C, D] = [c(0, 0), c(1, 0), c(1, 1), c(0, 1)];
    if (Math.min(A, B, C, D) < 0) continue;
    index.push(...f0 < 0 ? [A, B, C, A, C, D] : [A, C, B, A, D, C]);
  }
  return { position, normal: normal2, index };
}
function personModel({ height = 1.76, build = 1, skin: tan = "#c99a7c", hair = "#2b1d14", top = "#39444d", bottom = "#27303f", shoes = "#1d1d1f", sole = "#d9d7d0", long = false, seed = 1, detail = 1 } = {}) {
  const out = [], H = 1.76, k = height / H, B = build, fine = 1 / clamp(detail, 0.3, 1.5);
  const part = (name2, material, color, f, lo, hi, cell, weigh, shade = () => 1) => {
    const m = skin(f, lo, hi, cell * fine), n2 = m.position.length / 3, s = new Float32Array(n2 * 3), bones = new Uint16Array(n2 * 4), weights = new Float32Array(n2 * 4);
    for (let i = 0; i < n2; i++) {
      const p = [m.position[i * 3], m.position[i * 3 + 1], m.position[i * 3 + 2]], c = shade(p, [m.normal[i * 3], m.normal[i * 3 + 1], m.normal[i * 3 + 2]]);
      s.set(Array.isArray(c) ? c : [c, c, c], i * 3);
      let list = weigh(p).filter((q) => q[1] > 1e-3).slice(0, 4), sum = list.reduce((a, q) => a + q[1], 0);
      list.forEach(([b, w2], j) => {
        bones[i * 4 + j] = boneIndex[b];
        weights[i * 4 + j] = w2 / sum;
      });
    }
    out.push({ name: name2, material, color, position: m.position.map((x) => x * k), normal: m.normal, index: m.index, shade: s, bones, weights });
  };
  const fold = (p, q) => 22e-4 * wave(p[0] * 34 + seed, p[1] * 46, p[2] * 34) * q;
  const w = line([[0.9, 0.166], [0.96, 0.17], [1.07, 0.158], [1.18, 0.164], [1.3, 0.178], [1.38, 0.176], [1.44, 0.14], [1.5, 0.075]]), d = line([[0.9, 0.118], [1, 0.118], [1.08, 0.11], [1.2, 0.118], [1.32, 0.122], [1.42, 0.098], [1.5, 0.07]]), z = line([[0.9, 4e-3], [1.05, -6e-3], [1.25, -4e-3], [1.4, 0.012], [1.5, 0.016]]);
  const zip = (p) => p[2] < 0 ? gauss(p[0], 7e-3) : 0;
  const torso = (p) => {
    let f = oval(p[0], p[2] - z(p[1]), w(p[1]) * B, d(p[1]) * (0.35 + 0.65 * B), 2.5);
    for (const q of [-1, 1]) f = smin(f, cone(p, [q * 0.05, 1.47, 0.018], [q * 0.178 * B, 1.425, 0.012], 0.052, 0.062), 0.05);
    f = smax(smax(f, 0.925 - p[1], 0.014), p[1] - 1.468 - p[2] * 0.3, 8e-3);
    f += fold(p, 1 + 2.2 * gauss(p[1] - 1.04, 0.09)) + 25e-4 * Math.sin(p[1] * 95 + 3 * Math.sin(p[0] * 9 + seed)) * gauss(p[1] - 1, 0.07);
    return f - 16e-4 * zip(p) + 3e-3 * gauss(p[1] - 0.965, 4e-3);
  };
  const chest = (p) => {
    const t = smooth2(1, 1.16, p[1]);
    return [["LowerTorso", 1 - t], ["UpperTorso", t]];
  };
  part("top", "cloth", top, torso, [-0.3 * B, 0.89, -0.21], [0.3 * B, 1.55, 0.21], 0.0125, chest, (p) => (1 - 0.35 * zip(p)) * (p[1] < 0.965 ? 0.86 : 1) * (0.96 + 0.05 * wave(p[0] * 21, p[1] * 19, p[2] * 23)));
  const collar = (p) => smax(Math.abs(oval(p[0], p[2] - 8e-3 + (p[1] - 1.49) * 0.2, 0.071 - (p[1] - 1.49) * 0.12, 0.074, 2.1)) - 46e-4, Math.abs(p[1] - 1.48 - p[2] * 0.3) - 0.036, 6e-3) - 1e-3 * zip(p) + 14e-4 * gauss(p[1] - 1.456 - p[2] * 0.3, 3e-3);
  part("top", "cloth", top, collar, [-0.1, 1.41, -0.1], [0.1, 1.57, 0.11], 6e-3, () => [["UpperTorso", 1]], (p) => 1 - 0.35 * zip(p));
  const X = 0.2024;
  for (const [s, q] of [["Left", -1], ["Right", 1]]) {
    const el = 1.109, sleeve = (p) => {
      const crease = 38e-4 * gauss(p[1] - el, 0.075) * Math.sin(p[1] * 130 + 2 * Math.sin(p[2] * 24)) + 32e-4 * gauss(p[1] - 0.9, 0.05) * Math.sin(p[1] * 150 + p[2] * 30);
      let f = smin(cone(p, [q * 0.186 * mix(1, B, 0.7), 1.418, 0.012], [q * X, el, 0.01], 0.063 * mix(1, B, 0.6), 0.049), cone(p, [q * X, el, 0.01], [q * X, 0.875, -4e-3], 0.049, 0.037), 0.03);
      f = smax(f, 0.868 - p[1], 8e-3);
      return f + fold(p, 0.9) + crease + 25e-4 * gauss(p[1] - 0.905, 4e-3);
    };
    part("top", "cloth", top, sleeve, [Math.min(q * 0.1, q * 0.3), 0.84, -0.09], [Math.max(q * 0.1, q * 0.3), 1.52, 0.11], 0.0115, (p) => {
      const a = smooth2(1.05, 1.17, p[1]), b = smooth2(1.38, 1.49, p[1]) * 0.75;
      return [[s + "LowerArm", 1 - a], [s + "UpperArm", a * (1 - b)], ["UpperTorso", a * b]];
    }, (p) => 0.97 + 0.04 * wave(p[0] * 21, p[1] * 19, p[2] * 23));
    const c = q * X, fingers = [[-0.028, 0.076, 84e-4], [-95e-4, 0.085, 88e-4], [95e-4, 0.078, 84e-4], [0.027, 0.062, 74e-4]];
    const hand = (p) => {
      const y = p[1], u = (p[0] - c) * q;
      let f = smin(cone(p, [c, 0.895, 0], [c, 0.845, -2e-3], 0.026, 0.024) + 0.35 * Math.max(0, Math.abs(u) - 0.012), egg(p, [c, 0.805, -2e-3], [0.0175, 0.052, 0.041]), 0.022);
      fingers.forEach(([fz, l, r], i) => {
        const a = [c - q * 1e-3, 0.775 + (i === 3 ? 4e-3 : 0), fz - 3e-3], b = [c - q * 8e-3, a[1] - l * 0.5, fz * 1.05 - 4e-3], e = [c - q * 0.027, a[1] - l * 0.92, fz * 0.98 - 4e-3];
        f = smin(f, Math.min(cone(p, a, b, r * 1.08, r), cone(p, b, e, r, r * 0.8)), 6e-3);
      });
      f = smin(f, Math.min(cone(p, [c - q * 6e-3, 0.83, -0.032], [c - q * 0.018, 0.788, -0.054], 0.0135, 0.0105), cone(p, [c - q * 0.018, 0.788, -0.054], [c - q * 0.024, 0.758, -0.052], 0.0105, 82e-4)), 0.012);
      return Math.max(f, y - 0.9);
    };
    part("skin", "skin", tan, hand, [c - 0.055, 0.685, -0.075], [c + 0.055, 0.91, 0.05], 52e-4, (p) => {
      const a = smooth2(0.835, 0.88, p[1]);
      return [[s + "Hand", 1 - a], [s + "LowerArm", a]];
    }, (p) => {
      const r = smooth2(0.79, 0.7, p[1]);
      return [1, 1 - 0.09 * r, 1 - 0.1 * r];
    });
  }
  const lw = line([[0.8, 0.17], [0.92, 0.172], [1, 0.158], [1.06, 0.15]]), ld = line([[0.8, 0.11], [0.92, 0.116], [1, 0.108], [1.06, 0.1]]);
  const legs = (p) => {
    const x = Math.abs(p[0]), a = [x, p[1], p[2]];
    let f = Math.max(oval(p[0], p[2] - 8e-3, lw(p[1]) * B, ld(p[1]) * (0.35 + 0.65 * B), 2.3), 0.86 - p[1]);
    f = smin(f, egg(a, [0.075, 0.905, 0.052], [0.082, 0.085, 0.072]), 0.03);
    let l = smin(cone(a, [0.084 * B, 0.88, 4e-3], [0.092, 0.505, -6e-3], 0.086 * mix(1, B, 0.8), 0.063), cone(a, [0.092, 0.505, -6e-3], [0.092, 0.075, 0.012], 0.063, 0.058), 0.04);
    l = smin(l, egg(a, [0.092, 0.37, 0.024], [0.05, 0.13, 0.05]), 0.03);
    f = smin(f, l, 0.032);
    f = smax(f, 35e-4 - x - Math.max(0, p[1] - 0.835) * 3, 0.012);
    f += fold(p, 0.8) + 4e-3 * gauss(p[1] - 0.5, 0.07) * Math.sin(p[1] * 95 + 9 * p[2] + p[0] * 14) + 55e-4 * gauss(p[1] - 0.12, 0.055) * Math.sin(p[1] * 140 + 2 * Math.sin(p[2] * 22 + p[0] * 9)) + 45e-4 * gauss(p[1] - 0.84, 0.06) * (p[2] < 0 ? 1 : 0.6) * Math.sin(p[1] * 80 + x * 60);
    return smax(f, 0.052 + (p[2] > 0 ? -0.22 : 0.1) * p[2] - p[1], 6e-3);
  };
  part("bottom", "cloth", bottom, legs, [-0.26 * B, 0.02, -0.19], [0.26 * B, 1.05, 0.19], 0.0125, (p) => {
    const s = p[0] < 0 ? "Left" : "Right", kn = smooth2(0.43, 0.57, p[1]), hip = smooth2(0.8, 0.97, p[1] + Math.max(0, 0.05 - Math.abs(p[0])) * 1.2);
    return [[s + "LowerLeg", 1 - kn], [s + "UpperLeg", kn * (1 - hip)], ["LowerTorso", kn * hip]];
  }, (p) => {
    const worn = 0.16 * gauss(p[1] - 0.66, 0.16) * smooth2(0, -0.06, p[2]);
    return (1 + worn) * (0.95 + 0.06 * wave(p[0] * 25, p[1] * 17, p[2] * 25)) * (1 - 0.3 * gauss(Math.abs(p[0]) - 0.158 * B, 4e-3));
  });
  for (const [s, q] of [["Left", -1], ["Right", 1]]) {
    const c = q * 0.0915, wide = line([[-0.205, 0.03], [-0.17, 0.045], [-0.11, 0.052], [-0.03, 0.043], [0.05, 0.039], [0.09, 0.03]]);
    const shoe = (p) => {
      const x = p[0] - c - q * 8e-3 * smooth2(0.02, -0.15, p[2]), zz = p[2], len2 = Math.max(-0.203 - zz, zz - 0.083);
      const plan = Math.max(Math.abs(x) - wide(zz), len2), round = smax(plan, len2, 0.03), h = mix(0.052, 0.112, smooth2(-0.13, 0, zz)) - 0.35 * Math.max(0, -0.16 - zz);
      const upper = smax(smax(round + 4e-3 + 0.45 * Math.max(0, p[1] - 0.035), p[1] - h, 0.05), 0.012 - p[1], 4e-3), solid = smax(round, Math.max(p[1] - 0.029, 1e-3 + 0.05 * Math.max(0, -0.13 - zz) - p[1]), 6e-3);
      const lace = zz < -0.02 && zz > -0.115 ? 25e-4 * Math.max(0, Math.cos(zz * 380)) * gauss(x, 0.02) : 0;
      return Math.min(upper - lace, solid);
    };
    part("shoes", "shoe", shoes, shoe, [c - 0.075, -0.012, -0.225], [c + 0.075, 0.13, 0.105], 68e-4, () => [[s + "Foot", 1]], (p) => p[1] < 0.03 ? "sole" : 1);
    const m = out[out.length - 1], hex = (v) => [1, 3, 5].map((i) => (parseInt(v.slice(i, i + 2), 16) / 255) ** 2.2), a = hex(sole), b = hex(shoes);
    for (let i = 0; i < m.position.length / 3; i++) if (m.position[i * 3 + 1] / k < 0.03) for (let j = 0; j < 3; j++) m.shade[i * 3 + j] = a[j] / Math.max(b[j], 4e-3);
    else for (let j = 0; j < 3; j++) m.shade[i * 3 + j] = 1;
  }
  const eyes = [0.0315, 1.654, -0.0785], headF = (p) => {
    const x = Math.abs(p[0]), a = [x, p[1], p[2]];
    let f = egg(p, [0, 1.672, 0.012], [0.0755, 0.09, 0.0975]);
    f = smin(f, egg(p, [0, 1.622, -0.034], [0.057, 0.074, 0.058]), 0.035);
    f = smin(f, egg(p, [0, 1.572, -0.062], [0.026, 0.02, 0.022]), 0.03);
    f = smin(f, cone(a, [0.054, 1.602, 0], [0.018, 1.569, -0.055], 0.012, 0.011), 0.03);
    f = smin(f, egg(a, [0.042, 1.63, -0.054], [0.02, 0.018, 0.022]), 0.03);
    f = smin(f, cone(a, [8e-3, 1.677, -0.0865], [0.05, 1.676, -0.066], 85e-4, 7e-3), 0.014);
    f = smax(f, -egg(a, [0.031, 1.654, -0.1], [0.018, 0.0115, 0.0165]), 0.014);
    const lid = Math.hypot(x - eyes[0], p[1] - eyes[1], p[2] - eyes[2]) - 0.0133, open = Math.max(Math.abs(x - eyes[0]) / 0.0135, 0) ** 2 + ((p[1] - eyes[1] + 6e-4 - 0.05 * (x - eyes[0])) / 41e-4) ** 2 - 1;
    f = smin(f, smax(lid, -open * 45e-4, 14e-4), 6e-3);
    f = smin(f, Math.min(cone(p, [0, 1.668, -0.0885], [0, 1.632, -0.1105], 68e-4, 92e-4)), 0.012);
    f = smin(f, egg(a, [95e-4, 1.627, -0.0985], [78e-4, 62e-4, 95e-4]), 7e-3);
    f = smax(f, -egg(a, [62e-4, 1.6205, -0.1005], [32e-4, 3e-3, 48e-4]), 3e-3);
    f = smin(f, cone(a, [0, 1.6035, -0.0935], [0.0245, 1.5985, -0.0745], 46e-4, 22e-4), 8e-3);
    f = smin(f, cone(a, [0, 1.5935, -0.0905], [0.0225, 1.5965, -0.0745], 55e-4, 24e-4), 8e-3);
    f += 11e-4 * gauss(p[1] - 1.5982, 2e-3) * gauss(x, 0.02) * (p[2] < -0.07 ? 1 : 0);
    let ear = egg([x, p[1], p[2] + (p[1] - 1.645) * 0.2], [0.0785, 1.645, 0.014], [95e-4, 0.031, 0.0185]);
    ear = smax(ear, -egg([x, p[1], p[2]], [0.0885, 1.648, 0.011], [65e-4, 0.019, 0.0105]), 4e-3);
    f = smin(f, ear, 6e-3);
    f = smin(f, cone(p, [0, 1.44, 0.024], [0, 1.6, 0.018], 0.06, 0.051), 0.022);
    return smin(f, cone(a, [0.012, 1.475, -0.026], [0.05, 1.585, 0.028], 9e-3, 9e-3), 0.018);
  };
  const neck = (p) => {
    const t = smooth2(1.49, 1.575, p[1]);
    return [["UpperTorso", 1 - t], ["Head", t]];
  };
  part("skin", "skin", tan, headF, [-0.105, 1.43, -0.14], [0.105, 1.79, 0.13], 34e-4, neck, (p) => {
    const x = Math.abs(p[0]), lip = p[2] < -0.07 ? gauss(p[1] - 1.5985, 78e-4) * smooth2(0.029, 0.021, x) : 0, cheek = gauss(x - 0.045, 0.02) * gauss(p[1] - 1.625, 0.018) * (p[2] < 0 ? 1 : 0), brow = p[2] < -0.05 ? smooth2(52e-4, 26e-4, Math.abs(p[1] - 1.6795 + (x - 0.03) ** 2 * 6)) * smooth2(9e-3, 0.014, x) * smooth2(0.054, 0.046, x) : 0;
    const line2 = Math.hypot(x - eyes[0], p[1] - eyes[1], p[2] - eyes[2]) < 0.0152 && Math.abs(p[1] - eyes[1]) < 85e-4 && p[1] > eyes[1] ? 0.45 : 0, c = [1 - 0.12 * lip, 1 - 0.36 * lip - 0.1 * cheek, 1 - 0.34 * lip - 0.1 * cheek];
    return c.map((v) => v * (1 - 0.82 * brow) * (1 - line2) * (0.98 + 0.025 * wave(p[0] * 90, p[1] * 80, p[2] * 90)));
  });
  for (const q of [-1, 1]) {
    const c = [q * eyes[0], eyes[1], eyes[2]], look = (p) => Math.acos(clamp(-(p[2] - c[2]) / Math.hypot(p[0] - c[0], p[1] - c[1], p[2] - c[2]), -1, 1));
    part("eyes", "eye", "#e9e4de", (p) => Math.hypot(p[0] - c[0], p[1] - c[1], p[2] - c[2]) - 0.0119, c.map((v) => v - 0.016), c.map((v) => v + 0.016), 18e-4, () => [["Head", 1]], (p) => {
      const a = look(p);
      return a < 0.19 ? 0.01 : a < 0.45 ? [0.16, 0.1, 0.06] : a < 0.5 ? 0.06 : 0.86;
    });
  }
  const lock = (p) => {
    const a = Math.atan2(p[0], p[2] + 0.02);
    return 16e-4 * Math.sin(a * 23 + 4 * Math.sin(p[1] * 21 + a * 2) + seed) + 7e-4 * Math.sin(a * 71 + 5 * Math.sin(p[1] * 26 + seed));
  };
  const hairF = (p) => {
    const x = Math.abs(p[0]), front = p[2] < -0.02;
    let f = egg(p, [0, 1.683, 0.018], [0.0855, 0.097, 0.107]);
    if (long) f = smin(f, Math.max(oval(p[0], p[2] - 0.05, 0.084, 0.062, 2.2), Math.max(p[1] - 1.68, 1.47 - p[1])), 0.03);
    const forehead = 1.717 - x * 0.35 + 4e-3 * Math.sin(p[0] * 210), side = 1.662 - 0.35 * (p[2] + 0.02), back = long ? 1.46 : 1.6;
    const edge = front ? mix(forehead, 1.67, smooth2(0.052, 0.078, x)) : mix(Math.min(side, 1.68), back, smooth2(-5e-3, 0.045, p[2] - 0.012));
    f = smax(f, (edge - p[1]) * 0.8, 9e-3);
    f = smax(f, -(headF(p) + 4e-3), 2e-3);
    return f + lock(p) * smooth2(edge - 0.01, edge + 0.03, p[1]);
  };
  part("hair", "hair", hair, hairF, [-0.115, long ? 1.45 : 1.57, -0.125], [0.115, 1.8, 0.15], 48e-4, neck, (p) => 0.95 + 160 * lock(p) + 0.12 * Math.sin(Math.atan2(p[0], p[2] + 0.02) * 190 + 9 * Math.sin(p[1] * 40)));
  return { meshes: out, height, build };
}
var X1 = V(1);
var Y1 = V(0, 1);

// src/glb.mjs
var linear = (hex) => [1, 3, 5].map((i) => (parseInt(hex.slice(i, i + 2), 16) / 255) ** 2.2);
var LOOK = { glass: ["#0b1013", 0, 0.04, 0.7], black: ["#08080a", 0, 0.32], gap: ["#040404", 0, 1], trim: ["#141517", 0, 0.8], bowl: ["#1d2023", 0.7, 0.3], cover: ["#ffffff", 0, 0.02, 0.14], light: ["#ffffff", 0, 0.4, 1, "#eaf3ff"], beam: ["#dfe8ee", 0.7, 0.12], red: ["#4c0407", 0, 0.14], glow: ["#ff2a22", 0, 0.4, 1, "#ff1610"], mesh: ["#050506", 0, 0.7], chrome: ["#d5d8dd", 1, 0.1], plate: ["#ececea", 0, 0.5], eu: ["#123a9c", 0, 0.5], under: ["#060607", 0, 1], cloth: ["#222326", 0, 0.96], rubber: ["#111112", 0, 0.9], groove: ["#030303", 0, 1], alloy: ["#aeb2b7", 0.92, 0.27], disc: ["#74777a", 0.9, 0.42] };
var Glb = class {
  constructor() {
    this.bin = [];
    this.size = 0;
    this.json = { asset: { version: "2.0", generator: "crashsmith" }, scene: 0, scenes: [{ nodes: [] }], nodes: [], meshes: [], materials: [], accessors: [], bufferViews: [], buffers: [] };
    this.known = /* @__PURE__ */ new Map();
  }
  data(array, type, target, bounds) {
    const raw = Buffer.from(array.buffer, array.byteOffset, array.byteLength), pad2 = (4 - raw.length % 4) % 4, width = { SCALAR: 1, VEC3: 3, VEC4: 4, MAT4: 16 }[type], j = this.json;
    j.bufferViews.push({ buffer: 0, byteOffset: this.size, byteLength: raw.length, ...target ? { target } : {} });
    this.bin.push(raw, Buffer.alloc(pad2));
    this.size += raw.length + pad2;
    const a = { bufferView: j.bufferViews.length - 1, componentType: array instanceof Float32Array ? 5126 : array instanceof Uint32Array ? 5125 : 5123, count: array.length / width, type };
    if (bounds) {
      a.min = [Infinity, Infinity, Infinity];
      a.max = [-Infinity, -Infinity, -Infinity];
      for (let i = 0; i < array.length; i++) {
        a.min[i % 3] = Math.min(a.min[i % 3], array[i]);
        a.max[i % 3] = Math.max(a.max[i % 3], array[i]);
      }
    }
    return j.accessors.push(a) - 1;
  }
  material(name2, [color, metal = 0, rough = 0.8, alpha = 1, glow], extra = {}) {
    const key = name2 + color;
    if (!this.known.has(key)) this.known.set(key, this.json.materials.push({ name: name2, pbrMetallicRoughness: { baseColorFactor: [...linear(color), alpha], metallicFactor: metal, roughnessFactor: rough }, ...alpha < 1 ? { alphaMode: "BLEND" } : {}, ...glow ? { emissiveFactor: linear(glow) } : {}, ...extra }) - 1);
    return this.known.get(key);
  }
  mesh(name2, m, material, move = [0, 0, 0]) {
    const p = new Float32Array(m.position);
    for (let i = 0; i < p.length; i++) p[i] += move[i % 3];
    const at = { POSITION: this.data(p, "VEC3", 34962, true), NORMAL: this.data(new Float32Array(m.normal), "VEC3", 34962) };
    if (m.shade) {
      at.COLOR_0 = this.data(new Float32Array(m.shade), "VEC3", 34962);
      at.JOINTS_0 = this.data(new Uint16Array(m.bones), "VEC4", 34962);
      at.WEIGHTS_0 = this.data(new Float32Array(m.weights), "VEC4", 34962);
    }
    return this.json.meshes.push({ name: name2, primitives: [{ attributes: at, indices: this.data(new Uint32Array(m.index), "SCALAR", 34963), material }] }) - 1;
  }
  node(o, root = true) {
    const i = this.json.nodes.push(o) - 1;
    if (root) this.json.scenes[0].nodes.push(i);
    return i;
  }
  toBuffer() {
    this.json.buffers = [{ byteLength: this.size }];
    let head = Buffer.from(JSON.stringify(this.json));
    head = Buffer.concat([head, Buffer.alloc((4 - head.length % 4) % 4, 32)]);
    const u32 = (...n2) => {
      const b = Buffer.alloc(n2.length * 4);
      n2.forEach((x, i) => b.writeUInt32LE(x >>> 0, i * 4));
      return b;
    };
    return Buffer.concat([u32(1179937895, 2, 28 + head.length + this.size, head.length, 1313821514), head, u32(this.size, 5130562), ...this.bin]);
  }
};
function carGlb(card, { detail = 1, color = "#8e1b1d" } = {}) {
  const spec = deriveSpec(card), model = carModel(spec, { detail }), g = new Glb(), look = (m) => g.material(m, m === "paint" ? [color, 0.45, 0.38] : LOOK[m], m === "paint" ? { doubleSided: true, extensions: { KHR_materials_clearcoat: { clearcoatFactor: 1, clearcoatRoughnessFactor: 0.03 } } } : m === "under" ? { doubleSided: true } : {});
  g.json.extensionsUsed = ["KHR_materials_clearcoat"];
  const children = model.meshes.map((m) => g.node({ name: `${m.name}_${m.material}`, mesh: g.mesh(m.name, m, look(m.material)), translation: [0, spec.comHeight, 0] }, false)), wheel = model.wheel.map((m) => [m, g.mesh(m.name, m, look(m.material))]);
  let i = 0;
  for (const axle of ["front", "rear"]) for (const side of [-1, 1]) children.push(g.node({ name: `Wheel${++i}`, translation: [side * spec.axles[axle].track / 2, spec.tire.radius, spec.axles[axle].z], ...side < 0 ? { rotation: [0, 1, 0, 0] } : {}, children: wheel.map(([m, mesh]) => g.node({ name: `Wheel${i}_${m.material}`, mesh }, false)) }, false));
  g.node({ name: card.name ?? "Car", children, extras: { tag: "CrashsmithCar", card } });
  return g.toBuffer();
}
function personGlb(options = {}) {
  const model = personModel(options), g = new Glb(), h = model.height, ids = [], rough = { cloth: 0.93, skin: 0.52, hair: 0.5, shoe: 0.62, eye: 0.08 };
  for (const [name2, up, x, y] of BONES) {
    const p = up && BONES.find((b) => b[0] === up), id = g.node({ name: name2, translation: [(x - (p?.[2] ?? 0)) * h, (y - (p?.[3] ?? 0)) * h, 0] }, false);
    ids.push(id);
    if (up) (g.json.nodes[ids[BONES.indexOf(p)]].children ??= []).push(id);
  }
  const back = new Float32Array(BONES.length * 16);
  BONES.forEach(([, , x, y], i) => back.set([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, -x * h, -y * h, 0, 1], i * 16));
  g.json.skins = [{ joints: ids, skeleton: ids[0], inverseBindMatrices: g.data(back, "MAT4") }];
  g.json.scenes[0].nodes.push(ids[0]);
  for (const [i, m] of model.meshes.entries()) g.node({ name: `${m.name}${i}`, mesh: g.mesh(m.name, m, g.material(m.material + m.color, [m.color, 0, rough[m.material]])), skin: 0 });
  return g.toBuffer();
}

// src/rbxmx.mjs
var esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, "");
var n = 0;
var item = (cls, props, inside = "") => `<Item class="${cls}" referent="R${n++}"><Properties>${props}</Properties>${inside}</Item>`;
var name = (s) => `<string name="Name">${esc(s)}</string>`;
var code = (s) => `<ProtectedString name="Source">${esc(s)}</ProtectedString>`;
var folder = (title, ...inside) => item("Folder", name(title), inside.join(""));
var module = (title, source) => item("ModuleScript", name(title) + code(source));
var script = (title, source, context) => item("Script", `${name(title)}${code(source)}<token name="RunContext">${context}</token>`);
var text = (title, value2) => item("StringValue", `${name(title)}<string name="Value">${esc(value2)}</string>`);
var file = (...items) => `<roblox version="4">${items.join("")}</roblox>
`;

// files:files
var KIT = { "kit/Body.luau": '--!strict\n-- The human body: how heavy each part is, how far each joint bends, how strong the muscles are,\n-- and when a person keeps their balance.\nlocal Injury = require(script.Parent.Injury)\n\nlocal Body = {}\nlocal G = 9.81\n\n-- Share of body weight, men, de Leva 1996. Hands and feet are in the table too.\nBody.Mass = {\n	Head = 0.0694,\n	UpperTorso = 0.3229,\n	LowerTorso = 0.1117,\n	UpperArm = 0.0271,\n	LowerArm = 0.0162,\n	Hand = 0.0061,\n	UpperLeg = 0.1416,\n	LowerLeg = 0.0433,\n	Foot = 0.0137,\n}\n-- Parts of both Roblox rigs.\nBody.Parts = {\n	Head = Body.Mass.Head,\n	UpperTorso = Body.Mass.UpperTorso,\n	LowerTorso = Body.Mass.LowerTorso,\n	Torso = Body.Mass.UpperTorso + Body.Mass.LowerTorso,\n	["Left Arm"] = 0.0494,\n	["Right Arm"] = 0.0494,\n	["Left Leg"] = 0.1986,\n	["Right Leg"] = 0.1986,\n} :: { [string]: number }\nfor _, side in { "Left", "Right" } do\n	for _, name in { "UpperArm", "LowerArm", "Hand", "UpperLeg", "LowerLeg", "Foot" } do\n		Body.Parts[side .. name] = (Body.Mass :: any)[name]\n	end\nend\n\n-- Degrees. `bend`: a hinge, from straight to fully bent, + is forward. Otherwise a cone around\n-- `tilt` (forward, outward) with a half angle and a twist. `strong`: what trained muscles hold, Nm.\nexport type Joint = { bend: { number }?, tilt: { number }?, cone: number?, twist: number?, strong: number, slack: number }\nBody.Joints = {\n	Neck = { tilt = { 0, 0 }, cone = 50, twist = 60, strong = 25, slack = 1.5 },\n	Waist = { tilt = { 12, 0 }, cone = 32, twist = 30, strong = 160, slack = 8 },\n	Shoulder = { tilt = { 55, 40 }, cone = 92, twist = 70, strong = 60, slack = 1.5 },\n	Elbow = { bend = { 0, 145 }, strong = 55, slack = 0.8 },\n	Wrist = { tilt = { 0, 0 }, cone = 60, twist = 5, strong = 10, slack = 0.3 },\n	Hip = { tilt = { 48, 8 }, cone = 64, twist = 35, strong = 180, slack = 3 },\n	Knee = { bend = { -140, 0 }, strong = 170, slack = 1.5 },\n	Ankle = { tilt = { -12, 0 }, cone = 32, twist = 12, strong = 90, slack = 1 },\n} :: { [string]: Joint }\n\n--- "LeftKnee", "Left Hip" and "Knee" all mean the knee.\nfunction Body.joint(name: string): Joint?\n	local plain = string.gsub(string.gsub(name, "^Left ?", ""), "^Right ?", "")\n	return Body.Joints[plain]\nend\n\n--- Muscle tone after a blow, 0 limp to 1 braced. A stunned body is loose, then it protects itself.\nfunction Body.tone(since: number, stunned: number): number\n	if since < 0.12 then\n		return 0.05 -- faster than any reflex\n	elseif since < stunned then\n		return 0.03\n	end\n	return math.min(0.35, 0.03 + (since - stunned) * 0.25)\nend\n\n--- Stand, stagger or fall after a push that changed the speed by `push` m/s. The body is an\n--- inverted pendulum: a step has to land beyond the point it would tip over.\nfunction Body.balance(push: number, height: number?, weak: number?): (string, number)\n	local h = (height or 1.75) * 0.55\n	local tip = push / math.sqrt(G / h)\n	local reach = 0.36 * (height or 1.75) * (1 - 0.6 * math.clamp(weak or 0, 0, 1))\n	if tip < 0.1 then\n		return "stand", 0\n	elseif tip < reach * 1.6 then\n		return "stagger", math.ceil((tip - 0.1) / (reach * 0.55))\n	end\n	return "fall", 0\nend\n\nexport type Harm = { damage: number, legs: number, stunned: number, down: boolean, death: number }\n--- Landing on the feet at `speed` m/s.\nfunction Body.landing(speed: number): Harm\n	-- Bent knees take a drop of 1.3 m (5 m/s) without harm.\n	local over = math.max(0, speed - 5)\n	local death = if over > 0 then Injury.fall(speed) else 0\n	local legs = math.clamp(over / 7, 0, 1)\n	return { damage = Injury.damage(death, legs * 0.8), legs = legs, stunned = legs * 2.5, down = speed > 6.5, death = death }\nend\n--- Hit by a vehicle at `speed` m/s.\nfunction Body.struck(speed: number): Harm\n	local kmh = speed * 3.6\n	local death, severe = Injury.pedestrian(kmh), Injury.pedestrianSevere(kmh)\n	return {\n		damage = Injury.damage(death, severe),\n		legs = math.clamp((kmh - 12) / 40, 0, 1),\n		stunned = math.clamp(severe * 6, 0, 6),\n		down = kmh > 7,\n		death = death,\n	}\nend\n--- What happened to a person in a seat, from an Occupant.\nfunction Body.seated(o: any): Harm\n	local head, chest = Injury.head(o.hic), Injury.chest(o.chestG)\n	local serious = Injury.any(head, chest)\n	-- Of the seriously hurt only a part die, but almost everybody once the head takes a multiple.\n	local death = Injury.any(Injury.head(o.hic * 0.45), math.max(0, Injury.chest(o.chestG * 0.7) - 0.12))\n	if o.ejected then\n		death = Injury.any(death, 0.35)\n	end\n	return { damage = if o.headG < 25 and o.chestG < 22 then 0 else Injury.damage(death, serious), legs = 0, stunned = math.min(6, o.hic / 250), down = false, death = death }\nend\n\nexport type Gait = { velocity: vector, lean: vector }\nfunction Body.gait(): Gait\n	return { velocity = vector.zero, lean = vector.zero }\nend\n--- Walking with weight. Takes the speed the player asks for and gives the one legs can deliver,\n--- plus how far the body leans into it, in radians. `grip` 1 is dry ground, 0.12 ice.\nfunction Body.walk(g: Gait, want: vector, dt: number, grip: number?, hurt: number?): (vector, vector)\n	local limp = 1 - 0.65 * math.clamp(hurt or 0, 0, 1)\n	want *= limp\n	local gap = want - g.velocity\n	local need = vector.magnitude(gap)\n	local slowing = vector.dot(want, g.velocity) < vector.dot(g.velocity, g.velocity) * 0.98\n	-- About 6 m/s\xB2 to push off, 8 to stop or turn, never more than the shoe\'s grip.\n	local most = math.min(if slowing then 8 else 6, 0.85 * G * (grip or 1)) * limp\n	local change = vector.zero\n	if need > 1e-4 then\n		change = gap * (math.min(need, most * dt) / need)\n	end\n	g.velocity += change\n	local lean = change / math.max(dt, 1e-4) / G * 0.55\n	local size = vector.magnitude(lean)\n	if size > 0.35 then\n		lean *= 0.35 / size\n	end\n	g.lean += (lean - g.lean) * math.min(1, dt * 9)\n	return g.velocity, g.lean\nend\n\nreturn Body\n', "kit/Car.luau": '--!strict\n--!native\n-- A whole car. The game\'s engine moves one solid box; this module works out every force on it in\n-- small steps of its own, so a car drives the same at 30 and at 240 frames per second.\n-- Metres, kilograms, seconds, newtons. Axes as in Roblox: x right, y up, z back.\nlocal Tire = require(script.Parent.Tire)\nlocal Crush = require(script.Parent.Crush)\nlocal Occupant = require(script.Parent.Occupant)\n\nlocal Car = {}\nlocal G = 9.81\nlocal STEP = 1 / 480\nCar.Step = STEP\n\nexport type Body = { p: vector, v: vector, w: vector, x: vector, y: vector, z: vector }\nexport type Input = { throttle: number, brake: number, steer: number, handbrake: number, gear: number?, clutch: number? }\nexport type Ground = { point: vector, normal: vector, surface: Tire.Surface, velocity: vector? }\nexport type Wheel = {\n	mount: vector,\n	front: boolean,\n	left: number,\n	reach: number,\n	speed: number,\n	spin: number,\n	turn: number,\n	angle: number,\n	tire: Tire.State,\n	load: number,\n	abs: boolean,\n	heat: number,\n	flat: boolean,\n	bent: number,\n	jam: number,\n	drive: number,\n	grounded: boolean,\n	bump: number,\n	along: number,\n}\nexport type State = {\n	spec: any,\n	wheels: { Wheel },\n	crush: Crush.State,\n	rpm: number,\n	gear: number,\n	shifting: number,\n	since: number,\n	wait: number,\n	throttle: number,\n	boost: number,\n	steer: number,\n	fuel: boolean,\n	coolant: number,\n	temp: number,\n	alive: boolean,\n	esc: { number },\n	water: number,\n	gravity: vector,\n	accel: vector,\n	travelled: number,\n	occupants: { [any]: Occupant.State },\n	skid: number,\n	-- Force and torque from outside, such as another car. Used once, for one frame.\n	outside: { vector }?,\n}\n\nlocal RAYS = { 0, 0.6, -0.6 }\n\nfunction Car.new(spec: any): State\n	local wheels = {}\n	for i = 1, 4 do\n		local front, left = i <= 2, if i % 2 == 1 then -1 else 1\n		local axle = if front then spec.axles.front else spec.axles.rear\n		wheels[i] = {\n			mount = vector.create(left * axle.track / 2, axle.mount, axle.z),\n			front = front,\n			left = left,\n			reach = axle.rest,\n			speed = 0,\n			spin = 0,\n			turn = 0,\n			angle = 0,\n			tire = Tire.new(),\n			load = axle.load,\n			abs = false,\n			heat = 40,\n			flat = false,\n			bent = 0,\n			jam = 0,\n			drive = spec.driven[i],\n			grounded = false,\n			bump = 0,\n			along = 0,\n		}\n	end\n	return {\n		spec = spec,\n		wheels = wheels,\n		crush = Crush.new(spec.crush),\n		rpm = spec.engine.idle,\n		gear = 1,\n		shifting = 0,\n		since = 1,\n		wait = 0,\n		throttle = 0,\n		boost = 0,\n		steer = 0,\n		fuel = true,\n		coolant = 1,\n		temp = 90,\n		alive = true,\n		esc = { 0, 0, 0, 0 },\n		water = 0,\n		gravity = vector.create(0, -G, 0),\n		accel = vector.zero,\n		travelled = 0,\n		occupants = {},\n		skid = 0,\n	}\nend\n\n--- Start at `speed` m/s with turning wheels and a fitting gear.\nfunction Car.setSpeed(s: State, speed: number)\n	local box, engine = s.spec.gears, s.spec.engine\n	local turn = speed / s.spec.tire.radius\n	for _, w in s.wheels do\n		w.spin, w.along = turn, speed\n	end\n	if speed <= 0 then\n		return\n	end\n	local function at(g: number): number\n		return turn * box[g] * box.final * 9.5493\n	end\n	s.gear = 1\n	while s.gear < #box and at(s.gear) > engine.redline * 0.45 do\n		s.gear += 1\n	end\n	s.rpm = math.max(engine.idle, at(s.gear))\nend\n\n--- Three rays per wheel, so that a kerb lifts the tyre bit by bit and not in one jump.\n--- Calls `cast(origin, direction)` and expects a distance, a normal and a surface back.\nfunction Car.feel(s: State, b: Body, cast: (vector, vector) -> (number?, vector?, Tire.Surface?, vector?)): { Ground | false }\n	local out: { Ground | false } = {}\n	for i, w in s.wheels do\n		local axle = if w.front then s.spec.axles.front else s.spec.axles.rear\n		local r = s.spec.tire.radius\n		local top = b.p + b.x * w.mount.x + b.y * w.mount.y + b.z * w.mount.z\n		local length = axle.longest + r + 0.15 + math.max(0, -vector.dot(b.v, b.y)) / 30\n		local best, normal, surface, moving = math.huge, nil :: vector?, nil :: Tire.Surface?, nil :: vector?\n		for _, part in RAYS do\n			local ahead = part * r\n			local t, n, k, v = cast(top - b.z * ahead, b.y * -length)\n			if t and n and vector.dot(n, b.y) > 0.3 then\n				local bottom = t - math.sqrt(r * r - ahead * ahead) + r\n				if bottom < best then\n					best, normal, surface, moving = bottom, n, k, v\n				end\n			end\n		end\n		out[i] = if normal then { point = top - b.y * best, normal = normal, surface = surface or Tire.surface(nil), velocity = moving } else false\n	end\n	return out\nend\n\nlocal function torqueAt(curve: { { number } }, rpm: number): number\n	if rpm <= curve[1][1] then\n		return curve[1][2] * math.max(0, rpm / curve[1][1])\n	end\n	for i = 2, #curve do\n		if rpm <= curve[i][1] then\n			local a, b = curve[i - 1], curve[i]\n			return a[2] + (b[2] - a[2]) * (rpm - a[1]) / (b[1] - a[1])\n		end\n	end\n	return 0\nend\nCar.torqueAt = torqueAt\n\nlocal function ratio(s: State): number\n	local g = s.gear\n	local box = s.spec.gears\n	return if g == 0 then 0 elseif g < 0 then -box.reverse * box.final else box[g] * box.final\nend\n\n-- Which gear a calm or a hurried driver would take.\nlocal function choose(s: State, speed: number, want: number, dt: number)\n	local e, box = s.spec.engine, s.spec.gears\n	s.since += dt\n	if s.shifting > 0 then\n		s.shifting -= dt\n		return\n	end\n	if s.gear < 1 or #box < 2 or s.since < 0.35 then\n		return\n	end\n	local r = s.spec.tire.radius\n	local function at(g: number): number\n		return math.abs(speed) / r * box[g] * box.final * 9.5493\n	end\n	local calm = e.idle * 2.1 + (e.redline * 0.955 - e.idle * 2.1) * want ^ 1.3\n	local g = s.gear\n	if g < #box and at(g) > calm then\n		-- Under full power only shift when the next gear pulls at least as hard or the engine is out of breath.\n		g += 1\n	elseif g > 1 then\n		local low = e.idle * 1.45 + (e.redline * 0.9 - e.idle * 1.45) * want ^ 2.2\n		local below = at(g - 1)\n		if at(g) < low and below < math.min(calm * 0.94, e.redline * 0.93) then\n			g -= 1\n		end\n	end\n	if g ~= s.gear then\n		s.gear = g\n		s.shifting = box.shift\n		s.since = 0\n	end\nend\n\n--- Steering that a keyboard can handle: the lock shrinks with speed to what the tyres can use,\n--- and a free wheel turns into the slide on its own, as caster makes it do in a real car.\nlocal function steering(s: State, b: Body, i: Input, speed: number, dt: number)\n	local k = s.spec.steer\n	local v = math.max(math.abs(speed), 1)\n	local useful = s.spec.wheelbase * s.spec.tire.grip * G / (v * v) + s.spec.tire.slipY * 1.15\n	local most = math.min(k.lock, math.max(useful, 0.035))\n	local want = math.clamp(i.steer, -1, 1) * most\n	if speed > 4 then\n		local side = vector.dot(b.v, b.x) + -vector.dot(b.w, b.y) * s.spec.axles.front.z * -1\n		local slide = math.atan2(side, speed)\n		if math.abs(slide) > 0.05 then\n			want += slide * k.assist\n		end\n	end\n	want = math.clamp(want, -k.lock, k.lock)\n	local rate = k.rate * dt\n	s.steer += math.clamp(want - s.steer, -rate, rate)\nend\n\n--- Moves everything on by one frame. `ground` comes from Car.feel, `hits` from the crumple zones.\n--- Returns the mean force and torque (world axes, about the centre of mass, without gravity).\nfunction Car.step(s: State, start: Body, input: Input, ground: { Ground | false }, hits: { Crush.Hit }?, time: number): (vector, vector, Body)\n	local k = s.spec\n	local n = math.max(1, math.ceil(time / STEP - 0.01))\n	local dt = time / n\n	local b: Body = table.clone(start)\n	local total, twist = vector.zero, vector.zero\n	local e, box = k.engine, k.gears\n	local fwd = -vector.dot(b.v, b.z)\n	local r = k.tire.radius\n	local wheels = s.wheels\n\n	-- Pedals. Pressing back while rolling forward brakes; at a standstill it reverses.\n	local gas, stop = math.clamp(input.throttle, 0, 1), math.clamp(input.brake, 0, 1)\n	local hold = math.clamp(input.handbrake, 0, 1)\n	if input.gear then\n		if input.gear ~= s.gear and s.shifting <= 0 then\n			s.gear = math.clamp(math.round(input.gear), -1, #box)\n			s.shifting = box.shift\n		end\n	else\n		s.wait = if stop > 0 and gas == 0 and math.abs(fwd) < 0.4 and hold == 0 then s.wait + time else 0\n		if s.wait > 0.35 and s.gear > 0 then\n			s.gear = -1\n		elseif gas > 0 and fwd > -0.6 and s.gear < 1 then\n			s.gear = 1\n		end\n		if s.gear == -1 then\n			gas, stop = stop, gas\n		end\n		choose(s, fwd, gas, time)\n	end\n	if not s.alive then\n		gas = 0\n	end\n	local still = gas == 0 and stop == 0 and math.abs(fwd) < 0.3\n	if still and not input.gear then\n		stop = 0.4 -- a driver keeps a foot on the brake\n	end\n	steering(s, b, input, fwd, time)\n\n	local gear = ratio(s)\n	local inertia = k.inertia\n	local iw = k.tire.inertia\n	local axle0 = k.wheelbase\n	s.skid = 0\n	\n\n	for _ = 1, n do\n		local force, torque = vector.zero, vector.zero\n		local speed = -vector.dot(b.v, b.z)\n		local lateral = vector.dot(b.v, b.x)\n		local yaw = vector.dot(b.w, b.y)\n\n		local locked = e.idle == 0 or math.abs(wheels[1].drive * (wheels[1].spin + wheels[2].spin) + wheels[3].drive * (wheels[3].spin + wheels[4].spin)) * math.abs(gear) * 9.5493 >= e.idle * 1.6\n		-- Traction control: no more torque than the driven tyres can turn into thrust.\n		local cap = math.huge\n		if k.aids.tc and gear ~= 0 then\n			cap = 0\n			-- The engine\'s flywheel turns along with the wheels.\n			local heavy = iw + e.inertia * gear * gear / 2\n			for _, w in wheels do\n				if w.drive > 0 then\n					local along = w.along * math.sign(gear)\n					local goal = (math.max(along, 0) * (1 + 0.9 * k.tire.slipX) + 0.35) / r\n					cap += math.max(0, w.tire.fx * math.sign(gear) * r + heavy * (goal - w.spin * math.sign(gear)) / 0.05)\n				end\n			end\n			cap /= math.abs(gear) * box.efficiency\n		end\n\n		-- Engine.\n		s.throttle += (gas - s.throttle) * math.min(1, dt / 0.06)\n		s.boost += (s.throttle - s.boost) * math.min(1, dt / (if s.throttle > s.boost then e.lag else 0.1))\n		local rpm = s.rpm\n		local gasNow = s.throttle\n		if s.shifting > 0 or rpm > e.redline then\n			gasNow = 0\n		end\n		local pull = torqueAt(e.torque, rpm) * (if e.lag > 0 then 0.55 + 0.45 * s.boost else 1) * e.scale\n		local te = 0\n		if s.alive then\n			te = math.min(pull * gasNow, if locked then cap else math.huge) - (e.drag[1] + e.drag[2] * rpm) * (1 - gasNow)\n			if e.idle > 0 and rpm < e.idle * 1.1 then\n				te += (e.idle * 1.1 - rpm) * 0.35\n			end\n		else\n			te = -(e.drag[1] + e.drag[2] * rpm) - (if rpm > 1 then 20 else 0)\n		end\n\n		-- Stability control: brake one wheel when the car turns more or less than the driver asks.\n		local esc = s.esc\n		esc[1], esc[2], esc[3], esc[4] = 0, 0, 0, 0\n		if k.aids.esc and speed > 6 and hold == 0 then\n			local ask = -speed * s.steer / (axle0 * (1 + (speed / k.steer.calm) ^ 2))\n			local most = 0.95 * k.tire.grip * G / speed\n			ask = math.clamp(ask, -most, most)\n			local off = yaw - ask\n			if math.abs(off) > 0.09 then\n				local over = off * (if math.abs(ask) > 0.02 then math.sign(ask) else math.sign(yaw)) > 0\n				local press = math.min((math.abs(off) - 0.09) * 9000, 2600)\n				if over then\n					-- yaw > 0 turns left: brake the front wheel on the outside.\n					esc[if yaw > 0 then 2 else 1] = press\n				else\n					esc[if ask > 0 then 3 else 4] = press * 0.6\n				end\n			end\n		end\n\n		local roll: { number } = { 0, 0 }\n		roll[1] = (wheels[2].reach - wheels[1].reach) * k.axles.front.bar\n		roll[2] = (wheels[4].reach - wheels[3].reach) * k.axles.rear.bar\n\n		for i, w in wheels do\n			local axle = if w.front then k.axles.front else k.axles.rear\n			local arm = b.x * w.mount.x + b.y * w.mount.y + b.z * w.mount.z\n			local top = b.p + arm\n			local g = ground[i]\n			-- Ackermann: the inner wheel turns more.\n			local angle = w.bent\n			if w.front and s.steer ~= 0 then\n				local t = math.tan(s.steer)\n				angle += math.atan(axle0 * t / (axle0 + k.steer.ackermann * w.left * -t * axle.track / 2))\n			end\n			w.angle = angle\n			local tire = w.tire\n			local away = math.huge\n			local up = 1\n			local moving = vector.zero\n			local radius = if w.flat then r * 0.75 else r\n			if g then\n				up = vector.dot(b.y, g.normal)\n				moving = g.velocity or vector.zero\n				if up > 0.2 then\n					away = vector.dot(top - g.point, g.normal) / up - radius\n				end\n			end\n			-- Rough ground shakes the wheel by the distance covered.\n			if g and g.surface.rough > 0 then\n				w.bump = g.surface.rough * (math.sin(s.travelled * 9.7 + i * 2.1) + 0.6 * math.sin(s.travelled * 23.3 + i * 4.3)) * 0.5\n				away -= w.bump\n			end\n			local squeeze = w.reach - away\n			local fz = 0\n			local closing = 0\n			if g and squeeze > 0 then\n				closing = w.speed - vector.dot(b.v + vector.cross(b.w, arm) - moving, g.normal) / up\n				fz = math.max(0, k.tire.stiffness * squeeze + 350 * closing)\n			end\n			-- Spring, damper, anti-roll bar, bump stop.\n			local x = axle.free - w.reach\n			-- Dampers let go at high speed, so a kerb is a thump and not a hammer.\n			local damp = (if w.speed < 0 then axle.bump else axle.rebound) / (1 + math.abs(w.speed) * 0.35)\n			local fs = math.max(0, axle.spring * x) + (if w.front then roll[1] else roll[2]) * -w.left\n			local short = axle.shortest + 0.02 - w.reach\n			if short > 0 then\n				-- Rubber: hard on the way in, tired on the way out.\n				fs += (short * 90e3 + short * short * 1.5e6) * (if w.speed > 0 then 0.3 else 1)\n			end\n			local m = k.tire.mass\n			w.speed += (fs + m * G - fz * up) / m * dt\n			w.speed /= 1 + damp * dt / m\n			fs -= damp * w.speed\n			w.reach += w.speed * dt\n			if w.reach > axle.longest then\n				w.reach, w.speed = axle.longest, math.min(0, w.speed)\n				if fz == 0 then\n					fs = 0\n				end\n			elseif w.reach < axle.shortest - 0.03 then\n				w.reach, w.speed = axle.shortest - 0.03, math.max(0, w.speed)\n			end\n			local push = fs + (if fz > 0 then m * G else 0)\n			force += b.y * push\n			torque += vector.cross(arm, b.y * push)\n\n			w.load = fz\n			w.grounded = fz > 0\n			local vx, vy = 0, 0\n			local rolling = r - math.clamp(squeeze, 0, 0.05) / 3\n			if g and fz > 0 then\n				local c, d = math.cos(angle), math.sin(angle)\n				local ahead = b.z * -c + b.x * d\n				ahead = vector.normalize(ahead - g.normal * vector.dot(ahead, g.normal))\n				local right = vector.cross(ahead, g.normal)\n				local foot = arm - b.y * (w.reach + radius)\n				local v = b.v + vector.cross(b.w, foot) - moving\n				vx, vy = vector.dot(v, ahead), vector.dot(v, right)\n				local surface = g.surface\n				local mu = k.tire.grip * surface.grip * Tire.wetness(surface, s.water, math.abs(vx), k.tire.pressure)\n				if w.flat then\n					mu *= 0.45\n				end\n				Tire.step(tire, k.tire, surface, mu, vx, vy, w.spin * rolling, fz, -w.left * axle.camber, dt)\n				local f = ahead * tire.fx + right * tire.fy\n				force += f\n				-- Suspension links carry part of the load past the springs.\n				torque += vector.cross(arm - b.y * (w.reach + radius - axle.link), f)\n				if tire.slip > 1.6 and math.abs(vx) + math.abs(w.spin * r) > 2 then\n					s.skid = math.max(s.skid, math.min(1, (tire.slip - 1.6) / 2))\n				end\n			else\n				Tire.step(tire, k.tire, Tire.surface(nil), 0, 0, 0, 0, 0, 0, dt)\n			end\n\n			w.spin -= tire.fx * rolling / iw * dt\n			w.along = vx\n			-- Brakes: heat, fade, ABS. Friction may stop a wheel, never turn it back.\n			local fade = 1 - 0.5 * math.clamp((w.heat - 450) / 400, 0, 1)\n			local want = stop * axle.brake * fade\n			w.abs = false\n			if k.aids.abs and math.abs(vx) > 1.5 and fz > 0 then\n				-- ABS keeps the wheel just short of its best slip.\n				local way = math.sign(vx)\n				local goal = vx * (1 - 0.95 * math.max(tire.peakX, 0.05)) / r\n				local most = math.max(0, -tire.fx * way * r + iw * (w.spin - goal) * way / 0.012)\n				w.abs = want > most\n				want = math.min(want, most)\n			end\n			want += esc[i]\n			if not w.front then\n				want += hold * k.brakes.hand\n			end\n			want += w.jam\n			local drag = want + (if g and fz > 0 then (g.surface.rolling * (if w.flat then 6 else 1)) * fz * r else 0.4)\n			w.heat += (want * math.abs(w.spin) / 4200 - (w.heat - 25) * (0.004 + math.abs(speed) * 0.0006)) * dt\n			local slow = drag / iw * dt\n			w.spin = if math.abs(w.spin) <= slow then 0 else w.spin - math.sign(w.spin) * slow\n		end\n\n		-- Clutch and gearbox. Solved as one impulse, so a stiff driveline can\'t blow up.\n		local we = rpm / 9.5493 + te / e.inertia * dt\n		if gear ~= 0 then\n			local wg, inv = 0, 0\n			for _, w in wheels do\n				wg += w.drive * w.spin * gear\n				inv += w.drive * w.drive * gear * gear / iw\n			end\n			local grab = e.peak * 1.6\n			if s.shifting > 0 then\n				grab = 0\n			elseif not locked then\n				-- Pulling away: the clutch slips and holds the engine where it pulls.\n				local bite = e.idle * 1.05 + (e.launch - e.idle) * s.throttle\n				grab = math.clamp((we * 9.5493 - bite) * 1.1, if gas > 0 then 12 else 0, e.peak * 1.6)\n				if gas == 0 and not input.gear then\n					grab = 0\n				end\n			end\n			if not locked then\n				grab = math.min(grab, math.max(12, cap))\n			end\n			for _, w in wheels do\n				if w.abs and w.drive > 0 then\n					grab = 0 -- the gearbox lets go while ABS works\n				end\n			end\n			if input.clutch then\n				grab *= 1 - math.clamp(input.clutch, 0, 1)\n			end\n			local pass = math.clamp((we - wg) / (1 / e.inertia + inv) / dt, -grab, grab)\n			we -= pass / e.inertia * dt\n			local out = pass * gear * (if pass > 0 then box.efficiency else 1)\n			for _, w in wheels do\n				w.spin += out * w.drive / iw * dt\n			end\n			-- Limited slip: friction between two sides of an axle, or between the axles.\n			for _, pair in k.locks do\n				local a, c = wheels[pair[1]], wheels[pair[2]]\n				local most = pair[3] + pair[4] * math.abs(out)\n				local t = math.clamp((a.spin - c.spin) * iw / 2 / dt, -most, most)\n				a.spin -= t / iw * dt\n				c.spin += t / iw * dt\n			end\n		end\n		s.rpm = math.clamp(we * 9.5493, 0, e.redline * 1.15)\n\n		-- Air.\n		local flow = vector.magnitude(b.v)\n		if flow > 1 then\n			force -= b.v * (0.6125 * k.aero.drag * flow)\n			local lift = -0.6125 * speed * speed\n			force += b.y * (lift * (k.aero.front + k.aero.rear))\n			torque += vector.cross(b.z * k.axles.front.z, b.y * (lift * k.aero.front)) + vector.cross(b.z * k.axles.rear.z, b.y * (lift * k.aero.rear))\n		end\n\n		if hits and #hits > 0 then\n			local f, t = Crush.step(s.crush, hits, b.p, b.x, b.y, b.z, b.v, b.w, dt)\n			force += f\n			torque += t\n		end\n\n		if s.outside then\n			force += s.outside[1]\n			torque += s.outside[2]\n		end\n\n		-- Move the copy, so that the next small step sees the result of this one.\n		total += force\n		twist += torque\n		local a = force / k.mass\n		b.v += (a + s.gravity) * dt\n		b.p += b.v * dt\n		local turn = vector.create(vector.dot(torque, b.x), vector.dot(torque, b.y), vector.dot(torque, b.z))\n		local wb = vector.create(vector.dot(b.w, b.x), vector.dot(b.w, b.y), vector.dot(b.w, b.z))\n		turn -= vector.cross(wb, vector.create(wb.x * inertia.x, wb.y * inertia.y, wb.z * inertia.z))\n		wb += vector.create(turn.x / inertia.x, turn.y / inertia.y, turn.z / inertia.z) * dt\n		b.w = b.x * wb.x + b.y * wb.y + b.z * wb.z\n		b.x = vector.normalize(b.x + vector.cross(b.w, b.x) * dt)\n		local y = b.y + vector.cross(b.w, b.y) * dt\n		b.y = vector.normalize(y - b.x * vector.dot(y, b.x))\n		b.z = vector.cross(b.x, b.y)\n		s.travelled += math.abs(speed) * dt\n		s.accel = vector.create(vector.dot(a, b.x), vector.dot(a, b.y) - G, vector.dot(a, b.z))\n		if (hits and #hits > 0) or vector.magnitude(s.accel) > 25 then\n			local flat = vector.create(s.accel.x, 0, s.accel.z)\n			for _, o in s.occupants do\n				local dent = 0\n				if (hits and #hits > 0) then\n					local _, deep = Crush.depth(s.crush, if o.door > 0 then "right" else "left")\n					dent = deep\n				end\n				Occupant.step(o, flat, dt, dent)\n			end\n		else\n			for _, o in s.occupants do\n				if o.awake > 0 then\n					Occupant.step(o, vector.zero, dt)\n				end\n			end\n		end\n	end\n	for _, w in wheels do\n		w.turn = (w.turn + w.spin * time) % (2 * math.pi)\n	end\n	s.outside = nil\n	Car.wear(s, time)\n	return total / n, twist / n, b\nend\n\n--- What a crash leaves behind: a leaking radiator, crooked wheels, flat tyres.\nfunction Car.wear(s: State, dt: number)\n	local c = s.crush\n	if c.worst > 0.02 then\n		local mean = Crush.depth(c, "front")\n		if mean > 0.18 then\n			s.coolant = math.max(0, s.coolant - dt * mean / 25)\n		end\n		if mean > 0.62 then\n			s.alive = false\n		end\n		local front = c.zones[1].columns\n		-- The two outer columns sit in front of the wheels.\n		for i = 1, 2 do\n			local deep = (if i == 1 then front[1] else front[9]).bent\n			local w = s.wheels[i]\n			w.bent = math.max(math.abs(w.bent), math.clamp((deep - 0.25) * 0.35, 0, 0.2)) * -w.left\n			if deep > 0.5 then\n				w.jam = 1500 * math.min(1, (deep - 0.5) * 8)\n				w.flat = true\n			end\n		end\n	end\n	local run = s.rpm / 6000\n	s.temp += ((90 + (1 - s.coolant) * 160) - s.temp) * dt * (0.01 + 0.03 * run)\n	if s.temp > 135 then\n		s.alive = false\n	end\nend\n\nreturn Car\n', "kit/Crush.luau": '--!strict\n--!native\n-- Crumple zones as real forces. The solver of a game stops a car within one step, which is why\n-- crashes there feel like hitting a wall with a brick. Here only the passenger cell is solid. In\n-- front of it, columns measure how deep an obstacle has come in and push back like folding steel.\nlocal Crush = {}\n\nexport type Column = { at: vector, across: number, up: number, share: number, peak: number, bent: number, force: number }\nexport type Zone = { name: string, axis: vector, side: vector, face: number, depth: number, base: number, rate: number, columns: { Column } }\nexport type State = { zones: { Zone }, cell: vector, middle: vector, hardest: number, worst: number }\n-- What a column looks at: a flat piece of an obstacle.\nexport type Hit = { zone: number, column: number, point: vector, normal: vector, body: Obstacle, theirs: number? }\nexport type Obstacle = {\n	id: any,\n	velocity: vector,\n	mass: number,\n	-- Force it can take before it breaks off, for posts and fences.\n	strength: number?,\n	-- Another car: its own zone shares the way.\n	depth: number?,\n	base: number?,\n	rate: number?,\n	moved: vector?,\n	impulse: vector?,\n	broken: boolean?,\n	force: number?,\n}\n\nlocal function zone(name: string, axis: vector, side: vector, face: number, depth: number, width: number, base: number, rate: number, spots: { vector }): Zone\n	local columns: { Column } = {}\n	local sum = 0\n	for _, s in spots do\n		sum += s.z\n	end\n	for _, s in spots do\n		local at = axis * face + side * (s.x * width) + vector.create(0, s.y, 0)\n		table.insert(columns, { at = at, across = s.x * width, up = s.y, share = s.z / sum, peak = 0, bent = 0, force = 0 })\n	end\n	return { name = name, axis = axis, side = side, face = face, depth = depth, base = base, rate = rate, columns = columns }\nend\n\n--- low, high: heights of bumper and bonnet over the centre of mass.\n--- front, rear, side: { depth, at56 or work }. See Spec.luau for the numbers.\nfunction Crush.new(k: any): State\n	local x, y, z = vector.create(1, 0, 0), vector.create(0, 1, 0), vector.create(0, 0, 1)\n	local function face(low: number, high: number): { vector }\n		local out = {}\n		for _, across in { -0.42, -0.21, 0, 0.21, 0.42 } do\n			table.insert(out, vector.create(across, low, 0.75))\n			table.insert(out, vector.create(across, high, 0.25))\n		end\n		return out\n	end\n	local flank = {}\n	for _, along in { -0.4, -0.13, 0.13, 0.4 } do\n		table.insert(flank, vector.create(along, k.low, 0.6))\n		table.insert(flank, vector.create(along, k.high, 0.4))\n	end\n	local half = k.width / 2 - k.side.depth\n	local front, rear = k.nose - k.front.depth, k.tail - k.rear.depth\n	local zones = {\n		zone("front", z * -1, x, front, k.front.depth, k.width, k.front.base, k.front.rate, face(k.low, k.high)),\n		zone("rear", z, x, rear, k.rear.depth, k.width, k.rear.base, k.rear.rate, face(k.low, k.high)),\n		zone("right", x, z, half, k.side.depth, front + rear, k.side.base, k.side.rate, flank),\n		zone("left", x * -1, z, half, k.side.depth, front + rear, k.side.base, k.side.rate, flank),\n	}\n	-- The middle of the passenger cell is not the centre of mass.\n	local mid = z * ((rear - front) / 2)\n	for i = 3, 4 do\n		for _, c in zones[i].columns do\n			c.at += mid\n		end\n	end\n	return { zones = zones, cell = vector.create(half * 2, k.height * 0.62, front + rear), middle = mid + y * k.cellUp, hardest = 0, worst = 0 }\nend\n\n-- Folded steel springs back only a little: the force is gone after eight millimetres.\nlocal BACK = 0.008\n--- The force of one column that is pushed in by `deep` metres.\nlocal function column(z: Zone, c: Column, deep: number): number\n	c.peak = math.max(c.peak, deep)\n	local d = c.peak\n	-- Past 85 % nothing is left to fold: engine against firewall.\n	local most = z.base * math.min(1, d / 0.02) + z.rate * d + math.max(0, d - z.depth * 0.85) * z.rate * 10\n	c.bent = math.clamp(d - BACK, c.bent, z.depth)\n	return c.share * most * math.max(0, 1 - (d - deep) / BACK)\nend\n\n--- How the way two cars push into each other is split, so that both feel the same force.\nlocal function mine(z: Zone, o: Obstacle, way: number): number\n	if not o.depth then\n		return way\n	end\n	local kb, fb = o.rate or z.rate, o.base or z.base\n	return math.clamp((way * kb + fb - z.base) / (z.rate + kb), 0, way)\nend\n\nlocal SPREAD = 1.1\n--- Adds up force and torque about the centre of mass. `p` and the axes describe the car now.\nfunction Crush.step(s: State, hits: { Hit }, p: vector, x: vector, y: vector, z: vector, v: vector, w: vector, dt: number): (vector, vector)\n	local force, torque = vector.zero, vector.zero\n	local way: { { [number]: { deep: number, hit: Hit } } } = {}\n	for _, h in hits do\n		local o = h.body\n		if o.broken then\n			continue\n		end\n		local q = s.zones[h.zone]\n		local a = x * q.axis.x + y * q.axis.y + z * q.axis.z\n		local l = q.columns[h.column].at\n		local from = p + x * l.x + y * l.y + z * l.z\n		local facing = vector.dot(a, h.normal)\n		if facing > -0.2 then\n			continue\n		end\n		local free = vector.dot(h.point + (o.moved or vector.zero) - from, h.normal) / facing\n		local deep = q.depth + (o.depth or 0) - free\n		if deep > 0 then\n			way[h.zone] = way[h.zone] or {}\n			local own = mine(q, o, deep)\n			h.theirs = math.max(h.theirs or 0, deep - own)\n			way[h.zone][h.column] = { deep = own, hit = h }\n		end\n	end\n	s.hardest = 0\n	for i, list in way do\n		local q = s.zones[i]\n		local a = x * q.axis.x + y * q.axis.y + z * q.axis.z\n		for j, c in q.columns do\n			-- The bumper beam drags its neighbours along, so a post bends more than its own width.\n			local deep, hit = 0, nil :: Hit?\n			for n, other in list do\n				local d = other.deep - SPREAD * (math.abs(q.columns[n].across - c.across) + 0.6 * math.abs(q.columns[n].up - c.up))\n				if d > deep then\n					deep, hit = d, other.hit\n				end\n			end\n			c.force = 0\n			if not hit then\n				continue\n			end\n			local o = hit.body\n			local f = column(q, c, deep)\n			if f <= 0 then\n				continue\n			end\n			c.force = f\n			s.hardest += f\n			o.force = (o.force or 0) + f\n			local arm = x * c.at.x + y * c.at.y + z * c.at.z + a * (q.depth - deep)\n			local slide = v + vector.cross(w, arm) - o.velocity\n			slide -= hit.normal * vector.dot(slide, hit.normal)\n			local push = hit.normal * (f * math.max(0.3, -vector.dot(a, hit.normal))) - slide * (0.35 * f / (vector.magnitude(slide) + 0.4))\n			force += push\n			torque += vector.cross(arm, push)\n			o.impulse = (o.impulse or vector.zero) - push * dt\n			if o.mass < math.huge then\n				o.velocity -= push * (dt / o.mass)\n			end\n		end\n	end\n	local seen = {}\n	for _, h in hits do\n		local o = h.body\n		if not seen[o] then\n			seen[o] = true\n			o.moved = (o.moved or vector.zero) + o.velocity * dt\n			if o.strength and (o.force or 0) > o.strength then\n				o.broken = true\n			end\n			o.force = 0\n		end\n	end\n	for _, q in s.zones do\n		for _, c in q.columns do\n			s.worst = math.max(s.worst, c.bent)\n		end\n	end\n	return force, torque\nend\n\n--- The other half of a crash between two cars: a point on this car, in its own axes, was pushed\n--- in along `inward` by `deep` metres.\nfunction Crush.dent(s: State, at: vector, inward: vector, deep: number)\n	local best, zone = 0.3, nil :: Zone?\n	for _, q in s.zones do\n		local facing = -vector.dot(q.axis, inward)\n		if facing > best then\n			best, zone = facing, q\n		end\n	end\n	if not zone then\n		return\n	end\n	local across, up = vector.dot(at, zone.side), at.y\n	for _, c in zone.columns do\n		local middle = vector.dot(c.at, zone.side)\n		local d = math.min(deep - SPREAD * (math.max(0, math.abs(across - middle) - 0.15) + 0.6 * math.max(0, math.abs(up - c.up) - 0.15)), zone.depth)\n		if d > c.peak then\n			c.peak = d\n			c.bent = math.max(c.bent, d - BACK)\n			s.worst = math.max(s.worst, c.bent)\n		end\n	end\nend\n\n--- Mean and deepest lasting crush of a zone, in metres.\nfunction Crush.depth(s: State, name: string): (number, number)\n	local sum, most = 0, 0\n	for _, q in s.zones do\n		if q.name == name then\n			for _, c in q.columns do\n				sum += c.bent * c.share\n				most = math.max(most, c.bent)\n			end\n		end\n	end\n	return sum, most\nend\n\n--- The dents as one short text for an attribute: two hex digits per column, in centimetres.\nfunction Crush.write(s: State): string\n	local out = {}\n	for _, q in s.zones do\n		for _, c in q.columns do\n			table.insert(out, string.format("%02x", math.clamp(math.round(c.bent * 100), 0, 255)))\n		end\n	end\n	return table.concat(out)\nend\nfunction Crush.count(s: State): number\n	local n = 0\n	for _, q in s.zones do\n		n += #q.columns\n	end\n	return n\nend\n--- Reads such a text. Dents never heal and never get deeper than the zone or `most`.\nfunction Crush.read(s: State, text: string, most: number?): boolean\n	if #text ~= Crush.count(s) * 2 or string.find(text, "[^0-9a-f]") then\n		return false\n	end\n	local i = 1\n	for _, q in s.zones do\n		for _, c in q.columns do\n			local d = (tonumber(string.sub(text, i, i + 1), 16) :: number) / 100\n			c.bent = math.max(c.bent, math.min(d, q.depth, most or math.huge))\n			c.peak = math.max(c.peak, c.bent)\n			s.worst = math.max(s.worst, c.bent)\n			i += 2\n		end\n	end\n	return true\nend\n\nlocal function noise(p: vector): number\n	return math.sin(p.x * 17.3 + p.y * 9.1) * math.cos(p.z * 14.7 + p.y * 21.9)\nend\n--- Where a point of the bodywork ends up. `q` is relative to the centre of mass, in metres.\nfunction Crush.bend(s: State, q: vector): vector\n	local move = vector.zero\n	for _, k in s.zones do\n		local out = vector.dot(q, k.axis) - k.face\n		if out <= 0 then\n			continue\n		end\n		local across, up = vector.dot(q, k.side), q.y\n		if k.name == "left" or k.name == "right" then\n			across -= s.middle.z\n		end\n		local sum, weight = 0, 0\n		for _, c in k.columns do\n			if c.bent > 0 or weight >= 0 then\n				local dx, dy = (across - c.across) * 2.4, (up - c.up) * 1.6\n				local near = 1 / (0.03 + dx * dx + dy * dy)\n				near *= near\n				sum += c.bent * near\n				weight += near\n			end\n		end\n		local dent = sum / weight\n		if dent < 0.005 then\n			continue\n		end\n		local part = math.min(out / k.depth, 1)\n		local fold = math.sin(part * math.pi)\n		local crease = noise(q) * math.min(dent * 0.14, 0.05)\n		move -= k.axis * (dent * part)\n		if k.name == "front" or k.name == "rear" then\n			-- Bonnet and boot lid rise into a ridge, the wings bulge out.\n			move += vector.create(math.sign(across) * dent * 0.1 * fold * math.min(1, math.abs(across)), math.max(0, up - 0.05) * dent * 1.1 * fold, 0)\n		end\n		move += vector.create(crease, crease, crease)\n	end\n	return move\nend\n\nreturn Crush\n', "kit/Injury.luau": "--!strict\n-- What a blow does to a person. The curves come from crash research and give the risk for an\n-- average adult. They make a game believable. They are no tool for judging real accidents.\nlocal Injury = {}\n\nlocal function logistic(a: number, b: number, x: number): number\n	return 1 / (1 + math.exp(a - b * x))\nend\nlocal function normal(z: number): number\n	local t = 1 / (1 + 0.2316419 * math.abs(z))\n	local tail = 0.3989423 * math.exp(-z * z / 2) * t * (0.3193815 + t * (-0.3565638 + t * (1.781478 + t * (-1.821256 + t * 1.330274))))\n	return if z > 0 then 1 - tail else tail\nend\n\n--- Serious head injury (AIS 3+) from HIC15. NCAP risk curve, 73 FR 40016.\nfunction Injury.head(hic: number): number\n	return if hic <= 1 then 0 else normal((math.log(hic) - 7.45231) / 0.73998)\nend\n--- Serious chest injury (AIS 3+) from the chest's peak acceleration in g.\nfunction Injury.chest(g: number): number\n	return math.max(0, logistic(3.1493, 0.063, g) - logistic(3.1493, 0.063, 0))\nend\n--- Death of a pedestrian hit by the front of a car, km/h. Fitted to Tefft 2011: 10 % at 37,\n--- 25 % at 51, 50 % at 68, 75 % at 80, 90 % at 93 km/h.\nfunction Injury.pedestrian(kmh: number): number\n	return math.max(0, logistic(5.06, 0.0759, kmh) - logistic(5.06, 0.0759, 0)) / (1 - logistic(5.06, 0.0759, 0))\nend\n--- Severe injury (AIS 4+) of a pedestrian, same source: 10 % at 26, 50 % at 50, 90 % at 74 km/h.\nfunction Injury.pedestrianSevere(kmh: number): number\n	return math.max(0, logistic(4.55, 0.0915, kmh) - logistic(4.55, 0.0915, 0)) / (1 - logistic(4.55, 0.0915, 0))\nend\n--- Death from landing at a speed in m/s. Half of adults die from about 15 m (17 m/s).\nfunction Injury.fall(speed: number): number\n	return math.max(0, logistic(7.5, 0.444, speed) - logistic(7.5, 0.444, 0))\nend\n\n--- Both can happen independently.\nfunction Injury.any(a: number, b: number): number\n	return 1 - (1 - a) * (1 - b)\nend\n--- Health points out of 100. The game takes a life when a real one is more likely lost than not.\nfunction Injury.damage(death: number, serious: number): number\n	return math.min(100, death * 200 + serious * 25)\nend\n\nreturn Injury\n", "kit/Occupant.luau": "--!strict\n--!native\n-- A person in a seat while the car around them stops. Chest and head are two masses; belt,\n-- airbag, seat, door and windscreen are springs with a limit. The head's acceleration gives HIC15.\nlocal Occupant = {}\n\nexport type State = {\n	belted: boolean,\n	airbag: boolean,\n	-- +1 when the nearest door is on the right, -1 on the left.\n	door: number,\n	chest: vector,\n	chestSpeed: vector,\n	head: vector,\n	headSpeed: vector,\n	awake: number,\n	fired: number,\n	hic: number,\n	chestG: number,\n	headG: number,\n	trace: { number },\n	ejected: vector?,\n	glass: boolean,\n}\n\nlocal CHEST, HEAD, G = 38, 4.6, 9.81\nlocal STEP = 1 / 1920\n\nfunction Occupant.new(o: { belted: boolean?, airbag: boolean?, door: number? }?): State\n	local k = o or {}\n	return {\n		belted = k.belted ~= false,\n		airbag = k.airbag ~= false,\n		door = k.door or -1,\n		chest = vector.zero,\n		chestSpeed = vector.zero,\n		head = vector.zero,\n		headSpeed = vector.zero,\n		awake = 0,\n		fired = -1,\n		hic = 0,\n		chestG = 0,\n		headG = 0,\n		trace = {},\n		ejected = nil,\n		glass = false,\n	}\nend\n\n-- A padded surface: pushes back only, up to a limit, and swallows most of the energy.\nlocal function pad(way: number, speed: number, stiff: number, limit: number): number\n	if way <= 0 then\n		return 0\n	end\n	local f = math.min(stiff * way, limit)\n	return if speed > 0 then f else f * 0.15\nend\nOccupant.pad = pad\n\nlocal WINDOW = 28\nlocal function track(s: State, g: number)\n	local list = s.trace\n	table.insert(list, g)\n	if #list > WINDOW + 1 then\n		table.remove(list, 1)\n	end\n	local n, sum = #list, 0\n	if g < 20 and s.headG < 20 then\n		return\n	end\n	for i = n - 1, 1, -1 do\n		sum += (list[i] + list[i + 1]) / 2 * STEP\n		local t = (n - i) * STEP\n		s.hic = math.max(s.hic, t * (sum / t) ^ 2.5)\n	end\nend\n\n--- `a`: what an accelerometer in the car reads, in the car's axes, without gravity, m/s\xB2.\n--- `dent`: how far the door on this person's side has come in, metres.\nfunction Occupant.step(s: State, a: vector, dt: number, dent: number?)\n	local hard = vector.magnitude(a)\n	if hard > 3 * G then\n		s.awake = 0.25\n	end\n	if s.awake <= 0 or s.ejected then\n		return\n	end\n	s.awake -= dt\n	if s.airbag and s.fired < 0 and a.z > 12 * G then\n		s.fired = 0\n	end\n	local steps = math.max(1, math.round(dt / STEP))\n	local h = dt / steps\n	for _ = 1, steps do\n		if s.fired >= 0 then\n			s.fired += h\n		end\n		local bag = s.fired > 0.02\n		-- Forward is -z.\n		local way, speed = -s.chest.z, -s.chestSpeed.z\n		local side, sideSpeed = s.chest.x * s.door, s.chestSpeed.x * s.door\n		local fz, fx = 0, 0\n		if s.belted then\n			fz += pad(way - 0.01, speed, 110e3, 10.5e3)\n			fx -= s.door * (pad(side - 0.03, sideSpeed, 25e3, 3e3) - pad(-side - 0.03, -sideSpeed, 25e3, 3e3))\n			if bag then\n				fz += pad(way - 0.12, speed, 60e3, 6e3)\n			end\n		else\n			-- Knees and cushion hold back little. Then come airbag and steering wheel.\n			fz += pad(way, speed, 5e3, 1e3) + pad(way - 0.3, speed, if bag then 95e3 else 160e3, if bag then 19e3 else 17e3)\n		end\n		fz -= pad(-way, -speed, 80e3, 25e3)\n		local gap = math.max(0.02, 0.13 - (dent or 0))\n		fx -= s.door * pad(side - gap, sideSpeed, 150e3, 20e3)\n		fx += s.door * pad(-side - 0.6, -sideSpeed, 100e3, 15e3)\n		local fy = -s.chest.y * 40e3 - s.chestSpeed.y * 900\n\n		-- The neck: loose at first, stiff at its end.\n		local rel = s.head - s.chest\n		local len = vector.magnitude(rel)\n		local neck = rel * -(900 + math.max(0, len - 0.12) * 14e3) - (s.headSpeed - s.chestSpeed) * 28\n		local hz, hx = 0, 0\n		local headWay, headSpeed = -s.head.z, -s.headSpeed.z\n		if bag then\n			hz += pad(headWay - 0.12, headSpeed, 12e3, if s.belted then 2.3e3 else 1.6e3)\n		end\n		if headWay > 0.52 then\n			-- Windscreen or wheel rim.\n			if not s.belted and headSpeed > 11 and not s.glass then\n				s.glass = true\n			end\n			hz += pad(headWay - 0.52, headSpeed, 260e3, 9e3)\n			if s.glass and headWay > 0.6 and speed > 5 then\n				s.ejected = s.chestSpeed\n			end\n		end\n		hz -= pad(-headWay - 0.05, -headSpeed, 40e3, 12e3)\n		local headSide = s.head.x * s.door\n		hx -= s.door * pad(headSide - (gap + 0.06), s.headSpeed.x * s.door, 220e3, 14e3)\n\n		local push = vector.create(fx, fy, fz) - neck\n		local pull = vector.create(hx, 0, hz) + neck\n		s.chestSpeed += (push / CHEST - a) * h\n		s.headSpeed += (pull / HEAD - a) * h\n		s.chest += s.chestSpeed * h\n		s.head += s.headSpeed * h\n		s.chestG = math.max(s.chestG, vector.magnitude(push) / CHEST / G)\n		local g = vector.magnitude(pull) / HEAD / G\n		s.headG = math.max(s.headG, g)\n		track(s, g)\n	end\n	if s.awake <= 0 then\n		s.chest, s.chestSpeed, s.head, s.headSpeed = vector.zero, vector.zero, vector.zero, vector.zero\n		table.clear(s.trace)\n		s.fired = -1\n		s.airbag = false\n	end\nend\n\n--- Feed a whole crash at once: the change of speed in the car's axes and how long it took.\n--- The shape is a half sine, the usual first guess for a crash pulse.\nfunction Occupant.crash(s: State, change: vector, time: number, dent: number?)\n	local dt = 1 / 480\n	local t = math.clamp(time, 0.01, 0.3)\n	local n = math.ceil(t / dt)\n	for i = 1, n do\n		Occupant.step(s, change * (math.pi / 2 / t * math.sin(math.pi * (i - 0.5) / n)), dt, dent)\n	end\n	for _ = 1, 120 do\n		Occupant.step(s, vector.zero, dt, dent)\n	end\nend\n\nreturn Occupant\n", "kit/Spec.luau": '--!strict\n-- Turns a short card of a car, the numbers a data sheet has, into everything the physics needs.\nlocal Spec = {}\nlocal G = 9.81\n\nlocal function tyre(size: string): (number, number)\n	local w, a, rim = string.match(size, "^(%d+)/(%d+)%s*[ZR]+%s*(%d+)$")\n	if not w then\n		error(`Write the tyre size like 225/45 R17, not "{size}".`)\n	end\n	local width = tonumber(w) :: number / 1000\n	return (tonumber(rim) :: number) * 0.0127 + width * (tonumber(a) :: number) / 100, width\nend\n\n--- A usual torque curve through the peak torque and the peak power.\nlocal function curve(k: any): { { number } }\n	if k.torqueCurve then\n		return k.torqueCurve\n	end\n	local red, watts = k.redline, k.kw * 1000\n	local full = watts / k.nm * 9.5493\n	if k.electric then\n		local out = { { 1, k.nm }, { full, k.nm } }\n		for i = 1, 6 do\n			local n = full + (red - full) * i / 6\n			table.insert(out, { n, watts * (1 - 0.1 * i / 6) / n * 9.5493 })\n		end\n		return out\n	end\n	local at = k.powerAt or red * 0.88\n	if k.turbo then\n		local from = math.max(k.idle * 1.8, 1500)\n		return {\n			{ k.idle, k.nm * 0.5 },\n			{ from, k.nm },\n			{ math.max(from + 200, math.min(full, at)), k.nm },\n			{ math.max(at, full + 100), watts / math.max(at, full + 100) * 9.5493 },\n			{ red, watts / red * 9.5493 * 0.92 },\n		}\n	end\n	local peak = k.torqueAt or red * 0.62\n	return { { k.idle, k.nm * 0.66 }, { peak * 0.55, k.nm * 0.88 }, { peak, k.nm }, { at, watts / at * 9.5493 }, { red, watts / red * 9.5493 * 0.9 } }\nend\n\nlocal kinds = {\n	mass = "number",\n	wheelbase = "number",\n	track = "number",\n	length = "number",\n	width = "number",\n	height = "number",\n	tyre = "string",\n	kw = "number",\n	nm = "number",\n	redline = "number",\n	gears = "table",\n	final = "number",\n}\nlocal limits = { mass = { 300, 40000 }, wheelbase = { 1.4, 7 }, track = { 0.9, 2.6 }, length = { 2, 13 }, width = { 1.1, 2.6 }, height = { 0.9, 4 }, kw = { 5, 1500 }, nm = { 20, 3000 }, redline = { 1500, 25000 }, final = { 0.5, 20 } }\n\n--- What is wrong with a card, or nil.\nfunction Spec.check(k: any): string?\n	for name, kind in kinds do\n		if type(k[name]) ~= kind then\n			return `{name} is missing or not a {kind}.`\n		end\n	end\n	for name, l in limits do\n		if not (k[name] >= l[1] and k[name] <= l[2]) then\n			return `{name} is {k[name]}. It has to lie between {l[1]} and {l[2]}. Lengths are in metres, mass in kilograms.`\n		end\n	end\n	if k.wheelbase >= k.length then\n		return "The wheelbase has to be shorter than the car."\n	end\n	if not (k.drive == nil or k.drive == "fwd" or k.drive == "rwd" or k.drive == "awd") then\n		return "drive is fwd, rwd or awd."\n	end\n	if #k.gears < 1 then\n		return "A car needs at least one gear."\n	end\n	return nil\nend\n\nfunction Spec.derive(k: any): any\n	local problem = Spec.check(k)\n	if problem then\n		error(`{k.name or "Car"}: {problem}`, 2)\n	end\n	local radius, width = tyre(k.tyre)\n	local share = k.front or 0.55\n	local L = k.wheelbase\n	local up = k.comHeight or math.clamp(k.height * 0.37, 0.4, 1.4)\n	local zf, zr = -L * (1 - share), L * share\n	local m = k.mass\n	local hub = 32 + 20 * radius -- wheel, brake and half of the links\n	local grip = k.grip or 1.02\n	local travel = k.travel or 0.09\n	local electric = k.electric == true\n\n	local function axle(front: boolean): any\n		local load = m * G * (if front then share else 1 - share) / 2\n		local hz = (k.ride or 1.35) * (if front then 1 else 1.12)\n		local sprung = load / G - hub\n		local spring = sprung * (2 * math.pi * hz) ^ 2\n		local critical = 2 * math.sqrt(spring * sprung)\n		local rest = 0.45\n		-- Heights are over the centre of mass. The wheel\'s middle rests one radius over the road.\n		local squash = load / (k.tyreStiffness or 230e3)\n		return {\n			track = k.track,\n			z = if front then zf else zr,\n			mount = radius - squash - up + rest,\n			rest = rest,\n			free = rest + sprung * G / spring,\n			longest = rest + travel,\n			shortest = rest - travel,\n			spring = spring,\n			bump = critical * 0.24,\n			rebound = critical * 0.42,\n			bar = spring * (if front then (k.barFront or 0.55) else (k.barRear or (if k.drive == "fwd" or k.drive == nil then 0.7 else 0.3))),\n			load = load,\n			camber = 0.012,\n			link = 0.12 * up,\n			brake = 0,\n		}\n	end\n	local front, rear = axle(true), axle(false)\n	-- Brakes that can lock every wheel, split the way the load moves under hard braking.\n	local shift = m * G * 1.1 * up / L / 2\n	front.brake = (front.load + shift) * grip * 1.35 * radius\n	rear.brake = math.max(rear.load - shift, rear.load * 0.3) * grip * 1.35 * radius\n\n	local drive = k.drive or "fwd"\n	local split = if drive == "fwd" then 1 elseif drive == "rwd" then 0 else (k.split or 0.4)\n	local torque = curve(k)\n	local peak = 0\n	for _, t in torque do\n		peak = math.max(peak, t[2])\n	end\n	local gears = table.clone(k.gears)\n	gears.final = k.final\n	gears.reverse = k.reverse or (k.gears[1] * 0.95)\n	gears.shift = if #k.gears == 1 then 0 else (k.shift or 0.2)\n	gears.efficiency = k.efficiency or (if drive == "awd" then 0.9 else 0.93)\n	local locks = {}\n	local lsd = k.lsd or 0\n	if split > 0 then\n		table.insert(locks, { 1, 2, 15, if drive == "fwd" then lsd else lsd * 0.5 })\n	end\n	if split < 1 then\n		table.insert(locks, { 3, 4, 15, lsd })\n	end\n	if drive == "awd" then\n		table.insert(locks, { 1, 3, 60, 0.12 })\n		table.insert(locks, { 2, 4, 60, 0.12 })\n	end\n\n	-- Crumple zones. A front at 56 km/h into a rigid wall folds by `crush56` metres.\n	local v56 = 56 / 3.6\n	local function zone(depth: number, at: number, start: number): any\n		local base = start * m * G\n		return { depth = depth, base = base, rate = math.max(2e5, 2 * (0.5 * m * v56 * v56 - base * at) / (at * at)) }\n	end\n	local overhang = k.overhang or (k.length - L) * 0.47\n	local nose, tail = -zf + overhang, k.length - L - overhang + zr\n	local size = k.length / 4.3\n\n	return {\n		name = k.name or "Car",\n		card = k,\n		mass = m,\n		wheelbase = L,\n		comHeight = up,\n		inertia = vector.create(0.92 * m * zr * -zf * 1.02, m * zr * -zf * 1.02, m * (0.335 * k.width) ^ 2),\n		size = vector.create(k.width, k.height, k.length),\n		axles = { front = front, rear = rear },\n		tire = {\n			radius = radius,\n			width = width,\n			grip = grip,\n			slipX = 0.1,\n			slipY = 0.135,\n			sense = 0.09,\n			side = k.gripSide or 0.86,\n			load = m * G / 4,\n			stiffness = k.tyreStiffness or 230e3,\n			pressure = 230,\n			mass = hub,\n			inertia = 0.75 * (hub * 0.5) * radius * radius,\n		},\n		engine = {\n			torque = torque,\n			peak = peak,\n			idle = if electric then 0 else k.idle or 800,\n			redline = k.redline,\n			launch = k.launch or (if k.turbo then 2300 else k.redline * 0.42),\n			inertia = if electric then 0.06 else 0.11 + 0.0002 * peak,\n			drag = if electric then { peak * 0.12, 0 } else { 8 + peak * 0.03, 0.0045 * (peak / 200) },\n			lag = if k.turbo then 0.35 else 0,\n			scale = k.scale or 1,\n		},\n		gears = gears,\n		locks = locks,\n		driven = { split / 2, split / 2, (1 - split) / 2, (1 - split) / 2 },\n		brakes = { hand = rear.load * 1.25 * grip * radius },\n		steer = { lock = math.rad(k.lock or 35), rate = math.rad(k.steerRate or 80), assist = k.assist or 0.55, ackermann = 0.8, calm = 27 },\n		aero = { drag = (k.cd or 0.31) * (k.area or 0.83 * k.width * k.height), front = k.liftFront or 0.05, rear = k.liftRear or 0.08 },\n		aids = { abs = k.abs ~= false, tc = k.tc ~= false, esc = k.esc ~= false },\n		crush = {\n			width = k.width,\n			height = k.height,\n			nose = nose,\n			tail = tail,\n			low = 0.5 - up,\n			high = 0.82 - up,\n			cellUp = 0.18 + k.height * 0.31 - up + 0.05,\n			front = zone((k.crushFront or 0.9) * math.min(size, 1.2), k.crush56 or 0.6, 7),\n			rear = zone(0.75 * math.min(size, 1.2), 0.65, 5),\n			side = { depth = 0.24, base = 9 * m * G, rate = 1.1e6 },\n		},\n	}\nend\n\nreturn Spec\n', "kit/Tire.luau": "--!strict\n--!native\n-- Tyre forces: Pacejka's magic formula with combined slip, load sensitivity and a relaxation\n-- length. The slip is a state in metres, so a parked car holds on a slope instead of creeping.\nlocal Tire = {}\n\n-- Grip as a share of dry asphalt, from the peak and sliding values in Wong, Theory of Ground\n-- Vehicles. `rolling` is the rolling resistance, `soft` how much later the peak comes on loose\n-- ground, `rough` the height of the bumps in metres.\nexport type Surface = { grip: number, slide: number, rolling: number, soft: number, rough: number, wet: number }\nlocal function surface(grip: number, slide: number, rolling: number, soft: number, rough: number, wet: number): Surface\n	return { grip = grip, slide = slide, rolling = rolling, soft = soft, rough = rough, wet = wet }\nend\nlocal asphalt = surface(1, 0.82, 0.013, 1, 0, 0.72)\nlocal slab = surface(0.97, 0.82, 0.013, 1, 0.001, 0.75)\nlocal cobble = surface(0.8, 0.85, 0.017, 1.1, 0.008, 0.6)\nlocal gravel = surface(0.7, 0.92, 0.03, 2, 0.01, 0.9)\nlocal earth = surface(0.75, 0.93, 0.05, 1.8, 0.012, 0.65)\nlocal grass = surface(0.55, 0.9, 0.07, 2, 0.012, 0.55)\nlocal sand = surface(0.5, 0.97, 0.2, 3, 0.012, 1.1)\nlocal snow = surface(0.24, 0.8, 0.025, 1.8, 0.004, 0.8)\nlocal ice = surface(0.12, 0.7, 0.014, 1, 0, 0.6)\nlocal smooth = surface(0.75, 0.8, 0.013, 1, 0, 0.5)\nTire.Surfaces = {\n	Asphalt = asphalt,\n	Concrete = slab,\n	Pavement = slab,\n	Limestone = slab,\n	Slate = slab,\n	Granite = slab,\n	Sandstone = slab,\n	Basalt = slab,\n	Rock = cobble,\n	Cobblestone = cobble,\n	Brick = cobble,\n	Pebble = gravel,\n	Ground = earth,\n	Mud = surface(0.4, 0.95, 0.15, 2.5, 0.015, 0.8),\n	Grass = grass,\n	LeafyGrass = grass,\n	Sand = sand,\n	Salt = sand,\n	Snow = snow,\n	Ice = ice,\n	Glacier = ice,\n	Metal = smooth,\n	DiamondPlate = smooth,\n	CorrodedMetal = smooth,\n	Wood = smooth,\n	WoodPlanks = smooth,\n	Glass = surface(0.6, 0.8, 0.013, 1, 0, 0.3),\n} :: { [string]: Surface }\n\n--- Unknown materials, plastic above all, behave like asphalt so that plain test maps work.\nfunction Tire.surface(name: string?): Surface\n	return if name and Tire.Surfaces[name] then Tire.Surfaces[name] else asphalt\nend\n\nexport type Curve = { b: number, c: number, e: number }\n-- A curve that peaks at slip 1 with value 1, starts with slope `rise` and ends at `slide`.\nlocal function curve(rise: number, slide: number): Curve\n	local c = 2 - 2 / math.pi * math.asin(math.clamp(slide, 0.05, 0.999))\n	local b = rise / c\n	local y = math.tan(math.pi / (2 * c))\n	return { b = b, c = c, e = (b - y) / (b - math.atan(b)) }\nend\nlocal curves: { [number]: Curve } = {}\nlocal function curveOf(slide: number): Curve\n	local known = curves[slide]\n	if not known then\n		known = curve(2.3, slide)\n		curves[slide] = known\n	end\n	return known\nend\nlocal function shape(k: Curve, s: number): number\n	local x = k.b * s\n	return math.sin(k.c * math.atan(x - k.e * (x - math.atan(x))))\nend\nTire.shape = function(slide: number, s: number): number\n	return shape(curveOf(slide), s)\nend\n\nexport type Spec = {\n	radius: number,\n	grip: number,\n	slipX: number,\n	slipY: number,\n	sense: number,\n	side: number,\n	load: number,\n	stiffness: number,\n	mass: number,\n	inertia: number,\n}\nexport type State = { ux: number, uy: number, slip: number, fx: number, fy: number, peakX: number }\n\nfunction Tire.new(): State\n	return { ux = 0, uy = 0, slip = 0, fx = 0, fy = 0, peakX = 0 }\nend\n\n--- Water makes a tyre float above Horne's speed, 6.36 \u221Ap km/h, when it is deep enough.\nfunction Tire.wetness(s: Surface, water: number, speed: number, pressure: number): number\n	if water <= 0 then\n		return 1\n	end\n	local wet = 1 + (s.wet - 1) * math.min(water / 0.5, 1)\n	local float = 6.36 * math.sqrt(pressure) / 3.6\n	local depth = math.clamp((water - 2) / 3, 0, 1)\n	return wet * (1 - depth * 0.85 * math.clamp((speed - float * 0.75) / (float * 0.4), 0, 1))\nend\n\nlocal RELAX_X, RELAX_Y = 0.15, 0.35\n--- vx: speed of the hub along the wheel. vy: sideways to its right. spin: tread speed. fz: load.\n--- Leaves the forces in `t.fx` (forward) and `t.fy` (right).\nfunction Tire.step(t: State, k: Spec, s: Surface, mu: number, vx: number, vy: number, tread: number, fz: number, camber: number, dt: number)\n	if fz <= 0 then\n		t.ux, t.uy, t.slip, t.fx, t.fy = 0, 0, 0, 0, 0\n		return\n	end\n	local roll = math.abs(vx)\n	local load = fz / k.load\n	local px = k.slipX * s.soft\n	local py = k.slipY * s.soft * (0.8 + 0.2 * math.min(load, 2.5))\n	local vsx = vx - tread\n	-- Both slips follow the road over a short way. Solved implicitly, so any speed is stable.\n	t.ux = (t.ux - vsx * dt) / (1 + roll * dt / RELAX_X)\n	t.uy = (t.uy - vy * dt) / (1 + roll * dt / RELAX_Y)\n	local x, y = t.ux / RELAX_X / px, t.uy / RELAX_Y / py\n	local slip = math.sqrt(x * x + y * y)\n	if slip > 5 then\n		t.ux *= 5 / slip\n		t.uy *= 5 / slip\n		x *= 5 / slip\n		y *= 5 / slip\n		slip = 5\n	end\n	-- Damping while almost standing, where the tyre is a spring.\n	local slow = math.max(0, 1 - roll / 3)\n	if slow > 0 then\n		x -= 0.012 * slow * vsx / px\n		y -= 0.012 * slow * vy / py\n		slip = math.sqrt(x * x + y * y)\n	end\n	local most = mu * math.clamp(1 - k.sense * (load - 1), 0.55, 1.12) * fz\n	t.slip = slip\n	t.peakX = px\n	if slip < 1e-6 then\n		t.fx, t.fy = 0, 0\n	else\n		local f = most * shape(curveOf(s.slide), slip) / slip\n		t.fx, t.fy = f * x, f * y * k.side\n	end\n	t.fy += camber * fz * math.min(mu, 1)\nend\n\nreturn Tire\n", "shared/Config.luau": "--!strict\n-- Everything you may want to change. Attributes on the Crashsmith folder with the same names win.\nreturn {\n	Damage = 1, -- How much of the computed injury reaches Humanoid.Health. 0 turns it off.\n	Walking = true, -- People need a moment to get going and to stop.\n	Ragdolls = true, -- People fall over, from cars, heights and hard pushes.\n	Water = 0, -- Millimetres of water on the road, everywhere.\n	StudMetres = 0.28, -- Roblox's own scale. Do not change it unless your map uses another one.\n	-- Newtons a prop on the street takes before it breaks off, and its weight in kilograms.\n	Props = {\n		StreetLamp = { 60e3, 95 },\n		TrafficLight = { 70e3, 120 },\n		Sign = { 18e3, 22 },\n		Bollard = { 22e3, 14 },\n		Bin = { 5e3, 28 },\n		Bench = { 9e3, 60 },\n		Default = { 30e3, 60 },\n	} :: { [string]: { number } },\n}\n", "shared/Ragdoll.luau": '--!strict\n-- From a walking character to a loose body and back. Works with Motor6D and AnimationConstraint\n-- joints, R15 and R6. The limits of every joint come from Body.luau.\nlocal Body = require(script.Parent.Body)\nlocal Units = require(script.Parent.Units)\nlocal Rig = require(script.Parent.Rig)\nlocal Ragdoll = {}\n\n-- R6 joints carry other names, and their axes are turned.\nlocal R6 = { ["Left Shoulder"] = "LeftShoulder", ["Right Shoulder"] = "RightShoulder", ["Left Hip"] = "LeftHip", ["Right Hip"] = "RightHip", Neck = "Neck" }\nexport type Loose = { made: { Instance }, joints: { { constraint: any, strong: number } }, off: { any }, since: number, stunned: number, still: number }\n\nlocal function joints(character: Model): { any }\n	local out = {}\n	for _, d in character:GetDescendants() do\n		if (d:IsA("Motor6D") or d:IsA("AnimationConstraint")) and d.Name ~= "Root" and d.Name ~= "RootJoint" and d.Name ~= "RightGrip" then\n			table.insert(out, d)\n		end\n	end\n	return out\nend\n\n--- Server. Returns nil when the character has no joints that could come loose.\nfunction Ragdoll.fall(character: Model, velocity: vector?, stunned: number?): Loose?\n	local humanoid = character:FindFirstChildOfClass("Humanoid")\n	local root = character:FindFirstChild("HumanoidRootPart") :: BasePart?\n	if not humanoid or not root then\n		return nil\n	end\n	local loose: Loose = { made = {}, joints = {}, off = {}, since = 0, stunned = stunned or 0.6, still = 0 }\n	local tone = Body.tone(0, loose.stunned)\n	for _, j in joints(character) do\n		local a: BasePart?, b: BasePart?, c0: CFrame, c1: CFrame\n		if j:IsA("Motor6D") then\n			a, b, c0, c1 = j.Part0, j.Part1, j.C0, j.C1\n		else\n			local at0, at1 = j.Attachment0, j.Attachment1\n			if at0 and at1 then\n				a, b, c0, c1 = at0.Parent, at1.Parent, at0.CFrame, at1.CFrame\n			end\n		end\n		local name = R6[j.Name] or j.Name\n		local limits = Body.joint(name)\n		if not a or not b or not limits then\n			continue\n		end\n		local right = string.sub(name, 1, 5) ~= "Left"\n		local up = name == "Neck" or name == "Waist"\n		local at0, at1 = Instance.new("Attachment"), Instance.new("Attachment")\n		local constraint: any\n		if limits.bend then\n			constraint = Instance.new("HingeConstraint")\n			at0.CFrame, at1.CFrame = CFrame.new(c0.Position), CFrame.new(c1.Position)\n			constraint.LimitsEnabled = true\n			constraint.LowerAngle, constraint.UpperAngle = limits.bend[1], limits.bend[2]\n			-- A motor that wants to stand still is friction.\n			constraint.ActuatorType = Enum.ActuatorType.Motor\n			constraint.AngularVelocity = 0\n			constraint.MotorMaxTorque = limits.strong * tone / Units.Torque\n		else\n			constraint = Instance.new("BallSocketConstraint")\n			-- x runs along the limb. The cone is tilted, because a leg swings further forward than back.\n			local along = if up then CFrame.Angles(0, 0, math.pi / 2) else CFrame.Angles(0, 0, -math.pi / 2)\n			local t = limits.tilt or { 0, 0 }\n			local lean = CFrame.Angles(math.rad(t[1]), 0, 0) * CFrame.Angles(0, 0, math.rad(if right then t[2] else -t[2]))\n			at0.CFrame = CFrame.new(c0.Position) * lean * along\n			at1.CFrame = CFrame.new(c1.Position) * along\n			constraint.LimitsEnabled, constraint.TwistLimitsEnabled = true, true\n			constraint.UpperAngle = limits.cone or 45\n			constraint.TwistLowerAngle, constraint.TwistUpperAngle = -(limits.twist or 20), limits.twist or 20\n			constraint.MaxFrictionTorque = limits.strong * tone / Units.Torque\n		end\n		at0.Parent, at1.Parent = a, b\n		constraint.Attachment0, constraint.Attachment1 = at0, at1\n		constraint.Parent = b\n		local apart = Instance.new("NoCollisionConstraint")\n		apart.Part0, apart.Part1 = a, b\n		apart.Parent = b\n		table.insert(loose.joints, { constraint = constraint, strong = limits.strong })\n		for _, made in { at0, at1, constraint, apart } do\n			table.insert(loose.made, made)\n		end\n		table.insert(loose.off, j)\n		j.Enabled = false\n	end\n	if #loose.joints == 0 then\n		return nil\n	end\n	-- Humanoids switch collisions of their limbs off again and again, so each limb gets a stand-in.\n	for _, p in character:GetChildren() do\n		if p:IsA("BasePart") and p ~= root then\n			local solid = Instance.new("Part")\n			solid.Name = "CrashsmithLimb"\n			solid.Size = p.Size * Vector3.new(0.72, 0.9, 0.72)\n			solid.CFrame = p.CFrame\n			solid.Transparency, solid.Massless, solid.CanQuery, solid.CanTouch = 1, true, false, false\n			solid.CollisionGroup = Rig.Groups.People\n			solid.CustomPhysicalProperties = PhysicalProperties.new(0.7, 0.62, 0)\n			local w = Instance.new("WeldConstraint")\n			w.Part0, w.Part1 = p, solid\n			w.Parent = solid\n			solid.Parent = character\n			table.insert(loose.made, solid)\n			local force = Units.lighten(p)\n			table.insert(loose.made, force)\n			table.insert(loose.made, force.Attachment0 :: any)\n			if velocity then\n				p.AssemblyLinearVelocity = (velocity :: any) / Units.Stud\n			end\n		end\n	end\n	humanoid.AutoRotate = false\n	humanoid.PlatformStand = true\n	character:SetAttribute("CrashsmithDown", true)\n	return loose\nend\n\n--- Muscles come back after the blow. Call it a few times a second.\nfunction Ragdoll.brace(loose: Loose, alive: boolean)\n	local tone = if alive then Body.tone(loose.since, loose.stunned) else 0.02\n	for _, j in loose.joints do\n		local torque = j.strong * tone / Units.Torque\n		if j.constraint:IsA("HingeConstraint") then\n			j.constraint.MotorMaxTorque = torque\n		else\n			j.constraint.MaxFrictionTorque = torque\n		end\n	end\nend\n\nfunction Ragdoll.rise(character: Model, loose: Loose)\n	for _, made in loose.made do\n		made:Destroy()\n	end\n	for _, j in loose.off do\n		j.Enabled = true\n	end\n	local humanoid = character:FindFirstChildOfClass("Humanoid")\n	if humanoid then\n		humanoid.PlatformStand = false\n		humanoid.AutoRotate = true\n	end\n	character:SetAttribute("CrashsmithDown", nil)\nend\nreturn Ragdoll\n', "shared/Rig.luau": '--!strict\n-- Builds the solid parts of a car. One invisible box carries the weight, a smaller box is the\n-- passenger cell, two shells meet people. What you see is added by every player\'s own computer.\nlocal PhysicsService = game:GetService("PhysicsService")\nlocal CollectionService = game:GetService("CollectionService")\nlocal Units = require(script.Parent.Units)\nlocal Spec = require(script.Parent.Spec)\nlocal Crush = require(script.Parent.Crush)\nlocal Rig = {}\nlocal S = Units.Stud\n\nRig.Groups = { Cell = "CrashsmithCell", Shell = "CrashsmithShell", People = "CrashsmithPeople", Feel = "CrashsmithFeel" }\n\n--- The cell meets the world and other cars, the shell meets only people.\nfunction Rig.groups()\n	local g = Rig.Groups\n	for _, name in g do\n		if not PhysicsService:IsCollisionGroupRegistered(name) then\n			PhysicsService:RegisterCollisionGroup(name)\n		end\n	end\n	for _, other in PhysicsService:GetRegisteredCollisionGroups() do\n		PhysicsService:CollisionGroupSetCollidable(g.Shell, other.name, other.name == g.People)\n	end\n	PhysicsService:CollisionGroupSetCollidable(g.Cell, g.People, false)\n	PhysicsService:CollisionGroupSetCollidable(g.Feel, g.People, false)\n	PhysicsService:CollisionGroupSetCollidable(g.Feel, g.Shell, false)\nend\n\nfunction Rig.card(name: string): any?\n	local module = script.Parent.Cars:FindFirstChild(name)\n	return if module and module:IsA("ModuleScript") then require(module) :: any else nil\nend\n\nlocal function part(class: string, name: string, size: Vector3, cf: CFrame, group: string?, parent: Instance): BasePart\n	local p = Instance.new(class) :: BasePart\n	p.Name, p.Size, p.CFrame = name, size, cf\n	p.Transparency, p.CastShadow = 1, false\n	p.Massless = true\n	p.CanTouch = false\n	p.CanCollide = group ~= nil\n	p.CanQuery = group == Rig.Groups.Cell\n	p.CollisionGroup = group or "Default"\n	p.CustomPhysicalProperties = PhysicalProperties.new(0.7, if group == Rig.Groups.Shell then 0.3 else 0.45, 0.02)\n	p.Parent = parent\n	return p\nend\n\n--- `at`: the point on the road under the middle of the car, facing forward.\nfunction Rig.build(name: string, at: CFrame, look: { [string]: any }?): Model\n	local card = assert(Rig.card(name), `crashsmith knows no car called "{name}". Add a module of that name to Crashsmith.Cars.`)\n	local spec = Spec.derive(card)\n	local k, crush = spec.crush, Crush.new(spec.crush)\n	local model = Instance.new("Model")\n	model.Name = name\n	local centre = at * CFrame.new(0, (spec.comHeight + 0.02) / S, 0)\n\n	-- The box whose own inertia comes closest to the car\'s.\n	local I, m = spec.inertia, spec.mass\n	local function side(a: number, b: number, c: number): number\n		return math.max(0.3, math.sqrt(math.max(0, 6 * (a + b - c) / m))) / S\n	end\n	local size = Vector3.new(side(I.y, I.z, I.x), side(I.x, I.z, I.y), side(I.x, I.y, I.z))\n	local root = part("Part", "Root", size, centre, nil, model)\n	root.Massless = false\n	root.RootPriority = 127\n	root.Anchored = true\n	root.CustomPhysicalProperties = PhysicalProperties.new(math.clamp(m / Units.Mass / (size.X * size.Y * size.Z), 0.0001, 100), 0.45, 0.02)\n	model.PrimaryPart = root\n\n	local function weld(p: BasePart)\n		local w = Instance.new("WeldConstraint")\n		w.Part0, w.Part1 = root, p\n		w.Parent = p\n	end\n	local function studs(x: number, y: number, z: number): CFrame\n		return centre * CFrame.new(x / S, y / S, z / S)\n	end\n	local c = crush.cell\n	weld(part("Part", "Cell", Vector3.new(c.x, c.y, c.z) / S, studs(crush.middle.x, crush.middle.y, crush.middle.z), Rig.Groups.Cell, model))\n	local low, waist, roof = 0.2 - spec.comHeight, k.height * 0.6 - spec.comHeight, k.height - spec.comHeight\n	local long = k.nose + k.tail - 0.1\n	weld(part("Part", "Lower", Vector3.new(k.width - 0.08, waist - low, long) / S, studs(0, (low + waist) / 2, (k.tail - k.nose) / 2), Rig.Groups.Shell, model))\n	local front, back = -k.nose * 0.48, k.tail - 0.5\n	weld(part("Part", "Upper", Vector3.new(k.width * 0.78, roof - waist, back - front - 0.6) / S, studs(0, (roof + waist) / 2, (front + 0.6 + back) / 2), Rig.Groups.Shell, model))\n	-- The windscreen is a slope, so that people slide up and over it.\n	local screen = part("WedgePart", "Screen", Vector3.new(k.width * 0.78, roof - waist, 0.6) / S, studs(0, (roof + waist) / 2, front + 0.3), Rig.Groups.Shell, model)\n	weld(screen)\n\n	local seat = part("VehicleSeat", "Seat", Vector3.new(0.5, 0.15, 0.5) / S, studs(-0.37 * k.width / 1.79, 0.42 - spec.comHeight, 0.1), nil, model) :: VehicleSeat\n	seat.HeadsUpDisplay = false\n	seat.MaxSpeed, seat.Torque, seat.TurnSpeed = 0, 0, 0\n	weld(seat)\n	local prompt = Instance.new("ProximityPrompt")\n	prompt.ActionText, prompt.ObjectText = "Drive", card.name or name\n	prompt.MaxActivationDistance = 9\n	prompt.RequiresLineOfSight = false\n	prompt.Parent = seat\n\n	local grip = Instance.new("Attachment")\n	grip.Name = "Drive"\n	grip.Parent = root\n	for class, id in { VectorForce = "Push", Torque = "Twist" } do\n		local f = Instance.new(class) :: any\n		f.Name, f.Attachment0, f.RelativeTo = id, grip, Enum.ActuatorRelativeTo.World\n		if class == "VectorForce" then\n			f.ApplyAtCenterOfMass = true\n			f.Force = Vector3.zero\n		end\n		f.Parent = root\n	end\n	model:SetAttribute("Car", name)\n	model:SetAttribute("Dents", "")\n	model:SetAttribute("Keeper", 0)\n	model:SetAttribute("Color", (look and look.Color) or Color3.fromRGB(120, 24, 26))\n	CollectionService:AddTag(model, "CrashsmithCar")\n	return model\nend\nreturn Rig\n', "shared/Units.luau": '--!strict\n-- Between Roblox and metres, kilograms, newtons. One stud is 0.28 m, one unit of mass 21.952 kg.\nlocal Config = require(script.Parent.Config)\nlocal Units = {}\nlocal S = Config.StudMetres\nlocal MASS = 1000 * S ^ 3 -- Water has density 1 in Roblox and 1000 kg per cubic metre here.\nUnits.Stud = S\nUnits.Mass = MASS\nUnits.Force = MASS * S\nUnits.Torque = MASS * S * S\nUnits.Gravity = 9.81\n\nfunction Units.option(name: string): any\n	local given = script.Parent:GetAttribute(name)\n	return if given == nil then (Config :: any)[name] else given\nend\n\n--- Roblox pulls everything down 5.6 times too hard for its own scale. This takes the rest away\n--- from one loose part, so that it falls like a real one. Change workspace.Gravity freely.\nfunction Units.lighten(part: BasePart)\n	local at = Instance.new("Attachment")\n	at.Name = "CrashsmithWeight"\n	at.Parent = part\n	local force = Instance.new("VectorForce")\n	force.Name = "CrashsmithWeight"\n	force.ApplyAtCenterOfMass = true\n	force.RelativeTo = Enum.ActuatorRelativeTo.World\n	force.Attachment0 = at\n	force.Force = Vector3.new(0, part:GetMass() * math.max(0, workspace.Gravity - Units.Gravity / S), 0)\n	force.Parent = part\n	return force\nend\n\n--- Where a car is: centre of mass, speeds and axes, in metres.\nfunction Units.body(root: BasePart): any\n	local cf = root.CFrame\n	local x, y = cf.XVector :: any, cf.YVector :: any\n	return { p = root.Position * S, v = root.AssemblyLinearVelocity * S, w = root.AssemblyAngularVelocity, x = x, y = y, z = vector.cross(x, y) }\nend\nreturn Units\n', "server/CrashsmithServer.server.luau": '--!strict\n-- The server owns the truth: which cars exist, who drives, how deep the dents are, who gets hurt.\n-- Players\' computers move the cars they drive, and everything they send is checked here.\nlocal Players = game:GetService("Players")\nlocal RunService = game:GetService("RunService")\nlocal CollectionService = game:GetService("CollectionService")\nlocal ReplicatedStorage = game:GetService("ReplicatedStorage")\nlocal Folder = ReplicatedStorage:WaitForChild("Crashsmith")\nlocal Units = require(Folder.Units)\nlocal Config = require(Folder.Config)\nlocal Rig = require(Folder.Rig)\nlocal Spec = require(Folder.Spec)\nlocal Crush = require(Folder.Crush)\nlocal Occupant = require(Folder.Occupant)\nlocal Body = require(Folder.Body)\nlocal Ragdoll = require(Folder.Ragdoll)\nlocal S = Units.Stud\n\ntype Car = { model: Model, root: BasePart, seat: VehicleSeat, spec: any, crush: any, airbag: boolean, keeper: Player?, driver: Player?, fast: number, past: { { t: number, v: vector } }, crash: number?, before: vector, still: number, calls: number }\ntype Person = { character: Model, humanoid: Humanoid, root: BasePart, loose: any?, falling: number, safe: number, last: vector }\nlocal cars: { [Model]: Car } = {}\nlocal people: { [Model]: Person } = {}\n\nlocal function remote(class: string, name: string): any\n	local r = Instance.new(class)\n	r.Name = name\n	r.Parent = Folder\n	return r\nend\nlocal Dents = remote("RemoteEvent", "Dents") :: RemoteEvent\nlocal Topple = remote("RemoteEvent", "Topple") :: RemoteEvent\n-- For your own scripts: Hurt(character, harm), Crash(car, metres).\nlocal Hurt = remote("BindableEvent", "Hurt") :: BindableEvent\nlocal Crash = remote("BindableEvent", "Crash") :: BindableEvent\nRig.groups()\n\nlocal function keep(car: Car, who: Player?)\n	if car.keeper == who then\n		return\n	end\n	car.keeper = who\n	car.model:SetAttribute("Keeper", if who then who.UserId else 0)\n	car.root.Anchored = who == nil\n	if who and car.root:CanSetNetworkOwnership() then\n		car.root:SetNetworkOwner(who)\n	end\nend\n\nlocal function hurt(p: Person, harm: any, velocity: vector?)\n	if os.clock() < p.safe then\n		return\n	end\n	p.safe = os.clock() + 0.6\n	local damage = harm.damage * (Units.option("Damage") :: number)\n	if harm.legs > 0 then\n		p.character:SetAttribute("CrashsmithLegs", math.max(p.character:GetAttribute("CrashsmithLegs") :: number? or 0, harm.legs))\n	end\n	if (harm.down or damage >= p.humanoid.Health) and Units.option("Ragdolls") and not p.loose then\n		p.loose = Ragdoll.fall(p.character, velocity, harm.stunned)\n	end\n	if damage > 0 then\n		p.humanoid:TakeDamage(damage)\n	end\n	Hurt:Fire(p.character, harm)\nend\n\nlocal function addCar(model: Instance)\n	if not model:IsA("Model") or cars[model] then\n		return\n	end\n	local card = Rig.card(model:GetAttribute("Car") :: string)\n	local root, seat = model:FindFirstChild("Root"), model:FindFirstChild("Seat")\n	if not card or not root or not seat then\n		return\n	end\n	local spec = Spec.derive(card)\n	local car: Car = { model = model, root = root :: BasePart, seat = seat :: VehicleSeat, spec = spec, crush = Crush.new(spec.crush), airbag = card.airbag ~= false, fast = 0, past = {}, before = vector.zero, still = 0, calls = 0 }\n	cars[model] = car\n	local prompt = seat:FindFirstChildOfClass("ProximityPrompt")\n	if prompt then\n		prompt.Triggered:Connect(function(player)\n			local character = player.Character\n			local person = character and people[character]\n			if person and not person.loose and not car.seat.Occupant then\n				car.seat:Sit(person.humanoid)\n			end\n		end)\n	end\n	car.seat:GetPropertyChangedSignal("Occupant"):Connect(function()\n		local sitting = car.seat.Occupant\n		car.driver = if sitting then Players:GetPlayerFromCharacter(sitting.Parent :: Model) else nil\n		if prompt then\n			prompt.Enabled = sitting == nil\n		end\n		if car.driver then\n			keep(car, car.driver)\n		end\n	end)\nend\nCollectionService:GetInstanceAddedSignal("CrashsmithCar"):Connect(addCar)\nCollectionService:GetInstanceRemovedSignal("CrashsmithCar"):Connect(function(model)\n	cars[model :: Model] = nil\nend)\nfor _, model in CollectionService:GetTagged("CrashsmithCar") do\n	addCar(model)\nend\n\n-- A part with the tag CrashsmithSpawn and the attribute Car turns into that car.\nlocal function spawnAt(spot: Instance)\n	if spot:IsA("BasePart") and spot:IsDescendantOf(workspace) then\n		local at = spot.CFrame * CFrame.new(0, -spot.Size.Y / 2, 0)\n		local model = Rig.build(spot:GetAttribute("Car") :: string? or "Hatchback", at, { Color = spot:GetAttribute("Color") or spot.Color })\n		spot:Destroy()\n		model.Parent = workspace\n	end\nend\nCollectionService:GetInstanceAddedSignal("CrashsmithSpawn"):Connect(function(spot)\n	task.defer(spawnAt, spot)\nend)\nfor _, spot in CollectionService:GetTagged("CrashsmithSpawn") do\n	spawnAt(spot)\nend\n\nlocal function addPerson(character: Model)\n	local humanoid = character:WaitForChild("Humanoid", 10) :: Humanoid?\n	local root = character:WaitForChild("HumanoidRootPart", 10) :: BasePart?\n	if not humanoid or not root or people[character] then\n		return\n	end\n	humanoid.BreakJointsOnDeath = false\n	humanoid.RequiresNeck = false\n	local function join(p: Instance)\n		if p:IsA("BasePart") and p.CollisionGroup == "Default" then\n			p.CollisionGroup = Rig.Groups.People\n		end\n	end\n	for _, p in character:GetDescendants() do\n		join(p)\n	end\n	character.DescendantAdded:Connect(join)\n	local person: Person = { character = character, humanoid = humanoid, root = root, falling = 0, safe = os.clock() + 1, last = root.AssemblyLinearVelocity * S :: any }\n	people[character] = person\n	humanoid.Died:Connect(function()\n		if not person.loose and Units.option("Ragdolls") then\n			person.loose = Ragdoll.fall(character, nil, 10)\n		end\n	end)\n	character.AncestryChanged:Connect(function(_, parent)\n		if not parent then\n			people[character] = nil\n		end\n	end)\nend\nlocal function addPlayer(player: Player)\n	player.CharacterAdded:Connect(addPerson)\n	if player.Character then\n		task.spawn(addPerson, player.Character)\n	end\nend\nPlayers.PlayerAdded:Connect(addPlayer)\nfor _, player in Players:GetPlayers() do\n	task.spawn(addPlayer, player)\nend\n-- Other people, such as townsfolk: give their model the tag CrashsmithPerson.\nCollectionService:GetInstanceAddedSignal("CrashsmithPerson"):Connect(function(model)\n	addPerson(model :: Model)\nend)\nfor _, model in CollectionService:GetTagged("CrashsmithPerson") do\n	task.spawn(addPerson, model :: Model)\nend\nPlayers.PlayerRemoving:Connect(function(player)\n	for _, car in cars do\n		if car.keeper == player then\n			car.driver = nil\n			keep(car, nil)\n		end\n	end\nend)\n\n--- The deepest dent that `v` metres per second could have made.\nlocal function deepest(v: number): number\n	return 0.08 + v * 0.052\nend\nDents.OnServerEvent:Connect(function(player, model, text)\n	local car = typeof(model) == "Instance" and cars[model :: Model]\n	if not car or car.keeper ~= player or type(text) ~= "string" or #text > 200 then\n		return\n	end\n	-- Twelve reports a second are plenty.\n	car.calls += 1\n	if car.calls > 12 then\n		return\n	end\n	-- What counts is the fastest thing the server saw near this car, not what the report says.\n	local fast = car.fast\n	for _, other in cars do\n		if other ~= car and vector.magnitude((other.root.Position - car.root.Position) :: any) * S < 9 then\n			fast = math.max(fast, other.fast)\n		end\n	end\n	local before = car.crush.worst\n	if Crush.read(car.crush, text, deepest(fast)) then\n		model:SetAttribute("Dents", Crush.write(car.crush))\n		if car.crush.worst > before + 0.02 then\n			Crash:Fire(model, car.crush.worst)\n		end\n	end\nend)\n\nTopple.OnServerEvent:Connect(function(player, prop)\n	if typeof(prop) ~= "Instance" or not (prop:IsA("Model") or prop:IsA("BasePart")) or not CollectionService:HasTag(prop, "SmithProp") or prop:GetAttribute("Toppled") then\n		return\n	end\n	local where = prop:GetPivot().Position\n	for _, car in cars do\n		if car.keeper == player and car.fast > 2 and vector.magnitude((where - car.root.Position) :: any) * S < car.fast * 0.3 + 9 then\n			prop:SetAttribute("Toppled", true)\n			local kind = Config.Props[prop:GetAttribute("Kind") :: string] or Config.Props.Default\n			local parts: { BasePart } = {}\n			for _, d in prop:GetDescendants() do\n				if d:IsA("BasePart") then\n					table.insert(parts, d)\n				end\n			end\n			if prop:IsA("BasePart") then\n				table.insert(parts, prop)\n			end\n			local volume, main = 0, parts[1]\n			if not main then\n				return\n			end\n			for _, p in parts do\n				volume += p.Size.X * p.Size.Y * p.Size.Z\n				if p.Size.Magnitude > main.Size.Magnitude then\n					main = p\n				end\n			end\n			for _, p in parts do\n				p.CustomPhysicalProperties = PhysicalProperties.new(math.clamp(kind[2] / Units.Mass / volume, 0.0001, 100), 0.6, 0.05)\n				if p ~= main then\n					local w = Instance.new("WeldConstraint")\n					w.Part0, w.Part1 = main, p\n					w.Parent = p\n				end\n			end\n			for _, p in parts do\n				p.Anchored = false\n			end\n			local weight = Units.lighten(main)\n			weight.Force = Vector3.new(0, main.AssemblyMass * math.max(0, workspace.Gravity - Units.Gravity / S), 0)\n			main:SetNetworkOwner(player)\n			main:ApplyImpulseAtPosition(car.root.AssemblyLinearVelocity * main.AssemblyMass * 0.6, Vector3.new(main.Position.X, where.Y + 1.5, main.Position.Z))\n			return\n		end\n	end\nend)\n\n-- People in the way of a car. The server decides, with a little lead for the way of the message.\nlocal function meet(car: Car, b: any, person: Person)\n	local k = car.spec.crush\n	local at = person.root.Position * S - b.p\n	if vector.magnitude(at :: any) > 12 then\n		return\n	end\n	local v = person.root.AssemblyLinearVelocity * S\n	local closing = b.v - v\n	local lead = 0.05\n	local x, y, z = vector.dot(at :: any, b.x) - vector.dot(closing, b.x) * lead, vector.dot(at :: any, b.y), vector.dot(at :: any, b.z) - vector.dot(closing, b.z) * lead\n	if math.abs(x) > k.width / 2 + 0.25 or z < -k.nose - 0.3 or z > k.tail + 0.3 or math.abs(y) > 1.9 then\n		return\n	end\n	local speed = vector.magnitude(vector.create(vector.dot(closing, b.x), 0, vector.dot(closing, b.z)))\n	-- Standing on the bonnet of a moving car is no crash.\n	if speed > 1.4 and y < k.height - car.spec.comHeight + 0.3 then\n		hurt(person, Body.struck(speed), v :: any)\n		if person.loose and car.keeper and person.root:CanSetNetworkOwnership() then\n			person.root:SetNetworkOwner(car.keeper)\n		end\n	end\nend\n\nlocal clock, second = 0, 0\nRunService.Heartbeat:Connect(function(dt)\n	clock += dt\n	second += dt\n	local drivers = {}\n	for model, car in cars do\n		local b = Units.body(car.root)\n		local v = b.v\n		local speed = vector.magnitude(v)\n		car.fast = math.max(speed, car.fast - 9 * dt)\n		if second >= 1 then\n			car.calls = 0\n		end\n		if car.driver then\n			table.insert(drivers, car)\n		end\n		-- A crash is a change of speed that no brake can make. The people inside feel all of it.\n		table.insert(car.past, { t = clock, v = v })\n		while #car.past > 2 and clock - car.past[1].t > 0.16 do\n			table.remove(car.past, 1)\n		end\n		local sitting = car.seat.Occupant\n		local first = car.past[1]\n		if sitting and not car.crash and vector.magnitude(v - first.v) > 3.2 and clock > first.t then\n			car.crash, car.before = clock + 0.12, first.v\n		elseif car.crash and clock > car.crash then\n			car.crash = nil\n			local change = v - car.before\n			local person = sitting and people[sitting.Parent :: Model]\n			local size = vector.magnitude(change)\n			if person and size > 3.2 and size < 90 then\n				local o = Occupant.new({ belted = model:GetAttribute("Belted") ~= false, airbag = car.airbag })\n				Occupant.crash(o, vector.create(vector.dot(change, b.x), 0, vector.dot(change, b.z)), 0.1, (Crush.depth(car.crush, "left")))\n				local harm = Body.seated(o)\n				if o.ejected then\n					person.humanoid.Sit = false\n					harm.down = true\n					person.root.CFrame = car.root.CFrame * CFrame.new(0, 0.3 / S, -(car.spec.crush.nose + 0.6) / S)\n				end\n				hurt(person, harm, if o.ejected then car.before else nil)\n			end\n			table.clear(car.past)\n		end\n		if speed > 1.4 and car.keeper then\n			for _, person in people do\n				if not person.loose and not person.humanoid.SeatPart then\n					meet(car, b, person)\n				end\n			end\n		end\n		-- Nobody at the wheel: sleep once it stands still.\n		if not car.driver and car.keeper then\n			car.still = if speed < 0.12 then car.still + dt else 0\n			if car.still > 1.5 then\n				keep(car, nil)\n			end\n		end\n	end\n	-- Hand a parked car to whoever is about to hit it, so that both halves of a crash happen in one place.\n	for _, car in cars do\n		if car.keeper == nil then\n			for _, near in drivers do\n				if vector.magnitude((near.root.Position - car.root.Position) :: any) * S < 7 + near.fast * 0.9 and near.fast > 0.5 then\n					car.still = 0\n					keep(car, near.keeper)\n					break\n				end\n			end\n		end\n	end\n	for character, p in people do\n		local v = p.root.AssemblyLinearVelocity * S :: any\n		if p.loose then\n			local l = p.loose\n			l.since += dt\n			l.still = if vector.magnitude(v) < 0.3 then l.still + dt else 0\n			if second >= 1 then\n				Ragdoll.brace(l, p.humanoid.Health > 0)\n			end\n			if p.humanoid.Health > 0 and l.still > 0.6 and l.since > l.stunned + 1.2 then\n				Ragdoll.rise(character, l)\n				p.loose = nil\n				local player = Players:GetPlayerFromCharacter(character)\n				if player and p.root:CanSetNetworkOwnership() then\n					p.root:SetNetworkOwner(player)\n				end\n			end\n		elseif not p.humanoid.SeatPart then\n			-- Roblox falls 5.6 times too fast, so the height counts and not the speed on the ground.\n			local down = -v.y\n			if down > p.falling then\n				p.falling = down\n			elseif down < p.falling * 0.4 then\n				local height = p.falling ^ 2 / 2 / (workspace.Gravity * S)\n				p.falling = 0\n				if height > 1.5 then\n					local harm = Body.landing(math.sqrt(2 * Units.Gravity * height))\n					if harm.damage > 0 or harm.down then\n						hurt(p, harm, nil)\n					end\n				end\n			end\n		else\n			p.falling = 0\n		end\n	end\n	if second >= 1 then\n		second = 0\n	end\nend)\n', "client/CrashsmithClient.client.luau": `--!strict
-- One loop for everything crashsmith does on a player's computer.
local Players = game:GetService("Players")
local RunService = game:GetService("RunService")
local UserInputService = game:GetService("UserInputService")
local CollectionService = game:GetService("CollectionService")
local Folder = game:GetService("ReplicatedStorage"):WaitForChild("Crashsmith")
local Units = require(Folder:WaitForChild("Units"))
local Spec = require(Folder:WaitForChild("Spec"))
local Car = require(Folder:WaitForChild("Car"))
local Crush = require(Folder:WaitForChild("Crush"))
local Body = require(Folder:WaitForChild("Body"))
local Rig = require(Folder:WaitForChild("Rig"))
local Tire = require(Folder:WaitForChild("Tire"))
local Drive = require(script.Parent:WaitForChild("Drive"))
local Shape = require(script.Parent:WaitForChild("Shape"))
local Dents = Folder:WaitForChild("Dents") :: RemoteEvent
local Topple = Folder:WaitForChild("Topple") :: RemoteEvent
local me = Players.LocalPlayer
local S = Units.Stud

local units: { [Model]: any } = {}
local mine: { any } = {}

local function add(model: Instance)
	if not model:IsA("Model") or units[model] or not model:IsDescendantOf(workspace) then
		return
	end
	local name = model:GetAttribute("Car") :: string
	local card = Rig.card(name)
	local root = model:WaitForChild("Root", 20) :: BasePart?
	if not card or not root or units[model] then
		return
	end
	local spec = Spec.derive(card)
	local state = Car.new(spec)
	local paint = model:GetAttribute("Color") :: Color3
	local u: any = { model = model, root = root, push = root:WaitForChild("Push"), twist = root:WaitForChild("Twist"), seat = model:WaitForChild("Seat"), spec = spec, state = state, input = { throttle = 0, brake = 0, steer = 0, handbrake = 1 }, body = Units.body(root), params = Drive.params(model), sent = "", wait = 0, paint = paint }
	units[model] = u
	local function read()
		local text = model:GetAttribute("Dents")
		if type(text) == "string" and text ~= "" then
			Crush.read(state.crush, text)
		end
	end
	read()
	model:GetAttributeChangedSignal("Dents"):Connect(read)
	u.view = Shape.new(model, name, spec, paint)
end
CollectionService:GetInstanceAddedSignal("CrashsmithCar"):Connect(add)
CollectionService:GetInstanceRemovedSignal("CrashsmithCar"):Connect(function(model)
	local u = units[model :: Model]
	units[model :: Model] = nil
	if u and u.view then
		Shape.destroy(u.view)
	end
end)
for _, model in CollectionService:GetTagged("CrashsmithCar") do
	task.spawn(add, model)
end

local function controls(u: any, dt: number)
	local seat, i = u.seat :: VehicleSeat, u.input
	local character = me.Character
	local humanoid = character and character:FindFirstChildOfClass("Humanoid")
	if not humanoid or seat.Occupant ~= humanoid then
		i.throttle, i.brake, i.steer, i.handbrake = 0, 0, 0, 1
		return
	end
	local go, side = seat.ThrottleFloat, seat.SteerFloat
	-- Fingers are switches, feet are not.
	i.steer += math.clamp(side - i.steer, -dt * 4.5, dt * 4.5)
	i.throttle += math.clamp(math.max(go, 0) - i.throttle, -dt * 9, dt * 5)
	i.brake += math.clamp(math.max(-go, 0) - i.brake, -dt * 12, dt * 7)
	i.handbrake = if UserInputService:IsKeyDown(Enum.KeyCode.LeftShift) or UserInputService:IsGamepadButtonDown(Enum.UserInputType.Gamepad1, Enum.KeyCode.ButtonX) then 1 else 0
end

RunService.PreSimulation:Connect(function(dt)
	table.clear(mine)
	for model, u in units do
		if model:GetAttribute("Keeper") == me.UserId then
			if not u.kept then
				-- Just taken over: the wheels have to turn as fast as the car already goes.
				u.kept = true
				Car.setSpeed(u.state, math.max(0, -vector.dot(u.root.AssemblyLinearVelocity * S :: any, u.root.CFrame.ZVector :: any)))
			end
			controls(u, dt)
			table.insert(mine, u)
		else
			u.kept = false
		end
	end
	if #mine > 0 then
		Drive.step(mine, units, math.min(dt, 1 / 15), Dents, Topple)
	end
end)

-- Cars that others drive: wheels follow from how the car moves, no message needed.
local function guess(u: any, dt: number)
	local b = Units.body(u.root)
	local forward = -vector.dot(b.v, b.z)
	local yaw = -vector.dot(b.w, b.y)
	local steer = if math.abs(forward) > 1 then math.clamp(math.atan(u.spec.wheelbase * yaw / forward), -0.6, 0.6) else 0
	local close = vector.magnitude((workspace.CurrentCamera.CFrame.Position - u.root.Position) :: any) * S < 45
	for _, w in u.state.wheels do
		w.turn = (w.turn + forward / u.spec.tire.radius * dt) % (2 * math.pi)
		w.angle = if w.front then steer else 0
		local rest = w.mount.y + u.spec.comHeight - u.spec.tire.radius
		local want = rest
		if close then
			local top = b.p + b.x * w.mount.x + b.y * w.mount.y + b.z * w.mount.z
			local hit = workspace:Raycast((top / S) :: any, (b.y * -(rest + 0.12 + u.spec.tire.radius) / S) :: any, u.params)
			want = if hit then math.max(hit.Distance * S - u.spec.tire.radius, rest - 0.12) else rest + 0.1
		end
		w.reach += (want - w.reach) * math.min(1, dt * 18)
	end
end

RunService.PreRender:Connect(function(dt)
	Shape.begin()
	for _, u in units do
		if u.view then
			if not u.kept then
				guess(u, dt)
			end
			Shape.dent(u.view, u.state.crush, u.paint)
			Shape.place(u.view, u.root.CFrame, u.state.wheels)
		end
	end
	Shape.finish()
end)

-- Walking with weight: the stick says where to, the legs need a moment. The wish comes straight
-- from Roblox's own control script; a game with different controls keeps its normal walking.
local pad: any = nil
task.spawn(function()
	local module = me:WaitForChild("PlayerScripts"):WaitForChild("PlayerModule", 10)
	if module then
		local fine, found = pcall(function()
			return (require(module) :: any):GetControls()
		end)
		pad = if fine then found else nil
	end
end)
local gait = Body.gait()
RunService:BindToRenderStep("CrashsmithWalk", Enum.RenderPriority.Character.Value + 1, function(dt)
	local character = me.Character
	local humanoid = character and character:FindFirstChildOfClass("Humanoid")
	if not character or not humanoid or not pad or not Units.option("Walking") or humanoid.SeatPart or character:GetAttribute("CrashsmithDown") or humanoid.WalkSpeed <= 0 then
		gait = Body.gait()
		return
	end
	local top = humanoid.WalkSpeed * S
	local _, yaw = workspace.CurrentCamera.CFrame:ToEulerAnglesYXZ()
	local want = CFrame.Angles(0, yaw, 0):VectorToWorldSpace(pad:GetMoveVector())
	if want.Magnitude > 1 then
		want = want.Unit
	end
	local grip = math.min(1, Tire.surface(humanoid.FloorMaterial.Name).grip)
	-- Roblox characters run at 4.5 m/s from the first step, so the legs here are stronger than real ones.
	local v = Body.walk(gait, (want * top) :: any, dt * 2.2, grip, character:GetAttribute("CrashsmithLegs") :: number?)
	humanoid:Move((v / top) :: any, false)
end)

-- The server lets a body fall, but only its own computer can change the state of its humanoid.
local function follow(character: Model)
	local humanoid = character:WaitForChild("Humanoid") :: Humanoid
	character:GetAttributeChangedSignal("CrashsmithDown"):Connect(function()
		if humanoid.Health > 0 then
			humanoid:ChangeState(if character:GetAttribute("CrashsmithDown") then Enum.HumanoidStateType.Physics else Enum.HumanoidStateType.GettingUp)
		end
	end)
end
me.CharacterAdded:Connect(follow)
if me.Character then
	task.spawn(follow, me.Character)
end
`, "client/Drive.luau": `--!strict
-- Moves the cars this computer is responsible for: rays for wheels and crumple zones in, one force
-- and one torque out. Runs once per frame, before Roblox's own physics.
local CollectionService = game:GetService("CollectionService")
local Folder = game:GetService("ReplicatedStorage"):WaitForChild("Crashsmith")
local Units = require(Folder.Units)
local Config = require(Folder.Config)
local Car = require(Folder.Car)
local Crush = require(Folder.Crush)
local Tire = require(Folder.Tire)
local Rig = require(Folder.Rig)
local Drive = {}
local S = Units.Stud

export type Unit = { model: Model, root: BasePart, push: VectorForce, twist: Torque, spec: any, state: any, input: any, body: any, params: RaycastParams, sent: string, wait: number, leads: Unit? }
local broken: { [Instance]: number } = {}

function Drive.params(model: Model): RaycastParams
	local p = RaycastParams.new()
	p.FilterType = Enum.RaycastFilterType.Exclude
	p.FilterDescendantsInstances = { model }
	p.CollisionGroup = Rig.Groups.Feel
	p.RespectCanCollide = true
	return p
end

local function propOf(part: Instance?): Instance?
	while part and part ~= workspace do
		if CollectionService:HasTag(part, "SmithProp") then
			return part
		end
		part = part.Parent
	end
	return nil
end

local function ground(u: Unit): any
	return Car.feel(u.state, u.body, function(from, down)
		local hit = workspace:Raycast((from / S) :: any, (down / S) :: any, u.params)
		if not hit then
			return nil
		end
		local part = hit.Instance :: BasePart
		return hit.Distance * S, hit.Normal :: any, Tire.surface(hit.Material.Name), if part.Anchored then nil else (part:GetVelocityAtPosition(hit.Position) * S) :: any
	end)
end

local function facing(u: Unit, normal: vector): any
	local b, best, zone = u.body, -2, nil
	for _, q in u.state.crush.zones do
		local f = vector.dot(b.x * q.axis.x + b.y * q.axis.y + b.z * q.axis.z, normal)
		if f > best then
			best, zone = f, q
		end
	end
	return zone
end

local function zones(u: Unit, near: boolean, dt: number, all: { [Model]: Unit }, met: { [any]: any }): { any }?
	local b, hits = u.body, {}
	for i, q in u.state.crush.zones do
		local a = b.x * q.axis.x + b.y * q.axis.y + b.z * q.axis.z
		if vector.dot(b.v, a) < 0.4 and not near then
			continue
		end
		local far = q.depth + vector.magnitude(b.v) * dt * 1.5 + 0.05 + (if near then 1.2 else 0)
		for j, c in q.columns do
			local from = b.p + b.x * c.at.x + b.y * c.at.y + b.z * c.at.z
			local hit = workspace:Raycast((from / S) :: any, (a * far / S) :: any, u.params)
			-- Ramps and kerbs belong to the wheels.
			if not hit or hit.Normal.Y > 0.6 or vector.dot(hit.Normal :: any, a) > -0.2 then
				continue
			end
			local part = hit.Instance :: BasePart
			local model = part:FindFirstAncestorOfClass("Model")
			local other = model and all[model]
			local prop = if other then nil else propOf(part)
			if prop and broken[prop] then
				continue
			end
			local key: any = other or prop or part
			local o = met[key]
			if not o then
				local loose = not part.Anchored
				o = { id = key, velocity = if loose then (part:GetVelocityAtPosition(hit.Position) * S) :: any else vector.zero, mass = if loose then part.AssemblyMass * Units.Mass else math.huge, part = part, sum = vector.zero, count = 0 }
				if prop and not loose then
					o.prop = prop
					o.strength = (Config.Props[prop:GetAttribute("Kind") :: string] or Config.Props.Default)[1]
				end
				if other then
					local face = facing(other, hit.Normal :: any)
					o.car, o.depth, o.base, o.rate, o.mass = other, face.depth, face.base, face.rate, other.spec.mass
					o.velocity = other.body.v + vector.cross(other.body.w, (hit.Position * S) :: any - other.body.p)
				end
				met[key] = o
			end
			-- One of two cars that live here works out the crash for both.
			if other and other.leads == u then
				continue
			end
			local way = hit.Distance * S
			if not other and way > q.depth + vector.magnitude(b.v - o.velocity) * dt * 1.5 + 0.05 then
				continue
			end
			local point = (hit.Position * S) :: any
			o.sum += point
			o.count += 1
			table.insert(hits, { zone = i, column = j, point = point, normal = hit.Normal :: any, body = o })
		end
	end
	return if #hits > 0 then hits else nil
end

--- mine: the cars to move. all: every car, by model.
function Drive.step(mine: { Unit }, all: { [Model]: Unit }, dt: number, dents: RemoteEvent, topple: RemoteEvent)
	local water = Units.option("Water") :: number
	for _, u in all do
		u.body = Units.body(u.root)
		u.leads = nil
	end
	for i, u in mine do
		for j, other in mine do
			local gap = other.body.p - u.body.p
			local d = vector.magnitude(gap)
			if i ~= j and d < 9 and vector.dot(u.body.v, gap) / d > vector.dot(other.body.v, -gap) / d + (if i > j then 1e-6 else 0) then
				u.leads = other
			end
		end
	end
	for _, u in mine do
		if u.root.Anchored then
			continue
		end
		local near = false
		for _, other in all do
			if other ~= u and vector.magnitude(other.body.p - u.body.p) < 9 then
				near = true
				break
			end
		end
		local s, b, met = u.state, u.body, {} :: { [any]: any }
		s.water = water
		local worst = s.crush.worst
		local hits = zones(u, near, dt, all, met)
		local force, torque = Car.step(s, b, u.input, ground(u), hits, dt)
		-- The car was worked out with real gravity, Roblox adds its own.
		force += vector.create(0, u.spec.mass * (workspace.Gravity * S - Units.Gravity), 0)
		u.push.Force = (force / Units.Force) :: any
		-- Turn the way the real car would, whatever inertia the box in Roblox has.
		local I, w = u.spec.inertia, b.w
		local wl = vector.create(vector.dot(w, b.x), vector.dot(w, b.y), vector.dot(w, b.z))
		local tl = vector.create(vector.dot(torque, b.x), vector.dot(torque, b.y), vector.dot(torque, b.z)) - vector.cross(wl, vector.create(wl.x * I.x, wl.y * I.y, wl.z * I.z))
		local turn = b.x * (tl.x / I.x) + b.y * (tl.y / I.y) + b.z * (tl.z / I.z)
		u.twist.Torque = u.root:AngularAccelerationToTorque(turn :: any, w :: any)
		for _, o in met do
			if o.broken and o.prop then
				broken[o.prop] = os.clock()
				topple:FireServer(o.prop)
			elseif o.impulse and o.count > 0 then
				local at = o.sum / o.count
				if o.car then
					local arm = at - o.car.body.p
					local was = o.car.state.outside
					local f = o.impulse / dt
					o.car.state.outside = { force = (if was then was.force else vector.zero) + f, torque = (if was then was.torque else vector.zero) + vector.cross(arm, f) }
					local ob = o.car.body
					for _, h in hits or {} do
						if h.body == o and (h.theirs or 0) > 0 then
							local l, n = h.point - ob.p, -h.normal
							Crush.dent(o.car.state.crush, vector.create(vector.dot(l, ob.x), vector.dot(l, ob.y), vector.dot(l, ob.z)), vector.create(vector.dot(n, ob.x), vector.dot(n, ob.y), vector.dot(n, ob.z)), h.theirs)
						end
					end
				elseif not o.part.Anchored then
					o.part:ApplyImpulseAtPosition((o.impulse / (Units.Mass * S)) :: any, (at / S) :: any)
				end
			end
		end
		-- Tell the server once the metal has stopped moving, or every tenth of a second.
		u.wait -= dt
		if (s.crush.worst > worst or u.sent == "") and u.wait <= 0 or (u.wait < -0.1 and u.wait > -1) then
			local text = Crush.write(s.crush)
			if text ~= u.sent then
				if s.crush.worst > 0.01 then
					dents:FireServer(u.model, text)
				end
				u.sent = text
				u.wait = 0.1
			end
		end
	end
	for prop, t in broken do
		if os.clock() - t > 3 then
			broken[prop] = nil
		end
	end
end
return Drive
`, "client/Shape.luau": '--!strict\n-- What a car looks like. The bodywork travels with the game as packed numbers and is built with\n-- EditableMesh, so nothing has to be uploaded and every panel can bend. Without permission for\n-- EditableMesh it falls back to your own imported meshes, or to plain parts.\nlocal AssetService = game:GetService("AssetService")\nlocal EncodingService = game:GetService("EncodingService")\nlocal Folder = game:GetService("ReplicatedStorage"):WaitForChild("Crashsmith")\nlocal Units = require(Folder.Units)\nlocal Crush = require(Folder.Crush)\nlocal Shape = {}\nlocal S = Units.Stud\n\nlocal C, M = Color3.fromRGB, Enum.Material\nlocal LOOK: { [string]: any } = {\n	paint = { nil, M.SmoothPlastic, 0.14 }, glass = { C(18, 24, 28), M.Glass, 0.12, 0.42 }, black = { C(12, 12, 14), M.SmoothPlastic, 0.05 }, gap = { C(5, 5, 5), M.SmoothPlastic }, trim = { C(26, 27, 29), M.Plastic },\n	bowl = { C(38, 41, 44), M.Metal, 0.1 }, cover = { C(235, 240, 245), M.Glass, 0.1, 0.8 }, light = { C(245, 249, 255), M.Neon }, beam = { C(214, 222, 230), M.SmoothPlastic, 0.3 }, red = { C(92, 8, 12), M.Glass, 0.08 }, glow = { C(255, 40, 32), M.Neon },\n	mesh = { C(10, 10, 11), M.DiamondPlate }, chrome = { C(205, 208, 214), M.Metal, 0.45 }, plate = { C(236, 236, 232), M.SmoothPlastic }, eu = { C(22, 58, 150), M.SmoothPlastic }, under = { C(12, 12, 13), M.Plastic }, cloth = { C(36, 37, 40), M.Fabric },\n	rubber = { C(20, 20, 21), M.Rubber }, groove = { C(6, 6, 6), M.SmoothPlastic }, alloy = { C(176, 180, 186), M.Metal, 0.25 }, disc = { C(120, 123, 126), M.Metal, 0.1 },\n}\nexport type Piece = { part: BasePart, at: CFrame, mesh: any?, raw: any? }\nexport type View = { model: Model, body: { Piece }, wheels: { { Piece } }, worst: number, spec: any, busy: boolean }\n\nlocal function dress(part: BasePart, material: string, paint: Color3)\n	local l = LOOK[material] or LOOK.trim\n	part.Color, part.Material = l[1] or paint, l[2]\n	part.Reflectance, part.Transparency = l[3] or 0, l[4] or 0\n	part.CastShadow = material ~= "glass" and material ~= "cover"\nend\nlocal function still(part: BasePart, parent: Instance)\n	part.Anchored, part.CanCollide, part.CanTouch, part.CanQuery, part.Massless = true, false, false, false, true\n	part.Parent = parent\nend\n\nlocal unpacked: { [string]: any } = {}\n-- Layout: see src/pack.mjs.\nlocal function unpack(name: string): any?\n	if unpacked[name] ~= nil then\n		return unpacked[name]\n	end\n	local folder = Folder.Shapes:FindFirstChild(name)\n	if not folder then\n		unpacked[name] = false\n		return nil\n	end\n	local text = {}\n	for i = 1, #folder:GetChildren() do\n		text[i] = (folder:WaitForChild(tostring(i)) :: StringValue).Value\n	end\n	local data = EncodingService:Base64Decode(buffer.fromstring(table.concat(text)))\n	local at, out = 0, {}\n	local function u16(): number\n		at += 2\n		return buffer.readu16(data, at - 2)\n	end\n	local function f32(): number\n		at += 4\n		return buffer.readf32(data, at - 4)\n	end\n	for _ = 1, u16() do\n		local wheel = u16() == 1\n		local n = u16()\n		local material = buffer.readstring(data, at, n)\n		at += n\n		local low, size = vector.create(f32(), f32(), f32()), vector.create(f32(), f32(), f32())\n		local count, triangles = u16(), u16()\n		local points, faces = table.create(count), table.create(triangles * 3)\n		for i = 1, count do\n			points[i] = low + size * vector.create(u16() / 65535, u16() / 65535, u16() / 65535)\n		end\n		for i = 1, triangles * 3 do\n			faces[i] = u16() + 1\n		end\n		table.insert(out, { wheel = wheel, material = material, middle = low + size / 2, points = points, faces = faces })\n	end\n	unpacked[name] = out\n	return out\nend\n\nlocal shared: { [any]: any } = {}\nlocal function meshOf(raw: any): any\n	local mesh = AssetService:CreateEditableMesh()\n	local ids = table.create(#raw.points)\n	for i, p in raw.points do\n		ids[i] = mesh:AddVertex(((p - raw.middle) / S) :: any)\n	end\n	for i = 1, #raw.faces, 3 do\n		mesh:AddTriangle(ids[raw.faces[i]], ids[raw.faces[i + 1]], ids[raw.faces[i + 2]])\n	end\n	return { mesh = mesh, ids = ids }\nend\nlocal function piece(raw: any, own: any?, paint: Color3, parent: Instance): Piece\n	local made = own or shared[raw]\n	if not made then\n		made = meshOf(raw)\n		shared[raw] = made\n	end\n	local part = AssetService:CreateMeshPartAsync(Content.fromObject(made.mesh), { CollisionFidelity = Enum.CollisionFidelity.Box })\n	part.DoubleSided = raw.material == "paint" or raw.material == "under"\n	dress(part, raw.material, paint)\n	still(part, parent)\n	return { part = part, at = CFrame.new((raw.middle / S) :: any), mesh = own, raw = raw }\nend\n\n-- Boxes and cylinders, for places where meshes may not be edited.\nlocal function plain(spec: any, paint: Color3, view: View, parent: Instance)\n	local k, up = spec.crush, spec.comHeight\n	local function add(class: string, material: string, size: vector, at: vector, list: { Piece }, turn: CFrame?)\n		local p = Instance.new(class) :: BasePart\n		p.Size = (size / S) :: any\n		if class == "Part" and turn then\n			(p :: Part).Shape = Enum.PartType.Cylinder\n		end\n		dress(p, material, paint)\n		still(p, parent)\n		table.insert(list, { part = p, at = CFrame.new((at / S) :: any) * (turn or CFrame.identity) })\n	end\n	local waist, long, mid = k.height * 0.6, k.nose + k.tail, (k.tail - k.nose) / 2\n	add("Part", "paint", vector.create(k.width, waist - 0.24, long), vector.create(0, (waist + 0.24) / 2 - up, mid), view.body)\n	add("Part", "glass", vector.create(k.width * 0.86, k.height - waist, long * 0.5), vector.create(0, (k.height + waist) / 2 - up, mid + long * 0.08), view.body)\n	add("Part", "paint", vector.create(k.width * 0.84, 0.05, long * 0.46), vector.create(0, k.height - up, mid + long * 0.08), view.body)\n	add("Part", "light", vector.create(k.width * 0.9, 0.1, 0.04), vector.create(0, 0.66 - up, -k.nose), view.body)\n	add("Part", "glow", vector.create(k.width * 0.9, 0.1, 0.04), vector.create(0, 0.8 - up, k.tail), view.body)\n	local r = spec.tire.radius\n	for i = 1, 4 do\n		add("Part", "rubber", vector.create(spec.tire.width, r * 2, r * 2), vector.zero, view.wheels[i], CFrame.identity)\n		add("Part", "alloy", vector.create(spec.tire.width * 1.04, r * 1.25, r * 1.25), vector.zero, view.wheels[i], CFrame.identity)\n	end\nend\n\n--- Yields while meshes are made. The pieces are anchored; `place` moves them every frame.\nfunction Shape.new(model: Model, name: string, spec: any, paint: Color3): View\n	local view: View = { model = model, body = {}, wheels = { {}, {}, {}, {} }, worst = 0, spec = spec, busy = false }\n	local own = Folder:FindFirstChild("Bodies") and Folder.Bodies:FindFirstChild(name)\n	if own then\n		-- Your imported model: its pivot is the middle of the car on the ground, its nose points to -z.\n		local copy = own:Clone()\n		copy:PivotTo(CFrame.new(0, -spec.comHeight / S, 0))\n		for _, p in copy:GetDescendants() do\n			if p:IsA("BasePart") then\n				local wheel = tonumber(string.match(p.Name, "^Wheel(%d)$"))\n				still(p, model)\n				if string.lower(p.Name) == "paint" then\n					p.Color = paint\n				end\n				if wheel and view.wheels[wheel] then\n					table.insert(view.wheels[wheel], { part = p, at = p.CFrame.Rotation })\n				else\n					table.insert(view.body, { part = p, at = p.CFrame })\n				end\n			end\n		end\n		copy:Destroy()\n		return view\n	end\n	local raws = unpack(name)\n	local done, problem = pcall(function()\n		assert(raws, "no bodywork for this car")\n		for _, raw in raws :: any do\n			if raw.wheel then\n				for i = 1, 4 do\n					table.insert(view.wheels[i], piece(raw, nil, paint, model))\n				end\n			else\n				table.insert(view.body, piece(raw, nil, paint, model))\n			end\n		end\n	end)\n	if not done then\n		warn(`crashsmith: {name} is drawn with plain parts. {problem}`)\n		for _, list in { view.body, table.unpack(view.wheels) } :: any do\n			for _, q in list do\n				q.part:Destroy()\n			end\n			table.clear(list)\n		end\n		plain(spec, paint, view, model)\n	end\n	return view\nend\n\nlocal parts: { BasePart }, frames: { CFrame } = {}, {}\nfunction Shape.begin()\n	table.clear(parts)\n	table.clear(frames)\nend\nfunction Shape.place(view: View, root: CFrame, wheels: { any })\n	for _, q in view.body do\n		table.insert(parts, q.part)\n		table.insert(frames, root * q.at)\n	end\n	for i, w in wheels do\n		local at = root * CFrame.new(w.mount.x / S, (w.mount.y - w.reach) / S, w.mount.z / S) * CFrame.Angles(0, (if w.left < 0 then math.pi else 0) - w.angle, 0) * CFrame.Angles((if w.left < 0 then 1 else -1) * w.turn, 0, 0)\n		for _, q in view.wheels[i] do\n			table.insert(parts, q.part)\n			table.insert(frames, at * q.at)\n		end\n	end\nend\nfunction Shape.finish()\n	workspace:BulkMoveTo(parts, frames, Enum.BulkMoveMode.FireCFrameChanged)\nend\n\n--- Bends the panels after a crash, a few thousand points per frame.\nfunction Shape.dent(view: View, crush: any, paint: Color3)\n	local sum = 0\n	for _, q in crush.zones do\n		for _, c in q.columns do\n			sum += c.bent\n		end\n	end\n	if view.busy or math.abs(sum - view.worst) < 0.01 then\n		return\n	end\n	view.worst, view.busy = sum, true\n	task.spawn(function()\n		local budget = 0\n		for i, q in view.body do\n			local raw = q.raw\n			if not raw then\n				continue\n			end\n			-- A bent car needs panels of its own.\n			if not q.mesh then\n				local made, fresh = pcall(meshOf, raw)\n				if not made then\n					break\n				end\n				local new = piece(raw, fresh, paint, view.model)\n				new.part.CFrame = q.part.CFrame\n				q.part:Destroy()\n				view.body[i] = new\n				q = new\n			end\n			for n, p in raw.points do\n				q.mesh.mesh:SetPosition(q.mesh.ids[n], ((p + Crush.bend(crush, p) - raw.middle) / S) :: any)\n				budget += 1\n				if budget % 2500 == 0 then\n					task.wait()\n				end\n			end\n		end\n		view.busy = false\n	end)\nend\nfunction Shape.destroy(view: View)\n	for _, list in { view.body, table.unpack(view.wheels) } :: any do\n		for _, q in list do\n			q.part:Destroy()\n			if q.mesh then\n				q.mesh.mesh:Destroy()\n			end\n		end\n	end\nend\nreturn Shape\n' };
var WEB = { "body.js": "// The JavaScript twin of kit/Injury.luau and kit/Body.luau.\nimport { V, add, sub, mul, dot, len, clamp } from './vec.js'\n\nconst G = 9.81\nconst logistic = (a, b, x) => 1 / (1 + Math.exp(a - b * x))\nfunction normal(z) {\n  const t = 1 / (1 + 0.2316419 * Math.abs(z)), tail = 0.3989423 * Math.exp((-z * z) / 2) * t * (0.3193815 + t * (-0.3565638 + t * (1.781478 + t * (-1.821256 + t * 1.330274))))\n  return z > 0 ? 1 - tail : tail\n}\nconst from0 = (a, b, x) => Math.max(0, logistic(a, b, x) - logistic(a, b, 0))\nexport const Injury = {\n  head: hic => (hic <= 1 ? 0 : normal((Math.log(hic) - 7.45231) / 0.73998)),\n  chest: g => from0(3.1493, 0.063, g),\n  pedestrian: kmh => from0(5.06, 0.0759, kmh) / (1 - logistic(5.06, 0.0759, 0)),\n  pedestrianSevere: kmh => from0(4.55, 0.0915, kmh) / (1 - logistic(4.55, 0.0915, 0)),\n  fall: speed => from0(7.5, 0.444, speed),\n  any: (a, b) => 1 - (1 - a) * (1 - b),\n  damage: (death, serious) => Math.min(100, death * 200 + serious * 25)\n}\n/** Share of body weight per part, and joints in degrees. See kit/Body.luau for the meaning. */\nexport const Mass = { Head: 0.0694, UpperTorso: 0.3229, LowerTorso: 0.1117, UpperArm: 0.0271, LowerArm: 0.0162, Hand: 0.0061, UpperLeg: 0.1416, LowerLeg: 0.0433, Foot: 0.0137 }\nexport const Joints = {\n  Neck: { tilt: [0, 0], cone: 50, twist: 60, strong: 25, slack: 1.5 }, Waist: { tilt: [12, 0], cone: 32, twist: 30, strong: 160, slack: 8 }, Shoulder: { tilt: [55, 40], cone: 92, twist: 70, strong: 60, slack: 1.5 },\n  Elbow: { bend: [0, 145], strong: 55, slack: 0.8 }, Wrist: { tilt: [0, 0], cone: 60, twist: 5, strong: 10, slack: 0.3 }, Hip: { tilt: [48, 8], cone: 64, twist: 35, strong: 180, slack: 3 },\n  Knee: { bend: [-140, 0], strong: 170, slack: 1.5 }, Ankle: { tilt: [-12, 0], cone: 32, twist: 12, strong: 90, slack: 1 }\n}\nexport const tone = (since, stunned) => (since < 0.12 ? 0.05 : since < stunned ? 0.03 : Math.min(0.35, 0.03 + (since - stunned) * 0.25))\n/** ['stand' | 'stagger' | 'fall', steps] after a push that changed the speed by `push` m/s. */\nexport function balance(push, height = 1.75, weak = 0) {\n  const tip = push / Math.sqrt(G / (height * 0.55)), reach = 0.36 * height * (1 - 0.6 * clamp(weak, 0, 1))\n  if (tip < 0.1) return ['stand', 0]\n  return tip < reach * 1.6 ? ['stagger', Math.ceil((tip - 0.1) / (reach * 0.55))] : ['fall', 0]\n}\nexport function landing(speed) {\n  const over = Math.max(0, speed - 5), death = over > 0 ? Injury.fall(speed) : 0, legs = clamp(over / 7, 0, 1)\n  return { damage: Injury.damage(death, legs * 0.8), legs, stunned: legs * 2.5, down: speed > 6.5, death }\n}\nexport function struck(speed) {\n  const kmh = speed * 3.6, death = Injury.pedestrian(kmh), severe = Injury.pedestrianSevere(kmh)\n  return { damage: Injury.damage(death, severe), legs: clamp((kmh - 12) / 40, 0, 1), stunned: clamp(severe * 6, 0, 6), down: kmh > 7, death }\n}\nexport function seated(o) {\n  const serious = Injury.any(Injury.head(o.hic), Injury.chest(o.chestG))\n  let death = Injury.any(Injury.head(o.hic * 0.45), Math.max(0, Injury.chest(o.chestG * 0.7) - 0.12))\n  if (o.ejected) death = Injury.any(death, 0.35)\n  return { damage: o.headG < 25 && o.chestG < 22 ? 0 : Injury.damage(death, serious), legs: 0, stunned: Math.min(6, o.hic / 250), down: false, death }\n}\nexport const newGait = () => ({ velocity: V(), lean: V() })\n/** Walking with weight: the speed the legs can deliver and the lean in radians. */\nexport function walk(g, want, dt, grip = 1, hurt = 0) {\n  const limp = 1 - 0.65 * clamp(hurt, 0, 1)\n  want = mul(want, limp)\n  const gap = sub(want, g.velocity), need = len(gap), slowing = dot(want, g.velocity) < dot(g.velocity, g.velocity) * 0.98\n  const most = Math.min(slowing ? 8 : 6, 0.85 * G * grip) * limp, change = need > 1e-4 ? mul(gap, Math.min(need, most * dt) / need) : V()\n  g.velocity = add(g.velocity, change)\n  let lean = mul(change, 0.55 / Math.max(dt, 1e-4) / G)\n  if (len(lean) > 0.35) lean = mul(lean, 0.35 / len(lean))\n  g.lean = add(g.lean, mul(sub(lean, g.lean), Math.min(1, dt * 9)))\n  return [g.velocity, g.lean]\n}\n", "car.js": "// The JavaScript twin of kit/Car.luau. The physics engine of your game moves one solid box. This\n// module works out every force on it in small steps of its own, so a car drives the same at any\n// frame rate. Metres, kilograms, seconds, newtons. x right, y up, z back, as in three.js.\nimport { V, add, sub, mul, dot, cross, len, unit, clamp, turn } from './vec.js'\nimport { newTire, stepTire, surface, wetness } from './tire.js'\nimport { newCrush, stepCrush, depth } from './crush.js'\nimport { stepOccupant } from './occupant.js'\n\nconst G = 9.81, STEP = 1 / 480, RPM = 9.5493, RAYS = [0, 0.6, -0.6]\nconst sign = Math.sign\n\nexport function newCar(spec) {\n  const wheels = [0, 1, 2, 3].map(i => {\n    const front = i < 2, left = i % 2 ? 1 : -1, axle = front ? spec.axles.front : spec.axles.rear\n    return { mount: V((left * axle.track) / 2, axle.mount, axle.z), front, left, reach: axle.rest, speed: 0, spin: 0, turn: 0, angle: 0, tire: newTire(), load: axle.load, abs: false, heat: 40, flat: false, bent: 0, jam: 0, drive: spec.driven[i], grounded: false, bump: 0, along: 0 }\n  })\n  return { spec, wheels, crush: newCrush(spec.crush), rpm: spec.engine.idle, gear: 1, shifting: 0, since: 1, wait: 0, throttle: 0, boost: 0, steer: 0, coolant: 1, temp: 90, alive: true, water: 0, gravity: V(0, -G, 0), accel: V(), travelled: 0, occupants: {}, skid: 0, outside: null }\n}\n\n/** Start at `speed` m/s with turning wheels and a fitting gear. */\nexport function setSpeed(s, speed) {\n  const { tire, gears: box, engine } = s.spec, turnRate = speed / tire.radius\n  for (const w of s.wheels) { w.spin = turnRate; w.along = speed }\n  if (speed <= 0) return\n  const at = g => turnRate * box.ratios[g - 1] * box.final * RPM\n  s.gear = 1\n  while (s.gear < box.ratios.length && at(s.gear) > engine.redline * 0.45) s.gear++\n  s.rpm = Math.max(engine.idle, at(s.gear))\n}\n\n/** Three rays per wheel. cast(origin, vector) returns { t, normal, surface, velocity } or null. */\nexport function feelGround(s, b, cast) {\n  return s.wheels.map(w => {\n    const axle = w.front ? s.spec.axles.front : s.spec.axles.rear, r = s.spec.tire.radius, top = add(b.p, turn(b, w.mount))\n    const down = mul(b.y, -(axle.longest + r + 0.15 + Math.max(0, -dot(b.v, b.y)) / 30))\n    let best = Infinity, hit = null\n    for (const part of RAYS) {\n      const ahead = part * r, h = cast(sub(top, mul(b.z, ahead)), down)\n      if (h && dot(h.normal, b.y) > 0.3) {\n        const bottom = h.t - Math.sqrt(r * r - ahead * ahead) + r\n        if (bottom < best) { best = bottom; hit = h }\n      }\n    }\n    return hit && { point: sub(top, mul(b.y, best)), normal: hit.normal, surface: hit.surface ?? surface(), velocity: hit.velocity }\n  })\n}\n\nexport function torqueAt(curve, rpm) {\n  if (rpm <= curve[0][0]) return curve[0][1] * Math.max(0, rpm / curve[0][0])\n  for (let i = 1; i < curve.length; i++) if (rpm <= curve[i][0]) { const [x0, y0] = curve[i - 1], [x1, y1] = curve[i]; return y0 + ((y1 - y0) * (rpm - x0)) / (x1 - x0) }\n  return 0\n}\nfunction ratio(s) { const g = s.gear, box = s.spec.gears; return g === 0 ? 0 : g < 0 ? -box.reverse * box.final : box.ratios[g - 1] * box.final }\n\nfunction choose(s, speed, want, dt) {\n  const e = s.spec.engine, box = s.spec.gears, n = box.ratios.length\n  s.since += dt\n  if (s.shifting > 0) { s.shifting -= dt; return }\n  if (s.gear < 1 || n < 2 || s.since < 0.35) return\n  const at = g => (Math.abs(speed) / s.spec.tire.radius) * box.ratios[g - 1] * box.final * RPM, calm = e.idle * 2.1 + (e.redline * 0.955 - e.idle * 2.1) * want ** 1.3\n  let g = s.gear\n  if (g < n && at(g) > calm) g++\n  else if (g > 1 && at(g) < e.idle * 1.45 + (e.redline * 0.9 - e.idle * 1.45) * want ** 2.2 && at(g - 1) < Math.min(calm * 0.94, e.redline * 0.93)) g--\n  if (g !== s.gear) { s.gear = g; s.shifting = box.shift; s.since = 0 }\n}\nfunction steering(s, b, i, speed, dt) {\n  const k = s.spec.steer, v = Math.max(Math.abs(speed), 1), useful = (s.spec.wheelbase * s.spec.tire.grip * G) / (v * v) + s.spec.tire.slipY * 1.15\n  let want = clamp(i.steer ?? 0, -1, 1) * Math.min(k.lock, Math.max(useful, 0.035))\n  if (speed > 4) { const slide = Math.atan2(dot(b.v, b.x) + dot(b.w, b.y) * s.spec.axles.front.z, speed); if (Math.abs(slide) > 0.05) want += slide * k.assist }\n  s.steer += clamp(clamp(want, -k.lock, k.lock) - s.steer, -k.rate * dt, k.rate * dt)\n}\n\n/**\n * Moves everything on by one frame.\n * input: { throttle, brake, steer, handbrake, gear?, clutch? }, 0..1, steer -1..1 (right is +).\n * Returns the mean { force, torque } in world axes about the centre of mass, without gravity,\n * and `body`, where the car would be if nothing else touched it.\n */\nexport function stepCar(s, start, input, ground, hits, time) {\n  const k = s.spec, n = Math.max(1, Math.ceil(time / STEP - 0.01)), dt = time / n, b = { ...start }, e = k.engine, box = k.gears, r = k.tire.radius, wheels = s.wheels\n  let total = V(), twist = V()\n  const fwd = -dot(b.v, b.z), hold = clamp(input.handbrake ?? 0, 0, 1), touching = !!hits?.length\n  let gas = clamp(input.throttle ?? 0, 0, 1), stop = clamp(input.brake ?? 0, 0, 1)\n  const manual = input.gear !== undefined && input.gear !== null\n  if (manual) {\n    if (input.gear !== s.gear && s.shifting <= 0) { s.gear = clamp(Math.round(input.gear), -1, box.ratios.length); s.shifting = box.shift }\n  } else {\n    s.wait = stop > 0 && gas === 0 && Math.abs(fwd) < 0.4 && hold === 0 ? s.wait + time : 0\n    if (s.wait > 0.35 && s.gear > 0) s.gear = -1\n    else if (gas > 0 && fwd > -0.6 && s.gear < 1) s.gear = 1\n    if (s.gear === -1) [gas, stop] = [stop, gas]\n    choose(s, fwd, gas, time)\n  }\n  if (!s.alive) gas = 0\n  if (gas === 0 && stop === 0 && Math.abs(fwd) < 0.3 && !manual) stop = 0.4\n  steering(s, b, input, fwd, time)\n\n  const gear = ratio(s), I = k.inertia, iw = k.tire.inertia, L = k.wheelbase, esc = [0, 0, 0, 0]\n  s.skid = 0\n  for (let q = 0; q < n; q++) {\n    let force = V(), torque = V()\n    const speed = -dot(b.v, b.z), yaw = dot(b.w, b.y)\n    const locked = e.idle === 0 || Math.abs(wheels.reduce((sum, w) => sum + w.drive * w.spin, 0) * gear) * RPM >= e.idle * 1.6\n    let cap = Infinity\n    if (k.aids.tc && gear !== 0) {\n      cap = 0\n      const heavy = iw + (e.inertia * gear * gear) / 2, way = sign(gear)\n      for (const w of wheels) if (w.drive > 0) cap += Math.max(0, w.tire.fx * way * r + (heavy * ((Math.max(w.along * way, 0) * (1 + 0.9 * k.tire.slipX) + 0.35) / r - w.spin * way)) / 0.05)\n      cap /= Math.abs(gear) * box.efficiency\n    }\n    s.throttle += (gas - s.throttle) * Math.min(1, dt / 0.06)\n    s.boost += (s.throttle - s.boost) * Math.min(1, dt / (s.throttle > s.boost ? e.lag : 0.1))\n    const rpm = s.rpm, now = s.shifting > 0 || rpm > e.redline ? 0 : s.throttle, drag = e.drag[0] + e.drag[1] * rpm\n    let te\n    if (s.alive) {\n      te = Math.min(torqueAt(e.torque, rpm) * (e.lag > 0 ? 0.55 + 0.45 * s.boost : 1) * e.scale * now, locked ? cap : Infinity) - drag * (1 - now)\n      if (e.idle > 0 && rpm < e.idle * 1.1) te += (e.idle * 1.1 - rpm) * 0.35\n    } else te = -drag - (rpm > 1 ? 20 : 0)\n\n    esc.fill(0)\n    if (k.aids.esc && speed > 6 && hold === 0) {\n      const most = (0.95 * k.tire.grip * G) / speed, ask = clamp((-speed * s.steer) / (L * (1 + (speed / k.steer.calm) ** 2)), -most, most), off = yaw - ask\n      if (Math.abs(off) > 0.09) {\n        const press = Math.min((Math.abs(off) - 0.09) * 9000, 2600)\n        if (off * (Math.abs(ask) > 0.02 ? sign(ask) : sign(yaw)) > 0) esc[yaw > 0 ? 1 : 0] = press\n        else esc[ask > 0 ? 2 : 3] = press * 0.6\n      }\n    }\n    const roll = [(wheels[1].reach - wheels[0].reach) * k.axles.front.bar, (wheels[3].reach - wheels[2].reach) * k.axles.rear.bar]\n\n    for (let i = 0; i < 4; i++) {\n      const w = wheels[i], axle = w.front ? k.axles.front : k.axles.rear, arm = turn(b, w.mount), g = ground[i], tire = w.tire, radius = w.flat ? r * 0.75 : r, m = k.tire.mass\n      let angle = w.bent\n      if (w.front && s.steer !== 0) { const t = Math.tan(s.steer); angle += Math.atan((L * t) / (L + (k.steer.ackermann * w.left * -t * axle.track) / 2)) }\n      w.angle = angle\n      let away = Infinity, up = 1\n      const moving = g?.velocity ?? V()\n      if (g) { up = dot(b.y, g.normal); if (up > 0.2) away = dot(sub(add(b.p, arm), g.point), g.normal) / up - radius }\n      if (g && g.surface.rough > 0) { w.bump = g.surface.rough * (Math.sin(s.travelled * 9.7 + (i + 1) * 2.1) + 0.6 * Math.sin(s.travelled * 23.3 + (i + 1) * 4.3)) * 0.5; away -= w.bump }\n      const squeeze = w.reach - away\n      let fz = 0\n      if (g && squeeze > 0) fz = Math.max(0, k.tire.stiffness * squeeze + 350 * (w.speed - dot(sub(add(b.v, cross(b.w, arm)), moving), g.normal) / up))\n      const damp = (w.speed < 0 ? axle.bump : axle.rebound) / (1 + Math.abs(w.speed) * 0.35), short = axle.shortest + 0.02 - w.reach\n      let fs = Math.max(0, axle.spring * (axle.free - w.reach)) + (w.front ? roll[0] : roll[1]) * -w.left\n      if (short > 0) fs += (short * 90e3 + short * short * 1.5e6) * (w.speed > 0 ? 0.3 : 1)\n      w.speed += ((fs + m * G - fz * up) / m) * dt\n      w.speed /= 1 + (damp * dt) / m\n      fs -= damp * w.speed\n      w.reach += w.speed * dt\n      if (w.reach > axle.longest) { w.reach = axle.longest; w.speed = Math.min(0, w.speed); if (fz === 0) fs = 0 }\n      else if (w.reach < axle.shortest - 0.03) { w.reach = axle.shortest - 0.03; w.speed = Math.max(0, w.speed) }\n      const push = mul(b.y, fs + (fz > 0 ? m * G : 0))\n      force = add(force, push); torque = add(torque, cross(arm, push))\n      w.load = fz; w.grounded = fz > 0\n      let vx = 0\n      const rolling = r - clamp(squeeze, 0, 0.05) / 3\n      if (g && fz > 0) {\n        let ahead = add(mul(b.z, -Math.cos(angle)), mul(b.x, Math.sin(angle)))\n        ahead = unit(sub(ahead, mul(g.normal, dot(ahead, g.normal))))\n        const right = cross(ahead, g.normal), v = sub(add(b.v, cross(b.w, sub(arm, mul(b.y, w.reach + radius)))), moving)\n        vx = dot(v, ahead)\n        const mu = k.tire.grip * g.surface.grip * wetness(g.surface, s.water, Math.abs(vx), k.tire.pressure) * (w.flat ? 0.45 : 1)\n        stepTire(tire, k.tire, g.surface, mu, vx, dot(v, right), w.spin * rolling, fz, -w.left * axle.camber, dt)\n        const f = add(mul(ahead, tire.fx), mul(right, tire.fy))\n        force = add(force, f); torque = add(torque, cross(sub(arm, mul(b.y, w.reach + radius - axle.link)), f))\n        if (tire.slip > 1.6 && Math.abs(vx) + Math.abs(w.spin * r) > 2) s.skid = Math.max(s.skid, Math.min(1, (tire.slip - 1.6) / 2))\n      } else stepTire(tire, k.tire, surface(), 0, 0, 0, 0, 0, 0, dt)\n      w.spin -= ((tire.fx * rolling) / iw) * dt\n      w.along = vx\n      let want = stop * axle.brake * (1 - 0.5 * clamp((w.heat - 450) / 400, 0, 1))\n      w.abs = false\n      if (k.aids.abs && Math.abs(vx) > 1.5 && fz > 0) {\n        const way = sign(vx), goal = (vx * (1 - 0.95 * Math.max(tire.peakX, 0.05))) / r, most = Math.max(0, -tire.fx * way * r + (iw * (w.spin - goal) * way) / 0.012)\n        w.abs = want > most; want = Math.min(want, most)\n      }\n      want += esc[i] + (w.front ? 0 : hold * k.brakes.hand) + w.jam\n      const slow = ((want + (g && fz > 0 ? g.surface.rolling * (w.flat ? 6 : 1) * fz * r : 0.4)) / iw) * dt\n      w.heat += ((want * Math.abs(w.spin)) / 4200 - (w.heat - 25) * (0.004 + Math.abs(speed) * 0.0006)) * dt\n      w.spin = Math.abs(w.spin) <= slow ? 0 : w.spin - sign(w.spin) * slow\n    }\n\n    let we = rpm / RPM + (te / e.inertia) * dt\n    if (gear !== 0) {\n      let wg = 0, inv = 0\n      for (const w of wheels) { wg += w.drive * w.spin * gear; inv += (w.drive * w.drive * gear * gear) / iw }\n      let grab = e.peak * 1.6\n      if (s.shifting > 0) grab = 0\n      else if (!locked) grab = gas === 0 && !manual ? 0 : clamp((we * RPM - (e.idle * 1.05 + (e.launch - e.idle) * s.throttle)) * 1.1, gas > 0 ? 12 : 0, e.peak * 1.6)\n      if (!locked) grab = Math.min(grab, Math.max(12, cap))\n      if (wheels.some(w => w.abs && w.drive > 0)) grab = 0\n      if (input.clutch) grab *= 1 - clamp(input.clutch, 0, 1)\n      const pass = clamp((we - wg) / (1 / e.inertia + inv) / dt, -grab, grab), out = pass * gear * (pass > 0 ? box.efficiency : 1)\n      we -= (pass / e.inertia) * dt\n      for (const w of wheels) w.spin += ((out * w.drive) / iw) * dt\n      for (const [i, j, still, part] of k.locks) {\n        const a = wheels[i], c = wheels[j], most = still + part * Math.abs(out), t = clamp(((a.spin - c.spin) * iw) / 2 / dt, -most, most)\n        a.spin -= (t / iw) * dt; c.spin += (t / iw) * dt\n      }\n    }\n    s.rpm = clamp(we * RPM, 0, e.redline * 1.15)\n\n    const flow = len(b.v)\n    if (flow > 1) {\n      const lift = -0.6125 * speed * speed, f = mul(b.y, lift * k.aero.front), h = mul(b.y, lift * k.aero.rear)\n      force = add(add(sub(force, mul(b.v, 0.6125 * k.aero.drag * flow)), f), h)\n      torque = add(torque, add(cross(mul(b.z, k.axles.front.z), f), cross(mul(b.z, k.axles.rear.z), h)))\n    }\n    if (touching) { const [f, t] = stepCrush(s.crush, hits, b, dt); force = add(force, f); torque = add(torque, t) }\n\n    if (s.outside) { force = add(force, s.outside.force); torque = add(torque, s.outside.torque) }\n    total = add(total, force); twist = add(twist, torque)\n    const a = mul(force, 1 / k.mass)\n    b.v = add(b.v, mul(add(a, s.gravity), dt)); b.p = add(b.p, mul(b.v, dt))\n    let wb = V(dot(b.w, b.x), dot(b.w, b.y), dot(b.w, b.z))\n    const t = sub(V(dot(torque, b.x), dot(torque, b.y), dot(torque, b.z)), cross(wb, V(wb.x * I.x, wb.y * I.y, wb.z * I.z)))\n    wb = add(wb, V((t.x / I.x) * dt, (t.y / I.y) * dt, (t.z / I.z) * dt))\n    b.w = turn(b, wb)\n    b.x = unit(add(b.x, mul(cross(b.w, b.x), dt)))\n    const y = add(b.y, mul(cross(b.w, b.y), dt))\n    b.y = unit(sub(y, mul(b.x, dot(y, b.x))))\n    b.z = cross(b.x, b.y)\n    s.travelled += Math.abs(speed) * dt\n    s.accel = V(dot(a, b.x), dot(a, b.y) - G, dot(a, b.z))\n    const people = Object.values(s.occupants)\n    if (touching || len(s.accel) > 25) { const flat = V(s.accel.x, 0, s.accel.z); for (const o of people) stepOccupant(o, flat, dt, touching ? depth(s.crush, o.door > 0 ? 'right' : 'left')[1] : 0) }\n    else for (const o of people) if (o.awake > 0) stepOccupant(o, V(), dt)\n  }\n  for (const w of wheels) w.turn = (((w.turn + w.spin * time) % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI)\n  s.outside = null\n  wear(s, time)\n  return { force: mul(total, 1 / n), torque: mul(twist, 1 / n), body: b }\n}\n\n/** What a crash leaves behind: a leaking radiator, crooked wheels, flat tyres. */\nexport function wear(s, dt) {\n  const c = s.crush\n  if (c.worst > 0.02) {\n    const mean = depth(c, 'front')[0], front = c.zones[0].columns\n    if (mean > 0.18) s.coolant = Math.max(0, s.coolant - (dt * mean) / 25)\n    if (mean > 0.62) s.alive = false\n    for (let i = 0; i < 2; i++) {\n      const deep = front[i ? 8 : 0].bent, w = s.wheels[i]\n      w.bent = Math.max(Math.abs(w.bent), clamp((deep - 0.25) * 0.35, 0, 0.2)) * -w.left\n      if (deep > 0.5) { w.jam = 1500 * Math.min(1, (deep - 0.5) * 8); w.flat = true }\n    }\n  }\n  s.temp += (90 + (1 - s.coolant) * 160 - s.temp) * dt * (0.01 + (0.03 * s.rpm) / 6000)\n  if (s.temp > 135) s.alive = false\n}\n", "carmodel.js": "// Builds the bodywork of a car from its data sheet: one smooth skin, cut into paint, glass, lamps\n// and trim. Everything is geometry, so every part can be dented. Positions are in metres relative\n// to the centre of mass, the same as in the physics.\nimport { Kit, sheet, ribbon, lathe, block, blob, line, mix, smooth, box, poly, norm, cross3, sub3 } from './shape.js'\n\n// Side views, in shares of length and height. x runs from nose to tail.\nconst STYLES = {\n  hatch: { hood: [[0, 0.5], [0.03, 0.535], [0.1, 0.6], [0.2, 0.655], [0.275, 0.685]], belt: [[0, 0.5], [0.05, 0.545], [0.15, 0.605], [0.26, 0.64], [0.6, 0.66], [0.95, 0.695], [1, 0.69]], base: [0.262, 0.985], roof: [0.465, 0.905], crown: [[0.465, 0.965], [0.56, 0.995], [0.66, 1], [0.8, 0.985], [0.905, 0.945]], pillar: 0.585, rear: 0.83, tail: 0.69 },\n  sedan: { hood: [[0, 0.48], [0.03, 0.52], [0.1, 0.59], [0.2, 0.65], [0.285, 0.685]], belt: [[0, 0.48], [0.05, 0.53], [0.15, 0.6], [0.27, 0.64], [0.6, 0.665], [0.9, 0.7], [1, 0.695]], base: [0.272, 0.875], roof: [0.46, 0.7], crown: [[0.46, 0.965], [0.53, 0.995], [0.6, 1], [0.7, 0.965]], pillar: 0.565, rear: 0.735, tail: 0.725 },\n  van: { hood: [[0, 0.42], [0.02, 0.45], [0.06, 0.5], [0.12, 0.545], [0.17, 0.57]], belt: [[0, 0.42], [0.04, 0.46], [0.1, 0.52], [0.17, 0.555], [0.6, 0.56], [1, 0.56]], base: [0.155, 0.992], roof: [0.345, 0.965], crown: [[0.345, 0.965], [0.45, 0.99], [0.6, 1], [0.965, 0.985]], pillar: 0.4, rear: 0.4, tail: 0.56 }\n}\nconst N3 = (S, u, v, eu, ev) => norm(cross3(sub3(S(u + eu, v), S(u - eu, v)), sub3(S(u, v + ev), S(u, v - ev))))\n\n/**\n * spec: from deriveSpec. detail 1 is for close-ups, 0.5 for Roblox and traffic.\n * Returns { meshes, wheels }: body meshes, and one wheel to be placed four times.\n */\nexport function carModel(spec, { detail = 1 } = {}) {\n  const k = spec.card, L = k.length, H = k.height, W = k.width, style = STYLES[k.body ?? 'hatch'] ?? STYLES.hatch, van = k.body === 'van'\n  const nose = spec.crush.nose, zOf = s => s * L - nose, yOf = h => h - spec.comHeight\n  const hood = line(style.hood.map(([x, y]) => [x, y * H])), belt = line(style.belt.map(([x, y]) => [x, y * H]))\n  const r = spec.tire.radius, wheelS = [(spec.axles.front.z + nose) / L, (spec.axles.rear.z + nose) / L], floor = 0.17, a = W / 2\n  const kit = new Kit()\n\n  // Outline seen from above: a circle of angles, walked evenly. 0 is the middle of the nose, half a turn the tail.\n  const outline = (t, hx, s0, s1, nf, nr) => {\n    const c = Math.cos(t), s = Math.sin(t), n = c > 0 ? nf : nr, q = (Math.abs(c) ** n + Math.abs(s) ** n) ** (-1 / n)\n    // The nose is bowed a little more than the tail.\n    return [s * q * hx, mix(s0, s1, 0.5 - 0.5 * c * q + (c > 0 ? 0.034 : -0.014) * (s * q) ** 2 * c * c)]\n  }\n  const evenly = (hx, s0, s1, nf, nr, n) => {\n    const m = 4000, at = [0]\n    let last = outline(0, hx, s0, s1, nf, nr)\n    for (let i = 1; i <= m; i++) { const p = outline((i / m) * 2 * Math.PI, hx, s0, s1, nf, nr); at.push(at[i - 1] + Math.hypot(p[0] - last[0], (p[1] - last[1]) * L)); last = p }\n    const out = []\n    for (let i = 0, j = 0; i <= n; i++) { const d = (at[m] * i) / n; while (j < m && at[j] < d) j++; out.push((j / m) * 2 * Math.PI) }\n    out[n] = 2 * Math.PI\n    return out\n  }\n  // How far the skin lies inside the outline, from sill (0) to top (1).\n  const flank = line([[0, 0.075], [0.06, 0.03], [0.16, 0.016], [0.3, 0.012], [0.5, 0.004], [0.63, 0], [0.7, 0.002], [0.74, 0.012], [0.86, 0.022], [0.95, 0.048], [1, 0.092]])\n  const face = line([[0, 0.12], [0.1, 0.055], [0.25, 0.018], [0.42, 0.004], [0.55, 0], [0.66, 0.012], [0.8, 0.034], [0.92, 0.07], [1, 0.135]])\n  const stern = line([[0, 0.1], [0.1, 0.04], [0.3, 0.004], [0.42, 0], [0.47, 0.018], [0.7, 0.024], [0.9, 0.04], [1, 0.075]])\n  const nf = 5.2, nr = van ? 7 : 5\n  const top = s => (s > 0.95 ? mix(belt(s), belt(0.95), 0.5) : belt(s))\n  const shell = (t, v) => {\n    const [x, s] = outline(t, a, 0, 1, nf, nr), e = 1e-3, [x1, s1] = outline(t + e, a, 0, 1, nf, nr), [x0, s0] = outline(t - e, a, 0, 1, nf, nr)\n    let nx = (s1 - s0) * L, nz = -(x1 - x0)\n    const l = Math.hypot(nx, nz) || 1\n    nx /= l; nz /= l\n    const front = smooth(0.35, 0.9, -nz), back = smooth(0.35, 0.9, nz)\n    // Wings swell around the wheels.\n    const swell = 0.042 * wheelS.reduce((q, w) => q + Math.exp(-(((s - w) * L) ** 2) / 0.12), 0) * Math.sin(Math.min(1, v * 1.25) * Math.PI) * Math.abs(nx)\n    const inset = flank(v) * (1 - front - back) + face(v) * front + stern(v) * back + 0.016 - swell\n    return [x - nx * inset, yOf(mix(floor, top(s), v)), zOf(s) - nz * inset]\n  }\n  const D = Math.max(0.3, detail), nT = Math.round(330 * D), nV = Math.round(40 * D) + 8, ts = evenly(a, 0, 1, nf, nr, nT), vs = Array.from({ length: nV + 1 }, (_, i) => i / nV)\n  const share = p => (p[2] + nose) / L, arch = r + 0.055\n  const archCut = p => (Math.abs(p[0]) < a * 0.7 ? 9 : Math.min(...wheelS.map(w => Math.hypot(p[2] - zOf(w), (p[1] - yOf(r + 0.005)) * 0.98) - arch)))\n  const h = p => p[1] + spec.comHeight, isFront = p => p[2] < zOf(0.2), isRear = p => p[2] > zOf(0.86)\n  // Lamps and grille are drawn in the front view: x, height.\n  const lampY = belt(0.03) - 0.085, lampF = p => (isFront(p) ? poly(Math.abs(p[0]) + Math.max(0, share(p) - 0.03) * 1.6, h(p), [[0.4, lampY - 0.03], [0.44, lampY + 0.035], [0.98, lampY + 0.075], [1.02, lampY + 0.0], [0.72, lampY - 0.05]], 0.012) : 9)\n  const tailY = van ? 0.95 : belt(0.97) - 0.13\n  const lampR = p => (isRear(p) ? (van ? box(Math.abs(p[0]) + (1 - share(p)) * 1.2, h(p), a - 0.02, tailY, 0.1, 0.19, 0.03) : poly(Math.abs(p[0]) + Math.max(0, 0.985 - share(p)) * 1.8, h(p), [[0.36, tailY - 0.02], [0.4, tailY + 0.055], [0.98, tailY + 0.075], [0.98, tailY - 0.05], [0.62, tailY - 0.06]], 0.012)) : 9)\n  const grille = p => (isFront(p) && Math.abs(p[0]) < 0.8 ? box(p[0], h(p), 0, lampY + 0.0, 0.37, 0.026, 0.02) : 9)\n  const intake = p => (isFront(p) && Math.abs(p[0]) < 0.9 ? poly(Math.abs(p[0]), h(p), [[-0.1, 0.27], [-0.1, 0.43], [0.45, 0.43], [0.66, 0.4], [0.7, 0.3], [0.62, 0.27]], 0.012) : 9)\n  const skirt = p => h(p) - (isRear(p) ? 0.36 : 0.215) - 0.02 * smooth(0.3, 0.6, Math.abs(p[0]))\n  sheet(kit, 'body', shell, ts, vs, {\n    cuts: [archCut, lampF, lampR, grille, intake, skirt], round: true, flip: true,\n    pick: p => (archCut(p) < 0 ? null : lampF(p) < 0 || lampR(p) < 0 || grille(p) < 0 || intake(p) < 0 ? null : skirt(p) < 0 ? 'trim' : 'paint')\n  })\n  // Lamps sit in their holes: a dark bowl behind, light strips, a clear cover flush with the skin.\n  const inner = (name, material, cut, depth, only = () => true) => sheet(kit, name, shell, ts, vs, { cuts: [cut], round: true, flip: true, lift: depth, pick: p => (cut(p) < 0.0005 && only(p) ? material : null) })\n  inner('lampFront', 'bowl', lampF, -0.03); inner('lampFront', 'cover', lampF, 0.001)\n  inner('lampRear', 'red', lampR, 0.001)\n  inner('grille', 'black', grille, -0.012); inner('grille', 'mesh', intake, -0.028)\n  const along = (f, n = 40) => Array.from({ length: n + 1 }, (_, i) => f(i / n))\n  const strip = (name, material, S, pts, width, lift) => { const e = 1e-3, path = pts.map(([u, v]) => S(u, v)); ribbon(kit, name, material, path, pts.map(([u, v]) => N3(S, u, v, e, e).map(x => -x)), width, lift) }\n  // Finds the place on the skin for a point of the front, rear or side view.\n  const T = Math.PI, seek = (goal, t0, t1) => { let lo = t0, hi = t1; for (let i = 0; i < 40; i++) { const m = (lo + hi) / 2; goal(m) ? (lo = m) : (hi = m) } return (lo + hi) / 2 }\n  const vAt = (t, y) => { const s = outline(t, a, 0, 1, nf, nr)[1]; return Math.min(1, Math.max(0, (y - floor) / (top(s) - floor))) }\n  const atX = (x, y, rear) => { const q = seek(t => Math.abs(shell(t, vAt(t, y))[0]) < Math.abs(x), 0, T * 0.35), t = rear ? T - q : q; return [x < 0 ? 2 * T - t : t, vAt(t, y)] }\n  const atS = (s, y, side) => { const t = seek(q => share(shell(q, vAt(q, y))) < s, 0.02, T - 0.02); return [side < 0 ? 2 * T - t : t, vAt(t, y)] }\n  for (const q of [-1, 1]) {\n    // Daytime light: a thin hook. Main beams: two bright tiles.\n    strip('lampFront', 'light', shell, along(i => atX(q * mix(0.45, 0.79, i), lampY + mix(0.012, 0.042, i), false), 24), 0.014, -0.012)\n    for (const x of [0.56, 0.66]) strip('lampFront', 'beam', shell, along(i => atX(q * mix(x - 0.032, x + 0.032, i), lampY - 0.006, false), 4), 0.034, -0.018)\n    if (!van) strip('lampRear', 'glow', shell, along(i => atX(q * mix(0.42, 0.78, i), tailY + mix(0.026, 0.036, i), true), 24), 0.013, 0.004)\n    else strip('lampRear', 'glow', shell, along(i => atX(q * (a - 0.09), tailY - 0.13 + i * 0.26, true), 12), 0.03, 0.004)\n    // Doors, sills, handles.\n    const d0 = wheelS[0] + (arch + 0.1) / L, d1 = style.pillar, d2 = van ? 0 : Math.min(wheelS[1] + 0.012, style.rear), y0 = 0.3\n    const gap = (s, lo, hi, bow = 0) => strip('body', 'gap', shell, along(i => atS(s + bow * Math.sin(i * T), mix(lo, hi, i), q), 26), 0.006, 0.0012)\n    gap(d0, y0, belt(d0) - 0.005, -0.004); gap(d1, y0, belt(d1) - 0.005)\n    if (d2) { strip('body', 'gap', shell, along(i => { const y = mix(belt(d2) - 0.005, y0, i), bend = Math.max(0, y < r * 2 + 0.05 ? Math.sqrt(Math.max(0, (arch + 0.03) ** 2 - (y - r) ** 2)) / L : 0); return atS(Math.min(d2, wheelS[1] - bend), y, q) }, 60), 0.006, 0.0012); strip('body', 'gap', shell, along(i => atS(mix(d1, wheelS[1] - (arch + 0.03) / L, i), y0, q), 24), 0.006, 0.0012) }\n    strip('body', 'gap', shell, along(i => atS(mix(d0, d1, i), y0, q), 24), 0.006, 0.0012)\n    for (const s of d2 ? [d1 - 0.055, d2 - 0.058] : [d1 - 0.055]) { const [t, v] = atS(s, belt(s) - 0.125, q), p = shell(t, v), n = N3(shell, t, v, 1e-3, 1e-3).map(x => -x); block(kit, 'body', 'paint', p.map((x, i) => x + n[i] * 0.022), [0.018, 0.026, 0.2], 0.008); block(kit, 'body', 'black', p.map((x, i) => x + n[i] * 0.004), [0.012, 0.05, 0.13], 0.005) }\n    strip('body', 'trim', shell, along(i => atS(mix(wheelS[0] + (arch + 0.03) / L, wheelS[1] - (arch + 0.03) / L, i), 0.225, q), 30), 0.05, 0.004)\n    // The edge of the arch and the dark tub behind it.\n    for (const w of wheelS) {\n      const ring = kit.get('body', 'trim'), tub = kit.get('under', 'under'), path = along(i => { const g = mix(-0.32, T + 0.32, i); return [Math.cos(g), Math.sin(g)] }, 48), ids = []\n      for (const [c, s] of path) {\n        const y = yOf(r + 0.005) + s * arch * 1.0, z = zOf(w) + c * arch, y1 = Math.max(y, yOf(floor + 0.03)), x = (() => { const [t, v] = atS((z + nose) / L, y1 + spec.comHeight, q); return Math.abs(shell(t, v)[0]) })()\n        ids.push([ring.vertex([q * x, y1, z], [0, -s, -c]), ring.vertex([q * (x - 0.035), y1, z], [0, -s, -c]), tub.vertex([q * (x - 0.02), y1, z], [0, -s, -c]), tub.vertex([q * (a - 0.36), y1, z], [0, -s, -c]), tub.vertex([q * (a - 0.36), yOf(r), zOf(w)], [q, 0, 0])])\n      }\n      for (let i = 0; i < ids.length - 1; i++) { const A = ids[i], B = ids[i + 1], put = (m, x, y, z) => m.index.push(...(q > 0 ? [x, z, y] : [x, y, z])); put(ring, A[0], A[1], B[1]); put(ring, A[0], B[1], B[0]); put(tub, A[2], A[3], B[3]); put(tub, A[2], B[3], B[2]); put(tub, A[3], A[4], B[3]) }\n    }\n  }\n  // Bonnet, scuttle and the ledge at the tail: lines from one side to the other.\n  const deck = (u, v) => {\n    const [x, s] = outline(u, a, 0, 1, nf, nr), p = shell(u, 1), q = 1 - v, mid = s < 0.5 ? hood(s) : belt(0.97) + 0.012\n    const y = mix(yOf(mid) + 0.004, p[1], q ** 2.4)\n    // Two soft folds run along the bonnet.\n    const fold = s < 0.35 ? 0.007 * Math.exp(-(((Math.abs(p[0] * q) - 0.52 * a * (0.8 + s)) / 0.035) ** 2)) * smooth(0, 0.35, v) * smooth(0.02, 0.1, s) : 0\n    return [p[0] * q, y + fold, p[2] + (s < 0.1 ? -0.012 * (1 - q * q) : 0)]\n  }\n  const half = (from, to) => ts.filter(t => t >= from - 1e-9 && t <= to + 1e-9), rows = Array.from({ length: Math.round(16 * D) + 5 }, (_, i, l = Math.round(16 * D) + 4) => (i / l) ** 1.25)\n  const s0 = style.base[0], s1 = style.base[1], cut0 = seek(t => outline(t, a, 0, 1, nf, nr)[1] < s0 + 0.05, 0, T), cut1 = seek(t => outline(t, a, 0, 1, nf, nr)[1] < s1 - 0.05, 0, T)\n  const shut = p => (Math.abs(p[2] - zOf(s0 - 0.012)) < 0.2 ? p[2] - zOf(s0 - 0.012 - 0.018 * (p[0] / a) ** 2) : 9)\n  for (const [from, to, flip] of [[0.0005, cut0, true], [2 * T - cut0, 2 * T - 0.0005, true], [cut1, T, true], [T, 2 * T - cut1, true]]) sheet(kit, 'body', deck, [from, ...half(from, to), to].filter((t, i, l) => !i || t > l[i - 1] + 1e-6), rows, { cuts: [shut], flip, pick: p => (p[2] < 0 && shut(p) > 0 && shut(p) < 5 ? 'black' : 'paint') })\n  for (const q of [-1, 1]) {\n    const w = t => (q > 0 ? t : 2 * T - t), g = along(i => { const s = mix(0.035, s0 - 0.014, i), t = seek(x => outline(x, a, 0, 1, nf, nr)[1] < s, 0, T); return [w(t), 0.1] }, 40)\n    strip('body', 'gap', deck, g, 0.006, 0.0012)\n  }\n  // Glasshouse: base ring on the body, a smaller ring under the roof.\n  const roofY = line(style.crown.map(([x, y]) => [x, y * H])), hb = a - 0.112, hr = van ? a - 0.13 : a - 0.235, [c0, c1] = style.roof, gf = 4.4, gr = van ? 7 : 5.2\n  const cabin = (t, v) => {\n    const [bx, bs] = outline(t, hb, s0, s1, gf, gr), [rx, rs] = outline(t, hr, c0, c1, gf, gr)\n    const side = Math.abs(Math.sin(t)) ** 0.7, bow = Math.sin(v * T) * (0.02 + 0.012 * side), lean = v + 0.0 * v\n    const edge = 1 - Math.sqrt(Math.max(0, 1 - Math.max(0, (v - 0.86) / 0.14) ** 2)), k2 = Math.min(1, lean + edge * 0.0)\n    const yb = bs < 0.5 ? mix(hood(Math.min(bs, 0.3)), belt(bs), Math.min(1, Math.abs(bx) / hb) ** 3) - 0.012 : belt(Math.min(bs, 0.97)) - 0.01, yr = roofY(rs) - 0.045\n    const x = mix(bx, rx, k2), s = mix(bs, rs, k2), out = Math.abs(bx) / hb\n    return [x + Math.sign(bx) * bow * out ** 3 - Math.sign(bx) * edge * 0.045 * out ** 3, yOf(mix(yb, yr, v) + 0.0 * edge), zOf(s) + (bs < 0.4 ? -bow : bs > 0.7 ? bow : 0) * (1 - out ** 6) * 1.4 + (bs < 0.4 ? 1 : bs > 0.7 ? -1 : 0) * edge * 0.05 * (1 - out ** 6)]\n  }\n  const nG = Math.round(260 * D), tg = evenly(hb, s0, s1, gf, gr, nG), vg = Array.from({ length: Math.round(22 * D) + 7 }, (_, i, l = Math.round(22 * D) + 6) => i / l)\n  // Glass is drawn flat: windscreen across x, side windows along the car.\n  const heightAt = p => p, up = (u, v) => v * (H * (1 - 0.66)), side = p => share(p)\n  const lead = u => outline(u, hb, s0, s1, gf, gr), G = up(0, 1)\n  const wide = (u, v) => cabin(u, v)[0] / mix(hb, hr, v)\n  const front = (p, u, v) => (Math.cos(u) > 0 ? box(wide(u, v) * hb, up(u, v), 0, G * 0.48, hb * 0.925, G * 0.45, 0.05) : 9)\n  const rearGlass = (p, u, v) => (Math.cos(u) < 0 && !van ? box(wide(u, v) * hb, up(u, v), 0, G * 0.5, hb * 0.77, G * 0.38, 0.06) : 9)\n  const lo = 0.06 * G, hi = 0.87 * G, mm = L\n  const sideGlass = (() => {\n    const A = x => (s0 + (c0 - s0) * x) * mm, bp = style.pillar * mm, rp = style.rear * mm, slope = van ? 0 : (style.roof[1] - style.base[1]) * mm\n    const f = [[A(0.06) + 0.33, lo], [A(0.86) + 0.2, hi], [bp - 0.035, hi], [bp - 0.045, lo]], b = van ? null : [[bp + 0.045, lo], [bp + 0.035, hi], [rp - 0.12, hi], [rp + 0.02, lo + 0.03], [rp + 0.015, lo]]\n    const q = van || k.body === 'sedan' ? null : [[rp + 0.07, lo + 0.06], [rp - 0.055, hi], [rp + 0.06, hi - 0.01], [rp + 0.24, lo + 0.08]]\n    return (p, u, v) => { if (Math.abs(p[0]) < a * 0.5 || Math.abs(Math.sin(u)) < 0.55) return 9; const x = share(p) * mm, y = up(u, v); return Math.min(poly(x, y, f, 0.015), b ? poly(x, y, b, 0.015) : 9, q ? poly(x, y, q, 0.012) : 9) }\n  })()\n  const band = (p, u, v) => { if (Math.abs(p[0]) < a * 0.5 || Math.abs(Math.sin(u)) < 0.55) return 9; const x = share(p) * mm, y = up(u, v), A = (s0 + (c0 - s0) * (y / G)) * mm; return Math.max(A + 0.12 - x, x - (style.rear * mm + (van ? 0.02 : k.body === 'sedan' ? 0.05 : 0.2) - (y / G) * 0.1), y - hi - 0.02, lo - 0.02 - y) }\n  const glass = (p, u, v) => Math.min(front(p, u, v), rearGlass(p, u, v), sideGlass(p, u, v))\n  const seal = (p, u, v) => Math.min(front(p, u, v) - 0.018, rearGlass(p, u, v) - 0.018, band(p, u, v))\n  sheet(kit, 'cabin', cabin, tg, vg, { cuts: [front, rearGlass, sideGlass, seal], round: true, flip: true, pick: (p, u, v) => (glass(p, u, v) < 0 ? 'glass' : seal(p, u, v) < 0 ? 'black' : 'paint') })\n  const lid = (u, v) => {\n    const p = cabin(u, 1), q = 1 - v, [, s] = outline(u, hr, c0, c1, gf, gr)\n    return [p[0] * q, p[1] + 0.045 * (1 - Math.abs(q) ** 3) * smooth(c0, c0 + 0.09, s) * smooth(c1, c1 - 0.09, s), p[2]]\n  }\n  for (const [from, to] of [[0.0005, T], [T, 2 * T - 0.0005]]) sheet(kit, 'roof', lid, tg.filter(t => t >= from && t <= to).concat(to).filter((t, i, l) => !i || t > l[i - 1] + 1e-6), rows, { flip: true, pick: () => 'paint' })\n  // Everything that is bolted on.\n  for (const q of [-1, 1]) {\n    const m = [q * (a + 0.075), yOf(belt(s0 + 0.06) + 0.07), zOf(s0 + 0.075)], cs = Math.cos(0.12), sn = Math.sin(0.12) * q, ax = [[cs, 0, sn], [0, 1, 0], [-sn, 0, cs]]\n    blob(kit, 'mirror', 'paint', m, [0.215, 0.135, 0.105], 3.4, D > 0.6 ? 14 : 8, ax); block(kit, 'mirror', 'chrome', [m[0], m[1], m[2] + 0.05], [0.165, 0.092, 0.008], 0.004, ax); block(kit, 'mirror', 'black', [q * (a - 0.055), m[1] - 0.05, m[2] - 0.005], [0.17, 0.03, 0.05], 0.012)\n    block(kit, 'under', 'chrome', [q * 0.52, yOf(0.235), zOf(1) - 0.135], [0.095, 0.045, 0.1], 0.018)\n  }\n  const plate = (z, y, dir) => { block(kit, 'plate', 'plate', [0, yOf(y), z], [0.52, 0.112, 0.008], 0.003); block(kit, 'plate', 'eu', [dir * 0.243, yOf(y), z + dir * 0.0006], [0.032, 0.106, 0.0085], 0.002) }\n  plate(shell(0.0005, vAt(0.0005, 0.475))[2] - 0.006, 0.475, -1); plate(shell(T, vAt(T, van ? 0.62 : 0.56))[2] + 0.008, van ? 0.62 : 0.56, 1)\n  block(kit, 'under', 'under', [0, yOf(floor + 0.07), zOf(0.5)], [W - 0.42, 0.12, L - 0.5], 0.04)\n  for (const w of wheelS) block(kit, 'under', 'under', [0, yOf(r), zOf(w)], [k.track - 0.2, 0.09, 0.09], 0.03)\n  // Inside: seats, dashboard, wheel. Seen through the glass, not up close.\n  const seat = (x, s, w = 0.48) => { const y = yOf(0.42), z = zOf(s), t = [[1, 0, 0], [0, 0.965, 0.26], [0, -0.26, 0.965]]; const n = D > 0.6 ? 10 : 6\n    blob(kit, 'inside', 'cloth', [x, y + 0.06, z], [w, 0.19, 0.54], 5, n); blob(kit, 'inside', 'cloth', [x, y + 0.4, z + 0.31], [w, 0.66, 0.17], 4, n, t); blob(kit, 'inside', 'cloth', [x, y + 0.79, z + 0.41], [0.26, 0.18, 0.11], 3.5, n, t) }\n  const row = style.pillar - 0.035\n  seat(-0.37, row); seat(0.37, row); if (!van) for (const x of [-0.37, 0.37]) seat(x, Math.min(row + 0.2, style.rear - (k.body === 'sedan' ? 0.115 : 0.03)), 0.6)\n  block(kit, 'inside', 'black', [0, yOf(0.86), zOf(s0 + 0.09)], [W - 0.34, 0.2, 0.42], 0.06); block(kit, 'inside', 'black', [0, yOf(0.5), zOf((s0 + row) / 2)], [0.22, 0.26, 0.9], 0.05); block(kit, 'inside', 'under', [0, yOf(0.3), zOf((s0 + style.rear) / 2)], [W - 0.3, 0.05, (style.rear - s0) * L], 0.02)\n  const rim = kit.get('steering', 'black'), wheelAt = [-0.37, yOf(0.94), zOf(s0) + 0.62], tilt = 0.42\n  for (let i = 0; i <= 28; i++) for (let j = 0; j <= 8; j++) { const g = (i / 28) * 2 * T, f = (j / 8) * 2 * T, R = 0.18 + 0.016 * Math.cos(f), x = R * Math.cos(g), y = R * Math.sin(g), z = 0.016 * Math.sin(f), n = [Math.cos(f) * Math.cos(g), Math.cos(f) * Math.sin(g), Math.sin(f)], rot = ([p, q, w]) => [p, q * Math.cos(tilt) + w * Math.sin(tilt), -q * Math.sin(tilt) + w * Math.cos(tilt)]; rim.vertex(rot([x, y, z]).map((c, m) => c + wheelAt[m]), rot(n)); if (i && j) { const b = i * 9 + j; rim.index.push(b - 10, b - 1, b, b - 10, b, b - 9) } }\n\n  return { meshes: kit.list(), wheel: wheelModel(spec, detail), size: [W, H, L] }\n}\n\n/** One wheel, its axle along x and its outer face to +x. */\nexport function wheelModel(spec, detail = 1) {\n  const kit = new Kit(), R = spec.tire.radius, w = spec.tire.width, rim = R - (spec.card.tyre.match(/\\/(\\d+)/)[1] / 100) * w, h = w / 2, steps = Math.round(64 * Math.max(0.4, detail))\n  lathe(kit, 'tyre', 'rubber', [[rim - 0.004, -h * 0.82], [rim + 0.012, -h * 0.93], [mix(rim, R, 0.45), -h * 1.02], [R - 0.022, -h * 0.94], [R - 0.005, -h * 0.8], [R, -h * 0.62], [R, h * 0.62], [R - 0.005, h * 0.8], [R - 0.022, h * 0.94], [mix(rim, R, 0.45), h * 1.02], [rim + 0.012, h * 0.93], [rim - 0.004, h * 0.82]], steps)\n  // Three grooves around the tread.\n  for (const x of [-0.42, 0, 0.42]) lathe(kit, 'tyre', 'groove', [[R + 0.0006, x * h - 0.006], [R + 0.0006, x * h + 0.006]], steps)\n  lathe(kit, 'rim', 'alloy', [[rim - 0.004, -h * 0.82], [rim - 0.03, -h * 0.6], [rim - 0.034, h * 0.5], [rim - 0.018, h * 0.74], [rim - 0.002, h * 0.84], [rim + 0.006, h * 0.86]], steps)\n  // The barrel is seen from the inside too.\n  lathe(kit, 'rim', 'alloy', [[rim + 0.006, h * 0.86], [rim - 0.008, h * 0.8], [rim - 0.026, h * 0.66], [rim - 0.04, h * 0.4], [rim - 0.038, -h * 0.8]], steps)\n  const spokes = 5\n  for (let i = 0; i < spokes; i++) for (const twin of [-1, 1]) {\n    const g = (i / spokes) * 2 * Math.PI, mesh = kit.get('rim', 'alloy'), n = 8, rows = []\n    for (let j = 0; j <= n; j++) {\n      const t = j / n, q = mix(0.045, rim - 0.022, t), off = twin * mix(0.012, 0.052, t), half = mix(0.015, 0.0115, t), face = h * (0.52 + 0.2 * t - 0.1 * Math.sin(t * Math.PI)), back = face - 0.035\n      const at = (r2, o, x) => { const c = Math.cos(g), s = Math.sin(g); return [x, r2 * c - o * s, r2 * s + o * c] }\n      const c = Math.cos(g), s = Math.sin(g)\n      rows.push([[at(q, off - half, back), [0, s, -c]], [at(q, off - half, face - 0.005), [0.3, s, -c]], [at(q, off - half + 0.005, face), [1, 0, 0]], [at(q, off + half - 0.005, face), [1, 0, 0]], [at(q, off + half, face - 0.005), [0.3, -s, c]], [at(q, off + half, back), [0, -s, c]]].map(([p, m]) => mesh.vertex(p, norm(m))))\n    }\n    for (let j = 0; j < n; j++) for (let q = 0; q < 5; q++) { const [A, B, C, E] = [rows[j][q], rows[j + 1][q], rows[j + 1][q + 1], rows[j][q + 1]]; mesh.index.push(A, B, C, A, C, E) }\n  }\n  lathe(kit, 'rim', 'alloy', [[0.062, h * 0.3], [0.062, h * 0.5], [0.05, h * 0.57], [0.03, h * 0.58]], 24); lathe(kit, 'rim', 'black', [[0.03, h * 0.585], [0.0, h * 0.6]], 20)\n  lathe(kit, 'brake', 'disc', [[0.06, h * 0.05], [0.06, h * 0.16], [rim * 0.74, h * 0.16], [rim * 0.74, h * 0.05]], Math.round(steps * 0.6))\n  return kit.list()\n}\n", "cars.js": "// Data sheets. Write your own the same way, or let `crashsmith fit` tune one to measured numbers.\n// Only `Hatchback` is checked against a road test. The others are typical numbers for their class.\nexport const Hatchback = {\n  // A compact hatchback with 150 hp: a VW Golf 8 1.5 eTSI DSG as measured by Auto \u015Awiat,\n  // https://www.auto-swiat.pl/testy/testy-nowych-samochodow/nowy-volkswagen-golf-15-etsi-dsg-kompakt-cyfrowej-ery-test/lhkt4d1\n  name: 'Hatchback', body: 'hatch', mass: 1436, front: 0.6, wheelbase: 2.62, track: 1.53, length: 4.28, width: 1.79, height: 1.46, drive: 'fwd',\n  grip: 1.279, gripSide: 0.79, scale: 0.986, tyre: '225/45 R17', kw: 110, nm: 250, turbo: true, idle: 800, powerAt: 5500, redline: 6400,\n  gears: [3.5, 2.09, 1.34, 0.93, 0.7178, 0.6, 0.5], final: 4.4, shift: 0.12, cd: 0.244, area: 2.21,\n  real: { to50: 3.2, to100: 8.4, to130: 13.2, top: 224, stop100: 34.7 }\n}\nexport const Sedan = {\n  name: 'Sedan', body: 'sedan', mass: 1620, front: 0.5, wheelbase: 2.85, track: 1.58, length: 4.71, width: 1.83, height: 1.44, drive: 'rwd', lsd: 0.15,\n  grip: 1.24, gripSide: 0.74, tyre: '225/45 R18', kw: 140, nm: 310, turbo: true, idle: 750, powerAt: 5000, redline: 6800,\n  gears: [5.25, 3.36, 2.17, 1.72, 1.32, 1, 0.82, 0.64], final: 2.81, shift: 0.12, cd: 0.26, area: 2.22\n}\nexport const Van = {\n  name: 'Van', body: 'van', mass: 2350, front: 0.55, wheelbase: 3.4, track: 1.73, length: 5.6, width: 2.02, height: 2.45, comHeight: 0.86, drive: 'fwd',\n  grip: 1.08, tyre: '215/75 R16', kw: 103, nm: 340, turbo: true, idle: 800, powerAt: 3600, redline: 4600,\n  gears: [3.9, 2.1, 1.3, 0.92, 0.72, 0.6], final: 4.3, shift: 0.35, cd: 0.33, area: 4.2\n}\nexport const Tiny = {\n  // A rear-engined city car from the seventies. No electronics, thin tyres.\n  name: 'Tiny', body: 'hatch', mass: 675, front: 0.42, wheelbase: 1.84, track: 1.17, length: 3.05, width: 1.38, height: 1.34, comHeight: 0.5, drive: 'rwd',\n  grip: 0.92, tyre: '135/80 R12', kw: 17.7, nm: 42, idle: 850, powerAt: 4500, redline: 5400,\n  gears: [3.25, 2.07, 1.3, 0.87], final: 4.33, shift: 0.45, cd: 0.42, area: 1.55, abs: false, tc: false, esc: false, airbag: false, crushFront: 0.75\n}\nexport const cars = { Hatchback, Sedan, Van, Tiny }\n", "crush.js": "// The JavaScript twin of kit/Crush.luau: crumple zones as real forces.\nimport { V, add, sub, mul, dot, cross, len, clamp, turn } from './vec.js'\n\nfunction zone(name, axis, side, face, depth, width, base, rate, spots) {\n  const sum = spots.reduce((n, s) => n + s[2], 0)\n  const columns = spots.map(([across, up, share]) => ({ at: add(add(mul(axis, face), mul(side, across * width)), V(0, up, 0)), across: across * width, up, share: share / sum, peak: 0, bent: 0, force: 0 }))\n  return { name, axis, side, face, depth, base, rate, columns }\n}\nexport function newCrush(k) {\n  const x = V(1), y = V(0, 1), z = V(0, 0, 1)\n  const face = [-0.42, -0.21, 0, 0.21, 0.42].flatMap(a => [[a, k.low, 0.75], [a, k.high, 0.25]])\n  const flank = [-0.4, -0.13, 0.13, 0.4].flatMap(a => [[a, k.low, 0.6], [a, k.high, 0.4]])\n  const half = k.width / 2 - k.side.depth, front = k.nose - k.front.depth, rear = k.tail - k.rear.depth\n  const zones = [\n    zone('front', mul(z, -1), x, front, k.front.depth, k.width, k.front.base, k.front.rate, face),\n    zone('rear', z, x, rear, k.rear.depth, k.width, k.rear.base, k.rear.rate, face),\n    zone('right', x, z, half, k.side.depth, front + rear, k.side.base, k.side.rate, flank),\n    zone('left', mul(x, -1), z, half, k.side.depth, front + rear, k.side.base, k.side.rate, flank)\n  ]\n  const mid = mul(z, (rear - front) / 2)\n  for (const q of zones.slice(2)) for (const c of q.columns) c.at = add(c.at, mid)\n  return { zones, cell: V(half * 2, k.height * 0.62, front + rear), middle: add(mid, mul(y, k.cellUp)), hardest: 0, worst: 0 }\n}\nconst BACK = 0.008\nfunction column(z, c, deep) {\n  c.peak = Math.max(c.peak, deep)\n  const d = c.peak, most = z.base * Math.min(1, d / 0.02) + z.rate * d + Math.max(0, d - z.depth * 0.85) * z.rate * 10\n  c.bent = clamp(d - BACK, c.bent, z.depth)\n  return c.share * most * Math.max(0, 1 - (d - deep) / BACK)\n}\nfunction mine(z, o, way) {\n  if (!o.depth) return way\n  const kb = o.rate ?? z.rate, fb = o.base ?? z.base\n  return clamp((way * kb + fb - z.base) / (z.rate + kb), 0, way)\n}\nconst SPREAD = 1.1\nexport function stepCrush(s, hits, b, dt) {\n  let force = V(), torque = V()\n  const way = new Map()\n  for (const h of hits) {\n    const o = h.body\n    if (o.broken) continue\n    const q = s.zones[h.zone], a = turn(b, q.axis), from = add(b.p, turn(b, q.columns[h.column].at)), facing = dot(a, h.normal)\n    if (facing > -0.2) continue\n    const free = dot(sub(add(h.point, o.moved ?? V()), from), h.normal) / facing, deep = q.depth + (o.depth ?? 0) - free\n    if (deep > 0) { if (!way.has(h.zone)) way.set(h.zone, new Map()); const own = mine(q, o, deep); h.theirs = Math.max(h.theirs ?? 0, deep - own); way.get(h.zone).set(h.column, { deep: own, hit: h }) }\n  }\n  s.hardest = 0\n  for (const [i, list] of way) {\n    const q = s.zones[i], a = turn(b, q.axis)\n    for (const c of q.columns) {\n      let deep = 0, hit = null\n      for (const [n, other] of list) {\n        const d = other.deep - SPREAD * (Math.abs(q.columns[n].across - c.across) + 0.6 * Math.abs(q.columns[n].up - c.up))\n        if (d > deep) { deep = d; hit = other.hit }\n      }\n      c.force = 0\n      if (!hit) continue\n      const o = hit.body, f = column(q, c, deep)\n      if (f <= 0) continue\n      c.force = f; s.hardest += f; o.force = (o.force ?? 0) + f\n      const arm = add(turn(b, c.at), mul(a, q.depth - deep))\n      let slide = sub(add(b.v, cross(b.w, arm)), o.velocity)\n      slide = sub(slide, mul(hit.normal, dot(slide, hit.normal)))\n      const push = sub(mul(hit.normal, f * Math.max(0.3, -dot(a, hit.normal))), mul(slide, (0.35 * f) / (len(slide) + 0.4)))\n      force = add(force, push); torque = add(torque, cross(arm, push))\n      o.impulse = sub(o.impulse ?? V(), mul(push, dt))\n      if (o.mass < Infinity) o.velocity = sub(o.velocity, mul(push, dt / o.mass))\n    }\n  }\n  for (const o of new Set(hits.map(h => h.body))) {\n    o.moved = add(o.moved ?? V(), mul(o.velocity, dt))\n    if (o.strength && (o.force ?? 0) > o.strength) o.broken = true\n    o.force = 0\n  }\n  for (const q of s.zones) for (const c of q.columns) s.worst = Math.max(s.worst, c.bent)\n  return [force, torque]\n}\n/** The other half of a crash between two cars: `at` on this car, in its own axes, was pushed in along `inward`. */\nexport function dent(s, at, inward, deep) {\n  let best = 0.3, zone = null\n  for (const q of s.zones) { const facing = -dot(q.axis, inward); if (facing > best) { best = facing; zone = q } }\n  if (!zone) return\n  const across = dot(at, zone.side)\n  for (const c of zone.columns) {\n    const d = Math.min(deep - SPREAD * (Math.max(0, Math.abs(across - dot(c.at, zone.side)) - 0.15) + 0.6 * Math.max(0, Math.abs(at.y - c.up) - 0.15)), zone.depth)\n    if (d > c.peak) { c.peak = d; c.bent = Math.max(c.bent, d - BACK); s.worst = Math.max(s.worst, c.bent) }\n  }\n}\n/** Mean and deepest lasting crush of a zone, in metres. */\nexport function depth(s, name) {\n  let sum = 0, most = 0\n  for (const q of s.zones) if (q.name === name) for (const c of q.columns) { sum += c.bent * c.share; most = Math.max(most, c.bent) }\n  return [sum, most]\n}\n/** The dents as a short text, to save or to send to other players. */\nexport const writeDents = s => s.zones.flatMap(q => q.columns).map(c => clamp(Math.floor(c.bent * 100 + 0.5), 0, 255).toString(16).padStart(2, '0')).join('')\nexport function readDents(s, text, most = Infinity) {\n  const all = s.zones.flatMap(q => q.columns.map(c => [q, c]))\n  if (typeof text !== 'string' || text.length !== all.length * 2 || /[^0-9a-f]/.test(text)) return false\n  all.forEach(([q, c], i) => { c.bent = Math.max(c.bent, Math.min(parseInt(text.slice(i * 2, i * 2 + 2), 16) / 100, q.depth, most)); c.peak = Math.max(c.peak, c.bent); s.worst = Math.max(s.worst, c.bent) })\n  return true\n}\nconst noise = p => Math.sin(p.x * 17.3 + p.y * 9.1) * Math.cos(p.z * 14.7 + p.y * 21.9)\n/** How far a point of the bodywork moves. `q` is relative to the centre of mass, in metres. */\nexport function bend(s, q) {\n  let mx = 0, my = 0, mz = 0\n  for (const k of s.zones) {\n    const out = dot(q, k.axis) - k.face\n    if (out <= 0) continue\n    let across = dot(q, k.side), sum = 0, weight = 0\n    if (k.name === 'left' || k.name === 'right') across -= s.middle.z\n    for (const c of k.columns) {\n      const dx = (across - c.across) * 2.4, dy = (q.y - c.up) * 1.6\n      let near = 1 / (0.03 + dx * dx + dy * dy)\n      near *= near; sum += c.bent * near; weight += near\n    }\n    const dent = sum / weight\n    if (dent < 0.005) continue\n    const part = Math.min(out / k.depth, 1), fold = Math.sin(part * Math.PI), crease = noise(q) * Math.min(dent * 0.14, 0.05)\n    mx -= k.axis.x * dent * part; my -= k.axis.y * dent * part; mz -= k.axis.z * dent * part\n    if (k.name === 'front' || k.name === 'rear') { mx += Math.sign(across) * dent * 0.1 * fold * Math.min(1, Math.abs(across)); my += Math.max(0, q.y - 0.05) * dent * 1.1 * fold }\n    mx += crease; my += crease; mz += crease\n  }\n  return V(mx, my, mz)\n}\n", "index.js": "export * from './vec.js'\nexport * from './tire.js'\nexport * from './crush.js'\nexport * from './occupant.js'\nexport * from './body.js'\nexport * from './spec.js'\nexport * from './car.js'\nexport * from './cars.js'\nexport * from './carmodel.js'\nexport * from './person.js'\n", "occupant.js": "// The JavaScript twin of kit/Occupant.luau: a person in a seat while the car stops around them.\nimport { V, add, sub, mul, len, clamp } from './vec.js'\n\nconst CHEST = 38, HEAD = 4.6, G = 9.81, STEP = 1 / 1920, WINDOW = 28\nexport function newOccupant({ belted = true, airbag = true, door = -1 } = {}) {\n  return { belted, airbag, door, chest: V(), chestSpeed: V(), head: V(), headSpeed: V(), awake: 0, fired: -1, hic: 0, chestG: 0, headG: 0, trace: [], ejected: null, glass: false }\n}\nfunction pad(way, speed, stiff, limit) {\n  if (way <= 0) return 0\n  const f = Math.min(stiff * way, limit)\n  return speed > 0 ? f : f * 0.15\n}\nfunction track(s, g) {\n  const list = s.trace\n  list.push(g)\n  if (list.length > WINDOW + 1) list.shift()\n  if (g < 20 && s.headG < 20) return\n  let sum = 0\n  for (let i = list.length - 2; i >= 0; i--) {\n    sum += ((list[i] + list[i + 1]) / 2) * STEP\n    const t = (list.length - 1 - i) * STEP\n    s.hic = Math.max(s.hic, t * (sum / t) ** 2.5)\n  }\n}\n/** a: what an accelerometer in the car reads, in the car's axes, without gravity. */\nexport function stepOccupant(s, a, dt, dent = 0) {\n  if (len(a) > 3 * G) s.awake = 0.25\n  if (s.awake <= 0 || s.ejected) return\n  s.awake -= dt\n  if (s.airbag && s.fired < 0 && a.z > 12 * G) s.fired = 0\n  const steps = Math.max(1, Math.round(dt / STEP)), h = dt / steps\n  for (let n = 0; n < steps; n++) {\n    if (s.fired >= 0) s.fired += h\n    const bag = s.fired > 0.02, way = -s.chest.z, speed = -s.chestSpeed.z, side = s.chest.x * s.door, sideSpeed = s.chestSpeed.x * s.door\n    let fz = 0, fx = 0\n    if (s.belted) {\n      fz += pad(way - 0.01, speed, 110e3, 10.5e3)\n      fx -= s.door * (pad(side - 0.03, sideSpeed, 25e3, 3e3) - pad(-side - 0.03, -sideSpeed, 25e3, 3e3))\n      if (bag) fz += pad(way - 0.12, speed, 60e3, 6e3)\n    } else fz += pad(way, speed, 5e3, 1e3) + pad(way - 0.3, speed, bag ? 95e3 : 160e3, bag ? 19e3 : 17e3)\n    fz -= pad(-way, -speed, 80e3, 25e3)\n    const gap = Math.max(0.02, 0.13 - dent)\n    fx -= s.door * pad(side - gap, sideSpeed, 150e3, 20e3)\n    fx += s.door * pad(-side - 0.6, -sideSpeed, 100e3, 15e3)\n    const fy = -s.chest.y * 40e3 - s.chestSpeed.y * 900\n    const rel = sub(s.head, s.chest), neck = sub(mul(rel, -(900 + Math.max(0, len(rel) - 0.12) * 14e3)), mul(sub(s.headSpeed, s.chestSpeed), 28))\n    let hz = 0, hx = 0\n    const headWay = -s.head.z, headSpeed = -s.headSpeed.z\n    if (bag) hz += pad(headWay - 0.12, headSpeed, 12e3, s.belted ? 2.3e3 : 1.6e3)\n    if (headWay > 0.52) {\n      if (!s.belted && headSpeed > 11 && !s.glass) s.glass = true\n      hz += pad(headWay - 0.52, headSpeed, 260e3, 9e3)\n      if (s.glass && headWay > 0.6 && speed > 5) s.ejected = s.chestSpeed\n    }\n    hz -= pad(-headWay - 0.05, -headSpeed, 40e3, 12e3)\n    hx -= s.door * pad(s.head.x * s.door - (gap + 0.06), s.headSpeed.x * s.door, 220e3, 14e3)\n    const push = sub(V(fx, fy, fz), neck), pull = add(V(hx, 0, hz), neck)\n    s.chestSpeed = add(s.chestSpeed, mul(sub(mul(push, 1 / CHEST), a), h))\n    s.headSpeed = add(s.headSpeed, mul(sub(mul(pull, 1 / HEAD), a), h))\n    s.chest = add(s.chest, mul(s.chestSpeed, h)); s.head = add(s.head, mul(s.headSpeed, h))\n    s.chestG = Math.max(s.chestG, len(push) / CHEST / G)\n    const g = len(pull) / HEAD / G\n    s.headG = Math.max(s.headG, g)\n    track(s, g)\n  }\n  if (s.awake <= 0) { s.chest = V(); s.chestSpeed = V(); s.head = V(); s.headSpeed = V(); s.trace.length = 0; s.fired = -1; s.airbag = false }\n}\n/** A whole crash at once: the change of speed in the car's axes and how long it took. */\nexport function crashOccupant(s, change, time, dent = 0) {\n  const dt = 1 / 480, t = clamp(time, 0.01, 0.3), n = Math.ceil(t / dt)\n  for (let i = 1; i <= n; i++) stepOccupant(s, mul(change, (Math.PI / 2 / t) * Math.sin((Math.PI * (i - 0.5)) / n)), dt, dent)\n  for (let i = 0; i < 120; i++) stepOccupant(s, V(), dt, dent)\n}\n", "person.js": "// Builds a clothed person as smooth skinned meshes and moves them: walking and running with feet\n// that stay where they were put, getting up, or following a loose body. No textures and no files.\n// Metres, y up, facing -z, arms down, the same resting pose as the loose body in rapier.js.\nimport { V, add, sub, mul, dot, len, unit, clamp } from './vec.js'\nimport { line, mix, smooth, norm } from './shape.js'\n\n// Joints as shares of the height: [bone, parent, x, y].\nexport const BONES = [['LowerTorso', null, 0, 0.545], ['UpperTorso', 'LowerTorso', 0, 0.61], ['Head', 'UpperTorso', 0, 0.86], ...[['Left', -1], ['Right', 1]].flatMap(([s, k]) => [\n  [s + 'UpperArm', 'UpperTorso', k * 0.115, 0.81], [s + 'LowerArm', s + 'UpperArm', k * 0.115, 0.63], [s + 'Hand', s + 'LowerArm', k * 0.115, 0.487],\n  [s + 'UpperLeg', 'LowerTorso', k * 0.052, 0.52], [s + 'LowerLeg', s + 'UpperLeg', k * 0.052, 0.285], [s + 'Foot', s + 'LowerLeg', k * 0.052, 0.05]])]\nexport const boneIndex = Object.fromEntries(BONES.map((b, i) => [b[0], i]))\n\nconst smin = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * 0.25 }\nconst smax = (a, b, k) => -smin(-a, -b, k)\nconst egg = (p, c, r) => { const x = (p[0] - c[0]) / r[0], y = (p[1] - c[1]) / r[1], z = (p[2] - c[2]) / r[2], k = Math.hypot(x, y, z), g = Math.hypot(x / r[0], y / r[1], z / r[2]); return k < 1e-6 ? -Math.min(...r) : (k * (k - 1)) / g }\nconst cone = (p, a, b, ra, rb) => { const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], w = [p[0] - a[0], p[1] - a[1], p[2] - a[2]], t = clamp((w[0] * d[0] + w[1] * d[1] + w[2] * d[2]) / (d[0] ** 2 + d[1] ** 2 + d[2] ** 2), 0, 1); return Math.hypot(w[0] - d[0] * t, w[1] - d[1] * t, w[2] - d[2] * t) - mix(ra, rb, t) }\nconst oval = (x, z, w, d, n = 2.4) => { const q = (Math.abs(x / w) ** n + Math.abs(z / d) ** n) ** (1 / n); return (q - 1) * Math.min(w, d) }\nconst gauss = (x, s) => Math.exp(-(x * x) / (s * s))\nconst wave = (x, y, z) => Math.sin(x + 1.7 * Math.sin(y * 0.6 + z * 0.4)) * Math.cos(y + 1.3 * Math.sin(z * 0.7 + x * 0.5))\n\n/** Turns a distance function into a smooth mesh. */\nfunction skin(f, lo, hi, cell) {\n  const n = lo.map((l, i) => Math.ceil((hi[i] - l) / cell) + 1), at = (i, j, k) => (i * n[1] + j) * n[2] + k, F = new Float32Array(n[0] * n[1] * n[2]), id = new Int32Array(F.length).fill(-1), position = [], normal = [], index = []\n  // Blocks far from the surface are filled from a single sample.\n  const M = 5, far = M * cell * 0.87 * 1.9\n  for (let i = 0; i < n[0]; i += M) for (let j = 0; j < n[1]; j += M) for (let k = 0; k < n[2]; k += M) {\n    const c = f([lo[0] + (i + 2) * cell, lo[1] + (j + 2) * cell, lo[2] + (k + 2) * cell]), skip = Math.abs(c) > far\n    for (let a = i; a < Math.min(i + M, n[0]); a++) for (let b = j; b < Math.min(j + M, n[1]); b++) for (let d = k; d < Math.min(k + M, n[2]); d++) F[at(a, b, d)] = skip ? c : f([lo[0] + a * cell, lo[1] + b * cell, lo[2] + d * cell])\n  }\n  const e = cell * 0.3\n  for (let i = 0; i < n[0] - 1; i++) for (let j = 0; j < n[1] - 1; j++) for (let k = 0; k < n[2] - 1; k++) {\n    let s = [0, 0, 0], c = 0\n    for (let a = 0; a < 3; a++) for (let q = 0; q < 4; q++) {\n      const u = [0, 0, 0], v = (a + 1) % 3, w = (a + 2) % 3\n      u[v] = q & 1; u[w] = q >> 1\n      const f0 = F[at(i + u[0], j + u[1], k + u[2])], t = [...u]\n      t[a] = 1\n      const f1 = F[at(i + t[0], j + t[1], k + t[2])]\n      if (f0 < 0 !== f1 < 0) { u[a] = f0 / (f0 - f1); s = s.map((x, m) => x + u[m]); c++ }\n    }\n    if (!c) continue\n    let p = [lo[0] + (i + s[0] / c) * cell, lo[1] + (j + s[1] / c) * cell, lo[2] + (k + s[2] / c) * cell], g\n    for (let r = 0; r < 2; r++) { const d = f(p); g = norm([0, 1, 2].map(m => { const h = [...p], l = [...p]; h[m] += e; l[m] -= e; return f(h) - f(l) })); if (r === 0) p = p.map((x, m) => x - g[m] * clamp(d, -cell / 2, cell / 2)) }\n    id[at(i, j, k)] = position.length / 3\n    position.push(...p); normal.push(...g)\n  }\n  for (let i = 1; i < n[0] - 1; i++) for (let j = 1; j < n[1] - 1; j++) for (let k = 1; k < n[2] - 1; k++) for (let a = 0; a < 3; a++) {\n    const o = [i, j, k], t = [i, j, k], v = (a + 1) % 3, w = (a + 2) % 3\n    t[a]++\n    const f0 = F[at(...o)], f1 = F[at(...t)]\n    if (f0 < 0 === f1 < 0) continue\n    const c = (dv, dw) => { const q = [...o]; q[v] -= dv; q[w] -= dw; return id[at(...q)] }, [A, B, C, D] = [c(0, 0), c(1, 0), c(1, 1), c(0, 1)]\n    if (Math.min(A, B, C, D) < 0) continue\n    index.push(...(f0 < 0 ? [A, B, C, A, C, D] : [A, C, B, A, D, C]))\n  }\n  return { position, normal, index }\n}\n\n/**\n * look: { height, build (0.9 slim .. 1.2 heavy), skin, hair, top, bottom, shoes, sole, long (hair), seed, detail }\n * Returns { meshes: [{ name, material, color, position, normal, index, shade, bones, weights }], height }.\n */\nexport function personModel({ height = 1.76, build = 1, skin: tan = '#c99a7c', hair = '#2b1d14', top = '#39444d', bottom = '#27303f', shoes = '#1d1d1f', sole = '#d9d7d0', long = false, seed = 1, detail = 1 } = {}) {\n  const out = [], H = 1.76, k = height / H, B = build, fine = 1 / clamp(detail, 0.3, 1.5)\n  const part = (name, material, color, f, lo, hi, cell, weigh, shade = () => 1) => {\n    const m = skin(f, lo, hi, cell * fine), n = m.position.length / 3, s = new Float32Array(n * 3), bones = new Uint16Array(n * 4), weights = new Float32Array(n * 4)\n    for (let i = 0; i < n; i++) {\n      const p = [m.position[i * 3], m.position[i * 3 + 1], m.position[i * 3 + 2]], c = shade(p, [m.normal[i * 3], m.normal[i * 3 + 1], m.normal[i * 3 + 2]])\n      s.set(Array.isArray(c) ? c : [c, c, c], i * 3)\n      let list = weigh(p).filter(q => q[1] > 0.001).slice(0, 4), sum = list.reduce((a, q) => a + q[1], 0)\n      list.forEach(([b, w], j) => { bones[i * 4 + j] = boneIndex[b]; weights[i * 4 + j] = w / sum })\n    }\n    out.push({ name, material, color, position: m.position.map(x => x * k), normal: m.normal, index: m.index, shade: s, bones, weights })\n  }\n  const fold = (p, q) => 0.0022 * wave(p[0] * 34 + seed, p[1] * 46, p[2] * 34) * q\n  // Top: a jacket with a collar and a hem.\n  const w = line([[0.9, 0.166], [0.96, 0.17], [1.07, 0.158], [1.18, 0.164], [1.3, 0.178], [1.38, 0.176], [1.44, 0.14], [1.5, 0.075]]), d = line([[0.9, 0.118], [1.0, 0.118], [1.08, 0.11], [1.2, 0.118], [1.32, 0.122], [1.42, 0.098], [1.5, 0.07]]), z = line([[0.9, 0.004], [1.05, -0.006], [1.25, -0.004], [1.4, 0.012], [1.5, 0.016]])\n  const zip = p => (p[2] < 0 ? gauss(p[0], 0.007) : 0)\n  const torso = p => {\n    let f = oval(p[0], p[2] - z(p[1]), w(p[1]) * B, d(p[1]) * (0.35 + 0.65 * B), 2.5)\n    for (const q of [-1, 1]) f = smin(f, cone(p, [q * 0.05, 1.47, 0.018], [q * 0.178 * B, 1.425, 0.012], 0.052, 0.062), 0.05)\n    f = smax(smax(f, 0.925 - p[1], 0.014), p[1] - 1.468 - p[2] * 0.3, 0.008)\n    f += fold(p, 1 + 2.2 * gauss(p[1] - 1.04, 0.09)) + 0.0025 * Math.sin(p[1] * 95 + 3 * Math.sin(p[0] * 9 + seed)) * gauss(p[1] - 1.0, 0.07)\n    return f - 0.0016 * zip(p) + 0.003 * gauss(p[1] - 0.965, 0.004)\n  }\n  const chest = p => { const t = smooth(1.0, 1.16, p[1]); return [['LowerTorso', 1 - t], ['UpperTorso', t]] }\n  part('top', 'cloth', top, torso, [-0.3 * B, 0.89, -0.21], [0.3 * B, 1.55, 0.21], 0.0125, chest, p => (1 - 0.35 * zip(p)) * (p[1] < 0.965 ? 0.86 : 1) * (0.96 + 0.05 * wave(p[0] * 21, p[1] * 19, p[2] * 23)))\n  // The stand-up collar needs a finer grid.\n  const collar = p => smax(Math.abs(oval(p[0], p[2] - 0.008 + (p[1] - 1.49) * 0.2, 0.071 - (p[1] - 1.49) * 0.12, 0.074, 2.1)) - 0.0046, Math.abs(p[1] - 1.48 - p[2] * 0.3) - 0.036, 0.006) - 0.001 * zip(p) + 0.0014 * gauss(p[1] - 1.456 - p[2] * 0.3, 0.003)\n  part('top', 'cloth', top, collar, [-0.1, 1.41, -0.1], [0.1, 1.57, 0.11], 0.006, () => [['UpperTorso', 1]], p => 1 - 0.35 * zip(p))\n  const X = 0.2024\n  for (const [s, q] of [['Left', -1], ['Right', 1]]) {\n    const el = 1.109, sleeve = p => {\n      const crease = 0.0038 * gauss(p[1] - el, 0.075) * Math.sin(p[1] * 130 + 2 * Math.sin(p[2] * 24)) + 0.0032 * gauss(p[1] - 0.9, 0.05) * Math.sin(p[1] * 150 + p[2] * 30)\n      let f = smin(cone(p, [q * 0.186 * mix(1, B, 0.7), 1.418, 0.012], [q * X, el, 0.01], 0.063 * mix(1, B, 0.6), 0.049), cone(p, [q * X, el, 0.01], [q * X, 0.875, -0.004], 0.049, 0.037), 0.03)\n      f = smax(f, 0.868 - p[1], 0.008)\n      return f + fold(p, 0.9) + crease + 0.0025 * gauss(p[1] - 0.905, 0.004)\n    }\n    part('top', 'cloth', top, sleeve, [Math.min(q * 0.1, q * 0.3), 0.84, -0.09], [Math.max(q * 0.1, q * 0.3), 1.52, 0.11], 0.0115, p => { const a = smooth(1.05, 1.17, p[1]), b = smooth(1.38, 1.49, p[1]) * 0.75; return [[s + 'LowerArm', 1 - a], [s + 'UpperArm', a * (1 - b)], ['UpperTorso', a * b]] }, p => 0.97 + 0.04 * wave(p[0] * 21, p[1] * 19, p[2] * 23))\n    // Hand: palm, four fingers and a thumb, hanging loosely.\n    const c = q * X, fingers = [[-0.028, 0.076, 0.0084], [-0.0095, 0.085, 0.0088], [0.0095, 0.078, 0.0084], [0.027, 0.062, 0.0074]]\n    const hand = p => {\n      const y = p[1], u = (p[0] - c) * q\n      let f = smin(cone(p, [c, 0.895, 0], [c, 0.845, -0.002], 0.026, 0.024) + 0.35 * Math.max(0, Math.abs(u) - 0.012), egg(p, [c, 0.805, -0.002], [0.0175, 0.052, 0.041]), 0.022)\n      fingers.forEach(([fz, l, r], i) => { const a = [c - q * 0.001, 0.775 + (i === 3 ? 0.004 : 0), fz - 0.003], b = [c - q * 0.008, a[1] - l * 0.5, fz * 1.05 - 0.004], e = [c - q * 0.027, a[1] - l * 0.92, fz * 0.98 - 0.004]; f = smin(f, Math.min(cone(p, a, b, r * 1.08, r), cone(p, b, e, r, r * 0.8)), 0.006) })\n      f = smin(f, Math.min(cone(p, [c - q * 0.006, 0.83, -0.032], [c - q * 0.018, 0.788, -0.054], 0.0135, 0.0105), cone(p, [c - q * 0.018, 0.788, -0.054], [c - q * 0.024, 0.758, -0.052], 0.0105, 0.0082)), 0.012)\n      return Math.max(f, y - 0.9)\n    }\n    part('skin', 'skin', tan, hand, [c - 0.055, 0.685, -0.075], [c + 0.055, 0.91, 0.05], 0.0052, p => { const a = smooth(0.835, 0.88, p[1]); return [[s + 'Hand', 1 - a], [s + 'LowerArm', a]] }, p => { const r = smooth(0.79, 0.7, p[1]); return [1, 1 - 0.09 * r, 1 - 0.1 * r] })\n  }\n  // Trousers.\n  const lw = line([[0.8, 0.17], [0.92, 0.172], [1.0, 0.158], [1.06, 0.15]]), ld = line([[0.8, 0.11], [0.92, 0.116], [1.0, 0.108], [1.06, 0.1]])\n  const legs = p => {\n    const x = Math.abs(p[0]), a = [x, p[1], p[2]]\n    let f = Math.max(oval(p[0], p[2] - 0.008, lw(p[1]) * B, ld(p[1]) * (0.35 + 0.65 * B), 2.3), 0.86 - p[1])\n    f = smin(f, egg(a, [0.075, 0.905, 0.052], [0.082, 0.085, 0.072]), 0.03)\n    let l = smin(cone(a, [0.084 * B, 0.88, 0.004], [0.092, 0.505, -0.006], 0.086 * mix(1, B, 0.8), 0.063), cone(a, [0.092, 0.505, -0.006], [0.092, 0.075, 0.012], 0.063, 0.058), 0.04)\n    l = smin(l, egg(a, [0.092, 0.37, 0.024], [0.05, 0.13, 0.05]), 0.03)\n    f = smin(f, l, 0.032)\n    // The gap between the legs stays open.\n    f = smax(f, 0.0035 - x - Math.max(0, p[1] - 0.835) * 3, 0.012)\n    f += fold(p, 0.8) + 0.004 * gauss(p[1] - 0.5, 0.07) * Math.sin(p[1] * 95 + 9 * p[2] + p[0] * 14) + 0.0055 * gauss(p[1] - 0.12, 0.055) * Math.sin(p[1] * 140 + 2 * Math.sin(p[2] * 22 + p[0] * 9)) + 0.0045 * gauss(p[1] - 0.84, 0.06) * (p[2] < 0 ? 1 : 0.6) * Math.sin(p[1] * 80 + x * 60)\n    return smax(f, 0.052 + (p[2] > 0 ? -0.22 : 0.1) * p[2] - p[1], 0.006)\n  }\n  part('bottom', 'cloth', bottom, legs, [-0.26 * B, 0.02, -0.19], [0.26 * B, 1.05, 0.19], 0.0125, p => {\n    const s = p[0] < 0 ? 'Left' : 'Right', kn = smooth(0.43, 0.57, p[1]), hip = smooth(0.8, 0.97, p[1] + Math.max(0, 0.05 - Math.abs(p[0])) * 1.2)\n    return [[s + 'LowerLeg', 1 - kn], [s + 'UpperLeg', kn * (1 - hip)], ['LowerTorso', kn * hip]]\n  }, p => { const worn = 0.16 * gauss(p[1] - 0.66, 0.16) * smooth(0, -0.06, p[2]); return (1 + worn) * (0.95 + 0.06 * wave(p[0] * 25, p[1] * 17, p[2] * 25)) * (1 - 0.3 * gauss(Math.abs(p[0]) - 0.158 * B, 0.004)) })\n  for (const [s, q] of [['Left', -1], ['Right', 1]]) {\n    const c = q * 0.0915, wide = line([[-0.205, 0.03], [-0.17, 0.045], [-0.11, 0.052], [-0.03, 0.043], [0.05, 0.039], [0.09, 0.03]])\n    const shoe = p => {\n      const x = p[0] - c - q * 0.008 * smooth(0.02, -0.15, p[2]), zz = p[2], len2 = Math.max(-0.203 - zz, zz - 0.083)\n      const plan = Math.max(Math.abs(x) - wide(zz), len2), round = smax(plan, len2, 0.03), h = mix(0.052, 0.112, smooth(-0.13, 0.0, zz)) - 0.35 * Math.max(0, -0.16 - zz)\n      const upper = smax(smax(round + 0.004 + 0.45 * Math.max(0, p[1] - 0.035), p[1] - h, 0.05), 0.012 - p[1], 0.004), solid = smax(round, Math.max(p[1] - 0.029, 0.001 + 0.05 * Math.max(0, -0.13 - zz) - p[1]), 0.006)\n      const lace = zz < -0.02 && zz > -0.115 ? 0.0025 * Math.max(0, Math.cos(zz * 380)) * gauss(x, 0.02) : 0\n      return Math.min(upper - lace, solid)\n    }\n    part('shoes', 'shoe', shoes, shoe, [c - 0.075, -0.012, -0.225], [c + 0.075, 0.13, 0.105], 0.0068, () => [[s + 'Foot', 1]], p => (p[1] < 0.03 ? 'sole' : 1))\n    const m = out[out.length - 1], hex = v => [1, 3, 5].map(i => (parseInt(v.slice(i, i + 2), 16) / 255) ** 2.2), a = hex(sole), b = hex(shoes)\n    for (let i = 0; i < m.position.length / 3; i++) if (m.position[i * 3 + 1] / k < 0.03) for (let j = 0; j < 3; j++) m.shade[i * 3 + j] = a[j] / Math.max(b[j], 0.004); else for (let j = 0; j < 3; j++) m.shade[i * 3 + j] = 1\n  }\n  // Head.\n  const eyes = [0.0315, 1.654, -0.0785], headF = p => {\n    const x = Math.abs(p[0]), a = [x, p[1], p[2]]\n    let f = egg(p, [0, 1.672, 0.012], [0.0755, 0.09, 0.0975])\n    f = smin(f, egg(p, [0, 1.622, -0.034], [0.057, 0.074, 0.058]), 0.035)\n    f = smin(f, egg(p, [0, 1.572, -0.062], [0.026, 0.02, 0.022]), 0.03)\n    f = smin(f, cone(a, [0.054, 1.602, 0.0], [0.018, 1.569, -0.055], 0.012, 0.011), 0.03)\n    f = smin(f, egg(a, [0.042, 1.63, -0.054], [0.02, 0.018, 0.022]), 0.03)\n    f = smin(f, cone(a, [0.008, 1.677, -0.0865], [0.05, 1.676, -0.066], 0.0085, 0.007), 0.014)\n    f = smax(f, -egg(a, [0.031, 1.654, -0.1], [0.018, 0.0115, 0.0165]), 0.014)\n    // Eyelids around the eyeball.\n    const lid = Math.hypot(x - eyes[0], p[1] - eyes[1], p[2] - eyes[2]) - 0.0133, open = Math.max(Math.abs(x - eyes[0]) / 0.0135, 0) ** 2 + ((p[1] - eyes[1] + 0.0006 - 0.05 * (x - eyes[0])) / 0.0041) ** 2 - 1\n    f = smin(f, smax(lid, -open * 0.0045, 0.0014), 0.006)\n    f = smin(f, Math.min(cone(p, [0, 1.668, -0.0885], [0, 1.632, -0.1105], 0.0068, 0.0092)), 0.012)\n    f = smin(f, egg(a, [0.0095, 1.627, -0.0985], [0.0078, 0.0062, 0.0095]), 0.007)\n    f = smax(f, -egg(a, [0.0062, 1.6205, -0.1005], [0.0032, 0.003, 0.0048]), 0.003)\n    f = smin(f, cone(a, [0, 1.6035, -0.0935], [0.0245, 1.5985, -0.0745], 0.0046, 0.0022), 0.008)\n    f = smin(f, cone(a, [0, 1.5935, -0.0905], [0.0225, 1.5965, -0.0745], 0.0055, 0.0024), 0.008)\n    f += 0.0011 * gauss(p[1] - 1.5982, 0.002) * gauss(x, 0.02) * (p[2] < -0.07 ? 1 : 0)\n    let ear = egg([x, p[1], p[2] + (p[1] - 1.645) * 0.2], [0.0785, 1.645, 0.014], [0.0095, 0.031, 0.0185])\n    ear = smax(ear, -egg([x, p[1], p[2]], [0.0885, 1.648, 0.011], [0.0065, 0.019, 0.0105]), 0.004)\n    f = smin(f, ear, 0.006)\n    f = smin(f, cone(p, [0, 1.44, 0.024], [0, 1.6, 0.018], 0.06, 0.051), 0.022)\n    return smin(f, cone(a, [0.012, 1.475, -0.026], [0.05, 1.585, 0.028], 0.009, 0.009), 0.018)\n  }\n  const neck = p => { const t = smooth(1.49, 1.575, p[1]); return [['UpperTorso', 1 - t], ['Head', t]] }\n  part('skin', 'skin', tan, headF, [-0.105, 1.43, -0.14], [0.105, 1.79, 0.13], 0.0034, neck, p => {\n    const x = Math.abs(p[0]), lip = p[2] < -0.07 ? gauss(p[1] - 1.5985, 0.0078) * smooth(0.029, 0.021, x) : 0, cheek = gauss(x - 0.045, 0.02) * gauss(p[1] - 1.625, 0.018) * (p[2] < 0 ? 1 : 0), brow = p[2] < -0.05 ? smooth(0.0052, 0.0026, Math.abs(p[1] - 1.6795 + (x - 0.03) ** 2 * 6)) * smooth(0.009, 0.014, x) * smooth(0.054, 0.046, x) : 0\n    const line2 = Math.hypot(x - eyes[0], p[1] - eyes[1], p[2] - eyes[2]) < 0.0152 && Math.abs(p[1] - eyes[1]) < 0.0085 && p[1] > eyes[1] ? 0.45 : 0, c = [1 - 0.12 * lip, 1 - 0.36 * lip - 0.1 * cheek, 1 - 0.34 * lip - 0.1 * cheek]\n    return c.map(v => v * (1 - 0.82 * brow) * (1 - line2) * (0.98 + 0.025 * wave(p[0] * 90, p[1] * 80, p[2] * 90)))\n  })\n  // Eyes.\n  for (const q of [-1, 1]) {\n    const c = [q * eyes[0], eyes[1], eyes[2]], look = p => Math.acos(clamp(-(p[2] - c[2]) / Math.hypot(p[0] - c[0], p[1] - c[1], p[2] - c[2]), -1, 1))\n    part('eyes', 'eye', '#e9e4de', p => Math.hypot(p[0] - c[0], p[1] - c[1], p[2] - c[2]) - 0.0119, c.map(v => v - 0.016), c.map(v => v + 0.016), 0.0018, () => [['Head', 1]], p => { const a = look(p); return a < 0.19 ? 0.01 : a < 0.45 ? [0.16, 0.1, 0.06] : a < 0.5 ? 0.06 : 0.86 })\n  }\n  // Hair: a shell with locks.\n  const lock = p => { const a = Math.atan2(p[0], p[2] + 0.02); return 0.0016 * Math.sin(a * 23 + 4 * Math.sin(p[1] * 21 + a * 2) + seed) + 0.0007 * Math.sin(a * 71 + 5 * Math.sin(p[1] * 26 + seed)) }\n  const hairF = p => {\n    const x = Math.abs(p[0]), front = p[2] < -0.02\n    let f = egg(p, [0, 1.683, 0.018], [0.0855, 0.097, 0.107])\n    if (long) f = smin(f, Math.max(oval(p[0], p[2] - 0.05, 0.084, 0.062, 2.2), Math.max(p[1] - 1.68, 1.47 - p[1])), 0.03)\n    // The hairline: forehead, temples, around the ears, neck.\n    const forehead = 1.717 - x * 0.35 + 0.004 * Math.sin(p[0] * 210), side = 1.662 - 0.35 * (p[2] + 0.02), back = long ? 1.46 : 1.6\n    const edge = front ? mix(forehead, 1.67, smooth(0.052, 0.078, x)) : mix(Math.min(side, 1.68), back, smooth(-0.005, 0.045, p[2] - 0.012))\n    f = smax(f, (edge - p[1]) * 0.8, 0.009)\n    f = smax(f, -(headF(p) + 0.004), 0.002)\n    return f + lock(p) * smooth(edge - 0.01, edge + 0.03, p[1])\n  }\n  part('hair', 'hair', hair, hairF, [-0.115, long ? 1.45 : 1.57, -0.125], [0.115, 1.8, 0.15], 0.0048, neck, p => 0.95 + 160 * lock(p) + 0.12 * Math.sin(Math.atan2(p[0], p[2] + 0.02) * 190 + 9 * Math.sin(p[1] * 40)))\n  return { meshes: out, height, build }\n}\n\nconst X1 = V(1), Y1 = V(0, 1)\nconst quat = (n, a) => { const s = Math.sin(a / 2); return { x: n.x * s, y: n.y * s, z: n.z * s, w: Math.cos(a / 2) } }\nconst qm = (a, b) => ({ w: a.w * b.w - a.x * b.x - a.y * b.y - a.z * b.z, x: a.w * b.x + a.x * b.w + a.y * b.z - a.z * b.y, y: a.w * b.y - a.x * b.z + a.y * b.w + a.z * b.x, z: a.w * b.z + a.x * b.y - a.y * b.x + a.z * b.w })\nconst qr = (q, v) => { const u = V(q.x, q.y, q.z), c = V(u.y * v.z - u.z * v.y, u.z * v.x - u.x * v.z, u.x * v.y - u.y * v.x), t = add(c, mul(v, q.w)), d = V(u.y * t.z - u.z * t.y, u.z * t.x - u.x * t.z, u.x * t.y - u.y * t.x); return add(v, mul(d, 2)) }\nconst NONE = { x: 0, y: 0, z: 0, w: 1 }\nconst slerp = (a, b, t) => { let d = a.x * b.x + a.y * b.y + a.z * b.z + a.w * b.w; const s = d < 0 ? -1 : 1, q = { x: mix(a.x, b.x * s, t), y: mix(a.y, b.y * s, t), z: mix(a.z, b.z * s, t), w: mix(a.w, b.w * s, t) }, l = Math.hypot(q.x, q.y, q.z, q.w) || 1; return { x: q.x / l, y: q.y / l, z: q.z / l, w: q.w / l } }\n\n/**\n * The pose of somebody who stands, walks or runs. state: { speed, phase (metres walked), lean\n * { x, z } in radians in the person's own axes, limp 0..1, time }. Returns { hips, turns } with one\n * rotation per bone relative to its parent. A planted foot moves back exactly as fast as the\n * person moves forward, so it does not slide.\n */\nexport function stride({ speed = 0, phase = 0, lean = V(), limp = 0, time = 0, height = 1.76 }) {\n  const h = height, go = smooth(0.05, 0.5, speed), run = smooth(2.0, 3.2, speed), thigh = 0.235 * h, shin = 0.235 * h, turns = {}\n  const step = Math.max(0.5, (0.72 * Math.sqrt(Math.max(speed, 0.2) / 1.35) + 0.35 * run) * h), duty = mix(0.62, 0.36, run), hipsY = 0.52 * h, f = (phase / step) % 1, foot = {}\n  const ride = 0.0025 * h + go * (0.014 * h + 0.03 * h * run), bob = go * mix(0.013, -0.028, run) * h * Math.cos(4 * Math.PI * (f - duty / 2 + 0.25 * 0)), sway = go * 0.016 * h * (1 - run) * Math.sin(2 * Math.PI * (f - 0.06))\n  const hips = V(sway, 0.545 * h - ride + bob * 0.8, 0)\n  for (const [side, k, off] of [['Left', -1, 0], ['Right', 1, 0.5]]) {\n    const t = (f + off) % 1, far = (duty * step) / 2, hurt = k > 0 ? 1 - 0.5 * limp : 1\n    let z, y = 0, tip = 0\n    if (t < duty) { const q = t / duty; z = mix(-far, far, q); tip = go * (0.32 * smooth(0.18, 0, q) * (1 - run) - mix(0.55, 0.85, run) * smooth(0.62, 1, q)) }\n    else { const q = (t - duty) / (1 - duty), e = q * q * (3 - 2 * q); z = mix(far, -far, e); y = (Math.sin(Math.PI * q) * mix(0.055, 0.2, run) * h + 0.1 * h * run * Math.sin(Math.PI * Math.min(1, q * 1.4))) * go * hurt; tip = go * mix(-mix(0.55, 0.85, run) * (1 - q), 0.3 * q, q) }\n    z *= go * hurt\n    // The heel lifts the ankle when the foot rolls over the toes.\n    const ankle = V(0, 0.05 * h + y + (tip < 0 ? Math.sin(-tip) * 0.1 * h : 0), z + (tip < 0 ? -Math.sin(-tip) * 0.03 * h : 0)), root = V(0, hips.y - 0.025 * h, 0), to = sub(ankle, root), l = Math.min(len(to), (thigh + shin) * 0.9985)\n    const a = Math.atan2(-to.z, -to.y), inner = Math.acos(clamp((thigh ** 2 + l * l - shin ** 2) / (2 * thigh * l), -1, 1)), kneeA = Math.PI - Math.acos(clamp((thigh ** 2 + shin ** 2 - l * l) / (2 * thigh * shin), -1, 1))\n    // Forward is -z, so swinging a leg forward is a turn of +a around x.\n    turns[side + 'UpperLeg'] = qm(quat(V(0, 0, 1), -Math.asin(clamp(sway / hipsY, -0.2, 0.2)) + k * 0.02 * (1 - go)), quat(X1, a + inner)); turns[side + 'LowerLeg'] = quat(X1, -kneeA); turns[side + 'Foot'] = quat(X1, tip - (a + inner - kneeA))\n    const swing = -Math.cos(2 * Math.PI * (t - 0.02)), breath = 0.015 * Math.sin(time * 1.5 + k)\n    turns[side + 'UpperArm'] = qm(quat(V(0, 0, 1), k * (0.075 + 0.05 * run)), quat(X1, -go * swing * mix(0.36, 0.75, run) * -1 - 0.1 * run + breath)); turns[side + 'LowerArm'] = quat(X1, mix(0.17, mix(0.3, 1.5, run), go) + go * 0.16 * swing); turns[side + 'Hand'] = quat(X1, 0.08)\n  }\n  const twist = go * mix(0.09, 0.16, run) * Math.cos(2 * Math.PI * f), bend = clamp(lean.x, -0.3, 0.3)\n  turns.LowerTorso = qm(quat(Y1, -twist * 0.6), quat(X1, bend * 0.45 - 0.03 * go - 0.06 * run))\n  turns.UpperTorso = qm(quat(Y1, twist * 1.5), qm(quat(X1, bend * 0.6 - 0.02 * go - 0.09 * run + 0.008 * Math.sin(time * 1.5)), quat(V(0, 0, 1), clamp(lean.z, -0.3, 0.3))))\n  turns.Head = qm(quat(Y1, -twist * 0.8), quat(X1, -bend * 0.6 + 0.05 * go + 0.13 * run))\n  // The pelvis tilts, the legs must not.\n  const undo = { ...turns.LowerTorso, x: -turns.LowerTorso.x, y: -turns.LowerTorso.y, z: -turns.LowerTorso.z }\n  for (const s of ['Left', 'Right']) turns[s + 'UpperLeg'] = qm(undo, turns[s + 'UpperLeg'])\n  return { hips, turns }\n}\n/** Bone positions and rotations from a pose, standing at `at` (feet) and facing `angle`. */\nexport function place({ hips, turns }, at, angle, height) {\n  const out = {}, q0 = quat(Y1, angle), rest = Object.fromEntries(BONES.map(([n, , x, y]) => [n, V(x * height, y * height)]))\n  for (const [name, up] of BONES) {\n    const own = turns[name] ?? NONE\n    out[name] = up ? { p: add(out[up].p, qr(out[up].q, sub(rest[name], rest[up]))), q: qm(out[up].q, own) } : { p: add(at, qr(q0, hips)), q: qm(q0, own) }\n  }\n  return out\n}\n/** Bone positions and rotations of a loose body made by rapier.js. */\nexport function loose(down, height) {\n  const out = {}\n  for (const [name, up, x, y] of BONES) {\n    const part = down.parts[name], j = V(x * height, y * height)\n    if (part) { const p = part.body.translation(), q = part.body.rotation(); out[name] = { p: add(V(p.x, p.y, p.z), qr(q, sub(j, part.rest))), q: { x: q.x, y: q.y, z: q.z, w: q.w } } }\n    else { const b = BONES[boneIndex[up]], o = out[up]; out[name] = { p: add(o.p, qr(o.q, sub(j, V(b[2] * height, b[3] * height)))), q: name.endsWith('Foot') ? qm(o.q, quat(X1, -0.45)) : o.q } }\n  }\n  return out\n}\n/** Between two sets of bones, for standing up again. */\nexport const blend = (a, b, t) => Object.fromEntries(Object.keys(a).map(n => [n, { p: add(a[n].p, mul(sub(b[n].p, a[n].p), t)), q: slerp(a[n].q, b[n].q, t) }]))\n", "rapier.js": "// Puts the cars and people of crashsmith into a Rapier world. Rapier moves the solid parts, this\n// file asks it what the wheels and crumple zones touch and hands it the forces.\nimport { V, add, sub, mul, dot, cross, len, unit, clamp, turn } from './vec.js'\nimport { surface } from './tire.js'\nimport { dent } from './crush.js'\nimport { newOccupant } from './occupant.js'\nimport { deriveSpec } from './spec.js'\nimport { newCar, feelGround, stepCar, setSpeed } from './car.js'\nimport { Mass, Joints, struck, landing, seated, balance, tone, newGait, walk } from './body.js'\n\nconst WORLD = 1, CELL = 2, SHELL = 4, PERSON = 8, WALKER = 16\nconst groups = (member, filter) => ((member << 16) | filter) >>> 0\nconst axes = q => {\n  const { x, y, z, w } = q\n  return { x: V(1 - 2 * (y * y + z * z), 2 * (x * y + z * w), 2 * (x * z - y * w)), y: V(2 * (x * y - z * w), 1 - 2 * (x * x + z * z), 2 * (y * z + x * w)), z: V(2 * (x * z + y * w), 2 * (y * z - x * w), 1 - 2 * (x * x + y * y)) }\n}\nexport const heading = a => ({ x: 0, y: Math.sin(a / 2), z: 0, w: Math.cos(a / 2) })\nconst qmul = (a, b) => ({ w: a.w * b.w - a.x * b.x - a.y * b.y - a.z * b.z, x: a.w * b.x + a.x * b.w + a.y * b.z - a.z * b.y, y: a.w * b.y - a.x * b.z + a.y * b.w + a.z * b.x, z: a.w * b.z + a.x * b.y - a.y * b.x + a.z * b.w })\nconst qinv = q => ({ x: -q.x, y: -q.y, z: -q.z, w: q.w })\nconst qrot = (q, v) => { const u = V(q.x, q.y, q.z), t = mul(cross(u, v), 2); return add(add(v, mul(t, q.w)), cross(u, t)) }\n/** Rotation as an axis times an angle. */\nconst qlog = q => { const s = Math.hypot(q.x, q.y, q.z), k = q.w < 0 ? -1 : 1, a = 2 * Math.atan2(s, Math.abs(q.w)); return s < 1e-6 ? V() : mul(V(q.x, q.y, q.z), (k * a) / s) }\n\nexport class Crashsmith {\n  /**\n   * R: the Rapier module. world: a Rapier world with gravity (0, -9.81, 0).\n   * on(event, data) hears 'crash', 'hurt', 'topple' and 'ejected'.\n   */\n  constructor(R, world, { on = () => {}, water = 0 } = {}) {\n    Object.assign(this, { R, world, on, water })\n    this.cars = []; this.people = []; this.info = new Map(); this.owner = new Map(); this.known = 0; this.time = 0\n  }\n  /**\n   * Describe a collider of the map. surface: a material name such as 'Asphalt'. strength: newtons\n   * until a post gives way, then it becomes a loose body with `mass` kilograms.\n   */\n  describe(collider, info = {}) {\n    collider.setCollisionGroups(groups(WORLD, 0xffff))\n    this.info.set(collider.handle, { ...info, surface: surface(info.surface) })\n    return collider\n  }\n  #adopt() {\n    if (this.world.colliders.len() === this.known) return\n    this.world.forEachCollider(c => { if (c.collisionGroups() === 0xffffffff) this.describe(c, this.info.get(c.handle)) })\n    this.known = this.world.colliders.len()\n  }\n\n  addCar(card, { position = V(), angle = 0, speed = 0, driver = true, belted = true } = {}) {\n    const { R, world } = this, spec = deriveSpec(card), state = newCar(spec), c = state.crush, k = spec.crush, I = spec.inertia\n    const q = heading(angle), b = axes(q), p = add(position, V(0, spec.comHeight, 0))\n    const body = world.createRigidBody(R.RigidBodyDesc.dynamic().setTranslation(p.x, p.y, p.z).setRotation(q).setLinvel(...Object.values(mul(b.z, -speed))).setCcdEnabled(true).setCanSleep(false)\n      .setAdditionalMassProperties(spec.mass, V(), I, { x: 0, y: 0, z: 0, w: 1 }))\n    const cell = world.createCollider(R.ColliderDesc.cuboid(c.cell.x / 2, c.cell.y / 2, c.cell.z / 2).setTranslation(c.middle.x, c.middle.y, c.middle.z).setDensity(0).setFriction(0.45).setRestitution(0.05).setCollisionGroups(groups(CELL, WORLD | CELL)), body)\n    // People meet the outside of the car: bumper, bonnet, windscreen, roof.\n    const w = k.width / 2 - 0.03, low = 0.2 - spec.comHeight, waist = k.height * 0.6 - spec.comHeight, lip = k.height * 0.48 - spec.comHeight, roof = k.height - spec.comHeight, cowl = -k.nose + k.nose * 0.52\n    const hull = [], both = (y, z, x = w) => hull.push(-x, y, z, x, y, z)\n    both(low, -k.nose + 0.05, w * 0.9); both(lip, -k.nose + 0.02, w * 0.85); both(waist, cowl); both(low, k.tail - 0.05); both(waist, k.tail - 0.05)\n    const lower = world.createCollider(R.ColliderDesc.convexHull(new Float32Array(hull)).setDensity(0).setFriction(0.3).setRestitution(0).setCollisionGroups(groups(SHELL, PERSON)), body)\n    hull.length = 0\n    both(waist - 0.02, cowl, w * 0.92); both(roof, cowl + (roof - waist) * 1.5, w * 0.72); both(roof, k.tail - 0.55, w * 0.72); both(waist - 0.02, k.tail - 0.1, w * 0.92)\n    const upper = world.createCollider(R.ColliderDesc.convexHull(new Float32Array(hull)).setDensity(0).setFriction(0.3).setRestitution(0).setCollisionGroups(groups(SHELL, PERSON)), body)\n    const car = { kind: 'car', card, spec, state, body, cell, shell: [lower, upper], input: { throttle: 0, brake: 0, steer: 0, handbrake: driver ? 0 : 1 }, quiet: 0, hurt: new Set(), jolt: 0 }\n    if (driver) state.occupants.driver = newOccupant({ belted, airbag: card.airbag !== false, door: -1 })\n    for (const x of [cell, lower, upper]) this.owner.set(x.handle, car)\n    if (speed) setSpeed(state, speed)\n    this.cars.push(car)\n    return car\n  }\n  /** Where the car is: centre of mass, speeds and axes. */\n  frame(car) { const { body } = car; return { p: body.translation(), v: body.linvel(), w: body.angvel(), ...axes(body.rotation()) } }\n\n  #cast(from, dir, far, own, mask) {\n    const { R, world } = this\n    const h = world.castRayAndGetNormal(new R.Ray(from, dir), far, true, undefined, groups(CELL, mask), undefined, own)\n    return h && { t: h.timeOfImpact, normal: h.normal, collider: h.collider }\n  }\n  #ground(car, b) {\n    return feelGround(car.state, b, (from, down) => {\n      const far = len(down), h = this.#cast(from, mul(down, 1 / far), far, car.body, WORLD | CELL)\n      if (!h || h.t <= 0) return null\n      const other = h.collider.parent()\n      return { t: h.t, normal: h.normal, surface: this.info.get(h.collider.handle)?.surface ?? surface('Metal'), velocity: other?.isDynamic() ? other.velocityAtPoint(add(from, mul(down, h.t / far))) : undefined }\n    })\n  }\n  #zones(car, b, dt, bodies) {\n    const hits = []\n    car.state.crush.zones.forEach((q, i) => {\n      const a = turn(b, q.axis), into = dot(b.v, a), near = this.cars.some(o => o !== car && len(sub(o.body.translation(), b.p)) < 9)\n      if (into < 0.4 && !near) return\n      const far = q.depth + len(b.v) * dt * 1.5 + 0.05 + (near ? 1.2 : 0)\n      q.columns.forEach((c, j) => {\n        const from = add(b.p, turn(b, c.at)), h = this.#cast(from, a, far, car.body, WORLD | CELL)\n        // Ramps and kerbs belong to the wheels.\n        if (!h || h.normal.y > 0.6 || dot(h.normal, a) > -0.2) return\n        const point = add(from, mul(a, h.t)), other = this.owner.get(h.collider.handle), key = other ?? h.collider.handle\n        let o = bodies.get(key)\n        if (!o) {\n          const parent = h.collider.parent(), loose = parent?.isDynamic(), info = this.info.get(h.collider.handle)\n          o = { id: key, collider: h.collider, parent: loose ? parent : null, velocity: loose ? parent.velocityAtPoint(point) : V(), mass: loose ? parent.mass() : Infinity, strength: info?.strength, points: V(), count: 0 }\n          if (other) {\n            // The faster one of two cars works out the crash for both.\n            const back = { ...o, car: other }, face = this.#facing(other, h.normal)\n            Object.assign(back, { depth: face.depth, base: face.base, rate: face.rate, face })\n            o = back\n          }\n          bodies.set(key, o)\n        }\n        if (o.car && o.car.leads === car) return\n        if (!o.car && h.t > q.depth + len(sub(b.v, o.velocity)) * dt * 1.5 + 0.05) return\n        o.points = add(o.points, point); o.count++\n        hits.push({ zone: i, column: j, point, normal: h.normal, body: o })\n      })\n    })\n    return hits\n  }\n  #facing(car, normal) {\n    const b = axes(car.body.rotation())\n    let best = -2, zone\n    for (const q of car.state.crush.zones) { const f = dot(turn(b, q.axis), normal); if (f > best) { best = f; zone = q } }\n    return zone\n  }\n\n  /** Call right before world.step(). dt has to be the world's time step. */\n  step(dt) {\n    const { world } = this\n    this.time += dt\n    this.#adopt()\n    // Decide once per frame who leads in each pair.\n    for (const car of this.cars) car.leads = null\n    for (const a of this.cars) for (const c of this.cars) {\n      if (a === c) continue\n      const gap = sub(c.body.translation(), a.body.translation()), d = len(gap)\n      if (d < 9 && dot(a.body.linvel(), gap) / d > dot(c.body.linvel(), mul(gap, -1)) / d + (this.cars.indexOf(a) > this.cars.indexOf(c) ? 1e-6 : 0)) a.leads = c\n    }\n    for (const car of this.cars) this.#drive(car, dt)\n    for (const p of this.people) this.#live(p, dt)\n  }\n  #drive(car, dt) {\n    const b = this.frame(car), s = car.state, bodies = new Map()\n    s.water = this.water\n    const idle = !s.occupants.driver && len(b.v) < 0.05 && len(b.w) < 0.05 && !s.outside\n    car.quiet = idle ? car.quiet + dt : 0\n    // A parked car costs nothing until something comes near.\n    const near = () => this.cars.some(o => o !== car && !(o.quiet > 1) && len(sub(o.body.translation(), b.p)) < 8 + len(o.body.linvel()) * 0.4) || this.people.some(p => p.down && len(sub(p.down.parts.LowerTorso.body.translation(), b.p)) < 4)\n    if (car.quiet > 1.5 && !near()) { if (!car.body.isSleeping()) car.body.sleep(); return }\n    const ground = this.#ground(car, b), hits = this.#zones(car, b, dt, bodies), before = s.crush.worst\n    const out = stepCar(s, b, car.input, ground, hits.length ? hits : null, dt)\n    car.body.resetForces(false); car.body.resetTorques(false)\n    // Forces, not impulses: Rapier spreads them over its substeps the same way as gravity.\n    car.body.addForce(out.force, true)\n    car.body.addTorque(out.torque, true)\n    car.jolt = len(V(s.accel.x, 0, s.accel.z)) / 9.81\n    for (const o of bodies.values()) {\n      if (!o.count) continue\n      const at = mul(o.points, 1 / o.count)\n      if (o.broken && !o.parent) this.#topple(o, at, car)\n      if (!o.impulse) continue\n      if (o.car) {\n        const other = o.car, f = mul(o.impulse, 1 / dt), was = other.state.outside, ob = this.frame(other), arm = sub(at, ob.p)\n        other.state.outside = { force: add(was?.force ?? V(), f), torque: add(was?.torque ?? V(), cross(arm, f)) }\n        for (const h of hits) if (h.body === o && h.theirs > 0) {\n          const l = sub(h.point, ob.p), n = mul(h.normal, -1), local = v => V(dot(v, ob.x), dot(v, ob.y), dot(v, ob.z))\n          dent(other.state.crush, local(l), local(n), h.theirs)\n        }\n      } else if (o.parent) o.parent.applyImpulseAtPoint(o.impulse, at, true)\n    }\n    if (s.crush.worst > before + 0.02) this.on('crash', { car, crush: s.crush.worst, g: car.jolt, at: hits[0]?.point ?? b.p })\n    for (const [seat, o] of Object.entries(s.occupants)) {\n      if (o.ejected && !car.hurt.has(seat)) { car.hurt.add(seat); this.on('ejected', { car, seat, velocity: add(b.v, turn(b, o.ejected)), harm: seated(o) }) }\n      else if (o.headG > 25 && o.awake <= 0) { this.on('hurt', { car, seat, harm: seated(o), hic: o.hic, chest: o.chestG }); Object.assign(o, { hic: 0, headG: 0, chestG: 0 }) }\n    }\n  }\n  #topple(o, at, car) {\n    const info = this.info.get(o.collider.handle)\n    if (!info || info.down) return\n    info.down = true\n    const { R, world } = this, old = o.collider, p = old.translation(), q = old.rotation(), mass = info.mass ?? 90\n    const body = world.createRigidBody(R.RigidBodyDesc.dynamic().setTranslation(p.x, p.y, p.z).setRotation(q).setCcdEnabled(true))\n    const desc = new R.ColliderDesc(old.shape).setMass(mass).setFriction(0.6).setCollisionGroups(groups(WORLD, 0xffff))\n    const fresh = world.createCollider(desc, body)\n    this.info.set(fresh.handle, { ...info, strength: undefined })\n    world.removeCollider(old, false)\n    const v = car.body.linvel()\n    body.applyImpulseAtPoint(mul(v, mass * 0.6), at, true)\n    this.on('topple', { body, collider: fresh, info, old: old.handle })\n  }\n\n  /** A person who walks, staggers, falls and gets hurt. */\n  addPerson({ position = V(), angle = 0, height = 1.76, mass = 75, health = 100 } = {}) {\n    const { R, world } = this, h = height\n    const walker = world.createRigidBody(R.RigidBodyDesc.dynamic().setTranslation(position.x, position.y + h / 2, position.z).lockRotations().setLinearDamping(0).setCanSleep(false))\n    const capsule = world.createCollider(R.ColliderDesc.capsule(h / 2 - 0.24, 0.24).setMass(mass).setFriction(0).setRestitution(0).setCollisionGroups(groups(WALKER, WORLD | WALKER | CELL)), walker)\n    const person = { kind: 'person', walker, capsule, height: h, mass, health, want: V(), angle, gait: newGait(), phase: 0, legs: 0, down: null, falling: 0, standing: false, stagger: 0, rising: 0 }\n    this.owner.set(capsule.handle, person)\n    this.people.push(person)\n    return person\n  }\n  #live(p, dt) {\n    if (p.rising > 0) p.rising = Math.max(0, p.rising - dt)\n    if (p.down) return this.#lie(p, dt)\n    const at = p.walker.translation(), v = p.walker.linvel(), foot = this.#cast(at, V(0, -1), p.height / 2 + 0.12, p.walker, WORLD | CELL)\n    // A car about to hit: become a body now, so that the blow meets limbs and not a post.\n    for (const car of this.cars) {\n      const b = this.frame(car), k = car.spec.crush, rel = sub(at, b.p), l = V(dot(rel, b.x), dot(rel, b.y), dot(rel, b.z))\n      const closing = sub(b.v, v), lv = V(dot(closing, b.x), 0, dot(closing, b.z)), ahead = V(l.x - lv.x * dt * 2, l.y, l.z - lv.z * dt * 2)\n      const inside = q => Math.abs(q.x) < k.width / 2 + 0.24 && q.z > -k.nose - 0.24 && q.z < k.tail + 0.24 && Math.abs(q.y) < 1.8\n      if (!inside(ahead) && !inside(l)) continue\n      const speed = len(lv)\n      if (speed < 1.4) {\n        // Slow cars just push people aside.\n        const side = Math.abs(l.x) > k.width / 2 - 0.1 ? mul(b.x, Math.sign(l.x)) : mul(b.z, Math.sign(l.z))\n        if (inside(l)) p.walker.setLinvel(add(mul(side, speed + 0.6), V(0, v.y)), true)\n        continue\n      }\n      const harm = struck(speed)\n      this.fall(p, { velocity: v, stunned: harm.stunned, hit: true })\n      this.#harm(p, harm, { car, speed })\n      return\n    }\n    const flat = V(v.x, 0, v.z)\n    if (foot) {\n      if (!p.standing && p.falling > 4) {\n        const harm = landing(p.falling)\n        if (harm.down) this.fall(p, { velocity: flat, stunned: harm.stunned })\n        this.#harm(p, harm, { speed: p.falling })\n        p.falling = 0; p.standing = true\n        if (p.down) return\n      }\n      p.standing = true; p.falling = 0\n      // A push that the legs did not ask for.\n      const push = len(sub(flat, p.gait.velocity))\n      if (push > 1.5) {\n        const [how, steps] = balance(push, p.height, p.legs)\n        if (how === 'fall') return void this.fall(p, { velocity: v })\n        if (how === 'stagger') p.stagger = steps * 0.32\n        p.gait.velocity = flat\n      }\n      p.stagger = Math.max(0, p.stagger - dt)\n      const grip = Math.min(1, this.info.get(foot.collider.handle)?.surface.grip ?? 1)\n      const [now] = walk(p.gait, p.stagger ? mul(p.gait.velocity, 0.6) : p.rising ? V() : p.want, dt, grip, p.legs)\n      const lift = (p.height / 2 - foot.t) * 12\n      p.walker.setLinvel(V(now.x, clamp(lift, -3, 3), now.z), true)\n      if (len(now) > 0.2) { const goal = Math.atan2(-now.x, -now.z); let d = goal - p.angle; d = Math.atan2(Math.sin(d), Math.cos(d)); p.angle += clamp(d, -7 * dt, 7 * dt) }\n      p.phase += len(now) * dt\n    } else { p.standing = false; p.falling = Math.max(p.falling, -v.y); p.gait.velocity = flat }\n  }\n  #harm(p, harm, by) {\n    if (harm.damage <= 0) return\n    p.health = Math.max(0, p.health - harm.damage)\n    p.legs = Math.max(p.legs, harm.legs)\n    this.on('hurt', { person: p, harm, ...by })\n  }\n\n  /** From standing to a loose body. pose: rotations per bone, relative to the parent, optional. */\n  fall(p, { velocity, stunned = 0.6 } = {}) {\n    if (p.down) return\n    const { R, world } = this, h = p.height, at = p.walker.translation(), base = sub(at, V(0, h / 2)), q0 = heading(p.angle), v = velocity ?? p.walker.linvel()\n    const parts = {}, joints = []\n    const bone = (name, y, x, half, r, share, z = 0) => {\n      const c = add(base, qrot(q0, V(x * h, y * h, z * h)))\n      const body = world.createRigidBody(R.RigidBodyDesc.dynamic().setTranslation(c.x, c.y, c.z).setRotation(q0).setLinvel(v.x, v.y, v.z).setAngularDamping(0.6).setCcdEnabled(true))\n      const shape = half > 0 ? R.ColliderDesc.capsule(half * h, r * h) : R.ColliderDesc.ball(r * h)\n      const col = world.createCollider(shape.setMass(share * p.mass).setFriction(0.62).setRestitution(0).setCollisionGroups(groups(PERSON, WORLD | SHELL | PERSON)), body)\n      this.owner.set(col.handle, p)\n      parts[name] = { body, rest: V(x * h, y * h, z * h) }\n    }\n    bone('LowerTorso', 0.545, 0, 0.02, 0.075, Mass.LowerTorso)\n    bone('UpperTorso', 0.72, 0, 0.055, 0.085, Mass.UpperTorso)\n    bone('Head', 0.935, 0, 0.015, 0.05, Mass.Head)\n    for (const [side, k] of [['Left', -1], ['Right', 1]]) {\n      bone(side + 'UpperArm', 0.735, k * 0.115, 0.065, 0.026, Mass.UpperArm)\n      bone(side + 'LowerArm', 0.55, k * 0.115, 0.075, 0.02, Mass.LowerArm + Mass.Hand)\n      bone(side + 'UpperLeg', 0.4, k * 0.052, 0.085, 0.042, Mass.UpperLeg)\n      bone(side + 'LowerLeg', 0.165, k * 0.052, 0.1, 0.03, Mass.LowerLeg + Mass.Foot)\n    }\n    const joint = (name, a, c, spot) => {\n      const A = parts[a], C = parts[c], s = mul(spot, h), k = Joints[name.replace(/^(Left|Right)/, '')], out = name.startsWith('Left') ? -1 : 1\n      const data = k.bend ? R.JointData.revolute(sub(s, A.rest), sub(s, C.rest), V(1)) : R.JointData.spherical(sub(s, A.rest), sub(s, C.rest))\n      if (k.bend) { data.limitsEnabled = true; data.limits = k.bend.map(d => (d * Math.PI) / 180) }\n      const j = world.createImpulseJoint(data, A.body, C.body, true)\n      j.setContactsEnabled(false)\n      joints.push({ a: A.body, c: C.body, k, out, j })\n    }\n    joint('Waist', 'LowerTorso', 'UpperTorso', V(0, 0.61)); joint('Neck', 'UpperTorso', 'Head', V(0, 0.86))\n    for (const [side, k] of [['Left', -1], ['Right', 1]]) {\n      joint(side + 'Shoulder', 'UpperTorso', side + 'UpperArm', V(k * 0.115, 0.81)); joint(side + 'Elbow', side + 'UpperArm', side + 'LowerArm', V(k * 0.115, 0.63))\n      joint(side + 'Hip', 'LowerTorso', side + 'UpperLeg', V(k * 0.052, 0.52)); joint(side + 'Knee', side + 'UpperLeg', side + 'LowerLeg', V(k * 0.052, 0.285))\n    }\n    p.walker.setEnabled(false)\n    p.down = { parts, joints, since: 0, stunned, still: 0, from: V(at.x, at.y, at.z) }\n    this.known = -1\n  }\n  #lie(p, dt) {\n    const d = p.down\n    d.since += dt\n    const alive = p.health > 0, power = alive ? tone(d.since, d.stunned) : 0.02\n    for (const { a, c, k, out } of d.joints) {\n      const qa = a.rotation(), qc = c.rotation(), rel = qmul(qinv(qa), qc), turnv = qlog(rel), spin = sub(c.angvel(), a.angvel())\n      // Soft tissue brakes every movement, muscles pull back to the middle.\n      // Solved implicitly, and apart for bending and twisting: a forearm weighs little, weighs next\n      // to nothing around its own axis, and would start to shake otherwise.\n      const m = c.mass(), soft = (stiff, damp, heavy) => 1 / (1 + (damp * dt + stiff * dt * dt) / heavy), long = qrot(rel, V(0, -1))\n      const pull = k.strong * power * 1.2, damp = k.slack * (1 + power * 3), local = qrot(qinv(qa), spin), want = add(mul(turnv, -pull), mul(local, -damp))\n      const twist = mul(long, dot(want, long)), swing = sub(want, twist), heavy = 0.4 * m * (0.09 * p.height) ** 2\n      let t = add(mul(swing, soft(pull, damp, heavy)), mul(twist, soft(pull, damp, 0.4 * m * (0.022 * p.height) ** 2)))\n      if (k.cone) {\n        // Neck and waist point up, but the cone works the same either way.\n        const rad = Math.PI / 180, mid = unit(V(out * Math.sin(k.tilt[1] * rad), -1, -Math.sin(k.tilt[0] * rad))), off = Math.acos(clamp(dot(long, mid), -1, 1)) - k.cone * rad\n        const axis = cross(long, mid), l = len(axis)\n        if (off > 0 && l > 1e-4) { const n = mul(axis, 1 / l), stiff = k.strong * 6, d = k.strong * 0.12; t = add(t, mul(n, (stiff * Math.min(off, 0.4) - d * Math.min(0, dot(local, n))) * soft(stiff, d, heavy))) }\n      }\n      const world = mul(qrot(qa, t), dt)\n      c.applyTorqueImpulse(world, true); a.applyTorqueImpulse(mul(world, -1), true)\n    }\n    const hip = d.parts.LowerTorso.body, v = len(hip.linvel())\n    d.still = v < 0.25 ? d.still + dt : 0\n    if (alive && d.still > 0.6 && d.since > d.stunned + 1.2) this.rise(p)\n  }\n  rise(p) {\n    const d = p.down, hip = d.parts.LowerTorso.body.translation(), chest = d.parts.UpperTorso.body.translation(), g = this.#cast(add(hip, V(0, 0.4)), V(0, -1), 3, undefined, WORLD), y = g ? hip.y + 0.4 - g.t : hip.y\n    p.angle = Math.atan2(-(chest.x - hip.x), -(chest.z - hip.z))\n    this.#clear(p)\n    p.walker.setEnabled(true); p.walker.setTranslation(V(hip.x, y + p.height / 2 + 0.02, hip.z), true); p.walker.setLinvel(V(), true)\n    p.gait = newGait(); p.rising = 1.4; p.falling = 0; p.standing = true\n  }\n  #clear(p) {\n    for (const { body } of Object.values(p.down.parts)) { for (let i = 0; i < body.numColliders(); i++) this.owner.delete(body.collider(i).handle); this.world.removeRigidBody(body) }\n    p.down = null\n  }\n  remove(x) {\n    if (x.kind === 'car') { for (const c of [x.cell, ...x.shell]) this.owner.delete(c.handle); this.world.removeRigidBody(x.body); this.cars = this.cars.filter(c => c !== x) }\n    else { if (x.down) this.#clear(x); this.owner.delete(x.capsule.handle); this.world.removeRigidBody(x.walker); this.people = this.people.filter(c => c !== x) }\n  }\n}\n", "shape.js": "// Small tools for building smooth meshes: a grid over a surface, cut cleanly along drawn outlines.\nexport const mix = (a, b, t) => a + (b - a) * t\nexport const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t) }\n/** A curve through points [x, y] without overshoot. */\nexport function line(points) {\n  const n = points.length, d = [], m = []\n  for (let i = 0; i < n - 1; i++) d.push((points[i + 1][1] - points[i][1]) / (points[i + 1][0] - points[i][0]))\n  for (let i = 0; i < n; i++) m.push(i === 0 ? d[0] : i === n - 1 ? d[n - 2] : d[i - 1] * d[i] <= 0 ? 0 : (2 * d[i - 1] * d[i]) / (d[i - 1] + d[i]))\n  return x => {\n    if (x <= points[0][0]) return points[0][1]\n    if (x >= points[n - 1][0]) return points[n - 1][1]\n    let i = 0\n    while (x > points[i + 1][0]) i++\n    const h = points[i + 1][0] - points[i][0], t = (x - points[i][0]) / h, t2 = t * t, t3 = t2 * t\n    return (2 * t3 - 3 * t2 + 1) * points[i][1] + (t3 - 2 * t2 + t) * h * m[i] + (-2 * t3 + 3 * t2) * points[i + 1][1] + (t3 - t2) * h * m[i + 1]\n  }\n}\n/** Distance to a rounded box, negative inside. */\nexport const box = (x, y, cx, cy, hx, hy, r) => { const a = Math.abs(x - cx) - hx + r, b = Math.abs(y - cy) - hy + r; return Math.hypot(Math.max(a, 0), Math.max(b, 0)) + Math.min(Math.max(a, b), 0) - r }\n/** Distance to a polygon with rounded corners, negative inside. */\nexport function poly(x, y, p, r = 0) {\n  let d = Infinity, s = 1\n  for (let i = 0, j = p.length - 1; i < p.length; j = i++) {\n    const [ax, ay] = p[i], [bx, by] = p[j], ex = bx - ax, ey = by - ay, wx = x - ax, wy = y - ay, t = Math.min(1, Math.max(0, (wx * ex + wy * ey) / (ex * ex + ey * ey)))\n    d = Math.min(d, (wx - ex * t) ** 2 + (wy - ey * t) ** 2)\n    if ((ay > y) !== (by > y) && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) s = -s\n  }\n  return s * Math.sqrt(d) - r\n}\n\nexport class Mesh {\n  constructor(name, material) { this.name = name; this.material = material; this.position = []; this.normal = []; this.index = [] }\n  vertex(p, n) { this.position.push(p[0], p[1], p[2]); this.normal.push(n[0], n[1], n[2]); return this.position.length / 3 - 1 }\n  get triangles() { return this.index.length / 3 }\n}\nexport class Kit {\n  constructor() { this.meshes = new Map() }\n  get(name, material) { const k = name + '/' + material; if (!this.meshes.has(k)) this.meshes.set(k, new Mesh(name, material)); return this.meshes.get(k) }\n  list() { return [...this.meshes.values()].filter(m => m.index.length) }\n}\nconst cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]\nconst sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]\nexport const norm = a => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l] }\nexport { cross as cross3, sub as sub3 }\n\n/**\n * A grid over S(u, v), which returns [x, y, z]. us and vs are the grid lines. cuts are functions\n * (point, u, v) => distance in metres. Triangles are split along them, so edges are clean on any\n * grid. pick(point, u, v) names the material of a face or returns null to leave a hole.\n */\nexport function sheet(kit, name, S, us, vs, { cuts = [], pick, flip = false, round = false, lift = 0 }) {\n  const nu = us.length, nv = vs.length, P = [], UV = [], step = (l, i) => l[Math.min(i + 1, l.length - 1)] - l[Math.max(i - 1, 0)], E = []\n  const point = (u, v, eu, ev) => { UV.push([u, v]); E.push([eu, ev]); return P.push(S(u, v)) - 1 }\n  for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) point(us[i], vs[j], step(us, i) * 0.12, step(vs, j) * 0.12)\n  let tris = []\n  for (let i = 0; i < nu - 1; i++) for (let j = 0; j < nv - 1; j++) { const a = i * nv + j, b = a + nv; tris.push([a, b, b + 1], [a, b + 1, a + 1]) }\n  for (const cut of cuts) {\n    const D = [], at = k => (D[k] ??= (d => (Math.abs(d) < 2e-5 ? 0 : d))(cut(P[k], ...UV[k]))), made = new Map(), next = []\n    const middle = (a, b) => {\n      if (a > b) [a, b] = [b, a]\n      const key = a * 1e6 + b\n      if (made.has(key)) return made.get(key)\n      let lo = 0, hi = 1, dl = at(a), dh = at(b), t = 0.5\n      const [A, B] = [UV[a], UV[b]], go = t => [mix(A[0], B[0], t), mix(A[1], B[1], t)]\n      for (let k = 0; k < 5; k++) { t = clampHalf(dl / (dl - dh)) * (hi - lo) + lo; const [u, v] = go(t), d = cut(S(u, v), u, v); if (Math.abs(d) < 1e-4) break; if (d < 0 === dl < 0) { lo = t; dl = d } else { hi = t; dh = d } }\n      const k = point(...go(t), E[a][0], E[a][1])\n      D[k] = 0; made.set(key, k)\n      return k\n    }\n    for (const t of tris) {\n      const d = t.map(at), low = d.filter(x => x < 0).length, high = d.filter(x => x > 0).length\n      if (!low || !high) { next.push(t); continue }\n      // Turn the triangle until the corner that stands alone comes first.\n      const lone = low === 1 && high === 2 ? d.findIndex(x => x < 0) : high === 1 && low === 2 ? d.findIndex(x => x > 0) : d.findIndex(x => x === 0), [a, b, c] = [t[lone], t[(lone + 1) % 3], t[(lone + 2) % 3]]\n      if (low + high === 2) { const m = middle(b, c); next.push([a, b, m], [a, m, c]) } else { const m = middle(a, b), n = middle(a, c); next.push([a, m, n], [m, b, c], [m, c, n]) }\n    }\n    tris = next\n  }\n  const last = [us[nu - 1], vs[nv - 1]], normalAt = k => {\n    const [u, v] = UV[k], [eu, ev] = E[k], lo = round ? -Infinity : us[0], hi = round ? Infinity : last[0]\n    const n = norm(cross(sub(S(Math.min(u + eu, hi), v), S(Math.max(u - eu, lo), v)), sub(S(u, Math.min(v + ev, last[1])), S(u, Math.max(v - ev, vs[0])))))\n    return flip ? n.map(x => -x) : n\n  }\n  const N = [], maps = new Map(), put = (mesh, k) => {\n    let m = maps.get(mesh)\n    if (!m) maps.set(mesh, (m = new Map()))\n    if (!m.has(k)) { const n = (N[k] ??= normalAt(k)); m.set(k, mesh.vertex(lift ? P[k].map((x, q) => x + n[q] * lift) : P[k], n)) }\n    return m.get(k)\n  }\n  for (const [a, b, c] of tris) {\n    const u = (UV[a][0] + UV[b][0] + UV[c][0]) / 3, v = (UV[a][1] + UV[b][1] + UV[c][1]) / 3, m = pick(S(u, v), u, v)\n    if (!m || Math.hypot(...cross(sub(P[b], P[a]), sub(P[c], P[a]))) < 1e-9) continue\n    const mesh = kit.get(name, m), t = [put(mesh, a), put(mesh, b), put(mesh, c)]\n    mesh.index.push(...(flip ? [t[0], t[2], t[1]] : t))\n  }\n}\nconst clampHalf = t => (t > 0.05 && t < 0.95 ? t : 0.5)\n/** A strip along a path on a surface, for gaps between panels and for trim. */\nexport function ribbon(kit, name, material, path, normals, width, lift = 0.0015) {\n  const mesh = kit.get(name, material), ids = []\n  path.forEach((p, i) => {\n    const t = norm(sub(path[Math.min(i + 1, path.length - 1)], path[Math.max(i - 1, 0)])), n = norm(normals[i]), s = norm(cross(t, n)), h = width / 2\n    ids.push([mesh.vertex(p.map((x, q) => x + s[q] * h + n[q] * lift), n), mesh.vertex(p.map((x, q) => x - s[q] * h + n[q] * lift), n)])\n  })\n  for (let i = 0; i < ids.length - 1; i++) mesh.index.push(ids[i][0], ids[i + 1][0], ids[i][1], ids[i + 1][0], ids[i + 1][1], ids[i][1])\n}\n/** Turns a profile [[radius, along], ...] around the x axis. */\nexport function lathe(kit, name, material, profile, steps, at = [0, 0, 0], side = 1) {\n  const mesh = kit.get(name, material), n = profile.length, rows = []\n  for (let i = 0; i <= steps; i++) {\n    const a = (i / steps) * 2 * Math.PI, c = Math.cos(a), s = Math.sin(a), row = []\n    for (let j = 0; j < n; j++) {\n      const p = profile[Math.max(j - 1, 0)], q = profile[Math.min(j + 1, n - 1)], tr = q[0] - p[0], tx = q[1] - p[1], l = Math.hypot(tr, tx) || 1\n      row.push(mesh.vertex([at[0] + side * profile[j][1], at[1] + profile[j][0] * c, at[2] + profile[j][0] * s], [side * (-tr / l), (tx / l) * c, (tx / l) * s]))\n    }\n    rows.push(row)\n  }\n  for (let i = 0; i < steps; i++) for (let j = 0; j < n - 1; j++) { const [a, b, c, d] = [rows[i][j], rows[i + 1][j], rows[i + 1][j + 1], rows[i][j + 1]]; mesh.index.push(...(side > 0 ? [a, b, c, a, c, d] : [a, c, b, a, d, c])) }\n}\n/** A box with bevelled edges. axes are three [x, y, z] directions, default the usual ones. */\nexport function block(kit, name, material, at, size, bevel = 0.01, axes = [[1, 0, 0], [0, 1, 0], [0, 0, 1]]) {\n  const mesh = kit.get(name, material), h = size.map(s => s / 2), e = Math.min(bevel, ...h.map(x => x * 0.9))\n  const at3 = (l, n) => mesh.vertex([0, 1, 2].map(q => at[q] + axes[0][q] * l[0] + axes[1][q] * l[1] + axes[2][q] * l[2]), norm([0, 1, 2].map(q => axes[0][q] * n[0] + axes[1][q] * n[1] + axes[2][q] * n[2])))\n  const corner = {}\n  for (const a of [-1, 1]) for (const b of [-1, 1]) for (const c of [-1, 1]) for (const q of [0, 1, 2]) {\n    const s = [a, b, c], l = s.map((x, i) => x * (i === q ? h[i] : h[i] - e)), n = s.map((x, i) => (i === q ? x : x * 0.25))\n    corner[[a, b, c, q]] = at3(l, n)\n  }\n  const tri = (p, q, r) => mesh.index.push(p, q, r), quad = (a, b, c, d) => { tri(a, b, c); tri(a, c, d) }\n  for (const q of [0, 1, 2]) for (const s of [-1, 1]) {\n    const i = (q + 1) % 3, j = (q + 2) % 3, k = (x, y) => { const v = []; v[q] = s; v[i] = x; v[j] = y; return corner[[...v, q]] }\n    s > 0 ? quad(k(-1, -1), k(1, -1), k(1, 1), k(-1, 1)) : quad(k(-1, -1), k(-1, 1), k(1, 1), k(1, -1))\n    // Edges between this face and the next one.\n    for (const t of [-1, 1]) { const m = (z, w) => { const v = []; v[q] = s; v[i] = t; v[j] = z; return corner[[...v, w]] }; s * t > 0 ? quad(m(-1, q), m(-1, i), m(1, i), m(1, q)) : quad(m(-1, q), m(1, q), m(1, i), m(-1, i)) }\n  }\n  for (const a of [-1, 1]) for (const b of [-1, 1]) for (const c of [-1, 1]) { const [x, y, z] = [0, 1, 2].map(q => corner[[a, b, c, q]]); a * b * c > 0 ? tri(x, y, z) : tri(x, z, y) }\n}\n/** A box with fully rounded sides. power 2 is an egg, 6 almost a box. */\nexport function blob(kit, name, material, at, size, power = 4, steps = 14, axes = [[1, 0, 0], [0, 1, 0], [0, 0, 1]]) {\n  const mesh = kit.get(name, material), rows = [], h = size.map(s => s / 2)\n  for (let i = 0; i <= steps; i++) {\n    const row = [], f = (i / steps) * Math.PI\n    for (let j = 0; j <= steps * 2; j++) {\n      const g = (j / (steps * 2)) * 2 * Math.PI, d = [Math.sin(f) * Math.cos(g), Math.cos(f), Math.sin(f) * Math.sin(g)], q = d.reduce((s, x) => s + Math.abs(x) ** power, 0) ** (-1 / power)\n      const l = d.map((x, k) => x * q * h[k]), n = d.map((x, k) => (Math.sign(x) * Math.abs(x * q) ** (power - 1)) / h[k])\n      row.push(mesh.vertex([0, 1, 2].map(k => at[k] + axes[0][k] * l[0] + axes[1][k] * l[1] + axes[2][k] * l[2]), norm([0, 1, 2].map(k => axes[0][k] * n[0] + axes[1][k] * n[1] + axes[2][k] * n[2]))))\n    }\n    rows.push(row)\n  }\n  for (let i = 0; i < steps; i++) for (let j = 0; j < steps * 2; j++) { const [a, b, c, d] = [rows[i][j], rows[i + 1][j], rows[i + 1][j + 1], rows[i][j + 1]]; mesh.index.push(a, c, b, a, d, c) }\n}\n", "sound.js": "// Engine, tyres and impacts from the physics itself. No sound files.\nexport class CarSound {\n  constructor(context = new AudioContext()) {\n    const a = (this.context = context), n = a.createBuffer(1, a.sampleRate * 2, a.sampleRate), d = n.getChannelData(0)\n    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1\n    this.noise = n; this.out = a.createGain(); this.out.gain.value = 0.5; this.out.connect(a.destination)\n    const node = (type, f, q = 1) => { const b = a.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; return b }\n    this.tone = node('lowpass', 500, 0.7); this.engine = a.createGain(); this.engine.gain.value = 0; this.tone.connect(this.engine).connect(this.out)\n    this.voices = [[0.5, 'sawtooth', 0.35], [1, 'sawtooth', 0.5], [2, 'square', 0.12], [1.503, 'triangle', 0.25]].map(([k, type, g]) => { const o = a.createOscillator(), v = a.createGain(); o.type = type; v.gain.value = g; o.connect(v).connect(this.tone); o.start(); return [k, o] })\n    const loop = (filter, to) => { const s = a.createBufferSource(); s.buffer = n; s.loop = true; s.connect(filter).connect(to).connect(this.out); s.start() }\n    this.skid = a.createGain(); this.skid.gain.value = 0; loop((this.squeal = node('bandpass', 900, 5)), this.skid)\n    this.wind = a.createGain(); this.wind.gain.value = 0; loop(node('lowpass', 420, 0.5), this.wind)\n  }\n  update(state, speed) {\n    const t = this.context.currentTime, set = (p, v) => p.setTargetAtTime(v, t, 0.04), fire = (Math.max(state.rpm, 300) / 60) * 2\n    for (const [k, o] of this.voices) set(o.frequency, fire * k)\n    set(this.tone.frequency, 260 + state.rpm * 0.16 + state.throttle * 1100); set(this.engine.gain, state.alive ? 0.1 + state.throttle * 0.17 : 0)\n    const slip = Math.min(1, Math.max(0, state.skid)); set(this.skid.gain, slip * 0.32); set(this.squeal.frequency, 760 + speed * 9); set(this.wind.gain, Math.min(0.4, (speed / 45) ** 2 * 0.5))\n  }\n  /** strength 0..1 */\n  crash(strength) {\n    const a = this.context, t = a.currentTime\n    for (const [type, f, g, long] of [['lowpass', 170, 2.2, 0.35], ['bandpass', 1300, 0.9, 0.28], ['highpass', 4200, 0.35, 0.8]]) { const s = a.createBufferSource(), b = a.createBiquadFilter(), v = a.createGain(); s.buffer = this.noise; b.type = type; b.frequency.value = f; v.gain.setValueAtTime(g * strength, t); v.gain.exponentialRampToValueAtTime(0.001, t + long); s.connect(b).connect(v).connect(this.out); s.start(t, Math.random()); s.stop(t + long) }\n  }\n}\n", "spec.js": "// The JavaScript twin of kit/Spec.luau: from the numbers of a data sheet to a whole car.\nimport { V, clamp } from './vec.js'\n\nconst G = 9.81, RPM = 9.5493\nfunction tyre(size) {\n  const m = /^(\\d+)\\/(\\d+)\\s*[ZR]+\\s*(\\d+)$/.exec(size)\n  if (!m) throw new Error(`Write the tyre size like 225/45 R17, not \"${size}\".`)\n  const width = m[1] / 1000\n  return [m[3] * 0.0127 + (width * m[2]) / 100, width]\n}\nfunction curve(k) {\n  if (k.torqueCurve) return k.torqueCurve\n  const red = k.redline, watts = k.kw * 1000, full = (watts / k.nm) * RPM\n  if (k.electric) return [[1, k.nm], [full, k.nm], ...[1, 2, 3, 4, 5, 6].map(i => { const n = full + ((red - full) * i) / 6; return [n, ((watts * (1 - (0.1 * i) / 6)) / n) * RPM] })]\n  const at = k.powerAt ?? red * 0.88\n  if (k.turbo) {\n    const from = Math.max(k.idle * 1.8, 1500), top = Math.max(at, full + 100)\n    return [[k.idle, k.nm * 0.5], [from, k.nm], [Math.max(from + 200, Math.min(full, at)), k.nm], [top, (watts / top) * RPM], [red, (watts / red) * RPM * 0.92]]\n  }\n  const peak = k.torqueAt ?? red * 0.62\n  return [[k.idle, k.nm * 0.66], [peak * 0.55, k.nm * 0.88], [peak, k.nm], [at, (watts / at) * RPM], [red, (watts / red) * RPM * 0.9]]\n}\nconst limits = { mass: [300, 40000], wheelbase: [1.4, 7], track: [0.9, 2.6], length: [2, 13], width: [1.1, 2.6], height: [0.9, 4], kw: [5, 1500], nm: [20, 3000], redline: [1500, 25000], final: [0.5, 20] }\n/** What is wrong with a card, or null. */\nexport function checkCard(k) {\n  if (typeof k?.tyre !== 'string') return 'tyre is missing or not a string.'\n  if (!Array.isArray(k.gears) || !k.gears.length) return 'A car needs at least one gear.'\n  for (const [name, [lo, hi]] of Object.entries(limits)) if (!(typeof k[name] === 'number' && k[name] >= lo && k[name] <= hi)) return `${name} is ${k[name]}. It has to lie between ${lo} and ${hi}. Lengths are in metres, mass in kilograms.`\n  if (k.wheelbase >= k.length) return 'The wheelbase has to be shorter than the car.'\n  if (k.drive !== undefined && !['fwd', 'rwd', 'awd'].includes(k.drive)) return 'drive is fwd, rwd or awd.'\n  return null\n}\nexport function deriveSpec(k) {\n  const problem = checkCard(k)\n  if (problem) throw new Error(`${k?.name ?? 'Car'}: ${problem}`)\n  const [radius, width] = tyre(k.tyre), share = k.front ?? 0.55, L = k.wheelbase, up = k.comHeight ?? clamp(k.height * 0.37, 0.4, 1.4)\n  const zf = -L * (1 - share), zr = L * share, m = k.mass, hub = 32 + 20 * radius, grip = k.grip ?? 1.02, travel = k.travel ?? 0.09, electric = k.electric === true\n  const stiffness = k.tyreStiffness ?? 230e3, drive = k.drive ?? 'fwd'\n  const axle = front => {\n    const load = (m * G * (front ? share : 1 - share)) / 2, hz = (k.ride ?? 1.35) * (front ? 1 : 1.12), sprung = load / G - hub, spring = sprung * (2 * Math.PI * hz) ** 2, critical = 2 * Math.sqrt(spring * sprung), rest = 0.45\n    return {\n      track: k.track, z: front ? zf : zr, mount: radius - load / stiffness - up + rest, rest, free: rest + (sprung * G) / spring, longest: rest + travel, shortest: rest - travel, spring, bump: critical * 0.24, rebound: critical * 0.42,\n      bar: spring * (front ? k.barFront ?? 0.55 : k.barRear ?? (drive === 'fwd' ? 0.7 : 0.3)), load, camber: 0.012, link: 0.12 * up, brake: 0\n    }\n  }\n  const front = axle(true), rear = axle(false), shift = (m * G * 1.1 * up) / L / 2\n  front.brake = (front.load + shift) * grip * 1.35 * radius\n  rear.brake = Math.max(rear.load - shift, rear.load * 0.3) * grip * 1.35 * radius\n  const split = drive === 'fwd' ? 1 : drive === 'rwd' ? 0 : k.split ?? 0.4, torque = curve(k), peak = Math.max(...torque.map(t => t[1])), lsd = k.lsd ?? 0, locks = []\n  if (split > 0) locks.push([0, 1, 15, drive === 'fwd' ? lsd : lsd * 0.5])\n  if (split < 1) locks.push([2, 3, 15, lsd])\n  if (drive === 'awd') locks.push([0, 2, 60, 0.12], [1, 3, 60, 0.12])\n  const v56 = 56 / 3.6, zone = (depth, at, start) => { const base = start * m * G; return { depth, base, rate: Math.max(2e5, (2 * (0.5 * m * v56 * v56 - base * at)) / (at * at)) } }\n  const overhang = k.overhang ?? (k.length - L) * 0.47, size = Math.min(k.length / 4.3, 1.2)\n  return {\n    name: k.name ?? 'Car', card: k, mass: m, wheelbase: L, comHeight: up, inertia: V(0.92 * m * zr * -zf * 1.02, m * zr * -zf * 1.02, m * (0.335 * k.width) ** 2), size: V(k.width, k.height, k.length), axles: { front, rear },\n    tire: { radius, width, grip, slipX: 0.1, slipY: 0.135, sense: 0.09, side: k.gripSide ?? 0.86, load: (m * G) / 4, stiffness, pressure: 230, mass: hub, inertia: 0.75 * (hub * 0.5) * radius * radius },\n    engine: {\n      torque, peak, idle: electric ? 0 : k.idle ?? 800, redline: k.redline, launch: k.launch ?? (k.turbo ? 2300 : k.redline * 0.42), inertia: electric ? 0.06 : 0.11 + 0.0002 * peak,\n      drag: electric ? [peak * 0.12, 0] : [8 + peak * 0.03, 0.0045 * (peak / 200)], lag: k.turbo ? 0.35 : 0, scale: k.scale ?? 1\n    },\n    gears: { ratios: k.gears, final: k.final, reverse: k.reverse ?? k.gears[0] * 0.95, shift: k.gears.length === 1 ? 0 : k.shift ?? 0.2, efficiency: k.efficiency ?? (drive === 'awd' ? 0.9 : 0.93) },\n    locks, driven: [split / 2, split / 2, (1 - split) / 2, (1 - split) / 2], brakes: { hand: rear.load * 1.25 * grip * radius },\n    steer: { lock: ((k.lock ?? 35) * Math.PI) / 180, rate: ((k.steerRate ?? 80) * Math.PI) / 180, assist: k.assist ?? 0.55, ackermann: 0.8, calm: 27 },\n    aero: { drag: (k.cd ?? 0.31) * (k.area ?? 0.83 * k.width * k.height), front: k.liftFront ?? 0.05, rear: k.liftRear ?? 0.08 }, aids: { abs: k.abs !== false, tc: k.tc !== false, esc: k.esc !== false },\n    crush: {\n      width: k.width, height: k.height, nose: -zf + overhang, tail: k.length - L - overhang + zr, low: 0.5 - up, high: 0.82 - up, cellUp: 0.18 + k.height * 0.31 - up + 0.05,\n      front: zone((k.crushFront ?? 0.9) * size, k.crush56 ?? 0.6, 7), rear: zone(0.75 * size, 0.65, 5), side: { depth: 0.24, base: 9 * m * G, rate: 1.1e6 }\n    }\n  }\n}\n", "three.js": "// Draws crashsmith cars with three.js: materials, daylight, wheels, lamps and dents.\n// three is handed in, so your game keeps its own copy: const look = new Look(THREE)\nimport { carModel } from './carmodel.js'\nimport { bend } from './crush.js'\nimport { personModel, BONES, stride, place, loose, blend } from './person.js'\n\nexport class Look {\n  constructor(THREE, { detail = 1 } = {}) {\n    this.T = THREE; this.detail = detail; this.models = new Map(); this.paints = new Map()\n    const S = o => new THREE.MeshStandardMaterial(o), P = o => new THREE.MeshPhysicalMaterial(o), B = color => new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide })\n    this.material = {\n      glass: P({ color: '#0b1013', roughness: 0.04, transparent: true, opacity: 0.7, side: THREE.DoubleSide }), broken: P({ color: '#c9d6d8', roughness: 0.55, transparent: true, opacity: 0.55, side: THREE.DoubleSide }),\n      black: S({ color: '#08080a', roughness: 0.32 }), trim: S({ color: '#141517', roughness: 0.8 }), gap: B('#040404'), under: B('#060607'), mesh: S({ color: '#050506', roughness: 0.7 }),\n      bowl: S({ color: '#1d2023', metalness: 0.7, roughness: 0.3 }), cover: P({ color: '#ffffff', roughness: 0.02, transparent: true, opacity: 0.14 }), light: S({ color: '#ffffff', emissive: '#eaf3ff', emissiveIntensity: 1.7 }),\n      beam: S({ color: '#dfe8ee', metalness: 0.7, roughness: 0.12, emissive: '#aab4c0', emissiveIntensity: 0.4 }), red: P({ color: '#4c0407', roughness: 0.14, clearcoat: 1 }), glow: S({ color: '#ff2a22', emissive: '#ff1610', emissiveIntensity: 0.9 }),\n      chrome: S({ color: '#d5d8dd', metalness: 1, roughness: 0.1 }), plate: S({ color: '#ececea', roughness: 0.5 }), eu: S({ color: '#123a9c', roughness: 0.5 }), cloth: S({ color: '#222326', roughness: 0.96 }),\n      rubber: S({ color: '#111112', roughness: 0.9 }), groove: B('#030303'), alloy: S({ color: '#aeb2b7', metalness: 0.92, roughness: 0.27 }), disc: S({ color: '#74777a', metalness: 0.9, roughness: 0.42 })\n    }\n  }\n  paint(color, flake = 0.45) {\n    const key = color + flake\n    if (!this.paints.has(key)) this.paints.set(key, new this.T.MeshPhysicalMaterial({ color, metalness: flake, roughness: 0.38, clearcoat: 1, clearcoatRoughness: 0.03, side: this.T.DoubleSide }))\n    return this.paints.get(key)\n  }\n  geometry(m) {\n    const g = new this.T.BufferGeometry()\n    g.setAttribute('position', new this.T.Float32BufferAttribute(m.position, 3)); g.setAttribute('normal', new this.T.Float32BufferAttribute(m.normal, 3)); g.setIndex(m.index)\n    return g\n  }\n  /** Geometry is made once for each data sheet and shared by every car that uses it, until one is dented. */\n  model(spec, detail = this.detail) {\n    const card = spec.card, key = card.name + '/' + detail\n    if (!this.models.has(key)) { const m = carModel(spec, { detail }), pack = l => l.map(q => ({ name: q.name, material: q.material, geometry: this.geometry(q) })); this.models.set(key, { body: pack(m.meshes), wheel: pack(m.wheel) }) }\n    return this.models.get(key)\n  }\n  car(spec, { color = '#8e1b1d', flake, detail } = {}) { return new CarView(this, spec, this.paint(color, flake), detail) }\n  /** A clear or grey sky to light the scene with. Returns { texture, sun } where sun is a direction. */\n  sky(renderer, { elevation = 32, heading = 140, cloud = 0.25 } = {}) {\n    const T = this.T, w = 512, h = 256, data = new Float32Array(w * h * 4), e = (elevation * Math.PI) / 180, a = (heading * Math.PI) / 180, sun = new T.Vector3(Math.cos(e) * Math.sin(a), Math.sin(e), Math.cos(e) * Math.cos(a))\n    const noise = (x, y) => { let s = 0, k = 0.5; for (let o = 0; o < 5; o++) { const q = 2 ** o * 3; s += k * (0.5 + 0.5 * Math.sin(x * q + Math.sin(y * q * 1.7 + o * 1.9) * 1.6) * Math.cos(y * q * 1.3 + Math.sin(x * q * 0.8 + o) * 1.4)); k /= 2 } return s }\n    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {\n      const v = (0.5 - (j + 0.5) / h) * Math.PI, u = ((i + 0.5) / w - 0.5) * 2 * Math.PI, d = [Math.cos(v) * Math.cos(u), Math.sin(v), Math.cos(v) * Math.sin(u)], near = d[0] * sun.x + d[1] * sun.y + d[2] * sun.z, up = Math.max(0, d[1]), o = (j * w + i) * 4\n      const haze = Math.exp(-up * 5), glow = Math.max(0, near) ** 12 * 0.5 + Math.max(0, near) ** 300 * 6\n      let c = [0.24 + 0.56 * haze + glow, 0.4 + 0.44 * haze + glow * 0.9, 0.68 + 0.22 * haze + glow * 0.72]\n      if (d[1] > 0) { const t = 1 / (up + 0.16), m = Math.min(1, Math.max(0, (noise(d[0] * t * 0.55, d[2] * t * 0.55) - (0.72 - cloud * 0.62)) * 4)) * Math.min(1, up * 7), l = 0.86 + 0.4 * Math.max(0, near); c = c.map((x, k) => x + (l * [1, 1, 1.02][k] - x) * m * 0.88) }\n      else { const g = Math.min(1, -d[1] * 9); c = c.map((x, k) => x + ([0.2, 0.2, 0.195][k] - x) * g) }\n      data[o] = c[0]; data[o + 1] = c[1]; data[o + 2] = c[2]; data[o + 3] = 1\n    }\n    const flat = new T.DataTexture(data, w, h, T.RGBAFormat, T.FloatType)\n    flat.mapping = T.EquirectangularReflectionMapping; flat.magFilter = flat.minFilter = T.LinearFilter; flat.flipY = false; flat.wrapS = T.RepeatWrapping; flat.colorSpace = T.LinearSRGBColorSpace; flat.needsUpdate = true\n    const flip = new Float32Array(data.length)\n    for (let j = 0; j < h; j++) flip.set(data.subarray(j * w * 4, (j + 1) * w * 4), (h - 1 - j) * w * 4)\n    flat.image.data = flip\n    const maker = new T.PMREMGenerator(renderer), texture = maker.fromEquirectangular(flat).texture\n    maker.dispose()\n    return { texture, background: flat, sun }\n  }\n}\n\n/** One car on screen. Call update(car.state, position, rotation) once a frame. */\nexport class CarView {\n  constructor(look, spec, paint, detail) {\n    const T = look.T, m = look.model(spec, detail)\n    this.look = look; this.spec = spec; this.group = new T.Group(); this.body = []; this.wheels = []; this.seen = 0\n    const add = (list, to, own) => { for (const q of list) { const x = new T.Mesh(q.geometry, q.material === 'paint' ? paint : look.material[q.material]); x.name = q.name; x.castShadow = !['glass', 'cover', 'gap', 'groove'].includes(q.material); x.receiveShadow = true; to.add(x); if (own) this.body.push({ mesh: x, material: q.material, rest: q.geometry }) } }\n    add(m.body, this.group, true)\n    this.lamps = { rear: this.own('glow'), front: this.own('beam') }\n    for (const axle of ['front', 'rear']) for (const side of [-1, 1]) {\n      const turn = new T.Group(), roll = new T.Group()\n      turn.position.set((side * spec.axles[axle].track) / 2, spec.tire.radius - spec.comHeight, spec.axles[axle].z); if (side < 0) turn.rotation.y = Math.PI\n      add(m.wheel, roll)\n      turn.add(roll); this.group.add(turn); this.wheels.push({ turn, roll, side })\n    }\n  }\n  own(material) { const part = this.body.find(b => b.material === material); if (!part) return null; part.mesh.material = part.mesh.material.clone(); return part.mesh.material }\n  update(state, position, rotation, input = {}) {\n    const g = this.group, s = this.spec\n    if (position) g.position.set(position.x, position.y, position.z)\n    if (rotation) g.quaternion.set(rotation.x, rotation.y, rotation.z, rotation.w)\n    state.wheels.forEach((w, i) => { const v = this.wheels[i]; v.turn.position.y = w.mount.y - w.reach; v.turn.rotation.y = (v.side < 0 ? Math.PI : 0) - w.angle; v.roll.rotation.x = (v.side < 0 ? 1 : -1) * w.turn })\n    if (this.lamps.rear) this.lamps.rear.emissiveIntensity = input.brake > 0.05 ? 4.5 : 0.9\n    if (this.lamps.front) this.lamps.front.emissiveIntensity = input.lights ? 3 : 0.4\n    this.dent(state.crush)\n  }\n  /** Tell it how far the camera is, and it leaves out what cannot be seen from there. */\n  from(distance) {\n    const far = distance > 38\n    if (far === this.far) return\n    this.far = far\n    this.group.traverse(o => { if (o.isMesh) o.visible = !far || !['inside', 'steering', 'under', 'brake', 'grille'].includes(o.name) })\n  }\n  /** Bends the bodywork. Does nothing while the crush zones have not changed. */\n  dent(crush) {\n    let mark = 0\n    for (const z of crush.zones) for (const c of z.columns) mark += c.bent\n    if (Math.abs(mark - this.seen) < 0.004) return\n    this.seen = mark\n    const q = { x: 0, y: 0, z: 0 }\n    for (const part of this.body) {\n      if (part.mesh.geometry === part.rest) part.mesh.geometry = part.rest.clone()\n      const from = part.rest.attributes.position.array, to = part.mesh.geometry.attributes.position, a = to.array\n      for (let i = 0; i < a.length; i += 3) { q.x = from[i]; q.y = from[i + 1]; q.z = from[i + 2]; const d = bend(crush, q); a[i] = q.x + d.x; a[i + 1] = q.y + d.y; a[i + 2] = q.z + d.z }\n      to.needsUpdate = true; part.mesh.geometry.computeVertexNormals(); part.mesh.geometry.computeBoundingSphere()\n    }\n  }\n}\n\n/** One person on screen. Call update(person) once a frame with a person from rapier.js. */\nexport class PersonView {\n  constructor(look, options = {}) {\n    const T = look.T, h = options.height ?? 1.76, model = detail => { const o = { ...options, detail }, key = JSON.stringify(o); look.people ??= new Map(); if (!look.people.has(key)) look.people.set(key, personModel(o)); return look.people.get(key) }\n    this.T = T; this.height = h; this.group = new T.Group(); this.bones = BONES.map(() => new T.Bone()); this.time = Math.random() * 9; this.last = null; this.lean = { x: 0, z: 0 }\n    this.group.add(...this.bones)\n    const back = BONES.map(([, , x, y]) => new T.Matrix4().makeTranslation(-x * h, -y * h, 0)), skeleton = new T.Skeleton(this.bones, back)\n    const kinds = { cloth: { roughness: 0.93, sheen: 0.35, sheenRoughness: 0.6 }, skin: { roughness: 0.52, sheen: 0.25, sheenRoughness: 0.4, sheenColor: '#ff9a7a' }, hair: { roughness: 0.5, sheen: 0.4 }, shoe: { roughness: 0.62 }, eye: { roughness: 0.08, clearcoat: 1 } }\n    this.sets = [options.detail ?? 0.7, 0.36].map((d, i) => model(d).meshes.map(m => {\n      const g = (m.geometry ??= (() => { const g = look.geometry(m); g.setAttribute('color', new T.Float32BufferAttribute(m.shade, 3)); g.setAttribute('skinIndex', new T.Uint16BufferAttribute(m.bones, 4)); g.setAttribute('skinWeight', new T.Float32BufferAttribute(m.weights, 4)); return g })())\n      const mat = (m.look ??= new T.MeshPhysicalMaterial({ color: m.color, vertexColors: true, ...kinds[m.material] })), s = new T.SkinnedMesh(g, mat)\n      s.bind(skeleton, new T.Matrix4()); s.frustumCulled = false; s.castShadow = s.receiveShadow = true; s.visible = !i; this.group.add(s)\n      return s\n    }))\n  }\n  /** Tell it how far the camera is, and it switches to a lighter model. */\n  from(distance) { const far = distance > 14 ? 1 : 0; if (far !== this.far) { this.far = far; this.sets.forEach((l, i) => l.forEach(m => (m.visible = i === far))) } }\n  set(bones) { BONES.forEach(([n], i) => { const b = bones[n]; this.bones[i].position.set(b.p.x, b.p.y, b.p.z); this.bones[i].quaternion.set(b.q.x, b.q.y, b.q.z, b.q.w) }) }\n  update(person, dt = 1 / 60) {\n    this.time += dt\n    const h = this.height\n    if (person.down) { this.set((this.last = loose(person.down, h))); this.floor = true; return }\n    const at = person.walker.translation(), v = person.gait.velocity, l = person.gait.lean, c = Math.cos(person.angle), s = Math.sin(person.angle)\n    let bones = place(stride({ speed: Math.hypot(v.x, v.z), phase: person.phase, lean: { x: l.x * s + l.z * c, z: -(l.x * c - l.z * s) }, limp: person.legs, time: this.time, height: h }), { x: at.x, y: at.y - h / 2, z: at.z }, person.angle, h)\n    if (person.rising > 0 && this.floor) bones = blend(this.last, bones, 1 - (person.rising / 1.4) ** 1.6)\n    else this.floor = false\n    this.set(bones)\n  }\n}\n", "tire.js": "// The JavaScript twin of kit/Tire.luau. test/twin.test.mjs keeps both the same.\nimport { clamp } from './vec.js'\n\nconst surf = (grip, slide, rolling, soft, rough, wet) => ({ grip, slide, rolling, soft, rough, wet })\nconst asphalt = surf(1, 0.82, 0.013, 1, 0, 0.72), slab = surf(0.97, 0.82, 0.013, 1, 0.001, 0.75), cobble = surf(0.8, 0.85, 0.017, 1.1, 0.008, 0.6)\nconst gravel = surf(0.7, 0.92, 0.03, 2, 0.01, 0.9), earth = surf(0.75, 0.93, 0.05, 1.8, 0.012, 0.65), grass = surf(0.55, 0.9, 0.07, 2, 0.012, 0.55)\nconst sand = surf(0.5, 0.97, 0.2, 3, 0.012, 1.1), snow = surf(0.24, 0.8, 0.025, 1.8, 0.004, 0.8), ice = surf(0.12, 0.7, 0.014, 1, 0, 0.6), smooth = surf(0.75, 0.8, 0.013, 1, 0, 0.5)\nexport const Surfaces = {\n  Asphalt: asphalt, Concrete: slab, Pavement: slab, Limestone: slab, Slate: slab, Granite: slab, Sandstone: slab, Basalt: slab, Rock: cobble, Cobblestone: cobble, Brick: cobble,\n  Pebble: gravel, Ground: earth, Mud: surf(0.4, 0.95, 0.15, 2.5, 0.015, 0.8), Grass: grass, LeafyGrass: grass, Sand: sand, Salt: sand, Snow: snow, Ice: ice, Glacier: ice,\n  Metal: smooth, DiamondPlate: smooth, CorrodedMetal: smooth, Wood: smooth, WoodPlanks: smooth, Glass: surf(0.6, 0.8, 0.013, 1, 0, 0.3)\n}\n/** Grip by material name. Unknown names behave like dry asphalt. */\nexport const surface = name => (Object.hasOwn(Surfaces, name ?? '') ? Surfaces[name] : asphalt)\n\nconst curves = new Map()\nfunction curveOf(slide) {\n  let k = curves.get(slide)\n  if (!k) {\n    const c = 2 - (2 / Math.PI) * Math.asin(clamp(slide, 0.05, 0.999)), b = 2.3 / c, y = Math.tan(Math.PI / (2 * c))\n    curves.set(slide, (k = { b, c, e: (b - y) / (b - Math.atan(b)) }))\n  }\n  return k\n}\nexport function shape(slide, s) {\n  const k = curveOf(slide), x = k.b * s\n  return Math.sin(k.c * Math.atan(x - k.e * (x - Math.atan(x))))\n}\nexport const newTire = () => ({ ux: 0, uy: 0, slip: 0, fx: 0, fy: 0, peakX: 0 })\n\nexport function wetness(s, water, speed, pressure) {\n  if (water <= 0) return 1\n  const wet = 1 + (s.wet - 1) * Math.min(water / 0.5, 1), float = (6.36 * Math.sqrt(pressure)) / 3.6, depth = clamp((water - 2) / 3, 0, 1)\n  return wet * (1 - depth * 0.85 * clamp((speed - float * 0.75) / (float * 0.4), 0, 1))\n}\n\nconst RELAX_X = 0.15, RELAX_Y = 0.35\nexport function stepTire(t, k, s, mu, vx, vy, tread, fz, camber, dt) {\n  if (fz <= 0) { t.ux = t.uy = t.slip = t.fx = t.fy = 0; return }\n  const roll = Math.abs(vx), load = fz / k.load, px = k.slipX * s.soft, py = k.slipY * s.soft * (0.8 + 0.2 * Math.min(load, 2.5)), vsx = vx - tread\n  t.ux = (t.ux - vsx * dt) / (1 + (roll * dt) / RELAX_X)\n  t.uy = (t.uy - vy * dt) / (1 + (roll * dt) / RELAX_Y)\n  let x = t.ux / RELAX_X / px, y = t.uy / RELAX_Y / py, slip = Math.sqrt(x * x + y * y)\n  if (slip > 5) { const q = 5 / slip; t.ux *= q; t.uy *= q; x *= q; y *= q; slip = 5 }\n  const slow = Math.max(0, 1 - roll / 3)\n  if (slow > 0) { x -= (0.012 * slow * vsx) / px; y -= (0.012 * slow * vy) / py; slip = Math.sqrt(x * x + y * y) }\n  const most = mu * clamp(1 - k.sense * (load - 1), 0.55, 1.12) * fz\n  t.slip = slip; t.peakX = px\n  if (slip < 1e-6) t.fx = t.fy = 0\n  else { const f = (most * shape(s.slide, slip)) / slip; t.fx = f * x; t.fy = f * y * k.side }\n  t.fy += camber * fz * Math.min(mu, 1)\n}\n", "vec.js": "// Vectors are plain { x, y, z } objects, the same shape three.js and Rapier use.\nexport const V = (x = 0, y = 0, z = 0) => ({ x, y, z })\nexport const add = (a, b) => V(a.x + b.x, a.y + b.y, a.z + b.z)\nexport const sub = (a, b) => V(a.x - b.x, a.y - b.y, a.z - b.z)\nexport const mul = (a, k) => V(a.x * k, a.y * k, a.z * k)\nexport const dot = (a, b) => a.x * b.x + a.y * b.y + a.z * b.z\nexport const cross = (a, b) => V(a.y * b.z - a.z * b.y, a.z * b.x - a.x * b.z, a.x * b.y - a.y * b.x)\nexport const len = a => Math.sqrt(a.x * a.x + a.y * a.y + a.z * a.z)\nexport const unit = a => mul(a, 1 / len(a))\nexport const clamp = (v, lo, hi) => Math.min(Math.max(v, lo), hi)\n/** l in the axes of a body, as a vector in the world. */\nexport const turn = (b, l) => V(b.x.x * l.x + b.y.x * l.y + b.z.x * l.z, b.x.y * l.x + b.y.y * l.y + b.z.y * l.z, b.x.z * l.x + b.y.z * l.y + b.z.z * l.z)\n" };

// src/cli.mjs
var HELP = `crashsmith: physics of cars and people for browser games, other engines and Roblox

  crashsmith cars                          list the cars and what they do on the test track
  crashsmith measure <car>                 0-100, top speed, braking, cornering
  crashsmith crash <car> [--kmh 56] [--overlap 0.4] [--post 0.3] [--unbelted]
  crashsmith fit <car>                     tune the car to the numbers under "real" in its data sheet
  crashsmith model <car|person> [--out file.glb] [--detail 1] [--color #8e1b1d]
  crashsmith install [folder] --for web|roblox [--cars Hatchback,Van]

<car> is a built-in name, a name from .crashsmith/cars.json, or a path to a data sheet in JSON.`;
var args = process.argv.slice(2);
var flags = {};
var words = [];
for (let i = 0; i < args.length; i++) {
  const a = args[i];
  if (!a.startsWith("--")) words.push(a);
  else {
    const [k, v] = a.slice(2).split("=");
    flags[k] = v ?? (args[i + 1] && !args[i + 1].startsWith("--") ? args[++i] : true);
  }
}
var fail = (text2) => {
  console.error(text2);
  process.exit(1);
};
var own = () => {
  const p = ".crashsmith/cars.json";
  if (!existsSync(p)) return {};
  try {
    return JSON.parse(readFileSync(p, "utf8"));
  } catch (e) {
    return fail(`${p} is no valid JSON: ${e.message}`);
  }
};
var all = () => {
  const o = own();
  for (const [name2, c] of Object.entries(o)) {
    if (!/^[A-Za-z][A-Za-z0-9_]{0,40}$/.test(name2)) fail(`"${name2}" cannot be the name of a car. Use letters, digits and _.`);
    c.name ??= name2;
  }
  return { ...cars, ...o };
};
var pick = (name2) => {
  if (!name2) fail("Which car? Try: crashsmith cars");
  let card = all()[name2];
  if (!card && name2.endsWith(".json")) {
    if (!existsSync(name2)) fail(`There is no file ${name2}.`);
    card = JSON.parse(readFileSync(name2, "utf8"));
  }
  if (!card) fail(`There is no car "${name2}". Known: ${Object.keys(all()).join(", ")}.`);
  const problem = checkCard(card);
  if (problem) fail(`${name2}: ${problem}`);
  return card;
};
var number = (k, d, lo, hi) => {
  if (flags[k] === void 0) return d;
  const n2 = Number(flags[k]);
  if (!(n2 >= lo && n2 <= hi)) fail(`--${k} has to lie between ${lo} and ${hi}.`);
  return n2;
};
var n1 = (x, d = 1) => x === void 0 ? "-" : x.toFixed(d);
var put = (path, data) => {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, data);
};
var sheet2 = (name2, c) => {
  const m = measure(c);
  return `${name2.padEnd(12)} 0-50 ${n1(m.to50)} s  0-100 ${n1(m.to100)} s  top ${n1(m.top, 0)} km/h  100-0 ${n1(m.stop100)} m  corner ${n1(m.corner, 2)} g`;
};
var commands = {
  cars() {
    for (const [name2, c] of Object.entries(all())) {
      const problem = checkCard(c);
      console.log(problem ? `${name2.padEnd(12)} ${problem}` : sheet2(name2, c));
    }
  },
  measure() {
    const c = pick(words[1]), m = measure(c), r = c.real ?? {};
    for (const [k, label, unit2, d] of [["to50", "0-50 km/h", "s", 1], ["to100", "0-100 km/h", "s", 1], ["to130", "0-130 km/h", "s", 1], ["top", "top speed", "km/h", 0], ["stop100", "braking 100-0", "m", 1], ["corner", "cornering", "g", 2]]) console.log(`${label.padEnd(15)}${n1(m[k], d).padStart(6)} ${unit2}${r[k] ? `   real ${r[k]}` : ""}`);
    console.log(`${"wet, 100-0".padEnd(15)}${n1(stop(c, 100, { water: 0.5 })).padStart(6)} m`);
  },
  crash() {
    const c = pick(words[1]), kmh = number("kmh", 56, 5, 250), r = crash(c, kmh, { overlap: flags.overlap && number("overlap", 1, 0.1, 1), post: flags.post && number("post", 0.3, 0.05, 2), belted: !flags.unbelted });
    console.log(`${kmh} km/h into ${flags.post ? "a post" : "a wall"}: crushed ${n1(r.crush, 2)} m, peak ${n1(r.peak, 0)} g, ${r.runs ? "engine still runs" : "engine dead"}`);
    console.log(`driver ${flags.unbelted ? "without" : "with"} belt: HIC15 ${n1(r.hic, 0)}, chest ${n1(r.chest, 0)} g, damage ${n1(r.damage, 0)} of 100, risk of death ${n1(r.death * 100, 0)} %`);
  },
  fit() {
    const name2 = words[1], c = pick(name2);
    if (!c.real) fail('The data sheet needs measured numbers, for example "real": { "to100": 8.4, "top": 224, "stop100": 34.7 }.');
    const k = fit(c);
    if (name2.endsWith(".json")) put(name2, JSON.stringify(k, null, 2) + "\n");
    else {
      put(".crashsmith/cars.json", JSON.stringify({ ...own(), [name2]: k }, null, 2) + "\n");
      if (!existsSync(".crashsmith/.gitignore")) put(".crashsmith/.gitignore", "*\n");
    }
    console.log(sheet2(name2, k));
    console.log(`grip ${k.grip}, engine x${k.scale}, drag ${k.cd}, saved in ${name2.endsWith(".json") ? name2 : ".crashsmith/cars.json"}`);
  },
  model() {
    const name2 = words[1], detail = number("detail", 1, 0.3, 1.5), color = flags.color ?? "#8e1b1d";
    if (!/^#[0-9a-fA-F]{6}$/.test(color)) fail("--color looks like #8e1b1d.");
    const data = name2 === "person" ? personGlb({ detail, ...flags.color ? { top: color } : {}, long: !!flags.long }) : carGlb(pick(name2), { detail, color }), out = flags.out ?? `${name2.replace(/\.json$/, "").split("/").pop()}.glb`;
    put(out, data);
    console.log(`${out}, ${Math.round(data.length / 1024)} kB`);
  },
  install() {
    const to = resolve(words[1] ?? "."), kind = flags.for, list = all(), names = flags.cars ? String(flags.cars).split(",") : Object.keys(list);
    if (!existsSync(to)) fail(`There is no folder ${to}.`);
    if (kind === "web") {
      const at = join2(to, flags.dir ?? "crashsmith");
      for (const [f, text3] of Object.entries(WEB)) put(join2(at, f), text3);
      const extra = own();
      if (Object.keys(extra).length) put(join2(at, "my-cars.json"), JSON.stringify(extra, null, 2) + "\n");
      console.log(`${relative(process.cwd(), at) || at}: ${Object.keys(WEB).length} modules. Start with rapier.js (physics) and three.js (looks). They need @dimforge/rapier3d-compat and three, which stay your own packages.`);
      return;
    }
    if (kind !== "roblox") fail("Say where the game runs: --for web or --for roblox.");
    const chosen = names.map((n2) => [n2, pick(n2)]), packed = chosen.map(([n2, c]) => [n2, pack(c)]), note = "-- A data sheet of crashsmith.\n", project = readdirSync(to).filter((f) => f.endsWith(".project.json")).sort((a, b) => (b === "default.project.json") - (a === "default.project.json"))[0];
    if (!project || flags.file) {
      const L = (n2) => KIT[n2], modules = Object.keys(KIT).filter((f) => /^(kit|shared)\//.test(f)).map((f) => module(f.split("/")[1].replace(".luau", ""), L(f)));
      const out = join2(to, "crashsmith.rbxmx");
      put(out, file(folder("Crashsmith", ...modules, folder("Cars", ...chosen.map(([n2, c]) => module(n2, luau(c, note)))), folder("Shapes", ...packed.map(([n2, p]) => folder(n2, ...p.chunks.map((t, i) => text(i + 1, t))))), script("CrashsmithServer", L("server/CrashsmithServer.server.luau"), 1), folder("Client", module("Drive", L("client/Drive.luau")), module("Shape", L("client/Shape.luau")), script("CrashsmithClient", L("client/CrashsmithClient.client.luau"), 2)))));
      console.log(`${relative(process.cwd(), out)}: in Studio, right-click ReplicatedStorage, Insert from File. Then give a part the tag CrashsmithSpawn and the attribute Car = "${names[0]}".`);
      return;
    }
    const base = join2(to, "crashsmith");
    for (const [f, text3] of Object.entries(KIT)) put(join2(base, f.replace(/^kit\//, "shared/")), text3);
    for (const [n2, c] of chosen) put(join2(base, "shared/Cars", n2 + ".luau"), luau(c, note));
    for (const [n2, p] of packed) p.chunks.forEach((t, i) => put(join2(base, "shared/Shapes", n2, `${i + 1}.txt`), t));
    const file2 = join2(to, project), text2 = readFileSync(file2, "utf8");
    let json;
    try {
      json = JSON.parse(text2);
    } catch {
      fail(`${project} is no plain JSON, so nothing was added to it. The files are in crashsmith/.`);
    }
    const tree = json.tree ?? fail(`${project} has no tree.`), need = (o, k, cls) => o[k] ??= { $className: cls };
    if (tree.$className !== "DataModel") fail(`${project} builds a model, not a place. The files are in crashsmith/. Add them to the project of your place.`);
    need(tree, "ReplicatedStorage", "ReplicatedStorage").Crashsmith = { $path: "crashsmith/shared" };
    need(tree, "ServerScriptService", "ServerScriptService").Crashsmith = { $path: "crashsmith/server" };
    need(need(tree, "StarterPlayer", "StarterPlayer"), "StarterPlayerScripts", "StarterPlayerScripts").Crashsmith = { $path: "crashsmith/client" };
    writeFileSync(file2, JSON.stringify(json, null, /\n\t/.test(text2) ? "	" : 2) + "\n");
    console.log(`crashsmith/ is part of ${project}. ${packed.map(([n2, p]) => `${n2} ${p.triangles} triangles`).join(", ")}. Give a part the tag CrashsmithSpawn and the attribute Car = "${names[0]}".`);
  }
};
var command = Object.hasOwn(commands, words[0]) ? commands[words[0]] : null;
if (command) command();
else {
  console.log(HELP);
  if (words[0] && words[0] !== "help") process.exitCode = 1;
}
