import {test,expect} from '@playwright/test';
import {familyTopology,layoutSharedFamily} from '../app/lib/shared-family-layout';
import {sharedFamilyModel,type SharedTree} from '../app/lib/shared-trees';
const owner={id:1,displayName:'Owner',gender:'MALE',accountStatus:'ACTIVE',identityType:'ACCOUNT'};
function tree():SharedTree{return {owner,audience:'RELATIVES',readOnly:true,edges:[],nodes:[]} ;}
function add(t:SharedTree,id:number,relationship:string,anchorId=1,coParentId:number|null=null){t.nodes.push({relationshipId:id,person:{...owner,id,displayName:`Person ${id}`},relationship,anchorId,anchorVisible:true,coParentId,visibilityScope:'RELATIVES'});}
test('both sides of the family stay in their true generations with adjacent spouses',()=>{
 const t=tree();add(t,2,'Father');add(t,3,'Mother');add(t,4,'Father',2);add(t,5,'Wife');add(t,6,'Father',5);add(t,7,'Mother',5);add(t,8,'Brother');add(t,9,'Wife',8);add(t,10,'Son',1,5);
 const m=sharedFamilyModel(t),top=familyTopology(m.people,m.relationships,1),layout=layoutSharedFamily(m.people,top,new Set(m.people.map(p=>p.id)),1);
 const y=(id:number)=>layout.positions.get(id)!.y;
 expect(y(1)).toBe(y(5));expect(y(8)).toBe(y(1));expect(y(9)).toBe(y(8));expect(y(2)).toBe(y(3));expect(y(6)).toBe(y(2));expect(y(7)).toBe(y(6));expect(y(4)).toBeLessThan(y(2));expect(y(10)).toBeGreaterThan(y(1));
 expect(Math.abs(layout.positions.get(1)!.x-layout.positions.get(5)!.x)).toBe(layout.nodeWidth+22);
 expect(top.explicitPartners.has('1:5')).toBe(true);expect(top.groups.find(g=>g.key==='1:5')?.children).toEqual([10]);
});
test('two spouse families keep their own children and hidden anchors never become owner links',()=>{
 const t=tree();add(t,2,'Wife');add(t,3,'Wife');add(t,4,'Son',1,2);add(t,5,'Daughter',1,3);add(t,6,'Father');t.nodes[t.nodes.length-1].anchorId=null;t.nodes[t.nodes.length-1].anchorVisible=false;
 const before=JSON.stringify(t),m=sharedFamilyModel(t),top=familyTopology(m.people,m.relationships,1),layout=layoutSharedFamily(m.people,top,new Set(m.people.map(p=>p.id)),1);
 expect(top.groups.find(g=>g.key==='1:2')?.children).toEqual([4]);expect(top.groups.find(g=>g.key==='1:3')?.children).toEqual([5]);expect(top.parents.get(1)?.has(6)).not.toBe(true);expect(layout.positions.has(6)).toBe(true);expect(JSON.stringify(t)).toBe(before);
});
test('more than five hundred shared people remain present and do not overlap',()=>{
 const t=tree();for(let id=2;id<=552;id++)add(t,id,'Son',id<12?1:Math.floor((id-2)/10)+2);
 const m=sharedFamilyModel(t),top=familyTopology(m.people,m.relationships,1),layout=layoutSharedFamily(m.people,top,new Set(m.people.map(p=>p.id)),1);
 expect(layout.positions.size).toBe(552);const rows=new Map<number,number[]>();for(const p of layout.positions.values())rows.set(p.y,[...(rows.get(p.y)||[]),p.x]);
 for(const xs of rows.values()){xs.sort((a,b)=>a-b);for(let i=1;i<xs.length;i++)expect(xs[i]-xs[i-1]).toBeGreaterThanOrEqual(layout.nodeWidth);}
 expect(top.edges.length).toBe(551);expect(layout.issues).toBe(false);
});
