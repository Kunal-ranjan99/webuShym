import fs from 'node:fs';import path from 'node:path';import {randomBytes,createHash} from 'node:crypto';import {openDatabase} from './database.mjs';
const dir=process.env.DATA_DIR||'/data',origin=process.env.APP_ORIGIN;
if(!origin?.startsWith('https://'))throw Error('APP_ORIGIN must use HTTPS');
const {sql}=openDatabase(dir);
if(sql.prepare('SELECT email FROM auth_credentials WHERE email=?').get('kunalrr33@gmail.com')){console.log('Admin already configured. Sign in at '+origin+'/login');sql.close();process.exit(0)}
const token=randomBytes(32).toString('hex');
fs.writeFileSync(path.join(dir,'bootstrap.json'),JSON.stringify({ADMIN_SETUP_HASH:createHash('sha256').update(token).digest('hex'),ADMIN_SETUP_EXPIRES:String(Date.now()+48*3600000)}),{mode:0o600});
console.log('Admin: kunalrr33@gmail.com\nChoose your password using this private, one-time link (expires in 48 hours):\n'+origin+'/login#setup='+token);sql.close();
