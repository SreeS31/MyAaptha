import {test,expect} from '@playwright/test';
import {familyTopology,type FamilyPerson} from '../app/lib/family-layout';
import {teluguFamilyLabels} from '../app/lib/telugu-family-labels';
import {familyPerspective} from '../app/lib/family-perspective';
import type {NetworkRelationship} from '../app/lib/api';
const row=(id:number,type:string,anchor?:number,co?:number,birth?:string):NetworkRelationship=>({id,type,relativeToUserId:anchor,coParentUserId:co,dateOfBirth:birth,visibilityScope:'RELATIVES',person:{id,displayName:'Person '+id,accountStatus:'MANAGED',gender:['Mother','Wife','Sister','Daughter'].includes(type)?'FEMALE':'MALE'}});
const people=(rows:NetworkRelationship[]):FamilyPerson[]=>[{id:1,name:'You',self:true,gender:'MALE'},...rows.map(r=>({id:r.person.id,name:r.person.displayName,gender:r.person.gender,relationship:r}))];
test('Indian terms follow the correct parent side and recorded birth order',()=>{const rows=[row(2,'Father',1,3,'1960-01-01'),row(3,'Mother'),row(4,'Father',2,5),row(5,'Mother',2),row(6,'Mother',3),row(7,'Brother',2,undefined,'1955-01-01'),row(8,'Brother',2,undefined,'1965-01-01'),row(9,'Sister',2),row(10,'Brother',3)],nodes=people(rows),top=familyTopology(nodes,rows,1),english=familyPerspective(top,nodes,1),labels=teluguFamilyLabels(top,nodes,1,english,new Map());expect(labels.get(5)).toBe('Nannamma');expect(labels.get(6)).toBe('Ammamma');expect(labels.get(7)).toBe('Pedda Nanna');expect(labels.get(8)).toBe('Chinna Nanna');expect(labels.get(9)).toBe('Attamma');expect(labels.get(10)).toBe('Mamaiah');rows[0].dateOfBirth=undefined;const unknown=teluguFamilyLabels(top,nodes,1,english,new Map());expect(unknown.get(7)).toBe(english.get(7));});

test('registration language localizes evidenced family terms and preserves unknown terms', async () => {
  const {localizedFamilyLabels} = await import('../app/lib/localized-family-labels');
  const rows = [row(2,'Father',1,3),row(3,'Mother'),row(5,'Mother',2),row(6,'Mother',3)];
  const nodes = people(rows), top = familyTopology(nodes,rows,1);
  const english = familyPerspective(top,nodes,1);
  const args = [top,nodes,1,english,new Map()] as const;
  const telugu = localizedFamilyLabels('te',...args);
  expect(telugu.get(5)).toBe('నాన్నమ్మ');
  expect(telugu.get(6)).toBe('అమ్మమ్మ');
  expect(localizedFamilyLabels('hi',...args).get(6)).toBe('नानी');
  expect(localizedFamilyLabels('other',...args)).toEqual(english);
  expect(telugu.get(1)).toBe(english.get(1));
});
