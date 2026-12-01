import {emptyBook,validateBook} from './core.mjs';
let dbPromise;
function db(){return dbPromise??=new Promise((resolve,reject)=>{const r=indexedDB.open('speedbox-accounting',1);r.onupgradeneeded=()=>r.result.createObjectStore('state');r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error)})}
export async function load(){const d=await db();return new Promise((resolve,reject)=>{const r=d.transaction('state').objectStore('state').get('book');r.onsuccess=()=>{try{resolve(r.result?validateBook(r.result):emptyBook())}catch(e){reject(e)}};r.onerror=()=>reject(r.error)})}
export async function save(book){validateBook(book);const d=await db();return new Promise((resolve,reject)=>{const t=d.transaction('state','readwrite');t.objectStore('state').put(book,'book');t.oncomplete=()=>resolve();t.onerror=()=>reject(t.error);t.onabort=()=>reject(t.error)})}
