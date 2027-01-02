// The provider origin is fixed. Never forward authorization to a supplied URL.
const MAX_BYTES = 1024 * 1024
const base = 'https://platform.youart.ai/v1/generations'
const idPattern = /^[a-z0-9][a-z0-9_-]{1,127}$/i
const errors = {
  400: 'Check the model ID and its required settings.',
  401: 'YouArt rejected this API key.',
  402: 'Your YouArt balance is insufficient.',
  403: 'Check the generations:write and generations:read scopes on your YouArt key.',
  404: 'YouArt could not find that model or job.',
  409: 'This request ID was already used. Check the original job in YouArt.',
  429: 'YouArt is busy. Wait a minute before checking again.'
}
const reply = (data,status=200) => Response.json(data,{status,headers:{'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}})
function mediaUrls(outputs) {
  const todo=[outputs], found=[]
  while(todo.length) {
    const value=todo.shift()
    if(value && typeof value==='object') todo.push(...Object.values(value))
    else if(typeof value==='string' && value.startsWith('https://')) {
      try {
        const u=new URL(value)
        if(!u.username&&!u.password&&!u.port&&(u.hostname==='youart.ai'||u.hostname.endsWith('.youart.ai')))found.push(u.href)
      } catch {}
    }
  }
  return [...new Set(found)].slice(0,20)
}
export async function onRequestPost({request}) {
  if(request.headers.get('Origin')!==new URL(request.url).origin) return reply({error:'Invalid origin.'},403)
  const auth=request.headers.get('Authorization')||''
  if(!/^Bearer ya_[a-zA-Z0-9_.-]{12,400}$/.test(auth))return reply({error:'Enter a valid YouArt API key.'},401)
  const length=Number(request.headers.get('Content-Length'))
  if(length>MAX_BYTES)return reply({error:'Request too large.'},413)
  const chunks=[]
  let bytes=0,data
  try{
    for await (const part of request.body) {
      bytes+=part.byteLength
      if(bytes>MAX_BYTES)return reply({error:'Request too large.'},413)
      chunks.push(part)
    }
    data=JSON.parse(await new Blob(chunks).text())
    if(!data||typeof data!=='object')throw Error()
  }catch{return reply({error:'Invalid request.'},400)}
  let url=base
  const options={headers:{Authorization:auth},redirect:'error',signal:AbortSignal.timeout(data.action==='status'?12000:30000),...(data.action==='status'?{cache:'no-store'}:{})}
  if(data.action==='status'&&typeof data.id==='string'&&idPattern.test(data.id)) url+='/'+data.id
  else if(data.action==='submit'){
    if(typeof data.model!=='string'||!/^[a-zA-Z0-9][a-zA-Z0-9_.-]{0,99}$/.test(data.model)||
       typeof data.prompt!=='string'||(!data.schemaVideo&&!data.prompt.trim())||data.prompt.length>100000||
       typeof data.idempotencyKey!=='string'||!/^[0-9a-f-]{36}$/i.test(data.idempotencyKey))
      return reply({error:'Enter a valid model and a prompt of up to 100,000 characters.'},400)
    const params={prompt:data.prompt.trim()}
    const ratio=data.ratio||'1:1'
    const sizes={'1:1':'square_hd','4:3':'landscape_4_3','3:4':'portrait_4_3','16:9':'landscape_16_9','9:16':'portrait_16_9'}
    if(!data.schemaVideo&&!/^(?:auto|adaptive|\d{1,3}:\d{1,3})$/.test(ratio))return reply({error:'Invalid aspect ratio.'},400)
    const family=data.model.toLowerCase().replace(/[^a-z0-9]/g,'')
    const resolution=['1K','2K','4K','8K','480p','720p','1080p'].includes(data.resolution)?data.resolution:null
    if(data.schemaVideo===true){
      // Only scalar settings; the provider validates its own schema and price.
      for(const [key,val] of Object.entries(data.fields||{})){
        if(!/^[a-zA-Z][a-zA-Z0-9_]{0,63}$/.test(key)||['prompt','__proto__','constructor','prototype'].includes(key))continue
        if(key==='enable_safety_checker'){params[key]=true;continue}
        if(typeof val==='boolean'||typeof val==='number'&&Number.isFinite(val)||typeof val==='string'&&val.length<=20000)params[key]=val
      }
    }else if(family.includes('gptimage')){
      if(!Object.hasOwn(sizes,ratio))return reply({error:'Choose a supported GPT Image aspect ratio.'},400)
      Object.assign(params,{image_size:sizes[ratio],output_format:['png','jpeg','webp'].includes(data.format)?data.format:'png',quality:['low','medium','high'].includes(data.quality)?data.quality:'medium',num_images:1})
    }else if(family.includes('nanobanana')){
      Object.assign(params,{aspect_ratio:ratio,resolution:resolution||'1K',num_images:1})
    }else if(family.includes('seedance')||family.includes('kling')&&data.duration){
      if(!/^(?:[3-9]|[12]\d|30)$/.test(data.duration))return reply({error:'Invalid duration.'},400)
      Object.assign(params,{duration:data.duration,aspect_ratio:ratio})
      if(family.includes('klingv30')||family==='kling30'){
        Object.assign(params,{mode:'create',sound:data.sound===true,quality:'standard'})
      }else{
        if(!family.includes('omni')&&family.includes('seedance'))params.mode='create'
        params.resolution=resolution||'720p'
      }
    }
    // Only permit known scalar parameters from the selected model's schema.
    const allowed=['aspect_ratio','duration','resolution','sound','generate_audio','quality','output_format','thinking_level','input_fidelity','background']
    for(const key of data.schemaVideo===true?[]:allowed){
      const val=data.fields?.[key]
      if(typeof val==='boolean'||typeof val==='string'&&/^[a-zA-Z0-9_.:-]{1,32}$/.test(val))params[key]=val
    }
    const inputs={}
    if(data.inputs){
      let count=0
      for(const [field,urls] of Object.entries(data.inputs)){
        if(!/^(?:images?|videos?|audios?|first_frame|start_frame|end_frame|keyframes?|reference_images?|reference_videos?|reference_audios?|source_video)$/.test(field)||!Array.isArray(urls))return reply({error:'Invalid reference field.'},400)
        for(const url of urls){
          if(++count>70||typeof url!=='string'||url.length>4096||!/^https:\/\//.test(url))return reply({error:'Invalid reference URL.'},400)
        }
        inputs[field]=urls
      }
    }
    if(/^(MuseVideo2Generate|muse-video-2)$/i.test(data.model)){
      if(inputs.first_frame?.length&&(inputs.image?.length||inputs.audio?.length))return reply({error:'Use first frame or references separately.'},400)
    }
    if(data.model==='SeedreamV55Generate'){
      params.mode=inputs.image?.length?'edit':'create'
      if(inputs.image?.length>10)return reply({error:'Seedream 5.5 accepts up to ten reference images.'},400)
    }
    if(data.masterUrl){
      const tracks=['audio','audios','reference_audio','reference_audios'].flatMap(k=>inputs[k]||[])
      if(tracks.length!==1||tracks[0]!==data.masterUrl)return reply({error:'Original audio is missing. Attach the recording again.'},400)
      if([params.generate_audio,params.sound,params.enable_audio].includes(false))return reply({error:'Audio must be enabled to match speech.'},400)
      if(/^Seedance(?:Flash|Pro)2[56]OmniReferenceGenerate$/i.test(data.model))params.generate_audio=true
      if(data.model==='LtxV25VideoGenerate'){
        // Audio determines the length rather than the text-to-video duration selector.
        delete params.duration
        params.generate_audio=true
      }
    }
    options.method='POST'
    options.headers['Content-Type']='application/json'
    options.headers['Idempotency-Key']=data.idempotencyKey
    options.body=JSON.stringify({model:data.model,params,...(Object.keys(inputs).length?{inputs}:{})})
  }else return reply({error:'Invalid job or request.'},400)
  try{
    const res=await fetch(url,options)
    if(!res.ok){
      let err;try{err=await res.json()}catch{}
      const msg=err?.error?.message||err?.message||err?.detail
      const safe=typeof msg==='string'&&res.status===400?msg.replace(/https?:\/\/\S+|ya_[a-zA-Z0-9_.-]+/g,'[redacted]').slice(0,500):null
      return reply({error:safe||errors[res.status]||'YouArt could not process the request.'},errors[res.status]?res.status:502)
    }
    const job=await res.json()
    const id=job.id||data.id
    if(!id||!idPattern.test(id))throw Error()
    const urls=mediaUrls(job.outputs)
    const video=urls.find(url=>/\.(mp4|mov|webm|m4v)(?:[?#]|$)/i.test(url))
    return reply({id,status:job.status||'queued',url:video||urls[0],urls,estimated_cost_usd:typeof job.estimated_cost_usd==='number'?job.estimated_cost_usd:null,usd_cost:typeof job.usd_cost==='number'?job.usd_cost:typeof job.usd_cost==='string'&&/^[0-9]+(?:\.[0-9]+)?$/.test(job.usd_cost)?Number(job.usd_cost):null,error:typeof job.error?.message==='string'?job.error.message.replace(/https?:\/\/\S+|ya_[a-zA-Z0-9_.-]+/g,'[redacted]').slice(0,300):undefined})
  }catch{return reply({error:'YouArt did not return a usable response. Check your job before retrying.'},502)}
}
