import {useUpgrade} from '../xhs/Upgrade'
import {upgradeCatalog} from '../xhs/upgradeCatalog'
import { useState } from 'react'
import type { Motif, Textile } from '../editor/model'
import { listCategories, listResources, resourceMotif, resourceThumbnail } from '../resources/library'
import type { Resource, ResourceType } from '../resources/types'
import { MotifThumbnail, Tool } from './Controls'

export function PatternCard({ resource, onAdd }: { resource: Resource; onAdd: () => void }) {
  const category = listCategories().find(item => item.id === resource.categoryId)
  return <button type="button" className="pattern-card" aria-label={`添加图案 ${resource.name}`} onClick={onAdd}>
    <img src={resourceThumbnail(resource)} alt="" />
    <span>{resource.name}</span>
    <small>{category?.name}</small>
  </button>
}

export function InspirationPanel({ textiles, onAddMotif, onAddLetters, onImport, onPattern, onImportPattern, onImportTemplate }: {
  textiles: Textile[]
  onAddMotif: (motif: Motif) => void
  onAddLetters: (value: string) => boolean
  onImport: () => void
  onPattern: (resource: Resource) => void
  onImportPattern: () => void
  onImportTemplate: () => void
}) {
  const [tab, setTab] = useState<ResourceType>('element')
  const [selectedCategories, setSelectedCategories] = useState({ element: 'all', pattern: 'all' })
  const [text, setText] = useState('')
  const categoryId = selectedCategories[tab]
  const items = listResources(tab, categoryId)
  const upgrade=useUpgrade()
  const previews=import.meta.env.BUYI_FREE===true?upgradeCatalog.previews.filter(r=>r.type===tab&&(categoryId==='all'||r.categoryId===categoryId)):[]
  return <>
    <div className="asset-tabs" role="tablist" aria-label="灵感类型">
      <button type="button" role="tab" id="elements-tab" aria-selected={tab === 'element'} aria-pressed={tab === 'element'}
        aria-controls="inspiration-content" onClick={() => setTab('element')}>素材</button>
      <button type="button" role="tab" id="patterns-tab" aria-selected={tab === 'pattern'} aria-pressed={tab === 'pattern'}
        aria-controls="inspiration-content" onClick={() => setTab('pattern')}>图案</button>
    </div>
    <div className="resource-categories" aria-label={tab === 'element' ? '素材分类' : '图案分类'}>
      {listCategories().map(category => <button key={category.id} type="button" aria-pressed={categoryId === category.id}
        onClick={() => setSelectedCategories(current => ({ ...current, [tab]: category.id }))}>{category.name}</button>)}
    </div>
    <div id="inspiration-content" role="tabpanel" aria-labelledby={tab === 'element' ? 'elements-tab' : 'patterns-tab'}>
      {tab === 'element' && categoryId === 'letters' && <div className="letter-panel">
        <form onSubmit={event => {
          event.preventDefault()
          if (onAddLetters(text)) setText('')
        }}>
          <input aria-label="英文字母" placeholder="例如 HELLO" maxLength={24} value={text} onChange={event => setText(event.currentTarget.value)} />
          <button type="submit" className="tool">添加</button>
        </form>
      </div>}
      {items.length > 0 ? <div className="motif-grid">
        {items.map(resource => {
          if (tab === 'pattern') return <PatternCard key={resource.id} resource={resource} onAdd={() => onPattern(resource)} />
          const motif = resourceMotif(resource)
          return <button key={resource.id} className="motif-button" type="button" aria-label={`添加${resource.name}`}
            onClick={() => resource.dataFormat === 'resource' ? onPattern(resource)
              : resource.letter ? onAddLetters(resource.letter) : motif && onAddMotif(motif)}>
            {motif ? <MotifThumbnail motif={motif} textile={textiles.find(textile => textile.id === resource.textileId)} />
              : <img className="motif-svg" src={resourceThumbnail(resource)} alt="" />}
            <span>{resource.name}</span>
          </button>
        })}
      </div> : !previews.length && <p className="quiet resource-empty" role="status">{tab === 'pattern' ? '暂无图案案例' : '此分类暂无素材'}</p>}
      {!!previews.length && <section className="pro-preview-section" aria-label="高级专属内容">
        <div className="pro-preview-heading"><h3>高级专属 <span className="pro-mark">PRO</span></h3><button type="button" onClick={()=>upgrade.open()}>查看高级版</button></div>
        <div className="motif-grid">
          {previews.map(item=><button type="button" className="pro-preview-card" key={item.id} aria-label={item.name+' · 高级版'} onClick={()=>upgrade.open(item.name)}>
            <span className="pro-preview-image">{item.cover?<img src={item.cover} alt=""/>:<span className="pro-preview-placeholder">✧</span>}<span className="pro-mark">PRO</span></span>
            <span>{item.name}</span><small>高级版可编辑</small>
          </button>)}
        </div>
      </section>}
    </div>
    {import.meta.env.MODE !== 'xhs' && tab === 'element' && <Tool icon="upload" label="导入 SVG" onClick={onImport} className="import-button" showLabel />}
    {import.meta.env.MODE !== 'xhs' && tab === 'pattern' && <>
      <Tool icon="upload" label="导入完整 SVG 图案" onClick={onImportPattern} className="import-button" showLabel />
      <Tool icon="folder" label="导入图案模板 JSON" onClick={onImportTemplate} className="import-button" showLabel />
    </>}
  </>
}
