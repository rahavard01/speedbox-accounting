import {saveFile} from './files';
export async function exportReportPdf(filename:string,title:string,subtitle:string,rows:any[][]){
 const {PDFDocument}=await import('pdf-lib');await document.fonts.load('400 24px "Vazirmatn Variable"','گزارش حساب');await document.fonts.load('700 36px "Vazirmatn Variable"','گزارش حساب');await document.fonts.ready;
 const pdf=await PDFDocument.create();pdf.setTitle('MONEYBOX report');const W=1190,H=1684,M=70,usable=W-M*2;
 const widths=(rows[0].length===5?[.26,.28,.15,.15,.16]:rows[0].length===3?[.29,.43,.28]:[.64,.36]).map(v=>v*usable);
 let canvas:HTMLCanvasElement,ctx:CanvasRenderingContext2D,y=0,page=0;
 const font=(size=26,bold=false)=>{ctx.font=(bold?'700 ':'400 ')+size+'px "Vazirmatn Variable", Tahoma, sans-serif';ctx.textBaseline='top'};
 function lines(value:any,width:number){const result:string[]=[];for(const part of String(value??'').split('\n')){let current='';for(const word of part.split(/\s+/)){const candidate=current?current+' '+word:word;if(ctx.measureText(candidate).width<=width){current=candidate;continue}if(current)result.push(current);current='';for(const ch of Array.from(word)){if(ctx.measureText(current+ch).width>width&&current){result.push(current);current=ch}else current+=ch}}result.push(current)}return result}
 function text(value:string,x:number,top:number,dir:'rtl'|'ltr'='rtl'){ctx.direction=dir;ctx.textAlign=dir==='rtl'?'right':'left';ctx.fillText(value,x,top)}
 async function flush(){const bytes=await new Promise<Uint8Array>((resolve,reject)=>canvas.toBlob(async blob=>{try{if(!blob)throw Error('ساخت PDF ممکن نشد');resolve(new Uint8Array(await blob.arrayBuffer()))}catch(e){reject(e)}},'image/jpeg',.95));const image=await pdf.embedJpg(bytes);const p=pdf.addPage([595,842]);p.drawImage(image,{x:0,y:0,width:595,height:842});canvas.width=1;canvas.height=1}
 const statement=rows[0].length===5;
 const isTotal=(row:any[])=>statement&&['مانده اول دوره','مانده پایان دوره'].includes(String(row[0]));
 const valueText=(v:any)=>typeof v==='number'?v.toLocaleString('fa-IR'):String(v??'');
 function rowHeight(row:any[],header=false){font(header?26:25,header||isTotal(row));if(isTotal(row))return Math.max(62,lines(valueText(row[4]),widths[4]-22).length*36+22);return Math.max(62,...row.map((v,i)=>lines(valueText(v),widths[i]-24).length*36+22))}
 function centered(v:string,x:number,top:number,rtl=false){ctx.direction=rtl?'rtl':'ltr';ctx.textAlign='center';ctx.fillText(v,x,top)}
 function drawRow(row:any[],header=false){
  const total=isTotal(row),h=rowHeight(row,header),color=header?'#264847':total?'#eaf2f1':'#fff';ctx.fillStyle=color;ctx.fillRect(M,y,usable,h);
  ctx.lineWidth=1;ctx.strokeStyle=header?'#557170':'#d2dddd';ctx.strokeRect(M,y,usable,h);ctx.fillStyle=header?'#fff':'#202b2d';
  if(total){const split=M+widths[4];ctx.beginPath();ctx.moveTo(split,y);ctx.lineTo(split,y+h);ctx.stroke();text(String(row[0]),W-M-16,y+(h-30)/2);const arr=lines(valueText(row[4]),widths[4]-22);arr.forEach((v,j)=>centered(v,M+widths[4]/2,y+(h-arr.length*36)/2+j*36));}
  else {let right=W-M;row.forEach((v,i)=>{const left=right-widths[i];if(i){ctx.beginPath();ctx.moveTo(right,y);ctx.lineTo(right,y+h);ctx.stroke()}const arr=lines(valueText(v),widths[i]-24),top=y+(h-arr.length*36)/2;arr.forEach((line,j)=>{const numeric=statement?(i===0||i>=2):i===row.length-1;if(header||numeric)centered(line,(left+right)/2,top+j*36,header);else text(line,right-12,top+j*36)});right=left})}
  y+=h;return h
 }
 function newPage(){canvas=document.createElement('canvas');canvas.width=W;canvas.height=H;const c=canvas.getContext('2d');if(!c)throw Error('ساخت PDF در دستگاه پشتیبانی نمی‌شود');ctx=c;ctx.fillStyle='#fff';ctx.fillRect(0,0,W,H);ctx.fillStyle='#264847';font(36,true);text(title,W-M,M);font(30,true);text('MONEYBOX',M,M,'ltr');font(23);ctx.fillStyle='#4b5d61';const sub=lines(subtitle,usable);sub.forEach((s,i)=>text(s,W-M,M+58+i*33));y=M+58+sub.length*33+24;drawRow(rows[0],true);page++;font(21);ctx.fillStyle='#4b5d61';text('صفحه '+page.toLocaleString('fa-IR'),W-M,H-45)}
 newPage();for(const row of rows.slice(1)){const h=rowHeight(row);if(y+h>H-M-30){await flush();newPage()}if(y+h>H-M-30)throw Error('یکی از ردیف‌های گزارش بیش از اندازه طولانی است');drawRow(row)}
 await flush();await saveFile(filename,await pdf.save(),'application/pdf')
}
