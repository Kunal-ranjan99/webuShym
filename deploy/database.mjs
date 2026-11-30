import {DatabaseSync} from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';
export function openDatabase(directory){
 fs.mkdirSync(directory,{recursive:true});
 const sql=new DatabaseSync(path.join(directory,'webu.sqlite'));
 sql.exec('PRAGMA journal_mode=WAL; PRAGMA busy_timeout=5000; CREATE TABLE IF NOT EXISTS schema_migrations(name TEXT PRIMARY KEY)');
 for(const name of fs.readdirSync('drizzle').filter(n=>n.endsWith('.sql')).sort()){
  if(sql.prepare('SELECT name FROM schema_migrations WHERE name=?').get(name))continue;
  sql.exec('BEGIN IMMEDIATE');try{sql.exec(fs.readFileSync('drizzle/'+name,'utf8'));sql.prepare('INSERT INTO schema_migrations VALUES(?)').run(name);sql.exec('COMMIT')}catch(e){sql.exec('ROLLBACK');throw e}
 }
 const db={prepare(query){let args=[];return {bind(...values){args=values;return this},async first(){return sql.prepare(query).get(...args)||null},async all(){return {results:sql.prepare(query).all(...args)}},async run(){sql.prepare(query).run(...args);return {success:true}},execute(){sql.prepare(query).run(...args);return {success:true}}}},async batch(statements){sql.exec('BEGIN IMMEDIATE');try{const result=statements.map(s=>s.execute());sql.exec('COMMIT');return result}catch(e){sql.exec('ROLLBACK');throw e}}};
 return {db,sql};
}
