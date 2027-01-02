import assert from 'node:assert/strict'
import vm from 'node:vm'
import fs from 'node:fs'
import {estimateDelay} from './public/original-audio.js'
import {onRequestPost as correct} from './functions/api/lip-sync.js'
import {onRequestPost as generate} from './functions/api/youart.js'

const source=fs.readFileSync('public/ui.js','utf8')
const schema=JSON.parse(fs.readFileSync('public/youart-video-catalog.json')).models
const slice=(from,to)=>source.slice(source.indexOf(from),source.indexOf(to,source.indexOf(from)))
let id,seconds
const ctx=vm.createContext({modelId:()=>id,detailFor:m=>ctx.decodeDetail(schema.find(r=>r.id===m)),
 videoPage:true,audioPage:false,medium:'video',providerFor:()=>'youart',
 changeNativeField:(_,k,d,v)=>{assert.equal(k,'duration');seconds=v},renderVideoConfig(){}})
vm.runInContext(slice('function decodeDetail(','function detailFor(')+slice('const attachments=new Map()','let tray')+
 slice('function referenceFields(','// The captured tabs')+slice('function normalizeMentions(','async function uploadInputs(')+
 ';globalThis.refs=attachments;globalThis.omni=omniFor',ctx)
const media='https://static.youart.ai/',voice=media+'voice.wav',movie=media+'sample.mp4'
const services=[],original=globalThis.fetch
const request=(body,key='ya_test_12345678901234')=>({request:new Request('https://preview.test/api/',{
 method:'POST',headers:{Origin:'https://preview.test',Authorization:'Bearer '+key},body:JSON.stringify(body)})})
try{
 globalThis.fetch=async(url,opts)=>{
  services.push({url,...opts})
  return Response.json({id:'job_456',status:'queued'})
 }
 ctx.refs.set('@Image2',{type:'image'})
 ctx.refs.set('@Audio2',{type:'audio',duration:6.21})
 for(const family of ['Pro25','Flash25','Pro26','Flash26']){
  id=ctx.omni('Seedance'+family+'VideoGenerate')
  ctx.matchAudioDuration()
  assert.equal(seconds,'7')
  const plan=ctx.referencePlan(id,'@image 2 @audio2')
  const prompt=ctx.musePrompt(id,ctx.normalizeMentions('@image 2 @Audio2',plan),plan,ctx.audioMaster(id))
  assert.match(prompt,/^@Image1 @Audio1/)
  assert.match(prompt,/master timeline/)
  assert.equal(plan[0].field,'audio')
  const body={action:'submit',model:id,prompt,inputs:{audio:[voice],image:[media+'person.png']},masterUrl:voice,
   schemaVideo:true,fields:{duration:seconds},idempotencyKey:crypto.randomUUID()}
  assert.equal((await generate(request(body))).status,200)
  const sent=JSON.parse(services.at(-1).body)
  assert.equal(sent.params.generate_audio,true)
  assert.equal(sent.inputs.audio[0],voice)
  assert.equal((await generate(request({...body,masterUrl:media+'missing'}))).status,400)
  assert.equal((await generate(request({...body,fields:{generate_audio:false}}))).status,400)
 }
 id='LtxV25VideoGenerate'
 const plan=ctx.referencePlan(id,'')
 assert.equal(plan.find(x=>x.type==='image').field,'first_frame')
 const ltx={action:'submit',model:id,prompt:'Speaking',schemaVideo:true,inputs:{audio:[voice]},masterUrl:voice,fields:{duration:'8'},idempotencyKey:crypto.randomUUID()}
 assert.equal((await generate(request(ltx))).status,200)
 assert.equal(JSON.parse(services.at(-1).body).params.duration,undefined)
 ctx.refs.set('@Audio3',{type:'audio',duration:3})
 assert.equal(ctx.audioMaster('MuseVideo2Generate'),null)
 assert.throws(()=>ctx.validateVideoInputs(id,{},ctx.referencePlan(id,'')),/single recording/)
 ctx.videoPage=false
 assert.match(ctx.musePrompt('NanoBanana3Generate','Portrait',[{type:'image'}],null),/Preserve each/)
 const syncRequest={action:'submit',confirmPaid:true,video:movie,audio:voice,idempotencyKey:crypto.randomUUID()}
 const syncKey='mock_sync_123456789abcd'
 const count=services.length
 assert.equal((await correct(request(syncRequest))).status,401)
 assert.equal((await correct(request({...syncRequest,confirmPaid:false},syncKey))).status,400)
 assert.equal((await correct(request({...syncRequest,audio:'https://youart.ai.example.org/voice'},syncKey))).status,400)
 assert.equal(services.length,count)
 assert.equal((await correct(request(syncRequest,syncKey))).status,200)
 const sync=services.at(-1),params=JSON.parse(sync.body)
 assert.equal(sync.url,'https://api.sync.so/v2/generate')
 assert.equal(sync.headers['Idempotency-Key'],syncRequest.idempotencyKey)
 assert.equal(sync.headers.Authorization,undefined)
 assert.equal(params.model,'sync-3')
 assert.deepEqual(params.input,[{type:'video',url:movie},{type:'audio',url:voice}])
 assert.equal(params.options.sync_mode,'remap')
 globalThis.fetch=async(url,opts)=>{
  assert.equal(url,'https://api.sync.so/v2/generate/job_456')
  assert.equal(opts.method,'GET')
  return Response.json({id:'job_456',status:'COMPLETED',outputUrl:'https://assets.sync.so/final.mp4'})
 }
 const finished=await correct(request({action:'status',id:'job_456'},syncKey))
 assert.equal((await finished.json()).url,'https://assets.sync.so/final.mp4')
}finally{globalThis.fetch=original}
const signal=Array.from({length:630},(_,i)=>Math.sin(i*i*.003)+Math.cos(i*i*.023))
const delayed=Array(24).fill(0).concat(signal)
assert.equal(estimateDelay(delayed,signal),.24)
assert.equal(estimateDelay(signal,delayed),-.24)
assert.equal(estimateDelay(signal,signal),0)
assert.equal(estimateDelay(signal,signal.slice().reverse()),null)
assert.equal(estimateDelay(signal,Array(630).fill(0)),null)
assert.equal(estimateDelay(signal,signal.slice(0,300).concat(signal.slice(321))),null)
console.log('Seedance 2.5/2.6 Pro and Flash, LTX, strong image guidance, Sync consent, polling and audio offset checks passed.')
