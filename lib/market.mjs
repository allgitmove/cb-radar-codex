import {cnTime,validDay,validCode,num,round,classify,days} from '../public/engine.mjs'

const UA='Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/132.0.0.0 Safari/537.36'
const dateOnly=v=>validDay(v?.slice?.(0,10))?v.slice(0,10):null
const clean=v=>typeof v==='string' && v && v!=='-'?v.trim():null
const positive=x=>num(x)>0?num(x):null
const wan=x=>num(x)!==null?round(num(x)/10000):null
const array=v=>Array.isArray(v)?v:[]
const settled=results=>results.map(r=>r.status==='fulfilled'?r.value:null)
const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms))
const mapBy=(rows,key)=>new Map((rows??[]).map(row=>[row[key],row]))
const dayNow=()=>cnTime().slice(0,10)
const bondCode=code=>/^(11[0138]|12[378])\d{3}$/.test(code)
const secid=code=>(code.startsWith('11')?'1.':'0.')+code

async function request(url, params, {referer='https://quote.eastmoney.com/',post=false,gb=false,ms=5400,raw=false}={}){
  const body=new URLSearchParams(params)
  const res=await fetch(url+(post?'':'?'+body),{
    method:post?'POST':'GET',signal:AbortSignal.timeout(Math.max(1,Math.floor(ms))),
    headers:{'User-Agent':UA,Referer:referer,Accept:'application/json, text/plain, */*',...(post?{'X-Requested-With':'XMLHttpRequest'}:{})},
    ...(post?{body}:{})
  })
  if(!res.ok)throw Error('status '+res.status)
  const text=new TextDecoder(gb?'gb18030':'utf-8').decode(await res.arrayBuffer())
  return raw?text:JSON.parse(text)
}
async function jsl(type){
  const data=await request('https://www.jisilu.cn/data/cbnew/'+type+'_list/',{rp:600},{post:true,referer:'https://www.jisilu.cn/data/cbnew/'})
  return array(data.rows).map(r=>r.cell).filter(c=>validCode(c?.bond_id)&&c.btype!=='E')
}
export function parseAdjust(text){
  const cn={'五':5,'十':10,'十二':12,'十四':14,'十五':15,'二十':20,'二十五':25,'三十':30,'四十':40,'六十':60}
  const matches=[...String(text??'').replace(/\s/g,'').matchAll(/([零一二三四五六七八九十百\d]+)个?(?:连续)?交易日/g)].map(m=>num(m[1])??cn[m[1]])
  if(matches.length>=2&&matches[0]>=matches[1]&&matches[1]>0)return {need:matches[1],window:matches[0]}
  return {need:15,window:30,assumed:true}
}
export function terms(r,a,m,convert,day){
  const redeem={status:'unknown',count:null,need:positive(r?.redeem_count_days)??15,window:positive(r?.redeem_total_days)??30,
    price:positive(r?.force_redeem_price)??positive(m?.REDEEM_TRIG_PRICE),recount:dateOnly(r?.recount_dt),last:dateOnly(r?.delist_dt),
    ratio:positive(r?.redeem_price_ratio?.replace?.('%','')),source:r?'集思录':null,assumed:!positive(r?.redeem_count_days)}
  const real=num(r?.redeem_real_days)
  if(r?.redeem_flag==='Y')redeem.status='called'
  else if(r?.redeem_flag==='N')redeem.status='paused'
  else if(convert && convert>day)redeem.status='before'
  else if(real!==null&&real>=0 && real<=redeem.window){
    redeem.count=real
    redeem.status=real>=redeem.need || num(r?.redeem_remain_days)===0?'met':'count'
  }
  const adjust={status:'unknown',count:null,...parseAdjust(a?.adjust_tc),price:positive(a?.threshold_value),
    ratio:positive(a?.adjust_price_ratio),source:a?'集思录':null}
  const left=num(a?.adjust_remain_days)
  if(left===-1&&positive(a?.drdays)){adjust.status='cooling';adjust.cool=positive(a.drdays)}
  else if(left!==null&&left>=0&&left<=adjust.need){
    adjust.count=adjust.need-left
    adjust.status=left===0?'met':'count'
  }
  return {redeem,adjust}
}
async function meta(day){
  const cols='SECURITY_CODE,SECUCODE,LISTING_DATE,SECURITY_NAME_ABBR,DELIST_DATE,CONVERT_STOCK_CODE,SECURITY_SHORT_NAME,TRANSFER_START_DATE,RATING,EXPIRE_DATE,ACTUAL_ISSUE_SCALE,VALUE_DATE'
  const quoteCols='f2~01~CONVERT_STOCK_CODE~STOCK_PRICE,f3~01~CONVERT_STOCK_CODE~STOCK_PCT,f235~10~SECURITY_CODE~TRANSFER_PRICE,f237~10~SECURITY_CODE~PREMIUM,f2~10~SECURITY_CODE~PRICE,f62~10~SECURITY_CODE~NET_IN,f6~10~SECURITY_CODE~AMOUNT,f8~10~SECURITY_CODE~TURNOVER,f3~10~SECURITY_CODE~CHANGE_RATE,f124~10~SECURITY_CODE~TICK,f184~10~SECURITY_CODE~FLOW_RATIO,f240~10~SECURITY_CODE~REDEEM_TRIG_PRICE,f23~01~CONVERT_STOCK_CODE~PBV_RATIO'
  const start=Date.now()
  const page=async p=>(await request('https://datacenter-web.eastmoney.com/api/data/v1/get',{
    reportName:'RPT_BOND_CB_LIST',columns:cols,quoteColumns:quoteCols,pageNumber:p,pageSize:500,sortColumns:'VALUE_DATE',
    sortTypes:-1,source:'WEB',client:'WEB',filter:"(EXPIRE_DATE>='"+day+"')"
  },{referer:'https://data.eastmoney.com/',ms:5400-(Date.now()-start)})).result
  const first=await page(1)
  if(!first?.data)throw Error('meta unavailable')
  const rest=await Promise.all(Array.from({length:Math.min(5,first.pages-1)},(_,i)=>page(i+2)))
  return [first,...rest].flatMap(x=>x.data).filter(x=>bondCode(x.SECURITY_CODE) && dateOnly(x.LISTING_DATE) && x.LISTING_DATE.slice(0,10)<=day && (!x.DELIST_DATE|| x.DELIST_DATE.slice(0,10)>day))
}
async function east(){
  const start=Date.now()
  const page=async (p,offset=0)=>{
    const host=(p+offset)%2?'push2':'82.push2'
    const budget=6500-(Date.now()-start)
    if(budget<100)throw Error('deadline')
    try{
      const obj=await request('https://'+host+'.eastmoney.com/api/qt/clist/get',{
        pn:p,pz:100,po:1,np:1,ut:'bd1d9ddb04089700cf9c27f6f7426281',fltt:2,invt:2,fid:'f6',fs:'b:MK0354',
        fields:'f2,f3,f5,f6,f8,f12,f13,f14,f20,f62,f184,f227,f229,f230,f232,f234,f235,f236,f237,f124'
      },{ms:Math.min(budget,offset?3300:2550)})
      if(!obj?.data?.diff)throw Error('empty page')
      return obj.data
    }catch(err){if(!offset)return page(p,1);throw err}
  }
  const first=await page(1)
  const rest=await Promise.allSettled(Array.from({length:Math.max(0,Math.min(10,Math.ceil(first.total/100)-1))},async(_,i)=>{
    await sleep((i+1)*180);return page(i+2)
  }))
  const rows=[first,...settled(rest).filter(Boolean)].flatMap(x=>array(x.diff))
  return {rows,complete:mapBy(rows,'f12').size>=first.total,total:first.total}
}
async function sina(){
  const start=Date.now()
  const page=async p=>{
    const data=await request('https://vip.stock.finance.sina.com.cn/quotes_service/api/json_v2.php/Market_Center.getHQNodeDataSimple',
      {page:p,num:80,sort:'amount',asc:0,node:'hskzz_z'},{referer:'https://finance.sina.com.cn/',gb:true,ms:4800-(Date.now()-start)})
    if(!Array.isArray(data))throw Error('invalid page')
    return data
  }
  const pages=settled(await Promise.allSettled([1,2,3,4,5].map(page)))
  for(let p=6;pages.at(-1)?.length===80 && p<=12;p++)pages.push(await page(p).catch(()=>null))
  const end=pages.findIndex(p=>p && p.length<80)
  return {rows:pages.filter(Boolean).flat(),complete:end>=0&&pages.slice(0,end).every(Boolean)}
}
async function tencent(stockCodes,ms){
  const ids=[...new Set(stockCodes.filter(validCode))].map(s=>(s.startsWith('6')?'sh':s.startsWith('0')||s.startsWith('3')?'sz':'bj')+s)
  const groups=Array.from({length:Math.ceil(ids.length/65)},(_,i)=>ids.slice(i*65,i*65+65))
  const results=await Promise.allSettled(groups.map(async batch=>{
    const str=await request('https://qt.gtimg.cn/q='+batch.join(','),{},{gb:true,raw:true,ms,referer:'https://gu.qq.com/'})
    return str.split(';').map(line=>line.split('~')).filter(a=>validCode(a[2])).map(a=>({code:a[2],name:a[1],price:positive(a[3]),change:num(a[32]),tick:a[30]?.slice(0,8)}))
  }))
  return mapBy(settled(results).filter(Boolean).flat(),'code')
}
export async function announcementPage(page=1,size=100){
  const data=await request('https://np-anotice-stock.eastmoney.com/api/security/ann',{sr:-1,page_size:size,page_index:page,ann_type:'KZZ',client_source:'web',f_node:0,s_node:0},{referer:'https://data.eastmoney.com/'})
  if(!Array.isArray(data?.data?.list))throw Error('no news')
  return data.data.list
}
export function normalizeNews(items,bonds){
  const fromStock=new Map()
  const bondIds=new Set(bonds.map(b=>b.code))
  const underlying=new Map(bonds.map(b=>[b.code,b.stockCode]))
  for(const b of bonds)if(validCode(b.stockCode)){
    if(!fromStock.has(b.stockCode))fromStock.set(b.stockCode,[])
    fromStock.get(b.stockCode).push(b.code)
  }
  const result=new Map()
  for(const item of items){
    const id=item.art_code,title=clean(item.title_ch)||clean(item.title)
    if(!/^AN\d+$/.test(id)||!title)continue
    const symbols=array(item.codes).map(c=>c.stock_code).filter(validCode)
    const exact=symbols.filter(c=>bondIds.has(c))
    const codes=[...new Set(exact.length?exact:symbols.flatMap(c=>fromStock.get(c)||[]))]
    const published=String(item.display_time||item.notice_date).slice(0,19)
    if(!dateOnly(published))continue
    result.set(id,{id,title,codes,published,date:dateOnly(item.notice_date),symbol:symbols.find(c=>/^[03689]/.test(c))||underlying.get(codes[0])||symbols[0]||null,...classify(title)})
  }
  return [...result.values()].sort((a,b)=>b.published.localeCompare(a.published))
}
async function recent(){
  const response=await Promise.allSettled([announcementPage(1,50),announcementPage(2,50)])
  return settled(response).filter(Boolean).flat()
}
function stockDay(stocks) {
  const ticks=[...stocks.values()].map(s=>s.tick).filter(t=>/^\d{8}$/.test(t))
  const t=ticks.sort()[Math.floor(ticks.length/2)]
  return t?t.slice(0,4)+'-'+t.slice(4,6)+'-'+t.slice(6):null
}
function tickDay(map){
  const ticks=[...map.values()].map(e=>positive(e.TICK??e.f124)).filter(t=>t>1e9&&t<1e10).sort((a,b)=>a-b)
  return ticks.length?cnTime(ticks[Math.floor(ticks.length/2)]*1000).slice(0,10):null
}
export async function collect(){
  const start=Date.now(),day=dayNow()
  const eastReq=east(),sinaReq=sina(),metaReq=meta(day),redeemReq=jsl('redeem'),adjustReq=jsl('adjust'),newsReq=recent()
  const stockReq=Promise.allSettled([metaReq,redeemReq,adjustReq]).then(results=>{
    const [m,r,a]=settled(results)
    const ids=[...(m??[]).map(e=>e.CONVERT_STOCK_CODE),...(r||a||[]).map(x=>x.stock_id)]
    return tencent(ids,Math.min(2800,7600-(Date.now()-start)))
  })
  const [em,sn,metadata,redeems,adjusts,items,stocks]=settled(await Promise.allSettled([eastReq,sinaReq,metaReq,redeemReq,adjustReq,newsReq,stockReq]))
  const E=mapBy(em?.rows,'f12'),S=mapBy(sn?.rows,'code'),M=mapBy(metadata,'SECURITY_CODE'),R=mapBy(redeems,'bond_id'),A=mapBy(adjusts,'bond_id')
  const tradingDay=tickDay(E)??tickDay(M)??stockDay(stocks??new Map())
  const bonds=[]
  for (const code of new Set([...E.keys(),...S.keys(),...M.keys()])){
    if(!bondCode(code))continue
    const e=E.get(code),s=S.get(code),m=M.get(code),r=R.get(code),a=A.get(code)
    if((!m&&!r&&!a&&!e&&!positive(s?.amount))||/定转|定0|退债/.test(s?.name||e?.f14||''))continue
    const price=positive(e?.f2)??positive(s?.trade)??positive(m?.PRICE)
    if(!price)continue
    const stockCode=m?.CONVERT_STOCK_CODE??r?.stock_id??a?.stock_id??(validCode(e?.f227)?e.f227:null)
    const q=stocks?.get(stockCode)
    const stockPrice=positive(e?.f229)??q?.price??positive(m?.STOCK_PRICE)??positive(r?.sprice)??positive(a?.sprice)
    const strike=positive(e?.f235)??positive(r?.convert_price)??positive(a?.convert_price)??positive(m?.TRANSFER_PRICE)
    const remaining=num(r?.curr_iss_amt)??num(a?.curr_iss_amt)
    const amount_wan=wan(e?.f6)??wan(s?.amount)??wan(m?.AMOUNT)
    const flow=wan(e?.f62)??wan(m?.NET_IN)
    const convert=dateOnly(m?.TRANSFER_START_DATE)??dateOnly(r?.convert_dt)
    const premium=num(e?.f237)??(strike&&stockPrice?round(price*strike/stockPrice-100,2):num(m?.PREMIUM)??num(a?.premium_rt))
    bonds.push({code,name:clean(e?.f14)??clean(s?.name)??m?.SECURITY_NAME_ABBR??r?.bond_nm??code,price,
      change:num(e?.f3)??num(s?.changepercent)??num(m?.CHANGE_RATE),stockName:q?.name??r?.stock_nm??a?.stock_nm??m?.SECURITY_SHORT_NAME??null,
      stockCode,stockPrice,stockChange:num(e?.f230)??q?.change??num(m?.STOCK_PCT),amount_wan,flow,flowPct:num(e?.f184)??num(m?.FLOW_RATIO)??(amount_wan>0&&flow!==null?round(100*flow/amount_wan,2):null),
      turnover:num(e?.f8)??num(m?.TURNOVER),strike,premium,remaining,issue:positive(m?.ACTUAL_ISSUE_SCALE)??positive(r?.orig_iss_amt),
      maturity:dateOnly(r?.maturity_dt)??dateOnly(a?.maturity_dt)??dateOnly(m?.EXPIRE_DATE),convert,listed:dateOnly(m?.LISTING_DATE),
      pb:num(a?.pb)??num(m?.PBV_RATIO),rating:clean(m?.RATING)?.replace(/sti$/i,'')??null,
      ...terms(r,a,m,convert,day)})
  }
  bonds.sort((a,b)=>(b.amount_wan??-1)-(a.amount_wan??-1)||a.code.localeCompare(b.code))
  const expected=metadata?.filter(m=>positive(m.PRICE)).length||redeems?.filter(r=>bondCode(r.bond_id)&&positive(r.price)).length||0
  if(bonds.length<100 || bonds.length<expected*0.97 || !(sn?.complete||em?.complete||expected>=100&&M.size>=100) || bonds.filter(b=>b.amount_wan!==null).length<bonds.length*.95)
    throw Error('未能核实全市场覆盖，保留原快照')
  const news=normalizeNews(items??[],bonds)
  await resolveNewsSymbols(news,7850-(Date.now()-start))
  return {version:1,day,tradingDay,fetched:cnTime(),bonds,news,elapsed:Date.now()-start,
    sources:{east:E.size,sina:S.size,meta:M.size,redeem:R.size,adjust:A.size,stocks:stocks?.size??0,announcements:news.length},
    quoteSource:em?.complete?'东方财富':E.size?'东财 + 新浪':sn?.complete?(M.size?'新浪 + 东财数据中心':'新浪'):'东财数据中心'}
}

// One small probe before enabling bulk daily-flow requests. Never carry yesterday's numbers into today.
export async function dailyFlow(b,marketDay){
  const response=await request('https://push2his.eastmoney.com/api/qt/stock/fflow/daykline/get',{
    lmt:2,klt:101,secid:secid(b.code),fields1:'f1,f2,f3,f7',fields2:'f51,f52,f53,f54,f55,f56,f57,f58,f59,f60,f61,f62,f63'
  },{ms:3200})
  const last=response?.data?.klines?.at(-1)?.split(',')
  return last?.[0]===marketDay && num(last[1])!==null ? {flow:wan(last[1]),flowPct:num(last[6])}:null
}


// Eastmoney's detail route expects a stock symbol. Bond-only releases can predate listing.
export async function resolveNewsSymbols(news,budget=1300){
  const codes=[...new Set(news.map(n=>n.symbol).filter(c=>/^1\d{5}$/.test(c)))]
  if(!codes.length || budget<100)return
  const metadata=await request('https://datacenter-web.eastmoney.com/api/data/v1/get',{
    reportName:'RPT_BOND_CB_LIST',columns:'SECURITY_CODE,CONVERT_STOCK_CODE',pageNumber:1,pageSize:500,
    filter:'(SECURITY_CODE in ("'+codes.join('","')+'"))',source:'WEB',client:'WEB'
  },{ms:Math.min(1300,budget),referer:'https://data.eastmoney.com/'}).catch(()=>null)
  const pairs=new Map(array(metadata?.result?.data).map(b=>[b.SECURITY_CODE,b.CONVERT_STOCK_CODE]))
  for(const n of news)if(validCode(pairs.get(n.symbol)))n.symbol=pairs.get(n.symbol)
}

