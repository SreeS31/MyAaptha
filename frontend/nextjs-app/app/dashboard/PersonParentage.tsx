'use client';
import {useState} from 'react';
import {useParentChoice} from '../components/ParentChoice';
import type {NetworkRelationship} from '../lib/api';
import {isParent} from '../lib/family-layout';

export function usePersonParentage(person:NetworkRelationship,rows:NetworkRelationship[]){
 const recorded=rows.filter(r=>isParent(r.type)&&r.relativeToUserId===person.person.id);
 const fathers=recorded.filter(r=>r.type.toLowerCase()==='father');
 const candidates=fathers.length?fathers:recorded;
 const [edgeId,setEdgeId]=useState(candidates.length===1?String(candidates[0].id):'');
 const edge=candidates.find(r=>String(r.id)===edgeId);
 const opposite=recorded.filter(r=>edge&&r.person.id!==edge.person.id);
 const recordedOther=edge?.coParentUserId||(opposite.length===1?opposite[0].person.id:undefined);
 const initial=recordedOther?String(recordedOther):'unknown';
 const choice=useParentChoice(!!edge,edge?.person.id,initial);
 const changed=!!edge&&choice.value!==initial;
 const payload=changed?{relationshipId:edge!.id,expectedCoParentUserId:edge!.coParentUserId||null,
  otherParentUnknown:choice.value==='unknown',...(choice.value!=='unknown'?{coParentUserId:Number(choice.value)}:{})}:undefined;
 return {candidates,edge,edgeId,setEdgeId,choice,changed,payload,unrecordedSibling:!recorded.length&&['brother','sister','sibling'].includes(person.type.toLowerCase()),ready:!edge||choice.ready};
}

export default function PersonParentage({name,value}:{name:string;value:ReturnType<typeof usePersonParentage>}){
 const {candidates,edge,choice}=value;if(!candidates.length)return value.unrecordedSibling?<p className="edit-wide edit-privacy">To record {name}&apos;s parents, choose their parent in Relationship to, select Son or Daughter, then choose the other parent.</p>:null;
 const father=edge?.type.toLowerCase()==='father',label=father?'Mother':edge?.type.toLowerCase()==='mother'?'Father':'Other parent';
 return <fieldset className="edit-parentage edit-wide"><legend>Parents of {name}</legend>
  {candidates.length>1?<label><span>Recorded parent</span><select aria-label="Recorded parent" value={value.edgeId} onChange={e=>value.setEdgeId(e.target.value)}><option value="">Choose a parent relationship</option>{candidates.map(r=><option key={r.id} value={r.id}>{r.person.displayName} ({r.type})</option>)}</select></label>:<div className="edit-parent-summary"><span>{edge?.type}</span><strong>{edge?.person.displayName}</strong></div>}
  {choice.loading?<p role="status">Loading this person&apos;s parent choices…</p>:choice.error?<p role="alert">Parent choices could not be loaded. <button type="button" onClick={choice.retry}>Retry</button></p>:edge&&choice.options.length>1?<label><span>{label}</span><select aria-label={`${label} of ${name}`} value={choice.value} onChange={e=>choice.setValue(e.target.value)}><option value="unknown">Parent not specified</option>{choice.options.map(p=><option key={p.id} value={p.id}>{p.displayName}</option>)}</select></label>:edge?<div className="edit-parent-summary"><span>{label}</span><strong>{choice.options.find(p=>String(p.id)===choice.value)?.displayName||'Parent not specified'}</strong></div>:null}
  <p>This sets {name}&apos;s parent pair. Other children keep their own parent assignments.</p>
 </fieldset>;
}
