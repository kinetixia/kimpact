// Writes a data sheet as a Luau module.
const word = /^[A-Za-z_]\w*$/
const value = (v, tab) => Array.isArray(v) ? `{ ${v.map(x => value(x, tab)).join(', ')} }` : v && typeof v === 'object' ? `{\n${Object.entries(v).map(([k, x]) => `${tab}\t${word.test(k) ? k : `[${JSON.stringify(k)}]`} = ${value(x, tab + '\t')},\n`).join('')}${tab}}` : typeof v === 'string' ? `"${v.replace(/[\\"]/g, '\\$&').replace(/[\n\r]/g, ' ')}"` : typeof v === 'number' && Number.isFinite(v) || typeof v === 'boolean' ? String(v) : 'nil'
export const luau = (card, note = '') => `${note}return ${value(card, '')}\n`
