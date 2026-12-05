import React,{useEffect,useState,type ReactNode} from 'react';
import {getCurrentWindow} from '@tauri-apps/api/window';
import './windows-frame.css';

const resizeEdges=['North','South','West','East','NorthWest','NorthEast','SouthWest','SouthEast'] as const;
const isWindowsNative=()=>('__TAURI_INTERNALS__' in window&&/Windows/i.test(navigator.userAgent));

/** Keep the native titlebar unless the host grants custom chrome permission.
 * This also keeps old installed clients and browser/Android builds untouched. */
export function WindowsFrame({children}:{children:ReactNode}){
 const [active,setActive]=useState(false),[maximized,setMaximized]=useState(false);
 const [focused,setFocused]=useState(true);
 useEffect(()=>{
  if(!isWindowsNative())return;
  let disposed=false;
  const host=getCurrentWindow();
  const refresh=()=>{void host.isMaximized().then(value=>{if(!disposed)setMaximized(value)}).catch(()=>{})};
  const focus=()=>{setFocused(true);refresh()},blur=()=>setFocused(false);
  void host.setDecorations(false).then(()=>{
   if(disposed){void host.setDecorations(true).catch(()=>{});return}
   document.documentElement.classList.add('moneybox-windows-frame');
   setActive(true);refresh();
  }).catch(()=>{/* Native frame remains available on older binaries. */});
  window.addEventListener('resize',refresh);window.addEventListener('focus',focus);window.addEventListener('blur',blur);
  return()=>{disposed=true;window.removeEventListener('resize',refresh);window.removeEventListener('focus',focus);window.removeEventListener('blur',blur);document.documentElement.classList.remove('moneybox-windows-frame');void host.setDecorations(true).catch(()=>{})};
 },[]);
 const act=(fn:()=>Promise<unknown>)=>{void fn().catch(error=>console.warn('Window control failed',error))};
 const toggle=()=>act(async()=>{const host=getCurrentWindow();await host.toggleMaximize();setMaximized(await host.isMaximized())});
 return <>
  {active&&<>
   <div className="mbx-titlebar" dir="ltr" data-focused={focused} role="group" aria-label="کنترل پنجره">
    <div className="mbx-titlebar-drag" data-tauri-drag-region>
     <img src="/moneybox-windows.svg" alt="" draggable={false}/><span>MONEYBOX</span>
    </div>
    <div className="mbx-window-controls">
     <button type="button" aria-label="کوچک کردن پنجره" title="کوچک کردن" onClick={()=>act(()=>getCurrentWindow().minimize())}><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3 8h10"/></svg></button>
     <button type="button" aria-label={maximized?'بازگرداندن اندازه پنجره':'بزرگ کردن پنجره'} title={maximized?'بازگرداندن اندازه':'بزرگ کردن'} onClick={toggle}><svg viewBox="0 0 16 16" aria-hidden="true">{maximized?<><path d="M6 3h7v7M3 6h7v7H3z"/></>:<rect x="3.5" y="3.5" width="9" height="9" rx=".7"/>}</svg></button>
     <button type="button" className="mbx-window-close" aria-label="بستن پنجره" title="بستن" onClick={()=>act(()=>getCurrentWindow().close())}><svg viewBox="0 0 16 16" aria-hidden="true"><path d="m3.5 3.5 9 9m0-9-9 9"/></svg></button>
    </div>
   </div>
   {!maximized&&resizeEdges.map(edge=><div key={edge} aria-hidden="true" className={'mbx-resize mbx-resize-'+edge} onMouseDown={event=>{if(event.button===0){event.preventDefault();act(()=>getCurrentWindow().startResizeDragging(edge))}}}/>)}
  </>}
  {children}
 </>;
}
