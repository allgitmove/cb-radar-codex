// Browser and collectors share the same units and ranking rules. No DOM or network.
export const num = v => (typeof v === 'number' || (typeof v === 'string' && v.trim() !== '')) && Number.isFinite(Number(v)) ? Number(v) : null
export const validCode = s => typeof s === 'string' && /^\d{6}$/.test(s)
export const validDay = s => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && Number.isFinite(Date.parse(s))
export const cnTime = (t=Date.now()) => new Date(new Date(t).getTime()+28800000).toISOString().slice(0,19).replace('T',' ')
export const days = (a,b) => validDay(a) && validDay(b) ? Math.round((Date.parse(a)-Date.parse(b))/86400000) : null
export const round = (x,k=4) => Number.isFinite(x) ? Number(x.toFixed(k)) : null
export const escapeHTML = s => String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))
export const METRICS = {
  amount_wan:'成交额（万）',price:'转债价格',change:'转债涨幅（%）',stockChange:'正股涨幅（%）',
  turnover:'换手率（%）',flow:'主力净流入（万）',flowPct:'净流入占比（%）',premium:'转股溢价率（%）',
  dual:'双低值',remaining:'剩余规模（亿）',free:'实际流通（亿）',toConvert:'距转股天数',toMaturity:'距到期天数',
  redeemDays:'强赎计数',adjustDays:'下修计数',riskScore:'风险分',stockPrice:'正股现价',pb:'正股市净率',issue:'发行规模（亿）'
}
export const EXCLUSIONS = {called:'已公告强赎',high:'高风险',st:'正股 ST',cooling:'暂不下修冷却期'}
const rule = (name,key,dir='desc',limit=50) => ({name,mode:'priority',limit,sort:[{key,dir,weight:1}],filters:[],exclude:[]})
export const BUILTINS = {
  amount:rule('成交额前 50','amount_wan'), low:rule('双低前 30','dual','asc',30),
  flow:rule('净流入前 50','flow'), gain:rule('涨幅前 50','change'),
  all:rule('全市场','amount_wan','desc',0)
}
export function cleanRule(r) {
  if(!r || !Array.isArray(r.sort) || !r.sort.length || !Array.isArray(r.filters) || !Array.isArray(r.exclude)) return null
  if(![0,20,30,50,100].includes(r.limit) || !['priority','weighted'].includes(r.mode)) return null
  if(r.sort.length>24 || r.filters.length>32 || r.sort.some(x=>!x||!Object.hasOwn(METRICS,x.key)||!['asc','desc'].includes(x.dir)||!(num(x.weight)>0 && num(x.weight)<=10000)))return null
  if(r.filters.some(x=>!x||!Object.hasOwn(METRICS,x.key)||!['>=','<=','>','<'].includes(x.op)||num(x.value)===null))return null
  return {name:String(r.name??'').trim().slice(0,40),mode:r.mode,limit:r.limit,
    sort:r.sort.map(({key,dir,weight})=>({key,dir,weight:num(weight)})),
    filters:r.filters.map(({key,op,value})=>({key,op,value:num(value)})),
    exclude:r.exclude.filter(k=>Object.hasOwn(EXCLUSIONS,k))}
}
export function cleanNote(n) {
  return {star:n?.star===true,tags:[...new Set((Array.isArray(n?.tags)?n.tags:[]).filter(t=>typeof t==='string').map(t=>t.trim().slice(0,20)).filter(Boolean))].slice(0,20),
    text:typeof n?.text==='string'?n.text.slice(0,5000):'',manual:num(n?.manual)>=0?num(n?.manual):null}
}
export const hasNote = n => Boolean(n && (n.star || n.tags?.length || n.text || num(n.manual)!==null))
export function parseBackup(obj){
  if(obj?.schema!=='cb-radar/1' || !obj.notes || typeof obj.notes!=='object' || Array.isArray(obj.notes) || !Array.isArray(obj.rules))throw Error('请选择本应用导出的 JSON 备份')
  const notes={}, rules=[]
  for(const [code,n] of Object.entries(obj.notes)){
    if(!validCode(code) || !n || typeof n!=='object')throw Error('标注格式错误')
    notes[code]=cleanNote(n)
  }
  for(const item of obj.rules){
    const r=cleanRule(item)
    if(!r?.name) throw Error('选债方案无效')
    rules.push(r)
  }
  return {notes,rules}
}
export function classify(title){
  const tests=[
    [/不(?:提前|行使.{0,6})?赎回|不行使.{0,8}赎回|取消.{0,8}赎回/,'暂不强赎','low'],
    [/退市风险|终止上市|破产|违约|无法偿付|评级下调|下调.{0,12}(评级|信用等级)|风险警示/,'信用与退市','high'],
    [/预计.{0,15}赎回|可能.{0,10}赎回|即将.{0,10}赎回/,'预计强赎','medium'],
    [/提前赎回|强制赎回|赎回实施|实施.{0,12}赎回|赎回.{0,6}(结果|最后|摘牌)|转债.{0,5}赎回提示/,'强赎公告','high'],
    [/到期兑付|到期赎回|即将到期/,'到期兑付','medium'],
    [/不(?:向下|下)修|不.{0,8}向下修正|不下调/,'暂不下修','low'],
    [/下修|向下修正|向下调整|下调.{0,8}转股价/,'下修动议','low'],
    [/(?<!不)减持/,'股东减持','medium'],
    [/异常波动|交易异动|严重异常|交易风险提示/,'交易异动','medium'],
    [/回售/,'回售提示','medium'],[/暂停转股|停止转股|暂停交易/,'暂停交易或转股','medium'],
    [/转股价格|开始转股|转股期/,'转股事项','low']
  ]
  const match=tests.find(([re])=>re.test(title))
  return match ? {type:match[1],level:match[2]} : {type:'其他公告',level:'info'}
}
export function indexNews(news,day){
  const map=new Map()
  for (const n of news??[]) {
    const age=days(day,n.published?.slice(0,10))
    if(age===null || age<0 || age>=10)continue
    for (const code of n.codes??[]) {
      if(!map.has(code))map.set(code,[])
      map.get(code).push(n)
    }
  }
  return map
}
export function evaluate(b) {
  const risks=[]
  const add=(level,label,reason)=>risks.push({level,label,reason})
  if(b.called) add('high','已公告强赎','有提前赎回记录，请查阅最新赎回及停止交易日期。')
  else if(b.redeem.status==='met')add('high','满足强赎','计数已满足条款，仍需留意发行人决定。')
  else if(b.redeemDays>=10)add('high','强赎临近','已计 '+b.redeemDays+' / '+b.redeem.need+' 天，注意触发条件。')
  else if(b.redeemDays>=5)add('medium','强赎观察','已有 '+b.redeemDays+' 个交易日达到强赎价。')
  if(b.toMaturity!==null && b.toMaturity<=180)add(b.price>=115?'high':'medium','临近到期','距到期 '+b.toMaturity+' 天，注意到期兑付价格与市价的差距。')
  if(b.st)add('high','正股 ST',b.stockName+' 带风险警示标记。')
  if(b.price>=130&&b.premium>=30)add('medium','双高','现价 ≥ 130 元且转股溢价率 ≥ 30%。')
  else if(b.premium>=80)add('medium','高溢价','转股溢价率 ≥ 80%。')
  else if(b.price>=200)add('medium','超高价','现价 ≥ 200 元。')
  if(/^(A-|[BCD])/i.test(b.rating||''))add('high','低评级','信用评级 '+b.rating+'，处于 A− 或以下。')
  if(b.price!==null&&b.price<90)add('high','低于 90 元','现价低于 90 元，关注偿付能力。')
  if(b.pb!==null&&b.pb<1&&b.adjustDays>0)add('low','破净受限','正股 PB 低于 1 且下修计数中，留意下修限制。')
  if(b.free!==null&&b.free<3&&b.turnover>=150)add('low','小盘高换手','估计流通低于 3 亿元，换手率达到 150% 或以上。')
  const news=b.events.filter(n=>['high','medium'].includes(n.level))
  if(news.length) add(news.some(n=>n.level==='high')?'high':'medium','公告提醒',news.map(n=>n.title).slice(0,3).join(' · '))
  const weight={high:65,medium:30,low:10}
  risks.sort((x,y)=>weight[y.level]-weight[x.level])
  const missing=[!b.rating,b.price===null,b.premium===null,!b.maturity,!b.stockName,b.redeem.status==='unknown',b.adjust.status==='unknown',b.free===null].some(Boolean)
  const level=risks[0]?.level??(missing?'unknown':'safe')
  const riskScore=level==='unknown'?null:Math.min(100,risks.reduce((s,x)=>s+weight[x.level],0))
  return {risks,riskScore,level,high:level==='high',missing}
}
export function derive(raw,day,mode,note,events=[]){
  const b={...raw,events,note:cleanNote(note),redeem:{...raw.redeem},adjust:{...raw.adjust}}
  b.toConvert=days(b.convert,day)
  b.toMaturity=days(b.maturity,day)
  b.st=/^(?:S?\*?ST|SST|退市)/i.test(b.stockName||'')
  const rEvent=events.find(n=>['强赎公告','暂不强赎'].includes(n.type))
  const aEvent=events.find(n=>['暂不下修','下修动议'].includes(n.type))
  if(rEvent && !['called','paused'].includes(b.redeem.status))b.redeem={...b.redeem,status:rEvent.type==='强赎公告'?'called':'paused',source:'公告标题'}
  if(aEvent?.type==='暂不下修'&&b.adjust.status!=='cooling')b.adjust={...b.adjust,status:'cooling',source:'公告标题',cool:null}
  b.called=b.redeem.status==='called'
  b.cooling=b.adjust.status==='cooling'
  b.redeemDays=['count','met'].includes(b.redeem.status)?num(b.redeem.count):null
  b.adjustDays=['count','met'].includes(b.adjust.status)?num(b.adjust.count):null
  b.dual=b.premium!=null && b.price!=null?round(b.price+b.premium,3):null
  const locked=num(mode==='top'?b.holders?.top:b.holders?.major)
  b.estimate=b.remaining!=null&&locked!=null?round(Math.max(0,b.remaining-locked),6):null
  b.overridden=b.note.manual!==null&&b.remaining!=null&&b.note.manual<=b.remaining
  b.free=b.overridden?b.note.manual:b.estimate
  if(b.turnover==null && b.amount_wan!=null && b.remaining>0 && b.price>0){
    b.turnover=round(b.amount_wan/(b.remaining*b.price),2)
    b.estimatedTurnover=true
  }
  return Object.assign(b,evaluate(b))
}
export function rankRows(input,r){
  const rows=input.filter(b=>!r.exclude.some(k=>b[k]) && r.filters.every(({key,op,value})=>{
    const v=b[key]
    return Number.isFinite(v) && ({'>=':v>=value,'<=':v<=value,'>':v>value,'<':v<value})[op]
  })).map(b=>({...b,score:null}))
  if(r.sort.length===1&&r.sort[0].key.startsWith('flow')&&!rows.some(b=>Number.isFinite(b[r.sort[0].key])))return []
  if(r.mode==='weighted'){
    const total=r.sort.reduce((s,c)=>s+c.weight,0)
    for (const {key,dir,weight} of r.sort){
      const vals=rows.map(b=>b[key]).filter(Number.isFinite).sort((x,y)=>dir==='desc'?x-y:y-x)
      const scores=new Map()
      for(let i=0;i<vals.length;){
        let j=i
        while(vals[j+1]===vals[i])j++
        scores.set(vals[i],vals.length===1?100:50*(i+j)/(vals.length-1))
        i=j+1
      }
      for (const b of rows)if(scores.has(b[key]))b.score=(b.score??0)+scores.get(b[key])*weight/total
    }
  }
  const keys=r.mode==='weighted'?[{key:'score',dir:'desc'}]:r.sort
  rows.sort((a,b)=>{
    for (const {key,dir} of keys){
      const x=a[key],y=b[key]
      if(!Number.isFinite(x)&&!Number.isFinite(y))continue
      if(!Number.isFinite(x))return 1
      if(!Number.isFinite(y))return -1
      if(x!==y)return dir==='asc'?x-y:y-x
    }
    return (b.amount_wan??-1)-(a.amount_wan??-1)||a.code.localeCompare(b.code)
  })
  return r.limit?rows.slice(0,r.limit):rows
}
export function validSnapshot(s){
  const numeric=(obj,keys)=>keys.every(k=>obj[k]==null||Number.isFinite(obj[k]))
  const term=t=>t&&['unknown','before','paused','cooling','called','met','count'].includes(t.status)
    &&numeric(t,['count','need','window','price','ratio','cool'])&&(!t.last||validDay(t.last))&&(!t.recount||validDay(t.recount))
  return s?.version===1 && validDay(s.day) && typeof s.fetched==='string' && Array.isArray(s.bonds) && s.bonds.length>0 &&
    s.bonds.every(b=>validCode(b?.code)&&term(b.redeem)&&term(b.adjust)&&numeric(b,['price','change','stockPrice','stockChange','issue','amount_wan','turnover','premium','remaining','flow','flowPct','pb'])) &&
    Array.isArray(s.news)&&s.news.every(n=>/^AN\d+$/.test(n.id)&&Array.isArray(n.codes)&&n.codes.every(validCode)&&typeof n.published==='string')
}
export function fuse(live,base){
  if(!validSnapshot(base))return live
  const same=base.day===live.day && base.tradingDay===live.tradingDay
  const map=new Map(base.bonds.map(b=>[b.code,b]))
  const oldNews=base.news.filter(n=>{const age=days(live.day,n.published.slice(0,10));return age!==null&&age>=0&&age<10})
  const allNews=[...new Map([...oldNews,...live.news].map(n=>[n.id,n])).values()].sort((a,b)=>b.published.localeCompare(a.published))
  const bonds=live.bonds.map(row=>{
    const b={...row},prev=map.get(b.code)
    if(!prev)return b
    b.holders=b.holders??prev.holders
    for(const k of ['rating','stockCode','stockName','convert','issue','listed','maturity'])b[k]??=prev[k]
    if(same){
      if(b.flow==null&&prev.flow!=null){
        b.flow=prev.flow;b.flowPct=prev.flowPct;b.flowAsOf=prev.flowAsOf||base.fetched
      }
      if(b.remaining==null&&prev.remaining!=null){b.remaining=prev.remaining;b.balanceAsOf=prev.balanceAsOf||base.fetched}
      for(const k of ['redeem','adjust'])if(b[k].status==='unknown' && prev[k].status!=='unknown')
        b[k]={...prev[k],asOf:prev[k].asOf||base.fetched}
    }
    return b
  })
  return {...live,bonds,news:allNews,newsSince:live.newsSince??base.newsSince,
    newsAsOf:live.news.length?live.fetched:base.newsAsOf||base.fetched}
}
export function exportCSV(rows){
  function cell(v){
    let s=String(v??'')
    if(typeof v==='string' && /^[\s\x00-\x1f]*[=+\-@＝＋－＠]/u.test(s))s="'"+s
    return '"'+s.replaceAll('"','""')+'"'
  }
  const data=[['排名','综合分','转债代码','转债名称','评级','正股代码','正股名称','转债现价','涨跌幅(%)','正股价格','正股涨幅(%)','成交额(万)','换手率(%)','主力净流入(万)','净占比(%)','溢价率(%)','双低','转股日','强赎','强赎天数','条件天数','强赎价','下修','下修天数','下修条件天数','下修价','冷却天数','剩余(亿)','发行(亿)','实际流通估计(亿)','持仓报告期','风险分','风险提示','公告数(近10日)','星标','标签','笔记','手动校准(亿)']]
  for(const [i,b] of rows.entries())data.push([i+1,round(b.score,2),b.code,b.name,b.rating,b.stockCode,b.stockName,b.price,b.change,b.stockPrice,b.stockChange,b.amount_wan,b.turnover,b.flow,b.flowPct,b.premium,b.dual,b.convert,
    termText(b.redeem),b.redeemDays,b.redeem.need,b.redeem.price,termText(b.adjust),b.adjustDays,b.adjust.need,b.adjust.price,b.adjust.cool,b.remaining,b.issue,b.free,b.holders?.date,b.riskScore,b.risks.map(x=>x.label).join(' / '),b.events.length,b.note.star?'是':'',b.note.tags.join(' / '),b.note.text,b.note.manual])
  return '\uFEFF'+data.map(line=>line.map(cell).join(',')).join('\r\n')
}
export function termText(t){
  return ({unknown:'暂缺',called:'已公告强赎',paused:'暂不强赎',before:'未到转股期',cooling:'暂不下修',met:'已满足',count:t.count>0?'计数中':'未触发'})[t.status]||'暂缺'
}


