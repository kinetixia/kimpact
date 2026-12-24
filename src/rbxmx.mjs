// Writes the kit as one Roblox model file. It belongs into ReplicatedStorage and runs from there.
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '')
let n = 0
const item = (cls, props, inside = '') => `<Item class="${cls}" referent="R${n++}"><Properties>${props}</Properties>${inside}</Item>`
const name = s => `<string name="Name">${esc(s)}</string>`, code = s => `<ProtectedString name="Source">${esc(s)}</ProtectedString>`
export const folder = (title, ...inside) => item('Folder', name(title), inside.join(''))
export const module = (title, source) => item('ModuleScript', name(title) + code(source))
/** context: 1 runs on the server, 2 on every player's computer. */
export const script = (title, source, context) => item('Script', `${name(title)}${code(source)}<token name="RunContext">${context}</token>`)
export const text = (title, value) => item('StringValue', `${name(title)}<string name="Value">${esc(value)}</string>`)
export const file = (...items) => `<roblox version="4">${items.join('')}</roblox>\n`
