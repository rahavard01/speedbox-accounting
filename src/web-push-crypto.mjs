// RFC 8291 AES-128-GCM Web Push + RFC 8292 VAPID. Only generic notification
// text and opaque alarm times are processed; ledger ciphertext is untouched.
const te=new TextEncoder(),bytes=s=>te.encode(s);
const un64=s=>Uint8Array.from(atob(s.replace(/-/g,'+').replace(/_/g,'/')+'='.repeat((4-s.length%4)%4)),c=>c.charCodeAt(0));
const join=(...xs)=>{const out=new Uint8Array(xs.reduce((n,x)=>n+x.length,0));let i=0;for(const x of xs){out.set(x,i);i+=x.length}return out};
const hkdf=async(ikm,salt,info,n)=>new Uint8Array(await crypto.subtle.deriveBits({name:'HKDF',hash:'SHA-256',salt,info},await crypto.subtle.importKey('raw',ikm,'HKDF',false,['deriveBits']),n*8));
export async function encryptPush(publicKey,auth,payload){
 const client=un64(publicKey),key=await crypto.subtle.importKey('raw',client,{name:'ECDH',namedCurve:'P-256'},false,[]);
 const ephemeral=await crypto.subtle.generateKey({name:'ECDH',namedCurve:'P-256'},true,['deriveBits']);
 const pub=new Uint8Array(await crypto.subtle.exportKey('raw',ephemeral.publicKey));
 const secret=new Uint8Array(await crypto.subtle.deriveBits({name:'ECDH',public:key},ephemeral.privateKey,256));
 const salt=crypto.getRandomValues(new Uint8Array(16)),ikm=await hkdf(secret,un64(auth),join(bytes('WebPush: info\0'),client,pub),32);
 const cek=await hkdf(ikm,salt,bytes('Content-Encoding: aes128gcm\0'),16),nonce=await hkdf(ikm,salt,bytes('Content-Encoding: nonce\0'),12);
 const encrypted=new Uint8Array(await crypto.subtle.encrypt({name:'AES-GCM',iv:nonce},await crypto.subtle.importKey('raw',cek,'AES-GCM',false,['encrypt']),join(bytes(payload),new Uint8Array([2]))));
 const rs=new Uint8Array(4);new DataView(rs.buffer).setUint32(0,4096);
 return join(salt,rs,new Uint8Array([pub.length]),pub,encrypted);
}
