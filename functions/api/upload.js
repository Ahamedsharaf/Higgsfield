// Only the YouArt API receives the user's key. A signed PUT uses its own headers.
const root='https://platform.youart.ai/v1/uploads'
const reply=(data,status=200)=>Response.json(data,{status,headers:{'Cache-Control':'no-store'}})
export async function onRequestPost({request}){
 if(request.headers.get('Origin')!==new URL(request.url).origin)return reply({error:'Invalid origin.'},403)
 const auth=request.headers.get('Authorization')||''
 if(!/^Bearer ya_[a-zA-Z0-9_.-]{12,400}$/.test(auth))return reply({error:'Enter a valid YouArt key.'},401)
 const mime=(request.headers.get('Content-Type')||'').split(';')[0].toLowerCase()
 const type=({'audio/x-wav':'audio/wav','audio/wave':'audio/wav','audio/vnd.wave':'audio/wav','audio/mp3':'audio/mpeg','audio/x-m4a':'audio/mp4'})[mime]||mime
 const declaredSize=Number(request.headers.get('Content-Length')||0)
 const maxBytes=50*1024*1024
 const types={'image/png':'png','image/jpeg':'jpg','image/webp':'webp','video/mp4':'mp4','video/quicktime':'mov','audio/mpeg':'mp3','audio/wav':'wav','audio/x-wav':'wav','audio/mp4':'m4a','audio/aac':'aac','audio/flac':'flac','audio/ogg':'ogg'}
 if(!Object.hasOwn(types,type)||declaredSize<0||declaredSize>maxBytes)return reply({error:'Use a PNG, JPG, WebP, MP4, MOV, MP3 or supported audio file up to 50 MB.'},400)
 async function api(suffix,body,attempt=0){
  const res=await fetch(root+suffix,{method:'POST',signal:AbortSignal.timeout(15000),redirect:'error',headers:{Authorization:auth,'Content-Type':'application/json'},body:JSON.stringify(body)})
  if(!res.ok){
   if(suffix==='/complete'&&attempt<2){
    const detail=await res.json().catch(()=>null)
    if((detail?.error?.code||detail?.code)==='upload_not_ready'){
     await new Promise(done=>setTimeout(done,400*(attempt+1)))
     return api(suffix,body,attempt+1)
    }
   }
   throw Error()
  }
  return res.json()
 }
 try{
  // Read original bytes with a hard bound, even if the edge omitted Content-Length.
  const chunks=[];let size=0
  if(!request.body)return reply({error:'Empty reference file.'},400)
  for await(const chunk of request.body){size+=chunk.byteLength;if(size>maxBytes)return reply({error:'Reference exceeds 50 MB.'},413);chunks.push(chunk)}
  if(!size||declaredSize&&declaredSize!==size)return reply({error:'Reference upload size mismatch.'},400)
  const original=new Uint8Array(size);let offset=0;for(const chunk of chunks){original.set(chunk,offset);offset+=chunk.byteLength}
  const upload=await api('',{filename:'reference.'+types[type],content_type:type,file_size:size})
  const url=new URL(upload.upload_url)
  if(url.protocol!=='https:'||url.username||url.password||url.port||!upload.upload_token)throw Error()
  const headers=new Headers(upload.headers)
  const put=await fetch(url,{method:'PUT',signal:AbortSignal.timeout(80000),redirect:'error',body:original,headers:{'Content-Type':headers.get('Content-Type')||type,'If-None-Match':headers.get('If-None-Match')||'*','Content-Length':String(size)}})
  if(!put.ok&&put.status!==412)throw Error()
  const completed=await api('/complete',{upload_token:upload.upload_token})
  if(!completed.file_url)throw Error()
  return reply({url:completed.file_url})
 }catch{return reply({error:'YouArt could not upload this file. Check generations:write, the size and format.'},502)}
}
