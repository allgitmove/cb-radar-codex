import {collect} from '../../lib/market.mjs'

const headers={'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Content-Type':'application/json; charset=utf-8'}
export function handlerFor(load=collect,clock=Date.now){
  let cached,until=0,flight
  return async function refresh(request){
    if(request.method!=='GET')return new Response('{"error":"只支持 GET"}',{status:405,headers:{...headers,Allow:'GET'}})
    try{
      if(!cached||clock()>=until){
        flight??=load().then(s=>{cached=JSON.stringify(s);until=clock()+15000}).finally(()=>{flight=null})
        await flight
      }
      return new Response(cached,{headers})
    }catch{
      return new Response('{"error":"暂时无法核实全市场报价，已保留上次数据。"}',{status:503,headers})
    }
  }
}
export default handlerFor()

