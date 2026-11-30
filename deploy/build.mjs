import fs from 'node:fs';
import path from 'node:path';
import {rolldown} from 'rolldown';
import ts from 'typescript';
fs.mkdirSync('standalone',{recursive:true});
const bundle=await rolldown({input:'deploy/entry.tsx',resolve:{alias:{'next/link':path.resolve('deploy/link.tsx')}},transform:{define:{'process.env.NODE_ENV':JSON.stringify('production')},jsx:{runtime:'automatic'}}});
await bundle.write({file:'standalone/app.js',format:'iife',minify:true});await bundle.close();
for(const [src,dest] of [['app/auth.ts','auth.mjs'],['app/api/auth/route.ts','auth-route.mjs'],['app/api/workspace/route.ts','route.mjs'],['app/data.ts','data.mjs']]){
 let s=fs.readFileSync(src,'utf8').replace("import { env } from 'cloudflare:workers';","const env=globalThis.__webuEnv;").replace("import { headers } from 'next/headers';","const headers=async()=>globalThis.__webuHeaders.getStore();").replaceAll("from '../../auth'","from './auth.mjs'").replaceAll("from '../../data'","from './data.mjs'").replaceAll('import.meta.env.DEV',"(process.env.APP_ORIGIN?.startsWith('http://') === true)");
 fs.writeFileSync('standalone/'+dest,ts.transpileModule(s,{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.ESNext}}).outputText);
}
fs.copyFileSync('app/globals.css','standalone/app.css');
