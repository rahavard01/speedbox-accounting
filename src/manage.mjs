import {sameAccountName} from './account-presets.mjs';
import {balances,validateBook} from './core.mjs';
import {personId,personBalance,accountGroup} from './daily.mjs';
import {obligationState} from './obligations.mjs';
import {inventory} from './commercial.mjs';
import {bankMetadata} from './bank-details.mjs';
export const active=x=>!x.archived;
const allowed={accounts:['name','description','bankId','card','accountNo','iban','group','icon','iconImage'],contacts:['name','phone','kind','icon','iconImage'],products:['name','code','price','kind'],reminders:['title','date','time','direction','amount','contact','done','modifiedAt'],budgets:['name','account','amount','start','end'],obligations:['notes','number']};
const fail=m=>{throw Error(m)};
export function revise(row,patch){return {...row,...patch,editRevision:(row.editRevision||0)+1}}
export function manage(book,kind,id,patch={},remove=false){
 const old=book[kind]?.find(x=>x.id===id);if(!old||!active(old)||!allowed[kind])fail('مورد پیدا نشد');
 if(remove){
 if(kind==='accounts'){if(old.personId||old.obligationId||['receivable','payable','capital','inventory','cogs'].includes(id))fail('این حساب سیستمی قابل حذف نیست');if(balances(book)[id]!==0n)fail('ابتدا مانده حساب را تسویه کنید');if(book.accounts.some(a=>active(a)&&a.parent===id)||book.budgets.some(x=>active(x)&&x.account===id)||book.obligations.some(o=>obligationState(book,o).status==='pending'&&(o.bank===id||o.counterpart===id||o.relatedAccount===id)))fail('این حساب در یک مورد فعال استفاده می‌شود')}
 if(kind==='contacts'&&(personBalance(book,id)!==0n||book.obligations.some(o=>obligationState(book,o).status==='pending'&&(o.contact===id||o.relatedAccount===personId(id)||o.counterpart===personId(id)))))fail('ابتدا مانده و تعهدات شخص را تسویه کنید');
 if(kind==='products'&&inventory(book).some(l=>l.product===id&&l.remaining>0))fail('ابتدا موجودی کالا را تعیین تکلیف کنید؛ سوابق فاکتورها حفظ می‌شوند');
 if(kind==='obligations'&&obligationState(book,old).status==='pending')fail('ابتدا چک یا وام را تعیین تکلیف کنید');
 patch={archived:true};
 }else{
 patch=Object.fromEntries(Object.entries(patch).filter(([k])=>allowed[kind].includes(k)));
 if(kind==='accounts'){if(old.personId||old.obligationId)fail('حساب سیستمی از بخش مربوط مدیریت می‌شود');if(patch.name!==undefined&&(!patch.name.trim()||book.accounts.some(a=>sameAccountName(a,patch.name,accountGroup(old),old.parent||'',id))))fail('نام حساب نامعتبر یا تکراری است');if(accountGroup(old)==='bank'){patch={...patch,...bankMetadata({...old,...patch}),group:'bank'}}else if(patch.group!==undefined)delete patch.group}
 if(kind==='contacts'&&!String(patch.name??old.name).trim())fail('نام شخص را وارد کنید');
 if(kind==='products'&&patch.kind!==undefined&&patch.kind!==old.kind&&book.invoices.some(o=>o.lines.some(l=>l.product===id)))fail('نوع کالای دارای سابقه قابل تغییر نیست');
 }
 const updated=revise(old,patch);let next={...book,[kind]:book[kind].map(x=>x.id===id?updated:x)};
 if(kind==='contacts'&&patch.name!==undefined)next={...next,accounts:next.accounts.map(a=>a.id===personId(id)?revise(a,{name:patch.name}):a)};
 return validateBook(next)
}
export function validateManagement(b){for(const k of Object.keys(allowed))for(const x of b[k]||[]){if(x.editRevision!==undefined&&(!Number.isSafeInteger(x.editRevision)||x.editRevision<1))fail('نسخه ویرایش نامعتبر است');if(x.archived!==undefined&&typeof x.archived!=='boolean')fail('وضعیت حذف نامعتبر است')}const bal=balances(b);for(const a of b.accounts)if(a.archived&&bal[a.id]!==0n)fail('حساب حذف‌شده دارای مانده است؛ تداخل همگام‌سازی');if(b.products.some(p=>p.archived)){const stock=new Set(inventory(b).filter(l=>l.remaining>0).map(l=>l.product));for(const p of b.products)if(p.archived&&stock.has(p.id))fail('کالای حذف‌شده دارای موجودی است؛ تداخل همگام‌سازی')}for(const c of b.contacts)if(c.archived&&personBalance(b,c.id)!==0n)fail('شخص حذف‌شده دارای مانده است؛ تداخل همگام‌سازی');return b}
