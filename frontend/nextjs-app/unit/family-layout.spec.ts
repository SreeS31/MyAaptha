import {test,expect} from '@playwright/test';
import {familyTopology,familyVisible,layoutFamily,familyPath,type FamilyPerson} from '../app/lib/family-layout';
import type {NetworkRelationship} from '../app/lib/api';
function row(id:number,type:string,anchor?:number,co?:number):NetworkRelationship{return {id,type,relativeToUserId:anchor,coParentUserId:co,visibilityScope:'RELATIVES',person:{id,displayName:`Person ${id}`,accountStatus:'MANAGED'}};}
function people(rows:NetworkRelationship[]):FamilyPerson[]{return [{id:1,name:'You',self:true},...rows.map(r=>({id:r.person.id,name:r.person.displayName,relationship:r}))];}
test('legacy children share the owner couple junction without changing saved parents',()=>{
 const rows=[row(2,'Wife'),{...row(4,'Son'),displayCoParentUserId:2},{...row(5,'Daughter'),displayCoParentUserId:2}];
 const top=familyTopology(people(rows),rows,1);
 expect(top.groups.find(g=>g.key==='1:2')?.children).toEqual([4,5]);
 expect(rows[1].coParentUserId).toBeUndefined();
});
test('parents connect to all four children and each sibling spouse stays in its household',()=>{
 const rows=[row(2,'Father'),row(3,'Mother'),row(4,'Brother'),row(5,'Brother'),row(6,'Sister'),row(7,'Wife'),row(8,'Wife',4),row(9,'Wife',5),row(10,'Husband',6),row(11,'Son',undefined,7),row(12,'Daughter',undefined,7)];
 const nodes=people(rows),top=familyTopology(nodes,rows,1),visible=familyVisible(top,1,new Set([1,2,3])),layout=layoutFamily(nodes,top,visible,1);
 expect(top.groups.find(g=>g.key==='2:3')?.children.slice().sort((a,b)=>a-b)).toEqual([1,4,5,6]);
 for(const [a,b] of [[1,7],[4,8],[5,9],[6,10]]){expect(layout.positions.get(a)?.y).toBe(layout.positions.get(b)?.y);expect(Math.abs(layout.positions.get(a)!.x-layout.positions.get(b)!.x)).toBe(layout.nodeWidth+22);}
 expect(top.edges.some(e=>e.source===1&&[4,5,6].includes(e.target))).toBe(false);
 expect(layout.positions.get(2)!.y).toBeLessThan(layout.positions.get(1)!.y);expect(layout.positions.get(11)!.y).toBeGreaterThan(layout.positions.get(1)!.y);
});
test('two spouse families have separate child groups and an unknown parent is never guessed',()=>{
 const rows=[row(2,'Wife'),row(3,'Wife'),row(4,'Son',undefined,2),row(5,'Daughter',undefined,2),row(6,'Son',undefined,3),row(7,'Daughter',undefined,3),row(8,'Son')],nodes=people(rows),top=familyTopology(nodes,rows,1),layout=layoutFamily(nodes,top,new Set(nodes.map(p=>p.id)),1);
 expect(top.groups.find(g=>g.key==='1:2')?.children).toEqual([4,5]);expect(top.groups.find(g=>g.key==='1:3')?.children).toEqual([6,7]);expect(top.groups.find(g=>g.key==='1')?.children).toEqual([8]);
 const left=Math.max(...[4,5].map(id=>layout.positions.get(id)!.x)),right=Math.min(...[6,7].map(id=>layout.positions.get(id)!.x));expect(right-left).toBeGreaterThanOrEqual(layout.nodeWidth+48);
});
test('ambiguous older parent records do not invent a marriage or change stored anchors',()=>{
 const rows=[row(2,'Father'),row(3,'Mother'),row(4,'Mother'),row(5,'Brother')],before=JSON.stringify(rows),top=familyTopology(people(rows),rows,1);
 expect(top.parents.has(5)).toBe(false);expect(top.partners.size).toBe(0);expect(JSON.stringify(rows)).toBe(before);
});
test('over five hundred people remain unique, non-overlapping and expandable across generations',()=>{
 const rows:NetworkRelationship[]=[];for(let id=2;id<=602;id++)rows.push(row(id,'Son',id<12?undefined:Math.floor((id-2)/10)+2));
 const nodes=people(rows),top=familyTopology(nodes,rows,1),visible=familyVisible(top,1,new Set([1])),layout=layoutFamily(nodes,top,new Set(nodes.map(p=>p.id)),1);
 expect(visible.size).toBeLessThan(nodes.length);expect(layout.positions.size).toBe(602);
 const levels=new Map<number,number[]>();for(const point of layout.positions.values()){const xs=levels.get(point.y)||[];xs.push(point.x);levels.set(point.y,xs);}
 for(const xs of levels.values()){xs.sort((a,b)=>a-b);for(let i=1;i<xs.length;i++)expect(xs[i]-xs[i-1]).toBeGreaterThanOrEqual(layout.nodeWidth);}
 expect(layout.issues).toBe(false);
});
test('legacy cycles are reported without hanging or dropping people',()=>{
 const rows=[row(2,'Son',3),row(3,'Son',2)],nodes=people(rows),top=familyTopology(nodes,rows,1),layout=layoutFamily(nodes,top,new Set(nodes.map(p=>p.id)),1);
 expect(layout.issues).toBe(true);expect(layout.positions.size).toBe(3);
});

test('a daughter in a collapsed ancestor union can be revealed without changing her parents',()=>{
 const rows=[row(2,'Father'),row(3,'Father',2),row(4,'Father',3),row(5,'Wife',4),row(6,'Wife',4),row(7,'Daughter',4,5)],before=JSON.stringify(rows),nodes=people(rows),top=familyTopology(nodes,rows,1);
 expect(familyVisible(top,1,new Set([1,2])).has(7)).toBe(false);
 const shown=familyVisible(top,1,new Set([1,2]),false,7),layout=layoutFamily(nodes,top,shown,1);
 expect(shown.has(7)).toBe(true);expect(layout.positions.has(7)).toBe(true);expect(layout.groups.find(g=>g.key==='4:5')?.children).toContain(7);expect(familyPath(top,1,7)).toEqual([1,2,3,4,7]);expect(JSON.stringify(rows)).toBe(before);
});
test('visible spouses retain their parents without search or expand all',()=>{
 const rows=[row(2,'Wife'),row(3,'Mother',2),row(4,'Father',2)],nodes=people(rows),top=familyTopology(nodes,rows,1);
 for(const focus of [1,2,3,4])expect([...familyVisible(top,1,new Set(),false,focus)].sort()).toEqual([1,2,3,4]);
});
test('multiple recent additions in separate branches remain visible together',()=>{
 const rows=[row(2,'Father'),row(3,'Father',2),row(4,'Father',3),row(5,'Wife',4),row(6,'Wife',4),row(7,'Daughter',4,5),row(8,'Wife'),row(9,'Mother',8),row(10,'Father',8),row(11,'Son',3)];const nodes=people(rows),top=familyTopology(nodes,rows,1),expanded=new Set([1,2]);
 const shown=familyVisible(top,1,expanded,false,11,[7,9,10,11]);for(const id of [7,9,10,11])expect(shown.has(id)).toBe(true);expect(familyVisible(top,1,expanded,false,1).has(9)).toBe(true);expect(familyVisible(top,1,expanded,false,1).has(7)).toBe(false);expect(top.parents.get(7)).toEqual(new Set([4,5]));
});


test('overlapping parent-family buses get distinct lanes with space above child cards',()=>{
 const rows=[row(2,'Wife'),row(3,'Wife'),row(4,'Son',undefined,2),row(5,'Daughter',undefined,3),row(6,'Son')],nodes=people(rows),top=familyTopology(nodes,rows,1),layout=layoutFamily(nodes,top,new Set(nodes.map(p=>p.id)),1);
 const routes=layout.groups.map(g=>{const level=layout.levels.get(layout.find(g.children[0]))||0,lane=layout.groupLanes.get(g.key+'|'+level)!;const xs=g.children.map(id=>layout.positions.get(id)!.x+layout.nodeWidth/2),source=g.parents.reduce((n,id)=>n+layout.positions.get(id)!.x+layout.nodeWidth/2,0)/g.parents.length;return {lane,left:Math.min(source,...xs)-70,right:Math.max(source,...xs)+70,y:layout.positions.get(g.children[0])!.y};});
 for(let i=0;i<routes.length;i++)for(let j=i+1;j<routes.length;j++){const a=routes[i],b=routes[j];if(a.y===b.y&&a.left<=b.right&&b.left<=a.right)expect(a.lane).not.toBe(b.lane);}
 for(const g of layout.groups){const y=layout.positions.get(g.children[0])!.y,lane=layout.groupLanes.get(g.key+'|'+(layout.levels.get(layout.find(g.children[0]))||0))!;expect(y-40-lane*28).toBeGreaterThan(Math.max(...g.parents.map(id=>layout.positions.get(id)!.y+layout.nodeHeight))+40);}
});


test('a sibling label never chooses a mother when a recorded parent has multiple partners',()=>{
 const rows=[row(2,'Father',undefined,3),row(3,'Mother'),row(4,'Wife',2),row(5,'Brother'),row(6,'Son',2,4)],top=familyTopology(people(rows),rows,1);
 expect(top.parents.get(1)).toEqual(new Set([2,3]));expect(top.parents.has(5)).toBe(false);expect(top.parents.get(6)).toEqual(new Set([2,4]));expect(top.groups.find(g=>g.key==='2:3')?.children).toEqual([1]);
});
