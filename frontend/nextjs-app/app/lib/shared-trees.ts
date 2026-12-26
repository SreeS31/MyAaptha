export type SharedPerson={id:number;displayName:string;gender:string|null;accountStatus:string;identityType:string};
export type SharedNode={relationshipId:number;person:SharedPerson;relationship:string;visibilityScope:string;anchorId:number|null;anchorVisible:boolean;coParentId:number|null};
export type SharedEdge={from:number;to:number;kind:'PARENT'|'PARTNER'|'SIBLING'|'CONNECTION'};
export type SharedTree={owner:SharedPerson;audience:string;nodes:SharedNode[];edges:SharedEdge[];readOnly:true;canAddRelationships?:boolean;parentOptions?:Record<string,number[]>};
export type SharedTreePage={items:{owner:SharedPerson;audience:string;people:number}[];nextCursor:number|null};
export function sharedFamilyModel(tree:SharedTree){
 const relationships:import('./api').NetworkRelationship[]=tree.nodes.filter(n=>n.anchorVisible&&n.anchorId!==null).map(n=>({id:n.relationshipId,type:n.relationship,visibilityScope:n.visibilityScope as import('./api').VisibilityScope,relativeToUserId:n.anchorId,coParentUserId:n.coParentId,person:{id:n.person.id,displayName:n.person.displayName,gender:n.person.gender,accountStatus:n.person.accountStatus as 'ACTIVE'|'INVITED'|'MANAGED'}}));
 const byRelationship=new Map(relationships.map(row=>[row.id,row]));
 const byPerson=new Map(tree.nodes.map(node=>[node.person.id,node]));
 const people:import('./family-layout').FamilyPerson[]=[{id:tree.owner.id,name:tree.owner.displayName,gender:tree.owner.gender},...tree.nodes.map(n=>({id:n.person.id,name:n.person.displayName,gender:n.person.gender,relationship:byRelationship.get(n.relationshipId)}))];
 return {people,relationships,byPerson};
}
