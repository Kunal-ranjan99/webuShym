import { env } from 'cloudflare:workers';
import { headers } from 'next/headers';
export const ADMIN_EMAIL='kunalrr33@gmail.com';
export const SESSION_COOKIE=import.meta.env.DEV?'webu_local_session':'__Host-webu_session';
const encoder=new TextEncoder();
export const authDb=()=>{if(!env.DB)throw new Error('Database unavailable');return env.DB};
const hex=(bytes:ArrayBuffer|Uint8Array)=>Array.from(new Uint8Array(bytes)).map(b=>b.toString(16).padStart(2,'0')).join('');
const unhex=(s:string)=>Uint8Array.from(s.match(/.{2}/g)||[],b=>parseInt(b,16));
export function randomToken(){return hex(crypto.getRandomValues(new Uint8Array(32)))}
export async function digest(value:string){return hex(await crypto.subtle.digest('SHA-256',encoder.encode(value)))}
export function passwordValid(p:unknown):p is string{return typeof p==='string'&&p.length>=12&&p.length<=128}
export async function hashPassword(password:string,salt=randomToken()){
 const key=await crypto.subtle.importKey('raw',encoder.encode(password),'PBKDF2',false,['deriveBits']);
 const hash=hex(await crypto.subtle.deriveBits({name:'PBKDF2',hash:'SHA-512',salt:unhex(salt),iterations:100000},key,512));
 return {hash,salt};
}
export function equal(a:string,b:string){let d=a.length^b.length;for(let i=0;i<Math.max(a.length,b.length);i++)d|=(a.charCodeAt(i)||0)^(b.charCodeAt(i)||0);return d===0}
export function readSession(cookie:string|null){const value=cookie?.split(';').map(s=>s.trim()).find(s=>s.startsWith(SESSION_COOKIE+'='))?.slice(SESSION_COOKIE.length+1);return value&&/^[a-f0-9]{64}$/.test(value)?value:null}
export async function memberForCookie(cookie:string|null){
 const token=readSession(cookie);if(!token)return null;
 return authDb().prepare('SELECT m.email,m.name,m.role,m.active FROM auth_sessions s JOIN members m ON m.email=s.email JOIN auth_credentials c ON c.email=m.email WHERE s.token_hash=? AND s.expires>? AND m.active=1').bind(await digest(token),Date.now()).first<{email:string;name:string;role:string;active:number}>();
}
export async function requireMember(){const m=await memberForCookie((await headers()).get('cookie'));if(!m)throw new Error('401');return m}
export function sessionCookie(token:string,clear=false){return SESSION_COOKIE+'='+token+'; Path=/; HttpOnly; SameSite=Lax; Max-Age='+(clear?0:28800)+(import.meta.env.DEV?'':'; Secure')}
export async function newSession(email:string){
 const token=randomToken(),now=Date.now();
 await authDb().batch([authDb().prepare('DELETE FROM auth_sessions WHERE expires<?').bind(now),authDb().prepare('INSERT INTO auth_sessions(token_hash,email,expires) VALUES(?,?,?)').bind(await digest(token),email,now+28800000)]);
 return token;
}
export async function revokeSessions(email:string){await authDb().prepare('DELETE FROM auth_sessions WHERE email=?').bind(email).run()}
export async function throttle(key:string,maximum:number){
 const now=Date.now(),window=15*60*1000;
 await authDb().prepare('INSERT INTO auth_limits(key,attempts,expires) VALUES(?,1,?) ON CONFLICT(key) DO UPDATE SET attempts=CASE WHEN expires<=? THEN 1 ELSE attempts+1 END,expires=CASE WHEN expires<=? THEN ? ELSE expires END').bind(await digest(key),now+window,now,now,now+window).run();
 const row=await authDb().prepare('SELECT attempts FROM auth_limits WHERE key=?').bind(await digest(key)).first<any>();
 return row.attempts<=maximum;
}
export async function authEvent(actor:string,action:string){const now=new Date().toISOString();await authDb().prepare('INSERT INTO records VALUES(?,?,?,?,?)').bind(crypto.randomUUID(),'audit',JSON.stringify({actor,action}),now,now).run()}
export async function setupAllowed(token:string){const expected=env.ADMIN_SETUP_HASH;return typeof expected==='string'&&Date.now()<Number(env.ADMIN_SETUP_EXPIRES)&&equal(await digest(token),expected)}
