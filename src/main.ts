import { device } from "@shared/device";
import manifest from "./appmeta/manifest.json";
import { api, configOf, problem } from "./pihole.ts";
import type { Blocking, Config, Problem, Rank, Summary } from "./pihole.ts";

type Elements=Parameters<typeof device.DisplayDraw>[0]["elements"];
type Command={enabled:boolean;seconds:number|null};
type View="home"|"menu"|"custom"|"confirm"|"setup";
const pageTitles=["Overview","DNS traffic","Activity / 24h","Top blocked","Top clients"];
const green="#76F59BFF", amber="#FFD48BFF", slate="#B9CCD7FF";
const white="#FFFFFFFF", grey="#B8B8B8FF", black="#000000FF";
const cards=[
 {mark:"Q",label:"TOTAL QUERIES",ink:"#7DE9FFFF",bg:"#093544FF"},
 {mark:"B",label:"BLOCKED",ink:"#FFA391FF",bg:"#45201CFF"},
 {mark:"%",label:"BLOCK RATE",ink:"#FFD487FF",bg:"#403112FF"},
 {mark:"L",label:"ON LISTS",ink:"#8DE8A8FF",bg:"#173A25FF"},
];
const fmt=(x:number|null|undefined)=>x===null||x===undefined?"--":String(x);
const short=(x:number|null|undefined)=>x===null||x===undefined?"--":x>=1e9?(x/1e9).toFixed(x<1e10?1:0)+"B":x>=1e6?(x/1e6).toFixed(x<1e7?1:0)+"M":x>=1e4?(x/1e3).toFixed(x<1e5?1:0)+"K":String(x);
const grouped=(x:number|null|undefined)=>{
 if(x===null||x===undefined)return "--";
 return x>=10000000?short(x):String(x).replace(/\B(?=(\d{3})+(?!\d))/g,",");
};
const pad=(n:number)=>n<10?"0"+n:String(n);
const remaining=(secs:number)=>secs>=3600?Math.floor(secs/3600)+"h "+pad(Math.floor(secs%3600/60))+"m":Math.floor(secs/60)+":"+pad(secs%60);
const wrap=(i:number,n:number)=>(i+n)%n;
const actions=["Enable blocking","Pause 30 sec","Pause 2 min","Pause 5 min","Pause 15 min","Custom pause","Pause until resumed","Refresh status","Setup help"];
const times=[0,30,120,300,900];
const errorLines:Record<Problem, string[]> = {
  "SETUP":["Open your BAR's Web UI","Apps > Control Pi-hole","Set dashboard URL/password","START  Reload and test"],
  "BAD URL":["Use an explicit http(s) URL","No query, login or fragment","Edit in BAR Web UI > Apps","START  Reload and test"],
  "HTTP LOCKED":["Prefer trusted HTTPS","HTTP needs explicit opt-in","Trusted local network only","START  Reload and test"],
  "AUTH FAILED":["Check v6 app password","Pi-hole Settings > API","Wait 30s after bad login","START  Reload and test"],
  "OFFLINE":["Check Wi-Fi and Pi-hole URL","Check HTTPS certificate","No TLS bypass or fallback","START  Read-only retry"],
  "NOT PI-HOLE":["Use Pi-hole v6 dashboard URL","Check proxy and port","Redirects are not followed","START  Reload and test"],
  "BAD REPLY":["Unexpected or large reply","Check Pi-hole API version","No change assumed","START  Read-only retry"],
  "WAIT & RETRY":["Pi-hole rate-limited the Bar","Wait before retrying","No change assumed","START  Read-only retry"]
};
let view:View="home", page=0, selected=0, minutes=10, queued:Command|undefined, acceptedCommand:Command|undefined;
let cfg:Config|undefined, client:ReturnType<typeof api>|undefined;
let status:Blocking|undefined, since=0, lastStats=0, lastHistory=0, lastRank=[0,0];
let metrics:Summary|undefined, history:(number|null)[]=[], ranking:[Rank[],Rank[]]=[[],[]];
let lastIssue:Problem|undefined, statsIssue=false, busy=false, loading=true, running=true, pendingCheck=false, checking=false, changeInFlight=false;
let notice="", noticeUntil=0, nextPoll=0, settingsLoad=true, ignoreUntil=0;
let drawInFlight=false, redraw=false, acknowledged:Record<string,string>={}, drawNext=0, detached=()=>{};
function noticeFor(text:string){notice=text;noticeUntil=Date.now()+6500;}
function accept(value:Blocking, detect=true){
 const now=Date.now();
 if(detect&&status&&(status.enabled!==value.enabled || (!value.enabled&& (status.seconds===null)!==(value.seconds===null)) ||
    (!value.enabled&&value.seconds!==null&&status.seconds!==null&&Math.abs(value.seconds-Math.max(0,status.seconds-(now-since)/1000))>18))){
   noticeFor(value.enabled?"Blocking resumed":value.seconds===null?"Paused until resumed":"Timed pause changed");
 }
 status=value;since=now;lastIssue=undefined;
}
async function requestCycle(command?:Command){
 if(!running||busy)return;
 busy=true;pendingCheck=false;changeInFlight=!!command;
 const load=settingsLoad;settingsLoad=false;
 if(load){checking=true;paint();}
 if(command)paint();
 try {
  if(load){
   const fields=await device.AppsSettingsGet({app_id:manifest.id},{timeout:2000});
   let next:Config;
   try{next=configOf(fields.values);}catch(e){if(client)await client.logout();cfg=client=undefined;status=metrics=undefined;throw e;}
   if(!cfg||cfg.base!==next.base||cfg.password!==next.password||cfg.names!==next.names){
    if(client)await client.logout();
    cfg=next;client=api(next,async(url,method,headers,body)=>{
      // Stock fetch does not follow redirects and uses built-in TLS trust.
      const res=await fetch(url,{method,headers,body,redirect:"manual"});
      return {status:res.status,read:()=>res.text()};
    });
    status=metrics=undefined; page=0; history=[];ranking=[[],[]];since=lastStats=lastHistory=0;lastRank=[0,0];statsIssue=false;
   }
  }
  if(!running)return;
  if(!client)throw Error(lastIssue??"SETUP");
  if(command){
   const receipt=await client.set(command);
   if(receipt.state)accept(receipt.state,false);
   else lastIssue="OFFLINE";
   noticeFor(receipt.result==="CONFIRMED"?(command.enabled?"Blocking resumed":command.seconds===null?"Paused until resumed":"Timed pause confirmed"):receipt.result);
  }else accept(await client.state());
  if(!running)return;
  const now=Date.now(), target=page;
  nextPoll=now+(status?.seconds!==null&&status?.seconds!==undefined&&status.seconds<=15?2500:6000);
  if(lastIssue===undefined&&now-lastStats>30000){
   lastStats=now;
   try{metrics=await client.summary();statsIssue=false;}catch{statsIssue=true;}
  }
  if(running&&view==="home"&&target===2&&now-lastHistory>60000){
    lastHistory=now;try{history=await client.history();}catch{history=[];}
  } else if(running&&view==="home"&&target>=3&&cfg?.names&&now-lastRank[target-3]>60000){
    lastRank[target-3]=now;try{ranking[target-3]=await client.rank(target===4);}catch{ranking[target-3]=[];}
  }
 }catch(e){lastIssue=problem(e);nextPoll=Date.now()+(lastIssue==="AUTH FAILED"||lastIssue==="WAIT & RETRY"?30000:8000);}
 finally{
   busy=false;loading=false;checking=false;changeInFlight=false;
   if(running){paint();if(acceptedCommand){const action=acceptedCommand;acceptedCommand=undefined;void requestCycle(action);}else if(pendingCheck)void requestCycle();}
   else if(client)void client.logout();
 }
}
function refresh(withSettings=false){if(withSettings)settingsLoad=true;if(busy){pendingCheck=true;return;}void requestCycle();}
// A single retained image per display replaces 61 rectangle overlays.
function xpm(rows:string[], palette:string[]){
 return ["! XPM2",rows[0].length+" "+rows.length+" "+palette.length+" 1",...palette,...rows].join("\n");
}
function frontLayer(tiles:boolean, chart:boolean, stale:boolean, tint:string, dash:number, data:(number|null)[], max:number){
 const rows:string[]=[];
 for(let y=0;y<15;y++){
  if(tiles&&(y<7||y>=8)){
   const row=y<7?0:2;
   rows.push((stale?"s":String(row)).repeat(35)+"."+(stale?"s":String(row+1)).repeat(35)+".");
  }else if(chart&&y<14){
   let line="";
   for(let i=0;i<24;i++){
    const v=data[i], h=Math.max(1,Math.round((v??0)/max*13));
    line+="."+(y>=14-h?(v==null?"d":"g"):"." ).repeat(2);
   }
   rows.push(line);
  }else rows.push(".".repeat(72));
 }
 let edge="";
 for(let i=0;i<12;i++)edge+=(i%dash===0?"e":".").repeat(6);
 rows.push(edge);
 return xpm(rows,[". c #000000","s c #222222","d c #152D35","g c #6FDFF3","e c "+tint.slice(0,7),
    ...cards.map((c,i)=>i+" c "+c.bg.slice(0,7))]);
}
function rearChart(visible:boolean, data:(number|null)[], max:number){
 if(!visible)return xpm(["."],[". c #000000"]);
 const rows:string[]=[];
 for(let y=0;y<23;y++){
  let line="";
  for(let i=0;i<24;i++){
   const v=data[i], h=Math.max(1,Math.round((v??0)/max*23));
   line+=(y>=23-h?(v==null?"d":"g"):"." ).repeat(4)+"..";
  }
  rows.push(line);
 }
 return xpm(rows,[". c #000000","d c #323232","g c #BEBEBE"]);
}
function snapshot():Elements{
 const now=Date.now(), timed=status&&!status.enabled&&status.seconds!==null;
 const seconds=timed?Math.max(0,Math.ceil(status!.seconds!-(now-since)/1000)):0;
 const stale=!!status&&(!!lastIssue||now-since>21000);
 const title=loading?"CONNECT":changeInFlight?"CHANGING":checking?"CHECKING":stale?"OFFLINE":!status?(lastIssue??"CHECKING"):status.enabled?"ACTIVE":timed?(seconds?"PAUSED "+remaining(seconds):"CHECKING"):"OFF MANUAL";
 const tint=stale||!status?slate:status.enabled?green:amber;
 const foot=stale?(notice==="CHECK STATUS"&&now<noticeUntil?"CHECK STATUS / START":"OFFLINE / START Retry"):now<noticeUntil?notice:"TURN Stats / OK Actions";
 const nativeHome=view==="home"&&page===0&&!!status&&!loading;
 const visual=view==="home"&&!!status&&!!metrics;
 const tileFront=visual&&page===0, trafficFront=visual&&page===1, historyFront=visual&&page===2&&!!history.length;
 const values=[short(metrics?.total),short(metrics?.blocked),metrics?.percent==null?"--":metrics.percent.toFixed(1)+"%",short(metrics?.gravity)];
 const precise=[grouped(metrics?.total),grouped(metrics?.blocked),values[2],grouped(metrics?.gravity)];
 const frontAction=view==="menu"?(selected===0?"ENABLE":"ACTIONS"):view==="confirm"?(queued?.enabled?"ENABLE?":"PAUSE?"):undefined;
 const miniTitle=frontAction??(trafficFront?"DNS TRAFFIC":visual&&page===2?"ACTIVITY":visual&&page===3?"TOP BLOCKED":visual&&page===4?"TOP CLIENTS":title);
 let max=1;for(const h of history)max=Math.max(max,h??0);
 const dash=!status||stale||status.enabled||view!=="home"?1:timed?2:3;
 const e:Elements=[
  {type:"xpmbitmap",id:"front-layer",x:0,y:0,data:frontLayer(tileFront,historyFront,stale,tint,dash,history,max),z_index:0},
  {type:"text",id:"state",text:tileFront||historyFront?" ":view==="custom"?minutes+" MIN":view==="setup"?"SETUP":miniTitle,font:miniTitle.length<9&&view==="home"&&!trafficFront?"bold":"small",x:36,y:trafficFront?1:miniTitle.length<9&&view==="home"?2:5,align:"top_mid",color:tint,z_index:2},
  {type:"rectangle",id:"rear-bg",display:"back",x:0,y:0,width:148,height:80,fill:"solid",fill_colors:[black],border_width:0,z_index:0}
 ];
 const frontText=(id:string,text:string,x:number,y:number,color:string,right=false)=>e.push({
   type:"text",id,text:text||" ",font:"small",x,y,align:right?"top_right":"top_left",color,z_index:3});
 for(let i=0;i<4;i++){
   const x=i%2*36, y=i<2?0:8, card=cards[i];
   frontText("fl"+i,tileFront?card.mark:trafficFront&&i===2?"C "+short(metrics?.cached):"",x+2,y,card.ink);
   frontText("fv"+i,tileFront?values[i]:trafficFront&&i===3?"F "+short(metrics?.forwarded):"",x+33,y,stale?grey:white,true);
 }
 const line=(id:string,text:string,y:number,color=grey,x=3, right=false,bold=false)=>e.push({type:"text",id,display:"back",text:text||" ",font:bold?"bold":"small",color,x,y,align:right?"top_right":"top_left",z_index:2});
 const rule=(id:string,x:number,y:number,width:number,height:number,color:string)=>e.push({type:"rectangle",id,display:"back",x,y,width,height,fill:"solid",fill_colors:[color],border_width:0,z_index:1});
 const header=view==="setup"||!status&&!loading?"CONNECT PI-HOLE":view==="menu"?"BLOCKING ACTIONS":view==="confirm"?"CONFIRM CHANGE":view==="custom"?"CUSTOM PAUSE":pageTitles[page].toUpperCase();
 line("rear-head",header,2,white,3,false,true);
 line("rear-page",view==="home"&&status?(nativeHome?title:(page+1)+"/"+(cfg?.names?5:3)):"",4,nativeHome&&!stale?white:grey,144,true);
 rule("rear-rule",3,16,141,1,"#484848FF");
 const ui=(s:string[])=>{for(let i=0;i<4;i++)line("row"+i,s[i]||"",22+11*i,i===0?white:grey);};
 e.push({type:"xpmbitmap",display:"back",id:"chart",x:4,y:33,data:rearChart(view==="home"&&page===2,history,max),z_index:1});
 for(let i=0;i<4;i++){
   const x=3+(i%2)*72, y=i<2?20:43;
   rule("rear-card"+i,x,y,nativeHome?69:1,nativeHome?21:1,nativeHome?"#222222FF":"#00000000");
   line("rear-label"+i,nativeHome?cards[i].label:"",y+1,grey,x+3);
   line("rear-value"+i,nativeHome?precise[i]:"",y+8,white,x+3,false,true);
 }
 if(view==="setup"||!status&&!loading&&view==="home"){ui(errorLines[lastIssue??"SETUP"]);line("rear-foot","BACK  Exit",70,grey);}
 else if(view==="menu"){ui(["> "+actions[selected],"  "+actions[wrap(selected+1,actions.length)],"  "+actions[wrap(selected+2,actions.length)],"TURN Select / OK Open"]);line("rear-foot","BACK  Cancel",70);}
 else if(view==="confirm"){
  ui([queued?.enabled?"Enable DNS blocking":queued?.seconds===null?"Pause until resumed":"Pause "+remaining(queued?.seconds??0),
      queued?.seconds===null&&!queued?.enabled?"No automatic restart":"Applies to this Pi-hole","OK  Confirm","BACK  Do not change"]);
  line("rear-foot","Pi-hole remains online",70);
 } else if(view==="custom"){ui([minutes+" minutes","TURN  Change duration","START  Step 15 minutes","OK  Review pause"]);line("rear-foot","BACK  Cancel",70);}
 else if(page===0){
   ui(["","","",""]);
   line("rear-foot",stale?"Stale / "+Math.floor((now-since)/1000)+"s  START Retry":now<noticeUntil?notice:statsIssue?"Stats unavailable":status&&!status.enabled?"START Enable / OK Actions":fmt(metrics?.clients)+" clients / 24h  OK Actions",70,now<noticeUntil?white:grey);
 }else if(page===1){
   ui(["Cached     "+fmt(metrics?.cached),"Forwarded "+fmt(metrics?.forwarded),"Total       "+fmt(metrics?.total),stale?"Stale stats; check connection":"Pi-hole  /  Last 24h"]);
   line("rear-foot",foot,70);
 }else if(page===2){
   ui([history.length?"":"No history available","","","Queries/hour   older > now"]);
   line("rear-foot",foot,70);
 }else{
   const rows=ranking[page-3];
   ui(rows.length? rows.map((r,i)=>(i+1)+" "+r.label.slice(0,18)+" "+short(r.count)).concat(stale?"Stale / Last 24h":"Last 24h") : ["No visible entries","Server privacy may hide data"]);
   line("rear-foot",foot,70);
 }
 return e;
}
let lastClock="";
function paint(fromClock=false){
 if(!running)return;
 if(fromClock){
  const now=Date.now();
  const secs=status&&!status.enabled&&status.seconds!==null?Math.max(0,Math.ceil(status.seconds-(now-since)/1000)):-1;
  const age=status&&(lastIssue||now-since>21000)?Math.floor((now-since)/1000):-1;
  const stamp=secs+"/"+age+"/"+(now<noticeUntil)+"/"+(now<drawNext);
  if(stamp===lastClock&&Object.keys(acknowledged).length>0)return;
  lastClock=stamp;
 }
 if(drawInFlight){redraw=true;return;}
 if(Date.now()<drawNext)return;
 const elements=snapshot(), next:Record<string,string>={};
 const changed=elements.filter(el=>{const key=el.type==="xpmbitmap"?el.data:JSON.stringify(el);next[el.id]=key;return acknowledged[el.id]!==key;});
 if(changed.length===0)return;
 drawInFlight=true;redraw=false;
 void device.DisplayDraw({application_name:manifest.id,priority:50,elements:changed},{timeout:1600}).then(
    ()=>{acknowledged=next;},()=>{acknowledged={};drawNext=Date.now()+500;}
 ).then(()=>{drawInFlight=false;if(redraw)paint();});
}
function finish(){
 running=false;clearInterval(tick);detached();
 // Do not wait on a remote request to exit. If idle, release the session.
 if(!busy&&client)void client.logout();
}
function handle(ev:BusyInputEvent){
 if(ev.key==="encoder"){
  if(view==="menu")selected=wrap(selected+ev.delta,actions.length);
  else if(view==="custom")minutes=Math.min(1440,Math.max(1,minutes+ev.delta*(Date.now()<ignoreUntil?15:1)));
  else if(view==="home"&&status){page=wrap(page+ev.delta,cfg?.names?5:3);if(page>=2&&Date.now()-(page===2?lastHistory:lastRank[page-3])>60000)refresh();}
  paint();return;
 }
 if(ev.action!=="short")return;
 if(ev.key==="back"){
  if(changeInFlight||acceptedCommand)return;
  if(view==="home"){finish();return;}
  if(view==="menu"||view==="setup")view="home";
  else{queued=undefined;view="menu";}
  paint();return;
 }
 if(ev.key==="start"){
  if(view==="custom"){ignoreUntil=Date.now()+4000;noticeFor("Step: 15 minutes");}
  else if(view==="home"&&status&&!status.enabled&&!lastIssue&&Date.now()-since<=21000&&!changeInFlight&&!acceptedCommand){
   queued={enabled:true,seconds:null};view="confirm";
  }else if(view==="setup"||view==="home")refresh(true);
  paint();return;
 }
 if(ev.key!=="ok"||changeInFlight||acceptedCommand)return;
 if(view==="setup"){refresh(true);return;}
 if(view==="home"){
  if(!status){view="setup";refresh(true);}
  else{view="menu";selected=status.enabled?1:0;}
 }else if(view==="menu"){
  if(selected===7){view="home";refresh(true);}
  else if(selected===8){view="setup";}
  else if(selected===5){view="custom";minutes=10;ignoreUntil=0;}
  else{queued={enabled:selected===0,seconds:selected===0||selected===6?null:times[selected]};view="confirm";}
 }else if(view==="custom"){queued={enabled:false,seconds:minutes*60};view="confirm";}
 else if(queued){
   const command=queued;queued=undefined;view="home";page=0;
   if(busy){acceptedCommand=command;noticeFor("Queued: checking status");}
   else void requestCycle(command);
 }
 paint();
}
const tick=setInterval(()=>{
 if(!busy&&(Date.now()>=nextPoll||pendingCheck))void requestCycle();
 paint(true);
},250);
detached=listen("input",handle);
paint();void requestCycle();
