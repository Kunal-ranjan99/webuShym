import { env } from 'cloudflare:workers';
import { requireMember,hashPassword,passwordValid,ADMIN_EMAIL } from '../../auth';
import { defaults,stages } from '../../data';
export const dynamic='force-dynamic';
const db=()=>{if(!env.DB)throw new Error('Database unavailable');return env.DB};
const json=(x:any,status=200)=>Response.json(x,{status,headers:{'Cache-Control':'no-store'}});
const owner=ADMIN_EMAIL;
const member=requireMember;
function allowed(m:any,k:string,write=false){if(m.role==='Admin'||m.role==='Manager')return !['users','settings','content'].includes(k)||m.role==='Admin';if(m.role==='Sales')return ['leads','calls','overview'].includes(k);if(m.role==='Delivery')return ['projects','tasks','overview'].includes(k);return !write&&k==='overview'}
function fail(e:any){const status=Number(e.message);return json({error:status===401?'Please sign in.':status===403?'You do not have access.':e.message==='Database unavailable'?'Database is not ready.':'Unable to complete this request.'},[401,403].includes(status)?status:500)}
async function log(actor:string,action:string){const now=new Date().toISOString();return db().prepare('INSERT INTO records(id,kind,data,created,updated) VALUES(?,?,?,?,?)').bind(crypto.randomUUID(),'audit',JSON.stringify({actor,action}),now,now)}
export async function GET(req:Request){try{const url=new URL(req.url),kind=url.searchParams.get('kind')||'overview';
if(kind==='public-content'){const row=await db().prepare("SELECT data FROM records WHERE id='content'").first<any>();return json(row?JSON.parse(row.data):{})}
if(kind==='public'){const row=await db().prepare("SELECT data FROM records WHERE id='settings'").first<any>();return json(row?{...defaults,...JSON.parse(row.data)}:defaults)}
const m=await member();if(!allowed(m,kind))throw new Error('403');
if(kind==='users')return json({items:(await db().prepare('SELECT * FROM members WHERE name LIKE ? OR email LIKE ? ORDER BY name').bind('%'+(url.searchParams.get('q')||'')+'%','%'+(url.searchParams.get('q')||'')+'%').all()).results,me:m});
if(kind==='content'){const row=await db().prepare("SELECT data FROM records WHERE id='content'").first<any>();return json({content:row?JSON.parse(row.data):{},me:m})}
if(kind==='reports'){const byStage=await db().prepare("SELECT json_extract(data,'$.status') AS label,COUNT(*) AS count FROM records WHERE kind='leads' GROUP BY label").all();const bySource=await db().prepare("SELECT json_extract(data,'$.source') AS label,COUNT(*) AS count FROM records WHERE kind='leads' GROUP BY label").all();const due=await db().prepare("SELECT COUNT(*) AS n FROM records WHERE kind IN ('leads','calls') AND json_extract(data,'$.followup')<>'' AND json_extract(data,'$.followup')<=?").bind(new Date().toISOString()).first<any>();return json({byStage:byStage.results,bySource:bySource.results,due:due.n,me:m})}
if(kind==='settings'){const row=await db().prepare("SELECT data FROM records WHERE id='settings'").first<any>();return json({settings:row?{...defaults,...JSON.parse(row.data)}:defaults,me:m})}
if(kind==='overview'){const counts=await db().prepare("SELECT kind,COUNT(*) AS count FROM records WHERE kind IN ('leads','projects','calls','tasks') GROUP BY kind").all();const leads=allowed(m,'leads')?(await db().prepare("SELECT * FROM records WHERE kind='leads' ORDER BY created DESC LIMIT 8").all()).results:[];return json({counts:counts.results,items:leads.map((r:any)=>({...JSON.parse(r.data),id:r.id,created:r.created})),me:m})}
if(!['leads','calls','projects','tasks','audit'].includes(kind))return json({error:'Unknown list'},400);
const page=Math.max(1,Number(url.searchParams.get('page'))||1),size=Math.min(100,Math.max(10,Number(url.searchParams.get('size'))||25)),q=(url.searchParams.get('q')||'').slice(0,100),status=url.searchParams.get('status')||'';
const where="kind=? AND data LIKE ? AND (?='' OR json_extract(data,'$.status')=?)";
const count=await db().prepare('SELECT COUNT(*) AS n FROM records WHERE '+where).bind(kind,'%'+q+'%',status,status).first<any>();
const rows=await db().prepare('SELECT * FROM records WHERE '+where+' ORDER BY created DESC LIMIT ? OFFSET ?').bind(kind,'%'+q+'%',status,status,size,(page-1)*size).all();
return json({items:rows.results.map((r:any)=>({...JSON.parse(r.data),id:r.id,created:r.created,updated:r.updated})),total:count.n,page,size,me:m});
}catch(e){return fail(e)}}
export async function POST(req:Request){try{
if(req.headers.get('origin')!==new URL(req.url).origin)return json({error:'Invalid origin'},403);
const raw=await req.text();if(raw.length>24000)return json({error:'Request too large'},413);let b;try{b=JSON.parse(raw)}catch{return json({error:'Invalid request'},400)}
const kind=b.kind,action=b.action||'save',input=b.data||{},now=new Date().toISOString();
if(kind==='enquiry'){
if(input.website)return json({ok:true});
if(!input.name||!input.phone||!input.service||!input.message||!input.consent)return json({error:'Complete the required fields and consent.'},400);
if(String(input.name).length>150||String(input.message).length>5000||!/^[-+()0-9\s]{7,25}$/.test(input.phone)|| (input.email&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(input.email)))return json({error:'Please check your contact details.'},400);
const recent=await db().prepare("SELECT id FROM records WHERE kind='leads' AND json_extract(data,'$.phone')=? AND created>? LIMIT 1").bind(input.phone,new Date(Date.now()-60000).toISOString()).first();if(recent)return json({error:'Your recent enquiry is already received. Please wait before sending another.'},429);
const id=crypto.randomUUID();await db().prepare('INSERT INTO records VALUES(?,?,?,?,?)').bind(id,'leads',JSON.stringify({name:input.name,phone:input.phone,email:input.email||'',company:input.company||'',service:input.service,message:input.message,status:'New',priority:'Normal',source:'Website',owner:'',consentAt:now}),now,now).run();return json({ok:true,id},201)}
const m=await member();if(!allowed(m,kind,true))throw new Error('403');
if(kind==='users'){
const email=String(input.email||'').toLowerCase().trim();if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)||email===owner||email===m.email)return json({error:'Use a valid team email. Your own account cannot be changed here.'},400);
if(!['Admin','Manager','Sales','Delivery'].includes(input.role))return json({error:'Choose a valid role.'},400);
if(action==='delete'){const refs=await db().prepare("SELECT id FROM records WHERE json_extract(data,'$.owner')=? LIMIT 1").bind(email).first();if(refs)return json({error:'Reassign this user’s records first, or deactivate the account.'},409);await db().batch([db().prepare('DELETE FROM auth_sessions WHERE email=?').bind(email),db().prepare('DELETE FROM auth_credentials WHERE email=?').bind(email),db().prepare('DELETE FROM members WHERE email=?').bind(email),await log(m.email,'Deleted user '+email)]);}
else {
const hasPassword=await db().prepare('SELECT email FROM auth_credentials WHERE email=?').bind(email).first();
if((!hasPassword||input.password)&&!passwordValid(input.password))return json({error:'Set a password with 12–128 characters for this user.'},400);
const updates=[db().prepare('INSERT INTO members VALUES(?,?,?,?) ON CONFLICT(email) DO UPDATE SET name=excluded.name,role=excluded.role,active=excluded.active').bind(email,String(input.name||email).slice(0,150),input.role,input.active===false?0:1),db().prepare('DELETE FROM auth_sessions WHERE email=?').bind(email),await log(m.email,'Updated user '+email)];
if(input.password){const {hash,salt}=await hashPassword(input.password);updates.push(db().prepare('INSERT INTO auth_credentials(email,password_hash,salt) VALUES(?,?,?) ON CONFLICT(email) DO UPDATE SET password_hash=excluded.password_hash,salt=excluded.salt').bind(email,hash,salt))}
await db().batch(updates);
}
return json({ok:true})}
if(!['leads','calls','projects','tasks','settings','content'].includes(kind))return json({error:'Unknown record type'},400);
const data:any={};const fields:Record<string,string[]>={leads:['name','email','phone','company','service','message','status','priority','source','owner','followup'],calls:['name','leadId','outcome','notes','followup','owner'],projects:['name','client','status','progress','owner','deadline','notes','leadId'],tasks:['name','project','status','owner','deadline','notes'],settings:['phone','email','address'],content:['headline','subheadline','intro','about']};
for(const key of fields[kind])data[key]=String(input[key]??'').slice(0,key==='notes'||key==='message'?5000:500);
if(kind==='leads'&&!stages.includes(data.status))data.status='New';
if(kind==='projects')data.progress=String(Math.max(0,Math.min(100,Number(data.progress)||0)));
if(!['settings','content'].includes(kind)&&!data.name)return json({error:'Name is required.'},400);
const id=['settings','content'].includes(kind)?kind:b.id||crypto.randomUUID();
if(b.id){const existing=await db().prepare('SELECT kind,data FROM records WHERE id=?').bind(id).first<any>();if(!existing||existing.kind!==kind)return json({error:'Record not found'},404);const prior=JSON.parse(existing.data);for(const key of ['consentAt'])if(prior[key])data[key]=prior[key]}
if(action==='delete')await db().batch([db().prepare('DELETE FROM records WHERE id=? AND kind=?').bind(id,kind),await log(m.email,'Deleted '+kind+' '+data.name)]);
else await db().batch([db().prepare('INSERT INTO records VALUES(?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET data=excluded.data,updated=excluded.updated').bind(id,kind,JSON.stringify(data),now,now),await log(m.email,'Saved '+kind+' '+(data.name||'contact details'))]);
return json({ok:true,id});
}catch(e){return fail(e)}}