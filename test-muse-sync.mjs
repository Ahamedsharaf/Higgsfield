import assert from 'node:assert/strict'
import vm from 'node:vm'
import fs from 'node:fs'
import {onRequestPost as generate} from './functions/api/youart.js'
import {onRequestPost as upload} from './functions/api/upload.js'
const ui=fs.readFileSync('public/ui.js','utf8')
const model=JSON.parse(fs.readFileSync('public/youart-video-catalog.json')).models.find(m=>m.id==='MuseVideo2Generate')
const source=(a,b)=>ui.slice(ui.indexOf(a),ui.indexOf(b,ui.indexOf(a)))
let seconds=5,active=0,peak=0,requests=0,pending,clock=1
const ctx=vm.createContext({
 videoPage:true,audioPage:false,medium:'video',modelId:()=>model.id,providerFor:()=>'youart',
 detailFor:()=>ctx.schema,changeNativeField:(_id,name,d,value)=>{assert.equal(name,'duration');seconds=Number(value)},
 renderVideoConfig(){},renderReferenceControls(){},uploadedFiles:new WeakMap(),
 async fetch(path,{body}){
  assert.equal(path,'/api/upload')
  requests++;peak=Math.max(peak,++active)
  await new Promise(done=>setTimeout(done,body.delay))
  active--
  return Response.json({url:'https://static.youart.ai/'+body.name})
 },
 pendingName:()=>'job',tab:{getItem:()=>pending,setItem:(k,v)=>{pending=v},removeItem:()=>{pending=null}},
 currentProgress:{isConnected:true},Date:{now:()=>clock},crypto,pollDelay:async ms=>{clock+=ms}
})
vm.runInContext(source('function decodeDetail(','function detailFor(')+
 source('const attachments=new Map()','let tray')+
 source('function referenceFields(','function renderReferenceControls(')+
 source('function normalizeMentions(','function step(')+
 source('async function runYouArt(','async function fetchMedia(')+
 ';globalThis.refs=attachments',ctx)
ctx.schema=ctx.decodeDetail(model)
const add=(tag,type,name,delay)=>ctx.refs.set(tag,{file:{name,delay},type,duration:type==='audio'?30:null})
add('@Image2','image','phone.png',1)
add('@Audio1','audio','voice.wav',6)
add('@Image3','image','presenter.png',1)
add('@Image1','image','cafe.png',15)
ctx.matchAudioDuration()
assert.equal(seconds,30)
const plan=ctx.referencePlan(model.id,'@image1 @Image2 @Image3 @audio1')
const prompt=ctx.musePrompt(model.id,ctx.normalizeMentions('Place @image1. Voice @audio1.',plan),plan,ctx.audioMaster(model.id))
assert.match(prompt,/Place @Image1. Voice @Audio1./)
assert.match(prompt,/@Audio1 as the master timeline/)
assert.match(prompt,/@Image1, @Image2, @Image3/)
const inputs=await ctx.uploadInputs('mock',plan)
assert.equal(peak,3)
assert.deepEqual(Array.from(inputs.image,x=>x.split('/').pop()),['cafe.png','phone.png','presenter.png'])
assert.equal(inputs.audio[0],'https://static.youart.ai/voice.wav')
await ctx.uploadInputs('mock',plan)
assert.equal(requests,4)
assert.throws(()=>ctx.referencePlan(model.id,'@audio2'),/Attach/)
const params={model:model.id,schemaVideo:true,fields:{duration:String(seconds)},prompt,inputs,masterUrl:inputs.audio[0]}
const auth='Bearer ya_test_abcdefghijklmnop',origin='https://studio.test'
const request=(path,body,type='application/json')=>new Request(origin+path,{method:'POST',body,headers:{Origin:origin,Authorization:auth,'Content-Type':type}})
let submitCount=0,statusCount=0
const original=globalThis.fetch
try{
 const bytes=new Uint8Array([82,73,70,70,9,255,32,0])
 let attempt=0
 globalThis.fetch=async (url,options)=>{
  if(options.method==='PUT'){
   assert.deepEqual(options.body,bytes);assert.equal(options.headers.Authorization,undefined)
   return new Response()
  }
  if(url.endsWith('/complete'))return ++attempt===1?Response.json({error:{code:'upload_not_ready'}},{status:409}):Response.json({file_url:inputs.audio[0]})
  assert.equal(JSON.parse(options.body).content_type,'audio/wav')
  return Response.json({upload_token:'mock',upload_url:'https://uploads.youart.ai/object'})
 }
 assert.equal((await upload({request:request('/api/upload',bytes,'audio/x-wav')})).status,200)
 assert.equal(attempt,2)
 const video='https://static.youart.ai/movie.mp4?token=example'
 globalThis.fetch=async (url,options)=>{
  if(options.method==='POST'){
   const body=JSON.parse(options.body)
   assert.deepEqual(body.inputs,JSON.parse(JSON.stringify(inputs)))
   assert.equal(body.params.duration,'30')
   assert.equal(body.params.prompt,prompt)
   assert.equal(body.masterUrl,undefined)
   submitCount++
   return Response.json({id:'job_mock',status:'queued'})
  }
  assert.equal(options.cache,'no-store')
  statusCount++
  return Response.json({id:'job_mock',status:'succeeded',outputs:[{thumbnail:'https://static.youart.ai/frame.jpg',video}]})
 }
 ctx.providerCall=async (path,key,data)=>(await generate({request:request('/api/'+path,JSON.stringify(data))})).json()
 const result=await ctx.runYouArt('mock',params)
 assert.equal(result.original,video)
 assert.equal(result.masterUrl,inputs.audio[0])
 assert.equal(pending,null)
 assert.equal(statusCount,1)
 assert.equal(submitCount,1)
 pending=JSON.stringify({id:'job_saved',model:model.id,started:1,masterUrl:inputs.audio[0]})
 const saved=pending
 ctx.providerCall=async()=>{throw Error('offline')}
 await assert.rejects(ctx.runYouArt('mock',{}),/Resume/)
 assert.equal(pending,saved)
 ctx.providerCall=async(_,key,data)=>{assert.equal(data.action,'status');return {status:'processing'}}
 await assert.rejects(ctx.runYouArt('mock',{}),/Still waiting/)
 assert.equal(pending,saved)
 ctx.providerCall=async(_,key,data)=>{assert.equal(data.id,'job_saved');return {status:'COMPLETED',url:video}}
 assert.equal((await ctx.runYouArt('mock',{})).original,video)
 assert.equal(pending,null)
 ctx.providerCall=async()=>({id:'job_now',status:'succeeded',url:video})
 assert.equal((await ctx.runYouArt('mock',params)).original,video)
 ctx.providerCall=async()=>({id:'job_err',status:'expired'})
 await assert.rejects(ctx.runYouArt('mock',params),/expired/)
 assert.equal(pending,null)
}finally{globalThis.fetch=original}
console.log('Muse sync, ordered parallel uploads, signed WAV completion, immediate results and bounded job recovery passed.')
