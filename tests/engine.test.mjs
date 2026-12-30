import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {BUILTINS,num,cnTime,escapeHTML,cleanRule,parseBackup,validSnapshot,rankRows,derive,indexNews,exportCSV,fuse,classify,termText} from '../public/engine.mjs'
import {parseAdjust,terms,normalizeNews} from '../lib/market.mjs'
import {handlerFor} from '../netlify/functions/refresh.mjs'
const day='2026-12-29'
const basic=()=>({code:'111111',name:'测试',stockCode:'600000',stockName:'测试正股',price:110,change:1,premium:12,remaining:6,issue:8,rating:'AA',maturity:'2030-01-01',convert:'2025-01-01',amount_wan:6600,turnover:null,pb:1.1,holders:{top:5,major:2},
  redeem:{status:'count',count:0,need:15,window:30},adjust:{status:'count',count:0,need:15,window:30}})
const make=(changes={},note={},events=[],mode='major')=>derive({...basic(),...changes},day,mode,note,events)
test('blank values differ from 0 and dates use China time',()=>{
 for(const x of ['',null,'-',undefined,'member',NaN,Infinity,false,'  '])assert.equal(num(x),null)
 assert.equal(num('0'),0)
 assert.equal(cnTime('2026-12-28T16:00:00Z').slice(0,10),day)
})
test('term parsing covers Chinese, digits and different conditions',()=>{
 assert.deepEqual(parseAdjust('任意连续二十个交易日中至少有十个交易日'),{need:10,window:20})
 assert.deepEqual(parseAdjust('连续 30 个交易日内 20 个交易日'),{need:20,window:30})
 assert.equal(parseAdjust('不明').assumed,true)
 const t=(r,a,date='2026-01-01')=>terms(r,a,{},date,day)
 assert.equal(termText(t().redeem),'暂缺')
 assert.equal(t(null,null,'2027-01-01').redeem.status,'before')
 assert.equal(t({redeem_flag:'Y',redeem_real_days:0}).redeem.status,'called')
 assert.equal(t({redeem_flag:'N'}).redeem.status,'paused')
 assert.equal(t({redeem_real_days:0}).redeem.status,'count')
 assert.equal(t({redeem_real_days:10,redeem_remain_days:0}).redeem.status,'met')
 assert.equal(t(null,{adjust_remain_days:-1,drdays:30}).adjust.cool,30)
 assert.equal(t(null,{adjust_remain_days:-1,drdays:-2}).adjust.status,'unknown')
 assert.equal(t(null,{adjust_remain_days:0}).adjust.status,'met')
 assert.equal(t(null,{adjust_remain_days:5}).adjust.count,10)
})
test('two free float modes, manual bounds, no substitution when missing',()=>{
 assert.equal(make().free,4)
 assert.equal(make({}, {}, [],'top').free,1)
 assert.equal(make({remaining:1}).free,0)
 assert.equal(make({holders:null}).free,null)
 assert.equal(make({}, {manual:0}).free,0)
 assert.equal(make({}, {manual:9}).free,4)
 assert.equal(make().turnover,10)
 assert.equal(make().dual,122)
})
test('risk thresholds and unknowns',()=>{
 const r=n=>make({redeem:{status:'count',count:n,need:15}})
 assert.equal(r(10).level,'high');assert.equal(r(5).level,'medium');assert.equal(r(4).level,'safe')
 assert.equal(make({redeem:{status:'unknown'}}).level,'unknown')
 assert.equal(make({maturity:'2027-01-04',price:115}).level,'high')
 assert.equal(make({maturity:'2027-01-04',price:114}).level,'medium')
 assert.equal(make({stockName:'*ST样本'}).high,true)
 for(const c of [{price:130,premium:30},{premium:80},{price:200}])assert.equal(make(c).level,'medium')
 for(const c of [{rating:'A-'},{rating:'BBB+'},{price:89}])assert.equal(make(c).high,true)
 assert.equal(make({pb:.9,adjust:{status:'count',count:3}}).level,'low')
 assert.equal(make({turnover:150},{manual:2.99}).level,'low')
 assert.equal(make({price:43,rating:'CC'}).riskScore,100)
})
test('priority and weighted modes rank full pool before cut, average ties and reject missing thresholds',()=>{
 const data=Array.from({length:302},(_,n)=>({code:String(n),price:n,amount_wan:302-n}))
 assert.equal(rankRows(data,BUILTINS.amount).length,50)
 const rule={...BUILTINS.amount,sort:[{key:'price',dir:'desc',weight:2}]}
 assert.equal(rankRows(data,rule)[0].price,301)
 const keys=[...rule.sort,{key:'amount_wan',dir:'asc',weight:1}]
 const rows=[{code:'1',price:1,amount_wan:2},{code:'2',price:1,amount_wan:1},{code:'3',price:2,amount_wan:0},{code:'4',price:null,amount_wan:null}]
 assert.deepEqual(rankRows(rows,{...rule,sort:keys}).map(x=>x.code),['3','2','1','4'])
 const scores=rankRows(rows,{...rule,sort:keys,mode:'weighted'}).map(b=>b.score)
 assert.equal(scores[0],100);assert.equal(scores.at(-1),null);assert(Math.abs(scores[1]-100/3)<1e-7)
 const filtered=rankRows(rows,{...rule,filters:[{key:'price',op:'<=',value:1}]})
 assert.equal(filtered.length,2)
 for(const key of ['st','high','called','cooling'])assert.equal(rankRows([{[key]:true}],{...rule,exclude:[key]}).length,0)
})
test('stock-only events, deduplication, ten calendar days, negative phrasing',()=>{
 const n={art_code:'AN123456',title:'关于不提前赎回的公告',display_time:'2026-12-20 18:00:00',codes:[{stock_code:'600000'}]}
 const list=normalizeNews([n,n],[basic(),{...basic(),code:'111112'}])
 assert.deepEqual(list[0].codes,['111111','111112'])
 assert.equal(list.length,1)
 assert.equal(indexNews(list,day).size,2)
 assert.equal(indexNews(list,'2026-12-30').size,0)
 assert.equal(make({}, {},list).redeem.status,'paused')
 assert.equal(classify('股东承诺不减持').level,'info')
 assert.equal(classify('关于预计满足赎回条件的提示性公告').type,'预计强赎')
 assert.equal(classify('关于不向下修正转股价格').type,'暂不下修')
 assert.equal(make({}, {},[{type:'强赎公告',level:'high',title:'提前赎回'}]).called,true)
})
test('same-day merge keeps timestamped missing flows, no stale flows or old assumptions across days',()=>{
 const snap=b=>({version:1,bonds:[b],day,tradingDay:day,news:[],fetched:day+' 14:00:00'})
 const old=snap({...basic(),flow:13,flowPct:10})
 const fresh=snap({...basic(),remaining:3,holders:null,flow:null,redeem:{status:'unknown'}})
 const merged=fuse(fresh,old).bonds[0]
 assert.equal(merged.flow,13);assert.equal(merged.flowAsOf,old.fetched)
 assert.equal(make(merged).free,1)
 assert.equal(merged.redeem.asOf,old.fetched)
 const next=fuse({...fresh,day:'2026-12-30'},old).bonds[0]
 assert.equal(next.flow,null);assert.equal(next.redeem.status,'unknown')
 assert.equal(fuse({...fresh,tradingDay:null},{...old,tradingDay:null}).bonds[0].flow,null)
})
test('flow rankings omit missing rows even if only some data exists, retaining genuine zeroes',()=>{
 const rows=[{...basic(),flow:null},{...basic(),flow:0},{...basic(),flow:-3}]
 assert.deepEqual(rankRows(rows,BUILTINS.flow).map(r=>r.flow),[0,-3])
 assert.equal(rankRows(rows,BUILTINS.all).length,3)
})
test('escape text, CSV formula defense and validated imports',()=>{
 assert.equal(escapeHTML('<a "x">&'), '&lt;a &quot;x&quot;&gt;&amp;')
 const csv=exportCSV([make({}, {text:'=1+1',tags:['++x']})])
 assert(csv.startsWith('\uFEFF'));assert(csv.includes("'=1+1"));assert(csv.includes("'++x"))
 assert.throws(()=>parseBackup({notes:{},rules:[]}))
 assert.throws(()=>parseBackup({schema:'cb-radar/1',notes:{oops:{}},rules:[]}))
 assert.equal(cleanRule({...BUILTINS.amount,sort:[{key:'__proto__',dir:'asc',weight:1}]}),null)
})
test('serverless single-flight, 15s cache, response policy and safe errors',async()=>{
 let calls=0,time=1
 const handler=handlerFor(async()=>({i:++calls}),()=>time)
 const req={method:'GET'}
 const [a,b]=await Promise.all([handler(req),handler(req)])
 assert.equal(calls,1);assert.equal(a.status,200);assert.equal(await a.text(),await b.text())
 assert.equal(a.headers.get('cache-control'),'no-store');assert.equal(a.headers.get('x-content-type-options'),'nosniff')
 time+=14999;await handler(req);assert.equal(calls,1)
 time+=1;await handler(req);assert.equal(calls,2)
 assert.equal((await handler({method:'POST'})).status,405)
 const fail=await handlerFor(async()=>{throw Error('private details')})(req)
 assert.equal(fail.status,503);assert(!(await fail.text()).includes('private details'))
})
test('packaged snapshot integrity, uniqueness and money ordering',()=>{
 const s=JSON.parse(readFileSync(new URL('../public/data/latest.json',import.meta.url)))
 assert(validSnapshot(s));assert(s.bonds.length>100)
 assert.equal(s.bonds.length,new Set(s.bonds.map(b=>b.code)).size)
 assert(s.bonds.every((b,i)=>!i||s.bonds[i-1].amount_wan>=b.amount_wan))
 assert.equal(new Set(s.news.map(n=>n.id)).size,s.news.length)
})


test('bond-first notices select the stock for the announcement page',()=>{
 const news=normalizeNews([{art_code:'AN123123',title:'公告',display_time:day,codes:[{stock_code:'111111'},{stock_code:'600000'}]}],[basic()])
 assert.equal(news[0].symbol,'600000')
 assert.equal(rankRows([basic()],BUILTINS.flow).length,0)
})
test('the collector uses partial Eastmoney flows, refuses an incomplete universe and fails closed when offline',async()=>{
 const {collect}=await import('../lib/market.mjs')
 const original=globalThis.fetch
 const list=Array.from({length:160},(_,i)=>({code:String(113001+i),trade:'125',name:'样本转债',amount:100000000-i,changepercent:'5'}))
 try{
  globalThis.fetch=async url=>{
   const u=new URL(url),page=Number(u.searchParams.get('page')||u.searchParams.get('pn'))
   if(u.host.includes('push2.')&&page===1)return Response.json({data:{total:160,diff:list.slice(0,100).map(x=>({f12:x.code,f2:125,f3:5,f6:x.amount,f62:150000,f184:0.15,f229:4.2,f230:2.5}))}})
   if(u.host.startsWith('vip.stock.finance.sina'))return Response.json(list.slice((page-1)*80,page*80))
   throw Error('mock unavailable')
  }
  const s=await collect()
  assert.equal(s.bonds.length,160)
  assert.equal(s.bonds[0].amount_wan,10000);assert.equal(s.bonds[0].flow,15)
  assert.equal(s.bonds[0].stockChange,2.5)
  assert.equal(s.bonds[110].flow,null);assert.equal(s.bonds[110].redeem.status,'unknown')
  globalThis.fetch=async()=>{throw Error('offline')}
  await assert.rejects(collect(),/覆盖/)
 }finally{globalThis.fetch=original}
})

