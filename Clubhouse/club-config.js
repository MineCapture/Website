// Human-readable public codes; club identity remains the internal database ID.
export const CODE_PATTERN=String.raw`[a-z0-9][a-z0-9\-]{1,59}`;
export const codeOK=v=>typeof v==='string'&&/^[a-z0-9][a-z0-9-]{1,59}$/.test(v);
export const makeCode=v=>String(v??'').normalize('NFKD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-+|-+$/g,'').slice(0,60).replace(/-+$/g,'');
export const cleanClubName=v=>typeof v==='string'?v.trim().replace(/\s+/g,' '):'';
export const duplicateClubWarning='A club with a similar name already exists. If it is your club, use Club Management. Otherwise confirm that this is a different club.';
