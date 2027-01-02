// Only an explicit, separately authorized correction contacts Sync. No YouArt keys.
const endpoint='https://api.sync.so/v2/generate'
const reply=(body,status=200)=>Response.json(body,{status,headers:{'Cache-Control':'no-store'}})
const jobId=id=>typeof id==='string'&&/^[a-z0-9][a-z0-9_-]{1,127}$/i.test(id)
function safeUrl(raw,input){
 try{
  if(typeof raw!=='string'||raw.length>4096)return false
  const u=new URL(raw)
  return u.protocol==='https:'&&!u.port&&!u.username&&!u.password&&
   (!input||u.hostname==='youart.ai'||u.hostname.endsWith('.youart.ai'))
 }catch{return false}
}
export async function onRequestPost({request}){
 if(request.headers.get('Origin')!==new URL(request.url).origin)return reply({error:'Invalid origin.'},403)
 const key=(request.headers.get('Authorization')||'').match(/^Bearer ([a-zA-Z0-9_.-]{12,400})$/)?.[1]
 if(!key||/^(ya_|sk-proj-)/.test(key))return reply({error:'Enter a Sync API key.'},401)
 let data
 try{
  let size=0
  const parts=[]
  for await(const b of request.body){
   if((size+=b.length)>12000)return reply({error:'Request too large.'},413)
   parts.push(b)
  }
  data=JSON.parse(await new Blob(parts).text())
 }catch{return reply({error:'Invalid request.'},400)}
 const headers={'x-api-key':key},options={method:'GET',headers,redirect:'error',signal:AbortSignal.timeout(25000)}
 let url=endpoint
 if(data?.action==='status'&&jobId(data.id))url+='/'+data.id
 else if(data?.action==='submit'&&data.confirmPaid===true&&safeUrl(data.video,true)&&safeUrl(data.audio,true)&&/^[a-f0-9-]{36}$/i.test(data.idempotencyKey)){
  headers['Content-Type']='application/json'
  headers['Idempotency-Key']=data.idempotencyKey
  options.method='POST'
  options.body=JSON.stringify({model:'sync-3',input:[{type:'video',url:data.video},{type:'audio',url:data.audio}],options:{sync_mode:'remap'}})
 }else return reply({error:'Check the video, recording and authorization.'},400)
 try{
  const res=await fetch(url,options)
  if(!res.ok){
   const message={400:'Check the input format and whether the links have expired.',401:'Sync rejected this key.',402:'Check Sync billing.',403:'Sync access denied.',429:'Sync is busy. Retry later.'}
   return reply({error:message[res.status]||'Sync could not process this request.'},res.status>=400&&res.status<=599?res.status:502)
  }
  const job=await res.json(),id=job.id||data.id
  if(!jobId(id)||data.action==='status'&&id!==data.id)throw Error()
  const status=String(job.status||'PENDING').toUpperCase()
  return reply({id,status,url:status==='COMPLETED'&&safeUrl(job.outputUrl,false)?job.outputUrl:undefined})
 }catch{return reply({error:'Sync did not respond. Check your job before retrying.'},502)}
}
