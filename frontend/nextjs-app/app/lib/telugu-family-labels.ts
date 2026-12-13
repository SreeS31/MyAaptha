import type {FamilyPerson,FamilyTopology} from './family-layout';
import type {FamilySearchDetail} from './family-search';

export function teluguFamilyLabels(
 topology:FamilyTopology, people:FamilyPerson[], reference:number,
 english:Map<number,string>, details:Map<number,FamilySearchDetail>,
):Map<number,string>{
 const byId=new Map(people.map(person=>[person.id,person]));
 const candidates=new Map<number,Set<string>>();
 const label=(id:number,term:string)=>{
  const terms=candidates.get(id)??new Set<string>();
  terms.add(term);
  candidates.set(id,terms);
 };
 const side=(id:number)=>{
  const person=byId.get(id);
  const gender=person?.gender?.toLowerCase();
  if(gender&&gender!=='unspecified')return gender;
  const type=person?.relationship?.type.toLowerCase();
  if(type&&['father','brother','husband','son','grandfather'].includes(type))return 'male';
  if(type&&['mother','sister','wife','daughter','grandmother'].includes(type))return 'female';
  return '';
 };
 const birth=(id:number)=>{
  const value=byId.get(id)?.relationship?.dateOfBirth||details.get(id)?.dateOfBirth;
  if(!value||!/^\d{4}-\d{2}-\d{2}$/.test(value))return null;
  const date=new Date(value);
  return Number.isFinite(date.valueOf())&&date.toISOString().slice(0,10)===value?value:null;
 };
 const parents=[...(topology.parents.get(reference)??[])];
 for(const parent of parents){
  const gender=side(parent);
  if((gender!=='male'&&gender!=='female')||parents.filter(id=>side(id)===gender).length!==1)continue;
  const paternal=gender==='male';
  label(parent,paternal?'Nanna':'Amma');
  const grandparents=topology.parents.get(parent)??new Set<number>();
  for(const grandparent of grandparents){
   if(side(grandparent)==='female')label(grandparent,paternal?'Nannamma':'Ammamma');
  }
  const siblings=new Set<number>();
  for(const link of topology.siblings){
   if(link.anchor===parent)siblings.add(link.person);
   if(link.person===parent)siblings.add(link.anchor);
  }
  for(const grandparent of grandparents){
   for(const child of topology.children.get(grandparent)??[]){
    if(child!==parent)siblings.add(child);
   }
  }
  for(const sibling of siblings){
   const gender=side(sibling);
   if(paternal&&gender==='female')label(sibling,'Attamma');
   if(!paternal&&gender==='male')label(sibling,'Mamaiah');
   if(paternal&&gender==='male'){
    const siblingBirth=birth(sibling),parentBirth=birth(parent);
    if(siblingBirth&&parentBirth&&siblingBirth!==parentBirth){
     label(sibling,siblingBirth<parentBirth?'Pedda Nanna':'Chinna Nanna');
    }
   }
  }
 }
 const result=new Map(english);
 for(const [id,terms] of candidates){
  if(id!==reference&&terms.size===1)result.set(id,[...terms][0]);
 }
 return result;
}
