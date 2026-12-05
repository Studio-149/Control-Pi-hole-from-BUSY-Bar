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
 await setting({...input,password:'invalid'});await key('start');
 ok(await until(()=>f.paths.filter(x=>x==='POST /proxy/api/auth').length===1),'wrong credential rejected after read challenge');
 ok(f.writes.length===0,'bad credential does not change blocking');
 await setting(input);await key('start');
 ok(await until(()=>f.paths.includes('GET /proxy/api/stats/summary')),'read-only setup refresh and summary');
 await wait(900);const active=await screen();await shot('02-overview');ok(f.writes.length===0,'read-only setup leaves blocking untouched');
 const headline=async()=>{
  const rear=await screen(1);
  return Buffer.concat(Array.from({length:15},(_,y)=>rear.subarray(y*80,y*80+45)));
 };
 const overview=await headline();
 await key('up',2);await key('down');
 ok((await headline()).equals(overview)&&(await screen()).equals(active),'turning the wheel at home leaves the dashboard unchanged');
 ok(f.writes.length===0,'dashboard wheel motion never sends a blocking command');
 await key('ok');await key('ok');await shot('05-confirm');await key('back');
 ok(f.writes.length===0,'Back cancels confirmation');
 await key('ok');await key('ok');
 ok(await until(()=>f.writes.length===1 && f.block().blocking==='disabled'),'30-second pause sent exactly once');
 assert.deepEqual(f.writes[0],{blocking:false,timer:30});
 await wait(700);await shot('06-timed-pause');
 const withoutStatus=frame=>frame.subarray(0,72*15*3);
 const edge=frame=>frame.subarray(72*15*3);
 const isRed=p=>p[2]>200 && p[1]<120 && p[0]<120;
 const isGreen=p=>p[1]>200 && p[2]<160;
 const lit=frame=>Array.from({length:72},(_,x)=>edge(frame).subarray(x*3,x*3+3)).filter(p=>p.some(Boolean)).length;
 const flat=(frame,test)=>Array.from({length:72},(_,x)=>edge(frame).subarray(x*3,x*3+3)).every(test);
 ok(flat(active,isGreen),'blocking on shows a solid green edge');
 const early=await screen();
 ok(lit(early)>0 && lit(early)<=36,'timed pause shows discrete amber segments');
 ok(await until(async()=>lit(await screen())<lit(early),5500),'segments drain without moving the wheel or making another write');
 ok(f.writes.length===1,'countdown never sends a blocking command');
 ok(withoutStatus(await screen()).equals(withoutStatus(active)),'front keeps all four stats during timed pause');
 ok(!(await screen()).equals(active),'front status strip changes for timed pause');
 await cli('app','stop',id);await cli('app','run',id);await wait(1600);
 ok(f.block().blocking==='disabled'&&f.writes.length===1,'app restart preserves the server timer');
 await key('start');await shot('06b-enable-confirm');
 ok(f.writes.length===1,'Enable shortcut opens confirmation without writing');
 await key('ok');
 ok(await until(()=>f.writes.length===2&&f.block().blocking==='enabled'),'manual resume from timed pause');
 await key('ok');await key('up',4);await key('ok');await key('up',2);await key('ok');await key('ok');
 ok(await until(()=>f.writes.length===3&&f.block().blocking==='disabled'),'custom duration sent');
 assert.deepEqual(f.writes[2],{blocking:false,timer:720});
 const logins=f.paths.filter(x=>x==='POST /proxy/api/auth').length;f.change(true,null);f.expire();
 await key('ok');await key('down',2);await key('ok');
 ok(await until(()=>f.paths.filter(x=>x==='POST /proxy/api/auth').length>logins),'expired authentication renewed');
 ok(await until(async()=> (await screen()).equals(active)),'front reflects external blocking resume');
 await key('ok');await key('up',5);await key('ok');await shot('07-indefinite-confirm');
 f.lost();await key('ok');
 ok(await until(()=>f.writes.length===4&&f.block().blocking==='disabled'),'indefinite pause without retry after lost acknowledgement');
 assert.deepEqual(f.writes[3],{blocking:false,timer:null});
 await wait(1600);await shot('08-manual-pause');
 ok(withoutStatus(await screen()).equals(withoutStatus(active)),'front keeps all four stats while blocking is manually off');
 ok(flat(await screen(),isRed),'indefinite pause shows a solid red edge');
 f.fail(true);await key('ok');await key('down',2);await key('ok');await wait(950);await shot('09-offline');ok(f.writes.length===4,'offline refresh sends no blocking change');
 f.fail(false);f.change(false,3);await key('start');await wait(4500);
 ok(await until(async()=> (await screen()).equals(active)),'front automatically recognizes externally resumed blocking');
 await shot('10-recovered');
 await key('back');await wait(850);
 const allowed=new Set(['GET /proxy/api/dns/blocking','POST /proxy/api/dns/blocking','GET /proxy/api/stats/summary','POST /proxy/api/auth','DELETE /proxy/api/auth']);
 ok(f.paths.every(path=>allowed.has(path)),'entire run uses only auth, blocking and aggregate summary endpoints');
 const bytes=await readFile(archive);await writeFile(join(output,'report.json'),JSON.stringify({firmware:'1.5.1',checks,writes:f.writes,packageBytes:bytes.length},null,2));
}finally{await s?.stop();await f.close();await rm(data,{recursive:true,force:true});}
