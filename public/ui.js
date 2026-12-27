const q=(s,p=document)=>p.querySelector(s),all=(s,p=document)=>[...p.querySelectorAll(s)]
const root=document.documentElement,route=root.dataset.route,path=route.split('?')[0]
const routesReady=fetch('/routes.json').then(r=>r.json())
if(path==='/pricing')location.replace('/')
const text=e=>e?.textContent.trim()||''
const node=(tag,cls='',label='')=>Object.assign(document.createElement(tag),{className:cls,textContent:label})
async function fragment(name){
 const resp=await fetch('/'+name+'.html')
 if(!resp.ok)return null
 const template=node('template');template.innerHTML=await resp.text()
 return template.content.firstElementChild
}
const playing=new Set()
document.addEventListener('visibilitychange',()=>{
 for(const v of playing){
  if(document.hidden)v.pause()
  else v.play().catch(()=>{})
 }
})
const playback=new IntersectionObserver(items=>items.forEach(({target:v,isIntersecting:visible})=>{
 v.muted=true
 if(visible){
  playing.add(v)
  if(!document.hidden)v.play().catch(()=>{})
 }else{
  playing.delete(v)
  v.pause()
 }
}))
const watch=parent=>all('video[src]',parent).forEach(v=>playback.observe(v))
watch(document)
const box=node('dialog','preview-box')
document.body.append(box)
function clearDialog(){
 const url=q('a[download]',box)?.href
 if(url?.startsWith('blob:'))URL.revokeObjectURL(url)
 box.replaceChildren()
}
function dialog(title,desc,link,action,media){
 clearDialog()
 box.classList.toggle('preview-media',!!media)
 const close=node('button','preview-close','×')
 close.setAttribute('aria-label','Close')
 close.onclick=()=>box.close()
 box.append(close)
 if(media)box.append(media)
 box.append(node('h2','',title))
 if(desc)box.append(node('p','',desc))
 if(link){
  const a=node('a','',action);a.href=link
  if(link.startsWith('https://')){a.target='_blank';a.rel='noopener noreferrer'}
  box.append(a)
 }
 box.showModal()
}
box.onclose=()=>{if(!box.open)clearDialog()}
box.onclick=e=>{if(e.target!==box)return
 const r=box.getBoundingClientRect()
 if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)box.close()}
const videoPage=path==='/ai/video',audioPage=path==='/audio'
const medium=videoPage?'video':audioPage?'audio':'image'
const providerNames={youart:'YouArt',openai:'OpenAI',custom:'Custom API'}
const types=['image','video','audio']
const presets={
 youart:{
  image:{GptImage2Generate:'GPT Image 2',NanoBanana3Generate:'Nano Banana 3',NanoBanana21Generate:'Nano Banana 2.1'},
  video:{MuseVideo2Generate:'Muse Video 2',SeedancePro25OmniReferenceGenerate:'Seedance 2.5 Omni Reference',SeedancePro25VideoGenerate:'Seedance 2.5 Pro','seedance-2.5-pro-omni':'Seedance 2.5 Omni',KlingV40VideoGenerate:'Kling 4.0',KlingV30VideoGenerate:'Kling 3.0',Veo31VideoGenerate:'Veo 3.1'},audio:{}
 },
 openai:{image:{'gpt-image-1.5':'GPT Image 1.5','gpt-image-1':'GPT Image 1','gpt-image-1-mini':'GPT Image 1 Mini'},video:{},audio:{'gpt-4o-mini-tts':'GPT-4o Mini TTS','tts-1':'TTS 1','tts-1-hd':'TTS 1 HD'}},
 custom:{image:{},video:{},audio:{}}
}
const tab=sessionStorage
const keyFor=p=>tab.getItem(p+'_key')||''
const modelKey=(p,type)=>p+'_'+type+'_model'
const pendingName=()=> 'pending_youart_'+medium
const choose=(value,label)=>new Option(label,value)
const providers=Object.keys(providerNames)
const catalogs=Object.fromEntries(providers.map(p=>[p,JSON.parse(tab.getItem('catalog_'+p)||'null')]))
const rowsFor=(p,type)=>{
 const rows=catalogs[p]?.filter(m=>m.type===type)||[]
 return catalogs[p]?rows:p==='youart'&&type==='video'&&publishedModels.size?[...publishedModels.values()].map(m=>({id:m.id,name:m.name,type})):Object.entries(presets[p][type]).map(([id,name])=>({id,name,type}))
}
function providerFor(type){
 const saved=tab.getItem(type+'_provider')
 if(providers.includes(saved)&&keyFor(saved)&&modelFor(saved,type))return saved
 return providers.find(p=>keyFor(p)&&modelFor(p,type))||(type==='audio'?'openai':'youart')
}
const modelFor=(p,type)=>tab.getItem(modelKey(p,type))||(p==='openai'&&type==='image'&&tab.openai_model)||rowsFor(p,type)[0]?.id||''
const cleanModelName=(p,type,id,name)=>p==='youart'&&type==='video'?(publishedModels.get(id)?.name||publishedRates.find(r=>r.model_id===id)?.name||presets[p][type]?.[id]||(name&&name!==id?name:id.replace(/(?:Video)?(?:Generate|Generation|PreviewGenerate)$/i,'').replace(/([a-z])([A-Z])/g,'$1 $2').replace(/([a-zA-Z])(\d)/g,'$1 $2').replace(/[-_]/g,' '))):(name||presets[p][type]?.[id]||id)
const nameFor=(p,type,id)=>cleanModelName(p,type,id,rowsFor(p,type).find(m=>m.id===id)?.name)
const publishedModels=new Map();let publishedRates=[]
const publishedReady=fetch('/youart-video-catalog.json').then(r=>r.ok?r.json():null).then(d=>{if(!d)return;for(const m of d.models||[])publishedModels.set(m.id,m);publishedRates=d.rates||[];for(const [p,rows] of Object.entries(catalogs))if(rows)for(const row of rows)row.name=cleanModelName(p,row.type,row.id,row.name);if(composer)refreshControls()}).catch(()=>{})
function clearPending(){
 for(const type of types)tab.removeItem('pending_youart_'+type)
}
function categorize(list,p){
 const result=[],known=new Set()
 for(const entry of list){
  const {id}=entry
  if(!/^[a-z0-9][a-z0-9.:_/-]{0,179}$/i.test(id))continue
  const name=typeof entry.name==='string'&&entry.name?entry.name.slice(0,100):id
  const hint=entry.type?.toLowerCase()||''
  const desc=(id+' '+name).toLowerCase()
  let type=/video|motion/.test(hint)?'video':/image|picture/.test(hint)?'image':/speech|audio|tts/.test(hint)?'audio':''
  if(!type){
   if(/tts|speech.synth|text.to.speech|voiceover/.test(desc))type='audio'
   else if(/video|seedance|kling|sora|veo|hailuo|wan[-_. ]?\d/.test(desc))type='video'
   else if(/image|dall-e|banana|flux|diffusion|seedream|ideogram|recraft|imagen|midjourney/.test(desc))type='image'
   else type='other'
  }
  if(p==='openai'&&!/^(gpt-image-|tts-|gpt-4o-mini-tts|sora-)/.test(id))type='other'
  if(p==='youart'&&type==='audio')type='other'
  if(known.has(id))continue
  known.add(id)
  result.push({id,name:cleanModelName(p,type,id,name),type,pricing:entry.pricing})
 }
 return result
}
function persistCatalog(p,list){
 catalogs[p]=list
 tab['catalog_time_'+p]=Date.now()
 if(list)tab.setItem('catalog_'+p,JSON.stringify(list))
 else tab.removeItem('catalog_'+p)
 for(const type of types){
  const rows=rowsFor(p,type),current=modelFor(p,type)
  if(!rows.some(m=>m.id===current)){
   if(rows.length)tab.setItem(modelKey(p,type),rows[0].id)
   else tab.removeItem(modelKey(p,type))
  }
 }
}
function useModel(p,id,type=medium){
 tab.setItem(modelKey(p,type),id)
 tab.setItem(type+'_provider',p)
 if(type===medium){changedSettings.clear();refreshControls()}
}
async function studio(p,key,data,endpoint=tab.api_custom_endpoint){
 if(p==='custom')return customCall({...data,key,endpoint})
 return providerCall('studio',key,{...data,provider:p})
}
async function fetchCatalog(p,key,endpoint){
 const {models}=await studio(p,key,{action:'models'},endpoint)
 const rows=categorize(models,p)
 if(!rows.length)throw Error('The provider returned no model IDs.')
 return rows
}
let composer,modelButton,submitLabel,submitButton,editor,busy=false
function showApiSettings(wanted=providerFor(medium)){
 dialog('API settings')
 const form=node('form','api-settings')
 const field=(title,tag='input')=>{
  const row=node('label'),input=node(tag)
  row.append(node('span','',title),input);form.append(row)
  return input
 }
 const select=field('Provider','select')
 for(const p of providers)select.add(choose(p,providerNames[p]))
 select.value=wanted
 const note=node('p','api-hint')
 form.append(note)
 const endpoint=field('OpenAI-compatible base URL')
 endpoint.type='url';endpoint.placeholder='https://example.com/v1'
 const key=field('API key')
 key.type='password';key.autocomplete='off';key.spellcheck=false
 const status=node('div','discovery-state'),summary=node('div','catalog-counts')
 status.setAttribute('role','status')
 const actions=node('div','api-actions'),save=node('button','','Connect'),clear=node('button','','Remove key')
 save.type='submit';clear.type='button';actions.append(clear,save)
 const help=node('small','','Keys stay in this tab. Generation may incur charges. Change models in the editor.')
 form.append(status,summary,help,actions);box.append(form)
 let timer,version=0,list=null,inFlight
 function display(){
  clearTimeout(timer);version++;inFlight=null
  const p=select.value
  endpoint.parentNode.hidden=endpoint.disabled=p!=='custom'
  endpoint.value=tab.api_custom_endpoint||''
  key.previousSibling.textContent=providerNames[p]+' API key'
  key.placeholder=p==='youart'?'ya_live_…':p==='openai'?'sk-…':'Bearer token'
  key.value=keyFor(p);clear.disabled=!key.value
  note.textContent=p==='custom'?'This independent app sends the key directly to your HTTPS provider. It must allow browser CORS.':
   'This independent app forwards the key through Cloudflare to '+providerNames[p]+'. '+(p==='youart'?'Enable models:read, generations:read and generations:write for images and video.':'Use an API key with model access. Speech uses the audio/speech endpoint.')
  status.textContent='Models load automatically when you enter a key.'
  render(catalogs[p])
 }
 function render(rows){
  list=rows
  summary.replaceChildren()
  if(rows)for(const t of types)summary.append(node('span','',rows.filter(r=>r.type===t).length+' '+t))
  save.textContent=rows?'Save for this tab':'Connect'
  save.disabled=false
 }
 function valid(p,k){
  if(p==='custom'){
   try{const u=new URL(endpoint.value);if(u.protocol!=='https:'||u.username||u.password||u.hash||u.search)return false}catch{return false}
   return /^[!-~]{1,1024}$/.test(k)
  }
  return (p==='youart'?/^ya_[a-zA-Z0-9_.-]{12,400}$/:/^sk-[a-zA-Z0-9_-]{12,297}$/).test(k)
 }
 async function discover(){
  const p=select.value,k=key.value.trim(),v=++version
  if(!valid(p,k)){status.textContent='Check the key and provider settings.';return}
  status.textContent='Retrieving models…';save.disabled=true
  try{
   const rows=await fetchCatalog(p,k,endpoint.value.trim())
   if(v!==version||!form.isConnected)return
   render(rows)
   status.textContent=rows.length+' models retrieved. Choose a model in each editor.'
  }catch(error){
   if(v!==version||!form.isConnected)return
   status.textContent=error.message+' You can still use the built-in list or an optional model ID.'
   render(null);save.textContent='Save without list'
  }finally{if(v===version)inFlight=null}
 }
 select.onchange=display
 endpoint.oninput=()=>{key.value='';key.oninput()}
 key.oninput=()=>{
  clearTimeout(timer);version++;render(null);inFlight=null
  status.textContent='Enter a key to load models.'
  if(valid(select.value,key.value.trim()))timer=setTimeout(()=>{inFlight=discover()},550)
 }
 clear.onclick=()=>{
  const p=select.value
  tab.removeItem(p+'_key');tab.removeItem('catalog_'+p);catalogs[p]=null
  for(const t of types){tab.removeItem(modelKey(p,t));if(tab[t+'_provider']===p)tab.removeItem(t+'_provider')}
  if(p==='youart'){clearPending();modelDetails.clear()}
  if(p==='openai')tab.removeItem('openai_model')
  tab.removeItem('pending_video_'+p)
  display();refreshControls();status.textContent='Key removed.'
 }
 form.onsubmit=async e=>{
  e.preventDefault();e.stopPropagation()
  clearTimeout(timer)
  const p=select.value,k=key.value.trim(),url=endpoint.value.trim()
  if(!valid(p,k)){status.textContent='Check the key and provider settings.';return}
  const fallback=save.textContent==='Save without list'
  if(!list&&!fallback)await (inFlight||discover())
  if(!form.isConnected||p!==select.value||k!==key.value.trim()||url!==endpoint.value.trim())return
  if(!list&&!fallback)return
  if(k!==keyFor(p)||p==='custom'&&url!==tab.api_custom_endpoint){
   if(p==='youart'){clearPending();modelDetails.clear()}
   tab.removeItem('pending_video_'+p)
  }
  if(p==='custom')tab.api_custom_endpoint=url
  if(p==='openai')tab.removeItem('openai_model')
  tab.setItem(p+'_key',k);persistCatalog(p,list)
  for(const type of types)if(rowsFor(p,type).length&&(type===medium||!keyFor(tab[type+'_provider'])))tab[type+'_provider']=p
  box.close();refreshControls()
  if(composer&&!rowsFor(p,medium).length)selectModel(p)
 }
 display()
}
function modelIcon(row,provider){
 const mark=node('span','model-mark')
 const svg=document.createElementNS('http://www.w3.org/2000/svg','svg')
 const use=document.createElementNS(svg.namespaceURI,'use')
 const slug=(row.name+' '+row.id).toLowerCase().replace(/[^a-z0-9]/g,'')
 const family=['seedance','seedream','kling','nano','flux','ideogram','recraft','grok','soul','muse','minimax','genkai','wan','happy','gemini','magi','openai'].find(x=>slug.includes(x))
 const id=family||(/gpt|dalle/.test(slug)||provider==='openai'?'openai':/veo|imagen|banana/.test(slug)?'nano':medium)
 use.setAttribute('href','/model-icons.svg#'+id)
 svg.setAttribute('aria-hidden','true');svg.append(use);mark.append(svg)
 return mark
}
function selectModel(initial=providerFor(medium)){
 closeChoices()
 const panel=node('section','model-picker')
 panel.setAttribute('role','dialog');panel.ariaLabel='Choose a model'
 const top=node('div','picker-head'),title=node('strong','',medium[0].toUpperCase()+medium.slice(1)+' models')
 const close=node('button','','×');close.ariaLabel='Close model selector';close.onclick=closeChoices
 top.append(title,close)
 const search=node('input');search.type='search';search.placeholder='Search models';search.ariaLabel=search.placeholder
 const tabs=node('div','provider-tabs'),results=node('div','picker-results'),footer=node('div','picker-footer')
 const scope=node('button','scope-toggle','Show full catalog')
 scope.type='button';let full=false
 scope.onclick=()=>{full=!full;render()}
 const message=node('small','picker-note');message.setAttribute('role','status')
 const connect=node('button','','API settings'),reload=node('button','','Refresh'),manual=node('button','','Edit ID')
 footer.append(connect,reload,manual)
 const bar=node('div','picker-head')
 bar.append(message,scope)
 panel.append(top,search,tabs,bar,results,footer)
 let p=initial
 for(const id of providers){
  const b=node('button','',providerNames[id]);b.dataset.provider=id
  b.onclick=()=>{p=id;full=false;search.value='';render()}
  tabs.append(b)
 }
 function render(){
  results.replaceChildren()
  for(const b of tabs.children)b.setAttribute('aria-pressed',String(b.dataset.provider===p))
  const term=search.value.trim().toLowerCase()
  const rows=[...rowsFor(p,medium)]
  const active=modelFor(p,medium)
  if(active&&!rows.some(r=>r.id===active))rows.unshift({id:active,name:nameFor(p,medium,active)})
  const filtered=rows.filter(r=>(r.name+' '+r.id).toLowerCase().includes(term))
  scope.hidden=!catalogs[p]?.some(r=>r.type!==medium)
  scope.textContent=full?'Show '+medium+' only':'Full catalog'
  if(full||term)filtered.push(...(catalogs[p]||[]).filter(r=>r.type!==medium&&(r.name+' '+r.id).toLowerCase().includes(term)&&r.id!==active))
  message.textContent=!keyFor(p)?'Connect a key to load your models.':!catalogs[p]?'Built-in suggestions · Refresh to load your catalog.':filtered.length+' matches'
  if(!filtered.length)results.append(node('p','',p==='youart'&&audioPage?'Choose OpenAI or a speech-compatible custom API.':term?'No matching models.':'No compatible models found. Check your key or search by ID.'))
  const featured=term||full||filtered.length<5?[]:filtered.filter(r=>r.id===active||Object.hasOwn(presets[p][medium],r.id)).slice(0,3)
  if(featured.length)filtered.sort((a,b)=>Number(featured.includes(b))-Number(featured.includes(a)))
  for(const [i,row] of filtered.entries()){
   if(!term&&(i===0||i===featured.length))results.append(node('h3','picker-group',i===0&&featured.length?'Featured models':'All models'))
   const b=node('button','model-result'),copy=node('span','model-copy')
   const selected=active===row.id&&providerFor(medium)===p
   b.setAttribute('aria-pressed',String(selected));b.title=cleanModelName(p,medium,row.id,row.name)
   const mismatch=row.type&&row.type!==medium
   const unavailable=mismatch&&(row.type!=='other'||p!=='custom')
   if(unavailable)b.disabled=true
   copy.append(node('strong','',cleanModelName(p,medium,row.id,row.name)),node('small','',unavailable?(row.type==='other'?'Other endpoint':row.type+' model'):mismatch?'Compatibility unknown':providerNames[p]))
   b.append(modelIcon(row,p),copy,node('span','model-check',selected?'✓':''))
   b.onclick=()=>{closeChoices();useModel(p,row.id);if(!keyFor(p))showApiSettings(p)}
   results.append(b)
  }
  reload.disabled=!keyFor(p);manual.disabled=!keyFor(p)||audioPage&&p==='youart'
 }
 connect.onclick=()=>{closeChoices();showApiSettings(p)}
 manual.onclick=()=>{
  closeChoices();dialog('Edit model ID')
  const f=node('form','api-settings'),input=node('input'),save=node('button','','Use model')
  input.placeholder='Provider model ID';input.value=modelFor(p,medium)
  input.required=true;input.maxLength=p==='custom'?180:100
  f.append(input,save);box.append(f);input.focus()
  f.onsubmit=e=>{
   e.preventDefault();e.stopPropagation()
   const id=input.value.trim()
   if(!(p==='custom'?/^[a-z0-9][a-z0-9.:_/-]*$/i:/^[a-z0-9][a-z0-9._-]*$/i).test(id)){input.setCustomValidity('Invalid model ID.');input.reportValidity();return}
   useModel(p,id);box.close()
  }
  input.oninput=()=>input.setCustomValidity('')
 }
 reload.onclick=async()=>{
  const id=p,key=keyFor(p)
  reload.disabled=true;message.textContent='Retrieving models…'
  try{
   const list=await fetchCatalog(id,key)
   if(keyFor(id)!==key)return
   const manual=types.filter(t=>catalogs[id]&&modelFor(id,t)&&!rowsFor(id,t).some(r=>r.id===modelFor(id,t))).map(t=>[modelKey(id,t),modelFor(id,t)])
   persistCatalog(id,list)
   for(const [k,v] of manual)tab.setItem(k,v)
   refreshControls();render()
  }catch(e){if(p===id)message.textContent=e.message}
  finally{if(p===id)reload.disabled=false}
 }
 search.oninput=()=>{render();results.scrollTop=0}
 panel.onkeydown=e=>{
  const items=all('.model-result:enabled',results)
  if(!items.length)return
  if(e.key==='Enter'&&e.target===search){e.preventDefault();items[0].click()}
  if(['ArrowUp','ArrowDown'].includes(e.key)){
   e.preventDefault()
   const i=items.indexOf(document.activeElement)+(e.key==='ArrowUp'?-1:1)
   if(i<0)search.focus()
   else items[Math.min(i,items.length-1)].focus()
  }
 }
 panel.onclick=e=>e.stopPropagation()
 render()
 positionPanel(modelButton,panel)
 if(innerWidth<768){
  panel.style.cssText=''
  const adjust=()=>{panel.style.maxHeight=((visualViewport?.height||innerHeight)*.86)+'px';panel.style.bottom=Math.max(0,innerHeight-(visualViewport?.height||innerHeight)-(visualViewport?.offsetTop||0))+'px'}
  adjust();window.visualViewport?.addEventListener('resize',adjust)
  panel.cleanup=()=>window.visualViewport?.removeEventListener('resize',adjust)
 }else search.focus({preventScroll:true})
 if(keyFor(p)&&(!catalogs[p]||Date.now()-Number(tab['catalog_time_'+p]||0)>300000))reload.click()
}
// Keep the captured desktop and mobile forms intact, including their icons and toolbars.
const settings=audioPage?{Voice:'alloy',Speed:'1'}:videoPage
 ?{Ratio:'16:9',Duration:'5s',Quality:'1080p',Bitrate:'High',Audio:'On'}
 :{'Aspect ratio':'3:4',Quality:'1K',Thinking:'Medium',Background:'Auto',Format:'PNG'}
const changedSettings=new Set()
const modelDetails=new Map()
const modelId=()=>modelFor(providerFor(medium),medium)
const modelClass=id=>id.toLowerCase().replace(/[^a-z0-9]/g,'')
const nanoModel=id=>modelClass(id).includes('nanobanana')
const seedModel=id=>modelClass(id).includes('seedance')
const gptModel=id=>modelClass(id).includes('gptimage')
const klingModel=id=>modelClass(id).includes('kling')
function decodeDetail(data){
 const base=data.model&&typeof data.model==='object'?data.model:data
 const d=base.schema&&typeof base.schema==='object'&&Array.isArray(base.schema.params)?{...base,...base.schema}:base
 const options={},specs={}
 const raw=d.parameters||d.params||d.parameter_schema||d.params_schema||d.schema?.params||d.schema?.properties?.params||d.schema||{}
 for(const [key,spec] of Object.entries(raw.properties||raw)){
  if(!spec||typeof spec!=='object')continue
  const name=spec.name||spec.key||spec.id||key
  specs[name]=spec
  const list=spec.enum||spec.options||spec.choices||spec.allowed_values||spec.values
  options[name]=Array.isArray(list)?list.map(v=>String(v?.value??v?.id??v)).filter(v=>v.length<=35):[]
 }
 const inputs=d.inputs||d.media_inputs||d.input_schema?.properties||{}
 const fields=Array.isArray(inputs)?inputs.map(i=>i.name||i.key||i):Object.keys(inputs.properties||inputs)
 return {options,fields,specs,inputSpecs:Array.isArray(inputs)?inputs:[],pricing:d.pricing||d.prices||d.price_options}
}
function detailFor(id){const live=modelDetails.get(id),fallback=publishedModels.has(id)?decodeDetail(publishedModels.get(id)):null;if(!live)return fallback;if(!fallback)return live;return {...fallback,...live,options:Object.keys(live.options).length?live.options:fallback.options,specs:Object.keys(live.specs).length?live.specs:fallback.specs,fields:live.fields.length?live.fields:fallback.fields,inputSpecs:live.inputSpecs.length?live.inputSpecs:fallback.inputSpecs,pricing:live.pricing||fallback.pricing}}
function loadDetail(){
 const id=modelId(),key=keyFor('youart')
 if(providerFor(medium)!=='youart'||!key||!id||modelDetails.has(id))return
 modelDetails.set(id,null)
 studio('youart',key,{action:'models',model:id}).then(({detail})=>{
  if(keyFor('youart')!==key)return
  modelDetails.set(id,decodeDetail(detail))
  if(modelId()===id){syncSettings();refreshPrice()}
 }).catch(()=>{refreshPrice()})
}
function settingValues(label){
 const p=providerFor(medium),id=modelId(),opts=p==='youart'?detailFor(id)?.options:null
 if(label==='Voice')return /^tts-1/.test(id)?['alloy','echo','fable','onyx','nova','shimmer']:['alloy','ash','ballad','coral','echo','fable','nova','onyx','sage','shimmer','verse','marin','cedar']
 if(label==='Speed')return ['0.5','0.75','1','1.25','1.5','2']
 if(label==='Aspect ratio'||label==='Ratio'){
  const ratios=opts?.aspect_ratio?.filter(v=>/^\d+:\d+$/.test(v))
  if(opts?.aspect_ratio?.length)return opts.aspect_ratio
  if(ratios?.length)return ratios
  if(p!=='youart')return videoPage?['16:9','9:16']:['1:1','2:3','3:2']
  if(nanoModel(id))return ['1:1','3:4','4:3','2:3','3:2','9:16','16:9','5:4','4:5','21:9']
  if(seedModel(id))return values.ratio
  return videoPage?['16:9','9:16','1:1']:['1:1','3:4','4:3','9:16','16:9']
 }
 if(label==='Duration'){
  if(p!=='youart')return ['4s','8s','12s']
  if(opts?.duration?.length)return opts.duration.map(v=>v.replace(/s$/,'')+'s')
  return seedModel(id)?extraOptions.Duration:['4s','5s','6s','8s','10s']
 }
 if(label==='Quality'){
  if(opts?.resolution?.length)return opts.resolution
  if(videoPage&&p==='youart'&&detailFor(id))return ['Provider default']
  if(p==='youart'&&nanoModel(id))return ['1K','2K','4K','8K']
  if(videoPage)return p!=='youart'?['720p']:seedModel(id)?values.res:['720p','1080p']
  if(p==='custom')return ['1K','2K','4K']
  if(p==='openai'||gptModel(id))return ['Low','Medium','High']
  return ['1K','2K','4K']
 }
 return extraOptions[label]
}
function setSetting(label,value,manual=true){
 const old=settings[label]
 settings[label]=value
 if(manual)changedSettings.add(label)
 const button=q('button[aria-label="'+label+'"]',composer)
 if(!button){refreshPrice();return}
 for(const n of all('span',button)){
  if(n.children.length||n.closest('.invisible'))continue
  if(text(n)===old||label==='Quality'&&/^(?:\d+[pK]|Low|Medium|High)$/.test(text(n)))n.textContent=value
 }
 if(label==='Audio')button.setAttribute('aria-pressed',String(value==='On'))
 refreshPrice()
}
function syncSettings(){
 for(const [label,current] of Object.entries(settings)){
  const choices=settingValues(label)
  if(choices?.length&&!choices.includes(current))setSetting(label,choices.includes('Medium')?'Medium':choices[0],false)
 }
}
function showParameters(){
 dialog('Generation settings')
 const form=node('form','api-settings')
 for(const [label,value] of Object.entries(settings)){
  const wrap=node('label'),select=node('select')
  select.name=label
  for(const v of settingValues(label))select.add(choose(v,v))
  select.value=value
  wrap.append(node('span','',label),select)
  form.append(wrap)
 }
 const actions=node('div','api-actions'),save=node('button','','Apply')
 save.type='submit'
 actions.append(save)
 form.append(node('small','','Available generation options depend on the selected model.'),actions)
 form.onsubmit=e=>{
  e.preventDefault();e.stopPropagation()
  for(const [label,value] of new FormData(form))if(value!==settings[label])setSetting(label,value)
  box.close()
 }
 box.append(form)
}
function refreshControls(){
 if(!composer)return
 const p=providerFor(medium),m=modelFor(p,medium)
 const label=all('span',modelButton).find(n=>!n.children.length&&text(n)&&text(n)!=='Model')
 if(label)label.textContent=nameFor(p,medium,m)
 const banner=videoPage&&q('p.truncate',composer)
 if(banner){
  banner.textContent=nameFor(p,medium,m)
  if(banner.nextElementSibling)banner.nextElementSibling.textContent=m==='SeedancePro25VideoGenerate'?'Create cinematic videos up to 30 seconds':providerNames[p]+' · Text to video'
 }
 modelButton.title=nameFor(p,medium,m)
 syncSettings();loadDetail();refreshPrice()
 const resume=pendingKey(p)&&tab.getItem(pendingKey(p))
 const action=busy?'Working…':resume?'Resume':'Generate'
 if(submitLabel)submitLabel.textContent=action
 else submitButton.setAttribute('aria-label',busy||resume?action:'Send message')
 submitButton.disabled=busy
 submitButton.title=action+' · '+providerNames[p]+' sets actual usage charges'
}
function mountEditor(){
 if(!videoPage&&!audioPage&&path!=='/ai/image')return
 editor=q('main [contenteditable=true],main textarea:not([hidden])')
 const form=editor?.closest('form')
 if(!form)return
 modelButton=q('button[data-kind=model],button[aria-label=Model]',form)
 submitButton=q('button[type=submit]',form)
 if(audioPage){
  const buttons=all('button',form)
  modelButton=buttons.find(b=>text(b).startsWith('Model'))
  submitButton=buttons.find(b=>text(b)==='Generate')
  const advanced=buttons.find(b=>text(b)==='Advanced settings')
  if(advanced)advanced.onclick=e=>{e.stopPropagation();showParameters()}
  const hint=q('[data-prompt-placeholder]',form)
  if(hint)hint.textContent='Write exactly what the voice will read out loud.'
  editor.setAttribute('aria-placeholder','Enter your script')
  const upload=q('[data-audio-voice-panel-toggle]',form)
  if(upload){
   const labels=all('span',upload)
   for(const label of labels){
    if(text(label)==='Upload media')label.textContent='Voice and speed'
    if(text(label).startsWith('Up to 3'))label.textContent='Choose a speech voice and playback speed'
   }
   upload.onclick=e=>{e.stopPropagation();showParameters()}
   upload.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();upload.click()}}
  }
 }
 if(!modelButton||!submitButton)return
 composer=form
 submitLabel=all('span',submitButton).find(n=>text(n)==='Generate')
 if(videoPage){
  // Captured marketing credit count is not a provider charge. Keep only the action.
  submitLabel=node('span','','Generate');submitButton.replaceChildren(submitLabel)
 }
 if(!editor.ariaLabel)editor.setAttribute('aria-label','Prompt')
 if(!modelButton.ariaLabel)modelButton.setAttribute('aria-label','Model')
 form.onsubmit=e=>{e.preventDefault();e.stopPropagation();generateMedia()}
 submitButton.onclick=e=>{e.stopPropagation();if(audioPage){e.preventDefault();generateMedia()}}
 editor.onkeydown=e=>{if((e.ctrlKey||e.metaKey)&&e.key==='Enter'){e.preventDefault();form.requestSubmit()}}
 if(editor.tagName==='TEXTAREA'){
  editor.maxLength=videoPage?100000:2000
  editor.oninput=()=>{editor.style.height='auto';editor.style.height=Math.min(130,editor.scrollHeight)+'px'}
 }
 modelButton.onclick=e=>{e.stopPropagation();selectModel()}
 for(const b of all('button[aria-label]',form)){
  const label=b.ariaLabel
  if(label==='Settings'||label==='Search settings')b.onclick=e=>{e.stopPropagation();showParameters()}
  if(Object.hasOwn(settings,label))b.onclick=e=>{
   e.stopPropagation()
   const kind={'Aspect ratio':'iratio',Ratio:'ratio',Quality:videoPage?'res':'ires'}[label]
   if(kind&&settingValues(label).every(v=>values[kind].includes(v)))return options(b,kind,v=>setSetting(label,v))
   simpleChoices(b,settingValues(label),v=>setSetting(label,v))
  }
  if(label==='Elements')b.onclick=e=>{e.stopPropagation();references(b)}
 }
 const tabs=all('button[role=tab]',form)
 for(const tab of tabs)tab.onclick=e=>{
  e.stopPropagation()
  for(const t of tabs){
   t.setAttribute('aria-selected',String(t===tab))
   t.toggleAttribute('data-active',t===tab)
   t.tabIndex=t===tab?0:-1
  }
  const indicator=q('.q-tabs-indicator',tab.parentElement)
  indicator?.style.setProperty('--active-tab-left',tab.offsetLeft+'px')
  indicator?.style.setProperty('--active-tab-right',(tab.parentElement.clientWidth-tab.offsetLeft-tab.offsetWidth)+'px')
  const extend=text(tab)==='Extend Video'
  const field=q('[data-slot=composer-media-field]',form)
  if(!field)return
  field.dataset.extend=String(extend)
  for(const span of all('span',field)){
   if(span.children.length)continue
   if(['References','Source video'].includes(text(span)))span.textContent=extend?'Source video':'References'
   if(['Image · Video · Audio','Local preview only'].includes(text(span)))span.textContent=extend?'Local preview only':'Image · Video · Audio'
  }
 }
 if(!audioPage)setupMentions()
 if(videoPage)mountVideoExtras()

 refreshControls()
}
async function providerCall(path,key,data){
 const res=await fetch('/api/'+path,{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+key},redirect:'error',body:JSON.stringify(data)})
 if(res.ok&&/^(audio|video)\//.test(res.headers.get('Content-Type')||''))return {blob:await res.blob()}
 const result=await res.json()
 if(!res.ok){const error=new Error(result.error||'Provider request failed.');error.status=res.status;throw error}
 return result
}
function customCall(data){
 return new Promise((resolve,reject)=>{
  const worker=new Worker('/custom-api.js',{type:'module'})
  worker.onmessage=({data})=>{worker.terminate();data.error?reject(new Error(data.error)):resolve(data)}
  worker.onerror=()=>{worker.terminate();reject(new Error('Could not start a custom API request.'))}
  worker.postMessage(data)
 })
}
async function runYouArt(key,params){
 const storeName=pendingName()
 const pending=JSON.parse(tab.getItem(storeName)||'null')||{...params,idempotencyKey:crypto.randomUUID(),started:Date.now()}
 if(!pending.id){
  if(Date.now()-pending.started>=86400000)throw new Error('The retry window has expired. Check your YouArt history before starting again.')
  tab.setItem(storeName,JSON.stringify(pending))
  try{
   const job=await providerCall('youart',key,{...pending,action:'submit'})
   pending.id=job.id
   if(job.estimated_cost_usd!=null&&currentProgress)currentProgress.textContent='Estimated charge '+money(job.estimated_cost_usd)
   tab.setItem(storeName,JSON.stringify({id:pending.id,model:pending.model}))
  }catch(error){
   if([400,401,402,403,404,429].includes(error.status))tab.removeItem(storeName)
   throw error
  }
 }
 const deadline=Date.now()+300000
 while(Date.now()<deadline&&currentProgress?.isConnected){
  const job=await providerCall('youart',key,{action:'status',id:pending.id})
  if(job.status==='succeeded'){
   if(!job.url){
    tab.removeItem(storeName)
    throw new Error('Check YouArt for job '+pending.id+'. It returned no supported media link.')
   }
   if(!currentProgress?.isConnected)return
   const file=await fetch('/api/youart-media',{method:'POST',body:job.url,redirect:'error'}).catch(()=>null)
   const blob=file?.ok?await file.blob().catch(()=>null):null
   if(!currentProgress?.isConnected)return
   tab.removeItem(storeName)
   return {blob,model:pending.model,original:job.url,usd_cost:job.usd_cost}
  }
  if(['failed','canceled','cancelled'].includes(job.status)){
   tab.removeItem(storeName)
   throw new Error(job.error||'YouArt marked the job as '+job.status+'.')
  }
  const message=currentProgress
  if(!message)break
  message.textContent=(job.status==='queued'?'Queued':'Generating')+(job.estimated_cost_usd!=null?' · Estimated '+money(job.estimated_cost_usd):'')
  await new Promise(done=>setTimeout(done,3500))
 }
 if(currentProgress?.isConnected)throw new Error('The job is still running. Use Resume to check its progress.')
}
function generationOptions(provider,model){
 const params={},unsupported=[]
 if(audioPage)return {params,unsupported}
 const youart=provider==='youart',gpt=gptModel(model),detail=youart&&detailFor(model)
 const schema=detail?.options||{}
 if(youart&&videoPage&&detail){
  const fields={};const choices={'aspect_ratio':settings.Ratio,'duration':settings.Duration?.slice(0,-1),'resolution':settings.Quality,'sound':settings.Audio==='On','generate_audio':settings.Audio==='On'}
  for(const [name,spec] of Object.entries(detail.specs)){if(name==='prompt')continue;const value=choices[name];if(value!==undefined&&(!schema[name]?.length||schema[name].includes(String(value)))&&value!=='Provider default')fields[name]=value;else if(spec.default!==undefined&&['string','number','boolean'].includes(typeof spec.default))fields[name]=spec.default}
  return {params:{schemaVideo:true,fields},unsupported:[]}
 }
 if(youart){
  const fields={}
  if(schema.aspect_ratio)fields.aspect_ratio=settings.Ratio||settings['Aspect ratio']
  if(schema.resolution)fields.resolution=settings.Quality
  if(schema.duration)fields.duration=settings.Duration?.slice(0,-1)
  if(schema.output_format)fields.output_format=settings.Format?.toLowerCase()
  if(schema.quality&&['Low','Medium','High'].includes(settings.Quality))fields.quality=settings.Quality.toLowerCase()
  if(schema.thinking_level)fields.thinking_level=settings.Thinking?.toLowerCase()
  if(schema.sound)fields.sound=settings.Audio==='On'
  if(schema.generate_audio)fields.generate_audio=settings.Audio==='On'
  params.fields=fields
  if(/^[0-9]+[Kp]$/.test(settings.Quality))params.resolution=settings.Quality
  if(/klingv?30/.test(modelClass(model))||schema.sound)params.sound=settings.Audio==='On'
 }
 if(gpt||provider==='openai')params.format=settings.Format?.toLowerCase()
 if(['Low','Medium','High'].includes(settings.Quality))params.quality=settings.Quality.toLowerCase()
 if(provider==='openai'&&settings.Background&&settings.Background!=='Auto')params.background=settings.Background.toLowerCase()
 const supported={Format:params.format||schema.output_format,Quality:!youart||schema.resolution||schema.quality||gpt||nanoModel(model)||seedModel(model)||klingModel(model),
  Audio:params.sound!==undefined||schema.generate_audio||schema.sound,Background:provider==='openai',Thinking:schema.thinking_level,Ratio:true,Duration:true,'Aspect ratio':true}
 for(const label of changedSettings)if(!supported[label])unsupported.push(label)
 if(q('[data-extend=true]',composer))unsupported.push('Extend Video')
 return {params,unsupported}
}
async function compatibleVideo(p,key,model,prompt,ratio,duration){
 const name='pending_video_'+p
 let id=tab.getItem(name)
 if(!id){
  const job=await studio(p,key,{action:'video',model,prompt,size:ratio==='9:16'?'720x1280':'1280x720',duration})
  if(job.blob)return job
  id=job.id;tab.setItem(name,id)
 }
 const deadline=Date.now()+600000
 while(currentProgress?.isConnected&&Date.now()<deadline){
  const job=await studio(p,key,{action:'status',id})
  if(['completed','succeeded','done'].includes(job.status)){
   const result=await studio(p,key,{action:'content',id})
   tab.removeItem(name)
   return result
  }
  if(['failed','cancelled','canceled','expired'].includes(job.status)){
   tab.removeItem(name)
   throw Error('Video job '+job.status+'.')
  }
  const status=currentProgress
  if(!status)return
  status.textContent='Creating video'+(typeof job.progress==='number'?' · '+job.progress+'%':'…')
  await new Promise(done=>setTimeout(done,4000))
 }
 if(currentProgress?.isConnected)throw Error('Video is still processing. Use Resume to check again.')
}
function pendingKey(p){
 return p==='youart'?pendingName():videoPage?'pending_video_'+p:null
}
let canvas,currentProgress
function canvasCard(prompt,ratio){
 if(!canvas){
  canvas=node('section','studio-canvas '+medium+'-canvas')
  canvas.ariaLabel='Generated '+medium
  const mobile=!!root.dataset.mobileView
  const host=mobile?(audioPage?null:composer.parentElement.parentElement.parentElement.querySelector('section')):
   videoPage?composer.closest('section')?.nextElementSibling:
   audioPage?composer.closest('aside')?.nextElementSibling:q('#image-feed-loader')?.parentElement
  if(host&&!host.contains(composer)&&!host.closest('form')){
   host.classList.add('canvas-host')
   host.append(canvas)
  }else if(host&&medium==='image'&&!mobile){
   host.append(canvas)
  }else{
   canvas.classList.add('inline-canvas')
   composer.prepend(canvas)
  }
  canvas.onclick=e=>e.stopPropagation()
 }
 const card=node('article','generation-card loading')
 card.title=prompt
 if(ratio)card.style.aspectRatio=ratio.replace(':',' / ')
 canvas.prepend(card);canvas.scrollTop=0
 return card
}
async function generateMedia(index=1,confirmed=false){
 if(busy)return
 closeChoices()
 const p=providerFor(medium),key=keyFor(p),model=modelFor(p,medium),prompt=(editor.value??editor.innerText).trim()
 if(!key||!model)return showApiSettings()
 const storeName=pendingKey(p),pending=storeName&&tab.getItem(storeName)
 if(!prompt&&!pending){editor.focus();return}
 const limit=videoPage?100000:audioPage?4000:2000
 if(!pending&&prompt.length>limit)return dialog('Prompt too long','Use up to '+limit+' characters.')
 const ratio=settings.Ratio||settings['Aspect ratio'],duration=settings.Duration?.slice(0,-1)
 if(!pending&&videoPage&&p==='youart'&&!detailFor(model))return dialog('Model settings unavailable','Refresh the API model catalog before generating. No request has been sent.')
 const {params,unsupported}=generationOptions(p,model)
 const count=parseInt(text(q('[data-slot=stepper-value]',composer)||q('[aria-label="More generations"],[aria-label="Increase batch size"]',composer)?.previousElementSibling))||1
 let plan=[]
 if(!pending&&!audioPage){
  try{plan=referencePlan(model,prompt)}catch(e){return dialog('Check references',e.message)}
 }
 if(!confirmed&&!pending&&(videoPage||unsupported.length||plan.length)){
  const lines=[]
  if(videoPage)lines.push('Estimated cost: '+priceText()+' per generation. Your provider determines the final charge.')
  if(plan.length)lines.push('Upload '+plan.map(x=>x.tag).join(', ')+' to YouArt for this generation?')
  if(unsupported.length)lines.push('These controls are preview only for this model. '+unsupported.join(', ')+'.')
  dialog('Check generation settings',lines.join(' '))
  const proceed=node('button','job-action',plan.length?'Upload and generate':'Generate now')
  proceed.onclick=()=>generateMedia(index,true);box.append(proceed);return
 }
 const pixels=p==='custom'?parseInt(settings.Quality)*1024||1024:1024
 const size=ratio==='3:2'?pixels*1.5+'x'+pixels:ratio==='2:3'?pixels+'x'+pixels*1.5:pixels+'x'+pixels
 busy=true;refreshControls()
 if(box.open)box.close()
 const card=canvasCard(prompt,ratio)
 currentProgress=node('span','job-progress','Generating')
 currentProgress.setAttribute('role','status')
 card.append(currentProgress)
 try{
  let result
  if(audioPage){
   result=await studio(p,key,{action:'speech',model,prompt,voice:settings.Voice,speed:settings.Speed,instructions:q('textarea',composer)?.value.trim()})
  }else if(p==='youart'){
   if(plan.length&&!pending){
    params.inputs=await uploadInputs(key,plan)
    if(!currentProgress?.isConnected)return
   }
   result=await runYouArt(key,{model,prompt:videoPage?normalizeMentions(prompt,plan):prompt,ratio,duration,...params})
  }else if(videoPage)result=await compatibleVideo(p,key,model,prompt,ratio,duration)
  else if(p==='openai')result=await providerCall('generate',key,{model,prompt,size,...params})
  else result=await studio(p,key,{action:'image',model,prompt,size})
  if(!result)return
  const media=node(medium==='image'?'img':medium)
  if(videoPage||audioPage){media.controls=true;media.playsInline=true}
  else media.alt='Generated image'
  if(result.original&&!result.blob){
   const original=node('a','','Open result on YouArt')
   original.href=result.original;original.target='_blank';original.rel='noreferrer'
   card.replaceChildren(original,node('p','',nameFor(p,medium,result.model||model)+(result.usd_cost!=null?' · Charged '+money(result.usd_cost):'')))
   return
  }
  const format=result.format||'png'
  media.src=result.blob?URL.createObjectURL(result.blob):'data:image/'+format+';base64,'+result.image
  const tools=node('div','card-tools')
  const remove=node('button','','×')
  remove.type='button';remove.ariaLabel='Remove result'
  remove.onclick=()=>{if(media.src.startsWith('blob:'))URL.revokeObjectURL(media.src);card.remove()}
  card.replaceChildren(media,tools)
  tools.append(node('span','',nameFor(p,medium,result.model||model)+(result.usd_cost!=null?' · Charged '+money(result.usd_cost):'')),remove)
  const link=node('a','','Download '+medium)
  const ext=result.blob?.type.split('/')[1]?.split(';')[0]||format
  link.href=media.src;link.download='generated-'+medium+'.'+(ext==='quicktime'?'mov':ext==='mpeg'?'mp3':ext)
  tools.insertBefore(link,remove)
  if(index<count&&!pending){
   const next=node('button','job-action','Generate next ('+(index+1)+' of '+count+')')
   next.type='button';next.onclick=()=>generateMedia(index+1,false);card.append(next)
  }
  media.onerror=()=>{
   media.remove()
   card.prepend(node('p','','Preview unavailable. Download the file to open it.'))
  }
 }catch(error){
  card.replaceChildren(node('p','',error.message))
  if(storeName&&tab.getItem(storeName)){
   const remove=node('button','job-action','Forget pending job')
   remove.type='button';remove.onclick=()=>{tab.removeItem(storeName);refreshControls();card.remove()}
   card.append(node('small','','Forgetting a job does not cancel it at the provider. '),remove)
  }
 }finally{card.classList.remove('loading');currentProgress=null;busy=false;refreshControls()}
}
for(const button of all('button')) if(text(button)==='Get started'){
 button.textContent='API key';button.setAttribute('aria-label','API key settings');button.onclick=e=>{e.preventDefault();e.stopPropagation();showApiSettings()}
}
function removeAccountAndBilling() {
 q('#header-promotion')?.remove()
 root.removeAttribute('data-header-promotion')
 for(const badge of all('.q-badge'))if(/70%\s*off/i.test(text(badge)))badge.remove()
 for(const gift of all('button[aria-label="Pop the gifts"]'))gift.remove()
 for(const element of all('a[href],button')) {
  const label=text(element).replace(/\s+/g,' ').trim()
  const url=element.getAttribute('href')||''
  if(/^\/(?:auth|pricing)(?:[/?#]|$)/.test(url)||/^(?:get started|log ?in|sign (?:in|up)|pricing|subscribe|get (?:basic|plus|ultra|christmas)|get up to 70% off)$/i.test(label))element.remove()
 }
 for(const promo of all('[data-mod=promo]')){
  const features=q('[data-mod=features]',promo.parentNode)
  if(features){
   features.parentNode.classList.add('shortcut-grid')
   promo.remove()
  }
 }
}
removeAccountAndBilling()
function official(url=route,title='Continue on Higgsfield'){
 dialog(title,'This feature is not connected yet.')
}
async function go(url){
 const routes=await routesReady
 if(routes[url])location.assign(routes[url])
 else if(routes[url.split('?')[0]])location.assign(url)
 else official(url)
}
routesReady.then(routes=>{
 if(!root.dataset.mobileView&&location.search&&routes[location.pathname+location.search]&&route!==location.pathname+location.search)location.replace(routes[location.pathname+location.search])
 for(const a of all('a[href^="/"]')){
  const key=a.getAttribute('href')
  if(routes[key])a.setAttribute('href',routes[key])
 }
})
const zone=q('[data-core-zone]:not([data-core-side])'),popover=q('.hfcore-popover'),shade=q('.hfcore-overlay')
let closeTimer,search,choice
const index=new Map()
function addLinks(parent=document){
 for(const a of all('a[href^="/"]',parent)){
  const label=text(q('.truncate',a)||a).replace(/(New|Hot|Top|4K)$/,'').trim()
  if(label&&label.length<=64&&!index.has(label))index.set(label,a.getAttribute('href'))
 }
}
addLinks()
function closeMenu(){
 clearTimeout(closeTimer)
 root.removeAttribute('data-hfcore-menu-open')
 q('.hfcore-root')?.removeAttribute('data-hfcore-open')
 for(const el of [popover,shade])if(el)el.dataset.hfcoreState='closed'
 all('[data-core-trigger]').forEach(b=>b.setAttribute('aria-expanded','false'))
}
async function initMenu(){
 if(!zone||!popover)return
 if(!q('[data-core-content=image]',popover)){
  const panels=await fragment('menus')
  if(!panels)return
  popover.replaceChildren(panels);removeAccountAndBilling();addLinks(popover);watch(popover)
 }
 function openMenu(trigger){
  clearTimeout(closeTimer)
  const key=trigger.dataset.coreTrigger
  const layer=q('[data-core-content="'+key+'"]',popover)
  if(!layer||!text(layer))return closeMenu()
  for(const x of all('[data-core-content]',popover))x.dataset.hfcoreState=x===layer?'shown':'hidden'
  for(const x of all('[data-core-trigger]'))x.setAttribute('aria-expanded',x===trigger?'true':'false')
  const rect=trigger.getBoundingClientRect(),width=Math.min(786,innerWidth-16)
  popover.style.width=width+'px'
  popover.style.transform='translateX('+(Math.min(innerWidth-width-8,Math.max(8,rect.left+rect.width/2-width/2))-zone.getBoundingClientRect().left)+'px)'
  popover.style.setProperty('--hfcore-panel-room',innerHeight-100+'px')
  root.setAttribute('data-hfcore-menu-open','')
  q('.hfcore-root').dataset.hfcoreOpen='true'
  for(const el of [popover,shade])if(el)el.dataset.hfcoreState='open'
 }
 for(const t of all('[data-core-trigger]')){
  t.onmouseenter=()=>openMenu(t)
  t.onfocus=()=>openMenu(t)
  if(t.tagName==='BUTTON')t.onclick=()=>openMenu(t)
 }
 zone.onmouseleave=()=>{closeTimer=setTimeout(closeMenu,160)}
 popover.onmouseenter=()=>clearTimeout(closeTimer)
 q('[aria-label="Home"]',zone)?.addEventListener('mouseenter',closeMenu)
}
initMenu()
function closeSearch(){search?.remove();search=null;root.style.removeProperty('overflow')}
async function showSearch(){
 closeMenu()
 if(search)return
 search=await fragment('search')
 if(!search)return
 document.body.append(search)
 for(const [url,label] of [['/shorts-studio','Shorts Studio'],['/generate','Cinema Studio'],['/mcp','MCP & CLI'],['/supercomputer','Supercomputer']]){const img=q('a[href="'+url+'"] img');const tile=node('a','',label);tile.href=url;if(img){const pic=node('img');pic.src=img.src;tile.prepend(pic)}q('.popular-list',search)?.append(tile)}
 root.style.overflow='hidden'
 const field=q('input',search),content=q('.hfsearch-body',search),results=node('div','search-results')
 if(!field||!content)return
 content.after(results)
 const tabs=all('[role=tab]',search)
 let current='All'
 function update(){
  results.replaceChildren()
  const term=field.value.trim().toLowerCase()
  content.classList.toggle('rep-hidden',!!term||current!=='All')
  if(!term&&current==='All')return
  const filter={Models:/model=|seedance|kling|muse|banana/i,Features:/apps|edit|upscale|studio|generate|image|video/i,Characters:/character|influencer|soul/i,Community:/community|creator|contest/i}[current]
  for(const [title,link] of index){
   if(!title.toLowerCase().includes(term)||filter&&!filter.test(title+link))continue
   const a=node('a','',title);a.href=link;results.append(a)
  }
  if(!results.children.length)results.textContent='No results found'
 }
 field.oninput=update
 field.onkeydown=e=>{if(e.key==='Enter')q('a',results)?.click()}
 tabs.forEach(tab=>tab.onclick=()=>{
  current=text(tab)
  for(const t of tabs)t.setAttribute('aria-selected',String(t===tab))
  update()
 })
 search.onclick=e=>{if(e.target===search||e.target.closest('.hfsearch-scrim,[aria-label="Close search"]'))closeSearch()}
 field.focus()
}
document.addEventListener('keydown',e=>{
 if(e.key==='Escape'){closeMenu();closeSearch();closeChoices()}
 if(!box.open&&(e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='k'){e.preventDefault();showSearch()}
})
const news=q('[aria-label="New launches"]')
if(news&&q('button',news)){
 const track=q('div',news)
 if(!q('button.left-1',news)){
  const prev=q('button',news).cloneNode(true)
  prev.classList.replace('right-1','left-1')
  prev.style.scale='-1 1'
  news.prepend(prev)
 }
 const arrows=all('button',news)
 arrows.forEach(b=>{
  const dir=b.classList.contains('left-1')?-1:1
  b.setAttribute('aria-label',dir<0?'Previous launches':'Next launches')
  b.onclick=()=>track.scrollBy({left:dir*(q('li',track).offsetWidth+20),behavior:'smooth'})
 })
 const update=()=>arrows.forEach(b=>b.classList.toggle('rep-hidden',b.classList.contains('left-1')?track.scrollLeft<3:track.scrollLeft+track.clientWidth>=track.scrollWidth-3))
 track.onscroll=update
 window.addEventListener('resize',update)
 update()
}
function closeChoices(){choice?.cleanup?.();choice?.remove();choice=null}
document.addEventListener('pointerdown',e=>{if(choice&&!choice.contains(e.target))closeChoices()})
function positionPanel(b,el){
 const r=b.getBoundingClientRect()
 document.body.append(el)
 choice=el
 const s=el.style
 s.position='fixed';s.transform='none';s.zIndex=100003
 s.left=Math.max(8,Math.min(innerWidth-el.offsetWidth-8,r.left))+'px'
 s.top=Math.max(8,Math.min(innerHeight-el.offsetHeight-8,r.top>el.offsetHeight+8?r.top-el.offsetHeight-8:r.bottom+6))+'px'
}
function setValue(b,value,matcher){
 let changed=false
 for(const n of all('*',b)){
  if(!n.children.length&&!n.closest('.invisible')&&matcher.test(text(n))){n.textContent=value;changed=true}
 }
 if(!changed)b.textContent=value
}
function simpleChoices(b,options,apply){
 closeChoices()
 const el=node('div','local-choices')
 options.forEach(label=>{
  const item=node('button','',label)
  item.onclick=e=>{e.stopPropagation();closeChoices();apply(label)}
  el.append(item)
 })
 positionPanel(b,el)
}
const values={iratio:['Auto','1:1','3:4','4:3','2:3','3:2','9:16','16:9','5:4','4:5','21:9'],ratio:['21:9','16:9','4:3','1:1','3:4','9:16'],res:['480p','720p','1080p','4K'],ires:['1K','2K','4K','8K'],imodel:['Higgsfield Soul 2.0','Higgsfield Soul Cinema','Muse Image 2.0','Nano Banana 3','Nano Banana 2.1'],vmodel:['Seedance 2.6','Seedance 2.5','Genkai','Muse Video 2','Kling 4.5','Happy Wan']}
async function options(b,kind,apply){
 closeChoices()
 const el=await fragment('options/'+kind)
 if(!el)return simpleChoices(b,apply?settingValues(b.ariaLabel):values[kind],apply||((v)=>setValue(b,v,/.+/)))
 if(apply){
  for(const item of all('[role^=menuitem]',el)){
   const v=text(item).match(/Auto|\d+:\d+|\d+[pK]/)?.[0]
   if(!settingValues(b.ariaLabel).includes(v)){item.remove();continue}
   const active=v===settings[b.ariaLabel]
   item.setAttribute('aria-checked',String(active))
   item.toggleAttribute('data-checked',active)
  }
 }
 el.classList.add('choice-wrap')
 for(const x of all('[data-state="closed"]',el))x.dataset.state='open'
 el.removeAttribute('inert')
 el.style.pointerEvents='auto'
 const field=q('input',el)
 if(field)field.oninput=()=>all('[data-model-option]',el).forEach(x=>x.classList.toggle('rep-hidden',!text(x).toLowerCase().includes(field.value.toLowerCase())))
 el.onclick=async e=>{
  e.stopPropagation()
  const item=e.target.closest('[role^=menuitem],[data-model-option]')
  if(!item)return
  closeChoices()
  if(item.dataset.modelOption){
   const id=item.dataset.modelOption.replace('soul_cinematic','soul-cinematic').replace('nano_banana_3','nano-banana-3').replace('nano_banana_2_1','nano-banana-2-1')
   const url=(kind==='imodel'?'/ai/image':'/ai/video')+'?model='+id
   const routes=await routesReady
   if(routes[url]&&!root.dataset.mobileView){
    const current=q('main [contenteditable=true],main textarea')
    if(current)sessionStorage.setItem('draft:'+path,current.value||current.innerText||'')
    return go(url)
   }
   const label=all('span,p,div',item).find(x=>!x.children.length&&text(x).length>2)
   const n=all('span,p,div',b).find(x=>!x.children.length&&text(x)&&text(x)!=='Model')
   if(n&&label)n.textContent=text(label)
   b.dataset.selection=id
   return
  }
  const pattern=kind.includes('ratio')?/Auto|\d+:\d+/:/\d+[pK]/
  const value=text(item).match(pattern)?.[0]
  if(value)apply?apply(value):setValue(b,value,pattern)
 }
 positionPanel(b,el)
}
all('[contenteditable=true]').forEach(editor=>{
 const hint=q('[data-prompt-placeholder]',editor.parentElement)
 editor.addEventListener('input',()=>{
  hint?.classList.toggle('rep-hidden',!!text(editor))
  if(!busy)for(const b of all('main button[disabled]'))if(/^Generate/.test(text(b)))b.disabled=false
 })
 editor.onpaste=e=>{e.preventDefault();document.execCommand('insertText',false,e.clipboardData.getData('text/plain'))}
})
const draft=sessionStorage.getItem('draft:'+path)
if(draft){
 const editor=q('main [contenteditable=true],main textarea')
 if(editor){
  if(editor.tagName==='TEXTAREA')editor.value=draft
  else editor.textContent=draft
  editor.dispatchEvent(new Event('input',{bubbles:true}))
 }
 sessionStorage.removeItem('draft:'+path)
}
const attachments=new Map()
let tray
function insertMention(tag,replace=false){
 editor.focus()
 if(editor.tagName==='TEXTAREA'){
  const start=editor.selectionStart
  editor.setRangeText((replace?'':' ')+tag+' ',Math.max(0,start-(replace?1:0)),editor.selectionEnd,'end')
 }else{
  const selection=getSelection()
  if(!selection.rangeCount||!editor.contains(selection.anchorNode)){selection.selectAllChildren(editor);selection.collapseToEnd()}
  if(replace&&selection.anchorNode.nodeType===3&&selection.anchorOffset>0)selection.extend(selection.anchorNode,selection.anchorOffset-1)
  document.execCommand('insertText',false,(replace?'':' ')+tag+' ')
 }
 editor.dispatchEvent(new Event('input',{bubbles:true}))
}
function mentionMenu(anchor,replace=false){
 const list=[...attachments.keys()]
 const add='Add reference…'
 simpleChoices(anchor,[...list,add],v=>v===add?references(anchor,replace):insertMention(v,replace))
 choice.onpointerdown=e=>e.preventDefault()
}
function references(b,replace=false){
 if(!composer||audioPage)return dialog('Text to speech','Choose a voice under Advanced settings. Voice cloning is unavailable.')
 const input=node('input')
 input.type='file';input.multiple=true
 input.accept='image/png,image/jpeg,image/webp,video/mp4,video/quicktime,audio/mpeg,audio/wav'
 input.onchange=()=>{
  for(const file of input.files){
   if(file.size>50*1024*1024||attachments.size>=(videoPage?60:14))return dialog('Reference limit','Choose up to 60 video references (model limits apply), each up to 50 MB.')
   const type=file.type.split('/')[0]
   if(!['image','video','audio'].includes(type))continue
   let n=1,tag
   do{tag='@'+type[0].toUpperCase()+type.slice(1)+n++}while(attachments.has(tag))
   attachments.set(tag,{file,type})
   const preview=node('div','preview-file')
   if(type==='image'){
    const img=node('img');img.src=URL.createObjectURL(file)
    img.onload=()=>URL.revokeObjectURL(img.src);preview.append(img)
   }
   const name=node('button','',tag),remove=node('button','','×')
   name.type=remove.type='button';name.title=file.name;remove.ariaLabel='Remove '+tag
   name.onclick=e=>{e.stopPropagation();insertMention(tag)}
   remove.onclick=e=>{e.stopPropagation();preview.remove();attachments.delete(tag);tray.hidden=!attachments.size;refreshPrice()}
   preview.append(name,remove);tray.hidden=false;tray.append(preview)
   insertMention(tag,replace);replace=false;refreshPrice()
  }
 }
 input.click()
}
function setupMentions(){
 tray=node('div','ref-tray')
 const area=q('[data-slot=composer-body]',composer)||q('[data-slot=composer-media-field]',composer)||composer
 tray.hidden=true
 area.prepend(tray)
 for(const b of all('button[aria-label]',composer)){
  if(['Add reference','References','Add references'].includes(b.ariaLabel))b.onclick=e=>{e.stopPropagation();references(b)}
  if(b.ariaLabel==='Elements')b.onclick=e=>{e.stopPropagation();mentionMenu(b)}
 }
 editor.addEventListener('input',e=>{
  if(e.data==='@')mentionMenu(editor,true)
  else if(choice?.classList.contains('local-choices'))closeChoices()
 })
}
function referencePlan(id,prompt){
 const mentioned=[...new Set(prompt.match(/@(?:Image|Video|Audio)\d+\b/g)||[])]
 for(const tag of mentioned)if(!attachments.has(tag))throw Error('Attach the file for '+tag+' or remove its mention.')
 if(!attachments.size)return []
 if(providerFor(medium)!=='youart')throw Error('References require a YouArt model that supports them.')
 const detail=detailFor(id)
 if(videoPage&&!detail)throw Error('Model reference schema not loaded. Refresh the model catalog.')
 const fields=detail?.fields||[]
 const plan=[],used={}
 for(const [tag,item] of attachments){
  const type=item.type
  let field=fields.includes(type)?type:fields.includes(type+'s')?type+'s':null
  if(!field&&type==='image'){
   field=!used.first_frame&&fields.includes('first_frame')?'first_frame':!used.end_frame&&fields.includes('end_frame')?'end_frame':fields.includes('keyframe')?'keyframe':null
  }
  if(!field&&!fields.length&&!videoPage)field=type
  if(!field)throw Error('This model does not support '+type+' reference '+tag+'. Choose a compatible reference model.')
  used[field]=(used[field]||0)+1
  const spec=detail?.inputSpecs?.find(x=>x.name===field)
  const limit=spec?.maxItems||spec?.max_items||spec?.max_count||(['first_frame','end_frame'].includes(field)?1:field==='keyframe'?10:/muse/i.test(id)?(type==='image'?20:5):/klingv40reference/i.test(id)?(type==='image'?10:type==='video'?5:3):/omni/i.test(id)?(type==='image'?30:10):null)
  if(limit&&used[field]>limit)throw Error('This model accepts up to '+limit+' '+field+' inputs.')
  plan.push({tag,field,file:item.file,type})
 }
 return plan
}
function normalizeMentions(prompt,plan){
 const map=new Map(),counts={}
 for(const item of plan){counts[item.type]=(counts[item.type]||0)+1;map.set(item.tag,'@'+item.type[0].toUpperCase()+item.type.slice(1)+counts[item.type])}
 return prompt.replace(/@(?:Image|Video|Audio)\d+\b/g,x=>map.get(x)||x)
}
async function uploadInputs(key,plan){
 const inputs={}
 for(const {file,field} of plan){
  const response=await fetch('/api/upload',{method:'POST',headers:{Authorization:'Bearer '+key,'Content-Type':file.type},body:file,redirect:'error'})
  const data=await response.json()
  if(!response.ok||!data.url)throw Error(data.error||'Reference upload failed.')
  ;(inputs[field]??=[]).push(data.url)
 }
 return inputs
}
function step(b,up){
 const group=b.parentElement,span=q(':scope > span',group)
 if(!span)return
 const count=Math.max(1,Math.min(4,(parseInt(text(span))||1)+(up?1:-1)))
 span.firstChild.textContent=String(count)+(span.childNodes.length===1&&text(span).includes('/')?'/4':'')
 const [minus,plus]=all('button',group)
 if(minus)minus.disabled=count===1
 if(plus)plus.disabled=count===4
}
function preview(b,title){
 let block=b,media
 for(let i=0;i<5&&block;i++,block=block.parentElement){
  media=q('video[src]',block)||q('img[src]:not([src^=data])',block)||q('video[poster]',block)
  if(media)break
 }
 if(!media)return go('/community')
 const item=node(media.src?media.tagName.toLowerCase():'img')
 item.src=media.src||media.poster
 if(item.tagName==='VIDEO'){item.muted=true;item.controls=true;item.autoplay=true;item.loop=true}
 dialog(title||media.alt||'Higgsfield',null,'/ai/video','Recreate',item)
}
const stage=q('[data-stage-slides]')
if(stage){
 const slides=[...stage.children],tabs=all('[aria-label="Choose a featured project"] button')
 const style=slides.map(x=>[x,...all('[style]',x)].map(n=>n.getAttribute('style')))
 function select(i){
  slides.forEach((slide,j)=>{
   const slot=(j-i+slides.length)%slides.length
   ;[slide,...all('[style]',slide)].forEach((n,k)=>{if(style[slot][k])n.setAttribute('style',style[slot][k])})
   slide.style.transition='transform .45s ease'
   tabs[j]?.setAttribute('aria-current',String(j===i))
  })
 }
 tabs.forEach((t,i)=>t.onclick=e=>{e.stopPropagation();select(i)})
}
for(const b of all('button[aria-label="Scroll on"],button[aria-label="Scroll back"]')){
 const container=b.closest('section')||b.parentElement.parentElement.parentElement
 const rail=all('div',container).find(el=>el.scrollWidth>el.clientWidth+30&&/auto|scroll/.test(getComputedStyle(el).overflowX))
 if(rail){
  b.disabled=false
  b.onclick=e=>{e.stopPropagation();rail.scrollBy({left:rail.clientWidth*(b.ariaLabel==='Scroll on'?1:-1),behavior:'smooth'})}
 }
}
const seeAll={'muse-blogs':'/blog','learn-from-our-blog':'/blog','master-ai-animation':'/blog','open-projects':'/community/projects','originals':'/original-series','open-projects-2':'/community/projects','fdfd':'/gpu','community-projects':'/community/projects','genjutsu':'/ai/video?model=genjutsu','music-cards-for-family':'/musical-cards','built-by-higgsfield-creators':'/community/creators'}
const extraOptions={Thinking:['Low','Medium','High'],Background:['Auto','Opaque','Transparent'],Format:['PNG','JPEG','WebP'],Bitrate:['Standard','High'],Audio:['On','Off'],Duration:Array.from({length:27},(_,i)=>i+4+'s')}
const destinations={'Claude':'/mcp?tab=claude','ChatGPT':'/mcp?tab=chatgpt','Claude Code':'/mcp?tab=claude-code','CLI':'/mcp?tab=cli','Claude DuetNew':'/mcp?tab=telegram','Create video':'/ai/video','Edit video':'/ai/video/edit','Try via MCP':'/mcp','Try Kling 4.5':'/ai/video?model=kling_4_5_preview','View all of Kling 4.5':'/ai/video?model=kling_4_5_preview','Open Arena':'/arena','Explore Arena':'/arena','Learn now':'/academy','Try Editing Room':'/editing-room','Try Shorts Studio':'/shorts-studio','Text to Speech':'/audio','Voice Change':'/audio?voiceMode=change-voice','Translate':'/audio?voiceMode=translate','Monthly':'/pricing?billing=monthly','Annual':'/pricing','Try Anime Studio':'/anime-studio','Pricing':'/pricing','Try now':'/ai/video','New chat':'/supercomputer','Shorts Studio':'/shorts-studio','Ads Studio':'/ads-studio','Editing Room':'/editing-room'}
document.addEventListener('submit',e=>{e.preventDefault();official()})
document.addEventListener('click',async e=>{
 const link=e.target.closest('a[href]')
 if(link?.hasAttribute('download'))return
 if(link){
  const href=link.getAttribute('href')
  if(href==='/explore'){e.preventDefault();return go('/')}
  if(href.startsWith('/')&&!href.startsWith('//')){
   e.preventDefault()
   const routes=await routesReady
   const to=routes[href]||Object.values(routes).find(v=>v===href)||(href.includes('?')&&routes[href.split('?')[0]]?href:null)
   if(to){
    if(e.metaKey||e.ctrlKey)window.open(to,'_blank','noopener')
    else if(to===location.pathname&&route===href){closeSearch();closeMenu();window.scrollTo({top:0,behavior:'smooth'})}
    else location.assign(to)
   }else if(href.startsWith('/feed')||href.startsWith('/community/projects/')||href.startsWith('/community/generations/'))preview(link,link.ariaLabel||text(link))
   else official(href)
  }
  return
 }
 const b=e.target.closest('button,[role=button]')
 if(!b||box.contains(b)||search?.contains(b)||choice?.contains(b)||b.closest('[data-mod=news]')||b.dataset.coreTrigger)return
 const label=b.getAttribute('aria-label')||'',value=text(b),block=b.closest('[data-mod]')?.dataset.mod
 if(label.startsWith('Search Higgsfield')||b.closest('#header-mobile'))return showSearch()
 if(label==='Open menu'||label==='Close sidebar'||label==='Close menu'){
  const side=q('#new-mobile-sidebar')
  if(side){const visible=side.toggleAttribute('data-visible');side.inert=!visible;side.setAttribute('aria-hidden',String(!visible));return}
 }
 if(label==='Close pricing'||label==='Close Create Audio')return go('/')
 if(label==='Change language')return simpleChoices(b,['English','Español','日本語','한국어','Deutsch','简体中文'],v=>{if(v!=='English')official('/'+({Español:'es','日本語':'ja','한국어':'ko',Deutsch:'de','简体中文':'zh'}[v]))})
 if(label==='Pop the gifts'){b.animate([{transform:'translateY(0)'},{transform:'translateY(-20px) rotate(-5deg)'},{transform:'translateY(0)'}],{duration:480});return}
 if(b.closest('#header-promotion')||/Get up to|Get your discount|Get a discount/.test(value))return go('/pricing')
 if(b.closest('#header')&&value==='More')return showSearch()
 if(/^(Generate|Start creating)/i.test(value)||label==='Generate'||label==='Send message')return dialog('Generation unavailable','This feature is not connected yet.')
 if(label==='Close'){(b.closest('[role=dialog]')||b.parentElement).remove();return}
 if(label==='Like'){
  const on=b.getAttribute('aria-pressed')!=='true'
  b.setAttribute('aria-pressed',String(on))
  const n=all('span',b).find(x=>/^\d+$/.test(text(x)))
  if(n)n.textContent=String(+text(n)+(on?1:-1))
  return
 }
 if(label==='Model'&&path==='/audio'||path==='/audio'&&value.startsWith('Model')){
  const models={'Seed Audio 1.5':'seed_audio_1_5','Seed Audio 1.0':'seed_audio','Eleven v4':'elevenlabs_v4','Eleven v4 Turbo':'elevenlabs_v4_turbo','Qwen Audio 3.0':'qwen_audio','MiniMax Speech 2.8 HD':'minimax','Seed Speech':'seed_speech'}
  return simpleChoices(b,Object.keys(models),v=>go('/audio?voiceMode=voiceover&audioModel='+models[v]))
 }
 if(label==='Increment'||label==='Decrement'||/generations$|batch size$/i.test(label))return step(b,/Increment|More|Increase/.test(label))
 if(['References','Add references','Add reference'].includes(label)||/Upload media|Upload image/.test(value))return references(b)
 if(label==='Model'&&path.startsWith('/ai/video'))return options(b,'vmodel')
 const kind={'Aspect ratio':'iratio',Ratio:'ratio',Quality:path==='/ai/image'?'ires':'res'}[label]
 if(kind)return options(b,kind)
 if(extraOptions[label])return simpleChoices(b,extraOptions[label],v=>setValue(b,v,new RegExp('^('+extraOptions[label].join('|')+')$')))
 if(label==='Toggle billing period')return go(route.includes('billing=monthly')?'/pricing':'/pricing?billing=monthly')
 if(label.startsWith('Scroll ')){
  let el=b.parentElement
  while(el&&el.scrollWidth<=el.clientWidth)el=el.parentElement
  el?.scrollBy({left:label.includes('left')?-220:220,behavior:'smooth'});return
 }
 if(label.startsWith('Pause')||label.startsWith('Play')){
  const v=q('main video[src]');if(v){v.paused?v.play():v.pause();b.setAttribute('aria-label',v.paused?'Play video':'Pause video')}return
 }
 if(destinations[value])return go(destinations[value])
 if(value==='See all')return go(seeAll[block]||'/community')
 if(label.startsWith('View ')||label.startsWith('Select film')||/^Watch & Explore/.test(value)||b.matches('.home-lineup-row-title'))return preview(b,label.replace(/^(View |Select film |Watch & Explore )/,'')||value)
 if(/^Recreate/.test(value))return go('/ai/video')
 if(block==='trending'&&b.hasAttribute('aria-pressed')){
  const section=b.closest('[data-mod]'),id=value.replace('New','').replaceAll(' ','')
  const fresh=await fragment('options/tab'+id)
  if(fresh&&all('img',fresh).length>1){section.replaceWith(fresh);watch(fresh);return}
  const cards=all(':scope>div:nth-child(2)>div',section)
  const active=q('button[aria-pressed=true]',section)
  if(active&&active!==b){const old=active.className;active.className=b.className;b.className=old}
  for(const btn of all('button[aria-pressed]',section))btn.setAttribute('aria-pressed',String(btn===b))
  cards.forEach(c=>c.classList.toggle('rep-hidden',id!=='Popular'&&!q('a',c)?.href.includes((id==='Muse2'?'muse':id).toLowerCase())))
  return
 }
 if(label.startsWith('Pick clip')||label.includes('leaderboard'))return go('/arena')
 if(b.closest('[data-mod]')&&q('img',b))return preview(b,label||value)
 if(b.getAttribute('aria-selected')==='true'||b.getAttribute('aria-pressed')==='true')return
 if(value||label)official(route)
})
function money(value){return '$'+Number(value).toFixed(4).replace(/0+$/,'').replace(/\.$/,'')}
function priceText(){
 if(providerFor(medium)!=='youart')return 'Provider pricing'
 const id=modelId(),detail=detailFor(id),res=settings.Quality||'',duration=parseFloat(settings.Duration)
 let rates=Array.isArray(detail?.pricing)?detail.pricing:publishedRates.filter(x=>x.model_id===id)
 if(!rates.length)rates=publishedRates.filter(x=>x.model_id===id)
 const withVideo=[...attachments.values()].some(x=>x.type==='video')
 const variable=rates.some(x=>/video input|billed s/i.test((x.option||'')+' '+x.unit));let match=variable?rates.filter(x=>/video input|billed s/i.test((x.option||'')+' '+x.unit)===withVideo):rates
 if(!match.length)return 'Check provider'
 let row=match.length===1?match[0]:match.find(x=>(x.option||'').toLowerCase()===res.toLowerCase())
 if(!row)row=match.find(x=>(x.option||'').toLowerCase()===res.toLowerCase()+' + video input')
 if(!row)return 'Provider quote pending'
 const rate=Number(row.usd??row.api_usd)
 if(!Number.isFinite(rate)||rate<0)return 'Provider quote pending'
 if(/billed s/i.test(row.unit))return money(rate)+'/billed sec; total depends on reference length'
 if(/\/\s*s(?:ec)?$/i.test(row.unit)&&Number.isFinite(duration))return money(rate*duration)+' estimated'
 if(/\/\s*(gen|run)/i.test(row.unit))return money(rate)+' estimated'
 return 'Provider quote pending'
}
let videoPrice
function refreshPrice(){
 if(!videoPrice)return
 videoPrice.textContent='Cost: '+priceText()
 videoPrice.title='Estimated from YouArt model pricing (live model details when available; otherwise published API rates checked Dec 27). Settled USD cost appears after generation.'
}
function mountVideoExtras(){
 const wrap=node('div','video-extras')
 videoPrice=node('span','video-price','Cost: loading provider rates')
 const badge=node('span','video-price-note','USD · estimate')
 const templates=node('button','studio-template','Templates')
 templates.type='button'
 templates.onclick=e=>{e.stopPropagation();simpleChoices(templates,['Cinematic commercial','Product reveal','AI UGC ad','Character-driven story','Motion graphics'],v=>{
  const prompts={'Cinematic commercial':'Create an original cinematic commercial. Establish the subject, use intentional lighting and camera movement, maintain continuity, and end on a clear product hero shot.','Product reveal':'An original product reveal with a controlled camera move, realistic materials, detailed texture, and clean studio lighting. Keep the product consistent across all frames.','AI UGC ad':'Create a natural-looking short-form product demonstration with a clear visual hook, authentic gestures, realistic lighting and a concise call to action. Do not fabricate customer testimonials.','Character-driven story':'Create an original cinematic scene with consistent characters, believable acting, natural motion and clear visual storytelling.','Motion graphics':'Create an original clean motion-design sequence with smooth transitions, a clear focal point, controlled typography and precise timing.'}
  if(editor.tagName==='TEXTAREA')editor.value=prompts[v];else editor.textContent=prompts[v]
  editor.dispatchEvent(new Event('input',{bubbles:true}));editor.focus()
 })}
 wrap.append(templates,videoPrice,badge)
 composer.append(wrap);refreshPrice()
}
function applyModelQuery(){
 const params=new URLSearchParams(location.search||route.split('?')[1])
 const names={'nano-banana-3':'Nano Banana 3','nano-banana-2-1':'Nano Banana 2.1','soul-v2':'Higgsfield Soul 2.0','soul-cinematic':'Higgsfield Soul Cinema','muse_image_2_0':'Muse Image 2.0','seedance-2-6':'Seedance 2.6','seedance_2_5':'Seedance 2.5','genkai':'Genkai','genjutsu':'Genjutsu','muse_video_2_0':'Muse Video 2','kling_4_5_preview':'Kling 4.5','happy-wan':'Happy Wan','happy_wan':'Happy Wan','flux_3_1_video':'FLUX 3.1 Video','seed_audio_1_5':'Seed Audio 1.5','seed_audio':'Seed Audio 1.0','elevenlabs_v4':'Eleven v4','elevenlabs_v4_turbo':'Eleven v4 Turbo','qwen_audio':'Qwen Audio 3.0','minimax':'MiniMax Speech 2.8 HD','seed_speech':'Seed Speech'}
 const next=names[params.get('model')||params.get('audioModel')]
 if(!next)return
 if((path==='/ai/image'||videoPage)&&providerFor(medium)==='youart'&&!catalogs.youart){
  const entry=Object.entries(presets.youart[medium]).find(([,name])=>name===next)
  if(entry)tab.setItem(modelKey('youart',medium),entry[0])
 }
 for(const el of all('main span,main div,main h2,main h3')){
  if(!el.children.length&&['Seedance 2.5','Nano Banana 3','GPT Image 2','Seed Audio 1.0'].includes(text(el)))el.textContent=next
 }
}
applyModelQuery()
mountEditor()
if(videoPage)publishedReady.then(()=>{const params=new URLSearchParams(location.search||route.split('?')[1]);const id=params.get('model');const aliases={muse_video_2_0:'MuseVideo2Generate','seedance_2_5':'SeedancePro25VideoGenerate','seedance-2-6':'SeedancePro26VideoGenerate','kling_4_5_preview':'KlingV45PreviewVideoGenerate','happy-wan':'HappyWanVideoGenerate','happy_wan':'HappyWanVideoGenerate'};if(id&&publishedModels.has(aliases[id]))useModel('youart',aliases[id]);else if(id){const guesses={'seedance-2-6':'Seedance 2.6','kling_4_5_preview':'Kling 4.5','flux_3_1_video':'FLUX 3.1 Video'};const name=guesses[id];if(name){const found=[...publishedModels.values()].find(m=>m.name===name||m.name===name+' Pro');if(found)useModel('youart',found.id)}}})
