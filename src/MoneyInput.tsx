import React,{useLayoutEffect,useRef} from 'react';

const ungroup=(s:string)=>s.replace(/[,٬\s]/g,'').replace(/[۰-۹]/g,c=>String(c.charCodeAt(0)-1776)).replace(/[٠-٩]/g,c=>String(c.charCodeAt(0)-1632));
const group=(s:string)=>/^-?\d+$/.test(s)?s.replace(/\B(?=(\d{3})+(?!\d))/g,'٬'):s;

// Group integer money for display only. Never round a large value via Number.
export function MoneyInput({value,onValue,required}:{value:string,onValue:(raw:string)=>void,required?:boolean}){
 const input=useRef<HTMLInputElement>(null),cursor=useRef<number|null>(null);
 const display=group(ungroup(value));
 useLayoutEffect(()=>{
  if(cursor.current===null||!input.current)return;
  let pos=0,remaining=cursor.current;
  while(pos<display.length&&remaining>0)if(display[pos++]!=='٬')remaining--;
  input.current.setSelectionRange(pos,pos);
  cursor.current=null;
 });
 return <input ref={input} inputMode="numeric" required={required} value={display}
  onKeyDown={e=>{
   const field=e.currentTarget,pos=field.selectionStart;
   if(pos===null||pos!==field.selectionEnd||e.altKey||e.ctrlKey||e.metaKey)return;
   if(e.key==='Backspace'&&display[pos-1]==='٬')field.setSelectionRange(pos-1,pos-1);
   if(e.key==='Delete'&&display[pos]==='٬')field.setSelectionRange(pos+1,pos+1);
  }}
  onChange={e=>{
   const field=e.currentTarget;
   cursor.current=ungroup(field.value.slice(0,field.selectionStart??field.value.length)).length;
   onValue(ungroup(field.value));
  }}/>;
}
