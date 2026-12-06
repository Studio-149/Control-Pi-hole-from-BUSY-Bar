import { device } from "@shared/device";
import manifest from "./appmeta/manifest.json";
import { api, configOf, problem } from "./pihole.ts";
import { remainingSteps, syncPause } from "./pause-meter.ts";
import { clearedPixels, frameIndex } from "./status-frame.ts";
import type { PauseMeter } from "./pause-meter.ts";
import type { Blocking, Config, Problem, Summary } from "./pihole.ts";

type Elements=Parameters<typeof device.DisplayDraw>[0]["elements"];
type Command={enabled:boolean;seconds:number|null};
type View="home"|"menu"|"duration"|"custom"|"confirm"|"setup";
const green="#4FAE78FF", amber="#FFD48BFF", red="#FF5252FF", slate="#B9CCD7FF";
const edgeGreen="#28573CFF", edgeRed="#873434FF";
const white="#FFFFFFFF", grey="#B8B8B8FF", black="#000000FF";
const cards=[
 {mark:"Q",label:"TOTAL QUERIES",ink:"#7DE9FFFF",bg:"#093544FF"},
 {mark:"B",label:"BLOCKED",ink:"#FFA391FF",bg:"#45201CFF"},
 {mark:"%",label:"BLOCK RATE",ink:"#FFD487FF",bg:"#403112FF"},
 {mark:"L",label:"ON LISTS",ink:"#8DE8A8FF",bg:"#173A25FF"},
];
const short=(x:number|null|undefined)=>x===null||x===undefined?"--":x>=1e9?(x/1e9).toFixed(x<1e10?1:0)+"B":x>=1e6?(x/1e6).toFixed(x<1e7?1:0)+"M":x>=1e4?(x/1e3).toFixed(x<1e5?1:0)+"K":String(x);
const grouped=(x:number|null|undefined)=>{
 if(x===null||x===undefined)return "--";
 return x>=10000000?short(x):String(x).replace(/\B(?=(\d{3})+(?!\d))/g,",");
};
const pad=(n:number)=>n<10?"0"+n:String(n);
const remaining=(secs:number)=>secs>=3600?Math.floor(secs/3600)+"h "+pad(Math.floor(secs%3600/60))+"m":Math.floor(secs/60)+":"+pad(secs%60);
const wrap=(i:number,n:number)=>((i%n)+n)%n;
const actions=["Choose pause duration","Enable blocking","Refresh status","Setup help"];
const durations=["30 seconds","Custom duration","2 minutes","5 minutes","15 minutes","Until resumed"];
const times=[30,0,120,300,900,null];
const frontActions=["SET TIME","ENABLE","REFRESH","SETUP"];
const frontDurations=["30 SEC","CUSTOM","2 MIN","5 MIN","15 MIN","UNTIL ON"];
const frontReview=(command:Command|undefined)=>command?.enabled?"ENABLE?":command?.seconds===null?"UNTIL ON?":
 command?.seconds===undefined?"PAUSE?":command.seconds<60?command.seconds+" SEC?":Math.ceil(command.seconds/60)+" MIN?";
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
let view:View="home", selected=0, minutes=10, queued:Command|undefined, acceptedCommand:Command|undefined;
let durationIndex=0, durationBack:View="home", confirmBack:View="home";
let cfg:Config|undefined, client:ReturnType<typeof api>|undefined;
let status:Blocking|undefined, since=0, lastStatsAttempt=0, statsSince=0;
const statsEvery=30000, statsMaxAge=45000;
let metrics:Summary|undefined, pauseMeter:PauseMeter|undefined;
let lastIssue:Problem|undefined, statsIssue=false, busy=false, loading=true, running=true, pendingCheck=false, checking=false, changeInFlight=false;
let notice="", noticeUntil=0, nextPoll=0, settingsLoad=true, ignoreUntil=0;
let drawInFlight=false, redraw=false, acknowledged:Record<string,string>={}, drawNext=0, detached=()=>{};
function statsStale(now:number){return !!metrics&&(statsIssue||now-statsSince>statsMaxAge);}
function noticeFor(text:string){notice=text;noticeUntil=Date.now()+6500;}
function accept(value:Blocking, detect=true, duration?:number){
 const now=Date.now();
 if(detect&&status&&(status.enabled!==value.enabled || (!value.enabled&& (status.seconds===null)!==(value.seconds===null)) ||
    (!value.enabled&&value.seconds!==null&&status.seconds!==null&&Math.abs(value.seconds-Math.max(0,status.seconds-(now-since)/1000))>18))){
   noticeFor(value.enabled?"Blocking resumed":value.seconds===null?"Paused until resumed":"Timed pause changed");
 }
 pauseMeter=syncPause(pauseMeter,value.enabled?null:value.seconds,now,duration);
 status=value;since=now;lastIssue=undefined;
}
async function requestCycle(command?:Command){
 if(!running||busy)return;
 busy=true;pendingCheck=false;changeInFlight=!!command;
 const load=settingsLoad, fromSetup=load&&view==="setup";settingsLoad=false;
 if(load){checking=true;paint();}
 if(command)paint();
 try {
  if(load){
   const fields=await device.AppsSettingsGet({app_id:manifest.id},{timeout:2000});
   let next:Config;
   try{next=configOf(fields.values);}catch(e){if(client)await client.logout();cfg=client=undefined;status=metrics=pauseMeter=undefined;throw e;}
   if(!cfg||cfg.base!==next.base||cfg.password!==next.password){
    if(client)await client.logout();
    cfg=next;client=api(next,async(url,method,headers,body)=>{
      // Stock fetch does not follow redirects and uses built-in TLS trust.
      const res=await fetch(url,{method,headers,body,redirect:"manual"});
      return {status:res.status,read:()=>res.text()};
    });
    status=metrics=pauseMeter=undefined; since=lastStatsAttempt=statsSince=0;statsIssue=false;
   }
  }
  if(!running)return;
  if(!client)throw Error(lastIssue??"SETUP");
  if(command){
   const receipt=await client.set(command);
   if(receipt.state)accept(receipt.state,false,receipt.result==="CONFIRMED"?command.seconds??undefined:undefined);
   else lastIssue="OFFLINE";
   noticeFor(receipt.result==="CONFIRMED"?(command.enabled?"Blocking resumed":command.seconds===null?"Paused until resumed":"Timed pause confirmed"):receipt.result);
  }else accept(await client.state());
  if(!running)return;
  const now=Date.now();
  nextPoll=now+(status?.seconds!==null&&status?.seconds!==undefined&&status.seconds<=15?2500:6000);
  if(lastIssue===undefined&&(load||now-lastStatsAttempt>=statsEvery)){
   lastStatsAttempt=now;
   try{metrics=await client.summary();statsSince=Date.now();statsIssue=false;}catch{statsIssue=true;}
  }
  if(running&&fromSetup&&view==="setup"&&!lastIssue)view="home";
 }catch(e){lastIssue=problem(e);nextPoll=Date.now()+(lastIssue==="AUTH FAILED"||lastIssue==="WAIT & RETRY"?30000:8000);}
 finally{
   busy=false;loading=false;checking=false;changeInFlight=false;
   if(running){paint();if(acceptedCommand){const action=acceptedCommand;acceptedCommand=undefined;void requestCycle(action);}else if(pendingCheck)void requestCycle();}
   else if(client)void client.logout();
 }
}
function refresh(withSettings=false){if(withSettings)settingsLoad=true;if(busy){pendingCheck=true;return;}void requestCycle();}
// Keep the meter separate so a dot change does not resend tile pixels.
function xpm(rows:string[], palette:string[]){
 return ["! XPM2",rows[0].length+" "+rows.length+" "+palette.length+" 1",...palette,...rows].join("\n");
}
function tileBitmap(tiles:boolean){
 const rows:string[]=[];
 for(let y=0;y<15;y++){
  if(tiles&&(y<7||y>=8)){
   const row=y<7?0:2;
   rows.push(String(row).repeat(35)+"."+String(row+1).repeat(35)+".");
  }else rows.push(".".repeat(72));
 }
 return xpm(rows,[". c #000000",...cards.map((c,i)=>i+" c "+c.bg.slice(0,7))]);
}
const tileLayers=[tileBitmap(false),tileBitmap(true)];
const band=(pixels:string,tint:string)=>xpm([pixels],[". c #000000","e c "+tint.slice(0,7)]);
const neutralBand=band("e".repeat(72),slate);
// Retain the four thin sides independently. A timer step only sends changed sides.
function outline(tint:string, from:number, neutral=false):Elements{
 const pixel=(x:number,y:number)=>neutral?(y===15?"e":"."):frameIndex(x,y)>=from?"e":".";
 const row=(y:number)=>Array.from({length:72},(_,x)=>pixel(x,y)).join("");
 const side=(x:number)=>xpm(Array.from({length:14},(_,y)=>pixel(x,y+1)),[". c #000000","e c "+tint.slice(0,7)]);
 return [
  {type:"xpmbitmap",id:"status-top",x:0,y:0,data:band(row(0),tint),z_index:1},
  {type:"xpmbitmap",id:"status-right",x:71,y:1,data:side(71),z_index:1},
  {type:"xpmbitmap",id:"status-strip",x:0,y:15,data:band(row(15),tint),z_index:1},
  {type:"xpmbitmap",id:"status-left",x:0,y:1,data:side(0),z_index:1}
 ];
}
const onFrame=outline(edgeGreen,0), offFrame=outline(edgeRed,0), neutralFrame=outline(slate,0,true);
let lastFrameStep=-1, lastTimerFrame:Elements=[];
function timerFrame(step:number):Elements{
 if(step!==lastFrameStep){lastFrameStep=step;lastTimerFrame=outline(edgeRed,clearedPixels(step));}
 return lastTimerFrame;
}
function snapshot():Elements{
 // First paint sends only the visible startup cue, not invisible dashboard elements.
 if(loading) return [
  {type:"xpmbitmap",id:"status-strip",x:0,y:15,data:neutralBand,z_index:1},
  {type:"text",id:"state",text:"CONNECT",font:"bold",x:36,y:2,align:"top_mid",color:slate,z_index:2},
  {type:"rectangle",id:"rear-bg",display:"back",x:0,y:0,width:148,height:80,fill:"solid",fill_colors:[black],border_width:0,z_index:0},
  {type:"text",id:"rear-head",display:"back",text:"CONNECT PI-HOLE",font:"bold",x:3,y:2,align:"top_left",color:white,z_index:2}
 ];
 const now=Date.now(), timed=status&&!status.enabled&&status.seconds!==null;
 const seconds=timed?Math.max(0,Math.ceil(status!.seconds!-(now-since)/1000)):0;
 const stale=!!status&&(!!lastIssue||now-since>21000);
 const title=changeInFlight?"CHANGING":checking?"CHECKING":stale?"OFFLINE":!status?(lastIssue??"CHECKING"):status.enabled?"ACTIVE":timed?(seconds?"PAUSED "+remaining(seconds):"CHECKING"):"OFF MANUAL";
 const tint=stale||!status?slate:status.enabled?green:timed?amber:red;
 const frame=stale||!status?neutralFrame:status.enabled?onFrame:timed?timerFrame(remainingSteps(pauseMeter,now)):offFrame;
 const nativeHome=view==="home"&&!!status&&!loading;
 const oldStats=statsStale(now);
 const tileFront=nativeHome&&!!metrics&&!oldStats&&!stale;
 const frontWarning=nativeHome?(stale?"OFFLINE":oldStats?"STATS STALE":!metrics&&statsIssue?"NO STATS":undefined):undefined;
 const values=[short(metrics?.total),short(metrics?.blocked),metrics?.percent==null?"--":metrics.percent.toFixed(1)+"%",short(metrics?.gravity)];
 const precise=[grouped(metrics?.total),grouped(metrics?.blocked),values[2],grouped(metrics?.gravity)];
 const frontAction=view==="menu"?frontActions[selected]:view==="duration"?frontDurations[durationIndex]:view==="confirm"?frontReview(queued):undefined;
 const miniTitle=frontAction??frontWarning??title;
 const e:Elements=[
  {type:"xpmbitmap",id:"front-layer",x:0,y:0,data:tileLayers[tileFront?1:0],z_index:0},
  ...frame,
  {type:"text",id:"state",text:tileFront?" ":view==="custom"?minutes+" MIN":view==="setup"?"SETUP":miniTitle,font:miniTitle.length<9&&view==="home"?"bold":"small",x:36,y:miniTitle.length<9&&view==="home"?2:5,align:"top_mid",color:frontWarning?slate:tint,z_index:2},
  {type:"rectangle",id:"rear-bg",display:"back",x:0,y:0,width:148,height:80,fill:"solid",fill_colors:[black],border_width:0,z_index:0}
 ];
 const frontText=(id:string,text:string,x:number,y:number,color:string,right=false)=>e.push({
   type:"text",id,text:text||" ",font:"small",x,y,align:right?"top_right":"top_left",color,z_index:3});
 for(let i=0;i<4;i++){
   const x=i%2*36, y=i<2?1:8, card=cards[i];
   frontText("fl"+i,tileFront?card.mark:"",x+2,y,card.ink);
   frontText("fv"+i,tileFront?values[i]:"",x+33,y,white,true);
 }
 const line=(id:string,text:string,y:number,color=grey,x=3, right=false,bold=false)=>e.push({type:"text",id,display:"back",text:text||" ",font:bold?"bold":"small",color,x,y,align:right?"top_right":"top_left",z_index:2});
 const rule=(id:string,x:number,y:number,width:number,height:number,color:string)=>e.push({type:"rectangle",id,display:"back",x,y,width,height,fill:"solid",fill_colors:[color],border_width:0,z_index:1});
 const header=view==="setup"||!status&&!loading?"CONNECT PI-HOLE":view==="menu"?"BLOCKING ACTIONS":view==="duration"?"PAUSE DURATION":view==="confirm"?"CONFIRM CHANGE":view==="custom"?"CUSTOM PAUSE":"OVERVIEW";
 line("rear-head",header,2,white,3,false,true);
 line("rear-page",nativeHome?title:"",4,nativeHome&&!stale?white:grey,144,true);
 rule("rear-rule",3,16,141,1,"#484848FF");
 const ui=(s:string[])=>{for(let i=0;i<4;i++)line("row"+i,s[i]||"",22+11*i,i===0?white:grey);};
 for(let i=0;i<4;i++){
   const x=3+(i%2)*72, y=i<2?20:43;
   rule("rear-card"+i,x,y,nativeHome?69:1,nativeHome?21:1,nativeHome?"#222222FF":"#00000000");
   line("rear-label"+i,nativeHome?cards[i].label:"",y+1,grey,x+3);
   line("rear-value"+i,nativeHome?precise[i]:"",y+8,oldStats||stale?grey:white,x+3,false,true);
 }
 if(view==="setup"||!status&&!loading&&view==="home"){ui(errorLines[lastIssue??"SETUP"]);line("rear-foot","BACK  Exit",70,grey);}
 else if(view==="menu"){ui(["> "+actions[selected],"  "+actions[wrap(selected+1,actions.length)],"  "+actions[wrap(selected+2,actions.length)],"TURN Select / OK Open"]);line("rear-foot","BACK  Cancel",70);}
 else if(view==="duration"){
  ui(["> "+durations[durationIndex], "  "+durations[wrap(durationIndex+1,durations.length)],
      "  "+durations[wrap(durationIndex+2,durations.length)], "TURN Choose / OK Review"]);
  line("rear-foot","BACK  Cancel",70);
 }
 else if(view==="confirm"){
  ui([queued?.enabled?"Enable DNS blocking":queued?.seconds===null?"Pause until resumed":"Pause "+remaining(queued?.seconds??0),
      queued?.seconds===null&&!queued?.enabled?"No automatic restart":"Applies to this Pi-hole","OK  Confirm","BACK  Do not change"]);
  line("rear-foot","Pi-hole remains online",70);
 } else if(view==="custom"){ui([minutes+" minutes","TURN  Change duration","START  Step 15 minutes","OK  Review pause"]);line("rear-foot","BACK  Cancel",70);}
 else{
   ui(["","","",""]);
   line("rear-foot",stale?"Stale / "+Math.floor((now-since)/1000)+"s  START Retry":oldStats?"Stats stale / "+Math.floor((now-statsSince)/1000)+"s":statsIssue?"Stats unavailable":now<noticeUntil?notice:status&&!status.enabled?"START Enable / OK Actions":"START Pause / OK Actions",70,now<noticeUntil?white:grey);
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
  const stamp=secs+"/"+remainingSteps(pauseMeter,now)+"/"+age+"/"+(statsStale(now)?Math.floor((now-statsSince)/1000):-1)+"/"+(now<noticeUntil)+"/"+(now<drawNext);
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
function chooseDuration(back:View){durationBack=back;durationIndex=0;view="duration";}
function review(command:Command, back:View){queued=command;confirmBack=back;view="confirm";}
function handle(ev:BusyInputEvent){
 if(ev.key==="encoder"){
  if(view==="menu")selected=wrap(selected+ev.delta,actions.length);
  else if(view==="duration")durationIndex=wrap(durationIndex+ev.delta,durations.length);
  else if(view==="custom")minutes=Math.min(1440,Math.max(1,minutes+ev.delta*(Date.now()<ignoreUntil?15:1)));
  else return;
  paint();return;
 }
 if(ev.action!=="short")return;
 if(ev.key==="back"){
  if(changeInFlight||acceptedCommand)return;
  if(view==="home"){finish();return;}
  if(view==="menu"||view==="setup")view="home";
  else if(view==="duration")view=durationBack;
  else if(view==="custom")view="duration";
  else{queued=undefined;view=confirmBack;}
  paint();return;
 }
 if(ev.key==="start"){
  if(view==="custom"){ignoreUntil=Date.now()+4000;noticeFor("Step: 15 minutes");}
  else if(view==="home"&&status&&!lastIssue&&Date.now()-since<=21000&&!changeInFlight&&!acceptedCommand){
   if(status.enabled)chooseDuration("home");
   else review({enabled:true,seconds:null},"home");
  }else if(view==="setup"||view==="home")refresh(true);
  paint();return;
 }
 if(ev.key!=="ok"||changeInFlight||acceptedCommand)return;
 if(view==="setup"){refresh(true);return;}
 if(view==="home"){
  if(!status){view="setup";refresh(true);}
  else{view="menu";selected=status.enabled?0:1;}
 }else if(view==="menu"){
  if(selected===0)chooseDuration("menu");
  else if(selected===1)review({enabled:true,seconds:null},"menu");
  else if(selected===2){view="home";refresh(true);}
  else view="setup";
 }else if(view==="duration"){
  if(durationIndex===1){view="custom";minutes=10;ignoreUntil=0;}
  else review({enabled:false,seconds:times[durationIndex]},"duration");
 }else if(view==="custom")review({enabled:false,seconds:minutes*60},"custom");
 else if(queued){
   const command=queued;queued=undefined;view="home";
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
