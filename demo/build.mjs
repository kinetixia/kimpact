// node demo/build.mjs [file]: packs the demo into one page without outside files.
import { build } from 'esbuild'
import { readFileSync, writeFileSync } from 'node:fs'
const here = new URL('.', import.meta.url).pathname, out = process.argv[2] ?? here + 'index.html'
const { outputFiles } = await build({ entryPoints: [here + 'main.js'], bundle: true, minify: true, format: 'esm', write: false, target: 'es2022', logLevel: 'error', ...(process.env.NODE_PATH ? { nodePaths: [process.env.NODE_PATH] } : {}) })
writeFileSync(out, readFileSync(here + 'page.html', 'utf8').replace('/*SCRIPT*/', () => outputFiles[0].text.replaceAll('</script', '<\\/script')))
console.log(out, Math.round(outputFiles[0].text.length / 1024) + ' kB')
