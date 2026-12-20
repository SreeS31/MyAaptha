import type {FamilyPerson} from './family-layout';
export type FamilySearchDetail={id:number;occupation?:string|null;location?:string|null;dateOfBirth?:string|null};
const normalize=(s:string)=>s.normalize('NFKC').toLocaleLowerCase().replace(/\s+/g,' ').trim();
export function familyAge(birth?:string|null,today=new Date()){
 if(!birth||!/^\d{4}-\d{2}-\d{2}$/.test(birth))return undefined;
 const d=new Date(birth+'T00:00:00Z');if(!Number.isFinite(d.getTime())||d.toISOString().slice(0,10)!==birth)return undefined;
 // The birthday is a calendar date. Compare it to the viewer's local day.
 let age=today.getFullYear()-d.getUTCFullYear();
 if(today.getMonth()<d.getUTCMonth()||(today.getMonth()===d.getUTCMonth()&&today.getDate()<d.getUTCDate()))age--;
 return age>=0&&age<=130?age:undefined;
}
/** Pure matching over already-authorised fields. Never changes the graph or infers missing data. */
export function matchesFamilySearch(person:FamilyPerson,query:string,detail?:FamilySearchDetail,today=new Date()){
 const row=person.relationship,p=row?.person,age=familyAge(row?.dateOfBirth??detail?.dateOfBirth,today);
 const fields:Record<string,string>={name:person.name,surname:p?.surname||person.name,location:[p?.location,detail?.location].filter(Boolean).join(' '),profession:detail?.occupation||'',gender:person.gender||'',relation:[person.perspectiveLabel,row?.type].filter(Boolean).join(' ')};
 const aliases:Record<string,string>={place:'location',city:'location',occupation:'profession',relationship:'relation'};
 const tokens=normalize(query).match(/(?:[a-z]+:)?"[^"]+"|\S+/g)||[];
 return tokens.every(raw=>{const token=raw.replaceAll('"',''),m=token.match(/^age:?(>=|<=|>|<|=)?(\d+)(?:-(\d+))?$/);
  if(m){if(age===undefined)return false;const a=Number(m[2]),b=m[3]?Number(m[3]):undefined;return b!==undefined?age>=a&&age<=b:m[1]==='>'?age>a:m[1]==='<'?age<a:m[1]==='>='?age>=a:m[1]==='<='?age<=a:age===a;}
  const field=token.match(/^([a-z]+):(.+)$/);if(field){const key=aliases[field[1]]||field[1];if(!(key in fields))return false;return key==='gender'?normalize(fields[key])===field[2]:normalize(fields[key]).includes(field[2]);}
  if(/^\d{1,3}$/.test(token))return age===Number(token)||normalize(Object.values(fields).join(' ')).includes(token);
  if(['male','female','other'].includes(token))return normalize(fields.gender)===token;
  return normalize(Object.values(fields).join(' ')).includes(token);
 });
}
