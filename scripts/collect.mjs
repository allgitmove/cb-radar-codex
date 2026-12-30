import {collect,announcementPage,normalizeNews,dailyFlow,resolveNewsSymbols} from '../lib/market.mjs'
import {days} from '../public/engine.mjs'
const snapshot=await collect()
if(process.argv.includes('--archive')){
  const {day,bonds,tradingDay}=snapshot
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
  const missing=bonds.filter(b=>b.flow===null&&b.amount_wan>0)
  if(tradingDay && missing.length && await dailyFlow(missing[0],tradingDay).catch(()=>null)){
    const queue=missing.slice()
    await Promise.all(Array.from({length:4},async()=>{
      while(queue.length){
        const b=queue.shift()
        const data=await dailyFlow(b,tradingDay).catch(()=>null)
        if(data)Object.assign(b,data,{flowDaily:true})
        await new Promise(done=>setTimeout(done,180))
      }
    }))
  }
}
if(process.argv.includes('--base')){
  const {readFileSync}=await import('node:fs')
  const {fuse}=await import('../public/engine.mjs')
  const previous=JSON.parse(readFileSync(process.argv[process.argv.indexOf('--base')+1],'utf8'))
  Object.assign(snapshot,fuse(snapshot,previous))
}
process.stdout.write(JSON.stringify(snapshot))


