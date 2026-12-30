import {collect,announcementPage,normalizeNews,resolveNewsSymbols} from '../lib/market.mjs'
import {days} from '../public/engine.mjs'
const snapshot=await collect()
if(process.argv.includes('--archive')){
  const {day,bonds}=snapshot
  const news=new Map(snapshot.news.map(n=>[n.id,n]))
  let complete=false
  for(let page=snapshot.news.length===100?2:1;page<=36;page++){
    const items=await announcementPage(page).catch(()=>null)
    if(!items)break
    const rows=normalizeNews(items,bonds)
    for(const n of rows)if(days(day,n.published.slice(0,10))<10)news.set(n.id,n)
    if(items.length<100 || rows.some(n=>days(day,n.published.slice(0,10))>=10)){complete=true;break}
    await new Promise(done=>setTimeout(done,100))
  }
  snapshot.news=[...news.values()].sort((a,b)=>b.published.localeCompare(a.published))
  await resolveNewsSymbols(snapshot.news)
  snapshot.newsSince=complete?new Date(Date.parse(day)-9*86400000).toISOString().slice(0,10):null
}
if(process.argv.includes('--base')){
  const {readFileSync}=await import('node:fs')
  const {fuse}=await import('../public/engine.mjs')
  const previous=JSON.parse(readFileSync(process.argv[process.argv.indexOf('--base')+1],'utf8'))
  Object.assign(snapshot,fuse(snapshot,previous))
}
process.stdout.write(JSON.stringify(snapshot))


