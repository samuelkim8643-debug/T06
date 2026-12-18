import {DatabaseSync} from 'node:sqlite'
import assert from 'node:assert/strict'
process.env.TEST_DB='sample-'+crypto.randomUUID()+'.sqlite'
process.env.PORT='0'
const {server}=await import('./local.mjs')
await new Promise(r=>server.once('listening',r))
const base='http://127.0.0.1:'+server.address().port
const pw=crypto.randomUUID(),cookies={}
async function run(w,path,data,status=200,headers={}){
 const method=data?'POST':'GET'
 const r=await fetch(base+path,{method,headers:{cookie:cookies[w]||'','content-type':'application/json',...headers},body:data?JSON.stringify(data):undefined})
 const body=await r.text()
 assert.equal(r.status,status);assert(!body.includes(pw))
 if(r.headers.has('set-cookie')&&['login','register'].includes(data.action))cookies[w]=r.headers.get('set-cookie').split(';')[0]
 console.log(w,method,path,JSON.stringify(headers),JSON.stringify(data,(k,v)=>['password','next'].includes(k)?'***':v)||'', '→',r.status,body)
 return JSON.parse(body)
}
console.log('Node',process.version,'· T07-auth.zip 로컬 HTTP · alpha/beta는 쿠키 별칭, - 는 미인증. POST는 application/json. 비밀번호와 쿠키 원문 생략.')
await run('-','/api',null,401)
const plan={kind:'plans',start:'2026-12-18',end:'2026-12-18',priority:'보통',goal:'test',minutes:20}
for(const name of ['alpha','beta']){
 const auth={name,password:pw,action:'register'}
 await run(name,'/auth',auth)
 await run('-','/auth',auth,409)
 await run(name,'/auth',{action:'logout'})
 delete cookies[name]
 await run(name,'/auth',{...auth,action:'login'})
 for(let i=1;i<=2;i++)await run(name,'/api',{...plan,title:name+i})
}
for(const name of ['alpha','none'])await run('-','/auth',{action:'login',name,password:crypto.randomUUID()},401)
const rows=new DatabaseSync(process.env.TEST_DB).prepare('select name,salt,verifier from accounts').all()
assert.notEqual(rows[0].verifier,rows[1].verifier)
console.log('같은 임시 비밀번호로 가입한 두 계정의 저장 열',JSON.stringify(rows))
for(const [a,b,id,other] of [['alpha','beta',1,3],['beta','alpha',3,1]]){
 await run(a,'/api?id='+id)
 await run(a,'/api?id='+other,null,404)
 const before=await run(b,'/api'),mine=await run(a,'/api')
 assert.deepEqual(mine.plans.map(p=>p.id),[id,id+1])
 assert.deepEqual(await run(a,'/api?owner='+b,null,200,{'X-User':b}),mine)
 await run(a,'/api',{...plan,title:'changed',id:other,owner:b},404)
 await run(a,'/api',{kind:'plans',id:other,remove:true},404)
 assert.deepEqual(await run(b,'/api'),before)
 console.log(b,'계획 2 → 2, 전체 응답 동일')
}
for(const [a,id] of [['alpha',1],['beta',3]]){
 await run(a,'/api',{...plan,id,title:'edited'})
 await run(a,'/api',{kind:'plans',id,remove:true})
 await run(a,'/api')
 await run(a,'/auth',{action:'logout'})
 await run(a,'/api',null,401)
}
const next=crypto.randomUUID()
await run('alpha','/auth',{name:'alpha',password:pw,action:'login'})
await run('second','/auth',{name:'alpha',password:pw,action:'login'})
await run('alpha','/auth',{action:'change',password:pw,next})
for(const w of ['alpha','second'])await run(w,'/api',null,401)
await run('-','/auth',{name:'alpha',password:pw,action:'login'},401)
await run('alpha','/auth',{name:'alpha',password:next,action:'login'})
const day={goals:['test1','test2','test3'],done:[true,true,false]}
await run('alpha','/api?observe',day,200)
await run('alpha','/api?observe',day,409)
assert.equal((await run('alpha','/api')).observations[0].rate,67)
await run('alpha','/api?observe',{round:1,restart:true})
await run('alpha','/api?observe',{round:1,restart:true},409)
await run('alpha','/api?observe',{round:2,restart:true},409)
const fresh=await run('alpha','/api')
assert.equal(fresh.previous[0].rate,67)
assert.equal(fresh.observations.length,0)
assert.equal(fresh.round,2)
await run('alpha','/api?observe',{...day,round:2})
await run('alpha','/api?observe',{...day,round:2},409)
await run('beta','/auth',{name:'beta',password:pw,action:'login'})
assert.equal((await run('beta','/api')).previous.length,0)
await run('alpha','/auth',{action:'delete',password:pw},401)
await run('alpha','/auth',{action:'delete',password:next})
await run('alpha','/api',null,401)
const audit=new DatabaseSync(process.env.TEST_DB)
assert.equal(audit.prepare('select count(*) n from observations').get().n,0)
assert.equal(audit.prepare('select count(*) n from followups').get().n,0)
for(const table of ['plans','versions','accounts'])assert.equal(audit.prepare('select count(*) n from '+table).get().n,1)
console.log('임시 alpha 삭제 후 beta 계정, 계획, 버전만 각 1건 유지')
server.close()





