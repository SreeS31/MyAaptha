import {familyTopology,familyVisible,type FamilyPerson,type FamilyTopology} from './family-layout';
export {familyTopology,familyVisible};
export type {FamilyPerson,FamilyTopology};
export function sharedGenerations(topology:FamilyTopology,root:number){
 const levels=new Map<number,number>(),conflicts=new Set<string>(),links=new Map<number,{id:number;delta:number}[]>();
 const link=(a:number,b:number,delta:number)=>{if(!topology.known.has(a)||!topology.known.has(b))return;if(!links.has(a))links.set(a,[]);if(!links.has(b))links.set(b,[]);links.get(a)!.push({id:b,delta});links.get(b)!.push({id:a,delta:-delta});};
 for(const [person,list] of topology.partners)for(const partner of list)if(person<partner)link(person,partner,0);
 for(const sibling of topology.siblings)link(sibling.anchor,sibling.person,0);
 for(const [child,list] of topology.parents)for(const parent of list)link(parent,child,1);
 for(const edge of topology.ancestry)link(edge.source,edge.target,edge.distance);
 for(const seed of [root,...Array.from(topology.known).sort((a,b)=>a-b)]){if(levels.has(seed))continue;levels.set(seed,0);const queue=[seed];for(let i=0;i<queue.length;i++)for(const edge of links.get(queue[i])||[]){const value=levels.get(queue[i])!+edge.delta;if(!levels.has(edge.id)){levels.set(edge.id,value);queue.push(edge.id);}else if(levels.get(edge.id)!==value)conflicts.add([queue[i],edge.id].sort((a,b)=>a-b).join(':'));}}
 return {levels,conflicts};
}
export function layoutSharedFamily(people:FamilyPerson[],topology:FamilyTopology,visible:Set<number>,root:number,compact=false){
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
 const levels=new Map<number,number>(Array.from(households.keys()).map(id=>[id,0])),pending=Array.from(indegree).filter(([,n])=>n===0).map(([id])=>id),processed=new Set<number>();
 for(let i=0;i<pending.length;i++){const id=pending[i];processed.add(id);for(const [child,distance] of constraints.get(id)||[]){levels.set(child,Math.max(levels.get(child)||0,(levels.get(id)||0)+distance));indegree.set(child,indegree.get(child)!-1);if(indegree.get(child)===0)pending.push(child);}}
 const generation=sharedGenerations(topology,root);for(const [house,members] of households)levels.set(house,generation.levels.get(members[0])??0);
 const selfLevel=levels.get(find(root))||0;for(const [id,level] of levels)levels.set(id,level-selfLevel);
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
 return {positions,nodeWidth,nodeHeight,width,height:Math.max(300,96+(maxLevel-minLevel)*levelHeight+nodeHeight+80),groups,groupLanes,households,levels,find,issues:processed.size!==households.size||generation.conflicts.size>0};
}
