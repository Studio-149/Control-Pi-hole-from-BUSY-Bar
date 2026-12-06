import http from 'node:http';
export async function fixture(host) {
 const writes=[],paths=[];
 let expires=0, enabled=true, blockedIndefinitely=false, fail=false, failStats=false, valid=false, lost=false, redirected=false;
 const sid='MockSidTestOnly-012345';
 const change=(blocking,timer)=>{enabled=blocking;expires=!blocking&&timer?Date.now()+timer*1000:0;blockedIndefinitely=!blocking&&!timer;};
 const block=()=>{if(expires&&expires<=Date.now()){expires=0;enabled=true;}
   return {blocking:enabled?'enabled':'disabled',timer:enabled||blockedIndefinitely?null:(expires-Date.now())/1000};};
 const server=http.createServer(async(req,res)=>{
  const reply=(status,j)=>res.writeHead(status,{'Content-Type':'application/json'}).end(JSON.stringify(j));
  const path=req.url, method=req.method;paths.push(method+' '+path);
  if(fail)return reply(503,{});
  if(redirected){res.writeHead(307,{Location:'http://127.0.0.1:39193/not-allowed'}).end();return;}
  if(path==='/foreign')return reply(404,{});
  if(path==='/proxy/api/auth'&&method==='POST'){
   let buf='';for await(const chunk of req)buf+=chunk;
   const data=JSON.parse(buf);if(data.password!=='synthetic-only')return reply(401,{session:{valid:false,sid:null}});
   valid=true;return reply(200,{session:{valid:true,sid}});
  }
  if(!valid||req.headers['x-ftl-sid']!==sid)return reply(401,{});
  if(path==='/proxy/api/auth'&&method==='DELETE'){valid=false;res.writeHead(204).end();return;}
  if(path==='/proxy/api/dns/blocking'){
   if(method==='POST'){
    let buf='';for await(const chunk of req)buf+=chunk;
    const {blocking,timer}=JSON.parse(buf);writes.push({blocking,timer});change(blocking,timer);
    if(lost){lost=false;req.socket.destroy();return;}
   }
   return reply(200,block());
  }
  if(path==='/proxy/api/stats/summary')return failStats?reply(503,{}):reply(200,{queries:{total:28436,blocked:4031,percent_blocked:14.17,forwarded:15642,cached:8763},clients:{active:14},gravity:{domains_being_blocked:118943}});
  reply(404,{});
 });
 await new Promise((ok,no)=>{server.once('error',no);server.listen(0,host,ok);});
 return {port:server.address().port,writes,paths,block,change,expire:()=>valid=false,fail:v=>fail=v,failStats:v=>failStats=v,lost:()=>lost=true,redirect:v=>redirected=v,close:()=>new Promise(r=>server.close(r))};
}
