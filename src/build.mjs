// Packs the command into dist/, together with the JavaScript modules it installs.
import { build } from 'esbuild'
import { readFileSync, readdirSync } from 'node:fs'
const root = new URL('..', import.meta.url).pathname, read = (dir, as = dir) => Object.fromEntries(readdirSync(root + dir).filter(f => /\.(js|cs)$/.test(f)).map(f => [as + f, readFileSync(root + dir + f, 'utf8')]))
const files = { WEB: read('web/', ''), CORE: read('engine/core/', ''), GODOT: read('engine/godot/', ''), UNITY: read('engine/unity/', '') }
await build({
  entryPoints: [root + 'src/cli.mjs'], bundle: true, platform: 'node', format: 'esm', target: 'node20', outfile: root + 'dist/kimpact.mjs', logLevel: 'error',
  plugins: [{ name: 'files', setup(b) { b.onResolve({ filter: /^kimpact-files$/ }, () => ({ path: 'files', namespace: 'files' })); b.onLoad({ filter: /.*/, namespace: 'files' }, () => ({ contents: Object.entries(files).map(([k, v]) => `export const ${k} = ${JSON.stringify(v)}`).join('\n'), loader: 'js' })) } }]
})
