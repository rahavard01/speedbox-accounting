// Conservative, local-only SMS extraction. Unknown/ambiguous formats fail closed.
export const smsPatterns={"sensitive":"رمز|گذرواژه|گذر واژه|کد\\s*(?:تایید|تأیید|فعالسازی|فعال سازی|ورود|امنیتی|احراز|یکبار مصرف|یک بار مصرف)|OTP|CVV2?|PIN\\s*[:=]|one[ -]?time|verification code|password|activation|تبلیغ|جشنواره|قرعه\\s*کشی|تخفیف|درخواست\\s*پرداخت|ناموفق|لغو\\s*تراکنش|کد\\s*(?:ملی|شناسایی|ورود به سیستم)|کلمه\\s*عبور|کد\\s*یکبارمصرف|خرید\\s*ناموفق|تراکنش\\s*ناموفق|در انتظار پرداخت|قبض\\s*قابل پرداخت","income":"واریز|بستانکار|دریافت\\s*وجه|برگشت\\s*وجه|استرداد|سود\\s*(?:سپرده|حساب|به\\s*مبلغ)|deposit|credit(?:ed)?|refund","expense":"برداشت|بدهکار|خرید|پرداخت|کارمزد|withdrawal|debit(?:ed)?|purchase","money":"(?:[+\\-−]\\s*)?([0-9][0-9,٬،. ]{0,22})\\s*(ریال|تومان|IRR|IRT|rial|toman)(?![A-Za-z])","balance":"مانده|موجودی|balance","nontransaction":"صورتحساب|اعلام\\s*موجودی|موجودی\\s*حساب","noUnit":"(?:^|[\\r\\n؛;])[ \\t]*(?:(واریز|برداشت|خرید|پرداخت|کارمزد|دریافت[ \\t]*وجه|برگشت[ \\t]*وجه|استرداد|سود[ \\t]*(?:سپرده|حساب)|deposit|withdrawal|purchase|refund)[ \\t]*(?:مبلغ)?[ \\t]*[:=：]?[ \\t]*([+\\-−])?[ \\t]*|([+\\-−])[ \\t]*)([0-9][0-9,٬،. \\t]{0,22})[ \\t]*(?=$|[\\r\\n؛;])"};
Object.assign(smsPatterns,{"bankIncome":"(?:^|[\\r\\n؛;])[ \\t]*(?:واریز(?:[ \\t]+(?:پول|وجه|مبلغ))?|سود[ \\t]*(?:سپرده|حساب)(?:[ \\t]+به)?[ \\t]*(?:مبلغ)?|بستانکار|دریافت[ \\t]+وجه|استرداد|برگشت[ \\t]+وجه)[ \\t]*[:=：]?[ \\t]*\\+?[ \\t]*([0-9][0-9,٬،.]{0,22})(?:[ \\t]*(ریال|تومان|IRR|IRT|rial|toman))?(?=$|[\\r\\n \\t؛;.]|به|از)","bankExpense":"(?:^|[\\r\\n؛;])[ \\t]*(?:برداشت(?:[ \\t]+(?:پول|وجه|مبلغ))?|خرید(?:[ \\t]+مبلغ)?|پرداخت(?:[ \\t]+مبلغ)?|کارمزد|بدهکار)[ \\t]*[:=：]?[ \\t]*[-−]?[ \\t]*([0-9][0-9,٬،.]{0,22})(?:[ \\t]*(ریال|تومان|IRR|IRT|rial|toman))?(?=$|[\\r\\n \\t؛;.]|به|از)","bankSeparateIncome":"(?:^|[\\r\\n؛;])[ \\t]*(?:واریز[ \\t]+به|واریز[ \\t]+از|واریز|بستانکار|دریافت[ \\t]+وجه)[ \\t]*[:：]?(?:[ \\t]+[^\\r\\n]{1,60})?[\\r\\n]+[ \\t]*(?:مبلغ[ \\t]*[:：]?[ \\t]*)?\\+?[ \\t]*([0-9][0-9,٬،.]{0,22})(?:[ \\t]*(ریال|تومان|IRR|IRT|rial|toman))?(?=[ \\t]*(?:[\\r\\n؛;]|$))","bankSeparateExpense":"(?:^|[\\r\\n؛;])[ \\t]*(?:برداشت[ \\t]+از|برداشت|بدهکار|خرید|کارمزد)[ \\t]*[:：]?(?:[ \\t]+[^\\r\\n]{1,60})?[\\r\\n]+[ \\t]*(?:مبلغ[ \\t]*[:：]?[ \\t]*)?[-−]?[ \\t]*([0-9][0-9,٬،.]{0,22})(?:[ \\t]*(ریال|تومان|IRR|IRT|rial|toman))?(?=[ \\t]*(?:[\\r\\n؛;]|$))","bankSignedPrefix":"(?:^|[\\r\\n؛;])[ \\t]*(?:کارت[ \\t]*[:：]?[ \\t]*)?([+\\-−])[ \\t]*([0-9][0-9,٬،.]{0,22})(?:[ \\t]*(ریال|تومان|IRR|IRT|rial|toman))?(?=[ \\t]*(?:[\\r\\n؛;]|$))","bankSignedSuffix":"(?:^|[\\r\\n؛;])[ \\t]*(?:کارت[ \\t]*[:：]?[ \\t]*)?([0-9][0-9,٬،.]{0,22})[ \\t]*([+\\-−])(?:[ \\t]*(ریال|تومان|IRR|IRT|rial|toman))?(?=[ \\t]*(?:[\\r\\n؛;]|$))","bankAccountSigned":"(?:^|[\\r\\n؛;])[ \\t]*(?:حساب[ \\t]*[:：]?[ \\t]*)?[0-9][0-9.*-]{3,30}[ \\t]+([+\\-−])[ \\t]*([0-9][0-9,٬،.]{0,22})(?:[ \\t]*(ریال|تومان|IRR|IRT|rial|toman))?(?=[ \\t]*(?:[\\r\\n؛;]|$)|[ \\t]+[0-9]{1,4}[/.-])","bankBlueIncome":"(?:^|[\\r\\n])[ \\t]*(?:[^\\r\\n]{1,35}[ \\t]+عزیز[،,]?[ \\t]*|واریز پول[ \\t]*)?([0-9][0-9,٬،.]{0,22})[ \\t]*(ریال|تومان)[ \\t]+(?:به حساب[ \\t]+شما[ \\t]+نشست|بابت بازپرداخت[^\\r\\n]{0,90}به حساب[ \\t]+شما)","bankTransferIncome":"(?:^|[\\r\\n])[ \\t]*انتقال وجه موفق[\\s\\S]{0,220}?(?:^|[\\r\\n])[ \\t]*مبلغ[ \\t]*[:：][ \\t]*([0-9][0-9,٬،.]{0,22})(?:[ \\t]*(ریال|تومان|IRR|IRT|rial|toman))?(?=[\\s\\S]{0,150}(?:به حساب شما|به کارت شما))","bankExcluded":"https?://|www\\.|صورت[ \\t‌]*حساب|قبض|قابل[ \\t‌]*پرداخت|مهلت[ \\t‌]*پرداخت|اعتبار[ \\t‌]*خرید|ایجاد[ \\t]*شد|درخواست[ \\t]*پرداخت|تبلیغ|جشنواره|تخفیف|لغو[ \\t]*11|لغو[ \\t]*۱۱|رمز|OTP|CVV|کد[ \\t‌]*(?:ورود|تایید|تأیید|احراز|امنیتی|یک[ \\t‌]*بار[ \\t‌]*مصرف|فعال[ \\t‌]*سازی)"});
Object.assign(smsPatterns,{"bankBlueExpense":"(?:^|[\\r\\n])[ \\t]*(?:[^\\r\\n]{1,35}[ \\t]+عزیز[،,]?[ \\t]*)?([0-9][0-9,٬،.]{0,22})[ \\t]*(ریال|تومان)[ \\t]+(?:[^\\r\\n]{0,100}[ \\t]+)?از حساب شما پرید","bankRepaidIncome":"(?:^|[\\r\\n])[ \\t]*(?:[^\\r\\n]{1,35}[ \\t]+عزیز[،,]?[ \\t]*)?([0-9][0-9,٬،.]{0,22})[ \\t]*(ریال|تومان)[ \\t]+(?:[^\\r\\n]{0,100}[ \\t]+)?به حساب شما نشست"});
export const normalizeSms=s=>String(s??'').replace(/[۰-۹]/g,c=>String('۰۱۲۳۴۵۶۷۸۹'.indexOf(c))).replace(/[٠-٩]/g,c=>String('٠١٢٣٤٥٦٧٨٩'.indexOf(c))).replace(/ي/g,'ی').replace(/ك/g,'ک').replace(/[\u200c\u200e\u200f\u202a-\u202e\u2066-\u2069]/g,' ');
export function normalizeSender(s){s=normalizeSms(s).trim().toLowerCase().replace(/[\s()-]/g,'');if(/^(?:\+98|0098|98)9\d{9}$/.test(s))s='0'+s.slice(-10);return /^[a-z0-9+._-]{2,40}$/.test(s)?s:''}
export const sensitiveSms=s=>new RegExp(smsPatterns.sensitive,'i').test(normalizeSms(s));

function extendedBankSms(body,defaultUnit){
 const hits=[];let invalid=false;
 const add=(kind,value,unit,index)=>{const n=Number(value.replace(/[,٬،.]/g,'')),rial=unit?/^(ریال|IRR|rial)$/i.test(unit):defaultUnit==='IRR';if(!/^(?:\d+|\d{1,3}(?:[,٬،.]\d{3})+)$/.test(value)||!Number.isSafeInteger(n)||n<=0||rial&&n%10!==0){invalid=true;return}hits.push({kind,amount:rial?n/10:n,index})};
 const direction=s=>s==='+'?'income':'expense';
 for(const [key,kind] of [['bankIncome','income'],['bankExpense','expense'],['bankSeparateIncome','income'],['bankSeparateExpense','expense'],['bankBlueIncome','income'],['bankRepaidIncome','income'],['bankBlueExpense','expense'],['bankTransferIncome','income']])for(const m of body.matchAll(new RegExp(smsPatterns[key],'gi')))add(kind,m[1],m[2],m.index);
 for(const key of ['bankSignedPrefix','bankAccountSigned'])for(const m of body.matchAll(new RegExp(smsPatterns[key],'gi')))add(direction(m[1]),m[2],m[3],m.index);
 for(const m of body.matchAll(new RegExp(smsPatterns.bankSignedSuffix,'gi')))add(direction(m[2]),m[1],m[3],m.index);
 // Multiple identical pattern hits can represent one line, but multiple amount-bearing lines must not be silently combined.
 const distinct=new Map(hits.map(x=>[x.kind+':'+x.amount,x]));
 if(invalid||distinct.size!==1||new Set(hits.map(x=>x.index)).size>1)return null;
 const {kind,amount}=hits[0];return {kind,amount}
}
export async function shortcutBatchCandidates(text){
 if(typeof text!=='string'||text.length>12_000_000)throw Error('حجم اطلاعات شورتکات نامعتبر است.');
 const lines=text.replace(/^\uFEFF/,'').trim().split(/\r?\n/);
 if(!['MONEYBOX-SMS','MONEYBOX-SMS-V3'].includes(lines.shift())||lines.length>20000)throw Error('خروجی شورتکات MONEYBOX معتبر نیست؛ ابتدا شورتکات را اجرا کنید.');
 const candidates=[];let ignored=0,invalid=0;
 for(const line of lines){
  try{
   const parts=line.split('|');if(parts.length!==3||!/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{1,3})?(?:Z|[+-]\d\d:\d\d)$/.test(parts[0])||!/^[a-fA-F0-9]{64}$/.test(parts[2])||parts[1].length>24000||!/^[A-Za-z0-9+/]+={0,2}$/.test(parts[1]))throw Error();
   const receivedAt=Date.parse(parts[0]);if(!Number.isSafeInteger(receivedAt)||receivedAt<0||receivedAt>Date.now()+300000)throw Error();
   const body=new TextDecoder('utf-8',{fatal:true}).decode(Uint8Array.from(atob(parts[1]),x=>x.charCodeAt(0)));
   // Only recognized transaction shapes. Do not retain body, balance, account number, sender or clipboard.
   const normalized=normalizeSms(body).replace(/\r\n/g,'\n').trim();
   // Reject obvious non-bank content; exact transaction lines remain supported for unit tests and manual-style notifications.
   const bankEvidence=/(?:^|\n)[ \t]*(?:بانک|بلو(?:بانک)?(?:\s|$)|ویپاد|توبانک|نئوبانک|بانکینو|سپینو|سیبانک|شعبه|کارت[ \t]*[+\-0-9]|حساب[ \t]*[:：]|انتقال وجه موفق)|(?:مانده|موجودی)[ \t:：]|(?:به حساب شما نشست|از حساب شما پرید)/i.test(normalized);
   const exact=new RegExp(shortcutLinePattern,'i').test(normalized)||new RegExp(smsPatterns.bankSignedSuffix,'i').test(normalized)||new RegExp(smsPatterns.bankSignedPrefix,'i').test(normalized);
   if(!bankEvidence&&!exact){ignored++;continue}
   const parsed=parseBankSms(body,'IRR');if(!parsed){if(!sensitiveSms(body)&&!new RegExp(smsPatterns.bankExcluded,'i').test(normalized)&&bankEvidence&&[...normalized.matchAll(new RegExp(smsPatterns.money,'gi'))].some(m=>/^(ریال|IRR|rial)$/i.test(m[2])&&Number(m[1].replace(/[,٬،. ]/g,''))%10!==0))invalid++;else ignored++;continue}
   const id=await smsFingerprint('ios-v3:'+receivedAt+':'+normalized);
   const candidate=cleanCandidate({...parsed,id,receivedAt,account:'',source:'ios'});
   // Recognize an old V1 fingerprint if the same unambiguous extracted line was already imported.
   const oldLines=normalized.split('\n').filter(l=>new RegExp(shortcutLinePattern,'i').test(l.trim()));
   if(oldLines.length===1){const line=oldLines[0].trim(),old=parseBankSms(line,'IRR');if(old&&old.kind===parsed.kind&&old.amount===parsed.amount)candidate.legacyIds=[await smsFingerprint('ios:'+receivedAt+':'+line)]}
   candidates.push(candidate);
  }catch{invalid++}
 }
 return {candidates,ignored,invalid}
}

export function parseBankSms(text,defaultUnit='IRR'){
 if(typeof text!=='string'||text.length>4000||sensitiveSms(text))return null;
 const body=normalizeSms(text);
 if(new RegExp(smsPatterns.bankExcluded,'i').test(body))return null;
 const hits=[];let explicit=false;
 for(const hit of body.matchAll(new RegExp(smsPatterns.money,'gi'))){
  const prefix=body.slice(Math.max(0,hit.index-38),hit.index).split(/[\r\n؛;]/).at(-1)||'';
  if(new RegExp(smsPatterns.balance,'i').test(prefix))continue;
  explicit=true;
  const raw=hit[1].trim();
  if(!/^(?:\d+|\d{1,3}(?:[,٬،. ]\d{3})+)$/.test(raw))continue;
  const number=Number(raw.replace(/[,٬،. ]/g,'')),rial=/^(ریال|IRR|rial)$/i.test(hit[2]);
  if(!Number.isSafeInteger(number)||number<=0||(rial&&number%10!==0))continue;
  const amount=rial?number/10:number;
  const signed=hit[0].trim()[0],near=prefix;
  const plus=signed==='+',minus=signed==='-'||signed==='−';
  const inc=new RegExp(smsPatterns.income,'i'),exp=new RegExp(smsPatterns.expense,'i');
  const i=inc.test(near),e=exp.test(near);
  if(i&&e||plus&&e||minus&&i)continue;
  let kind=plus||i?'income':minus||e?'expense':'';
  if(!kind){const allI=inc.test(body),allE=exp.test(body);if(allI!==allE)kind=allI?'income':'expense'}
  if(kind)hits.push({kind,amount});
 }
 const plain=[...body.matchAll(new RegExp(smsPatterns.noUnit,'gi'))];
 if(explicit&&hits.length===1&&plain.length===0)return hits[0];
 if(hits.length>1||plain.length>1||explicit&&plain.length)return null;
 if(!['IRR','IRT'].includes(defaultUnit))return null;
 if(plain.length!==1)return extendedBankSms(body,defaultUnit);
 const hit=plain[0],value=hit[4].trim(),sign=hit[2]||hit[3],label=hit[1];
 if(!/^(?:\d+|\d{1,3}(?:[,٬،. ]\d{3})+)$/.test(value))return null;
 const n=Number(value.replace(/[,٬،. ]/g,''));
 if(!Number.isSafeInteger(n)||n<=0||defaultUnit==='IRR'&&n%10!==0)return null;
 const direction=label?(new RegExp(smsPatterns.income,'i').test(label)?'income':'expense'):'';
 const signed=sign?(sign==='+'?'income':'expense'):'';
 if(direction&&signed&&direction!==signed)return null;
 return {kind:direction||signed,amount:defaultUnit==='IRR'?n/10:n}
}
export function localDateTime(ms){const d=new Date(ms);if(!Number.isFinite(d.getTime()))throw Error('زمان نامعتبر است');return {date:[d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-'),time:[d.getHours(),d.getMinutes()].map(n=>String(n).padStart(2,'0')).join(':')}}
export async function smsFingerprint(s){const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s));return Array.from(new Uint8Array(bytes),n=>n.toString(16).padStart(2,'0')).join('')}
export function cleanCandidate(x,now=Date.now()){if(!x||!['income','expense'].includes(x.kind)||!Number.isSafeInteger(x.amount)||x.amount<=0||!Number.isSafeInteger(x.receivedAt)||x.receivedAt<0||x.receivedAt>now+300000||typeof x.id!=='string'||!/^[a-f0-9]{64}$/.test(x.id))throw Error('اطلاعات تراکنش نامعتبر است');return {id:x.id,kind:x.kind,amount:x.amount,receivedAt:x.receivedAt,account:typeof x.account==='string'&&/^[a-zA-Z0-9._:-]{1,128}$/.test(x.account)?x.account:'',source:['android','ios','manual'].includes(x.source)?x.source:'manual'}}
// Local file contains only a matched transaction line and ISO timestamp.
export const shortcutLinePattern='^[ \\t]*(?:(?:واریز|برداشت|خرید|پرداخت|کارمزد|دریافت[ \\t]*وجه|برگشت[ \\t]*وجه|استرداد)[ \\t]*(?:مبلغ)?[ \\t]*[:=：]?[ \\t]*[+\\-−]?[ \\t]*|[+\\-−][ \\t]*)[0-9۰-۹٠-٩][0-9۰-۹٠-٩,٬،. \\t]{0,22}(?:[ \\t]*(?:ریال|تومان|IRR|IRT|rial|toman))?[ \\t]*$';
export async function shortcutFileCandidate(text,account=''){
 if(typeof text!=='string'||text.length>500)throw Error('فایل Shortcut نامعتبر است.');
 const lines=text.replace(/^\uFEFF/,'').trim().split(/\r?\n/);
 if(lines.length!==3||lines[0]!=='MONEYBOX-SMS-V1'||!(/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{1,3})?(?:Z|[+-]\d\d:\d\d)$/).test(lines[1]))throw Error('فایل Shortcut نامعتبر است.');
 const receivedAt=Date.parse(lines[1]),line=normalizeSms(lines[2]).trim();
 if(!new RegExp(shortcutLinePattern,'i').test(line)||sensitiveSms(line))throw Error('قالب تراکنش Shortcut نامعتبر است.');
 const parsed=parseBankSms(line,'IRR');if(!parsed)throw Error('مبلغ یا نوع تراکنش قابل تشخیص نیست.');
 return cleanCandidate({...parsed,id:await smsFingerprint('ios:'+receivedAt+':'+line),receivedAt,account,source:'ios'});
}
