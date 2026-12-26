// Makes a map solid: a cobblecat city, or any three.js scene. Everything that is added can be taken away
// again, so a big map can come and go in sectors.
//   const map = addCity(physics, await loadCity(...), { look, scene })
//   const sector = addScene(physics, gltf.scene, { surface: 'Asphalt' }); ... sector.remove()
//   once a frame after physics.advance(dt): map.update()
import { V, add, sub, len, turn } from './vec.js'
import { cars } from './cars.js'

const axes = ({ x, y, z, w }) => ({ x: V(1 - 2 * (y * y + z * z), 2 * (x * y + z * w), 2 * (x * z - y * w)), y: V(2 * (x * y - z * w), 1 - 2 * (x * x + z * z), 2 * (y * z + x * w)), z: V(2 * (x * z + y * w), 2 * (y * z - x * w), 1 - 2 * (x * x + y * y)) })

// Words in the name of a mesh or a material that say what the ground is.
const WORDS = [[/asphalt|road|street|asfalt|ulica|jezdnia|droga/i, 'Asphalt'], [/cobble|bruk/i, 'Cobblestone'], [/pavement|sidewalk|chodnik|kerb|curb/i, 'Pavement'], [/grass|lawn|trawa/i, 'Grass'], [/gravel|pebble|[zż]wir/i, 'Pebble'], [/sand|beach|piasek/i, 'Sand'], [/snow|[sś]nieg/i, 'Snow'], [/\bice\b|l[oó]d\b/i, 'Ice'], [/mud|b[lł]oto/i, 'Mud'], [/dirt|soil|ground|ziemia/i, 'Ground'], [/wood|plank|drewn/i, 'Wood'], [/metal|steel|iron|stal/i, 'Metal'], [/brick|ceg/i, 'Brick'], [/glass|szk[lł]/i, 'Glass'], [/stone|rock|kamie/i, 'Limestone'], [/concrete|beton|wall|building|house|[sś]cian|budyn/i, 'Concrete']]
const guess = (...names) => { for (const n of names) if (n) for (const [r, s] of WORDS) if (r.test(n)) return s }

/**
 * Every mesh of a three.js object becomes solid, where it stands now. surface: a name for all of it, or a
 * function (mesh) => name. Without it the names of meshes and materials are read. Meshes with
 * userData.solid === false stay out, `skip` leaves out more: skip: mesh => mesh.name.startsWith('Leaf').
 */
/**
 * @param {any} physics
 * @param {any} root
 * @param {{surface?:string|Function,skip?:Function}} [options]
 */
export function addScene(physics, root, { surface, skip = () => false } = {}) {
  const { R, world } = physics, colliders = [], flags = R.TriMeshFlags?.FIX_INTERNAL_EDGES, seen = o => { for (let p = o; p; p = p.parent) if (p.userData?.solid === false) return false; return true }
  root.updateWorldMatrix(true, true)
  root.traverse(o => {
    if (!o.isMesh || o.isSkinnedMesh || !o.geometry?.attributes.position || !seen(o) || skip(o)) return
    const mat = [].concat(o.material)[0], name = (typeof surface === 'function' ? surface(o) : surface) ?? o.userData.surface ?? guess(o.name, mat?.name, o.parent?.name) ?? 'Concrete'
    const p = o.geometry.attributes.position, at = o.position.clone(), many = o.isInstancedMesh ? o.count : 1, m = o.matrixWorld.clone()
    const index = o.geometry.index ? Uint32Array.from(o.geometry.index.array) : Uint32Array.from({ length: p.count - (p.count % 3) }, (_, i) => i)
    if (index.length < 3) return
    for (let k = 0; k < many; k++) {
      if (o.isInstancedMesh) { o.getMatrixAt(k, m); m.premultiply(o.matrixWorld) }
      const v = new Float32Array(p.count * 3)
      for (let i = 0; i < p.count; i++) at.fromBufferAttribute(p, i).applyMatrix4(m).toArray(v, i * 3)
      const c = world.createCollider(R.ColliderDesc.trimesh(v, index, flags))
      physics.describe(c, { surface: name, object: o }); colliders.push(c)
    }
  })
  return { colliders, update() {}, remove() { for (const c of colliders.splice(0)) physics.forget(c) } }
}

// Street furniture: what stands fast until a force in newtons breaks it, and what just stands there.
const FAST = { lamp: [55e3, 95], sign: [7e3, 16], signal: [40e3, 120], bollard: [45e3, 35], hydrant: [40e3, 60], rack: [9e3, 30], shelter: [60e3, 450] }
const LOOSE = { bin: 38, bench: 85, planter: 240, cabinet: 130, cafe: 28 }
const PARKED = [['Hatchback', '#7d8286'], ['Sedan', '#1d2023'], ['Hatchback', '#b9bcbd'], ['Van', '#5a1f22'], ['Sedan', '#22364f'], ['Hatchback', '#d8d8d4']]

/**
 * A city from cobblecat's loadCity(). Ground and walls become solid, lamps and signs break off, bins and
 * benches fall over. With { look, scene } a parked car turns into a real one when somebody comes within
 * `near` metres, and `map.cars` lists them. cars: false leaves the parked cars to another module, solids: false the ground.
 */
export function addCity(physics, city, { solids = true, cars: park = true, props = true, near = 24, look = null, scene = null, detail = 0.5, paints = PARKED } = {}) {
  const { R, world } = physics, colliders = [], things = [], loose = new Map(), moving = new Set(), parked = [], real = new Map()
  const ground = solids ? physics.addGround(city.solids) : null
  const middle = p => { const o = p.object, q = o.quaternion, k = o.scale.x || 1, c = p.boxCenter ?? [0, p.box[1] / 2, 0], off = V(c[0] * k, c[1] * k, c[2] * k); return { at: add(V(o.position.x, o.position.y, o.position.z), turn(axes(q), off)), off, size: V(p.box[0] * k, p.box[1] * k, p.box[2] * k), turned: { x: q.x, y: q.y, z: q.z, w: q.w } } }
  for (const p of city.props) {
    const { at, off, size, turned } = middle(p), car = p.kind === 'car'
    if (car ? !park : !props) continue
    if (car && look && scene) { parked.push({ prop: p, at, off, size, turned }) }
    if (car || LOOSE[p.kind]) {
      const t = physics.addThing({ size: V(size.x, size.y * 0.96, size.z), material: 'Metal', mass: car ? 1300 : LOOSE[p.kind], position: V(at.x, at.y + 0.02, at.z), rotation: turned, breaks: false, hidden: true })
      t.body.sleep(); t.prop = p; t.settling = physics.time + 0.5; things.push(t); loose.set(p, { body: t.body, off, thing: t })
    } else {
      const f = FAST[p.kind], tree = p.kind === 'tree', half = tree ? Math.min(size.x, 0.36) / 2 : 0
      const c = world.createCollider((tree ? R.ColliderDesc.cylinder(size.y / 2, half) : R.ColliderDesc.cuboid(size.x / 2, size.y / 2, size.z / 2)).setTranslation(at.x, at.y, at.z).setRotation(turned))
      colliders.push(physics.describe(c, { surface: p.surface, size, prop: p, off, strength: f?.[0], mass: f?.[1] }))
    }
  }
  const hear = (name, e) => { if (name === 'topple' && e.info.prop && city.props.includes(e.info.prop)) { loose.set(e.info.prop, { body: e.body, off: e.info.off, fallen: true }) } }
  physics.ears.add(hear)
  const show = (p, on) => { p.object.scale.setScalar(on ? 1 : 1e-4); city.sync(p) }
  const wake = k => {
    const { prop: p } = k, q = p.object.quaternion, [name, color] = paints[Number(/\d+$/.exec(p.model ?? '')?.[0] ?? 0) % paints.length], old = loose.get(p)
    if (!old) return
    // The nose of a parked car on the map points along its x axis.
    const angle = 2 * Math.atan2(q.y, q.w) - Math.PI / 2, o = p.object.position
    physics.remove(old.thing); things.splice(things.indexOf(old.thing), 1); loose.delete(p)
    const car = physics.addCar(cars[name], { position: V(o.x, o.y, o.z), angle, driver: false }), view = look.car(car.spec, { color, detail })
    scene.add(view.group); show(p, false); real.set(car, view); k.done = true
  }
  let turnOf = 0
  return {
    colliders, cars: real,
    update(camera) {
      // A wet street has less grip.
      if (city.weather) physics.water = 0.8 * (city.weather.wet ?? 0)
      const moved = []
      for (const [p, l] of loose) {
        // Far from the player a thing is switched off. Rapier does not call that sleeping.
        if (l.body.isSleeping() || !l.body.isEnabled() ? !moving.delete(p) : !moving.add(p)) continue
        const w = l.thing?.shown, at = w?.position ?? l.body.translation(), q = w?.rotation ?? l.body.rotation(), base = sub(at, turn(axes(q), l.off))
        p.object.position.set(base.x, base.y, base.z); p.object.quaternion.set(q.x, q.y, q.z, q.w); moved.push(p)
      }
      if (moved.length > 2) city.sync(); else for (const p of moved) city.sync(p)
      if (parked.length && !(turnOf++ % 10)) {
        const who = [...physics.cars.filter(c => !c.away && len(c.now.v) > 1).map(c => [c.body.translation(), len(c.now.v)]), ...(physics.focus ? [[physics.focus, 0]] : [])]
        const next = parked.find(k => !k.done && who.some(([p, v]) => len(sub(p, k.at)) < near + v))
        if (next) wake(next)
      }
      for (const [car, view] of real) { if (!physics.cars.includes(car)) { scene.remove(view.group); real.delete(car); continue } if (car.body.isSleeping() && view.settled) continue; view.settled = car.body.isSleeping(); view.update(car); if (camera) view.from(camera.position.distanceTo(view.group.position)) }
    },
    remove() {
      physics.ears.delete(hear)
      if (ground) physics.removeGround(ground)
      for (const c of colliders.splice(0)) physics.forget(c)
      for (const t of things.splice(0)) physics.remove(t)
      for (const l of loose.values()) if (l.fallen) world.removeRigidBody(l.body)
      for (const [car, view] of real) { scene.remove(view.group); physics.remove(car) }
      loose.clear(); real.clear(); parked.length = 0
    }
  }
}
