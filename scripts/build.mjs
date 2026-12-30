import fs from 'node:fs'
import path from 'node:path'
import {fileURLToPath} from 'node:url'
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..')
const publicDir=path.join(root,'public')
const read=file=>fs.readFileSync(path.join(publicDir,file),'utf8')
const target=path.resolve(root,process.argv[2]||'dist')
const write=(name,content)=>fs.writeFileSync(path.join(target,name),content)
fs.mkdirSync(target,{recursive:true})
const files=['index.html','app.mjs','engine.mjs','mark.svg','style.css','data']
for(const file of files)fs.cpSync(path.join(publicDir,file),path.join(target,file),{recursive:true})
const source=process.env.RADAR_REPO||process.env.REPOSITORY_URL||''
const match=source.match(/^(?:(?:https?:\/\/|git@|ssh:\/\/git@)github\.com[/:])?([a-zA-Z0-9-]+\/[\w.-]+?)(?:\.git)?\/?$/)
if(source&&!match)throw Error('Use a public GitHub repository or set RADAR_REPO to owner/repo.')
const feed=match?'https://raw.githubusercontent.com/'+match[1]+'/radar-data/':'/data/'
write('_redirects','/feed/*  '+feed+':splat  200\n')
console.log('Snapshot source:',feed)
if(process.argv.includes('--offline')){
  const json=obj=>JSON.stringify(obj).replaceAll('<','\\u003c').replaceAll('>','\\u003e').replaceAll('&','\\u0026')
  const base=JSON.parse(read('data/latest.json'))
  const history={}
  for(const date of JSON.parse(read('data/index.json')).dates){
    if(!/^\d{4}-\d{2}-\d{2}$/.test(date))continue
    const day=JSON.parse(read('data/history/'+date+'.json'))
    if(date!==base.day||day.fetched!==base.fetched)history[date]=day
  }
  const icon='data:image/svg+xml;base64,'+Buffer.from(read('mark.svg')).toString('base64')
  const engine=read('engine.mjs').replace(/^export /gm,'')
  const app=read('app.mjs').replace(/^import \{(.+?)\} from '\.\/engine\.mjs'/,(line,refs)=>{
    const names=refs.replace(/ as \w+/g,'')
    return `const {${refs.replaceAll(' as ',':')}}=(()=>{${engine}\nreturn {${names}}})()`
  })
  const body=read('index.html').replaceAll('./mark.svg',icon)
    .replace('<link rel="stylesheet" href="./style.css">',()=>'<style>'+read('style.css')+'</style>')
    .replace('<script type="module" src="./app.mjs"></script>',()=>`<script type="module">window.RADAR_OFFLINE=${json(base)};window.RADAR_HISTORY=${json(history)};\n${app}\n</script>`)
  write('转债雷达-离线版.html',body)
}
