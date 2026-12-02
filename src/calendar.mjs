const DAY=86400000;
const fmt=new Intl.DateTimeFormat('en-US-u-ca-persian-nu-latn',{timeZone:'UTC',year:'numeric',month:'numeric',day:'numeric'});
const ascii=s=>String(s??'').replace(/[۰-۹]/g,c=>String('۰۱۲۳۴۵۶۷۸۹'.indexOf(c))).replace(/[٠-٩]/g,c=>String('٠١٢٣٤٥٦٧٨٩'.indexOf(c)));
const iso=n=>new Date(n*DAY).toISOString().slice(0,10);
export const validIso=s=>typeof s==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(s)&&Number.isFinite(Date.parse(s))&&new Date(s).toISOString().slice(0,10)===s;
export function persianParts(s){if(!validIso(s))throw Error('تاریخ نامعتبر');const p=Object.fromEntries(fmt.formatToParts(new Date(s+'T00:00:00Z')).map(x=>[x.type,x.value]));return {year:Number(p.year),month:Number(p.month),day:Number(p.day)}}
export function toIso(year,month,day){if(!Number.isInteger(year)||year<1||year>3000||!Number.isInteger(month)||month<1||month>12||!Number.isInteger(day)||day<1||day>31)throw Error('تاریخ شمسی نامعتبر');let lo=Math.floor(Date.UTC(year+621,0,1)/DAY),hi=Math.floor(Date.UTC(year+622,11,31)/DAY);const target=year*10000+month*100+day;while(lo<=hi){const mid=Math.floor((lo+hi)/2),p=persianParts(iso(mid)),v=p.year*10000+p.month*100+p.day;if(v===target)return iso(mid);if(v<target)lo=mid+1;else hi=mid-1}throw Error('تاریخ شمسی نامعتبر')}
export function monthLength(y,m){for(let d=31;d>=28;d--){try{toIso(y,m,d);return d}catch{}}throw Error('ماه نامعتبر')}
export function solarText(s,localized=true){if(!s)return '';const {year,month,day}=persianParts(s);const v=[year,String(month).padStart(2,'0'),String(day).padStart(2,'0')].join('/');return localized?v.replace(/\d/g,c=>'۰۱۲۳۴۵۶۷۸۹'[Number(c)]):v}
export function parseSolar(s){const m=/^(\d{4})[/-](\d{1,2})[/-](\d{1,2})$/.exec(ascii(s).trim());if(!m)throw Error('تاریخ را به شکل ۱۴۰۵/۰۹/۱۰ وارد کنید');return toIso(+m[1],+m[2],+m[3])}
export function parseImportedDate(s){const m=/^(\d{4})[/-](\d{1,2})[/-](\d{1,2})$/.exec(ascii(s).trim());if(!m)throw Error('تاریخ نامعتبر');if(+m[1]<1700)return parseSolar(s);const g=[m[1],m[2].padStart(2,'0'),m[3].padStart(2,'0')].join('-');if(!validIso(g))throw Error('تاریخ نامعتبر');return g}
export function addSolarMonths(s,n){const p=persianParts(s),i=p.year*12+p.month-1+n,y=Math.floor(i/12),m=i%12+1;return toIso(y,m,Math.min(p.day,monthLength(y,m)))}

export function dashboardRange(period,today,start='',end=''){if(!validIso(today))throw Error('تاریخ نامعتبر');const p=persianParts(today);if(period==='today')return [today,today];if(period==='month')return [toIso(p.year,p.month,1),toIso(p.year,p.month,monthLength(p.year,p.month))];if(period==='year')return [toIso(p.year,1,1),toIso(p.year,12,monthLength(p.year,12))];if(period==='custom'){if(!validIso(start)||!validIso(end)||start>end)throw Error('بازه تاریخ نامعتبر است');return [start,end]}return ['','']}

export function dateTimeText(date,time='',localized=true){const t=localized?String(time).replace(/\d/g,c=>'۰۱۲۳۴۵۶۷۸۹'[Number(c)]):String(time);return solarText(date,localized)+(t?' – '+t:'')}
export function localTimestampText(n){const d=new Date(n),two=n=>String(n).padStart(2,'0');return dateTimeText([d.getFullYear(),two(d.getMonth()+1),two(d.getDate())].join('-'),two(d.getHours())+':'+two(d.getMinutes()))}
