import fs from 'node:fs';import ts from 'typescript';
const p='node_modules/vite/dist/node/chunks/node.js';let s=fs.readFileSync(p,'utf8');s=s.replace('exec("net use", (error, stdout) => {','try { exec("net use", (error, stdout) => {').replace('else safeRealpathSync = windowsMappedRealpathSync;\n\t});','else safeRealpathSync = windowsMappedRealpathSync;\n\t}); } catch { safeRealpathSync = fs.realpathSync.native; }');fs.writeFileSync(p,s);
fs.mkdirSync('work',{recursive:true});fs.writeFileSync('work/schema.cjs',ts.transpileModule(fs.readFileSync('db/schema.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText);
fs.writeFileSync('work/drizzle.config.cjs',"module.exports={out:'./drizzle',schema:'./work/schema.cjs',dialect:'sqlite'}");

