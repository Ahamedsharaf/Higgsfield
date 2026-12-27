import assert from 'node:assert/strict'
import {onRequestPost as generate} from './functions/api/youart.js'
import {onRequestPost as media} from './functions/api/youart-media.js'

const origin='https://studio.test'
const auth='Bearer ya_live_abcdefghijklmnop'
const submit={action:'submit',model:'GptImage2Generate',prompt:'A coastline',ratio:'4:3',idempotencyKey:crypto.randomUUID()}
const request=(body,headers={})=>new Request(origin+'/api/youart',{
 method:'POST',headers:{Origin:origin,Authorization:auth,'Content-Length':String(Buffer.byteLength(body)),...headers},body
})
const call=(payload,headers)=>generate({request:request(JSON.stringify(payload),headers)})
const preview=url=>media({request:request(url)})
const previous=globalThis.fetch
let last
const file='https://static.youart.ai/output.png?signature=test'
try {
 globalThis.fetch=async (url,options)=>{
  last={url,options}
  return Response.json({id:'job_1234',status:'succeeded',outputs:[{images:[{url:file}]}]})
 }
 assert.equal((await call(submit,{Origin:'https://other.test'})).status,403)
 assert.equal((await call(submit,{Authorization:'Bearer sk-bad'})).status,401)
 assert.equal((await call({...submit,prompt:'x'.repeat(100001)})).status,400)
 assert.equal((await call({...submit,prompt:'x'.repeat(1050000)})).status,413)
 assert.equal((await call({...submit,prompt:' '})).status,400)
 assert.equal((await call({action:'status',id:'../bad'})).status,400)
 assert.equal(last,undefined)
 const long='A'.repeat(100000)
 const muse={...submit,model:'MuseVideo2Generate',prompt:long,schemaVideo:true,fields:{duration:'4',aspect_ratio:'16:9'},inputs:{image:Array.from({length:5},(_,i)=>'https://static.youart.ai/ref'+i+'.png')}}
 assert.equal((await call(muse)).status,200)
 const sent=JSON.parse(last.options.body)
 assert.equal(sent.params.prompt.length,100000)
 assert.equal(sent.params.duration,'4')
 assert.equal(sent.inputs.image.length,5)
 assert.equal(Object.hasOwn(sent.params,'resolution'),false)
 const response=await call(submit)
 assert.equal((await response.json()).url,file)
 assert.equal(response.headers.get('Cache-Control'),'no-store')
 assert.equal(last.url,'https://platform.youart.ai/v1/generations')
 assert.equal(last.options.redirect,'error')
 assert.equal(last.options.headers.Authorization,auth)
 assert.equal(last.options.headers['Idempotency-Key'],submit.idempotencyKey)
 assert.equal(JSON.parse(last.options.body).params.image_size,'landscape_4_3')
 await call({...submit,format:'jpeg'})
 assert.equal(JSON.parse(last.options.body).params.output_format,'jpeg')
 await call({...submit,model:'NanoBanana3Generate',resolution:'2K'})
 assert.equal(JSON.parse(last.options.body).params.resolution,'2K')
 assert.equal(JSON.parse(last.options.body).params.aspect_ratio,'4:3')
 for(const model of ['SeedancePro25VideoGenerate','KlingV30VideoGenerate']){
  const job={...submit,model,ratio:'16:9',duration:'5',resolution:'1080p',sound:true}
  assert.equal((await call({...job,duration:'90'})).status,400)
  assert.equal((await call(job)).status,200)
  const params=JSON.parse(last.options.body).params
  assert.equal(params.duration,'5')
  if(model.startsWith('Kling'))assert.equal(params.sound,true)
  else assert.equal(params.resolution,'1080p')
 }
 await call({action:'status',id:'job_1234'})
 assert.equal(last.url,'https://platform.youart.ai/v1/generations/job_1234')
 assert.equal(last.options.body,undefined)
 globalThis.fetch=async()=>new Response('private upstream details',{status:402})
 const insufficient=await call(submit)
 assert.equal(insufficient.status,402)
 assert.doesNotMatch(await insufficient.text(),/private upstream/)
 for(const url of ['https://fake-youart.ai/a','http://assets.youart.ai/a','https://youart.ai@evil.test/a','https://assets.youart.ai:8080/a'])
  assert.equal((await preview(url)).status,400)
 globalThis.fetch=async()=>new Response('html',{headers:{'Content-Type':'text/html'}})
 assert.equal((await preview(file)).status,502)
 globalThis.fetch=async(url,options)=>{
  last={url,options}
  return new Response('image',{headers:{'Content-Type':'image/png'}})
 }
 assert.equal((await preview(file)).status,200)
 assert.equal(last.options.headers,undefined)
 assert.equal(last.options.redirect,'error')
 console.log('YouArt submission, polling, key handling and result checks passed.')
} finally { globalThis.fetch=previous }
