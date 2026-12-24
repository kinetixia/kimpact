#!/usr/bin/env node

// src/cli.mjs
import { readFileSync, writeFileSync, existsSync, mkdirSync } from "node:fs";
import { join, resolve, dirname, relative } from "node:path";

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
    const n = full + (red - full) * i / 6;
    return [n, watts * (1 - 0.1 * i / 6) / n * RPM];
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
  for (const [name, [lo, hi]] of Object.entries(limits)) if (!(typeof k[name] === "number" && k[name] >= lo && k[name] <= hi)) return `${name} is ${k[name]}. It has to lie between ${lo} and ${hi}. Lengths are in metres, mass in kilograms.`;
  if (k.wheelbase >= k.length) return "The wheelbase has to be shorter than the car.";
  if (k.drive !== void 0 && !["fwd", "rwd", "awd"].includes(k.drive)) return "drive is fwd, rwd or awd.";
  return null;
}
function deriveSpec(k) {
  const problem = checkCard(k);
  if (problem) throw new Error(`${k?.name ?? "Car"}: ${problem}`);
  const [radius, width] = tyre(k.tyre), share2 = k.front ?? 0.55, L = k.wheelbase, up = k.comHeight ?? clamp(k.height * 0.37, 0.4, 1.4);
  const zf = -L * (1 - share2), zr = L * share2, m = k.mass, hub = 32 + 20 * radius, grip = k.grip ?? 1.02, travel = k.travel ?? 0.09, electric = k.electric === true;
  const stiffness = k.tyreStiffness ?? 23e4, drive = k.drive ?? "fwd";
  const axle = (front2) => {
    const load = m * G * (front2 ? share2 : 1 - share2) / 2, hz = (k.ride ?? 1.35) * (front2 ? 1 : 1.12), sprung = load / G - hub, spring = sprung * (2 * Math.PI * hz) ** 2, critical = 2 * Math.sqrt(spring * sprung), rest = 0.45;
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

// web/body.js
var logistic = (a, b, x) => 1 / (1 + Math.exp(a - b * x));
function normal(z) {
  const t = 1 / (1 + 0.2316419 * Math.abs(z)), tail = 0.3989423 * Math.exp(-z * z / 2) * t * (0.3193815 + t * (-0.3565638 + t * (1.781478 + t * (-1.821256 + t * 1.330274))));
  return z > 0 ? 1 - tail : tail;
}
var from0 = (a, b, x) => Math.max(0, logistic(a, b, x) - logistic(a, b, 0));
var Injury = {
  // Serious injury (AIS 3+): HIC15 by the NCAP curve in 73 FR 40016, and peak chest acceleration in g.
  head: (hic) => hic <= 1 ? 0 : normal((Math.log(hic) - 7.45231) / 0.73998),
  chest: (g) => from0(3.1493, 0.063, g),
  // Death and severe injury (AIS 4+) of a pedestrian at an impact speed, fitted to Tefft 2011.
  pedestrian: (kmh) => from0(5.06, 0.0759, kmh) / (1 - logistic(5.06, 0.0759, 0)),
  pedestrianSevere: (kmh) => from0(4.55, 0.0915, kmh) / (1 - logistic(4.55, 0.0915, 0)),
  // Half of adults die from about 15 m (17 m/s).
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

// web/matter.js
var stuff = (density, friction, bounce, stiff, bend = 0, crush = 0, style = null) => ({ density, friction, bounce, stiff, bend: bend * bend * 1e3 / 18 / stiff, crush: crush * crush * 1e3 / 2 / stiff, style });
var wood = stuff(600, 0.45, 0.3, 10, 70, 40, "wood");
var steel = stuff(7850, 0.45, 0.3, 200);
var concrete = stuff(2400, 0.65, 0.12, 30, 5, 40, "stone");
var rock = stuff(2700, 0.62, 0.15, 50, 12, 90, "stone");
var soil = stuff(1600, 0.7, 0.05, 0.05);
var Materials = {
  Wood: wood,
  WoodPlanks: wood,
  Metal: steel,
  DiamondPlate: steel,
  CorrodedMetal: stuff(7850, 0.6, 0.25, 200),
  Aluminum: stuff(2700, 0.45, 0.3, 70),
  Foil: stuff(2700, 0.4, 0.2, 70),
  Concrete: concrete,
  Asphalt: stuff(2350, 0.7, 0.12, 5),
  Brick: stuff(1900, 0.65, 0.12, 15, 5, 40, "stone"),
  Cobblestone: rock,
  Granite: rock,
  Slate: rock,
  Marble: rock,
  Rock: rock,
  Basalt: rock,
  Limestone: concrete,
  Sandstone: concrete,
  Pavement: concrete,
  Pebble: rock,
  Glass: stuff(2500, 0.4, 0.25, 70, 45, 200, "glass"),
  Ceramic: stuff(2300, 0.45, 0.2, 70, 60, 200, "glass"),
  Ice: stuff(917, 0.05, 0.1, 9, 1.5, 8, "glass"),
  Glacier: stuff(917, 0.05, 0.1, 9, 1.5, 8, "glass"),
  Plaster: stuff(1e3, 0.55, 0.08, 4, 3, 6, "stone"),
  Plastic: stuff(950, 0.35, 0.4, 1.5),
  SmoothPlastic: stuff(950, 0.32, 0.4, 1.5),
  Rubber: stuff(1150, 0.9, 0.75, 0.02),
  Fabric: stuff(250, 0.6, 0.05, 0.01),
  Cardboard: stuff(130, 0.42, 0.08, 0.05),
  Cork: stuff(200, 0.55, 0.4, 0.03),
  Foam: stuff(30, 0.55, 0.3, 0.01),
  Ground: soil,
  Mud: soil,
  Grass: soil,
  LeafyGrass: soil,
  Sand: soil,
  Salt: soil,
  Snow: stuff(300, 0.15, 0.02, 0.01)
};
var material = (name) => Object.hasOwn(Materials, name ?? "") ? Materials[name] : concrete;
var volumeOf = (shape2, s) => s.x * s.y * s.z * Math.PI / (shape2 === "ball" ? 6 : shape2 === "cylinder" ? 4 : Math.PI);
function toughness(m, shape2, s, fill = 1) {
  if (!m.style) return Infinity;
  const v = volumeOf(shape2, s) * fill;
  return fill < 0.6 ? v * (m.bend / 4 + m.crush / 50) : v * (m.bend + m.crush * Math.min(s.x, s.y, s.z) / Math.max(s.x, s.y, s.z));
}
var share = (m, other) => {
  const a = m.stiff ** 0.25, b = other.stiff ** 0.25;
  return b / (a + b);
};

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
var surface = (name) => Object.hasOwn(Surfaces, name ?? "") ? Surfaces[name] : asphalt;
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
function zone(name, axis, side, face, depth2, width, base, rate, spots) {
  const sum = spots.reduce((n, s) => n + s[2], 0);
  const columns = spots.map(([across, up, share2]) => ({ at: add(add(mul(axis, face), mul(side, across * width)), V(0, up, 0)), across: across * width, up, share: share2 / sum, peak: 0, bent: 0, force: 0 }));
  return { name, axis, side, face, depth: depth2, base, rate, columns };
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
      for (const [n, other] of list) {
        const d = other.deep - SPREAD * (Math.abs(q.columns[n].across - c.across) + 0.6 * Math.abs(q.columns[n].up - c.up));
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
function depth(s, name) {
  let sum = 0, most = 0;
  for (const q of s.zones) if (q.name === name) for (const c of q.columns) {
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
  for (let n = 0; n < steps; n++) {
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
  const e = s.spec.engine, box2 = s.spec.gears, n = box2.ratios.length;
  s.since += dt;
  if (s.shifting > 0) {
    s.shifting -= dt;
    return;
  }
  if (s.gear < 1 || n < 2 || s.since < 0.35) return;
  const at = (g2) => Math.abs(speed) / s.spec.tire.radius * box2.ratios[g2 - 1] * box2.final * RPM2, calm = e.idle * 2.1 + (e.redline * 0.955 - e.idle * 2.1) * want ** 1.3;
  let g = s.gear;
  if (g < n && at(g) > calm) g++;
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
  const k = s.spec, n = Math.max(1, Math.ceil(time / STEP2 - 0.01)), dt = time / n, b = { ...start }, e = k.engine, box2 = k.gears, r = k.tire.radius, wheels = s.wheels;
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
  const gear = ratio(s), I = k.inertia, iw = k.tire.inertia, L = k.wheelbase, esc = [0, 0, 0, 0];
  s.skid = 0;
  for (let q = 0; q < n; q++) {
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
    esc.fill(0);
    if (k.aids.esc && speed > 6 && hold === 0) {
      const most = 0.95 * k.tire.grip * G3 / speed, ask = clamp(-speed * s.steer / (L * (1 + (speed / k.steer.calm) ** 2)), -most, most), off = yaw - ask;
      if (Math.abs(off) > 0.09) {
        const press = Math.min((Math.abs(off) - 0.09) * 9e3, 2600);
        if (off * (Math.abs(ask) > 0.02 ? sign(ask) : sign(yaw)) > 0) esc[yaw > 0 ? 1 : 0] = press;
        else esc[ask > 0 ? 2 : 3] = press * 0.6;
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
      want += esc[i] + (w.front ? 0 : hold * k.brakes.hand) + w.jam;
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
  return { force: mul(total, 1 / n), torque: mul(twist, 1 / n), body: b };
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
    for (const [n, goal] of Object.entries(goals)) if (!out[n] && v >= goal) out[n] = t;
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
  let best = 0, sum = 0, n = 0;
  run(car, b, road, 60, (c, now, t) => {
    const out = sub(now.p, mid);
    out.y = 0;
    const r = len(out), v = len(now.v), dir = mul(out, 1 / r), goal = add(mid, mul(unit(add(mul(dir, radius), mul(V(dir.z, 0, -dir.x), Math.max(3, v * 0.35)))), radius)), to = sub(goal, now.p), angle = Math.atan2(dot(to, now.x), -dot(to, now.z));
    const k = c.spec, full = Math.max(0.035, Math.min(k.steer.lock, k.wheelbase * k.tire.grip * G4 / (v * v) + k.tire.slipY * 1.15));
    sum += v * v / r / G4;
    if (++n === 30) {
      if (Math.abs(r - radius) < 2.5) best = Math.max(best, sum / n);
      sum = n = 0;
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
  for (const n of ["grip", "scale", "cd", "gripSide"]) k[n] = Math.round(k[n] * 1e3) / 1e3;
  return k;
}

// web/shape.js
var mix = (a, b, t) => a + (b - a) * t;
var smooth2 = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
function line(points) {
  const n = points.length, d = [], m = [];
  for (let i = 0; i < n - 1; i++) d.push((points[i + 1][1] - points[i][1]) / (points[i + 1][0] - points[i][0]));
  for (let i = 0; i < n; i++) m.push(i === 0 ? d[0] : i === n - 1 ? d[n - 2] : d[i - 1] * d[i] <= 0 ? 0 : 2 * d[i - 1] * d[i] / (d[i - 1] + d[i]));
  return (x) => {
    if (x <= points[0][0]) return points[0][1];
    if (x >= points[n - 1][0]) return points[n - 1][1];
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
  constructor(name, material2) {
    this.name = name;
    this.material = material2;
    this.position = [];
    this.normal = [];
    this.index = [];
  }
  vertex(p, n) {
    this.position.push(p[0], p[1], p[2]);
    this.normal.push(n[0], n[1], n[2]);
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
  get(name, material2) {
    const k = name + "/" + material2;
    if (!this.meshes.has(k)) this.meshes.set(k, new Mesh(name, material2));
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
function sheet(kit, name, S, us, vs, { cuts = [], pick: pick2, flip = false, round = false, lift = 0 }) {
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
        const m = middle(a, b), n = middle(a, c);
        next.push([a, m, n], [m, b, c], [m, c, n]);
      }
    }
    tris = next;
  }
  const last = [us[nu - 1], vs[nv - 1]], normalAt = (k) => {
    const [u, v] = UV[k], [eu, ev] = E[k], lo = round ? -Infinity : us[0], hi = round ? Infinity : last[0];
    const n = norm(cross2(sub2(S(Math.min(u + eu, hi), v), S(Math.max(u - eu, lo), v)), sub2(S(u, Math.min(v + ev, last[1])), S(u, Math.max(v - ev, vs[0])))));
    return flip ? n.map((x) => -x) : n;
  };
  const N = [], maps = /* @__PURE__ */ new Map(), put2 = (mesh, k) => {
    let m = maps.get(mesh);
    if (!m) maps.set(mesh, m = /* @__PURE__ */ new Map());
    if (!m.has(k)) {
      const n = N[k] ??= normalAt(k);
      m.set(k, mesh.vertex(lift ? P[k].map((x, q) => x + n[q] * lift) : P[k], n));
    }
    return m.get(k);
  };
  for (const [a, b, c] of tris) {
    const u = (UV[a][0] + UV[b][0] + UV[c][0]) / 3, v = (UV[a][1] + UV[b][1] + UV[c][1]) / 3, m = pick2(S(u, v), u, v);
    if (!m || Math.hypot(...cross2(sub2(P[b], P[a]), sub2(P[c], P[a]))) < 1e-9) continue;
    const mesh = kit.get(name, m), t = [put2(mesh, a), put2(mesh, b), put2(mesh, c)];
    mesh.index.push(...flip ? [t[0], t[2], t[1]] : t);
  }
}
var clampHalf = (t) => t > 0.05 && t < 0.95 ? t : 0.5;
function ribbon(kit, name, material2, path, normals, width, lift = 15e-4) {
  const mesh = kit.get(name, material2), ids = [];
  path.forEach((p, i) => {
    const t = norm(sub2(path[Math.min(i + 1, path.length - 1)], path[Math.max(i - 1, 0)])), n = norm(normals[i]), s = norm(cross2(t, n)), h = width / 2;
    ids.push([mesh.vertex(p.map((x, q) => x + s[q] * h + n[q] * lift), n), mesh.vertex(p.map((x, q) => x - s[q] * h + n[q] * lift), n)]);
  });
  for (let i = 0; i < ids.length - 1; i++) mesh.index.push(ids[i][0], ids[i + 1][0], ids[i][1], ids[i + 1][0], ids[i + 1][1], ids[i][1]);
}
function lathe(kit, name, material2, profile, steps, at = [0, 0, 0], side = 1) {
  const mesh = kit.get(name, material2), n = profile.length, rows = [];
  for (let i = 0; i <= steps; i++) {
    const a = i / steps * 2 * Math.PI, c = Math.cos(a), s = Math.sin(a), row = [];
    for (let j = 0; j < n; j++) {
      const p = profile[Math.max(j - 1, 0)], q = profile[Math.min(j + 1, n - 1)], tr = q[0] - p[0], tx = q[1] - p[1], l = Math.hypot(tr, tx) || 1;
      row.push(mesh.vertex([at[0] + side * profile[j][1], at[1] + profile[j][0] * c, at[2] + profile[j][0] * s], [side * (-tr / l), tx / l * c, tx / l * s]));
    }
    rows.push(row);
  }
  for (let i = 0; i < steps; i++) for (let j = 0; j < n - 1; j++) {
    const [a, b, c, d] = [rows[i][j], rows[i + 1][j], rows[i + 1][j + 1], rows[i][j + 1]];
    mesh.index.push(...side > 0 ? [a, b, c, a, c, d] : [a, c, b, a, d, c]);
  }
}
function block(kit, name, material2, at, size, bevel = 0.01, axes = [[1, 0, 0], [0, 1, 0], [0, 0, 1]]) {
  const mesh = kit.get(name, material2), h = size.map((s) => s / 2), e = Math.min(bevel, ...h.map((x) => x * 0.9));
  const at3 = (l, n) => mesh.vertex([0, 1, 2].map((q) => at[q] + axes[0][q] * l[0] + axes[1][q] * l[1] + axes[2][q] * l[2]), norm([0, 1, 2].map((q) => axes[0][q] * n[0] + axes[1][q] * n[1] + axes[2][q] * n[2])));
  const corner = {};
  for (const a of [-1, 1]) for (const b of [-1, 1]) for (const c of [-1, 1]) for (const q of [0, 1, 2]) {
    const s = [a, b, c], l = s.map((x, i) => x * (i === q ? h[i] : h[i] - e)), n = s.map((x, i) => i === q ? x : x * 0.25);
    corner[[a, b, c, q]] = at3(l, n);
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
function blob(kit, name, material2, at, size, power = 4, steps = 14, axes = [[1, 0, 0], [0, 1, 0], [0, 0, 1]]) {
  const mesh = kit.get(name, material2), rows = [], h = size.map((s) => s / 2);
  for (let i = 0; i <= steps; i++) {
    const row = [], f = i / steps * Math.PI;
    for (let j = 0; j <= steps * 2; j++) {
      const g = j / (steps * 2) * 2 * Math.PI, d = [Math.sin(f) * Math.cos(g), Math.cos(f), Math.sin(f) * Math.sin(g)], q = d.reduce((s, x) => s + Math.abs(x) ** power, 0) ** (-1 / power);
      const l = d.map((x, k) => x * q * h[k]), n = d.map((x, k) => Math.sign(x) * Math.abs(x * q) ** (power - 1) / h[k]);
      row.push(mesh.vertex([0, 1, 2].map((k) => at[k] + axes[0][k] * l[0] + axes[1][k] * l[1] + axes[2][k] * l[2]), norm([0, 1, 2].map((k) => axes[0][k] * n[0] + axes[1][k] * n[1] + axes[2][k] * n[2]))));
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
    const c = Math.cos(t), s = Math.sin(t), n = c > 0 ? nf2 : nr2, q = (Math.abs(c) ** n + Math.abs(s) ** n) ** (-1 / n);
    return [s * q * hx, mix(s02, s12, 0.5 - 0.5 * c * q + (c > 0 ? 0.034 : -0.014) * (s * q) ** 2 * c * c)];
  };
  const evenly = (hx, s02, s12, nf2, nr2, n) => {
    const m = 4e3, at = [0];
    let last = outline(0, hx, s02, s12, nf2, nr2);
    for (let i = 1; i <= m; i++) {
      const p = outline(i / m * 2 * Math.PI, hx, s02, s12, nf2, nr2);
      at.push(at[i - 1] + Math.hypot(p[0] - last[0], (p[1] - last[1]) * L));
      last = p;
    }
    const out = [];
    for (let i = 0, j = 0; i <= n; i++) {
      const d = at[m] * i / n;
      while (j < m && at[j] < d) j++;
      out.push(j / m * 2 * Math.PI);
    }
    out[n] = 2 * Math.PI;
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
  const share2 = (p) => (p[2] + nose) / L, arch = r + 0.055;
  const archCut = (p) => Math.abs(p[0]) < a * 0.7 ? 9 : Math.min(...wheelS.map((w) => Math.hypot(p[2] - zOf(w), (p[1] - yOf(r + 5e-3)) * 0.98) - arch));
  const h = (p) => p[1] + spec.comHeight, isFront = (p) => p[2] < zOf(0.2), isRear = (p) => p[2] > zOf(0.86);
  const lampY = belt(0.03) - 0.085, lampF = (p) => isFront(p) ? poly(Math.abs(p[0]) + Math.max(0, share2(p) - 0.03) * 1.6, h(p), [[0.4, lampY - 0.03], [0.44, lampY + 0.035], [0.98, lampY + 0.075], [1.02, lampY + 0], [0.72, lampY - 0.05]], 0.012) : 9;
  const tailY = van ? 0.95 : belt(0.97) - 0.13;
  const lampR = (p) => isRear(p) ? van ? box(Math.abs(p[0]) + (1 - share2(p)) * 1.2, h(p), a - 0.02, tailY, 0.1, 0.19, 0.03) : poly(Math.abs(p[0]) + Math.max(0, 0.985 - share2(p)) * 1.8, h(p), [[0.36, tailY - 0.02], [0.4, tailY + 0.055], [0.98, tailY + 0.075], [0.98, tailY - 0.05], [0.62, tailY - 0.06]], 0.012) : 9;
  const grille = (p) => isFront(p) && Math.abs(p[0]) < 0.8 ? box(p[0], h(p), 0, lampY + 0, 0.37, 0.026, 0.02) : 9;
  const intake = (p) => isFront(p) && Math.abs(p[0]) < 0.9 ? poly(Math.abs(p[0]), h(p), [[-0.1, 0.27], [-0.1, 0.43], [0.45, 0.43], [0.66, 0.4], [0.7, 0.3], [0.62, 0.27]], 0.012) : 9;
  const skirt = (p) => h(p) - (isRear(p) ? 0.36 : 0.215) - 0.02 * smooth2(0.3, 0.6, Math.abs(p[0]));
  sheet(kit, "body", shell, ts, vs, {
    cuts: [archCut, lampF, lampR, grille, intake, skirt],
    round: true,
    flip: true,
    pick: (p) => archCut(p) < 0 ? null : lampF(p) < 0 || lampR(p) < 0 || grille(p) < 0 || intake(p) < 0 ? null : skirt(p) < 0 ? "trim" : "paint"
  });
  const inner = (name, material2, cut, depth2, only = () => true) => sheet(kit, name, shell, ts, vs, { cuts: [cut], round: true, flip: true, lift: depth2, pick: (p) => cut(p) < 5e-4 && only(p) ? material2 : null });
  inner("lampFront", "bowl", lampF, -0.03);
  inner("lampFront", "cover", lampF, 1e-3);
  inner("lampRear", "red", lampR, 1e-3);
  inner("grille", "black", grille, -0.012);
  inner("grille", "mesh", intake, -0.028);
  const along = (f, n = 40) => Array.from({ length: n + 1 }, (_, i) => f(i / n));
  const strip = (name, material2, S, pts, width, lift) => {
    const e = 1e-3, path = pts.map(([u, v]) => S(u, v));
    ribbon(kit, name, material2, path, pts.map(([u, v]) => N3(S, u, v, e, e).map((x) => -x)), width, lift);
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
    const t = seek((q) => share2(shell(q, vAt(q, y))) < s, 0.02, T - 0.02);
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
      const [t, v] = atS(s, belt(s) - 0.125, q), p = shell(t, v), n = N3(shell, t, v, 1e-3, 1e-3).map((x) => -x);
      block(kit, "body", "paint", p.map((x, i) => x + n[i] * 0.022), [0.018, 0.026, 0.2], 8e-3);
      block(kit, "body", "black", p.map((x, i) => x + n[i] * 4e-3), [0.012, 0.05, 0.13], 5e-3);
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
  const heightAt = (p) => p, up = (u, v) => v * (H * (1 - 0.66)), side = (p) => share2(p);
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
      const x = share2(p) * mm, y = up(u, v);
      return Math.min(poly(x, y, f, 0.015), b ? poly(x, y, b, 0.015) : 9, q ? poly(x, y, q, 0.012) : 9);
    };
  })();
  const band = (p, u, v) => {
    if (Math.abs(p[0]) < a * 0.5 || Math.abs(Math.sin(u)) < 0.55) return 9;
    const x = share2(p) * mm, y = up(u, v), A = (s0 + (c0 - s0) * (y / G5)) * mm;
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
    const n = D > 0.6 ? 10 : 6;
    blob(kit, "inside", "cloth", [x, y + 0.06, z], [w, 0.19, 0.54], 5, n);
    blob(kit, "inside", "cloth", [x, y + 0.4, z + 0.31], [w, 0.66, 0.17], 4, n, t);
    blob(kit, "inside", "cloth", [x, y + 0.79, z + 0.41], [0.26, 0.18, 0.11], 3.5, n, t);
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
    const g = i / 28 * 2 * T, f = j / 8 * 2 * T, R = 0.18 + 0.016 * Math.cos(f), x = R * Math.cos(g), y = R * Math.sin(g), z = 0.016 * Math.sin(f), n = [Math.cos(f) * Math.cos(g), Math.cos(f) * Math.sin(g), Math.sin(f)], rot = ([p, q, w]) => [p, q * Math.cos(tilt) + w * Math.sin(tilt), -q * Math.sin(tilt) + w * Math.cos(tilt)];
    rim.vertex(rot([x, y, z]).map((c, m) => c + wheelAt[m]), rot(n));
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
    const g = i / spokes * 2 * Math.PI, mesh = kit.get("rim", "alloy"), n = 8, rows = [];
    for (let j = 0; j <= n; j++) {
      const t = j / n, q = mix(0.045, rim - 0.022, t), off = twin * mix(0.012, 0.052, t), half = mix(0.015, 0.0115, t), face = h * (0.52 + 0.2 * t - 0.1 * Math.sin(t * Math.PI)), back = face - 0.035;
      const at = (r2, o, x) => {
        const c2 = Math.cos(g), s2 = Math.sin(g);
        return [x, r2 * c2 - o * s2, r2 * s2 + o * c2];
      };
      const c = Math.cos(g), s = Math.sin(g);
      rows.push([[at(q, off - half, back), [0, s, -c]], [at(q, off - half, face - 5e-3), [0.3, s, -c]], [at(q, off - half + 5e-3, face), [1, 0, 0]], [at(q, off + half - 5e-3, face), [1, 0, 0]], [at(q, off + half, face - 5e-3), [0.3, -s, c]], [at(q, off + half, back), [0, -s, c]]].map(([p, m]) => mesh.vertex(p, norm(m))));
    }
    for (let j = 0; j < n; j++) for (let q = 0; q < 5; q++) {
      const [A, B, C, E] = [rows[j][q], rows[j + 1][q], rows[j + 1][q + 1], rows[j][q + 1]];
      mesh.index.push(A, B, C, A, C, E);
    }
  }
  lathe(kit, "rim", "alloy", [[0.062, h * 0.3], [0.062, h * 0.5], [0.05, h * 0.57], [0.03, h * 0.58]], 24);
  lathe(kit, "rim", "black", [[0.03, h * 0.585], [0, h * 0.6]], 20);
  lathe(kit, "brake", "disc", [[0.06, h * 0.05], [0.06, h * 0.16], [rim * 0.74, h * 0.16], [rim * 0.74, h * 0.05]], Math.round(steps * 0.6));
  return kit.list();
}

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
var oval = (x, z, w, d, n = 2.4) => {
  const q = (Math.abs(x / w) ** n + Math.abs(z / d) ** n) ** (1 / n);
  return (q - 1) * Math.min(w, d);
};
var gauss = (x, s) => Math.exp(-(x * x) / (s * s));
var wave = (x, y, z) => Math.sin(x + 1.7 * Math.sin(y * 0.6 + z * 0.4)) * Math.cos(y + 1.3 * Math.sin(z * 0.7 + x * 0.5));
function skin(f, lo, hi, cell) {
  const n = lo.map((l, i) => Math.ceil((hi[i] - l) / cell) + 1), at = (i, j, k) => (i * n[1] + j) * n[2] + k, F = new Float32Array(n[0] * n[1] * n[2]), id = new Int32Array(F.length).fill(-1), position = [], normal2 = [], index = [];
  const M = 5, far = M * cell * 0.87 * 1.9;
  for (let i = 0; i < n[0]; i += M) for (let j = 0; j < n[1]; j += M) for (let k = 0; k < n[2]; k += M) {
    const c = f([lo[0] + (i + 2) * cell, lo[1] + (j + 2) * cell, lo[2] + (k + 2) * cell]), skip = Math.abs(c) > far;
    for (let a = i; a < Math.min(i + M, n[0]); a++) for (let b = j; b < Math.min(j + M, n[1]); b++) for (let d = k; d < Math.min(k + M, n[2]); d++) F[at(a, b, d)] = skip ? c : f([lo[0] + a * cell, lo[1] + b * cell, lo[2] + d * cell]);
  }
  const e = cell * 0.3;
  for (let i = 0; i < n[0] - 1; i++) for (let j = 0; j < n[1] - 1; j++) for (let k = 0; k < n[2] - 1; k++) {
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
  for (let i = 1; i < n[0] - 1; i++) for (let j = 1; j < n[1] - 1; j++) for (let k = 1; k < n[2] - 1; k++) for (let a = 0; a < 3; a++) {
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
  const part = (name, material2, color, f, lo, hi, cell, weigh, shade = () => 1) => {
    const m = skin(f, lo, hi, cell * fine), n = m.position.length / 3, s = new Float32Array(n * 3), bones = new Uint16Array(n * 4), weights = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) {
      const p = [m.position[i * 3], m.position[i * 3 + 1], m.position[i * 3 + 2]], c = shade(p, [m.normal[i * 3], m.normal[i * 3 + 1], m.normal[i * 3 + 2]]);
      s.set(Array.isArray(c) ? c : [c, c, c], i * 3);
      let list = weigh(p).filter((q) => q[1] > 1e-3).slice(0, 4), sum = list.reduce((a, q) => a + q[1], 0);
      list.forEach(([b, w2], j) => {
        bones[i * 4 + j] = boneIndex[b];
        weights[i * 4 + j] = w2 / sum;
      });
    }
    out.push({ name, material: material2, color, position: m.position.map((x) => x * k), normal: m.normal, index: m.index, shade: s, bones, weights });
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
    this.json = { asset: { version: "2.0", generator: "kimpact" }, scene: 0, scenes: [{ nodes: [] }], nodes: [], meshes: [], materials: [], accessors: [], bufferViews: [], buffers: [] };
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
  material(name, [color, metal = 0, rough = 0.8, alpha = 1, glow], extra = {}) {
    const key = name + color;
    if (!this.known.has(key)) this.known.set(key, this.json.materials.push({ name, pbrMetallicRoughness: { baseColorFactor: [...linear(color), alpha], metallicFactor: metal, roughnessFactor: rough }, ...alpha < 1 ? { alphaMode: "BLEND" } : {}, ...glow ? { emissiveFactor: linear(glow) } : {}, ...extra }) - 1);
    return this.known.get(key);
  }
  mesh(name, m, material2, move = [0, 0, 0]) {
    const p = new Float32Array(m.position);
    for (let i = 0; i < p.length; i++) p[i] += move[i % 3];
    const at = { POSITION: this.data(p, "VEC3", 34962, true), NORMAL: this.data(new Float32Array(m.normal), "VEC3", 34962) };
    if (m.shade) {
      at.COLOR_0 = this.data(new Float32Array(m.shade), "VEC3", 34962);
      at.JOINTS_0 = this.data(new Uint16Array(m.bones), "VEC4", 34962);
      at.WEIGHTS_0 = this.data(new Float32Array(m.weights), "VEC4", 34962);
    }
    return this.json.meshes.push({ name, primitives: [{ attributes: at, indices: this.data(new Uint32Array(m.index), "SCALAR", 34963), material: material2 }] }) - 1;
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
    const u32 = (...n) => {
      const b = Buffer.alloc(n.length * 4);
      n.forEach((x, i) => b.writeUInt32LE(x >>> 0, i * 4));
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
  g.node({ name: card.name ?? "Car", children, extras: { tag: "KimpactCar", card } });
  return g.toBuffer();
}
function personGlb(options = {}) {
  const model = personModel(options), g = new Glb(), h = model.height, ids = [], rough = { cloth: 0.93, skin: 0.52, hair: 0.5, shoe: 0.62, eye: 0.08 };
  for (const [name, up, x, y] of BONES) {
    const p = up && BONES.find((b) => b[0] === up), id = g.node({ name, translation: [(x - (p?.[2] ?? 0)) * h, (y - (p?.[3] ?? 0)) * h, 0] }, false);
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

// files:files
var WEB = { "body.js": "// What a blow does to a person, how heavy each part of the body is and how far joints bend.\n// The curves come from crash research and give the risk for an average adult. They make a game\n// believable. They are no tool for judging real accidents.\nimport { V, add, sub, mul, dot, len, clamp } from './vec.js'\n\nconst G = 9.81\nconst logistic = (a, b, x) => 1 / (1 + Math.exp(a - b * x))\nfunction normal(z) {\n  const t = 1 / (1 + 0.2316419 * Math.abs(z)), tail = 0.3989423 * Math.exp((-z * z) / 2) * t * (0.3193815 + t * (-0.3565638 + t * (1.781478 + t * (-1.821256 + t * 1.330274))))\n  return z > 0 ? 1 - tail : tail\n}\nconst from0 = (a, b, x) => Math.max(0, logistic(a, b, x) - logistic(a, b, 0))\nexport const Injury = {\n  // Serious injury (AIS 3+): HIC15 by the NCAP curve in 73 FR 40016, and peak chest acceleration in g.\n  head: hic => (hic <= 1 ? 0 : normal((Math.log(hic) - 7.45231) / 0.73998)),\n  chest: g => from0(3.1493, 0.063, g),\n  // Death and severe injury (AIS 4+) of a pedestrian at an impact speed, fitted to Tefft 2011.\n  pedestrian: kmh => from0(5.06, 0.0759, kmh) / (1 - logistic(5.06, 0.0759, 0)),\n  pedestrianSevere: kmh => from0(4.55, 0.0915, kmh) / (1 - logistic(4.55, 0.0915, 0)),\n  // Half of adults die from about 15 m (17 m/s).\n  fall: speed => from0(7.5, 0.444, speed),\n  any: (a, b) => 1 - (1 - a) * (1 - b),\n  damage: (death, serious) => Math.min(100, death * 200 + serious * 25)\n}\n/**\n * Share of body weight per part, men, de Leva 1996. Joints in degrees: bend is a hinge from straight\n * to fully bent, + is forward. Otherwise a cone around tilt (forward, outward) with a half angle and a\n * twist. strong: what trained muscles hold, in Nm.\n */\nexport const Mass = { Head: 0.0694, UpperTorso: 0.3229, LowerTorso: 0.1117, UpperArm: 0.0271, LowerArm: 0.0162, Hand: 0.0061, UpperLeg: 0.1416, LowerLeg: 0.0433, Foot: 0.0137 }\nexport const Joints = {\n  Neck: { tilt: [0, 0], cone: 50, twist: 60, strong: 25, slack: 1.5 }, Waist: { tilt: [12, 0], cone: 32, twist: 30, strong: 160, slack: 8 }, Shoulder: { tilt: [55, 40], cone: 92, twist: 70, strong: 60, slack: 1.5 },\n  Elbow: { bend: [0, 145], strong: 55, slack: 0.8 }, Wrist: { tilt: [0, 0], cone: 60, twist: 5, strong: 10, slack: 0.3 }, Hip: { tilt: [48, 8], cone: 64, twist: 35, strong: 180, slack: 3 },\n  Knee: { bend: [-140, 0], strong: 170, slack: 1.5 }, Ankle: { tilt: [-12, 0], cone: 32, twist: 12, strong: 90, slack: 1 }\n}\nexport const tone = (since, stunned) => (since < 0.12 ? 0.05 : since < stunned ? 0.03 : Math.min(0.35, 0.03 + (since - stunned) * 0.25))\n/** ['stand' | 'stagger' | 'fall', steps] after a push that changed the speed by `push` m/s. */\nexport function balance(push, height = 1.75, weak = 0) {\n  const tip = push / Math.sqrt(G / (height * 0.55)), reach = 0.36 * height * (1 - 0.6 * clamp(weak, 0, 1))\n  if (tip < 0.1) return ['stand', 0]\n  return tip < reach * 1.6 ? ['stagger', Math.ceil((tip - 0.1) / (reach * 0.55))] : ['fall', 0]\n}\nexport function landing(speed) {\n  const over = Math.max(0, speed - 5), death = over > 0 ? Injury.fall(speed) : 0, legs = clamp(over / 7, 0, 1)\n  return { damage: Injury.damage(death, legs * 0.8), legs, stunned: legs * 2.5, down: speed > 6.5, death }\n}\nexport function struck(speed) {\n  const kmh = speed * 3.6, death = Injury.pedestrian(kmh), severe = Injury.pedestrianSevere(kmh)\n  return { damage: Injury.damage(death, severe), legs: clamp((kmh - 12) / 40, 0, 1), stunned: clamp(severe * 6, 0, 6), down: kmh > 7, death }\n}\nexport function seated(o) {\n  const serious = Injury.any(Injury.head(o.hic), Injury.chest(o.chestG))\n  let death = Injury.any(Injury.head(o.hic * 0.45), Math.max(0, Injury.chest(o.chestG * 0.7) - 0.12))\n  if (o.ejected) death = Injury.any(death, 0.35)\n  return { damage: o.headG < 25 && o.chestG < 22 ? 0 : Injury.damage(death, serious), legs: 0, stunned: Math.min(6, o.hic / 250), down: false, death }\n}\nexport const newGait = () => ({ velocity: V(), lean: V() })\n/** Walking with weight: the speed the legs can deliver and the lean in radians. */\nexport function walk(g, want, dt, grip = 1, hurt = 0) {\n  const limp = 1 - 0.65 * clamp(hurt, 0, 1)\n  want = mul(want, limp)\n  const gap = sub(want, g.velocity), need = len(gap), slowing = dot(want, g.velocity) < dot(g.velocity, g.velocity) * 0.98\n  const most = Math.min(slowing ? 8 : 6, 0.85 * G * grip) * limp, change = need > 1e-4 ? mul(gap, Math.min(need, most * dt) / need) : V()\n  g.velocity = add(g.velocity, change)\n  let lean = mul(change, 0.55 / Math.max(dt, 1e-4) / G)\n  if (len(lean) > 0.35) lean = mul(lean, 0.35 / len(lean))\n  g.lean = add(g.lean, mul(sub(lean, g.lean), Math.min(1, dt * 9)))\n  return [g.velocity, g.lean]\n}\n", "car.js": "// A whole car. The physics engine of your game moves one solid box. This\n// module works out every force on it in small steps of its own, so a car drives the same at any\n// frame rate. Metres, kilograms, seconds, newtons. x right, y up, z back, as in three.js.\nimport { V, add, sub, mul, dot, cross, len, unit, clamp, turn } from './vec.js'\nimport { newTire, stepTire, surface, wetness } from './tire.js'\nimport { newCrush, stepCrush, depth } from './crush.js'\nimport { stepOccupant } from './occupant.js'\n\nconst G = 9.81, STEP = 1 / 480, RPM = 9.5493, RAYS = [0, 0.6, -0.6]\nconst sign = Math.sign\n\nexport function newCar(spec) {\n  const wheels = [0, 1, 2, 3].map(i => {\n    const front = i < 2, left = i % 2 ? 1 : -1, axle = front ? spec.axles.front : spec.axles.rear\n    return { mount: V((left * axle.track) / 2, axle.mount, axle.z), front, left, reach: axle.rest, speed: 0, spin: 0, turn: 0, angle: 0, tire: newTire(), load: axle.load, abs: false, heat: 40, flat: false, bent: 0, jam: 0, drive: spec.driven[i], grounded: false, bump: 0, along: 0 }\n  })\n  return { spec, wheels, crush: newCrush(spec.crush), rpm: spec.engine.idle, gear: 1, shifting: 0, since: 1, wait: 0, throttle: 0, boost: 0, steer: 0, coolant: 1, temp: 90, alive: true, water: 0, gravity: V(0, -G, 0), accel: V(), travelled: 0, occupants: {}, skid: 0, outside: null }\n}\n\n/** Start at `speed` m/s with turning wheels and a fitting gear. */\nexport function setSpeed(s, speed) {\n  const { tire, gears: box, engine } = s.spec, turnRate = speed / tire.radius\n  for (const w of s.wheels) { w.spin = turnRate; w.along = speed }\n  if (speed <= 0) return\n  const at = g => turnRate * box.ratios[g - 1] * box.final * RPM\n  s.gear = 1\n  while (s.gear < box.ratios.length && at(s.gear) > engine.redline * 0.45) s.gear++\n  s.rpm = Math.max(engine.idle, at(s.gear))\n}\n\n/** Three rays per wheel. cast(origin, vector) returns { t, normal, surface, velocity } or null. */\nexport function feelGround(s, b, cast) {\n  return s.wheels.map(w => {\n    const axle = w.front ? s.spec.axles.front : s.spec.axles.rear, r = s.spec.tire.radius, top = add(b.p, turn(b, w.mount))\n    const down = mul(b.y, -(axle.longest + r + 0.15 + Math.max(0, -dot(b.v, b.y)) / 30))\n    let best = Infinity, hit = null\n    for (const part of RAYS) {\n      const ahead = part * r, h = cast(sub(top, mul(b.z, ahead)), down)\n      if (h && dot(h.normal, b.y) > 0.3) {\n        const bottom = h.t - Math.sqrt(r * r - ahead * ahead) + r\n        if (bottom < best) { best = bottom; hit = h }\n      }\n    }\n    return hit && { point: sub(top, mul(b.y, best)), normal: hit.normal, surface: hit.surface ?? surface(), velocity: hit.velocity }\n  })\n}\n\nexport function torqueAt(curve, rpm) {\n  if (rpm <= curve[0][0]) return curve[0][1] * Math.max(0, rpm / curve[0][0])\n  for (let i = 1; i < curve.length; i++) if (rpm <= curve[i][0]) { const [x0, y0] = curve[i - 1], [x1, y1] = curve[i]; return y0 + ((y1 - y0) * (rpm - x0)) / (x1 - x0) }\n  return 0\n}\nfunction ratio(s) { const g = s.gear, box = s.spec.gears; return g === 0 ? 0 : g < 0 ? -box.reverse * box.final : box.ratios[g - 1] * box.final }\n\nfunction choose(s, speed, want, dt) {\n  const e = s.spec.engine, box = s.spec.gears, n = box.ratios.length\n  s.since += dt\n  if (s.shifting > 0) { s.shifting -= dt; return }\n  if (s.gear < 1 || n < 2 || s.since < 0.35) return\n  const at = g => (Math.abs(speed) / s.spec.tire.radius) * box.ratios[g - 1] * box.final * RPM, calm = e.idle * 2.1 + (e.redline * 0.955 - e.idle * 2.1) * want ** 1.3\n  let g = s.gear\n  if (g < n && at(g) > calm) g++\n  else if (g > 1 && at(g) < e.idle * 1.45 + (e.redline * 0.9 - e.idle * 1.45) * want ** 2.2 && at(g - 1) < Math.min(calm * 0.94, e.redline * 0.93)) g--\n  if (g !== s.gear) { s.gear = g; s.shifting = box.shift; s.since = 0 }\n}\nfunction steering(s, b, i, speed, dt) {\n  const k = s.spec.steer, v = Math.max(Math.abs(speed), 1), useful = (s.spec.wheelbase * s.spec.tire.grip * G) / (v * v) + s.spec.tire.slipY * 1.15\n  let want = clamp(i.steer ?? 0, -1, 1) * Math.min(k.lock, Math.max(useful, 0.035))\n  if (speed > 4) { const slide = Math.atan2(dot(b.v, b.x) + dot(b.w, b.y) * s.spec.axles.front.z, speed); if (Math.abs(slide) > 0.05) want += slide * k.assist }\n  s.steer += clamp(clamp(want, -k.lock, k.lock) - s.steer, -k.rate * dt, k.rate * dt)\n}\n\n/**\n * Moves everything on by one frame.\n * input: { throttle, brake, steer, handbrake, gear?, clutch? }, 0..1, steer -1..1 (right is +).\n * Returns the mean { force, torque } in world axes about the centre of mass, without gravity,\n * and `body`, where the car would be if nothing else touched it.\n */\nexport function stepCar(s, start, input, ground, hits, time) {\n  const k = s.spec, n = Math.max(1, Math.ceil(time / STEP - 0.01)), dt = time / n, b = { ...start }, e = k.engine, box = k.gears, r = k.tire.radius, wheels = s.wheels\n  let total = V(), twist = V()\n  const fwd = -dot(b.v, b.z), hold = clamp(input.handbrake ?? 0, 0, 1), touching = !!hits?.length\n  let gas = clamp(input.throttle ?? 0, 0, 1), stop = clamp(input.brake ?? 0, 0, 1)\n  const manual = input.gear !== undefined && input.gear !== null\n  if (manual) {\n    if (input.gear !== s.gear && s.shifting <= 0) { s.gear = clamp(Math.round(input.gear), -1, box.ratios.length); s.shifting = box.shift }\n  } else {\n    s.wait = stop > 0 && gas === 0 && Math.abs(fwd) < 0.4 && hold === 0 ? s.wait + time : 0\n    if (s.wait > 0.35 && s.gear > 0) s.gear = -1\n    else if (gas > 0 && fwd > -0.6 && s.gear < 1) s.gear = 1\n    if (s.gear === -1) [gas, stop] = [stop, gas]\n    choose(s, fwd, gas, time)\n  }\n  if (!s.alive) gas = 0\n  if (gas === 0 && stop === 0 && Math.abs(fwd) < 0.3 && !manual) stop = 0.4\n  steering(s, b, input, fwd, time)\n\n  const gear = ratio(s), I = k.inertia, iw = k.tire.inertia, L = k.wheelbase, esc = [0, 0, 0, 0]\n  s.skid = 0\n  for (let q = 0; q < n; q++) {\n    let force = V(), torque = V()\n    const speed = -dot(b.v, b.z), yaw = dot(b.w, b.y)\n    const locked = e.idle === 0 || Math.abs(wheels.reduce((sum, w) => sum + w.drive * w.spin, 0) * gear) * RPM >= e.idle * 1.6\n    let cap = Infinity\n    if (k.aids.tc && gear !== 0) {\n      cap = 0\n      const heavy = iw + (e.inertia * gear * gear) / 2, way = sign(gear)\n      for (const w of wheels) if (w.drive > 0) cap += Math.max(0, w.tire.fx * way * r + (heavy * ((Math.max(w.along * way, 0) * (1 + 0.9 * k.tire.slipX) + 0.35) / r - w.spin * way)) / 0.05)\n      cap /= Math.abs(gear) * box.efficiency\n    }\n    s.throttle += (gas - s.throttle) * Math.min(1, dt / 0.06)\n    s.boost += (s.throttle - s.boost) * Math.min(1, dt / (s.throttle > s.boost ? e.lag : 0.1))\n    const rpm = s.rpm, now = s.shifting > 0 || rpm > e.redline ? 0 : s.throttle, drag = e.drag[0] + e.drag[1] * rpm\n    let te\n    if (s.alive) {\n      te = Math.min(torqueAt(e.torque, rpm) * (e.lag > 0 ? 0.55 + 0.45 * s.boost : 1) * e.scale * now, locked ? cap : Infinity) - drag * (1 - now)\n      if (e.idle > 0 && rpm < e.idle * 1.1) te += (e.idle * 1.1 - rpm) * 0.35\n    } else te = -drag - (rpm > 1 ? 20 : 0)\n\n    esc.fill(0)\n    if (k.aids.esc && speed > 6 && hold === 0) {\n      const most = (0.95 * k.tire.grip * G) / speed, ask = clamp((-speed * s.steer) / (L * (1 + (speed / k.steer.calm) ** 2)), -most, most), off = yaw - ask\n      if (Math.abs(off) > 0.09) {\n        const press = Math.min((Math.abs(off) - 0.09) * 9000, 2600)\n        if (off * (Math.abs(ask) > 0.02 ? sign(ask) : sign(yaw)) > 0) esc[yaw > 0 ? 1 : 0] = press\n        else esc[ask > 0 ? 2 : 3] = press * 0.6\n      }\n    }\n    const roll = [(wheels[1].reach - wheels[0].reach) * k.axles.front.bar, (wheels[3].reach - wheels[2].reach) * k.axles.rear.bar]\n\n    for (let i = 0; i < 4; i++) {\n      const w = wheels[i], axle = w.front ? k.axles.front : k.axles.rear, arm = turn(b, w.mount), g = ground[i], tire = w.tire, radius = w.flat ? r * 0.75 : r, m = k.tire.mass\n      let angle = w.bent\n      if (w.front && s.steer !== 0) { const t = Math.tan(s.steer); angle += Math.atan((L * t) / (L + (k.steer.ackermann * w.left * -t * axle.track) / 2)) }\n      w.angle = angle\n      let away = Infinity, up = 1\n      const moving = g?.velocity ?? V()\n      if (g) { up = dot(b.y, g.normal); if (up > 0.2) away = dot(sub(add(b.p, arm), g.point), g.normal) / up - radius }\n      if (g && g.surface.rough > 0) { w.bump = g.surface.rough * (Math.sin(s.travelled * 9.7 + (i + 1) * 2.1) + 0.6 * Math.sin(s.travelled * 23.3 + (i + 1) * 4.3)) * 0.5; away -= w.bump }\n      const squeeze = w.reach - away\n      let fz = 0\n      if (g && squeeze > 0) fz = Math.max(0, k.tire.stiffness * squeeze + 350 * (w.speed - dot(sub(add(b.v, cross(b.w, arm)), moving), g.normal) / up))\n      const damp = (w.speed < 0 ? axle.bump : axle.rebound) / (1 + Math.abs(w.speed) * 0.35), short = axle.shortest + 0.02 - w.reach\n      let fs = Math.max(0, axle.spring * (axle.free - w.reach)) + (w.front ? roll[0] : roll[1]) * -w.left\n      if (short > 0) fs += (short * 90e3 + short * short * 1.5e6) * (w.speed > 0 ? 0.3 : 1)\n      w.speed += ((fs + m * G - fz * up) / m) * dt\n      w.speed /= 1 + (damp * dt) / m\n      fs -= damp * w.speed\n      w.reach += w.speed * dt\n      if (w.reach > axle.longest) { w.reach = axle.longest; w.speed = Math.min(0, w.speed); if (fz === 0) fs = 0 }\n      else if (w.reach < axle.shortest - 0.03) { w.reach = axle.shortest - 0.03; w.speed = Math.max(0, w.speed) }\n      const push = mul(b.y, fs + (fz > 0 ? m * G : 0))\n      force = add(force, push); torque = add(torque, cross(arm, push))\n      w.load = fz; w.grounded = fz > 0\n      let vx = 0\n      const rolling = r - clamp(squeeze, 0, 0.05) / 3\n      if (g && fz > 0) {\n        let ahead = add(mul(b.z, -Math.cos(angle)), mul(b.x, Math.sin(angle)))\n        ahead = unit(sub(ahead, mul(g.normal, dot(ahead, g.normal))))\n        const right = cross(ahead, g.normal), v = sub(add(b.v, cross(b.w, sub(arm, mul(b.y, w.reach + radius)))), moving)\n        vx = dot(v, ahead)\n        const mu = k.tire.grip * g.surface.grip * wetness(g.surface, s.water, Math.abs(vx), k.tire.pressure) * (w.flat ? 0.45 : 1)\n        stepTire(tire, k.tire, g.surface, mu, vx, dot(v, right), w.spin * rolling, fz, -w.left * axle.camber, dt)\n        const f = add(mul(ahead, tire.fx), mul(right, tire.fy))\n        force = add(force, f); torque = add(torque, cross(sub(arm, mul(b.y, w.reach + radius - axle.link)), f))\n        if (tire.slip > 1.6 && Math.abs(vx) + Math.abs(w.spin * r) > 2) s.skid = Math.max(s.skid, Math.min(1, (tire.slip - 1.6) / 2))\n      } else stepTire(tire, k.tire, surface(), 0, 0, 0, 0, 0, 0, dt)\n      w.spin -= ((tire.fx * rolling) / iw) * dt\n      w.along = vx\n      let want = stop * axle.brake * (1 - 0.5 * clamp((w.heat - 450) / 400, 0, 1))\n      w.abs = false\n      if (k.aids.abs && Math.abs(vx) > 1.5 && fz > 0) {\n        const way = sign(vx), goal = (vx * (1 - 0.95 * Math.max(tire.peakX, 0.05))) / r, most = Math.max(0, -tire.fx * way * r + (iw * (w.spin - goal) * way) / 0.012)\n        w.abs = want > most; want = Math.min(want, most)\n      }\n      want += esc[i] + (w.front ? 0 : hold * k.brakes.hand) + w.jam\n      const slow = ((want + (g && fz > 0 ? g.surface.rolling * (w.flat ? 6 : 1) * fz * r : 0.4)) / iw) * dt\n      w.heat += ((want * Math.abs(w.spin)) / 4200 - (w.heat - 25) * (0.004 + Math.abs(speed) * 0.0006)) * dt\n      w.spin = Math.abs(w.spin) <= slow ? 0 : w.spin - sign(w.spin) * slow\n    }\n\n    let we = rpm / RPM + (te / e.inertia) * dt\n    if (gear !== 0) {\n      let wg = 0, inv = 0\n      for (const w of wheels) { wg += w.drive * w.spin * gear; inv += (w.drive * w.drive * gear * gear) / iw }\n      let grab = e.peak * 1.6\n      if (s.shifting > 0) grab = 0\n      else if (!locked) grab = gas === 0 && !manual ? 0 : clamp((we * RPM - (e.idle * 1.05 + (e.launch - e.idle) * s.throttle)) * 1.1, gas > 0 ? 12 : 0, e.peak * 1.6)\n      if (!locked) grab = Math.min(grab, Math.max(12, cap))\n      if (wheels.some(w => w.abs && w.drive > 0)) grab = 0\n      if (input.clutch) grab *= 1 - clamp(input.clutch, 0, 1)\n      const pass = clamp((we - wg) / (1 / e.inertia + inv) / dt, -grab, grab), out = pass * gear * (pass > 0 ? box.efficiency : 1)\n      we -= (pass / e.inertia) * dt\n      for (const w of wheels) w.spin += ((out * w.drive) / iw) * dt\n      for (const [i, j, still, part] of k.locks) {\n        const a = wheels[i], c = wheels[j], most = still + part * Math.abs(out), t = clamp(((a.spin - c.spin) * iw) / 2 / dt, -most, most)\n        a.spin -= (t / iw) * dt; c.spin += (t / iw) * dt\n      }\n    }\n    s.rpm = clamp(we * RPM, 0, e.redline * 1.15)\n\n    const flow = len(b.v)\n    if (flow > 1) {\n      const lift = -0.6125 * speed * speed, f = mul(b.y, lift * k.aero.front), h = mul(b.y, lift * k.aero.rear)\n      force = add(add(sub(force, mul(b.v, 0.6125 * k.aero.drag * flow)), f), h)\n      torque = add(torque, add(cross(mul(b.z, k.axles.front.z), f), cross(mul(b.z, k.axles.rear.z), h)))\n    }\n    if (touching) { const [f, t] = stepCrush(s.crush, hits, b, dt); force = add(force, f); torque = add(torque, t) }\n\n    if (s.outside) { force = add(force, s.outside.force); torque = add(torque, s.outside.torque) }\n    total = add(total, force); twist = add(twist, torque)\n    const a = mul(force, 1 / k.mass)\n    b.v = add(b.v, mul(add(a, s.gravity), dt)); b.p = add(b.p, mul(b.v, dt))\n    let wb = V(dot(b.w, b.x), dot(b.w, b.y), dot(b.w, b.z))\n    const t = sub(V(dot(torque, b.x), dot(torque, b.y), dot(torque, b.z)), cross(wb, V(wb.x * I.x, wb.y * I.y, wb.z * I.z)))\n    wb = add(wb, V((t.x / I.x) * dt, (t.y / I.y) * dt, (t.z / I.z) * dt))\n    b.w = turn(b, wb)\n    b.x = unit(add(b.x, mul(cross(b.w, b.x), dt)))\n    const y = add(b.y, mul(cross(b.w, b.y), dt))\n    b.y = unit(sub(y, mul(b.x, dot(y, b.x))))\n    b.z = cross(b.x, b.y)\n    s.travelled += Math.abs(speed) * dt\n    s.accel = V(dot(a, b.x), dot(a, b.y) - G, dot(a, b.z))\n    const people = Object.values(s.occupants)\n    if (touching || len(s.accel) > 25) { const flat = V(s.accel.x, 0, s.accel.z); for (const o of people) stepOccupant(o, flat, dt, touching ? depth(s.crush, o.door > 0 ? 'right' : 'left')[1] : 0) }\n    else for (const o of people) if (o.awake > 0) stepOccupant(o, V(), dt)\n  }\n  for (const w of wheels) w.turn = (((w.turn + w.spin * time) % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI)\n  s.outside = null\n  wear(s, time)\n  return { force: mul(total, 1 / n), torque: mul(twist, 1 / n), body: b }\n}\n\n/** What a crash leaves behind: a leaking radiator, crooked wheels, flat tyres. */\nexport function wear(s, dt) {\n  const c = s.crush\n  if (c.worst > 0.02) {\n    const mean = depth(c, 'front')[0], front = c.zones[0].columns\n    if (mean > 0.18) s.coolant = Math.max(0, s.coolant - (dt * mean) / 25)\n    if (mean > 0.62) s.alive = false\n    for (let i = 0; i < 2; i++) {\n      const deep = front[i ? 8 : 0].bent, w = s.wheels[i]\n      w.bent = Math.max(Math.abs(w.bent), clamp((deep - 0.25) * 0.35, 0, 0.2)) * -w.left\n      if (deep > 0.5) { w.jam = 1500 * Math.min(1, (deep - 0.5) * 8); w.flat = true }\n    }\n  }\n  s.temp += (90 + (1 - s.coolant) * 160 - s.temp) * dt * (0.01 + (0.03 * s.rpm) / 6000)\n  if (s.temp > 135) s.alive = false\n}\n", "carmodel.js": "// Builds the bodywork of a car from its data sheet: one smooth skin, cut into paint, glass, lamps\n// and trim. Everything is geometry, so every part can be dented. Positions are in metres relative\n// to the centre of mass, the same as in the physics.\nimport { Kit, sheet, ribbon, lathe, block, blob, line, mix, smooth, box, poly, norm, cross3, sub3 } from './shape.js'\n\n// Side views, in shares of length and height. x runs from nose to tail.\nconst STYLES = {\n  hatch: { hood: [[0, 0.5], [0.03, 0.535], [0.1, 0.6], [0.2, 0.655], [0.275, 0.685]], belt: [[0, 0.5], [0.05, 0.545], [0.15, 0.605], [0.26, 0.64], [0.6, 0.66], [0.95, 0.695], [1, 0.69]], base: [0.262, 0.985], roof: [0.465, 0.905], crown: [[0.465, 0.965], [0.56, 0.995], [0.66, 1], [0.8, 0.985], [0.905, 0.945]], pillar: 0.585, rear: 0.83, tail: 0.69 },\n  sedan: { hood: [[0, 0.48], [0.03, 0.52], [0.1, 0.59], [0.2, 0.65], [0.285, 0.685]], belt: [[0, 0.48], [0.05, 0.53], [0.15, 0.6], [0.27, 0.64], [0.6, 0.665], [0.9, 0.7], [1, 0.695]], base: [0.272, 0.875], roof: [0.46, 0.7], crown: [[0.46, 0.965], [0.53, 0.995], [0.6, 1], [0.7, 0.965]], pillar: 0.565, rear: 0.735, tail: 0.725 },\n  van: { hood: [[0, 0.42], [0.02, 0.45], [0.06, 0.5], [0.12, 0.545], [0.17, 0.57]], belt: [[0, 0.42], [0.04, 0.46], [0.1, 0.52], [0.17, 0.555], [0.6, 0.56], [1, 0.56]], base: [0.155, 0.992], roof: [0.345, 0.965], crown: [[0.345, 0.965], [0.45, 0.99], [0.6, 1], [0.965, 0.985]], pillar: 0.4, rear: 0.4, tail: 0.56 }\n}\nconst N3 = (S, u, v, eu, ev) => norm(cross3(sub3(S(u + eu, v), S(u - eu, v)), sub3(S(u, v + ev), S(u, v - ev))))\n\n/**\n * spec: from deriveSpec. detail 1 is for close-ups, 0.5 for traffic.\n * Returns { meshes, wheels }: body meshes, and one wheel to be placed four times.\n */\nexport function carModel(spec, { detail = 1 } = {}) {\n  const k = spec.card, L = k.length, H = k.height, W = k.width, style = STYLES[k.body ?? 'hatch'] ?? STYLES.hatch, van = k.body === 'van'\n  const nose = spec.crush.nose, zOf = s => s * L - nose, yOf = h => h - spec.comHeight\n  const hood = line(style.hood.map(([x, y]) => [x, y * H])), belt = line(style.belt.map(([x, y]) => [x, y * H]))\n  const r = spec.tire.radius, wheelS = [(spec.axles.front.z + nose) / L, (spec.axles.rear.z + nose) / L], floor = 0.17, a = W / 2\n  const kit = new Kit()\n\n  // Outline seen from above: a circle of angles, walked evenly. 0 is the middle of the nose, half a turn the tail.\n  const outline = (t, hx, s0, s1, nf, nr) => {\n    const c = Math.cos(t), s = Math.sin(t), n = c > 0 ? nf : nr, q = (Math.abs(c) ** n + Math.abs(s) ** n) ** (-1 / n)\n    // The nose is bowed a little more than the tail.\n    return [s * q * hx, mix(s0, s1, 0.5 - 0.5 * c * q + (c > 0 ? 0.034 : -0.014) * (s * q) ** 2 * c * c)]\n  }\n  const evenly = (hx, s0, s1, nf, nr, n) => {\n    const m = 4000, at = [0]\n    let last = outline(0, hx, s0, s1, nf, nr)\n    for (let i = 1; i <= m; i++) { const p = outline((i / m) * 2 * Math.PI, hx, s0, s1, nf, nr); at.push(at[i - 1] + Math.hypot(p[0] - last[0], (p[1] - last[1]) * L)); last = p }\n    const out = []\n    for (let i = 0, j = 0; i <= n; i++) { const d = (at[m] * i) / n; while (j < m && at[j] < d) j++; out.push((j / m) * 2 * Math.PI) }\n    out[n] = 2 * Math.PI\n    return out\n  }\n  // How far the skin lies inside the outline, from sill (0) to top (1).\n  const flank = line([[0, 0.075], [0.06, 0.03], [0.16, 0.016], [0.3, 0.012], [0.5, 0.004], [0.63, 0], [0.7, 0.002], [0.74, 0.012], [0.86, 0.022], [0.95, 0.048], [1, 0.092]])\n  const face = line([[0, 0.12], [0.1, 0.055], [0.25, 0.018], [0.42, 0.004], [0.55, 0], [0.66, 0.012], [0.8, 0.034], [0.92, 0.07], [1, 0.135]])\n  const stern = line([[0, 0.1], [0.1, 0.04], [0.3, 0.004], [0.42, 0], [0.47, 0.018], [0.7, 0.024], [0.9, 0.04], [1, 0.075]])\n  const nf = 5.2, nr = van ? 7 : 5\n  const top = s => (s > 0.95 ? mix(belt(s), belt(0.95), 0.5) : belt(s))\n  const shell = (t, v) => {\n    const [x, s] = outline(t, a, 0, 1, nf, nr), e = 1e-3, [x1, s1] = outline(t + e, a, 0, 1, nf, nr), [x0, s0] = outline(t - e, a, 0, 1, nf, nr)\n    let nx = (s1 - s0) * L, nz = -(x1 - x0)\n    const l = Math.hypot(nx, nz) || 1\n    nx /= l; nz /= l\n    const front = smooth(0.35, 0.9, -nz), back = smooth(0.35, 0.9, nz)\n    // Wings swell around the wheels.\n    const swell = 0.042 * wheelS.reduce((q, w) => q + Math.exp(-(((s - w) * L) ** 2) / 0.12), 0) * Math.sin(Math.min(1, v * 1.25) * Math.PI) * Math.abs(nx)\n    const inset = flank(v) * (1 - front - back) + face(v) * front + stern(v) * back + 0.016 - swell\n    return [x - nx * inset, yOf(mix(floor, top(s), v)), zOf(s) - nz * inset]\n  }\n  const D = Math.max(0.3, detail), nT = Math.round(330 * D), nV = Math.round(40 * D) + 8, ts = evenly(a, 0, 1, nf, nr, nT), vs = Array.from({ length: nV + 1 }, (_, i) => i / nV)\n  const share = p => (p[2] + nose) / L, arch = r + 0.055\n  const archCut = p => (Math.abs(p[0]) < a * 0.7 ? 9 : Math.min(...wheelS.map(w => Math.hypot(p[2] - zOf(w), (p[1] - yOf(r + 0.005)) * 0.98) - arch)))\n  const h = p => p[1] + spec.comHeight, isFront = p => p[2] < zOf(0.2), isRear = p => p[2] > zOf(0.86)\n  // Lamps and grille are drawn in the front view: x, height.\n  const lampY = belt(0.03) - 0.085, lampF = p => (isFront(p) ? poly(Math.abs(p[0]) + Math.max(0, share(p) - 0.03) * 1.6, h(p), [[0.4, lampY - 0.03], [0.44, lampY + 0.035], [0.98, lampY + 0.075], [1.02, lampY + 0.0], [0.72, lampY - 0.05]], 0.012) : 9)\n  const tailY = van ? 0.95 : belt(0.97) - 0.13\n  const lampR = p => (isRear(p) ? (van ? box(Math.abs(p[0]) + (1 - share(p)) * 1.2, h(p), a - 0.02, tailY, 0.1, 0.19, 0.03) : poly(Math.abs(p[0]) + Math.max(0, 0.985 - share(p)) * 1.8, h(p), [[0.36, tailY - 0.02], [0.4, tailY + 0.055], [0.98, tailY + 0.075], [0.98, tailY - 0.05], [0.62, tailY - 0.06]], 0.012)) : 9)\n  const grille = p => (isFront(p) && Math.abs(p[0]) < 0.8 ? box(p[0], h(p), 0, lampY + 0.0, 0.37, 0.026, 0.02) : 9)\n  const intake = p => (isFront(p) && Math.abs(p[0]) < 0.9 ? poly(Math.abs(p[0]), h(p), [[-0.1, 0.27], [-0.1, 0.43], [0.45, 0.43], [0.66, 0.4], [0.7, 0.3], [0.62, 0.27]], 0.012) : 9)\n  const skirt = p => h(p) - (isRear(p) ? 0.36 : 0.215) - 0.02 * smooth(0.3, 0.6, Math.abs(p[0]))\n  sheet(kit, 'body', shell, ts, vs, {\n    cuts: [archCut, lampF, lampR, grille, intake, skirt], round: true, flip: true,\n    pick: p => (archCut(p) < 0 ? null : lampF(p) < 0 || lampR(p) < 0 || grille(p) < 0 || intake(p) < 0 ? null : skirt(p) < 0 ? 'trim' : 'paint')\n  })\n  // Lamps sit in their holes: a dark bowl behind, light strips, a clear cover flush with the skin.\n  const inner = (name, material, cut, depth, only = () => true) => sheet(kit, name, shell, ts, vs, { cuts: [cut], round: true, flip: true, lift: depth, pick: p => (cut(p) < 0.0005 && only(p) ? material : null) })\n  inner('lampFront', 'bowl', lampF, -0.03); inner('lampFront', 'cover', lampF, 0.001)\n  inner('lampRear', 'red', lampR, 0.001)\n  inner('grille', 'black', grille, -0.012); inner('grille', 'mesh', intake, -0.028)\n  const along = (f, n = 40) => Array.from({ length: n + 1 }, (_, i) => f(i / n))\n  const strip = (name, material, S, pts, width, lift) => { const e = 1e-3, path = pts.map(([u, v]) => S(u, v)); ribbon(kit, name, material, path, pts.map(([u, v]) => N3(S, u, v, e, e).map(x => -x)), width, lift) }\n  // Finds the place on the skin for a point of the front, rear or side view.\n  const T = Math.PI, seek = (goal, t0, t1) => { let lo = t0, hi = t1; for (let i = 0; i < 40; i++) { const m = (lo + hi) / 2; goal(m) ? (lo = m) : (hi = m) } return (lo + hi) / 2 }\n  const vAt = (t, y) => { const s = outline(t, a, 0, 1, nf, nr)[1]; return Math.min(1, Math.max(0, (y - floor) / (top(s) - floor))) }\n  const atX = (x, y, rear) => { const q = seek(t => Math.abs(shell(t, vAt(t, y))[0]) < Math.abs(x), 0, T * 0.35), t = rear ? T - q : q; return [x < 0 ? 2 * T - t : t, vAt(t, y)] }\n  const atS = (s, y, side) => { const t = seek(q => share(shell(q, vAt(q, y))) < s, 0.02, T - 0.02); return [side < 0 ? 2 * T - t : t, vAt(t, y)] }\n  for (const q of [-1, 1]) {\n    // Daytime light: a thin hook. Main beams: two bright tiles.\n    strip('lampFront', 'light', shell, along(i => atX(q * mix(0.45, 0.79, i), lampY + mix(0.012, 0.042, i), false), 24), 0.014, -0.012)\n    for (const x of [0.56, 0.66]) strip('lampFront', 'beam', shell, along(i => atX(q * mix(x - 0.032, x + 0.032, i), lampY - 0.006, false), 4), 0.034, -0.018)\n    if (!van) strip('lampRear', 'glow', shell, along(i => atX(q * mix(0.42, 0.78, i), tailY + mix(0.026, 0.036, i), true), 24), 0.013, 0.004)\n    else strip('lampRear', 'glow', shell, along(i => atX(q * (a - 0.09), tailY - 0.13 + i * 0.26, true), 12), 0.03, 0.004)\n    // Doors, sills, handles.\n    const d0 = wheelS[0] + (arch + 0.1) / L, d1 = style.pillar, d2 = van ? 0 : Math.min(wheelS[1] + 0.012, style.rear), y0 = 0.3\n    const gap = (s, lo, hi, bow = 0) => strip('body', 'gap', shell, along(i => atS(s + bow * Math.sin(i * T), mix(lo, hi, i), q), 26), 0.006, 0.0012)\n    gap(d0, y0, belt(d0) - 0.005, -0.004); gap(d1, y0, belt(d1) - 0.005)\n    if (d2) { strip('body', 'gap', shell, along(i => { const y = mix(belt(d2) - 0.005, y0, i), bend = Math.max(0, y < r * 2 + 0.05 ? Math.sqrt(Math.max(0, (arch + 0.03) ** 2 - (y - r) ** 2)) / L : 0); return atS(Math.min(d2, wheelS[1] - bend), y, q) }, 60), 0.006, 0.0012); strip('body', 'gap', shell, along(i => atS(mix(d1, wheelS[1] - (arch + 0.03) / L, i), y0, q), 24), 0.006, 0.0012) }\n    strip('body', 'gap', shell, along(i => atS(mix(d0, d1, i), y0, q), 24), 0.006, 0.0012)\n    for (const s of d2 ? [d1 - 0.055, d2 - 0.058] : [d1 - 0.055]) { const [t, v] = atS(s, belt(s) - 0.125, q), p = shell(t, v), n = N3(shell, t, v, 1e-3, 1e-3).map(x => -x); block(kit, 'body', 'paint', p.map((x, i) => x + n[i] * 0.022), [0.018, 0.026, 0.2], 0.008); block(kit, 'body', 'black', p.map((x, i) => x + n[i] * 0.004), [0.012, 0.05, 0.13], 0.005) }\n    strip('body', 'trim', shell, along(i => atS(mix(wheelS[0] + (arch + 0.03) / L, wheelS[1] - (arch + 0.03) / L, i), 0.225, q), 30), 0.05, 0.004)\n    // The edge of the arch and the dark tub behind it.\n    for (const w of wheelS) {\n      const ring = kit.get('body', 'trim'), tub = kit.get('under', 'under'), path = along(i => { const g = mix(-0.32, T + 0.32, i); return [Math.cos(g), Math.sin(g)] }, 48), ids = []\n      for (const [c, s] of path) {\n        const y = yOf(r + 0.005) + s * arch * 1.0, z = zOf(w) + c * arch, y1 = Math.max(y, yOf(floor + 0.03)), x = (() => { const [t, v] = atS((z + nose) / L, y1 + spec.comHeight, q); return Math.abs(shell(t, v)[0]) })()\n        ids.push([ring.vertex([q * x, y1, z], [0, -s, -c]), ring.vertex([q * (x - 0.035), y1, z], [0, -s, -c]), tub.vertex([q * (x - 0.02), y1, z], [0, -s, -c]), tub.vertex([q * (a - 0.36), y1, z], [0, -s, -c]), tub.vertex([q * (a - 0.36), yOf(r), zOf(w)], [q, 0, 0])])\n      }\n      for (let i = 0; i < ids.length - 1; i++) { const A = ids[i], B = ids[i + 1], put = (m, x, y, z) => m.index.push(...(q > 0 ? [x, z, y] : [x, y, z])); put(ring, A[0], A[1], B[1]); put(ring, A[0], B[1], B[0]); put(tub, A[2], A[3], B[3]); put(tub, A[2], B[3], B[2]); put(tub, A[3], A[4], B[3]) }\n    }\n  }\n  // Bonnet, scuttle and the ledge at the tail: lines from one side to the other.\n  const deck = (u, v) => {\n    const [x, s] = outline(u, a, 0, 1, nf, nr), p = shell(u, 1), q = 1 - v, mid = s < 0.5 ? hood(s) : belt(0.97) + 0.012\n    const y = mix(yOf(mid) + 0.004, p[1], q ** 2.4)\n    // Two soft folds run along the bonnet.\n    const fold = s < 0.35 ? 0.007 * Math.exp(-(((Math.abs(p[0] * q) - 0.52 * a * (0.8 + s)) / 0.035) ** 2)) * smooth(0, 0.35, v) * smooth(0.02, 0.1, s) : 0\n    return [p[0] * q, y + fold, p[2] + (s < 0.1 ? -0.012 * (1 - q * q) : 0)]\n  }\n  const half = (from, to) => ts.filter(t => t >= from - 1e-9 && t <= to + 1e-9), rows = Array.from({ length: Math.round(16 * D) + 5 }, (_, i, l = Math.round(16 * D) + 4) => (i / l) ** 1.25)\n  const s0 = style.base[0], s1 = style.base[1], cut0 = seek(t => outline(t, a, 0, 1, nf, nr)[1] < s0 + 0.05, 0, T), cut1 = seek(t => outline(t, a, 0, 1, nf, nr)[1] < s1 - 0.05, 0, T)\n  const shut = p => (Math.abs(p[2] - zOf(s0 - 0.012)) < 0.2 ? p[2] - zOf(s0 - 0.012 - 0.018 * (p[0] / a) ** 2) : 9)\n  for (const [from, to, flip] of [[0.0005, cut0, true], [2 * T - cut0, 2 * T - 0.0005, true], [cut1, T, true], [T, 2 * T - cut1, true]]) sheet(kit, 'body', deck, [from, ...half(from, to), to].filter((t, i, l) => !i || t > l[i - 1] + 1e-6), rows, { cuts: [shut], flip, pick: p => (p[2] < 0 && shut(p) > 0 && shut(p) < 5 ? 'black' : 'paint') })\n  for (const q of [-1, 1]) {\n    const w = t => (q > 0 ? t : 2 * T - t), g = along(i => { const s = mix(0.035, s0 - 0.014, i), t = seek(x => outline(x, a, 0, 1, nf, nr)[1] < s, 0, T); return [w(t), 0.1] }, 40)\n    strip('body', 'gap', deck, g, 0.006, 0.0012)\n  }\n  // Glasshouse: base ring on the body, a smaller ring under the roof.\n  const roofY = line(style.crown.map(([x, y]) => [x, y * H])), hb = a - 0.112, hr = van ? a - 0.13 : a - 0.235, [c0, c1] = style.roof, gf = 4.4, gr = van ? 7 : 5.2\n  const cabin = (t, v) => {\n    const [bx, bs] = outline(t, hb, s0, s1, gf, gr), [rx, rs] = outline(t, hr, c0, c1, gf, gr)\n    const side = Math.abs(Math.sin(t)) ** 0.7, bow = Math.sin(v * T) * (0.02 + 0.012 * side), lean = v + 0.0 * v\n    const edge = 1 - Math.sqrt(Math.max(0, 1 - Math.max(0, (v - 0.86) / 0.14) ** 2)), k2 = Math.min(1, lean + edge * 0.0)\n    const yb = bs < 0.5 ? mix(hood(Math.min(bs, 0.3)), belt(bs), Math.min(1, Math.abs(bx) / hb) ** 3) - 0.012 : belt(Math.min(bs, 0.97)) - 0.01, yr = roofY(rs) - 0.045\n    const x = mix(bx, rx, k2), s = mix(bs, rs, k2), out = Math.abs(bx) / hb\n    return [x + Math.sign(bx) * bow * out ** 3 - Math.sign(bx) * edge * 0.045 * out ** 3, yOf(mix(yb, yr, v) + 0.0 * edge), zOf(s) + (bs < 0.4 ? -bow : bs > 0.7 ? bow : 0) * (1 - out ** 6) * 1.4 + (bs < 0.4 ? 1 : bs > 0.7 ? -1 : 0) * edge * 0.05 * (1 - out ** 6)]\n  }\n  const nG = Math.round(260 * D), tg = evenly(hb, s0, s1, gf, gr, nG), vg = Array.from({ length: Math.round(22 * D) + 7 }, (_, i, l = Math.round(22 * D) + 6) => i / l)\n  // Glass is drawn flat: windscreen across x, side windows along the car.\n  const heightAt = p => p, up = (u, v) => v * (H * (1 - 0.66)), side = p => share(p)\n  const lead = u => outline(u, hb, s0, s1, gf, gr), G = up(0, 1)\n  const wide = (u, v) => cabin(u, v)[0] / mix(hb, hr, v)\n  const front = (p, u, v) => (Math.cos(u) > 0 ? box(wide(u, v) * hb, up(u, v), 0, G * 0.48, hb * 0.925, G * 0.45, 0.05) : 9)\n  const rearGlass = (p, u, v) => (Math.cos(u) < 0 && !van ? box(wide(u, v) * hb, up(u, v), 0, G * 0.5, hb * 0.77, G * 0.38, 0.06) : 9)\n  const lo = 0.06 * G, hi = 0.87 * G, mm = L\n  const sideGlass = (() => {\n    const A = x => (s0 + (c0 - s0) * x) * mm, bp = style.pillar * mm, rp = style.rear * mm, slope = van ? 0 : (style.roof[1] - style.base[1]) * mm\n    const f = [[A(0.06) + 0.33, lo], [A(0.86) + 0.2, hi], [bp - 0.035, hi], [bp - 0.045, lo]], b = van ? null : [[bp + 0.045, lo], [bp + 0.035, hi], [rp - 0.12, hi], [rp + 0.02, lo + 0.03], [rp + 0.015, lo]]\n    const q = van || k.body === 'sedan' ? null : [[rp + 0.07, lo + 0.06], [rp - 0.055, hi], [rp + 0.06, hi - 0.01], [rp + 0.24, lo + 0.08]]\n    return (p, u, v) => { if (Math.abs(p[0]) < a * 0.5 || Math.abs(Math.sin(u)) < 0.55) return 9; const x = share(p) * mm, y = up(u, v); return Math.min(poly(x, y, f, 0.015), b ? poly(x, y, b, 0.015) : 9, q ? poly(x, y, q, 0.012) : 9) }\n  })()\n  const band = (p, u, v) => { if (Math.abs(p[0]) < a * 0.5 || Math.abs(Math.sin(u)) < 0.55) return 9; const x = share(p) * mm, y = up(u, v), A = (s0 + (c0 - s0) * (y / G)) * mm; return Math.max(A + 0.12 - x, x - (style.rear * mm + (van ? 0.02 : k.body === 'sedan' ? 0.05 : 0.2) - (y / G) * 0.1), y - hi - 0.02, lo - 0.02 - y) }\n  const glass = (p, u, v) => Math.min(front(p, u, v), rearGlass(p, u, v), sideGlass(p, u, v))\n  const seal = (p, u, v) => Math.min(front(p, u, v) - 0.018, rearGlass(p, u, v) - 0.018, band(p, u, v))\n  sheet(kit, 'cabin', cabin, tg, vg, { cuts: [front, rearGlass, sideGlass, seal], round: true, flip: true, pick: (p, u, v) => (glass(p, u, v) < 0 ? 'glass' : seal(p, u, v) < 0 ? 'black' : 'paint') })\n  const lid = (u, v) => {\n    const p = cabin(u, 1), q = 1 - v, [, s] = outline(u, hr, c0, c1, gf, gr)\n    return [p[0] * q, p[1] + 0.045 * (1 - Math.abs(q) ** 3) * smooth(c0, c0 + 0.09, s) * smooth(c1, c1 - 0.09, s), p[2]]\n  }\n  for (const [from, to] of [[0.0005, T], [T, 2 * T - 0.0005]]) sheet(kit, 'roof', lid, tg.filter(t => t >= from && t <= to).concat(to).filter((t, i, l) => !i || t > l[i - 1] + 1e-6), rows, { flip: true, pick: () => 'paint' })\n  // Everything that is bolted on.\n  for (const q of [-1, 1]) {\n    const m = [q * (a + 0.075), yOf(belt(s0 + 0.06) + 0.07), zOf(s0 + 0.075)], cs = Math.cos(0.12), sn = Math.sin(0.12) * q, ax = [[cs, 0, sn], [0, 1, 0], [-sn, 0, cs]]\n    blob(kit, 'mirror', 'paint', m, [0.215, 0.135, 0.105], 3.4, D > 0.6 ? 14 : 8, ax); block(kit, 'mirror', 'chrome', [m[0], m[1], m[2] + 0.05], [0.165, 0.092, 0.008], 0.004, ax); block(kit, 'mirror', 'black', [q * (a - 0.055), m[1] - 0.05, m[2] - 0.005], [0.17, 0.03, 0.05], 0.012)\n    block(kit, 'under', 'chrome', [q * 0.52, yOf(0.235), zOf(1) - 0.135], [0.095, 0.045, 0.1], 0.018)\n  }\n  const plate = (z, y, dir) => { block(kit, 'plate', 'plate', [0, yOf(y), z], [0.52, 0.112, 0.008], 0.003); block(kit, 'plate', 'eu', [dir * 0.243, yOf(y), z + dir * 0.0006], [0.032, 0.106, 0.0085], 0.002) }\n  plate(shell(0.0005, vAt(0.0005, 0.475))[2] - 0.006, 0.475, -1); plate(shell(T, vAt(T, van ? 0.62 : 0.56))[2] + 0.008, van ? 0.62 : 0.56, 1)\n  block(kit, 'under', 'under', [0, yOf(floor + 0.07), zOf(0.5)], [W - 0.42, 0.12, L - 0.5], 0.04)\n  for (const w of wheelS) block(kit, 'under', 'under', [0, yOf(r), zOf(w)], [k.track - 0.2, 0.09, 0.09], 0.03)\n  // Inside: seats, dashboard, wheel. Seen through the glass, not up close.\n  const seat = (x, s, w = 0.48) => { const y = yOf(0.42), z = zOf(s), t = [[1, 0, 0], [0, 0.965, 0.26], [0, -0.26, 0.965]]; const n = D > 0.6 ? 10 : 6\n    blob(kit, 'inside', 'cloth', [x, y + 0.06, z], [w, 0.19, 0.54], 5, n); blob(kit, 'inside', 'cloth', [x, y + 0.4, z + 0.31], [w, 0.66, 0.17], 4, n, t); blob(kit, 'inside', 'cloth', [x, y + 0.79, z + 0.41], [0.26, 0.18, 0.11], 3.5, n, t) }\n  const row = style.pillar - 0.035\n  seat(-0.37, row); seat(0.37, row); if (!van) for (const x of [-0.37, 0.37]) seat(x, Math.min(row + 0.2, style.rear - (k.body === 'sedan' ? 0.115 : 0.03)), 0.6)\n  block(kit, 'inside', 'black', [0, yOf(0.86), zOf(s0 + 0.09)], [W - 0.34, 0.2, 0.42], 0.06); block(kit, 'inside', 'black', [0, yOf(0.5), zOf((s0 + row) / 2)], [0.22, 0.26, 0.9], 0.05); block(kit, 'inside', 'under', [0, yOf(0.3), zOf((s0 + style.rear) / 2)], [W - 0.3, 0.05, (style.rear - s0) * L], 0.02)\n  const rim = kit.get('steering', 'black'), wheelAt = [-0.37, yOf(0.94), zOf(s0) + 0.62], tilt = 0.42\n  for (let i = 0; i <= 28; i++) for (let j = 0; j <= 8; j++) { const g = (i / 28) * 2 * T, f = (j / 8) * 2 * T, R = 0.18 + 0.016 * Math.cos(f), x = R * Math.cos(g), y = R * Math.sin(g), z = 0.016 * Math.sin(f), n = [Math.cos(f) * Math.cos(g), Math.cos(f) * Math.sin(g), Math.sin(f)], rot = ([p, q, w]) => [p, q * Math.cos(tilt) + w * Math.sin(tilt), -q * Math.sin(tilt) + w * Math.cos(tilt)]; rim.vertex(rot([x, y, z]).map((c, m) => c + wheelAt[m]), rot(n)); if (i && j) { const b = i * 9 + j; rim.index.push(b - 10, b - 1, b, b - 10, b, b - 9) } }\n\n  return { meshes: kit.list(), wheel: wheelModel(spec, detail), size: [W, H, L] }\n}\n\n/** One wheel, its axle along x and its outer face to +x. */\nexport function wheelModel(spec, detail = 1) {\n  const kit = new Kit(), R = spec.tire.radius, w = spec.tire.width, rim = R - (spec.card.tyre.match(/\\/(\\d+)/)[1] / 100) * w, h = w / 2, steps = Math.round(64 * Math.max(0.4, detail))\n  lathe(kit, 'tyre', 'rubber', [[rim - 0.004, -h * 0.82], [rim + 0.012, -h * 0.93], [mix(rim, R, 0.45), -h * 1.02], [R - 0.022, -h * 0.94], [R - 0.005, -h * 0.8], [R, -h * 0.62], [R, h * 0.62], [R - 0.005, h * 0.8], [R - 0.022, h * 0.94], [mix(rim, R, 0.45), h * 1.02], [rim + 0.012, h * 0.93], [rim - 0.004, h * 0.82]], steps)\n  // Three grooves around the tread.\n  for (const x of [-0.42, 0, 0.42]) lathe(kit, 'tyre', 'groove', [[R + 0.0006, x * h - 0.006], [R + 0.0006, x * h + 0.006]], steps)\n  lathe(kit, 'rim', 'alloy', [[rim - 0.004, -h * 0.82], [rim - 0.03, -h * 0.6], [rim - 0.034, h * 0.5], [rim - 0.018, h * 0.74], [rim - 0.002, h * 0.84], [rim + 0.006, h * 0.86]], steps)\n  // The barrel is seen from the inside too.\n  lathe(kit, 'rim', 'alloy', [[rim + 0.006, h * 0.86], [rim - 0.008, h * 0.8], [rim - 0.026, h * 0.66], [rim - 0.04, h * 0.4], [rim - 0.038, -h * 0.8]], steps)\n  const spokes = 5\n  for (let i = 0; i < spokes; i++) for (const twin of [-1, 1]) {\n    const g = (i / spokes) * 2 * Math.PI, mesh = kit.get('rim', 'alloy'), n = 8, rows = []\n    for (let j = 0; j <= n; j++) {\n      const t = j / n, q = mix(0.045, rim - 0.022, t), off = twin * mix(0.012, 0.052, t), half = mix(0.015, 0.0115, t), face = h * (0.52 + 0.2 * t - 0.1 * Math.sin(t * Math.PI)), back = face - 0.035\n      const at = (r2, o, x) => { const c = Math.cos(g), s = Math.sin(g); return [x, r2 * c - o * s, r2 * s + o * c] }\n      const c = Math.cos(g), s = Math.sin(g)\n      rows.push([[at(q, off - half, back), [0, s, -c]], [at(q, off - half, face - 0.005), [0.3, s, -c]], [at(q, off - half + 0.005, face), [1, 0, 0]], [at(q, off + half - 0.005, face), [1, 0, 0]], [at(q, off + half, face - 0.005), [0.3, -s, c]], [at(q, off + half, back), [0, -s, c]]].map(([p, m]) => mesh.vertex(p, norm(m))))\n    }\n    for (let j = 0; j < n; j++) for (let q = 0; q < 5; q++) { const [A, B, C, E] = [rows[j][q], rows[j + 1][q], rows[j + 1][q + 1], rows[j][q + 1]]; mesh.index.push(A, B, C, A, C, E) }\n  }\n  lathe(kit, 'rim', 'alloy', [[0.062, h * 0.3], [0.062, h * 0.5], [0.05, h * 0.57], [0.03, h * 0.58]], 24); lathe(kit, 'rim', 'black', [[0.03, h * 0.585], [0.0, h * 0.6]], 20)\n  lathe(kit, 'brake', 'disc', [[0.06, h * 0.05], [0.06, h * 0.16], [rim * 0.74, h * 0.16], [rim * 0.74, h * 0.05]], Math.round(steps * 0.6))\n  return kit.list()\n}\n", "cars.js": "// Data sheets. Write your own the same way, or let `kimpact fit` tune one to measured numbers.\n// Only `Hatchback` is checked against a road test. The others are typical numbers for their class.\nexport const Hatchback = {\n  // A compact hatchback with 150 hp: a VW Golf 8 1.5 eTSI DSG as measured by Auto \u015Awiat,\n  // https://www.auto-swiat.pl/testy/testy-nowych-samochodow/nowy-volkswagen-golf-15-etsi-dsg-kompakt-cyfrowej-ery-test/lhkt4d1\n  name: 'Hatchback', body: 'hatch', mass: 1436, front: 0.6, wheelbase: 2.62, track: 1.53, length: 4.28, width: 1.79, height: 1.46, drive: 'fwd',\n  grip: 1.279, gripSide: 0.79, scale: 0.986, tyre: '225/45 R17', kw: 110, nm: 250, turbo: true, idle: 800, powerAt: 5500, redline: 6400,\n  gears: [3.5, 2.09, 1.34, 0.93, 0.7178, 0.6, 0.5], final: 4.4, shift: 0.12, cd: 0.244, area: 2.21,\n  real: { to50: 3.2, to100: 8.4, to130: 13.2, top: 224, stop100: 34.7 }\n}\nexport const Sedan = {\n  name: 'Sedan', body: 'sedan', mass: 1620, front: 0.5, wheelbase: 2.85, track: 1.58, length: 4.71, width: 1.83, height: 1.44, drive: 'rwd', lsd: 0.15,\n  grip: 1.24, gripSide: 0.74, tyre: '225/45 R18', kw: 140, nm: 310, turbo: true, idle: 750, powerAt: 5000, redline: 6800,\n  gears: [5.25, 3.36, 2.17, 1.72, 1.32, 1, 0.82, 0.64], final: 2.81, shift: 0.12, cd: 0.26, area: 2.22\n}\nexport const Van = {\n  name: 'Van', body: 'van', mass: 2350, front: 0.55, wheelbase: 3.4, track: 1.73, length: 5.6, width: 2.02, height: 2.45, comHeight: 0.86, drive: 'fwd',\n  grip: 1.08, tyre: '215/75 R16', kw: 103, nm: 340, turbo: true, idle: 800, powerAt: 3600, redline: 4600,\n  gears: [3.9, 2.1, 1.3, 0.92, 0.72, 0.6], final: 4.3, shift: 0.35, cd: 0.33, area: 4.2\n}\nexport const Tiny = {\n  // A rear-engined city car from the seventies. No electronics, thin tyres.\n  name: 'Tiny', body: 'hatch', mass: 675, front: 0.42, wheelbase: 1.84, track: 1.17, length: 3.05, width: 1.38, height: 1.34, comHeight: 0.5, drive: 'rwd',\n  grip: 0.92, tyre: '135/80 R12', kw: 17.7, nm: 42, idle: 850, powerAt: 4500, redline: 5400,\n  gears: [3.25, 2.07, 1.3, 0.87], final: 4.33, shift: 0.45, cd: 0.42, area: 1.55, abs: false, tc: false, esc: false, airbag: false, crushFront: 0.75\n}\nexport const cars = { Hatchback, Sedan, Van, Tiny }\n", "crush.js": "// Crumple zones as real forces.\nimport { V, add, sub, mul, dot, cross, len, clamp, turn } from './vec.js'\n\nfunction zone(name, axis, side, face, depth, width, base, rate, spots) {\n  const sum = spots.reduce((n, s) => n + s[2], 0)\n  const columns = spots.map(([across, up, share]) => ({ at: add(add(mul(axis, face), mul(side, across * width)), V(0, up, 0)), across: across * width, up, share: share / sum, peak: 0, bent: 0, force: 0 }))\n  return { name, axis, side, face, depth, base, rate, columns }\n}\nexport function newCrush(k) {\n  const x = V(1), y = V(0, 1), z = V(0, 0, 1)\n  const face = [-0.42, -0.21, 0, 0.21, 0.42].flatMap(a => [[a, k.low, 0.75], [a, k.high, 0.25]])\n  const flank = [-0.4, -0.13, 0.13, 0.4].flatMap(a => [[a, k.low, 0.6], [a, k.high, 0.4]])\n  const half = k.width / 2 - k.side.depth, front = k.nose - k.front.depth, rear = k.tail - k.rear.depth\n  const zones = [\n    zone('front', mul(z, -1), x, front, k.front.depth, k.width, k.front.base, k.front.rate, face),\n    zone('rear', z, x, rear, k.rear.depth, k.width, k.rear.base, k.rear.rate, face),\n    zone('right', x, z, half, k.side.depth, front + rear, k.side.base, k.side.rate, flank),\n    zone('left', mul(x, -1), z, half, k.side.depth, front + rear, k.side.base, k.side.rate, flank)\n  ]\n  const mid = mul(z, (rear - front) / 2)\n  for (const q of zones.slice(2)) for (const c of q.columns) c.at = add(c.at, mid)\n  return { zones, cell: V(half * 2, k.height * 0.62, front + rear), middle: add(mid, mul(y, k.cellUp)), hardest: 0, worst: 0 }\n}\nconst BACK = 0.008\nfunction column(z, c, deep) {\n  c.peak = Math.max(c.peak, deep)\n  const d = c.peak, most = z.base * Math.min(1, d / 0.02) + z.rate * d + Math.max(0, d - z.depth * 0.85) * z.rate * 10\n  c.bent = clamp(d - BACK, c.bent, z.depth)\n  return c.share * most * Math.max(0, 1 - (d - deep) / BACK)\n}\nfunction mine(z, o, way) {\n  if (!o.depth) return way\n  const kb = o.rate ?? z.rate, fb = o.base ?? z.base\n  return clamp((way * kb + fb - z.base) / (z.rate + kb), 0, way)\n}\nconst SPREAD = 1.1\nexport function stepCrush(s, hits, b, dt) {\n  let force = V(), torque = V()\n  const way = new Map()\n  for (const h of hits) {\n    const o = h.body\n    if (o.broken) continue\n    const q = s.zones[h.zone], a = turn(b, q.axis), from = add(b.p, turn(b, q.columns[h.column].at)), facing = dot(a, h.normal)\n    if (facing > -0.2) continue\n    const free = dot(sub(add(h.point, o.moved ?? V()), from), h.normal) / facing, deep = q.depth + (o.depth ?? 0) - free\n    if (deep > 0) { if (!way.has(h.zone)) way.set(h.zone, new Map()); const own = mine(q, o, deep); h.theirs = Math.max(h.theirs ?? 0, deep - own); way.get(h.zone).set(h.column, { deep: own, hit: h }) }\n  }\n  s.hardest = 0\n  for (const [i, list] of way) {\n    const q = s.zones[i], a = turn(b, q.axis)\n    for (const c of q.columns) {\n      let deep = 0, hit = null\n      for (const [n, other] of list) {\n        const d = other.deep - SPREAD * (Math.abs(q.columns[n].across - c.across) + 0.6 * Math.abs(q.columns[n].up - c.up))\n        if (d > deep) { deep = d; hit = other.hit }\n      }\n      c.force = 0\n      if (!hit) continue\n      const o = hit.body, f = column(q, c, deep)\n      if (f <= 0) continue\n      c.force = f; s.hardest += f; o.force = (o.force ?? 0) + f\n      const arm = add(turn(b, c.at), mul(a, q.depth - deep))\n      let slide = sub(add(b.v, cross(b.w, arm)), o.velocity)\n      slide = sub(slide, mul(hit.normal, dot(slide, hit.normal)))\n      const push = sub(mul(hit.normal, f * Math.max(0.3, -dot(a, hit.normal))), mul(slide, (0.35 * f) / (len(slide) + 0.4)))\n      force = add(force, push); torque = add(torque, cross(arm, push))\n      o.impulse = sub(o.impulse ?? V(), mul(push, dt))\n      if (o.mass < Infinity) o.velocity = sub(o.velocity, mul(push, dt / o.mass))\n    }\n  }\n  for (const o of new Set(hits.map(h => h.body))) {\n    o.moved = add(o.moved ?? V(), mul(o.velocity, dt))\n    if (o.strength && (o.force ?? 0) > o.strength) o.broken = true\n    o.force = 0\n  }\n  for (const q of s.zones) for (const c of q.columns) s.worst = Math.max(s.worst, c.bent)\n  return [force, torque]\n}\n/** The other half of a crash between two cars: `at` on this car, in its own axes, was pushed in along `inward`. */\nexport function dent(s, at, inward, deep) {\n  let best = 0.3, zone = null\n  for (const q of s.zones) { const facing = -dot(q.axis, inward); if (facing > best) { best = facing; zone = q } }\n  if (!zone) return\n  const across = dot(at, zone.side)\n  for (const c of zone.columns) {\n    const d = Math.min(deep - SPREAD * (Math.max(0, Math.abs(across - dot(c.at, zone.side)) - 0.15) + 0.6 * Math.max(0, Math.abs(at.y - c.up) - 0.15)), zone.depth)\n    if (d > c.peak) { c.peak = d; c.bent = Math.max(c.bent, d - BACK); s.worst = Math.max(s.worst, c.bent) }\n  }\n}\n/** Mean and deepest lasting crush of a zone, in metres. */\nexport function depth(s, name) {\n  let sum = 0, most = 0\n  for (const q of s.zones) if (q.name === name) for (const c of q.columns) { sum += c.bent * c.share; most = Math.max(most, c.bent) }\n  return [sum, most]\n}\n/** The dents as a short text, to save or to send to other players. */\nexport const writeDents = s => s.zones.flatMap(q => q.columns).map(c => clamp(Math.floor(c.bent * 100 + 0.5), 0, 255).toString(16).padStart(2, '0')).join('')\nexport function readDents(s, text, most = Infinity) {\n  const all = s.zones.flatMap(q => q.columns.map(c => [q, c]))\n  if (typeof text !== 'string' || text.length !== all.length * 2 || /[^0-9a-f]/.test(text)) return false\n  all.forEach(([q, c], i) => { c.bent = Math.max(c.bent, Math.min(parseInt(text.slice(i * 2, i * 2 + 2), 16) / 100, q.depth, most)); c.peak = Math.max(c.peak, c.bent); s.worst = Math.max(s.worst, c.bent) })\n  return true\n}\nconst noise = p => Math.sin(p.x * 17.3 + p.y * 9.1) * Math.cos(p.z * 14.7 + p.y * 21.9)\n/** How far a point of the bodywork moves. `q` is relative to the centre of mass, in metres. */\nexport function bend(s, q) {\n  let mx = 0, my = 0, mz = 0\n  for (const k of s.zones) {\n    const out = dot(q, k.axis) - k.face\n    if (out <= 0) continue\n    let across = dot(q, k.side), sum = 0, weight = 0\n    if (k.name === 'left' || k.name === 'right') across -= s.middle.z\n    for (const c of k.columns) {\n      const dx = (across - c.across) * 2.4, dy = (q.y - c.up) * 1.6\n      let near = 1 / (0.03 + dx * dx + dy * dy)\n      near *= near; sum += c.bent * near; weight += near\n    }\n    const dent = sum / weight\n    if (dent < 0.005) continue\n    const part = Math.min(out / k.depth, 1), fold = Math.sin(part * Math.PI), crease = noise(q) * Math.min(dent * 0.14, 0.05)\n    mx -= k.axis.x * dent * part; my -= k.axis.y * dent * part; mz -= k.axis.z * dent * part\n    if (k.name === 'front' || k.name === 'rear') { mx += Math.sign(across) * dent * 0.1 * fold * Math.min(1, Math.abs(across)); my += Math.max(0, q.y - 0.05) * dent * 1.1 * fold }\n    mx += crease; my += crease; mz += crease\n  }\n  return V(mx, my, mz)\n}\n", "index.js": "export * from './vec.js'\nexport * from './tire.js'\nexport * from './crush.js'\nexport * from './occupant.js'\nexport * from './body.js'\nexport * from './spec.js'\nexport * from './car.js'\nexport * from './cars.js'\nexport * from './carmodel.js'\nexport * from './person.js'\nexport * from './matter.js'\n", "matter.js": "// What things are made of, when they break, into which\n// pieces, and what a blast does.\nimport { V, add, sub, mul, dot, cross, len, clamp } from './vec.js'\nimport { Injury } from './body.js'\n\n// kg/m3, friction, bounce, stiffness in GPa, strength in MPa when bent and when crushed.\n// Handbook values, rounded. style says how it comes apart, null means that it does not.\nconst stuff = (density, friction, bounce, stiff, bend = 0, crush = 0, style = null) => ({ density, friction, bounce, stiff, bend: (bend * bend * 1000) / 18 / stiff, crush: (crush * crush * 1000) / 2 / stiff, style })\nconst wood = stuff(600, 0.45, 0.3, 10, 70, 40, 'wood'), steel = stuff(7850, 0.45, 0.3, 200), concrete = stuff(2400, 0.65, 0.12, 30, 5, 40, 'stone'), rock = stuff(2700, 0.62, 0.15, 50, 12, 90, 'stone'), soil = stuff(1600, 0.7, 0.05, 0.05)\nexport const Materials = {\n  Wood: wood, WoodPlanks: wood, Metal: steel, DiamondPlate: steel, CorrodedMetal: stuff(7850, 0.6, 0.25, 200), Aluminum: stuff(2700, 0.45, 0.3, 70), Foil: stuff(2700, 0.4, 0.2, 70),\n  Concrete: concrete, Asphalt: stuff(2350, 0.7, 0.12, 5), Brick: stuff(1900, 0.65, 0.12, 15, 5, 40, 'stone'), Cobblestone: rock, Granite: rock, Slate: rock, Marble: rock, Rock: rock, Basalt: rock, Limestone: concrete, Sandstone: concrete, Pavement: concrete, Pebble: rock,\n  Glass: stuff(2500, 0.4, 0.25, 70, 45, 200, 'glass'), Ceramic: stuff(2300, 0.45, 0.2, 70, 60, 200, 'glass'), Ice: stuff(917, 0.05, 0.1, 9, 1.5, 8, 'glass'), Glacier: stuff(917, 0.05, 0.1, 9, 1.5, 8, 'glass'), Plaster: stuff(1000, 0.55, 0.08, 4, 3, 6, 'stone'),\n  Plastic: stuff(950, 0.35, 0.4, 1.5), SmoothPlastic: stuff(950, 0.32, 0.4, 1.5), Rubber: stuff(1150, 0.9, 0.75, 0.02), Fabric: stuff(250, 0.6, 0.05, 0.01), Cardboard: stuff(130, 0.42, 0.08, 0.05), Cork: stuff(200, 0.55, 0.4, 0.03), Foam: stuff(30, 0.55, 0.3, 0.01),\n  Ground: soil, Mud: soil, Grass: soil, LeafyGrass: soil, Sand: soil, Salt: soil, Snow: stuff(300, 0.15, 0.02, 0.01)\n}\n/** By material name. Unknown names count as concrete. */\nexport const material = name => (Object.hasOwn(Materials, name ?? '') ? Materials[name] : concrete)\n\n/** Outer volume of a box, ball or cylinder in cubic metres. size: width, height, depth. */\nexport const volumeOf = (shape, s) => (s.x * s.y * s.z * Math.PI) / (shape === 'ball' ? 6 : shape === 'cylinder' ? 4 : Math.PI)\n/**\n * Joules that a thing takes before it comes apart. Thin things bend and snap, thick ones have to\n * be crushed. A crate or a bottle, with fill below 0.6, gives way at its walls and joints.\n */\nexport function toughness(m, shape, s, fill = 1) {\n  if (!m.style) return Infinity\n  const v = volumeOf(shape, s) * fill\n  return fill < 0.6 ? v * (m.bend / 4 + m.crush / 50) : v * (m.bend + (m.crush * Math.min(s.x, s.y, s.z)) / Math.max(s.x, s.y, s.z))\n}\n/** How much of a blow goes into `m` when it meets `other`. The softer one takes more. */\nexport const share = (m, other) => { const a = m.stiff ** 0.25, b = other.stiff ** 0.25; return b / (a + b) }\n/** Joules of a blow between two masses at a closing speed. Infinity for something that stands fast. */\nexport const energy = (a, b, speed) => 0.5 * (b === Infinity ? a : a === Infinity ? b : (a * b) / (a + b)) * speed * speed\n\nconst flesh = { stiff: 0.5 }\n/** A thing hits a person. */\nexport function blow(m, mass, speed) {\n  const e = energy(mass, 75, speed) * share(flesh, m), risk = (mid, wide) => Math.max(0, 1 / (1 + Math.exp((mid - e) / wide)) - 1 / (1 + Math.exp(mid / wide))), severe = risk(150, 40), death = risk(400, 90)\n  return { damage: Injury.damage(death, severe), legs: 0, stunned: severe * 5, down: severe > 0.3, death }\n}\n\n// Breaking: the body is cut into the cells around random points, as cracks do.\nconst rng = seed => { let s = (Math.floor(Math.abs(seed)) % 2147483646) + 1; return () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646 } }\nconst block = (lo, hi) => {\n  const p = (x, y, z) => V(x ? hi.x : lo.x, y ? hi.y : lo.y, z ? hi.z : lo.z)\n  return [[p(0, 0, 0), p(0, 0, 1), p(0, 1, 1), p(0, 1, 0)], [p(1, 0, 0), p(1, 1, 0), p(1, 1, 1), p(1, 0, 1)], [p(0, 0, 0), p(1, 0, 0), p(1, 0, 1), p(0, 0, 1)], [p(0, 1, 0), p(0, 1, 1), p(1, 1, 1), p(1, 1, 0)], [p(0, 0, 0), p(0, 1, 0), p(1, 1, 0), p(1, 0, 0)], [p(0, 0, 1), p(1, 0, 1), p(1, 1, 1), p(0, 1, 1)]]\n}\nconst round = (s, rings) => {\n  // rings: [height, radius] from bottom to top, both as a share of half the size.\n  const N = 12, at = (r, i) => V((s.x / 2) * r[1] * Math.cos((i * 2 * Math.PI) / N), (s.y / 2) * r[0], (s.z / 2) * r[1] * Math.sin((i * 2 * Math.PI) / N)), faces = []\n  for (let k = 0; k + 1 < rings.length; k++) for (let i = 0; i < N; i++) faces.push([at(rings[k], i), at(rings[k + 1], i), at(rings[k + 1], i + 1), at(rings[k], i + 1)])\n  const low = [], top = []\n  for (let i = 0; i < N; i++) { low.push(at(rings[0], i)); top.push(at(rings[rings.length - 1], N - i)) }\n  faces.push(low, top)\n  return faces\n}\n/** Keeps the part of a convex body where dot(n, p) < d. */\nfunction cut(faces, n, d) {\n  const out = [], rim = []\n  let touched = false\n  for (const f of faces) {\n    const g = []\n    for (let i = 0; i < f.length; i++) {\n      const a = f[i], b = f[(i + 1) % f.length], da = dot(n, a) - d, db = dot(n, b) - d\n      if (da <= 0) g.push(a); else touched = true\n      if ((da <= 0) !== (db <= 0)) { const p = add(a, mul(sub(b, a), da / (da - db))); g.push(p); rim.push(p) }\n    }\n    if (g.length > 2) out.push(g)\n  }\n  if (!touched) return faces\n  if (rim.length > 2 && out.length) {\n    let c = V(); for (const p of rim) c = add(c, p); c = mul(c, 1 / rim.length)\n    const u0 = Math.abs(n.x) < 0.8 * len(n) ? V(1) : V(0, 1), u = cross(n, u0), w = cross(n, u), a = p => { const q = sub(p, c); return Math.atan2(dot(q, w) / len(w), dot(q, u) / len(u)) }\n    const cap = rim.map(p => [a(p), p]).sort((x, y) => x[0] - y[0]).map(x => x[1]).filter((p, i, l) => len(sub(p, l[(i + l.length - 1) % l.length])) > 1e-6)\n    if (cap.length > 2) out.push(cap)\n  }\n  return out\n}\nfunction measure(faces) {\n  const o = faces[0][0]\n  let v = 0, c = V()\n  for (const f of faces) for (let i = 1; i + 1 < f.length; i++) { const a = sub(f[0], o), b = sub(f[i], o), d = sub(f[i + 1], o), t = Math.abs(dot(a, cross(b, d))) / 6; v += t; c = add(c, mul(add(add(a, b), d), t / 4)) }\n  return [v, v > 0 ? add(o, mul(c, 1 / v)) : o]\n}\nconst HOW = { glass: { least: 8, most: 22, grain: 1, near: 1 }, stone: { least: 3, most: 9, grain: 1, near: 0.5 }, wood: { least: 2, most: 6, grain: 0.18, near: 0.5 } }\n/**\n * Pieces of a broken thing, in its own axes: [{ centre, faces, volume, size, turn }]. at: where it\n * was hit. force: joules of the blow as a share of its toughness. turn: only the walls of a round\n * hollow thing are turned, by this angle around y.\n */\nexport function shatter(m, shape, s, { fill = 1, at = V(), force = 1, seed = 1 } = {}) {\n  const how = HOW[m.style] ?? HOW.stone, random = rng(seed), h = mul(s, 0.5), starts = [], hollow = fill < 0.6 && shape !== 'ball'\n  if (!hollow) starts.push([shape === 'ball' ? round(s, [[-0.95, 0.31], [-0.7, 0.71], [-0.26, 0.966], [0.26, 0.966], [0.7, 0.71], [0.95, 0.31]]) : shape === 'cylinder' ? round(s, [[-1, 1], [1, 1]]) : block(mul(h, -1), h), h, 0, V()])\n  else {\n    const wall = (Math.min(s.x, s.y, s.z) / 2) * (1 - (1 - fill) ** (1 / 3))\n    const slab = (lo, hi, a = 0) => { const c = mul(add(lo, hi), 0.5), half = mul(sub(hi, lo), 0.5), k = Math.cos(a), q = Math.sin(a); starts.push([block(lo, hi).map(f => f.map(p => V(p.x * k + p.z * q, p.y, p.z * k - p.x * q))), half, a, V(c.x * k + c.z * q, c.y, c.z * k - c.x * q)]) }\n    slab(V(-h.x, -h.y, -h.z), V(h.x, -h.y + wall, h.z)); slab(V(-h.x, h.y - wall, -h.z), V(h.x, h.y, h.z))\n    if (shape === 'cylinder') { starts.length = 0; const lid = 0.7; for (const q of [-1, 1]) slab(V(-h.x * lid, q > 0 ? h.y - wall : -h.y, -h.z * lid), V(h.x * lid, q > 0 ? h.y : -h.y + wall, h.z * lid)); const N = 10, half = h.x * Math.tan(Math.PI / N); for (let i = 0; i < N; i++) slab(V(-half, -h.y, h.z - wall), V(half, h.y, h.z), (i * 2 * Math.PI) / N) }\n    else { const y = h.y - wall; slab(V(-h.x, -y, -h.z), V(h.x, y, -h.z + wall)); slab(V(-h.x, -y, h.z - wall), V(h.x, y, h.z)); slab(V(-h.x, -y, -h.z + wall), V(-h.x + wall, y, h.z - wall)); slab(V(h.x - wall, -y, -h.z + wall), V(h.x, y, h.z - wall)) }\n  }\n  const out = []\n  for (const [faces, half, a, mid] of starts) {\n    const long = Math.max(half.x, half.y, half.z), more = clamp((long * 2) / 0.5, 1, 8) ** 0.6, k = Math.cos(a), q = Math.sin(a), rel = sub(at, mid)\n    const n = hollow ? (long < 0.2 ? 2 : m.style === 'wood' ? 3 : 4) : Math.floor(clamp((how.least + 2 * Math.sqrt(Math.max(0, force))) * more, how.least, how.most * more)), hit = V(clamp(rel.x * k - rel.z * q, -half.x, half.x), clamp(rel.y, -half.y, half.y), clamp(rel.x * q + rel.z * k, -half.z, half.z)), seeds = []\n    // Wood splits along its longest side.\n    const g = V(half.x === long ? how.grain : 1, half.y === long && half.x !== long ? how.grain : 1, half.z === long && half.x !== long && half.y !== long ? how.grain : 1)\n    for (let i = 0; i < n; i++) {\n      let p = V((random() * 2 - 1) * half.x, (random() * 2 - 1) * half.y, (random() * 2 - 1) * half.z)\n      const pull = random()\n      if (random() < how.near) p = add(hit, mul(sub(p, hit), Math.sqrt(pull)))\n      // Thin things break right through.\n      if (half.x < long * 0.12) p.x = 0\n      if (half.y < long * 0.12) p.y = 0\n      if (half.z < long * 0.12) p.z = 0\n      seeds.push(p)\n    }\n    seeds.forEach((p, i) => {\n      let body = faces\n      for (let j = 0; j < n && body.length > 3; j++) {\n        if (j === i) continue\n        const o = seeds[j], l = V((o.x - p.x) * g.x, (o.y - p.y) * g.y, (o.z - p.z) * g.z), d = (o.x * o.x * g.x + o.y * o.y * g.y + o.z * o.z * g.z - p.x * p.x * g.x - p.y * p.y * g.y - p.z * p.z * g.z) / 2\n        const w = V(l.x * k + l.z * q, l.y, l.z * k - l.x * q)\n        if (len(w) > 1e-9) body = cut(body, w, d + dot(w, mid))\n      }\n      if (body.length < 4) return\n      const [volume, centre] = measure(body)\n      if (volume < 1e-9) return\n      let lo = V(Infinity, Infinity, Infinity), hi = V(-Infinity, -Infinity, -Infinity)\n      const local = body.map(f => f.map(r => { const e = sub(r, centre), x = e.x * k - e.z * q, z = e.x * q + e.z * k; lo = V(Math.min(lo.x, x), Math.min(lo.y, e.y), Math.min(lo.z, z)); hi = V(Math.max(hi.x, x), Math.max(hi.y, e.y), Math.max(hi.z, z)); return e }))\n      out.push({ centre, faces: local, volume, size: sub(hi, lo), turn: a })\n    })\n  }\n  return out\n}\n\n/**\n * The pressure wave of an explosion. mass: kilograms of TNT. Kinney and Graham, Explosive Shocks in\n * Air. pressure in pascals, impulse in pascal seconds on a surface that faces it.\n */\nexport function blast(mass, distance) {\n  const w = Math.cbrt(mass), z = Math.max(distance / w, 0.15), P0 = 101325\n  const pressure = (P0 * 808 * (1 + (z / 4.5) ** 2)) / Math.sqrt((1 + (z / 0.048) ** 2) * (1 + (z / 0.32) ** 2) * (1 + (z / 1.35) ** 2))\n  const time = (0.98 * w * (1 + (z / 0.54) ** 10)) / ((1 + (z / 0.02) ** 3) * (1 + (z / 0.74) ** 6) * Math.sqrt(1 + (z / 6.9) ** 2))\n  return { pressure, time, impulse: 0.37 * pressure * time * Math.min(2.5, (8 * pressure + 14 * P0) / (pressure + 7 * P0)) }\n}\n/** What the pressure alone does to a person. */\nexport function blastHarm(pressure) {\n  const risk = (mid, wide) => Math.max(0, 1 / (1 + Math.exp((mid - pressure / 1000) / wide)) - 1 / (1 + Math.exp(mid / wide))), death = risk(600, 100), severe = risk(250, 50)\n  return { damage: Injury.damage(death, severe), legs: 0, stunned: clamp(pressure / 60e3, 0, 6), down: pressure > 40e3, death }\n}\n\nconst AREA = { box: s => [s.y * s.z, s.x * s.z, s.x * s.y], ball: s => { const a = (Math.PI * s.x * s.x) / 4; return [a, a, a] }, cylinder: s => [s.x * s.y, (Math.PI * s.x * s.x) / 4, s.x * s.y] }\n/** Square metres that a thing turns towards a direction. b: its axes. */\nexport const facing = (shape, s, b, dir) => { const a = (AREA[shape] ?? AREA.box)(s), x = Math.abs(dot(b.x, dir)), y = Math.abs(dot(b.y, dir)), z = Math.abs(dot(b.z, dir)); return shape === 'ball' ? a[0] : a[0] * x + a[1] * y + a[2] * z }\nexport const roughness = { box: 1.05, ball: 0.47, cylinder: 0.9 }\n", "occupant.js": "// A person in a seat while the car stops around them.\nimport { V, add, sub, mul, len, clamp } from './vec.js'\n\nconst CHEST = 38, HEAD = 4.6, G = 9.81, STEP = 1 / 1920, WINDOW = 28\nexport function newOccupant({ belted = true, airbag = true, door = -1 } = {}) {\n  return { belted, airbag, door, chest: V(), chestSpeed: V(), head: V(), headSpeed: V(), awake: 0, fired: -1, hic: 0, chestG: 0, headG: 0, trace: [], ejected: null, glass: false }\n}\nfunction pad(way, speed, stiff, limit) {\n  if (way <= 0) return 0\n  const f = Math.min(stiff * way, limit)\n  return speed > 0 ? f : f * 0.15\n}\nfunction track(s, g) {\n  const list = s.trace\n  list.push(g)\n  if (list.length > WINDOW + 1) list.shift()\n  if (g < 20 && s.headG < 20) return\n  let sum = 0\n  for (let i = list.length - 2; i >= 0; i--) {\n    sum += ((list[i] + list[i + 1]) / 2) * STEP\n    const t = (list.length - 1 - i) * STEP\n    s.hic = Math.max(s.hic, t * (sum / t) ** 2.5)\n  }\n}\n/** a: what an accelerometer in the car reads, in the car's axes, without gravity. */\nexport function stepOccupant(s, a, dt, dent = 0) {\n  if (len(a) > 3 * G) s.awake = 0.25\n  if (s.awake <= 0 || s.ejected) return\n  s.awake -= dt\n  if (s.airbag && s.fired < 0 && a.z > 12 * G) s.fired = 0\n  const steps = Math.max(1, Math.round(dt / STEP)), h = dt / steps\n  for (let n = 0; n < steps; n++) {\n    if (s.fired >= 0) s.fired += h\n    const bag = s.fired > 0.02, way = -s.chest.z, speed = -s.chestSpeed.z, side = s.chest.x * s.door, sideSpeed = s.chestSpeed.x * s.door\n    let fz = 0, fx = 0\n    if (s.belted) {\n      fz += pad(way - 0.01, speed, 110e3, 10.5e3)\n      fx -= s.door * (pad(side - 0.03, sideSpeed, 25e3, 3e3) - pad(-side - 0.03, -sideSpeed, 25e3, 3e3))\n      if (bag) fz += pad(way - 0.12, speed, 60e3, 6e3)\n    } else fz += pad(way, speed, 5e3, 1e3) + pad(way - 0.3, speed, bag ? 95e3 : 160e3, bag ? 19e3 : 17e3)\n    fz -= pad(-way, -speed, 80e3, 25e3)\n    const gap = Math.max(0.02, 0.13 - dent)\n    fx -= s.door * pad(side - gap, sideSpeed, 150e3, 20e3)\n    fx += s.door * pad(-side - 0.6, -sideSpeed, 100e3, 15e3)\n    const fy = -s.chest.y * 40e3 - s.chestSpeed.y * 900\n    const rel = sub(s.head, s.chest), neck = sub(mul(rel, -(900 + Math.max(0, len(rel) - 0.12) * 14e3)), mul(sub(s.headSpeed, s.chestSpeed), 28))\n    let hz = 0, hx = 0\n    const headWay = -s.head.z, headSpeed = -s.headSpeed.z\n    if (bag) hz += pad(headWay - 0.12, headSpeed, 12e3, s.belted ? 2.3e3 : 1.6e3)\n    if (headWay > 0.52) {\n      if (!s.belted && headSpeed > 11 && !s.glass) s.glass = true\n      hz += pad(headWay - 0.52, headSpeed, 260e3, 9e3)\n      if (s.glass && headWay > 0.6 && speed > 5) s.ejected = s.chestSpeed\n    }\n    hz -= pad(-headWay - 0.05, -headSpeed, 40e3, 12e3)\n    hx -= s.door * pad(s.head.x * s.door - (gap + 0.06), s.headSpeed.x * s.door, 220e3, 14e3)\n    const push = sub(V(fx, fy, fz), neck), pull = add(V(hx, 0, hz), neck)\n    s.chestSpeed = add(s.chestSpeed, mul(sub(mul(push, 1 / CHEST), a), h))\n    s.headSpeed = add(s.headSpeed, mul(sub(mul(pull, 1 / HEAD), a), h))\n    s.chest = add(s.chest, mul(s.chestSpeed, h)); s.head = add(s.head, mul(s.headSpeed, h))\n    s.chestG = Math.max(s.chestG, len(push) / CHEST / G)\n    const g = len(pull) / HEAD / G\n    s.headG = Math.max(s.headG, g)\n    track(s, g)\n  }\n  if (s.awake <= 0) { s.chest = V(); s.chestSpeed = V(); s.head = V(); s.headSpeed = V(); s.trace.length = 0; s.fired = -1; s.airbag = false }\n}\n/** A whole crash at once: the change of speed in the car's axes and how long it took. */\nexport function crashOccupant(s, change, time, dent = 0) {\n  const dt = 1 / 480, t = clamp(time, 0.01, 0.3), n = Math.ceil(t / dt)\n  for (let i = 1; i <= n; i++) stepOccupant(s, mul(change, (Math.PI / 2 / t) * Math.sin((Math.PI * (i - 0.5)) / n)), dt, dent)\n  for (let i = 0; i < 120; i++) stepOccupant(s, V(), dt, dent)\n}\n", "person.js": "// Builds a clothed person as smooth skinned meshes and moves them: walking and running with feet\n// that stay where they were put, getting up, or following a loose body. No textures and no files.\n// Metres, y up, facing -z, arms down, the same resting pose as the loose body in rapier.js.\nimport { V, add, sub, mul, dot, len, unit, clamp } from './vec.js'\nimport { line, mix, smooth, norm } from './shape.js'\n\n// Joints as shares of the height: [bone, parent, x, y].\nexport const BONES = [['LowerTorso', null, 0, 0.545], ['UpperTorso', 'LowerTorso', 0, 0.61], ['Head', 'UpperTorso', 0, 0.86], ...[['Left', -1], ['Right', 1]].flatMap(([s, k]) => [\n  [s + 'UpperArm', 'UpperTorso', k * 0.115, 0.81], [s + 'LowerArm', s + 'UpperArm', k * 0.115, 0.63], [s + 'Hand', s + 'LowerArm', k * 0.115, 0.487],\n  [s + 'UpperLeg', 'LowerTorso', k * 0.052, 0.52], [s + 'LowerLeg', s + 'UpperLeg', k * 0.052, 0.285], [s + 'Foot', s + 'LowerLeg', k * 0.052, 0.05]])]\nexport const boneIndex = Object.fromEntries(BONES.map((b, i) => [b[0], i]))\n\nconst smin = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * 0.25 }\nconst smax = (a, b, k) => -smin(-a, -b, k)\nconst egg = (p, c, r) => { const x = (p[0] - c[0]) / r[0], y = (p[1] - c[1]) / r[1], z = (p[2] - c[2]) / r[2], k = Math.hypot(x, y, z), g = Math.hypot(x / r[0], y / r[1], z / r[2]); return k < 1e-6 ? -Math.min(...r) : (k * (k - 1)) / g }\nconst cone = (p, a, b, ra, rb) => { const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], w = [p[0] - a[0], p[1] - a[1], p[2] - a[2]], t = clamp((w[0] * d[0] + w[1] * d[1] + w[2] * d[2]) / (d[0] ** 2 + d[1] ** 2 + d[2] ** 2), 0, 1); return Math.hypot(w[0] - d[0] * t, w[1] - d[1] * t, w[2] - d[2] * t) - mix(ra, rb, t) }\nconst oval = (x, z, w, d, n = 2.4) => { const q = (Math.abs(x / w) ** n + Math.abs(z / d) ** n) ** (1 / n); return (q - 1) * Math.min(w, d) }\nconst gauss = (x, s) => Math.exp(-(x * x) / (s * s))\nconst wave = (x, y, z) => Math.sin(x + 1.7 * Math.sin(y * 0.6 + z * 0.4)) * Math.cos(y + 1.3 * Math.sin(z * 0.7 + x * 0.5))\n\n/** Turns a distance function into a smooth mesh. */\nfunction skin(f, lo, hi, cell) {\n  const n = lo.map((l, i) => Math.ceil((hi[i] - l) / cell) + 1), at = (i, j, k) => (i * n[1] + j) * n[2] + k, F = new Float32Array(n[0] * n[1] * n[2]), id = new Int32Array(F.length).fill(-1), position = [], normal = [], index = []\n  // Blocks far from the surface are filled from a single sample.\n  const M = 5, far = M * cell * 0.87 * 1.9\n  for (let i = 0; i < n[0]; i += M) for (let j = 0; j < n[1]; j += M) for (let k = 0; k < n[2]; k += M) {\n    const c = f([lo[0] + (i + 2) * cell, lo[1] + (j + 2) * cell, lo[2] + (k + 2) * cell]), skip = Math.abs(c) > far\n    for (let a = i; a < Math.min(i + M, n[0]); a++) for (let b = j; b < Math.min(j + M, n[1]); b++) for (let d = k; d < Math.min(k + M, n[2]); d++) F[at(a, b, d)] = skip ? c : f([lo[0] + a * cell, lo[1] + b * cell, lo[2] + d * cell])\n  }\n  const e = cell * 0.3\n  for (let i = 0; i < n[0] - 1; i++) for (let j = 0; j < n[1] - 1; j++) for (let k = 0; k < n[2] - 1; k++) {\n    let s = [0, 0, 0], c = 0\n    for (let a = 0; a < 3; a++) for (let q = 0; q < 4; q++) {\n      const u = [0, 0, 0], v = (a + 1) % 3, w = (a + 2) % 3\n      u[v] = q & 1; u[w] = q >> 1\n      const f0 = F[at(i + u[0], j + u[1], k + u[2])], t = [...u]\n      t[a] = 1\n      const f1 = F[at(i + t[0], j + t[1], k + t[2])]\n      if (f0 < 0 !== f1 < 0) { u[a] = f0 / (f0 - f1); s = s.map((x, m) => x + u[m]); c++ }\n    }\n    if (!c) continue\n    let p = [lo[0] + (i + s[0] / c) * cell, lo[1] + (j + s[1] / c) * cell, lo[2] + (k + s[2] / c) * cell], g\n    for (let r = 0; r < 2; r++) { const d = f(p); g = norm([0, 1, 2].map(m => { const h = [...p], l = [...p]; h[m] += e; l[m] -= e; return f(h) - f(l) })); if (r === 0) p = p.map((x, m) => x - g[m] * clamp(d, -cell / 2, cell / 2)) }\n    id[at(i, j, k)] = position.length / 3\n    position.push(...p); normal.push(...g)\n  }\n  for (let i = 1; i < n[0] - 1; i++) for (let j = 1; j < n[1] - 1; j++) for (let k = 1; k < n[2] - 1; k++) for (let a = 0; a < 3; a++) {\n    const o = [i, j, k], t = [i, j, k], v = (a + 1) % 3, w = (a + 2) % 3\n    t[a]++\n    const f0 = F[at(...o)], f1 = F[at(...t)]\n    if (f0 < 0 === f1 < 0) continue\n    const c = (dv, dw) => { const q = [...o]; q[v] -= dv; q[w] -= dw; return id[at(...q)] }, [A, B, C, D] = [c(0, 0), c(1, 0), c(1, 1), c(0, 1)]\n    if (Math.min(A, B, C, D) < 0) continue\n    index.push(...(f0 < 0 ? [A, B, C, A, C, D] : [A, C, B, A, D, C]))\n  }\n  return { position, normal, index }\n}\n\n/**\n * look: { height, build (0.9 slim .. 1.2 heavy), skin, hair, top, bottom, shoes, sole, long (hair), seed, detail }\n * Returns { meshes: [{ name, material, color, position, normal, index, shade, bones, weights }], height }.\n */\nexport function personModel({ height = 1.76, build = 1, skin: tan = '#c99a7c', hair = '#2b1d14', top = '#39444d', bottom = '#27303f', shoes = '#1d1d1f', sole = '#d9d7d0', long = false, seed = 1, detail = 1 } = {}) {\n  const out = [], H = 1.76, k = height / H, B = build, fine = 1 / clamp(detail, 0.3, 1.5)\n  const part = (name, material, color, f, lo, hi, cell, weigh, shade = () => 1) => {\n    const m = skin(f, lo, hi, cell * fine), n = m.position.length / 3, s = new Float32Array(n * 3), bones = new Uint16Array(n * 4), weights = new Float32Array(n * 4)\n    for (let i = 0; i < n; i++) {\n      const p = [m.position[i * 3], m.position[i * 3 + 1], m.position[i * 3 + 2]], c = shade(p, [m.normal[i * 3], m.normal[i * 3 + 1], m.normal[i * 3 + 2]])\n      s.set(Array.isArray(c) ? c : [c, c, c], i * 3)\n      let list = weigh(p).filter(q => q[1] > 0.001).slice(0, 4), sum = list.reduce((a, q) => a + q[1], 0)\n      list.forEach(([b, w], j) => { bones[i * 4 + j] = boneIndex[b]; weights[i * 4 + j] = w / sum })\n    }\n    out.push({ name, material, color, position: m.position.map(x => x * k), normal: m.normal, index: m.index, shade: s, bones, weights })\n  }\n  const fold = (p, q) => 0.0022 * wave(p[0] * 34 + seed, p[1] * 46, p[2] * 34) * q\n  // Top: a jacket with a collar and a hem.\n  const w = line([[0.9, 0.166], [0.96, 0.17], [1.07, 0.158], [1.18, 0.164], [1.3, 0.178], [1.38, 0.176], [1.44, 0.14], [1.5, 0.075]]), d = line([[0.9, 0.118], [1.0, 0.118], [1.08, 0.11], [1.2, 0.118], [1.32, 0.122], [1.42, 0.098], [1.5, 0.07]]), z = line([[0.9, 0.004], [1.05, -0.006], [1.25, -0.004], [1.4, 0.012], [1.5, 0.016]])\n  const zip = p => (p[2] < 0 ? gauss(p[0], 0.007) : 0)\n  const torso = p => {\n    let f = oval(p[0], p[2] - z(p[1]), w(p[1]) * B, d(p[1]) * (0.35 + 0.65 * B), 2.5)\n    for (const q of [-1, 1]) f = smin(f, cone(p, [q * 0.05, 1.47, 0.018], [q * 0.178 * B, 1.425, 0.012], 0.052, 0.062), 0.05)\n    f = smax(smax(f, 0.925 - p[1], 0.014), p[1] - 1.468 - p[2] * 0.3, 0.008)\n    f += fold(p, 1 + 2.2 * gauss(p[1] - 1.04, 0.09)) + 0.0025 * Math.sin(p[1] * 95 + 3 * Math.sin(p[0] * 9 + seed)) * gauss(p[1] - 1.0, 0.07)\n    return f - 0.0016 * zip(p) + 0.003 * gauss(p[1] - 0.965, 0.004)\n  }\n  const chest = p => { const t = smooth(1.0, 1.16, p[1]); return [['LowerTorso', 1 - t], ['UpperTorso', t]] }\n  part('top', 'cloth', top, torso, [-0.3 * B, 0.89, -0.21], [0.3 * B, 1.55, 0.21], 0.0125, chest, p => (1 - 0.35 * zip(p)) * (p[1] < 0.965 ? 0.86 : 1) * (0.96 + 0.05 * wave(p[0] * 21, p[1] * 19, p[2] * 23)))\n  // The stand-up collar needs a finer grid.\n  const collar = p => smax(Math.abs(oval(p[0], p[2] - 0.008 + (p[1] - 1.49) * 0.2, 0.071 - (p[1] - 1.49) * 0.12, 0.074, 2.1)) - 0.0046, Math.abs(p[1] - 1.48 - p[2] * 0.3) - 0.036, 0.006) - 0.001 * zip(p) + 0.0014 * gauss(p[1] - 1.456 - p[2] * 0.3, 0.003)\n  part('top', 'cloth', top, collar, [-0.1, 1.41, -0.1], [0.1, 1.57, 0.11], 0.006, () => [['UpperTorso', 1]], p => 1 - 0.35 * zip(p))\n  const X = 0.2024\n  for (const [s, q] of [['Left', -1], ['Right', 1]]) {\n    const el = 1.109, sleeve = p => {\n      const crease = 0.0038 * gauss(p[1] - el, 0.075) * Math.sin(p[1] * 130 + 2 * Math.sin(p[2] * 24)) + 0.0032 * gauss(p[1] - 0.9, 0.05) * Math.sin(p[1] * 150 + p[2] * 30)\n      let f = smin(cone(p, [q * 0.186 * mix(1, B, 0.7), 1.418, 0.012], [q * X, el, 0.01], 0.063 * mix(1, B, 0.6), 0.049), cone(p, [q * X, el, 0.01], [q * X, 0.875, -0.004], 0.049, 0.037), 0.03)\n      f = smax(f, 0.868 - p[1], 0.008)\n      return f + fold(p, 0.9) + crease + 0.0025 * gauss(p[1] - 0.905, 0.004)\n    }\n    part('top', 'cloth', top, sleeve, [Math.min(q * 0.1, q * 0.3), 0.84, -0.09], [Math.max(q * 0.1, q * 0.3), 1.52, 0.11], 0.0115, p => { const a = smooth(1.05, 1.17, p[1]), b = smooth(1.38, 1.49, p[1]) * 0.75; return [[s + 'LowerArm', 1 - a], [s + 'UpperArm', a * (1 - b)], ['UpperTorso', a * b]] }, p => 0.97 + 0.04 * wave(p[0] * 21, p[1] * 19, p[2] * 23))\n    // Hand: palm, four fingers and a thumb, hanging loosely.\n    const c = q * X, fingers = [[-0.028, 0.076, 0.0084], [-0.0095, 0.085, 0.0088], [0.0095, 0.078, 0.0084], [0.027, 0.062, 0.0074]]\n    const hand = p => {\n      const y = p[1], u = (p[0] - c) * q\n      let f = smin(cone(p, [c, 0.895, 0], [c, 0.845, -0.002], 0.026, 0.024) + 0.35 * Math.max(0, Math.abs(u) - 0.012), egg(p, [c, 0.805, -0.002], [0.0175, 0.052, 0.041]), 0.022)\n      fingers.forEach(([fz, l, r], i) => { const a = [c - q * 0.001, 0.775 + (i === 3 ? 0.004 : 0), fz - 0.003], b = [c - q * 0.008, a[1] - l * 0.5, fz * 1.05 - 0.004], e = [c - q * 0.027, a[1] - l * 0.92, fz * 0.98 - 0.004]; f = smin(f, Math.min(cone(p, a, b, r * 1.08, r), cone(p, b, e, r, r * 0.8)), 0.006) })\n      f = smin(f, Math.min(cone(p, [c - q * 0.006, 0.83, -0.032], [c - q * 0.018, 0.788, -0.054], 0.0135, 0.0105), cone(p, [c - q * 0.018, 0.788, -0.054], [c - q * 0.024, 0.758, -0.052], 0.0105, 0.0082)), 0.012)\n      return Math.max(f, y - 0.9)\n    }\n    part('skin', 'skin', tan, hand, [c - 0.055, 0.685, -0.075], [c + 0.055, 0.91, 0.05], 0.0052, p => { const a = smooth(0.835, 0.88, p[1]); return [[s + 'Hand', 1 - a], [s + 'LowerArm', a]] }, p => { const r = smooth(0.79, 0.7, p[1]); return [1, 1 - 0.09 * r, 1 - 0.1 * r] })\n  }\n  // Trousers.\n  const lw = line([[0.8, 0.17], [0.92, 0.172], [1.0, 0.158], [1.06, 0.15]]), ld = line([[0.8, 0.11], [0.92, 0.116], [1.0, 0.108], [1.06, 0.1]])\n  const legs = p => {\n    const x = Math.abs(p[0]), a = [x, p[1], p[2]]\n    let f = Math.max(oval(p[0], p[2] - 0.008, lw(p[1]) * B, ld(p[1]) * (0.35 + 0.65 * B), 2.3), 0.86 - p[1])\n    f = smin(f, egg(a, [0.075, 0.905, 0.052], [0.082, 0.085, 0.072]), 0.03)\n    let l = smin(cone(a, [0.084 * B, 0.88, 0.004], [0.092, 0.505, -0.006], 0.086 * mix(1, B, 0.8), 0.063), cone(a, [0.092, 0.505, -0.006], [0.092, 0.075, 0.012], 0.063, 0.058), 0.04)\n    l = smin(l, egg(a, [0.092, 0.37, 0.024], [0.05, 0.13, 0.05]), 0.03)\n    f = smin(f, l, 0.032)\n    // The gap between the legs stays open.\n    f = smax(f, 0.0035 - x - Math.max(0, p[1] - 0.835) * 3, 0.012)\n    f += fold(p, 0.8) + 0.004 * gauss(p[1] - 0.5, 0.07) * Math.sin(p[1] * 95 + 9 * p[2] + p[0] * 14) + 0.0055 * gauss(p[1] - 0.12, 0.055) * Math.sin(p[1] * 140 + 2 * Math.sin(p[2] * 22 + p[0] * 9)) + 0.0045 * gauss(p[1] - 0.84, 0.06) * (p[2] < 0 ? 1 : 0.6) * Math.sin(p[1] * 80 + x * 60)\n    return smax(f, 0.052 + (p[2] > 0 ? -0.22 : 0.1) * p[2] - p[1], 0.006)\n  }\n  part('bottom', 'cloth', bottom, legs, [-0.26 * B, 0.02, -0.19], [0.26 * B, 1.05, 0.19], 0.0125, p => {\n    const s = p[0] < 0 ? 'Left' : 'Right', kn = smooth(0.43, 0.57, p[1]), hip = smooth(0.8, 0.97, p[1] + Math.max(0, 0.05 - Math.abs(p[0])) * 1.2)\n    return [[s + 'LowerLeg', 1 - kn], [s + 'UpperLeg', kn * (1 - hip)], ['LowerTorso', kn * hip]]\n  }, p => { const worn = 0.16 * gauss(p[1] - 0.66, 0.16) * smooth(0, -0.06, p[2]); return (1 + worn) * (0.95 + 0.06 * wave(p[0] * 25, p[1] * 17, p[2] * 25)) * (1 - 0.3 * gauss(Math.abs(p[0]) - 0.158 * B, 0.004)) })\n  for (const [s, q] of [['Left', -1], ['Right', 1]]) {\n    const c = q * 0.0915, wide = line([[-0.205, 0.03], [-0.17, 0.045], [-0.11, 0.052], [-0.03, 0.043], [0.05, 0.039], [0.09, 0.03]])\n    const shoe = p => {\n      const x = p[0] - c - q * 0.008 * smooth(0.02, -0.15, p[2]), zz = p[2], len2 = Math.max(-0.203 - zz, zz - 0.083)\n      const plan = Math.max(Math.abs(x) - wide(zz), len2), round = smax(plan, len2, 0.03), h = mix(0.052, 0.112, smooth(-0.13, 0.0, zz)) - 0.35 * Math.max(0, -0.16 - zz)\n      const upper = smax(smax(round + 0.004 + 0.45 * Math.max(0, p[1] - 0.035), p[1] - h, 0.05), 0.012 - p[1], 0.004), solid = smax(round, Math.max(p[1] - 0.029, 0.001 + 0.05 * Math.max(0, -0.13 - zz) - p[1]), 0.006)\n      const lace = zz < -0.02 && zz > -0.115 ? 0.0025 * Math.max(0, Math.cos(zz * 380)) * gauss(x, 0.02) : 0\n      return Math.min(upper - lace, solid)\n    }\n    part('shoes', 'shoe', shoes, shoe, [c - 0.075, -0.012, -0.225], [c + 0.075, 0.13, 0.105], 0.0068, () => [[s + 'Foot', 1]], p => (p[1] < 0.03 ? 'sole' : 1))\n    const m = out[out.length - 1], hex = v => [1, 3, 5].map(i => (parseInt(v.slice(i, i + 2), 16) / 255) ** 2.2), a = hex(sole), b = hex(shoes)\n    for (let i = 0; i < m.position.length / 3; i++) if (m.position[i * 3 + 1] / k < 0.03) for (let j = 0; j < 3; j++) m.shade[i * 3 + j] = a[j] / Math.max(b[j], 0.004); else for (let j = 0; j < 3; j++) m.shade[i * 3 + j] = 1\n  }\n  // Head.\n  const eyes = [0.0315, 1.654, -0.0785], headF = p => {\n    const x = Math.abs(p[0]), a = [x, p[1], p[2]]\n    let f = egg(p, [0, 1.672, 0.012], [0.0755, 0.09, 0.0975])\n    f = smin(f, egg(p, [0, 1.622, -0.034], [0.057, 0.074, 0.058]), 0.035)\n    f = smin(f, egg(p, [0, 1.572, -0.062], [0.026, 0.02, 0.022]), 0.03)\n    f = smin(f, cone(a, [0.054, 1.602, 0.0], [0.018, 1.569, -0.055], 0.012, 0.011), 0.03)\n    f = smin(f, egg(a, [0.042, 1.63, -0.054], [0.02, 0.018, 0.022]), 0.03)\n    f = smin(f, cone(a, [0.008, 1.677, -0.0865], [0.05, 1.676, -0.066], 0.0085, 0.007), 0.014)\n    f = smax(f, -egg(a, [0.031, 1.654, -0.1], [0.018, 0.0115, 0.0165]), 0.014)\n    // Eyelids around the eyeball.\n    const lid = Math.hypot(x - eyes[0], p[1] - eyes[1], p[2] - eyes[2]) - 0.0133, open = Math.max(Math.abs(x - eyes[0]) / 0.0135, 0) ** 2 + ((p[1] - eyes[1] + 0.0006 - 0.05 * (x - eyes[0])) / 0.0041) ** 2 - 1\n    f = smin(f, smax(lid, -open * 0.0045, 0.0014), 0.006)\n    f = smin(f, Math.min(cone(p, [0, 1.668, -0.0885], [0, 1.632, -0.1105], 0.0068, 0.0092)), 0.012)\n    f = smin(f, egg(a, [0.0095, 1.627, -0.0985], [0.0078, 0.0062, 0.0095]), 0.007)\n    f = smax(f, -egg(a, [0.0062, 1.6205, -0.1005], [0.0032, 0.003, 0.0048]), 0.003)\n    f = smin(f, cone(a, [0, 1.6035, -0.0935], [0.0245, 1.5985, -0.0745], 0.0046, 0.0022), 0.008)\n    f = smin(f, cone(a, [0, 1.5935, -0.0905], [0.0225, 1.5965, -0.0745], 0.0055, 0.0024), 0.008)\n    f += 0.0011 * gauss(p[1] - 1.5982, 0.002) * gauss(x, 0.02) * (p[2] < -0.07 ? 1 : 0)\n    let ear = egg([x, p[1], p[2] + (p[1] - 1.645) * 0.2], [0.0785, 1.645, 0.014], [0.0095, 0.031, 0.0185])\n    ear = smax(ear, -egg([x, p[1], p[2]], [0.0885, 1.648, 0.011], [0.0065, 0.019, 0.0105]), 0.004)\n    f = smin(f, ear, 0.006)\n    f = smin(f, cone(p, [0, 1.44, 0.024], [0, 1.6, 0.018], 0.06, 0.051), 0.022)\n    return smin(f, cone(a, [0.012, 1.475, -0.026], [0.05, 1.585, 0.028], 0.009, 0.009), 0.018)\n  }\n  const neck = p => { const t = smooth(1.49, 1.575, p[1]); return [['UpperTorso', 1 - t], ['Head', t]] }\n  part('skin', 'skin', tan, headF, [-0.105, 1.43, -0.14], [0.105, 1.79, 0.13], 0.0034, neck, p => {\n    const x = Math.abs(p[0]), lip = p[2] < -0.07 ? gauss(p[1] - 1.5985, 0.0078) * smooth(0.029, 0.021, x) : 0, cheek = gauss(x - 0.045, 0.02) * gauss(p[1] - 1.625, 0.018) * (p[2] < 0 ? 1 : 0), brow = p[2] < -0.05 ? smooth(0.0052, 0.0026, Math.abs(p[1] - 1.6795 + (x - 0.03) ** 2 * 6)) * smooth(0.009, 0.014, x) * smooth(0.054, 0.046, x) : 0\n    const line2 = Math.hypot(x - eyes[0], p[1] - eyes[1], p[2] - eyes[2]) < 0.0152 && Math.abs(p[1] - eyes[1]) < 0.0085 && p[1] > eyes[1] ? 0.45 : 0, c = [1 - 0.12 * lip, 1 - 0.36 * lip - 0.1 * cheek, 1 - 0.34 * lip - 0.1 * cheek]\n    return c.map(v => v * (1 - 0.82 * brow) * (1 - line2) * (0.98 + 0.025 * wave(p[0] * 90, p[1] * 80, p[2] * 90)))\n  })\n  // Eyes.\n  for (const q of [-1, 1]) {\n    const c = [q * eyes[0], eyes[1], eyes[2]], look = p => Math.acos(clamp(-(p[2] - c[2]) / Math.hypot(p[0] - c[0], p[1] - c[1], p[2] - c[2]), -1, 1))\n    part('eyes', 'eye', '#e9e4de', p => Math.hypot(p[0] - c[0], p[1] - c[1], p[2] - c[2]) - 0.0119, c.map(v => v - 0.016), c.map(v => v + 0.016), 0.0018, () => [['Head', 1]], p => { const a = look(p); return a < 0.19 ? 0.01 : a < 0.45 ? [0.16, 0.1, 0.06] : a < 0.5 ? 0.06 : 0.86 })\n  }\n  // Hair: a shell with locks.\n  const lock = p => { const a = Math.atan2(p[0], p[2] + 0.02); return 0.0016 * Math.sin(a * 23 + 4 * Math.sin(p[1] * 21 + a * 2) + seed) + 0.0007 * Math.sin(a * 71 + 5 * Math.sin(p[1] * 26 + seed)) }\n  const hairF = p => {\n    const x = Math.abs(p[0]), front = p[2] < -0.02\n    let f = egg(p, [0, 1.683, 0.018], [0.0855, 0.097, 0.107])\n    if (long) f = smin(f, Math.max(oval(p[0], p[2] - 0.05, 0.084, 0.062, 2.2), Math.max(p[1] - 1.68, 1.47 - p[1])), 0.03)\n    // The hairline: forehead, temples, around the ears, neck.\n    const forehead = 1.717 - x * 0.35 + 0.004 * Math.sin(p[0] * 210), side = 1.662 - 0.35 * (p[2] + 0.02), back = long ? 1.46 : 1.6\n    const edge = front ? mix(forehead, 1.67, smooth(0.052, 0.078, x)) : mix(Math.min(side, 1.68), back, smooth(-0.005, 0.045, p[2] - 0.012))\n    f = smax(f, (edge - p[1]) * 0.8, 0.009)\n    f = smax(f, -(headF(p) + 0.004), 0.002)\n    return f + lock(p) * smooth(edge - 0.01, edge + 0.03, p[1])\n  }\n  part('hair', 'hair', hair, hairF, [-0.115, long ? 1.45 : 1.57, -0.125], [0.115, 1.8, 0.15], 0.0048, neck, p => 0.95 + 160 * lock(p) + 0.12 * Math.sin(Math.atan2(p[0], p[2] + 0.02) * 190 + 9 * Math.sin(p[1] * 40)))\n  return { meshes: out, height, build }\n}\n\nconst X1 = V(1), Y1 = V(0, 1)\nconst quat = (n, a) => { const s = Math.sin(a / 2); return { x: n.x * s, y: n.y * s, z: n.z * s, w: Math.cos(a / 2) } }\nconst qm = (a, b) => ({ w: a.w * b.w - a.x * b.x - a.y * b.y - a.z * b.z, x: a.w * b.x + a.x * b.w + a.y * b.z - a.z * b.y, y: a.w * b.y - a.x * b.z + a.y * b.w + a.z * b.x, z: a.w * b.z + a.x * b.y - a.y * b.x + a.z * b.w })\nconst qr = (q, v) => { const u = V(q.x, q.y, q.z), c = V(u.y * v.z - u.z * v.y, u.z * v.x - u.x * v.z, u.x * v.y - u.y * v.x), t = add(c, mul(v, q.w)), d = V(u.y * t.z - u.z * t.y, u.z * t.x - u.x * t.z, u.x * t.y - u.y * t.x); return add(v, mul(d, 2)) }\nconst NONE = { x: 0, y: 0, z: 0, w: 1 }\nconst slerp = (a, b, t) => { let d = a.x * b.x + a.y * b.y + a.z * b.z + a.w * b.w; const s = d < 0 ? -1 : 1, q = { x: mix(a.x, b.x * s, t), y: mix(a.y, b.y * s, t), z: mix(a.z, b.z * s, t), w: mix(a.w, b.w * s, t) }, l = Math.hypot(q.x, q.y, q.z, q.w) || 1; return { x: q.x / l, y: q.y / l, z: q.z / l, w: q.w / l } }\n\n/**\n * The pose of somebody who stands, walks or runs. state: { speed, phase (metres walked), lean\n * { x, z } in radians in the person's own axes, limp 0..1, time }. Returns { hips, turns } with one\n * rotation per bone relative to its parent. A planted foot moves back exactly as fast as the\n * person moves forward, so it does not slide.\n */\nexport function stride({ speed = 0, phase = 0, lean = V(), limp = 0, time = 0, height = 1.76 }) {\n  const h = height, go = smooth(0.05, 0.5, speed), run = smooth(2.0, 3.2, speed), thigh = 0.235 * h, shin = 0.235 * h, turns = {}\n  const step = Math.max(0.5, (0.72 * Math.sqrt(Math.max(speed, 0.2) / 1.35) + 0.35 * run) * h), duty = mix(0.62, 0.36, run), hipsY = 0.52 * h, f = (phase / step) % 1, foot = {}\n  const ride = 0.0025 * h + go * (0.014 * h + 0.03 * h * run), bob = go * mix(0.013, -0.028, run) * h * Math.cos(4 * Math.PI * (f - duty / 2 + 0.25 * 0)), sway = go * 0.016 * h * (1 - run) * Math.sin(2 * Math.PI * (f - 0.06))\n  const hips = V(sway, 0.545 * h - ride + bob * 0.8, 0)\n  for (const [side, k, off] of [['Left', -1, 0], ['Right', 1, 0.5]]) {\n    const t = (f + off) % 1, far = (duty * step) / 2, hurt = k > 0 ? 1 - 0.5 * limp : 1\n    let z, y = 0, tip = 0\n    if (t < duty) { const q = t / duty; z = mix(-far, far, q); tip = go * (0.32 * smooth(0.18, 0, q) * (1 - run) - mix(0.55, 0.85, run) * smooth(0.62, 1, q)) }\n    else { const q = (t - duty) / (1 - duty), e = q * q * (3 - 2 * q); z = mix(far, -far, e); y = (Math.sin(Math.PI * q) * mix(0.055, 0.2, run) * h + 0.1 * h * run * Math.sin(Math.PI * Math.min(1, q * 1.4))) * go * hurt; tip = go * mix(-mix(0.55, 0.85, run) * (1 - q), 0.3 * q, q) }\n    z *= go * hurt\n    // The heel lifts the ankle when the foot rolls over the toes.\n    const ankle = V(0, 0.05 * h + y + (tip < 0 ? Math.sin(-tip) * 0.1 * h : 0), z + (tip < 0 ? -Math.sin(-tip) * 0.03 * h : 0)), root = V(0, hips.y - 0.025 * h, 0), to = sub(ankle, root), l = Math.min(len(to), (thigh + shin) * 0.9985)\n    const a = Math.atan2(-to.z, -to.y), inner = Math.acos(clamp((thigh ** 2 + l * l - shin ** 2) / (2 * thigh * l), -1, 1)), kneeA = Math.PI - Math.acos(clamp((thigh ** 2 + shin ** 2 - l * l) / (2 * thigh * shin), -1, 1))\n    // Forward is -z, so swinging a leg forward is a turn of +a around x.\n    turns[side + 'UpperLeg'] = qm(quat(V(0, 0, 1), -Math.asin(clamp(sway / hipsY, -0.2, 0.2)) + k * 0.02 * (1 - go)), quat(X1, a + inner)); turns[side + 'LowerLeg'] = quat(X1, -kneeA); turns[side + 'Foot'] = quat(X1, tip - (a + inner - kneeA))\n    const swing = -Math.cos(2 * Math.PI * (t - 0.02)), breath = 0.015 * Math.sin(time * 1.5 + k)\n    turns[side + 'UpperArm'] = qm(quat(V(0, 0, 1), k * (0.075 + 0.05 * run)), quat(X1, -go * swing * mix(0.36, 0.75, run) * -1 - 0.1 * run + breath)); turns[side + 'LowerArm'] = quat(X1, mix(0.17, mix(0.3, 1.5, run), go) + go * 0.16 * swing); turns[side + 'Hand'] = quat(X1, 0.08)\n  }\n  const twist = go * mix(0.09, 0.16, run) * Math.cos(2 * Math.PI * f), bend = clamp(lean.x, -0.3, 0.3)\n  turns.LowerTorso = qm(quat(Y1, -twist * 0.6), quat(X1, bend * 0.45 - 0.03 * go - 0.06 * run))\n  turns.UpperTorso = qm(quat(Y1, twist * 1.5), qm(quat(X1, bend * 0.6 - 0.02 * go - 0.09 * run + 0.008 * Math.sin(time * 1.5)), quat(V(0, 0, 1), clamp(lean.z, -0.3, 0.3))))\n  turns.Head = qm(quat(Y1, -twist * 0.8), quat(X1, -bend * 0.6 + 0.05 * go + 0.13 * run))\n  // The pelvis tilts, the legs must not.\n  const undo = { ...turns.LowerTorso, x: -turns.LowerTorso.x, y: -turns.LowerTorso.y, z: -turns.LowerTorso.z }\n  for (const s of ['Left', 'Right']) turns[s + 'UpperLeg'] = qm(undo, turns[s + 'UpperLeg'])\n  return { hips, turns }\n}\n/** Bone positions and rotations from a pose, standing at `at` (feet) and facing `angle`. */\nexport function place({ hips, turns }, at, angle, height) {\n  const out = {}, q0 = quat(Y1, angle), rest = Object.fromEntries(BONES.map(([n, , x, y]) => [n, V(x * height, y * height)]))\n  for (const [name, up] of BONES) {\n    const own = turns[name] ?? NONE\n    out[name] = up ? { p: add(out[up].p, qr(out[up].q, sub(rest[name], rest[up]))), q: qm(out[up].q, own) } : { p: add(at, qr(q0, hips)), q: qm(q0, own) }\n  }\n  return out\n}\n/** Bone positions and rotations of a loose body made by rapier.js. */\nexport function loose(down, height) {\n  const out = {}\n  for (const [name, up, x, y] of BONES) {\n    const part = down.parts[name], j = V(x * height, y * height)\n    if (part) { const p = part.body.translation(), q = part.body.rotation(); out[name] = { p: add(V(p.x, p.y, p.z), qr(q, sub(j, part.rest))), q: { x: q.x, y: q.y, z: q.z, w: q.w } } }\n    else { const b = BONES[boneIndex[up]], o = out[up]; out[name] = { p: add(o.p, qr(o.q, sub(j, V(b[2] * height, b[3] * height)))), q: name.endsWith('Foot') ? qm(o.q, quat(X1, -0.45)) : o.q } }\n  }\n  return out\n}\n/** Between two sets of bones, for standing up again. */\nexport const blend = (a, b, t) => Object.fromEntries(Object.keys(a).map(n => [n, { p: add(a[n].p, mul(sub(b[n].p, a[n].p), t)), q: slerp(a[n].q, b[n].q, t) }]))\n", "rapier.js": "// Puts the cars, people and things of kimpact into a Rapier world. Rapier moves the solid parts, this\n// file asks it what the wheels and crumple zones touch and hands it the forces.\nimport { V, add, sub, mul, dot, cross, len, unit, clamp, turn } from './vec.js'\nimport { surface } from './tire.js'\nimport { dent } from './crush.js'\nimport { newOccupant } from './occupant.js'\nimport { deriveSpec } from './spec.js'\nimport { newCar, feelGround, stepCar, setSpeed } from './car.js'\nimport { Things } from './things.js'\nimport { Mass, Joints, struck, landing, seated, balance, tone, newGait, walk } from './body.js'\n\nconst WORLD = 1, CELL = 2, SHELL = 4, PERSON = 8, WALKER = 16, LIGHT = 32\nconst groups = (member, filter) => ((member << 16) | filter) >>> 0\nconst axes = q => {\n  const { x, y, z, w } = q\n  return { x: V(1 - 2 * (y * y + z * z), 2 * (x * y + z * w), 2 * (x * z - y * w)), y: V(2 * (x * y - z * w), 1 - 2 * (x * x + z * z), 2 * (y * z + x * w)), z: V(2 * (x * z + y * w), 2 * (y * z - x * w), 1 - 2 * (x * x + y * y)) }\n}\nexport const heading = a => ({ x: 0, y: Math.sin(a / 2), z: 0, w: Math.cos(a / 2) })\nconst qmul = (a, b) => ({ w: a.w * b.w - a.x * b.x - a.y * b.y - a.z * b.z, x: a.w * b.x + a.x * b.w + a.y * b.z - a.z * b.y, y: a.w * b.y - a.x * b.z + a.y * b.w + a.z * b.x, z: a.w * b.z + a.x * b.y - a.y * b.x + a.z * b.w })\nconst qinv = q => ({ x: -q.x, y: -q.y, z: -q.z, w: q.w })\nconst qrot = (q, v) => { const u = V(q.x, q.y, q.z), t = mul(cross(u, v), 2); return add(add(v, mul(t, q.w)), cross(u, t)) }\n/** Rotation as an axis times an angle. */\nconst qlog = q => { const s = Math.hypot(q.x, q.y, q.z), k = q.w < 0 ? -1 : 1, a = 2 * Math.atan2(s, Math.abs(q.w)); return s < 1e-6 ? V() : mul(V(q.x, q.y, q.z), (k * a) / s) }\n\nexport class Kimpact {\n  /**\n   * R: the Rapier module. world: a Rapier world with gravity (0, -9.81, 0).\n   * on(event, data) hears 'crash', 'hurt', 'topple', 'ejected', 'break', 'knock', 'blast' and 'gone'.\n   */\n  constructor(R, world, { on = () => {}, water = 0 } = {}) {\n    Object.assign(this, { R, world, on, water })\n    this.cars = []; this.people = []; this.info = new Map(); this.owner = new Map(); this.known = 0; this.time = 0\n    this.things = new Things(this, { heavy: groups(WORLD, 0xffff), light: groups(LIGHT, 0xffff) })\n  }\n  /**\n   * Describe a collider of the map. surface: a material name such as 'Asphalt'. strength: newtons\n   * until a post gives way, then it becomes a loose body with `mass` kilograms.\n   */\n  describe(collider, info = {}) {\n    collider.setCollisionGroups(info.group ?? groups(WORLD, 0xffff))\n    const ground = surface(info.surface)\n    this.info.set(collider.handle, { ...info, name: info.surface, surface: ground })\n    if (!info.thing && ground.grip < 0.75) collider.setFriction(0.6 * ground.grip)\n    return collider\n  }\n  /**\n   * A loose or fixed thing: addThing({ shape: 'box', size: { x, y, z }, material: 'Wood', position, rotation,\n   * fixed, fill, velocity, color }). shape: box, ball or cylinder (standing). fill: how much of it is solid,\n   * 0.12 for a crate. Weight, friction, bounce and breaking follow from the material.\n   */\n  addThing(options) { return this.things.add(options) }\n  /** Water in a box: { min, max } in metres, max.y is the surface. flow: its speed, density: 1025 for the sea. */\n  addWater(area) { this.things.waters.push(area); return area }\n  /** An explosion of kg kilograms of TNT. */\n  blast(at, kg = 1) { this.things.blast(at, kg) }\n  get wind() { return this.things.wind }\n  set wind(v) { this.things.wind = V(v.x, v.y, v.z) }\n  /** Is there nothing solid between two points? */\n  sees(from, to, own) {\n    const gap = sub(to, from), d = len(gap)\n    if (d < 0.3) return true\n    const h = this.world.castRay(new this.R.Ray(from, mul(gap, 1 / d)), d - 0.1, true, undefined, groups(CELL, WORLD | CELL | LIGHT), undefined, own, c => !this.info.get(c.handle)?.thing || this.info.get(c.handle).thing.mass > 200)\n    return !h\n  }\n  /** Hurts a person. harm: as blow(), struck() or landing() return it. */\n  injure(p, harm, by = {}) {\n    if (harm.down && !p.down) this.fall(p, { stunned: Math.max(0.6, harm.stunned) })\n    this.#harm(p, harm, by)\n  }\n  #adopt() {\n    if (this.world.colliders.len() === this.known) return\n    this.world.forEachCollider(c => { if (c.collisionGroups() === 0xffffffff) this.describe(c, this.info.get(c.handle)) })\n    this.known = this.world.colliders.len()\n  }\n\n  addCar(card, { position = V(), angle = 0, speed = 0, driver = true, belted = true } = {}) {\n    const { R, world } = this, spec = deriveSpec(card), state = newCar(spec), c = state.crush, k = spec.crush, I = spec.inertia\n    const q = heading(angle), b = axes(q), p = add(position, V(0, spec.comHeight, 0))\n    const body = world.createRigidBody(R.RigidBodyDesc.dynamic().setTranslation(p.x, p.y, p.z).setRotation(q).setLinvel(...Object.values(mul(b.z, -speed))).setCcdEnabled(true).setCanSleep(false)\n      .setAdditionalMassProperties(spec.mass, V(), I, { x: 0, y: 0, z: 0, w: 1 }))\n    const cell = world.createCollider(R.ColliderDesc.cuboid(c.cell.x / 2, c.cell.y / 2, c.cell.z / 2).setTranslation(c.middle.x, c.middle.y, c.middle.z).setDensity(0).setFriction(0.45).setRestitution(0.05).setCollisionGroups(groups(CELL, WORLD | CELL | LIGHT)), body)\n    // People meet the outside of the car: bumper, bonnet, windscreen, roof.\n    const w = k.width / 2 - 0.03, low = 0.2 - spec.comHeight, waist = k.height * 0.6 - spec.comHeight, lip = k.height * 0.48 - spec.comHeight, roof = k.height - spec.comHeight, cowl = -k.nose + k.nose * 0.52\n    const hull = [], both = (y, z, x = w) => hull.push(-x, y, z, x, y, z)\n    both(low, -k.nose + 0.05, w * 0.9); both(lip, -k.nose + 0.02, w * 0.85); both(waist, cowl); both(low, k.tail - 0.05); both(waist, k.tail - 0.05)\n    const lower = world.createCollider(R.ColliderDesc.convexHull(new Float32Array(hull)).setDensity(0).setFriction(0.3).setRestitution(0).setCollisionGroups(groups(SHELL, PERSON | LIGHT)), body)\n    hull.length = 0\n    both(waist - 0.02, cowl, w * 0.92); both(roof, cowl + (roof - waist) * 1.5, w * 0.72); both(roof, k.tail - 0.55, w * 0.72); both(waist - 0.02, k.tail - 0.1, w * 0.92)\n    const upper = world.createCollider(R.ColliderDesc.convexHull(new Float32Array(hull)).setDensity(0).setFriction(0.3).setRestitution(0).setCollisionGroups(groups(SHELL, PERSON | LIGHT)), body)\n    const car = { kind: 'car', card, spec, state, body, cell, shell: [lower, upper], input: { throttle: 0, brake: 0, steer: 0, handbrake: driver ? 0 : 1 }, quiet: 0, hurt: new Set(), jolt: 0 }\n    if (driver) state.occupants.driver = newOccupant({ belted, airbag: card.airbag !== false, door: -1 })\n    for (const x of [cell, lower, upper]) this.owner.set(x.handle, car)\n    if (speed) setSpeed(state, speed)\n    this.cars.push(car)\n    return car\n  }\n  /** Where the car is: centre of mass, speeds and axes. */\n  frame(car) { const { body } = car; return { p: body.translation(), v: body.linvel(), w: body.angvel(), ...axes(body.rotation()) } }\n\n  #cast(from, dir, far, own, mask) {\n    const { R, world } = this\n    const h = world.castRayAndGetNormal(new R.Ray(from, dir), far, true, undefined, groups(CELL, mask), undefined, own)\n    return h && { t: h.timeOfImpact, normal: h.normal, collider: h.collider }\n  }\n  #ground(car, b) {\n    return feelGround(car.state, b, (from, down) => {\n      const far = len(down), h = this.#cast(from, mul(down, 1 / far), far, car.body, WORLD | CELL)\n      if (!h || h.t <= 0) return null\n      const other = h.collider.parent()\n      return { t: h.t, normal: h.normal, surface: this.info.get(h.collider.handle)?.surface ?? surface('Metal'), velocity: other?.isDynamic() ? other.velocityAtPoint(add(from, mul(down, h.t / far))) : undefined }\n    })\n  }\n  #zones(car, b, dt, bodies) {\n    const hits = []\n    car.state.crush.zones.forEach((q, i) => {\n      const a = turn(b, q.axis), into = dot(b.v, a), near = this.cars.some(o => o !== car && len(sub(o.body.translation(), b.p)) < 9)\n      if (into < 0.4 && !near) return\n      const far = q.depth + len(b.v) * dt * 1.5 + 0.05 + (near ? 1.2 : 0)\n      q.columns.forEach((c, j) => {\n        const from = add(b.p, turn(b, c.at)), h = this.#cast(from, a, far, car.body, WORLD | CELL)\n        // Ramps and kerbs belong to the wheels.\n        if (!h || h.normal.y > 0.6 || dot(h.normal, a) > -0.2) return\n        const point = add(from, mul(a, h.t)), other = this.owner.get(h.collider.handle), key = other ?? h.collider.handle\n        let o = bodies.get(key)\n        if (!o) {\n          const parent = h.collider.parent(), loose = parent?.isDynamic(), info = this.info.get(h.collider.handle)\n          o = { id: key, thing: info?.thing, collider: h.collider, parent: loose ? parent : null, velocity: loose ? parent.velocityAtPoint(point) : V(), mass: loose ? parent.mass() : Infinity, strength: info?.strength, points: V(), count: 0 }\n          if (other) {\n            // The faster one of two cars works out the crash for both.\n            const back = { ...o, car: other }, face = this.#facing(other, h.normal)\n            Object.assign(back, { depth: face.depth, base: face.base, rate: face.rate, face })\n            o = back\n          }\n          bodies.set(key, o)\n        }\n        if (o.car && o.car.leads === car) return\n        if (!o.car && h.t > q.depth + len(sub(b.v, o.velocity)) * dt * 1.5 + 0.05) return\n        o.points = add(o.points, point); o.count++\n        hits.push({ zone: i, column: j, point, normal: h.normal, body: o })\n      })\n    })\n    return hits\n  }\n  #facing(car, normal) {\n    const b = axes(car.body.rotation())\n    let best = -2, zone\n    for (const q of car.state.crush.zones) { const f = dot(turn(b, q.axis), normal); if (f > best) { best = f; zone = q } }\n    return zone\n  }\n\n  /** Call right before world.step(). dt has to be the world's time step. */\n  step(dt) {\n    const { world } = this\n    this.time += dt\n    this.#adopt()\n    this.things.step(dt)\n    // Decide once per frame who leads in each pair.\n    for (const car of this.cars) car.leads = null\n    for (const a of this.cars) for (const c of this.cars) {\n      if (a === c) continue\n      const gap = sub(c.body.translation(), a.body.translation()), d = len(gap)\n      if (d < 9 && dot(a.body.linvel(), gap) / d > dot(c.body.linvel(), mul(gap, -1)) / d + (this.cars.indexOf(a) > this.cars.indexOf(c) ? 1e-6 : 0)) a.leads = c\n    }\n    for (const car of this.cars) this.#drive(car, dt)\n    for (const p of this.people) this.#live(p, dt)\n  }\n  #drive(car, dt) {\n    const b = this.frame(car), s = car.state, bodies = new Map()\n    s.water = this.water\n    const idle = !s.occupants.driver && len(b.v) < 0.05 && len(b.w) < 0.05 && !s.outside\n    car.quiet = idle ? car.quiet + dt : 0\n    // A parked car costs nothing until something comes near.\n    const near = () => this.cars.some(o => o !== car && !(o.quiet > 1) && len(sub(o.body.translation(), b.p)) < 8 + len(o.body.linvel()) * 0.4) || this.people.some(p => p.down && len(sub(p.down.parts.LowerTorso.body.translation(), b.p)) < 4)\n    if (car.quiet > 1.5 && !near() && !this.things.at(b.p, 1.2)) { if (!car.body.isSleeping()) car.body.sleep(); return }\n    this.things.car(car, b, dt)\n    const ground = this.#ground(car, b), hits = this.#zones(car, b, dt, bodies), before = s.crush.worst\n    const out = stepCar(s, b, car.input, ground, hits.length ? hits : null, dt)\n    car.body.resetForces(false); car.body.resetTorques(false)\n    // Forces, not impulses: Rapier spreads them over its substeps the same way as gravity.\n    car.body.addForce(out.force, true)\n    car.body.addTorque(out.torque, true)\n    car.jolt = len(V(s.accel.x, 0, s.accel.z)) / 9.81\n    for (const o of bodies.values()) {\n      if (!o.count) continue\n      const at = mul(o.points, 1 / o.count)\n      if (o.thing) {\n        // A thing breaks or takes the blow. A pane or a crate does not stop a car.\n        const v = sub(b.v, o.velocity)\n        if ((o.impulse || o.broken) && this.things.hit(o.thing, { at, mass: car.spec.mass, velocity: v })) continue\n        if (o.thing.fixed) continue\n      }\n      if (o.broken && !o.parent) this.#topple(o, at, car)\n      if (!o.impulse) continue\n      if (o.car) {\n        const other = o.car, f = mul(o.impulse, 1 / dt), was = other.state.outside, ob = this.frame(other), arm = sub(at, ob.p)\n        other.state.outside = { force: add(was?.force ?? V(), f), torque: add(was?.torque ?? V(), cross(arm, f)) }\n        for (const h of hits) if (h.body === o && h.theirs > 0) {\n          const l = sub(h.point, ob.p), n = mul(h.normal, -1), local = v => V(dot(v, ob.x), dot(v, ob.y), dot(v, ob.z))\n          dent(other.state.crush, local(l), local(n), h.theirs)\n        }\n      } else if (o.parent) o.parent.applyImpulseAtPoint(o.impulse, at, true)\n    }\n    if (s.crush.worst > before + 0.02) this.on('crash', { car, crush: s.crush.worst, g: car.jolt, at: hits[0]?.point ?? b.p })\n    for (const [seat, o] of Object.entries(s.occupants)) {\n      if (o.ejected && !car.hurt.has(seat)) { car.hurt.add(seat); this.on('ejected', { car, seat, velocity: add(b.v, turn(b, o.ejected)), harm: seated(o) }) }\n      else if (o.headG > 25 && o.awake <= 0) { this.on('hurt', { car, seat, harm: seated(o), hic: o.hic, chest: o.chestG }); Object.assign(o, { hic: 0, headG: 0, chestG: 0 }) }\n    }\n  }\n  #topple(o, at, car) {\n    const info = this.info.get(o.collider.handle)\n    if (!info || info.down) return\n    info.down = true\n    const { R, world } = this, old = o.collider, p = old.translation(), q = old.rotation(), mass = info.mass ?? 90\n    const body = world.createRigidBody(R.RigidBodyDesc.dynamic().setTranslation(p.x, p.y, p.z).setRotation(q).setCcdEnabled(true))\n    const desc = new R.ColliderDesc(old.shape).setMass(mass).setFriction(0.6).setCollisionGroups(groups(WORLD, 0xffff))\n    const fresh = world.createCollider(desc, body)\n    this.info.set(fresh.handle, { ...info, strength: undefined })\n    world.removeCollider(old, false)\n    const v = car.body.linvel()\n    body.applyImpulseAtPoint(mul(v, mass * 0.6), at, true)\n    this.on('topple', { body, collider: fresh, info, old: old.handle })\n  }\n\n  /** A person who walks, staggers, falls and gets hurt. */\n  addPerson({ position = V(), angle = 0, height = 1.76, mass = 75, health = 100 } = {}) {\n    const { R, world } = this, h = height\n    const walker = world.createRigidBody(R.RigidBodyDesc.dynamic().setTranslation(position.x, position.y + h / 2, position.z).lockRotations().setLinearDamping(0).setCanSleep(false))\n    const capsule = world.createCollider(R.ColliderDesc.capsule(h / 2 - 0.24, 0.24).setMass(mass).setFriction(0).setRestitution(0).setCollisionGroups(groups(WALKER, WORLD | WALKER | CELL | LIGHT)), walker)\n    const person = { kind: 'person', walker, capsule, height: h, mass, health, want: V(), angle, gait: newGait(), phase: 0, legs: 0, down: null, falling: 0, standing: false, stagger: 0, rising: 0 }\n    this.owner.set(capsule.handle, person)\n    this.people.push(person)\n    return person\n  }\n  #live(p, dt) {\n    if (p.rising > 0) p.rising = Math.max(0, p.rising - dt)\n    if (p.down) return this.#lie(p, dt)\n    const at = p.walker.translation(), v = p.walker.linvel(), foot = this.#cast(at, V(0, -1), p.height / 2 + 0.12, p.walker, WORLD | CELL | LIGHT)\n    // A car about to hit: become a body now, so that the blow meets limbs and not a post.\n    for (const car of this.cars) {\n      const b = this.frame(car), k = car.spec.crush, rel = sub(at, b.p), l = V(dot(rel, b.x), dot(rel, b.y), dot(rel, b.z))\n      const closing = sub(b.v, v), lv = V(dot(closing, b.x), 0, dot(closing, b.z)), ahead = V(l.x - lv.x * dt * 2, l.y, l.z - lv.z * dt * 2)\n      const inside = q => Math.abs(q.x) < k.width / 2 + 0.24 && q.z > -k.nose - 0.24 && q.z < k.tail + 0.24 && Math.abs(q.y) < 1.8\n      if (!inside(ahead) && !inside(l)) continue\n      const speed = len(lv)\n      if (speed < 1.4) {\n        // Slow cars just push people aside.\n        const side = Math.abs(l.x) > k.width / 2 - 0.1 ? mul(b.x, Math.sign(l.x)) : mul(b.z, Math.sign(l.z))\n        if (inside(l)) p.walker.setLinvel(add(mul(side, speed + 0.6), V(0, v.y)), true)\n        continue\n      }\n      const harm = struck(speed)\n      this.fall(p, { velocity: v, stunned: harm.stunned, hit: true })\n      this.#harm(p, harm, { car, speed })\n      return\n    }\n    const flat = V(v.x, 0, v.z), pool = this.things.at(at, p.height / 2), deep = pool ? clamp((pool.max.y - at.y + p.height / 2) / p.height, 0, 1) : 0\n    p.wet = deep\n    if (deep > 0.45) p.falling = Math.min(p.falling, 4)\n    if (deep > 0.78) {\n      // Swimming: the head stays up, slow strokes.\n      p.standing = false\n      const want = mul(p.want, 0.6 / Math.max(1, len(p.want))), up = clamp((pool.max.y - p.height * 0.36 - at.y) * 2.5, -1.2, 1.2), k = 1 - Math.exp(-dt * 2.5)\n      p.walker.setLinvel(V(v.x + (want.x + (pool.flow?.x ?? 0) - v.x) * k, v.y + (up - v.y) * (1 - Math.exp(-dt * 6)) + 9.81 * dt, v.z + (want.z + (pool.flow?.z ?? 0) - v.z) * k), true)\n      p.gait.velocity = flat; p.phase += dt * 0.7\n      return\n    }\n    if (foot) {\n      if (!p.standing && p.falling > 4) {\n        const harm = landing(p.falling)\n        if (harm.down) this.fall(p, { velocity: flat, stunned: harm.stunned })\n        this.#harm(p, harm, { speed: p.falling })\n        p.falling = 0; p.standing = true\n        if (p.down) return\n      }\n      p.standing = true; p.falling = 0\n      // A push that the legs did not ask for.\n      const push = len(sub(flat, p.gait.velocity))\n      if (push > 1.5) {\n        const [how, steps] = balance(push, p.height, p.legs)\n        if (how === 'fall') return void this.fall(p, { velocity: v })\n        if (how === 'stagger') p.stagger = steps * 0.32\n        p.gait.velocity = flat\n      }\n      p.stagger = Math.max(0, p.stagger - dt)\n      const grip = Math.min(1, this.info.get(foot.collider.handle)?.surface.grip ?? 1)\n      const [now] = walk(p.gait, p.stagger ? mul(p.gait.velocity, 0.6) : p.rising ? V() : deep > 0.1 ? mul(p.want, 1 - 0.75 * deep) : p.want, dt, grip, p.legs)\n      const lift = (p.height / 2 - foot.t) * 12\n      p.walker.setLinvel(V(now.x, clamp(lift, -3, 3), now.z), true)\n      if (len(now) > 0.2) { const goal = Math.atan2(-now.x, -now.z); let d = goal - p.angle; d = Math.atan2(Math.sin(d), Math.cos(d)); p.angle += clamp(d, -7 * dt, 7 * dt) }\n      p.phase += len(now) * dt\n    } else { p.standing = false; p.falling = Math.max(p.falling, -v.y); p.gait.velocity = flat }\n  }\n  #harm(p, harm, by) {\n    if (harm.damage < 0.5) return\n    p.health = Math.max(0, p.health - harm.damage)\n    p.legs = Math.max(p.legs, harm.legs)\n    this.on('hurt', { person: p, harm, ...by })\n  }\n\n  /** From standing to a loose body. pose: rotations per bone, relative to the parent, optional. */\n  fall(p, { velocity, stunned = 0.6 } = {}) {\n    if (p.down) return\n    const { R, world } = this, h = p.height, at = p.walker.translation(), base = sub(at, V(0, h / 2)), q0 = heading(p.angle), v = velocity ?? p.walker.linvel()\n    const parts = {}, joints = []\n    const bone = (name, y, x, half, r, share, z = 0) => {\n      const c = add(base, qrot(q0, V(x * h, y * h, z * h)))\n      const body = world.createRigidBody(R.RigidBodyDesc.dynamic().setTranslation(c.x, c.y, c.z).setRotation(q0).setLinvel(v.x, v.y, v.z).setAngularDamping(0.6).setCcdEnabled(true))\n      const shape = half > 0 ? R.ColliderDesc.capsule(half * h, r * h) : R.ColliderDesc.ball(r * h)\n      const col = world.createCollider(shape.setMass(share * p.mass).setFriction(0.62).setRestitution(0).setCollisionGroups(groups(PERSON, WORLD | SHELL | PERSON | LIGHT)), body)\n      this.owner.set(col.handle, p)\n      parts[name] = { body, rest: V(x * h, y * h, z * h) }\n    }\n    bone('LowerTorso', 0.545, 0, 0.02, 0.075, Mass.LowerTorso)\n    bone('UpperTorso', 0.72, 0, 0.055, 0.085, Mass.UpperTorso)\n    bone('Head', 0.935, 0, 0.015, 0.05, Mass.Head)\n    for (const [side, k] of [['Left', -1], ['Right', 1]]) {\n      bone(side + 'UpperArm', 0.735, k * 0.115, 0.065, 0.026, Mass.UpperArm)\n      bone(side + 'LowerArm', 0.55, k * 0.115, 0.075, 0.02, Mass.LowerArm + Mass.Hand)\n      bone(side + 'UpperLeg', 0.4, k * 0.052, 0.085, 0.042, Mass.UpperLeg)\n      bone(side + 'LowerLeg', 0.165, k * 0.052, 0.1, 0.03, Mass.LowerLeg + Mass.Foot)\n    }\n    const joint = (name, a, c, spot) => {\n      const A = parts[a], C = parts[c], s = mul(spot, h), k = Joints[name.replace(/^(Left|Right)/, '')], out = name.startsWith('Left') ? -1 : 1\n      const data = k.bend ? R.JointData.revolute(sub(s, A.rest), sub(s, C.rest), V(1)) : R.JointData.spherical(sub(s, A.rest), sub(s, C.rest))\n      if (k.bend) { data.limitsEnabled = true; data.limits = k.bend.map(d => (d * Math.PI) / 180) }\n      const j = world.createImpulseJoint(data, A.body, C.body, true)\n      j.setContactsEnabled(false)\n      joints.push({ a: A.body, c: C.body, k, out, j })\n    }\n    joint('Waist', 'LowerTorso', 'UpperTorso', V(0, 0.61)); joint('Neck', 'UpperTorso', 'Head', V(0, 0.86))\n    for (const [side, k] of [['Left', -1], ['Right', 1]]) {\n      joint(side + 'Shoulder', 'UpperTorso', side + 'UpperArm', V(k * 0.115, 0.81)); joint(side + 'Elbow', side + 'UpperArm', side + 'LowerArm', V(k * 0.115, 0.63))\n      joint(side + 'Hip', 'LowerTorso', side + 'UpperLeg', V(k * 0.052, 0.52)); joint(side + 'Knee', side + 'UpperLeg', side + 'LowerLeg', V(k * 0.052, 0.285))\n    }\n    p.walker.setEnabled(false)\n    p.down = { parts, joints, since: 0, stunned, still: 0, from: V(at.x, at.y, at.z) }\n    this.known = -1\n  }\n  #lie(p, dt) {\n    const d = p.down\n    d.since += dt\n    const alive = p.health > 0, power = alive ? tone(d.since, d.stunned) : 0.02\n    for (const { a, c, k, out } of d.joints) {\n      const qa = a.rotation(), qc = c.rotation(), rel = qmul(qinv(qa), qc), turnv = qlog(rel), spin = sub(c.angvel(), a.angvel())\n      // Soft tissue brakes every movement, muscles pull back to the middle.\n      // Solved implicitly, and apart for bending and twisting: a forearm weighs little, weighs next\n      // to nothing around its own axis, and would start to shake otherwise.\n      const m = c.mass(), soft = (stiff, damp, heavy) => 1 / (1 + (damp * dt + stiff * dt * dt) / heavy), long = qrot(rel, V(0, -1))\n      const pull = k.strong * power * 1.2, damp = k.slack * (1 + power * 3), local = qrot(qinv(qa), spin), want = add(mul(turnv, -pull), mul(local, -damp))\n      const twist = mul(long, dot(want, long)), swing = sub(want, twist), heavy = 0.4 * m * (0.09 * p.height) ** 2\n      let t = add(mul(swing, soft(pull, damp, heavy)), mul(twist, soft(pull, damp, 0.4 * m * (0.022 * p.height) ** 2)))\n      if (k.cone) {\n        // Neck and waist point up, but the cone works the same either way.\n        const rad = Math.PI / 180, mid = unit(V(out * Math.sin(k.tilt[1] * rad), -1, -Math.sin(k.tilt[0] * rad))), off = Math.acos(clamp(dot(long, mid), -1, 1)) - k.cone * rad\n        const axis = cross(long, mid), l = len(axis)\n        if (off > 0 && l > 1e-4) { const n = mul(axis, 1 / l), stiff = k.strong * 6, d = k.strong * 0.12; t = add(t, mul(n, (stiff * Math.min(off, 0.4) - d * Math.min(0, dot(local, n))) * soft(stiff, d, heavy))) }\n      }\n      const world = mul(qrot(qa, t), dt)\n      c.applyTorqueImpulse(world, true); a.applyTorqueImpulse(mul(world, -1), true)\n    }\n    const hip = d.parts.LowerTorso.body, v = len(hip.linvel())\n    d.still = v < 0.25 ? d.still + dt : 0\n    if (alive && d.still > 0.6 && d.since > d.stunned + 1.2) this.rise(p)\n  }\n  rise(p) {\n    const d = p.down, hip = d.parts.LowerTorso.body.translation(), chest = d.parts.UpperTorso.body.translation(), g = this.#cast(add(hip, V(0, 0.4)), V(0, -1), 3, undefined, WORLD), y = g ? hip.y + 0.4 - g.t : hip.y\n    p.angle = Math.atan2(-(chest.x - hip.x), -(chest.z - hip.z))\n    this.#clear(p)\n    p.walker.setEnabled(true); p.walker.setTranslation(V(hip.x, y + p.height / 2 + 0.02, hip.z), true); p.walker.setLinvel(V(), true)\n    p.gait = newGait(); p.rising = 1.4; p.falling = 0; p.standing = true\n  }\n  #clear(p) {\n    for (const { body } of Object.values(p.down.parts)) { for (let i = 0; i < body.numColliders(); i++) this.owner.delete(body.collider(i).handle); this.world.removeRigidBody(body) }\n    p.down = null\n  }\n  remove(x) {\n    if (x.kind === 'thing') this.things.remove(x)\n    else if (x.kind === 'car') { for (const c of [x.cell, ...x.shell]) this.owner.delete(c.handle); this.world.removeRigidBody(x.body); this.cars = this.cars.filter(c => c !== x) }\n    else { if (x.down) this.#clear(x); this.owner.delete(x.capsule.handle); this.world.removeRigidBody(x.walker); this.people = this.people.filter(c => c !== x) }\n  }\n}\n", "shape.js": "// Small tools for building smooth meshes: a grid over a surface, cut cleanly along drawn outlines.\nexport const mix = (a, b, t) => a + (b - a) * t\nexport const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t) }\n/** A curve through points [x, y] without overshoot. */\nexport function line(points) {\n  const n = points.length, d = [], m = []\n  for (let i = 0; i < n - 1; i++) d.push((points[i + 1][1] - points[i][1]) / (points[i + 1][0] - points[i][0]))\n  for (let i = 0; i < n; i++) m.push(i === 0 ? d[0] : i === n - 1 ? d[n - 2] : d[i - 1] * d[i] <= 0 ? 0 : (2 * d[i - 1] * d[i]) / (d[i - 1] + d[i]))\n  return x => {\n    if (x <= points[0][0]) return points[0][1]\n    if (x >= points[n - 1][0]) return points[n - 1][1]\n    let i = 0\n    while (x > points[i + 1][0]) i++\n    const h = points[i + 1][0] - points[i][0], t = (x - points[i][0]) / h, t2 = t * t, t3 = t2 * t\n    return (2 * t3 - 3 * t2 + 1) * points[i][1] + (t3 - 2 * t2 + t) * h * m[i] + (-2 * t3 + 3 * t2) * points[i + 1][1] + (t3 - t2) * h * m[i + 1]\n  }\n}\n/** Distance to a rounded box, negative inside. */\nexport const box = (x, y, cx, cy, hx, hy, r) => { const a = Math.abs(x - cx) - hx + r, b = Math.abs(y - cy) - hy + r; return Math.hypot(Math.max(a, 0), Math.max(b, 0)) + Math.min(Math.max(a, b), 0) - r }\n/** Distance to a polygon with rounded corners, negative inside. */\nexport function poly(x, y, p, r = 0) {\n  let d = Infinity, s = 1\n  for (let i = 0, j = p.length - 1; i < p.length; j = i++) {\n    const [ax, ay] = p[i], [bx, by] = p[j], ex = bx - ax, ey = by - ay, wx = x - ax, wy = y - ay, t = Math.min(1, Math.max(0, (wx * ex + wy * ey) / (ex * ex + ey * ey)))\n    d = Math.min(d, (wx - ex * t) ** 2 + (wy - ey * t) ** 2)\n    if ((ay > y) !== (by > y) && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) s = -s\n  }\n  return s * Math.sqrt(d) - r\n}\n\nexport class Mesh {\n  constructor(name, material) { this.name = name; this.material = material; this.position = []; this.normal = []; this.index = [] }\n  vertex(p, n) { this.position.push(p[0], p[1], p[2]); this.normal.push(n[0], n[1], n[2]); return this.position.length / 3 - 1 }\n  get triangles() { return this.index.length / 3 }\n}\nexport class Kit {\n  constructor() { this.meshes = new Map() }\n  get(name, material) { const k = name + '/' + material; if (!this.meshes.has(k)) this.meshes.set(k, new Mesh(name, material)); return this.meshes.get(k) }\n  list() { return [...this.meshes.values()].filter(m => m.index.length) }\n}\nconst cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]\nconst sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]\nexport const norm = a => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l] }\nexport { cross as cross3, sub as sub3 }\n\n/**\n * A grid over S(u, v), which returns [x, y, z]. us and vs are the grid lines. cuts are functions\n * (point, u, v) => distance in metres. Triangles are split along them, so edges are clean on any\n * grid. pick(point, u, v) names the material of a face or returns null to leave a hole.\n */\nexport function sheet(kit, name, S, us, vs, { cuts = [], pick, flip = false, round = false, lift = 0 }) {\n  const nu = us.length, nv = vs.length, P = [], UV = [], step = (l, i) => l[Math.min(i + 1, l.length - 1)] - l[Math.max(i - 1, 0)], E = []\n  const point = (u, v, eu, ev) => { UV.push([u, v]); E.push([eu, ev]); return P.push(S(u, v)) - 1 }\n  for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) point(us[i], vs[j], step(us, i) * 0.12, step(vs, j) * 0.12)\n  let tris = []\n  for (let i = 0; i < nu - 1; i++) for (let j = 0; j < nv - 1; j++) { const a = i * nv + j, b = a + nv; tris.push([a, b, b + 1], [a, b + 1, a + 1]) }\n  for (const cut of cuts) {\n    const D = [], at = k => (D[k] ??= (d => (Math.abs(d) < 2e-5 ? 0 : d))(cut(P[k], ...UV[k]))), made = new Map(), next = []\n    const middle = (a, b) => {\n      if (a > b) [a, b] = [b, a]\n      const key = a * 1e6 + b\n      if (made.has(key)) return made.get(key)\n      let lo = 0, hi = 1, dl = at(a), dh = at(b), t = 0.5\n      const [A, B] = [UV[a], UV[b]], go = t => [mix(A[0], B[0], t), mix(A[1], B[1], t)]\n      for (let k = 0; k < 5; k++) { t = clampHalf(dl / (dl - dh)) * (hi - lo) + lo; const [u, v] = go(t), d = cut(S(u, v), u, v); if (Math.abs(d) < 1e-4) break; if (d < 0 === dl < 0) { lo = t; dl = d } else { hi = t; dh = d } }\n      const k = point(...go(t), E[a][0], E[a][1])\n      D[k] = 0; made.set(key, k)\n      return k\n    }\n    for (const t of tris) {\n      const d = t.map(at), low = d.filter(x => x < 0).length, high = d.filter(x => x > 0).length\n      if (!low || !high) { next.push(t); continue }\n      // Turn the triangle until the corner that stands alone comes first.\n      const lone = low === 1 && high === 2 ? d.findIndex(x => x < 0) : high === 1 && low === 2 ? d.findIndex(x => x > 0) : d.findIndex(x => x === 0), [a, b, c] = [t[lone], t[(lone + 1) % 3], t[(lone + 2) % 3]]\n      if (low + high === 2) { const m = middle(b, c); next.push([a, b, m], [a, m, c]) } else { const m = middle(a, b), n = middle(a, c); next.push([a, m, n], [m, b, c], [m, c, n]) }\n    }\n    tris = next\n  }\n  const last = [us[nu - 1], vs[nv - 1]], normalAt = k => {\n    const [u, v] = UV[k], [eu, ev] = E[k], lo = round ? -Infinity : us[0], hi = round ? Infinity : last[0]\n    const n = norm(cross(sub(S(Math.min(u + eu, hi), v), S(Math.max(u - eu, lo), v)), sub(S(u, Math.min(v + ev, last[1])), S(u, Math.max(v - ev, vs[0])))))\n    return flip ? n.map(x => -x) : n\n  }\n  const N = [], maps = new Map(), put = (mesh, k) => {\n    let m = maps.get(mesh)\n    if (!m) maps.set(mesh, (m = new Map()))\n    if (!m.has(k)) { const n = (N[k] ??= normalAt(k)); m.set(k, mesh.vertex(lift ? P[k].map((x, q) => x + n[q] * lift) : P[k], n)) }\n    return m.get(k)\n  }\n  for (const [a, b, c] of tris) {\n    const u = (UV[a][0] + UV[b][0] + UV[c][0]) / 3, v = (UV[a][1] + UV[b][1] + UV[c][1]) / 3, m = pick(S(u, v), u, v)\n    if (!m || Math.hypot(...cross(sub(P[b], P[a]), sub(P[c], P[a]))) < 1e-9) continue\n    const mesh = kit.get(name, m), t = [put(mesh, a), put(mesh, b), put(mesh, c)]\n    mesh.index.push(...(flip ? [t[0], t[2], t[1]] : t))\n  }\n}\nconst clampHalf = t => (t > 0.05 && t < 0.95 ? t : 0.5)\n/** A strip along a path on a surface, for gaps between panels and for trim. */\nexport function ribbon(kit, name, material, path, normals, width, lift = 0.0015) {\n  const mesh = kit.get(name, material), ids = []\n  path.forEach((p, i) => {\n    const t = norm(sub(path[Math.min(i + 1, path.length - 1)], path[Math.max(i - 1, 0)])), n = norm(normals[i]), s = norm(cross(t, n)), h = width / 2\n    ids.push([mesh.vertex(p.map((x, q) => x + s[q] * h + n[q] * lift), n), mesh.vertex(p.map((x, q) => x - s[q] * h + n[q] * lift), n)])\n  })\n  for (let i = 0; i < ids.length - 1; i++) mesh.index.push(ids[i][0], ids[i + 1][0], ids[i][1], ids[i + 1][0], ids[i + 1][1], ids[i][1])\n}\n/** Turns a profile [[radius, along], ...] around the x axis. */\nexport function lathe(kit, name, material, profile, steps, at = [0, 0, 0], side = 1) {\n  const mesh = kit.get(name, material), n = profile.length, rows = []\n  for (let i = 0; i <= steps; i++) {\n    const a = (i / steps) * 2 * Math.PI, c = Math.cos(a), s = Math.sin(a), row = []\n    for (let j = 0; j < n; j++) {\n      const p = profile[Math.max(j - 1, 0)], q = profile[Math.min(j + 1, n - 1)], tr = q[0] - p[0], tx = q[1] - p[1], l = Math.hypot(tr, tx) || 1\n      row.push(mesh.vertex([at[0] + side * profile[j][1], at[1] + profile[j][0] * c, at[2] + profile[j][0] * s], [side * (-tr / l), (tx / l) * c, (tx / l) * s]))\n    }\n    rows.push(row)\n  }\n  for (let i = 0; i < steps; i++) for (let j = 0; j < n - 1; j++) { const [a, b, c, d] = [rows[i][j], rows[i + 1][j], rows[i + 1][j + 1], rows[i][j + 1]]; mesh.index.push(...(side > 0 ? [a, b, c, a, c, d] : [a, c, b, a, d, c])) }\n}\n/** A box with bevelled edges. axes are three [x, y, z] directions, default the usual ones. */\nexport function block(kit, name, material, at, size, bevel = 0.01, axes = [[1, 0, 0], [0, 1, 0], [0, 0, 1]]) {\n  const mesh = kit.get(name, material), h = size.map(s => s / 2), e = Math.min(bevel, ...h.map(x => x * 0.9))\n  const at3 = (l, n) => mesh.vertex([0, 1, 2].map(q => at[q] + axes[0][q] * l[0] + axes[1][q] * l[1] + axes[2][q] * l[2]), norm([0, 1, 2].map(q => axes[0][q] * n[0] + axes[1][q] * n[1] + axes[2][q] * n[2])))\n  const corner = {}\n  for (const a of [-1, 1]) for (const b of [-1, 1]) for (const c of [-1, 1]) for (const q of [0, 1, 2]) {\n    const s = [a, b, c], l = s.map((x, i) => x * (i === q ? h[i] : h[i] - e)), n = s.map((x, i) => (i === q ? x : x * 0.25))\n    corner[[a, b, c, q]] = at3(l, n)\n  }\n  const tri = (p, q, r) => mesh.index.push(p, q, r), quad = (a, b, c, d) => { tri(a, b, c); tri(a, c, d) }\n  for (const q of [0, 1, 2]) for (const s of [-1, 1]) {\n    const i = (q + 1) % 3, j = (q + 2) % 3, k = (x, y) => { const v = []; v[q] = s; v[i] = x; v[j] = y; return corner[[...v, q]] }\n    s > 0 ? quad(k(-1, -1), k(1, -1), k(1, 1), k(-1, 1)) : quad(k(-1, -1), k(-1, 1), k(1, 1), k(1, -1))\n    // Edges between this face and the next one.\n    for (const t of [-1, 1]) { const m = (z, w) => { const v = []; v[q] = s; v[i] = t; v[j] = z; return corner[[...v, w]] }; s * t > 0 ? quad(m(-1, q), m(-1, i), m(1, i), m(1, q)) : quad(m(-1, q), m(1, q), m(1, i), m(-1, i)) }\n  }\n  for (const a of [-1, 1]) for (const b of [-1, 1]) for (const c of [-1, 1]) { const [x, y, z] = [0, 1, 2].map(q => corner[[a, b, c, q]]); a * b * c > 0 ? tri(x, y, z) : tri(x, z, y) }\n}\n/** A box with fully rounded sides. power 2 is an egg, 6 almost a box. */\nexport function blob(kit, name, material, at, size, power = 4, steps = 14, axes = [[1, 0, 0], [0, 1, 0], [0, 0, 1]]) {\n  const mesh = kit.get(name, material), rows = [], h = size.map(s => s / 2)\n  for (let i = 0; i <= steps; i++) {\n    const row = [], f = (i / steps) * Math.PI\n    for (let j = 0; j <= steps * 2; j++) {\n      const g = (j / (steps * 2)) * 2 * Math.PI, d = [Math.sin(f) * Math.cos(g), Math.cos(f), Math.sin(f) * Math.sin(g)], q = d.reduce((s, x) => s + Math.abs(x) ** power, 0) ** (-1 / power)\n      const l = d.map((x, k) => x * q * h[k]), n = d.map((x, k) => (Math.sign(x) * Math.abs(x * q) ** (power - 1)) / h[k])\n      row.push(mesh.vertex([0, 1, 2].map(k => at[k] + axes[0][k] * l[0] + axes[1][k] * l[1] + axes[2][k] * l[2]), norm([0, 1, 2].map(k => axes[0][k] * n[0] + axes[1][k] * n[1] + axes[2][k] * n[2]))))\n    }\n    rows.push(row)\n  }\n  for (let i = 0; i < steps; i++) for (let j = 0; j < steps * 2; j++) { const [a, b, c, d] = [rows[i][j], rows[i + 1][j], rows[i + 1][j + 1], rows[i][j + 1]]; mesh.index.push(a, c, b, a, d, c) }\n}\n", "sound.js": "// Engine, tyres and impacts from the physics itself. No sound files.\nexport class CarSound {\n  constructor(context = new AudioContext()) {\n    const a = (this.context = context), n = a.createBuffer(1, a.sampleRate * 2, a.sampleRate), d = n.getChannelData(0)\n    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1\n    this.noise = n; this.out = a.createGain(); this.out.gain.value = 0.5; this.out.connect(a.destination)\n    const node = (type, f, q = 1) => { const b = a.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; return b }\n    this.tone = node('lowpass', 500, 0.7); this.engine = a.createGain(); this.engine.gain.value = 0; this.tone.connect(this.engine).connect(this.out)\n    this.voices = [[0.5, 'sawtooth', 0.35], [1, 'sawtooth', 0.5], [2, 'square', 0.12], [1.503, 'triangle', 0.25]].map(([k, type, g]) => { const o = a.createOscillator(), v = a.createGain(); o.type = type; v.gain.value = g; o.connect(v).connect(this.tone); o.start(); return [k, o] })\n    const loop = (filter, to) => { const s = a.createBufferSource(); s.buffer = n; s.loop = true; s.connect(filter).connect(to).connect(this.out); s.start() }\n    this.skid = a.createGain(); this.skid.gain.value = 0; loop((this.squeal = node('bandpass', 900, 5)), this.skid)\n    this.wind = a.createGain(); this.wind.gain.value = 0; loop(node('lowpass', 420, 0.5), this.wind)\n  }\n  update(state, speed) {\n    const t = this.context.currentTime, set = (p, v) => p.setTargetAtTime(v, t, 0.04), fire = (Math.max(state.rpm, 300) / 60) * 2\n    for (const [k, o] of this.voices) set(o.frequency, fire * k)\n    set(this.tone.frequency, 260 + state.rpm * 0.16 + state.throttle * 1100); set(this.engine.gain, state.alive ? 0.1 + state.throttle * 0.17 : 0)\n    const slip = Math.min(1, Math.max(0, state.skid)); set(this.skid.gain, slip * 0.32); set(this.squeal.frequency, 760 + speed * 9); set(this.wind.gain, Math.min(0.4, (speed / 45) ** 2 * 0.5))\n  }\n  /** A knock or a break of a thing. strength 0..1, size in metres: small things sound higher. */\n  hit(material, strength, size = 0.4, broke = false) {\n    const a = this.context, t = a.currentTime, high = Math.min(2.4, (0.4 / Math.max(size, 0.05)) ** 0.5), v = a.createGain()\n    if (this.busy > 9) return\n    this.busy = (this.busy ?? 0) + 1; setTimeout(() => this.busy--, 160)\n    v.gain.value = Math.min(1, strength); v.connect(this.out)\n    // Every material rings with a few tones of its own: [hertz, seconds, loudness].\n    const kind = /Glass|Ceramic|Ice/.test(material) ? [[2300, 0.18, 0.2], [3900, 0.14, 0.16], [6100, 0.1, 0.1]] : /Metal|Alu|Plate/.test(material) ? [[310, 0.5, 0.35], [745, 0.4, 0.22], [1390, 0.3, 0.14], [2510, 0.2, 0.07]] : /Wood/.test(material) ? [[190, 0.09, 0.8], [420, 0.06, 0.45], [910, 0.03, 0.2]] : /Rubber|Fabric|Foam|Card/.test(material) ? [[95, 0.09, 0.7]] : [[130, 0.05, 0.7], [610, 0.03, 0.3]]\n    for (const [f, long, g] of kind) { const o = a.createOscillator(), e = a.createGain(); o.frequency.value = f * high * (0.94 + Math.random() * 0.12); e.gain.setValueAtTime(g, t); e.gain.exponentialRampToValueAtTime(0.001, t + long); o.connect(e).connect(v); o.start(t); o.stop(t + long) }\n    const n = broke ? (/Glass|Ceramic|Ice/.test(material) ? 16 : 6) : 1\n    for (let i = 0; i < n; i++) { const s = a.createBufferSource(), b = a.createBiquadFilter(), e = a.createGain(), at = t + (i ? Math.random() ** 2 * 0.45 : 0), long = i ? 0.04 : 0.09; s.buffer = this.noise; b.type = 'bandpass'; b.Q.value = 1.2; b.frequency.value = kind[kind.length - 1][0] * high * (0.7 + Math.random() * 0.9); e.gain.setValueAtTime(i ? 0.35 : 0.8, at); e.gain.exponentialRampToValueAtTime(0.001, at + long); s.connect(b).connect(e).connect(v); s.start(at, Math.random()); s.stop(at + long) }\n  }\n  /** An explosion of kg kilograms at a distance in metres. It arrives as late as sound does. */\n  blast(kg, distance = 5) {\n    const a = this.context, t = a.currentTime + distance / 343, loud = Math.min(1, (Math.cbrt(kg) * 9) / (distance + 4))\n    for (const [f, g, long] of [[90, 3.4, 1.3], [420, 1.2, 0.5], [2600, 0.5 * loud, 0.12]]) { const s = a.createBufferSource(), b = a.createBiquadFilter(), v = a.createGain(); s.buffer = this.noise; b.type = 'lowpass'; b.frequency.setValueAtTime(f * 3, t); b.frequency.exponentialRampToValueAtTime(f, t + long); v.gain.setValueAtTime(0, t); v.gain.linearRampToValueAtTime(g * loud, t + 0.004); v.gain.exponentialRampToValueAtTime(0.001, t + long); s.connect(b).connect(v).connect(this.out); s.start(t, Math.random() * 0.6); s.stop(t + long) }\n  }\n  /** strength 0..1 */\n  crash(strength) {\n    const a = this.context, t = a.currentTime\n    for (const [type, f, g, long] of [['lowpass', 170, 2.2, 0.35], ['bandpass', 1300, 0.9, 0.28], ['highpass', 4200, 0.35, 0.8]]) { const s = a.createBufferSource(), b = a.createBiquadFilter(), v = a.createGain(); s.buffer = this.noise; b.type = type; b.frequency.value = f; v.gain.setValueAtTime(g * strength, t); v.gain.exponentialRampToValueAtTime(0.001, t + long); s.connect(b).connect(v).connect(this.out); s.start(t, Math.random()); s.stop(t + long) }\n  }\n}\n", "spec.js": "// From the numbers of a data sheet to a whole car.\nimport { V, clamp } from './vec.js'\n\nconst G = 9.81, RPM = 9.5493\nfunction tyre(size) {\n  const m = /^(\\d+)\\/(\\d+)\\s*[ZR]+\\s*(\\d+)$/.exec(size)\n  if (!m) throw new Error(`Write the tyre size like 225/45 R17, not \"${size}\".`)\n  const width = m[1] / 1000\n  return [m[3] * 0.0127 + (width * m[2]) / 100, width]\n}\nfunction curve(k) {\n  if (k.torqueCurve) return k.torqueCurve\n  const red = k.redline, watts = k.kw * 1000, full = (watts / k.nm) * RPM\n  if (k.electric) return [[1, k.nm], [full, k.nm], ...[1, 2, 3, 4, 5, 6].map(i => { const n = full + ((red - full) * i) / 6; return [n, ((watts * (1 - (0.1 * i) / 6)) / n) * RPM] })]\n  const at = k.powerAt ?? red * 0.88\n  if (k.turbo) {\n    const from = Math.max(k.idle * 1.8, 1500), top = Math.max(at, full + 100)\n    return [[k.idle, k.nm * 0.5], [from, k.nm], [Math.max(from + 200, Math.min(full, at)), k.nm], [top, (watts / top) * RPM], [red, (watts / red) * RPM * 0.92]]\n  }\n  const peak = k.torqueAt ?? red * 0.62\n  return [[k.idle, k.nm * 0.66], [peak * 0.55, k.nm * 0.88], [peak, k.nm], [at, (watts / at) * RPM], [red, (watts / red) * RPM * 0.9]]\n}\nconst limits = { mass: [300, 40000], wheelbase: [1.4, 7], track: [0.9, 2.6], length: [2, 13], width: [1.1, 2.6], height: [0.9, 4], kw: [5, 1500], nm: [20, 3000], redline: [1500, 25000], final: [0.5, 20] }\n/** What is wrong with a card, or null. */\nexport function checkCard(k) {\n  if (typeof k?.tyre !== 'string') return 'tyre is missing or not a string.'\n  if (!Array.isArray(k.gears) || !k.gears.length) return 'A car needs at least one gear.'\n  for (const [name, [lo, hi]] of Object.entries(limits)) if (!(typeof k[name] === 'number' && k[name] >= lo && k[name] <= hi)) return `${name} is ${k[name]}. It has to lie between ${lo} and ${hi}. Lengths are in metres, mass in kilograms.`\n  if (k.wheelbase >= k.length) return 'The wheelbase has to be shorter than the car.'\n  if (k.drive !== undefined && !['fwd', 'rwd', 'awd'].includes(k.drive)) return 'drive is fwd, rwd or awd.'\n  return null\n}\nexport function deriveSpec(k) {\n  const problem = checkCard(k)\n  if (problem) throw new Error(`${k?.name ?? 'Car'}: ${problem}`)\n  const [radius, width] = tyre(k.tyre), share = k.front ?? 0.55, L = k.wheelbase, up = k.comHeight ?? clamp(k.height * 0.37, 0.4, 1.4)\n  const zf = -L * (1 - share), zr = L * share, m = k.mass, hub = 32 + 20 * radius, grip = k.grip ?? 1.02, travel = k.travel ?? 0.09, electric = k.electric === true\n  const stiffness = k.tyreStiffness ?? 230e3, drive = k.drive ?? 'fwd'\n  const axle = front => {\n    const load = (m * G * (front ? share : 1 - share)) / 2, hz = (k.ride ?? 1.35) * (front ? 1 : 1.12), sprung = load / G - hub, spring = sprung * (2 * Math.PI * hz) ** 2, critical = 2 * Math.sqrt(spring * sprung), rest = 0.45\n    return {\n      track: k.track, z: front ? zf : zr, mount: radius - load / stiffness - up + rest, rest, free: rest + (sprung * G) / spring, longest: rest + travel, shortest: rest - travel, spring, bump: critical * 0.24, rebound: critical * 0.42,\n      bar: spring * (front ? k.barFront ?? 0.55 : k.barRear ?? (drive === 'fwd' ? 0.7 : 0.3)), load, camber: 0.012, link: 0.12 * up, brake: 0\n    }\n  }\n  const front = axle(true), rear = axle(false), shift = (m * G * 1.1 * up) / L / 2\n  front.brake = (front.load + shift) * grip * 1.35 * radius\n  rear.brake = Math.max(rear.load - shift, rear.load * 0.3) * grip * 1.35 * radius\n  const split = drive === 'fwd' ? 1 : drive === 'rwd' ? 0 : k.split ?? 0.4, torque = curve(k), peak = Math.max(...torque.map(t => t[1])), lsd = k.lsd ?? 0, locks = []\n  if (split > 0) locks.push([0, 1, 15, drive === 'fwd' ? lsd : lsd * 0.5])\n  if (split < 1) locks.push([2, 3, 15, lsd])\n  if (drive === 'awd') locks.push([0, 2, 60, 0.12], [1, 3, 60, 0.12])\n  const v56 = 56 / 3.6, zone = (depth, at, start) => { const base = start * m * G; return { depth, base, rate: Math.max(2e5, (2 * (0.5 * m * v56 * v56 - base * at)) / (at * at)) } }\n  const overhang = k.overhang ?? (k.length - L) * 0.47, size = Math.min(k.length / 4.3, 1.2)\n  return {\n    name: k.name ?? 'Car', card: k, mass: m, wheelbase: L, comHeight: up, inertia: V(0.92 * m * zr * -zf * 1.02, m * zr * -zf * 1.02, m * (0.335 * k.width) ** 2), size: V(k.width, k.height, k.length), axles: { front, rear },\n    tire: { radius, width, grip, slipX: 0.1, slipY: 0.135, sense: 0.09, side: k.gripSide ?? 0.86, load: (m * G) / 4, stiffness, pressure: 230, mass: hub, inertia: 0.75 * (hub * 0.5) * radius * radius },\n    engine: {\n      torque, peak, idle: electric ? 0 : k.idle ?? 800, redline: k.redline, launch: k.launch ?? (k.turbo ? 2300 : k.redline * 0.42), inertia: electric ? 0.06 : 0.11 + 0.0002 * peak,\n      drag: electric ? [peak * 0.12, 0] : [8 + peak * 0.03, 0.0045 * (peak / 200)], lag: k.turbo ? 0.35 : 0, scale: k.scale ?? 1\n    },\n    gears: { ratios: k.gears, final: k.final, reverse: k.reverse ?? k.gears[0] * 0.95, shift: k.gears.length === 1 ? 0 : k.shift ?? 0.2, efficiency: k.efficiency ?? (drive === 'awd' ? 0.9 : 0.93) },\n    locks, driven: [split / 2, split / 2, (1 - split) / 2, (1 - split) / 2], brakes: { hand: rear.load * 1.25 * grip * radius },\n    steer: { lock: ((k.lock ?? 35) * Math.PI) / 180, rate: ((k.steerRate ?? 80) * Math.PI) / 180, assist: k.assist ?? 0.55, ackermann: 0.8, calm: 27 },\n    aero: { drag: (k.cd ?? 0.31) * (k.area ?? 0.83 * k.width * k.height), front: k.liftFront ?? 0.05, rear: k.liftRear ?? 0.08 }, aids: { abs: k.abs !== false, tc: k.tc !== false, esc: k.esc !== false },\n    crush: {\n      width: k.width, height: k.height, nose: -zf + overhang, tail: k.length - L - overhang + zr, low: 0.5 - up, high: 0.82 - up, cellUp: 0.18 + k.height * 0.31 - up + 0.05,\n      front: zone((k.crushFront ?? 0.9) * size, k.crush56 ?? 0.6, 7), rear: zone(0.75 * size, 0.65, 5), side: { depth: 0.24, base: 9 * m * G, rate: 1.1e6 }\n    }\n  }\n}\n", "things.js": "// Everything in the game that is no car and no person: crates, bricks, panes, barrels, balls.\n// Rapier moves them. This file gives them their weight, breaks them, and adds water, wind and blasts.\nimport { V, add, sub, mul, dot, cross, len, unit, clamp } from './vec.js'\nimport { material, toughness, share, energy, volumeOf, shatter, blow, blast, blastHarm, facing, roughness } from './matter.js'\n\nconst G = 9.81\nconst axes = q => {\n  const { x, y, z, w } = q\n  return { x: V(1 - 2 * (y * y + z * z), 2 * (x * y + z * w), 2 * (x * z - y * w)), y: V(2 * (x * y - z * w), 1 - 2 * (x * x + z * z), 2 * (y * z + x * w)), z: V(2 * (x * z + y * w), 2 * (y * z - x * w), 1 - 2 * (x * x + y * y)) }\n}\nconst out = (b, l) => add(add(mul(b.x, l.x), mul(b.y, l.y)), mul(b.z, l.z)), into = (b, v) => V(dot(b.x, v), dot(b.y, v), dot(b.z, v))\nconst UPRIGHT = { x: 0, y: 0, z: 0, w: 1 }, person = { stiff: 0.5 }\n\nexport class Things {\n  constructor(cs, groups) { Object.assign(this, { cs, groups, list: new Map(), waters: [], wind: V(), pieces: [], most: 240, seed: 1 }) }\n\n  add({ shape = 'box', size, material: name = 'Wood', position = V(), rotation = UPRIGHT, fixed = false, fill = 1, mass, breaks = true, velocity, spin, color, hidden = false, piece = null, size0 = null } = {}) {\n    const { R, world } = this.cs, m = material(name), s = typeof size === 'number' ? V(size, size, size) : V(size.x, size.y, size.z)\n    if (!(Math.min(s.x, s.y, s.z) > 0)) throw new Error('A thing needs a size in metres: a number or { x, y, z }.')\n    const volume = piece ? piece.volume : volumeOf(shape, s), kg = mass ?? volume * fill * m.density\n    const desc = (fixed ? R.RigidBodyDesc.fixed() : R.RigidBodyDesc.dynamic()).setTranslation(position.x, position.y, position.z).setRotation(rotation).setCcdEnabled(!piece && !fixed)\n    if (velocity) desc.setLinvel(velocity.x, velocity.y, velocity.z)\n    if (spin) desc.setAngvel(spin)\n    const body = world.createRigidBody(desc)\n    const hull = piece && R.ColliderDesc.convexHull(new Float32Array(piece.faces.flat().flatMap(p => [p.x, p.y, p.z])))\n    const form = hull || (shape === 'ball' ? R.ColliderDesc.ball(s.x / 2) : shape === 'cylinder' ? R.ColliderDesc.cylinder(s.y / 2, s.x / 2) : R.ColliderDesc.cuboid(s.x / 2, s.y / 2, s.z / 2))\n    // Light things meet the outside of a car, heavy ones its crumple zones.\n    const group = !fixed && kg < 60 ? this.groups.light : this.groups.heavy\n    const collider = world.createCollider(form.setMass(Math.max(kg, 1e-4)).setFriction(m.friction).setRestitution(m.bounce).setRestitutionCombineRule(R.CoefficientCombineRule.Max).setCollisionGroups(group), body)\n    const strong = breaks && !piece ? toughness(m, shape, s, fill) : Infinity\n    const thing = { kind: 'thing', body, collider, shape, size: s, material: name, matter: m, fill, mass: kg, volume, fixed, piece, size0, color, hidden, strong, was: velocity ?? V(), wet: 0, born: this.cs.time }\n    this.cs.describe(collider, { surface: name, thing, group, strength: fixed && strong < Infinity ? strong / 0.01 : undefined })\n    this.list.set(collider.handle, thing)\n    if (piece) { this.pieces.push(thing); while (this.pieces.length > this.most) this.remove(this.pieces[0]) }\n    return thing\n  }\n  remove(t) {\n    if (!this.#here(t)) return\n    this.list.delete(t.collider.handle)\n    this.cs.info.delete(t.collider.handle); this.pieces = this.pieces.filter(p => p !== t); this.cs.world.removeRigidBody(t.body)\n    this.cs.on('gone', { thing: t })\n  }\n  /** Breaks a thing now. joules: what hit it. push: where the pieces go, in m/s. */\n  shatter(t, { at = t.body.translation(), joules = t.strong * 2, push = V() } = {}) {\n    if (!this.#here(t) || t.piece) return []\n    const p = t.body.translation(), q = t.body.rotation(), b = axes(q), v = t.fixed ? V() : t.body.linvel(), w = t.fixed ? V() : t.body.angvel()\n    const parts = shatter(t.matter, t.shape, t.size, { fill: t.fill, at: into(b, sub(at, p)), force: Number.isFinite(t.strong) ? joules / t.strong : 4, seed: this.seed++ })\n    // Part of the energy that is left throws the pieces apart.\n    const scatter = Math.min(5, 0.35 * Math.sqrt((2 * Math.max(0, joules - (Number.isFinite(t.strong) ? t.strong : 0))) / t.mass) + 0.25)\n    this.remove(t)\n    const long = ['x', 'y', 'z'].reduce((a, k) => (t.size[k] > t.size[a] ? k : a))\n    const made = parts.map(k => {\n      k.long = long\n      const c = out(b, k.centre), from = sub(add(p, c), at), far = len(from), lone = k.volume * t.matter.density < 1e-3\n      return lone ? null : this.add({ shape: 'box', size: V(Math.max(k.size.x, 1e-3), Math.max(k.size.y, 1e-3), Math.max(k.size.z, 1e-3)), material: t.material, color: t.color, hidden: t.hidden, size0: t.size, position: add(p, c), rotation: q, piece: k, velocity: add(add(add(v, cross(w, c)), mul(push, 1 / (1 + far * 2.5))), far > 1e-3 ? mul(from, scatter / far / (1 + far * 2)) : V()) })\n    }).filter(Boolean)\n    this.cs.on('break', { thing: t, pieces: made, at, joules })\n    return made\n  }\n  /** A blow from outside, such as a car. velocity: how fast the other one came. */\n  hit(t, { at, mass, velocity, by = material('Metal') }) {\n    const speed = len(velocity), joules = energy(mass, t.fixed ? Infinity : t.mass, speed) * share(t.matter, by)\n    if (joules < t.strong) return false\n    this.shatter(t, { at, joules, push: mul(velocity, mass / (mass + t.mass) * 0.7) })\n    return true\n  }\n\n  /** Runs before every world.step(). */\n  step(dt) {\n    const loose = []\n    for (const t of this.list.values()) if (!t.fixed && !t.body.isSleeping()) loose.push(t)\n    const limbs = []\n    for (const p of this.cs.people) if (p.down) for (const [name, l] of Object.entries(p.down.parts)) { l.collider ??= l.body.collider(0); limbs.push(Object.assign(l, { person: p, name })) }\n    this.#blows(loose, limbs, dt)\n    for (const t of loose) if (this.#here(t)) this.#medium(t, dt)\n    for (const l of limbs) { const [size, volume] = l.box ??= this.#limb(l); l.wet = this.#swim(l.body, size, volume, dt); if (this.wind.x || this.wind.y || this.wind.z) this.#air(l.body, 'cylinder', size, 1) }\n    const w = len(this.wind)\n    if (w > 4) for (const t of this.list.values()) if (!t.fixed && t.body.isSleeping()) { const b = axes(t.body.rotation()); if (0.6 * roughness[t.shape] * facing(t.shape, t.size, b, mul(this.wind, 1 / w)) * w * w > t.matter.friction * t.mass * G * 0.7) t.body.wakeUp() }\n  }\n  #limb(l) { const m = l.body.mass(), v = m / (l.name === 'UpperTorso' ? 900 : 1010), k = Math.cbrt(v / 2.5); return [V(k, 2.5 * k, k), v] }\n\n  /** Handles are used again, so ask for the thing itself. */\n  #here(t) { return !!t.person || this.list.get(t.collider.handle) === t }\n  /** Who hit whom since the last step, and does anything give way? */\n  #blows(loose, limbs, dt) {\n    const { world, info, owner } = this.cs, broken = []\n    for (const t of [...loose, ...limbs]) {\n      const v = t.body.linvel(), was = t.was ?? v, jump = sub(v, add(was, V(0, -G * dt))), size = len(jump)\n      if (size > 0.8 && !t.piece?.dust) {\n        const n = mul(jump, 1 / size), my = t.person ? person : t.matter, mass = t.person ? 0.5 * t.person.mass : t.mass\n        world.contactPairsWith(t.collider, c => {\n          let at = null\n          world.contactPair(t.collider, c, m => { if (m.numSolverContacts() > 0) at = m.solverContactPoint(0) })\n          if (!at) return\n          const thing = this.list.get(c.handle), own = owner.get(c.handle), its = thing ? thing.was : own?.was ?? V(), speed = -dot(n, sub(was, its))\n          if (speed < 0.8) return\n          const other = thing ? thing.matter : own?.kind === 'person' ? person : own ? material('Metal') : material(info.get(c.handle)?.name ?? 'Concrete')\n          const joules = energy(mass, thing ? (thing.fixed ? Infinity : thing.mass) : own?.kind === 'person' ? own.mass : own ? own.spec.mass : Infinity, speed)\n          this.cs.on('knock', { thing: t.person ? null : t, other: thing ?? null, material: t.person ? thing?.material : t.material, at, speed, joules })\n          if (thing && joules * share(thing.matter, my) > thing.strong) broken.push([thing, at, joules * share(thing.matter, my), t, was, mass, joules])\n          // What gives way pushes back only until it breaks.\n          const back = Math.min(joules, thing ? thing.strong / share(thing.matter, my) : Infinity) * share(my, other)\n          if (!t.person && back > t.strong) broken.push([t, at, back])\n          if (!t.person && own?.kind === 'person' && !own.down) this.cs.injure(own, blow(my, t.mass, speed), { thing: t, speed })\n        })\n      }\n    }\n    const done = new Set()\n    for (const [t, at, joules, striker, was, mass, all] of broken) {\n      if (done.has(t) || !this.#here(t)) continue\n      done.add(t)\n      this.shatter(t, { at, joules, push: striker ? mul(was, (0.6 * mass) / (mass + t.mass)) : V() })\n      // It broke, so it did not stop whatever came through.\n      if (striker && !done.has(striker) && this.#here(striker)) striker.body.setLinvel(mul(was, Math.sqrt(Math.max(0, 1 - t.strong / all))), true)\n    }\n    for (const c of this.cs.cars) { const v = c.body.linvel(); c.was = V(v.x, v.y, v.z) }\n    for (const t of [...loose, ...limbs]) if (!done.has(t) && this.#here(t)) { const v = t.body.linvel(); t.was = V(v.x, v.y, v.z) }\n  }\n  #medium(t, dt) {\n    t.body.resetForces(false); t.body.resetTorques(false)\n    t.wet = this.#swim(t.body, t.size, t.volume, dt)\n    if (t.wet < 1) this.#air(t.body, t.piece ? 'box' : t.shape, t.size, t.piece ? Math.min(1, t.volume / volumeOf('box', t.size) + 0.3) : 1)\n  }\n  #air(body, shape, size, part) {\n    const r = sub(this.wind, body.linvel()), v = len(r)\n    if (v < 1.5) return\n    const dir = mul(r, 1 / v), m = body.mass(), f = 0.6 * roughness[shape] * facing(shape, size, axes(body.rotation()), dir) * part * v * v\n    // Something as light as paper reaches the speed of the wind at once, and no more.\n    body.addForce(mul(dir, Math.min(f, (m * v) / 0.05)), false)\n  }\n  /** Lift and drag of water. Returns how much of the body is under water. */\n  #swim(body, size, volume, dt) {\n    const p = body.translation(), reach = len(size) / 2, w = this.at(p, reach)\n    if (!w) { if (body.wetted) { body.wetted = false; body.setLinearDamping(0); body.setAngularDamping(body.dry ?? 0) } return 0 }\n    const b = axes(body.rotation()), high = (Math.abs(b.x.y) * size.x + Math.abs(b.y.y) * size.y + Math.abs(b.z.y) * size.z) / 2, density = w.density ?? 1000\n    const cells = []\n    let wet = 0\n    for (const i of [-1, 1]) for (const j of [-1, 1]) for (const k of [-1, 1]) {\n      const c = add(p, out(b, V((i * size.x) / 4, (j * size.y) / 4, (k * size.z) / 4))), s = clamp((w.max.y - (c.y - high / 2)) / high, 0, 1)\n      if (s > 0) { cells.push([c, s / 8]); wet += s / 8 }\n    }\n    if (!wet) return 0\n    // A thing has to push water aside to move, so foam does not shoot out of a pool.\n    const own = body.mass(), lift = density * G * volume * wet, slow = own / (own + 0.5 * density * volume * wet), felt = own * G + (lift - own * G) * slow\n    for (const [c, s] of cells) body.addForceAtPoint(V(0, (felt * s) / wet), c, false)\n    if (!body.wetted) { body.wetted = true; body.dry = body.angularDamping() }\n    const r = sub(w.flow ?? V(), body.linvel()), v = len(r), m = own\n    if (v > 0.02) { const f = 0.5 * density * facing('box', size, b, mul(r, 1 / v)) * v * v * wet * slow; body.addForce(mul(r, Math.min(f, (0.3 * m * v) / dt) / v), false) }\n    // Making waves takes energy, so bobbing dies down.\n    body.setLinearDamping(Math.min(1.8, 14 * wet)); body.setAngularDamping(Math.max(body.dry, Math.min(2.5, 16 * wet)))\n    return wet\n  }\n  at(p, reach = 0) { return this.waters.find(w => p.x > w.min.x && p.x < w.max.x && p.z > w.min.z && p.z < w.max.z && p.y + reach > w.min.y && p.y - reach < w.max.y) }\n\n  /** What water does to a car: it floats until enough has leaked in. */\n  car(car, b, dt) {\n    const k = car.spec.crush, long = k.nose + k.tail, w = this.at(b.p, 1.2)\n    if (!w) return\n    const size = V(k.width, k.height * 0.62, long), low = -car.spec.comHeight + 0.18, mid = V(0, low + size.y / 2, (k.tail - k.nose) / 2), high = (Math.abs(b.x.y) * size.x + Math.abs(b.y.y) * size.y + Math.abs(b.z.y) * size.z) / 2\n    const metal = car.spec.mass / 5500, room = size.x * size.y * size.z * 0.62 * (1 - (car.flood ??= 0))\n    let force = V(), torque = V(), wet = 0\n    for (const i of [-1, 1]) for (const j of [-1, 1]) for (const q of [-1, 1]) {\n      const arm = out(b, add(mid, V((i * size.x) / 4, (j * size.y) / 4, (q * size.z) / 4))), s = clamp((w.max.y - (b.p.y + arm.y - high / 2)) / high, 0, 1), f = V(0, (1000 * G * (metal + room) * s) / 8)\n      force = add(force, f); torque = add(torque, cross(arm, f)); wet += s / 8\n    }\n    if (!wet) return\n    // About a minute or two until a car with closed windows goes under.\n    car.flood = Math.min(1, car.flood + (dt * wet) / 45)\n    if (wet > 0.45) car.state.alive = false\n    const r = sub(w.flow ?? V(), b.v), v = len(r), m = car.spec.mass\n    if (v > 0.02) force = add(force, mul(r, Math.min(500 * 0.8 * facing('box', size, b, mul(r, 1 / v)) * v * v * wet + 0.5 * m * v * wet, (0.3 * m * v) / dt) / v))\n    torque = add(torque, mul(b.w, -1.2 * m * wet))\n    const was = car.state.outside\n    car.state.outside = { force: add(was?.force ?? V(), force), torque: add(was?.torque ?? V(), torque) }\n    car.wet = wet\n  }\n\n  /** An explosion. kg: kilograms of TNT. A gas bottle is about 5, a hand grenade 0.2. */\n  blast(at, kg) {\n    const { cs } = this, reach = 45 * Math.cbrt(kg), seen = []\n    const meet = (p, own) => {\n      const gap = sub(p, at), d = Math.max(len(gap), 0.2)\n      if (d > reach) return null\n      const wave = blast(kg, d), open = cs.sees(at, p, own)\n      return { ...wave, pressure: wave.pressure * (open ? 1 : 0.3), impulse: wave.impulse * (open ? 1 : 0.3), dir: mul(gap, 1 / d), d }\n    }\n    for (const t of [...this.list.values()]) { const e = meet(t.body.translation(), t.body); if (e) seen.push([t, e]) }\n    const folk = cs.people.map(p => [p, meet(p.down ? p.down.parts.UpperTorso.body.translation() : p.walker.translation(), p.walker)]).filter(x => x[1]), cars = cs.cars.map(c => [c, meet(c.body.translation(), c.body)]).filter(x => x[1])\n    for (const [t, e] of seen) {\n      const b = axes(t.body.rotation()), area = facing(t.shape, t.size, b, e.dir), J = e.impulse * area, joules = (J * J) / (2 * t.mass)\n      if (joules > t.strong) this.shatter(t, { at: sub(t.body.translation(), mul(e.dir, Math.min(e.d, len(t.size) / 2))), joules: Math.min(joules, t.strong * 40), push: mul(e.dir, Math.min(60, J / t.mass)) })\n      else if (!t.fixed) { const c = t.body.translation(); t.body.applyImpulseAtPoint(mul(e.dir, Math.min(J, 60 * t.mass)), add(c, V(0, -0.1 * t.size.y, 0.05 * t.size.x)), true); t.was = t.body.linvel() }\n    }\n    for (const [p, e] of folk) {\n      const v = mul(add(e.dir, V(0, 0.25)), Math.min(40, (e.impulse * 0.6) / p.mass)), harm = blastHarm(e.pressure)\n      if (p.down) { for (const l of Object.values(p.down.parts)) { l.body.applyImpulse(mul(v, l.body.mass()), true); l.was = l.body.linvel() } }\n      else if (harm.down || len(v) > 1.5) cs.fall(p, { velocity: add(p.walker.linvel(), v), stunned: Math.max(0.6, harm.stunned) })\n      cs.injure(p, harm, { blast: kg })\n    }\n    for (const [c, e] of cars) { const k = c.spec.crush, J = e.impulse * facing('box', V(k.width, k.height, k.nose + k.tail), axes(c.body.rotation()), e.dir); c.quiet = 0; c.body.applyImpulseAtPoint(mul(e.dir, J), add(c.body.translation(), V(0, -0.15)), true) }\n    cs.on('blast', { at, kg })\n  }\n}\n", "thingview.js": "// Draws the things of kimpact with three.js: crates with boards, bricks, glass, barrels, and every\n// piece they break into. Textures are painted here, so nothing has to be loaded.\nimport { V, add } from './vec.js'\n\nconst KIND = {\n  Wood: 'wood', WoodPlanks: 'wood', Glass: 'glass', Ice: 'ice', Glacier: 'ice', Brick: 'brick', Metal: 'metal', DiamondPlate: 'metal', CorrodedMetal: 'rust', Aluminum: 'metal', Foil: 'metal', Cardboard: 'card', Rubber: 'rubber', Plastic: 'plastic', SmoothPlastic: 'plastic', Ceramic: 'ceramic', Fabric: 'cloth', Foam: 'cloth', Cork: 'card'\n}\nconst TINT = { wood: '#c39a66', glass: '#cfe3df', ice: '#dcecf2', brick: '#a4553c', metal: '#8d9296', rust: '#8a5a3c', card: '#b98f5f', rubber: '#1f2022', plastic: '#c8cbc9', ceramic: '#ebe8e0', cloth: '#a39c8c', stone: '#a8a59d' }\n\nfunction painter() {\n  let s = 11\n  const rnd = (a = 0, b = 1) => { s = (s * 16807) % 2147483647; return a + ((s - 1) / 2147483646) * (b - a) }\n  const sheet = (w, h, draw) => { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); return c }\n  const speck = (g, w, h, n, lo, hi, size, a = 0.35) => { for (let i = 0; i < n; i++) { const v = Math.floor(rnd(lo, hi)); g.fillStyle = `rgba(${v},${v},${v},${rnd(0.08, a)})`; g.fillRect(rnd(0, w), rnd(0, h), rnd(0.7, size), rnd(0.7, size)) } }\n  return {\n    // The grain runs along u.\n    wood: () => sheet(1024, 512, (g, w, h) => {\n      g.fillStyle = '#e6e0d6'; g.fillRect(0, 0, w, h)\n      const knots = Array.from({ length: 5 }, () => [rnd(0, w), rnd(0, h), rnd(9, 20)])\n      for (let y = 0; y < h; y += 1.6) {\n        const dark = rnd(); g.strokeStyle = dark > 0.86 ? `rgba(86,58,32,${rnd(0.3, 0.6)})` : `rgba(${dark > 0.5 ? '120,88,56' : '255,250,240'},${rnd(0.05, 0.3)})`; g.lineWidth = rnd(0.5, 2)\n        const p = rnd(0, 6.3); g.beginPath()\n        for (let x = 0; x <= w; x += 16) { let q = y + 3.5 * Math.sin((x / w) * 6.283 + p * 0.2) + 1.4 * Math.sin((x / w) * 12.566 + p); for (const [kx, ky, r] of knots) { const d = Math.hypot((x - kx) / 2.6, y - ky); if (d < r * 3) q += ((y > ky ? 1 : -1) * (r * 3 - d)) / 3.2 } x ? g.lineTo(x, q) : g.moveTo(x, q) }\n        g.stroke()\n      }\n      for (const [x, y, r] of knots) { const f = g.createRadialGradient(x, y, 1, x, y, r); f.addColorStop(0, 'rgba(64,38,20,.95)'); f.addColorStop(0.55, 'rgba(110,72,42,.75)'); f.addColorStop(1, 'rgba(120,84,52,0)'); g.fillStyle = f; g.beginPath(); g.ellipse(x, y, r * 1.35, r * 0.85, 0, 0, 7); g.fill() }\n    }),\n    brick: () => sheet(512, 512, (g, w, h) => { g.fillStyle = '#dcd6d2'; g.fillRect(0, 0, w, h); speck(g, w, h, 16000, 90, 255, 4, 0.3); speck(g, w, h, 260, 40, 90, 7, 0.6) }),\n    wall: () => sheet(1000, 1040, (g, w, h) => {\n      g.fillStyle = '#c9c3b8'; g.fillRect(0, 0, w, h)\n      for (let r = 0; r < 13; r++) for (let i = -1; i < 4; i++) { const x = i * 250 + (r % 2) * 125 + 5, y = r * 80 + 5, v = rnd(0.72, 1.02); g.fillStyle = `rgb(${176 * v},${94 * v},${70 * v})`; for (const o of [0, w]) g.fillRect(x + o, y, 240, 70) }\n      speck(g, w, h, 40000, 40, 235, 3.5, 0.28)\n    }),\n    stone: () => sheet(512, 512, (g, w, h) => { g.fillStyle = '#dedcd8'; g.fillRect(0, 0, w, h); speck(g, w, h, 26000, 90, 255, 3.2, 0.32); speck(g, w, h, 160, 50, 110, 5, 0.6) }),\n    metal: () => sheet(512, 512, (g, w, h) => { g.fillStyle = '#d6d6d6'; g.fillRect(0, 0, w, h); for (let i = 0; i < 900; i++) { const v = Math.floor(rnd(150, 255)); g.fillStyle = `rgba(${v},${v},${v},.16)`; g.fillRect(rnd(-60, w), rnd(0, h), rnd(20, 160), 1) } speck(g, w, h, 500, 90, 160, 3, 0.4) }),\n    rust: () => sheet(512, 512, (g, w, h) => { g.fillStyle = '#d8c8bc'; g.fillRect(0, 0, w, h); for (let i = 0; i < 130; i++) { const x = rnd(0, w), y = rnd(0, h), r = rnd(12, 70), f = g.createRadialGradient(x, y, 0, x, y, r); f.addColorStop(0, `rgba(${rnd(90, 170)},${rnd(50, 80)},30,.5)`); f.addColorStop(1, 'rgba(120,60,30,0)'); g.fillStyle = f; g.fillRect(x - r, y - r, r * 2, r * 2) } speck(g, w, h, 14000, 50, 220, 3, 0.3) }),\n    card: () => sheet(512, 512, (g, w, h) => { g.fillStyle = '#e4dfd6'; g.fillRect(0, 0, w, h); for (let y = 0; y < h; y += 7) { g.fillStyle = 'rgba(120,90,60,.10)'; g.fillRect(0, y, w, 3) } speck(g, w, h, 9000, 90, 250, 3, 0.22) })\n  }\n}\n\nconst put = (T, tris) => {\n  const g = new T.BufferGeometry()\n  for (const [name, n] of [['position', 3], ['normal', 3], ['uv', 2], ['color', 3]]) if (tris[name].length) g.setAttribute(name, new T.Float32BufferAttribute(tris[name], n))\n  return g\n}\nconst fresh = () => ({ position: [], normal: [], uv: [], color: [] })\nconst AX = ['x', 'y', 'z']\n/** Lays the texture on by the direction of the face, one metre to a tile, grain along `grain`. */\nconst lay = (t, pts, n, tone = 1, grain = 'x', off = 0) => {\n  const top = AX.reduce((a, b) => (Math.abs(n[b]) > Math.abs(n[a]) ? b : a)), rest = AX.filter(a => a !== top), u = rest.includes(grain) ? grain : rest[0], v = rest.find(a => a !== u)\n  for (const p of pts) { t.position.push(p.x, p.y, p.z); t.normal.push(n.x, n.y, n.z); t.uv.push(p[u] + off, p[v] * 2 + off * 0.37); t.color.push(tone, tone, tone) }\n}\n/** A board: a box with a small bevel, which is what catches the light. */\nconst board = (t, c, s, tone, off, bevel = 0.004) => {\n  const h = V(s.x / 2, s.y / 2, s.z / 2), b = Math.min(bevel, h.x * 0.6, h.y * 0.6, h.z * 0.6), long = AX.reduce((a, q) => (s[q] > s[a] ? q : a))\n  const quad = (pts, n) => { const l = Math.hypot(n.x, n.y, n.z), m = V(n.x / l, n.y / l, n.z / l), e = (a, q) => V(a.x - q.x, a.y - q.y, a.z - q.z), p = pts.map(q => add(c, q)), u = e(p[1], p[0]), w = e(p[2], p[0]), k = (u.y * w.z - u.z * w.y) * m.x + (u.z * w.x - u.x * w.z) * m.y + (u.x * w.y - u.y * w.x) * m.z, o = k > 0 ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2]; lay(t, o.map(i => p[i]), m, tone, long, off) }\n  AX.forEach((a, i) => {\n    const u = AX[(i + 1) % 3], v = AX[(i + 2) % 3], at = (x, y, z) => { const p = V(); p[a] = x; p[u] = y; p[v] = z; return p }\n    for (const q of [-1, 1]) {\n      const n = V(); n[a] = q\n      quad([at(q * h[a], -h[u] + b, -h[v] + b), at(q * h[a], h[u] - b, -h[v] + b), at(q * h[a], h[u] - b, h[v] - b), at(q * h[a], -h[u] + b, h[v] - b)], n)\n      for (const r of [-1, 1]) { const m = V(); m[a] = q; m[u] = r; quad([at(q * h[a], r * (h[u] - b), -h[v] + b), at(q * h[a], r * (h[u] - b), h[v] - b), at(q * (h[a] - b), r * h[u], h[v] - b), at(q * (h[a] - b), r * h[u], -h[v] + b)], m) }\n    }\n  })\n}\nconst crate = (T, s) => {\n  const t = fresh(), w = Math.min(s.x, s.y, s.z), rail = w * 0.13, thick = Math.max(0.012, w * 0.035)\n  let k = 0\n  const tone = () => { k++; return 0.8 + 0.22 * (((k * 73) % 17) / 17) }, piece = (c, z) => board(t, c, z, tone(), (k * 0.61) % 7)\n  AX.forEach((a, i) => {\n    const u = AX[(i + 1) % 3], v = AX[(i + 2) % 3], run = a === 'y' ? 'x' : u === 'y' ? v : u, across = run === u ? v : u, n = Math.max(3, Math.round((s[across] - 2 * rail) / 0.11))\n    for (const q of [-1, 1]) {\n      const size = V(), at = V(), wide = (s[across] - rail) / n\n      size[a] = thick; size[run] = s[run] - rail; size[across] = wide - 0.004; at[a] = q * (s[a] / 2 - thick * 1.5)\n      for (let j = 0; j < n; j++) { at[across] = (j - (n - 1) / 2) * wide; piece(V(at.x, at.y, at.z), V(size.x, size.y, size.z)) }\n      // The frame around the boards.\n      for (const [x, y, full] of [[run, across, true], [across, run, false]]) for (const e of [-1, 1]) { const z = V(), p = V(); z[a] = thick; z[x] = s[x] - (full ? 0 : 2 * rail); z[y] = rail; p[a] = q * (s[a] / 2 - thick / 2); p[y] = e * (s[y] / 2 - rail / 2); piece(p, z) }\n    }\n  })\n  return put(T, t)\n}\nconst tidyUv = (g, s, shape) => { const uv = g.attributes.uv, round = Math.PI * s.x; if (uv) for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getY(i) * s.y, uv.getX(i) * round); g.setAttribute('color', g.attributes.position.clone()); g.attributes.color.array.fill(1); return g }\nconst barrel = (T, s, wood) => {\n  const r = s.x / 2, h = s.y / 2, p = []\n  if (wood) for (let i = 0; i <= 60; i++) { const y = -1 + i / 30; p.push([r * (0.84 + 0.16 * (1 - y * y)), y * h]) }\n  else for (const [x, y] of [[0.955, -1], [1, -1], [1, -0.97], [0.955, -0.96], [0.955, -0.38], [1, -0.355], [1, -0.32], [0.955, -0.295], [0.955, 0.295], [1, 0.32], [1, 0.355], [0.955, 0.38], [0.955, 0.96], [1, 0.97], [1, 1], [0.955, 1]]) p.push([r * x, h * y])\n  const lid = 0.94, points = [[0.0001, -h * lid], [p[0][0] * 0.95, -h * lid], [p[0][0] * 0.95, -h], ...p, [p[p.length - 1][0] * 0.95, h], [p[p.length - 1][0] * 0.95, h * lid], [0.0001, h * lid]].map(q => new T.Vector2(...q))\n  const g = new T.LatheGeometry(points, 40).toNonIndexed(); if (!wood) g.computeVertexNormals()\n  tidyUv(g, s)\n  // Iron hoops, and gaps between the staves.\n  if (wood) { const a = g.attributes.position, c = g.attributes.color; for (let i = 0; i < a.count; i++) { const y = Math.abs(a.getY(i) / h), hoop = (y > 0.52 && y < 0.62) || (y > 0.84 && y < 0.94), v = hoop ? 0.2 : 1; if (Math.hypot(a.getX(i), a.getZ(i)) > r * 0.8) c.setXYZ(i, v, hoop ? v * 1.25 : v, hoop ? v * 1.8 : v) } }\n  return g\n}\n\nexport class ThingViews {\n  /** scene: where to draw. physics: a Kimpact. Call update() once a frame. */\n  constructor(look, scene, physics) { Object.assign(this, { look, T: look.T, scene, physics, shown: new Map(), shapes: new Map(), paints: new Map() }) }\n  material(name, color, big) {\n    const T = this.T, kind = KIND[name] ?? 'stone', key = kind + (color ?? '') + (kind === 'brick' && big ? 'wall' : '')\n    if (!this.paints.has(key)) {\n      this.painter ??= painter(); this.sheets ??= new Map()\n      const paint = { wood: 'wood', brick: big ? 'wall' : 'brick', stone: 'stone', metal: 'metal', rust: 'rust', card: 'card' }[kind], tint = color ?? (paint === 'wall' ? '#ffffff' : TINT[kind])\n      if (paint && !this.sheets.has(paint)) { const m = new T.CanvasTexture(this.painter[paint]()); m.wrapS = m.wrapT = T.RepeatWrapping; m.anisotropy = 8; m.colorSpace = T.SRGBColorSpace; if (paint === 'wall') m.repeat.set(1, 0.5 / 1.04); this.sheets.set(paint, m) }\n      const map = paint ? this.sheets.get(paint) : null, S = o => new T.MeshStandardMaterial({ map, color: tint, vertexColors: true, ...o }), P = o => new T.MeshPhysicalMaterial({ color: tint, vertexColors: true, ...o })\n      this.paints.set(key, kind === 'glass' ? P({ roughness: 0.03, transparent: true, opacity: 0.26, side: T.DoubleSide, specularIntensity: 1, envMapIntensity: 1.6, depthWrite: false }) : kind === 'ice' ? P({ roughness: 0.16, transparent: true, opacity: 0.72, envMapIntensity: 1.3 })\n        : kind === 'metal' ? S({ metalness: 0.85, roughness: 0.38 }) : kind === 'rust' ? S({ metalness: 0.35, roughness: 0.7, bumpMap: map, bumpScale: 0.6 }) : kind === 'plastic' ? P({ roughness: 0.35, clearcoat: 0.3 }) : kind === 'ceramic' ? P({ roughness: 0.12, clearcoat: 1 }) : kind === 'rubber' ? S({ roughness: 0.85 }) : S({ roughness: kind === 'wood' ? 0.78 : 0.94, bumpMap: map, bumpScale: kind === 'wood' ? 0.7 : 1.2 }))\n    }\n    return this.paints.get(key)\n  }\n  geometry(t) {\n    const T = this.T, s = t.size\n    if (t.piece) {\n      const g = fresh(), long = t.piece.long ?? 'x', c = t.piece.centre\n      for (const f of t.piece.faces) {\n        const u = [f[1].x - f[0].x, f[1].y - f[0].y, f[1].z - f[0].z]; let n = V()\n        for (let i = 1; i + 1 < f.length; i++) { const a = V(f[i].x - f[0].x, f[i].y - f[0].y, f[i].z - f[0].z), b = V(f[i + 1].x - f[0].x, f[i + 1].y - f[0].y, f[i + 1].z - f[0].z); n = add(n, V(a.y * b.z - a.z * b.y, a.z * b.x - a.x * b.z, a.x * b.y - a.y * b.x)) }\n        const l = Math.hypot(n.x, n.y, n.z), out = n.x * f[0].x + n.y * f[0].y + n.z * f[0].z > 0 ? 1 : -1\n        if (!(l > 1e-9) || !u) continue\n        n = V((out * n.x) / l, (out * n.y) / l, (out * n.z) / l)\n        const at = t.size0 ? AX.some(a => Math.abs(Math.abs(f[0][a] + c[a]) - t.size0[a] / 2) < 1e-4 && Math.abs(n[a]) > 0.99) : true\n        for (let i = 1; i + 1 < f.length; i++) { const tri = out > 0 ? [f[0], f[i], f[i + 1]] : [f[0], f[i + 1], f[i]], from = g.position.length; lay(g, tri.map(p => add(p, c)), n, at ? 1 : 0.86, long); for (let k = from; k < g.position.length; k += 3) { g.position[k] -= c.x; g.position[k + 1] -= c.y; g.position[k + 2] -= c.z } }\n      }\n      return put(T, g)\n    }\n    const kind = KIND[t.material] ?? 'stone', key = [t.shape, s.x, s.y, s.z, kind, t.fill < 0.6].join()\n    if (!this.shapes.has(key)) {\n      let g\n      if (t.shape === 'ball') g = tidyUv(new T.SphereGeometry(s.x / 2, 32, 20), V(s.x, Math.PI * s.x / 2, s.x))\n      else if (t.shape === 'cylinder') g = t.fill < 0.6 && ['wood', 'metal', 'rust', 'plastic'].includes(kind) ? barrel(T, s, kind === 'wood') : tidyUv(new T.CylinderGeometry(s.x / 2, s.x / 2, s.y, 32), s)\n      else if (kind === 'wood' && t.fill < 0.6) g = crate(T, s)\n      else { const b = fresh(); board(b, V(), s, 1, (this.shapes.size * 0.37) % 5, kind === 'glass' ? 0.0005 : Math.min(0.006, Math.min(s.x, s.y, s.z) * 0.08)); g = put(T, b) }\n      this.shapes.set(key, g)\n    }\n    return this.shapes.get(key)\n  }\n  update() {\n    const { shown, scene, physics } = this\n    for (const t of physics.things.list.values()) {\n      let o = shown.get(t)\n      if (!o) {\n        if (t.hidden) continue\n        const whole = t.size0 ?? t.size\n        o = new this.T.Mesh(this.geometry(t), this.material(t.material, t.color, Math.max(whole.x, whole.y, whole.z) > 0.6)); o.castShadow = KIND[t.material] !== 'glass'; o.receiveShadow = true\n        scene.add(o); shown.set(t, o)\n      } else if (t.fixed || t.body.isSleeping()) continue\n      const p = t.body.translation(), q = t.body.rotation()\n      o.position.set(p.x, p.y, p.z); o.quaternion.set(q.x, q.y, q.z, q.w)\n    }\n    for (const [t, o] of shown) if (!physics.things.list.has(t.collider.handle) || physics.things.list.get(t.collider.handle) !== t) { scene.remove(o); if (t.piece) o.geometry.dispose(); shown.delete(t) }\n  }\n}\n", "three.js": "// Draws kimpact cars with three.js: materials, daylight, wheels, lamps and dents.\n// three is handed in, so your game keeps its own copy: const look = new Look(THREE)\nimport { carModel } from './carmodel.js'\nimport { bend } from './crush.js'\nimport { ThingViews } from './thingview.js'\nimport { personModel, BONES, stride, place, loose, blend } from './person.js'\n\nexport class Look {\n  constructor(THREE, { detail = 1 } = {}) {\n    this.T = THREE; this.detail = detail; this.models = new Map(); this.paints = new Map()\n    const S = o => new THREE.MeshStandardMaterial(o), P = o => new THREE.MeshPhysicalMaterial(o), B = color => new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide })\n    this.material = {\n      glass: P({ color: '#0b1013', roughness: 0.04, transparent: true, opacity: 0.7, side: THREE.DoubleSide }), broken: P({ color: '#c9d6d8', roughness: 0.55, transparent: true, opacity: 0.55, side: THREE.DoubleSide }),\n      black: S({ color: '#08080a', roughness: 0.32 }), trim: S({ color: '#141517', roughness: 0.8 }), gap: B('#040404'), under: B('#060607'), mesh: S({ color: '#050506', roughness: 0.7 }),\n      bowl: S({ color: '#1d2023', metalness: 0.7, roughness: 0.3 }), cover: P({ color: '#ffffff', roughness: 0.02, transparent: true, opacity: 0.14 }), light: S({ color: '#ffffff', emissive: '#eaf3ff', emissiveIntensity: 1.7 }),\n      beam: S({ color: '#dfe8ee', metalness: 0.7, roughness: 0.12, emissive: '#aab4c0', emissiveIntensity: 0.4 }), red: P({ color: '#4c0407', roughness: 0.14, clearcoat: 1 }), glow: S({ color: '#ff2a22', emissive: '#ff1610', emissiveIntensity: 0.9 }),\n      chrome: S({ color: '#d5d8dd', metalness: 1, roughness: 0.1 }), plate: S({ color: '#ececea', roughness: 0.5 }), eu: S({ color: '#123a9c', roughness: 0.5 }), cloth: S({ color: '#222326', roughness: 0.96 }),\n      rubber: S({ color: '#111112', roughness: 0.9 }), groove: B('#030303'), alloy: S({ color: '#aeb2b7', metalness: 0.92, roughness: 0.27 }), disc: S({ color: '#74777a', metalness: 0.9, roughness: 0.42 })\n    }\n  }\n  paint(color, flake = 0.45) {\n    const key = color + flake\n    if (!this.paints.has(key)) this.paints.set(key, new this.T.MeshPhysicalMaterial({ color, metalness: flake, roughness: 0.38, clearcoat: 1, clearcoatRoughness: 0.03, side: this.T.DoubleSide }))\n    return this.paints.get(key)\n  }\n  geometry(m) {\n    const g = new this.T.BufferGeometry()\n    g.setAttribute('position', new this.T.Float32BufferAttribute(m.position, 3)); g.setAttribute('normal', new this.T.Float32BufferAttribute(m.normal, 3)); g.setIndex(m.index)\n    return g\n  }\n  /** Geometry is made once for each data sheet and shared by every car that uses it, until one is dented. */\n  model(spec, detail = this.detail) {\n    const card = spec.card, key = card.name + '/' + detail\n    if (!this.models.has(key)) { const m = carModel(spec, { detail }), pack = l => l.map(q => ({ name: q.name, material: q.material, geometry: this.geometry(q) })); this.models.set(key, { body: pack(m.meshes), wheel: pack(m.wheel) }) }\n    return this.models.get(key)\n  }\n  car(spec, { color = '#8e1b1d', flake, detail } = {}) { return new CarView(this, spec, this.paint(color, flake), detail) }\n  /** Draws every thing that physics.addThing() made, and its pieces. Call update() on it once a frame. */\n  things(scene, physics) { return new ThingViews(this, scene, physics) }\n  /** A clear or grey sky to light the scene with. Returns { texture, sun } where sun is a direction. */\n  sky(renderer, { elevation = 32, heading = 140, cloud = 0.25 } = {}) {\n    const T = this.T, w = 512, h = 256, data = new Float32Array(w * h * 4), e = (elevation * Math.PI) / 180, a = (heading * Math.PI) / 180, sun = new T.Vector3(Math.cos(e) * Math.sin(a), Math.sin(e), Math.cos(e) * Math.cos(a))\n    const noise = (x, y) => { let s = 0, k = 0.5; for (let o = 0; o < 5; o++) { const q = 2 ** o * 3; s += k * (0.5 + 0.5 * Math.sin(x * q + Math.sin(y * q * 1.7 + o * 1.9) * 1.6) * Math.cos(y * q * 1.3 + Math.sin(x * q * 0.8 + o) * 1.4)); k /= 2 } return s }\n    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {\n      const v = (0.5 - (j + 0.5) / h) * Math.PI, u = ((i + 0.5) / w - 0.5) * 2 * Math.PI, d = [Math.cos(v) * Math.cos(u), Math.sin(v), Math.cos(v) * Math.sin(u)], near = d[0] * sun.x + d[1] * sun.y + d[2] * sun.z, up = Math.max(0, d[1]), o = (j * w + i) * 4\n      const haze = Math.exp(-up * 5), glow = Math.max(0, near) ** 12 * 0.5 + Math.max(0, near) ** 300 * 6\n      let c = [0.24 + 0.56 * haze + glow, 0.4 + 0.44 * haze + glow * 0.9, 0.68 + 0.22 * haze + glow * 0.72]\n      if (d[1] > 0) { const t = 1 / (up + 0.16), m = Math.min(1, Math.max(0, (noise(d[0] * t * 0.55, d[2] * t * 0.55) - (0.72 - cloud * 0.62)) * 4)) * Math.min(1, up * 7), l = 0.86 + 0.4 * Math.max(0, near); c = c.map((x, k) => x + (l * [1, 1, 1.02][k] - x) * m * 0.88) }\n      else { const g = Math.min(1, -d[1] * 9); c = c.map((x, k) => x + ([0.2, 0.2, 0.195][k] - x) * g) }\n      data[o] = c[0]; data[o + 1] = c[1]; data[o + 2] = c[2]; data[o + 3] = 1\n    }\n    const flat = new T.DataTexture(data, w, h, T.RGBAFormat, T.FloatType)\n    flat.mapping = T.EquirectangularReflectionMapping; flat.magFilter = flat.minFilter = T.LinearFilter; flat.flipY = false; flat.wrapS = T.RepeatWrapping; flat.colorSpace = T.LinearSRGBColorSpace; flat.needsUpdate = true\n    const flip = new Float32Array(data.length)\n    for (let j = 0; j < h; j++) flip.set(data.subarray(j * w * 4, (j + 1) * w * 4), (h - 1 - j) * w * 4)\n    flat.image.data = flip\n    const maker = new T.PMREMGenerator(renderer), texture = maker.fromEquirectangular(flat).texture\n    maker.dispose()\n    return { texture, background: flat, sun }\n  }\n}\n\n/** One car on screen. Call update(car.state, position, rotation) once a frame. */\nexport class CarView {\n  constructor(look, spec, paint, detail) {\n    const T = look.T, m = look.model(spec, detail)\n    this.look = look; this.spec = spec; this.group = new T.Group(); this.body = []; this.wheels = []; this.seen = 0\n    const add = (list, to, own) => { for (const q of list) { const x = new T.Mesh(q.geometry, q.material === 'paint' ? paint : look.material[q.material]); x.name = q.name; x.castShadow = !['glass', 'cover', 'gap', 'groove'].includes(q.material); x.receiveShadow = true; to.add(x); if (own) this.body.push({ mesh: x, material: q.material, rest: q.geometry }) } }\n    add(m.body, this.group, true)\n    this.lamps = { rear: this.own('glow'), front: this.own('beam') }\n    for (const axle of ['front', 'rear']) for (const side of [-1, 1]) {\n      const turn = new T.Group(), roll = new T.Group()\n      turn.position.set((side * spec.axles[axle].track) / 2, spec.tire.radius - spec.comHeight, spec.axles[axle].z); if (side < 0) turn.rotation.y = Math.PI\n      add(m.wheel, roll)\n      turn.add(roll); this.group.add(turn); this.wheels.push({ turn, roll, side })\n    }\n  }\n  own(material) { const part = this.body.find(b => b.material === material); if (!part) return null; part.mesh.material = part.mesh.material.clone(); return part.mesh.material }\n  update(state, position, rotation, input = {}) {\n    const g = this.group, s = this.spec\n    if (position) g.position.set(position.x, position.y, position.z)\n    if (rotation) g.quaternion.set(rotation.x, rotation.y, rotation.z, rotation.w)\n    state.wheels.forEach((w, i) => { const v = this.wheels[i]; v.turn.position.y = w.mount.y - w.reach; v.turn.rotation.y = (v.side < 0 ? Math.PI : 0) - w.angle; v.roll.rotation.x = (v.side < 0 ? 1 : -1) * w.turn })\n    if (this.lamps.rear) this.lamps.rear.emissiveIntensity = input.brake > 0.05 ? 4.5 : 0.9\n    if (this.lamps.front) this.lamps.front.emissiveIntensity = input.lights ? 3 : 0.4\n    this.dent(state.crush)\n  }\n  /** Tell it how far the camera is, and it leaves out what cannot be seen from there. */\n  from(distance) {\n    const far = distance > 38\n    if (far === this.far) return\n    this.far = far\n    this.group.traverse(o => { if (o.isMesh) o.visible = !far || !['inside', 'steering', 'under', 'brake', 'grille'].includes(o.name) })\n  }\n  /** Bends the bodywork. Does nothing while the crush zones have not changed. */\n  dent(crush) {\n    let mark = 0\n    for (const z of crush.zones) for (const c of z.columns) mark += c.bent\n    if (Math.abs(mark - this.seen) < 0.004) return\n    this.seen = mark\n    const q = { x: 0, y: 0, z: 0 }\n    for (const part of this.body) {\n      if (part.mesh.geometry === part.rest) part.mesh.geometry = part.rest.clone()\n      const from = part.rest.attributes.position.array, to = part.mesh.geometry.attributes.position, a = to.array\n      for (let i = 0; i < a.length; i += 3) { q.x = from[i]; q.y = from[i + 1]; q.z = from[i + 2]; const d = bend(crush, q); a[i] = q.x + d.x; a[i + 1] = q.y + d.y; a[i + 2] = q.z + d.z }\n      to.needsUpdate = true; part.mesh.geometry.computeVertexNormals(); part.mesh.geometry.computeBoundingSphere()\n    }\n  }\n}\n\n/** One person on screen. Call update(person) once a frame with a person from rapier.js. */\nexport class PersonView {\n  constructor(look, options = {}) {\n    const T = look.T, h = options.height ?? 1.76, model = detail => { const o = { ...options, detail }, key = JSON.stringify(o); look.people ??= new Map(); if (!look.people.has(key)) look.people.set(key, personModel(o)); return look.people.get(key) }\n    this.T = T; this.height = h; this.group = new T.Group(); this.bones = BONES.map(() => new T.Bone()); this.time = Math.random() * 9; this.last = null; this.lean = { x: 0, z: 0 }\n    this.group.add(...this.bones)\n    const back = BONES.map(([, , x, y]) => new T.Matrix4().makeTranslation(-x * h, -y * h, 0)), skeleton = new T.Skeleton(this.bones, back)\n    const kinds = { cloth: { roughness: 0.93, sheen: 0.35, sheenRoughness: 0.6 }, skin: { roughness: 0.52, sheen: 0.25, sheenRoughness: 0.4, sheenColor: '#ff9a7a' }, hair: { roughness: 0.5, sheen: 0.4 }, shoe: { roughness: 0.62 }, eye: { roughness: 0.08, clearcoat: 1 } }\n    this.sets = [options.detail ?? 0.7, 0.36].map((d, i) => model(d).meshes.map(m => {\n      const g = (m.geometry ??= (() => { const g = look.geometry(m); g.setAttribute('color', new T.Float32BufferAttribute(m.shade, 3)); g.setAttribute('skinIndex', new T.Uint16BufferAttribute(m.bones, 4)); g.setAttribute('skinWeight', new T.Float32BufferAttribute(m.weights, 4)); return g })())\n      const mat = (m.look ??= new T.MeshPhysicalMaterial({ color: m.color, vertexColors: true, ...kinds[m.material] })), s = new T.SkinnedMesh(g, mat)\n      s.bind(skeleton, new T.Matrix4()); s.frustumCulled = false; s.castShadow = s.receiveShadow = true; s.visible = !i; this.group.add(s)\n      return s\n    }))\n  }\n  /** Tell it how far the camera is, and it switches to a lighter model. */\n  from(distance) { const far = distance > 14 ? 1 : 0; if (far !== this.far) { this.far = far; this.sets.forEach((l, i) => l.forEach(m => (m.visible = i === far))) } }\n  set(bones) { BONES.forEach(([n], i) => { const b = bones[n]; this.bones[i].position.set(b.p.x, b.p.y, b.p.z); this.bones[i].quaternion.set(b.q.x, b.q.y, b.q.z, b.q.w) }) }\n  update(person, dt = 1 / 60) {\n    this.time += dt\n    const h = this.height\n    if (person.down) { this.set((this.last = loose(person.down, h))); this.floor = true; return }\n    const at = person.walker.translation(), v = person.gait.velocity, l = person.gait.lean, c = Math.cos(person.angle), s = Math.sin(person.angle)\n    let bones = place(stride({ speed: Math.hypot(v.x, v.z), phase: person.phase, lean: { x: l.x * s + l.z * c, z: -(l.x * c - l.z * s) }, limp: person.legs, time: this.time, height: h }), { x: at.x, y: at.y - h / 2, z: at.z }, person.angle, h)\n    if (person.rising > 0 && this.floor) bones = blend(this.last, bones, 1 - (person.rising / 1.4) ** 1.6)\n    else this.floor = false\n    this.set(bones)\n  }\n}\n", "tire.js": "// Tyre forces: Pacejka's magic formula with combined slip, load sensitivity and a relaxation\n// length. The slip is a state in metres, so a parked car holds on a slope instead of creeping.\nimport { clamp } from './vec.js'\n\nconst surf = (grip, slide, rolling, soft, rough, wet) => ({ grip, slide, rolling, soft, rough, wet })\nconst asphalt = surf(1, 0.82, 0.013, 1, 0, 0.72), slab = surf(0.97, 0.82, 0.013, 1, 0.001, 0.75), cobble = surf(0.8, 0.85, 0.017, 1.1, 0.008, 0.6)\nconst gravel = surf(0.7, 0.92, 0.03, 2, 0.01, 0.9), earth = surf(0.75, 0.93, 0.05, 1.8, 0.012, 0.65), grass = surf(0.55, 0.9, 0.07, 2, 0.012, 0.55)\nconst sand = surf(0.5, 0.97, 0.2, 3, 0.012, 1.1), snow = surf(0.24, 0.8, 0.025, 1.8, 0.004, 0.8), ice = surf(0.12, 0.7, 0.014, 1, 0, 0.6), smooth = surf(0.75, 0.8, 0.013, 1, 0, 0.5)\nexport const Surfaces = {\n  Asphalt: asphalt, Concrete: slab, Pavement: slab, Limestone: slab, Slate: slab, Granite: slab, Sandstone: slab, Basalt: slab, Rock: cobble, Cobblestone: cobble, Brick: cobble,\n  Pebble: gravel, Ground: earth, Mud: surf(0.4, 0.95, 0.15, 2.5, 0.015, 0.8), Grass: grass, LeafyGrass: grass, Sand: sand, Salt: sand, Snow: snow, Ice: ice, Glacier: ice,\n  Metal: smooth, DiamondPlate: smooth, CorrodedMetal: smooth, Wood: smooth, WoodPlanks: smooth, Glass: surf(0.6, 0.8, 0.013, 1, 0, 0.3)\n}\n/** Grip by material name. Unknown names behave like dry asphalt. */\nexport const surface = name => (Object.hasOwn(Surfaces, name ?? '') ? Surfaces[name] : asphalt)\n\nconst curves = new Map()\nfunction curveOf(slide) {\n  let k = curves.get(slide)\n  if (!k) {\n    const c = 2 - (2 / Math.PI) * Math.asin(clamp(slide, 0.05, 0.999)), b = 2.3 / c, y = Math.tan(Math.PI / (2 * c))\n    curves.set(slide, (k = { b, c, e: (b - y) / (b - Math.atan(b)) }))\n  }\n  return k\n}\nexport function shape(slide, s) {\n  const k = curveOf(slide), x = k.b * s\n  return Math.sin(k.c * Math.atan(x - k.e * (x - Math.atan(x))))\n}\nexport const newTire = () => ({ ux: 0, uy: 0, slip: 0, fx: 0, fy: 0, peakX: 0 })\n\nexport function wetness(s, water, speed, pressure) {\n  if (water <= 0) return 1\n  const wet = 1 + (s.wet - 1) * Math.min(water / 0.5, 1), float = (6.36 * Math.sqrt(pressure)) / 3.6, depth = clamp((water - 2) / 3, 0, 1)\n  return wet * (1 - depth * 0.85 * clamp((speed - float * 0.75) / (float * 0.4), 0, 1))\n}\n\nconst RELAX_X = 0.15, RELAX_Y = 0.35\nexport function stepTire(t, k, s, mu, vx, vy, tread, fz, camber, dt) {\n  if (fz <= 0) { t.ux = t.uy = t.slip = t.fx = t.fy = 0; return }\n  const roll = Math.abs(vx), load = fz / k.load, px = k.slipX * s.soft, py = k.slipY * s.soft * (0.8 + 0.2 * Math.min(load, 2.5)), vsx = vx - tread\n  t.ux = (t.ux - vsx * dt) / (1 + (roll * dt) / RELAX_X)\n  t.uy = (t.uy - vy * dt) / (1 + (roll * dt) / RELAX_Y)\n  let x = t.ux / RELAX_X / px, y = t.uy / RELAX_Y / py, slip = Math.sqrt(x * x + y * y)\n  if (slip > 5) { const q = 5 / slip; t.ux *= q; t.uy *= q; x *= q; y *= q; slip = 5 }\n  const slow = Math.max(0, 1 - roll / 3)\n  if (slow > 0) { x -= (0.012 * slow * vsx) / px; y -= (0.012 * slow * vy) / py; slip = Math.sqrt(x * x + y * y) }\n  const most = mu * clamp(1 - k.sense * (load - 1), 0.55, 1.12) * fz\n  t.slip = slip; t.peakX = px\n  if (slip < 1e-6) t.fx = t.fy = 0\n  else { const f = (most * shape(s.slide, slip)) / slip; t.fx = f * x; t.fy = f * y * k.side }\n  t.fy += camber * fz * Math.min(mu, 1)\n}\n", "vec.js": "// Vectors are plain { x, y, z } objects, the same shape three.js and Rapier use.\nexport const V = (x = 0, y = 0, z = 0) => ({ x, y, z })\nexport const add = (a, b) => V(a.x + b.x, a.y + b.y, a.z + b.z)\nexport const sub = (a, b) => V(a.x - b.x, a.y - b.y, a.z - b.z)\nexport const mul = (a, k) => V(a.x * k, a.y * k, a.z * k)\nexport const dot = (a, b) => a.x * b.x + a.y * b.y + a.z * b.z\nexport const cross = (a, b) => V(a.y * b.z - a.z * b.y, a.z * b.x - a.x * b.z, a.x * b.y - a.y * b.x)\nexport const len = a => Math.sqrt(a.x * a.x + a.y * a.y + a.z * a.z)\nexport const unit = a => mul(a, 1 / len(a))\nexport const clamp = (v, lo, hi) => Math.min(Math.max(v, lo), hi)\n/** l in the axes of a body, as a vector in the world. */\nexport const turn = (b, l) => V(b.x.x * l.x + b.y.x * l.y + b.z.x * l.z, b.x.y * l.x + b.y.y * l.y + b.z.y * l.z, b.x.z * l.x + b.y.z * l.y + b.z.z * l.z)\n" };

// src/cli.mjs
var HELP = `kimpact: physics of everything in a game: cars, people and things

  kimpact cars                          list the cars and what they do on the test track
  kimpact measure <car>                 0-100, top speed, braking, cornering
  kimpact crash <car> [--kmh 56] [--overlap 0.4] [--post 0.3] [--unbelted]
  kimpact fit <car>                     tune the car to the numbers under "real" in its data sheet
  kimpact model <car|person> [--out file.glb] [--detail 1] [--color #8e1b1d]
  kimpact things                            what common things weigh and when they break
  kimpact install [folder] --for web

<car> is a built-in name, a name from .kimpact/cars.json, or a path to a data sheet in JSON.`;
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
var fail = (text) => {
  console.error(text);
  process.exit(1);
};
var own = () => {
  const p = ".kimpact/cars.json";
  if (!existsSync(p)) return {};
  try {
    return JSON.parse(readFileSync(p, "utf8"));
  } catch (e) {
    return fail(`${p} is no valid JSON: ${e.message}`);
  }
};
var all = () => {
  const o = own();
  for (const [name, c] of Object.entries(o)) {
    if (!/^[A-Za-z][A-Za-z0-9_]{0,40}$/.test(name)) fail(`"${name}" cannot be the name of a car. Use letters, digits and _.`);
    c.name ??= name;
  }
  return { ...cars, ...o };
};
var pick = (name) => {
  if (!name) fail("Which car? Try: kimpact cars");
  let card = all()[name];
  if (!card && name.endsWith(".json")) {
    if (!existsSync(name)) fail(`There is no file ${name}.`);
    card = JSON.parse(readFileSync(name, "utf8"));
  }
  if (!card) fail(`There is no car "${name}". Known: ${Object.keys(all()).join(", ")}.`);
  const problem = checkCard(card);
  if (problem) fail(`${name}: ${problem}`);
  return card;
};
var number = (k, d, lo, hi) => {
  if (flags[k] === void 0) return d;
  const n = Number(flags[k]);
  if (!(n >= lo && n <= hi)) fail(`--${k} has to lie between ${lo} and ${hi}.`);
  return n;
};
var n1 = (x, d = 1) => x === void 0 ? "-" : x.toFixed(d);
var put = (path, data) => {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, data);
};
var sheet2 = (name, c) => {
  const m = measure(c);
  return `${name.padEnd(12)} 0-50 ${n1(m.to50)} s  0-100 ${n1(m.to100)} s  top ${n1(m.top, 0)} km/h  100-0 ${n1(m.stop100)} m  corner ${n1(m.corner, 2)} g`;
};
var commands = {
  cars() {
    for (const [name, c] of Object.entries(all())) {
      const problem = checkCard(c);
      console.log(problem ? `${name.padEnd(12)} ${problem}` : sheet2(name, c));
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
    const name = words[1], c = pick(name);
    if (!c.real) fail('The data sheet needs measured numbers, for example "real": { "to100": 8.4, "top": 224, "stop100": 34.7 }.');
    const k = fit(c);
    if (name.endsWith(".json")) put(name, JSON.stringify(k, null, 2) + "\n");
    else {
      put(".kimpact/cars.json", JSON.stringify({ ...own(), [name]: k }, null, 2) + "\n");
      if (!existsSync(".kimpact/.gitignore")) put(".kimpact/.gitignore", "*\n");
    }
    console.log(sheet2(name, k));
    console.log(`grip ${k.grip}, engine x${k.scale}, drag ${k.cd}, saved in ${name.endsWith(".json") ? name : ".kimpact/cars.json"}`);
  },
  model() {
    const name = words[1], detail = number("detail", 1, 0.3, 1.5), color = flags.color ?? "#8e1b1d";
    if (!/^#[0-9a-fA-F]{6}$/.test(color)) fail("--color looks like #8e1b1d.");
    const data = name === "person" ? personGlb({ detail, ...flags.color ? { top: color } : {}, long: !!flags.long }) : carGlb(pick(name), { detail, color }), out = flags.out ?? `${name.replace(/\.json$/, "").split("/").pop()}.glb`;
    put(out, data);
    console.log(`${out}, ${Math.round(data.length / 1024)} kB`);
  },
  things() {
    console.log(`${"".padEnd(26)}${"kg".padStart(8)}${"breaks at".padStart(12)}   fall on concrete`);
    for (const [label, name, shape2, size, fill] of [["brick", "Brick", "box", [0.25, 0.065, 0.12]], ["pane of glass, 1 m2", "Glass", "box", [1, 1, 4e-3]], ["bottle", "Glass", "cylinder", [0.075, 0.28, 0.075], 0.3], ["plate", "Ceramic", "box", [0.25, 6e-3, 0.25]], ["wooden crate, 60 cm", "Wood", "box", [0.6, 0.6, 0.6], 0.11], ["board, 1 m", "Wood", "box", [1, 0.02, 0.1]], ["paving slab", "Concrete", "box", [0.4, 0.06, 0.4]], ["steel barrel, empty", "Metal", "cylinder", [0.58, 0.88, 0.58], 95e-4], ["football", "Rubber", "ball", [0.22, 0.22, 0.22], 0.066]]) {
      const m = material(name), s = { x: size[0], y: size[1], z: size[2] }, kg = volumeOf(shape2, s) * (fill ?? 1) * m.density, J = toughness(m, shape2, s, fill);
      console.log(`${label.padEnd(26)}${n1(kg, 2).padStart(8)}${(J < Infinity ? n1(J, 0) + " J" : "never").padStart(12)}   ${J < Infinity ? `from ${n1(J / share(m, material("Concrete")) / kg / 9.81, 1)} m` : "-"}`);
    }
  },
  install() {
    const to = resolve(words[1] ?? "."), kind = flags.for;
    if (!existsSync(to)) fail(`There is no folder ${to}.`);
    if (kind !== "web") fail("Say where the game runs: --for web.");
    const at = join(to, flags.dir ?? "kimpact");
    for (const [f, text] of Object.entries(WEB)) put(join(at, f), text);
    const extra = own();
    if (Object.keys(extra).length) put(join(at, "my-cars.json"), JSON.stringify(extra, null, 2) + "\n");
    console.log(`${relative(process.cwd(), at) || at}: ${Object.keys(WEB).length} modules. Start with rapier.js (physics) and three.js (looks). They need @dimforge/rapier3d-compat and three, which stay your own packages.`);
  }
};
var command = Object.hasOwn(commands, words[0]) ? commands[words[0]] : null;
if (command) command();
else {
  console.log(HELP);
  if (words[0] && words[0] !== "help") process.exitCode = 1;
}
