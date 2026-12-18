const tables=['plans','versions','tasks','logs','completions','reviews','skills']
export async function serve(req,db,assets){
 const path=new URL(req.url).pathname
 const response=(body,type='application/json',status=200)=>new Response(body,{status,headers:{'Content-Type':type+'; charset=utf-8','Cache-Control':'no-store','Content-Security-Policy':"default-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'",'X-Content-Type-Options':'nosniff'}})
 if(Object.hasOwn(assets,path))return response(...assets[path])
 if(path!='/api'&&path!='/auth')return response('{}',undefined,404)
 const sql=(q,...args)=>args.length?db.prepare(q).bind(...args):db.prepare(q)
 try{
 const one=async(q,...args)=>(await db.batch([sql(q,...args)]))[0].results[0]
 const bytes=s=>new TextEncoder().encode(s)
 const hex=b=>Array.from(new Uint8Array(b),v=>v.toString(16).padStart(2,'0')).join('')
 const random=()=>hex(crypto.getRandomValues(new Uint8Array(32)))
 const digest=async token=>hex(await crypto.subtle.digest('SHA-256',bytes(token)))
 const cookie=(req.headers.get('cookie')||'').match(/(?:^|; *)__Host-pds=([a-f0-9]{64})(?:;|$)/)?.[1]
 const keyHash=await digest(cookie||'')
 const now=Date.now()
 const fail=status=>response('{}',undefined,status)
 const sessionResponse=token=>{
   const r=response('{}')
   r.headers.set('Set-Cookie','__Host-pds='+token+'; Path=/; Secure; HttpOnly; SameSite=Strict; Max-Age='+(token?28800:0))
   return r
 }
 if(req.method!=='GET'&&(req.method!=='POST'||req.headers.get('content-type')!=='application/json'||['cross-site','same-site'].includes(req.headers.get('sec-fetch-site'))||(req.headers.get('origin')&&req.headers.get('origin')!==new URL(req.url).origin)))return fail(403)
 if(path==='/auth'&&req.method==='POST'&&['change','delete'].includes((await req.clone().json()).action)){
   const {action,password,next}=await req.json()
   const user=await one('SELECT a.* FROM accounts a JOIN sessions s ON a.id=s.account WHERE s.digest=? AND s.expires>?',keyHash,now)
   if(!user||typeof password!=='string'||password.length>128)return fail(401)
   const derive=async(p,salt)=>{
     const key=await crypto.subtle.importKey('raw',bytes(p),'PBKDF2',false,['deriveBits'])
     return hex(await crypto.subtle.deriveBits({name:'PBKDF2',hash:'SHA-256',salt:bytes(salt),iterations:100000},key,256))
   }
   if(await derive(password,user.salt)!==user.verifier)return fail(401)
   const ops=[sql('DELETE FROM sessions WHERE account=?',user.id)]
   if(action==='delete'){
     ops.push(sql('DELETE FROM marks WHERE owner=?',user.id),sql('DELETE FROM plans WHERE owner=?',user.id),sql('DELETE FROM accounts WHERE id=?',user.id))
   }else{
     if(typeof next!=='string'||next.length<12||next.length>128||next===password)return fail(400)
     const salt=random()
     ops.push(sql('UPDATE accounts SET salt=?,verifier=? WHERE id=?',salt,await derive(next,salt),user.id))
   }
   await db.batch(ops)
   return sessionResponse('')
 }
 if(path==='/auth'&&req.method==='POST'){
   const {action,name,password}=await req.json()
   if(action==='logout'){
     await db.batch([sql('DELETE FROM sessions WHERE digest=?',keyHash)])
     return sessionResponse('')
   }
   if(!['login','register'].includes(action)||typeof name!=='string'||!/^[a-zA-Z0-9_]{4,32}$/.test(name)||typeof password!=='string'||password.length<12||password.length>128)return fail(400)
   const username=name.toLowerCase()
   let user=await one('SELECT * FROM accounts WHERE name=?',username)
   const salt=user?.salt||random()
   const key=await crypto.subtle.importKey('raw',bytes(password),'PBKDF2',false,['deriveBits'])
   const verifier=hex(await crypto.subtle.deriveBits({name:'PBKDF2',hash:'SHA-256',salt:bytes(salt),iterations:100000},key,256))
   if(action==='register'){
     if(user)return fail(409)
     await db.batch([sql('INSERT INTO accounts(name,salt,verifier) VALUES (?,?,?)',username,salt,verifier)])
     user=await one('SELECT id FROM accounts WHERE name=?',username)
   }else if(!user||user.verifier!==verifier)return fail(401)
   const token=random()
   await db.batch([sql('DELETE FROM sessions WHERE expires<=? OR digest=?',now,keyHash),sql('INSERT INTO sessions VALUES (?,?,?)',await digest(token),user.id,now+28800000)])
   return sessionResponse(token)
 }
 const owner=cookie&&(await one('SELECT account FROM sessions WHERE digest=? AND expires>?',keyHash,now))?.account
 if(!owner)return fail(401)
 const plans='SELECT id FROM plans WHERE owner=?'
 const tasks='SELECT id FROM tasks WHERE plan IN ('+plans+')'
 const filters={plans:'owner=?',versions:'plan IN ('+plans+')',tasks:'plan IN ('+plans+')',reviews:'plan IN ('+plans+')',logs:'task IN ('+tasks+')',completions:'task IN ('+tasks+')'}
 const read=t=>t==='skills'?sql('SELECT id,saved FROM marks WHERE owner=? ORDER BY id',owner):sql('SELECT * FROM '+t+' WHERE '+filters[t]+' ORDER BY 1',owner)

 if(req.method==='POST'&&new URL(req.url).searchParams.has('import')){
   const raw=await req.text()
   if(raw.length>12000)return fail(413)
   const data=JSON.parse(raw)
   if(!tables.every(t=>Array.isArray(data[t]))||!data.plans.length||tables.reduce((n,t)=>n+data[t].length,0)>80)return fail(400)
   if(await one('SELECT id FROM plans WHERE owner=?',owner))return fail(409)
   for(const t of tables)for(const row of data[t]){
     if(!row||typeof row!=='object'||Object.values(row).some(v=>typeof v==='string'&&/[<>]/.test(v)))return fail(400)
     if(['versions','tasks','logs'].includes(t)&&(!Number.isSafeInteger(row.minutes)||row.minutes<1))return fail(400)
   }
   if(!data.plans.every(p=>data.versions.some(v=>v.plan===p.id)))return fail(400)
   const ids=new Map(),jobs=new Map(),ops=[]
   const valid=(map,key)=>{if(!map.has(key))throw Error();return map.get(key)}
   const mapRows=async(table,map)=>{
     let {n}=await one('SELECT COALESCE(MAX(id),0) n FROM '+table)
     for(const row of data[table]){
       if(!Number.isSafeInteger(row.id)||map.has(row.id))throw Error()
       map.set(row.id,++n)
     }
   }
   await mapRows('plans',ids);await mapRows('tasks',jobs)
   for(const p of data.plans)ops.push(sql('INSERT INTO plans(id,previous,improvement,owner) VALUES(?,NULL,?,?)',ids.get(p.id),p.improvement,owner))
   for(const p of data.plans)if(p.previous!=null)ops.push(sql('UPDATE plans SET previous=? WHERE id=? AND owner=?',valid(ids,p.previous),ids.get(p.id),owner))
   for(const v of data.versions)ops.push(sql('INSERT INTO versions VALUES(NULL,?,?,?,?,?,?,?,?)',valid(ids,v.plan),v.title,v.start,v.end,v.priority,v.goal,v.minutes,v.saved))
   for(const t of data.tasks)ops.push(sql('INSERT INTO tasks VALUES(?,?,?,?,?,?,?)',jobs.get(t.id),valid(ids,t.plan),t.title,t.due,t.priority,t.tag,t.minutes))
   for(const l of data.logs)ops.push(sql('INSERT INTO logs VALUES(NULL,?,?,?,?,?)',valid(jobs,l.task),l.start,l.end,l.minutes,l.reason))
   for(const c of data.completions)ops.push(sql('INSERT INTO completions VALUES(?,?)',valid(jobs,c.task),c.saved))
   for(const r of data.reviews)ops.push(sql('INSERT INTO reviews VALUES(?,?,?)',valid(ids,r.plan),r.note,r.improvement))
   for(const s of data.skills)ops.push(sql('INSERT INTO marks VALUES(?,?,?)',owner,s.id,s.saved))
   await db.batch(ops)
   return response(JSON.stringify({plans:ids.size,tasks:jobs.size}))
 }
 const history=()=>sql('SELECT step,day,saved,detail,rate FROM observations WHERE owner=? ORDER BY CASE WHEN step=0 THEN 2.5 ELSE step END',owner)
 const rounds=()=>sql('SELECT round,step,day,saved,detail,rate FROM followups WHERE owner=? ORDER BY round,CASE WHEN step=0 THEN 2.5 ELSE step END',owner)
 const split=(first,more)=>{
   const round=more.at(-1)?.round||1
   const all=[...first.map(x=>({...x,round:1})), ...more]
   return {round,observations:all.filter(x=>x.round===round&&x.step>=0),previous:all.filter(x=>x.round<round&&x.step>=0),starts:more.filter(x=>x.step===-1)}
 }
 if(req.method==='POST'&&new URL(req.url).searchParams.has('observe')){
   const {goals,done,reason,restart,round:expected=1}=await req.json()
   const [first,more]=await db.batch([history(),rounds()])
   const {round,observations:events}=split(first.results,more.results)
   if(round!==expected)return fail(409)
   if(restart===true){
     if(!events.length)return fail(409)
     const stamp=new Date(now+32400000).toISOString().slice(0,19)+'+09:00'
     await db.batch([sql('INSERT INTO followups VALUES(?,?, -1,?,?,?,NULL)',owner,round+1,stamp.slice(0,10),stamp,'새 관찰 시작')])
     return response(JSON.stringify({round:round+1}))
   }
   const days=events.filter(x=>x.step), changed=events.some(x=>!x.step)
   const saved=new Date(now+32400000).toISOString().slice(0,19)+'+09:00', day=saved.slice(0,10)
   let step=days.length+1,detail,rate=null
   if(days.length===2&&!changed){
     if(typeof reason!=='string'||!reason.trim()||reason.length>500)return fail(400)
     step=0
     detail=days.map(x=>x.day).join(', ')+' 기준 · 목표별 20~30분 단계로 나누기 · '+reason.trim()
   }else{
     if(days.length>=5||days.some(x=>x.day>=day))return fail(409)
     if(![goals,done].every(x=>Array.isArray(x)&&x.length===3)||!goals.every(x=>typeof x==='string'&&x.trim()&&x.length<=250)||new Set(goals.map(x=>x.trim())).size!==3||!done.every(x=>typeof x==='boolean'))return fail(400)
     rate=Math.round(done.filter(Boolean).length*100/3)
     detail=goals.map((g,i)=>(done[i]?'완료 ':'미완료 ')+g.trim()).join(' / ')
   }
   await db.batch([round>1?sql('INSERT INTO followups VALUES(?,?,?,?,?,?,?)',owner,round,step,day,saved,detail,rate):sql('INSERT INTO observations VALUES(?,?,?,?,?,?)',owner,step,day,saved,detail,rate)])
   return response(JSON.stringify({step,day,rate}))
 }
 if(req.method==='GET'){
 const wanted=new URL(req.url).searchParams.get('id')
 if(wanted!==null){
   if(!/^[1-9][0-9]*$/.test(wanted)||!Number.isSafeInteger(Number(wanted)))return fail(400)
   const item=await one('SELECT v.* FROM versions v JOIN plans p ON v.plan=p.id WHERE p.owner=? AND p.id=? ORDER BY v.id DESC LIMIT 1',owner,Number(wanted))
   return item?response(JSON.stringify(item)):fail(404)
 }
 const results=await db.batch([...tables.map(read),history(),rounds()])
 return response(JSON.stringify({...Object.fromEntries(tables.map((t,i)=>[t,results[i].results])),...split(results.at(-2).results,results.at(-1).results)}))
 }
 const check=x=>{if(!x)throw Error()}
 check(req.method==='POST'&&req.headers.get('content-type')==='application/json'&&req.headers.get('sec-fetch-site')!=='cross-site')
 const raw=await req.text();check(raw.length<12000)
 const b=JSON.parse(raw),{kind,id,parent}=b
 const val=(k,optional=false)=>{let v=b[k]?.trim();check(typeof v==='string'&&v.length<=1000&&(optional||v));return v}
 const date=(k,time=false)=>{let v=val(k);check(v.length===(time?16:10)&&new Date(v+'Z').toISOString().slice(0,v.length)===v);return v}
 let n=Number(b.minutes)
 const estimate=()=>{check(Number.isSafeInteger(n)&&n>0&&n<=1000000&&['높음','보통','낮음'].includes(b.priority));return n}
 check(!id||Number.isSafeInteger(id))
 let ops=[]
 check(['plans','tasks','reviews','completions','logs','skills'].includes(kind))
 if(kind!=='skills'){
   const target=id?(kind==='reviews'?'plans':kind==='completions'?'tasks':kind):kind==='logs'?'tasks':'plans'
   if(id||kind!=='plans'||parent!=null){
     const ref=id||parent
     check(Number.isSafeInteger(ref)&&ref>0)
     if(!await one('SELECT id FROM '+target+' WHERE id=? AND '+filters[target],ref,owner))return fail(404)
   }
   if(!id&&kind==='plans'&&parent!=null)check(typeof parent==='number')
   if(['reviews','completions'].includes(kind))check(id)
 }
 if(kind==='skills'){check(Number.isInteger(id)&&id>=1&&id<=27);ops.push(sql(b.remove?'DELETE FROM marks WHERE owner=? AND id=?':'INSERT OR IGNORE INTO marks(owner,id) VALUES (?,?)',owner,id))}
 else if(b.remove){
 const key={plans:'id',tasks:'id',logs:'id',reviews:'plan',completions:'task'}[kind]
 check(typeof key==='string'&&id)
 ops.push(sql('DELETE FROM '+kind+' WHERE '+key+'=?',id))
 }else if(kind==='plans'){
 check(date('start')<=date('end'))
 if(!id)ops.push(parent?sql('INSERT INTO plans(owner,previous,improvement) VALUES (?,?,(SELECT improvement FROM reviews WHERE plan=?))',owner,parent,parent):sql("INSERT INTO plans(owner,improvement) VALUES (?,'')",owner))
 ops.push(sql('INSERT INTO versions(plan,title,start,end,priority,goal,minutes) VALUES (COALESCE(?,last_insert_rowid()),?,?,?,?,?,?)',id||null,val('title'),b.start,b.end,b.priority,val('goal'),estimate()))
 }else if(kind==='completions')ops.push(sql('INSERT OR IGNORE INTO completions(task) VALUES (?)',id))
 else if(kind==='reviews')ops.push(sql('INSERT INTO reviews VALUES (?,?,?) ON CONFLICT(plan) DO UPDATE SET note=excluded.note, improvement=excluded.improvement',id,val('note'),val('improvement')))
 else{
 check(['tasks','logs'].includes(kind))
 const task=kind==='tasks'
 let fields=task?['title','due','priority','tag','minutes']:['start','end','minutes','reason']
 let values=task?[val('title'),date('due'),b.priority,val('tag'),estimate()]:[date('start',true),date('end',true),(Date.parse(b.end+'Z')-Date.parse(b.start+'Z'))/60000,val('reason',true)]
 if(!task)check(values[2]>0)
 ops.push(id?sql('UPDATE '+kind+' SET '+fields.map(f=>f+'=?').join()+' WHERE id=?',...values,id):sql('INSERT INTO '+kind+' VALUES (NULL,?,'+fields.map(()=>'?').join()+')',parent,...values))
 }
 const result=await db.batch(ops)
 return response(JSON.stringify({id:result[0].meta.last_row_id}))
 }catch{return response('{}',undefined,400)}
}







