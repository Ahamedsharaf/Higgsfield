// Shared by the browser worker for custom providers and the fixed OpenAI Pages route.
export function apiRoot(endpoint){
 const u=new URL(endpoint)
 if(u.protocol!=='https:'||u.username||u.password||u.hash||u.search)throw Error('Use a trusted HTTPS base URL without query parameters.')
 u.pathname=u.pathname.replace(/\/(?:images\/generations|models|audio\/speech|videos)\/?$/,'').replace(/\/+$/,'')
 return u.href.replace(/\/+$/,'')
}
export async function catalog(base,key,model){
 const rows=[],seen=new Set()
 let cursor=''
 for(let page=0;page<30;page++){
  const url=base+'/models'+(model?'/'+encodeURIComponent(model):cursor?'?'+cursor:'')
  const res=await fetch(url,{headers:{Authorization:'Bearer '+key},credentials:'omit',redirect:'error',referrerPolicy:'no-referrer',signal:AbortSignal.timeout(20000)})
  if(!res.ok)throw Error(res.status===401?'API key rejected.':res.status===403?'Model access denied. Check model read permissions.':'Could not list models (HTTP '+res.status+').')
  const payload=await res.json()
  if(model)return payload.data||payload
  const data=payload.data??payload
  const group=data.models||data.items||payload.models||data
  const list=Array.isArray(group)?group:Object.entries(group).flatMap(([type,rows])=>Array.isArray(rows)?rows.map(m=>typeof m==='string'?{id:m,type}:{type,...m}):[])
  if(!Array.isArray(list))throw Error('Unexpected model list.')
  rows.push(...list)
  const next=payload.next_cursor||payload.pagination?.next_cursor||data.next_cursor
  const after=payload.has_more&&(payload.last_id||list.at(-1)?.id)
  cursor=next?'cursor='+encodeURIComponent(next):after?'after='+encodeURIComponent(after):''
  if(!cursor||seen.has(cursor))break
  seen.add(cursor)
 }
 return rows.map(m=>{
  if(typeof m==='string')return {id:m}
  const id=[m.model_id,m.model_key,m.id,m.model,m.slug,m.key,m.name].find(v=>typeof v==='string'&&v)
  return {id,pricing:m.pricing||m.prices||m.price_options,name:m.display_name||m.label||m.title||m.name,
   type:[m.kind,m.type,m.output_kind,m.output_media_type,m.media_kind,m.category,m.modality,m.media_type,m.output_type,m.model_type,m.output_modality,m.output_modalities,m.architecture?.output_modalities,m.capabilities?.output_modalities,m.task].flat().filter(v=>typeof v==='string').join(' ')}
 }).filter(m=>typeof m.id==='string'&&m.id.length<=180)
}
export async function compatible(base,key,input){
 const {action,model,prompt,id,voice,speed,instructions,size,duration}=input
 if(action==='models')return {models:await catalog(base,key)}
 if(!['speech','image','video','status','content'].includes(action))throw Error('Unsupported operation.')
 if(['status','content'].includes(action)){
  if(!/^[a-z0-9_-]{1,150}$/i.test(id))throw Error('Invalid video ID.')
 }else if(!model||model.length>180||typeof prompt!=='string'||!prompt.trim()||prompt.length>(action==='video'?100000:action==='image'?20000:4000))throw Error('Check the prompt and model.')
 const headers={Authorization:'Bearer '+key}
 const init={headers,credentials:'omit',redirect:'error',referrerPolicy:'no-referrer',signal:AbortSignal.timeout(180000)}
 let path='/videos/'+id
 if(action==='content')path+='/content'
 if(action==='speech'||action==='image'){
  path=action==='speech'?'/audio/speech':'/images/generations'
  headers['Content-Type']='application/json'
  init.method='POST'
  init.body=JSON.stringify(action==='speech'?{model,input:prompt,voice:voice||'alloy',response_format:'mp3',speed:Number(speed)||1,
   ...(!/^tts-1/.test(model)&&instructions?{instructions}:{} )}:{model,prompt,n:1,size,...(input.quality?{quality:input.quality}:{})})
 }
 if(action==='video'){
  path='/videos'
  init.method='POST'
  init.body=new FormData()
  for(const [k,v] of Object.entries({model,prompt,size,seconds:duration}))init.body.set(k,v)
 }
 const res=await fetch(base+path,init)
 if(!res.ok)throw Error(({401:'Provider rejected your key.',403:'Model access denied.',429:'Check the provider quota or wait a minute.'})[res.status]||'Provider returned HTTP '+res.status+'. Check model support and settings.')
 if(action==='content'||action==='speech'||(action==='video'&&res.headers.get('Content-Type')?.startsWith('video/'))){
  const mime=(res.headers.get('Content-Type')||'').split(';')[0]
  const type=action==='speech'?'audio/mpeg':'video/mp4'
  if(mime&&!mime.startsWith(type.split('/')[0]+'/')&&mime!=='application/octet-stream')throw Error('Expected a media file.')
  return new Response(res.body,{headers:{'Content-Type':mime&&mime!=='application/octet-stream'?mime:type,'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}})
 }
 const result=await res.json()
 if(action==='image'){
  const image=result.data?.[0]?.b64_json
  if(typeof image!=='string'||image.length>35000000||!/^[a-zA-Z0-9+/=]+$/.test(image))throw Error('This endpoint must return data[0].b64_json.')
  return {image}
 }
 if(!result.id)throw Error('Missing video ID.')
 return {id:result.id,status:result.status,progress:result.progress}
}
