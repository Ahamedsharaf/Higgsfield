import {readFileSync,statSync,readdirSync,existsSync,mkdirSync,linkSync,copyFileSync} from 'node:fs'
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
 copyFileSync(src,out)
}
console.log(Object.keys(routes).length+' views, '+files.length+' static files. Local media references verified.')
