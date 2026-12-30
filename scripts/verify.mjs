// Explicit deployment smoke check: public reads only. No credentials or local notes.
import assert from 'node:assert/strict'
import {validSnapshot,validDay} from '../public/engine.mjs'
const url=new URL(process.argv[2]||'http://127.0.0.1:18763/')
if(!['https:','http:'].includes(url.protocol))throw Error('Pass an http(s) URL')
async function get(path){
  const start=performance.now()
  const r=await fetch(new URL(path,url),{signal:AbortSignal.timeout(14000),cache:'no-store'})
  const text=await r.text()
  console.log(path,r.status,Math.round(performance.now()-start)+' ms')
  assert.equal(r.status,200,'Check '+path)
  return {r,text}
}
const load=async path=>JSON.parse((await get(path)).text)
const home=await get('/')
assert(home.text.includes('转债雷达'))
const [snap,index]=await Promise.all([load('/feed/latest.json'),load('/feed/index.json')])
assert(validSnapshot(snap))
assert(validDay(index.dates[0]))
const history=await load('/feed/history/'+index.dates[0]+'.json')
assert(validSnapshot(history)&&history.day===index.dates[0])
console.log('Archive',snap.fetched,snap.bonds.length,'bonds',snap.news.length,'notices',index.dates.length,'days',snap.bonds.filter(b=>b.flow!=null).length,'flows')
const {r,text}=await get('/.netlify/functions/refresh')
const data=JSON.parse(text)
assert(validSnapshot(data)&&data.bonds.length>=snap.bonds.length*.95)
assert.match(r.headers.get('cache-control')||'',/no-store/i)
assert.equal(r.headers.get('x-content-type-options'),'nosniff')
console.log('Live',data.fetched,data.bonds.length,'bonds',data.news.length,'notices')
console.log('Flow coverage',data.bonds.filter(b=>b.flow!=null).length+'/'+data.bonds.length,'same-day carry',data.bonds.filter(b=>b.flowAsOf).length)
assert(data.bonds.every(b=>!b.flowAsOf||(data.tradingDay&&b.flowAsOf.startsWith(data.day)&&b.flowAsOf<=data.fetched)))
console.log('Sources',data.sources)
if(!data.news.length||!data.bonds.some(b=>b.flow!=null))console.warn('Some sources are unavailable. Check data timestamps and field coverage.')

