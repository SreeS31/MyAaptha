import {useState} from 'react';
import Link from 'next/link';
import {authenticatedRequest} from '../lib/api';
import type {FamilyPerson,FamilyTopology} from '../lib/family-layout';

type Insight={title:string;detail:string;related_ids:(number|string)[]};
type Review={topology:FamilyTopology;items:Insight[];personIds:number[]};

export default function FamilyInsights({topology,people,reveal}:{topology:FamilyTopology;people:FamilyPerson[];reveal:(id:number)=>void}) {
  const [consent,setConsent]=useState(false);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  const [review,setReview]=useState<Review>();

  async function run() {
    if(!consent||busy)return;
    setError('');
    setReview(undefined);
    const personIds=[...topology.known];
    const ids=new Map(personIds.map((id,index)=>[id,index+1]));
    const relationships=topology.edges.flatMap(({source,target})=>{
      const a=ids.get(source),b=ids.get(target);
      if(a===undefined||b===undefined)return [];
      if(topology.parents.get(target)?.has(source))return [{source_id:a,target_id:b,relationship:'child'}];
      if(topology.explicitPartners.has(`${Math.min(source,target)}:${Math.max(source,target)}`)) {
        return [{source_id:a,target_id:b,relationship:'spouse'},{source_id:b,target_id:a,relationship:'spouse'}];
      }
      return [{source_id:a,target_id:b,relationship:'connection'}];
    });
    if(personIds.length>1000||relationships.length>2000) {
      setError('This tree exceeds the review limit of 1,000 people or 2,000 links.');
      return;
    }
    setConsent(false);
    setBusy(true);
    try {
      const items=await authenticatedRequest<Insight[]>('/api/ai/family/insights',{
        method:'POST',body:JSON.stringify({consent:true,people:personIds.map((_,index)=>({id:index+1})),relationships}),
      });
      setReview({topology,items,personIds});
    } catch(reason) {
      setError((reason as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return <details className="family-parent-families">
    <summary>AI tree review</summary>
    <p>The review sends relationship links and temporary IDs to the MyAaptha AI service. Names, contacts and dates stay in your tree.</p>
    <form onSubmit={event=>{event.preventDefault();void run();}}>
      <label><input type="checkbox" checked={consent} disabled={busy} onChange={event=>setConsent(event.target.checked)}/> Allow this tree review</label>{' '}
      <button disabled={!consent||busy}>{busy?'Reviewing…':'Review tree'}</button>{' '}
      <Link href="/ai-activity">AI controls</Link>
    </form>
    {error&&<p role="alert">{error}</p>}
    {review?.topology===topology&&<ul aria-label="Tree review results">{review.items.map((item,index)=><li key={index}>
      <strong>{item.title}</strong><p>{item.detail}</p>
      {item.related_ids.map(token=>{
        const person=people.find(candidate=>candidate.id===review.personIds[Number(token)-1]);
        return person?<button type="button" key={token} onClick={()=>reveal(person.id)}>{person.name}</button>:null;
      })}
    </li>)}</ul>}
  </details>;
}
