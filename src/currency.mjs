// Existing ledger values remain integer toman. Convert only at UI/import/export boundaries.
export const unitLabel=unit=>unit==='IRR'?'ریال':'تومان';
const unitKey='moneybox-currency-unit-v1';
export function readCurrencyUnit(){try{return localStorage.getItem(unitKey)==='IRR'?'IRR':'IRT'}catch{return 'IRT'}}
export function writeCurrencyUnit(unit){if(!['IRR','IRT'].includes(unit))throw Error('واحد پول نامعتبر است');localStorage.setItem(unitKey,unit);return unit}
const digits=s=>String(s??'').replace(/[۰-۹]/g,c=>String('۰۱۲۳۴۵۶۷۸۹'.indexOf(c))).replace(/[٠-٩]/g,c=>String('٠١٢٣٤٥٦٧٨٩'.indexOf(c))).replace(/[,٬\s]/g,'').replace(/٫/g,'.');
export function displayAmount(n,unit='IRT'){return (BigInt(n)*(unit==='IRR'?10n:1n)).toString()}
export function formatAmount(n,unit='IRT'){return BigInt(displayAmount(n,unit)).toLocaleString('fa-IR')}
export function toInternalAmount(value,unit='IRT'){const raw=digits(value);if(!/^-?\d+$/.test(raw))throw Error('مبلغ صحیح وارد کنید');let n=BigInt(raw);if(unit==='IRR'){if(n%10n!==0n)throw Error('مبلغ ریالی باید مضرب ۱۰ باشد (دقت دفتر فعلی یک تومان است).');n/=10n}if(n>BigInt(Number.MAX_SAFE_INTEGER)||n<-BigInt(Number.MAX_SAFE_INTEGER))throw Error('مبلغ خارج از محدوده است');return Number(n)}
function shiftDecimal(value,shift){const raw=digits(value);if(!/^\d+(?:\.\d+)?$/.test(raw))throw Error('نرخ ارز نامعتبر است');const [whole,fraction='']=raw.split('.');let all=whole+fraction,point=whole.length+shift;if(point<=0){all='0'.repeat(1-point)+all;point=1}if(point>=all.length)all=all.padEnd(point,'0');const a=all.slice(0,point).replace(/^0+(?=\d)/,''),b=all.slice(point).replace(/0+$/,'');return a+(b?'.'+b:'')}
export const rateToInternal=(value,unit='IRT')=>unit==='IRR'?shiftDecimal(value,-1):digits(value);
export const rateToDisplay=(value,unit='IRT')=>value===''||value===undefined?'':unit==='IRR'?shiftDecimal(value,1):String(value);
// Excel numbers have 15-digit precision; preserve larger integers as text.
export function exportAmount(n,unit='IRT'){const value=displayAmount(n,unit);return value.replace('-','').length<=15?Number(value):value}
