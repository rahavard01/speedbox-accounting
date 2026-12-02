import React,{useState} from 'react';
import {Download} from 'lucide-react';
import {AccountVisualSelect} from './AccountIcons';
import {SolarDate} from './SolarDate';
import {solarText} from './calendar.mjs';
import {formatAmount,unitLabel,exportAmount} from './currency.mjs';
import {accountReport,reportRange} from './account-reports.mjs';
import {saveFile} from './files';
const today=()=>{const d=new Date();return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-')};
const periods=[['all','تمام تراکنش‌ها'],['today','امروز'],['week','این هفته'],['month','این ماه'],['year','امسال'],['custom','تاریخ دلخواه']];
const tabs=[['summary','خلاصه گزارش'],['statement','گزارش صورتحساب'],['balance','گزارش مانده حساب'],['chart','نمودار هزینه و درآمد']];
const csv=(value:any)=>'"'+String(value??'').replace(/^[\s]*[=+@-]/,"'$&").replace(/"/g,'""')+'"';
export function AccountReports({book,unit='IRT'}:{book:any,unit?:'IRT'|'IRR'}){
 const [tab,setTab]=useState('summary'),[account,setAccount]=useState(''),[period,setPeriod]=useState('all'),[start,setStart]=useState(today),[end,setEnd]=useState(today),[error,setError]=useState('');
 const valid=period!=='custom'||!!start&&!!end&&start<=end;
 const [from,to]=valid?reportRange(period,today(),start,end):['',''];
 const data=valid?accountReport(book,account,from,to):null;
 const accounts=book.accounts.filter((a:any)=>!a.obligationId),selected=accounts.find((a:any)=>a.id===account),negativeNatural=selected&&['revenue','liability','equity'].includes(selected.type),natural=(n:bigint)=>negativeNatural?-n:n;
 const cash=(n:bigint)=>formatAmount(n,unit)+' '+unitLabel(unit),amount=(n:bigint)=>exportAmount(n,unit);
 const summary=account?[['مانده اول دوره',natural(data?.opening||0n)],['گردش بدهکار',data?.debit||0n],['گردش بستانکار',data?.credit||0n],['تغییر مانده',natural((data?.debit||0n)-(data?.credit||0n))],['مانده پایان دوره',natural(data?.closing||0n)]]:[['درآمد دوره',data?.income||0n],['هزینه دوره',data?.expense||0n],['سود / زیان', (data?.income||0n)-(data?.expense||0n)]];
 const exportReport=async()=>{if(!data)return;try{setError('');const rows=tab==='statement'?[['تاریخ','ساعت','شرح','بدهکار','بستانکار','مانده'],...data.statement.map(r=>[solarText(r.date,false),r.time,r.description,amount(r.debit),amount(r.credit),amount(natural(r.balance))])]:tab==='balance'?[['گروه','حساب','مانده'],...data.groups.flatMap(g=>g.rows.map(r=>[g.label,r.account.name,amount(['revenue','liability','equity'].includes(r.account.type)?-r.closing:r.closing)]))]:[['عنوان','مبلغ'],...summary.map(([l,v])=>[l,amount(v as bigint)])];await saveFile('moneybox-'+tab+'.csv',new TextEncoder().encode('\ufeff'+rows.map(r=>r.map(csv).join(',')).join('\r\n')),'text/csv;charset=utf-8')}catch(e:any){setError(e.message||'خروجی گزارش انجام نشد')}};
 return <section className="panel account-reports"><div className="panel-title"><h2>گزارش‌گیری</h2><button className="ghost" data-tone="utility" disabled={!valid||tab==='statement'&&!account} onClick={()=>void exportReport()}><Download size={17}/> خروجی گزارش</button></div>
 <div className="report-selector" role="group" aria-label="نوع گزارش">{tabs.map(([id,label])=><button key={id} className="ghost" aria-pressed={tab===id} onClick={()=>{setTab(id);setError('')}}>{label}</button>)}</div>
 <div className="account-select-field"><label>انتخاب حساب</label><AccountVisualSelect label="انتخاب حساب گزارش" slot="report" accounts={accounts} all={book.accounts} value={account} onChange={setAccount}/>{account&&<button type="button" className="ghost small" onClick={()=>setAccount('')}>همه حساب‌ها</button>}{!account&&<small>همه حساب‌ها</small>}</div>
 <div className="report-periods" role="group" aria-label="بازه گزارش">{periods.map(([id,label])=><button key={id} className="ghost small" aria-pressed={period===id} onClick={()=>setPeriod(id)}>{label}</button>)}</div>
 {period==='custom'&&<div className="form-grid"><label>از تاریخ<SolarDate value={start} onChange={e=>setStart(e.target.value)}/></label><label>تا تاریخ<SolarDate value={end} onChange={e=>setEnd(e.target.value)}/></label></div>}
 {!valid&&<p role="alert" className="message bad">بازه تاریخ نامعتبر است.</p>}{error&&<p role="alert" className="message bad">{error}</p>}
 {data&&tab==='summary'&&<>{summary.map(([l,v])=><div className="report-row" key={String(l)}><span>{l}</span><b className={(v as bigint)<0n?'negative':undefined}>{cash(v as bigint)}</b></div>)}<p className="subtle">{account?'گردش حساب و زیرحساب‌ها در دوره انتخابی؛ مانده شامل سوابق قبل از دوره است.':'خلاصه درآمد و هزینه کل دفتر در دوره انتخابی.'}</p></>}
 {data&&tab==='statement'&&(!account?<p className="empty">برای مشاهده صورتحساب، یک حساب انتخاب کنید.</p>:<><div className="report-row"><span>مانده اول دوره</span><b>{cash(natural(data.opening))}</b></div><div className="table-scroll"><table><thead><tr><th>زمان</th><th>شرح</th><th>بدهکار</th><th>بستانکار</th><th>مانده</th></tr></thead><tbody>{data.statement.map(r=><tr key={r.id}><td><span dir="ltr">{solarText(r.date)} {r.time}</span></td><td>{r.description}</td><td>{cash(r.debit)}</td><td>{cash(r.credit)}</td><td>{cash(natural(r.balance))}</td></tr>)}</tbody></table></div>{!data.statement.length&&<p className="empty">تراکنشی در این دوره ثبت نشده است.</p>}<div className="report-row"><span>مانده پایان دوره</span><b>{cash(natural(data.closing))}</b></div></>)}
 {data&&tab==='balance'&&<>{data.groups.map(g=><div key={g.id}><div className="report-row report-subheading"><b>{g.label}</b><strong className={g.closing<0n?'negative':'positive'}>{cash(g.closing)}</strong></div>{g.rows.map(r=>{const n=['revenue','liability','equity'].includes(r.account.type)?-r.closing:r.closing;return <div className="report-row" key={r.account.id}><span>{r.account.name}</span><b className={n<0n?'negative':undefined}>{cash(n)}</b></div>})}</div>)}<p className="subtle">مانده حساب‌ها تا پایان بازه؛ گردش پیش از شروع بازه نیز در مانده منظور شده است.</p></>}
 {data&&tab==='chart'&&<div className="report-chart">{[['درآمد',data.income,'income'],['هزینه',data.expense,'expense']].map(([label,value,kind])=>{const n=value as bigint,abs=n<0n?-n:n,max=[data.income,data.expense].map(v=>v<0n?-v:v).reduce((a,b)=>a>b?a:b,0n);return <div key={String(kind)}><div className="report-row"><span>{label}</span><b>{cash(n)}</b></div><div className="track"><span className={String(kind)} style={{width:(max?Number(abs*10000n/max)/100:0)+'%'}}/></div></div>})}</div>}
 </section>
}
