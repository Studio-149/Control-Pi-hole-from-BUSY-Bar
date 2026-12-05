import assert from 'node:assert/strict';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {mkdtemp,mkdir,writeFile,rm,copyFile} from 'node:fs/promises';
import {tmpdir,networkInterfaces} from 'node:os';
import {join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {setTimeout as wait} from 'node:timers/promises';
import {fixture} from './mock-server.mjs';

const exec=promisify(execFile), emulator=process.env.BUSY_EMULATOR_DIR;
assert.ok(emulator,'Set BUSY_EMULATOR_DIR to the stock emulator checkout');
const host=process.env.PIHOLE_FIXTURE_HOST||Object.values(networkInterfaces()).flat().find(x=>x.family==='IPv4'&&!x.internal)?.address;
assert.ok(host,'Set PIHOLE_FIXTURE_HOST to this host’s test IPv4 address');
const {startServer}=await import(pathToFileURL(join(emulator,'packages/server/server.mjs')));
const root=await mkdtemp(join(tmpdir(),'busy-pihole-startup-')), f=await fixture(host);
const id='dev.studio149.piholecontrol', probe='dev.studio149.piholeprobe';
const archive=resolve('dist',id+'.tgz'), baseline=process.env.PIHOLE_BASELINE_ARCHIVE;
let s, capture;
const incoming=f.paths.push.bind(f.paths);
f.paths.push=(...paths)=>{
 for(const path of paths) capture?.push({path,ms:Math.round(performance.now()-capture.start)});
 return incoming(...paths);
};
try {
 const app=join(root,probe);
 await mkdir(join(app,'scripts'),{recursive:true});await mkdir(join(app,'appmeta'));
 for(const name of ['icon_front_8x8.png','icon_back_11x11.png'])await copyFile(join('src/appmeta',name),join(app,'appmeta',name));
 await writeFile(join(app,'appmeta','manifest.json'),JSON.stringify({format_version:1,id:probe,name:'Startup Probe',version:'0.0.1',api_version:'27.16.0',author:'Studio 149'}));
 const xpm="! XPM2\n72 1 1 1\ne c #B9CCD7\n"+"e".repeat(72);
 const probeDraw={application_name:probe,priority:50,elements:[{type:'xpmbitmap',id:'probe',x:0,y:15,z_index:1,data:xpm}]};
 await writeFile(join(app,'scripts','main.js'),`setInterval(function(){},1000); fetch("http://localhost/api/display/draw",{method:"POST",headers:{"Content-Type":"application/json"},body:${JSON.stringify(JSON.stringify(probeDraw))}});`);
 const probeArchive=join(root,'probe.tgz');
 await exec('tar',['-czf',probeArchive,'-C',root,probe],{env:{...process.env,COPYFILE_DISABLE:'1'}});
 s=await startServer({dataDir:join(root,'data'),port:0,firmware:'1.5.1',allowLocal:[f.port]});
 const get=async(path,method='GET',body)=>{
  const response=await fetch(s.url+path,{method,signal:AbortSignal.timeout(6000),...(body===undefined?{}:{headers:{'Content-Type':'application/json'},body:JSON.stringify(body)})});
  assert.ok(response.ok,method+' '+path+' '+response.status);return response;
 };
 const cli=(...a)=>exec(process.execPath,[resolve('node_modules/@busy-app/cli/dist/index.js'),...a,'--addr',new URL(s.url).host],{timeout:45000});
 const screen=async()=>Buffer.from(await(await get('/api/screen?display=0')).text(),'base64');
 const bottom=Buffer.from(Array.from({length:72},()=>[215,204,185]).flat());
 const cue=b=>b.subarray(-216).equals(bottom);
 const live=b=>!b.subarray(246,249).equals(b.subarray(354,357)) && b.subarray(246,249).some(Boolean) && b.subarray(354,357).some(Boolean);
 let stopped;
 async function samples(label,appId,n){
  const out=[];
  for(let i=0;i<n;i++){
   stopped=await screen();
   const t=performance.now(), elapsed=()=>Math.round(performance.now()-t);
   capture=[];capture.start=t;
   await get('/api/apps/launch?app_id='+appId,'POST');
   const ack=elapsed();
   let first=null, dashboard=null;
   while(elapsed()<10000){
    const b=await screen();
    if(!b.equals(stopped)&&cue(b)&&first===null)first=elapsed();
    if(appId===probe&&first!==null)break;
    if(appId===id&&live(b)){dashboard=elapsed();break;}
    await wait(25);
   }
   assert.notEqual(first,null,label+' did not draw first frame');
   if(appId===id)assert.notEqual(dashboard,null,label+' did not reach live stats');
   const event=path=>capture.findLast(x=>x.path===path)?.ms??null;
   const row={ack,first,dashboard,challenge:capture.find(x=>x.path==='GET /proxy/api/dns/blocking')?.ms??null,login:event('POST /proxy/api/auth'),summary:event('GET /proxy/api/stats/summary')};
   out.push(row);capture=undefined;
   await get('/api/apps/quit','POST');await wait(550);
  }
  console.log(label,JSON.stringify(out));
 }
 await cli('app','install',probeArchive);
 await samples('minimal firmware app',probe,4);
 for(const [label,pkg] of [['baseline',baseline],['candidate',archive]]){
  if(!pkg)continue;
  await cli('app','install',pkg);
  const u='/api/apps/settings?app_id='+id;
  const settings=await(await get(u)).json();
  await get(u,'PUT',{version:settings.version,values:{address:'http://'+host+':'+f.port+'/proxy/admin/',password:'synthetic-only',plain_http:true}});
  await samples(label,id,4);
 }
 assert.equal(f.writes.length,0,'Startup checks changed blocking');
}finally{await s?.stop();await f.close();await rm(root,{recursive:true,force:true});}
