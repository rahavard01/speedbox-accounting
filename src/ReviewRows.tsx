import React,{ReactNode} from 'react';
type Tone='ok'|'neutral'|'info'|'warn'|'bad';
export function Badge({children,tone='neutral'}:{children:ReactNode,tone?:Tone}){
 return <span className="mb-badge" data-state={tone}>{children}</span>
}
export function ListHead({labels}:{labels:string[]}){
 return <div role="row" className="mb-head">{labels.map(t=><span key={t} role="columnheader">{t}</span>)}</div>
}
type RowProps={title:ReactNode,icon?:ReactNode,subtitle?:ReactNode,detail?:ReactNode,when:ReactNode,amount:ReactNode,status:ReactNode,actions:ReactNode,id?:string,source?:string}
export function ReviewRow({title,icon,subtitle,detail,when,amount,status,actions,id,source}:RowProps){
 return <div className="mb-line" role="row" id={id} data-reminder-source={source}>
  <div role="cell" className="mb-title">{icon}<div><b>{title}</b>{subtitle&&<small>{subtitle}</small>}</div></div>
  <div role="cell" className="mb-when">{when}</div>
  {detail!==undefined&&<div role="cell" className="mb-detail">{detail}</div>}
  <div role="cell" className="mb-state">{status}</div>
  <div role="cell" className="mb-sum">{amount}</div>
  <div role="cell" className="mb-actions">{actions}</div>
 </div>
}
