const tables=['plans','versions','tasks','logs','completions','reviews','skills']
export async function serve(req,db,assets){
 const path=new URL(req.url).pathname
 const response=(body,type='application/json',status=200)=>new Response(body,{status,headers:{'Content-Type':type+'; charset=utf-8','Cache-Control':'no-store','Content-Security-Policy':"default-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'",'X-Content-Type-Options':'nosniff'}})
 if(Object.hasOwn(assets,path))return response(...assets[path])
 if(path!='/api')return response('{}',undefined,404)
 const sql=(q,...args)=>args.length?db.prepare(q).bind(...args):db.prepare(q)
 try{
 if(req.method==='GET'){
 const results=await db.batch(tables.map(t=>sql('SELECT * FROM '+t+' ORDER BY 1')))
 return response(JSON.stringify(Object.fromEntries(tables.map((t,i)=>[t,results[i].results]))))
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
 if(kind==='skills'){check(Number.isInteger(id)&&id>=1&&id<=27);ops.push(sql(b.remove?'DELETE FROM skills WHERE id=?':'INSERT OR IGNORE INTO skills(id) VALUES (?)',id))}
 else if(b.remove){
 const key={plans:'id',tasks:'id',logs:'id',reviews:'plan',completions:'task'}[kind]
 check(typeof key==='string'&&id)
 ops.push(sql('DELETE FROM '+kind+' WHERE '+key+'=?',id))
 }else if(kind==='plans'){
 check(date('start')<=date('end'))
 if(!id)ops.push(parent?sql('INSERT INTO plans(previous,improvement) VALUES (?,(SELECT improvement FROM reviews WHERE plan=?))',parent,parent):sql("INSERT INTO plans(improvement) VALUES ('')"))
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
