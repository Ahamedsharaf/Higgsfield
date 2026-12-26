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
const playback=new IntersectionObserver(items=>items.forEach(({target:v,isIntersecting:visible})=>{
 v.muted=true
 if(visible)v.play().catch(()=>{})
 else v.pause()
}))
const watch=parent=>all('video[src]',parent).forEach(v=>playback.observe(v))
watch(document)
if(innerWidth<768)root.setAttribute('data-header-promotion','collapsed')
function hidePromo(){
 q('#header-promotion')?.remove();root.removeAttribute('data-header-promotion')
 root.removeAttribute('data-header-promotion')
 sessionStorage.setItem('noPromo','1')
}
if(sessionStorage.noPromo)hidePromo()
const counters=all('.tabular-nums').filter(x=>/^\d{2}$/.test(text(x))&&/^[hms]$/.test(text(x.nextElementSibling)))
let remaining=counters.slice(0,3).reduce((v,n)=>v*60+Number(text(n)),0)
setInterval(()=>{
 remaining=Math.max(0,remaining-1)
 for(const x of counters){
  const unit=text(x.nextElementSibling)
  x.textContent=String(unit==='h'?Math.floor(remaining/3600):unit==='m'?Math.floor(remaining/60)%60:remaining%60).padStart(2,'0')
 }
},1000)
const box=node('dialog','preview-box')
document.body.append(box)
function dialog(title,desc,link,action,media){
 box.replaceChildren()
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
box.onclose=()=>box.replaceChildren()
box.onclick=e=>{if(e.target===box&&document.elementFromPoint(e.clientX,e.clientY)===box)box.close()}
async function generateImage() {
 const editor=q('main [contenteditable=true],main textarea')
 const prompt=(editor?.value||editor?.innerText||'').trim()
 const key=sessionStorage.getItem('openai_key')||''
 const model=sessionStorage.getItem('openai_model')||'gpt-image-1'
 if(!key){showApiSettings();return}
 if(!prompt){dialog('Describe your image','Enter a prompt to start.');return}
 dialog('Generating image','Using '+model+'. This may take a moment.')
 try {
  const response=await fetch('/api/generate',{method:'POST',headers:{'Content-Type':'application/json','Authorization':'Bearer '+key},body:JSON.stringify({prompt,model})})
  const result=await response.json()
  if(!response.ok)throw new Error(result.error||'Unable to generate image.')
  const image=node('img');image.src='data:image/png;base64,'+result.image;image.alt='Generated image'
  dialog('Your generated image',result.model,null,null,image)
  const link=node('a','','Download image');link.href=image.src;link.download='generated-image.png';box.append(link)
 } catch(error) {dialog('Image generation unavailable',error.message||'Please try again later.')}
}
function updateImageModelLabel(value){
 if(path!=='/ai/image')return
 const button=q('main [data-kind=model],main button[aria-label=Model]')
 if(!button)return
 const label=all('span',button).find(n=>!n.children.length&&text(n))
 if(label)label.textContent=value
}
function showApiSettings() {
 dialog('API settings','Use your OpenAI API key and an image model your account can access. Usage is billed by your provider. The key stays in this browser tab and is sent to OpenAI through this site when you generate.')
 const form=node('form','api-settings')
 form.method='dialog'
 const keyLabel=node('label','','OpenAI API key')
 const key=node('input');key.type='password';key.autocomplete='off';key.placeholder='sk-…';key.value=sessionStorage.getItem('openai_key')||''
 keyLabel.append(key)
 const modelLabel=node('label','','Image model ID')
 const model=node('input');model.placeholder='gpt-image-1';model.value=sessionStorage.getItem('openai_model')||'gpt-image-1'
 modelLabel.append(model)
 const status=node('p','api-status')
 const actions=node('div','api-actions')
 const save=node('button','','Save for this tab');save.type='submit'
 const clear=node('button','','Remove key');clear.type='button';clear.onclick=()=>{sessionStorage.removeItem('openai_key');key.value='';status.textContent='Key removed.'}
 actions.append(save,clear);form.append(keyLabel,modelLabel,status,actions);box.append(form)
 form.onsubmit=e=>{e.preventDefault();e.stopPropagation();if(!/^sk-[A-Za-z0-9_-]{12,297}$/.test(key.value.trim())||!/^[A-Za-z0-9][A-Za-z0-9._-]{0,99}$/.test(model.value.trim())){status.textContent='Enter an OpenAI API key and a valid model ID.';return}sessionStorage.setItem('openai_key',key.value.trim());sessionStorage.setItem('openai_model',model.value.trim());updateImageModelLabel(model.value.trim());box.close()}
}
for(const button of all('button')) if(text(button)==='Get started'){
 button.textContent='API key';button.setAttribute('aria-label','API key settings');button.onclick=e=>{e.preventDefault();e.stopPropagation();showApiSettings()}
}
function removeAccountAndBilling() {
 q('#header-promotion')?.remove()
 for(const element of all('a[href],button')) {
  const label=text(element).replace(/\s+/g,' ').trim()
  const url=element.getAttribute('href')||''
  if(/^\/(?:auth|pricing)(?:[/?#]|$)/.test(url)||/^(?:get started|log ?in|sign (?:in|up)|pricing|subscribe|get (?:basic|plus|ultra|christmas)|get up to 70% off)$/i.test(label))element.remove()
 }
 for(const e of all('h3')) if(/christmas sale/i.test(text(e))) e.parentElement?.parentElement?.parentElement?.parentElement?.remove()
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
async function options(b,kind){
 closeChoices()
 const el=await fragment('options/'+kind)
 if(!el)return simpleChoices(b,values[kind],v=>setValue(b,v,/.+/))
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
  if(value)setValue(b,value,pattern)
 }
 positionPanel(b,el)
}
all('[contenteditable=true]').forEach(editor=>{
 const hint=q('[data-prompt-placeholder]',editor.parentElement)
 editor.addEventListener('input',()=>{
  hint?.classList.toggle('rep-hidden',!!text(editor))
  for(const b of all('main button[disabled]'))if(/^Generate/.test(text(b)))b.disabled=false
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
 input.type='file';input.accept='image/*,video/*,audio/*'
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
  const clear=node('button','','×');clear.onclick=e=>{e.stopPropagation();preview.remove()}
  preview.append(clear)
  b.after(preview)
 }
 input.click()
}
function step(b,up){
 const group=b.parentElement,span=q('span',group)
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
 if(label==='Close promotion')return hidePromo()
 if(label==='Pop the gifts'){b.animate([{transform:'translateY(0)'},{transform:'translateY(-20px) rotate(-5deg)'},{transform:'translateY(0)'}],{duration:480});return}
 if(b.closest('#header-promotion')||/Get up to|Get your discount|Get a discount/.test(value))return go('/pricing')
 if(b.closest('#header')&&value==='More')return showSearch()
 if((/^Generate/i.test(value)||label==='Generate'||label==='Send message')&&path==='/ai/image')return generateImage()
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
 if((b.dataset.kind==='model'||label==='Model')&&path==='/ai/image')return simpleChoices(b,['gpt-image-1','gpt-image-1.5','gpt-image-1-mini','Enter another model ID'],v=>{if(v==='Enter another model ID')return showApiSettings();sessionStorage.setItem('openai_model',v);updateImageModelLabel(v)})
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
 for(const el of all('main span,main div,main h2,main h3')){
  if(!el.children.length&&['Seedance 2.5','Nano Banana 3','GPT Image 2','Seed Audio 1.0'].includes(text(el)))el.textContent=next
 }
}
applyModelQuery()
updateImageModelLabel(sessionStorage.getItem('openai_model')||'gpt-image-1')
