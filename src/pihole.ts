export type Problem = "SETUP" | "BAD URL" | "HTTP LOCKED" | "AUTH FAILED" | "OFFLINE" | "NOT PI-HOLE" | "BAD REPLY" | "WAIT & RETRY";
export type Config = { base: string; password: string; names: boolean };
export type Blocking = { enabled: boolean; seconds: number | null };
export type Summary = { total: number | null; blocked: number | null; percent: number | null; clients: number | null; gravity: number | null; cached: number | null; forwarded: number | null };
export type Rank = { label: string; count: number };
type Json = Record<string, unknown>;
export type Transport = (url: string, method: string, headers: Record<string,string>, body?: string) => Promise<{status: number; read: () => Promise<string>}>;
const obj = (x: unknown): Json => x && typeof x === "object" && !Array.isArray(x) ? x as Json : {};
const finite = (n: unknown) => typeof n === "number" && Number.isFinite(n) && n >= 0 ? n : null;
const count = (n: unknown) => typeof n === "number" && Number.isSafeInteger(n) && n >= 0 ? n : null;
export function problem(e: unknown): Problem {
  const x = e instanceof Error ? e.message : "";
  switch (x) {
    case "SETUP": case "BAD URL": case "HTTP LOCKED": case "AUTH FAILED": case "NOT PI-HOLE": case "BAD REPLY": case "WAIT & RETRY": return x;
    default: return "OFFLINE";
  }
}
export function configOf(values: unknown): Config {
  const v=obj(values), raw = typeof v.address==="string" ? v.address.trim() : "";
  if (!raw) throw Error("SETUP");
  // No global URL in JerryScript. Strict ASCII grammar; no userinfo, escapes,
  // query, fragment, backslashes, dot-segments, or alternate protocol.
  const parts=/^(https?):\/\/([A-Za-z0-9.-]+)(?::([0-9]{1,5}))?(\/[A-Za-z0-9_./~-]*)?$/.exec(raw);
  if (!parts || raw.length>180) throw Error("BAD URL");
  const host=parts[2].toLowerCase(), port=parts[3], path=(parts[4]||"").replace(/\/+$/,"");
  if (host === "localhost" || host.endsWith(".localhost") || host==="0.0.0.0" || /^127\./.test(host) ||
      !host.split(".").every(x=>/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(x)) ||
      (/^[0-9.]+$/.test(host) && !/^([1-9][0-9]{0,2}|0)(\.([1-9][0-9]{0,2}|0)){3}$/.test(host)) ||
      (/^[0-9.]+$/.test(host) && host.split(".").some(x=>Number(x)>255)) ||
      (port&&(Number(port)<1||Number(port)>65535))||path.includes("//")||path.split("/").some(x=>x==="."||x==="..")) throw Error("BAD URL");
  if (parts[1]==="http" && v.plain_http!==true) throw Error("HTTP LOCKED");
  const prefix=path.replace(/\/(?:admin(?:\/index\.php)?|api)$/,"");
  return {base:parts[1]+"://"+host+(port?":"+port:"")+prefix+"/api",password:typeof v.password==="string"?v.password:"",names:v.show_names===true};
}
export function parseBlocking(x: unknown): Blocking {
  const a=obj(x);
  if (a.blocking!=="enabled" && a.blocking!=="disabled") throw Error("NOT PI-HOLE");
  const seconds=finite(a.timer);
  if (a.blocking==="disabled" && a.timer!==null && seconds===null) throw Error("BAD REPLY");
  return {enabled:a.blocking==="enabled",seconds:a.blocking==="enabled" ? null : seconds};
}
export function parseSummary(x: unknown): Summary {
  const d=obj(x), q=obj(d.queries);
  const p=finite(q.percent_blocked);
  return {total:count(q.total),blocked:count(q.blocked),percent:p!==null&&p<=100?p:null,clients:count(obj(d.clients).active),gravity:count(obj(d.gravity).domains_being_blocked),cached:count(q.cached),forwarded:count(q.forwarded)};
}
export function historyBins(x: unknown): (number|null)[] {
  const h=obj(x).history;
  if (!Array.isArray(h)||h.length===0||h.length>168) return [];
  let latest=0;
  for (const raw of h) latest=Math.max(latest,finite(obj(raw).timestamp)||0);
  if(!latest) return [];
  const bins: (number|null)[]=Array(24).fill(null), hour=Math.floor(latest/3600);
  for (const raw of h) {
    const row=obj(raw),ts=finite(row.timestamp),n=count(row.total);
    if (ts===null||n===null) continue;
    const i=23-hour+Math.floor(ts/3600);
    if(i>=0&&i<24) bins[i]=(bins[i]??0)+n;
  }
  return bins;
}
const cleanLabel = (v: string) => v.replace(/[^\x20-\x7e]/g,"?").slice(0,22);
export function ranks(x: unknown, client: boolean): Rank[] {
  const a=obj(x)[client?"clients":"domains"];
  if(!Array.isArray(a)) return [];
  const out: Rank[]=[];
  for(const raw of a.slice(0,3)){
    const row=obj(raw),n=count(row.count),label=client?row.name||row.ip:row.domain;
    if(n!==null&&typeof label==="string"&&label) out.push({label:cleanLabel(label),count:n});
  }
  return out;
}
type Change = { enabled: boolean; seconds: number | null };
export type ChangeResult = { state?: Blocking; result: "CONFIRMED" | "NOT CHANGED" | "CHECK STATUS" };
export function api(config: Config, send: Transport) {
  let sid="";
  let authBackoff=0;
  async function request(path: string, method = "GET", data?: unknown, cap=2400) {
    const headers:Record<string,string>={};
    if(data!==undefined) headers["Content-Type"]="application/json";
    if(sid&&path!=="/auth") headers["X-FTL-SID"]=sid;
    const r=await send(config.base+path,method,headers,data!==undefined?JSON.stringify(data):undefined);
    if(r.status===401||r.status===403) throw Error("AUTH FAILED");
    if(r.status===429) throw Error("WAIT & RETRY");
    if(r.status===404||r.status===405||(r.status>=300&&r.status<400)) throw Error("NOT PI-HOLE");
    if(r.status!==200) throw Error("OFFLINE");
    const text=await r.read();
    if(text.length>cap) throw Error("BAD REPLY");
    try{return JSON.parse(text) as unknown;}catch{throw Error("BAD REPLY");}
  }
  async function login() {
    sid="";
    if(!config.password||Date.now()<authBackoff) throw Error("AUTH FAILED");
    try {
      const session=obj(obj(await request("/auth","POST",{password:config.password})).session);
      if(session.valid!==true||typeof session.sid!=="string"||!/^[-A-Za-z0-9+_/=]{10,180}$/.test(session.sid)) throw Error("AUTH FAILED");
      sid=session.sid;
    } catch (e) { authBackoff=Date.now()+30000; throw e; }
  }
  async function get(path: string, cap?: number) {
    try{return await request(path,"GET",undefined,cap);}
    catch(e){if(problem(e)!=="AUTH FAILED")throw e;await login();return await request(path,"GET",undefined,cap);}
  }
  const state=async()=>parseBlocking(await get("/dns/blocking"));
  async function set(change: Change): Promise<ChangeResult> {
    const before=await state();
    // Never reset an already timed pause incidentally or race a resume into
    // an external transition. User can resume then choose a new duration.
    if(before.enabled===change.enabled)return {state:before,result:"NOT CHANGED"};
    if(change.enabled? change.seconds!==null :
       change.seconds!==null&&(!Number.isInteger(change.seconds)||change.seconds<1||change.seconds>86400)) throw Error("BAD REPLY");
    let posted=false;
    try{await request("/dns/blocking","POST",{blocking:change.enabled,timer:change.seconds});posted=true;}
    catch{/* Response may be lost after a successful write. Never replay it. */}
    try{
      const current=await state();
      const matched=current.enabled===change.enabled && (change.enabled || (change.seconds===null ? current.seconds===null : current.seconds!==null&&current.seconds>0&&current.seconds<=change.seconds&&current.seconds>=Math.max(1,change.seconds-20)));
      return {state:current,result:matched?"CONFIRMED":posted?"NOT CHANGED":"CHECK STATUS"};
    } catch {return {result:"CHECK STATUS"};}
  }
  async function logout() {
    if(!sid)return;
    const token=sid;sid="";
    try {const response=await send(config.base+"/auth","DELETE",{"X-FTL-SID":token});if(response.status===200)await response.read();} catch {/* expires on server */}
  }
  return {state,set,logout,summary:async()=>parseSummary(await get("/stats/summary")),history:async()=>historyBins(await get("/history",19000)),rank:async(client:boolean)=> config.names?ranks(await get(client?"/stats/top_clients?count=3":"/stats/top_domains?blocked=true&count=3",4000),client):[]};
}
