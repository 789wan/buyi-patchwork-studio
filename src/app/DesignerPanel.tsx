import { useEffect, useRef, useState } from 'react'
import { newId, PRESENTATION_MODES, PRESENTATION_NAMES, type Project, type PresentationMode } from '../editor/model'
import { switchPresentation } from '../editor/presentation'
import { createTemplate, parseTemplate, saveTemplate, templatePreview, type PatternTemplate } from '../io/template'
import { loadProjectTiles } from '../io/project'
import { exportResource, exportResourceSvg, loadResources, parseResource, resourceFromSvg,
  storeResources, thumbnailFromFile, type DesignerResource } from '../io/designer'
import { listCategories } from '../resources/library'
import type { Tiles } from '../render/draw'
import { layerBounds } from '../editor/groups'

export function DesignerPanel({ project, selected, tiles, onAdd, onSvg, onError, onNotice }: {
  project: Project; selected: string[]; tiles: Tiles
  onAdd: (template: PatternTemplate) => void
  onSvg: () => void
  onError: (error: unknown) => void
  onNotice: (message: string) => void
}) {
  const [resources, setResources] = useState<DesignerResource[]>([])
  const [editing, setEditing] = useState<DesignerResource>()
  const [type, setType] = useState<'element' | 'pattern'>('element')
  const [name, setName] = useState('')
  const [category, setCategory] = useState('basic')
  const [tags, setTags] = useState('')
  const [defaultMode, setDefaultMode] = useState<PresentationMode | ''>('')
  const [previewMode, setPreviewMode] = useState<PresentationMode | ''>('')
  const [background, setBackground] = useState(false)
  const [replacement, setReplacement] = useState(false)
  const [customThumbnail, setCustomThumbnail] = useState('')
  const [preview, setPreview] = useState('')
  const [filter, setFilter] = useState('all')
  const [kind, setKind] = useState('all')
  const [busy, setBusy] = useState(false)
  const input = useRef<HTMLInputElement>(null)
  const imageInput = useRef<HTMLInputElement>(null)
  const mounted = useRef(true)
  const previewVersion = useRef(0)
  const [ready, setReady] = useState(false)
  useEffect(() => {
    mounted.current = true
    try { setResources(loadResources()); setReady(true) } catch (error) { onError(error) }
    return () => { mounted.current = false; previewVersion.current++ }
  }, [])

  function design() {
    const template = editing && !replacement ? structuredClone(editing.template)
      : createTemplate(project, selected.length ? selected : type === 'pattern' ? project.layers.map(layer => layer.id) : [], name.trim() || '未命名资源', category)
    template.name = name.trim() || '未命名资源'
    template.categoryId = category
    if (defaultMode) template.project.layers = template.project.layers.map(layer => switchPresentation(layer, defaultMode, template.project.textiles))
    // Include margins for any stored mode before validating or exporting the template.
    return template
  }
  async function thumbnail(template: PatternTemplate, mode = previewMode) {
    const view = structuredClone(template)
    if (mode) view.project.layers = view.project.layers.map(layer => switchPresentation(layer, mode, view.project.textiles))
    view.bounds = layerBounds(view.project)
    const loaded = await loadProjectTiles(view.project)
    return templatePreview(view, new Map([...tiles, ...loaded]), background ? project : undefined)
  }
  async function showPreview() {
    const version = ++previewVersion.current
    try {
      const result = await thumbnail(design())
      if (mounted.current && version === previewVersion.current) setPreview(result)
    } catch (error) { if (mounted.current) onError(error) }
  }
  function persist(next: DesignerResource[]) {
    if (!ready) throw new Error('本地资源库未成功读取，请先检查或备份原有本地数据。')
    storeResources(next)
    setResources(next)
  }
  async function save() {
    setBusy(true)
    try {
      if (!name.trim()) throw new Error('请填写资源名称。')
      const template = design()
      template.bounds = layerBounds(template.project)
      template.preview = ''
      const image = customThumbnail || await thumbnail(template, '')
      const resource = parseResource(JSON.stringify({ format: 'buyi-resource', version: 1,
        id: editing?.id ?? newId(), type, name: name.trim(), categoryId: category,
        tags: tags.split(/[,，]/).map(tag => tag.trim()).filter(Boolean), thumbnail: image, template }))
      if (!mounted.current) return
      persist([...resources.filter(item => item.id !== resource.id), resource])
      setEditing(resource); setReplacement(false); setPreview(resource.thumbnail)
      onNotice('原创资源已保存到本地资源库')
    } catch (error) { if (mounted.current) onError(error) }
    finally { if (mounted.current) setBusy(false) }
  }
  async function importFile(file?: File) {
    if (!file) return
    setBusy(true)
    try {
      if (file.size > 31_000_000) throw new Error('资源文件太大。')
      const text = await file.text()
      let resource: DesignerResource | undefined
      let template: PatternTemplate | undefined
      if (/\.svg$/i.test(file.name)) {
        resource = resourceFromSvg(text)
        if (!resource) throw new Error('普通 SVG 请使用「导入原创 SVG 到画布」，完成编辑后保存。')
      } else {
        const raw = JSON.parse(text)
        if (raw?.format === 'buyi-resource') resource = parseResource(text)
        else template = parseTemplate(text)
      }
      if (resource) {
        await loadProjectTiles(resource.template.project)
        const image = new Image()
        image.src = resource.thumbnail
        await image.decode()
        resource = { ...resource, id: newId() }
        if (!mounted.current) return
        persist([...resources, resource])
        onNotice('资源包已导入本地资源库')
      } else if (template && mounted.current) onAdd(template)
    } catch (error) { if (mounted.current) onError(error) }
    finally { if (mounted.current) setBusy(false) }
  }
  function edit(resource: DesignerResource) {
    setEditing(resource); setType(resource.type); setName(resource.name); setCategory(resource.categoryId)
    setTags(resource.tags.join(', ')); setCustomThumbnail(resource.thumbnail); setPreview(resource.thumbnail)
    setDefaultMode(''); setPreviewMode(''); setReplacement(false)
  }
  const categories = listCategories().filter(item => item.id !== 'all')
  return <div className="designer-panel">
    <p className="quiet">本地制作与测试，资源保存在当前浏览器。通过资源包导出备份。</p>
    <button className="tool import-button" onClick={onSvg}>导入原创 SVG 到画布</button>
    <button className="tool import-button" disabled={busy} onClick={() => input.current?.click()}>导入模板或资源包</button>
    <input ref={input} hidden type="file" accept=".json,.svg" onChange={event => { void importFile(event.target.files?.[0]); event.target.value = '' }} />
    <h3>{editing ? '编辑原创资源' : '保存原创资源'}</h3>
    <label>资源类型<select aria-label="资源类型" value={type} onChange={event => setType(event.target.value as typeof type)}>
      <option value="element">素材</option><option value="pattern">图案</option></select></label>
    <label>资源名称<input aria-label="资源名称" value={name} maxLength={90} onChange={event => setName(event.target.value)} /></label>
    <label>资源分类<select aria-label="资源分类" value={category} onChange={event => setCategory(event.target.value)}>
      {categories.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
    <label>资源标签<input aria-label="资源标签" placeholder="用逗号分隔" value={tags} onChange={event => setTags(event.target.value)} /></label>
    <p className="quiet">默认布料、针迹及各模式参数取自设计。素材使用选中对象，图案未选择时使用整个设计。</p>
    {editing && <label><input type="checkbox" checked={replacement} onChange={event => { setReplacement(event.target.checked); setCustomThumbnail('') }} />以当前设计替换内容</label>}
    <label>默认表现形式<select aria-label="默认表现形式" value={defaultMode} onChange={event => setDefaultMode(event.target.value as typeof defaultMode)}>
      <option value="">保留各元素设置</option>{PRESENTATION_MODES.map(mode => <option key={mode} value={mode}>{PRESENTATION_NAMES[mode]}</option>)}</select></label>
    <label><input type="checkbox" checked={background} onChange={event => { setBackground(event.target.checked); setCustomThumbnail('') }} />缩略图使用当前底布</label>
    <label>预览形式<select aria-label="预览形式" value={previewMode} onChange={event => setPreviewMode(event.target.value as typeof previewMode)}>
      <option value="">按保存设置</option>{PRESENTATION_MODES.map(mode => <option key={mode} value={mode}>{PRESENTATION_NAMES[mode]}</option>)}</select></label>
    <div className="designer-actions">
      <button className="tool" onClick={() => void showPreview()}>预览实际效果</button>
      <button className="tool" onClick={() => imageInput.current?.click()}>上传缩略图</button>
      <button className="tool" onClick={() => { setCustomThumbnail(''); void showPreview() }}>使用自动缩略图</button>
    </div>
    <input ref={imageInput} type="file" hidden accept="image/png,image/webp,.png,.webp" onChange={async event => {
      const file = event.target.files?.[0]; event.target.value = ''
      if (!file) return
      try { const image = await thumbnailFromFile(file); if (mounted.current) { setCustomThumbnail(image); setPreview(image) } } catch (error) { onError(error) }
    }} />
    {preview && <img className="designer-preview" src={preview} alt="原创资源预览" />}
    <button className="tool import-button" disabled={busy || !ready} onClick={() => void save()}>{type === 'element' ? '保存为素材' : '保存为图案'}</button>
    {editing && <button className="tool" onClick={() => { setEditing(undefined); setName(''); setCustomThumbnail(''); setPreview(''); setReplacement(false); setDefaultMode('') }}>新建资源记录</button>}
    <h3>本地资源库</h3>
    <label>浏览类型<select aria-label="浏览类型" value={kind} onChange={event => setKind(event.target.value)}>
      <option value="all">全部</option><option value="element">素材</option><option value="pattern">图案</option></select></label>
    <label>浏览分类<select aria-label="浏览分类" value={filter} onChange={event => setFilter(event.target.value)}>
      {listCategories().map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
    {resources.filter(item => (kind === 'all' || item.type === kind) && (filter === 'all' || item.categoryId === filter)).map(resource =>
      <article className="designer-resource" key={resource.id}>
        <button type="button" className="pattern-card" aria-label={`测试添加 ${resource.name}`} onClick={() => onAdd(resource.template)}>
          <img src={resource.thumbnail} alt="" /><span>{resource.name}</span>
          <small>{categories.find(category => category.id === resource.categoryId)?.name ?? resource.categoryId} · {resource.type === 'element' ? '素材' : '图案'}</small>
        </button>
        <p className="quiet">{resource.tags.join(' · ')}</p>
        <div className="designer-actions">
          <button className="tool" onClick={() => edit(resource)}>编辑资料</button>
          <button className="tool" onClick={() => exportResource(resource)}>导出资源包</button>
          <button className="tool" onClick={() => saveTemplate({ ...resource.template, preview: resource.thumbnail })}>导出模板</button>
          {resource.type === 'element' && <button className="tool" onClick={() => exportResourceSvg(resource)}>导出素材 SVG</button>}
          <button className="tool" onClick={() => {
            try { persist(resources.filter(item => item.id !== resource.id)); if (editing?.id === resource.id) { setEditing(undefined); setPreview(''); setCustomThumbnail('') } }
            catch (error) { onError(error) }
          }}>删除本地资源</button>
        </div>
      </article>)}
    {!resources.length && <p className="quiet">尚未保存本地原创资源。</p>}
  </div>
}
