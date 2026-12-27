import {createHash} from 'node:crypto'
import {readFileSync,statSync,readdirSync,existsSync,mkdirSync,writeFileSync,copyFileSync} from 'node:fs'
import {join,dirname} from 'node:path'
const routes=JSON.parse(readFileSync('public/routes.json','utf8'))
const files=readdirSync('public',{recursive:true}).filter(n=>statSync(join('public',n)).isFile())
const known=new Set(files)
for(const [route,view] of Object.entries(routes)){
 const file=view==='/'?'index.html':view.slice(1)+'.html'
 if(!known.has(file))throw Error('Missing route '+route)
 const html=readFileSync('public/'+file,'utf8')
 if(!html.includes('data-route=')||!html.includes('<main')||/<input[^>]*type="password"|<(?:iframe|script)[^>]*src="https?:/i.test(html))throw Error('Unexpected markup in '+file)
}
// Preserve cascade order and keep the large shared sheets independently cacheable.
const sheets=new Map()
const bundles=new Map()
function bundleStyles(html){
 return html.replace(/(?:<link rel="stylesheet" href="\/media\/[a-f0-9]{18}\.css">){4,}/g,group=>{
  const links=group.match(/<link[^>]+>/g)
  let result='',batch=[]
  function flush(){
   const key=batch.join('')
   if(batch.length<4)result+=key
   else {
    if(!bundles.has(key)){
     const css=batch.map(link=>sheets.get(link)).join('\n')
     const hash=createHash('sha256').update(css).digest('hex').slice(0,18)
     const path='media/'+hash+'.css'
     mkdirSync('dist/media',{recursive:true})
     writeFileSync('dist/'+path,css)
     bundles.set(key,'<link rel="stylesheet" href="/'+path+'">')
    }
    result+=bundles.get(key)
   }
   batch=[]
  }
  for(const link of links){
   if(!sheets.has(link)){
    const path='public'+link.split('"')[3]
    const css=statSync(path).size<512*1024?readFileSync(path,'utf8'):''
    sheets.set(link,/@(?:import|namespace|charset)\b/i.test(css)?'':css)
   }
   if(sheets.get(link))batch.push(link)
   else {flush();result+=link}
  }
  flush()
  return result
 })
}
for(const file of files){
 const src=join('public',file),out=join('dist',file)
 if(statSync(src).size>25*1024*1024)throw Error(file+' exceeds the static asset limit')
 if(/\.(html|css)$/.test(file)){
  const contents=readFileSync(src,'utf8')
  for(const [,media] of contents.matchAll(/\/(media\/[a-f0-9]{18}\.[a-z0-9]+)/g)){
   if(!known.has(media))throw Error(file+' refers to '+media)
  }
 }
 mkdirSync(dirname(out),{recursive:true})
 if(/^(?:index|audio|ai\/(?:image|video)|mobile\/(?:audio|ai_(?:image|video)))\.html$/.test(file))
  writeFileSync(out,bundleStyles(readFileSync(src,'utf8')))
 else copyFileSync(src,out)
}
console.log(Object.keys(routes).length+' views, '+files.length+' static files. Local media references verified.')
