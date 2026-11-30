import {authDb,ADMIN_EMAIL,requireMember,memberForCookie,readSession,digest,hashPassword,passwordValid,equal,newSession,sessionCookie,throttle,authEvent,setupAllowed} from '../../auth';
export const dynamic='force-dynamic';
const reply=(data:any,status=200,cookie?:string)=>Response.json(data,{status,headers:{'Cache-Control':'no-store',...(cookie?{'Set-Cookie':cookie}:{})}});
export async function GET(req:Request){try{const user=await memberForCookie(req.headers.get('cookie'));return reply({user})}catch{return reply({error:'Sign-in is temporarily unavailable.'},503)}}
export async function POST(req:Request){
 try{
 if(req.headers.get('origin')!==new URL(req.url).origin)return reply({error:'Invalid request origin.'},403);
 const raw=await req.text();if(raw.length>4000)return reply({error:'Request too large.'},413);
 let body:any;try{body=JSON.parse(raw)}catch{return reply({error:'Invalid request.'},400)}
 const action=body.action;const ip=req.headers.get('cf-connecting-ip')||'shared';
 if(action==='logout'){const token=readSession(req.headers.get('cookie'));if(token)await authDb().prepare('DELETE FROM auth_sessions WHERE token_hash=?').bind(await digest(token)).run();return reply({ok:true},200,sessionCookie('',true))}
 if(!['login','activate','change-password'].includes(action))return reply({error:'Unknown action.'},400);
 if(!await throttle('ip:'+ip,60))return reply({error:'Too many attempts. Please try again in 15 minutes.'},429);
 const email=String(body.email||'').trim().toLowerCase();
 if(action==='activate'){
 if(!passwordValid(body.password))return reply({error:'Choose a password with 12–128 characters.'},400);
 if(!await setupAllowed(String(body.token||'')))return reply({error:'This activation link is invalid or expired.'},403);
 const exists=await authDb().prepare('SELECT email FROM auth_credentials WHERE email=?').bind(ADMIN_EMAIL).first();
 if(exists)return reply({error:'Admin is already activated. Please sign in.'},409);
 const {hash,salt}=await hashPassword(body.password);
 await authDb().batch([authDb().prepare('INSERT INTO auth_credentials(email,password_hash,salt) VALUES(?,?,?)').bind(ADMIN_EMAIL,hash,salt),authDb().prepare("INSERT INTO members(email,name,role,active) VALUES(?,?,'Admin',1) ON CONFLICT(email) DO UPDATE SET role='Admin',active=1").bind(ADMIN_EMAIL,'WebU Admin')]);
 await authEvent(ADMIN_EMAIL,'Activated standalone admin account');
 return reply({ok:true},200,sessionCookie(await newSession(ADMIN_EMAIL)));
 }
 if(action==='login'){
 if(!email||email.length>254||typeof body.password!=='string'||body.password.length>128)return reply({error:'Email or password is incorrect.'},401);
 if(!await throttle('account:'+email,10))return reply({error:'Too many attempts. Please try again in 15 minutes.'},429);
 const credential=await authDb().prepare('SELECT c.password_hash,c.salt,m.active FROM auth_credentials c JOIN members m ON m.email=c.email WHERE c.email=?').bind(email).first<any>();
 const {hash}=await hashPassword(body.password,credential?.salt||'00'.repeat(32));
 if(!credential||!equal(hash,credential.password_hash)||credential.active!==1)return reply({error:'Email or password is incorrect.'},401);
 await authDb().prepare('DELETE FROM auth_limits WHERE key=?').bind(await digest('account:'+email)).run();
 await authEvent(email,'Signed in');
 return reply({ok:true},200,sessionCookie(await newSession(email)));
 }
 const member=await memberForCookie(req.headers.get('cookie'));if(!member)return reply({error:'Please sign in.'},401);
 if(!await throttle('change:'+member.email,10))return reply({error:'Too many attempts. Try again later.'},429);
 if(!passwordValid(body.password)||typeof body.currentPassword!=='string'||body.currentPassword.length>128)return reply({error:'Choose a password with 12–128 characters.'},400);
 const previous=await authDb().prepare('SELECT password_hash,salt FROM auth_credentials WHERE email=?').bind(member.email).first<any>();
 if(!previous||!equal((await hashPassword(body.currentPassword,previous.salt)).hash,previous.password_hash))return reply({error:'Current password is incorrect.'},401);
 const {hash,salt}=await hashPassword(body.password);
 await authDb().batch([authDb().prepare('UPDATE auth_credentials SET password_hash=?,salt=? WHERE email=?').bind(hash,salt,member.email),authDb().prepare('DELETE FROM auth_sessions WHERE email=?').bind(member.email)]);
 await authEvent(member.email,'Changed password and revoked existing sessions');
 return reply({ok:true},200,sessionCookie(await newSession(member.email)));
 }catch{return reply({error:'Unable to complete sign-in. Please try again.'},500)}
}
