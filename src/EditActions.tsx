import React from 'react';
export function EditActions({editing,busy,label,onCancel,onRemove}:{editing:boolean,busy:boolean,label:string,onCancel?:()=>void,onRemove?:()=>void}){
 return <div className={'editor-actions'+(editing?' is-editing':'')}><button className="primary" disabled={busy}>{editing?'ذخیره تغییرات':label}</button>{editing&&<button type="button" className="ghost" data-tone="neutral" disabled={busy} onClick={onCancel}>انصراف</button>}{editing&&onRemove&&<button type="button" className="ghost negative editor-delete" data-tone="danger" disabled={busy} onClick={onRemove}>حذف</button>}</div>
}
