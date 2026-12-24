import * as T from 'three'
import R from '@dimforge/rapier3d-compat'
import { Kimpact } from '../web/rapier.js'
import { Look, PersonView } from '../web/three.js'
import { cars, V, add, sub, mul, dot, len, clamp } from '../web/index.js'
import { CarSound } from '../web/sound.js'
import { buildStreet } from './street.js'

const $ = id => document.getElementById(id), wait = () => new Promise(r => setTimeout(r, 0)), nr = (x, n = 0) => x.toFixed(n).replace('.', ',')
const say = (text, share) => { $('load').textContent = text; $('bar').style.width = share * 100 + '%' }

async function start() {
  say('Uruchamiam fizykę', 0.05); await wait(); await R.init()
  const renderer = new T.WebGLRenderer({ antialias: true, powerPreference: 'high-performance', preserveDrawingBuffer: !!window.TEST })
  renderer.toneMapping = T.ACESFilmicToneMapping; renderer.toneMappingExposure = 0.92; renderer.shadowMap.enabled = true
  $('view').append(renderer.domElement)
  const scene = new T.Scene(), camera = new T.PerspectiveCamera(55, 1, 0.1, 900), look = new Look(T, { detail: 0.55 }), sky = look.sky(renderer, { elevation: 38, heading: 62, cloud: 0.5 })
  scene.background = sky.background; scene.environment = sky.texture; scene.environmentIntensity = 0.95; scene.fog = new T.Fog('#c4cbd1', 120, 520)
  const sun = new T.DirectionalLight('#fff0da', 3.3); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); Object.assign(sun.shadow.camera, { left: -26, right: 26, top: 26, bottom: -26, near: 1, far: 140 }); sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.03; scene.add(sun, sun.target)

  const world = new R.World({ x: 0, y: -9.81, z: 0 }), hear = { knock: [], break: [], crash: [], hurt: [], topple: [], ejected: [] }, cs = new Kimpact(R, world, { on: (n, e) => hear[n]?.push(e) })
  say('Buduję ulicę', 0.15); await wait()
  const street = buildStreet(T, R, world, cs, scene, sky), views = new Map(), folk = new Map(), goods = look.things(scene, cs)
  const show = (car, color, detail) => { const v = look.car(car.spec, { color, detail }); scene.add(v.group); views.set(car, v); return v }
  const drop = car => { const v = views.get(car); scene.remove(v.group); views.delete(car); cs.remove(car) }

  const list = Object.values(cars), paints = ['#8e1b1d', '#20344f', '#b9bcbd', '#17181a', '#e6e5df', '#3d4a3a', '#6d2b1f', '#5b6770'], names = { Hatchback: 'kompakt', Sedan: 'sedan', Van: 'dostawczy', Tiny: 'maluch' }
  let i = 0
  for (const c of list) { say('Tłoczę blachy: ' + names[c.name], 0.25 + 0.1 * i++); await wait(); look.model({ ...(await import('../web/spec.js')).deriveSpec(c) }, 0.55) }
  const outfits = [{ detail: 0.6 }, { detail: 0.6, height: 1.67, build: 0.93, long: true, hair: '#5b3b22', top: '#7c2f2b', bottom: '#23262c', seed: 2 }, { detail: 0.6, height: 1.83, build: 1.12, hair: '#77716a', top: '#55604a', bottom: '#3c3a37', skin: '#b98868', seed: 5 }, { detail: 0.6, height: 1.72, build: 0.98, long: true, hair: '#15110f', top: '#c5b79f', bottom: '#2c3a52', skin: '#8a5a3f', shoes: '#e5e2da', seed: 9 }]
  for (const [k, o] of outfits.entries()) { say('Ubieram przechodniów', 0.65 + 0.08 * k); await wait(); new PersonView(look, o) }
  say('Gotowe', 1); await wait()

  let player, walker = null, kind = 0, cam = 0, slow = 1, orbit = { x: 0, y: 0, t: 9 }, sound = null, last = null, marks = 0, report = 0
  const parked = [], walkers = []
  const setup = () => {
    for (const p of parked.splice(0)) drop(p)
    for (const p of [...cs.people]) { scene.remove(folk.get(p).group); folk.delete(p); cs.remove(p) }
    walkers.length = 0
    stock()
    let k = 1
    for (const [q, z, angle] of [[1, 22, 0], [1, 15.5, 0], [-1, 6, Math.PI], [1, -14, 0], [-1, -20, Math.PI], [-1, -53, Math.PI], [1, -58, 0], [1, -65, 0], [-1, -84, Math.PI], [1, -98, 0], [-1, -106, Math.PI], [1, -150, 0]]) { const c = [0, 1, 3, 2, 0, 3, 1, 0, 2, 1, 0, 3][k % 12], car = cs.addCar(list[c], { position: V(q * (6 - list[c].width / 2 - 0.12), 0, z), angle, driver: false }); show(car, paints[(k * 3 + 1) % paints.length]); parked.push(car); k++ }
    for (let n = 0; n < 9; n++) { const q = n % 2 ? 1 : -1, o = outfits[n % 4], p = cs.addPerson({ position: V(q * (7.6 + (n % 3) * 0.7), 0.13, 26 - n * 21), height: o.height ?? 1.76, mass: 62 + 14 * (o.build ?? 1) }), v = new PersonView(look, o); scene.add(v.group); folk.set(p, v); walkers.push({ p, dir: n % 3 ? 1 : -1, pace: 1.1 + (n % 4) * 0.14, side: q * (7.6 + (n % 3) * 0.7), cross: n % 4 === 1 }) }
    spawn()
  }
  // The yard at the end of the street: things to drive into.
  const stock = () => {
    for (const t of [...cs.things.list.values()]) cs.remove(t)
    const put = (material, size, x, y, z, more = {}) => cs.addThing({ material, size, position: V(x, y, z), ...more })
    for (let y = 0; y < 4; y++) for (let x = 0; x < 4 - y; x++) put('Wood', 0.7, -7 + (x - (3 - y) / 2) * 0.73, 0.35 + y * 0.701, -222, { fill: 0.11, rotation: turned(((x * 7 + y * 3) % 5) * 0.03 - 0.06) })
    for (let y = 0; y < 9; y++) for (let x = 0; x < 7; x++) put('Brick', V(0.25, 0.065, 0.12), 6.4 + x * 0.26 + (y % 2) * 0.13, 0.033 + y * 0.0655, -219, {})
    for (const x of [13, 15.2, 17.4]) { for (const q of [-1, 1]) put('Wood', V(0.09, 2.2, 0.09), x + q * 0.97, 1.1, -224, { fixed: true, color: '#8b7355' }); put('Glass', V(1.84, 2, 0.006), x, 1.12, -224, { fixed: true }) }
    for (let n = 0; n < 6; n++) put('CorrodedMetal', V(0.58, 0.88, 0.58), -16 + (n % 3) * 0.62, 0.44 + (n > 2 ? 0.885 : 0), -230, { shape: 'cylinder', fill: 0.0095, color: ['#7fa6c9', '#d9795a', '#9fb58c'][n % 3] })
    for (let n = 0; n < 3; n++) put('Wood', V(0.62, 0.9, 0.62), -13 + n * 0.75, 0.45, -219, { shape: 'cylinder', fill: 0.16, color: '#a67c4e' })
    for (let n = 0; n < 9; n++) put('Cardboard', V(0.5, 0.4, 0.4), 0.5 + (n % 3) * 0.6, 0.2 + Math.floor(n / 3) * 0.401, -229 + (n % 2) * 0.05, { fill: 0.09, rotation: turned(((n * 5) % 7) * 0.05 - 0.15) })
    put('Rubber', 0.22, 2, 0.11, -213, { shape: 'ball', fill: 0.066, color: '#d9d6cd' }); put('Rubber', 0.24, -3, 0.12, -214, { shape: 'ball', fill: 0.075, color: '#b5562c' })
    for (const [m, s, x, z, more] of [['Wood', 0.7, 30, -246, { fill: 0.11 }], ['Wood', V(0.62, 0.9, 0.62), 33, -249, { shape: 'cylinder', fill: 0.16, color: '#a67c4e' }], ['CorrodedMetal', V(0.58, 0.88, 0.58), 29, -251, { shape: 'cylinder', fill: 0.0095, color: '#7fa6c9' }], ['Wood', V(3, 0.06, 0.3), 36, -245, {}]]) put(m, s, x, 0.2, z, more)
  }
  const turned = a => ({ x: 0, y: Math.sin(a / 2), z: 0, w: Math.cos(a / 2) })
  const throwOne = () => { const d = camera.getWorldDirection(new T.Vector3()), at = player && !walker ? add(cs.frame(player).p, V(0, 1.6, 0)) : add(camera.position, d); cs.addThing({ material: 'Brick', size: V(0.25, 0.065, 0.12), position: V(at.x, at.y, at.z), velocity: add(mul(V(d.x, 0, d.z), 17 / Math.hypot(d.x, d.z)), V(0, 3)), spin: V(4, 9, 2) }) }
  const puffs = [], smoke = (() => { const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d'); for (let i = 0; i < 26; i++) { const x = 64 + Math.cos(i * 2.4) * i * 1.3, y = 64 + Math.sin(i * 2.4) * i * 1.3, f = g.createRadialGradient(x, y, 0, x, y, 28); f.addColorStop(0, 'rgba(255,255,255,.16)'); f.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = f; g.fillRect(0, 0, 128, 128) } return new T.CanvasTexture(c) })(), flash = new T.PointLight('#ffb060', 0, 60, 1.6)
  scene.add(flash)
  const boom = () => {
    const d = camera.getWorldDirection(new T.Vector3()), from = walker ? walker.walker.translation() : player.body.translation(), l = Math.hypot(d.x, d.z), at = V(from.x + (d.x / l) * 14, 0.6, from.z + (d.z / l) * 14)
    cs.blast(at, 2); flash.position.set(at.x, 2, at.z); flash.intensity = 900; sound?.blast(2, 14)
    for (let n = 0; n < 34; n++) { const a = n * 2.4, up = (n % 7) / 7, m = new T.Sprite(new T.SpriteMaterial({ map: smoke, color: n < 9 ? '#e0762a' : n % 2 ? '#4a4540' : '#7a736a', transparent: true, depthWrite: false, rotation: a })); m.position.set(at.x, at.y, at.z); scene.add(m); puffs.push({ m, v: V(Math.cos(a) * (7 - up * 5), 1 + up * 9, Math.sin(a) * (7 - up * 5)), t: 0, long: n < 9 ? 0.45 : 1.6 + up * 1.6 }) }
  }
  const drift = h => {
    flash.intensity *= Math.exp(-h * 14)
    for (let n = puffs.length - 1; n >= 0; n--) { const p = puffs[n]; p.t += h; if (p.t > p.long) { scene.remove(p.m); p.m.material.dispose(); puffs.splice(n, 1); continue } const k = Math.exp(-h * 2.6); p.v = V(p.v.x * k, p.v.y * k + h * 0.8, p.v.z * k); p.m.position.set(p.m.position.x + p.v.x * h, p.m.position.y + p.v.y * h, p.m.position.z + p.v.z * h); p.m.scale.setScalar(1.2 + 3.4 * Math.sqrt(p.t)); p.m.material.opacity = (1 - p.t / p.long) ** 1.5 }
    street.waves.offset.x += h * 0.012; street.waves.offset.y += h * 0.007
  }
  const yard = () => { spawn(); player.body.setTranslation(V(1.9, player.spec.comHeight, -194), true) }
  const spawn = () => {
    if (player) drop(player)
    if (walker) { scene.remove(folk.get(walker).group); folk.delete(walker); cs.remove(walker); walker = null }
    player = cs.addCar(list[kind], { position: V(1.9, 0, 40) }); show(player, paints[[0, 1, 4, 6][kind]]); last = null; $('note').hidden = true; $('car').textContent = names[list[kind].name]
  }
  setup()

  // Glass and marks on the road.
  const N = 260, shards = new T.InstancedMesh(new T.TetrahedronGeometry(0.03), new T.MeshPhysicalMaterial({ color: '#cfe0e2', roughness: 0.1, transparent: true, opacity: 0.85 }), N), bits = Array.from({ length: N }, () => ({ p: V(0, -9), v: V(), r: 0 })), M = new T.Matrix4(), Q = new T.Quaternion(), E = new T.Euler()
  shards.frustumCulled = false; scene.add(shards)
  let next = 0
  const burst = (at, v, n) => { for (let k = 0; k < n; k++) Object.assign(bits[next++ % N], { p: add(at, V((Math.random() - 0.5) * 1.2, Math.random() * 0.4, (Math.random() - 0.5) * 0.6)), v: add(mul(v, 0.3 + Math.random() * 0.6), V((Math.random() - 0.5) * 5, 1 + Math.random() * 3, (Math.random() - 0.5) * 5)), r: Math.random() * 9 }) }
  const LONG = 1600, trail = new T.BufferGeometry(), tp = new Float32Array(LONG * 18), ta = new Float32Array(LONG * 6)
  trail.setAttribute('position', new T.BufferAttribute(tp, 3)); trail.setAttribute('dark', new T.BufferAttribute(ta, 1))
  const rubber = new T.ShaderMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, vertexShader: 'attribute float dark;varying float d;void main(){d=dark;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'varying float d;void main(){gl_FragColor=vec4(.02,.02,.022,d*.62);}' }), tracks = new T.Mesh(trail, rubber); tracks.frustumCulled = false; scene.add(tracks)
  const before = [null, null, null, null]

  const keys = new Set(), touch = { gas: 0, brake: 0, left: 0, right: 0 }
  const act = { reset: spawn, all: setup, car: () => { kind = (kind + 1) % list.length; spawn() }, cam: () => { cam = (cam + 1) % 3; orbit.t = 9 }, slow: () => { slow = slow === 1 ? 0.15 : 1; $('slow').setAttribute('aria-pressed', slow !== 1) }, door: () => door(), yard, throw: throwOne, boom }
  const door = () => {
    if (walker) { const d = sub(player.body.translation(), walker.walker.translation()); if (walker.down || len(d) > 4) return; scene.remove(folk.get(walker).group); folk.delete(walker); cs.remove(walker); walker = null; player.input.handbrake = 0; return }
    if (len(player.body.linvel()) > 2) return
    const b = cs.frame(player), at = add(b.p, mul(b.x, -(player.card.width / 2 + 0.55)))
    walker = cs.addPerson({ position: V(at.x, Math.max(0, b.p.y - player.spec.comHeight) + 0.02, at.z), angle: Math.atan2(b.x.x, b.x.z) }); const v = new PersonView(look, outfits[0]); scene.add(v.group); folk.set(walker, v)
  }
  addEventListener('keydown', e => { if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault(); if (e.repeat) return; keys.add(e.code); noise(); ({ KeyR: act.reset, KeyC: act.cam, KeyT: act.slow, KeyV: act.car, KeyF: act.door, KeyN: act.all, KeyP: act.yard, KeyG: act.throw, KeyB: act.boom })[e.code]?.() })
  addEventListener('keyup', e => keys.delete(e.code)); addEventListener('blur', () => keys.clear())
  for (const b of document.querySelectorAll('[data-act]')) b.onclick = () => { act[b.dataset.act](); b.blur(); noise() }
  for (const b of document.querySelectorAll('[data-hold]')) { const set = v => e => { e.preventDefault(); touch[b.dataset.hold] = v; noise() }; b.onpointerdown = set(1); b.onpointerup = b.onpointerleave = b.onpointercancel = set(0) }
  const noise = () => { if (!sound && !window.TEST) try { sound = new CarSound() } catch { sound = null } }
  renderer.domElement.onpointermove = e => { if (e.buttons) { orbit.x -= e.movementX * 0.006; orbit.y = clamp(orbit.y + e.movementY * 0.004, -0.25, 1.1); orbit.t = 0 } }

  const read = dt => {
    const on = (...k) => (k.some(x => keys.has(x)) ? 1 : 0), up = on('KeyW', 'ArrowUp') || touch.gas, down = on('KeyS', 'ArrowDown') || touch.brake, side = (on('KeyD', 'ArrowRight') || touch.right) - (on('KeyA', 'ArrowLeft') || touch.left)
    if (walker) {
      const d = camera.getWorldDirection(new T.Vector3()), go = V(d.x, 0, d.z), r = V(-d.z, 0, d.x), w = add(mul(go, up - down), mul(r, side)), l = len(w)
      walker.want = l > 0.1 ? mul(w, (on('ShiftLeft', 'ShiftRight') ? 5.2 : 1.55) / l) : V()
      player.input.throttle = 0; player.input.brake = 0; player.input.steer = 0; player.input.handbrake = 1
      return
    }
    const s = player.input
    s.steer += clamp(side - s.steer, -dt * 4.5, dt * 4.5); s.throttle += clamp(up - s.throttle, -dt * 9, dt * 5); s.brake += clamp(down - s.brake, -dt * 12, dt * 7); s.handbrake = on('Space')
  }
  const live = dt => {
    for (const w of walkers) {
      const p = w.p, at = p.walker.translation()
      if (p.down || p.health <= 0) continue
      if (at.z < -175) w.dir = 1
      if (at.z > 55) w.dir = -1
      let goal = V((w.side - at.x) * 0.5, 0, w.dir * w.pace)
      // Some use the crossing, and all of them jump out of the way of what they see coming.
      if (w.cross && Math.abs(at.z + 38) < 1) { w.side = -w.side; w.cross = false; setTimeout(() => (w.cross = true), 25e3) }
      if (Math.abs(w.side - at.x) > 1.5) goal = V(Math.sign(w.side - at.x) * 1.5, 0, 0)
      const b = player.body.translation(), v = player.body.linvel(), gap = sub(at, b), speed = Math.hypot(v.x, v.z), d = Math.hypot(gap.x, gap.z), near = (gap.x * v.x + gap.z * v.z) / Math.max(speed, 0.1), miss = (gap.x * v.z - gap.z * v.x) / Math.max(speed, 0.1)
      if (speed > 4 && near > 0 && near < speed * 1.3 && Math.abs(miss) < 1.9 && d < 26) { const s = (miss < 0 ? -1 : 1) / speed; goal = V(v.z * s * 4.4, 0, -v.x * s * 4.4) }
      p.want = goal
    }
  }
  const events = () => {
    const far = p => clamp(9 / len(sub(p, camera.position)), 0.05, 1)
    for (const e of hear.knock.splice(0)) if (e.joules > 0.6 && e.material) sound?.hit(e.material, Math.min(0.5, 0.05 + Math.sqrt(e.joules) * 0.03) * far(e.at), len((e.thing ?? e.other)?.size ?? V(0.4)))
    for (const e of hear.break.splice(0)) sound?.hit(e.thing.material, clamp(0.3 + Math.sqrt(e.joules) * 0.02, 0, 1) * far(e.at), len(e.thing.size) * 0.5, true)
    for (const e of hear.crash.splice(0)) {
      const p = e.car.body.translation()
      if (e.car === player) { if (last && cs.time - last.t > 1.5) last = null; last ??= { t: 0, g: 0, crush: 0, v0: e.car.fast ?? 0 }; last.t = cs.time; last.crush = e.crush }
      burst(e.at, e.car.body.linvel(), Math.min(50, 8 + e.crush * 70)); sound?.crash(clamp(e.g / 25, 0.15, 1) * clamp(8 / len(sub(p, camera.position)), 0.2, 1))
    }
    for (const e of hear.topple.splice(0)) { const o = street.loose.find(x => x.handle === e.old); if (o) o.body = e.body; sound?.crash(0.4) }
    for (const e of hear.hurt.splice(0)) if (e.car === player && e.seat) { last ??= { t: cs.time, g: 0, crush: 0, v0: player.fast ?? 0 }; last.hurt = e } else if (e.person) { sound?.crash(0.25); if (e.person === walker || e.speed > 3) $('body').textContent = `Człowiek: ${nr(e.speed * 3.6)} km/h, zdrowie ${nr(e.person.health)} na 100` }
    for (const e of hear.ejected.splice(0)) { const b = cs.frame(e.car), p = cs.addPerson({ position: add(b.p, add(mul(b.z, -(e.car.spec.crush.nose + 0.4)), V(0, 0.1, 0))) }), v = new PersonView(look, outfits[0]); scene.add(v.group); folk.set(p, v); cs.fall(p, { velocity: e.velocity, stunned: 5 }); p.health = Math.max(0, 100 - e.harm.damage) }
    if (last) {
      last.g = Math.max(last.g, player.jolt)
      if (cs.time - last.t < 2.5) {
        const h = last.hurt; $('note').hidden = false
        $('note').textContent = `Uderzenie przy ${nr(last.v0 * 3.6)} km/h. Przeciążenie ${nr(last.g)} g, zgniot ${nr(last.crush * 100)} cm. Kierowca: ${!h ? 'cały' : h.harm.death > 0.5 ? 'śmiertelne obrażenia' : h.harm.damage > 25 ? 'ciężko ranny' : 'poobijany'}${h ? `, HIC ${nr(h.hic)}` : ''}.`
      } else if (cs.time - last.t > 3) last = null
    }
    const v = len(player.body.linvel()); player.fast = Math.max(v, (player.fast ?? 0) - 0.5)
  }
  const step = dt => {
    read(dt); live(dt)
    world.timestep = dt * slow
    cs.step(dt * slow); world.step(); events()
    if (player.wet > 0.4) { $('note').hidden = false; $('note').textContent = player.flood < 0.9 ? 'Auto nabiera wody. Wysiądź, póki pływa.' : 'Auto zatonęło.' }
  }
  const lay = () => {
    const b = cs.frame(player)
    player.state.wheels.forEach((w, k) => {
      const slip = w.grounded && len(b.v) > 1 ? clamp((w.tire.slip - 1.5) / 2, 0, 1) : 0, c = add(b.p, add(mul(b.x, w.mount.x), add(mul(b.y, w.mount.y - w.reach - player.spec.tire.radius), mul(b.z, w.mount.z)))), s = mul(b.x, player.spec.tire.width / 2), now = slip > 0.05 ? [sub(c, s), add(c, s), slip] : null, old = before[k]
      if (old && now && len(sub(now[0], old[0])) < 3) { if (len(sub(now[0], old[0])) < 0.12) return; const at = marks++ % LONG; [old[0], old[1], now[0], old[1], now[1], now[0]].forEach((p, n) => { tp.set([p.x, p.y + 0.012, p.z], at * 18 + n * 3); ta[at * 6 + n] = n < 2 || n === 3 ? old[2] : now[2] }); trail.attributes.position.needsUpdate = trail.attributes.dark.needsUpdate = true }
      before[k] = now
    })
  }
  const spot = new T.Vector3(), aim = new T.Vector3(), front = new T.Vector3(0, 0, -1)
  const film = (dt, jump) => {
    orbit.t += dt; if (orbit.t > 2.5 && !walker) { orbit.x *= 1 - Math.min(1, dt * 3); orbit.y *= 1 - Math.min(1, dt * 3) }
    const b = cs.frame(player), w = walker && (walker.down ? walker.down.parts.UpperTorso.body.translation() : add(walker.walker.translation(), V(0, 0.45))), at = w ?? b.p
    if (!w) { const flat = len(b.v) > 3 && cam !== 1 ? V(b.v.x, 0, b.v.z) : V(-b.z.x, 0, -b.z.z), l = Math.hypot(flat.x, flat.z) || 1, back = dot(b.v, b.z) > 1 ? -1 : 1; front.lerp(new T.Vector3((back * flat.x) / l, 0, (back * flat.z) / l), jump ? 1 : 1 - Math.exp(-dt * 5)).normalize() }
    if (cam === 1 && !w) { const p = add(b.p, add(mul(b.x, -0.36), add(mul(b.y, 1.2 - player.spec.comHeight), mul(b.z, 0.02)))); camera.position.set(p.x, p.y, p.z); camera.up.set(b.y.x, b.y.y, b.y.z); camera.fov = 68; const d = sub(p, b.z); camera.lookAt(d.x, d.y - 0.06, d.z); camera.rotateY(orbit.x); camera.updateProjectionMatrix(); return }
    const far = w ? 3.6 : cam === 2 ? 3.4 : player.card.length * 0.75 + 2.9, a = orbit.x + (cam === 2 && !w ? 0.75 : 0), up = w ? 0.5 : cam === 2 ? 0.1 : 1.25 + (player.card.height - 1.46) * 0.5, dir = front.clone().applyAxisAngle(new T.Vector3(0, 1, 0), a), tilt = orbit.y
    spot.set(at.x - dir.x * far * Math.cos(tilt), Math.max(0.25, at.y + up + far * Math.sin(tilt)), at.z - dir.z * far * Math.cos(tilt))
    // Stay on the street side of the houses.
    if (at.z > -190) spot.x = clamp(spot.x, -9.7, 9.7)
    camera.position.lerp(spot, jump ? 1 : 1 - Math.exp(-dt * 14)); camera.up.set(0, 1, 0); camera.fov = 52; aim.set(at.x + dir.x * 1.2, at.y + (w ? 0.1 : 0.35), at.z + dir.z * 1.2); camera.lookAt(aim); camera.updateProjectionMatrix()
  }
  const draw = (dt, jump) => {
    for (const [car, v] of views) if (!car.body.isSleeping() || !v.drawn) { v.update(car.state, car.body.translation(), car.body.rotation(), car.input); v.drawn = true }
    const inside = cam === 1 && !walker
    views.get(player).group.traverse(o => { if (o.isMesh && ['cabin', 'inside'].includes(o.name)) o.visible = !(inside && o.material === look.material.cloth) })
    for (const [p, v] of folk) { v.update(p, dt * slow); v.from(v.bones[0].position.distanceTo(camera.position)) }
    for (const v of views.values()) v.from(v.group.position.distanceTo(camera.position))
    for (const o of street.loose) if (o.body) { const p = o.body.translation(), q = o.body.rotation(); o.group.position.set(p.x, p.y, p.z); o.group.quaternion.set(q.x, q.y, q.z, q.w) }
    goods.update()
    const h = dt * slow
    drift(h)
    bits.forEach((b, k) => { if (b.p.y > -5) { if (b.p.y > 0.02) { b.v.y -= 9.81 * h; b.p = add(b.p, mul(b.v, h)); b.r += h * 9 } else { b.p.y = 0.012 } } shards.setMatrixAt(k, M.compose(spot.set(b.p.x, b.p.y, b.p.z), Q.setFromEuler(E.set(b.r, b.r * 1.7, 0)), aim.set(1, 1, 1))) }); shards.instanceMatrix.needsUpdate = true
    lay(); film(dt, jump)
    const c = walker ? walker.walker.translation() : player.body.translation(); sun.target.position.set(c.x, 0, c.z); sun.position.set(c.x + sky.sun.x * 60, sky.sun.y * 60, c.z + sky.sun.z * 60)
    const s = player.state, v = len(player.body.linvel())
    $('kmh').textContent = nr(v * 3.6); $('gear').textContent = s.gear < 0 ? 'R' : s.gear; $('rpm').style.width = clamp(s.rpm / player.spec.engine.redline, 0, 1) * 100 + '%'
    sound?.update(s, v); renderer.render(scene, camera)
  }
  const fit = () => { const w = innerWidth, h = innerHeight; renderer.setPixelRatio(Math.min(devicePixelRatio, 1.75)); renderer.setSize(w, h); camera.aspect = w / h; camera.updateProjectionMatrix() }
  addEventListener('resize', fit); fit(); $('cover').remove()
  let time = performance.now()
  const loop = now => { const dt = Math.min((now - time) / 1000, 0.1); time = now; if (dt > 0) { const n = Math.ceil(dt / (1 / 45)); for (let k = 0; k < n; k++) step(dt / n); draw(dt) } requestAnimationFrame(loop) }
  if (window.TEST) window.game = { scene, cs, step, draw, act, orbit, keys, get player() { return player }, get walker() { return walker }, walkers, parked, V, set cam(v) { cam = v }, camera, renderer }
  else requestAnimationFrame(loop)
}
start().catch(e => { $('load').textContent = 'Nie udało się uruchomić: ' + e.message; console.error(e) })
