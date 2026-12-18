import {DatabaseSync} from 'node:sqlite'
import http from 'node:http'
import fs from 'node:fs'
import './build.mjs'
const {default:worker}=await import('./dist/server/index.js')
const db=new DatabaseSync(process.env.TEST_DB||'pds.sqlite')
if(!db.prepare("SELECT name FROM sqlite_master WHERE name='plans'").get())db.exec(fs.readFileSync('drizzle/0000_pds.sql','utf8'))
if(!db.prepare("SELECT name FROM sqlite_master WHERE name='skills'").get())db.exec(fs.readFileSync('drizzle/0001_skills.sql','utf8'))
if(!db.prepare("SELECT name FROM sqlite_master WHERE name='accounts'").get())db.exec(fs.readFileSync('drizzle/0002_accounts.sql','utf8'))
if(!db.prepare("SELECT name FROM sqlite_master WHERE name='observations'").get())db.exec(fs.readFileSync('drizzle/0003_observations.sql','utf8'))
if(!db.prepare("SELECT name FROM sqlite_master WHERE name='followups'").get())db.exec(fs.readFileSync('drizzle/0004_followups.sql','utf8'))
const DB={prepare:q=>({q,bind:(...args)=>({q,args})}),batch(ops){
 db.exec('BEGIN')
 try{const data=ops.map(({q,args=[]})=>{const s=db.prepare(q);return q.startsWith('SELECT')?{results:s.all(...args)}:{meta:{last_row_id:s.run(...args).lastInsertRowid}}})
 db.exec('COMMIT');return data}catch(e){db.exec('ROLLBACK');throw e}
}}
export const server=http.createServer(async(req,res)=>{
 let body=''
 for await(const chunk of req.setEncoding('utf8')){body+=chunk;if(body.length>12000){res.writeHead(413).end();return}}
 const r=await worker.fetch(new Request('http://'+req.headers.host+req.url,{method:req.method,headers:req.headers,body:body||undefined}),{DB})
 res.writeHead(r.status,Object.fromEntries(r.headers));res.end(await r.text())
}).listen(Number(process.env.PORT||4173),'127.0.0.1')




