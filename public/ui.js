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
 const url=box.classList.contains('gallery-preview')?null:q('a[download]',box)?.href
 for(const thumb of all('[data-preview-url]',box))URL.revokeObjectURL(thumb.dataset.previewUrl)
 box.classList.remove('gallery-preview','asset-inspector')
 box.removeAttribute('aria-label')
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
const IMAGE_PROMPT_LIMIT=20000
const videoPage=path==='/ai/video',audioPage=path==='/audio'
const medium=videoPage?'video':audioPage?'audio':'image'
const providerNames={youart:'YouArt',openai:'OpenAI',custom:'Custom API'}
const types=['image','video','audio']
const presets={
 youart:{
  image:{GptImage2Generate:'GPT Image 2',NanoBanana3Generate:'Nano Banana 3',NanoBanana21Generate:'Nano Banana 2.1'},
  video:{MuseVideo2Generate:'Muse Video 2',SeedancePro25OmniReferenceGenerate:'Seedance 2.5 Omni Reference',SeedancePro25VideoGenerate:'Seedance 2.5 Pro','seedance-2.5-pro-omni':'Seedance 2.5 Omni',KlingV40VideoGenerate:'Kling 4.0',KlingV30VideoGenerate:'Kling 3.0',Veo31VideoGenerate:'Veo 3.1'},audio:{SeedAudio10Generate:'Seed Audio 1.0',SeedAudio15StudioGenerate:'Seed Audio 1.5',Hailuo02AudioGenerate:'MiniMax Music 2.0',SunoV5MusicGenerate:'Open Suno'}
 },
 openai:{image:{'gpt-image-1.5':'GPT Image 1.5','gpt-image-1':'GPT Image 1','gpt-image-1-mini':'GPT Image 1 Mini'},video:{},audio:{'gpt-4o-mini-tts':'GPT-4o Mini TTS','tts-1':'TTS 1','tts-1-hd':'TTS 1 HD'}},
 custom:{image:{},video:{},audio:{}}
}
const tab=sessionStorage
// Only explicit connections are remembered on this browser. Never send storage to the server.
const credentialName=p=>'studio.saved-credential.v1.'+p
function savedCredential(p){
 if(!Object.hasOwn(providerNames,p))return null
 try{const saved=JSON.parse(localStorage.getItem(credentialName(p))||'null');return saved&&typeof saved.key==='string'&&saved.key?saved:null}catch{return null}
}
function keyFor(p){return Object.hasOwn(providerNames,p)?tab.getItem(p+'_key')||savedCredential(p)?.key||'':''}
function customEndpoint(){return tab.getItem('custom_key')?tab.getItem('api_custom_endpoint')||'':savedCredential('custom')?.endpoint||tab.getItem('api_custom_endpoint')||''}
function saveCredential(p,key,endpoint,remember){
 const entry={key,...(p==='custom'?{endpoint}:{})}
 if(remember){
  try{localStorage.setItem(credentialName(p),JSON.stringify(entry));tab.removeItem(p+'_key');if(p==='custom')tab.removeItem('api_custom_endpoint');return true}catch{}
 }
 // If remembering was disabled or unavailable, remove the previous saved key.
 try{localStorage.removeItem(credentialName(p))}catch{}
 tab.setItem(p+'_key',key)
 if(p==='custom')tab.setItem('api_custom_endpoint',endpoint)
 return false
}
function removeCredential(p){
 tab.removeItem(p+'_key')
 try{localStorage.removeItem(credentialName(p))}catch{}
 if(p==='custom')tab.removeItem('api_custom_endpoint')
}
const modelKey=(p,type)=>p+'_'+type+'_model'
const pendingName=()=> 'pending_youart_'+medium
const choose=(value,label)=>new Option(label,value)
const providers=Object.keys(providerNames)
const catalogs=Object.fromEntries(providers.map(p=>[p,JSON.parse(tab.getItem('catalog_'+p)||'null')]))
const rowsFor=(p,type)=>{
 const rows=catalogs[p]?.filter(m=>m.type===type)||[]
 return catalogs[p]?rows:p==='youart'&&['video','audio'].includes(type)&&publishedModels.size?[...publishedModels.values()].filter(m=>m.category===type).map(m=>({id:m.id,name:m.name,type})):Object.entries(presets[p][type]).map(([id,name])=>({id,name,type}))
}
function providerFor(type){
 const saved=tab.getItem(type+'_provider')
 if(providers.includes(saved)&&keyFor(saved)&&modelFor(saved,type))return saved
 return providers.find(p=>keyFor(p)&&modelFor(p,type))||(type==='audio'?'openai':'youart')
}
const modelFor=(p,type)=>tab.getItem(modelKey(p,type))||(p==='openai'&&type==='image'&&tab.openai_model)||rowsFor(p,type)[0]?.id||''
function imageName(id,name){
 const names={SeedreamV55Generate:'Seedream 5.5',SeedreamV50LiteGenerate:'Seedream 5.0 Lite',SeedreamV45Generate:'Seedream 4.5',MuseImage2Generate:'Muse Image 2.0',GptImage26Generate:'GPT Image 2.6',...presets.youart.image}
 if(name&&name!==id&&!/Generate$/.test(name)&&name.includes(' '))return name
 if(Object.hasOwn(names,id))return names[id]
 if(name&&name!==id&&!/Generate$/.test(name))return name
 return id.replace(/(?:Generate|Generation)$/,'').replace(/([a-z])([A-Z])/g,'$1 $2').replace(/V(\d)(\d)\b/g,'$1.$2').replace(/([a-zA-Z])(\d)/g,'$1 $2').replace(/[-_]/g,' ').replace(/^Gpt /,'GPT ')
}
const cleanModelName=(p,type,id,name)=>p==='youart'&&type==='image'?imageName(id,name):p==='youart'&&['video','audio'].includes(type)?(publishedModels.get(id)?.name||publishedRates.find(r=>r.model_id===id)?.name||presets[p][type]?.[id]||(name&&name!==id?name:id.replace(/(?:Video)?(?:Generate|Generation|PreviewGenerate)$/i,'').replace(/([a-z])([A-Z])/g,'$1 $2').replace(/([a-zA-Z])(\d)/g,'$1 $2').replace(/[-_]/g,' '))):(name||presets[p][type]?.[id]||id)
const nameFor=(p,type,id)=>cleanModelName(p,type,id,rowsFor(p,type).find(m=>m.id===id)?.name)
const publishedModels=new Map();let publishedRates=[]
const publishedReady=fetch('/youart-video-catalog.json').then(r=>r.ok?r.json():null).then(d=>{if(!d)return;for(const m of d.models||[])publishedModels.set(m.id,m);publishedRates=d.rates||[];for(const [p,rows] of Object.entries(catalogs))if(rows)for(const row of rows)row.name=cleanModelName(p,row.type,row.id,row.name);if(composer)refreshControls()}).catch(()=>{})
function clearPending(){
 for(const type of types)for(const k of Object.keys(tab))if(k==='pending_youart_'+type||k.startsWith('pending_youart_'+type+':'))tab.removeItem(k)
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
  if(p==='youart'&&(publishedModels.has(id)||publishedRates.some(r=>r.model_id===id)))type=publishedModels.get(id)?.category||publishedRates.find(r=>r.model_id===id)?.category||type
  if(p==='youart'&&Object.hasOwn(presets.youart.audio,id))type='audio'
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
 if(type===medium){changedSettings.clear();refreshControls();matchAudioDuration()}
}
async function studio(p,key,data,endpoint=customEndpoint()){
 if(p==='custom')return customCall({...data,key,endpoint})
 return providerCall('studio',key,{...data,provider:p})
}
async function fetchCatalog(p,key,endpoint){
 const {models}=await studio(p,key,{action:'models'},endpoint)
 const rows=categorize(models,p)
 if(!rows.length)throw Error('The provider returned no model IDs.')
 return rows
}
let composer,modelButton,submitLabel,submitButton,submitPrice,editor,busy=false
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
 const rememberRow=node('label','remember-key'),remember=node('input')
 remember.type='checkbox';remember.checked=true
 rememberRow.append(remember,node('span','','Remember API key on this device'));form.append(rememberRow)
 const status=node('div','discovery-state'),summary=node('div','catalog-counts')
 status.setAttribute('role','status')
 const actions=node('div','api-actions'),save=node('button','','Connect'),clear=node('button','','Remove key')
 save.type='submit';clear.type='button';actions.append(clear,save)
 const help=node('small','','Saved keys remain in this browser until removed. Use only on a trusted device; uncheck to keep the key in this tab only. Generation may incur charges.')
 form.append(status,summary,help,actions);box.append(form)
 let timer,version=0,list=null,inFlight
 function display(){
  clearTimeout(timer);version++;inFlight=null
  const p=select.value
  endpoint.parentNode.hidden=endpoint.disabled=p!=='custom'
  endpoint.value=customEndpoint()
  key.previousSibling.textContent=providerNames[p]+' API key'
  key.placeholder=p==='youart'?'ya_live_…':p==='openai'?'sk-…':'Bearer token'
  key.value=keyFor(p);clear.disabled=!key.value;remember.checked=!!savedCredential(p)||!tab.getItem(p+'_key')
  if(tab.getItem(p+'_key')&&!savedCredential(p))remember.checked=true
  note.textContent=p==='custom'?'This independent app sends the key directly to your HTTPS provider. It must allow browser CORS.':
   'This independent app forwards the key through Cloudflare to '+providerNames[p]+'. '+(p==='youart'?'Enable models:read, generations:read and generations:write for images and video.':'Use an API key with model access. Speech uses the audio/speech endpoint.')
  status.textContent='Models load automatically when you enter a key.'
  render(catalogs[p])
 }
 function render(rows){
  list=rows
  summary.replaceChildren()
  if(rows)for(const t of types)summary.append(node('span','',rows.filter(r=>r.type===t).length+' '+t))
  save.textContent=rows?'Save key':'Connect'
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
  removeCredential(p);tab.removeItem('catalog_'+p);catalogs[p]=null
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
  if(k!==keyFor(p)||p==='custom'&&url!==customEndpoint()){
   if(p==='youart'){clearPending();modelDetails.clear()}
   tab.removeItem('pending_video_'+p)
  }
  if(p==='openai')tab.removeItem('openai_model')
  const remembered=saveCredential(p,k,url,remember.checked);persistCatalog(p,list)
  for(const type of types)if(rowsFor(p,type).length&&(type===medium||!keyFor(tab[type+'_provider'])))tab[type+'_provider']=p
  if(remember.checked&&!remembered){status.textContent='Browser storage is unavailable. Key saved for this tab only.';refreshControls();return}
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
  const rows=rowsFor(p,medium).map(r=>({...r,name:cleanModelName(p,medium,r.id,r.name)}))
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
const videoValues=new Map();let videoConfigBox,videoControlsKey='',videoReferenceInfo,videoUploadButton,nativeVideoButtons=null,nativeVideoOriginals=new Map(),nativeVideoActive=false
const uploadedFiles=new WeakMap()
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
  if(medium==='image'&&modelId()===id){
   const data=detail.model&&typeof detail.model==='object'?detail.model:detail
   const row=rowsFor('youart','image').find(r=>r.id===id)
   const title=data.display_name||data.title||data.name
   if(row&&typeof title==='string'&&title!==id)row.name=title.slice(0,100)
   const label=all('span',modelButton).find(n=>!n.children.length&&text(n)&&text(n)!=='Model')
   if(label)label.textContent=modelButton.title=imageName(id,row?.name)
  }
  if(modelId()===id){syncSettings();renderVideoConfig(true);if(videoPage)matchAudioDuration();refreshPrice()}
 }).catch(()=>{refreshPrice()})
}
function settingValues(label){
 const p=providerFor(medium),id=modelId(),opts=p==='youart'?detailFor(id)?.options:null
 if(medium==='image'&&opts){
  const vals=opts[({Format:'output_format',Background:'background',Thinking:'thinking_level'})[label]]
  if(vals?.length)return vals.map(v=>label==='Format'?v.toUpperCase():v[0].toUpperCase()+v.slice(1))
 }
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
 if((videoPage||audioPage)&&providerFor(medium)==='youart'){renderVideoConfig();return}
 for(const [label,current] of Object.entries(settings)){
  const choices=settingValues(label)
  if(choices?.length&&!choices.includes(current))setSetting(label,choices.includes('Medium')?'Medium':choices[0],false)
 }
}
function showParameters(){
 if(videoPage&&providerFor(medium)==='youart'&&videoConfigBox){const more=q('button[data-native-more]',videoConfigBox);if(more){more.click();return}videoConfigBox.querySelector('details')?.setAttribute('open','');videoConfigBox.scrollIntoView({block:'nearest'});return}
 dialog('Generation settings')
 const form=node('form','api-settings')
 for(const [label,value] of Object.entries(settings)){
  if(medium==='image'&&q('button[aria-label="'+label+'"]',composer)?.classList.contains('schema-hidden'))continue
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
  if(banner.nextElementSibling)banner.nextElementSibling.textContent=providerNames[p]
 }
 modelButton.title=nameFor(p,medium,m)
 syncSettings();loadDetail();renderVideoConfig();refreshPrice()
 const resume=audioPage&&pendingKey(p)&&tab.getItem(pendingKey(p))
 const action=busy?'Working…':resume?'Resume':'Generate'
 if(submitLabel)submitLabel.textContent=action
 else submitButton.setAttribute('aria-label',busy||resume?action:'Send message')
 submitButton.disabled=busy||(!audioPage&&activeRuns.size+batchSize()>4)
 submitButton.title=action+' · '+providerNames[p]+' sets actual usage charges'+(!audioPage&&attachments.size?' · Sends attached originals':'')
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
 if(!audioPage&&(submitLabel||!root.dataset.mobileView)){
  submitLabel=node('span','','Generate')
  submitPrice=node('small','submit-usd')
  submitButton.replaceChildren(submitLabel,submitPrice)
  submitButton.classList.add('priced-generate')
 }
 if(!editor.ariaLabel)editor.setAttribute('aria-label','Prompt')
 if(!modelButton.ariaLabel)modelButton.setAttribute('aria-label','Model')
 form.onsubmit=e=>{e.preventDefault();e.stopPropagation();generateMedia()}
 submitButton.onclick=e=>{e.stopPropagation();if(audioPage){e.preventDefault();generateMedia()}}
 editor.onkeydown=e=>{if((e.ctrlKey||e.metaKey)&&e.key==='Enter'){e.preventDefault();form.requestSubmit()}}
 if(editor.tagName==='TEXTAREA'){
  editor.maxLength=videoPage||audioPage?100000:IMAGE_PROMPT_LIMIT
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
 setupMentions()
 if(videoPage||audioPage)mountVideoExtras()

 refreshControls()
}
async function providerCall(path,key,data){
 const res=await fetch('/api/'+path,{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+key},redirect:'error',body:JSON.stringify(data),...(path==='youart'?{signal:AbortSignal.timeout(data.action==='status'?15000:40000)}:{})})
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
function pollDelay(ms){
 return new Promise(done=>{
  const wake=()=>{if(!document.hidden)finish()}
  function finish(){clearTimeout(timer);document.removeEventListener('visibilitychange',wake);window.removeEventListener('online',finish);done()}
  const timer=setTimeout(finish,ms)
  document.addEventListener('visibilitychange',wake)
  window.addEventListener('online',finish)
 })
}
async function runYouArt(key,params,storeName=pendingName(),progress=currentProgress){
 const pending=JSON.parse(tab.getItem(storeName)||'null')||{...params,idempotencyKey:crypto.randomUUID(),started:Date.now()}
 pending.started||=Date.now()
 let job
 if(!pending.id){
  if(Date.now()-pending.started>=86400000)throw new Error('The retry window has expired. Check your YouArt history before starting again.')
  tab.setItem(storeName,JSON.stringify(pending))
  try{
   job=await providerCall('youart',key,{...pending,action:'submit'})
   pending.id=job.id
   if(!pending.id)throw Error('Missing job ID. Resume to check the same request.')
   tab.setItem(storeName,JSON.stringify({id:pending.id,model:pending.model,started:pending.started,masterUrl:pending.masterUrl,prompt:pending.prompt,ratio:pending.ratio}))
   await rememberAccepted(storeName,key,pending)
  }catch(error){
   if([400,401,402,403,404,429].includes(error.status))tab.removeItem(storeName)
   throw error
  }
 }
 const deadline=Date.now()+15*60*1000
 let failures=0,missing=0
 while(progress?.isConnected){
  if(!job){
   try{
    job=await providerCall('youart',key,{action:'status',id:pending.id})
    failures=0
   }catch(error){
    if([400,401,402,403].includes(error.status))throw error
    if(++failures>=4)throw Error('Status unavailable for '+pending.id+'. Resume to check it without submitting again.')
    progress.textContent='Connection interrupted · Retrying status '+failures+'/3'
    await pollDelay(error.status===429?30000:2500*failures)
    continue
   }
  }
  const state=String(job.status||'').toLowerCase()
  if(['failed','canceled','cancelled','expired','rejected','error','timeout','timed_out'].includes(state)){
   tab.removeItem(storeName);forgetAccepted(storeName)
   throw Error(job.error||'YouArt marked the job as '+state+'.')
  }
  const complete=['succeeded','success','completed','done','finished'].includes(state)
  const links=[...new Set([job.url,...(job.urls||[])].filter(Boolean))]
  const video=links.find(url=>/\.(mp4|mov|webm|m4v)(?:[?#]|$)/i.test(url))
  const best=videoPage?video||links.find(url=>!/\.(jpg|jpeg|png|webp|gif|avif|mp3|wav|aac|ogg|flac|m4a)(?:[?#]|$)/i.test(url)):links[0]
  if(best&&(complete||videoPage&&video&&!['queued','processing','running'].includes(state))){
   const result={model:pending.model,original:best,urls:links,usd_cost:job.usd_cost,masterUrl:pending.masterUrl}
   // Archive the result before releasing the accepted job ID.
   return result
  }
  if(complete){
   if(++missing>=3)throw Error('YouArt finished '+pending.id+' but the media link is unavailable. Resume to check the link again.')
   progress.textContent='Finished · Waiting for media link…'
  }else{
   const age=Math.max(0,Math.floor((Date.now()-pending.started)/1000))
   const label=state==='queued'?'Queued':state==='processing'||state==='running'?'Generating':'Checking status'
   progress.textContent=label+' · '+Math.floor(age/60)+':'+String(age%60).padStart(2,'0')+(job.estimated_cost_usd!=null?' · Est. '+money(job.estimated_cost_usd):'')
  }
  if(Date.now()>=deadline)break
  job=null
  await pollDelay(2500)
 }
 if(progress?.isConnected)throw Error('Still waiting for YouArt job '+pending.id+'. Resume checks the same job without a new charge.')
}
async function fetchMedia(url,timeout=90000){
 const response=await fetch('/api/youart-media',{method:'POST',body:url,redirect:'error',...(globalThis.AbortSignal?.timeout?{signal:AbortSignal.timeout(timeout)}:{})})
 if(!response.ok)throw Error('Media unavailable.')
 const file=await response.blob()
 if(!file.size)throw Error('Empty media.')
 return file
}
function generationOptions(provider,model){
 const params={},unsupported=[]
 if(audioPage&&provider!=='youart')return {params,unsupported}
 const youart=provider==='youart',gpt=gptModel(model),detail=youart&&detailFor(model)
 const schema=detail?.options||{}
 if(youart&&(videoPage||audioPage)&&detail){
  return {params:{schemaVideo:true,fields:collectVideoFields(model,detail)},unsupported:[]}
 }
 if(youart){
  const fields={}
  if(schema.aspect_ratio)fields.aspect_ratio=settings.Ratio||settings['Aspect ratio']
  if(schema.resolution)fields.resolution=settings.Quality
  if(schema.duration)fields.duration=settings.Duration?.slice(0,-1)
  if(schema.output_format)fields.output_format=settings.Format?.toLowerCase()
  if(schema.quality&&['Low','Medium','High'].includes(settings.Quality))fields.quality=settings.Quality.toLowerCase()
  if(schema.thinking_level)fields.thinking_level=settings.Thinking?.toLowerCase()
  if(schema.background)fields.background=settings.Background?.toLowerCase()
  if(medium==='image'&&/SeedreamV55Generate/i.test(model)){
   fields.aspect_ratio=settings['Aspect ratio']
   fields.resolution=settings.Quality
  }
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
async function compatibleVideo(p,key,model,prompt,ratio,duration,name,currentProgress){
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
// Store original media bytes, not just expiring provider links. All history stays on this browser.
let historyDbPromise
function historyDb(){
 return historyDbPromise||=(new Promise((resolve,reject)=>{
  const req=indexedDB.open('studio-generation-library',1)
  req.onupgradeneeded=()=>{const store=req.result.createObjectStore('results',{keyPath:'id'});store.createIndex('kind','kind')}
  req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error)
 })).catch(error=>{historyDbPromise=null;throw error})
}
async function historyTx(mode,fn){
 const db=await historyDb()
 return new Promise((resolve,reject)=>{
  const tx=db.transaction('results',mode),store=tx.objectStore('results')
  let value
  tx.oncomplete=()=>resolve(value);tx.onabort=()=>reject(tx.error)
  try{fn(store,v=>{value=v})}catch(error){tx.abort();reject(error)}
 })
}
function historyPut(record){return historyTx('readwrite',store=>store.put(record))}
function historyPatch(id,fn){
 if(!id)return Promise.resolve()
 return historyTx('readwrite',store=>{const req=store.get(id);req.onsuccess=()=>{if(req.result){fn(req.result);store.put(req.result)}}})
}
function historyWarning(card,message='Local storage unavailable. Download this result to keep it.'){
 if(!card.isConnected)return
 let warning=q('.history-warning',card)
 if(!warning){warning=node('small','history-warning');warning.setAttribute('role','status');card.append(warning)}
 warning.textContent=message
}
async function removeHistoryCard(card,cleanup=()=>{}){
 try{if(card.dataset.historyId)await historyTx('readwrite',store=>store.delete(card.dataset.historyId))}
 catch{historyWarning(card,'Could not remove saved result. Try again.');return}
 cleanup();card.remove()
}
function persistPatch(card,fn){return historyPatch(card.dataset.historyId,fn).catch(()=>historyWarning(card))}
const acceptedPrefix='studio.accepted-job.v1.'
async function credentialFingerprint(key){
 const hash=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(key))
 return Array.from(new Uint8Array(hash),b=>b.toString(16).padStart(2,'0')).join('')
}
async function rememberAccepted(storeName,key,pending){
 if(audioPage||!storeName||!pending.id)return
 try{localStorage.setItem(acceptedPrefix+storeName,JSON.stringify({id:pending.id,model:pending.model,started:pending.started,masterUrl:pending.masterUrl,prompt:pending.prompt,ratio:pending.ratio,credential:await credentialFingerprint(key)}))}catch{}
}
function forgetAccepted(storeName){try{localStorage.removeItem(acceptedPrefix+storeName)}catch{}}
async function restoreAccepted(savedIds){
 if(audioPage||!keyFor('youart')||providerFor(medium)!=='youart')return
 try{
  const fingerprint=await credentialFingerprint(keyFor('youart')),base=pendingName()
  for(const k of Object.keys(localStorage).filter(k=>k.startsWith(acceptedPrefix+base+':'))){
   const name=k.slice(acceptedPrefix.length)
   if(savedIds.has(name)){forgetAccepted(name);tab.removeItem(name);continue}
   const job=JSON.parse(localStorage.getItem(k)||'null')
   if(job?.id&&job.credential===fingerprint&&!tab.getItem(name))tab.setItem(name,JSON.stringify(job))
  }
 }catch{}
}
async function archiveOutputs(card,result){
 if(!card.dataset.historyId)return
 // Save secondary outputs individually so failure of one URL cannot lose the others.
 for(const url of (result.urls||[])){
  if(url===result.original||result.extraBlobs?.[url])continue
  try{
   const blob=await fetchMedia(url,90000)
   if(!card.isConnected)return
   await persistPatch(card,r=>{(r.result.extraBlobs||={})[url]=blob})
   ;(result.extraBlobs||={})[url]=blob
   const row=all('.extra-output',card).find(row=>row.dataset.outputUrl===url)
   if(row){const i=(result.urls||[]).indexOf(url)+1,source=URL.createObjectURL(blob);row.replaceChildren(mediaDownload(source,'Download output '+i,i,blob),resultOpen(source,'Open output '+i))}
  }catch{historyWarning(card,'An additional output could not be saved locally. Download it while its link is available.')}
 }
}
async function restoreHistory(){
 if(!composer)return new Set()
 try{
  const rows=await historyTx('readonly',(store,done)=>{const req=store.index('kind').getAll(medium);req.onsuccess=()=>done(req.result)})
  const ids=new Set()
  for(const row of rows.sort((a,b)=>a.createdAt-b.createdAt)){
   ids.add(row.id)
   if(tab.getItem(row.id)){tab.removeItem(row.id);forgetAccepted(row.id)}
   if(all('[data-history-id]').some(c=>c.dataset.historyId===row.id))continue
   const card=canvasCard(row.prompt,row.ratio)
   card.dataset.historyId=row.id;card.dataset.favorite=String(!!row.favorite)
   renderSavedResult(card,row.result,row.label,row.prompt,row)
   card.classList.remove('loading')
   if(!row.result.blob&&row.result.original&&!videoPage)recoverRemoteResult(card,row)
   archiveOutputs(card,row.result)
  }
  return ids
 }catch{const warning=node('p','history-warning','Saved history could not be opened. Your files have not been deleted.');composer.after(warning);return new Set()}
}
async function recoverRemoteResult(card,row){
 try{
  const blob=await fetchMedia(row.result.original,90000)
  if(!card.isConnected)return
  row.result.blob=blob
  await persistPatch(card,r=>{r.result.blob=blob})
  renderSavedResult(card,row.result,row.label,row.prompt,row)
 }catch{historyWarning(card,'Original file is not saved locally; the provider link may have expired.')}
}
const activeRuns=new Set()
function batchSize(){
 if(audioPage)return 1
 const el=q('[data-slot=stepper-value]',composer)||q('[aria-label="More generations"],[aria-label="Increase batch size"],[aria-label=Increment]',composer)?.previousElementSibling
 return Math.min(4,Math.max(1,parseInt(text(el))||1))
}
const mediaExtensions={'video/mp4':'mp4','video/webm':'webm','video/quicktime':'mov','audio/mpeg':'mp3','audio/mp3':'mp3','audio/wav':'wav','audio/x-wav':'wav','audio/ogg':'ogg','audio/mp4':'m4a','audio/aac':'aac','audio/flac':'flac','audio/webm':'webm','image/png':'png','image/jpeg':'jpg','image/webp':'webp','image/avif':'avif'}
function downloadName(mime,fallback='bin',index=1){
 const actual=mime?.split(';')[0].toLowerCase()||''
 const kind=/^(video|audio|image)\//.test(actual)?actual.split('/')[0]:medium
 const ext=mediaExtensions[actual]||(/^[a-z0-9]{1,8}$/i.test(fallback)?fallback:'bin')
 return 'generated-'+kind+(index>1?'-'+index:'')+'.'+ext
}
function mediaDownload(url,label,index=1,blob=null,format='bin'){
 const link=node('a','download-result',label)
 if(blob||url.startsWith('data:')||url.startsWith('blob:')){
  link.href=url;link.download=downloadName(blob?.type,format,index);return link
 }
 link.href=url;link.target='_blank';link.rel='noopener noreferrer'
 link.onclick=async e=>{
  e.preventDefault()
  if(link.dataset.downloading)return
  link.dataset.downloading='true';link.setAttribute('aria-busy','true');link.textContent='Downloading…'
  try{
   const response=await fetch('/api/youart-media',{method:'POST',body:url,redirect:'error',...(globalThis.AbortSignal?.timeout?{signal:AbortSignal.timeout(120000)}:{})})
   if(!response.ok)throw Error('Provider file unavailable')
   const file=await response.blob()
   if(!file.size)throw Error('Empty file')
   const local=URL.createObjectURL(file),a=node('a')
   a.href=local;a.download=downloadName(file.type,format,index);document.body.append(a);a.click();a.remove()
   setTimeout(()=>URL.revokeObjectURL(local),60000)
  }catch{
   link.textContent='Retry download'
   const status=node('small','download-error','Download unavailable. Use Open result to save directly from the provider.')
   if(!link.parentElement?.querySelector('.download-error'))link.parentElement?.append(status)
  }finally{
   if(link.textContent==='Downloading…')link.textContent=label
   delete link.dataset.downloading;link.removeAttribute('aria-busy')
  }
 }
 return link
}
function resultOpen(url,label='Open result on YouArt'){
 const link=node('a','job-action',label);link.href=url;link.target='_blank';link.rel='noreferrer noopener';return link
}
function appendOtherOutputs(card,result){
 for(const [i,url] of (result.urls||[]).entries()){
  if(url===result.original)continue
  const row=node('div','card-tools extra-output')
  row.dataset.outputUrl=url
  const blob=result.extraBlobs?.[url],source=blob?URL.createObjectURL(blob):url
  row.append(mediaDownload(source,'Download output '+(i+1),i+1,blob),resultOpen(source,'Open output '+(i+1)));card.append(row)
 }
}
function correctionButton(card,tools,result){
 const action=node('button','lip-action','Correct lip sync')
 action.type='button'
 const requestId=crypto.randomUUID()
 let jobId
 action.onclick=()=>{
  dialog(jobId?'Resume Sync 3':'Correct lip sync with Sync 3',jobId?
   'Check the existing job without starting another generation.':
   'Sync will receive the video and original recording and redraw the mouth. This separate paid job is billed by Sync based on frames. Use only footage and voices you have permission to process.')
  const form=node('form','api-settings'),input=node('input'),label=node('label')
  input.type='password';input.required=true;input.autocomplete='off';input.placeholder='Sync API key'
  label.append(node('span','','Sync key · used once, never saved'),input)
  const go=node('button','job-action',jobId?'Check existing job':'Send to Sync · paid correction')
  go.type='submit'
  form.append(label,resultOpen('https://sync.so/pricing','Check Sync pricing'),go)
  box.append(form)
  form.onsubmit=async e=>{
   e.preventDefault();e.stopPropagation()
   if(action.disabled)return
   const key=input.value.trim()
   if(!key||key===keyFor('youart')||key===keyFor('openai')||key===keyFor('custom')){input.value='';input.placeholder='Use a separate Sync API key';return}
   input.value='';box.close()
   action.disabled=true
   const note=node('small','','Starting lip correction…')
   note.setAttribute('role','status');card.append(note)
   try{
    const deadline=Date.now()+20*60*1000
    while(card.isConnected){
     const payload=jobId?{action:'status',id:jobId}:{action:'submit',confirmPaid:true,idempotencyKey:requestId,video:result.original,audio:result.masterUrl}
     const job=await providerCall('lip-sync',key,payload)
     jobId=job.id
     if(job.status==='COMPLETED'&&job.url){
      action.replaceWith(resultOpen(job.url,'Open lip-synced MP4'))
      if(!result.urls?.includes(job.url)){
       result.urls=[...(result.urls||[]),job.url]
       await persistPatch(card,r=>{r.result.urls=result.urls})
       archiveOutputs(card,result)
      }
      note.textContent='Sync 3 finished. Open the corrected MP4 to review and save it. The original is still available.'
      return
     }
     if(['FAILED','REJECTED','CANCELLED','CANCELED','ERROR'].includes(job.status)){
      note.textContent='Sync job '+jobId+' failed. Review the inputs in Sync. Your original is unchanged.'
      action.remove();return
     }
     if(Date.now()>deadline)throw Error('Still processing.')
     note.textContent='Correcting lip motion · '+jobId
     await pollDelay(5000)
    }
   }catch(err){
    note.textContent=err.message+(jobId?' · Job '+jobId:' Check Sync before retrying.')
    action.textContent=jobId?'Resume lip sync':'Retry correction'
    action.disabled=false
   }
  }
 }
 tools.append(action)
}
function showVideoResult(card,result,label){
 const tools=node('div','card-tools'),remove=node('button','','×'),status=node('small','','Video ready · Loading preview…')
 const video=node('video'),urls=[]
 video.controls=true;video.playsInline=true
 const local=blob=>{const url=URL.createObjectURL(blob);urls.push(url);return url}
 let source=result.blob,recording=result.masterFile
 remove.type='button';remove.ariaLabel='Remove result'
 remove.onclick=()=>removeHistoryCard(card,()=>{
  video.pause()
  for(const url of urls)URL.revokeObjectURL(url)
 })
 let download=mediaDownload(result.original,result.masterUrl?'Model video':'Download video')
 tools.append(node('span','',label),download,resultOpen(result.original,'Open result'),remove)
 if(result.masterUrl)correctionButton(card,tools,result)
 card.replaceChildren(tools,status)
 appendOtherOutputs(card,result)
 async function preview(){
  const retry=node('button','job-action','Retry preview')
  retry.type='button';retry.onclick=()=>{retry.remove();preview()}
  try{
   status.textContent='Video ready · Loading preview…'
   source||=await fetchMedia(result.original,45000)
   if(!card.isConnected)return
   if(!source.type.startsWith('video/'))throw Error('Unexpected format')
   if(!result.blob){result.blob=source;await persistPatch(card,r=>{r.result.blob=source})}
   if(!video.src){
    video.src=local(source)
    video.onerror=()=>{video.remove();status.hidden=false;status.textContent='Preview unavailable. Download the video to play it.'}
    const cached=mediaDownload(video.src,result.masterUrl?'Model video':'Download video',1,source)
    download.replaceWith(cached);download=cached;card.prepend(video)
   }
   if(!result.masterUrl){status.hidden=true;return}
   status.textContent='Preparing original audio…'
   recording||=await fetchMedia(result.masterUrl,30000)
   if(!card.isConnected)return
   if(!result.masterFile){result.masterFile=recording;await persistPatch(card,r=>{r.result.masterFile=recording})}
   const {originalAudioMovie,measureOffset}=await import('/original-audio.js')
   const offset=await measureOffset(source,recording)
   const mov=result.originalVoiceMovie||await originalAudioMovie(source,recording,offset??0)
   if(!card.isConnected)return
   if(!result.originalVoiceMovie){result.originalVoiceMovie=mov;await persistPatch(card,r=>{r.result.originalVoiceMovie=mov})}
   tools.insertBefore(mediaDownload(local(mov),offset==null?'Voice swap · MOV':'Original voice · MOV',1,mov),download)
   status.textContent=offset==null?
    'Preview plays model audio. Timing could not be verified. The MOV replaces audio at 0:00 only. Use Correct lip sync to change mouth movements.':
    'Preview plays model audio. MOV uses your recording with '+Math.round(offset*1000)+' ms measured offset. This aligns sound without redrawing lips.'
  }catch(error){
   if(!card.isConnected)return
   status.textContent=source&&result.masterUrl?'Original audio export unavailable. Model video retains its own audio.':'Video ready. Use Download or Open result if preview is slow.'
   status.after(retry)
  }
 }
 preview()
}
let toastTimeout
function studioToast(message){
 let toast=q('.studio-toast')
 if(!toast){toast=node('div','studio-toast');toast.setAttribute('role','status');document.body.append(toast)}
 toast.textContent=message;toast.hidden=false
 clearTimeout(toastTimeout);toastTimeout=setTimeout(()=>{toast.hidden=true},3200)
}
function applyImageRecipe(record,prompt){
 const recipe=record.recipe
 if(recipe){
  if(Object.hasOwn(providerNames,recipe.provider)&&recipe.model)useModel(recipe.provider,recipe.model)
  for(const [label,value] of Object.entries(recipe.settings||{}))if(Object.hasOwn(settings,label)&&settingValues(label)?.includes(value))setSetting(label,value)
  for(const item of [...attachments.values()])item.preview?.querySelector('button[aria-label^="Remove "]')?.click()
  if(recipe.references?.length){
   references(null,false,recipe.references.map(x=>x.file),{insert:false,tags:recipe.references.map(x=>x.tag)})
   for(const ref of recipe.references)if(attachments.has(ref.tag))attachments.get(ref.tag).field=ref.field
  }
 }else if(record.ratio&&settingValues('Aspect ratio')?.includes(record.ratio))setSetting('Aspect ratio',record.ratio)
 if(editor.tagName==='TEXTAREA')editor.value=prompt
 else editor.textContent=prompt
 editor.dispatchEvent(new Event('input',{bubbles:true}));refreshControls()
 editor.focus()
 studioToast(recipe?'Prompt and saved setup restored':'Prompt restored · older image has no saved setup')
}
function imageActions(card,media,tools,remove,prompt,source,record){
 card.classList.add('photo-result')
 const caption=q('span',tools),download=q('a[download]',tools)
 const control=(name,fn,cls='gallery-btn')=>{
  const b=node('button',cls,name)
  b.type='button';b.onclick=e=>{e.stopPropagation();fn(b)}
  return b
 }
 const produce=async (animate,btn)=>{
  btn.disabled=true
  try{
   const blob=source||await (await fetch(media.src)).blob()
   const imgFile=new File([blob],'generation.'+(mediaExtensions[blob.type]||'png'),{type:blob.type})
   if(animate)await transferImage(crypto.randomUUID(),imgFile)
   else{
    const id=card.dataset.historyId
    const existing=[...attachments].find(([,entry])=>id&&entry.sourceId===id)
    if(box.open)box.close()
    if(existing){studioToast(existing[0]+' is already attached');editor.focus();return}
    const before=attachments.size
    references(null,false,[imgFile],{insert:false,sourceId:id})
    if(attachments.size>before){
     const tag=[...attachments].find(([,entry])=>id&&entry.sourceId===id)?.[0]||[...attachments.keys()].at(-1)
     studioToast('Reference added · '+tag);editor.focus()
    }
   }
  }catch{studioToast('Could not attach image. Download it and try again.')}
  finally{btn.disabled=false}
 }
 const saveLink=()=>{
  const save=download.cloneNode(true)
  save.textContent='Download';save.className='gallery-btn';save.title='Download original'
  return save
 }
 const copyPrompt=async()=>{try{await navigator.clipboard.writeText(prompt);studioToast('Prompt copied')}catch{studioToast('Copy unavailable')}}
 const makeLike=()=>{
  const b=control(card.dataset.favorite==='true'?'♥':'♡',()=>{
   const liked=card.dataset.favorite!=='true'
   card.dataset.favorite=String(liked);persistPatch(card,r=>{r.favorite=liked})
   for(const el of [...all('[data-image-favorite]',card),...all('[data-image-favorite]',box)]){
    el.textContent=liked?'♥':'♡';el.setAttribute('aria-pressed',String(liked))
   }
  },'gallery-btn asset-favorite')
  b.dataset.imageFavorite='true';b.ariaLabel='Favorite';b.title='Favorite';b.setAttribute('aria-pressed',String(card.dataset.favorite==='true'))
  return b
 }
 const useRef=()=>control('Use as reference',b=>produce(false,b),'gallery-btn asset-reference-action')
 const animate=()=>control('Animate',b=>produce(true,b))
 const actions=node('div','photo-actions')
 if(providerFor(medium)==='youart')actions.append(useRef(),animate())
 actions.append(saveLink())
 download.remove()
 const quick=node('div','asset-quick-actions')
 quick.append(makeLike(),control('Copy prompt',copyPrompt),control('Open',()=>openPreview()))
 card.append(actions,quick)
 remove.title='Remove result'
 function openPreview(){
  clearDialog()
  box.classList.add('preview-media','gallery-preview','asset-inspector')
  box.setAttribute('aria-label','Image details')
  const layout=node('div','asset-inspector-layout'),stage=node('div','asset-stage'),side=node('aside','asset-info')
  const close=control('×',()=>box.close(),'asset-close')
  close.ariaLabel='Close image details'
  const photo=node('img');photo.src=media.src;photo.alt='Generated image';stage.append(photo)
  const head=node('header','asset-info-head')
  head.append(node('h2','','Image details'),close)
  side.append(head,node('div','asset-model',caption.textContent))
  const details=node('dl','asset-details')
  function detail(key,value){if(value!=null&&value!=='')details.append(node('dt','',key),node('dd','',String(value)))}
  detail('Created',record.createdAt?new Date(record.createdAt).toLocaleString():null)
  detail('Dimensions',media.naturalWidth&&media.naturalHeight?media.naturalWidth+' × '+media.naturalHeight:null)
  detail('Aspect ratio',record.ratio)
  detail('File',source?.type?.split('/')[1]?.toUpperCase())
  detail('Size',source?.size?(source.size/1048576).toFixed(2)+' MB':null)
  if(record.result?.usd_cost!=null)detail('Charge',money(record.result.usd_cost))
  side.append(details)
  if(prompt){
   const section=node('section','asset-prompt'),title=node('div','asset-prompt-head')
   title.append(node('h3','','Prompt'),control('Copy',copyPrompt))
   section.append(title,node('div','asset-prompt-text',prompt));side.append(section)
  }
  if(record.recipe?.references?.length){
   const refs=node('div','asset-original-refs')
   refs.append(node('h3','','Original references'))
   for(const ref of record.recipe.references){
    const thumb=node('div','asset-original-ref'),url=URL.createObjectURL(ref.file);thumb.dataset.previewUrl=url
    const img=node('img');img.src=url;img.alt=ref.tag;img.title=ref.file.name
    thumb.append(img,node('span','',ref.tag));refs.append(thumb)
   }
   side.append(refs)
  }
  const footer=node('footer','asset-inspector-actions')
  if(providerFor(medium)==='youart')footer.append(useRef(),animate())
  if(prompt)footer.append(control(record.recipe?'Reuse setup':'Reuse prompt',()=>{box.close();applyImageRecipe(record,prompt)}))
  footer.append(saveLink(),makeLike())
  side.append(footer);layout.append(stage,side);box.append(layout);box.showModal()
 }
 media.tabIndex=0;media.setAttribute('role','button');media.ariaLabel='Preview image'
 media.onclick=openPreview
 media.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();media.click()}}
}
// One-use local handoff. Never put image bytes or signed URLs into navigation.
async function transferImage(id,file){
 const db=await new Promise((resolve,reject)=>{
  const req=indexedDB.open('studio-image-handoff',1)
  req.onupgradeneeded=()=>req.result.createObjectStore('images')
  req.onerror=()=>reject(req.error);req.onsuccess=()=>resolve(req.result)
 })
 let data
 try{
  await new Promise((resolve,reject)=>{
   const tx=db.transaction('images','readwrite'),store=tx.objectStore('images')
   tx.oncomplete=resolve;tx.onabort=()=>reject(tx.error)
   if(file){store.clear();store.put(file,id)}
   else{const read=store.get(id);read.onsuccess=()=>{data=read.result};store.delete(id)}
  })
 }finally{db.close()}
 if(file){
  tab.setItem('animate-image',id)
  location.assign('/ai/video?model=seedance-2-6')
 }else if(data)references(null,false,[data])
}
function renderSavedResult(card,result,label,prompt,record={}){
  const media=node(medium==='image'?'img':(audioPage&&result.blob?.type?.startsWith('video/')?'video':medium))
  if(videoPage||audioPage){media.controls=true;media.playsInline=true}
  else media.alt='Generated image'
  if(videoPage&&result.original){
   showVideoResult(card,result,label)
   return
  }
  if(result.original&&!result.blob){
   const tools=node('div','card-tools'),remove=node('button','','×')
   remove.type='button';remove.ariaLabel='Remove result';remove.onclick=()=>removeHistoryCard(card)
   tools.append(mediaDownload(result.original,'Download '+medium),resultOpen(result.original),remove)
   card.replaceChildren(node('p','',label),tools)
   appendOtherOutputs(card,result)
   return
  }
  const format=result.format||'png'
  media.src=result.blob?URL.createObjectURL(result.blob):'data:image/'+format+';base64,'+result.image
  const tools=node('div','card-tools')
  const remove=node('button','','×')
  remove.type='button';remove.ariaLabel='Remove result'
  remove.onclick=()=>removeHistoryCard(card,()=>{if(media.src.startsWith('blob:'))URL.revokeObjectURL(media.src)})
  card.replaceChildren(media,tools)
  tools.append(node('span','',label),remove)
  const fileKind=media.tagName.toLowerCase()==='video'?'video':medium
  tools.insertBefore(mediaDownload(media.src,'Download '+fileKind,1,result.blob,format),remove)
  appendOtherOutputs(card,result)
  if(medium==='image')imageActions(card,media,tools,remove,prompt,result.blob,record)
  media.onerror=()=>{
   media.remove()
   card.prepend(node('p','','Preview unavailable. Download the file to open it.'))
  }
}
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
async function generateMedia(index=1,confirmed=false,resumeKey=null){
 if(busy||!audioPage&&activeRuns.size>=4)return
 if(!resumeKey&&navigator.storage?.persist)navigator.storage.persist().catch(()=>{})
 closeChoices()
 const p=providerFor(medium),key=keyFor(p),model=modelFor(p,medium),prompt=(editor.value??editor.innerText).trim()
 if(!key||!model)return showApiSettings()
 const base=pendingKey(p)
 const storeName=resumeKey||(audioPage?base:base?base+':'+crypto.randomUUID():null)
 const pending=storeName&&tab.getItem(storeName)
 if(resumeKey&&(!pending||!base||resumeKey!==base&&!resumeKey.startsWith(base+':')||activeRuns.has(resumeKey)))return
 if(!prompt&&!pending&&!((videoPage||audioPage)&&p==='youart'&&detailFor(model)?.specs.prompt?.required===false)){editor.focus();return}
 const limit=videoPage?100000:audioPage&&p==='youart'?(detailFor(model)?.specs.prompt?.max_length||100000):audioPage?4000:IMAGE_PROMPT_LIMIT
 if(!pending&&prompt.length>limit)return dialog('Prompt too long','Use up to '+limit+' characters.')
 let actual;try{actual=!pending&&(videoPage||audioPage)&&p==='youart'?collectVideoFields(model,detailFor(model)):null}catch(e){return dialog('Check model settings',e.message)}
 const ratio=actual?.aspect_ratio||(!actual?settings.Ratio||settings['Aspect ratio']:undefined),duration=actual?.duration||(!actual?settings.Duration?.slice(0,-1):undefined)
 if(!pending&&(videoPage||audioPage)&&p==='youart'&&!detailFor(model))return dialog('Model settings unavailable','Refresh the API model catalog before generating. No request has been sent.')
 let params={},unsupported=[];try{if(!pending)({params,unsupported}=generationOptions(p,model))}catch(e){return dialog('Check model settings',e.message)}
 const count=pending?1:batchSize()
 if(!audioPage&&activeRuns.size+count>4)return dialog('Four jobs at a time','Wait for a result or reduce the batch size.')
 let plan=[]
 if(!pending&&(!audioPage||p==='youart')){
  try{plan=referencePlan(model,prompt);validateVideoInputs(model,actual,plan)}catch(e){return dialog('Check references',e.message)}
 }
 const master=!pending&&p==='youart'?audioMaster(model):null
 if(master){
  if(!master.duration)return dialog('Check audio',master.unreadable?'Unable to read this recording. Choose WAV or MP3.':'Still reading the audio length. Try again when the duration appears.')
  const fit=fitSeconds(detailFor(model),master.duration)
  if(!fit||drivenModel(model)&&master.duration<2)return dialog('Check recording length','Choose a recording within the model’s supported range. No file was trimmed.')
  if([actual.generate_audio,actual.sound,actual.enable_audio].includes(false))return dialog('Audio is off','Enable Audio to match speech timing.')
  if(Number(duration)!==fit){
   matchAudioDuration()
   return dialog('Check duration','The duration now matches the recording. Review the estimate before generating.')
  }
 }
 let sentPrompt=prompt
 if(!pending&&p==='youart'&&(videoPage||audioPage||plan.length)){
  if(medium==='image'&&plan.length&&detailFor(model)?.options.input_fidelity?.includes('high'))params.fields.input_fidelity='high'
  const normalized=normalizeMentions(prompt,plan)
  sentPrompt=musePrompt(model,normalized,plan,master)
  if(medium==='image'){
   const providerLimit=Number(detailFor(model)?.specs.prompt?.max_length)||100000
   if(normalized.length>providerLimit)return dialog('Model prompt limit','This model accepts up to '+providerLimit.toLocaleString('en-US')+' characters. Choose another model or shorten the prompt. Your text is unchanged.')
   // Keep all user text when optional guidance cannot fit.
   if(sentPrompt.length>providerLimit)sentPrompt=normalized
  }
  if(sentPrompt.length>Math.min(medium==='image'?100000:limit,detailFor(model)?.specs.prompt?.max_length||100000))return dialog('Prompt too long','Shorten the prompt to leave space for reference instructions.')
 }
 if(audioPage&&!confirmed&&!pending&&(p!=='youart'||unsupported.length)){
  dialog('Check generation settings',unsupported.length?'Preview only · '+unsupported.join(', '):'Your provider determines the final charge.')
  const proceed=node('button','job-action','Generate now')
  proceed.onclick=()=>generateMedia(index,true);box.append(proceed);return
 }
 const pixels=p==='custom'?parseInt(settings.Quality)*1024||1024:1024
 const size=ratio==='3:2'?pixels*1.5+'x'+pixels:ratio==='2:3'?pixels+'x'+pixels*1.5:pixels+'x'+pixels
 if(box.open)box.close()
 return Promise.all(Array.from({length:count},(_,i)=>launch(i&&base?base+':'+crypto.randomUUID():storeName,{...params})))
 async function launch(storeName,params){
 const token=storeName||crypto.randomUUID()
 const previous=pending&&p==='youart'?JSON.parse(pending):null
 const resultPrompt=previous?.prompt??prompt,resultRatio=previous?.ratio??ratio
 const card=canvasCard(resultPrompt,resultRatio)
 const recipe=medium==='image'?{provider:p,model:previous?.model||model,settings:{...settings},references:plan.map(({tag,file,selectedRole})=>({tag,file,field:selectedRole||null}))}:null
 activeRuns.add(token)
 if(audioPage)busy=true
 refreshControls()
 const currentProgress=node('span','job-progress','Generating')
 currentProgress.setAttribute('role','status')
 card.append(currentProgress)
 try{
  let result
  if(audioPage&&p!=='youart'){
   result=await studio(p,key,{action:'speech',model,prompt,voice:settings.Voice,speed:settings.Speed,instructions:q('textarea',composer)?.value.trim()})
  }else if(p==='youart'){
   if(plan.length&&!pending){
    currentProgress.textContent='Uploading original references…'
    params.inputs=await uploadInputs(key,plan)
    if(!currentProgress?.isConnected)return
    if(keyFor(p)!==key)throw Error('The API connection changed. No job was submitted.')
   }
   currentProgress.textContent=pending?'Checking previous job…':'Submitting…'
   result=await runYouArt(key,{model,prompt:sentPrompt,ratio,duration,...params,...(master?{masterUrl:params.inputs[plan.find(x=>x.entry===master).field][0]}:{})},storeName,currentProgress)
   if(result&&master)result.masterFile=master.file
  }else if(videoPage)result=await compatibleVideo(p,key,model,prompt,ratio,duration,storeName,currentProgress)
  else if(p==='openai')result=await providerCall('generate',key,{model,prompt,size,...params})
  else result=await studio(p,key,{action:'image',model,prompt,size})
  if(!result)return
  const label=nameFor(p,medium,result.model||model)+(result.usd_cost!=null?' · Charged '+money(result.usd_cost):'')
  if(result.image&&!result.blob){
   const format=result.format||'png'
   result.blob=new Blob([Uint8Array.from(atob(result.image),c=>c.charCodeAt(0))],{type:'image/'+format})
   delete result.image
  }
  const id=(!audioPage&&storeName)||crypto.randomUUID()
  card.dataset.historyId=id
  const record={id,kind:medium,createdAt:Date.now(),prompt:resultPrompt,ratio:resultRatio,label,result,favorite:false,...(recipe&&!pending?{recipe}:{})}
  let saved=false
  try{await historyPut(record);saved=true}catch{}
  if(saved&&storeName){tab.removeItem(storeName);forgetAccepted(storeName)}
  renderSavedResult(card,result,label,resultPrompt,record)
  if(!saved)historyWarning(card)
  if(!result.blob&&result.original&&!videoPage)recoverRemoteResult(card,record)
  archiveOutputs(card,result)
  
 }catch(error){
  card.replaceChildren(node('p','',error.message))
  if(storeName&&tab.getItem(storeName)){
   const saved=tab.getItem(storeName)
   const resume=node('button','job-action','Resume'),remove=node('button','job-action','Forget pending job')
   resume.type=remove.type='button'
   resume.onclick=()=>{if(busy||activeRuns.size>=4||providerFor(medium)!==p||tab.getItem(storeName)!==saved)return;card.remove();generateMedia(1,true,storeName)}
   remove.onclick=()=>{if(busy)return;if(tab.getItem(storeName)===saved)tab.removeItem(storeName);forgetAccepted(storeName);refreshControls();card.remove()}
   card.append(resume)
   card.append(node('small','','Forgetting a job does not cancel it at the provider. '),remove)
  }
 }finally{card.classList.remove('loading');activeRuns.delete(token);if(audioPage)busy=false;refreshControls()}
 }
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
  if(!busy&&(!composer||activeRuns.size+batchSize()<=4))for(const b of all('main button[disabled]'))if(/^Generate/.test(text(b)))b.disabled=false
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
const museOptions={original:true}
const museModel=id=>/^(MuseVideo2(?:Generate|VideoEdit|VideoExtend)|muse-video-2(?:-edit|-extend)?)$/i.test(id)
const omniModel=id=>/^Seedance.*OmniReferenceGenerate$|^seedance-.*omni/i.test(id)
const drivenModel=id=>/^(LtxV25VideoGenerate|ltx-2-5)$/i.test(id)
const omniFor=id=>/^Seedance(?:Pro|Flash)2[56]VideoGenerate$/.test(id)?id.replace('VideoGenerate','OmniReferenceGenerate'):null
function speechReference(id){
 if(museModel(id)||omniModel(id))return true
 const detail=detailFor(id)
 return !!detail?.fields.includes('audio')&&!!detail.specs.duration
}
function audioMaster(id){
 if(!videoPage||!(drivenModel(id)||museOptions.original&&speechReference(id)))return null
 const clips=[...attachments.values()].filter(x=>x.type==='audio')
 return clips.length===1?clips[0]:null
}
function fitSeconds(detail,seconds){
 const choices=(detail?.options.duration||[]).map(Number).filter(n=>n>0).sort((a,b)=>a-b)
 if(choices.length)return choices.find(n=>n>=seconds-0.001)
 const spec=detail?.specs.duration
 if(spec&&Number.isFinite(spec.max)&&seconds<=spec.max)return Math.max(spec.min||1,Math.ceil(seconds-0.001))
}
function matchAudioDuration(){
 const id=modelId(),clip=audioMaster(id),detail=detailFor(id)
 if(!clip?.duration||providerFor(medium)!=='youart'||!detail)return
 const seconds=fitSeconds(detail,clip.duration)
 if(!seconds)return
 changeNativeField(id,'duration',detail,String(seconds))
 renderVideoConfig(true)
}
function museControls(id,parent){
 if(!videoPage||!attachments.size)return
 const refs=[...attachments.values()],clips=refs.filter(x=>x.type==='audio')
 if(!clips.length||!speechReference(id))return
 const panel=node('div','muse-options')
 if(clips.length===1){
  const clip=clips[0],duration=clip.duration
  if(!drivenModel(id)){
   const wrap=node('label'),input=node('input')
   input.type='checkbox';input.checked=museOptions.original
   input.onchange=()=>{museOptions.original=input.checked;matchAudioDuration();renderReferenceControls();refreshPrice()}
   wrap.append(input,node('span','','Match speech timing'));panel.append(wrap)
  }
  let hint='Sound reference only'
  if(audioMaster(id)){
   hint=clip.unreadable?'Cannot read this recording. Try WAV or MP3.':!duration?'Reading audio length…':
    !fitSeconds(detailFor(id),duration)?'Recording exceeds the available durations.':
    duration.toFixed(2)+' s · '+(drivenModel(id)?'Audio drives lip motion.':'Voice reference. Exact mouth movement may vary.')
   if(!drivenModel(id)&&duration>=2&&duration<=20&&!refs.some(x=>x.type==='video')&&refs.length<=2&&publishedModels.has('LtxV25VideoGenerate')){
    const switcher=node('button','studio-template','Use audio-driven LTX 2.5')
    switcher.type='button';switcher.onclick=e=>{
     e.stopPropagation()
     const target='LtxV25VideoGenerate',ratio=collectVideoFields(id,detailFor(id),true).aspect_ratio
     videoValues.set(target,{quality:duration>10?'fast':'pro',resolution:'1080p',aspect_ratio:['16:9','9:16'].includes(ratio)?ratio:'auto',generate_audio:true})
     useModel('youart',target)
    }
    panel.append(switcher)
   }
  }
  panel.append(node('span','',hint))
 }else panel.append(node('span','','Multiple sound references. Use one recording to match speech timing.'))
 parent.append(panel);parent.hidden=false
}
function musePrompt(id,prompt,plan,master){
 if(audioPage||!plan.length)return prompt
 const notes=[],images=plan.filter(x=>x.type==='image')
 if(images.length){
  const tags=images.map((_,i)=>'@Image'+(i+1))
  notes.push('Use '+tags.join(', ')+' for their specified roles. Preserve each subject’s identity, features, clothing, product shape, colors, logo and lettering unless explicitly changed. Keep distinct subjects separate.')
 }
 if(videoPage&&plan.some(x=>x.type==='video')&&(museModel(id)||omniModel(id))){
  notes.push('Follow the referenced footage for action, framing, camera movement and timing except for the requested changes.')
 }
 if(master&&!drivenModel(id))notes.push('Use @Audio1 as the master timeline from 00:00. Use the recording itself as the only dialogue. Preserve its language, voice, words, pace, silence and breaths. Match the visible speaker’s mouth to every phoneme, close the lips during pauses, and keep the mouth visible. No dubbing, extra speech, time stretching or added lead-in. Hold silently after the recording ends.')
 return notes.length?prompt+'\n\n'+notes.join('\n'):prompt
}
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
function references(b,replace=false,localFiles=null,opts={}){
 if(!composer||audioPage&&providerFor(medium)!=='youart')return dialog('Text to speech','Choose a voice under Advanced settings. Voice cloning is unavailable.')
 const input=node('input')
 input.type='file';input.multiple=true
 const detail=detailFor(modelId()),mime={image:'image/png,image/jpeg,image/webp',video:'video/mp4,video/quicktime',audio:'audio/mpeg,audio/wav,audio/x-wav,audio/mp4,audio/aac,audio/flac,audio/ogg,.wav,.mp3,.m4a,.aac,.flac,.ogg'}
 const omni=videoPage&&providerFor(medium)==='youart'&&omniFor(modelId())
 const supported=medium==='image'?['image']:['image','video','audio'].filter(t=>referenceFields(detail,t).length||omni)
 input.accept=supported.length?supported.map(t=>mime[t]).join(','):'image/png,image/jpeg,image/webp,video/mp4,video/quicktime,audio/mpeg,audio/wav,audio/x-wav,audio/mp4,audio/aac,audio/flac,audio/ogg'
 input.onchange=()=>{
  if(omni&&modelId()&&omni===omniFor(modelId())&&[...(localFiles||input.files)].some(f=>/^(audio|video)\//.test(f.type)||/\.(mp3|wav|m4a|ogg|flac|aac|mov|mp4)$/i.test(f.name))){
   const old=collectVideoFields(modelId(),detailFor(modelId()),true)
   const next=detailFor(omni)
   if(!next)return dialog('References unavailable','Refresh the model list before adding audio.')
   if([...attachments.values()].some(x=>frameFields.has(x.field)))return dialog('Frame roles selected','Set frame roles to Auto before switching to Omni references.')
   videoValues.set(omni,Object.fromEntries(Object.entries(old).filter(([k,v])=>next.specs[k]&&(!next.options[k]?.length||next.options[k].includes(String(v))))))
   useModel('youart',omni)
  }
  const selected=detailFor(modelId())
  let fileIndex=0
  for(const file of localFiles||input.files){
   const wantedTag=opts.tags?.[fileIndex++]
   if(file.size>50*1024*1024||attachments.size>=(videoPage?70:audioPage?6:14))return dialog('Reference limit','Choose files within the model’s reference limits, each up to 50 MB.')
   const mimeType=file.type||({'png':'image/png','jpg':'image/jpeg','jpeg':'image/jpeg','webp':'image/webp','mp4':'video/mp4','mov':'video/quicktime','mp3':'audio/mpeg','wav':'audio/wav','m4a':'audio/mp4','aac':'audio/aac','flac':'audio/flac','ogg':'audio/ogg'})[file.name.split('.').pop().toLowerCase()]||'';const type=mimeType.split('/')[0]
   if(!['image','video','audio'].includes(type)){dialog('Unsupported file','Could not attach '+file.name+'. Choose an image, video or audio file.');continue}
   if(medium==='image'&&type!=='image'||(videoPage||audioPage)&&selected&&!referenceFields(selected,type).length){dialog('Reference type unsupported','Choose a model that supports '+type+' references.');continue}
   let n=1,tag
   do{tag='@'+type[0].toUpperCase()+type.slice(1)+n++}while(attachments.has(tag))
   if(wantedTag&&new RegExp('^@'+type[0].toUpperCase()+type.slice(1)+'[0-9]+$').test(wantedTag)&&!attachments.has(wantedTag))tag=wantedTag
   const entry={file,type,mimeType,field:null,url:null,duration:null,previewUrl:null,sourceId:opts.sourceId||null};attachments.set(tag,entry)
   const preview=node('div','preview-file')
   if(type==='image'){
    const img=node('img');entry.previewUrl=URL.createObjectURL(file);img.src=entry.previewUrl;img.alt=file.name;img.title='View original image';img.onclick=e=>{e.stopPropagation();const original=node('img','reference-original');original.src=entry.previewUrl;original.alt=file.name;dialog(file.name,null,null,null,original)};preview.append(img)
   }
   if(type==='audio'){
    const player=node('audio');player.controls=true;player.preload='metadata';player.ariaLabel='Preview '+tag
    entry.previewUrl=URL.createObjectURL(file)
    const done=()=>{
     if(attachments.get(tag)!==entry)return
     entry.duration=Number.isFinite(player.duration)&&player.duration>0?player.duration:null
     entry.unreadable=!entry.duration
     matchAudioDuration();renderReferenceControls();refreshPrice()
    }
    player.onloadedmetadata=done;player.onerror=done;player.src=entry.previewUrl;preview.append(player)
   }
   if(type==='video'){const v=node('video');entry.previewUrl=URL.createObjectURL(file);v.preload='metadata';v.src=entry.previewUrl;v.onloadedmetadata=()=>{entry.duration=Number.isFinite(v.duration)?v.duration:null;refreshPrice()};preview.append(v)}
   const name=node('button','',tag),remove=node('button','','×')
   name.type=remove.type='button';name.title=file.name;remove.ariaLabel='Remove '+tag
   name.onclick=e=>{e.stopPropagation();insertMention(tag)}
   remove.onclick=e=>{e.stopPropagation();preview.querySelector('audio')?.pause();preview.remove();if(entry.previewUrl)URL.revokeObjectURL(entry.previewUrl);attachments.delete(tag)
    if(!audioPage){
     const previous=editor.value??editor.innerText
     const cleaned=previous.replace(new RegExp(tag.replace(/(\d+)$/, '\\s*$1')+'\\b','gi'),'')
     if(previous!==cleaned){
      if(editor.tagName==='TEXTAREA')editor.value=cleaned;else editor.innerText=cleaned
      editor.dispatchEvent(new Event('input',{bubbles:true}))
     }
    }
    tray.hidden=!attachments.size;matchAudioDuration();renderReferenceControls();refreshPrice()}
   const meta=node('div','ref-meta');meta.append(node('span','ref-filename',file.name),node('small','ref-state','Local original'));entry.preview=preview;entry.meta=meta;preview.append(meta,name,remove);tray.hidden=false;tray.insertBefore(preview,q('.ref-strip-tools',tray))
   if(opts.insert!==false&&(replace||!new RegExp(tag+'\\b','i').test(canonicalTags(editor.value??editor.innerText))))insertMention(tag,replace)
   replace=false;renderReferenceControls();refreshPrice()
  }
 }
 if(localFiles)input.onchange()
 else input.click()
}
function setupMentions(){
 tray=node('div','ref-tray')
 if(medium==='image'){
  tray.classList.add('image-reference-strip')
  const controls=node('div','ref-strip-tools'),add=node('button','ref-strip-add','+'),clear=node('button','ref-strip-clear','Clear')
  add.type=clear.type='button';add.ariaLabel='Add reference image';clear.ariaLabel='Clear all reference images'
  add.title='Add reference image';clear.title='Clear all reference images'
  add.onclick=e=>{e.stopPropagation();references(add)}
  clear.onclick=e=>{e.stopPropagation();for(const item of [...attachments.values()])item.preview?.querySelector('button[aria-label^="Remove "]')?.click();studioToast('References cleared')}
  controls.append(add,clear);tray.append(controls)
 }
 const area=videoPage&&q('[data-slot=composer-media-field]',composer)||q('[data-slot=composer-body]',composer)||composer
 tray.hidden=true
 if(videoPage&&area.matches('[data-slot=composer-media-field]'))area.after(tray);else area.prepend(tray)
 for(const b of all('button[aria-label]',composer)){
  if(['Add reference','References','Add references'].includes(b.ariaLabel))b.onclick=e=>{e.stopPropagation();references(b)}
  if(b.ariaLabel==='Elements')b.onclick=e=>{e.stopPropagation();mentionMenu(b)}
 }
 editor.addEventListener('input',e=>{
  if(e.data==='@')mentionMenu(editor,true)
  else if(choice?.classList.contains('local-choices'))closeChoices()
 })
}
function referenceFields(detail,type){
 const aliases=type==='image'?['image','images','reference_image','reference_images','first_frame','start_frame','end_frame','keyframe','keyframes']:type==='video'?['video','videos','reference_video','reference_videos','source_video']:['audio','audios','reference_audio','reference_audios']
 return (detail?.fields||[]).filter(field=>detail.inputSpecs?.some(spec=>spec.name===field&&String(spec.type).toLowerCase()===type)||aliases.includes(field))
}
const frameFields=new Set(['first_frame','start_frame','end_frame'])
function fieldLimit(id,field,type,detail){
 const spec=detail?.inputSpecs?.find(x=>x.name===field)
 return spec?.maxItems||spec?.max_items||spec?.max_count||(id==='SeedreamV55Generate'?10:null)||(id==='SeedAudio10Generate'?(type==='image'?1:3):id==='SeedAudio15StudioGenerate'?(type==='audio'?6:1):/SeedanceFlash(?:25|26)Omni/i.test(id)?(type==='image'?10:5):/SeedancePro(?:25|26)Omni/i.test(id)?(type==='image'?30:10):/HappyWanOmni/i.test(id)?(type==='image'?50:10):frameFields.has(field)?1:field==='keyframe'?10:/muse/i.test(id)?(type==='image'?20:5):/klingv40reference/i.test(id)?(type==='image'?10:type==='video'?5:3):null)
}
function canonicalTags(prompt){
 return prompt.replace(/@(image|video|audio)\s*(\d+)\b/gi,(_,t,n)=>'@'+t[0].toUpperCase()+t.slice(1).toLowerCase()+n)
}
function referencePlan(id,prompt){
 prompt=canonicalTags(prompt)
 const mentioned=[...new Set(prompt.match(/@(?:Image|Video|Audio)\d+\b/g)||[])]
 for(const tag of mentioned)if(!attachments.has(tag))throw Error('Attach the file for '+tag+' or remove its mention.')
 const detail=detailFor(id)
 if(!attachments.size)return []
 if(providerFor(medium)!=='youart')throw Error('References require a compatible YouArt model.')
 if((videoPage||audioPage)&&!detail)throw Error('Model reference schema not loaded. Refresh the model catalog.')
 const plan=[],used={}
 // Replacing @Image1 after @Image2 must keep the first slot on the wire.
 const ordered=[...attachments].sort(([a],[b])=>a.localeCompare(b,'en',{numeric:true}))
 for(const [tag,item] of ordered){
  const available=referenceFields(detail,item.type)
  const direct=available.find(f=>!frameFields.has(f)&&!/^keyframe/.test(f))
  let field=item.field&&available.includes(item.field)?item.field:null
  if(!field)field=direct||available.find(f=>frameFields.has(f)&&!used[f])||available.find(f=>/^keyframe/.test(f))
  if(!field&&!detail?.fields?.length&&!videoPage&&(audioPage||nanoModel(id)||gptModel(id)||id==='SeedreamV55Generate'))field=item.type
  if(!field)throw Error('This model does not accept '+tag+' with these inputs. Choose a reference-capable model or remove the extra file.')
  used[field]=(used[field]||0)+1
  const limit=fieldLimit(id,field,item.type,detail)
  if(limit&&used[field]>limit)throw Error('This model accepts up to '+limit+' '+field+' inputs.')
  plan.push({tag,field,file:item.file,type:item.type,entry:item,selectedRole:item.field})
 }
 return plan
}
function validateVideoInputs(id,fields,plan){
 if(!fields||!(videoPage||audioPage))return
 if(/^LtxV25VideoGenerate$|^ltx-2-5$/i.test(id)){
  const clips=plan.filter(x=>x.type==='audio')
  if(clips.length>1||clips.length&&plan.some(x=>x.field==='end_frame'))throw Error('Use a single recording without an end frame for LTX audio-driven video.')
  if(fields.quality==='pro'&&(Number(fields.duration)>10||parseInt(fields.resolution)>1080))throw Error('Use Fast for LTX clips over 10 seconds or above 1080p.')
 }
 const detail=detailFor(id),present=new Set(plan.map(x=>x.field))
 for(const spec of detail?.inputSpecs||[])if(spec.required&&!present.has(spec.name))throw Error('Add the required '+spec.name.replaceAll('_',' ')+'.')
 if(id==='SeedAudio10Generate'&&present.has('image')&&present.has('audio'))throw Error('Seed Audio 1.0 accepts either one image or up to three audio references, not both.')
 if(id==='SeedAudio15StudioGenerate'&&['dubbing','translation'].includes(fields.mode)&&!present.has('video'))throw Error('Dubbing and translation require a source video.')
 if(id==='SeedAudio15StudioGenerate'&&fields.mode==='separation'&&!present.has('audio'))throw Error('Separation requires a source audio file.')
 if(id==='SeedAudio15StudioGenerate'&&fields.mode==='generate'&&present.has('video'))throw Error('Use dubbing or translation for a video reference.')
 if(/^(MuseVideo2Generate|muse-video-2)$/i.test(id)&&present.has('first_frame')&&(present.has('image')||present.has('audio')))throw Error('Muse Video 2 supports either a first frame or image/audio references, not both.')
 if(/Seedance/i.test(id)&&!(/omni/i.test(id))&&fields.aspect_ratio==='auto'&&!present.has('first_frame'))throw Error('Auto aspect ratio requires a first frame for this Seedance model.')
 if(present.has('end_frame')&&!present.has('first_frame')&&!present.has('start_frame'))throw Error('Add the first/start frame before the end frame.')
}
// The captured tabs used to change only a label. Resolve each mode to a real schema.
function videoModes(id){
 const field=q('[data-slot=composer-media-field]',composer)
 if(!field)return
 const tabs=q('.reference-modes,[role=tablist]',composer)
 const muse=museModel(id),seed=/^Seedance(?:Pro|Flash)2[56](?:VideoGenerate|OmniReferenceGenerate|VideoExtend)$/.test(id)
 const extend=/Extend$/i.test(id),edit=/VideoEdit$/i.test(id)
 const items=muse?[['References','MuseVideo2Generate'],['Edit video','MuseVideo2VideoEdit'],['Extend video','MuseVideo2VideoExtend']]:
  seed?[['References',omniFor(id)||(extend?'SeedancePro26OmniReferenceGenerate':id)],['Frames',extend?'SeedancePro26VideoGenerate':id.replace('OmniReferenceGenerate','VideoGenerate')],['Extend video',/Pro26/.test(id)?'SeedancePro26VideoExtend':null]]:[]
 const modes=items.filter(([,target])=>target&&publishedModels.has(target))
 if(!tabs||!modes.length){
  if(tabs)tabs.hidden=true
  field.dataset.extend='false'
  for(const el of all('span',field))if(!el.children.length&&/^(Video to extend|Video to edit|Key frames)$/.test(text(el)))el.textContent='References'
  return
 }
 tabs.hidden=false
 tabs.classList.add('reference-modes')
 tabs.setAttribute('role','group')
 tabs.setAttribute('aria-label','Video input mode')
 tabs.replaceChildren()
 for(const [label,target] of modes){
  const b=node('button','',label)
  b.type='button';b.setAttribute('aria-pressed',String(id===target))
  b.onclick=e=>{
   e.stopPropagation()
   if(target===id||busy)return
   const next=detailFor(target),old=collectVideoFields(id,detailFor(id),true)
   const values=videoValues.get(target)||{}
   for(const k of ['duration','resolution','aspect_ratio'])if(next.options[k]?.includes(String(old[k])))values[k]=old[k]
   videoValues.set(target,values)
   for(const entry of attachments.values())if(!next.fields.includes(entry.field))entry.field=null
   useModel('youart',target)
  }
  tabs.append(b)
 }
 field.dataset.extend=String(extend)
 for(const el of all('span',field))if(!el.children.length&&/^(References|Video to extend|Video to edit|Source video|Key frames)$/.test(text(el)))el.textContent=extend?'Video to extend':edit?'Video to edit':omniFor(id)?'Key frames':'References'
}
function renderReferenceControls(){
 if(!(videoPage||audioPage)||!videoReferenceInfo)return
 const active=providerFor(medium)==='youart',detail=active?detailFor(modelId()):null
 const inputNames=detail?.fields?.map(f=>({first_frame:'First frame',start_frame:'Start frame',end_frame:'End frame',image:'Image',images:'Images',video:'Video',videos:'Videos',audio:'Audio',audios:'Audio'})[f]||f.replaceAll('_',' '))||[]
 const refLabel=videoPage&&all('[data-slot=composer-media-field] span',composer).find(e=>e.dataset.referenceTypes==='true'||(!e.children.length&&['Image · Video · Audio','Local preview only'].includes(text(e))))
 if(refLabel){refLabel.dataset.referenceTypes='true';refLabel.textContent=active?(inputNames.join(' · ')||'No references for this model'):'Provider-specific references'}
 videoReferenceInfo.textContent=refLabel?'':inputNames.length?inputNames.join(' · '):active?'No references for this model':''
 videoReferenceInfo.hidden=!videoReferenceInfo.textContent
 if(active)museControls(modelId(),videoReferenceInfo)
 if(videoPage){
  videoModes(active?modelId():'')
  const reset=q('.reset-references',composer)
  if(reset){reset.hidden=!attachments.size;reset.disabled=busy}
 }
 const related={HappyWanVideoGenerate:'HappyWanOmniReferenceGenerate',KlingV40VideoGenerate:'KlingV40ReferenceGenerate'}[modelId()]
 if(active&&related&&publishedModels.has(related)){const button=node('button','studio-template ref-switch','Use '+nameFor('youart','video',related)+' for multiple references');button.type='button';button.onclick=e=>{e.stopPropagation();useModel('youart',related)};videoReferenceInfo.append(button);videoReferenceInfo.hidden=false}
 for(const [tag,item] of attachments){
  if(!item.meta)continue
  item.meta.querySelector('select')?.remove()
  const fields=referenceFields(detail,item.type)
  if(fields.length){
   const select=node('select','ref-role');select.ariaLabel=tag+' input role'
   select.add(choose('','Auto role'))
   for(const field of fields)select.add(choose(field,field.replaceAll('_',' ')))
   if(item.field&&fields.includes(item.field))select.value=item.field
   select.onchange=()=>{item.field=select.value||null;refreshPrice()}
   item.meta.append(select)
  }
 }
 if(videoUploadButton){videoUploadButton.hidden=!active||!detail?.fields?.length;videoUploadButton.disabled=!active||!keyFor('youart')||!attachments.size||busy;videoUploadButton.textContent=attachments.size&&[...attachments.values()].every(x=>x.url&&uploadedFiles.get(x.file)?.key===keyFor('youart'))?'References ready':'Upload references'}
}
function normalizeMentions(prompt,plan){
 const map=new Map(),counts={}
 for(const item of plan){counts[item.type]=(counts[item.type]||0)+1;map.set(item.tag,'@'+item.type[0].toUpperCase()+item.type.slice(1)+counts[item.type])}
 return canonicalTags(prompt).replace(/@(?:Image|Video|Audio)\d+\b/g,x=>map.get(x)||x)
}
async function uploadInputs(key,plan){
 const inputs={},urls=new Array(plan.length)
 let next=0,failure
 async function upload({entry,file}){
  const cached=uploadedFiles.get(file)
  if(cached?.key===key)return cached.promise
  const state=entry?.meta?.querySelector('.ref-state')
  if(state)state.textContent='Uploading original…'
  const promise=(async()=>{
   const response=await fetch('/api/upload',{method:'POST',headers:{Authorization:'Bearer '+key,'Content-Type':entry?.mimeType||file.type},body:file,redirect:'error',signal:globalThis.AbortSignal?.timeout?.(120000)})
   const data=await response.json()
   if(!response.ok||!data.url)throw Error(data.error||'Reference upload failed.')
   return data.url
  })()
  uploadedFiles.set(file,{key,promise})
  try{
   const url=await promise
   if(entry)entry.url=url
   if(state)state.textContent='Uploaded · original'
   return url
  }catch(e){
   if(uploadedFiles.get(file)?.promise===promise)uploadedFiles.delete(file)
   if(state)state.textContent='Upload failed · retry'
   throw e
  }
 }
 async function worker(){
  while(!failure&&next<plan.length){
   const i=next++
   try{urls[i]=await upload(plan[i])}
   catch(e){failure=new Error((plan[i].tag||'Reference')+' · '+e.message)}
  }
 }
 await Promise.all(Array.from({length:Math.min(3,plan.length)},worker))
 renderReferenceControls()
 if(failure)throw failure
 plan.forEach(({field},i)=>(inputs[field]??=[]).push(urls[i]))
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
 if(composer&&!audioPage)refreshControls()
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
function money(value){return new Intl.NumberFormat('en-US',{style:'currency',currency:'USD',minimumFractionDigits:2,maximumFractionDigits:5}).format(Number(value))}
function collectVideoFields(id,detail,allowIncomplete=false){
 if(!detail)return {}
 const values=videoValues.get(id)||{},fields={}
 for(const [name,spec] of Object.entries(detail.specs)){
  if(name==='prompt')continue
  let value=Object.hasOwn(values,name)?values[name]:spec.default
  if(name==='enable_safety_checker')value=true
  if(value===undefined||value===null||value==='') {const when=spec.required_when;const required=spec.required&&(!when||Object.entries(when).every(([k,v])=>(values[k]??detail.specs[k]?.default)===v));if(required&&!allowIncomplete)throw Error((spec.label||name)+' is required.');continue}
  const opts=detail.options[name]||[]
  if(opts.length&&!opts.includes(String(value)))value=opts.includes(String(spec.default))?spec.default:opts[0]
  const rawOptions=spec.options||spec.enum||spec.allowed_values;const typed=Array.isArray(rawOptions)?rawOptions.find(x=>typeof x!=='object'&&String(x)===String(value)):undefined;if(typed!==undefined)value=typed
  if(['integer','int','number','float'].includes(spec.type)){
   value=Number(value);if(!Number.isFinite(value)||spec.min!=null&&value<spec.min||spec.max!=null&&value>spec.max)throw Error((spec.label||name)+' is outside the supported range.')
  }
  if(!allowIncomplete&&typeof value==='string'&&(spec.min_length!=null&&value.length<spec.min_length||spec.max_length!=null&&value.length>spec.max_length))throw Error((spec.label||name)+' must satisfy the model’s text length requirement.')
  fields[name]=value
 }
 return fields
}
function matchingPrice(rows,fields,refs){
 const hasVideo=refs.some(x=>x.type==='video'),norm=x=>String(x||'').toLowerCase().trim()
 const rateRows=rows.filter(x=>Number.isFinite(Number(x.usd??x.api_usd))&&(x.usd??x.api_usd)!=null)
 const variable=rateRows.some(x=>/video input|billed s/i.test((x.option||'')+' '+x.unit))
 let candidates=variable?rateRows.filter(x=>/video input|billed s/i.test((x.option||'')+' '+x.unit)===hasVideo):rateRows
 if(candidates.some(x=>/audio input/i.test(x.option)))candidates=candidates.filter(x=>/audio input/i.test(x.option)===refs.some(r=>r.type==='audio'))
 const audio=fields.sound??fields.generate_audio??fields.enable_audio
 const res=norm(fields.draft===true?'480p':fields.resolution),quality=norm(fields.quality)
 const matches=candidates.filter(x=>{
  const opt=norm(x.option).replace(/\s*\+\s*video input/g,'')
  const parts=opt.split(/\s*·\s*/).filter(Boolean)
  return parts.every(t=>t==='audio input'||t==='standard'&&(!quality||quality==='standard')||t===res||t===quality||t==='audio on'&&audio===true||t==='audio off'&&audio===false)
 })
 const rowsToUse=matches.length?matches:candidates.length===1&&!candidates[0].option?candidates:[]
 if(rowsToUse.length===0)return null
 // When more than one row matches only use an unambiguous price.
 const first=rowsToUse[0];if(rowsToUse.some(x=>Number(x.usd??x.api_usd)!==Number(first.usd??first.api_usd)||x.unit!==first.unit))return null
 return first
}
function estimateVideoCost(rows,fields,refs){
 const row=matchingPrice(rows,fields,refs)
 if(!row)return null
 const rate=Number(row.usd??row.api_usd),unit=row.unit||''
 if(/\/\s*(gen|run)/i.test(unit))return {total:rate,rate,unit:'generation'}
 const seconds=/audio input/i.test(row.option)?refs.find(x=>x.type==='audio')?.duration:Number(fields.duration)
 if(!Number.isFinite(seconds)||seconds<=0)return {rate,unit:/billed s/i.test(unit)?'billed second':'second',variable:true}
 if(/billed s/i.test(unit)){
  const video=refs.filter(x=>x.type==='video')
  if(!video.length||video.some(x=>!Number.isFinite(x.duration)||x.duration<=0))return {rate,unit:'billed second',variable:true}
  return {total:rate*(seconds+video.reduce((a,x)=>a+x.duration,0)),rate,unit:'billed second',minimums:true}
 }
 if(/\/\s*s(?:ec)?$/i.test(unit))return {total:rate*seconds,rate,unit:'second'}
 return null
}
function priceText(){
 if(providerFor(medium)!=='youart')return 'Provider pricing'
 const id=modelId(),detail=detailFor(id)
 let fields;try{fields=collectVideoFields(id,detail,true)}catch{return 'Check settings'}
 const rowPricing=rowsFor('youart',medium).find(r=>r.id===id)?.pricing
 let rows=Array.isArray(detail?.pricing)&&detail.pricing.length?detail.pricing:Array.isArray(rowPricing)&&rowPricing.length?rowPricing:publishedRates.filter(x=>x.model_id===id)
 if(!rows.length||!rows.some(x=>(x.usd??x.api_usd)!=null))rows=publishedRates.filter(x=>x.model_id===id)
 const refs=[...attachments.values()],quote=estimateVideoCost(rows,fields,refs)
 if(!quote)return 'Provider quote pending'
 if(quote.variable)return money(quote.rate)+' / '+quote.unit+' · final varies'
 return money(quote.total)+' estimated'+(quote.minimums?' · minimums may apply':'')
}

function valueForField(id,name,detail){
 const vals=videoValues.get(id)||{};videoValues.set(id,vals)
 const spec=detail.specs[name],opts=detail.options[name]||[]
 let v=Object.hasOwn(vals,name)?vals[name]:spec?.default
 if(opts.length&&!opts.includes(String(v)))v=opts.includes(String(spec?.default))?spec.default:opts[0]
 return v
}
function displayField(name,v){
 if(v==null||v==='')return 'Set'
 if(name==='duration')return String(v)==='-1'?'Auto':v+'s'
 if(typeof v==='boolean'||['true','false'].includes(String(v)))return String(v)==='true'?'On':'Off'
 if(String(v).toLowerCase()==='auto')return 'Auto'
 return String(v)
}
function typedField(name,detail,v){
 const spec=detail.specs[name]
 if(['bool','boolean'].includes(spec.type))return String(v)==='true'
 if(['int','integer','number','float'].includes(spec.type))return v===''?undefined:Number(v)
 return v
}
function changeNativeField(id,name,detail,v){
 const vals=videoValues.get(id)||{};videoValues.set(id,vals)
 vals[name]=typedField(name,detail,v)
 refreshPrice()
}
function modelFieldMenu(button,id,name,detail){
 const spec=detail.specs[name],opts=detail.options[name]||[],current=valueForField(id,name,detail)
 const options=opts.length?opts:['bool','boolean'].includes(spec.type)?['true','false']:[]
 if(!options.length){
  dialog(spec.label||name.replaceAll('_',' '));const form=node('form','api-settings'),field=node('label'),input=node(['integer','int','number','float'].includes(spec.type)?'input':'textarea')
  input.value=current??''
  if(input.tagName==='INPUT'){input.type='number';if(spec.min!=null)input.min=spec.min;if(spec.max!=null)input.max=spec.max;input.step=spec.step??(['integer','int'].includes(spec.type)?1:'any')}
  else {input.rows=3;input.maxLength=spec.max_length||20000}
  field.append(node('span','',spec.label||name.replaceAll('_',' ')),input);form.append(field)
  const save=node('button','','Apply');save.type='submit';form.append(save);box.append(form)
  form.onsubmit=e=>{e.preventDefault();e.stopPropagation();if(!input.reportValidity())return;changeNativeField(id,name,detail,input.value);box.close();renderVideoConfig(true);refreshPrice()}
  return
 }
 closeChoices()
 const menu=node('div','local-choices native-setting-menu');menu.setAttribute('role','menu');menu.ariaLabel=button.ariaLabel
 button.setAttribute('aria-expanded','true');menu.cleanup=()=>button.setAttribute('aria-expanded','false')
 if(name==='aspect_ratio')menu.classList.add('ratio-options')
 if(name==='duration'&&options.length>7&&options.every((v,i)=>Number(v)>0&&(!i||Number(v)>Number(options[i-1])))){
  const output=node('strong','','Total duration · '+current+'s'),slider=node('input'),ticks=node('div','duration-labels')
  slider.type='range';slider.min=0;slider.max=options.length-1;slider.step=1;slider.value=Math.max(0,options.indexOf(String(current)))
  slider.ariaLabel='Total duration'
  const display=()=>{slider.setAttribute('aria-valuetext',options[slider.value]+' seconds');output.textContent='Total duration · '+options[slider.value]+'s'}
  slider.oninput=display;display()
  slider.onchange=()=>{changeNativeField(id,name,detail,options[slider.value]);renderVideoConfig(true);refreshPrice()}
  for(const v of options.filter((v,i)=>!i||i===options.length-1||Number(v)%5===0))ticks.append(node('span','',v))
  menu.setAttribute('role','group');menu.append(output,slider,ticks);positionPanel(button,menu);slider.focus();return
 }
 for(const v of options){
  const row=node('button','native-setting-option');row.type='button';row.setAttribute('role','menuitemradio');row.setAttribute('aria-checked',String(String(current)===String(v)))
  row.append(node('span','',displayField(name,v)),node('span','native-option-check',String(current)===String(v)?'✓':''))
  row.onclick=e=>{e.stopPropagation();closeChoices();changeNativeField(id,name,detail,v);renderVideoConfig(true);refreshPrice()}
  menu.append(row)
 }
 positionPanel(button,menu)
}
function writeNativeTile(button,label,value){
 const looks=q('[data-studio-kit-tile-value]',button);if(looks)looks.textContent=value
 const row=q('[data-studio-kit-tile-row-look]',button)||button.firstElementChild
 const spans=row?[...row.children].filter(x=>x.tagName==='SPAN'):[]
 if(spans[0])spans[0].textContent=label
 if(spans[1])spans[1].textContent=value
 const tip=q('[data-studio-kit-tile-tip]',button);if(tip)tip.textContent=label
 button.ariaLabel=label;button.title=label+': '+value
}
function restoreNativeVideo(){
 for(const [b,o] of nativeVideoOriginals){b.innerHTML=o.html;b.onclick=o.click;b.ariaLabel=o.label;b.title=o.title;b.removeAttribute('aria-disabled');b.classList.remove('schema-hidden','native-audio-off');b.disabled=o.disabled;if(o.pressed==null)b.removeAttribute('aria-pressed');else b.setAttribute('aria-pressed',o.pressed)}
}
function openExtraFields(id,detail,fields){
 dialog('More settings')
 const panel=node('div','api-settings')
 for(const name of fields){
  const spec=detail.specs[name],opts=detail.options[name]||[],wrap=node('label'),label=spec.label||name.replaceAll('_',' ')
  let input
  if(opts.length||['bool','boolean'].includes(spec.type)){input=node('select');for(const v of opts.length?opts:['true','false'])input.add(choose(v,displayField(name,v)))}
  else if(['integer','int','number','float'].includes(spec.type)){input=node('input');input.type='number';if(spec.min!=null)input.min=spec.min;if(spec.max!=null)input.max=spec.max;input.step=spec.step??(['integer','int'].includes(spec.type)?1:'any')}
  else{input=node('textarea');input.rows=2;input.maxLength=spec.max_length||20000}
  input.ariaLabel=label;input.value=valueForField(id,name,detail)??''
  input.onchange=()=>{if(input.checkValidity())changeNativeField(id,name,detail,input.value)}
  wrap.append(node('span','',label),input);panel.append(wrap)
 }
 const done=node('button','','Done');done.type='button';done.onclick=()=>{box.close();renderVideoConfig(true);refreshPrice()};panel.append(done);box.append(panel)
}
function renderNativeVideo(id,detail){
 restoreNativeVideo();nativeVideoActive=true
 const available=name=>!!detail?.specs?.[name],pick=names=>names.find(available),used=new Set()
 const fixed=({MuseVideo2Generate:'720p',MuseVideo2VideoEdit:'720p',MuseVideo2VideoExtend:'720p',KlingV45PreviewVideoGenerate:'1080p',KlingV45PreviewDraftGenerate:'480p'})[id]
 const pairs=[
 ['Duration',pick(['duration']),'Duration'],
 ['Ratio',pick(['aspect_ratio']),'Ratio'],
 ['Quality',pick(['resolution','size','quality']),'Resolution'],
 ['Audio',pick(['generate_audio','sound','enable_audio']),'Audio'],
 ['Bitrate',pick(['bitrate']),'Bitrate']
 ]
 for(const [original,name,mainLabel] of pairs){
  const button=nativeVideoButtons.get(original);if(!button)continue
  if(!name){
   if(original==='Quality'&&fixed){writeNativeTile(button,'Resolution',fixed);button.ariaDisabled='true';button.onclick=e=>{e.stopPropagation()};continue}
   button.classList.add('schema-hidden');continue
  }
  used.add(name);const label=name==='quality'?'Quality':name==='size'?'Size':mainLabel
  const current=valueForField(id,name,detail);writeNativeTile(button,label,displayField(name,current))
  button.setAttribute('aria-haspopup',original==='Audio'&&['bool','boolean'].includes(detail.specs[name].type)?'false':'menu')
  if(original==='Audio'){const on=String(current)==='true';button.setAttribute('aria-pressed',String(on));button.classList.toggle('native-audio-off',!on)}
  button.onclick=e=>{e.preventDefault();e.stopPropagation();if(original==='Audio'&&['bool','boolean'].includes(detail.specs[name].type)){changeNativeField(id,name,detail,String(current)!=='true');renderVideoConfig(true);refreshPrice()}else modelFieldMenu(button,id,name,detail)}
 }
 if(!detail){videoConfigBox.append(node('small','schema-note','Refresh models to load settings.'));return}
 const extras=Object.keys(detail.specs).filter(name=>!used.has(name)&&!['prompt','enable_safety_checker'].includes(name))
 if(extras.length){
  const original=nativeVideoButtons.get('Bitrate')
  const more=original?original.cloneNode(true):node('button','studio-template','More settings')
  more.removeAttribute('id');more.removeAttribute('aria-describedby');more.classList.remove('schema-hidden');more.disabled=false;more.removeAttribute('aria-disabled');more.dataset.nativeMore='true';more.type='button'
  if(original){writeNativeTile(more,'More settings','');more.removeAttribute('title')}
  more.ariaLabel='More settings';more.onclick=e=>{e.stopPropagation();openExtraFields(id,detail,extras)};videoConfigBox.append(more)
 }
}
function renderVideoConfig(force=false){
 if(!(videoPage||audioPage)||!videoConfigBox||!composer)return
 const active=providerFor(medium)==='youart',id=modelId(),detail=active?detailFor(id):null
 if(audioPage){const oldPanel=q('[data-audio-voice-panel-toggle]',composer);if(oldPanel)oldPanel.classList.toggle('schema-hidden',active);const hint=q('[data-prompt-placeholder]',composer);if(hint)hint.textContent=active?'Describe speech, sound or original audio for the selected model.':'Write exactly what the voice will read out loud.'}
 videoConfigBox.hidden=!active
 if(!nativeVideoButtons)for(const b of all('button[aria-label], [aria-label="Audio"]',composer)){
  if(videoConfigBox.contains(b))continue
  if(['Duration','Ratio','Aspect ratio','Quality','Bitrate','Audio','Voice','Speed'].includes(b.ariaLabel))b.classList.toggle('schema-hidden',active)
 }
 if(!active){if(nativeVideoButtons&&nativeVideoActive){restoreNativeVideo();nativeVideoActive=false}videoControlsKey='';renderReferenceControls();return}
 const signature=id+JSON.stringify(detail?.specs||{})
 if(!force&&signature===videoControlsKey){renderReferenceControls();return}
 videoControlsKey=signature;videoConfigBox.replaceChildren()
 if(nativeVideoButtons){renderNativeVideo(id,detail);renderReferenceControls();return}
 if(!detail){videoConfigBox.append(node('p','schema-note','Refresh models to load settings.'));renderReferenceControls();return}
 const main=node('div','schema-grid'),advanced=node('details','schema-advanced'),advancedGrid=node('div','schema-grid')
 advanced.append(node('summary','','More settings'),advancedGrid)
 const values=videoValues.get(id)||{};videoValues.set(id,values)
 const quick=new Set(['duration','aspect_ratio','resolution','size','quality','generate_audio','sound','enable_audio','mode','num_frames','frames_per_second'])
 for(const [name,spec] of Object.entries(detail.specs)){
  if(name==='prompt'||name==='enable_safety_checker')continue
  const options=detail.options[name]||[],wrap=node('label','schema-field')
  const label=({aspect_ratio:'Ratio',duration:'Duration',resolution:'Resolution',generate_audio:'Audio',sound:'Audio',enable_audio:'Audio',frames_per_second:'Frame rate',num_frames:'Frames'})[name]||spec.label||name.replaceAll('_',' ');wrap.append(node('span','',label))
  let input
  if(options.length){input=node('select');for(const val of options)input.add(choose(val,name==='duration'?(val==='-1'?'Auto':val+' s'):val))}
  else if(['bool','boolean'].includes(spec.type)){input=node('select');input.add(choose('true','On'));input.add(choose('false','Off'))}
  else if(['int','integer','float','number'].includes(spec.type)){input=node('input');input.type='number';if(spec.min!=null)input.min=spec.min;if(spec.max!=null)input.max=spec.max;input.step=spec.step??(['int','integer'].includes(spec.type)?1:'any')}
  else {input=node('textarea');input.rows=2;input.maxLength=20000}
  input.name=name;input.ariaLabel=label
  let value=Object.hasOwn(values,name)?values[name]:spec.default
  if(options.length&&!options.includes(String(value)))value=options.includes(String(spec.default))?spec.default:options[0]
  input.value=value??''
  input.oninput=input.onchange=()=>{values[name]=['bool','boolean'].includes(spec.type)?input.value==='true':['int','integer','float','number'].includes(spec.type)?(input.value===''?undefined:Number(input.value)):input.value;refreshPrice()}
  wrap.append(input);(quick.has(name)?main:advancedGrid).append(wrap)
 }
 if(!detail.specs.resolution&&!detail.specs.size){
  const fixed=({MuseVideo2Generate:'720p',MuseVideo2VideoEdit:'720p',MuseVideo2VideoExtend:'720p',KlingV45PreviewVideoGenerate:'1080p',KlingV45PreviewDraftGenerate:'480p'})[id]
  if(fixed){const tile=node('div','schema-field schema-fixed');tile.append(node('span','','Resolution'),node('strong','',fixed));main.append(tile)}
 }
 videoConfigBox.append(main)
 if(advancedGrid.children.length)videoConfigBox.append(advanced)
 renderReferenceControls()
}
let videoPrice
function imagePrice(id,detail,count){
 const ql=settings.Quality.toLowerCase()
 const rates={SeedreamV55Generate:{'1k':.02,'1.5k':.02,'2k':.035},NanoBanana3Generate:{'1k':.034,'2k':.051,'4k':.11,'8k':.32},NanoBanana21Generate:{'1k':.033,'2k':.05,'4k':.11}}
 const rows=[detail?.pricing,rowsFor('youart','image').find(x=>x.id===id)?.pricing].find(r=>Array.isArray(r)&&r.length)
 const options=[ql,settings['Aspect ratio'],settings.Format?.toLowerCase(),attachments.size?'edit':'create']
 const matches=rows?.filter(r=>String(r.option||'').toLowerCase().split(/\s*·\s*/).every(t=>!t||options.includes(t))&&/image|generation|run|^$/i.test(r.unit||''))
 const values=new Set(matches?.map(r=>r.usd??r.api_usd).filter(x=>x!=null&&x!==''&&Number.isFinite(+x)).map(Number))
 const rate=values.size===1?[...values][0]:rates[id]?.[ql]
 if(rate==null)return 'Price varies'
 return (attachments.size&&id==='SeedreamV55Generate'?'From ':'≈ ')+money(rate*count)
}
function refreshPrice(){
 if(composer&&!audioPage){
  const p=providerFor(medium),id=modelId(),detail=detailFor(id),count=batchSize()
  if(medium==='image'){
   for(const [label,key] of Object.entries({Thinking:'thinking_level',Background:'background',Format:'output_format'})){
    const control=q('button[aria-label="'+label+'"]',composer)
    if(control)control.classList.toggle('schema-hidden',p==='youart'&&!detail?.specs[key]&&!(label==='Format'&&gptModel(id)))
   }
  }
  let shown='Price varies'
  if(p==='youart'&&videoPage){
   const quote=priceText(),m=quote.match(/^\$([\d,.]+) estimated/)
   if(m)shown='≈ '+money(Number(m[1].replaceAll(',',''))*count)
   else if(quote.startsWith('$'))shown=quote.split(' · ')[0]
  }else if(p==='youart')shown=imagePrice(id,detail,count)
  if(submitPrice)submitPrice.textContent=shown+(count>1?' for '+count:'')
  if(!submitPrice&&root.dataset.mobileView){
   let badge=q('.mobile-usd',composer)
   if(!badge){badge=node('small','mobile-usd');submitButton.before(badge)}
   badge.textContent=shown
  }
  submitButton.setAttribute('aria-description',shown+' for '+count+' · Generate sends the attached originals to '+providerNames[p])
 }
 if(!videoPrice)return
 videoPrice.textContent='Cost: '+priceText()+(audioPage?' / generation':' / video')
 videoPrice.title='Estimate from current API model details or published YouArt rates. Generate submits a paid job; final settled cost is reported by YouArt.'
}
function mountVideoExtras(){
 const wrap=node('div','video-extras')
 composer.classList.add('studio-generation-form')
 const parts=[...composer.children]
 // Insert settings inside the existing scrollable body, never after the Generate footer.
 const scroll=parts.find(e=>e.contains(editor)&&!e.contains(submitButton))||composer
 const footer=parts.find(e=>e.contains(submitButton)&&!e.contains(editor))
 if(scroll!==composer){scroll.classList.add('studio-controls-body');if(videoPage)scroll.classList.add('studio-video-scroll')}
 if(footer){footer.classList.add('studio-generate-footer');if(videoPage)for(const button of all('button',footer))if(text(button)==='Try via MCP')button.classList.add('schema-hidden')}
 if(videoPage){
  const hero=all('fieldset',scroll).find(el=>el.querySelector('p.truncate'))
  if(hero)hero.classList.add('studio-compact-cover')
 }
 const mount=element=>{if(scroll===composer&&footer)composer.insertBefore(element,footer);else scroll.append(element)}
 videoConfigBox=node('div','video-schema studio-native-settings');videoConfigBox.ariaLabel='Generation settings'
 const refTools=node('div','studio-reference-tools')

 videoReferenceInfo=node('small','schema-reference-info','Select a model to check its reference types.')
 const addRefs=node('button','studio-template','Add references');addRefs.type='button';addRefs.onclick=e=>{e.stopPropagation();references(addRefs)};if(audioPage)refTools.append(addRefs);
 videoUploadButton=node('button','studio-template','Upload references');videoUploadButton.type='button';videoUploadButton.onclick=async e=>{e.preventDefault();e.stopPropagation();const key=keyFor('youart');if(!key)return showApiSettings('youart');try{const plan=referencePlan(modelId(),(editor.value??editor.innerText));videoUploadButton.disabled=true;videoUploadButton.textContent='Uploading…';await uploadInputs(key,plan);videoUploadButton.textContent='References ready'}catch(err){dialog('Reference upload',err.message)}finally{renderReferenceControls()}}
 videoReferenceInfo.title='Supported inputs depend on the selected model. Upload sends originals to your provider.'
 mount(videoReferenceInfo)
 videoPrice=node('span','video-price','Cost: loading provider rates')
 const templates=node('button','studio-template','Templates')
 templates.type='button'
 templates.onclick=e=>{e.stopPropagation();simpleChoices(templates,['Cinematic commercial','Product reveal','AI UGC ad','Character-driven story','Motion graphics'],v=>{
  const prompts={'Cinematic commercial':'Create an original cinematic commercial. Establish the subject, use intentional lighting and camera movement, maintain continuity, and end on a clear product hero shot.','Product reveal':'An original product reveal with a controlled camera move, realistic materials, detailed texture, and clean studio lighting. Keep the product consistent across all frames.','AI UGC ad':'Create a natural-looking short-form product demonstration with a clear visual hook, authentic gestures, realistic lighting and a concise call to action. Do not fabricate customer testimonials.','Character-driven story':'Create an original cinematic scene with consistent characters, believable acting, natural motion and clear visual storytelling.','Motion graphics':'Create an original clean motion-design sequence with smooth transitions, a clear focal point, controlled typography and precise timing.'}
  if(editor.tagName==='TEXTAREA')editor.value=prompts[v];else editor.textContent=prompts[v]
  editor.dispatchEvent(new Event('input',{bubbles:true}));editor.focus()
 })}
 if(videoPage)refTools.append(templates)
 refTools.append(videoUploadButton)
 if(videoPage){
  const reset=node('button','studio-template reset-references','Reset')
  reset.type='button';reset.hidden=true;reset.ariaLabel='Reset references'
  reset.onclick=e=>{
   e.stopPropagation()
   if(!busy)for(const b of all('button[aria-label^="Remove @"]',tray))b.click()
  }
  refTools.append(reset)
 }
 const mediaField=videoPage&&q('[data-slot=composer-media-field]',composer)
 if(mediaField&&mediaField.parentElement){mediaField.after(refTools);refTools.after(videoReferenceInfo)}else mount(refTools)
 const defaultGrid=videoPage&&q('fieldset.studio-settings-card',composer)
 if(defaultGrid){
  const originals=all(':scope > button[aria-label]',defaultGrid).filter(b=>['Duration','Ratio','Quality','Bitrate','Audio'].includes(b.ariaLabel))
  if(originals.length>=4){
   nativeVideoButtons=new Map(originals.map(b=>[b.ariaLabel,b]));nativeVideoOriginals=new Map(originals.map(b=>[b,{html:b.innerHTML,click:b.onclick,label:b.ariaLabel,title:b.title,disabled:b.disabled,pressed:b.getAttribute('aria-pressed')}]))
   defaultGrid.classList.add('studio-original-grid');videoConfigBox.classList.add('studio-original-extra')
  }else defaultGrid.classList.add('studio-native-grid')
  defaultGrid.append(videoConfigBox)
 }else mount(videoConfigBox)
 wrap.append(videoPrice)
 if(footer)footer.prepend(wrap);else composer.append(wrap)
 renderVideoConfig(true);refreshPrice()
}
function applyModelQuery(){
 const params=new URLSearchParams(location.search||route.split('?')[1])
 const names={'nano-banana-3':'Nano Banana 3','nano-banana-2-1':'Nano Banana 2.1','soul-v2':'Higgsfield Soul 2.0','soul-cinematic':'Higgsfield Soul Cinema','muse_image_2_0':'Muse Image 2.0','seedance-2-6':'Seedance 2.6','seedance_2_5':'Seedance 2.5','genkai':'Genkai','genjutsu':'Genjutsu','muse_video_2_0':'Muse Video 2','kling_4_5_preview':'Kling 4.5','happy-wan':'Happy Wan','happy_wan':'Happy Wan','flux_3_1_video':'FLUX 3.1 Video','seed_audio_1_5':'Seed Audio 1.5','seed_audio':'Seed Audio 1.0','elevenlabs_v4':'Eleven v4','elevenlabs_v4_turbo':'Eleven v4 Turbo','qwen_audio':'Qwen Audio 3.0','minimax':'MiniMax Speech 2.8 HD','seed_speech':'Seed Speech'}
 const next=names[params.get('model')||params.get('audioModel')]
 if(!next)return
 if((path==='/ai/image'||videoPage)&&providerFor(medium)==='youart'){
  const entry=Object.entries(presets.youart[medium]).find(([,name])=>name===next)
  if(entry&&(!catalogs.youart||rowsFor('youart',medium).some(row=>row.id===entry[0])))tab.setItem(modelKey('youart',medium),entry[0])
 }
 for(const el of all('main span,main div,main h2,main h3')){
  if(!el.children.length&&['Seedance 2.5','Nano Banana 3','GPT Image 2','Seed Audio 1.0'].includes(text(el)))el.textContent=next
 }
}
applyModelQuery()
mountEditor()
restoreHistory().then(async ids=>{
 await restoreAccepted(ids)
if(composer&&providerFor(medium)==='youart'&&keyFor('youart')){
 const base=pendingName()
 for(const k of Object.keys(tab).filter(k=>k===base||k.startsWith(base+':'))){
  let saved
  try{saved=JSON.parse(tab.getItem(k))}catch{continue}
  if(!saved)continue
  if(saved.id&&activeRuns.size<4){generateMedia(1,true,k);continue}
  const card=canvasCard(saved.prompt||'Pending generation'),retry=node('button','job-action','Resume'),forget=node('button','job-action','Forget')
  retry.type=forget.type='button'
  retry.onclick=()=>{if(activeRuns.size<4&&providerFor(medium)==='youart'){card.remove();generateMedia(1,true,k)}}
  forget.onclick=()=>{tab.removeItem(k);forgetAccepted(k);card.remove()}
  card.replaceChildren(node('p','','Unfinished request · '+saved.model),retry,forget);card.classList.remove('loading')
 }
}
})
if(videoPage||audioPage)publishedReady.then(()=>{const params=new URLSearchParams(location.search||route.split('?')[1]);const id=params.get('model')||params.get('audioModel');const aliases={seed_audio:'SeedAudio10Generate',seed_audio_1_5:'SeedAudio15StudioGenerate',muse_video_2_0:'MuseVideo2Generate','seedance_2_5':'SeedancePro25OmniReferenceGenerate','seedance-2-5':'SeedancePro25OmniReferenceGenerate','seedance-2-6':'SeedancePro26OmniReferenceGenerate','kling_4_5_preview':'KlingV45PreviewVideoGenerate','happy-wan':'HappyWanVideoGenerate','happy_wan':'HappyWanVideoGenerate'};if(id&&publishedModels.has(aliases[id]))useModel('youart',aliases[id]);else if(id){const guesses={'seedance-2-6':'Seedance 2.6','kling_4_5_preview':'Kling 4.5','flux_3_1_video':'FLUX 3.1 Video'};const name=guesses[id];if(name){const found=[...publishedModels.values()].find(m=>m.name===name||m.name===name+' Pro');if(found)useModel('youart',found.id)}}})

if(videoPage&&composer&&tab.getItem('animate-image'))publishedReady.then(async()=>{
 const id=tab.getItem('animate-image')
 if(!id)return
 tab.removeItem('animate-image')
 try{await transferImage(id)}catch{dialog('Image unavailable','Download the image and attach it as a reference.')}
})
