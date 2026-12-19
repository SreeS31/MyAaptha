import {familyGenerations} from './family-explorer';
import type {NetworkRelationship} from './api';
export type FamilyPerson={id:number;name:string;gender?:string|null;self?:boolean;photo?:string|null;relationship?:NetworkRelationship|null;perspectiveLabel?:string};
export type ParentGroup={key:string;parents:number[];children:number[];inferredChildren:Set<number>};
const kind=(type:string)=>type.toLowerCase().replace(/[\s_-]/g,'');
export const isChild=(type:string)=>['son','daughter','child'].includes(kind(type));
export const isParent=(type:string)=>['father','mother','parent'].includes(kind(type));
export const isPartner=(type:string)=>['wife','husband','spouse'].includes(kind(type));
const add=(map:Map<number,Set<number>>,a:number,b:number)=>{if(a!==b){const list=map.get(a)||new Set<number>();list.add(b);map.set(a,list);}};
const pairKey=(ids:number[])=>ids.slice().sort((a,b)=>a-b).join(':');

export function familyTopology(people:FamilyPerson[],rows:NetworkRelationship[],root:number,selfUserId?:number){
 const known=new Set(people.map(p=>p.id)),parents=new Map<number,Set<number>>(),children=new Map<number,Set<number>>(),partners=new Map<number,Set<number>>(),explicitPartners=new Set<string>(),inferred=new Set<number>();
 const ancestry:{source:number;target:number;distance:number;label:string}[]=[],other:{source:number;target:number}[]=[],siblings:{anchor:number;person:number}[]=[],confirmedPairs=new Set<number>(),parentRoles=new Map<number,string[]>();
 const id=(value:number)=>value===selfUserId?root:value,anchor=(row:NetworkRelationship)=>row.relativeToUserId?id(row.relativeToUserId):root;
 const parentLink=(parent:number,child:number)=>{if(known.has(parent)&&known.has(child)&&parent!==child)add(parents,child,parent);};
 for(const row of rows){const a=anchor(row),b=row.person.id,k=kind(row.type),second=row.coParentUserId??row.displayCoParentUserId,co=second!=null?id(second):null;
  if(isPartner(k)&&known.has(a)&&known.has(b)){add(partners,a,b);add(partners,b,a);explicitPartners.add(pairKey([a,b]));}
  else if(isChild(k)){parentLink(a,b);if(co!==null){parentLink(co,b);confirmedPairs.add(b);}}
  else if(isParent(k)){parentLink(b,a);const roles=parentRoles.get(a)||[];roles.push(k);parentRoles.set(a,roles);if(co!==null){parentLink(co,a);confirmedPairs.add(a);}}
  else if(['brother','sister','sibling'].includes(k))siblings.push({anchor:a,person:b});
  else if(['grandfather','grandmother','grandparent','grandson','granddaughter','grandchild'].includes(k)){const up=['grandfather','grandmother','grandparent'].includes(k);ancestry.push({source:up?b:a,target:up?a:b,distance:2,label:row.type});}
  else if(known.has(a)&&known.has(b))other.push({source:a,target:b});
 }
 // Only a uniquely recorded parent pair is shared with a direct sibling. An
 // explicit one-parent or two-parent record for that sibling always wins.
 const spousePairs=new Set(explicitPartners);
 for(const [child,roles] of parentRoles){
  const pair=parents.get(child);
  if(pair?.size===2&&roles.length===2&&roles.includes('father')&&roles.includes('mother')){
   confirmedPairs.add(child);
   spousePairs.add(pairKey([...pair]));
  }
 }
 // Count recorded co-parent pairs as well as spouses before inferring sibling parents.
 for(const set of parents.values())if(set.size===2){const [a,b]=Array.from(set);add(partners,a,b);add(partners,b,a);}
 for(const sibling of siblings){const source=parents.get(sibling.anchor);if(!parents.has(sibling.person)&&source?.size===2&&confirmedPairs.has(sibling.anchor)&&!Array.from(source).some(p=>(partners.get(p)?.size||0)>1)){for(const p of source)parentLink(p,sibling.person);inferred.add(sibling.person);}}
 const groups=new Map<string,ParentGroup>();
 for(const [child,set] of parents){const ids=Array.from(set).sort((a,b)=>a-b);for(const p of ids)add(children,p,child);const key=pairKey(ids),group=groups.get(key)||{key,parents:ids,children:[],inferredChildren:new Set<number>()};group.children.push(child);if(inferred.has(child))group.inferredChildren.add(child);groups.set(key,group);
  // Sharing a child is a parent pair, not evidence of a marriage.
  if(ids.length===2){add(partners,ids[0],ids[1]);add(partners,ids[1],ids[0]);}
 }
 const edges=[...Array.from(parents).flatMap(([child,list])=>Array.from(list).map(parent=>({source:parent,target:child}))),...Array.from(explicitPartners).map(key=>{const [source,target]=key.split(':').map(Number);return {source,target};}),...ancestry,...other,...siblings.filter(s=>!parents.has(s.person)).map(s=>({source:s.anchor,target:s.person}))];
 return {known,parents,children,partners,explicitPartners,spousePairs,groups:Array.from(groups.values()),ancestry,other,siblings,edges};
}
export type FamilyTopology=ReturnType<typeof familyTopology>;

export function familyPath(topology:FamilyTopology,root:number,target:number){
 const links=new Map<number,Set<number>>();for(const edge of topology.edges){if(topology.known.has(edge.source)&&topology.known.has(edge.target)){add(links,edge.source,edge.target);add(links,edge.target,edge.source);}}
 const previous=new Map<number,number>(),seen=new Set([root]),queue=[root];for(let i=0;i<queue.length&&!seen.has(target);i++)for(const next of links.get(queue[i])||[])if(!seen.has(next)){seen.add(next);previous.set(next,queue[i]);queue.push(next);}
 if(!seen.has(target))return topology.known.has(target)?[target]:[];
 const path=[target];while(path[path.length-1]!==root)path.push(previous.get(path[path.length-1])!);return path.reverse();
}
export function familyVisible(topology:FamilyTopology,root:number,expanded:Set<number>,all=false,focus?:number,recent:Iterable<number>=[]){
 if(all)return new Set(topology.known);
 const seeds=[root,...Array.from(recent).flatMap(id=>familyPath(topology,root,id)),...(focus!==undefined&&focus!==root?familyPath(topology,root,focus):[])];
 const visible=new Set<number>(seeds), pending=[...visible];
 const ancestors=new Map<number,number[]>();
 for(const edge of topology.ancestry){
  const list=ancestors.get(edge.target)||[];
  list.push(edge.source);
  ancestors.set(edge.target,list);
 }
 const reveal=(id:number)=>{
  if(!visible.has(id)){visible.add(id);pending.push(id);}
 };
 // Every visible person, including a spouse or newly expanded child,
 // keeps their recorded ancestors. Only expansion reveals descendants.
 for(let i=0;i<pending.length;i++){
  const person=pending[i];
  for(const parent of topology.parents.get(person)||[])reveal(parent);
  for(const ancestor of ancestors.get(person)||[])reveal(ancestor);
  for(const partner of topology.partners.get(person)||[])reveal(partner);
  if(expanded.has(person))for(const child of topology.children.get(person)||[])reveal(child);
 }
 if(topology.parents.size===0&&topology.partners.size===0)return new Set(topology.known);
 return visible;
}

export function layoutFamily(people:FamilyPerson[],topology:FamilyTopology,visible:Set<number>,root:number,compact=false){
 const nodeWidth=compact?128:168,nodeHeight=compact?102:132,partnerGap=22,branchGap=48;
 const byId=new Map(people.filter(p=>visible.has(p.id)).map(p=>[p.id,p]));
 const representatives=new Map<number,number>(Array.from(byId.keys()).map(id=>[id,id]));
 function find(id:number):number{let current=id;while(representatives.get(current)!==current)current=representatives.get(current)!;let next=id;while(representatives.get(next)!==next){const parent=representatives.get(next)!;representatives.set(next,current);next=parent;}return current;}
 function reaches(a:number,b:number){const seen=new Set<number>(),queue=[a];for(let i=0;i<queue.length;i++){const p=queue[i];if(p===b)return true;if(seen.has(p))continue;seen.add(p);queue.push(...Array.from(topology.children.get(p)||[]));}return false;}
 for(const [a,list] of topology.partners)for(const b of list)if(byId.has(a)&&byId.has(b)&&a<b&&!reaches(a,b)&&!reaches(b,a)){const x=find(a),y=find(b);if(x!==y)representatives.set(y,x);}
 const households=new Map<number,number[]>();for(const id of byId.keys()){const key=find(id),list=households.get(key)||[];list.push(id);households.set(key,list);}
 for(const [key,list] of households){const center=list.includes(root)?root:list.slice().sort((a,b)=>(topology.partners.get(b)?.size||0)-(topology.partners.get(a)?.size||0)||a-b)[0];const rest=list.filter(id=>id!==center).sort((a,b)=>byId.get(a)!.name.localeCompare(byId.get(b)!.name)||a-b),left:number[]=[],right:number[]=[];rest.forEach((id,i)=>(i%2?right:left).push(id));households.set(key,[...left.reverse(),center,...right]);}
 const constraints=new Map<number,Map<number,number>>(),indegree=new Map<number,number>(Array.from(households.keys()).map(id=>[id,0]));
 function constraint(a:number,b:number,distance:number){if(!byId.has(a)||!byId.has(b))return;const x=find(a),y=find(b);if(x===y)return;const list=constraints.get(x)||new Map<number,number>();if(!list.has(y))indegree.set(y,(indegree.get(y)||0)+1);list.set(y,Math.max(distance,list.get(y)||0));constraints.set(x,list);}
 for(const [child,parents] of topology.parents)for(const parent of parents)constraint(parent,child,1);
 for(const e of topology.ancestry)constraint(e.source,e.target,e.distance);
 const generation=familyGenerations(topology,root),levels=new Map<number,number>(Array.from(households,([house,members])=>[house,generation.levels.get(members[0])||0]));
 const pending=Array.from(indegree).filter(([,n])=>n===0).map(([id])=>id),processed=new Set<number>();
 for(let i=0;i<pending.length;i++){const id=pending[i];processed.add(id);for(const [child] of constraints.get(id)||[]){indegree.set(child,indegree.get(child)!-1);if(indegree.get(child)===0)pending.push(child);}}
 const ownedBy=new Map<number,number>(),childHouseholds=new Map<number,number[]>();
 for(const [house,members] of households){const priority=members.includes(root)?[root,...members.filter(id=>id!==root)]:members;let owner:number|undefined;
  for(const person of priority){for(const parent of topology.parents.get(person)||[]){if(byId.has(parent)&&find(parent)!==house&&(levels.get(find(parent))||0)<(levels.get(house)||0)){owner=find(parent);break;}}if(owner!==undefined)break;}
  if(owner===undefined)for(const edge of topology.ancestry)if(members.includes(edge.target)&&byId.has(edge.source)&&find(edge.source)!==house){owner=find(edge.source);break;}
  if(owner!==undefined){ownedBy.set(house,owner);const list=childHouseholds.get(owner)||[];list.push(house);childHouseholds.set(owner,list);}
 }
 for(const [owner,list] of childHouseholds){const parentOrder=households.get(owner)!,groupRank=(house:number)=>{const person=households.get(house)!.find(id=>Array.from(topology.parents.get(id)||[]).some(p=>parentOrder.includes(p)));const indices=Array.from(topology.parents.get(person!)||[]).map(id=>parentOrder.indexOf(id)).filter(i=>i>=0).sort((a,b)=>a-b);return indices.length>1?indices[0]*1000+indices[1]:100000+(indices[0]||0);};list.sort((a,b)=>groupRank(a)-groupRank(b)||byId.get(households.get(a)![0])!.name.localeCompare(byId.get(households.get(b)![0])!.name));const self=list.findIndex(id=>households.get(id)!.includes(root));if(self>=0){const rank=groupRank(list[self]),start=list.findIndex(id=>groupRank(id)===rank),count=list.filter(id=>groupRank(id)===rank).length,[item]=list.splice(self,1);list.splice(start+Math.floor((count-1)/2),0,item);}}
 const widths=new Map<number,number>(),ordered=Array.from(households.keys()).sort((a,b)=>(levels.get(b)||0)-(levels.get(a)||0));
 for(const house of ordered){const members=households.get(house)!,own=members.length*nodeWidth+(members.length-1)*partnerGap,children=childHouseholds.get(house)||[];widths.set(house,Math.max(own,children.reduce((n,id)=>n+(widths.get(id)||nodeWidth),0)+Math.max(0,children.length-1)*branchGap));}
 const roots=Array.from(households.keys()).filter(id=>!ownedBy.has(id)).sort((a,b)=>(levels.get(a)||0)-(levels.get(b)||0)||a-b),houseCenters=new Map<number,number>();let cursor=48;
 const stack:{id:number;left:number}[]=[];for(const id of roots){stack.push({id,left:cursor});cursor+=widths.get(id)!+branchGap;}
 while(stack.length){const {id,left}=stack.pop()!;houseCenters.set(id,left+widths.get(id)!/2);const children=childHouseholds.get(id)||[],total=children.reduce((n,c)=>n+widths.get(c)!,0)+Math.max(0,children.length-1)*branchGap;let start=left+(widths.get(id)!-total)/2;for(const c of children){stack.push({id:c,left:start});start+=widths.get(c)!+branchGap;}}
 const minLevel=Math.min(0,...levels.values()),maxLevel=Math.max(0,...levels.values()),maxPartners=Math.max(0,...Array.from(topology.partners.values()).map(list=>list.size)),initialLevelHeight=nodeHeight+Math.max(112,maxPartners*16+80),positions=new Map<number,{x:number;y:number}>();
 for(const [house,members] of households){let left=houseCenters.get(house)!-(members.length*nodeWidth+(members.length-1)*partnerGap)/2;for(const id of members){positions.set(id,{x:left,y:48+((levels.get(house)||0)-minLevel)*initialLevelHeight});left+=nodeWidth+partnerGap;}}
 const width=Math.max(600,cursor),shift=(width-cursor)/2;for(const point of positions.values())point.x+=shift;
 const groups=topology.groups.map(group=>({...group,parents:group.parents.filter(id=>positions.has(id)),children:group.children.filter(id=>positions.has(id))})).filter(group=>group.parents.length&&group.children.length);
 // Give overlapping horizontal child buses separate lanes. Disjoint families reuse lanes.
 const groupLanes=new Map<string,number>(),byLevel=new Map<number,{key:string;left:number;right:number}[]>();
 for(const group of groups){const source=group.parents.reduce((n,id)=>n+positions.get(id)!.x+nodeWidth/2,0)/group.parents.length;
  const targets=new Map<number,number[]>();for(const id of group.children){const level=levels.get(find(id))||0,list=targets.get(level)||[];list.push(positions.get(id)!.x+nodeWidth/2);targets.set(level,list);}
  for(const [level,xs] of targets){const list=byLevel.get(level)||[];list.push({key:group.key,left:Math.min(source,...xs)-70,right:Math.max(source,...xs)+70});byLevel.set(level,list);}
 }
 let maxLanes=1;
 for(const [level,list] of byLevel){const ends:number[]=[];for(const entry of list.sort((a,b)=>a.left-b.left||a.right-b.right||a.key.localeCompare(b.key))){let lane=ends.findIndex(right=>right+24<entry.left);if(lane<0)lane=ends.length;ends[lane]=entry.right;groupLanes.set(entry.key+'|'+level,lane);}maxLanes=Math.max(maxLanes,ends.length);}
 const maxPairs=Math.max(0,...Array.from(households.values()).map(ids=>ids.reduce((n,id)=>n+Array.from(topology.partners.get(id)||[]).filter(p=>ids.includes(p)).length,0)/2));
 const levelHeight=nodeHeight+Math.max(180,maxPairs*20+maxLanes*28+70);
 for(const [house,members] of households)for(const id of members)positions.get(id)!.y=48+((levels.get(house)||0)-minLevel)*levelHeight;
 return {positions,nodeWidth,nodeHeight,width,height:Math.max(300,96+(maxLevel-minLevel)*levelHeight+nodeHeight+80),groups,groupLanes,households,levels,find,generationConflicts:generation.conflicts,issues:processed.size!==households.size||generation.conflicts.size>0};
}
