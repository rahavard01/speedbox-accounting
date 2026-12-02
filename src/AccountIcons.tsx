import React,{useState} from 'react';
import {GraduationCap,Dumbbell,Baby,Pencil,BookOpen,Ellipsis,Utensils,Cookie,Beef,Drumstick,Fish,Soup,Sandwich,Milk,GlassWater,Bean,Wheat,Apple,ShoppingBag,Coffee,Shirt,Scissors,WashingMachine,CarTaxiFront,Bus,TrainFront,Plane,Hotel,Bike,Truck,HeartPulse,Stethoscope,Droplets,Sparkles,Smile,BedDouble,FlaskConical,ScanLine,Pill,ShieldCheck,Percent,ShoppingCart,CarFront,Fuel,Droplet,TriangleAlert,TrafficCone,SquareParking,Wrench,Receipt,HeartHandshake,Scale,Coins,HandCoins,Gift,TrendingUp,FileText,Bitcoin,Drama,Monitor,Newspaper,Film,Music,Wifi,Gamepad2,Landmark,Bot,House,Zap,Flame,Phone,Building2,KeyRound,Sofa,Smartphone,Package,Banknote,Award,Wallet,LockKeyhole,BarChart3,Map,UserRound,Users,ArrowDownLeft,ArrowUpRight,TrendingDown,ChartPie,ChevronDown,ChevronLeft,Check,Search} from 'lucide-react';
import {iconCatalog,iconFor,validIcon,accountPath,accountOrder} from './account-presets.mjs';
import {accountGroup,groupLabels} from './daily.mjs';
import {BankLogo} from './BankFields';
import {bankFor} from './bank-details.mjs';
import {PickerDialog} from './PickerDialog';
const icons:Record<string,React.ComponentType<any>>={"school":GraduationCap,"sport":Dumbbell,"graduation":GraduationCap,"baby":Baby,"pencil":Pencil,"book":BookOpen,"other":Ellipsis,"food":Utensils,"cookie":Cookie,"meat":Beef,"chicken":Drumstick,"fish":Fish,"rice":Soup,"bread":Sandwich,"milk":Milk,"drink":GlassWater,"beans":Bean,"grain":Wheat,"fruit":Apple,"takeout":ShoppingBag,"coffee":Coffee,"shirt":Shirt,"scissors":Scissors,"laundry":WashingMachine,"taxi":CarTaxiFront,"bus":Bus,"train":TrainFront,"plane":Plane,"hotel":Hotel,"bike":Bike,"truck":Truck,"health":HeartPulse,"stethoscope":Stethoscope,"soap":Droplets,"cosmetics":Sparkles,"tooth":Smile,"bed":BedDouble,"flask":FlaskConical,"scan":ScanLine,"pill":Pill,"shield":ShieldCheck,"percent":Percent,"cart":ShoppingCart,"car":CarFront,"fuel":Fuel,"oil":Droplet,"warning":TriangleAlert,"traffic":TrafficCone,"parking":SquareParking,"tools":Wrench,"receipt":Receipt,"heart":HeartHandshake,"scale":Scale,"coins":Coins,"hand":HandCoins,"gift":Gift,"trend":TrendingUp,"file":FileText,"crypto":Bitcoin,"theater":Drama,"monitor":Monitor,"news":Newspaper,"film":Film,"music":Music,"wifi":Wifi,"game":Gamepad2,"landmark":Landmark,"bot":Bot,"home":House,"water":Droplet,"bolt":Zap,"flame":Flame,"phone":Phone,"building":Building2,"key":KeyRound,"sofa":Sofa,"mobile":Smartphone,"box":Package,"bank":Landmark,"salary":Banknote,"award":Award,"sales":ShoppingBag,"cash":Banknote,"wallet":Wallet,"safe":LockKeyhole,"chart":BarChart3,"land":Map,"person":UserRound,"people":Users,"debtor":ArrowDownLeft,"creditor":ArrowUpRight,"income":TrendingUp,"expense":TrendingDown,"capital":Coins,"asset":ChartPie,"debt":HandCoins};
export function AccountIcon({account,group,icon}:{account?:any,group?:string,icon?:string}){
 const g=group||(account?accountGroup(account):undefined);if(g==='bank'&&!validIcon(icon||account?.icon)&&account&&bankFor(account)?.logo)return <BankLogo account={account}/>;
 const id=validIcon(icon)?icon!:iconFor(account,g),Icon=icons[id]||icons.other,c=iconCatalog[id]?.color||'#687384';
 return <span aria-hidden="true" className="account-icon-art" data-account-icon={id} style={{'--icon-tone':c} as React.CSSProperties}><Icon size={20} strokeWidth={2}/></span>
}
export function IconPicker({account,group,value,onChange}:{account?:any,group:string,value:string,onChange:(v:string)=>void}){
 const [open,setOpen]=useState(false),[query,setQuery]=useState('');
 return <div className="account-icon-field"><span>آیکون حساب</span><button type="button" className="icon-picker-trigger" aria-label="انتخاب آیکون حساب" onClick={()=>{setQuery('');setOpen(true)}}><AccountIcon account={account} group={group} icon={value}/><span>{validIcon(value)?iconCatalog[value].label:'خودکار'}</span><ChevronDown size={16}/></button>{open&&<PickerDialog label="انتخاب آیکون حساب" onClose={()=>setOpen(false)}><label className="icon-search"><Search size={16}/><input aria-label="جستجوی آیکون" placeholder="جستجوی آیکون" value={query} onChange={e=>setQuery(e.target.value)}/></label><div className="icon-picker-grid"><button type="button" aria-pressed={!value} onClick={()=>{onChange('');setOpen(false)}}><AccountIcon account={{...account,icon:''}} group={group}/><span>خودکار</span></button>{Object.entries(iconCatalog).filter(([,v])=>v.label.includes(query)).map(([id,v])=><button type="button" key={id} aria-label={v.label} aria-pressed={value===id} onClick={()=>{onChange(id);setOpen(false)}}><AccountIcon icon={id}/><span>{v.label}</span></button>)}</div></PickerDialog>}</div>
}
export function AccountVisualSelect({accounts,all,value,onChange,label,slot,reportGroups=false}:{accounts:any[],all:any[],value:string,onChange:(v:string)=>void,label:string,slot:string,reportGroups?:boolean}){
 const [open,setOpen]=useState(false),[query,setQuery]=useState(''),[expanded,setExpanded]=useState<string[]>([]),[searchClosed,setSearchClosed]=useState<string[]>([]);
 const selected=accounts.find(a=>a.id===value),q=query.trim();
 const groupKey=(g:string)=>'group:'+g,accountKey=(id:string)=>'account:'+id;
 const isExpanded=(id:string)=>q?!searchClosed.includes(id):expanded.includes(id);
 const toggle=(id:string)=>{const set=q?setSearchClosed:setExpanded;set(old=>old.includes(id)?old.filter(x=>x!==id):[...old,id])};
 const show=()=>{setQuery('');setSearchClosed([]);const initial:string[]=[];if(reportGroups&&value.startsWith('group:'))initial.push(groupKey(value.slice(6)));else if(selected){initial.push(groupKey(accountGroup(selected)));let a=selected;const seen=new Set<string>();while(a?.parent&&!seen.has(a.parent)){seen.add(a.parent);initial.push(accountKey(a.parent));a=all.find(x=>x.id===a.parent)}}else{const first=Object.keys(groupLabels).find(g=>accounts.some(a=>accountGroup(a)===g));if(first)initial.push(groupKey(first))}setExpanded(initial);setOpen(true)};
 const choose=(id:string)=>{onChange(id);setOpen(false)};
 const normalize=(s:string)=>s.replace(/ي/g,'ی').replace(/ك/g,'ک').replace(/[\s\u200c]+/g,' ').trim();
 const matches=(a:any)=>!q||normalize(accountPath(all,a)).includes(normalize(q));
 const groups=Object.entries(groupLabels).map(([g,title])=>{const rows=accounts.filter(a=>accountGroup(a)===g).sort(accountOrder),ids=new Set(rows.map(a=>a.id));return {g,title,rows,roots:rows.filter(a=>!ids.has(a.parent))}}).filter(g=>g.rows.length);
 const renderGroup=({g,title,rows,roots}:typeof groups[number])=>{
  const hasMatch=(a:any):boolean=>matches(a)||rows.some(c=>c.parent===a.id&&hasMatch(c));
  if(!roots.some(hasMatch))return null;
  const groupOpen=isExpanded(groupKey(g));
  const render=(a:any,depth:number):React.ReactNode=>{
   if(!hasMatch(a))return null;
   const children=rows.filter(c=>c.parent===a.id),parent=children.length>0,expanded=parent&&isExpanded(accountKey(a.id)),chosen=a.id===value;
   return <div key={a.id} className="account-picker-node" data-depth={depth}>
    <div className="account-picker-row">
     <button type="button" className="account-picker-option" aria-expanded={parent?expanded:undefined} aria-pressed={parent?undefined:chosen} onClick={()=>parent?toggle(accountKey(a.id)):choose(a.id)}>
      <AccountIcon account={a}/><span className="account-picker-name">{a.name}{parent&&<small>{children.length.toLocaleString('fa-IR')} زیرحساب</small>}</span>
      {chosen&&<Check size={18} className="account-picker-check" aria-hidden="true"/>}
      {parent?<ChevronDown size={18} className={expanded?'account-picker-chevron expanded':'account-picker-chevron'} aria-hidden="true"/>:!chosen&&<ChevronLeft size={16} aria-hidden="true"/>}
     </button>
     {parent&&<button type="button" className="account-picker-select-parent" aria-label={'انتخاب حساب '+a.name} aria-pressed={chosen} onClick={()=>choose(a.id)}>انتخاب</button>}
    </div>
    {expanded&&<div className="account-picker-children">{children.map(c=>render(c,depth+1))}</div>}
   </div>
  };
  return <section key={g} className="account-picker-group">
   <button type="button" className="account-picker-group-toggle" aria-expanded={groupOpen} onClick={()=>toggle(groupKey(g))}><AccountIcon group={g}/><b>{title}</b><ChevronDown size={19} className={groupOpen?'account-picker-chevron expanded':'account-picker-chevron'} aria-hidden="true"/></button>
   {groupOpen&&<div className="account-picker-group-content">{reportGroups&&<button type="button" className="account-picker-option" aria-pressed={value==='group:'+g} onClick={()=>choose('group:'+g)}>همه {title}</button>}{roots.map(a=>render(a,0))}</div>}
  </section>
 };
 const visible=groups.some(g=>g.rows.some(matches));
 return <>
  <button type="button" id={'entry-'+slot} className="account-select-trigger" aria-label={label} aria-haspopup="dialog" aria-expanded={open} onClick={show}><span className="account-select-art"><AccountIcon account={selected}/></span><span className="account-select-value">{selected?accountPath(all,selected):reportGroups?(value.startsWith('group:')?groupLabels[value.slice(6)]||'همه حساب‌ها':'همه حساب‌ها'):'انتخاب حساب'}</span><ChevronDown size={18} aria-hidden="true"/></button>
  {open&&<PickerDialog label={'انتخاب حساب — '+label} onClose={()=>setOpen(false)} pageMode><div className="icon-search account-picker-search"><Search size={19} aria-hidden="true"/><input aria-label="جستجوی حساب" placeholder="جستجوی حساب" value={query} onChange={e=>{setQuery(e.target.value);setSearchClosed([])}}/></div><div className="account-picker-list">{reportGroups&&!q&&<button type="button" className="account-picker-option" aria-pressed={!value} onClick={()=>choose('')}>همه حساب‌ها</button>}{groups.map(renderGroup)}{!visible&&<p className="account-picker-empty">حسابی یافت نشد.</p>}</div></PickerDialog>}
 </>;
}
