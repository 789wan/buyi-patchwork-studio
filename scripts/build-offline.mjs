import { readFile, writeFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { resolve } from 'node:path'

const root = new URL('../', import.meta.url)
export async function buildOffline(dist = new URL('dist/', root)) {
const fromDist = (resource) => readFile(new URL(resource.replace(/^\//, ''), dist), 'utf8')
const text = await fromDist('index.html')
const script = /<script\s+type="module"[^>]*\ssrc="([^"]+)"[^>]*><\/script>/.exec(text)
const style = /<link\s+rel="stylesheet"[^>]*\shref="([^"]+)"[^>]*>/.exec(text)
if (!script || !style || /rel="modulepreload"/.test(text)) throw new Error('预期 Vite 输出单个脚本与样式文件。')

const packages = [
  ['fabric', 'LICENSE'],
  ['react', 'LICENSE'],
  ['react-dom', 'LICENSE'],
  ['scheduler', 'LICENSE'],
  ['vite', 'LICENSE.md'],
  ['typescript', 'LICENSE.txt'],
]
const packagedNotices = await Promise.all(packages.map(async ([name, filename]) => {
  const directory = new URL(`node_modules/${name}/`, root)
  const metadata = JSON.parse(await readFile(new URL('package.json', directory), 'utf8'))
  const license = await readFile(new URL(filename, directory), 'utf8')
  return `=== ${name} ${metadata.version} · ${metadata.license} ===\n${license.trim()}`
}))
const clipper = await readFile(new URL('licenses/clipper-lib.txt', root), 'utf8')
const notices = [...packagedNotices, clipper.trim()].join('\n\n')

const [code, css] = await Promise.all([fromDist(script[1]), fromDist(style[1])])
const safeCode = code.replace(/<\/script/gi, '<\\/script')
const safeNotices = notices.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
const offline = text.replace(script[0], '').replace(style[0], () => `<style>\n${css}\n</style>`)
  .replace('</body>', () => `<script type="module">\n${safeCode}\n</script>\n<template id="software-notices">${safeNotices}</template>\n</body>`)
await writeFile(new URL('patchwork-studio.html', dist), offline)
await writeFile(new URL('designer-studio.html', dist), offline.replace('<head>', '<head><script>location.hash="designer"</script>'))
await writeFile(new URL('THIRD_PARTY_NOTICES.txt', dist), `${notices}\n`)
console.log('Offline app: dist/patchwork-studio.html')

}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) await buildOffline()
