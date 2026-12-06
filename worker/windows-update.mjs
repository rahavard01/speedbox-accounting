// Only distribute signed official Windows installer assets, never repository files or tokens.
const API='https://api.github.com/repos/rahavard01/speedbox-accounting';
const PREFIX='/api/v1/windows-update/';
const ORIGIN='https://speedbox-accounting.fc25.workers.dev';
const MAX=64*1024*1024;
const TAG=/^v(\d+\.\d+\.\d+)-build\.(\d+)\.(\d+)$/;
const json=(data,status=200)=>new Response(JSON.stringify(data),{status,headers:{'Content-Type':'application/json','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});
function headers(token,accept){return {Authorization:'Bearer '+token,Accept:accept,'X-GitHub-Api-Version':'2022-11-28','User-Agent':'MONEYBOX-Release-Distribution'};}
async function release(token,tag,fetcher){
 const r=await fetcher(API+'/releases/'+(tag?'tags/'+encodeURIComponent(tag):'latest'),{headers:headers(token,'application/vnd.github+json'),redirect:'error'});
 if(!r.ok)throw Error('release lookup');
 const rel=await r.json(),match=TAG.exec(rel.tag_name||'');
 if(rel.draft||rel.prerelease||!match||!Array.isArray(rel.assets))return null;
 const version=match[1],file='MONEYBOX-Windows-'+version+'.exe';
 const asset=rel.assets.find(a=>a.name===file&&a.state==='uploaded'&&Number.isSafeInteger(a.id)&&a.size>0&&a.size<=MAX);
 const sig=rel.assets.find(a=>a.name===file+'.sig'&&a.state==='uploaded'&&Number.isSafeInteger(a.id)&&a.size>0&&a.size<=8192);
 if(!asset||!sig)return null;
 return {tag:rel.tag_name,version:version+'+build.'+match[2]+'.'+match[3],asset,sig};
}
async function assetResponse(token,id,fetcher){
 let response=await fetcher(API+'/releases/assets/'+id,{headers:headers(token,'application/octet-stream'),redirect:'manual'});
 if(response.status>=300&&response.status<400){
  const target=new URL(response.headers.get('Location'));
  if(target.protocol!=='https:'||!['release-assets.githubusercontent.com','objects.githubusercontent.com','github-production-release-asset-2e65be.s3.amazonaws.com'].includes(target.hostname))throw Error('unexpected release asset host');
  // The temporary URL authenticates itself; do not forward the GitHub token.
  response=await fetcher(target.href,{redirect:'error'});
 }
 if(!response.ok||(response.headers.get('Content-Type')||'').includes('application/json'))throw Error('asset download');
 return response;
}
export async function windowsUpdate(req,env,fetcher=fetch){
 if(req.method!=='GET')return json({error:'method'},405);
 const token=env.MONEYBOX_RELEASE_READ_TOKEN;
 if(!token)return json({error:'release distribution not configured'},503);
 const path=new URL(req.url).pathname;
 try {
  if(path===PREFIX+'latest.json'){
   const rel=await release(token,null,fetcher);
   if(!rel)return new Response(null,{status:204,headers:{'Cache-Control':'no-store'}});
   const response=await assetResponse(token,rel.sig.id,fetcher);
   const signature=(await response.text()).trim();
   if(signature.length>8192||! /^[A-Za-z0-9+/]+={0,2}$/.test(signature))throw Error('invalid signature');
   return json({version:rel.version,platforms:{'windows-x86_64':{signature,url:ORIGIN+PREFIX+'download/'+rel.tag+'/'+rel.asset.id}}});
  }
  const m=/^\/api\/v1\/windows-update\/download\/(v\d+\.\d+\.\d+-build\.\d+\.\d+)\/([1-9]\d*)$/.exec(path);
  if(!m)return json({error:'not found'},404);
  const rel=await release(token,m[1],fetcher);
  if(!rel||rel.tag!==m[1]||String(rel.asset.id)!==m[2])return json({error:'not found'},404);
  const response=await assetResponse(token,rel.asset.id,fetcher);
  const length=response.headers.get('Content-Length');
  if(length&&Number(length)!==rel.asset.size)throw Error('asset size');
  return new Response(response.body,{headers:{'Content-Type':'application/octet-stream','Content-Length':String(rel.asset.size),'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});
 } catch {return json({error:'release distribution unavailable'},503);}
}
