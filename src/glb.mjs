// Writes models as .glb for Blender, Godot, Unity, Unreal, Roblox Studio and any browser engine.
import { carModel } from '../web/carmodel.js'
import { personModel, BONES } from '../web/person.js'
import { deriveSpec } from '../web/spec.js'

const linear = hex => [1, 3, 5].map(i => (parseInt(hex.slice(i, i + 2), 16) / 255) ** 2.2)
// colour, metal, roughness, alpha, glow
const LOOK = { glass: ['#0b1013', 0, 0.04, 0.7], black: ['#08080a', 0, 0.32], gap: ['#040404', 0, 1], trim: ['#141517', 0, 0.8], bowl: ['#1d2023', 0.7, 0.3], cover: ['#ffffff', 0, 0.02, 0.14], light: ['#ffffff', 0, 0.4, 1, '#eaf3ff'], beam: ['#dfe8ee', 0.7, 0.12], red: ['#4c0407', 0, 0.14], glow: ['#ff2a22', 0, 0.4, 1, '#ff1610'], mesh: ['#050506', 0, 0.7], chrome: ['#d5d8dd', 1, 0.1], plate: ['#ececea', 0, 0.5], eu: ['#123a9c', 0, 0.5], under: ['#060607', 0, 1], cloth: ['#222326', 0, 0.96], rubber: ['#111112', 0, 0.9], groove: ['#030303', 0, 1], alloy: ['#aeb2b7', 0.92, 0.27], disc: ['#74777a', 0.9, 0.42] }

class Glb {
  constructor() { this.bin = []; this.size = 0; this.json = { asset: { version: '2.0', generator: 'crashsmith' }, scene: 0, scenes: [{ nodes: [] }], nodes: [], meshes: [], materials: [], accessors: [], bufferViews: [], buffers: [] }; this.known = new Map() }
  data(array, type, target, bounds) {
    const raw = Buffer.from(array.buffer, array.byteOffset, array.byteLength), pad = (4 - (raw.length % 4)) % 4, width = { SCALAR: 1, VEC3: 3, VEC4: 4, MAT4: 16 }[type], j = this.json
    j.bufferViews.push({ buffer: 0, byteOffset: this.size, byteLength: raw.length, ...(target ? { target } : {}) }); this.bin.push(raw, Buffer.alloc(pad)); this.size += raw.length + pad
    const a = { bufferView: j.bufferViews.length - 1, componentType: array instanceof Float32Array ? 5126 : array instanceof Uint32Array ? 5125 : 5123, count: array.length / width, type }
    if (bounds) { a.min = [Infinity, Infinity, Infinity]; a.max = [-Infinity, -Infinity, -Infinity]; for (let i = 0; i < array.length; i++) { a.min[i % 3] = Math.min(a.min[i % 3], array[i]); a.max[i % 3] = Math.max(a.max[i % 3], array[i]) } }
    return j.accessors.push(a) - 1
  }
  material(name, [color, metal = 0, rough = 0.8, alpha = 1, glow], extra = {}) {
    const key = name + color
    if (!this.known.has(key)) this.known.set(key, this.json.materials.push({ name, pbrMetallicRoughness: { baseColorFactor: [...linear(color), alpha], metallicFactor: metal, roughnessFactor: rough }, ...(alpha < 1 ? { alphaMode: 'BLEND' } : {}), ...(glow ? { emissiveFactor: linear(glow) } : {}), ...extra }) - 1)
    return this.known.get(key)
  }
  mesh(name, m, material, move = [0, 0, 0]) {
    const p = new Float32Array(m.position); for (let i = 0; i < p.length; i++) p[i] += move[i % 3]
    const at = { POSITION: this.data(p, 'VEC3', 34962, true), NORMAL: this.data(new Float32Array(m.normal), 'VEC3', 34962) }
    if (m.shade) { at.COLOR_0 = this.data(new Float32Array(m.shade), 'VEC3', 34962); at.JOINTS_0 = this.data(new Uint16Array(m.bones), 'VEC4', 34962); at.WEIGHTS_0 = this.data(new Float32Array(m.weights), 'VEC4', 34962) }
    return this.json.meshes.push({ name, primitives: [{ attributes: at, indices: this.data(new Uint32Array(m.index), 'SCALAR', 34963), material }] }) - 1
  }
  node(o, root = true) { const i = this.json.nodes.push(o) - 1; if (root) this.json.scenes[0].nodes.push(i); return i }
  toBuffer() {
    this.json.buffers = [{ byteLength: this.size }]
    let head = Buffer.from(JSON.stringify(this.json)); head = Buffer.concat([head, Buffer.alloc((4 - (head.length % 4)) % 4, 32)])
    const u32 = (...n) => { const b = Buffer.alloc(n.length * 4); n.forEach((x, i) => b.writeUInt32LE(x >>> 0, i * 4)); return b }
    return Buffer.concat([u32(0x46546c67, 2, 28 + head.length + this.size, head.length, 0x4e4f534a), head, u32(this.size, 0x004e4942), ...this.bin])
  }
}
/** The origin is on the ground under the centre of mass. Wheels are nodes of their own, named Wheel1 to Wheel4. */
export function carGlb(card, { detail = 1, color = '#8e1b1d' } = {}) {
  const spec = deriveSpec(card), model = carModel(spec, { detail }), g = new Glb(), look = m => g.material(m, m === 'paint' ? [color, 0.45, 0.38] : LOOK[m], m === 'paint' ? { doubleSided: true, extensions: { KHR_materials_clearcoat: { clearcoatFactor: 1, clearcoatRoughnessFactor: 0.03 } } } : m === 'under' ? { doubleSided: true } : {})
  g.json.extensionsUsed = ['KHR_materials_clearcoat']
  const children = model.meshes.map(m => g.node({ name: `${m.name}_${m.material}`, mesh: g.mesh(m.name, m, look(m.material)), translation: [0, spec.comHeight, 0] }, false)), wheel = model.wheel.map(m => [m, g.mesh(m.name, m, look(m.material))])
  let i = 0
  for (const axle of ['front', 'rear']) for (const side of [-1, 1]) children.push(g.node({ name: `Wheel${++i}`, translation: [(side * spec.axles[axle].track) / 2, spec.tire.radius, spec.axles[axle].z], ...(side < 0 ? { rotation: [0, 1, 0, 0] } : {}), children: wheel.map(([m, mesh]) => g.node({ name: `Wheel${i}_${m.material}`, mesh }, false)) }, false))
  g.node({ name: card.name ?? 'Car', children, extras: { tag: 'CrashsmithCar', card } })
  return g.toBuffer()
}
/** A skinned person with the bones LowerTorso, UpperTorso, Head, LeftUpperArm and so on. */
export function personGlb(options = {}) {
  const model = personModel(options), g = new Glb(), h = model.height, ids = [], rough = { cloth: 0.93, skin: 0.52, hair: 0.5, shoe: 0.62, eye: 0.08 }
  for (const [name, up, x, y] of BONES) { const p = up && BONES.find(b => b[0] === up), id = g.node({ name, translation: [(x - (p?.[2] ?? 0)) * h, (y - (p?.[3] ?? 0)) * h, 0] }, false); ids.push(id); if (up) (g.json.nodes[ids[BONES.indexOf(p)]].children ??= []).push(id) }
  const back = new Float32Array(BONES.length * 16)
  BONES.forEach(([, , x, y], i) => back.set([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, -x * h, -y * h, 0, 1], i * 16))
  g.json.skins = [{ joints: ids, skeleton: ids[0], inverseBindMatrices: g.data(back, 'MAT4') }]
  g.json.scenes[0].nodes.push(ids[0])
  for (const [i, m] of model.meshes.entries()) g.node({ name: `${m.name}${i}`, mesh: g.mesh(m.name, m, g.material(m.material + m.color, [m.color, 0, rough[m.material]])), skin: 0 })
  return g.toBuffer()
}
