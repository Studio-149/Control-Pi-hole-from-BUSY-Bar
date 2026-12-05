export type Problem = "SETUP" | "BAD URL" | "HTTP LOCKED" | "AUTH FAILED" | "OFFLINE" | "NOT PI-HOLE" | "BAD REPLY" | "WAIT & RETRY";
export type Config = { base: string; password: string };
export type Blocking = { enabled: boolean; seconds: number | null };
export type Summary = { total: number | null; blocked: number | null; percent: number | null; clients: number | null; gravity: number | null; cached: number | null; forwarded: number | null };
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
  return {base:parts[1]+"://"+host+(port?":"+port:"")+prefix+"/api",password:typeof v.password==="string"?v.password:""};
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
type Change = { enabled: boolean; seconds: number | null };
export type ChangeResult = { state?: Blocking; result: "CONFIRMED" | "NOT CHANGED" | "CHECK STATUS" };
export function api(config: Config, send: Transport) {
  let sid="";
  let authBackoff=0;
  async function request(path: string, method = "GET", data?: unknown) {
    const headers:Record<string,string>={};
    if(data!==undefined) headers["Content-Type"]="application/json";
    if(sid&&path!=="/auth") headers["X-FTL-SID"]=sid;
    const r=await send(config.base+path,method,headers,data!==undefined?JSON.stringify(data):undefined);
    if(r.status===401||r.status===403) throw Error("AUTH FAILED");
    if(r.status===429) throw Error("WAIT & RETRY");
    if(r.status===404||r.status===405||(r.status>=300&&r.status<400)) throw Error("NOT PI-HOLE");
    if(r.status!==200) throw Error("OFFLINE");
    const text=await r.read();
    if(text.length>2400) throw Error("BAD REPLY");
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
  async function get(path: string) {
    try{return await request(path);}
    catch(e){if(problem(e)!=="AUTH FAILED")throw e;await login();return await request(path);}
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
  return {state,set,logout,summary:async()=>parseSummary(await get("/stats/summary"))};
}
