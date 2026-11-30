import assert from 'node:assert/strict';import fs from 'node:fs';import os from 'node:os';import path from 'node:path';import {spawn} from 'node:child_process';import {randomBytes,createHash} from 'node:crypto';
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'webu-test-')),token=randomBytes(32).toString('hex'),origin=process.env.TEST_ORIGIN||'https://webu.test',base='http://127.0.0.1:5184';
fs.writeFileSync(path.join(dir,'bootstrap.json'),JSON.stringify({ADMIN_SETUP_HASH:createHash('sha256').update(token).digest('hex'),ADMIN_SETUP_EXPIRES:String(Date.now()+60000)}));
let child;async function start(){child=spawn(process.execPath,['deploy/server.mjs'],{env:{...process.env,DATA_DIR:dir,APP_ORIGIN:origin,PORT:'5184'},stdio:'inherit'});for(let i=0;i<50;i++){try{if((await fetch(base+'/health')).ok)return}catch{}await new Promise(r=>setTimeout(r,100))}throw Error('Server did not start')}
async function stop(){if(child&&child.exitCode===null){const done=new Promise(r=>child.once('exit',r));child.kill();await done}}
const post=(url,data,cookie='',requestOrigin=origin)=>fetch(base+url,{method:'POST',headers:{origin:requestOrigin,'content-type':'application/json',cookie},body:JSON.stringify(data)});
try{
 await start();assert.equal((await fetch(base+'/')).status,200);assert.equal((await fetch(base+'/admin',{redirect:'manual'})).status,302);assert.equal((await fetch(base+'/api/workspace')).status,401);
 assert.equal((await post('/api/auth',{action:'activate',token,password:'Example-password-234'},'','https://wrong.test')).status,403);
 const activated=await post('/api/auth',{action:'activate',token,password:'Example-password-234'});assert.equal(activated.status,200);const cookie=activated.headers.get('set-cookie');assert.match(cookie,/HttpOnly/);if(origin.startsWith('https:')){assert.match(cookie,/Secure/);assert.match(cookie,/__Host-webu_session/)}else{assert.doesNotMatch(cookie,/Secure/);assert.match(cookie,/webu_local_session/)};const session=cookie.split(';')[0];
 assert.equal((await fetch(base+'/admin',{headers:{cookie:session}})).status,200);
 assert.equal((await post('/api/auth',{action:'activate',token,password:'Example-password-234'})).status,409);
 assert.equal((await post('/api/workspace',{kind:'enquiry',data:{name:'Persistence check',phone:'9876543210',service:'Web development',message:'Test durable enquiry',consent:true}})).status,201);
 const before=await (await fetch(base+'/api/workspace?kind=leads',{headers:{cookie:session}})).json();assert.equal(before.total,1);
 await stop();await start();
 const after=await (await fetch(base+'/api/workspace?kind=leads',{headers:{cookie:session}})).json();assert.equal(after.total,1);assert.equal(after.items[0].name,'Persistence check');
 assert.equal((await post('/api/auth',{action:'login',email:'kunalrr33@gmail.com',password:'wrong'})).status,401);
 assert.equal((await post('/api/auth',{action:'login',email:'kunalrr33@gmail.com',password:'Example-password-234'})).status,200);
 assert.equal((await post('/api/auth',{action:'logout'},session)).status,200);assert.equal((await fetch(base+'/api/workspace',{headers:{cookie:session}})).status,401);
 console.log('PASS: pages, access checks, mode-appropriate cookies, activation, login, logout, leads and restart persistence');
}finally{await stop();fs.rmSync(dir,{recursive:true,force:true})}

