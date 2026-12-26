{
 const doc=document.documentElement
 const [path,params]=doc.dataset.route.split('?')
 const query=location.search||(params?'?'+params:'')
 const mobile=matchMedia('(max-width:767px)')
 const desktopPath=path+query
 const mobilePath='/mobile/'+path.slice(1).replaceAll('/','_')+query
 if(doc.dataset.mobileView){
  if(mobile.matches)history.replaceState(null,'',desktopPath)
  else location.replace(desktopPath)
 }else if(mobile.matches && !query.includes('billing=monthly'))location.replace(mobilePath)
 mobile.addEventListener('change',()=>location.replace(mobile.matches?mobilePath:desktopPath))
}
