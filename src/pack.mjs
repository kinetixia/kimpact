// Bodywork as packed numbers for Roblox: positions in 16 bits, corners as indices, base64 on top.
import { carModel } from '../web/carmodel.js'
import { deriveSpec } from '../web/spec.js'

const LIMIT = 19000, CHUNK = 150000
/** Joins meshes of one material and splits what is too big for one EditableMesh (20,000 triangles). */
export function join(meshes) {
  const by = new Map()
  for (const m of meshes) {
    const q = by.get(m.material) ?? by.set(m.material, { material: m.material, position: [], index: [] }).get(m.material), base = q.position.length / 3
    for (const x of m.position) q.position.push(x)
    for (const i of m.index) q.index.push(i + base)
  }
  const out = []
  for (const q of by.values()) for (let from = 0; from < q.index.length; from += LIMIT * 3) {
    const map = new Map(), position = [], index = q.index.slice(from, from + LIMIT * 3).map(i => { if (!map.has(i)) { map.set(i, position.length / 3); position.push(q.position[i * 3], q.position[i * 3 + 1], q.position[i * 3 + 2]) } return map.get(i) })
    out.push({ material: q.material, position, index })
  }
  return out
}
export function pack(card, detail = 0.4) {
  const model = carModel(deriveSpec(card), { detail }), list = [...join(model.meshes).map(m => [0, m]), ...join(model.wheel).map(m => [1, m])], out = []
  const u16 = n => { const b = Buffer.alloc(2); b.writeUInt16LE(n); out.push(b) }, f32 = n => { const b = Buffer.alloc(4); b.writeFloatLE(n); out.push(b) }
  u16(list.length)
  let triangles = 0
  for (const [wheel, m] of list) {
    const n = m.position.length / 3, lo = [0, 1, 2].map(a => { let x = Infinity; for (let i = a; i < m.position.length; i += 3) x = Math.min(x, m.position[i]); return x }), size = [0, 1, 2].map(a => { let x = -Infinity; for (let i = a; i < m.position.length; i += 3) x = Math.max(x, m.position[i]); return Math.max(x - lo[a], 1e-4) })
    if (n > 65535) throw new Error(`${m.material} has too many points: ${n}`)
    u16(wheel); u16(m.material.length); out.push(Buffer.from(m.material)); lo.forEach(f32); size.forEach(f32); u16(n); u16(m.index.length / 3)
    const p = Buffer.alloc(n * 6), f = Buffer.alloc(m.index.length * 2)
    m.position.forEach((x, i) => p.writeUInt16LE(Math.round(((x - lo[i % 3]) / size[i % 3]) * 65535), i * 2)); m.index.forEach((x, i) => f.writeUInt16LE(x, i * 2))
    out.push(p, f); triangles += (m.index.length / 3) * (wheel ? 4 : 1)
  }
  const text = Buffer.concat(out).toString('base64'), chunks = []
  for (let i = 0; i < text.length; i += CHUNK) chunks.push(text.slice(i, i + CHUNK))
  return { chunks, triangles }
}
