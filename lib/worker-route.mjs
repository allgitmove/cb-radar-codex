const policy={
  'X-Content-Type-Options':'nosniff',
  'Referrer-Policy':'no-referrer',
  'Permissions-Policy':'camera=(), microphone=(), geolocation=()',
  'Content-Security-Policy':"default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; object-src 'none'; base-uri 'none'; form-action 'none'"
}
const mime={html:'text/html',css:'text/css',mjs:'text/javascript',svg:'image/svg+xml',json:'application/json'}
function reply(request,text,type,status=200){
  return new Response(request.method==='HEAD'?null:text,{status,headers:{...policy,'Content-Type':type+'; charset=utf-8','Cache-Control':'no-store'}})
}
async function readFeed(file){
  const packaged=resources['/data/'+file]
  try{
    const upstream=await fetch(feedOrigin+file,{
      headers:{'Accept':'application/json, text/plain','User-Agent':'CBRadar-Web/1.0'},
      signal:AbortSignal.timeout(3700),redirect:'error'
    })
    if(!upstream.ok)throw Error()
    const raw=await upstream.text(),parsed=JSON.parse(raw)
    if(file==='index.json'?(!Array.isArray(parsed.dates)||!parsed.dates.every(validDay)):!validSnapshot(parsed))throw Error()
    if(file.startsWith('history/') && file!=='history/'+parsed.day+'.json')throw Error()
    if(packaged){
      const saved=JSON.parse(packaged)
      if(saved.fetched>parsed.fetched || (saved.fetched===parsed.fetched && saved.bonds && saved.bonds.filter(b=>b.flow!=null).length>parsed.bonds.filter(b=>b.flow!=null).length))return packaged
    }
    return raw
  }catch{
    return file.startsWith('history/')?packaged:null
  }
}
// Publish only live prices. A missing flow may use an explicitly timestamped same-session value.
const refreshRadar=handlerFor(async()=>{
  const [live,raw]=await Promise.all([collect(),readFeed('latest.json')])
  const base=JSON.parse(raw||resources['/data/latest.json'])
  if(live.bonds.length<base.bonds.length*.95 || live.fetched<base.fetched)throw Error('Market coverage incomplete')
  const merged=fuse(live,base)
  return {...live,bonds:merged.bonds}
})
export default {async fetch(request){
  const url=new URL(request.url)
  const route=url.pathname==='/'?'/index.html':url.pathname
  if(!['GET','HEAD'].includes(request.method))return reply(request,'Method not allowed','text/plain',405)
  if(route==='/.netlify/functions/refresh'){
    if(request.headers.get('Sec-Fetch-Site')==='cross-site')return reply(request,'{}',mime.json,403)
    return refreshRadar(request)
  }
  const feed=route.match(/^\/feed\/(latest\.json|index\.json|history\/\d{4}-\d{2}-\d{2}\.json)$/)
  if(feed){
    const body=await readFeed(feed[1])
    return body?reply(request,body,mime.json):reply(request,'{}',mime.json,503)
  }
  if(!Object.hasOwn(resources,route))return reply(request,'Not found','text/plain',404)
  return reply(request,resources[route],mime[route.split('.').at(-1)])
}}

