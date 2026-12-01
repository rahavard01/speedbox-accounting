// Conservative, local-only SMS extraction. Unknown/ambiguous formats fail closed.
export const smsPatterns={"sensitive":"رمز|گذرواژه|گذر واژه|کد\\s*(?:تایید|تأیید|فعالسازی|فعال سازی|ورود|امنیتی|احراز|یکبار مصرف|یک بار مصرف)|OTP|CVV2?|PIN\\s*[:=]|one[ -]?time|verification code|password|activation|تبلیغ|جشنواره|قرعه\\s*کشی|تخفیف|درخواست\\s*پرداخت|ناموفق|لغو\\s*تراکنش|کد\\s*(?:ملی|شناسایی|ورود به سیستم)|کلمه\\s*عبور|کد\\s*یکبارمصرف|خرید\\s*ناموفق|تراکنش\\s*ناموفق|در انتظار پرداخت|قبض\\s*قابل پرداخت","income":"واریز|بستانکار|دریافت\\s*وجه|برگشت\\s*وجه|استرداد|سود\\s*(?:سپرده|حساب)|deposit|credit(?:ed)?|refund","expense":"برداشت|بدهکار|خرید|پرداخت|کارمزد|withdrawal|debit(?:ed)?|purchase","money":"(?:[+\\-−]\\s*)?([0-9][0-9,٬،. ]{0,22})\\s*(ریال|تومان|IRR|IRT|rial|toman)(?![A-Za-z])","balance":"مانده|موجودی|balance","nontransaction":"صورتحساب|اعلام\\s*موجودی|موجودی\\s*حساب","noUnit":"(?:^|[\\r\\n؛;])[ \\t]*(?:(واریز|برداشت|خرید|پرداخت|کارمزد|دریافت[ \\t]*وجه|برگشت[ \\t]*وجه|استرداد|سود[ \\t]*(?:سپرده|حساب)|deposit|withdrawal|purchase|refund)[ \\t]*(?:مبلغ)?[ \\t]*[:=：]?[ \\t]*([+\\-−])?[ \\t]*|([+\\-−])[ \\t]*)([0-9][0-9,٬،. \\t]{0,22})[ \\t]*(?=$|[\\r\\n؛;])"};
export const normalizeSms=s=>String(s??'').replace(/[۰-۹]/g,c=>String('۰۱۲۳۴۵۶۷۸۹'.indexOf(c))).replace(/[٠-٩]/g,c=>String('٠١٢٣٤٥٦٧٨٩'.indexOf(c))).replace(/ي/g,'ی').replace(/ك/g,'ک').replace(/[\u200c\u200e\u200f\u202a-\u202e\u2066-\u2069]/g,' ');
export function normalizeSender(s){s=normalizeSms(s).trim().toLowerCase().replace(/[\s()-]/g,'');if(/^(?:\+98|0098|98)9\d{9}$/.test(s))s='0'+s.slice(-10);return /^[a-z0-9+._-]{2,40}$/.test(s)?s:''}
export const sensitiveSms=s=>new RegExp(smsPatterns.sensitive,'i').test(normalizeSms(s));
export function parseBankSms(text,defaultUnit='IRR'){
 if(typeof text!=='string'||text.length>4000||sensitiveSms(text))return null;
 const body=normalizeSms(text);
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
 if(explicit)return hits.length===1&&plain.length===0?hits[0]:null;
 if(plain.length!==1||!['IRR','IRT'].includes(defaultUnit))return null;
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
export function cleanCandidate(x){if(!x||!['income','expense'].includes(x.kind)||!Number.isSafeInteger(x.amount)||x.amount<=0||!Number.isSafeInteger(x.receivedAt)||x.receivedAt<0||x.receivedAt>Date.now()+300000||typeof x.id!=='string'||!/^[a-f0-9]{64}$/.test(x.id))throw Error('اطلاعات تراکنش نامعتبر است');return {id:x.id,kind:x.kind,amount:x.amount,receivedAt:x.receivedAt,account:typeof x.account==='string'&&/^[a-zA-Z0-9._:-]{1,128}$/.test(x.account)?x.account:'',source:['android','ios','manual'].includes(x.source)?x.source:'manual'}}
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
