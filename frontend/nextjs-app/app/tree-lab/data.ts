import type {NetworkRelationship} from '../lib/api';
import {familyTopology,layoutFamily,type FamilyPerson} from '../lib/family-layout';
import {matchesFamilySearch,type FamilySearchDetail} from '../lib/family-search';

export type Node=FamilyPerson & {level:number;group:number;detail:FamilySearchDetail};
type Group={members:number[];children:number[];parent?:number};
export function build(){
 const nodes:Node[]=[],groups:Group[]=[],levels:number[]=[];
 let previous:number[]=[];
 for(let level=1;level<=60;level++){
  levels.push(nodes.length+1);
  const next:number[]=[];
  for(let i=0;i<Math.min(1024,4**(level-1));i++){
   const group=groups.length, parent=previous[Math.floor(i*previous.length/Math.min(1024,4**(level-1)))];
   const family:Group={members:[],children:[],parent};
   groups.push(family);next.push(group);
   const parents=groups[parent];
   const count=group%113===0?4:group%17===0?1:2;
   const female=count===1&&i%2===1;
   for(let k=0;k<count;k++){
    const id=nodes.length+1,gender=k||female?'FEMALE':'MALE';
    const names=gender==='MALE'?['Ravi','Arjun','Kiran','Vijay','Ram']:['Mira','Asha','Sita','Lakshmi','Priya'];
    const surname=['Rao','Kumar','Patel','Singh','Reddy','Shah','Das'][id%7];
    const name=names[id%5]+' '+surname;
    const location=['Hyderabad','Chennai','New Delhi','Mumbai','Pune','Kochi'][id%6];
    const type=k?'Wife':parents?(female?'Daughter':'Son'):'Founder';
    const relationship:NetworkRelationship={id,type,visibilityScope:'TREE',relativeToUserId:k?family.members[0]:parents?.members[0],
     coParentUserId:!k&&parents?.members.length>1?parents.members[1+i%(parents.members.length-1)]:undefined,
     person:{id,displayName:name,surname,location,gender,accountStatus:'MANAGED'}};
    const detail={id,location,occupation:['Teacher','Engineer','Doctor','Artist','Farmer','Nurse','Lawyer','Writer','Pilot','Chef','Scientist'][id%11],dateOfBirth:String(1930+id%95)+'-01-01'};
    nodes.push({id,name,gender,level,group,detail,relationship,perspectiveLabel:count>1&&!k?'Husband':type});
    family.members.push(id);
    if(!k&&parents)parents.children.push(id);
   }
  }
  previous=next;
 }
 return {nodes,levels,groups};
}
export type Data=ReturnType<typeof build>;
export function branch(data:Data,id:number,depth:number){
 const {nodes,groups}=data,selected=nodes[id-1];
 const ids=new Set<number>();
 function add(group:number){for(const member of groups[group].members)ids.add(member);}
 let cursor:number|undefined=selected.group;
 for(let n=0;n<=depth&&cursor!==undefined;n++){add(cursor);cursor=groups[cursor].parent;}
 const parent=groups[selected.group].parent;
 if(parent!==undefined)for(const sibling of groups[parent].children)add(nodes[sibling-1].group);
 function descend(group:number,n:number){
  if(!n)return;
  for(const child of groups[group].children){const g=nodes[child-1].group;add(g);descend(g,n-1);}
 }
 descend(selected.group,Math.min(depth,2));
 const people=Array.from(ids,x=>nodes[x-1]);
 const rows=people.map(p=>p.relationship!).filter(r=>r.relativeToUserId&&ids.has(r.relativeToUserId));
 const root=people.find(p=>!ids.has(p.relationship!.relativeToUserId!))!.id;
 const topology=familyTopology(people,rows,root);
 return {people,layout:layoutFamily(people,topology,ids,root,true)};
}
export function predicate(input:string){
 const today=new Date();
 const small='zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen'.split(' ');
 const tens=['','','twenty','thirty','forty','fifty','sixty'];
 const query=input.trim().replace(/^(find|search for|show me)\s+/i,'')
 .replace(/[०-९౦-౯]/g,d=>String(d.charCodeAt(0)-(d.charCodeAt(0)>=0xc66?0xc66:0x966)))
 .replace(/^(?:స్థాయి|स्तर|लेवल|లెవెల్)\s*:?\s*/,'level ')
 .replace(/^level (.+)$/i,(full,words:string)=>{
  const [a,b,extra]=words.toLowerCase().split(/[ -]+/);
  if(extra)return full;
  const n=small.includes(a)&&!b?small.indexOf(a):tens.includes(a)&&(!b||small.indexOf(b)>0&&small.indexOf(b)<10)?tens.indexOf(a)*10+(b?small.indexOf(b):0):0;
  return n?'level:'+n:full;
 }).replace(/^(find|search for|show me)\s+/i,'').replace(/\b(age|level|id|gender|place|city|profession|relation|surname|name)\s+(?=\S)/gi,'$1:').replace(/age:(\d+)\s+to\s+(\d+)/gi,'age:$1-$2');
 const filters=Array.from(query.matchAll(/(?:^|\s)(level|id):(\d+)(?=\s|$)/gi));
 const rest=query.replace(/(?:^|\s)(level|id):\d+(?=\s|$)/gi,' ').trim();
 return (node:Node)=>filters.every(m=>node[m[1].toLowerCase()==='id'?'id':'level']===Number(m[2]))&&(!rest||matchesFamilySearch(node,rest,node.detail,today));
}
