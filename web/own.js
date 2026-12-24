// Your own models with the physics of kimpact: a car from a .glb that dents, a character from a .glb
// that walks, falls and gets up again.
//   const view = new OwnCarView(look, gltf.scene, car.spec)          front: '+z' (default), '-z', '+x', '-x'
//   const body = new OwnPersonView(THREE, SkeletonUtils.clone(gltf.scene), { height: person.height })
import { CarView, posed } from './three.js'
import { BONES } from './person.js'

const WHEEL = /wheel|tire|tyre|\brim|felg|ko[lł][oa]/i, NOT = /steering|kierownic|arch|well|nadkol/i, REAR = /brake.?light|tail.?light|rear.?light|stop.?light|lamp.*(rear|back|tail)/i
const named = (o, top, r) => { for (let p = o; p && p !== top; p = p.parent) if (NOT.test(p.name)) return false; else if (r.test(p.name)) return true; return false }

/** Bakes a model into the axes of the car: nose along -z, origin at the centre of mass, wheels apart. */
function bake(T, object, spec, front, wheels) {
  const M = new T.Matrix4(), v = new T.Vector3(), parts = [], box = new T.Box3(), turn = { '-z': 0, '+z': Math.PI, '+x': Math.PI / 2, '-x': -Math.PI / 2 }[front]
  if (turn === undefined) throw new Error("front has to be '+z', '-z', '+x' or '-x'")
  object.updateWorldMatrix(true, true)
  const back = new T.Matrix4().makeRotationY(turn).multiply(object.matrixWorld.clone().invert())
  object.traverse(o => {
    if (!o.isMesh || !o.geometry?.attributes.position) return
    M.multiplyMatrices(back, o.matrixWorld)
    const from = o.geometry, g = new T.BufferGeometry(), p = from.attributes.position, n = from.attributes.normal, P = new Float32Array(p.count * 3), N = new Float32Array(p.count * 3), Q = new T.Matrix3().getNormalMatrix(M)
    for (let i = 0; i < p.count; i++) { box.expandByPoint(v.fromBufferAttribute(p, i).applyMatrix4(M)); v.toArray(P, i * 3); if (n) v.fromBufferAttribute(n, i).applyMatrix3(Q).normalize().toArray(N, i * 3) }
    g.setAttribute('position', new T.BufferAttribute(P, 3)); g.setAttribute('normal', new T.BufferAttribute(N, 3))
    for (const k of ['uv', 'uv1', 'color']) if (from.attributes[k]) g.setAttribute(k, from.attributes[k])
    if (from.index) g.setIndex(from.index)
    for (const q of from.groups) g.addGroup(q.start, q.count, q.materialIndex)
    if (!n) g.computeVertexNormals()
    // A mirrored part would show its inside.
    if (M.determinant() < 0) { const l = g.index ? Array.from(g.index.array) : Array.from({ length: p.count }, (_, i) => i); for (let i = 0; i + 2 < l.length; i += 3) [l[i], l[i + 1]] = [l[i + 1], l[i]]; g.setIndex(l) }
    parts.push({ mesh: o, geometry: g, wheel: wheels ? wheels.some(w => w === o || w === o.name || named(o, object, new RegExp(`^${String(w.name ?? w).replace(/[^\w]/g, '.')}$`))) : named(o, object, WHEEL) })
  })
  if (!parts.length) throw new Error('This model has no meshes')
  const size = box.getSize(new T.Vector3()), mid = box.getCenter(new T.Vector3()), k = spec.card.length / size.z, c = spec.crush
  // The middle of the car lies behind the centre of mass by half of what the tail is longer.
  const to = new T.Matrix4().makeTranslation(0, -spec.comHeight, (c.tail - c.nose) / 2).multiply(new T.Matrix4().makeScale(k, k, k)).multiply(new T.Matrix4().makeTranslation(-mid.x, -box.min.y, -mid.z))
  const corner = [0, 1, 2, 3].map(() => ({ parts: [], box: new T.Box3() })), body = []
  for (const p of parts) {
    p.geometry.attributes.position.applyMatrix4(to); p.geometry.computeBoundingBox()
    const b = p.geometry.boundingBox, m = b.getCenter(new T.Vector3()), s = b.getSize(new T.Vector3())
    // One mesh that holds two or four wheels cannot turn, so it stays with the body.
    if (p.wheel && s.x < spec.card.width * 0.6 && s.z < spec.card.length * 0.4) { const q = corner[(m.z > 0 ? 2 : 0) + (m.x > 0 ? 1 : 0)]; q.parts.push(p); q.box.union(b) } else body.push(p)
  }
  const whole = corner.every(q => q.parts.length)
  if (!whole) body.push(...corner.flatMap(q => q.parts))
  return { body, scale: k, corner: whole ? corner.map(q => { const m = q.box.getCenter(new T.Vector3()); for (const p of q.parts) p.geometry.translate(-m.x, -m.y, -m.z); return { ...q, at: m, radius: (q.box.max.y - q.box.min.y) / 2 } }) : null }
}

/** A car model of your own on a kimpact car. `wheelsTurn` is false when no four separate wheels were found. */
export class OwnCarView extends CarView {
  constructor(look, object, spec, { front = '+z', wheels = null } = {}) {
    super(look, spec, null, null)
    const T = look.T, all = (look.own ??= new Map()), key = object.uuid + front + spec.card.name
    if (!all.has(key)) all.set(key, bake(T, object, spec, front, wheels))
    const m = all.get(key), mesh = p => { const x = new T.Mesh(p.geometry, p.mesh.material); x.name = p.mesh.name; x.castShadow = x.receiveShadow = true; return x }
    for (const p of m.body) { const x = mesh(p); this.group.add(x); this.body.push({ mesh: x, material: [].concat(p.mesh.material)[0].name, rest: p.geometry, keep: true }) }
    this.wheelsTurn = !!m.corner
    ;(m.corner ?? [0, 1, 2, 3].map(() => null)).forEach((q, i) => {
      const turn = new T.Group(), roll = new T.Group(), side = i % 2 ? 1 : -1
      // The base class turns the wheels on the left around, these are already drawn for their side.
      const mirror = new T.Group(); mirror.rotation.y = side < 0 ? Math.PI : 0
      if (q) { turn.position.set(q.at.x, 0, q.at.z); for (const p of q.parts) mirror.add(mesh(p)) }
      roll.add(mirror); turn.add(roll); this.group.add(turn); this.wheels.push({ turn, roll, side, lift: q ? q.radius - spec.tire.radius : 0 })
    })
    const lamp = this.body.find(b => REAR.test(b.material + ' ' + b.mesh.name) && b.mesh.material.emissive)
    if (lamp) { lamp.mesh.material = lamp.mesh.material.clone(); if (!lamp.mesh.material.emissive.getHex()) lamp.mesh.material.emissive.set('#ff1610'); this.lamps.rear = lamp.mesh.material }
  }
  from() {}
}

// How the usual tools call the bones (Mixamo, Blender, VRM, Unreal, 3ds Max), without prefixes and signs.
const L = (...n) => ['Left', 'Right'].map(s => n.flatMap(k => [s.toLowerCase() + k, s[0].toLowerCase() + k, k + s[0].toLowerCase(), k + s.toLowerCase()]))
const pairs = { UpperArm: L('arm', 'upperarm', 'uparm'), LowerArm: L('forearm', 'lowerarm', 'loarm'), Hand: L('hand', 'wrist'), UpperLeg: L('upleg', 'upperleg', 'thigh'), LowerLeg: L('leg', 'lowerleg', 'shin', 'calf'), Foot: L('foot', 'ankle') }
const NAMES = { LowerTorso: ['hips', 'pelvis', 'hip', 'chips'], UpperTorso: ['spine2', 'upperchest', 'cupperchest', 'spine3', 'spine03', 'chest', 'cchest', 'spine02', 'spine002', 'spine003', 'spine1', 'spine01', 'spine001', 'torso', 'spine'], Head: ['head', 'chead'], ...Object.fromEntries(Object.entries(pairs).flatMap(([k, [l, r]]) => [['Left' + k, l], ['Right' + k, r]])) }
const plain = n => n.toLowerCase().replace(/mixamorig\d*|bip0*\d+|^def|^j_?bip_?(?=[lrc]_)|^armature/g, '').replace(/[^a-z0-9]/g, '')
/** Which bone of a skeleton is which part of the body: { Head: Bone, ... }. */
export function findBones(object, own = {}) {
  const all = [], out = {}
  object.traverse(o => { if (o.isBone) all.push(o) })
  for (const [part, names] of Object.entries(NAMES)) {
    out[part] = own[part] ? all.find(b => b === own[part] || b.name === own[part]) : null
    for (const n of names) out[part] ??= all.find(b => plain(b.name) === n)
  }
  return out
}
const NEXT = { UpperArm: 'LowerArm', LowerArm: 'Hand', UpperLeg: 'LowerLeg', LowerLeg: 'Foot' }

/**
 * A rigged character of your own. animate: a function ({ person, speed, dt }) that plays your own walking
 * clips. Then kimpact only takes over while the person falls, lies and gets up. bones: { Head: 'name' } for
 * names that are not recognised. Give every person an own copy of the model (SkeletonUtils.clone).
 */
export class OwnPersonView {
  constructor(THREE, object, { height = 1.76, animate = null, bones = {} } = {}) {
    const T = (this.T = THREE)
    Object.assign(this, { height, animate, object, time: Math.random() * 9, last: null, floor: false })
    this.group = new T.Group(); this.inner = new T.Group(); this.group.add(this.inner); this.inner.add(object)
    object.traverse(o => { if (o.isSkinnedMesh) { o.skeleton.pose(); o.frustumCulled = false } if (o.isMesh) o.castShadow = o.receiveShadow = true })
    this.map = findBones(object, bones)
    this.missing = BONES.map(b => b[0]).filter(n => !this.map[n] && !n.endsWith('Hand') && !n.endsWith('Foot'))
    if (this.missing.length) throw new Error(`These bones were not found: ${this.missing.join(', ')}. Name them: { bones: { ${this.missing[0]}: 'name in the model' } }`)
    this.inner.updateMatrixWorld(true)
    const spot = b => b.getWorldPosition(new T.Vector3()), box = new T.Box3().setFromObject(object, true)
    // glTF characters look along +z, kimpact along -z.
    this.flip = new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 1, 0), spot(this.map.LeftUpperArm).x > spot(this.map.RightUpperArm).x ? Math.PI : 0)
    this.scale = height / Math.max(0.01, box.max.y - box.min.y); this.inner.scale.setScalar(this.scale); this.inner.position.y = -box.min.y * this.scale
    this.low = box.min.y
    this.order = []; const part = new Map(Object.entries(this.map).filter(e => e[1]).map(([n, b]) => [b, n])), root = this.map.LowerTorso
    root.traverse(b => {
      const name = part.get(b), e = { bone: b, local: b.quaternion.clone(), name, spin: null }
      if (name) {
        const w = b.getWorldQuaternion(new T.Quaternion()), k = name.replace(/^(Left|Right)/, ''), side = name.slice(0, name.length - k.length), next = this.map[side + (NEXT[k] ?? '')], a = new T.Quaternion()
        // From the pose of the model, often arms out, to arms down.
        if (NEXT[k] && next) a.setFromUnitVectors(spot(next).sub(spot(b)).normalize().applyQuaternion(this.flip), new T.Vector3(0, -1, 0))
        else if (k === 'Hand') a.copy(this.order.find(q => q.name === side + 'LowerArm')?.align ?? a)
        e.align = a; e.spin = a.clone().multiply(this.flip).multiply(w)
      }
      this.order.push(e)
    })
    this.tall = (spot(root).y - box.min.y) * this.scale
    this.tmp = [new T.Quaternion(), new T.Quaternion(), new T.Vector3(), new T.Matrix4()]
  }
  /** Poses the skeleton from kimpact's own bones. */
  set(bones, foot, angle) {
    const [q, up, p, M] = this.tmp, T = this.T, g = this.group
    g.position.set(foot.x, foot.y, foot.z); g.quaternion.setFromAxisAngle(p.set(0, 1, 0), angle).multiply(this.flip); g.updateMatrixWorld(true)
    const world = new Map(), hip = bones.LowerTorso, root = this.order[0].bone
    p.set(0, this.tall - 0.545 * this.height, 0).applyQuaternion(q.set(hip.q.x, hip.q.y, hip.q.z, hip.q.w)); p.x += hip.p.x; p.y += hip.p.y; p.z += hip.p.z
    root.position.copy(p.applyMatrix4(M.copy(root.parent.matrixWorld).invert())); root.parent.getWorldQuaternion(up); world.set(root.parent, up.clone())
    for (const e of this.order) {
      const parent = world.get(e.bone.parent) ?? up, b = e.name && bones[e.name]
      if (b) { const w = q.set(b.q.x, b.q.y, b.q.z, b.q.w).clone().multiply(e.spin); e.bone.quaternion.copy(parent).invert().multiply(w); world.set(e.bone, w) } else { e.bone.quaternion.copy(e.local); world.set(e.bone, parent.clone().multiply(e.local)) }
    }
  }
  update(person, dt = 1 / 60) {
    const w = person.shown?.position ?? person.walker.translation(), foot = { x: w.x, y: w.y - this.height / 2, z: w.z }, v = person.gait.velocity
    if (this.animate && !person.down && !(person.rising > 0 && this.floor)) {
      if (this.posed) { for (const e of this.order) e.bone.quaternion.copy(e.local); this.posed = this.floor = false }
      this.group.position.set(foot.x, foot.y, foot.z); this.group.quaternion.setFromAxisAngle(this.tmp[2].set(0, 1, 0), person.angle).multiply(this.flip)
      this.animate({ person, speed: Math.hypot(v.x, v.z), dt }); return
    }
    this.posed = true
    const bones = posed(this, person, dt)
    this.set(bones, person.down ? { ...bones.LowerTorso.p } : foot, person.down ? 0 : person.angle)
  }
  from() {}
}
