import {num,days,cnTime,round,escapeHTML as esc,validDay,METRICS,EXCLUSIONS,BUILTINS,cleanRule,cleanNote,hasNote,parseBackup,indexNews,derive,rankRows,validSnapshot,fuse,termText,exportCSV} from './engine.mjs'

const $=id=>document.getElementById(id)
const paths={
  board:'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
  news:'M5 5h15v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8m4-5h11M8 9h8M8 13h8M8 17h5',
  star:'m12 3 2.85 5.84 6.45.9-4.66 4.52 1.11 6.41L12 17.64l-5.75 3.03 1.11-6.41L2.7 9.74l6.45-.9Z',
  calendar:'M5 5h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2M7 3v4m10-4v4M3 10h18m-13 5h2m4 0h2',
  down:'m6 9 6 6 6-6',right:'m9 5 7 7-7 7',up:'m6 15 6-6 6 6',
  more:'M5 12a.65.65 0 1 0 .1 0M12 12a.65.65 0 1 0 .1 0M19 12a.65.65 0 1 0 .1 0',
  refresh:'M21 5v5h-5M3 19v-5h5M20 9a8.5 8.5 0 0 0-14.7-2.5M4 15a8.5 8.5 0 0 0 14.7 2.5',
  moon:'M20.7 14A9 9 0 0 1 10 3.3 9 9 0 1 0 20.7 14Z',
  sun:'M17 12a5 5 0 1 1-10 0 5 5 0 0 1 10 0ZM12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5',
  info:'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0ZM12 11v5m0-9v.4',
  trend:'m3 16 6-6 4 4 8-8m-6 0h6v6',
  downtrend:'m3 7 6 6 4-4 8 8m-6 0h6v-6',
  shield:'M12 22c5-2.5 8-6 8-11V5l-8-3-8 3v6c0 5 3 8.5 8 11ZM12 7v5m0 4v.3',
  bell:'M18 10a6 6 0 0 0-12 0c0 5-2 5-2 7h16c0-2-2-2-2-7M10 20q2 2 4 0M12 2v2',
  bolt:'M14 2 4 14h7l-1 8 10-12h-7z',
  speaker:'M4 9h4l10-5v16L8 15H4a1 1 0 0 1-1-1v-4a1 1 0 0 1 1-1Zm4 6v-6m-2 6 2 5h3l-2-5m12-5v4',
  search:'M18 10.5A7.5 7.5 0 1 1 3 10.5a7.5 7.5 0 0 1 15 0ZM16 16l5 5',
  settings:'M3 7h4m4 0h10M3 17h10m4 0h4M11 7a2 2 0 1 1-4 0 2 2 0 0 1 4 0ZM17 17a2 2 0 1 1-4 0 2 2 0 0 1 4 0Z',
  download:'M12 3v12m-5-5 5 5 5-5M4 16v4h16v-4',
  upload:'M12 15V3m-5 5 5-5 5 5M4 16v4h16v-4',
  density:'M4 5h16M4 10h16M4 14h16M4 19h16',
  close:'m6 6 12 12M6 18 18 6',plus:'M4 12h16M12 4v16',check:'m4 12 5 5L20 6',
  pen:'m4 16-1 5 5-1L21 7l-4-4ZM14 6l4 4',
  note:'M5 3h14v13l-5 5H5ZM14 21v-5h5M9 8h6M9 12h4',
  link:'M14 4h6v6M10 14 20 4M10 5H5v14h14v-5',
  archive:'M3 5h18v4H3ZM5 9v11h14V9m-9 5h4',
  clock:'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0ZM12 7v5l3 2',
  bars:'M4 19h16M6 15V9m6 6V5m6 10v-4',
  delete:'M3 6h18M9 6V3h6v3m-10 0 1 15h12l1-15M10 10v7m4-7v7',
  sort:'M8 20V4l-4 4m12-4v16l4-4'
}
function icon(name,size=16,fill=false){return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="${fill?'currentColor':'none'}" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${paths[name]}"/></svg>`}
document.querySelectorAll('[data-icon]').forEach(i=>i.outerHTML=icon(i.dataset.icon))
const button=(action,symbol,label,extra='')=>`<button type="button" class="iconbtn" data-action="${action}" title="${esc(label)}" aria-label="${esc(label)}" ${extra}>${icon(symbol,17)}</button>`
const options=(items,value)=>Object.entries(items).map(([k,v])=>`<option value="${esc(k)}" ${String(value)===k?'selected':''}>${esc(v)}</option>`).join('')
const fmt=(v,d=2)=>Number.isFinite(v)?v.toLocaleString('en-US',{minimumFractionDigits:d,maximumFractionDigits:d}):'—'
const sign=(n,d=2,suffix='%')=>Number.isFinite(n)?(n>0?'+':'')+fmt(n,d)+suffix:'—'
const color=n=>n>0?'red':n<0?'green':''
const amount=n=>!Number.isFinite(n)?'—':n>=10000?fmt(n/10000)+'亿':fmt(n,n>=1000?0:1)+'万'
const pct=(n,d=2)=>Number.isFinite(n)?fmt(n,d)+'%':'—'
const tag=(s,cls='',title='')=>`<span class="tag ${cls}" title="${esc(title)}">${esc(s)}</span>`
const pctWidth=v=>Number.isFinite(v)?Math.min(100,Math.max(0,v)):0
const meter=(value,cls='')=>`<span class="meter ${cls}"><i style="width:${pctWidth(value)}%"></i></span>`
let toastTimer
function toast(msg){
  const modal=$('popup').open?$('popup'):$('drawer').open?$('drawer'):null
  if(modal){
    modal.querySelector('.localtoast')?.remove()
    const box=document.createElement('div');box.className='localtoast';box.textContent=msg;box.setAttribute('role','status')
    modal.append(box);setTimeout(()=>box.remove(),3600);return
  }
  $('toast').textContent=msg;$('toast').hidden=false
  clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('toast').hidden=true,3600)
}
function read(key,fallback,session=false){
  try{return JSON.parse((session?sessionStorage:localStorage).getItem('cbr.'+key))??fallback}catch{return fallback}
}
function save(key,obj,session=false){
  try{(session?sessionStorage:localStorage).setItem('cbr.'+key,JSON.stringify(obj));return true}
  catch{toast(session?'会话空间不足，刷新结果只在本页保留':'浏览器未允许存储，请导出备份');return false}
}
const offline=location.protocol==='file:'
const today=()=>cnTime().slice(0,10)
let notes={},custom=[]
try{({notes,rules:custom}=parseBackup({schema:'cb-radar/1',notes:read('notes',{}),rules:read('rules',[])}))}catch{toast('浏览器存档格式有误，请检查备份')}
let prefs=read('prefs',{})
if(!prefs||typeof prefs!=='object')prefs={}
if(prefs.version!==2){prefs.version=2;if(!/^c\d+$/.test(prefs.plan))prefs.plan='amount';save('prefs',prefs)}
const setPref=(key,value)=>{prefs[key]=value;save('prefs',prefs)}
const planById=id=>Object.hasOwn(BUILTINS,id)?BUILTINS[id]:/^c\d+$/.test(id)?custom[+id.slice(1)]:null
let plan=prefs.plan??'amount'
if(!planById(plan))plan='amount'
let rule=structuredClone(planById(plan)),mode=prefs.mode==='top'?'top':'major'
let snapshot,latest,dates=[],sourceRoot='./data/',live=false,fetching=false,loadSeq=0
let boardSearch='',boardFocus=''
let tab='board',focusKey='',search='',newsScope='all',newsType='',mineType='all'
let all=[],visible=[],byCode=new Map(),draft,editing,editNote,drawerInitial
function appearance(){
  document.documentElement.dataset.theme=prefs.dark?'dark':'light'
  document.body.classList.toggle('compact',!!prefs.compact)
  $('theme').innerHTML=icon(prefs.dark?'sun':'moon',18)
}
appearance()
function pick(day){
  $('day').innerHTML=`<option value="">最新 · ${esc(latest.day.slice(5))}</option>`+dates.map(d=>`<option value="${d}">${d} 归档</option>`).join('')
  $('day').value=day
}
async function json(path,ms=6500){
  const res=await fetch(path,{cache:'no-store',signal:AbortSignal.timeout(ms)})
  if(!res.ok)throw Error('HTTP '+res.status)
  return res.json()
}
let fallbackFile=false
async function init(){
  try{
    let base,idx
    if(window.RADAR_OFFLINE){base=window.RADAR_OFFLINE;idx={dates:Object.keys(window.RADAR_HISTORY??{})}}
    else{
      for(const root of ['./feed/','./data/']){
        try{
          const [data,index]=await Promise.all([json(root+'latest.json',4500),json(root+'index.json',4500).catch(()=>({}))])
          if(!validSnapshot(data))continue
          base=data;idx=index;sourceRoot=root;fallbackFile=root==='./data/';break
        }catch{}
      }
    }
    const last=read('current',null,true)
    if(validSnapshot(last)&&(!base||last.fetched>base.fetched)){
      latest=fuse(last,base);live=true
    }else latest=base
    if(!validSnapshot(latest))throw Error()
    dates=(idx?.dates??[]).filter(validDay).sort().reverse()
    pick('');showData(latest)
  }catch{
    $('state').textContent='加载失败'
    $('view').innerHTML='<div class="empty"><h2>暂时无法载入市场数据</h2>请检查网络，或点击右上角刷新最新数据。<br>本地直接打开时请使用单文件离线版。</div>'
  }
}
function showData(data){
  snapshot=data
  const news=indexNews(data.news,data.day)
  all=data.bonds.map(b=>derive(b,data.day,mode,notes[b.code],news.get(b.code)||[]))
  byCode=new Map(all.map(b=>[b.code,b]))
  render()
}
async function setDay(){
  const seq=++loadSeq,day=$('day').value
  if(!day){showData(latest);return}
  if(!dates.includes(day))return
  $('state').textContent='加载归档…'
  try{
    const data=window.RADAR_HISTORY?.[day]??await json(sourceRoot+'history/'+day+'.json')
    if(seq!==loadSeq)return
    if(!validSnapshot(data)||data.day!==day)throw Error()
    showData(data)
  }catch{
    if(seq!==loadSeq)return
    pick(snapshot===latest?'':snapshot.day);render()
    toast('归档不可用，保留原日期')
  }
}
async function refresh(){
  if(offline){showSources();return}
  if(fetching)return
  const start=performance.now()
  fetching=true;$('day').disabled=true;$('refresh').disabled=true;$('refresh').classList.add('spinning')
  $('refresh').querySelector('span').textContent='正在刷新'
  ++loadSeq
  try{
    const data=await json('/.netlify/functions/refresh',12000)
    if(!validSnapshot(data)||data.bonds.length<Math.max(100,(latest?.bonds.length||0)*.95)|| (latest&&data.fetched<latest.fetched))throw Error()
    latest=fuse(data,latest);live=true
    save('current',latest,true)
    pick('');showData(latest)
    toast(`已更新 ${all.length} 只 · ${((performance.now()-start)/1000).toFixed(2)} 秒 · ${all.filter(b=>b.flow!=null).length} 只含净流入`)
  }catch{
    if(snapshot){pick(snapshot===latest?'':snapshot.day);render()}
    toast('本次刷新未取得完整行情，已保留原数据')
  }finally{
    fetching=false;$('day').disabled=false;$('refresh').disabled=false;$('refresh').classList.remove('spinning')
    $('refresh').querySelector('span').textContent='刷新最新数据'
  }
}
function statusLine(){
  const stale=snapshot.day!==today()
  const historical=snapshot!==latest
  const intraday=snapshot.day===snapshot.tradingDay&&snapshot.fetched.slice(11,16)>='09:15'&&snapshot.fetched.slice(11,16)<'15:00'
  const status=historical?'历史归档':offline?'离线快照':stale?'最近快照':live?'按需刷新':fallbackFile?'内置快照':intraday?'盘中快照':'市场快照'
  $('state').textContent=status
  $('state').classList.toggle('warning',stale||historical||offline||fallbackFile&&!live)
  const flow=all.filter(b=>b.flow!==null).length
  $('sources').innerHTML=`<span>行情日 ${esc(snapshot.tradingDay??'待核实')}</span><span>采集于 ${esc(snapshot.fetched.slice(5,16))}</span><span class="${flow===all.length?'':'mutedOrange'}">${flow?'资金流 '+flow+'/'+all.length:'资金流暂缺'}</span>${icon('info',14)}`
}
const quick={
  up:b=>b.change>0,down:b=>b.change<0,high:b=>b.high,
  redeem:b=>b.called||b.redeemDays>=10||b.redeem.status==='met',
  adjust:b=>b.adjustDays>0
}
const focusNames={up:'上涨转债',down:'下跌转债',high:'高风险',redeem:'强赎预警',adjust:'下修观察'}
function kpis(){
  const count=fn=>all.filter(fn).length
  const total=all.reduce((s,b)=>s+(b.amount_wan??0),0)/10000
  const up=count(quick.up),down=count(quick.down),flat=count(b=>b.change===0)
  const card=(key,kind,label,value,foot,symbol)=>`<button class="tile ${kind} ${focusKey===key?'chosen':''}" data-focus="${key}" aria-pressed="${focusKey===key}">
    <span class="tilelabel">${label}<i>${icon(symbol,17)}</i></span><strong>${value}<small>只</small></strong><span class="tilefoot">${foot} ${icon('right',12)}</span></button>`
  $('kpis').innerHTML=`<button class="tile total" data-focus="" title="清除快捷筛选，返回行情榜单">
    <span class="radar"></span><span class="tilelabel">全市场成交额</span><strong>${fmt(total)}<small>亿</small></strong>
    <span class="tilefoot">${icon('bars',14)} 覆盖 ${all.length} 只转债</span></button>
    <div class="tile gains ${['up','down'].includes(focusKey)?'chosen':''}"><span class="tilelabel">涨跌分布 <i>${icon('trend',17)}</i></span>
    <div class="split"><button class="red" data-focus="up" aria-pressed="${focusKey==='up'}">${up}<small>涨</small></button><span>／</span><button class="green" data-focus="down" aria-pressed="${focusKey==='down'}">${down}<small>跌</small></button></div>
    <span class="marketbar" title="上涨 ${up} · 平盘 ${flat} · 下跌 ${down}"><i style="width:${100*up/all.length}%"></i><i style="width:${100*down/all.length}%"></i></span></div>
    ${card('high','danger','高风险转债',count(quick.high),'占全市场 '+pct(count(quick.high)*100/all.length,1),'shield')}
    ${card('redeem','warning','强赎预警',count(quick.redeem),'已公告强赎 '+count(b=>b.called)+' 只','bell')}
    ${card('adjust','purple','下修观察',count(quick.adjust),'已满足条件 '+count(b=>b.adjust.status==='met')+' 只','downtrend')}`
  const hot=all.filter(quick.high).sort((a,b)=>Number(b.called)-Number(a.called)||b.riskScore-a.riskScore||b.amount_wan-a.amount_wan)
  $('ticker').hidden=!hot.length
  $('ticker').innerHTML=`<b>${icon('speaker',16)}风险快报</b><div>${hot.slice(0,16).map(b=>`<button data-open="${b.code}"><strong>${esc(b.name)}</strong>${esc(b.risks[0].label)}</button>`).join('')}</div><button class="allrisks" data-focus="high">查看全部 ${icon('right',13)}</button>`
}
function tabs(){
  const numHigh=snapshot.news.slice(0,100).filter(n=>n.level==='high').length
  const mine=all.filter(b=>hasNote(b.note)).length
  $('tabs').innerHTML=[['board','行情榜单','board',0],['news','新发公告','news',numHigh],['mine','我的标注','star',mine]].map(([id,name,symbol,n])=>
    `<button class="${id===tab?'selected':''}" data-tab="${id}" aria-pressed="${id===tab}">${icon(symbol,16)}${name}${n?`<em>${n}</em>`:''}</button>`).join('')
}
const searchBox=()=>`<label class="search">${icon('search',16)}<input type="search" id="q" autocomplete="off" placeholder="${tab==='news'?'搜索公告、代码':'搜索转债、正股或代码'}" value="${esc(search)}" aria-label="搜索"><kbd>/</kbd></label>`
function toolbar(){
  $('toolbar').hidden=false
  $('toolbar').classList.toggle('newsbar',tab==='news')
  if(tab==='news'){
    const types=[...new Set(snapshot.news.slice(0,100).map(n=>n.type))]
    if(!types.includes(newsType)&&newsType!=='high')newsType=''
    $('toolbar').innerHTML=`<div class="segments"><button data-scope="all" class="${newsScope==='all'?'active':''}">全市场</button><button data-scope="list" class="${newsScope==='list'?'active':''}">当前榜单</button></div>
      <select id="ntype" aria-label="公告类型">${options({'':'全部类型',high:'仅高危公告',...Object.fromEntries(types.map(t=>[t,t]))},newsType)}</select><div class="space"></div>${searchBox()}`
    return
  }
  const plans=Object.fromEntries(Object.entries(BUILTINS).map(([k,r])=>[k,r.name]))
  custom.forEach((r,i)=>plans['c'+i]=r.name)
  if(!plan)plans.temp=rule.name||'临时方案'
  const mine=tab==='mine'
  $('toolbar').innerHTML=`${mine?`<select id="mineType" aria-label="标注类型">${options({all:'全部标注',star:'仅看星标',note:'有复盘笔记',manual:'已校准流通'},mineType)}</select>`:
    `<label class="plan">${icon('bars',17)}<select id="plan" aria-label="选债方案">${options(plans,plan||'temp')}</select>${icon('down',14)}</label>
    <button data-action="rules" class="outline">${icon('settings',16)}选债规则</button>`}
    <div class="space"></div>${searchBox()}
    <div class="segments calc" title="实际流通估算口径"><button data-mode="major" class="${mode==='major'?'active':''}">扣大股东</button><button data-mode="top" class="${mode==='top'?'active':''}">扣前十大</button></div>
    <span class="sep"></span>${button('density','density',prefs.compact?'舒适行高':'紧凑行高')}${button('csv','download','导出榜单 CSV')}`
}
const matches=(b,query)=>[b.name,b.code,b.stockName,b.stockCode,b.note.text,...b.note.tags].join(' ').toLowerCase().includes(query.trim().toLowerCase())
function results(){
  const mine=tab==='mine'
  const key=tab==='news'?boardFocus:focusKey,query=tab==='news'?boardSearch:search
  const pool=all.filter(b=>(!key||quick[key](b))&&matches(b,query))
  if(mine)return rankRows(pool.filter(b=>hasNote(b.note)&&({all:true,star:b.note.star,note:!!b.note.text,manual:b.note.manual!==null})[mineType]),{...BUILTINS.all})
  return rankRows(pool,rule)
}
function filterRow(){
  const labels=[]
  if(focusKey)labels.push(focusNames[focusKey])
  if(tab!=='mine'&&tab!=='news'){
    if(rule.mode==='weighted')labels.push('加权综合分')
    for(const f of rule.filters)labels.push(METRICS[f.key]+' '+f.op+' '+f.value)
    for(const k of rule.exclude)labels.push('排除'+EXCLUSIONS[k])
  }
  $('filters').hidden=!labels.length
  $('filters').innerHTML=labels.map(l=>tag(l,'blue')).join('')+'<button class="quiet" data-action="clear">清除筛选</button>'
}

const columns=[
  ['#','',48],['转债 / 正股','',174],['现价 / 涨跌','price',94],['正股涨幅','stockChange',85],
  ['成交额 / 换手','amount_wan',107],['资金净流入(万)','flow',118],['溢价率 / 双低','premium',108],['转股日期','toConvert',106],
  ['强赎条件 / 天数','redeemDays',119],['下修条件 / 天数','adjustDays',126],['剩余(亿)','remaining',83],
  ['实际流通(亿)','free',106],['潜在风险','riskScore',122],['我的标注','',110]
]
function dateText(b){
  return b.toConvert===null?'暂缺':b.toConvert<=0?'已入转股期':b.toConvert<=30?`${b.toConvert} 天后转股`:`距转股 ${b.toConvert} 天`
}
function termDetail(t,key){
  const title=key==='redeem'?'强赎':'下修'
  const has=t.status==='count'||t.status==='met'
  const tooltip=title+' · '+termText(t)+' · '+(t.source||'缺少数据')+(t.asOf?' / 底表 '+t.asOf:'')+' · '+(t.assumed?'默认假设 ':'')+t.need+'/'+t.window+' 天'+(t.estimated?'，按当前触发价回算，未还原历史调价':'')
  const cls=key==='redeem'?(t.count>=10?'high':t.count>=5?'medium':'blue'):'purple'
  const label=has?
    `<span class="count ${cls}">${t.estimated?'≈':''}${t.count}<span>/${t.need}天</span></span>${t.count===0&&!t.estimated?'<span class="zerocount">未触发</span>':meter(t.count/t.need*100,cls)}`:
    tag(termText(t),({called:'high',paused:'blue',cooling:'soft',before:'soft',unknown:'soft'})[t.status])
  let info=t.price?'触发 '+fmt(t.price,2):'触发价暂缺'
  if(key==='adjust'&&t.ratio&&t.price)info=fmt(t.price,2)+' · '+t.ratio+'%'
  if(t.status==='cooling')info=t.cool?'剩余 '+t.cool+' 天':'期限待核实'
  if(t.status==='paused'&&t.recount)info=t.recount.slice(5)+' 重算'
  if(t.status==='called'&&t.last)info=t.last.slice(5)+' 最后交易'
  return `<div class="term" title="${esc(tooltip)}"><div>${label}</div><small>${esc(info)}${t.status==='met'?' · 满足':''}${t.asOf?' *':''}</small></div>`
}
function showRisk(b){
  const first=b.risks[0]
  if(!first)return b.missing?tag('数据不全','soft','部分指标暂缺'):'<span class="muted">—</span>'
  const tip=b.risks.map(r=>r.label+' · '+r.reason).join('\n')
  return `<div class="riskcell" title="${esc(tip)}">${tag(first.label,first.level,tip)}${b.risks.length>1?`<small>+${b.risks.length-1}</small>`:''}</div>`
}
function rowHTML(b,i){
  const n=b.note,f=b.flow,adjustHint=b.pb!=null&&b.pb<1
  const stock=esc(b.stockName??'正股暂缺')
  const label=`<span class="identity"><b>${esc(b.name)}</b>${b.rating?tag(b.rating,'rating'):''}</span><small>${b.code}<i>·</i>${stock}${b.events.length?`<sup title="近 10 日抓取到 ${b.events.length} 条关联公告">${icon('bell',10)}${b.events.length}</sup>`:''}</small>`
  return `<tr data-open="${b.code}" tabindex="0" aria-label="查看${esc(b.name)}详情">
  <td><span class="rank ${i<3?'toprank':''}">${i+1}</span>${b.score!==null?`<small class="points">${fmt(b.score,1)}</small>`:''}</td>
  <td>${label}</td>
  <td><strong>${fmt(b.price,3)}</strong><small class="${color(b.change)}">${sign(b.change)}</small></td>
  <td><strong class="${color(b.stockChange)}">${sign(b.stockChange)}</strong><small>${fmt(b.stockPrice)}</small></td>
  <td><strong>${amount(b.amount_wan)}</strong><small title="${b.estimatedTurnover?'按成交额及当前转债市值估算':'换手率'}">${b.estimatedTurnover?'≈':''}${pct(b.turnover)}</small></td>
  <td>${f==null?'<span class="muted">暂缺</span>':`<strong class="${color(f)}" title="${b.flowAsOf?'同日底表 '+esc(b.flowAsOf):b.flowDaily?'当日日线':'主力净流入'}">${b.flowAsOf?'*':''}${sign(f,1,'')}</strong><small class="flow">${meter(Math.abs(b.flowPct),color(f))}${sign(b.flowPct,1)}</small>`}</td>
  <td><strong class="${b.premium<0?'negative':''}">${pct(b.premium)}</strong><small>${fmt(b.dual)}</small></td>
  <td><span class="dateval">${esc(b.convert||'—')}</span><small class="${b.toConvert>0&&b.toConvert<=30?'blue':''}">${dateText(b)}</small></td>
  <td>${termDetail(b.redeem,'redeem')}</td>
  <td>${termDetail(b.adjust,'adjust')}${adjustHint?'<span class="pb" title="正股市净率低于 1">破净</span>':''}</td>
  <td><strong>${fmt(b.remaining)}</strong><small>发 ${fmt(b.issue)}</small></td>
  <td><strong>${fmt(b.free)}</strong><small>${b.overridden?'手动校准':b.free===null?'持仓暂缺':mode==='top'?'扣前十大':'扣大股东'}</small></td>
  <td>${showRisk(b)}</td>
  <td><div class="annotations"><button class="iconbtn ${n.star?'gold':''}" data-star="${b.code}" title="${n.star?'取消星标':'加星标'}" aria-label="${n.star?'取消':'添加'}${esc(b.name)}星标">${icon('star',17,n.star)}</button>${n.tags.length?tag(n.tags[0],'blue',n.tags.join(' / ')):button('note',n.text?'note':'pen',n.text?'编辑笔记':'添加标注',`data-note="${b.code}"`)}</div></td>
  </tr>`
}
function newsLink(n){
  if(!/^AN\d+$/.test(n.id))return esc(n.title)
  return `<a href="https://data.eastmoney.com/notices/detail/${/^\d{6}$/.test(n.symbol)?n.symbol:'stock'}/${n.id}.html" target="_blank" rel="noopener noreferrer">${esc(n.title)} ${icon('link',13)}</a>`
}
function newsHTML(){
  const codes=new Set(visible.map(b=>b.code))
  const list=snapshot.news.slice(0,100).filter(n=>
    (newsScope==='all'||n.codes.some(c=>codes.has(c)))&&(!newsType||n.type===newsType||n.level===newsType)&&
    [n.title,n.symbol,...n.codes,...n.codes.map(c=>byCode.get(c)?.name)].join(' ').toLowerCase().includes(search.trim().toLowerCase()))
  $('bottom').innerHTML=`<span>共 ${list.length} 条 · 按公开时间倒序</span><span>公告类型由标题识别，请核对原文</span>`
  const feed=list.map(n=>`<article><time>${esc(n.published.slice(5,16))}</time>${tag(n.type,['high','medium'].includes(n.level)?n.level:n.level==='low'?'blue':'soft')}<div>${newsLink(n)}</div><aside>${n.codes.filter(c=>byCode.has(c)).map(c=>`<button class="quiet" data-open="${c}">${esc(byCode.get(c).name)} ${icon('right',12)}</button>`).join('')}</aside></article>`)
  return `<div class="feed">${snapshot.newsAsOf&&snapshot.newsAsOf!==snapshot.fetched?`<p class="notice">公告沿用 ${esc(snapshot.newsAsOf)} 的快照。</p>`:''}${feed.join('')||emptyHTML('暂无匹配公告')}</div>`
}
function emptyHTML(title){
  return `<div class="empty">${icon(tab==='mine'?'star':'search',32)}<h2>${title}</h2><p>${tab==='mine'?'在行情榜单点亮星标，或打开转债详情添加笔记。':'尝试调整搜索、筛选或选债范围。'}</p><button class="outline" data-action="reset">返回默认榜单</button></div>`
}
function view(keep=false){
  const left=keep?$('scroll')?.scrollLeft:0,top=keep?$('scroll')?.scrollTop:0
  visible=results();filterRow()
  $('bottom').hidden=false
  if(tab==='news'){$('view').innerHTML=newsHTML();return}
  const head=columns.map(([label,key])=>{
    if(!key||tab==='mine')return `<th>${label}</th>`
    const selected=rule.mode==='priority'&&rule.sort[0].key===key
    const direction=selected?rule.sort[0].dir:null
    return `<th class="${selected?'current':''}" aria-sort="${selected?(direction==='desc'?'descending':'ascending'):'none'}"><button data-sort="${key}" title="按${esc(METRICS[key])}全市场排序">${label}${icon(selected?(direction==='desc'?'down':'up'):'sort',12)}</button></th>`
  }).join('')
  const width=columns.reduce((s,c)=>s+c[2],0)
  const fit=[44,156,84,81,100,112,99,94,109,116,72,97,103,77]
  $('view').innerHTML=visible.length?`<div id="scroll" tabindex="0"><table style="--width:${width}px"><colgroup>${columns.map(([, ,w],i)=>`<col style="--wide:${w}px;--fit:${fit[i]}px">`).join('')}</colgroup><thead><tr>${head}</tr></thead><tbody>${visible.map(rowHTML).join('')}</tbody></table></div>`:emptyHTML(tab==='mine'?'还没有匹配的标注':rule.sort[0].key.startsWith('flow')&&!all.some(b=>b.flow!=null)?'资金流暂缺，当前无法按此项排名':'没有匹配的转债')
  if($('scroll')){$('scroll').scrollLeft=left||0;$('scroll').scrollTop=top||0}
  $('bottom').innerHTML=`<span>显示 ${visible.length} / ${all.length} 只</span><span>${tab==='mine'?'标注仅保存在本浏览器':rule.mode==='weighted'?'按综合分降序':esc(rule.sort.map(s=>METRICS[s.key]+(s.dir==='desc'?' ↓':' ↑')).join(' · '))}</span><span>≈ K 线估算　·　点击行查看详情</span>`
}
function render(keep=false){
  statusLine();tabs();kpis();toolbar();view(keep)
}
function selectPlan(id){
  if(!planById(id))return
  plan=id;rule=structuredClone(planById(id));setPref('plan',id)
  focusKey='';tab='board';render()
}
const closeBtn=()=>button('close','close','关闭')
const heading=(title,extra='')=>`<div class="drawerhead"><div><h2 id="drawerTitle">${title}</h2>${extra}</div>${closeBtn()}</div>`
function showDrawer(content,focusId){
  const d=$('drawer')
  d.innerHTML=content
  if(!d.open)d.showModal()
  d.querySelector('.scrollbody').scrollTop=0
  if(focusId)$(focusId)?.focus()
}
function popup(title,content){
  const p=$('popup')
  p.innerHTML=`<div class="drawerhead"><h2 id="popupTitle">${esc(title)}</h2>${closeBtn()}</div><div class="popbody">${content}</div>`
  if(!p.open)p.showModal()
}
function splitBar(b){
  const h=b.holders,balance=b.remaining
  if(!h||!(balance>0)||h.top==null)return '<p class="notice">本期持仓或剩余规模暂缺，无法拆解流通结构。</p>'
  const top=Math.min(h.top,balance),major=h.major===null?null:Math.min(balance,h.major,top)
  const chunks=major===null?[[balance-top,'前十以外'],[top,'前十合计']]:[[balance-top,'前十以外'],[major,'大股东匹配'],[top-major,'其他前十']]
  return `<div class="stack">${chunks.map(([val])=>`<i style="width:${pctWidth(val/balance*100)}%"></i>`).join('')}</div>
    <div class="legend">${chunks.map(([val,name])=>`<span>${name}<b>${fmt(val,3)} 亿</b></span>`).join('')}</div>
    <p class="subtext">转债持仓 ${esc(h.date)} · 正股股东 ${esc(h.stockDate||'暂缺')}${h.top>balance?'。披露持仓已超过当前余额，图示按余额封顶。':''}</p>
    ${h.names?.length?`<div class="holders">${h.names.map(x=>`<div><span>${esc(x.name)}</span><b>${fmt(x.amount,4)} 亿</b><span>${pct(x.pct)}</span></div>`).join('')}</div>`:`<p class="subtext">${major===null?'缺少完整持仓名单，无法判定交集。':'本期未找到符合条件的同名股东。'}</p>`}
    <p class="subtext">同名且排除公开机构的持仓作为扣减估计，无法据此确认实际锁仓。比例为披露时占比。</p>`
}
function termCard(b,key,label){
  const t=b[key]
  return `<div class="termcard"><h4>${label}</h4>${termDetail(t,key)}
    <p>${t.need} / ${t.window} 交易日${t.assumed?'（假设）':''}<br>触发价 ${fmt(t.price,3)}${t.ratio?' · '+t.ratio+'%':''}<br>${esc(t.source||'数据暂缺')}${t.asOf?'<br>采集 '+esc(t.asOf):''}</p></div>`
}
const presets=['重点观察','等回调','持有中','已复盘','回避']
function noteTags(){
  $('noteTags').innerHTML=[...new Set([...presets,...editNote.tags])].map(t=>`<button class="chip ${editNote.tags.includes(t)?'on':''}" data-tag="${esc(t)}">${esc(t)}${editNote.tags.includes(t)?icon('check',13):''}</button>`).join('')
  $('detailStar').innerHTML=icon('star',17,editNote.star)+(editNote.star?'已星标':'加星标')
  $('detailStar').classList.toggle('gold',editNote.star)
}
function detail(code,focusNote=false){
  const b=byCode.get(code)
  if(!b)return
  editing=code;editNote=cleanNote(b.note);drawerInitial=JSON.stringify(editNote)
  const risks=b.risks.map(r=>`<li>${tag(r.label,r.level)}<span>${esc(r.reason)}</span></li>`).join('')
  const events=b.events.map(n=>`<div class="event"><small>${esc(n.published.slice(5,10))} · ${esc(n.type)}</small>${newsLink(n)}</div>`).join('')
  showDrawer(heading(esc(b.name)+' '+tag(b.rating||'评级暂缺','rating'),`<p>${b.code}　·　${esc(b.stockName||'—')} ${esc(b.stockCode)}</p>`)+`<div class="scrollbody">
    <div class="quotes"><div><small>转债现价</small><strong>${fmt(b.price,3)} <span class="${color(b.change)}">${sign(b.change)}</span></strong></div><div><small>正股现价</small><strong>${fmt(b.stockPrice)} <span class="${color(b.stockChange)}">${sign(b.stockChange)}</span></strong></div><div><small>成交额</small><strong>${amount(b.amount_wan)}</strong></div></div>
    <section><h3>转股条款 <small>到期日 ${esc(b.maturity||'暂缺')}</small></h3>
      <div class="terms"><div class="termcard"><h4>转股起始日</h4><b>${esc(b.convert||'暂缺')}</b><small>${dateText(b)}</small><p>转股价 ${fmt(b.strike)}<br>溢价率 ${pct(b.premium)}<br>正股 PB ${fmt(b.pb)}</p></div>${termCard(b,'redeem','强制赎回')}${termCard(b,'adjust','转股价下修')}</div>
      ${b.redeem.estimated||b.adjust.estimated?'<p class="subtext">≈ 按当前触发价与未复权日线估算。盘中当日价格尚未收盘，历史调价、重算日和特殊条款可能影响结果。</p>':''}
    </section>
    <section><h3>流通余额拆解 <small>剩余 ${fmt(b.remaining,3)} 亿</small></h3>
      <div class="summary"><span>${mode==='top'?'扣前十大':'扣大股东'}估算 <b>${fmt(b.estimate,4)} 亿</b></span><span>当前采用 <b>${fmt(b.free,4)} 亿</b></span></div>
      ${splitBar(b)}
    </section>
    <section><h3>风险归因 <small>风险分 ${fmt(b.riskScore,0)} / 100</small></h3>
      <ul class="reasons">${risks||'<li>已取得的数据中未发现规则命中。</li>'}</ul>${b.missing?'<p class="subtext">部分指标缺失，风险检查可能不完整。</p>':''}
    </section>
    <section class="annotationsform"><h3>我的标注<button id="detailStar" class="quiet" data-action="detailStar"></button></h3>
      <div id="noteTags"></div><div class="line"><input id="customTag" maxlength="20" placeholder="输入自定义标签，回车添加"><button class="outline" data-action="addTag">添加</button></div>
      <label>复盘笔记<textarea id="notes" rows="4" maxlength="5000" placeholder="记录观察理由、关键价位或后续计划…">${esc(editNote.text)}</textarea></label>
      <label>手动校准实际流通（亿）<input id="manual" type="number" min="0" step="any" value="${editNote.manual??''}" placeholder="留空时使用本期估算"></label><p class="subtext">校准适用于两种口径，超过所选日期剩余余额时自动停用。</p>
    </section>
    <section><h3>近 10 日公告 <small>${b.events.length} 条</small></h3>${events||'<p class="subtext">本次数据中没有关联公告。</p>'}</section>
  </div><div class="drawerfoot"><small>仅保存在当前浏览器</small><button class="primary" data-action="saveNote">${icon('check')}保存标注</button></div>`)
  noteTags()
  if(focusNote){$('notes').focus();$('notes').scrollIntoView({block:'center'})}
}
function readForm(){
  if(!editing)return
  editNote.text=$('notes').value
  editNote.manual=num($('manual').value)
}
function addTag(){
  const value=$('customTag').value.trim()
  if(value&&!editNote.tags.includes(value)){
    if(editNote.tags.length>=20){toast('最多添加 20 个标签');return}
    editNote.tags.push(value)
  }
  $('customTag').value='';noteTags()
}
function persistNote(code,n){
  if(hasNote(n))notes[code]=n
  else delete notes[code]
  const ok=save('notes',notes)
  const prev=byCode.get(code)
  if(prev){
    const raw=snapshot.bonds.find(b=>b.code===code)
    const current=derive(raw,snapshot.day,mode,n,prev.events)
    byCode.set(code,current);all[all.indexOf(prev)]=current
  }
  render(true);return ok
}
function saveNote(){
  readForm();addTag()
  const b=byCode.get(editing)
  if(!$('manual').validity.valid||editNote.manual!==null&&(b.remaining==null||editNote.manual>b.remaining)){
    $('manual').focus();toast('校准值需在 0 和当前剩余规模之间');return
  }
  const ok=persistNote(editing,cleanNote(editNote))
  editing=null;$('drawer').close()
  if(ok)toast('标注已保存在此浏览器')
}


function ruleEditor(){
  editing=null;draft=structuredClone(rule)
  if(!plan?.startsWith('c'))draft.name=''
  showDrawer(heading('自定义选债','<p>基于全市场 '+all.length+' 只转债筛选，再截取前 N 只。</p>')+`<div class="scrollbody">
    <section><h3>排序方式</h3><div class="segments wide"><button data-rmode="priority">多级优先级</button><button data-rmode="weighted">加权综合分</button></div><p class="subtext" id="sortHint"></p>
    <div id="sorts"></div><button class="add" data-action="addSort">${icon('plus')}添加排序指标</button></section>
    <section><h3>阈值筛选 <small>同时满足所有条件</small></h3>
    <div id="conditions"></div><button class="add" data-action="addFilter">${icon('plus')}添加筛选条件</button></section>
    <section><h3>快捷排除</h3><div class="checks">${Object.entries(EXCLUSIONS).map(([k,n])=>`<label><input type="checkbox" value="${k}" ${draft.exclude.includes(k)?'checked':''}>${n}</label>`).join('')}</div></section>
    <section><h3>显示数量</h3><div class="limits">${[20,30,50,100,0].map(n=>`<button class="chip" data-limit="${n}">${n?'前 '+n:'全部'}</button>`).join('')}</div></section>
    <section><h3>常用方案</h3><input id="planName" placeholder="输入方案名称后保存到此浏览器" maxlength="40" value="${esc(draft.name)}">
      <div id="saved"></div></section>
    </div><div class="drawerfoot"><button class="quiet" data-action="defaultRule">恢复默认</button><div class="space"></div><button class="outline" data-action="saveRule">保存方案</button><button class="primary" data-action="apply">应用规则</button></div>`)
  buildFields();savedList()
}
function savedList(){
  $('saved').innerHTML=custom.map((r,i)=>`<div class="line"><button class="quiet" data-load="${i}">${esc(r.name)}</button><div class="space"></div>${button('deletePlan','delete','删除方案',`data-delete="${i}"`)}</div>`).join('')
}
function buildFields(){
  const weighted=draft.mode==='weighted'
  document.querySelectorAll('[data-rmode]').forEach(el=>el.classList.toggle('active',el.dataset.rmode===draft.mode))
  document.querySelectorAll('[data-limit]').forEach(el=>el.classList.toggle('on',+el.dataset.limit===draft.limit))
  $('sortHint').textContent=weighted?'最后一栏填写相对权重。按筛选后百分位计算 0–100 分，并列取平均，缺值不贡献分数。':'按从上到下的顺序比较，上一项相同时才比较下一项。缺值靠后。'
  $('sorts').innerHTML=draft.sort.map((f,i)=>`<div class="line" data-idx="${i}"><span class="idx">${i+1}</span>
    <select aria-label="排序指标 ${i+1}" data-field="key">${options(METRICS,f.key)}</select><select aria-label="方向 ${i+1}" data-field="dir">${options(weighted?{asc:'低优先',desc:'高优先'}:{asc:'升序',desc:'降序'},f.dir)}</select>
    ${weighted?`<input type="number" aria-label="权重 ${i+1}" title="相对权重" placeholder="权重" min="0.01" step="any" data-field="weight" value="${f.weight??''}">`:i?button('up','up','上移排序优先级'):''}${draft.sort.length>1?button('removeSort','close','移除指标'):''}</div>`).join('')
  $('conditions').innerHTML=draft.filters.map((f,i)=>`<div class="line" data-idx="${i}"><select aria-label="筛选指标 ${i+1}" data-field="key">${options(METRICS,f.key)}</select>
    <select aria-label="条件 ${i+1}" data-field="op">${options({'>=':'≥','<=':'≤','>':'>','<':'<'},f.op)}</select>
    <input type="number" step="any" placeholder="数值" data-field="value" value="${f.value??''}" aria-label="阈值 ${i+1}">${button('removeFilter','close','移除条件')}</div>`).join('')
}
function loadDraft(r){
  draft=structuredClone(r)
  if(!custom.includes(r))draft.name=''
  $('planName').value=draft.name
  document.querySelectorAll('.checks input').forEach(el=>el.checked=draft.exclude.includes(el.value))
  buildFields()
}
function applyRule(store){
  draft.name=$('planName').value.trim()
  const r=cleanRule(draft)
  if(!r){toast('请填写全部阈值，权重需大于 0 且不超过 10000');return}
  if(store&&!r.name){$('planName').focus();toast('请先给方案命名');return}
  if(store){
    let i=custom.findIndex(c=>c.name===r.name)
    if(i<0)i=custom.length
    else if(!confirm('覆盖本地同名方案「'+r.name+'」？'))return
    custom[i]=r;save('rules',custom)
    plan='c'+i;setPref('plan',plan)
  }else{plan=null;r.name=r.name||'临时方案'}
  rule=r;focusKey='';tab='board';$('drawer').close();render()
}
function showSources(){
  if(!snapshot)return
  const s=snapshot.sources||{},flows=all.filter(b=>b.flow!=null).length
  const coverage=[
    ['行情',snapshot.quoteSource||'公开报价'],['交易日',snapshot.tradingDay||'待核实'],['北京时间',snapshot.fetched],
    ['主力净流入',flows+' / '+all.length+' 只'],['正股涨幅',all.filter(b=>b.stockChange!=null).length+' / '+all.length+' 只'],
    ['股东名单匹配',all.filter(b=>b.holders?.major!=null).length+' / '+all.length+' 只'],
    ['强赎 / 下修接口',String(s.redeem??'—')+' / '+String(s.adjust??'—')+' 条'],
    ['日线估算',all.filter(b=>b.adjust.estimated||b.redeem.estimated).length+' 只'],
    ['关联公告池',snapshot.news.length+' 条'+(snapshot.newsSince?' · 自 '+snapshot.newsSince:' · 可能不完整')]
  ]
  popup('数据与计算口径',`${offline?'<p class="notice">当前为独立离线快照，可搜索、筛选和保存标注。实时更新请使用部署站点或本地服务。</p>':''}
    <div class="stats">${coverage.map(([k,v])=>`<div><span>${k}</span><b>${esc(v)}</b></div>`).join('')}</div>
    ${flows<all.length?'<p class="notice">未获得部分或全部当日主力资金流。缺值不参与对应阈值筛选，* 表示沿用同日底表。</p>':''}
    <h3>行情与条款</h3><p>东方财富与新浪提供转债行情，腾讯补齐正股。成交额按人民币计，双低为现价加转股溢价率的百分数。≈ 标明估算值。集思录缺少计数时，使用可核实的触发价和未复权日线估计。盘中计数可能随收盘价变化。未确认的状态显示暂缺。</p>
    <h3>流通与风险</h3><p>流通估值取剩余规模减去最近披露的同名非机构股东持仓或前十大合计，最低为 0。可在详情校准。风险分按高、中、低每项 65、30、10 分累加，最高 100，分级以最高单项为准。风险分不表示违约概率。</p>
    <p>公告按公开时间排序，近 10 日包含采集当日。最新 100 条与底表合并，盘中可能不完整。请以交易所及发行人公告为准。</p>`)
}
function fileDownload(filename,content,mime){
  const url=URL.createObjectURL(new Blob([content],{type:mime}))
  const a=document.createElement('a')
  a.href=url;a.download=filename;document.body.append(a);a.click();a.remove()
  setTimeout(()=>URL.revokeObjectURL(url),10000)
}
function backupMenu(){
  popup('数据与备份',`<div class="menu">
    <button data-action="export">${icon('download',20)}<span>导出标注与选债方案<small>${Object.keys(notes).length} 只标注 · ${custom.length} 个自定义方案 · JSON</small></span>${icon('right')}</button>
    <button data-action="import">${icon('upload',20)}<span>从 JSON 恢复<small>合并到当前浏览器，覆盖相同代码及同名方案</small></span>${icon('right')}</button>
    <button data-action="sources">${icon('info',20)}<span>数据来源与计算口径<small>采集时间、缺失值和估算说明</small></span>${icon('right')}</button></div>
    <p>标注和方案只存在此浏览器的当前站点。清理浏览数据或换设备前请先备份。</p>`)
}
async function importData(){
  const file=$('import').files[0]
  if(!file)return
  $('import').value=''
  try{
    if(file.size>4*1024*1024)throw Error('备份超过 4 MB')
    const data=parseBackup(JSON.parse(await file.text()))
    if(!confirm(`合并 ${Object.keys(data.notes).length} 条标注及 ${data.rules.length} 个方案？同代码和同名方案将由备份覆盖。`))return
    const next={...notes,...data.notes},rules=custom.slice()
    for(const r of data.rules){const i=rules.findIndex(x=>x.name===r.name);rules[i<0?rules.length:i]=r}
    if(!save('notes',next))return
    notes=next
    if(!save('rules',rules)){showData(snapshot);return}
    custom=rules
    if(plan)rule=structuredClone(planById(plan))
    $('popup').close();showData(snapshot);toast('备份已合并')
  }catch(err){toast(err instanceof SyntaxError?'无效 JSON 文件':err.message)}
}
function closeDialog(){
  if($('popup').open){$('popup').close();return}
  if(editing){
    readForm()
    if((drawerInitial!==JSON.stringify(editNote)||$('customTag').value.trim())&&!confirm('放弃尚未保存的标注？'))return
  }
  editing=null;$('drawer').close()
}
function chooseTab(key){
  if(tab==='board'){boardSearch=search;boardFocus=focusKey}
  tab=key;search=tab==='board'?boardSearch:'';focusKey=tab==='board'?boardFocus:'';render()
}
function doAction(action,btn){
  const i=+btn.closest('[data-idx]')?.dataset.idx
  switch(action){
    case 'rules':return ruleEditor()
    case 'close':return closeDialog()
    case 'sources':return showSources()
    case 'density':setPref('compact',!prefs.compact);appearance();toolbar();return
    case 'csv':return fileDownload(`转债榜单-${snapshot.day}.csv`,exportCSV(visible),'text/csv;charset=utf-8')
    case 'export':return fileDownload('转债雷达备份-'+today()+'.json',JSON.stringify({schema:'cb-radar/1',notes,rules:custom},null,2),'application/json;charset=utf-8')
    case 'import':return $('import').click()
    case 'reset':search='';return selectPlan('amount')
    case 'clear':focusKey='';rule={...rule,filters:[],exclude:[]};if(rule.mode==='weighted'||plan?.startsWith('c')){rule.mode='priority';rule.name='临时方案';plan=null}return render()
    case 'note':return detail(btn.dataset.note,true)
    case 'detailStar':editNote.star=!editNote.star;return noteTags()
    case 'addTag':return addTag()
    case 'saveNote':return saveNote()
    case 'addSort':if(draft.sort.length>=Object.keys(METRICS).length)return;draft.sort.push({key:Object.keys(METRICS).find(k=>!draft.sort.some(f=>f.key===k)),dir:'asc',weight:1});return buildFields()
    case 'addFilter':if(draft.filters.length>=32)return;draft.filters.push({key:'price',op:'<=',value:null});return buildFields()
    case 'up':[draft.sort[i],draft.sort[i-1]]=[draft.sort[i-1],draft.sort[i]];return buildFields()
    case 'removeFilter':draft.filters.splice(i,1);return buildFields()
    case 'removeSort':draft.sort.splice(i,1);return buildFields()
    case 'apply':return applyRule(false)
    case 'saveRule':return applyRule(true)
    case 'defaultRule':return loadDraft(BUILTINS.amount)
    case 'deletePlan':{
      const idx=+btn.dataset.delete
      if(!confirm('删除本地方案「'+custom[idx].name+'」？'))return
      custom.splice(idx,1);save('rules',custom)
      if(plan?.startsWith('c')&&+plan.slice(1)>=idx){
        const old=+plan.slice(1)
        if(old===idx){plan='amount';rule=structuredClone(BUILTINS.amount)}else plan='c'+(old-1)
        setPref('plan',plan);render()
      }
      return savedList()
    }
  }
}
document.addEventListener('click',ev=>{
  const btn=ev.target.closest('button')||ev.target.closest('[data-open]')
  if(!btn)return
  const v=btn.dataset
  if(v.action)return doAction(v.action,btn)
  if(v.tab&&snapshot)return chooseTab(v.tab)
  if(v.open)return detail(v.open)
  if(v.focus!==undefined){focusKey=focusKey===v.focus?'':v.focus;tab='board';search='';return render()}
  if(v.scope){newsScope=v.scope;toolbar();return view()}
  if(v.mode){mode=v.mode;setPref('mode',mode);return showData(snapshot)}
  if(v.sort){
    const dir=rule.sort[0].key===v.sort&&rule.sort[0].dir==='desc'?'asc':'desc'
    rule={...rule,mode:'priority',name:METRICS[v.sort].split('（')[0]+(dir==='desc'?'降序':'升序'),sort:[{key:v.sort,dir,weight:1}]}
    plan=null;return render(true)
  }
  if(v.star){
    const n=cleanNote(notes[v.star]);n.star=!n.star
    return persistNote(v.star,n)
  }
  if(v.tag){editNote.tags=editNote.tags.includes(v.tag)?editNote.tags.filter(t=>t!==v.tag):[...editNote.tags,v.tag].slice(0,20);return noteTags()}
  if(v.rmode){draft.mode=v.rmode;return buildFields()}
  if(v.limit){draft.limit=+v.limit;return buildFields()}
  if(v.load)return loadDraft(custom[+v.load])
})
document.addEventListener('input',e=>{
  const el=e.target,key=el.dataset.field
  if(el.id==='q'){search=el.value;view()}
  if(key){
    const row=el.closest('[data-idx]')
    const entry=(row.parentElement.id==='sorts'?draft.sort:draft.filters)[+row.dataset.idx]
    entry[key]=['weight','value'].includes(key)?num(el.value):el.value
  }
})
document.addEventListener('change',e=>{
  const el=e.target
  if(el.id==='plan')return selectPlan(el.value)
  if(el.id==='mineType'){mineType=el.value;view()}
  if(el.id==='ntype'){newsType=el.value;view()}
  if(el.closest('.checks'))draft.exclude=[...document.querySelectorAll('.checks input:checked')].map(c=>c.value)
})
document.addEventListener('keydown',e=>{
  if(e.key==='Enter'&&e.target.id==='customTag'){e.preventDefault();return addTag()}
  if((e.ctrlKey||e.metaKey)&&e.key==='Enter'&&editing){e.preventDefault();return saveNote()}
  if($('drawer').open||$('popup').open)return
  if(e.key==='Escape'&&$('q')){search='';$('q').value='';$('q').blur();view();return}
  if(e.key==='/'&&!e.target.matches('input,textarea,select')&&$('q')){e.preventDefault();$('q').focus();$('q').select()}
  if(e.key==='Enter'&&e.target.matches('tr[data-open]'))detail(e.target.dataset.open)
})
for(const d of [$('drawer'),$('popup')]){
  d.addEventListener('cancel',e=>{e.preventDefault();closeDialog()})
  d.addEventListener('click',e=>{
    if(e.target!==d)return
    const rect=d.getBoundingClientRect()
    if(e.clientX<rect.left||e.clientX>rect.right||e.clientY<rect.top||e.clientY>rect.bottom)closeDialog()
  })
}
$('day').onchange=setDay
$('theme').onclick=()=>{setPref('dark',!prefs.dark);appearance()}
$('more').onclick=backupMenu
$('refresh').onclick=refresh
$('sources').onclick=showSources
$('import').onchange=importData
$('refresh').setAttribute('aria-label',offline?'离线快照说明':'刷新最新数据')
if(offline){$('refresh').innerHTML=icon('archive')+'<span>离线快照</span>'}
init()

