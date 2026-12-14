import vm from 'node:vm'
import fs from 'node:fs'
import assert from 'node:assert/strict'
process.env.TEST_DB=':memory:'
process.env.PORT='0'
const {server}=await import('./local.mjs')
await new Promise(resolve=>server.once('listening',resolve))
const url='http://127.0.0.1:'+server.address().port+'/api'
async function api(b){
 const r=await fetch(url,b?{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(b)}:{})
 assert.equal(r.status,200);return r.json()
}
try{
 const plan={kind:'plans',title:'<script>alert(1)</script>',start:'2026-10-01',end:'2026-10-10',goal:'ok',priority:'보통',minutes:90}
 const {id}=await api(plan)
 await api({...plan,id,title:'edited'})
 for(let i=0;i<5;i++)await api({...plan,kind:'tasks',parent:id,tag:'test',due:plan.end})
 const c={kind:'completions',id:1}
 await Promise.all([api(c),api(c)])
 for(let task of [1,2,2])await api({kind:'logs',parent:task,start:plan.start+'T10:00',end:plan.start+'T10:30',reason:'test'})
 await api({kind:'reviews',id,note:'test',improvement:'more'})
 await api({...plan,parent:id})
 const mark={kind:'skills',id:1}
 await api(mark);await api(mark)
 const d=await api()
 assert.equal(d.skills.length,1)
 await api({...mark,remove:true})
 assert.equal((await api()).skills.length,0)
 await api(mark)
 d.skills=(await api()).skills
 assert.deepEqual(d,await api())
 assert.equal(d.versions[0].title,plan.title)
 assert.equal(d.versions[1].title,'edited')
 assert.equal(d.plans[1].improvement,'more')
 assert.equal(d.completions.length,1)
 assert.equal(d.logs.reduce((s,l)=>s+l.minutes,0),90)
 const host={}
vm.runInNewContext(fs.readFileSync('app.js','utf8')+`
db={...fixture}
pid=1
if(!skillPage().includes('기초 지식 있음 · 복습 3개')||!skillPage().includes('2. AI 활용과 판단'))throw Error()
for(const w of weeks.slice(4))if(roadmap(w.start).includes('undefined'))throw Error()
if(!course('2026-12-14').includes('변수와 조건문으로 마감일 판정하기'))throw Error()
if(!skillPage().includes('전체 1 / 27 · 4%')||!skillPage().includes('33%'))throw Error()
db.skills=Array.from({length:27},(_,i)=>({id:i+1}))
if(!skillPage().includes('전체 27 / 27 · 100%'))throw Error()
if(weeks.length!==15||weeks[4].start!=='2026-12-14'||weeks.at(-1).end!==courseEnd)throw Error()
for(const s of ['D-70','기간 진행률 28%','5주차 · 27일차 / 97일','3단계'])if(!course('2026-12-14').includes(s))throw Error(s)
if(!course(courseEnd).includes('100%')||!course('2027-02-23').includes('교육 종료'))throw Error()
if(see(tasks()).includes('<script>'))throw Error()
if(!cards(tasks()).includes('&lt;script&gt;')||cards(tasks()).includes('<script>'))throw Error()
for(const v of ['5개','1개','4개','2개','450분','90분','-360분'])if(!see(tasks()).includes('<b>'+v+'</b>'))throw Error(v)
f={정렬:'등록 순',상태:'완료'};list()
if(!$('#list').innerHTML.includes('완료 취소')||$('#list').innerHTML.includes('지연'))throw Error()
`,{document:{addEventListener:()=>{},querySelector:()=>host},fetch:async()=>({ok:false}),fixture:d})
 await api({...c,remove:true})
 assert.equal((await api()).completions.length,0)
 await api({kind:'tasks',id:2,remove:true})
 assert.equal((await api()).logs.length,1)
 console.log('PASS')
}finally{server.close()}




