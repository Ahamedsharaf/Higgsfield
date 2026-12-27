// Keep signed result URLs out of request paths. This endpoint never forwards keys.
export async function onRequestPost({request}){
  if(request.headers.get('Origin')!==new URL(request.url).origin)return new Response(null,{status:403})
  const size=Number(request.headers.get('Content-Length'))
  if(size>8192)return new Response(null,{status:400})
  let url
  try{const text=await request.text();if(!text||text.length>8192)return new Response(null,{status:400});url=new URL(text)}catch{return new Response(null,{status:400})}
  if(url.protocol!=='https:'||(url.hostname!=='youart.ai'&&!url.hostname.endsWith('.youart.ai'))||url.port||url.username||url.password)
    return new Response(null,{status:400})
  try{
    const res=await fetch(url.href,{redirect:'error',signal:AbortSignal.timeout(90000)})
    const mime=(res.headers.get('Content-Type')||'').split(';')[0].toLowerCase()
    if(res.status!==200||!/^(?:image\/(?:png|jpeg|webp|avif)|video\/(?:mp4|webm|quicktime)|audio\/(?:mpeg|mp3|wav|x-wav|ogg|mp4|aac|flac|webm))$/.test(mime))throw Error()
    const headers={'Content-Type':mime,'X-Content-Type-Options':'nosniff','Cache-Control':'private, no-store','Content-Security-Policy':"default-src 'none'; sandbox"}
    return new Response(res.body,{headers})
  }catch{return new Response(null,{status:502})}
}
