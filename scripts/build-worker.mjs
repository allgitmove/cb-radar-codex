// Produce one dependency-free Worker from the same modules used by local and Netlify builds.
import fs from 'node:fs'
import path from 'node:path'
import {fileURLToPath} from 'node:url'
const root=fileURLToPath(new URL('../',import.meta.url))
const read=file=>fs.readFileSync(path.join(root,file),'utf8')
const inline=file=>read(file).replace(/^import .+$/gm,'').replace(/^export default handlerFor\(\)$/gm,'').replace(/^export /gm,'')
const repo=process.env.RADAR_REPO||'allgitmove/cb-radar-codex'
if(!/^[\w.-]+\/[\w.-]+$/.test(repo))throw Error('Expected RADAR_REPO=owner/repo')
const feedOrigin='https://raw.githubusercontent.com/'+repo+'/radar-data/'
const files={}
for(const name of ['index.html','style.css','app.mjs','engine.mjs','mark.svg','data/index.json','data/latest.json']){
  files['/'+name]=read('public/'+name)
}
const today=JSON.parse(files['/data/latest.json']).day
let alias=''
for(const day of JSON.parse(files['/data/index.json']).dates.slice(0,2)){
  if(!/^\d{4}-\d{2}-\d{2}$/.test(day))throw Error('Invalid archive date')
  const key='/data/history/'+day+'.json'
  const content=read('public'+key)
  if(day===today && content===files['/data/latest.json'])alias='resources['+JSON.stringify(key)+']=resources["/data/latest.json"]'
  else files[key]=content
}
const output=[inline('public/engine.mjs'),inline('lib/market.mjs'),inline('netlify/functions/refresh.mjs'),
  'const feedOrigin='+JSON.stringify(feedOrigin),'const resources='+JSON.stringify(files),alias,read('lib/worker-route.mjs')].join('\n')
const file=path.resolve(process.argv[2]||'dist/server/index.js')
fs.mkdirSync(path.dirname(file),{recursive:true})
fs.writeFileSync(file,output)
