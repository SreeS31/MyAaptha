import {test,expect} from '@playwright/test';
import {matchesFamilySearch,familyAge} from '../app/lib/family-search';
import {familyTopology,layoutSharedFamily} from '../app/lib/shared-family-layout';
import type {FamilyPerson} from '../app/lib/family-layout';
const person:FamilyPerson={id:1,name:'Sirisilla Sreelatha',gender:'FEMALE',perspectiveLabel:'Wife'};
const detail={id:1,occupation:'Civil engineer',location:'Hyderabad India',dateOfBirth:'1990-06-20'};
test('keywords, quoted phrases, aliases and exact gender use only supplied fields',()=>{
 for(const query of ['Sreelatha','surname:Sirisilla','place:Hyderabad female','location:India profession:"civil engineer"','relation:wife','age:30-40','age:>=35','gender:female'])expect(matchesFamilySearch(person,query,detail,new Date('2026-12-12'))).toBe(true);
 for(const query of ['male','gender:male','age:>40','place:Delhi','age:>=35'])expect(matchesFamilySearch(person,query,query==='age:>=35'?undefined:detail,new Date('2026-12-12'))).toBe(false);
 expect(familyAge('2025-02-30')).toBeUndefined();expect(familyAge('2030-01-01',new Date('2026-12-12'))).toBeUndefined();
});
test('1001 people can be searched without mutating positions, generations or parent pairs',()=>{
 const people:FamilyPerson[]=Array.from({length:1001},(_,id)=>({id:id+1,name:`Person ${id+1}`,gender:id%2?'FEMALE':'MALE'}));
 const rows=people.slice(1).map(p=>({id:p.id,type:'Son',visibilityScope:'RELATIVES' as const,relativeToUserId:1,person:{id:p.id,displayName:p.name,accountStatus:'ACTIVE' as const}}));
 const top=familyTopology(people,rows,1),layout=layoutSharedFamily(people,top,new Set(people.map(p=>p.id)),1);
 const before=JSON.stringify([...layout.positions]),groups=JSON.stringify(top.groups),levels=JSON.stringify([...layout.levels]);
 expect(people.filter(p=>matchesFamilySearch(p,'female')).length).toBe(500);
 expect(people.filter(p=>matchesFamilySearch(p,'"Person 1001"')).length).toBe(1);
 expect(layout.positions.size).toBe(1001);expect(JSON.stringify([...layout.positions])).toBe(before);expect(JSON.stringify(top.groups)).toBe(groups);expect(JSON.stringify([...layout.levels])).toBe(levels);
});
