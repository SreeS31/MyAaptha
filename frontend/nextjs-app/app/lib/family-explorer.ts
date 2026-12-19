import type {FamilyPerson,FamilyTopology} from './family-layout';
import type {FamilySearchDetail} from './family-search';
/** Solve from both directions so missing ancestors on one side never shift a generation. */
export function familyGenerations(topology:FamilyTopology,root:number){
 const links=new Map<number,{id:number;delta:number}[]>(),levels=new Map<number,number>(),conflicts=new Set<string>();
 const link=(a:number,b:number,delta:number)=>{if(!topology.known.has(a)||!topology.known.has(b))return;links.set(a,[...(links.get(a)||[]),{id:b,delta}]);links.set(b,[...(links.get(b)||[]),{id:a,delta:-delta}]);};
 for(const [person,list] of topology.partners)for(const partner of list)if(person<partner)link(person,partner,0);
 for(const sibling of topology.siblings)link(sibling.anchor,sibling.person,0);
 for(const [child,list] of topology.parents)for(const parent of list)link(parent,child,1);
 for(const edge of topology.ancestry)link(edge.source,edge.target,edge.distance);
 for(const seed of [root,...Array.from(topology.known).sort((a,b)=>a-b)]){if(levels.has(seed))continue;levels.set(seed,0);const queue=[seed];for(let i=0;i<queue.length;i++)for(const edge of links.get(queue[i])||[]){const value=levels.get(queue[i])!+edge.delta;if(!levels.has(edge.id)){levels.set(edge.id,value);queue.push(edge.id);}else if(levels.get(edge.id)!==value)conflicts.add([queue[i],edge.id].sort((a,b)=>a-b).join(':'));}}
 return {levels,conflicts};
}
export function missingFamilyDetails(person:FamilyPerson,detail:FamilySearchDetail) {
 const fields:string[]=[];
 if(!person.name.trim())fields.push('Name');
 const gender=person.gender?.trim().toLowerCase();
 if(!gender||gender==='unspecified')fields.push('Gender');
 if(!person.relationship?.dateOfBirth?.trim()&&!detail.dateOfBirth?.trim())fields.push('Date of birth');
 if(!person.relationship?.person.location?.trim()&&!detail.location?.trim())fields.push('Location');
 if(!detail.occupation?.trim())fields.push('Profession');
 return fields;
}
export function pointerZoom(zoom:number,anchor:{x:number;y:number;sceneX:number;sceneY:number},origin:{left:number;top:number}){
 return {left:origin.left+anchor.sceneX*zoom-anchor.x,top:origin.top+anchor.sceneY*zoom-anchor.y};
}
