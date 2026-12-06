import React,{useEffect,useId,useRef,useState} from 'react';
import {createPortal} from 'react-dom';
import {Check} from 'lucide-react';
import {Capacitor} from '@capacitor/core';
import './anchored-select.css';

type Choice={index:number;label:string;disabled:boolean;group:string;selected:boolean};
type Popup={choices:Choice[];left:number;top:number;width:number;height:number;above:boolean;dir:'rtl'|'ltr'};
/** Native select remains the form control and accessibility/validation source.
 * Pointer/keyboard activation opens a themed, viewport-anchored menu. */
// On touch mobile OSes, use the platform's actual select picker exclusively.
// Do not attach any custom pointer, click or keyboard popup handlers to it.
// Tauri Windows and desktop browsers retain the SERVERBOX-style anchored menu.
function usesNativePicker(){
 if(typeof window==='undefined')return false;
 if('__TAURI_INTERNALS__' in window)return false;
 const platform=Capacitor.getPlatform();
 if(platform==='android'||platform==='ios')return true;
 const ua=navigator.userAgent||'';
 return /Android|iPhone|iPad|iPod|Mobile/i.test(ua)||(/Macintosh|MacIntel/i.test(ua+' '+navigator.platform)&&navigator.maxTouchPoints>1);
}
export function AnchoredSelect(props:React.SelectHTMLAttributes<HTMLSelectElement>){
 if(usesNativePicker()||props.multiple||Number(props.size)>1)return <select {...props} className={((props.className||'')+' anchored-select').trim()} data-select-mode="native"/>;
 return <DesktopAnchoredSelect {...props}/>;
}
function DesktopAnchoredSelect(props:React.SelectHTMLAttributes<HTMLSelectElement>){
 const control=useRef<HTMLSelectElement>(null),menu=useRef<HTMLDivElement>(null);
 const id=useId(),[popup,setPopup]=useState<Popup|null>(null),[active,setActive]=useState(-1);
 const close=(restore=false)=>{setPopup(null);if(restore)control.current?.focus({preventScroll:true})};
 const open=()=>{
  const el=control.current;if(!el||el.disabled||el.multiple||el.size>1)return;
  const choices=Array.from(el.options).map((o,index)=>({index,label:o.label||o.text,disabled:o.disabled||(o.parentElement?.tagName==='OPTGROUP'&&(o.parentElement as HTMLOptGroupElement).disabled),group:o.parentElement?.tagName==='OPTGROUP'?(o.parentElement as HTMLOptGroupElement).label:'',selected:o.selected}));
  const r=el.getBoundingClientRect(),vw=document.documentElement.clientWidth,vh=window.innerHeight;
  const width=Math.min(vw-16,Math.max(r.width,Math.min(210,vw-16))),below=vh-r.bottom-12,above=r.top-12;
  const useAbove=below<Math.min(180,choices.length*48)&&above>below;
  const height=Math.max(48,Math.min(300,useAbove?above:below));
  const dir=getComputedStyle(el).direction==='ltr'?'ltr':'rtl';
  const left=Math.max(8,Math.min(vw-width-8,dir==='rtl'?r.right-width:r.left));
  setActive(choices.find(c=>c.selected&&!c.disabled)?.index??choices.find(c=>!c.disabled)?.index??-1);
  setPopup({choices,left,top:useAbove?r.top-4:r.bottom+4,width,height,above:useAbove,dir});
 };
 const choose=(index:number)=>{
  const el=control.current;if(!el||el.options[index]?.disabled)return;
  // Dispatch the same bubbling change event as the native control.
  if(el.selectedIndex!==index){el.selectedIndex=index;el.dispatchEvent(new Event('change',{bubbles:true}))}
  close(true);
 };
 useEffect(()=>{
  if(!popup)return;
  const dismiss=(e:PointerEvent)=>{if(!control.current?.contains(e.target as Node)&&!menu.current?.contains(e.target as Node))close()};
  const scroll=(e:Event)=>{if(!menu.current?.contains(e.target as Node))close()};
  const resize=()=>close();
  document.addEventListener('pointerdown',dismiss,true);document.addEventListener('scroll',scroll,true);window.addEventListener('resize',resize);
  return()=>{document.removeEventListener('pointerdown',dismiss,true);document.removeEventListener('scroll',scroll,true);window.removeEventListener('resize',resize)};
 },[popup]);
 useEffect(()=>{if(popup&&active>=0){const item=menu.current?.querySelector<HTMLButtonElement>('[data-index="'+active+'"]');item?.focus({preventScroll:true});item?.scrollIntoView({block:'nearest'})}},[popup,active]);
 const nativeOnly=false;
 const keys=(e:React.KeyboardEvent)=>{
  if(!popup)return;
  const choices=popup.choices.filter(c=>!c.disabled),i=choices.findIndex(c=>c.index===active);
  if(e.key==='Escape'){e.preventDefault();e.stopPropagation();close(true)}
  else if(e.key==='Tab'){close(true)}
  else if(['ArrowDown','ArrowUp','Home','End'].includes(e.key)){e.preventDefault();const next=e.key==='Home'?0:e.key==='End'?choices.length-1:e.key==='ArrowDown'?Math.min(choices.length-1,i+1):Math.max(0,i-1);if(choices[next])setActive(choices[next].index)}
  else if(e.key==='Enter'||e.key===' '){e.preventDefault();if(active>=0)choose(active)}
  else if(e.key.length===1&&!e.ctrlKey&&!e.metaKey){const next=choices.slice(i+1).concat(choices.slice(0,i+1)).find(c=>c.label.toLocaleLowerCase().startsWith(e.key.toLocaleLowerCase()));if(next)setActive(next.index)}
 };
 return <><select {...props} ref={control} className={((props.className||'')+' anchored-select').trim()} data-select-mode="anchored" data-open={!!popup} aria-expanded={!!popup} aria-controls={popup?id:undefined} onPointerDown={e=>{props.onPointerDown?.(e);if(nativeOnly||e.defaultPrevented||e.button!==0)return;e.preventDefault();if(popup)close(true);else open()}} onMouseDown={e=>{props.onMouseDown?.(e);if(!nativeOnly)e.preventDefault()}} onClick={e=>{props.onClick?.(e);if(!nativeOnly)e.preventDefault()}} onKeyDown={e=>{props.onKeyDown?.(e);if(nativeOnly||e.defaultPrevented)return;if(['Enter',' ','ArrowDown','ArrowUp'].includes(e.key)){e.preventDefault();open()}}}/>{popup&&createPortal(<div ref={menu} id={id} className="anchored-select-menu" dir={popup.dir} role="listbox" aria-label={props['aria-label']||'گزینه‌ها'} style={{left:popup.left,top:popup.top,width:popup.width,maxHeight:popup.height,transform:popup.above?'translateY(-100%)':undefined}} onKeyDown={keys}>{popup.choices.map((c,i)=><React.Fragment key={c.index}>{c.group&&c.group!==popup.choices[i-1]?.group&&<div className="anchored-select-group">{c.group}</div>}<button type="button" role="option" aria-selected={c.selected} data-index={c.index} disabled={c.disabled} tabIndex={c.index===active?0:-1} onClick={()=>choose(c.index)} className="anchored-select-option"><span>{c.label}</span>{c.selected&&<Check size={16}/>}</button></React.Fragment>)}</div>,document.body)}</>;
}
