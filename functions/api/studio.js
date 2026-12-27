import {compatible,catalog} from '../../public/compatible.js'
const reply=(data,status=200)=>Response.json(data,{status,headers:{'Cache-Control':'no-store'}})
export async function onRequestPost({request}){
 if(request.headers.get('Origin')!==new URL(request.url).origin)return reply({error:'Invalid origin.'},403)
 const auth=request.headers.get('Authorization')||''
 const key=auth.slice(7)
 if(!/^Bearer (?:ya_|sk-)[a-zA-Z0-9_.-]{12,400}$/.test(auth))return reply({error:'Check the key format.'},401)
 if(Number(request.headers.get('Content-Length'))>1024*1024)return reply({error:'Request too large.'},413)
 let input
 try{input=await request.json()}catch{return reply({error:'Invalid request.'},400)}
 try{
  if(input.provider==='youart'&&key.startsWith('ya_')){
   if(input.action!=='models'||(input.model&&!/^[a-z0-9][a-z0-9._-]{0,99}$/i.test(input.model)))return reply({error:'Invalid model request.'},400)
   const result=await catalog('https://platform.youart.ai/v1',key,input.model)
   return reply(input.model?{detail:result}:{models:result})
  }
  if(input.provider!=='openai'||!key.startsWith('sk-'))return reply({error:'Wrong key for provider.'},400)
  const result=await compatible('https://api.openai.com/v1',key,input)
  return result instanceof Response?result:reply(result)
 }catch(e){
  return reply({error:e instanceof TypeError?'Unable to reach the provider.':e.message},502)
 }
}
