import {test,expect} from '@playwright/test';
import {familyTopology,type FamilyPerson} from '../app/lib/family-layout';
import {familyPerspective} from '../app/lib/family-perspective';
import type {NetworkRelationship} from '../app/lib/api';
const row=(id:number,type:string,anchor?:number,co?:number):NetworkRelationship=>({id,type,relativeToUserId:anchor,coParentUserId:co,visibilityScope:'RELATIVES',person:{id,displayName:`Person ${id}`,accountStatus:'MANAGED'}});
function fixture(rows:NetworkRelationship[]){const people:FamilyPerson[]=[{id:1,name:'You',self:true,gender:'MALE'},...rows.map(r=>({id:r.person.id,name:r.person.displayName,gender:r.person.gender,relationship:r}))];return {people,top:familyTopology(people,rows,1)};}
test('each selected person gets their own kinship labels without changing stored relations',()=>{
 const rows=[row(2,'Father'),row(3,'Mother'),row(4,'Brother'),row(5,'Sister'),row(6,'Wife'),row(7,'Son',undefined,6),row(8,'Daughter',4),row(9,'Husband',5)],before=JSON.stringify(rows),{people,top}=fixture(rows);
 const mine=familyPerspective(top,people,1),wife=familyPerspective(top,people,6),child=familyPerspective(top,people,7);
 expect(mine.get(2)).toBe('Father');expect(mine.get(8)).toBe('Niece');
 expect(wife.get(1)).toBe('Husband');expect(wife.get(2)).toBe('Father-in-law');expect(wife.get(3)).toBe('Mother-in-law');expect(wife.get(4)).toBe('Brother-in-law');expect(wife.get(7)).toBe('Son');
 expect(child.get(1)).toBe('Father');expect(child.get(6)).toBe('Mother');expect(child.get(2)).toBe('Grandfather');expect(child.get(4)).toBe('Uncle');expect(child.get(8)).toBe('Cousin');
 expect(familyPerspective(top,people,2).get(3)).toBe('Wife');expect(familyPerspective(top,people,3).get(2)).toBe('Husband');expect(top.explicitPartners.has('2:3')).toBe(false);expect(JSON.stringify(rows)).toBe(before);
});
test('two spouses retain their own children and unknown parentage stays unknown',()=>{
 const rows=[row(2,'Wife'),row(3,'Wife'),row(4,'Son',undefined,2),row(5,'Daughter',undefined,3),row(6,'Son')],{people,top}=fixture(rows),labels=familyPerspective(top,people,2);
 expect(labels.get(4)).toBe('Son');expect(labels.get(5)).toBe('Spouse’s daughter');expect(labels.get(6)).toBe('Spouse’s son');expect(top.parents.get(6)).toEqual(new Set([1]));expect(top.parents.get(5)).toEqual(new Set([1,3]));
});
test('neutral gender, saved grandparents, disconnected contacts and cycles remain safe',()=>{
 const rows=[row(2,'Parent'),row(3,'Friend'),row(4,'Grandfather'),row(5,'Son',6),row(6,'Son',5)],{people,top}=fixture(rows),labels=familyPerspective(top,people,1);
 expect(labels.get(2)).toBe('Parent');expect(labels.get(3)).toBe('Connection');expect(labels.get(4)).toBe('Grandfather');expect(labels.size).toBe(6);
});
test('over five hundred nodes can change perspective without dropping anyone',()=>{
 const rows=Array.from({length:600},(_,i)=>row(i+2,'Son',i<10?undefined:Math.floor(i/10)+1)),{people,top}=fixture(rows);expect(familyPerspective(top,people,333).size).toBe(601);
});
test('distant relatives and marriage paths have specific names without guessing a mother',()=>{
 const rows=[row(2,'Father'),row(3,'Father',2),row(4,'Father',3),row(5,'Wife',4),row(6,'Sister',3),row(7,'Son',6),row(8,'Daughter',7),row(9,'Son',8),row(10,'Husband',6),row(11,'Father',10),row(12,'Wife'),row(13,'Father',12),row(14,'Father',13),row(15,'Brother',12),row(16,'Wife',15),row(17,'Sister')];
 const {people,top}=fixture(rows),labels=familyPerspective(top,people,1);
 expect(labels.get(4)).toBe('Great-grandfather');expect(labels.get(5)).toBe('Great-grandfather’s wife');expect(labels.get(6)).toBe('Great-aunt');expect(labels.get(7)).toBe('Cousin once removed');expect(labels.get(8)).toBe('Second cousin');expect(labels.get(9)).toBe('Second cousin once removed');expect(labels.get(14)).toBe('Grandfather-in-law');expect(labels.get(16)).toBe('Brother-in-law’s wife');expect(labels.get(11)).toBe('Great-aunt’s father-in-law');
 expect([...labels.values()]).not.toContain('Extended family');expect(familyPerspective(top,people,17).get(1)).toBe('Brother');
 const confirmed=rows.map(r=>r.person.id===4?{...r,coParentUserId:5}:r),second=fixture(confirmed);expect(familyPerspective(second.top,second.people,1).get(5)).toBe('Great-grandmother');expect(top.parents.get(3)).toEqual(new Set([4]));
});
