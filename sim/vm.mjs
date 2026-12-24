// Runs the kit's Luau in the official Luau VM, compiled to WebAssembly. It has no files, no network
// and no process access. The module is the one playermind and rocore ship.
import { brotliDecompressSync } from 'node:zlib'

export function openVm(packed, megabytes = 256) {
  let memory
  const view = () => new DataView(memory.buffer), none = () => 0
  const module = new WebAssembly.Module(brotliDecompressSync(packed))
  const e = new WebAssembly.Instance(module, {
    env: { emscripten_notify_memory_growth() {} },
    wasi_snapshot_preview1: {
      fd_write: () => 8, fd_close: none, environ_get: none,
      environ_sizes_get(count, size) { view().setUint32(count, 0, true); view().setUint32(size, 0, true); return 0 },
      clock_time_get(_id, _precision, out) { view().setBigUint64(out, BigInt(Math.round(performance.now() * 1e6)), true); return 0 }
    }
  }).exports
  memory = e.memory
  e._initialize()
  if (e.vm_open(megabytes)) throw new Error('The Luau VM did not start.')
  const put = b => { const at = e.vm_alloc(b.length + 1), to = new Uint8Array(memory.buffer, at, b.length + 1); to.set(b); to[b.length] = 0; return at }
  return (name, code, arg = '') => {
    const s = Buffer.from(code), a = Buffer.from(arg), status = e.vm_run(put(Buffer.from('=' + name)), put(s), s.length, put(a), a.length)
    const out = Buffer.from(memory.buffer, e.vm_result(), e.vm_result_size()).toString()
    if (status) throw new Error(out)
    return out
  }
}

// Modules find each other through script.Parent, as they do in Roblox.
export function workshop(packed, modules, before = '') {
  const run = openVm(packed)
  run('loader', `local made, code = {}, {}
local parent = setmetatable({}, { __index = function(_, name) return name end })
_G.CS = { code = code, load = function(name)
  if made[name] == nil then made[name] = code[name]({ Parent = parent, Name = name }, _G.CS.load) end
  return made[name]
end }`.replaceAll('_G.CS', 'CS'))
  if (before) run('roblox', before)
  for (const [name, source] of Object.entries(modules)) run(name, `CS.code.${name} = function(script, require) ${source.replace(/^(?:--![^\n]*\n)+/, m => '\n'.repeat(m.split('\n').length - 1))}\nend`)
  return (body, arg) => JSON.parse(run('job', `local arg = host.decode((...)) local load = CS.load\n${body}`, JSON.stringify(arg ?? null)) || 'null')
}
