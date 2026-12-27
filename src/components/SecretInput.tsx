import {useEffect,useRef,useState,type InputHTMLAttributes} from 'react'
import {createRoot} from 'react-dom/client'
import {Eye,EyeOff} from 'lucide-react'

export function SecretInput({ar,style,...props}:Omit<InputHTMLAttributes<HTMLInputElement>,'type'> & {ar:boolean}){
  const [shown,show]=useState(false)
  const input=useRef<HTMLInputElement>(null)
  const label=shown?(ar?'إخفاء المحتوى':'Hide value'):(ar?'إظهار المحتوى':'Show value')
  useEffect(()=>{
    const hide=()=>show(false)
    const form=input.current?.form
    form?.addEventListener('submit',hide)
    form?.addEventListener('reset',hide)
    document.addEventListener('visibilitychange',hide)
    return ()=>{
      form?.removeEventListener('submit',hide)
      form?.removeEventListener('reset',hide)
      document.removeEventListener('visibilitychange',hide)
    }
  },[])
  return <span dir={ar?'rtl':'ltr'} style={{display:'inline-flex',position:'relative',width:'100%',minWidth:0,...style}}
    onBlur={event=>{if(!event.currentTarget.contains(event.relatedTarget))show(false)}}>
    <input {...props} ref={input} data-secret="" type={shown?'text':'password'} spellCheck={false} autoCapitalize="none" autoCorrect="off"
      style={{width:'100%',minWidth:0,boxSizing:'border-box',[ar?'paddingLeft':'paddingRight']:44}}/>
    <button type="button" title={label} aria-label={label} disabled={props.disabled}
      onMouseDown={e=>e.preventDefault()} onClick={()=>{input.current?.focus({preventScroll:true});show(v=>!v)}}
      style={{position:'absolute',insetInlineEnd:3,top:'50%',transform:'translateY(-50%)',display:'grid',placeItems:'center',width:36,height:34,border:0,borderRadius:8,background:'transparent',color:'var(--primary)',cursor:'pointer',padding:0}}>
      {shown?<EyeOff aria-hidden size={18}/>:<Eye aria-hidden size={18}/>}
    </button>
  </span>
}

export function requestSecret(message:string,ar:boolean){
  return new Promise<string|null>(resolve=>{
    const dialog=document.createElement('dialog')
    dialog.dir=ar?'rtl':'ltr'
    dialog.className='card'
    dialog.style.cssText='width:min(92vw,390px);margin:auto;position:fixed'
    document.body.append(dialog)
    const root=createRoot(dialog)
    let result:string|null=null
    dialog.onclose=()=>{root.unmount();dialog.remove();resolve(result)}
    root.render(<form onSubmit={e=>{
      e.preventDefault()
      result=String(new FormData(e.currentTarget).get('secret')||'')
      dialog.close()
    }}>
      <label>{message}<SecretInput ar={ar} name="secret" autoFocus required className="input" autoComplete="off"/></label>
      <div style={{display:'flex',gap:8,marginTop:12}}>
        <button className="btn btn-primary">{ar?'تأكيد':'Confirm'}</button>
        <button className="btn" type="button" onClick={()=>dialog.close()}>{ar?'إلغاء':'Cancel'}</button>
      </div>
    </form>)
    dialog.showModal()
  })
}
