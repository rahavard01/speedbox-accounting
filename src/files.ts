export async function saveFile(name:string,data:Uint8Array,mime:string){if(!/^[a-zA-Z0-9._-]{1,120}$/.test(name))throw Error('نام فایل نامعتبر است');if('__TAURI_INTERNALS__' in window){const {save}=await import('@tauri-apps/plugin-dialog');const {writeFile}=await import('@tauri-apps/plugin-fs');const ext=name.split('.').pop()||'txt';const path=await save({defaultPath:name,filters:[{name:ext.toUpperCase(),extensions:[ext]}]});if(!path)return false;await writeFile(path,data);return true}if((window as any).Capacitor?.isNativePlatform?.()){const {Filesystem,Directory}=await import('@capacitor/filesystem');const {Share}=await import('@capacitor/share');let s='';for(let i=0;i<data.length;i+=8192)s+=String.fromCharCode(...data.subarray(i,i+8192));const r=await Filesystem.writeFile({path:'exports/'+crypto.randomUUID()+'/'+name,data:btoa(s),directory:Directory.Cache,recursive:true});await Share.share({title:name,files:[r.uri]});return true}const blob=new Blob([data as any],{type:mime});const url=URL.createObjectURL(blob);const a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),2000);return true}

// Keep large multi-account files out of a single base64 message on Android.
export async function saveBackupFile(name:string,data:Blob){
 if(!/^[a-zA-Z0-9._-]{1,120}$/.test(name))throw Error('نام فایل نامعتبر است')
 if('__TAURI_INTERNALS__' in window)return saveFile(name,new Uint8Array(await data.arrayBuffer()),'application/json')
 if((window as any).Capacitor?.isNativePlatform?.()){
  const {Filesystem,Directory}=await import('@capacitor/filesystem')
  const {Share}=await import('@capacitor/share')
  const location={path:'exports/'+crypto.randomUUID()+'/'+name,directory:Directory.Cache}
  const size=3*262144
  let uri=''
  for(let pos=0;pos<data.size;pos+=size){
   const chunk=new Uint8Array(await data.slice(pos,pos+size).arrayBuffer())
   let s=''
   for(let i=0;i<chunk.length;i+=8192)s+=String.fromCharCode(...chunk.subarray(i,i+8192))
   const options={...location,data:btoa(s)}
   if(pos===0)uri=(await Filesystem.writeFile({...options,recursive:true})).uri
   else await Filesystem.appendFile(options)
  }
  await Share.share({title:name,files:[uri]})
  return true
 }
 const url=URL.createObjectURL(data)
 const a=document.createElement('a')
 a.href=url;a.download=name;a.click()
 setTimeout(()=>URL.revokeObjectURL(url),60000)
 return true
}
