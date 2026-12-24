// Packs the command into dist/, together with the Luau and JavaScript kits it installs.
import { build } from 'esbuild'
import { readFileSync, readdirSync } from 'node:fs'
const root = new URL('..', import.meta.url).pathname, read = (dir, as = dir) => Object.fromEntries(readdirSync(root + dir).filter(f => /\.(luau|js)$/.test(f)).map(f => [as + f, readFileSync(root + dir + f, 'utf8')]))
const files = { KIT: { ...read('kit/'), ...read('roblox/shared/', 'shared/'), ...read('roblox/server/', 'server/'), ...read('roblox/client/', 'client/') }, WEB: read('web/', '') }
await build({
  entryPoints: [root + 'src/cli.mjs'], bundle: true, platform: 'node', format: 'esm', target: 'node20', outfile: root + 'dist/crashsmith.mjs', logLevel: 'error',
  plugins: [{ name: 'files', setup(b) { b.onResolve({ filter: /^crashsmith-files$/ }, () => ({ path: 'files', namespace: 'files' })); b.onLoad({ filter: /.*/, namespace: 'files' }, () => ({ contents: Object.entries(files).map(([k, v]) => `export const ${k} = ${JSON.stringify(v)}`).join('\n'), loader: 'js' })) } }]
})
