import { useEffect, useState } from 'react'
import { Download } from 'lucide-react'

type Prompt = Event & {prompt():Promise<void>}
let pending: Prompt | undefined
let installed = false
window.addEventListener('beforeinstallprompt', event => {
  event.preventDefault()
  pending = event as Prompt
})
window.addEventListener('appinstalled', () => {installed = true; pending = undefined})

export function InstallApp({lang}:{lang:string}) {
  const [hidden,hide] = useState(installed || matchMedia('(display-mode: standalone)').matches ||
    !!(navigator as Navigator & {standalone?:boolean}).standalone)
  const [open,show] = useState(false)
  useEffect(() => {
    const done = () => hide(true)
    window.addEventListener('appinstalled',done)
    return () => window.removeEventListener('appinstalled',done)
  },[])
  if(hidden) return null
  const ar = lang==='ar'
  const apple = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform==='MacIntel' && navigator.maxTouchPoints>1)
  const mobile = /Android/.test(navigator.userAgent)
  async function install(){
    const event = pending
    if(!event) return show(!open)
    pending = undefined
    try {await event.prompt()} catch {show(true)}
  }
  return <div>
    <button type="button" className="nav-item" aria-expanded={open} onClick={install}>
      <span className="nav-item-main"><Download size={18}/>{ar?'تثبيت التطبيق':'Install app'}</span>
    </button>
    {open && <p role="status" style={{margin:'4px 10px',lineHeight:1.6}}>
      {apple ? ar?'افتح الموقع في Safari، اضغط مشاركة ثم إضافة إلى الشاشة الرئيسية. فعّل فتح كتطبيق ويب إذا ظهر، واضغط إضافة.':'In Safari choose Share → Add to Home Screen. Enable Open as Web App if shown, then tap Add.'
      : mobile ? ar?'من قائمة Chrome اختار إضافة إلى الشاشة الرئيسية ثم تثبيت.':'In Chrome choose Add to Home screen → Install.'
      : ar?'افتح الموقع في Edge أو Chrome واختار رمز التثبيت بشريط العنوان إذا متاح.':'In Edge or Chrome use the install icon in the address bar if available.'}
    </p>}
  </div>
}
