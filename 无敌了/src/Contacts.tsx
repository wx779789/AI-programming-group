import {audio} from './audio/mixer'
import {useState} from 'react'
import {useProfile} from './profile'
import type {Profile} from './content'

function ContactLine({item}:{item:Profile['contacts'][number]}){
  const [notice,set]=useState('')
  const value=item.value.trim(),phone=item.kind==='phone'
  const href=phone?'tel:'+value.replace(/[^+\d]/g,''):item.kind==='email'?'mailto:'+encodeURIComponent(value).replace('%40','@'):item.link
  const text=phone?value.replace(/^(\d{3})(\d{4})(\d{4})$/,'$1 $2 $3'):value
  async function copy(){
    try{await navigator.clipboard.writeText(value);audio.ui('success');set('已复制')}
    catch{set('请长按复制')}
    setTimeout(()=>set(''),1900)
  }
  return <div className="contact-line">
    <small data-edit="5" data-record={item.id} data-prop="icon" className="micro">{item.icon}　{item.label}</small>
    <div><a data-edit="5" data-record={item.id} data-prop="value" href={href||undefined} target={item.kind==='other'?'_blank':undefined} rel="noreferrer">{text}</a>
    <button type="button" aria-label={'复制'+item.label} onClick={copy}>
      <svg width="18" height="18" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.5"><rect x="6" y="6" width="11" height="12" rx="2"/><path d="M4 14H3Q2 14 2 12V4Q2 2 4 2H12Q14 2 14 4"/></svg>
    </button><small role="status">{notice}</small></div>
  </div>
}
export function Contacts(){
  return <div className="contacts">{useProfile().contacts.filter(c=>c.visible&&c.value.trim()).map(c=><ContactLine item={c} key={c.id}/>)}</div>
}
