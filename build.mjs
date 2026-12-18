import fs from 'node:fs'
const read=f=>fs.readFileSync(f,'utf8')
const files=['api.mjs','index.html','style.css','app.js','local.mjs','build.mjs','contracts/pds-schema-v2.json','drizzle/0000_pds.sql','drizzle/0001_skills.sql','drizzle/meta/_journal.json','drizzle/0002_accounts.sql','drizzle/0003_observations.sql','drizzle/0004_followups.sql','test.mjs']
const assets={'/':[read('index.html'),'text/html'],'/app.js':[read('app.js'),'text/javascript'],'/style.css':[read('style.css'),'text/css'],'/source':[files.map(f=>'===== '+f+' =====\n'+read(f)).join('\n\n'),'text/plain']}
fs.mkdirSync('dist/server',{recursive:true})
fs.writeFileSync('dist/server/index.js',read('api.mjs')+'\nexport default {fetch(req,env){return serve(req,env.DB,'+JSON.stringify(assets)+')}}')



