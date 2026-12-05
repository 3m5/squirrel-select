import { readFileSync, rmSync, writeFileSync } from 'node:fs'
import * as esbuild from 'esbuild'

const { name, version } = JSON.parse(readFileSync('package.json', 'utf8'))
const banner = `/*! ${name} v${version} | MIT | https://github.com/3m5/squirrel-select */`

/** @type {esbuild.BuildOptions} */
export const options = {
  entryPoints: ['src/squirrel-select.css'],
  bundle: true,
  minify: true,
  sourcemap: 'linked',
  outdir: 'dist',
  banner: { css: banner },
  logLevel: 'info',
}

/** @type {esbuild.BuildOptions} */
const script = { minify: true, sourcemap: 'linked', outdir: 'dist', format: 'esm', target: 'es2022', banner: { js: banner }, logLevel: 'info' }

if (import.meta.main) {
  rmSync('dist', { recursive: true, force: true })
  await esbuild.build(options)
  const css = await esbuild.build({ entryPoints: ['src/addon/list.css'], bundle: true, minify: true, write: false })
  // the loader is not bundled, so its import of the skin stays a separate file that only the fallback browsers fetch
  await esbuild.build({ ...script, entryPoints: ['src/fallback/fallback.ts'] })
  await esbuild.build({ ...script, entryPoints: ['src/fallback/fallback-skin.ts'], bundle: true, define: { SQS_LIST_CSS: JSON.stringify(css.outputFiles[0].text.trim()) } })
  writeFileSync('dist/fallback.d.ts', 'export {}\n')
}
