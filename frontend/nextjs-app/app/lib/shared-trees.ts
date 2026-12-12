export type SharedPerson={id:number;displayName:string;gender:string|null;accountStatus:string;identityType:string};
export type SharedNode={relationshipId:number;person:SharedPerson;relationship:string;visibilityScope:string;anchorId:number|null;anchorVisible:boolean;coParentId:number|null};
export type SharedEdge={from:number;to:number;kind:'PARENT'|'PARTNER'|'SIBLING'|'CONNECTION'};
export type SharedTree={owner:SharedPerson;audience:string;nodes:SharedNode[];edges:SharedEdge[];readOnly:true};
export type SharedTreePage={items:{owner:SharedPerson;audience:string;people:number}[];nextCursor:number|null};
export function sharedTreeLayout(tree:SharedTree){
 const people=[tree.owner,...tree.nodes.map(n=>n.person)],known=new Set(people.map(p=>p.id)),links=new Map<number,{id:number;delta:number}[]>();
 const add=(a:number,b:number,delta:number)=>{if(!known.has(a)||!known.has(b))return;links.set(a,[...(links.get(a)||[]),{id:b,delta}]);};
 for(const edge of tree.edges){const delta=edge.kind==='PARENT'||edge.kind==='CONNECTION'?1:0;add(edge.from,edge.to,delta);add(edge.to,edge.from,-delta);}
 const levels=new Map<number,number>([[tree.owner.id,0]]),queue=[tree.owner.id];
 for(let i=0;i<queue.length;i++)for(const next of links.get(queue[i])||[])if(!levels.has(next.id)){levels.set(next.id,levels.get(queue[i])!+next.delta);queue.push(next.id);}
 const min=Math.min(0,...levels.values()),rows=new Map<number,number[]>();
 for(const p of people){const level=levels.get(p.id)??0;rows.set(level,[...(rows.get(level)||[]),p.id]);}
 const width=Math.max(660,...Array.from(rows.values(),row=>row.length*200+60)),height=Math.max(300,(Math.max(0,...rows.keys())-min+1)*160+60),positions=new Map<number,{x:number;y:number}>();
 for(const [level,ids]of rows){ids.sort((a,b)=>a-b);ids.forEach((id,index)=>positions.set(id,{x:(width-ids.length*200)/2+index*200+15,y:(level-min)*160+30}));}
 return {people,positions,width,height,levels};
}
