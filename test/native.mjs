import assert from 'node:assert/strict';
import {mkdtemp,mkdir,writeFile,rm,readFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {setTimeout as wait} from 'node:timers/promises';
import {pathToFileURL} from 'node:url';
import os from 'node:os';
import {fixture} from './mock-server.mjs';
const exec=promisify(execFile), emu=process.env.BUSY_EMULATOR_DIR;
if(!emu)throw Error('Set BUSY_EMULATOR_DIR to the stock emulator checkout');
const host=process.env.PIHOLE_FIXTURE_HOST||Object.values(os.networkInterfaces()).flat().find(x=>x.family==='IPv4'&&!x.internal)?.address;
assert.ok(host,'Set PIHOLE_FIXTURE_HOST to this host’s test IPv4 address');
const {startServer}=await import(pathToFileURL(join(emu,'packages/server/server.mjs')));
const {encodeScreenPng}=await import(pathToFileURL(join(emu,'packages/server/capture/png.mjs')));
const output=resolve(process.env.BUSY_TEST_OUT||'.busy-test');await mkdir(output,{recursive:true});
const data=await mkdtemp(join(tmpdir(),'busy-pihole-native-'));const f=await fixture(host);let s;
const id='dev.studio149.piholecontrol', archive=resolve('dist',id+'.tgz');
const checks=[];
function ok(c,label){assert.ok(c,label);checks.push(label);console.log('PASS',label);}
try{
 s=await startServer({dataDir:data,port:0,firmware:'1.5.1',allowLocal:[f.port]});
 const request=async(path,method='GET',body)=>{
  const q=await fetch(s.url+path,{method,signal:AbortSignal.timeout(6000),...(body===undefined?{}:{headers:{'Content-Type':'application/json'},body:JSON.stringify(body)})});assert.ok(q.ok,method+' '+path+' '+q.status);return q;
 };
 const cli=(...a)=>exec(process.execPath,[resolve('node_modules/@busy-app/cli/dist/index.js'),...a,'--addr',new URL(s.url).host],{timeout:45000});
 const screen=async(d=0)=>Buffer.from(await(await request('/api/screen?display='+d)).text(),'base64');
 async function shot(n){for(const [i,d] of ['front','back'].entries()) await writeFile(join(output,n+'-'+d+'.png'),encodeScreenPng(d,await screen(i)));}
 async function key(k,n=1){for(let i=0;i<n;i++){await request('/api/input?key='+k,'POST');await wait(190);}await wait(330);}
 async function until(fn,ms=12000){const t=Date.now()+ms;while(Date.now()<t){if(await fn())return true;await wait(170);}return false;}
 async function setting(values){const u='/api/apps/settings?app_id='+id;const v=await(await request(u)).json();await request(u,'PUT',{version:v.version,values});}
 const input={address:'http://'+host+':'+f.port+'/proxy/admin/',password:'synthetic-only',plain_http:true};
 ok((await(await request('/api/version')).json()).api_semver==='27.16.0','stock firmware/API');
 await cli('app','install',archive);await cli('app','run',id);await wait(1800);
 await shot('01-setup');
 ok(f.paths.length===0,'fresh install makes no external request');
 await setting({...input,password:'invalid'});await key('ok');
 ok(await until(()=>f.paths.filter(x=>x==='POST /proxy/api/auth').length===1),'wrong credential rejected after read challenge');
 ok(f.writes.length===0,'bad credential does not change blocking');
 await setting(input);await key('start');
 ok(await until(()=>f.paths.includes('GET /proxy/api/stats/summary')),'read-only setup refresh and summary');
 const frameGreen=frame=>frame.subarray(0,3).equals(Buffer.from([60,87,40]));
 ok(await until(async()=>frameGreen(await screen())),'explicit Setup returns to live dashboard after successful Start retry');
 const active=await screen();await shot('02-overview');ok(f.writes.length===0,'read-only setup leaves blocking untouched');
 const headline=async()=>{
  const rear=await screen(1);
  return Buffer.concat(Array.from({length:15},(_,y)=>rear.subarray(y*80,y*80+45)));
 };
 const overview=await headline();
 await key('up',2);await key('down');
 ok((await headline()).equals(overview)&&(await screen()).equals(active),'turning the wheel at home leaves the dashboard unchanged');
 ok(f.writes.length===0,'dashboard wheel motion never sends a blocking command');
 f.failStats(true);await key('ok');await key('up',2);await key('ok');
 const greenButNotLive=async()=>{const frame=await screen();return frameGreen(frame)&&!frame.equals(active)&&
   frame.subarray((3*72+12)*3,(3*72+12)*3+3).equals(Buffer.from([0,0,0]));};
 ok(await until(greenButNotLive),'failed statistics suppress cached front figures while green blocking remains current');
 await shot('03-stats-stale');
 ok(f.writes.length===0,'partial statistics failure and refresh are read-only');
 f.failStats(false);await key('ok');await key('up',2);await key('ok');
 ok(await until(async()=> (await screen()).equals(active)),'front restores four metrics after summary recovers');
 await key('start');await shot('04-duration');
 const duration=await headline();
 ok(!duration.equals(overview)&&f.writes.length===0,'Start opens duration selection without writing');
 const preset=await screen();
 await key('up');await shot('04b-custom-choice');
 ok(!(await screen()).equals(preset)&&(await headline()).equals(duration),'front changes from the preset to Custom as the wheel turns');
 await key('down');
 ok((await screen()).equals(preset),'front returns to the first preset on reverse');

 await key('ok');await shot('05-confirm');await key('back');
 ok((await headline()).equals(duration),'Back from review returns to the duration picker');
 ok(f.writes.length===0,'Back cancels confirmation');
 await key('ok');await key('ok');
 ok(await until(()=>f.writes.length===1 && f.block().blocking==='disabled'),'30-second pause sent exactly once');
 assert.deepEqual(f.writes[0],{blocking:false,timer:30});
 await wait(700);await shot('06-timed-pause');
 const withoutStatus=frame=>Buffer.concat(Array.from({length:14},(_,y)=>frame.subarray((y+1)*216+3,(y+2)*216-3)));
 const isRed=p=>p.equals(Buffer.from([52,52,135]));
 const isGreen=p=>p.equals(Buffer.from([60,87,40]));
 const range=(n,fn)=>Array.from({length:n},(_,i)=>fn(i));
 const perimeter=[...range(36,i=>36+i),...range(14,i=>(i+1)*72+71),
  ...range(72,i=>15*72+71-i),...range(14,i=>(14-i)*72),...range(36,i=>i)];
 const along=(frame,test)=>perimeter.map(i=>test(frame.subarray(i*3,i*3+3)));
 const lit=frame=>along(frame,isRed).filter(Boolean).length;
 ok(along(active,isGreen).every(Boolean),'blocking on shows a complete dim green outline');
 const early=await screen();
 const pattern=along(early,isRed).map(Number).join('');
 ok(/^0+1+$/.test(pattern)&&pattern.slice(72).includes('1'),'timed pause is a single red arc clearing clockwise from top center');
 ok(await until(async()=>lit(await screen())<lit(early),5500),'perimeter drains without moving the wheel or making another write');
 ok(f.writes.length===1,'countdown never sends a blocking command');
 ok(await until(async()=>{const n=lit(await screen());return n>0&&n<=121;},13000),'countdown rounds the top-right corner');
 await shot('06-mid-countdown');
 ok(withoutStatus(await screen()).equals(withoutStatus(active)),'front keeps all four stats during timed pause');
 ok(!(await screen()).equals(active),'front status strip changes for timed pause');
 await cli('app','stop',id);await cli('app','run',id);await wait(1600);
 ok(f.block().blocking==='disabled'&&f.writes.length===1,'app restart preserves the server timer');
 await key('start');await shot('06b-enable-confirm');
 ok(f.writes.length===1,'Enable shortcut opens confirmation without writing');
 await key('ok');
 ok(await until(()=>f.writes.length===2&&f.block().blocking==='enabled'),'manual resume from timed pause');
 await key('start');await key('up');await key('ok');await key('up',2);await key('ok');await key('ok');
 ok(await until(()=>f.writes.length===3&&f.block().blocking==='disabled'),'custom duration sent');
 assert.deepEqual(f.writes[2],{blocking:false,timer:720});
 const logins=f.paths.filter(x=>x==='POST /proxy/api/auth').length;f.change(true,null);f.expire();
 await key('ok');await key('up');await key('ok');
 ok(await until(()=>f.paths.filter(x=>x==='POST /proxy/api/auth').length>logins),'expired authentication renewed');
 ok(await until(async()=> (await screen()).equals(active)),'front reflects external blocking resume');
 await key('ok');await key('ok');await key('down');await key('ok');await shot('07-indefinite-confirm');
 f.lost();await key('ok');
 ok(await until(()=>f.writes.length===4&&f.block().blocking==='disabled'),'indefinite pause without retry after lost acknowledgement');
 assert.deepEqual(f.writes[3],{blocking:false,timer:null});
 await wait(1600);await shot('08-manual-pause');
 ok(withoutStatus(await screen()).equals(withoutStatus(active)),'front keeps all four stats while blocking is manually off');
 ok(along(await screen(),isRed).every(Boolean),'indefinite pause shows a complete dim red outline');
 f.fail(true);await key('ok');await key('up');await key('ok');await wait(950);await shot('09-offline');ok(f.writes.length===4,'offline refresh sends no blocking change');
 f.fail(false);f.change(false,3);await key('start');await wait(4500);
 ok(await until(async()=> (await screen()).equals(active)),'front automatically recognizes externally resumed blocking');
 await shot('10-recovered');
 // Observe the runtime, not pixels or a fixed sleep: clearing the display is not quitting.
 const launcher=async()=>(await(await request('/_emu/state')).json()).running;
 ok((await launcher())?.id===id,'Pi-hole app is running before Back');
 await request('/_emu/press?key=back','POST');
 ok(await until(async()=>await launcher()===null,5000),'one short Back from home terminates the native app');
 ok(f.writes.length===4,'exiting does not send a blocking change');
 const allowed=new Set(['GET /proxy/api/dns/blocking','POST /proxy/api/dns/blocking','GET /proxy/api/stats/summary','POST /proxy/api/auth','DELETE /proxy/api/auth']);
 ok(f.paths.every(path=>allowed.has(path)),'entire run uses only auth, blocking and aggregate summary endpoints');
 const bytes=await readFile(archive);await writeFile(join(output,'report.json'),JSON.stringify({firmware:'1.5.1',checks,writes:f.writes,packageBytes:bytes.length},null,2));
}finally{await s?.stop();await f.close();await rm(data,{recursive:true,force:true});}
