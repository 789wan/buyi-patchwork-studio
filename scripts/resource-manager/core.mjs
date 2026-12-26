import * as fs from 'node:fs/promises'
import path from 'node:path'
import { createHash, randomBytes } from 'node:crypto'
import { spawn } from 'node:child_process'
import { pathToFileURL } from 'node:url'
import ts from 'typescript'
import { buildOffline } from '../build-offline.mjs'

export const MAX_BATCH_BYTES = 64_000_000
const hash = value => createHash('sha256').update(value).digest('hex')
const exists = async file => fs.stat(file).then(() => true, error => { if (error.code === 'ENOENT') return false; throw error })
const clone = value => JSON.parse(JSON.stringify(value))
const fail = message => { throw new Error(message) }
export function inside(root, relative) {
  if (typeof relative !== 'string' || path.isAbsolute(relative) || relative.split(/[\\/]/).includes('..')) fail('资源路径无效。')
  const result = path.resolve(root, relative)
  if (!result.startsWith(path.resolve(root) + path.sep)) fail('资源路径超出项目目录。')
  return result
}
async function atomic(file, data) {
  await fs.mkdir(path.dirname(file), { recursive: true })
  const temp = file + '.tmp-' + randomBytes(5).toString('hex')
  try { await fs.writeFile(temp, data); await fs.rename(temp, file) }
  finally { await fs.unlink(temp).catch(() => {}) }
}
function literal(node) {
  if (ts.isStringLiteral(node) || ts.isNumericLiteral(node)) return ts.isNumericLiteral(node) ? Number(node.text) : node.text
  if (ts.isArrayLiteralExpression(node)) return node.elements.map(literal)
  if (ts.isObjectLiteralExpression(node)) return Object.fromEntries(node.properties.map(p => {
    if (!ts.isPropertyAssignment(p) || !p.name || !('text' in p.name)) fail('手动资源索引包含无法识别的配置，请交给 IT 检查。')
    return [p.name.text, literal(p.initializer)]
  }))
  fail('手动资源索引包含无法识别的配置，请交给 IT 检查。')
}
export async function catalog(root) {
  const manifest = await fs.readFile(inside(root, 'src/resources/manifest.ts'), 'utf8')
  const tree = ts.createSourceFile('manifest.ts', manifest, ts.ScriptTarget.Latest, true)
  const values = new Map()
  const visit = node => {
    if (ts.isVariableDeclaration(node) && ts.isIdentifier(node.name) && ['categories', 'builtinResources'].includes(node.name.text)) values.set(node.name.text, literal(node.initializer))
    ts.forEachChild(node, visit)
  }
  visit(tree)
  const categories = values.get('categories'), builtin = values.get('builtinResources')
  if (!Array.isArray(categories) || !Array.isArray(builtin)) fail('资源索引结构不匹配，请使用完整的新版项目。')
  const raw = await fs.readFile(inside(root, 'src/resources/managed.json'), 'utf8')
  const managed = JSON.parse(raw)
  if (!Array.isArray(managed) || managed.length > 2000) fail('自动资源索引损坏，请从备份恢复。')
  const resources = builtin.map(entry => managed.find(item => item.id === entry.id) ?? entry).concat(managed.filter(entry => !builtin.some(item => item.id === entry.id)))
  if (new Set(resources.map(r => r.id)).size !== resources.length) fail('资源编号重复，请交给 IT 检查索引。')
  const items = []
  for (const entry of resources) {
    let sourceId = entry.sourceId
    const replaceable = entry.dataFormat === 'resource'
    if (replaceable && !sourceId) {
      const relative = 'src/resources/' + entry.dataPath.replace(/^\.\//, '')
      sourceId = JSON.parse(await fs.readFile(inside(root, relative), 'utf8')).id
    }
    items.push({ id: entry.id, name: entry.name, type: entry.type, categoryId: entry.categoryId, replaceable, sourceId })
  }
  return { resources, categories: categories.filter(c => c.id !== 'all'), items, managed, revision: hash(manifest + raw) }
}
function word(value, label) {
  if (typeof value !== 'string' || !value.trim() || value.length > 90 || /[\x00-\x1f]/.test(value)) fail(label + '无效。')
  return value.trim()
}
function png(value, label) {
  if (typeof value !== 'string' || value.length > 4_000_000 || !/^data:image\/png;base64,[A-Za-z0-9+/]+=*$/.test(value)) fail(label + '须为资源包中的内嵌 PNG。')
  const data = Buffer.from(value.slice(22), 'base64')
  if (data.length < 24 || data.subarray(0, 8).toString('hex') !== '89504e470d0a1a0a' || data.subarray(12,16).toString() !== 'IHDR' || [data.readUInt32BE(16), data.readUInt32BE(20)].some(n => n < 1 || n > 2048)) fail(label + '不是有效尺寸的 PNG。')
  return data
}
// The page additionally runs the application's actual parseResource and texture decoder.
// These server checks independently protect the file boundary and portable references.
export function validatePackage(pack) {
  if (!pack || pack.format !== 'buyi-resource' || pack.version !== 1) fail('请选择设计师导出的 .buyi-resource.json 资源包。')
  word(pack.id, '资源编号'); word(pack.name, '资源名称'); word(pack.categoryId, '资源分类')
  if (!['element','pattern'].includes(pack.type) || !Array.isArray(pack.tags) || pack.tags.length > 24 || pack.tags.some(t => typeof t !== 'string' || t.length > 40)) fail('资源类型或标签无效。')
  if (Buffer.byteLength(JSON.stringify(pack)) > 31_000_000) fail('单个资源包超过 31 MB。')
  png(pack.thumbnail, '封面')
  const template = pack.template, p = template?.project
  if (!template || template.format !== 'patchwork-template' || ![1,2].includes(template.templateVersion) || !p || !Number.isInteger(p.schemaVersion) || p.schemaVersion < 1 || p.schemaVersion > 7) fail('包内模板或工程版本不受支持。')
  if (!template.bounds || ['x','y','width','height'].some(k => !Number.isFinite(template.bounds[k])) || template.bounds.width <= 0 || template.bounds.height <= 0) fail('模板范围无效。')
  if (template.preview) png(template.preview, '模板预览')
  for (const [key, max] of [['layers',100],['motifs',100],['textiles',24],['groups',100]]) {
    const list = p[key] ?? (key === 'groups' ? [] : undefined)
    if (!Array.isArray(list) || list.length > max || new Set(list.map(x => x?.id)).size !== list.length || list.some(x => !x || typeof x.id !== 'string')) fail('模板的图层或资源列表无效。')
  }
  if (!p.layers.length) fail('资源中没有可编辑图层。')
  const textiles = new Set(p.textiles.map(t => t.id)), motifs = new Set(p.motifs.map(m => m.id)), groups = new Map((p.groups ?? []).map(g => [g.id,g]))
  for (const textile of p.textiles) png(textile.tile, '布料图片')
  const vector = value => { if (typeof value !== 'string' || !value.trim() || value.length > 48000 || !/^[MmLlHhVvCcSsQqTtAaZz0-9eE+.,\s-]+$/.test(value)) fail('矢量路径无效。') }
  for (const motif of p.motifs) vector(motif.path)
  for (const layer of p.layers) {
    if (layer.motifId && !motifs.has(layer.motifId)) fail('图层缺少矢量素材。')
    if (layer.geometry) vector(layer.geometry.path)
    if (layer.groupId && !groups.has(layer.groupId)) fail('图层编组引用无效。')
    for (const fabric of [layer.fabric, ...Object.values(layer.modeSettings ?? {}).map(s => s?.fabric)].filter(Boolean)) if (!textiles.has(fabric.textileId)) fail('图层缺少布料依赖。')
    const t = layer.transform
    if (!t || ['x','y','scale','angle'].some(k => !Number.isFinite(t[k])) || t.scale <= 0) fail('图层变换无效。')
  }
  for (const group of groups.values()) {
    const seen = new Set([group.id]); let parent = group.parentId
    while (parent) { if (!groups.has(parent) || seen.has(parent)) fail('编组包含错误引用或循环。'); seen.add(parent); parent = groups.get(parent).parentId }
  }
  if (!Array.isArray(template.dependencies?.textileIds) || template.dependencies.textileIds.some(id => !textiles.has(id))) fail('模板布料依赖无效。')
  return pack
}
export function planBatch(current, rows) {
  if (!Array.isArray(rows) || !rows.length || rows.length > 20) fail('每批请选择 1—20 个资源包。')
  const targets = new Set(), sources = new Set(), result = []
  for (const row of rows) {
    const pack = clone(validatePackage(row.pack)), name = word(row.name, '显示名称'), type = row.type, categoryId = row.categoryId
    if (!['element','pattern'].includes(type) || !current.categories.some(c => c.id === categoryId)) fail('请选择有效的类型和分类。')
    if (sources.has(pack.id)) fail('同一来源的资源包在本批重复，请移除重复项。')
    sources.add(pack.id)
    let id
    const existing = row.targetId && current.items.find(item => item.id === row.targetId)
    if (row.targetId && (!existing || !existing.replaceable)) fail('只能更新通过资源包入库的条目；旧版样例请改名后另存新资源。')
    if (existing) id = existing.id
    else {
      if (current.items.some(item => item.type === type && item.name === name)) fail('已有同名条目「' + name + '」，请选择更新已有资源，或修改名称后新建。')
      id = 'resource-' + hash(pack.id).slice(0,16)
      if (current.items.some(item => item.id === id)) id += '-' + randomBytes(4).toString('hex')
    }
    if (!/^[A-Za-z0-9_-]{1,90}$/.test(id) || targets.has(id) || result.some(r => r.entry.type === type && r.entry.name === name)) fail('本批存在重复资源，请检查更新目标和名称。')
    targets.add(id)
    const conflict = current.items.find(item => item.id !== id && item.name === name && item.type === type)
    if (conflict) fail('显示名称「' + name + '」与另一个资源重复，请先改名。')
    pack.name = name; pack.type = type; pack.categoryId = categoryId
    pack.template.name = name; pack.template.categoryId = categoryId
    const stem = './packages/managed-' + id
    result.push({ pack, cover: png(pack.thumbnail, '封面'), action: existing ? '更新' : '新增', entry: {
      id, name, type, categoryId, dataFormat:'resource', dataPath:stem + '.buyi-resource.json', thumbnailPath:stem + '.png', sourceId:pack.id,
    } })
  }
  return result
}
export async function runBuild(root, stage, log, signal) {
  const run = (file, args) => new Promise((resolve,reject) => {
    const child = spawn(process.execPath, [inside(root,file), ...args], {cwd:root, windowsHide:true, signal, stdio:['ignore','pipe','pipe']})
    child.stdout.on('data', data => log(data.toString())); child.stderr.on('data', data => log(data.toString()))
    child.once('error',reject); child.once('close',code => code === 0 ? resolve() : reject(new Error('构建检查未通过（退出码 ' + code + '）。')))
  })
  log('正在检查类型…'); await run('node_modules/typescript/bin/tsc',['--noEmit'])
  log('正在构建应用…'); await run('node_modules/vite/bin/vite.js',['build','--outDir',stage,'--emptyOutDir'])
  if (signal?.aborted) fail('操作已取消。')
  log('正在生成普通版和设计师版…'); await buildOffline(pathToFileURL(stage + path.sep))
}
export function createPublisher(root, {build = runBuild} = {}) {
  root = path.resolve(root)
  const control = inside(root,'.resource-tool'), active = inside(root,'.resource-tool/active.json'), lock = inside(root,'.resource-tool/update.lock')
  let busy = false, recoveryError
  const restore = async journal => {
    if (journal.root !== root || !/^\d+-[a-f0-9]+$/.test(journal.id)) fail('备份记录不属于当前项目。')
    const base = inside(root,'.resource-backups/' + journal.id + '/files')
    for (const entry of [...journal.files].reverse()) {
      if (!/^(src\/resources\/(managed\.json|packages\/managed-[\w-]+\.(buyi-resource\.json|png))|dist\/.+|patchwork-studio\.html|designer-studio\.html|THIRD_PARTY_NOTICES\.txt)$/.test(entry.relative)) fail('备份中包含不允许恢复的路径。')
      const dest = inside(root, entry.relative)
      if (entry.existed) await atomic(dest, await fs.readFile(inside(base, entry.relative)))
      else await fs.unlink(dest).catch(error => { if (error.code !== 'ENOENT') throw error })
    }
    await fs.unlink(active).catch(error => { if (error.code !== 'ENOENT') throw error })
  }
  const recover = async () => {
    if (await exists(lock)) {
      const owner=JSON.parse(await fs.readFile(lock,'utf8'))
      if (!Number.isInteger(owner.pid) || owner.pid<=0) fail('工具锁记录无效，请交给 IT 检查 .resource-tool。')
      let alive=true
      try { process.kill(owner.pid,0) } catch(error) { if(error.code==='ESRCH') alive=false; else if(error.code!=='EPERM') throw error }
      if (alive) return false
      await fs.unlink(lock)
    }
    if (!(await exists(active))) return false
    try { await restore(JSON.parse(await fs.readFile(active,'utf8'))); recoveryError=undefined; return true }
    catch (error) { recoveryError=error; throw new Error('上次中断的更新无法自动恢复，请保留 .resource-backups 并联系 IT：' + error.message) }
  }
  const publish = async ({rows,revision}, log = () => {}, signal, refreshOnly=false) => {
    if (busy) fail('已有更新正在进行，请等待完成。')
    busy=true
    let journal, committed=false, ownLock=false
    try {
      if (recoveryError) fail('存在未恢复的更新，请重新打开工具先恢复备份。')
      await fs.mkdir(control,{recursive:true})
      try { await fs.writeFile(lock,JSON.stringify({pid:process.pid}),{flag:'wx'}); ownLock=true }
      catch(error) { if(error.code==='EEXIST') fail('另一个入库工具正在更新，请等待它完成后再试。'); throw error }
      if (await exists(active)) fail('存在未恢复的更新，请重新打开工具先恢复备份。')
      const current=await catalog(root)
      if (revision !== current.revision) fail('资源库已发生变化，请刷新页面并重新确认。')
      const plan=refreshOnly?[]:planBatch(current,rows), id=Date.now() + '-' + randomBytes(5).toString('hex')
      const backup=inside(root,'.resource-backups/' + id), stage=inside(root,'.resource-tool/staging/' + id)
      await fs.mkdir(stage,{recursive:true}); await fs.mkdir(backup,{recursive:true})
      journal={version:1,id,root,files:[]}
      const checkpoint = async () => { await atomic(path.join(backup,'journal.json'),JSON.stringify(journal,null,2)); await atomic(active,JSON.stringify(journal,null,2)) }
      const remember = async relative => {
        if (journal.files.some(item => item.relative===relative)) return
        const file=inside(root,relative), existed=await exists(file)
        if (existed) { const dest=inside(path.join(backup,'files'),relative); await fs.mkdir(path.dirname(dest),{recursive:true}); await fs.copyFile(file,dest) }
        journal.files.push({relative,existed}); await checkpoint()
      }
      await fs.mkdir(control,{recursive:true}); await checkpoint()
      log('正在备份并整理 ' + plan.length + ' 个资源…')
      let managed=[...current.managed]
      for (const item of plan) {
        const data='src/resources/' + item.entry.dataPath.slice(2), cover='src/resources/' + item.entry.thumbnailPath.slice(2)
        await remember(data); await atomic(inside(root,data),JSON.stringify(item.pack,null,2)+'\n')
        await remember(cover); await atomic(inside(root,cover),item.cover)
        managed=managed.filter(entry => entry.id !== item.entry.id); managed.push(item.entry)
      }
      if(managed.length>2000) fail('自动资源库已达到 2000 项，请联系 IT 整理后再更新。')
      if(!refreshOnly){await remember('src/resources/managed.json'); await atomic(inside(root,'src/resources/managed.json'),JSON.stringify(managed,null,2)+'\n')}
      await build(root,stage,log,signal)
      if (signal?.aborted) fail('操作已取消。')
      for (const name of ['index.html','patchwork-studio.html','designer-studio.html','THIRD_PARTY_NOTICES.txt']) if (!(await exists(path.join(stage,name)))) fail('构建结果不完整，未替换应用。')
      const walk = async (directory,prefix='') => {
        const files=[]
        for (const entry of await fs.readdir(directory,{withFileTypes:true})) {
          const relative=prefix+entry.name
          if (entry.isDirectory()) files.push(...await walk(path.join(directory,entry.name),relative+'/'))
          else if (entry.isFile()) files.push(relative)
          else fail('构建目录包含不支持的文件。')
        }
        return files
      }
      const releases=(await walk(stage)).map(file => ({from:path.join(stage,file),to:'dist/'+file}))
      for (const name of ['patchwork-studio.html','designer-studio.html','THIRD_PARTY_NOTICES.txt']) releases.push({from:path.join(stage,name),to:name})
      // Snapshot every release destination before the first release file is replaced.
      for (const entry of releases) await remember(entry.to)
      log('构建已通过，正在更新应用文件…')
      for (const entry of releases) await atomic(inside(root,entry.to),await fs.readFile(entry.from))
      await atomic(path.join(backup,'result.json'),JSON.stringify({date:new Date().toISOString(),items:plan.map(p=>({action:p.action,...p.entry}))},null,2))
      await fs.unlink(active); committed=true
      return {count:plan.length,items:plan.map(p=>({action:p.action,name:p.entry.name,type:p.entry.type,categoryId:p.entry.categoryId})),backup,application:inside(root,'patchwork-studio.html'),designer:inside(root,'designer-studio.html'),dist:inside(root,'dist')}
    } catch (error) {
      if (journal && !committed) {
        log('更新未完成，正在恢复原来的资源和应用…')
        try { await restore(journal) }
        catch (restoreError) { recoveryError=restoreError; throw new Error('自动恢复未完成，请勿继续更新。备份位于 .resource-backups/' + journal.id + '。原因：' + restoreError.message) }
        throw new Error('更新失败，已恢复原来的资源和应用。原因：' + error.message)
      }
      throw error
    } finally { if(ownLock) await fs.unlink(lock).catch(()=>{}); busy=false }
  }
  return {publish,recover,refresh:revision=>publish({revision},undefined,undefined,true),get busy(){return busy}}
}
