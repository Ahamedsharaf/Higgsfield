import {spawn} from 'node:child_process'
import {readFileSync,readdirSync} from 'node:fs'
import assert from 'node:assert/strict'
const port=Number(process.env.TEST_PORT || 4181)
const child=spawn(process.execPath,['server.mjs','--port',String(port),'--host','127.0.0.1'],{stdio:['ignore','pipe','inherit']})
const base='http://127.0.0.1:'+port
try {
 await new Promise((resolve,reject)=>{
  child.stdout.once('data',resolve)
  child.once('exit',code=>reject(new Error('Server exited with '+code)))
 })
 const routes=JSON.parse(readFileSync('public/routes.json','utf8'))
 const mobile=readdirSync('public/mobile').filter(f=>f.endsWith('.html')).map(f=>'/mobile/'+f.slice(0,-5))
 const paths=[...new Set([...Object.keys(routes),...Object.values(routes),...mobile])]
 const queue=[...paths]
 async function worker(){
  while(queue.length){
   const path=queue.pop()
   const result=await fetch(base+path)
   assert.equal(result.status,200,path)
   const view=routes[path]||path
   const expected=readFileSync('public'+(view==='/'?'/index':view)+'.html','utf8')
   assert.equal(await result.text()===expected,true,'Unexpected content for '+path)
   assert.match(expected,/<main\b/)
   assert.doesNotMatch(expected,/<script[^>]*src="https?:|<input[^>]*type="password"/i)
  }
 }
 await Promise.all(Array.from({length:5},worker))
 const movie=readdirSync('public/media').find(f=>f.endsWith('.mp4'))
 const chunk=await fetch(base+'/media/'+movie,{headers:{Range:'bytes=0-99'}})
 assert.equal(chunk.status,206)
 assert.equal((await chunk.arrayBuffer()).byteLength,100)
 assert.equal((await fetch(base+'/nonexistent-page')).status,404)
 console.log('Passed '+paths.length+' page requests including '+mobile.length+' mobile documents. Media seeking and missing-page checks passed.')
} finally {
 child.kill()
}
