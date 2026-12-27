import assert from 'node:assert/strict';
import {onRequestPost as upload} from './functions/api/upload.js';
import {onRequestPost as media} from './functions/api/youart-media.js';
const origin='https://studio.test',auth='Bearer ya_live_abcdefghijklmnop',bytes=new Uint8Array([0,255,171,17,42,99,0,128]);const old=globalThis.fetch;let calls=[];
try{
 globalThis.fetch=async(url,init)=>{calls.push({url,init});if(String(url).endsWith('/uploads'))return Response.json({upload_url:'https://uploads.youart.ai/object',upload_token:'test',headers:{'Content-Type':'image/png','If-None-Match':'*'}});if(String(url).endsWith('/complete'))return Response.json({file_url:'https://static.youart.ai/original.png'});return new Response(null,{status:200})};
 const req=new Request(origin+'/api/upload',{method:'POST',headers:{Origin:origin,Authorization:auth,'Content-Type':'image/png'},body:bytes});
 const result=await upload({request:req});assert.equal(result.status,200);assert.equal((await result.json()).url,'https://static.youart.ai/original.png');assert.equal(JSON.parse(calls[0].init.body).file_size,bytes.length);assert.deepEqual(calls[1].init.body,bytes);assert.equal(calls[1].init.headers['Content-Length'],String(bytes.length));assert.equal(calls[1].init.headers.Authorization,undefined);
 globalThis.fetch=async()=>new Response(bytes,{headers:{'Content-Type':'audio/mpeg'}});
 const url='https://static.youart.ai/audio.mp3';
 const audio=await media({request:new Request(origin+'/api/youart-media',{method:'POST',headers:{Origin:origin,'Content-Length':String(url.length)},body:url})});
 assert.equal(audio.status,200);assert.equal(audio.headers.get('Content-Type'),'audio/mpeg');assert.deepEqual(new Uint8Array(await audio.arrayBuffer()),bytes);
 console.log('Original reference bytes, signed upload, no key leakage and audio download passed.');
}finally{globalThis.fetch=old}
