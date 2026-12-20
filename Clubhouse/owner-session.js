// Site-local bearer credentials. Never put tokens in URLs, user-visible logs, or team credentials.
// A remembered token is persisted only when the user chooses the visibly labelled option.
const key='clubhouse-owner-session-v10',selected='clubhouse-owner-selected-club';
export const getSelectedClub=()=>sessionStorage.getItem(selected)||'';
export const selectClub=code=>{if(code)sessionStorage.setItem(selected,code);else sessionStorage.removeItem(selected);};
export function clearOwnerSession(){
 sessionStorage.removeItem(key);localStorage.removeItem(key);sessionStorage.removeItem('clubhouse-owner-token');selectClub('');
}
export function getOwnerSession(){
 for(const storage of [sessionStorage,localStorage]){
  let s;try{s=JSON.parse(storage.getItem(key)||'null');}catch{}
  if(s&&typeof s.token==='string'&&/^[a-f0-9]{64}$/.test(s.token)&&Number.isFinite(s.expiresAt)&&s.expiresAt*1000>Date.now())return s;
  storage.removeItem(key);
 }
 return null;
}
export function storeOwnerSession(r){
 const s={token:r.token,expiresAt:r.expiresAt,remember:r.remember===true};
 if(!/^[a-f0-9]{64}$/.test(s.token||'')||!Number.isFinite(s.expiresAt))throw Error('The server returned an invalid session.');
 clearOwnerSession();
 (s.remember?localStorage:sessionStorage).setItem(key,JSON.stringify(s));
 selectClub(r.selectedClub);
 return s;
}
