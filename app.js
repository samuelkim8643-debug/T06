async function auth(data){
 const r=await fetch('/auth',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)})
 if(r.ok)return location.reload()
 throw Error(r.status===409?'이미 사용 중인 아이디입니다.':'아이디와 비밀번호를 확인하세요.')
}
function signIn(){
 root.innerHTML=`<section class="login"><small>STUDY DIARY　 /　 T07</small><h1>공부 방법 플랜</h1><p>내 계획과 실행, 회고를 한곳에서 관리하세요.</p>
 <form id="access"><label>아이디<input name="name" required pattern="[A-Za-z0-9_]{4,32}" autocomplete="username" placeholder="영문, 숫자, 밑줄 4~32자"></label>
 <label>비밀번호<input name="password" type="password" autocomplete="current-password" required minlength="12" maxlength="128" placeholder="12~128자"></label>
 <button value="login">로그인</button> <button value="register">회원가입</button>
 <p role="alert"></p></form><small>새 계정은 빈 다이어리로 시작합니다. 이전 공개 기록은 별도로 보관됩니다.</small></section>`
 $('#access').onsubmit=async e=>{
   e.preventDefault()
   try{await auth({action:e.submitter.value,...Object.fromEntries(new FormData(e.target))})}
   catch(err){$('#access p').textContent=err.message}
 }
}
function observe(){
 let box=$('#observe')
 if(!box){box=document.createElement('details');box.id='observe';$('#manage').before(box)}
 const list=db.observations||[], days=list.filter(x=>x.step), change=days.length===2&&!list.some(x=>!x.step)
 const total=a=>a.reduce((s,x)=>s+x.rate,0)
 const avg=a=>a.length?(total(a)/a.length).toFixed(1)+'%':'—'
 const today=days.some(x=>x.day===kst().slice(0,10))
 const inputs=change?'<label>앞 이틀의 결과를 보고 규칙을 변경하는 이유<textarea required maxlength="500"></textarea></label>':
 [1,2,3].map(i=>'<label>목표 '+i+'<input type="text" required maxlength="250" placeholder="목표 · 예상 시간 · 성공 기준"></label><label><input type="checkbox"> 완료</label>').join('')
 box.innerHTML='<summary>5일 관찰 · '+days.length+' / 5일</summary><p>목표 3개를 각각 20~30분 단계로 나누면 완료율이 높아질까?</p><p>서울 기준 하루 한 번, 완료 수 ÷ 3 × 100을 정수로 반올림합니다. 1~2일차는 나누지 않고, 3~5일차는 단계만 나눕니다. ALEPH에도 별도로 기록하세요.</p>'+
 list.map(x=>'<p><b>'+esc(x.saved.replace('T',' '))+' · '+(x.step?x.step+'일차 '+x.rate+'%':'규칙 변경')+'</b><br>'+esc(x.detail)+'</p>').join('')+
 '<p>일별 완료율 합계 '+total(days)+'% · 평균 '+avg(days)+'<br>변경 전 '+avg(days.slice(0,2))+' · 변경 후 '+avg(days.slice(2))+'</p>'+
 (days.length===5?'관찰 완료':today&&!change?'오늘 기록을 저장했습니다.':'<form id="recordDay">'+inputs+'<button>'+(change?'규칙 1회 변경':(days.length+1)+'일차 결과 저장')+'</button></form>')
 const round=db.round||1
 if(round>1)box.querySelector('summary').textContent='5일 관찰 · '+round+'회차 · '+days.length+' / 5일'
 if(db.previous?.length){
   box.insertAdjacentHTML('beforeend','<details><summary>이전 관찰 기록 보기</summary>'+db.previous.map(x=>'<p>'+x.round+'회차 · '+esc(x.day)+' · '+(x.step?x.step+'일차 '+x.rate+'%':'규칙 변경')+'<br>'+esc(x.detail)+'</p>').join('')+'</details>')
 }
 if(list.length){
   box.insertAdjacentHTML('beforeend','<details><summary>제출 후 새 관찰 시작</summary><p>이전 기록은 보관하고 새 회차를 0일부터 시작합니다. ALEPH에서 새 관찰 시작을 등록한 경우에만 사용하세요.</p><button type="button" id="newRound">기존 기록 보관 후 새 회차 시작</button></details>')
   $('#newRound').onclick=async e=>{
     if(!confirm('현재 회차를 보관하고 새 5일 관찰을 시작할까요? 이전 기록은 조회와 내보내기가 가능합니다.'))return
     e.target.disabled=true
     try{
       const r=await fetch('/api?observe',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({round,restart:true})})
       if(!r.ok)throw Error()
       await load()
     }catch{e.target.disabled=false;alert('시작 여부를 새로고침 후 확인하세요.')}
   }
 }
 const entry=$('#recordDay')
 if(entry)entry.onsubmit=async e=>{
   e.preventDefault()
   if(!confirm('확정 후 수정할 수 없습니다. '+(change?'3일차 시작 전에 규칙을 변경할까요?':'오늘 학습을 마치고 결과를 저장할까요?')))return
   const data=change?{reason:entry.querySelector('textarea').value}:{goals:Array.from(entry.querySelectorAll('[type=text]'),x=>x.value),done:Array.from(entry.querySelectorAll('[type=checkbox]'),x=>x.checked)}
   try{
     const r=await fetch('/api?observe',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...data,round})})
     if(r.status===401)return location.reload()
     if(!r.ok)throw Error()
     await load()
   }catch{alert('날짜와 중복 목표, 연결 상태를 확인하세요.')}
 }
}
function showAccount(){
 if(!$('#manage')){
   $('aside').insertAdjacentHTML('afterend','<details id="manage"><summary>계정 관리</summary><form id="security"><label>현재 비밀번호<input type="password" autocomplete="current-password" name="password" required maxlength="128"></label><label>새 비밀번호 (변경 시 12자 이상)<input type="password" autocomplete="new-password" name="next" maxlength="128"></label><button value="change">비밀번호 변경</button><p>변경하면 모든 기기에서 로그아웃됩니다. 계정을 삭제하면 계획, 실행, 회고와 체크 기록이 모두 삭제되며 복구할 수 없습니다.</p><button value="delete">계정 삭제</button><p role="alert"></p></form></details>')
   $('#manage').insertAdjacentHTML('beforeend','<label>6번 기록 가져오기 · 계획이 없는 계정에서 본인의 JSON만 선택하세요.<input id="legacy" type="file" accept=".json"></label>')
   $('#legacy').onchange=async e=>{
     const file=e.target.files[0]
     if(!file||!confirm('선택한 6번 기록을 현재 로그인한 계정에 복사할까요?'))return
     try{
       const r=await fetch('/api?import',{method:'POST',headers:{'Content-Type':'application/json'},body:await file.text()})
       if(!r.ok)throw Error()
       location.reload()
     }catch{alert('계획이 이미 있거나 파일을 가져올 수 없습니다. 6번 백업과 로그인 상태를 확인하세요.')}
   }
   $('#security').onsubmit=async e=>{
     e.preventDefault()
     const action=e.submitter.value, data=Object.fromEntries(new FormData(e.target))
     const msg=$('#security [role=alert]')
     if(action==='change'&&(data.next.length<12||data.next===data.password)){msg.textContent='기존과 다른 12자 이상의 새 비밀번호를 입력하세요.';return}
     if(action==='delete'&&!confirm('계정과 모든 기록을 영구 삭제할까요?'))return
     try{await auth({action,...data})}catch{msg.textContent='처리하지 못했습니다. 비밀번호와 로그인 상태를 확인하세요.'}
     e.target.reset()
   }
 }

 $('#export').hidden=$('#logout').hidden=false
 $('#logout').onclick=()=>auth({action:'logout'}).catch(()=>alert('로그아웃에 실패했습니다. 연결 후 다시 시도하세요.'))
 window.onpageshow=e=>{if(e.persisted)location.reload()}
}

const $=s=>document.querySelector(s),root=$('#root'),dialog=$('dialog'),form=$('form')
let db,pid,tab=0,metric=-1,busy=false,f={}
const esc=v=>String(v??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
const kst=()=>new Date(Date.now()+32400000).toISOString().slice(0,16)
const priorities=['높음','보통','낮음']
const btn=(label,a,id=0,c='')=>'<button type="button" class="'+c+'" data-a="'+a+'" data-id="'+id+'">'+esc(label)+'</button>'
const options=(arr,v)=>arr.map(x=>'<option '+(x===v?'selected':'')+'>'+esc(x)+'</option>').join('')
const select=(k,arr)=>'<select aria-label="'+k+'" data-filter="'+k+'">'+options(arr,f[k])+'</select>'
const current=id=>db.versions.findLast(x=>x.plan===id)
const logs=t=>db.logs.filter(l=>l.task===t.id)
const sum=(arr)=>arr.reduce((s,x)=>s+x.minutes,0)
const done=t=>db.completions.some(x=>x.task===t.id)
const late=t=>!done(t)&&t.due<kst().slice(0,10)
const blocked=t=>logs(t).some(l=>l.reason)
const tasks=()=>db.tasks.filter(t=>t.plan===pid)
const review=()=>db.reviews.find(r=>r.plan===pid)
const details=p=>esc(p.start)+' ~ '+esc(p.end)+'　·　'+esc(p.priority)+' 우선순위　·　예상 '+p.minutes+'분<p>성공 기준　'+esc(p.goal)+'</p>'
const courseStart='2026-11-18',courseEnd='2027-02-22'
const stages=[
 ['2026-11-30','교육과정 적응 및 개발 환경 구축'],
 ['2026-12-13','프로그래밍 기초 및 기본 개념 학습'],
 ['2026-12-27','프로그래밍 기초와 코드 읽기'],
 ['2027-01-10','AI 활용과 오류 해결'],
 ['2027-01-24','데이터베이스와 GitHub'],
 ['2027-02-07','직접 프로젝트 제작하기'],
 [courseEnd,'프로젝트 완성과 발표 준비']
]
const days=(a,b)=>(Date.parse(b)-Date.parse(a))/86400000
const plus=(date,n)=>new Date(Date.parse(date)+86400000*n).toISOString().slice(0,10)
const md=s=>s.slice(5).replace('-','.')
const weeks=[]
for(let start=courseStart;start<=courseEnd;){
 const sunday=plus(start,(7-new Date(start).getUTCDay())%7)
 const end=sunday>courseEnd?courseEnd:sunday
 weeks.push({start,end})
 start=plus(end,1)
}
const lessons=['개발 도구 설치와 환경 확인','개발 환경에서 첫 프로그램 실행','변수와 조건문 연습','반복문과 함수 연습','변수와 조건문으로 마감일 판정하기','반복문과 함수로 완료 개수 세기','AI에 요구사항을 전달하고 결과 검토하기','오류 재현과 수정 전후 비교','SQL로 계획과 할 일 연결하기','Git으로 변경 이력 관리하고 GitHub에 올리기','작은 프로젝트의 성공 기준과 화면 설계하기','핵심 기능 구현과 데이터 저장 확인','예외 처리와 사용자 테스트','시연 준비와 발표 연습','최종 제출과 회고']
const goals=['','','','','마감일이 어제·오늘·내일인 경우를 나누고 지연 여부를 코드로 설명한다.','할 일 목록을 순회하는 함수를 작성하고 완료 건수가 맞는지 확인한다.','AI에 통과 기준을 제시하고 답변에서 수정한 내용을 한 가지 설명한다.','오류가 발생하는 조건을 기록하고 수정 후 같은 조건에서 다시 확인한다.','SQL로 계획 하나에 속한 할 일 목록을 조회한다.','변경 내용을 검토하고 커밋한 뒤 GitHub에서 확인한다.','핵심 기능 하나와 통과 기준을 정하고 화면 흐름을 그린다.','직접 만든 기능을 시연하고 새로고침 후 데이터가 유지되는지 확인한다.','빈 값과 중복 입력을 테스트하고 수정 사항을 기록한다.','프로젝트의 목적과 동작 원리를 3분 안에 설명한다.','제출 링크를 확인하고 다음에 개선할 점을 한 가지 기록한다.']
let scheduleOpen=false
function course(today=kst().slice(0,10)){
 const total=days(courseStart,courseEnd)+1,day=Math.min(total,Math.max(0,days(courseStart,today)+1)),left=days(today,courseEnd),percent=Math.round(day*100/total)
 const idx=weeks.findIndex(w=>w.start<=today&&today<=w.end)
 const stage=stages.findIndex(([end])=>today<=end)
 const label=idx<0?(day?'교육 종료':'교육 시작 전'):(idx+1)+'주차 · '+day+'일차 / '+total+'일'
 const rows=weeks.map(({start,end},i)=>{
 const matches=db.plans.filter(x=>{const p=current(x.id);return p.start<=end&&p.end>=start})
 return '<div class="week '+(i===idx?'now':'')+'"><div><b>'+(i+1)+'주차 '+(i===idx?'· 이번 주':'')+'</b><br><small>'+md(start)+' – '+md(end)+'</small></div><div>'+
 '<div class="topic"><small>'+(i>=4?'맞춤 추천':'제안')+'　</small>'+lessons[i]+'</div>'+
 matches.map(x=>{
 const items=db.tasks.filter(t=>t.plan===x.id)
 return '<div>'+btn(current(x.id).title,'pick',x.id,'linkplan')+'<small>완료 '+items.filter(done).length+'/'+items.length+'개 · 실제 '+sum(items.flatMap(logs))+'분</small></div>'
 }).join('')+'</div>'+(matches.some(x=>current(x.id).title===lessons[i])?'':btn('계획 작성','weekly',i))+'</div>'
 }).join('')
 return '<section class="course"><div class="row"><b>교육 프로젝트　'+label+'</b><b class="push">'+(left<0?'종료':left?'D-'+left:'D-Day')+'</b></div><div class="row"><small>2026.11.18 – 2027.02.22</small><b class="push">기간 진행률 '+percent+'%</b></div><progress aria-label="교육 기간 진행률" max="100" value="'+percent+'"></progress>'+
 (idx>=0?'<p>일정상 '+(stage+1)+'단계　'+stages[stage][1]+'</p>':'')+
 '<details id="schedule" '+(scheduleOpen?'open':'')+'><summary>수료까지 맞춤 일정과 주차별 계획 보기</summary><p>등록한 계획은 기간이 겹치는 주마다 표시합니다. 완료 수와 실행 시간은 해당 계획 전체 기준입니다. 추천 주제는 별도 계획으로 저장할 수 있습니다. 기존 계획은 제목을 누르면 열립니다.</p>'+
 '<div class="stages">'+stages.map(([end,t],i)=>'<div class="'+(idx>=0&&stage===i?'now':'')+'"><small>'+(i+1)+'단계 · '+md(i?plus(stages[i-1][0],1):courseStart)+' – '+md(end)+'</small><br>'+t+'</div>').join('')+'</div><h2>주차별 계획</h2><small>월요일부터 일요일까지 · 첫 주와 마지막 주는 교육 기간만 표시</small>'+rows+'</details></section>'
}

async function load(){
 const res=await fetch('/api');if(res.status===401)return signIn();if(!res.ok)throw Error()
 db=await res.json();showAccount();observe()
 if(!current(pid)){
 const lastTask=db.tasks.find(t=>t.id===db.logs.at(-1)?.task)
 pid=lastTask?.plan??db.plans.at(-1)?.id
 }
 render()
}
const skills=[
 ['코드 이해','변수와 조건문의 역할을 설명한다','함수의 입력과 반환값을 예측한다','기존 함수를 수정하고 결과를 검증한다','다이어리의 지연 판정 함수에 어제·오늘·내일을 넣었을 때 결과를 먼저 적고 실제 값과 비교하세요.'],
 ['문제 해결','문제를 다시 일으키는 순서를 적는다','예상 결과와 실제 결과를 비교해 원인을 찾는다','수정한 뒤 정상 사례와 예외를 다시 확인한다','연습용 코드에서 날짜 조건 하나를 바꿔 보고, 어떤 테스트가 실패하는지 기록하세요.'],
 ['AI 활용과 판단','요구사항과 통과 기준을 구분해 작성한다','AI 답변의 가정을 찾아 직접 확인한다','제안을 채택하거나 수정한 이유를 설명한다','AI에게 완료율 계산을 요청하고 할 일이 0개일 때의 결과까지 확인해 보세요.'],
 ['컴퓨터 기초','CPU와 메모리의 역할을 구분한다','메모리와 저장 장치의 차이를 설명한다','운영체제가 프로그램에 자원을 배분하는 과정을 설명한다','문서를 열고 편집하고 저장할 때 CPU, 메모리, 저장 장치가 하는 일을 그림으로 그리세요.'],
 ['리눅스 활용','터미널에서 폴더를 만들고 이동한다','실습 파일의 읽기·쓰기 권한을 해석한다','직접 실행한 프로세스의 PID를 확인한다','실습 폴더에서 만든 파일의 권한을 확인하고 소유자와 다른 사용자가 할 수 있는 일을 비교하세요.'],
 ['네트워크','IP 주소와 포트를 구분한다','DNS가 하는 일을 설명한다','HTTP 요청과 응답의 차이를 설명한다','웹 주소를 입력하고 화면이 뜨기까지 DNS 조회와 HTTP 요청·응답을 순서대로 적으세요.'],
 ['데이터베이스','계획과 할 일을 연결하는 키를 찾는다','연습용 테이블에서 데이터 생성·조회·수정·삭제를 해본다','중복 완료를 막는 제약 조건을 설명한다','소스의 스키마에서 plans, tasks, logs를 찾아 각 ID가 어떤 행을 가리키는지 연결해 보세요.'],
 ['Git과 GitHub','변경 파일과 차이를 확인한다','관련된 변경만 골라 커밋한다','브랜치에서 작업하고 변경 이력을 검토한다','연습 저장소에서 README를 한 줄 바꾸고 diff 확인부터 커밋 이력 확인까지 진행하세요.'],
 ['프로젝트 관리','성공 기준과 예상 시간을 정한다','실제 시간과 막힘 사유를 기록한다','회고에서 찾은 개선점을 다음 계획에 반영한다','한 가지 할 일을 골라 예상 시간과 실제 시간의 차이를 계산하고 다음 계획에서 바꿀 점을 적으세요.']
]
const priorityOrder=[0,2,1,6,7,8],reviewOrder=[3,4,5]
function roadmap(today=kst().slice(0,10)){
 return '<div class="path"><b>수료까지 맞춤 일정</b>'+stages.slice(2).map(([end,title],i)=>{
 const start=plus(stages[i+1][0],1),now=start<=today&&today<=end
 const w=weeks.findIndex(x=>x.end>=start&&x.end>=(now?today:start))
 return '<div class="phase '+(now?'current':'')+'"><small>'+md(start)+' – '+md(end)+'</small><div><b>'+(now?'이번 단계 · ':'')+title+'</b><br>'+lessons[w]+'</div>'+btn('계획 작성','weekly',w)+'</div>'
 }).join('')+'</div>'
}
let skillIndex=0
function skillPage(){
 const checked=new Set(db.skills.map(x=>x.id))
 const scores=skills.map((_,i)=>[1,2,3].filter(n=>checked.has(i*3+n)).length)
 const i=skillIndex,s=skills[i],n=scores[i],total=checked.size
 const next=[...priorityOrder,...reviewOrder].find(j=>scores[j]<3)
 return '<div class="row"><h2>수료 역량 관리</h2><b class="push">전체 '+total+' / 27 · '+Math.round(total*100/27)+'%</b></div>'+
 '<progress aria-label="전체 역량 체크 비율" max="27" value="'+total+'"></progress><p>직접 해보고 설명할 수 있는 항목을 체크하세요. 달성률은 체크한 항목의 비율이며, 미확인은 아직 점검하지 않았다는 뜻입니다.</p>'+
 (total===27?'<p>모든 항목을 확인했어요. 프로젝트를 처음 보는 사람에게 설명해 보세요.</p>':'<div class="focusline">다음 추천　'+btn(skills[next][0]+' →','skill',next,'primary')+'　<small>우선 학습 6개 분야를 먼저 점검하고 기초 3개 분야를 복습하세요.</small></div>')+
 '<div class="skillboard"><div class="skillmenu">'+[priorityOrder,reviewOrder].map((group,g)=>'<b class="groupname">'+(g?'기초 지식 있음 · 복습 3개':'우선 학습 · 6개')+'</b>'+group.map((j,k)=>'<button type="button" data-a="skill" data-id="'+j+'" aria-pressed="'+(i===j)+'" class="'+(i===j?'active':'')+'"><span>'+(g?'':(k+1)+'. ')+skills[j][0]+'</span><b>'+Math.round(scores[j]*100/3)+'%</b></button>').join('')).join('')+'</div>'+
 '<article class="skillcard"><small>자가 점검　'+n+' / 3</small><h2>'+s[0]+'</h2><progress aria-label="'+s[0]+' 달성률" value="'+n+'" max="3"></progress>'+
 s.slice(1,4).map((x,k)=>{const id=i*3+k+1,yes=checked.has(id);return '<button type="button" class="checkrow" role="checkbox" aria-checked="'+yes+'" data-a="checkskill" data-id="'+id+'"><span>'+(yes?'✓':'')+'</span>'+x+'</button>'}).join('')+
 '<div class="practice"><b>'+(n===3?'복습 방법':'추천 실습')+'</b><p>'+s[4]+'</p>'+btn('실습 계획 작성','practice',i)+'</div><small>체크 내역은 공개 다이어리에 저장되며 할 일 완료 수와 별도로 집계됩니다.</small></article></div>'+roadmap()
}

function render(){
 const p=current(pid),ts=tasks(),count=ts.filter(done).length
 root.innerHTML=course()+'<section class="hero"><div class="row"><small>나의 공부 계획</small><div class="push"></div>'+
 (p?'<select id="plans" aria-label="계획 선택">'+db.plans.map(x=>'<option value="'+x.id+'" '+(pid===x.id?'selected':'')+'>'+esc(current(x.id).title)+'</option>').join('')+'</select>':'')+btn('＋ 새 계획','plans',0,'primary')+'</div>'+
 (p?'<h1>'+esc(p.title)+'</h1>'+details(p)+(db.plans.find(x=>x.id===pid).improvement?'<p>이전 회고에서 반영　'+esc(db.plans.find(x=>x.id===pid).improvement)+'</p>':'')+
 '<div class="row">완료 '+count+' / '+ts.length+'개<div class="push"></div>'+btn('계획 수정','plans',pid)+btn('수정 이력','history')+btn('삭제','-plans',pid)+'</div><progress value="'+count+'" max="'+(ts.length||1)+'"></progress>':'<h1>이번 계획의 성공 기준은 무엇인가요?</h1>기간과 목표를 정하고, 매일의 실행을 기록해 보세요.')+'</section>'+
 '<nav>'+['할 일','실행','회고','수료 역량 관리'].map((x,i)=>btn(x,'tab',i,i===tab?'active':'')).join('')+'</nav><section id="body">'+
 (tab===3?skillPage():!p?'<div class="empty"><h2>아직 등록한 계획이 없어요</h2><p>계획을 만들면 할 일과 실행 기록을 연결할 수 있어요.</p>'+btn('첫 계획 만들기','plans',0,'primary')+'</div>':tab===2?see(ts):tab===1?'<h2>실행 기록 · '+ts.flatMap(logs).length+'건</h2><small>서울 시간 기준 · 할 일별로 시작과 종료를 기록하세요.</small>'+cards(ts):'<div class="row"><h2>할 일</h2><div class="push"></div>'+btn('＋ 할 일 추가','tasks',0,'primary')+'</div><div class="tools"><input type="search" placeholder="할 일 또는 태그 검색" value="'+esc(f.q)+'" data-filter="q">'+select('상태',['전체 상태','진행 중','완료','지연','막힘'])+select('우선순위',['전체 우선순위',...priorities])+select('정렬',['마감일 빠른 순','우선순위 높은 순','예상 시간 긴 순','등록 순'])+'</div><small>같은 값은 먼저 등록한 순서로 표시합니다.</small><div id="list"></div>')+'</section>'
 if($('#list'))list()
}
document.addEventListener("toggle",e=>{if(e.target.id==="schedule"&&e.target.isConnected)scheduleOpen=e.target.open},true)
function list(){
 let ts=tasks().filter(t=>(t.title+' '+t.tag).toLowerCase().includes((f.q||'').toLowerCase())&&(!priorities.includes(f.우선순위)||t.priority===f.우선순위)&&({'진행 중':!done(t),완료:done(t),지연:late(t),막힘:blocked(t)}[f.상태]??true))
 ts.sort((a,b)=>({'우선순위 높은 순':priorities.indexOf(a.priority)-priorities.indexOf(b.priority),'예상 시간 긴 순':b.minutes-a.minutes,'등록 순':0}[f.정렬]??a.due.localeCompare(b.due))||a.id-b.id)
 $('#list').innerHTML=cards(ts)
}
function cards(ts){
 return ts.map(t=>'<article><div class="row">'+(tab===0?btn(done(t)?'✓ 완료 취소':'○ 완료',done(t)?'-completions':'completions',t.id,done(t)?'active':''):'')+'<b>'+esc(t.title)+'</b> '+(late(t)?'<em>지연</em>':done(t)?'완료':'진행 중')+(blocked(t)?' · 막힘':'')+'<div class="push"></div>'+btn('＋ 실행 기록','newlog',t.id)+(tab===0?btn('수정','tasks',t.id)+btn('삭제','-tasks',t.id):'')+'</div><small>마감 '+esc(t.due)+'　·　'+esc(t.priority)+'　·　#'+esc(t.tag)+'　·　예상 '+t.minutes+'분 / 실제 '+sum(logs(t))+'분</small>'+
 (tab===0?'':logs(t).map(l=>'<article class="muted"><div class="row">'+esc(l.start.replace('T',' '))+' ~ '+esc(l.end.replace('T',' '))+'　'+l.minutes+'분<div class="push"></div>'+btn('수정','logs',l.id)+btn('삭제','-logs',l.id)+'</div>막힘 사유　'+esc(l.reason||'없음')+'</article>').join(''))+'</article>').join('')||'<p class="empty">해당하는 할 일이 없습니다.</p>'
}
function see(ts){
 ts=ts.filter(t=>(!f.from||t.due>=f.from)&&(!f.to||t.due<=f.to))
 const r=review(),actual=sum(ts.flatMap(logs)),est=sum(ts),names=['계획','완료','지연','막힘','예상','실제','차이'],sets=[ts,ts.filter(done),ts.filter(late),ts.filter(blocked),ts,ts.filter(t=>logs(t).length),ts]
 return '<h2>기간별 회고</h2><div class="tools">마감일 기준 '+['from','to'].map(k=>'<input aria-label="'+k+'" data-filter="'+k+'" type="date" value="'+esc(f[k])+'">').join(' ~ ')+btn('전체 기간','reset')+'</div><small>서울 기준 · 차이 = 실제 − 예상 · 숫자를 누르면 근거 기록이 열립니다.</small><div class="grid">'+names.map((x,i)=>'<button data-a="metric" data-id="'+i+'" class="'+(metric===i?'active':'')+'">'+x+'<b>'+(i<4?sets[i].length+'개':[est,actual,actual-est][i-4]+'분')+'</b></button>').join('')+'</div>'+
 '<article class="muted"><h2>이번 계획 돌아보기</h2>'+(r?'<p>'+esc(r.note)+'</p><p>개선점　'+esc(r.improvement)+'</p>'+btn('다음 계획에 반영','next',0,'primary')+' '+btn('수정','reviews',pid)+' '+btn('삭제','-reviews',pid):btn('회고 작성','reviews',pid,'primary'))+'</article>'+(metric>=0?'<h2 id="evidence">'+names[metric]+' 근거 기록</h2>'+cards(sets[metric]):'')
}
function edit(kind,id,parent,draft={}){
 const obj=(kind==='plans'?current(id):kind==='reviews'?review():db[kind].find(x=>x.id===id))||{}
 const fields={plans:['title','start','end','priority','goal','minutes'],tasks:['title','due','priority','tag','minutes'],logs:['start','end','reason'],reviews:['note','improvement']}[kind]
 const names={title:kind==='plans'?'계획명':'할 일',start:'시작',end:'종료',due:'마감일',priority:'우선순위',tag:'태그',goal:'성공 기준',minutes:'예상 시간(분)',reason:'막힘 사유 (선택)',note:'회고',improvement:'다음 계획에 반영할 개선점'}
 form.innerHTML='<h2>'+({plans:'계획',tasks:'할 일',logs:'실행 기록',reviews:'회고'}[kind])+' '+(obj.title||obj.note||obj.start?'수정':'등록')+'</h2>'+(kind==='plans'&&parent?'반영할 개선점　'+esc(review().improvement):kind==='logs'?esc(db.tasks.find(t=>t.id===(parent||obj.task)).title)+' · 서울 시간 / 소요 분 자동 계산':'')+
 fields.map(k=>{
 const type=k==='minutes'?'number':['start','end','due'].includes(k)?kind==='logs'?'datetime-local':'date':'text'
 const v=obj[k]??draft[k]??(type==='date'?k==='due'?current(pid).end:kst().slice(0,10):type==='datetime-local'?kst():k==='goal'&&parent&&kind==='plans'?review().improvement:'')
 return '<label>'+names[k]+(k==='priority'?'<select name="priority">'+options(priorities,obj.priority||'보통')+'</select>':'<input maxlength="1000" '+(k==='reason'?'':'required ')+(type==='number'?'min="1" max="1000000" ':'')+'name="'+k+'" type="'+type+'" value="'+esc(v)+'">')+'</label>'
 }).join('')+'<div class="row">'+btn('취소','close')+'<button class="primary">저장</button></div>'
 form.onsubmit=e=>{e.preventDefault();save({kind,id,parent,...Object.fromEntries(new FormData(form))})}
 dialog.showModal()
}
async function save(b){
 if(busy)return
 busy=true
 try{
 const r=await fetch('/api',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(b)});if(r.status===401)return location.reload()
 if(!r.ok){alert('저장 실패 · 필수 항목과 기간을 확인하세요. 실행 종료는 시작보다 늦어야 합니다.');return}
 const data=await r.json()
 if(b.kind==='plans'&&!b.id){pid=data.id;tab=0;if(location.hash==='#skills')history.replaceState(null,'',location.pathname);f={}}
 dialog.close();await load()
 }catch{alert('서버 응답을 확인할 수 없습니다. 새로고침 후 저장 여부를 확인하세요.')}finally{busy=false}
}
document.oninput=e=>{
 const k=e.target.dataset.filter
 if(k){f[k]=e.target.value;if(tab===0)list();else render()}
}
document.onchange=e=>{if(e.target.id==='plans'){pid=+e.target.value;metric=-1;f={};render()}}
document.onclick=e=>{
 const el=e.target.closest('[data-a]');if(!el||busy||e.detail>1)return
 const a=el.dataset.a,id=+el.dataset.id
 if(a==='weekly')return edit('plans',0,null,{...weeks[id],title:lessons[id],goal:goals[id]})
 if(a==='pick'){history.replaceState(null,'',location.pathname);pid=id;tab=0;metric=-1;f={};scheduleOpen=false;render();$('.hero').scrollIntoView();return}
 if(a==='close')return dialog.close()
 if(a==='history'){
 form.innerHTML='<h2>계획 수정 이력</h2>'+db.versions.filter(v=>v.plan===pid).map((v,i)=>'<article><small>'+(i?'수정 '+i:'최초 계획')+' · '+esc(v.saved)+' UTC</small><h2>'+esc(v.title)+'</h2>'+details(v)+'</article>').join('')+btn('닫기','close')
 form.onsubmit=e=>e.preventDefault();return dialog.showModal()
 }
 if(a==='skill'){skillIndex=id;render();return $('.skillcard').scrollIntoView({block:'nearest'})}
 if(a==='checkskill')return save({kind:'skills',id,remove:db.skills.some(x=>x.id===id)})
 if(a==='practice')return edit('plans',0,null,{title:skills[id][0]+' 실습',goal:skills[id][4]})
 if(a==='tab'){tab=id;history.replaceState(null,'',id===3?'#skills':location.pathname);metric=-1;return render()}
 if(a==='metric'){metric=id;render();return $('#evidence').scrollIntoView({block:'start'})}
 if(a==='reset'){f.from=f.to='';return render()}
 if(a==='completions'||a==='-completions')return save({kind:'completions',id,remove:a.startsWith('-')})
 if(a.startsWith('-')){if(confirm('이 항목과 하위 기록을 모두 삭제할까요? 복구할 수 없습니다.'))save({kind:a.slice(1),id,remove:true});return}
 if(a==='next')return edit('plans',0,pid)
 if(a==='newlog')return edit('logs',0,id)
 edit(a,id,a==='tasks'?pid:null)
}
if(typeof window!=='undefined'){
 if(location.hash==='#skills')tab=3
 window.onhashchange=()=>{if(location.hash==='#skills')tab=3;else if(tab===3)tab=0;if(db)render()}
}
load().catch(()=>root.textContent='서버에서 기록을 불러오지 못했습니다. 연결 후 새로고침하세요.')









