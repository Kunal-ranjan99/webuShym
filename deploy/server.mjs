import http from 'node:http';import fs from 'node:fs';import path from 'node:path';import {AsyncLocalStorage} from 'node:async_hooks';import {openDatabase} from './database.mjs';
const origin=process.env.APP_ORIGIN;
if(!origin||new URL(origin).protocol!=='https:'||new URL(origin).origin!==origin)throw Error('APP_ORIGIN must be an HTTPS origin without a trailing slash');
const directory=process.env.DATA_DIR||'/data';const {db,sql}=openDatabase(directory);
const bootstrap=path.join(directory,'bootstrap.json');
globalThis.__webuEnv={DB:db,...(fs.existsSync(bootstrap)?JSON.parse(fs.readFileSync(bootstrap,'utf8')):{})};
globalThis.__webuHeaders=new AsyncLocalStorage();
const auth=await import('../standalone/auth-route.mjs'),route=await import('../standalone/route.mjs'),identity=await import('../standalone/auth.mjs');
const html='<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="description" content="WebU Enterprise: web and mobile development, cloud solutions, Microsoft tools training and campus technology."><title>WebU Enterprise</title><link rel="stylesheet" href="/app.css"></head><body><div id="root"></div><script src="/app.js" defer></script></body></html>';
const server=http.createServer(async(req,res)=>{
 res.setHeader('X-Content-Type-Options','nosniff');res.setHeader('X-Frame-Options','DENY');res.setHeader('Referrer-Policy','strict-origin-when-cross-origin');res.setHeader('Cache-Control','no-store');
 try{
  if(!req.url?.startsWith('/')||req.url.startsWith('//')){res.writeHead(400);res.end();return}
  const url=new URL(req.url,origin);
  if(url.pathname==='/health'){res.end('ok');return}
  const headers=new Headers();for(const[k,v] of Object.entries(req.headers))if(v)headers.set(k,String(v));
  // The app port is private to the Docker network; Caddy overwrites this header.
  headers.set('cf-connecting-ip',req.headers['x-webu-client-ip']||req.socket.remoteAddress||'unknown');
  if(url.pathname==='/api/auth'||url.pathname==='/api/workspace'){
   if(!['GET','POST'].includes(req.method)){res.writeHead(405);res.end();return}
   const chunks=[];let size=0;for await(const chunk of req){size+=chunk.length;if(size>24576){res.writeHead(413);res.end('Request too large');return}chunks.push(chunk)}
   const request=new Request(url,{method:req.method,headers,body:req.method==='POST'?Buffer.concat(chunks):undefined});
   const result=await globalThis.__webuHeaders.run(headers,()=>(url.pathname==='/api/auth'?auth:route)[req.method](request));
   res.writeHead(result.status,Object.fromEntries(result.headers));res.end(await result.text());return;
  }
  if(!['GET','HEAD'].includes(req.method)){res.writeHead(405);res.end();return}
  if(['/admin','/password'].includes(url.pathname)&&!await identity.memberForCookie(headers.get('cookie'))){res.writeHead(302,{Location:'/login'});res.end();return}
  if(['/app.js','/app.css'].includes(url.pathname)){res.setHeader('Content-Type',url.pathname.endsWith('.js')?'text/javascript':'text/css');res.end(req.method==='HEAD'?undefined:fs.readFileSync('standalone'+url.pathname));return}
  const {services}=await import('../standalone/data.mjs');
  if(!['/','/login','/password','/admin','/development','/training','/institutions','/about','/contact','/privacy',...services.map(s=>'/'+s.slug)].includes(url.pathname))res.statusCode=404;
  res.setHeader('Content-Type','text/html; charset=utf-8');res.end(req.method==='HEAD'?undefined:html);
 }catch(e){console.error(e.message);if(!res.headersSent)res.writeHead(500);res.end('Request could not be completed')}
});
server.requestTimeout=30000;server.headersTimeout=15000;
server.listen(Number(process.env.PORT||3000),'0.0.0.0',()=>console.log('WebU server ready'));
for(const signal of ['SIGTERM','SIGINT'])process.on(signal,()=>server.close(()=>{sql.close();process.exit(0)}));
