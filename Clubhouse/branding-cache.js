import {normalisePreferences,defaultBranding} from './club-preferences.js?v=0.12';

// Public appearance only. Never store credentials, club ownership, votes or preferences here.
export const BRANDING_KEY='clubhouse-last-branding-v1';
export function createBrandingCache(storage){
 let current=null;
 const validate=value=>{
  if(!value||typeof value!=='object'||Array.isArray(value)||typeof value.primary!=='string'||typeof value.secondary!=='string'||typeof value.logo!=='string')return null;
  try{return normalisePreferences({branding:value}).branding;}catch{return null;}
 };
 try{current=validate(JSON.parse(storage.getItem(BRANDING_KEY)||'null'));}catch{}
 return {
  read:()=>current,
  sync(raw){try{current=validate(JSON.parse(raw||'null'));}catch{current=null;}},
  remember(value){
   const next=validate(value);
   if(!next)return current;
   if(JSON.stringify(next)!==JSON.stringify(current)){
    current=next;
    try{storage.setItem(BRANDING_KEY,JSON.stringify(next));}catch{}
   }
   return current;
  },
  clear(){current=null;try{storage.removeItem(BRANDING_KEY);}catch{}},
  hasCustom(){return !!current&&(current.primary!==defaultBranding.primary||current.secondary!==defaultBranding.secondary||!!current.logo);}
 };
}

// A freshly fetched club is authoritative, even when it uses the default colours.
// Never apply another club's cached logo to an unavailable or not-yet-loaded ballot.
export function resolveBranding(cache,{role,view,team,owner,vote}){
 if(role==='vote')return vote?cache.remember(vote):null;
 const live=role==='admin'?team?.branding:role==='ownership'&&view!=='create'?owner?.branding:null;
 return live?cache.remember(live):cache.read();
}
