// The provider origin is fixed. Never forward authorization to a supplied URL.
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
function mediaUrl(outputs) {
  const todo=[outputs]
  while(todo.length) {
    const value=todo.shift()
    if(value && typeof value==='object') todo.push(...Object.values(value))
    else if(typeof value==='string' && value.startsWith('https://')) {
      try {
        const u=new URL(value)
        if(!u.username&&!u.password&&!u.port&&(u.hostname==='youart.ai'||u.hostname.endsWith('.youart.ai')))return u.href
      } catch {}
    }
  }
}
export async function onRequestPost({request}) {
  if(request.headers.get('Origin')!==new URL(request.url).origin) return reply({error:'Invalid origin.'},403)
  const auth=request.headers.get('Authorization')||''
  if(!/^Bearer ya_[a-zA-Z0-9_.-]{12,400}$/.test(auth))return reply({error:'Enter a valid YouArt API key.'},401)
  const length=Number(request.headers.get('Content-Length'))
  if(length>12000)return reply({error:'Request too large.'},413)
  const chunks=[]
  let bytes=0,data
  try{
    for await (const part of request.body) {
      bytes+=part.byteLength
      if(bytes>12000)return reply({error:'Request too large.'},413)
      chunks.push(part)
    }
    data=JSON.parse(await new Blob(chunks).text())
    if(!data||typeof data!=='object')throw Error()
  }catch{return reply({error:'Invalid request.'},400)}
  let url=base
  const options={headers:{Authorization:auth},redirect:'error',signal:AbortSignal.timeout(30000)}
  if(data.action==='status'&&typeof data.id==='string'&&idPattern.test(data.id)) url+='/'+data.id
  else if(data.action==='submit'){
    if(typeof data.model!=='string'||!/^[a-zA-Z0-9][a-zA-Z0-9_.-]{0,99}$/.test(data.model)||
       typeof data.prompt!=='string'||!data.prompt.trim()||data.prompt.length>2000||
       typeof data.idempotencyKey!=='string'||!/^[0-9a-f-]{36}$/i.test(data.idempotencyKey))
      return reply({error:'Enter a valid model and a prompt of up to 2,000 characters.'},400)
    const params={prompt:data.prompt.trim()}
    const ratio=data.ratio||'1:1'
    const sizes={'1:1':'square_hd','4:3':'landscape_4_3','3:4':'portrait_4_3','16:9':'landscape_16_9','9:16':'portrait_16_9'}
    if(!Object.hasOwn(sizes,ratio))return reply({error:'Invalid aspect ratio.'},400)
    if(data.model==='GptImage2Generate')Object.assign(params,{image_size:sizes[ratio],output_format:['png','jpeg','webp'].includes(data.format)?data.format:'png',quality:'medium',num_images:1})
    if(['NanoBanana3Generate','NanoBanana21Generate'].includes(data.model))Object.assign(params,{aspect_ratio:ratio,resolution:['1K','2K','4K'].includes(data.resolution)?data.resolution:'1K',num_images:1})
    if(['SeedancePro25VideoGenerate','KlingV30VideoGenerate'].includes(data.model)){
      if(!['16:9','1:1','9:16'].includes(ratio)||!['4','5','6','8','10'].includes(data.duration))return reply({error:'Invalid video settings.'},400)
      Object.assign(params,{mode:'create',duration:data.duration,aspect_ratio:ratio},data.model.startsWith('Kling')?{sound:data.sound===true,quality:'standard'}:{resolution:data.resolution==='1080p'?'1080p':'720p'})
    }
    options.method='POST'
    options.headers['Content-Type']='application/json'
    options.headers['Idempotency-Key']=data.idempotencyKey
    options.body=JSON.stringify({model:data.model,params})
  }else return reply({error:'Invalid job or request.'},400)
  try{
    const res=await fetch(url,options)
    if(!res.ok)return reply({error:errors[res.status]||'YouArt could not process the request.'},errors[res.status]?res.status:502)
    const job=await res.json()
    const id=job.id||data.id
    if(!id||!idPattern.test(id))throw Error()
    return reply({id,status:job.status||'queued',url:mediaUrl(job.outputs)})
  }catch{return reply({error:'YouArt did not return a usable response. Check your job before retrying.'},502)}
}
