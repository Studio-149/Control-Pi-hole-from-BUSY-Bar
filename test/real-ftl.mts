import assert from 'node:assert/strict';
import {setTimeout as wait} from 'node:timers/promises';
import {execFileSync} from 'node:child_process';
import { api } from '../src/pihole.ts';
import { remainingSteps, syncPause } from '../src/pause-meter.ts';
// Only use the loopback-bound disposable container in the accompanying script.
const port=process.env.FTL_FIXTURE_PORT;
assert.ok(port&&/^\d+$/.test(port));
const instance=process.env.FTL_FIXTURE_NAME;
assert.ok(instance&&/^busy-pihole-fixture-[0-9]+$/.test(instance));
const dns=()=>assert.equal(execFileSync('docker',['exec',instance,'dig','+short','+time=2','+tries=1','@127.0.0.1','localhost','A'],{encoding:'utf8'}).trim(),'127.0.0.1');
const base='http://127.0.0.1:'+port+'/api';
const transport=async(path:string, method='GET', sid?:string, body?:unknown)=>{
  const response=await fetch(base+path,{method,signal:AbortSignal.timeout(6000),
    headers:{...(sid?{'X-FTL-SID':sid}:{}),...(body===undefined?{}:{'Content-Type':'application/json'})},
    ...(body===undefined?{}:{body:JSON.stringify(body)})});
  assert.equal(response.status,method==='DELETE'?204:200,method+' '+path+' in fixture');if(method==='DELETE')return;
  return response.json();
};
const admin=(await transport('/auth','POST',undefined,{password:'Disposable-fixture-only-729'})).session;
assert.ok(admin.valid);
const generated=await transport('/auth/app','GET',admin.sid);
const hash=generated.app?.hash??generated.app?.pwhash;
const password=generated.app?.password;
assert.ok(typeof hash==='string'&&hash.length>0&&typeof password==='string'&&password.length>0,
          'Expected generated fixture credential fields; got '+Object.keys(generated.app??{}).join(','));
await transport('/config','PATCH',admin.sid,{config:{webserver:{api:{app_pwhash:hash}}}});
// Saving a new app credential invalidates active sessions, including admin.
const check=(await transport('/auth','POST',undefined,{password:'Disposable-fixture-only-729'})).session;
assert.ok(check.valid);
const cfg=await transport('/config','GET',check.sid);
assert.equal(cfg.config.webserver.api.app_sudo,false);
await transport('/auth','DELETE',check.sid);
let wrote=0;
const f=api({base,password},async(url,method,headers,body)=>{
  if(url.endsWith('/dns/blocking')&&method==='POST')wrote++;
  const r=await fetch(url,{method,headers,body,redirect:'manual',signal:AbortSignal.timeout(6000)});
  return {status:r.status,read:()=>r.text()};
});
assert.equal((await f.state()).enabled,true);dns();
assert.ok((await f.summary()).total!==null);
const timed=await f.set({enabled:false,seconds:6});assert.equal(timed.result,'CONFIRMED');
assert.ok(timed.state?.seconds&&timed.state.seconds<=6);dns();
assert.equal((await f.set({enabled:false,seconds:180})).result,'NOT CHANGED');
assert.equal(wrote,1);
const observed=Date.now();
const meter=syncPause(undefined,timed.state!.seconds,observed,6);
assert.ok(remainingSteps(meter,observed)>=26);
await wait(2200);
const reread=await f.state();
assert.equal(reread.enabled,false);
assert.ok(reread.seconds!==null && reread.seconds<timed.state!.seconds!);
assert.equal(syncPause(meter,reread.seconds,Date.now()),meter);
assert.ok(remainingSteps(meter,Date.now())<remainingSteps(meter,observed));
await wait(4800);
assert.equal((await f.state()).enabled,true);
const manual=await f.set({enabled:false,seconds:null});
assert.equal(manual.result,'CONFIRMED');assert.deepEqual(manual.state,{enabled:false,seconds:null});dns();
assert.equal((await f.set({enabled:true,seconds:null})).result,'CONFIRMED');
assert.equal((await f.state()).enabled,true);
await f.logout();
console.log('Real isolated Pi-hole with generated application password and app_sudo=false: authenticated reads, aggregate summary, timed pause/expiry, draining meter, no timer reset, indefinite pause and manual resume passed. DNS answered during both pauses.');
