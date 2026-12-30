'use client';
import Link from 'next/link';
import {useCallback,useEffect,useMemo,useRef,useState} from 'react';
import {authenticatedRequest} from '../lib/api';
import {sharedFamilyModel,type SharedTree,type SharedTreePage,type SharedPerson} from '../lib/shared-trees';
import SharedFamilyDiagram from './SharedFamilyDiagram';
import SharedTreeAddRelationship from './SharedTreeAddRelationship';
import SharedMemberActions from './SharedMemberActions';
import './shared-trees.css';
function ContributorContact({owner,relationship}:{owner:number;relationship:number}){
 const [contact,setContact]=useState<{phone?:string;email?:string}|null>(null);
 useEffect(()=>{
   let active=true;
   authenticatedRequest<{phone?:string;email?:string}>(`/api/network/shared-trees/${owner}/contacts/${relationship}`)
     .then(value=>{if(active)setContact(value);}).catch(()=>{if(active)setContact(null);});
   return ()=>{active=false;};
 },[owner,relationship]);
 if(!contact?.phone&&!contact?.email)return null;
 return <details><summary>Your private contact</summary><div>{contact.phone}</div><div>{contact.email}</div></details>;
}

export default function SharedRelationshipTrees({requestedOwner=0}:{requestedOwner?:number}){
 const [revision,setRevision]=useState(0);
 const [adding,setAdding]=useState<number|null>(null),[notice,setNotice]=useState('');
 const [viewer,setViewer]=useState<number|null>(null);
 useEffect(()=>{let active=true;void authenticatedRequest<{id:number}>('/api/auth/me').then(me=>{if(active)setViewer(me.id);}).catch(()=>{});return()=>{active=false;};},[]);
 const [view,setView]=useState('ALL'),[page,setPage]=useState<SharedTreePage>({items:[],nextCursor:null}),[tree,setTree]=useState<SharedTree|null>(null),[selected,setSelected]=useState<SharedPerson|null>(null),[busy,setBusy]=useState(false),[error,setError]=useState(''),[style,setStyle]=useState('modern'),[expand,setExpand]=useState(0);
 useEffect(()=>{setAdding(null);setNotice('');},[tree?.owner.id]);
 const load=useCallback(async(after=0)=>{setBusy(true);setError('');try{const result=await authenticatedRequest<SharedTreePage>(`/api/network/shared-trees?view=${view}&afterId=${after}`);if(!result||!Array.isArray(result.items))throw new Error('Could not load shared trees. Please retry.');setPage(old=>after?{...result,items:[...old.items,...result.items]}:result);}catch(e){setError((e as Error).message);}finally{setBusy(false);}},[view]);
 useEffect(()=>{
  setTree(null);setSelected(null);
  if(view!=='ALL'||!Number.isSafeInteger(requestedOwner)||requestedOwner<=0){void load();return;}
  let active=true;setBusy(true);setError('');
  authenticatedRequest<SharedTree>(`/api/network/shared-trees/${requestedOwner}?publicOnly=false`).then(value=>{
   if(!active)return;
   setPage({items:[{owner:value.owner,audience:value.audience,people:value.nodes.length}],nextCursor:null});
   setTree(value);
   requestAnimationFrame(()=>{if(active)document.querySelector('.shared-tree-card')?.scrollIntoView({block:'start'});});
  }).catch(()=>{if(active)setError('This tree is no longer available. Refresh to see shared trees.');})
   .finally(()=>{if(active)setBusy(false);});
  return ()=>{active=false;};
 },[view,requestedOwner,load]);
 async function open(owner:number){if(tree?.owner.id===owner){setTree(null);setSelected(null);return;}setBusy(true);setSelected(null);setError('');try{setExpand(0);setTree(await authenticatedRequest<SharedTree>(`/api/network/shared-trees/${owner}?publicOnly=${view==='PUBLIC'}`));}catch(e){setTree(null);setError((e as Error).message);}finally{setBusy(false);}}
 const editor=useRef<HTMLDivElement>(null);
 useEffect(()=>{if(adding!==null)editor.current?.scrollIntoView({block:'nearest'});},[adding]);
 const model=useMemo(()=>tree?sharedFamilyModel(tree):null,[tree]),node=selected?model?.byPerson.get(selected.id):undefined;
 return <section className="shared-trees" aria-label="Shared relationship trees"><header><h2>Shared trees</h2><label>Show<select value={view} disabled={busy} onChange={e=>setView(e.target.value)}><option value="ALL">All shared trees</option><option value="RELATIVES">Relatives</option><option value="FRIENDS">Friends</option><option value="PUBLIC">Public</option></select></label><button disabled={busy} onClick={()=>{setTree(null);setSelected(null);void load();}}>Refresh</button></header>
 {requestedOwner>0&&<Link href="/relationship-tree?view=shared">See all shared trees</Link>}
 <p className="shared-note">Tree members can update shared dates and add relationships or memories. Private contacts stay hidden.</p>
 {notice&&<p role="status">{notice}</p>}
 {error&&<p role="alert">{error}</p>}{busy&&<p role="status">Loading shared trees...</p>}
 {!busy&&!error&&!page.items.length&&<p>No shared trees in this view yet.</p>}
 {page.items.map(item=><article className="shared-tree-card" key={item.owner.id}><button className="shared-tree-heading" disabled={busy} aria-expanded={tree?.owner.id===item.owner.id} onClick={()=>void open(item.owner.id)}><span><strong>{item.owner.displayName}</strong><small>{item.people} shared people | {item.audience==='RELATIVES'?'Shared with relatives':item.audience==='FRIENDS'?'Shared with friends':'Public'}</small></span><span aria-hidden="true">{tree?.owner.id===item.owner.id?'\u2212':'+'}</span></button>
 {tree?.owner.id===item.owner.id&&model&&<><div className="shared-family-styles" role="group" aria-label="Shared family display">{['modern','heritage','compact'].map(mode=><button key={mode} aria-pressed={style===mode} onClick={()=>setStyle(mode)}>{mode[0].toUpperCase()+mode.slice(1)}</button>)}<button onClick={()=>setExpand(n=>n+1)}>Expand all</button>{tree.canAddRelationships&&viewer!==null&&<button className="btn btn-primary" onClick={()=>{setAdding(selected?.id||viewer);setNotice('');}}>+ Add relationship</button>}</div>{adding!==null&&tree.canAddRelationships&&viewer!==null&&<div ref={editor}><SharedTreeAddRelationship key={`${tree.owner.id}-${adding}`} tree={tree} viewer={viewer} anchorId={adding} onCancel={()=>setAdding(null)} onSaved={async()=>{setTree(await authenticatedRequest<SharedTree>(`/api/network/shared-trees/${tree.owner.id}`));setNotice('Relationship added to this shared tree.');}}/></div>}<div className={`shared-tree-content ${selected?'with-details':''}`}><SharedFamilyDiagram member={!!tree.canAddRelationships} revision={revision} nodes={tree.nodes} key={tree.owner.id} people={model.people} relationships={model.relationships} root={tree.owner.id} view={style} expandAllToken={expand} renderPerson={person=>{
 const data=person.id===tree.owner.id?tree.owner:model.byPerson.get(person.id)!.person,recorded=model.byPerson.get(person.id),gender=(person.gender||'').toUpperCase(),label=person.perspectiveLabel==='You'?'Tree owner':person.perspectiveLabel||recorded?.relationship||'Tree owner',anchor=recorded?.anchorId===tree.owner.id?tree.owner.displayName:recorded?.anchorId?model.byPerson.get(recorded.anchorId)?.person.displayName:undefined;
 return <article role="button" data-invite-pending={data.accountStatus==='INVITED' && data.identityType!=='MANAGED' || undefined} tabIndex={0} aria-label={`View ${person.name}`} className={`shared-family-person ${gender==='MALE'?'man':gender==='FEMALE'?'woman':''} ${selected?.id===person.id?'chosen':''}`} onClick={()=>setSelected(data)} onKeyDown={e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();setSelected(data);}}}><span className="shared-family-role" title={label}>{label}</span><span className="shared-family-avatar">{person.name.trim().slice(0,1).toUpperCase()}</span><strong title={person.name}>{person.name}</strong><small title={recorded?`${recorded.relationship}${anchor?' of '+anchor:''}`:'Tree owner'}>{recorded?`${recorded.relationship}${anchor?' of '+anchor:''}`:'Tree owner'}</small></article>;
 }}/>{selected&&<aside className="shared-person-details"><header><h3>{selected.displayName}</h3><button aria-label="Close person details" onClick={()=>setSelected(null)}>&times;</button></header><dl><dt>Tree owner</dt><dd>{tree.owner.displayName}</dd>{node&&<><dt>Recorded relationship</dt><dd>{node.relationship}{node.anchorId&&` of ${model.people.find(p=>p.id===node.anchorId)?.name||'a shared person'}`}</dd></>}<dt>Member status</dt><dd>{selected.identityType==='MANAGED'||selected.accountStatus==='MANAGED'?'Managed profile':selected.accountStatus==='ACTIVE'?'Joined':'Not joined yet'}</dd></dl><p>Contact details are private.</p>
 {tree.canAddRelationships&&node&&<ContributorContact key={node.relationshipId} owner={tree.owner.id} relationship={node.relationshipId}/>}
 {tree.canAddRelationships&&viewer!==null&&<SharedMemberActions onDatesSaved={()=>setRevision(v=>v+1)} key={tree.owner.id+'-'+selected.id} owner={tree.owner.id} person={selected.id} relationship={node?.relationshipId} viewer={viewer} name={selected.displayName}/>}
 {tree.canAddRelationships&&viewer!==null&&<Link className="btn btn-secondary" href={`/people/${selected.id}?treeOwnerId=${tree.owner.id}#memories`}>+ Memory</Link>}
 {tree.canAddRelationships&&viewer!==null&&<button className="btn btn-primary" onClick={()=>{setAdding(selected.id);setNotice('');}}>Add relationship to {selected.displayName}</button>}{(tree.canAddRelationships||viewer===tree.owner.id)&&viewer!==null&&selected.id!==viewer&&selected.accountStatus==='ACTIVE'&&selected.identityType!=='MANAGED'&&<Link className="btn btn-primary" href={`/messages?person=${selected.id}&sharedTreeOwnerId=${tree.owner.id}`}>Message</Link>}</aside>}</div></>}
 </article>)}
 {page.nextCursor!==null&&<button disabled={busy} onClick={()=>void load(page.nextCursor!)}>Load more trees</button>}
 </section>;
}
