// Vectors are plain { x, y, z } objects, the same shape three.js and Rapier use.
export const V = (x = 0, y = 0, z = 0) => ({ x, y, z })
export const add = (a, b) => V(a.x + b.x, a.y + b.y, a.z + b.z)
export const sub = (a, b) => V(a.x - b.x, a.y - b.y, a.z - b.z)
export const mul = (a, k) => V(a.x * k, a.y * k, a.z * k)
export const dot = (a, b) => a.x * b.x + a.y * b.y + a.z * b.z
export const cross = (a, b) => V(a.y * b.z - a.z * b.y, a.z * b.x - a.x * b.z, a.x * b.y - a.y * b.x)
export const len = a => Math.sqrt(a.x * a.x + a.y * a.y + a.z * a.z)
export const unit = a => mul(a, 1 / len(a))
export const clamp = (v, lo, hi) => Math.min(Math.max(v, lo), hi)
/** l in the axes of a body, as a vector in the world. */
export const turn = (b, l) => V(b.x.x * l.x + b.y.x * l.y + b.z.x * l.z, b.x.y * l.x + b.y.y * l.y + b.z.y * l.z, b.x.z * l.x + b.y.z * l.y + b.z.z * l.z)
