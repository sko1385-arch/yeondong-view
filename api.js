import {URL_BASE,KEY} from './config.js';
// 기록은 읽기(GET)만 해요. 고치거나 지우는 길은 만들지 않았어요.
const STORE='studio.view.login';
let login=null;try{login=JSON.parse(localStorage.getItem(STORE)||'null');}catch{}
export const signedIn=()=>!!login;
export const account=()=>login?.email||'';
export class NeedLogin extends Error{}
const save=v=>{login=v;try{v?localStorage.setItem(STORE,JSON.stringify(v)):localStorage.removeItem(STORE);}catch{}};
addEventListener('storage',e=>{if(e.key===STORE)try{login=JSON.parse(e.newValue||'null');}catch{}});
async function auth(path,body,token){
 const r=await fetch(URL_BASE+'/auth/v1/'+path,{method:'POST',headers:{apikey:KEY,'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},body:JSON.stringify(body||{}),signal:AbortSignal.timeout(20000)});
 const d=await r.json().catch(()=>({}));
 if(!r.ok)throw Object.assign(new Error(d.error_code||d.code||'auth'),{status:r.status});
 return d;
}
const keep=d=>save({access:d.access_token,refresh:d.refresh_token,until:Date.now()+(d.expires_in||3600)*1000,email:d.user?.email||login?.email||''});
export async function signIn(email,password){keep(await auth('token?grant_type=password',{email,password}));}
// 이 기기만 나가요(사진관 PC 로그인은 그대로)
export async function signOut(){const t=login?.access;save(null);if(t)await auth('logout?scope=local',{},t).catch(()=>{});}
const lock=f=>navigator.locks?navigator.locks.request('studio-view-login',f):f();
async function token(force){
 if(!login)throw new NeedLogin();
 if(!force&&login.until-Date.now()>60000)return login.access;
 const old=login.access;
 return lock(async()=>{
  try{login=JSON.parse(localStorage.getItem(STORE)||'null');}catch{}
  if(!login)throw new NeedLogin();
  if(login.access!==old&&login.until-Date.now()>60000)return login.access;
  try{keep(await auth('token?grant_type=refresh_token',{refresh_token:login.refresh}));}
  catch(e){if(e.status>=400&&e.status<500&&e.status!==429){save(null);throw new NeedLogin();}throw e;}
  return login.access;
 });
}
export async function read(table,query){
 const go=async force=>fetch(URL_BASE+'/rest/v1/'+table+'?'+new URLSearchParams(query),{method:'GET',cache:'no-store',headers:{apikey:KEY,Authorization:'Bearer '+await token(force)},signal:AbortSignal.timeout(20000)});
 let r=await go(false);if(r.status===401)r=await go(true);
 if(r.status===401){save(null);throw new NeedLogin();}
 if(!r.ok)throw new Error('읽기 실패 '+r.status);
 return r.json();
}