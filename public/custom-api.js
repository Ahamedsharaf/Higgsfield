// This isolated worker can contact the user's HTTPS provider directly.
self.onmessage=async ({data:{endpoint,key,model,prompt,size}})=>{
  try {
    const url=new URL(endpoint)
    if(url.protocol!=='https:'||url.username||url.password) throw Error()
    const response=await fetch(url,{
      method:'POST',redirect:'error',credentials:'omit',referrerPolicy:'no-referrer',
      headers:{Authorization:'Bearer '+key,'Content-Type':'application/json'},
      body:JSON.stringify({model,prompt,n:1,size}),signal:AbortSignal.timeout(180000)
    })
    if(!response.ok)return postMessage({error:'Your endpoint returned HTTP '+response.status+'. Check the model, key and quota.'})
    const image=(await response.json()).data?.[0]?.b64_json
    if(typeof image!=='string'||image.length>25000000||!/^[a-zA-Z0-9+/=]+$/.test(image))
      return postMessage({error:'This endpoint must return a base64 image in data[0].b64_json.'})
    postMessage({image})
  } catch {
    postMessage({error:'Could not reach the endpoint. Check its HTTPS URL and browser cross-origin permissions.'})
  }
}
