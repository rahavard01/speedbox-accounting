import { Flash } from './Flash';
import React,{useState} from 'react';
import {Download} from 'lucide-react';
import {AccountVisualSelect} from './AccountIcons';
import {SolarDate} from './SolarDate';
import {groupLabels} from './daily.mjs';
import {solarText} from './calendar.mjs';
import {statementMovement} from './transaction-display.mjs';
import {formatAmount,unitLabel,exportAmount} from './currency.mjs';
import {accountReport,reportRange,reportAccounts} from './account-reports.mjs';
import {exportReportPdf} from './report-pdf';
import {saveFile} from './files';
const today=()=>{const d=new Date();return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-')};
const periods=[['all','تمام تراکنش‌ها'],['today','امروز'],['week','این هفته'],['month','این ماه'],['year','امسال'],['custom','تاریخ دلخواه']];
// Keep children next to their parent even if they were created out of order.
function balanceRows(rows:any[]){
 const ids=new Set(rows.map(r=>r.account.id)), children=new Map<string,any[]>();
 for(const r of rows){
  const parent=ids.has(r.account.parent)?r.account.parent:'';
  if(!children.has(parent))children.set(parent,[]);
  children.get(parent)!.push(r);
 }
 const ordered:{row:any,depth:number}[]=[],seen=new Set();
 function visit(row:any,depth:number){
  const id=row.account.id;
  if(seen.has(id))return;
  seen.add(id);ordered.push({row,depth});
  children.get(id)?.forEach(child=>visit(child,depth+1));
 }
 children.get('')?.forEach(row=>visit(row,0));
 rows.forEach(row=>visit(row,0));
 return ordered;
}
const tabs=[['summary','خلاصه گزارش'],['statement','گزارش صورتحساب'],['balance','گزارش مانده حساب'],['chart','نمودار هزینه و درآمد']];

export function AccountReports({book,unit='IRT'}:{book:any,unit?:'IRT'|'IRR'}){
 const [tab,setTab]=useState('summary'),[account,setAccount]=useState(''),[period,setPeriod]=useState('all'),[start,setStart]=useState(today),[end,setEnd]=useState(today),[error,setError]=useState('');
 const valid=period!=='custom'||!!start&&!!end&&start<=end;
 const [from,to]=valid?reportRange(period,today(),start,end):['',''];
 const data=valid?accountReport(book,account,from,to):null;
 const allAccounts=reportAccounts(book),accounts=allAccounts.filter((a:any)=>!a.obligationId),selected=accounts.find((a:any)=>a.id===account),negativeNatural=account==='group:creditor'||selected&&['revenue','liability','equity'].includes(selected.type),natural=(n:bigint)=>negativeNatural?-n:n;
 const cash=(n:bigint)=>formatAmount(n,unit)+' '+unitLabel(unit),amount=(n:bigint)=>exportAmount(n,unit);
 const movement=(r:any)=>statementMovement(r,!!negativeNatural),signedCash=(n:bigint)=>(n>0n?'+':'')+cash(n),signedExport=(n:bigint)=>{const v=amount(n);return typeof v==='string'&&n>0n?'+'+v:v};
 const summary=account?[['مانده اول دوره',natural(data?.opening||0n)],['گردش بدهکار',data?.debit||0n],['گردش بستانکار',data?.credit||0n],['تغییر مانده',natural((data?.debit||0n)-(data?.credit||0n))],['مانده پایان دوره',natural(data?.closing||0n)],...(selected?.personId?[['دریافت‌ها',data?.relatedIncome||0n],['پرداخت‌ها',data?.relatedExpense||0n]]:[])]:[['درآمد دوره',data?.income||0n],['هزینه دوره',data?.expense||0n],['سود / زیان', (data?.income||0n)-(data?.expense||0n)]];
 const chartRows=account?[['گردش بدهکار',data?.debit||0n,'income'],['گردش بستانکار',data?.credit||0n,'expense']]:[['درآمد',data?.income||0n,'income'],['هزینه',data?.expense||0n,'expense']];
 const reportTitle=tabs.find(t=>t[0]===tab)?.[1]||'گزارش';const accountTitle=selected?.name||(account.startsWith('group:')?groupLabels[account.slice(6)]:'همه حساب‌ها');
 const exportReport=async(format:'xlsx'|'pdf')=>{if(!data)return;try{setError('');const rows=tab==='statement'?[['تاریخ','شرح','مبلغ','مانده'],['مانده اول دوره','','',amount(natural(data.opening))],...data.statement.map(r=>[solarText(r.date,format==='pdf'),[r.title,r.route,r.note,r.relatedOnly?'بدون تغییر مانده'+(movement(r)===0n?' · مبلغ '+cash(r.amount):''):''].filter(Boolean).join('\n'),format==='pdf'?(movement(r)>0n?'+':'')+formatAmount(movement(r),unit):signedExport(movement(r)),amount(natural(r.balance))]),['مانده پایان دوره','','',amount(natural(data.closing))]]:tab==='balance'?[['گروه','حساب','مانده'],...data.groups.flatMap(g=>[[g.label,'جمع گروه',amount(g.closing)],...balanceRows(g.rows).map(({row:r,depth})=>[g.label,'↳ '.repeat(depth)+r.account.name,amount(r.displayClosing)])])]:[['عنوان','مبلغ'],...(tab==='chart'?chartRows:summary).map(([l,v])=>[l,amount(v as bigint)])];
 const subtitle=accountTitle+' | '+(from?solarText(from):'ابتدای سوابق')+' تا '+(to?solarText(to):'پایان سوابق')+' | '+unitLabel(unit);
 if(format==='pdf'){await exportReportPdf('moneybox-'+tab+'.pdf',reportTitle,subtitle,rows);return}
 const {Workbook}=await import('exceljs');const wb=new Workbook(),sheet=wb.addWorksheet(reportTitle,{views:[{rightToLeft:true,state:'frozen',ySplit:3}]});sheet.addRow([reportTitle]);sheet.addRow([subtitle]);sheet.addRows(rows);sheet.mergeCells(1,1,1,rows[0].length);sheet.mergeCells(2,1,2,rows[0].length);
 sheet.columns=rows[0].map((_,i)=>({width:tab==='statement'?(i===1?55:i===0?23:21):i===0?26:32}));if(tab==='statement'){sheet.mergeCells(4,1,4,3);const last=2+rows.length;sheet.mergeCells(last,1,last,3);for(const n of [4,last]){sheet.getRow(n).font={bold:true};sheet.getRow(n).fill={type:'pattern',pattern:'solid',fgColor:{argb:'FFEAF2F1'}}}}sheet.getRow(3).font={bold:true,color:{argb:'FFFFFFFF'}};sheet.getRow(3).fill={type:'pattern',pattern:'solid',fgColor:{argb:'FF243C3B'}};sheet.eachRow((row,n)=>{row.alignment={vertical:'middle',wrapText:true,readingOrder:'rtl'};if(tab==='statement'&&n>4&&n<2+rows.length)row.getCell(1).alignment={vertical:'middle',horizontal:'center',readingOrder:'ltr',wrapText:true};if(tab==='statement'&&n>=3){if(n===4||n===2+rows.length){row.getCell(1).alignment={vertical:'middle',horizontal:'right',readingOrder:'rtl'};row.getCell(4).alignment={vertical:'middle',horizontal:'center'}}else for(let i=3;i<=4;i++)row.getCell(i).alignment={vertical:'middle',horizontal:'center',wrapText:true}}if(n>3){row.height=tab==='statement'?Math.max(34,String(row.getCell(2).value||'').split('\n').reduce((h,s)=>h+Math.max(1,Math.ceil(s.length/35))*19,0)+8):30;row.eachCell(cell=>{if(typeof cell.value==='number')cell.numFmt=tab==='statement'&&n>4&&n<2+rows.length&&cell.col===3?'+#,##0;-#,##0;0':'#,##0'})}});await saveFile('moneybox-'+tab+'.xlsx',new Uint8Array(await wb.xlsx.writeBuffer()),'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')
 }catch(e:any){setError(e.message||'خروجی گزارش انجام نشد')}};
 return <section className="panel account-reports"><div className="panel-title"><h2>گزارش‌گیری</h2><div className="actions compact"><button className="ghost" data-tone="utility" disabled={!valid||tab==='statement'&&!account} onClick={()=>void exportReport('xlsx')}><Download size={17}/> Excel</button><button className="ghost" data-tone="utility" disabled={!valid||tab==='statement'&&!account} onClick={()=>void exportReport('pdf')}><Download size={17}/> PDF</button></div></div>
 <div className="report-selector" role="group" aria-label="نوع گزارش">{tabs.map(([id,label])=><button key={id} className="ghost" aria-pressed={tab===id} onClick={()=>{setTab(id);setError('')}}>{label}</button>)}</div>
 {tab==='summary'&&<p className="form-note">{account?selected?.personId?'مانده بدهی و طلب بر اساس گردش واقعی حساب شخص محاسبه می‌شود.':'گردش حساب و زیرحساب‌ها مربوط به بازه انتخابی است. مانده، گردش‌های پیش از این بازه را هم در بر می‌گیرد.':'خلاصه درآمد و هزینه کل دفتر در دوره انتخابی.'}</p>}
 {tab==='balance'&&<p className="form-note">مانده هر حساب تا پایان بازه محاسبه می‌شود و گردش‌های پیش از شروع بازه را هم در بر می‌گیرد.</p>}
 {tab==='chart'&&account&&<p className="form-note">نمودار این حساب گردش بدهکار و بستانکار را نشان می‌دهد. برای دیدن درآمد و هزینه، «همه حساب‌ها» را انتخاب کنید.</p>}
 <div className="account-select-field"><label>انتخاب حساب</label><AccountVisualSelect label="انتخاب حساب گزارش" slot="report" accounts={accounts} all={allAccounts} value={account} onChange={setAccount} reportGroups/></div>
 <div className="report-periods" role="group" aria-label="بازه گزارش">{periods.map(([id,label])=><button key={id} className="ghost small" aria-pressed={period===id} onClick={()=>setPeriod(id)}>{label}</button>)}</div>
 {period==='custom'&&<div className="form-grid"><label>از تاریخ<SolarDate value={start} onChange={e=>setStart(e.target.value)}/></label><label>تا تاریخ<SolarDate value={end} onChange={e=>setEnd(e.target.value)}/></label></div>}
 {!valid&&<p role="alert" className="message bad">بازه تاریخ نامعتبر است.</p>}{error&&<Flash text={error}/>}
 {data&&tab==='summary'&&<><div className={account?'mb-account-totals':'mb-period-summary'}>{summary.map(([l,v],i)=><div data-result={account?undefined:i===0?'income':i===1?'expense':'profit'} className="report-row" key={String(l)}><span>{l}</span><b className={(v as bigint)<0n?'negative':undefined}>{cash(v as bigint)}</b></div>)}</div>{!account&&<><h2 className="report-subheading">مقایسه کلی مانده حساب‌ها</h2><div className="mb-group-totals">{data.groups.map(g=><div key={g.id} className="report-row"><span>{g.label}</span><b className={g.closing<0n?'negative':undefined}>{cash(g.closing)}</b></div>)}</div></>}</>}
 {data&&tab==='statement'&&(!account?<p className="empty">برای مشاهده صورتحساب، یک حساب انتخاب کنید.</p>:<><div className="statement-total"><span>مانده اول دوره</span><b>{cash(natural(data.opening))}</b></div>{!!data.statement.length&&<div className="mb-statement-head"><span>نوع و تاریخ</span><span>مسیر حساب‌ها</span><span>مبلغ ({unitLabel(unit)})</span><span>مانده ({unitLabel(unit)})</span></div>}<div className="statement-list">{data.statement.map(r=><article className="statement-card" key={r.id}><div className="statement-head"><strong>{r.title}</strong><bdi className="date-stamp" dir="ltr">{solarText(r.date)}</bdi></div><div className="mb-route"><div className="statement-route">{r.route}</div>{r.note&&<small>{r.note}</small>}{r.relatedOnly&&<small>بدون تغییر مانده{movement(r)===0n?' · مبلغ '+cash(r.amount):''}</small>}</div><div className="statement-values"><span><span className="mb-caption">مبلغ </span><b className={movement(r)>0n?'positive':movement(r)<0n?'negative':''}><bdi dir="ltr">{signedCash(movement(r))}</bdi></b></span><span><span className="mb-caption">مانده </span><b><bdi>{cash(natural(r.balance))}</bdi></b></span></div></article>)}</div>{!data.statement.length&&<p className="empty">تراکنشی در این دوره ثبت نشده است.</p>}<div className="statement-total"><span>مانده پایان دوره</span><b>{cash(natural(data.closing))}</b></div></>)}
 {data&&tab==='balance'&&<>{data.groups.map(g=><div className="mb-balance-group" key={g.id}><div className="report-row report-subheading"><b>{g.label}</b><strong className={g.closing<0n?'negative':'positive'}>{cash(g.closing)}</strong></div>{balanceRows(g.rows).map(({row:r,depth})=>{const n=r.displayClosing;return <div className="report-row" key={r.account.id}><span className="mb-account-name" style={{paddingInlineStart:depth*16}}>{depth>0&&<span aria-hidden="true">└</span>}{r.account.name}</span><b className={n<0n?'negative':undefined}>{cash(n)}</b></div>})}</div>)}</>}
 {data&&tab==='chart'&&<div className="report-chart">{chartRows.map(([label,value,kind])=>{const n=value as bigint,abs=n<0n?-n:n,max=chartRows.map(r=>r[1] as bigint).map(v=>v<0n?-v:v).reduce((a,b)=>a>b?a:b,0n);return <div key={String(kind)}><div className="report-row"><span>{label}</span><b>{cash(n)}</b></div><div className="track"><span className={String(kind)} style={{width:(max?Number(abs*10000n/max)/100:0)+'%'}}/></div></div>})}</div>}
 </section>
}
