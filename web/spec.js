// From the numbers of a data sheet to a whole car.
import { V, clamp } from './vec.js'

const G = 9.81,
  RPM = 9.5493
function tyre(size) {
  const m = /^(\d+)\/(\d+)\s*[ZR]+\s*(\d+)$/.exec(size)
  if (!m || m.slice(1).some((value) => !(Number(value) > 0 && Number.isFinite(Number(value)))))
    throw new Error(`Write the tyre size like 225/45 R17, not "${size}".`)
  const width = m[1] / 1000
  return [m[3] * 0.0127 + (width * m[2]) / 100, width]
}
function curve(k) {
  if (k.torqueCurve !== undefined) return k.torqueCurve
  const red = k.redline,
    watts = k.kw * 1000,
    full = (watts / k.nm) * RPM
  if (k.electric)
    return [
      [1, k.nm],
      [full, k.nm],
      ...[1, 2, 3, 4, 5, 6].map((i) => {
        const n = full + ((red - full) * i) / 6
        return [n, ((watts * (1 - (0.1 * i) / 6)) / n) * RPM]
      }),
    ]
  const at = k.powerAt ?? red * 0.88
  if (k.turbo) {
    const from = Math.max(k.idle * 1.8, 1500),
      top = Math.max(at, full + 100)
    return [
      [k.idle, k.nm * 0.5],
      [from, k.nm],
      [Math.max(from + 200, Math.min(full, at)), k.nm],
      [top, (watts / top) * RPM],
      [red, (watts / red) * RPM * 0.92],
    ]
  }
  const peak = k.torqueAt ?? red * 0.62
  return [
    [k.idle, k.nm * 0.66],
    [peak * 0.55, k.nm * 0.88],
    [peak, k.nm],
    [at, (watts / at) * RPM],
    [red, (watts / red) * RPM * 0.9],
  ]
}
// Lightweight game motorcycles use a narrow paired-wheel proxy and rider-inclusive mass.
const bikeLimits = { mass: [120, 500], wheelbase: [1.1, 2], track: [0.1, 0.6], length: [1.6, 2.8], width: [0.4, 1.1] }
const limits = {
  mass: [300, 40000],
  wheelbase: [1.4, 7],
  track: [0.9, 2.6],
  length: [2, 13],
  width: [1.1, 2.6],
  height: [0.9, 4],
  kw: [5, 1500],
  nm: [20, 3000],
  redline: [1500, 25000],
  final: [0.5, 20],
}
/**
 * @typedef {{mass:number,wheelbase:number,track:number,length:number,width:number,height:number,kw:number,
 * nm:number,redline:number,final:number,tyre:string,gears:number[],idle?:number,torqueCurve?:number[][],
 * bike?:boolean,name?:string,drive?:string,[key:string]:any}} CarCard
 */
/** @param {unknown} k @returns {string|null} */
export function checkCard(k) {
  if (typeof k?.tyre !== 'string') return 'tyre is missing or not a string.'
  try {
    tyre(k.tyre)
  } catch (e) {
    return e.message
  }
  if (!Array.isArray(k.gears) || !k.gears.length) return 'A car needs at least one gear.'
  for (const [name, [lo, hi]] of Object.entries(k.bike === true ? { ...limits, ...bikeLimits } : limits))
    if (!(typeof k[name] === 'number' && k[name] >= lo && k[name] <= hi))
      return `${name} is ${k[name]}. It has to lie between ${lo} and ${hi}. Lengths are in metres, mass in kilograms.`
  if ([...k.gears, k.reverse ?? 1].some((v) => !Number.isFinite(v) || v <= 0))
    return 'Gear ratios must be positive finite numbers.'
  if (k.idle !== undefined && (!Number.isFinite(k.idle) || k.idle < 0 || k.idle >= k.redline))
    return 'idle must be between zero and redline.'
  const points = curve({ ...k, idle: k.idle ?? 800 })
  if (
    !Array.isArray(points) ||
    points.length < 2 ||
    points.some(
      (p, i) =>
        !Array.isArray(p) ||
        p.length !== 2 ||
        !Number.isFinite(p[0]) ||
        !Number.isFinite(p[1]) ||
        p[0] < 0 ||
        (i > 0 && p[0] <= points[i - 1][0])
    )
  )
    return 'torqueCurve needs finite [rpm, torque] pairs with increasing rpm.'
  if (k.wheelbase >= k.length) return 'The wheelbase has to be shorter than the car.'
  if (k.drive !== undefined && !['fwd', 'rwd', 'awd'].includes(k.drive)) return 'drive is fwd, rwd or awd.'
  return null
}
/** @param {CarCard} k */
export function deriveSpec(k) {
  const problem = checkCard(k)
  if (problem) throw new Error(`${k?.name ?? 'Car'}: ${problem}`)
  const [radius, width] = tyre(k.tyre),
    share = k.front ?? 0.55,
    L = k.wheelbase,
    up = k.comHeight ?? clamp(k.height * 0.37, 0.4, 1.4)
  const zf = -L * (1 - share),
    zr = L * share,
    m = k.mass,
    hub = k.bike === true ? 11 : 32 + 20 * radius,
    grip = k.grip ?? 1.02,
    travel = k.travel ?? 0.09,
    electric = k.electric === true
  const stiffness = k.tyreStiffness ?? 230e3,
    drive = k.drive ?? 'fwd'
  const axle = (front) => {
    const load = (m * G * (front ? share : 1 - share)) / 2,
      hz = (k.ride ?? 1.35) * (front ? 1 : 1.12),
      sprung = load / G - hub,
      spring = sprung * (2 * Math.PI * hz) ** 2,
      critical = 2 * Math.sqrt(spring * sprung),
      rest = 0.45
    return {
      track: k.track,
      z: front ? zf : zr,
      mount: radius - load / stiffness - up + rest,
      rest,
      free: rest + (sprung * G) / spring,
      longest: rest + travel,
      shortest: rest - travel,
      spring,
      bump: critical * 0.24,
      rebound: critical * 0.42,
      bar: spring * (front ? (k.barFront ?? 0.55) : (k.barRear ?? (drive === 'fwd' ? 0.7 : 0.3))),
      load,
      camber: 0.012,
      link: 0.12 * up,
      brake: 0,
    }
  }
  const front = axle(true),
    rear = axle(false),
    shift = (m * G * 1.1 * up) / L / 2
  front.brake = (front.load + shift) * grip * 1.35 * radius
  rear.brake = Math.max(rear.load - shift, rear.load * 0.3) * grip * 1.35 * radius
  const split = drive === 'fwd' ? 1 : drive === 'rwd' ? 0 : (k.split ?? 0.4),
    torque = curve({ ...k, idle: k.idle ?? 800 }),
    peak = Math.max(...torque.map((t) => t[1])),
    lsd = k.lsd ?? 0,
    locks = []
  if (split > 0) locks.push([0, 1, 15, drive === 'fwd' ? lsd : lsd * 0.5])
  if (split < 1) locks.push([2, 3, 15, lsd])
  if (drive === 'awd') locks.push([0, 2, 60, 0.12], [1, 3, 60, 0.12])
  const v56 = 56 / 3.6,
    zone = (depth, at, start) => {
      const base = start * m * G
      return { depth, base, rate: Math.max(2e5, (2 * (0.5 * m * v56 * v56 - base * at)) / (at * at)) }
    }
  const overhang = k.overhang ?? (k.length - L) * 0.47,
    size = Math.min(k.length / 4.3, 1.2)
  return {
    name: k.name ?? 'Car',
    card: k,
    mass: m,
    wheelbase: L,
    comHeight: up,
    inertia: V(0.92 * m * zr * -zf * 1.02, m * zr * -zf * 1.02, k.bike === true ? m : m * (0.335 * k.width) ** 2),
    size: V(k.width, k.height, k.length),
    axles: { front, rear },
    tire: {
      radius,
      width,
      grip,
      slipX: 0.1,
      slipY: 0.135,
      sense: 0.09,
      side: k.gripSide ?? 0.86,
      load: (m * G) / 4,
      stiffness,
      pressure: 230,
      mass: hub,
      inertia: 0.75 * (hub * 0.5) * radius * radius,
    },
    engine: {
      torque,
      peak,
      idle: electric ? 0 : (k.idle ?? 800),
      redline: k.redline,
      launch: k.launch ?? (k.turbo ? 2300 : k.redline * 0.42),
      inertia: electric ? 0.06 : 0.11 + 0.0002 * peak,
      drag: electric ? [peak * 0.12, 0] : [8 + peak * 0.03, 0.0045 * (peak / 200)],
      lag: k.turbo ? 0.35 : 0,
      scale: k.scale ?? 1,
    },
    gears: {
      ratios: k.gears,
      final: k.final,
      reverse: k.reverse ?? k.gears[0] * 0.95,
      shift: k.gears.length === 1 ? 0 : (k.shift ?? 0.2),
      efficiency: k.efficiency ?? (drive === 'awd' ? 0.9 : 0.93),
    },
    locks,
    driven: [split / 2, split / 2, (1 - split) / 2, (1 - split) / 2],
    brakes: { hand: rear.load * 1.25 * grip * radius },
    steer: {
      lock: ((k.lock ?? 35) * Math.PI) / 180,
      rate: ((k.steerRate ?? 80) * Math.PI) / 180,
      assist: k.assist ?? 0.55,
      ackermann: 0.8,
      calm: 27,
    },
    aero: {
      drag: (k.cd ?? 0.31) * (k.area ?? 0.83 * k.width * k.height),
      front: k.liftFront ?? 0.05,
      rear: k.liftRear ?? 0.08,
    },
    aids: { abs: k.abs !== false, tc: k.tc !== false, esc: k.esc !== false },
    crush: {
      width: k.width,
      height: k.height,
      nose: -zf + overhang,
      tail: k.length - L - overhang + zr,
      low: 0.5 - up,
      high: 0.82 - up,
      lip: 0.26,
      cellUp: 0.18 + k.height * 0.31 - up + 0.05,
      front: zone((k.crushFront ?? 0.9) * size, k.crush56 ?? 0.6, 7),
      rear: zone(0.75 * size, 0.65, 5),
      side: { depth: 0.24, base: 9 * m * G, rate: 1.1e6 },
    },
  }
}
