import React,{useLayoutEffect,useRef} from 'react';

// Measure the actual formatted text in the current font, rather than guessing digit widths.
// Only the text shrinks: the amount's layout slot, labels and currency controls remain intact.
export function DashboardAmount({value,hero=false,className=''}:{value:string;hero?:boolean;className?:string}){
 const ref=useRef<HTMLElement|null>(null),text=useRef<HTMLSpanElement>(null);
 useLayoutEffect(()=>{
  const slot=ref.current,content=text.current;
  if(!slot||!content)return;
  let active=true;
  const fit=()=>{
   if(!active)return;
   const width=Math.floor(slot.getBoundingClientRect().width)-2;
   if(width<=0)return;
   content.style.fontSize='';
   const natural=Math.max(content.scrollWidth,content.getBoundingClientRect().width);
   if(natural>width){
    const base=parseFloat(getComputedStyle(slot).fontSize);
    content.style.fontSize=Math.max(1,Math.floor(base*(width-1)/natural*10)/10)+'px';
    // Guard against rounding and font-specific shaping at fractional sizes.
    if(Math.max(content.scrollWidth,content.getBoundingClientRect().width)>width){
     content.style.fontSize=Math.max(1,Math.floor(parseFloat(content.style.fontSize)*(width-1)/Math.max(content.scrollWidth,content.getBoundingClientRect().width)*10)/10)+'px';
    }
   }
  };
  fit();
  const observer=typeof ResizeObserver==='undefined'?null:new ResizeObserver(fit);
  observer?.observe(slot);
  window.addEventListener('resize',fit);
  document.fonts?.ready.then(fit);
  document.fonts?.addEventListener('loadingdone',fit);
  return()=>{active=false;observer?.disconnect();window.removeEventListener('resize',fit);document.fonts?.removeEventListener('loadingdone',fit)};
 },[value,hero]);
 const Tag=hero?'strong':'b';
 return <Tag ref={ref as React.Ref<any>} className={'dashboard-fit-amount '+className}><span className="dashboard-amount-text" dir="ltr" ref={text}>{value}</span></Tag>
}
