// Local QuickTime export. Keep the encoded video samples, timing, edits and rotation.
// Copy only the video chunks so the provider's sound is absent even from the payload.
const tag=s=>new TextEncoder().encode(s)
const str=b=>String.fromCharCode(...b)
const view=b=>new DataView(b.buffer,b.byteOffset,b.byteLength)
const u32=(b,i)=>view(b).getUint32(i)
const ints=(...values)=>{
 const a=new Uint8Array(4*values.length)
 values.forEach((v,i)=>view(a).setUint32(i*4,v))
 return a
}
const join=(...parts)=>{
 const out=new Uint8Array(parts.reduce((n,b)=>n+b.length,0))
 let pos=0
 for(const part of parts){out.set(part,pos);pos+=part.length}
 return out
}
const box=(name,...parts)=>join(ints(8+parts.reduce((n,b)=>n+b.length,0)),tag(name),...parts)
const full=(name,...parts)=>box(name,ints(0),...parts)
function check(ok){if(!ok)throw Error('Unsupported or incomplete media.')}
function boxes(b,start=0){
 const entries=[]
 for(let i=start;i<b.length;){
  const size=u32(b,i)||b.length-i
  check(size>=8&&i+size<=b.length&&entries.length<10000)
  entries.push({name:str(b.subarray(i+4,i+8)),bytes:b.subarray(i,i+size),offset:i})
  i+=size
 }
 return entries
}
const child=(b,name)=>boxes(b,8).find(x=>x.name===name)?.bytes
const kind=track=>str(child(child(track,'mdia'),'hdlr').subarray(16,20))

async function pcm(file){
 const raw=await file.arrayBuffer(),bytes=new Uint8Array(raw),d=view(bytes)
 // Preserve every sample of ordinary mono/stereo 16-bit PCM WAV recordings.
 if(str(bytes.subarray(0,4))==='RIFF'&&str(bytes.subarray(8,12))==='WAVE'){
  let channels,rate
  for(let i=12;i+8<=bytes.length;){
   const name=str(bytes.subarray(i,i+4)),len=d.getUint32(i+4,true)
   check(i+8+len<=bytes.length)
   if(name==='fmt '&&len>=16&&d.getUint16(i+8,true)===1&&d.getUint16(i+22,true)===16){
    channels=d.getUint16(i+10,true);rate=d.getUint32(i+12,true)
   }
   if(name==='data'&&[1,2].includes(channels)&&rate>=8000&&rate<=65535)
    return {channels,rate,data:bytes.subarray(i+8,i+8+len)}
   i+=8+len+(len&1)
  }
 }
 const decoded=await new OfflineAudioContext(2,1,48000).decodeAudioData(raw)
 const channels=decoded.numberOfChannels,rate=decoded.sampleRate
 check(channels<=2&&decoded.duration<=30.05)
 const samples=new Int16Array(decoded.length*channels)
 for(let c=0;c<channels;c++){
  const plane=decoded.getChannelData(c)
  for(let i=0;i<plane.length;i++)samples[i*channels+c]=Math.max(-32768,Math.min(32767,Math.round(plane[i]*32768)))
 }
 return {channels,rate,data:new Uint8Array(samples.buffer)}
}

function soundTrack(id,offset,ticks,{data,channels,rate}){
 const stride=channels*2,frames=data.length/stride
 check(frames>0&&Number.isInteger(frames))
 const unity=ints(65536,0,0,0,65536,0,0,0,0x40000000)
 const tkhd=box('tkhd',ints(7,0,0,id,0,ticks,0,0,0,0x01000000),unity,ints(0,0))
 const mdhd=full('mdhd',ints(0,0,rate,frames,0))
 const hdlr=full('hdlr',ints(0),tag('soun'),ints(0,0,0),tag('Original audio\0'))
 const dinf=box('dinf',full('dref',ints(1),box('url ',ints(1))))
 const entry=box('sowt',ints(0,1,0,0,channels*65536+16,0,rate*65536))
 const stbl=box('stbl',full('stsd',ints(1),entry),full('stts',ints(1,frames,1)),
  full('stsc',ints(1,1,frames,1)),full('stsz',ints(stride,frames)),full('stco',ints(1,offset)))
 return box('trak',tkhd,box('mdia',mdhd,hdlr,box('minf',full('smhd',ints(0)),dinf,stbl)))
}

export async function originalAudioMovie(movie,file){
 check(movie.size<512*1024*1024)
 const top=boxes(new Uint8Array(await movie.arrayBuffer()))
 const moov=top.find(x=>x.name==='moov')?.bytes
 check(moov&&!child(moov,'mvex'))
 const mvhd=child(moov,'mvhd'),track=boxes(moov,8).find(x=>x.name==='trak'&&kind(x.bytes)==='vide')?.bytes
 check(track&&mvhd&&mvhd[8]===0)
 const tkhd=child(track,'tkhd'),scale=u32(mvhd,20)
 check(tkhd[8]===0&&scale>0)
 const duration=u32(tkhd,28),audioId=u32(tkhd,20)+1
 const audio=await pcm(file),ticks=Math.round(audio.data.length*scale/(2*audio.channels*audio.rate))
 if(ticks>duration+scale*0.08||duration-ticks>scale*4)
  throw Error('The video and recording lengths do not match. No audio was trimmed.')
 view(mvhd).setUint32(24,Math.max(ticks,duration))
 view(mvhd).setUint32(mvhd.length-4,audioId+1)
 const table=child(child(child(track,'mdia'),'minf'),'stbl')
 const stsc=child(table,'stsc'),stsz=child(table,'stsz'),stco=child(table,'stco')
 check(stsc&&stsz&&stco&&u32(stsc,16)===1)
 const count=u32(stco,12),runs=u32(stsc,12),fixed=u32(stsz,12),samples=u32(stsz,16)
 check(count>0&&count<=100000&&runs<=count&&samples<=1000000)
 const brand=box('ftyp',tag('qt  '),ints(0),tag('qt  '))
 const chunks=[],payload=top.filter(x=>x.name==='mdat')
 let next=brand.length+8,run=0,sample=0
 for(let i=0;i<count;i++){
  if(run+1<runs&&u32(stsc,16+12*(run+1))===i+1)run++
  const n=u32(stsc,20+12*run),pos=u32(stco,16+4*i)
  check(n>0&&sample+n<=samples)
  let length=n*fixed
  if(!fixed)for(let j=0;j<n;j++)length+=u32(stsz,20+4*(sample+j))
  check(payload.some(x=>pos>=x.offset+8&&pos+length<=x.offset+x.bytes.length))
  chunks.push(movie.slice(pos,pos+length))
  view(stco).setUint32(16+4*i,next)
  next+=length;sample+=n
  check(next<=movie.size+brand.length+8)
 }
 check(sample===samples)
 const index=box('moov',mvhd,track,soundTrack(audioId,next,ticks,audio))
 return new Blob([brand,ints(next-brand.length+audio.data.length),tag('mdat'),...chunks,audio.data,index],{type:'video/quicktime'})
}
