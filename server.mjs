import http from 'node:http'
import fs from 'node:fs'
import path from 'node:path'
import {parseArgs} from 'node:util'
const {values}=parseArgs({options:{port:{type:'string',default:'3000'},host:{type:'string',default:'0.0.0.0'},strictPort:{type:'boolean'}}})
const root=path.resolve('public')
const mime={html:'text/html; charset=utf-8',js:'text/javascript',css:'text/css',json:'application/json',svg:'image/svg+xml',mp4:'video/mp4',webm:'video/webm',woff2:'font/woff2',woff:'font/woff',ttf:'font/ttf',jpg:'image/jpeg',ico:'image/x-icon'}
http.createServer((req,res)=>{
 try{
 const url=new URL(req.url,'http://localhost')
 let route=decodeURIComponent(url.pathname).replace(/\/$/,'')||'/index'
 if(url.search)route=JSON.parse(fs.readFileSync('public/routes.json'))[route+url.search]||route
 const base=path.resolve(root,'.'+route)
 if(!base.startsWith(root+path.sep)){res.writeHead(404);return res.end()}
 const file=fs.existsSync(base+'.html')?base+'.html':base
 if(!file.startsWith(root+path.sep)||!fs.existsSync(file)||!fs.statSync(file).isFile()){res.writeHead(404);return res.end('Page unavailable')}
 const ext=path.extname(file).slice(1),size=fs.statSync(file).size
 const headers={'Referrer-Policy':'no-referrer','X-Robots-Tag':'noindex, nofollow','Content-Type':mime[ext]||'image/'+ext,'Cache-Control':ext==='html'?'no-store':'no-cache','Accept-Ranges':'bytes','ETag':'"'+size+'-'+fs.statSync(file).mtimeMs+'"'}
 if(req.headers['if-none-match']===headers.ETag){res.writeHead(304);return res.end()}
 const range=req.headers.range?.match(/^bytes=(\d+)-(\d*)$/)
 const start=range?+range[1]:0,end=range?.[2]?Math.min(size-1,+range[2]):size-1
 if(start>end){res.writeHead(416);return res.end()}
 if(range)headers['Content-Range']='bytes '+start+'-'+end+'/'+size
 res.writeHead(range?206:200,{...headers,'Content-Length':end-start+1})
 if(req.method==='HEAD')return res.end()
 const stream=fs.createReadStream(file,{start,end})
 res.on('close',()=>stream.destroy());stream.pipe(res)
 }catch{res.writeHead(400);res.end()}
}).listen(+values.port,values.host,()=>console.log('Local preview on port '+values.port))
