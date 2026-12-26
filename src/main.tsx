import {UpgradeProvider} from './xhs/Upgrade'
import {fabricReady} from './assets/catalog'
import { createRoot } from 'react-dom/client'
import { App } from './app/App'
import './app/styles.css'

const root=document.getElementById('root')!
const mount=()=>createRoot(root).render(import.meta.env.BUYI_FREE===true?<UpgradeProvider><App /></UpgradeProvider>:<App />)
if(!fabricReady.length)mount()
else void Promise.all(fabricReady).then(mount,error=>{root.textContent=error.message})
