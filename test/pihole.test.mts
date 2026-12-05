import test from 'node:test';
import assert from 'node:assert/strict';
import {api,configOf,parseBlocking,parseSummary,historyBins,ranks} from '../src/pihole.ts';
const proto={address:'https://Pi.Hole:9443/dns/admin/',password:'fixture-only',show_names:true};
test('normalize a dashboard URL without crossing its origin',()=>{
 assert.deepEqual(configOf(proto),{base:'https://pi.hole:9443/dns/api',password:'fixture-only',names:true});
 assert.equal(configOf({address:'http://192.168.10.2:8080/api/',plain_http:true}).base,'http://192.168.10.2:8080/api');
});
test('refuse missing URL, plaintext without opt-in, credentials and ambiguities',()=>{
 for(const address of ['ftp://pi.hole','https://admin:x@pi.hole','https://pi.hole/a/../b','https://pi.hole/%2f','https://pi.hole#id','https://pi.hole?x=1','https://127.0.0.1:88','https://localhost','https://pi.hole:65536','https://999.1.1.1','https://pi.hole//x'])
  assert.throws(()=>configOf({address}),/BAD URL/);
 assert.throws(()=>configOf({address:'http://pi.hole'}),/HTTP LOCKED/);
 assert.throws(()=>configOf({}),/SETUP/);
});
test('blocking state distinguishes indefinite, timed and malformed',()=>{
 assert.deepEqual(parseBlocking({blocking:'enabled',timer:null}),{enabled:true,seconds:null});
 assert.deepEqual(parseBlocking({blocking:'disabled',timer:29.9}),{enabled:false,seconds:29.9});
 assert.deepEqual(parseBlocking({blocking:'disabled',timer:null}),{enabled:false,seconds:null});
 assert.throws(()=>parseBlocking({blocking:'disabled'}),/BAD REPLY/);
 assert.throws(()=>parseBlocking({blocking:true,timer:null}),/NOT PI-HOLE/);
});
test('summary missing metrics are unknown, not zero; lists bounded and clean',()=>{
 assert.deepEqual(parseSummary({queries:{total:0,percent_blocked:150},clients:{active:3}}),
 {total:0,blocked:null,percent:null,clients:3,gravity:null,cached:null,forwarded:null});
 assert.deepEqual(ranks({domains:[{domain:'a\nb',count:3},{domain:'none',count:-3},{domain:'y',count:7},{domain:'never',count:1}]},false),
 [{label:'a?b',count:3},{label:'y',count:7}]);
});
test('history keeps zero, separates older buckets and bounds malformed rows',()=>{
 let b=historyBins({history:[{timestamp:360000,total:0},{timestamp:360300,total:8},{timestamp:363600,total:3}]});
 assert.equal(b.length,24);assert.equal(b.at(-1),3);assert.equal(b.at(-2),8);assert.equal(b[0],null);
 assert.deepEqual(historyBins({history:Array(169).fill({timestamp:1,total:4})}),[]);
});
function fixture(){
 let status={blocking:'enabled',timer:null as number|null}, auth=false, writes=0, logins=0, logouts=0, protectedReads=0,listCalls=0;
 let lost=false, drop=false, redirect=false, rejectAuth=false, blockAfterWrite=false;
 const client=api(configOf(proto),async(url,method,headers,body)=>{
  const path=url.split('/api')[1];
  let code=200, data:unknown={};
  if(redirect){code=302;}
  else if(path==='/auth'&&method==='POST'){
   logins++;assert.equal(JSON.parse(body!).password,'fixture-only');assert.equal(headers['X-FTL-SID'],undefined);
   if(rejectAuth){code=401;}else{auth=true;data={session:{valid:true,sid:'fake-SID1234567'}};}
  }else if(!auth||headers['X-FTL-SID']!=='fake-SID1234567'){code=401;protectedReads++;}
  else if(path==='/auth'&&method==='DELETE'){logouts++;auth=false;code=204;}
  else if(path==='/dns/blocking'&&method==='POST'){
   writes++;const j=JSON.parse(body!); if(!drop)status={blocking:j.blocking?'enabled':'disabled',timer:j.timer};
   if(blockAfterWrite)redirect=true;
   if(lost)throw Error('timeout');data=status;
  }else if(path==='/dns/blocking'){data=status;}
  else if(path.includes('top_')){listCalls++;data={clients:[],domains:[]};}
  return {status:code,read:async()=>JSON.stringify(data)};
 });
 return {client,get status(){return status;},get writes(){return writes;},get logins(){return logins;},get stats(){return [protectedReads,listCalls,logouts];},
  expire(){auth=false;},loseAck(){lost=true;},dropWrite(){drop=true;},deny(){rejectAuth=true;},redirect(){redirect=true;},blockReadsAfterPost(){blockAfterWrite=true;}};
}
test('read-only setup logs in only when required; renew and release',async()=>{
 const f=fixture();assert.equal((await f.client.state()).enabled,true);assert.equal(f.writes,0);assert.equal(f.logins,1);
 f.expire();await f.client.state();assert.equal(f.logins,2);await f.client.logout();assert.deepEqual(f.stats,[2,0,1]);
});
test('bad credentials back off and never write; redirects are rejected',async()=>{
 const f=fixture();f.deny();await assert.rejects(f.client.state(),/AUTH FAILED/);
 await assert.rejects(f.client.state(),/AUTH FAILED/);assert.equal(f.logins,1);assert.equal(f.writes,0);
 const g=fixture();g.redirect();await assert.rejects(g.client.state(),/NOT PI-HOLE/);assert.equal(g.logins,0);
});
test('timed pause, no reset, resume, indefinite and custom',async()=>{
 const f=fixture();
 assert.equal((await f.client.set({enabled:false,seconds:120})).result,'CONFIRMED');
 assert.equal((await f.client.set({enabled:false,seconds:900})).result,'NOT CHANGED');
 assert.equal(f.writes,1);assert.equal(f.status.timer,120);
 await f.client.set({enabled:true,seconds:null});
 assert.equal((await f.client.set({enabled:false,seconds:null})).state?.seconds,null);
 await f.client.set({enabled:true,seconds:null});
 assert.equal((await f.client.set({enabled:false,seconds:420})).state?.seconds,420);
});
test('lost pause reply is reconciled, never replayed',async()=>{
 const f=fixture();f.loseAck();assert.equal((await f.client.set({enabled:false,seconds:60})).result,'CONFIRMED');assert.equal(f.writes,1);
 const g=fixture();g.loseAck();g.dropWrite();assert.equal((await g.client.set({enabled:false,seconds:60})).result,'CHECK STATUS');assert.equal(g.writes,1);
});
test('an unverifiable change never claims success',async()=>{
 const f=fixture();f.blockReadsAfterPost();assert.deepEqual(await f.client.set({enabled:false,seconds:null}),{result:'CHECK STATUS'});assert.equal(f.writes,1);
});
test('name privacy toggle keeps ranking endpoints uncalled by default',async()=>{
 let visited=0;const g=api(configOf({address:'https://pi.hole'}),async()=>{visited++;throw Error('unexpected');});
 assert.deepEqual(await g.rank(false),[]);assert.deepEqual(await g.rank(true),[]); assert.equal(visited,0);
});
