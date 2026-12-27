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
const videoPage=path==='/ai/video'
const medium=videoPage?'video':'image'
const providerNames={youart:'YouArt',openai:'OpenAI',custom:'Custom API'}
const presets={
 youart:{
  image:{GptImage2Generate:'GPT Image 2',NanoBanana3Generate:'Nano Banana 3',NanoBanana21Generate:'Nano Banana 2.1'},
  video:{SeedancePro25VideoGenerate:'Seedance 2.5',KlingV30VideoGenerate:'Kling 3.0',Veo31VideoGenerate:'Veo 3.1'}
 },
 openai:{image:{'gpt-image-1':'gpt-image-1','gpt-image-1.5':'gpt-image-1.5','gpt-image-1-mini':'gpt-image-1-mini'}},
 custom:{image:{}}
}
const tab=sessionStorage
const providerFor=type=>type==='video'?'youart':tab.getItem('image_provider')||(tab.openai_key?'openai':'youart')
const modelFor=(p,type)=>tab.getItem(p+'_'+type+'_model')||(p==='openai'&&tab.openai_model)||Object.keys(presets[p][type]||{})[0]||''
const nameFor=(p,type,id)=>Object.hasOwn(presets[p][type],id)?presets[p][type][id]:id
const pendingName=()=> 'pending_youart_'+medium
const modelKey=(p,type)=>p+'_'+type+'_model'
function clearPending(){
 for(const type of ['image','video'])tab.removeItem('pending_youart_'+type)
}
const keyFor=p=>tab.getItem(p+'_key')||''
const choose=(value,label)=>new Option(label,value)
let composer,modelButton,submitLabel,submitButton,editor,busy=false
function showApiSettings(wanted=providerFor(medium)) {
 dialog('API settings')
 const form=node('form','api-settings')
 form.method='dialog'
 const field=(name,tag='input')=>{
  const wrap=node('label'),title=node('span','',name),input=node(tag)
  wrap.append(title,input);form.append(wrap)
  return input
 }
 const select=field('Provider','select')
 for(const p of videoPage?['youart']:Object.keys(providerNames))select.add(choose(p,providerNames[p]))
 select.value=wanted
 const note=node('p','api-hint')
 form.append(note)
 const endpoint=field('Image generation endpoint')
 endpoint.type='url';endpoint.placeholder='https://example.com/v1/images/generations'
 const key=field('API key')
 key.type='password';key.autocomplete='off';key.spellcheck=false
 const imageModel=field('Image model ID'),videoModel=field('Video model ID')
 const status=node('div','api-status')
 status.setAttribute('role','status')
 const actions=node('div','api-actions'),save=node('button','','Save for this tab'),clear=node('button','','Remove key')
 save.type='submit';clear.type='button'
 actions.append(clear,save)
 const details=node('small','','Keys are stored in this tab. Your provider may charge for generations.')
 form.append(status,details,actions)
 box.append(form)
 function display(){
  const p=select.value
  key.previousSibling.textContent=providerNames[p]+' API key'
  key.placeholder=p==='youart'?'ya_live_…':p==='openai'?'sk-…':'Bearer token'
  key.value=keyFor(p);clear.disabled=!key.value
  note.textContent=p==='custom'?'OpenAI-compatible images only. Your browser sends this key directly to the HTTPS endpoint you choose. It must allow CORS and return base64 images.':
   'This independent app forwards your key through Cloudflare to '+providerNames[p]+(p==='youart'?' for images and video. Enable generations:read and generations:write.':' for images. Video uses YouArt.')
  endpoint.parentNode.hidden=endpoint.disabled=p!=='custom'
  endpoint.value=tab.api_custom_endpoint||''
  imageModel.value=modelFor(p,'image')
  imageModel.placeholder='Provider model ID'
  videoModel.parentNode.hidden=videoModel.disabled=p!=='youart'
  videoModel.value=modelFor(p,'video')
  status.textContent=''
 }
 select.onchange=display
 endpoint.oninput=()=>{if(endpoint.value!==tab.api_custom_endpoint){key.value='';status.textContent='Enter a key for this endpoint.'}}
 clear.onclick=()=>{
  const p=select.value
  tab.removeItem(p+'_key')
  if(p==='youart')clearPending()
  refreshControls()
  key.value='';clear.disabled=true;status.textContent=providerNames[p]+' key removed.'
 }
 form.onsubmit=e=>{
  e.preventDefault();e.stopPropagation()
  const p=select.value,k=key.value.trim(),im=imageModel.value.trim(),vm=videoModel.value.trim()
  const valid=p==='youart'?/^ya_[a-zA-Z0-9_.-]{12,400}$/:p==='openai'?/^sk-[a-zA-Z0-9_-]{12,297}$/:/^[!-~]{1,1024}$/
  if(!valid.test(k)){status.textContent='Check the '+providerNames[p]+' key.';return}
  const idPattern=p==='custom'?/^[a-zA-Z0-9._:\/-]{1,180}$/:/^[a-zA-Z0-9][a-zA-Z0-9._-]{0,99}$/
  if(!idPattern.test(im)||(p==='youart'&&!idPattern.test(vm))){status.textContent='Enter a model ID for each visible field.';return}
  if(p==='custom'){
   let url
   try{url=new URL(endpoint.value.trim())}catch{}
   if(!url||url.protocol!=='https:'||url.username||url.password||url.hash){status.textContent='Enter the complete HTTPS endpoint.';return}
   tab.api_custom_endpoint=url.href
  }
  if(p==='youart'&&k!==keyFor(p))clearPending()
  tab.setItem(p+'_key',k)
  tab.setItem(modelKey(p,'image'),im)
  if(p==='youart')tab.setItem(modelKey(p,'video'),vm)
  if(!videoPage)tab.image_provider=p
  refreshControls()
  box.close()
 }
 display()
}
// Keep the captured desktop and mobile forms intact, including their icons and toolbars.
const settings=videoPage
 ?{Ratio:'16:9',Duration:'5s',Quality:'1080p',Bitrate:'High',Audio:'On'}
 :{'Aspect ratio':'3:4',Quality:'1K',Thinking:'Medium',Background:'Auto',Format:'PNG'}
const changedSettings=new Set()
function settingValues(label){
 const p=providerFor(medium)
 if(label==='Aspect ratio')return p==='youart'?['1:1','3:4','4:3','9:16','16:9']:['1:1','2:3','3:2']
 if(label==='Ratio')return ['16:9','9:16','1:1']
 if(label==='Duration')return ['4s','5s','6s','8s','10s']
 if(label==='Quality')return values[videoPage?'res':'ires']
 return extraOptions[label]
}
function setSetting(label,value){
 settings[label]=value
 changedSettings.add(label)
 const button=q('button[aria-label="'+label+'"]',composer)
 if(!button)return
 const labels=all('span',button).filter(n=>!n.children.length&&!n.closest('.invisible')&&settingValues(label).includes(text(n)))
 for(const n of labels)n.textContent=value
 if(label==='Audio')button.setAttribute('aria-pressed',String(value==='On'))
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
 modelButton.title=providerNames[p]+' · '+m
 if(!videoPage&&!settingValues('Aspect ratio').includes(settings['Aspect ratio'])){
  settings['Aspect ratio']='1:1'
  const ratio=q('[aria-label="Aspect ratio"] span.truncate',composer)
  if(ratio)ratio.textContent='1:1'
 }
 const resume=p==='youart'&&tab.getItem(pendingName())
 const action=busy?'Working…':resume?'Resume':'Generate'
 if(submitLabel)submitLabel.textContent=action
 else submitButton.setAttribute('aria-label',busy||resume?action:'Send message')
 submitButton.disabled=busy
 submitButton.title=action+' · '+providerNames[p]+' sets actual usage charges'
}
function selectModel(){
 const p=providerFor(medium),choices=presets[p][medium]
 const names=Object.assign(Object.create(null),Object.fromEntries(Object.entries(choices).map(([k,v])=>[v,k])))
 const current=modelFor(p,medium)
 names[nameFor(p,medium,current)]=current
 simpleChoices(modelButton,[...Object.keys(names),'API settings…'],v=>{
  if(v==='API settings…')return showApiSettings()
  tab.setItem(modelKey(p,medium),names[v]);refreshControls()
 })
}
function setupSettingsScroll(viewport){
 const [left,right]=all('[data-slot=scroll-area-button]',viewport.parentElement)
 if(!left||!right)return
 function update(){
  const end=viewport.scrollWidth-viewport.clientWidth-viewport.scrollLeft
  for(const [b,hidden] of [[left,viewport.scrollLeft<1],[right,end<1]]){
   b.classList.toggle('pointer-events-none',hidden)
   b.classList.toggle('opacity-0',hidden)
   b.classList.toggle('opacity-100',!hidden)
   b.setAttribute('aria-hidden',String(hidden))
   b.tabIndex=hidden?-1:0
  }
  for(const n of [viewport,viewport.parentElement]){
   n.toggleAttribute('data-overflow-x-start',viewport.scrollLeft>=1)
   n.toggleAttribute('data-overflow-x-end',end>=1)
  }
 }
 for(const b of [left,right])b.onclick=e=>{
  e.stopPropagation()
  viewport.scrollBy({left:(b===left?-1:1)*Math.max(100,viewport.clientWidth-64),behavior:'smooth'})
 }
 viewport.addEventListener('scroll',update,{passive:true})
 new ResizeObserver(update).observe(viewport)
 update()
}
function mountEditor(){
 if(!videoPage&&path!=='/ai/image')return
 editor=q('main [contenteditable=true],main textarea:not([hidden])')
 const form=editor?.closest('form')
 if(!form)return
 modelButton=q('button[data-kind=model],button[aria-label=Model]',form)
 submitButton=q('button[type=submit]',form)
 if(!modelButton||!submitButton)return
 composer=form
 submitLabel=all('span',submitButton).find(n=>text(n)==='Generate')
 if(!editor.ariaLabel)editor.setAttribute('aria-label','Prompt')
 if(!modelButton.ariaLabel)modelButton.setAttribute('aria-label','Model')
 form.onsubmit=e=>{e.preventDefault();e.stopPropagation();generateMedia()}
 submitButton.onclick=e=>e.stopPropagation()
 editor.onkeydown=e=>{if((e.ctrlKey||e.metaKey)&&e.key==='Enter'){e.preventDefault();form.requestSubmit()}}
 if(editor.tagName==='TEXTAREA'){
  editor.maxLength=2000
  editor.oninput=()=>{editor.style.height='auto';editor.style.height=Math.min(130,editor.scrollHeight)+'px'}
 }
 modelButton.onclick=e=>{e.stopPropagation();selectModel()}
 for(const b of all('button[aria-label]',form)){
  const label=b.ariaLabel
  if(label==='Settings'||label==='Search settings')b.onclick=e=>{e.stopPropagation();showParameters()}
  if(Object.hasOwn(settings,label))b.onclick=e=>{
   e.stopPropagation()
   const kind={'Aspect ratio':'iratio',Ratio:'ratio',Quality:videoPage?'res':'ires'}[label]
   if(kind)return options(b,kind,v=>setSetting(label,v))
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
 const viewport=q('[data-slot=scroll-area-viewport]',form)
 if(viewport)setupSettingsScroll(viewport)
 refreshControls()
}
async function providerCall(path,key,data){
 const res=await fetch('/api/'+path,{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+key},redirect:'error',body:JSON.stringify(data)})
 const result=await res.json()
 if(!res.ok){const error=new Error(result.error||'Provider request failed.');error.status=res.status;throw error}
 return result
}
function customCall(data){
 return new Promise((resolve,reject)=>{
  const worker=new Worker('/custom-api.js')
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
   tab.setItem(storeName,JSON.stringify({id:pending.id,model:pending.model}))
  }catch(error){
   if([400,401,402,403,404,429].includes(error.status))tab.removeItem(storeName)
   throw error
  }
 }
 const deadline=Date.now()+300000
 while(Date.now()<deadline&&box.open&&q('.job-progress',box)){
  const job=await providerCall('youart',key,{action:'status',id:pending.id})
  if(job.status==='succeeded'){
   if(!job.url){
    tab.removeItem(storeName)
    throw new Error('Check YouArt for job '+pending.id+'. It returned no supported media link.')
   }
   if(!box.open||!q('.job-progress',box))return
   const file=await fetch('/api/youart-media',{method:'POST',body:job.url,redirect:'error'}).catch(()=>null)
   const blob=file?.ok?await file.blob().catch(()=>null):null
   if(!box.open||!q('.job-progress',box))return
   tab.removeItem(storeName)
   return {blob,model:pending.model,original:job.url}
  }
  if(['failed','canceled','cancelled'].includes(job.status)){
   tab.removeItem(storeName)
   throw new Error('YouArt marked the job as '+job.status+'.')
  }
  const message=q('.job-progress',box)
  if(!message)break
  message.textContent=(job.status==='queued'?'Queued':'Processing')+' · '+nameFor('youart',medium,pending.model)
  await new Promise(done=>setTimeout(done,3500))
 }
 if(box.open&&q('.job-progress',box))throw new Error('The job is still running. Use Resume to check its progress.')
}
function generationOptions(provider,model){
 const params={},unsupported=[]
 const nano=provider==='youart'&&['NanoBanana3Generate','NanoBanana21Generate'].includes(model)
 const gpt=provider==='youart'&&model==='GptImage2Generate'
 const seedance=provider==='youart'&&model==='SeedancePro25VideoGenerate'
 const kling=provider==='youart'&&model==='KlingV30VideoGenerate'
 if(gpt||provider==='openai')params.format=settings.Format.toLowerCase()
 if(seedance&&['720p','1080p'].includes(settings.Quality))params.resolution=settings.Quality
 if(nano&&['1K','2K','4K'].includes(settings.Quality))params.resolution=settings.Quality
 if(kling)params.sound=settings.Audio==='On'
 if(provider==='openai'&&settings.Background!=='Auto')params.background=settings.Background.toLowerCase()
 for(const label of changedSettings){
  const supported={Format:params.format,Quality:params.resolution,Audio:kling,Background:provider==='openai',Ratio:seedance||kling,Duration:seedance||kling,'Aspect ratio':provider!=='youart'||gpt||nano}
  if(!supported[label])unsupported.push(label)
 }
 if(q('.preview-file',composer))unsupported.push('Reference files')
 if(q('[data-extend=true]',composer))unsupported.push('Extend Video')
 return {params,unsupported}
}
async function generateMedia(index=1,confirmed=false){
 if(busy)return
 closeChoices()
 const p=providerFor(medium),key=keyFor(p),model=modelFor(p,medium),prompt=(editor.value??editor.innerText).trim()
 if(!key||!model)return showApiSettings()
 const pending=p==='youart'&&tab.getItem(pendingName())
 if(!prompt&&!pending){editor.focus();return}
 if(!pending&&prompt.length>2000)return dialog('Prompt too long','Use up to 2,000 characters.')
 const ratio=settings.Ratio||settings['Aspect ratio'],duration=settings.Duration?.slice(0,-1)
 const {params,unsupported}=generationOptions(p,model)
 const count=parseInt(text(q('[data-slot=stepper-value]',composer)||q('[aria-label="More generations"]',composer)?.previousElementSibling))||1
 if(!confirmed&&!pending&&unsupported.length){
  dialog('Check generation settings','These controls are preview only for this model. '+unsupported.join(', ')+'. No files will be sent.')
  const proceed=node('button','job-action','Generate without these options')
  proceed.onclick=()=>generateMedia(index,true)
  box.append(proceed)
  return
 }
 const size={'3:2':'1536x1024','2:3':'1024x1536'}[ratio]||'1024x1024'
 busy=true;refreshControls()
 dialog(pending?'Checking YouArt job':'Generating '+medium,providerNames[p]+' · '+nameFor(p,medium,model))
 q('p',box).className='job-progress'
 try{
  const result=p==='youart'?await runYouArt(key,{model,prompt,ratio,duration,...params}):p==='openai'?await providerCall('generate',key,{model,prompt,size,...params}):await customCall({key,model,prompt,size,endpoint:tab.api_custom_endpoint})
  if(!result)return
  const media=node(videoPage?'video':'img')
  if(videoPage){media.controls=true;media.playsInline=true}
  else media.alt='Generated image'
  if(result.original&&!result.blob){
   dialog('Generation complete','Preview unavailable. Open your result directly.',result.original,'Open result on YouArt')
   return
  }
  const format=result.format||'png'
  media.src=result.blob?URL.createObjectURL(result.blob):'data:image/'+format+';base64,'+result.image
  dialog('Your generated '+medium,nameFor(p,medium,result.model||model),null,null,media)
  const link=node('a','','Download '+medium)
  const ext=result.blob?.type.split('/')[1]||format
  link.href=media.src;link.download='generated-'+medium+'.'+(ext==='quicktime'?'mov':ext)
  box.append(link)
  if(index<count&&!pending){
   const next=node('button','job-action','Generate next ('+(index+1)+' of '+count+')')
   next.onclick=()=>generateMedia(index+1,true)
   box.append(next)
  }
  if(result.original)media.onerror=()=>{
   media.remove()
   box.insertBefore(node('p','','Your browser cannot preview this format. You can still download it.'),link)
  }
 }catch(error){
  dialog('Generation unavailable',error.message)
  if(p==='youart'&&tab.getItem(pendingName())){
   const remove=node('button','job-action','Forget pending job')
   remove.onclick=()=>{tab.removeItem(pendingName());refreshControls();box.close()}
   box.append(node('small','','Forgetting a job does not cancel it on YouArt. '),remove)
  }
 }finally{busy=false;refreshControls()}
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
 if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='k'){e.preventDefault();showSearch()}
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
function closeChoices(){choice?.remove();choice=null}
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
function references(b){
 const input=node('input')
 input.type='file';input.accept=b.closest('[data-extend=true]')?'video/*':'image/*,video/*,audio/*'
 input.onchange=()=>{
  const file=input.files[0]
  if(!file)return
  const preview=node('div','preview-file')
  if(file.type.startsWith('image/')){
   const image=node('img');image.src=URL.createObjectURL(file)
   image.onload=()=>URL.revokeObjectURL(image.src)
   preview.append(image)
  }
  preview.append(node('span','',file.name))
  const clear=node('button','','×');clear.type='button';clear.onclick=e=>{e.stopPropagation();preview.remove()}
  preview.append(clear)
  if(composer?.contains(b)){
   preview.title='Local preview only. This file stays on your device.'
   const area=q('[data-slot=composer-prompt-area]',composer)||q('[data-slot=composer-media-field]',composer)||composer
   area.prepend(preview)
  }else b.after(preview)
 }
 input.click()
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
function applyModelQuery(){
 const params=new URLSearchParams(location.search||route.split('?')[1])
 const names={'nano-banana-3':'Nano Banana 3','nano-banana-2-1':'Nano Banana 2.1','soul-v2':'Higgsfield Soul 2.0','soul-cinematic':'Higgsfield Soul Cinema','muse_image_2_0':'Muse Image 2.0','seedance-2-6':'Seedance 2.6','seedance_2_5':'Seedance 2.5','genkai':'Genkai','genjutsu':'Genjutsu','muse_video_2_0':'Muse Video 2','kling_4_5_preview':'Kling 4.5','happy-wan':'Happy Wan','happy_wan':'Happy Wan','flux_3_1_video':'FLUX 3.1 Video','seed_audio_1_5':'Seed Audio 1.5','seed_audio':'Seed Audio 1.0','elevenlabs_v4':'Eleven v4','elevenlabs_v4_turbo':'Eleven v4 Turbo','qwen_audio':'Qwen Audio 3.0','minimax':'MiniMax Speech 2.8 HD','seed_speech':'Seed Speech'}
 const next=names[params.get('model')||params.get('audioModel')]
 if(!next)return
 if((path==='/ai/image'||videoPage)&&providerFor(medium)==='youart'){
  const entry=Object.entries(presets.youart[medium]).find(([,name])=>name===next)
  if(entry)tab.setItem(modelKey('youart',medium),entry[0])
 }
 for(const el of all('main span,main div,main h2,main h3')){
  if(!el.children.length&&['Seedance 2.5','Nano Banana 3','GPT Image 2','Seed Audio 1.0'].includes(text(el)))el.textContent=next
 }
}
applyModelQuery()
mountEditor()
