// The key is sent only to the custom origin selected by the user.
import {apiRoot,compatible} from './compatible.js'
self.onmessage=async ({data})=>{
 try{
  const result=await compatible(apiRoot(data.endpoint),data.key,data)
  postMessage(result instanceof Response?{blob:await result.blob()}:result)
 }catch(error){
  postMessage({error:error instanceof TypeError?'Check the HTTPS URL and CORS access for this site.':error.message})
 }
}
