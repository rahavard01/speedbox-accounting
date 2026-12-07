import {test} from 'node:test';import assert from 'node:assert/strict';import {encryptPush,validPushEndpoint,pushKeyRoute,pushDeviceRoute,dispatchReminderPush} from '../worker/reminder-push.mjs';
import {DatabaseSync} from 'node:sqlite';import {readFileSync} from 'node:fs';
const b64=x=>Buffer.from(x).toString('base64url'),text=s=>new TextEncoder().encode(s);
test('Web Push restricts endpoints and encrypted generic payload decrypts using RFC8291 receiver keys',async()=>{
 assert.equal(validPushEndpoint('https://web.push.apple.com/abc'),true);
 for(const u of ['http://web.push.apple.com/abc','https://web.push.apple.com.evil.test/abc','https://web.push.apple.com:8443/abc','https://user@web.push.apple.com/abc','https://127.0.0.1/abc'])assert.equal(validPushEndpoint(u),false);
 const client=await crypto.subtle.generateKey({name:'ECDH',namedCurve:'P-256'},true,['deriveBits']),pub=new Uint8Array(await crypto.subtle.exportKey('raw',client.publicKey)),auth=crypto.getRandomValues(new Uint8Array(16));
 const packet=await encryptPush(b64(pub),b64(auth),'reminder'),salt=packet.slice(0,16),server=packet.slice(21,21+packet[20]);assert.equal(packet[20],65);
 const key=await crypto.subtle.importKey('raw',server,{name:'ECDH',namedCurve:'P-256'},false,[]),secret=await crypto.subtle.deriveBits({name:'ECDH',public:key},client.privateKey,256);
 const hkdf=async(ikm,s,info,n)=>crypto.subtle.deriveBits({name:'HKDF',hash:'SHA-256',salt:s,info},await crypto.subtle.importKey('raw',ikm,'HKDF',false,['deriveBits']),n*8);
 const ikm=await hkdf(secret,auth,Buffer.concat([text('WebPush: info\0'),pub,server]),32),cek=await hkdf(ikm,salt,text('Content-Encoding: aes128gcm\0'),16),nonce=await hkdf(ikm,salt,text('Content-Encoding: nonce\0'),12);
 const decoded=new Uint8Array(await crypto.subtle.decrypt({name:'AES-GCM',iv:nonce},await crypto.subtle.importKey('raw',cek,'AES-GCM',false,['decrypt']),packet.slice(86)));
 assert.equal(decoded.at(-1),2);assert.equal(new TextDecoder().decode(decoded.slice(0,-1)),'reminder');
});
test('only authenticated vault can register push; disabled device deletes schedule; cron consumes once',async()=>{
 const db=new DatabaseSync(':memory:');db.exec(readFileSync(new URL('../worker/migrations/0001_vault.sql',import.meta.url),'utf8'));db.exec(readFileSync(new URL('../worker/migrations/0002_reminder_push.sql',import.meta.url),'utf8'));
 const vault='a'.repeat(64),token='b'.repeat(64),device='c'.repeat(32),tokenHash=Buffer.from(await crypto.subtle.digest('SHA-256',text(token))).toString('hex');
 db.prepare('INSERT INTO vaults(id,token_hash,revision,payload) VALUES(?,?,1,?)').run(vault,tokenHash,'{}');
 const pair=await crypto.subtle.generateKey({name:'ECDSA',namedCurve:'P-256'},true,['sign','verify']),jwk=await crypto.subtle.exportKey('jwk',pair.privateKey);
 const env={MONEYBOX_PUSH_PRIVATE_JWK:JSON.stringify(jwk),DB:{prepare(sql){const st=db.prepare(sql);return {bind(...args){return {first:async()=>st.get(...args),run:async()=>({meta:{changes:st.run(...args).changes}}),all:async()=>({results:st.all(...args)})}}}}}};
 const json=(data,status=200)=>new Response(JSON.stringify(data),{status}),call=(data,auth=token)=>pushDeviceRoute(new Request('https://example.test',{method:'PUT',headers:{Authorization:'Bearer '+auth},body:JSON.stringify(data)}),env,vault,device,json);
 const client=await crypto.subtle.generateKey({name:'ECDH',namedCurve:'P-256'},true,['deriveBits']),pub=await crypto.subtle.exportKey('raw',client.publicKey);
 const sub={endpoint:'https://web.push.apple.com/abc',keys:{p256dh:b64(pub),auth:b64(crypto.getRandomValues(new Uint8Array(16)))}};
 const now=Date.now(),data={enabled:true,subscription:sub,alarms:[now+60000,now+60000]};
 assert.equal(pushKeyRoute({},json).status,503);assert.equal(pushKeyRoute(env,json).status,200);
 assert.equal((await call(data,'d'.repeat(64))).status,401);assert.equal((await call({...data,subscription:{...sub,endpoint:'https://localhost/private'}})).status,400);
 assert.equal((await call(data)).status,200);assert.equal(JSON.parse(db.prepare('SELECT alarms FROM reminder_push_devices').get().alarms).length,1);
 const old=now-1000;db.prepare('UPDATE reminder_push_devices SET alarms=?,next_at=?').run(JSON.stringify([old]),old);
 const original=globalThis.fetch;let sends=0;globalThis.fetch=async(url,init)=>{sends++;assert.equal(url,sub.endpoint);assert.match(init.headers.Authorization,/^vapid t=/);assert.equal(init.headers['Content-Encoding'],'aes128gcm');assert.equal(init.headers.Urgency,'high');assert.equal(init.redirect,'manual');return new Response(null,{status:201})};
 try{await dispatchReminderPush(env);await dispatchReminderPush(env);assert.equal(sends,1);assert.equal((await call({enabled:false})).status,200);assert.equal(db.prepare('SELECT count(*) AS n FROM reminder_push_devices').get().n,0)}finally{globalThis.fetch=original;db.close()}
});
