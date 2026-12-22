'use client';
import {formatDateTime} from '../lib/date-display';

import SharedRelationshipTrees from './SharedRelationshipTrees';
import RelationshipEditDialog from './RelationshipEditDialog';
import {useMessagingCalls} from '../messages/MessagingCalls';
import InfoTip from '../components/InfoTip';
import ReviewedTreeWorkspace from './ReviewedTreeWorkspace';
import WhatsAppTreeImport from './WhatsAppTreeImport';
import {fetchCallIceConfiguration} from '../lib/api';
import {CallResources} from '../lib/call-resources';
import MessageTimestamp from '../components/MessageTimestamp';
import ChatMessageActions from '../components/ChatMessageActions';
import {setCircleMessageFlags} from '../lib/api';
import PageHeading from '../components/PageHeading';
import AppDownloadCard from '../components/AppDownloadCard';
import UpcomingOccasions from './UpcomingOccasions';
import DirectMessageActions from '../components/DirectMessageActions';
import {fetchSavedMessages,acknowledgeMessages} from '../lib/api';
import {discoverPeople,DiscoveryMatch} from '../lib/api';
import {DiscoveryResults} from '../components/DiscoveryResults';
import { startPolling } from '../lib/polling';
import { mergeMessagePage } from '../lib/message-pages';

import Link from 'next/link';
import { FormEvent, ReactNode, RefObject, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { addMemberToMyCircle, addMyRelationship, addPersonToMyNetwork, ApiError, bulkImportRelationships, createMyCircle, downloadRelationshipImportTemplate, fetchMyCircles,
  fetchMyRelationships, fetchRelationshipTypes, fetchUserProfile, NetworkCircle, NetworkPerson, NetworkRelationship, RelationshipImportResult,
  createCirclePost, editCirclePost, deleteCirclePost, deleteCirclePostForMe, reactCirclePost, fetchCircleAttachment, fetchCirclePosts, demoteCircleAdmin, promoteCircleAdmin, removeMemberFromMyCircle, removeMyRelationship, searchNetworkPeople, updateMyCircle,
  authenticatedRequest, fetchDirectMessages, fetchDirectConversations, fetchCircleUnreadCounts, heartbeatPresence, fetchDirectPresence, setDirectTyping, fetchCirclePresence, setCircleTyping, sendDirectMessage, fetchDirectMessageAttachment, previewRelationshipBroadcast, sendRelationshipBroadcast, rankNetworkPeople, searchDirectMessages, fetchUnreadNotificationCount } from '../lib/api';
import { startDirectCall, fetchIncomingCalls, fetchDirectCall, acceptDirectCall, rejectDirectCall, endDirectCall } from '../lib/api';
import type { BroadcastAudience, BroadcastAudienceType, CirclePost, CirclePostingPermission, DirectCall, DirectMessage, PresenceStatus, VisibilityScope } from '../lib/api';
import CountryPhoneInput from '../components/CountryPhoneInput';
import WebContactOrganizer from './WebContactOrganizer';
import LifeTimeline from '../components/LifeTimeline';
import NetworkInsights from '../components/NetworkInsights';
import ChainExplorer from './ChainExplorer';
import FamilyDiagram from './FamilyDiagram';
import {familyTopology,isChild,isParent} from '../lib/family-layout';
import ParentChoice,{useParentChoice} from '../components/ParentChoice';
import {fetchSessionProfile} from '../lib/api';
import './tree-tools.css';
import {attachmentAccept,validateUploadMetadata} from '../lib/upload-security';

import {familyRelationshipTypes as defaultRelationshipTypes} from '../lib/relationship-choices';
const circleAttachmentLimit=25*1024*1024;
const isSupportedAttachment=(file:File)=>{try{validateUploadMetadata(file);return true;}catch{return false;}};
const formatFileSize=(bytes:number)=>bytes>=1024*1024?`${(bytes/(1024*1024)).toFixed(1)} MB`:`${Math.max(1,Math.round(bytes/1024))} KB`;
const waitForIceGathering=(connection:RTCPeerConnection)=>new Promise<void>(resolve=>{if(connection.iceGatheringState==='complete'){resolve();return;}const finish=()=>{connection.removeEventListener('icegatheringstatechange',check);resolve();};const check=()=>{if(connection.iceGatheringState==='complete')finish();};connection.addEventListener('icegatheringstatechange',check);window.setTimeout(finish,5000);});
const visibilityOptions: { value: VisibilityScope; label: string }[] = [
  { value: 'PUBLIC', label: 'Public' }, { value: 'FRIENDS', label: 'Friends' },
  { value: 'TREE', label: 'Tree members' }, { value: 'PRIVATE', label: 'Private' }, { value: 'RELATIVES', label: 'Relatives' }, { value: 'FRIENDS_RELATIVES', label: 'Friends & relatives' }, { value: 'COLLEAGUES', label: 'Colleagues' },
];

function CircleAttachment({post,onReply}:{post:CirclePost;onReply?:()=>void}) {
  const [url,setUrl]=useState('');
  useEffect(()=>{if(!post.attachmentUrl)return;let active=true;let objectUrl='';fetchCircleAttachment(post.circleId,post.id).then(blob=>{if(active){objectUrl=URL.createObjectURL(blob);setUrl(objectUrl);}}).catch(()=>setUrl(''));return()=>{active=false;if(objectUrl)URL.revokeObjectURL(objectUrl);};},[post.attachmentUrl,post.circleId,post.id]);
  const changed=()=>window.dispatchEvent(new CustomEvent('myaaptha:circle-post-changed',{detail:{circleId:post.circleId}}));
  let attachment:ReactNode=null;
  if(post.attachmentUrl&&!url)attachment=<span className="circle-attachment-loading">Loading attachment…</span>;
  else if(url&&post.attachmentType?.startsWith('image/'))attachment=<a href={url} target="_blank" rel="noreferrer"><img className="circle-post-image" src={url} alt={post.attachmentName||'Circle photo'}/></a>;
  else if(url&&post.attachmentType?.startsWith('video/'))attachment=<video className="circle-post-video" src={url} controls preload="metadata"/>;
  else if(url&&post.attachmentType?.startsWith('audio/'))attachment=<audio className="circle-post-audio" src={url} controls preload="metadata"/>;
  else if(url)attachment=<a className="circle-document" href={url} download={post.attachmentName||'attachment'}><span>▤</span><strong>{post.attachmentName||'Download document'}</strong></a>;
  return <>{post.deletedAt?<p className="direct-deleted">This message was deleted</p>:attachment}
    {!post.deletedAt&&<span className="circle-message-reactions">{Object.entries(post.reactions||{}).map(([emoji,count])=><span key={emoji}>{emoji} {count} </span>)}</span>}
    <MessageTimestamp createdAt={post.createdAt} editedAt={post.editedAt} mine={false}/>
    <ChatMessageActions id={post.id} sourceType="CIRCLE" conversationId={post.circleId} message={post.message} deleted={!!post.deletedAt} starred={!!post.starred} pinned={!!post.pinned} forwarded={!!post.forwarded} myReaction={post.myReaction} canDeleteForAll={post.canDeleteForAll&&Date.now()<Date.parse(post.createdAt)+86400000}
      onReply={onReply} onFlags={async flags=>{await setCircleMessageFlags(post.circleId,post.id,flags);changed();}} onReact={async emoji=>{await reactCirclePost(post.circleId,post.id,emoji);changed();}}
      onEdit={post.currentUserAuthor?async()=>{const value=prompt('Edit message',post.message);if(value!==null){await editCirclePost(post.circleId,post.id,value);changed();}}:undefined}
      onDeleteForMe={async()=>{await deleteCirclePostForMe(post.circleId,post.id);window.dispatchEvent(new CustomEvent('myaaptha:circle-post-hidden',{detail:{circleId:post.circleId,postId:post.id}}));changed();}}
      onDeleteForAll={async()=>{await deleteCirclePost(post.circleId,post.id);changed();}}
      onDownload={url?async()=>{const link=document.createElement('a');link.href=url;link.download=post.attachmentName||'attachment';link.click();}:undefined}
      info={<><p>Sent: {formatDateTime(post.createdAt)}</p><p>Read by {post.readCount} members</p></>}/></>;

}
function DirectMessageAttachment({message,otherUserId}:{message:DirectMessage;otherUserId:number}) {
  const [url,setUrl]=useState('');
  useEffect(()=>{let active=true;let objectUrl='';fetchDirectMessageAttachment(otherUserId,message.id).then(blob=>{if(active){objectUrl=URL.createObjectURL(blob);setUrl(objectUrl);}}).catch(()=>setUrl(''));return()=>{active=false;if(objectUrl)URL.revokeObjectURL(objectUrl);};},[message.id,otherUserId]);
  if(!message.attachmentUrl)return null;
  if(!url)return <span className="circle-attachment-loading">Loading attachment…</span>;
  if(message.attachmentType?.startsWith('image/'))return <a href={url} target="_blank" rel="noreferrer"><img className="circle-post-image" src={url} alt={message.attachmentName||'Private message photo'}/></a>;
  if(message.attachmentType?.startsWith('video/'))return <video className="circle-post-video" src={url} controls preload="metadata"/>;
  if(message.attachmentType?.startsWith('audio/'))return <audio className="circle-post-audio" src={url} controls preload="metadata"/>;
  return <a className="circle-document" href={url} download={message.attachmentName||'attachment'}><span>▤</span><strong>{message.attachmentName||'Download document'}</strong></a>;
}
const visibilityLabels = visibilityOptions.map(option => option.label);
const visibilityLabel = (scope: VisibilityScope | '') => visibilityOptions.find(option => option.value === scope)?.label || '';
const visibilityValue = (label: string) => visibilityOptions.find(option => option.label === label)?.value || '';

function PersonAvatar({ name, photo, self = false }: { name: string; photo?: string | null; self?: boolean }) {
  return <span className={self ? 'self-avatar avatar-photo' : 'person-avatar avatar-photo'} style={photo ? { backgroundImage: `url(${photo})` } : undefined}>{photo ? '' : name.charAt(0).toUpperCase()}</span>;
}
function PersonStatus({ person }: { person: NetworkPerson }) {
  if (person.identityType === 'MANAGED' || person.accountStatus === 'MANAGED') {
    const label = person.managedCategory === 'MEMORIAL' ? 'Memorial profile' : person.managedCategory === 'CHILD' ? 'Child profile' : 'Managed profile';
    return <span className={`status-tag ${person.managedCategory === 'MEMORIAL' ? 'status-memorial' : 'status-managed'}`}>{label}</span>;
  }
  const invited = person.accountStatus === 'INVITED';
  return <span className={`status-tag ${invited ? 'status-not-verified' : 'status-verified'}`}>{invited ? 'Not Verified' : 'Verified'}</span>;
}

function genderClass(person: NetworkPerson, relationshipType = '') {
  const stored = (person.gender || '').trim().toLowerCase();
  if (stored === 'male' || stored === 'man') return 'family-gender-male';
  if (stored === 'female' || stored === 'woman') return 'family-gender-female';
  const relation = relationshipType.trim().toLowerCase();
  if (['father', 'brother', 'son', 'husband', 'grandfather', 'grandson'].includes(relation)) return 'family-gender-male';
  if (['mother', 'sister', 'daughter', 'wife', 'grandmother', 'granddaughter'].includes(relation)) return 'family-gender-female';
  return 'family-gender-other';
}

const relationKey = (relationship: NetworkRelationship) => relationship.type.trim().toLowerCase().replace(/[\s_-]+/g, '');

function FamilyConnectors({ rootRef, version }: { rootRef: RefObject<HTMLDivElement | null>; version: string }) {
  const [drawing, setDrawing] = useState({ width:0, height:0, paths:[] as { d:string; arrow:boolean }[] });
  useLayoutEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    let timer = 0;
    const draw = () => {
      const rootBox = root.getBoundingClientRect();
      const point = (element: Element, edge: 'top' | 'bottom') => { const box = element.getBoundingClientRect(); return { x:box.left - rootBox.left + root.scrollLeft + box.width / 2, y:(edge === 'top' ? box.top : box.bottom) - rootBox.top + root.scrollTop }; };
      const paths: { d:string; arrow:boolean }[] = [];
      const connect = (sourceSelector: string, targetSelector: string) => {
        const sources = Array.from(root.querySelectorAll(sourceSelector)).map(node => point(node,'bottom'));
        const targets = Array.from(root.querySelectorAll(targetSelector)).map(node => point(node,'top'));
        if (!sources.length || !targets.length) return;
        const sourceBottom = Math.max(...sources.map(item => item.y));
        const targetTop = Math.min(...targets.map(item => item.y));
        if (targetTop <= sourceBottom) return;
        const centerX = sources.reduce((sum,item) => sum + item.x,0) / sources.length;
        const joinY = sourceBottom + Math.max(18,(targetTop - sourceBottom) * .32);
        const branchY = targetTop - Math.max(18,(targetTop - sourceBottom) * .28);
        sources.forEach(source => {
          const direction = source.x <= centerX ? 1 : -1;
          const radius = Math.min(12,Math.abs(centerX - source.x) / 2);
          paths.push({d:`M ${source.x} ${source.y} V ${joinY - radius} Q ${source.x} ${joinY} ${source.x + direction * radius} ${joinY} H ${centerX}`,arrow:false});
        });
        paths.push({d:`M ${centerX} ${joinY} V ${branchY}`,arrow:false});
        if (targets.length > 1) paths.push({d:`M ${Math.min(...targets.map(item => item.x))} ${branchY} H ${Math.max(...targets.map(item => item.x))}`,arrow:false});
        targets.forEach(target => paths.push({d:`M ${target.x} ${branchY} V ${target.y - 7}`,arrow:true}));
      };
      connect('[data-tree-role="grandparent"]','[data-tree-role="parent"]');
      connect('[data-tree-role="parent"]','[data-tree-role="current"],[data-tree-role="sibling"]');
      connect('[data-tree-role="current"],[data-tree-role="current-spouse"]','[data-tree-role="child"]');
      connect('[data-tree-role="child"]','[data-tree-role="grandchild"]');
      setDrawing({width:root.scrollWidth,height:root.scrollHeight,paths});
    };
    const schedule = () => { window.clearTimeout(timer); timer = window.setTimeout(draw,40); };
    const observer = new ResizeObserver(schedule);
    observer.observe(root);
    root.querySelectorAll('[data-tree-role]').forEach(node => observer.observe(node));
    root.addEventListener('transitionend',schedule);
    root.addEventListener('click',schedule);
    root.addEventListener('pointerover',schedule);
    root.addEventListener('pointerout',schedule);
    window.addEventListener('resize',schedule);
    draw();
    return () => { window.clearTimeout(timer); observer.disconnect(); root.removeEventListener('transitionend',schedule); root.removeEventListener('click',schedule); root.removeEventListener('pointerover',schedule); root.removeEventListener('pointerout',schedule); window.removeEventListener('resize',schedule); };
  }, [rootRef,version]);
  return <svg className="family-connector-layer" width={drawing.width} height={drawing.height} aria-hidden="true"><g>{drawing.paths.map((path,index) => <path d={path.d} key={`${index}-${path.d}`}/>)}</g></svg>;
}

function FamilyBranch({ targets }: { targets: number }) {
  if (targets < 1) return null;
  const width = targets * 170 + Math.max(0,targets - 1) * 16;
  return <div className={`family-branch-connector ${targets === 1 ? 'single-target' : ''}`} style={{width}} aria-hidden="true"><span className="family-branch-stem"/><span className="family-branch-bar"/><div className="family-branch-drops" style={{gridTemplateColumns:`repeat(${targets}, 170px)`}}>{Array.from({length:targets},(_,index) => <span key={index}/>)}</div></div>;
}

function SearchableSelect({ value, placeholder, options, onChange, className = '' }: { value: string; placeholder: string; options: string[]; onChange: (value: string) => void; className?: string }) {
  const [query, setQuery] = useState('');
  const picker=useRef<HTMLDetailsElement>(null),search=useRef<HTMLInputElement>(null);
  const filtered = options.filter(option => option.toLowerCase().includes(query.trim().toLowerCase()));
  function close(){if(picker.current)picker.current.open=false;setQuery('');}
  function choose(option:string){onChange(option);close();picker.current?.querySelector('summary')?.focus();}
  return <details ref={picker} className={`searchable-select ${className}`} onToggle={event=>{if(event.currentTarget.open){if(!event.currentTarget.querySelector('.searchable-select-menu')?.contains(document.activeElement))search.current?.focus();}else setQuery('');}} onBlur={event=>{if(!event.currentTarget.contains(event.relatedTarget as Node|null))close();}} onKeyDown={event=>{if(event.key==='Escape'){event.preventDefault();event.stopPropagation();close();picker.current?.querySelector('summary')?.focus();}}}>
    <summary className={!value ? 'placeholder' : ''} onKeyDown={event=>{if(event.key==='ArrowDown'||(event.key.length===1&&!event.ctrlKey&&!event.metaKey&&!event.altKey&&event.key!==' ')){event.preventDefault();if(event.key!=='ArrowDown')setQuery(event.key);if(picker.current)picker.current.open=true;search.current?.focus();}}}>{value || placeholder}</summary>
    <div className="searchable-select-menu">
      <input ref={search} type="search" value={query} onChange={event => setQuery(event.target.value)} onKeyDown={event=>{if(event.key==='Enter'){event.preventDefault();if(filtered[0])choose(filtered[0]);}else if(event.key==='ArrowDown'||event.key==='ArrowUp'){event.preventDefault();const buttons=picker.current?.querySelectorAll<HTMLButtonElement>('.searchable-select-menu button');buttons?.[event.key==='ArrowDown'?0:buttons.length-1]?.focus();}}} placeholder={`Search ${placeholder.toLowerCase()}…`} aria-label={`Search ${placeholder.toLowerCase()}`} />
      <div onKeyDown={event=>{if(event.key==='ArrowDown'||event.key==='ArrowUp'){event.preventDefault();const buttons=Array.from(event.currentTarget.querySelectorAll('button')),index=buttons.indexOf(document.activeElement as HTMLButtonElement),next=index+(event.key==='ArrowDown'?1:-1);if(next<0)search.current?.focus();else buttons[next%buttons.length]?.focus();}}}>{filtered.map(option => <button type="button" className={option === value ? 'selected' : ''} key={option} onClick={()=>choose(option)}><span>{option}</span>{option === value && <strong>✓</strong>}</button>)}{!filtered.length && <p role="status">No matching options</p>}</div>
    </div>
  </details>;
}

export default function UserNetworkDashboard({ username, treeOnly=false }: { username: string; treeOnly?:boolean }) {
  const messagingCalls=useMessagingCalls();
  const router = useRouter();
  const searchParams=useSearchParams();
  const deepLinkHandled=useRef(false);
  const [selfUserId,setSelfUserId]=useState<number>();
  const [familyExpandToken,setFamilyExpandToken]=useState(0);
  const [familyRevealRequest,setFamilyRevealRequest]=useState<{personId:number;token:number}>();
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<NetworkPerson[]>([]);
  const [relationships, setRelationships] = useState<NetworkRelationship[]>([]);
  const [relationshipTypes, setRelationshipTypes] = useState(defaultRelationshipTypes);
  const [circles, setCircles] = useState<NetworkCircle[]>([]);
  const [selfPhoto, setSelfPhoto] = useState<string | null>(null);
  const [selfGender, setSelfGender] = useState('');
  const [relationshipType, setRelationshipType] = useState<Record<number, string>>({});
  const [visibilityChoice, setVisibilityChoice] = useState<Record<number, VisibilityScope>>({});
  const [companyChoice, setCompanyChoice] = useState<Record<number, string>>({});
  const [relationshipMilestoneDates,setRelationshipMilestoneDates]=useState<Record<number,string>>({});
  const [relationshipBirthDates,setRelationshipBirthDates]=useState<Record<number,string>>({});
  const [relationshipDeathDates,setRelationshipDeathDates]=useState<Record<number,string>>({});
  const [circleSearch, setCircleSearch] = useState<Record<number, string>>({});
  const [circleChoice, setCircleChoice] = useState<Record<number, string>>({});
  const [circleName, setCircleName] = useState('');
  const [circleDescription, setCircleDescription] = useState('');
  const [mobileToAdd, setMobileToAdd] = useState('');
  const [fullNameToAdd, setFullNameToAdd] = useState('');
  const [existingMatches,setExistingMatches]=useState<DiscoveryMatch[]|null>(null);
  const [contactPrivacy,setContactPrivacy]=useState('private');
  const [emailToAdd, setEmailToAdd] = useState('');
  const [identityType, setIdentityType] = useState<'ACCOUNT' | 'MANAGED'>('ACCOUNT');
  const [managedCategory, setManagedCategory] = useState<'CHILD' | 'MEMORIAL' | 'OTHER'>('CHILD');
  const [managedDateOfBirth, setManagedDateOfBirth] = useState('');
  const [personGender,setPersonGender]=useState('');
  const [managedDateOfDeath, setManagedDateOfDeath] = useState('');
  const [relationshipMilestoneDate,setRelationshipMilestoneDate]=useState('');
  const [isDeceased,setIsDeceased]=useState(false);
  const [managedNotes, setManagedNotes] = useState('');
  const [directRelationshipType, setDirectRelationshipType] = useState('');
  const [directVisibility, setDirectVisibility] = useState<VisibilityScope | ''>('');
  const [directCompany, setDirectCompany] = useState('');
  const [employmentCompanies, setEmploymentCompanies] = useState<string[]>([]);
  const [editingRelationship,setEditingRelationship]=useState<NetworkRelationship|null>(null);
  const [expandedRelationships, setExpandedRelationships] = useState<Record<number, boolean>>({});
  useEffect(() => {
    const active = Object.keys(expandedRelationships).find(id => expandedRelationships[Number(id)]);
    if (!active) return;
    const selector = `[data-relationship-popup="${active}"]`;
    const outside = (event: PointerEvent) => {
      if (!(event.target instanceof Element) || !event.target.closest(selector)) setExpandedRelationships({});
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !event.defaultPrevented) {
        setExpandedRelationships({});
        document.querySelector<HTMLElement>(selector)?.focus();
      }
    };
    document.addEventListener('pointerdown', outside, true);
    document.addEventListener('keydown', escape);
    return () => { document.removeEventListener('pointerdown', outside, true); document.removeEventListener('keydown', escape); };
  }, [expandedRelationships]);

  const [editingCircle, setEditingCircle] = useState<{ id: number; name: string; description: string; postingPermission: CirclePostingPermission } | null>(null);
  const [expandedCircles,setExpandedCircles]=useState<Record<number,boolean>>({});
  const [expandedCircleMembers,setExpandedCircleMembers]=useState<Record<number,boolean>>({});
  const [addingCircleMembers,setAddingCircleMembers]=useState<Record<number,boolean>>({});
  const [circleMemberQueries,setCircleMemberQueries]=useState<Record<number,string>>({});
  const [circlePosts,setCirclePosts]=useState<Record<number,CirclePost[]>>({});
  const [circleDrafts,setCircleDrafts]=useState<Record<number,string>>({});
  const [circleFiles,setCircleFiles]=useState<Record<number,File|undefined>>({});
  const [circleUploadProgress,setCircleUploadProgress]=useState<Record<number,number|undefined>>({});
  const [circleComposerErrors,setCircleComposerErrors]=useState<Record<number,string>>({});
  const [replyingTo,setReplyingTo]=useState<Record<number,CirclePost|undefined>>({});
  const [directChatPerson,setDirectChatPerson]=useState<NetworkPerson|null>(null);
  const [directMessages,setDirectMessages]=useState<DirectMessage[]>([]);
  const [directDraft,setDirectDraft]=useState('');
  const [directPresence,setDirectPresence]=useState<PresenceStatus|null>(null);
  const [circleTyping,setCircleTypingState]=useState<Record<number,string>>({});
  const [directFile,setDirectFile]=useState<File|undefined>();
  const [directUploadProgress,setDirectUploadProgress]=useState<number|undefined>();
  const [directChatError,setDirectChatError]=useState('');
  const [directChatLoading,setDirectChatLoading]=useState(false);
  const [unreadNotifications,setUnreadNotifications]=useState(0);
  const [unreadMessages,setUnreadMessages]=useState(0);
  const [circleUnread,setCircleUnread]=useState<Record<number,number>>({});
  const [directReply,setDirectReply]=useState<DirectMessage|null>(null);
  const [directSearch,setDirectSearch]=useState('');
  const [directCall,setDirectCall]=useState<DirectCall|null>(null);
  const [directCallPerson,setDirectCallPerson]=useState<NetworkPerson|null>(null);
  const [directCallPhase,setDirectCallPhase]=useState<'idle'|'preparing'|'ringing'|'incoming'|'connected'>('idle');
  const [directCallError,setDirectCallError]=useState('');
  const [localCallStream,setLocalCallStream]=useState<MediaStream|null>(null);
  const [remoteCallStream,setRemoteCallStream]=useState<MediaStream|null>(null);
  const [callResources]=useState(()=>new CallResources());
  const activeCallRef=useRef<DirectCall|null>(null);
  useEffect(()=>{activeCallRef.current=directCall;},[directCall]);
  useEffect(()=>()=>{callResources.release();const call=activeCallRef.current;if(call&&(call.currentUserCaller||call.status==='ACCEPTED'))void endDirectCall(call.id).catch(()=>{});},[callResources]);
  const localVideoRef=useRef<HTMLVideoElement|null>(null);
  const remoteVideoRef=useRef<HTMLVideoElement|null>(null);
  const remoteAudioRef=useRef<HTMLAudioElement|null>(null);
  const [inviteMobile, setInviteMobile] = useState('');
  const [communication, setCommunication] = useState<{ name: string; mobile: string; email: string; relationship: string; ownerName: string; existing: boolean } | null>(null);
  const [addingRelativeTo, setAddingRelativeTo] = useState<NetworkPerson | null>(null);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [networkView, setNetworkView] = useState<'tree' | 'chain' | 'suggestions' | 'saved' | 'whatsapp' | 'shared'>('tree');
  useEffect(() => {
    if(selfUserId===undefined)return;
    const requested=new URLSearchParams(window.location.search).get('view');
    const saved=window.localStorage.getItem(`myaaptha-network-view:${selfUserId}`),value=requested||saved;
    if(value==='tree'||value==='chain'||treeOnly&&(value==='suggestions'||value==='saved'||value==='whatsapp'||value==='shared'))setNetworkView(value as 'tree'|'chain'|'suggestions'|'saved'|'whatsapp'|'shared');
    else setNetworkView('tree');
  }, [treeOnly,selfUserId]);
  const chooseNetworkView = (view: 'tree' | 'chain' | 'suggestions' | 'saved' | 'whatsapp' | 'shared') => { setNetworkView(view); if(selfUserId!==undefined)window.localStorage.setItem(`myaaptha-network-view:${selfUserId}`, view); };
  const [treeView, setTreeView] = useState<'modern' | 'heritage' | 'compact'>('modern');
  const [directView,setDirectView]=useState<'all'|'starred'|'pinned'>('all');

  const [broadcastOpen,setBroadcastOpen]=useState(false);
  const [broadcastType,setBroadcastType]=useState<BroadcastAudienceType>('HORIZONTAL');
  const [broadcastAnchor,setBroadcastAnchor]=useState('');
  const [broadcastLevels,setBroadcastLevels]=useState('1');
  const [broadcastLocation,setBroadcastLocation]=useState('');
  const [broadcastAudience,setBroadcastAudience]=useState<BroadcastAudience|null>(null);
  const [broadcastDraft,setBroadcastDraft]=useState('');
  const [broadcastFile,setBroadcastFile]=useState<File|undefined>();
  const [broadcastProgress,setBroadcastProgress]=useState<number|undefined>();
  const [broadcastError,setBroadcastError]=useState('');
  const [broadcastNodeNotices,setBroadcastNodeNotices]=useState<Record<number,string>>({});
  const [bulkImportFile,setBulkImportFile]=useState<File|null>(null);
  const [bulkImportBusy,setBulkImportBusy]=useState(false);
  const [bulkImportResult,setBulkImportResult]=useState<RelationshipImportResult|null>(null);
  const [bulkImportError,setBulkImportError]=useState('');

  const refresh = useCallback(async () => {
    const [relationshipData, circleData, typeData, profileData,session] = await Promise.all([fetchMyRelationships(), fetchMyCircles(), fetchRelationshipTypes(), fetchUserProfile(),fetchSessionProfile()]);
    setSelfUserId(session.id);
    setRelationships(relationshipData);
    setCircles(circleData);
    setRelationshipTypes(defaultRelationshipTypes.filter(type => !typeData.length || typeData.includes(type)));
    setSelfPhoto(profileData.profilePhoto as string | null);
    setSelfGender(String(profileData.gender || ''));
    const companies = String(profileData.employer || '').split(/[,;|\n]/).map(item => item.trim()).filter(Boolean);
    setEmploymentCompanies(Array.from(new Set(companies)));
  }, []);

  const submitBulkImport = async (event: FormEvent) => {
    event.preventDefault();
    if (!bulkImportFile) return;
    setBulkImportBusy(true); setBulkImportError(''); setBulkImportResult(null);
    try {
      const result = await bulkImportRelationships(bulkImportFile);
      setBulkImportResult(result);
      await refresh();
    } catch (error) {
      setBulkImportError(errorMessage(error));
    } finally {
      setBulkImportBusy(false);
    }
  };

  useEffect(() => { refresh().catch(() => setMessage('Could not load your network.')); }, [refresh]);
  useEffect(()=>{let active=true;const check=async()=>{try{const [notifications,conversations,circleCounts]=await Promise.all([fetchUnreadNotificationCount(),fetchDirectConversations(),fetchCircleUnreadCounts()]);if(active){setUnreadNotifications(notifications.count);setUnreadMessages(conversations.reduce((sum,item)=>sum+item.unreadCount,0));setCircleUnread(Object.fromEntries(Object.entries(circleCounts).map(([id,count])=>[Number(id),count])));}}catch(error){throw error;}};const timer=startPolling(check,15000);return()=>{active=false;timer();};},[]);
  useEffect(() => {
    const sync = () => { if (document.visibilityState === 'visible') void refresh(); };
    window.addEventListener('focus',sync);
    document.addEventListener('visibilitychange',sync);
    return () => { window.removeEventListener('focus',sync); document.removeEventListener('visibilitychange',sync); };
  }, [refresh]);
  useEffect(() => { const saved = window.localStorage.getItem('myaaptha-family-view'); if (saved === 'modern' || saved === 'heritage' || saved === 'compact') setTreeView(saved); }, []);
  useEffect(()=>{if(directCall)return;let active=true;const check=async()=>{try{const incoming=await fetchIncomingCalls();if(active&&incoming.length){const call=incoming[0];setDirectCall(call);setDirectCallPerson({id:call.callerId,displayName:call.callerName,accountStatus:'ACTIVE',profilePhoto:call.callerPhoto,identityType:'ACCOUNT'});setDirectCallPhase('incoming');}}catch(error){throw error;}};const timer=startPolling(check,5000);return()=>{active=false;timer();};},[directCall]);
  useEffect(()=>startPolling(async()=>{await heartbeatPresence();},15000),[]);
  useEffect(()=>{if(!directChatPerson||directSearch.trim()||directView!=='all')return;let active=true;const sync=async()=>{if(document.visibilityState!=='visible')return;try{const loaded=await fetchDirectMessages(directChatPerson.id);if(active)setDirectMessages(current=>mergeMessagePage(current,loaded));}catch(error){throw error;}};const timer=startPolling(sync,3000);return()=>{active=false;timer();};},[directChatPerson,directSearch,directView]);
  useEffect(()=>{if(!directChatPerson&&!Object.values(expandedCircles).some(Boolean))return;let active=true;const sync=async()=>{try{if(directChatPerson){const value=await fetchDirectPresence(directChatPerson.id);if(active)setDirectPresence(value);}const ids=Object.keys(expandedCircles).filter(id=>expandedCircles[Number(id)]).map(Number);await Promise.all(ids.map(async id=>{const value=await fetchCirclePresence(id);if(active)setCircleTypingState(current=>({...current,[id]:value.typingUsers.map(user=>user.displayName).join(', ')}));}));}catch(error){throw error;}};const timer=startPolling(sync,4000);return()=>{active=false;timer();};},[directChatPerson,expandedCircles]);
  useEffect(()=>{const ids=Object.keys(expandedCircles).filter(id=>expandedCircles[Number(id)]).map(Number);if(!ids.length)return;let active=true;const sync=async()=>{if(document.visibilityState!=='visible')return;await Promise.all(ids.map(async id=>{try{const loaded=await fetchCirclePosts(id);if(active)setCirclePosts(current=>({...current,[id]:mergeMessagePage(current[id]||[],loaded)}));}catch{}}));};const timer=startPolling(sync,5000);return()=>{active=false;timer();};},[expandedCircles]);
  useEffect(()=>{const hidden=(event:Event)=>{const {circleId,postId}=(event as CustomEvent<{circleId:number;postId:number}>).detail;setCirclePosts(current=>({...current,[circleId]:(current[circleId]||[]).map(post=>post.id===postId?{...post,hiddenForMe:true}:post)}));};window.addEventListener('myaaptha:circle-post-hidden',hidden);return()=>window.removeEventListener('myaaptha:circle-post-hidden',hidden);},[]);
  useEffect(()=>{const changed=(event:Event)=>{const circleId=(event as CustomEvent<{circleId:number}>).detail?.circleId;if(circleId)void fetchCirclePosts(circleId).then(loaded=>setCirclePosts(current=>({...current,[circleId]:mergeMessagePage(current[circleId]||[],loaded)}))).catch(error=>setMessage(errorMessage(error)));};window.addEventListener('myaaptha:circle-post-changed',changed);return()=>window.removeEventListener('myaaptha:circle-post-changed',changed);},[]);
  useEffect(()=>{if(localVideoRef.current)localVideoRef.current.srcObject=localCallStream;},[localCallStream,directCallPhase]);
  useEffect(()=>{if(remoteVideoRef.current)remoteVideoRef.current.srcObject=remoteCallStream;if(remoteAudioRef.current)remoteAudioRef.current.srcObject=remoteCallStream;},[remoteCallStream,directCallPhase]);
  const selectTreeView = (view: 'modern' | 'heritage' | 'compact') => { setTreeView(view); window.localStorage.setItem('myaaptha-family-view',view); };

  const errorMessage = (error: unknown) => error instanceof ApiError ? error.message : 'Something went wrong. Please try again.';

  const search = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    try {
      const data = await rankNetworkPeople(query,await searchNetworkPeople(query));
      setResults(data);
      setMessage(data.length ? `${data.length} people found.` : 'No existing user found. Ask them to create an account with their unique mobile number.');
    } catch (error) { setMessage(errorMessage(error)); }
    finally { setBusy(false); }
  };

  const connect = async (person: NetworkPerson) => {
    const selectedRelation = relationshipType[person.id];
    const scope = visibilityChoice[person.id];
    if (!selectedRelation || !scope) { setMessage('Relation and View are mandatory. Please select both.'); return; }
    setBusy(true);
    try {
      await addMyRelationship(person.id, selectedRelation, scope,
        scope === 'COLLEAGUES' ? companyChoice[person.id] : undefined,
        {milestoneDate:relationshipMilestoneDates[person.id]||undefined,dateOfBirth:relationshipBirthDates[person.id]||undefined,dateOfDeath:relationshipDeathDates[person.id]||undefined});
      await refresh();
      setMessage(`${person.displayName} already exists, so only the relationship was added.`);
    } catch (error) { setMessage(errorMessage(error)); }
    finally { setBusy(false); }
  };

  const addToCircle = async (person: NetworkPerson, selectedCircleId?: number) => {
    const circleId = selectedCircleId || Number(circleChoice[person.id]);
    if (!circleId) { setMessage('Choose a circle first.'); return; }
    setBusy(true);
    try {
      await addMemberToMyCircle(circleId, person.id);
      await refresh();
      setMessage(`${person.displayName} was added to the circle.`);
    } catch (error) { setMessage(errorMessage(error)); }
    finally { setBusy(false); }
  };

  const createCircle = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    try {
      await createMyCircle(circleName, circleDescription);
      setCircleName(''); setCircleDescription('');
      await refresh();
      setMessage('Circle created. You can now add your relationships to it.');
    } catch (error) { setMessage(errorMessage(error)); }
    finally { setBusy(false); }
  };

  const parentChoice=useParentChoice(isChild(directRelationshipType),addingRelativeTo?.id,'',relationships);

  const addByMobile = async (event: FormEvent) => {
    event.preventDefault();
    if(!parentChoice.ready){setMessage('Choose the other parent before adding this child.');return;}
    if (!directRelationshipType || !directVisibility) { setMessage('Relation and View are mandatory. Please select both.'); return; }
    setBusy(true);
    setInviteMobile('');
    setCommunication(null);
    const relationshipOwnerName = addingRelativeTo?.displayName || username;
    try {
      const relationship = await addPersonToMyNetwork({ invitationOnly:contactPrivacy==='invite', fullName: fullNameToAdd, phoneNumber: mobileToAdd || undefined, email: emailToAdd || undefined,
        type: directRelationshipType, visibilityScope: directVisibility,
        visibilityCompany: directVisibility === 'COLLEAGUES' ? directCompany : undefined, identityType,
        managedCategory: identityType === 'MANAGED' ? managedCategory : undefined,
        milestoneDate: relationshipMilestoneDate || undefined,
        dateOfBirth: managedDateOfBirth || undefined,
        gender: personGender || undefined,
        dateOfDeath: isDeceased || managedCategory === 'MEMORIAL' ? managedDateOfDeath || undefined : undefined,
        notes: identityType === 'MANAGED' ? managedNotes || undefined : undefined,
        relativeToUserId: addingRelativeTo?.id,...parentChoice.payload });
      const existing = relationship.person.accountStatus === 'ACTIVE';
      await refresh();
      setFamilyRevealRequest({personId:relationship.person.id,token:Date.now()});
      setInviteMobile(identityType === 'ACCOUNT' && !existing ? mobileToAdd.trim() : '');
      setCommunication(identityType === 'ACCOUNT' ? { name: fullNameToAdd.trim() || relationship.person.displayName, mobile: mobileToAdd.trim(), email: emailToAdd.trim(), relationship: directRelationshipType, ownerName: relationshipOwnerName, existing } : null);
      setContactPrivacy('private');
      setMobileToAdd('');
      setFullNameToAdd('');
      setEmailToAdd('');
      setDirectRelationshipType('');
      setDirectVisibility('');
      setDirectCompany('');
      setManagedDateOfBirth(''); setPersonGender(''); setManagedDateOfDeath(''); setRelationshipMilestoneDate(''); setIsDeceased(false); setManagedCategory('CHILD'); setManagedNotes('');
      setAddingRelativeTo(null);
      setMessage(identityType === 'MANAGED'
        ? `${relationship.person.displayName} was added as ${relationshipOwnerName}'s ${directRelationshipType.toLowerCase()}. It can be used in relationships and circles but cannot sign in.`
        : existing
        ? `${relationship.person.displayName} already exists. Only the ${directRelationshipType.toLowerCase()} relationship to ${relationshipOwnerName} was added—no duplicate user was created.`
        : `${relationship.person.displayName} was added as ${relationshipOwnerName}'s ${directRelationshipType.toLowerCase()}. Send the registration invitation so they can claim the account.`);
    } catch (error) { setMessage(errorMessage(error)); }
    finally { setBusy(false); }
  };

  const copyInvitation = async () => {
    const invitation = communicationMessage(communication);
    await navigator.clipboard.writeText(invitation);
    setMessage('Invitation copied. Send it to your contact so they can create their account.');
  };

  const communicationMessage = (target: typeof communication) => {
    if (!target) return '';
    const action = target.existing ? `added you as their ${target.relationship}` : `invited you as their ${target.relationship}`;
    return `Hello ${target.name}, ${target.ownerName} ${action} on MyAaptha. Please log in to the application and create your own circles: ${window.location.origin}/auth`;
  };

  const saveCircleEdit = async () => {
    if (!editingCircle) return;
    setBusy(true);
    try {
      await updateMyCircle(editingCircle.id, editingCircle.name, editingCircle.description,editingCircle.postingPermission);
      setEditingCircle(null);
      await refresh();
      setMessage('Circle information updated successfully.');
    } catch (error) { setMessage(errorMessage(error)); }
    finally { setBusy(false); }
  };

  const toggleCircle=async(circleId:number)=>{const opening=!expandedCircles[circleId];setExpandedCircles(current=>({...current,[circleId]:opening}));if(opening){try{const loaded=await fetchCirclePosts(circleId);setCirclePosts(current=>({...current,[circleId]:mergeMessagePage(current[circleId]||[],loaded)}));setCircleUnread(current=>({...current,[circleId]:0}));}catch(error){setMessage(errorMessage(error));}}};
  const selectCircleFile=(circleId:number,file?:File)=>{setCircleComposerErrors(current=>({...current,[circleId]:''}));if(!file){setCircleFiles(current=>({...current,[circleId]:undefined}));return;}if(file.size>circleAttachmentLimit){setCircleFiles(current=>({...current,[circleId]:undefined}));setCircleComposerErrors(current=>({...current,[circleId]:`${file.name} is ${formatFileSize(file.size)}. Maximum attachment size is 25 MB.`}));return;}if(!isSupportedAttachment(file)){setCircleFiles(current=>({...current,[circleId]:undefined}));setCircleComposerErrors(current=>({...current,[circleId]:`“${file.name}” is not a supported file type. Choose an image, 3D model, video, audio, PDF, Office document, or text file.`}));return;}setCircleFiles(current=>({...current,[circleId]:file}));};
  const sendCirclePost=async(circleId:number)=>{const draft=circleDrafts[circleId]||'';const file=circleFiles[circleId];setCircleComposerErrors(current=>({...current,[circleId]:''}));if(!draft.trim()&&!file){setCircleComposerErrors(current=>({...current,[circleId]:'Write a message or choose a file before posting.'}));return;}setBusy(true);if(file)setCircleUploadProgress(current=>({...current,[circleId]:0}));try{await createCirclePost(circleId,draft,file,replyingTo[circleId]?.id,file?percentage=>setCircleUploadProgress(current=>({...current,[circleId]:percentage})):undefined);setCircleDrafts(current=>({...current,[circleId]:''}));setCircleFiles(current=>({...current,[circleId]:undefined}));setReplyingTo(current=>({...current,[circleId]:undefined}));const loaded=await fetchCirclePosts(circleId);setCirclePosts(current=>({...current,[circleId]:mergeMessagePage(current[circleId]||[],loaded)}));}catch(error){setCircleComposerErrors(current=>({...current,[circleId]:errorMessage(error)}));}finally{setBusy(false);setCircleUploadProgress(current=>({...current,[circleId]:undefined}));}};
  const refreshCirclePosts=async(circleId:number)=>{try{const loaded=await fetchCirclePosts(circleId);setCirclePosts(current=>({...current,[circleId]:mergeMessagePage(current[circleId]||[],loaded)}));}catch(error){setMessage(errorMessage(error));}};
  useEffect(()=>{
    if(!directChatPerson)return;
    const root=document.querySelector('.direct-chat-messages');if(!root)return;
    let active=true;const pending=new Set<number>();
    const mark=()=>{
      if(!active||document.visibilityState!=='visible'||!document.hasFocus())return;
      const bounds=root.getBoundingClientRect();
      const ids=Array.from(root.querySelectorAll<HTMLElement>('[data-needs-read="yes"]')).filter(el=>{const r=el.getBoundingClientRect();return r.bottom>bounds.top&&r.top<bounds.bottom;}).map(el=>Number(el.dataset.messageId)).filter(id=>!pending.has(id)).slice(0,100);
      if(!ids.length)return;ids.forEach(id=>pending.add(id));
      void acknowledgeMessages(directChatPerson.id,ids).catch(()=>ids.forEach(id=>pending.delete(id)));
    };
    const observer=new IntersectionObserver(mark,{root});root.querySelectorAll('[data-needs-read="yes"]').forEach(el=>observer.observe(el));
    root.addEventListener('scroll',mark);window.addEventListener('focus',mark);document.addEventListener('visibilitychange',mark);mark();
    return()=>{active=false;observer.disconnect();root.removeEventListener('scroll',mark);window.removeEventListener('focus',mark);document.removeEventListener('visibilitychange',mark);};
  },[directChatPerson,directMessages]);
  const openDirectChat=useCallback(async(person:NetworkPerson)=>{setDirectChatPerson(person);setDirectView('all');setDirectMessages([]);setDirectDraft('');setDirectReply(null);setDirectSearch('');setDirectFile(undefined);setDirectUploadProgress(undefined);setDirectChatError('');setDirectChatLoading(true);try{setDirectMessages(await fetchDirectMessages(person.id));}catch(error){setDirectChatError(errorMessage(error));}finally{setDirectChatLoading(false);}},[]);
  useEffect(()=>{if(deepLinkHandled.current)return;const messageUserId=Number(searchParams.get('messageUserId'));const callId=Number(searchParams.get('callId'));const circleId=Number(searchParams.get('circleId'));if(messageUserId){const sharedOwner=Number(searchParams.get('sharedTreeOwnerId'));if(sharedOwner){deepLinkHandled.current=true;void authenticatedRequest<{id:number;displayName:string;gender:string;accountStatus:'ACTIVE';identityType:'ACCOUNT'}>(`/api/network/shared-trees/${sharedOwner}/message-target/${messageUserId}`).then(person=>openDirectChat(person)).catch(error=>setMessage(errorMessage(error)));return;}const person=relationships.find(item=>item.person.id===messageUserId)?.person;if(person){deepLinkHandled.current=true;void openDirectChat(person);}else{void fetchDirectConversations().then(items=>{const item=items.find(candidate=>candidate.userId===messageUserId);if(!item||deepLinkHandled.current)return;deepLinkHandled.current=true;void openDirectChat({id:item.userId,displayName:item.displayName,profilePhoto:item.profilePhoto,accountStatus:'ACTIVE',identityType:'ACCOUNT'});}).catch(error=>setMessage(errorMessage(error)));}}else if(callId){deepLinkHandled.current=true;void fetchDirectCall(callId).then(call=>{const otherId=call.currentUserCaller?call.recipientId:call.callerId;const person=relationships.find(item=>item.person.id===otherId)?.person||{id:otherId,displayName:call.currentUserCaller?call.recipientName:call.callerName,profilePhoto:call.currentUserCaller?call.recipientPhoto:call.callerPhoto,accountStatus:'ACTIVE' as const,identityType:'ACCOUNT' as const};setDirectCall(call);setDirectCallPerson(person);setDirectCallPhase(call.currentUserCaller?'ringing':'incoming');}).catch(error=>setMessage(errorMessage(error)));}else if(circleId){const index=circles.findIndex(circle=>circle.id===circleId);if(index<0)return;deepLinkHandled.current=true;setExpandedCircles(current=>({...current,[circleId]:true}));void fetchCirclePosts(circleId).then(loaded=>{setCirclePosts(current=>({...current,[circleId]:mergeMessagePage(current[circleId]||[],loaded)}));window.setTimeout(()=>document.querySelectorAll<HTMLElement>('.circle-tree')[index]?.scrollIntoView({behavior:'smooth',block:'start'}),0);}).catch(error=>setMessage(errorMessage(error)));}},[circles,openDirectChat,relationships,searchParams]);
  const chooseDirectFile=(file?:File)=>{setDirectChatError('');if(!file){setDirectFile(undefined);return;}if(file.size>circleAttachmentLimit){setDirectFile(undefined);setDirectChatError(`${file.name} is ${formatFileSize(file.size)}. Maximum attachment size is 25 MB.`);return;}if(!isSupportedAttachment(file)){setDirectFile(undefined);setDirectChatError(`“${file.name}” is not a supported file type. Choose an image, 3D model, video, audio, PDF, Office document, or text file.`);return;}setDirectFile(file);};
  const submitDirectMessage=async()=>{if(!directChatPerson)return;setDirectChatError('');if(!directDraft.trim()&&!directFile){setDirectChatError('Write a message or choose a file before sending.');return;}setBusy(true);if(directFile)setDirectUploadProgress(0);try{await sendDirectMessage(directChatPerson.id,directDraft,directFile,directFile?setDirectUploadProgress:undefined,directReply?.id,undefined,Number(searchParams.get('messageUserId'))===directChatPerson.id?Number(searchParams.get('sharedTreeOwnerId'))||undefined:undefined);setDirectDraft('');setDirectReply(null);setDirectFile(undefined);setDirectView('all');setDirectSearch('');{const loaded=await fetchDirectMessages(directChatPerson.id);setDirectMessages(current=>mergeMessagePage(current,loaded));}}catch(error){setDirectChatError(errorMessage(error));}finally{setBusy(false);setDirectUploadProgress(undefined);}};
  const clearCallMedia=()=>{callResources.release();setLocalCallStream(null);setRemoteCallStream(null);};
  const createCallConnection=async(stream:MediaStream,token:number)=>{
    const configuration=await fetchCallIceConfiguration();
    if(!callResources.isCurrent(token))return null;
    const connection=new RTCPeerConnection({iceServers:configuration.iceServers});
    if(!callResources.attachConnection(token,connection))return null;
    stream.getTracks().forEach(track=>connection.addTrack(track,stream));
    connection.ontrack=event=>{const remote=event.streams[0]||new MediaStream([event.track]);if(callResources.attachRemote(token,remote))setRemoteCallStream(remote);};
    connection.onconnectionstatechange=()=>{if(!callResources.isCurrent(token))return;if(connection.connectionState==='failed'){clearCallMedia();setDirectCallPhase('idle');setDirectCallError('Call connection failed. End this call and try again.');}else if(connection.connectionState==='disconnected')setDirectCallError('Call connection was interrupted.');};
    return connection;
  };
  const beginDirectCall=async(person:NetworkPerson,type:'AUDIO'|'VIDEO')=>{messagingCalls.begin('DIRECT',person.id,type);};
  const answerIncomingCall=async()=>{
    if(!directCall)return;const token=callResources.begin();setLocalCallStream(null);setRemoteCallStream(null);setDirectCallError('');setDirectCallPhase('preparing');
    try{
      const stream=await navigator.mediaDevices.getUserMedia({audio:true,video:directCall.callType==='VIDEO'});
      if(!callResources.attachLocal(token,stream))return;setLocalCallStream(stream);
      const connection=await createCallConnection(stream,token);if(!connection)return;
      await connection.setRemoteDescription(JSON.parse(directCall.offerSdp));if(!callResources.isCurrent(token))return;
      await connection.setLocalDescription(await connection.createAnswer());if(!callResources.isCurrent(token))return;
      await waitForIceGathering(connection);if(!callResources.isCurrent(token))return;
      const accepted=await acceptDirectCall(directCall.id,JSON.stringify(connection.localDescription));
      if(!callResources.isCurrent(token)){void endDirectCall(accepted.id).catch(()=>{});return;}
      activeCallRef.current=accepted;setDirectCall(accepted);setDirectCallPhase('connected');
    }catch(error){if(!callResources.isCurrent(token))return;clearCallMedia();setDirectCallError(error instanceof DOMException&&error.name==='NotAllowedError'?'Microphone or camera permission was denied. Allow access in your browser and try again.':errorMessage(error));setDirectCallPhase('incoming');}
  };
  const closeDirectCall=useCallback(async(notify=true)=>{
    const call=directCall;activeCallRef.current=null;callResources.release();setLocalCallStream(null);setRemoteCallStream(null);setDirectCall(null);setDirectCallPerson(null);setDirectCallPhase('idle');
    if(notify&&call)try{await endDirectCall(call.id);}catch{}
  },[directCall,callResources]);
  useEffect(()=>{if(!directCall||!directCall.currentUserCaller||directCall.status!=='RINGING')return;let active=true;const token=callResources.token;const check=async()=>{try{const current=await fetchDirectCall(directCall.id);if(!active||!callResources.isCurrent(token))return;setDirectCall(current);if(current.status==='ACCEPTED'&&current.answerSdp){await callResources.connection?.setRemoteDescription(JSON.parse(current.answerSdp));setDirectCallPhase('connected');}else if(current.status==='REJECTED'||current.status==='ENDED'){setDirectCallError(current.status==='REJECTED'?'Call declined.':'Call ended.');void closeDirectCall(false);}}catch(error){if(active)setDirectCallError(error instanceof ApiError?error.message:'Unable to check call status.');}};const timer=startPolling(check,2000);return()=>{active=false;timer();};},[directCall,closeDirectCall,callResources]);
  const declineIncomingCall=async()=>{if(directCall)try{await rejectDirectCall(directCall.id);}finally{await closeDirectCall(false);}};
  const addRelationshipToCircle=async(circleId:number,person:NetworkPerson)=>{setBusy(true);try{await addMemberToMyCircle(circleId,person.id);await refresh();setMessage(`${person.displayName} was added to the circle.`);}catch(error){setMessage(errorMessage(error));}finally{setBusy(false);}};
  const previewBroadcast=async()=>{setBroadcastError('');setBroadcastAudience(null);if(broadcastType!=='LOCATION'&&!broadcastAnchor){setBroadcastError('Choose the family member whose level or branch you want to message.');return;}if(broadcastType==='LOCATION'&&!broadcastLocation.trim()){setBroadcastError('Enter a city, town, or area to find matching relationships.');return;}setBusy(true);try{setBroadcastAudience(await previewRelationshipBroadcast(broadcastType,broadcastAnchor?Number(broadcastAnchor):undefined,broadcastLocation,broadcastType==='LOCATION'||!broadcastLevels?undefined:Number(broadcastLevels)));}catch(error){setBroadcastError(errorMessage(error));}finally{setBusy(false);}};
  const chooseBroadcastFile=(file?:File)=>{setBroadcastError('');if(!file){setBroadcastFile(undefined);return;}if(file.size>circleAttachmentLimit){setBroadcastError(`${file.name} is ${formatFileSize(file.size)}. Maximum attachment size is 25 MB.`);return;}if(!isSupportedAttachment(file)){setBroadcastError(`${file.name} is not a supported image, 3D model, media, or document type.`);return;}setBroadcastFile(file);};
  const submitBroadcast=async()=>{setBroadcastError('');if(!broadcastDraft.trim()&&!broadcastFile){setBroadcastError('Write a message or choose an attachment before sending.');return;}if(broadcastType!=='LOCATION'&&!broadcastAnchor){setBroadcastError('Choose the family member whose level or branch you want to message.');return;}if(broadcastType==='LOCATION'&&!broadcastLocation.trim()){setBroadcastError('Enter a city, town, or area to find matching relationships.');return;}setBusy(true);if(broadcastFile)setBroadcastProgress(0);try{const audience=broadcastAudience?.recipients.length?broadcastAudience:await previewRelationshipBroadcast(broadcastType,broadcastAnchor?Number(broadcastAnchor):undefined,broadcastLocation,broadcastType==='LOCATION'||!broadcastLevels?undefined:Number(broadcastLevels));setBroadcastAudience(audience);if(!audience.recipients.length){setBroadcastError('No active MyAaptha accounts match this audience.');return;}const notice=broadcastDraft.trim()||`Attachment: ${broadcastFile?.name||'file'}`;const result=await sendRelationshipBroadcast(broadcastType,broadcastDraft,broadcastAnchor?Number(broadcastAnchor):undefined,broadcastLocation,broadcastFile,broadcastFile?setBroadcastProgress:undefined,broadcastType==='LOCATION'||!broadcastLevels?undefined:Number(broadcastLevels));setBroadcastNodeNotices(current=>({...current,...Object.fromEntries(audience.recipients.map(recipient=>[recipient.userId,notice]))}));setBroadcastDraft('');setBroadcastFile(undefined);setBroadcastAudience(null);setMessage(`Broadcast delivered privately to ${result.deliveredCount} ${result.deliveredCount===1?'person':'people'}${result.failedCount?`; ${result.failedCount} failed`:'.'}`);}catch(error){setBroadcastError(errorMessage(error));}finally{setBusy(false);setBroadcastProgress(undefined);}};

  const openBroadcast=(type:'FAMILY'|'AREA')=>{setBroadcastType(type==='AREA'?'LOCATION':'HORIZONTAL');setBroadcastLevels('1');setBroadcastAudience(null);setBroadcastError('');setBroadcastOpen(true);window.setTimeout(()=>document.getElementById('relationship-broadcast')?.scrollIntoView({behavior:'smooth',block:'start'}),0);};
  const openNodeBroadcast=(person:NetworkPerson,type:'HORIZONTAL'|'VERTICAL')=>{setBroadcastType(type);setBroadcastLevels('1');setBroadcastAnchor(String(person.id));setBroadcastAudience(null);setBroadcastError('');setBroadcastOpen(true);window.setTimeout(()=>document.getElementById('relationship-broadcast')?.scrollIntoView({behavior:'smooth',block:'start'}),0);};

  const loadEarlierDirect=async()=>{if(!directChatPerson||!directMessages.length)return;setDirectChatLoading(true);try{const older=directView==='all'?await fetchDirectMessages(directChatPerson.id,directMessages[0].id):await fetchSavedMessages(directChatPerson.id,directView,directMessages[0].id);setDirectMessages(current=>mergeMessagePage(current,older));if(!older.length)setDirectChatError('You have reached the beginning of this conversation.');}catch(error){setDirectChatError(errorMessage(error));}finally{setDirectChatLoading(false);}};
  const loadEarlierCircle=async(circleId:number)=>{const existing=circlePosts[circleId]||[];if(!existing.length)return;try{const older=await fetchCirclePosts(circleId,existing[0].id);setCirclePosts(current=>({...current,[circleId]:mergeMessagePage(current[circleId]||[],older)}));if(!older.length)setMessage('You have reached the beginning of this conversation.');}catch(error){setMessage(errorMessage(error));}};
  const renderCircle=(circle:NetworkCircle)=>{const visibleMembers=circle.members.filter(member=>!member.creator);const expanded=Boolean(expandedCircles[circle.id]);const membersExpanded=Boolean(expandedCircleMembers[circle.id]);const uploadProgress=circleUploadProgress[circle.id];const posts=(circlePosts[circle.id]||[]).filter(post=>!post.hiddenForMe);const rootPosts=posts.filter(post=>!post.parentPostId||!posts.some(parent=>parent.id===post.parentPostId));const memberIds=new Set(circle.members.map(member=>member.person.id));const memberQuery=(circleMemberQueries[circle.id]||'').trim().toLowerCase();const availablePeople=relationships.map(relationship=>relationship.person).filter((person,index,all)=>!memberIds.has(person.id)&&all.findIndex(candidate=>candidate.id===person.id)===index&&(!memberQuery||person.displayName.toLowerCase().includes(memberQuery)));return <article className={`circle-tree circle-card-compact ${expanded?'is-expanded':''}`} key={circle.id}>
    <div className="circle-root" role="button" tabIndex={0} onClick={event=>{if(!(event.target as HTMLElement).closest('button,input,textarea,label'))void toggleCircle(circle.id);}} onKeyDown={event=>{if(event.key==='Enter')void toggleCircle(circle.id);}}><PersonAvatar name={circle.ownerName} photo={circle.ownerPhoto}/><div className="circle-root-copy"><h3>{circle.name}</h3><p>{circle.description||'Private circle'}</p><small>{circle.ownedByCurrentUser?'Created by you':`Created by ${circle.ownerName}`} · {circle.members.length} {circle.members.length===1?'member':'members'} · {circle.postingPermission==='ADMINS_ONLY'?'Admins post':'All members post'}</small></div><div className="circle-root-actions">{(circleUnread[circle.id]||0)>0&&<span className="circle-unread-badge">{circleUnread[circle.id]>99?"99+":circleUnread[circle.id]} new</span>}{circle.currentUserAdmin&&<button className="action-tag circle-edit-trigger" onClick={()=>setEditingCircle(current=>current?.id===circle.id?null:{id:circle.id,name:circle.name,description:circle.description||'',postingPermission:circle.postingPermission||'ALL_MEMBERS'})}>{editingCircle?.id===circle.id?'Close settings':'Circle settings'}</button>}<button className="action-tag action-tag-admin" onClick={()=>setExpandedCircleMembers(current=>({...current,[circle.id]:!current[circle.id]}))}>{membersExpanded?`Close members`:`Members (${circle.members.length})`}</button><button className="action-tag action-tag-admin" onClick={()=>void toggleCircle(circle.id)}>{expanded?'Close':'Open circle'}</button></div></div>
    {editingCircle?.id===circle.id&&<div className="circle-edit-panel"><label><span>Circle name</span><input required value={editingCircle.name} onChange={event=>setEditingCircle({...editingCircle,name:event.target.value})}/></label><label><span>Description</span><textarea value={editingCircle.description} onChange={event=>setEditingCircle({...editingCircle,description:event.target.value})}/></label><fieldset className="circle-posting-setting"><legend>Who can post messages?</legend><label><input type="radio" name={`posting-${circle.id}`} checked={editingCircle.postingPermission==='ALL_MEMBERS'} onChange={()=>setEditingCircle({...editingCircle,postingPermission:'ALL_MEMBERS'})}/><span>All members</span></label><label><input type="radio" name={`posting-${circle.id}`} checked={editingCircle.postingPermission==='ADMINS_ONLY'} onChange={()=>setEditingCircle({...editingCircle,postingPermission:'ADMINS_ONLY'})}/><span>Only admins</span></label></fieldset><div><button className="action-tag action-tag-admin" disabled={busy||!editingCircle.name.trim()} onClick={saveCircleEdit}>Save</button><button className="action-tag action-tag-danger" disabled={busy} onClick={()=>setEditingCircle(null)}>Cancel</button></div></div>}
    {expanded&&<div className="circle-expanded-content"><section className="circle-conversation"><div className="circle-conversation-heading"><div><h4>Circle conversation</h4><span>{circleTyping[circle.id]?`${circleTyping[circle.id]} typing…`:`${posts.length} ${posts.length===1?'message':'messages'}`}</span></div><button className="action-tag action-tag-admin" onClick={()=>void refreshCirclePosts(circle.id)}>Refresh</button></div>{circle.currentUserCanPost?<div className="circle-composer">{replyingTo[circle.id]&&<div className="circle-replying">Replying to <strong>{replyingTo[circle.id]!.authorName}</strong><button onClick={()=>setReplyingTo(current=>({...current,[circle.id]:undefined}))}>×</button></div>}<textarea rows={1} value={circleDrafts[circle.id]||''} onChange={event=>{setCircleDrafts(current=>({...current,[circle.id]:event.target.value}));void setCircleTyping(circle.id,Boolean(event.target.value.trim())).catch(()=>{});}} placeholder="Write a message to everyone in this circle…" maxLength={4000}/><div><label className="action-tag action-tag-admin circle-file-button"><input type="file" accept={attachmentAccept} onChange={event=>{selectCircleFile(circle.id,event.target.files?.[0]);event.currentTarget.value='';}}/>Attach file</label>{circleFiles[circle.id]&&<span className="circle-selected-file">{circleFiles[circle.id]!.name} · {formatFileSize(circleFiles[circle.id]!.size)}</span>}<span className="circle-file-limit">Maximum 25 MB</span>{uploadProgress!==undefined&&<span className="circle-upload-progress" style={{background:`conic-gradient(#705bd1 ${uploadProgress*3.6}deg,#e8e2f4 0deg)`}}><strong>{uploadProgress}%</strong></span>}<button className="btn btn-primary" disabled={busy} onClick={()=>void sendCirclePost(circle.id)}>Post</button>{circleComposerErrors[circle.id]&&<p className="circle-composer-error" role="alert">{circleComposerErrors[circle.id]}</p>}</div></div>:<p className="circle-post-restricted">Only circle admins can post. You can still read messages in this circle.</p>}<div className="circle-post-list">{(circlePosts[circle.id]?.length||0)>=50&&<button onClick={()=>void loadEarlierCircle(circle.id)}>Load earlier messages</button>}{rootPosts.map(post=><article className={`circle-post ${post.currentUserAuthor?'mine':''}`} key={post.id}><header><PersonAvatar name={post.authorName} photo={post.authorPhoto}/><div><strong>{post.authorName}</strong></div></header>{post.message&&<p>{post.message}</p>}<CircleAttachment post={post} onReply={circle.currentUserCanPost?()=>setReplyingTo(current=>({...current,[circle.id]:post})):undefined}/><div className="circle-replies">{posts.filter(reply=>reply.parentPostId===post.id).map(reply=><article className="circle-post-reply" key={reply.id}><header><PersonAvatar name={reply.authorName} photo={reply.authorPhoto}/><div><strong>{reply.authorName}</strong></div></header>{reply.message&&<p>{reply.message}</p>}<CircleAttachment post={reply} onReply={circle.currentUserCanPost?()=>setReplyingTo(current=>({...current,[circle.id]:post})):undefined}/></article>)}</div></article>)}{!posts.length&&<p className="circle-no-posts">No messages yet. Start the conversation.</p>}</div></section>{membersExpanded&&<section className="circle-members-compact is-open"><div className="circle-members-heading"><button type="button" onClick={()=>setExpandedCircleMembers(current=>({...current,[circle.id]:!membersExpanded}))}><span>Members <strong>{circle.members.length}</strong></span><i>{membersExpanded?'▴':'▾'}</i></button>{circle.currentUserAdmin&&<button type="button" className="action-tag action-tag-admin" onClick={()=>{setAddingCircleMembers(current=>({...current,[circle.id]:!current[circle.id]}));setExpandedCircleMembers(current=>({...current,[circle.id]:true}));}}>+ Add member</button>}</div>{circle.currentUserAdmin&&addingCircleMembers[circle.id]&&<div className="circle-add-member-panel"><input type="search" value={circleMemberQueries[circle.id]||''} onChange={event=>setCircleMemberQueries(current=>({...current,[circle.id]:event.target.value}))} placeholder="Search your relationships…"/><div>{availablePeople.map(person=><button type="button" key={person.id} disabled={busy} onClick={()=>void addRelationshipToCircle(circle.id,person)}><PersonAvatar name={person.displayName} photo={person.profilePhoto}/><span>{person.displayName}</span><strong>Add</strong></button>)}{!availablePeople.length&&<p>No matching relationships available to add.</p>}</div></div>}{membersExpanded&&<div className="circle-member-list">{visibleMembers.map(member=>{const canHaveAdminRole=member.person.accountStatus==='ACTIVE'&&member.person.identityType!=='MANAGED';return <article className="circle-member-node" key={member.person.id}><PersonAvatar name={member.person.displayName} photo={member.person.profilePhoto}/><div className="circle-member-copy"><strong>{member.person.displayName}</strong><div className="member-status-tags"><PersonStatus person={member.person}/>{member.admin&&canHaveAdminRole&&<span className="status-tag status-admin">Admin</span>}</div></div>{circle.currentUserAdmin&&<div className="member-admin-actions">{canHaveAdminRole&&<button className="action-tag action-tag-admin" onClick={async()=>{if(member.admin)await demoteCircleAdmin(circle.id,member.person.id);else await promoteCircleAdmin(circle.id,member.person.id);await refresh();}}>{member.admin?'Remove admin':'Make admin'}</button>}<button className="action-tag action-tag-danger" onClick={async()=>{await removeMemberFromMyCircle(circle.id,member.person.id);await refresh();}}>Remove</button></div>}</article>;})}</div>}</section>}</div>}
  </article>;};

  const directRelationships = relationships.filter(item => !item.relativeToUserId);
  const spouseRelationships = directRelationships.filter(item => ['spouse','husband','wife'].includes(relationKey(item)));
  const grandparentRelationships = directRelationships.filter(item => ['grandparent','grandfather','grandmother'].includes(relationKey(item)));
  const parentRelationships = directRelationships.filter(item => ['parent','father','mother'].includes(relationKey(item)));
  const siblingRelationships = directRelationships.filter(item => ['sibling','brother','sister'].includes(relationKey(item)));
  const childRelationships = directRelationships.filter(item => ['child','son','daughter'].includes(relationKey(item)));
  const grandchildRelationships = directRelationships.filter(item => ['grandchild','grandson','granddaughter'].includes(relationKey(item)));
  const familyIds = new Set([...spouseRelationships,...grandparentRelationships,...parentRelationships,...siblingRelationships,...childRelationships,...grandchildRelationships].map(item => item.id));
  const otherRelationships = directRelationships.filter(item => !familyIds.has(item.id));
  const anchoredNonSpouseRelationships = relationships.filter(item => item.relativeToUserId && !['spouse','husband','wife','child','son','daughter'].includes(relationKey(item)));
  const anchoredRelationshipGroups = Array.from(new Set(anchoredNonSpouseRelationships.map(item => item.relativeToUserId!))).map(ownerId => ({
    owner: relationships.find(item => item.person.id === ownerId)?.person,
    relationships: anchoredNonSpouseRelationships.filter(item => item.relativeToUserId === ownerId),
  })).filter(group => group.owner);
  const ownedCircles = circles.filter(circle => circle.ownedByCurrentUser);
  const administeredCircles = circles.filter(circle => circle.currentUserAdmin);

  const relationshipNode = (item: NetworkRelationship, paired = false, treeRole = '', displayRelation = item.type, perspectiveView = false) => {
    const availableCircles = administeredCircles.filter(circle => !circle.members.some(member => member.person.id === item.person.id));
    const allCirclesContainPerson = administeredCircles.length > 0 && availableCircles.length === 0;
    const circleQuery = (circleSearch[item.id] || '').trim().toLowerCase();
    const filteredCircles = administeredCircles.filter(circle => !circleQuery || circle.name.toLowerCase().includes(circleQuery));
    const expanded = Boolean(expandedRelationships[item.id]);
    const toggleExpanded = () => setExpandedRelationships(current => current[item.id] ? {} : {[item.id]:true});
    return <article className={`relationship-node relationship-node-compact ${expanded ? 'is-expanded' : ''} ${paired ? 'spouse-node' : ''} ${genderClass(item.person, item.type)}`} key={item.id} data-relationship-popup={item.id} data-tree-role={treeRole || undefined} tabIndex={0} aria-label={`${item.person.displayName}, ${displayRelation}. Click to ${expanded ? 'collapse' : 'show details'}.`} onClick={event => { if (!(event.target as HTMLElement).closest('button,a,input,select,textarea,summary')) toggleExpanded(); }} onKeyDown={event => { if (!(event.target as HTMLElement).closest('button,a,input,select,textarea,summary') && (event.key === 'Enter' || event.key === ' ')) { event.preventDefault(); toggleExpanded(); } }}>
    <span className="compact-relationship-label" title={displayRelation}>{displayRelation}</span><div className="relationship-node-main"><Link href={`/people/${item.person.id}`} className="person-avatar-link" title={perspectiveView?`View relationships from ${item.person.displayName}`:`View ${item.person.displayName}'s complete profile`}><PersonAvatar name={item.person.displayName} photo={item.person.profilePhoto}/></Link><div className="relationship-identity"><strong>{item.person.displayName}</strong><div className="private-contact-display">{item.contactPhone && <span><i aria-hidden="true">☎</i>{item.contactPhone}</span>}{item.contactEmail && <span><i aria-hidden="true">✉</i>{item.contactEmail}</span>}</div><div><span className="relationship-badge">{displayRelation}</span><span className="status-tag status-view">{visibilityOptions.find(option => option.value === item.visibilityScope)?.label || 'Friends'}{item.visibilityCompany ? ` · ${item.visibilityCompany}` : ''}</span><PersonStatus person={item.person}/>{broadcastNodeNotices[item.person.id]&&<button type="button" className="broadcast-node-notice" title={broadcastNodeNotices[item.person.id]} onClick={()=>void openDirectChat(item.person)}>Broadcast message</button>}</div></div><div className="relationship-actions"><Link className="action-tag action-tag-admin" href={`/people/${item.person.id}?edit=1`}>Full profile</Link><button className="action-tag action-tag-admin" onClick={() => {setExpandedRelationships({});setEditingRelationship(item);}}>Quick edit</button><button className="action-tag action-tag-danger" onClick={async () => { await removeMyRelationship(item.id); await refresh(); }}>Remove</button></div></div>

    <div className="relationship-bottom-actions">{item.person.accountStatus==='ACTIVE'&&item.person.identityType!=='MANAGED'&&<details className="direct-connect-menu"><summary className="action-tag action-tag-message">Connect</summary><div><button type="button" onClick={event=>{void openDirectChat(item.person);event.currentTarget.closest('details')?.removeAttribute('open');}}><span>✉</span>Text message</button><button type="button" onClick={event=>{void beginDirectCall(item.person,'AUDIO');event.currentTarget.closest('details')?.removeAttribute('open');}}><span>☎</span>Audio call</button><button type="button" onClick={event=>{void beginDirectCall(item.person,'VIDEO');event.currentTarget.closest('details')?.removeAttribute('open');}}><span>▣</span>Video call</button><button type="button" onClick={event=>{openNodeBroadcast(item.person,'HORIZONTAL');event.currentTarget.closest('details')?.removeAttribute('open');}}><span>↔</span>Same-level broadcast</button><button type="button" onClick={event=>{openNodeBroadcast(item.person,'VERTICAL');event.currentTarget.closest('details')?.removeAttribute('open');}}><span>↕</span>Family-branch broadcast</button></div></details>}<button className="action-tag action-tag-admin" onClick={() => { setAddingRelativeTo(item.person); const panel=document.getElementById('add-network-person') as HTMLDetailsElement|null;if(panel)panel.open=true;panel?.scrollIntoView({behavior:'smooth',block:'center'}); }}>+ Relation</button><Link className="action-tag action-tag-admin" href={`/people/${item.person.id}#memories`}>+ Memory</Link><details className="circle-picker"><summary className={`action-tag action-tag-admin ${!administeredCircles.length || allCirclesContainPerson ? 'disabled' : ''}`}>{allCirclesContainPerson ? '✓ All circles' : '+ Circle'}</summary><div className="circle-picker-menu"><input className="circle-picker-search" type="search" value={circleSearch[item.id] || ''} onChange={e => setCircleSearch({...circleSearch,[item.id]:e.target.value})} placeholder="Search circles…" aria-label="Search circles"/>{filteredCircles.map(circle => { const alreadyAdded = circle.members.some(member => member.person.id === item.person.id); return <button type="button" className={alreadyAdded ? 'circle-already-added' : ''} key={circle.id} disabled={busy || alreadyAdded} onClick={event => { void addToCircle(item.person, circle.id); event.currentTarget.closest('details')?.removeAttribute('open'); }}><span>{circle.name}</span>{alreadyAdded && <strong aria-label="Already in this circle">✓ Added</strong>}</button>; })}{!administeredCircles.length && <span>No circles you administer</span>}{administeredCircles.length > 0 && filteredCircles.length === 0 && <span>No matching circles</span>}</div></details></div>
  </article>;
  };

  const relationshipUnit = (item: NetworkRelationship, treeRole = '') => {
    const anchoredSpouses = relationships.filter(relationship => relationship.relativeToUserId === item.person.id && ['spouse','husband','wife'].includes(relationKey(relationship)));
    return <div className={`anchored-partnership ${anchoredSpouses.length ? 'has-anchored-spouse' : ''}`}>{relationshipNode(item,false,treeRole)}{anchoredSpouses.map(spouse => <div className="spouse-pair anchored-spouse" key={spouse.id}><span className="partner-connector"><i>♥</i></span>{relationshipNode(spouse,true)}</div>)}</div>;
  };

  const anchoredChildren = (ownerId: number) => relationships.filter(relationship => relationship.relativeToUserId === ownerId && ['child','son','daughter'].includes(relationKey(relationship)));
  const descendantTree = (children: NetworkRelationship[], depth = 0): ReactNode => children.length ? <div className={`lineage-descendants lineage-depth-${Math.min(depth,3)}`}><div className="lineage-children">{children.map(child => <div className="lineage-child" key={child.id}>{relationshipUnit(child)}{descendantTree(anchoredChildren(child.person.id),depth + 1)}</div>)}</div></div> : null;
  const siblingHousehold = (item: NetworkRelationship) => <div className="family-household" key={item.id}><div className="household-couple">{relationshipUnit(item,'sibling')}</div>{descendantTree(anchoredChildren(item.person.id))}</div>;

  const selfGraphId=-1;
  const uniqueGraphPeople=useMemo(()=>[{id:selfGraphId,name:username,photo:selfPhoto,gender:selfGender,self:true,relationship:null as NetworkRelationship|null},...relationships.map(relationship=>({id:relationship.person.id,name:relationship.person.displayName,photo:relationship.person.profilePhoto||null,gender:relationship.person.gender,self:false,relationship}))],[relationships,username,selfPhoto,selfGender]);
  const displayGraphEdges=useMemo(()=>familyTopology(uniqueGraphPeople,relationships,selfGraphId,selfUserId).edges,[uniqueGraphPeople,relationships,selfUserId]);

  const addPersonPanel = (
    <details className="card dashboard-tool-disclosure" id="add-network-person">
      <summary><span className="dashboard-tool-icon">＋</span><span><strong>{addingRelativeTo ? `Add a relation to ${addingRelativeTo.displayName}` : 'Add a person or relationship'}</strong></span><i>⌄</i></summary>
      <div className="dashboard-tool-content quick-add-card">
      <form onSubmit={addByMobile} className={`quick-add-form ${addingRelativeTo ? 'has-relative-target' : ''}`}>
        {addingRelativeTo && <div className="relative-to-banner"><span>Relationship owner: <strong>{addingRelativeTo.displayName}</strong></span><button type="button" className="action-tag action-tag-danger" onClick={() => setAddingRelativeTo(null)}>Use me instead</button></div>}
        <fieldset className="quick-add-identity person-type-choice"><legend>Person type<InfoTip label="Adding relationships"><p>Choose a MyAaptha account for someone who can sign in, or a managed profile for a child, dependent or memorial. Contact details stay private. Select a relationship and who may view it.</p>{addingRelativeTo&&<p>This relationship belongs to {addingRelativeTo.displayName}. Choose Use me instead to add to your own network.</p>}</InfoTip></legend><label><input type="radio" name="identityType" value="ACCOUNT" checked={identityType === 'ACCOUNT'} onChange={() => setIdentityType('ACCOUNT')}/><span><strong>MyAaptha account</strong></span></label><label><input type="radio" name="identityType" value="MANAGED" checked={identityType === 'MANAGED'} onChange={() => setIdentityType('MANAGED')}/><span><strong>Managed person</strong></span></label></fieldset>
        <input className="quick-add-name" type="text" required value={fullNameToAdd} onChange={e => setFullNameToAdd(e.target.value)} placeholder="Full name" />
        <CountryPhoneInput className="quick-add-mobile" required={identityType === 'ACCOUNT' && !emailToAdd.trim()} value={mobileToAdd} onChange={setMobileToAdd} placeholder={identityType === 'ACCOUNT' ? 'Mobile number' : 'Mobile number (optional)'}/>
        <input className="quick-add-email" type="email" value={emailToAdd} onChange={e => setEmailToAdd(e.target.value)} placeholder="Email address (optional)" />
        <label className="contact-privacy">Phone and email
          <select name="contactPrivacy" value={contactPrivacy} onChange={event=>setContactPrivacy(event.target.value)}>
            <option value="private">Private - only me</option>
            <option value="invite">Account matching and invitation only</option>
          </select>
        </label>
        <SearchableSelect className="quick-add-relationship" value={directRelationshipType} placeholder="Relation" options={relationshipTypes} onChange={setDirectRelationshipType}/>
        <SearchableSelect className="quick-add-visibility" value={visibilityLabel(directVisibility)} placeholder="View" options={visibilityLabels} onChange={label => setDirectVisibility(visibilityValue(label) as VisibilityScope)}/>
        {['Wife','Husband'].includes(directRelationshipType)&&<label className="relationship-date-field"><span>Marriage date</span><input type="date" value={relationshipMilestoneDate} onChange={event=>setRelationshipMilestoneDate(event.target.value)}/></label>}
        <ParentChoice choice={parentChoice}/>
        <label className="relationship-gender-field"><span>Gender (optional)</span><select value={personGender} onChange={event=>setPersonGender(event.target.value)}><option value="">Select gender</option><option value="MALE">Male</option><option value="FEMALE">Female</option><option value="OTHER">Other</option><option value="UNSPECIFIED">Prefer not to say</option></select></label>
        <label className="relationship-birth-field"><span>Date of birth (optional)</span><input type="date" value={managedDateOfBirth} onChange={event=>setManagedDateOfBirth(event.target.value)}/></label>
        <label className="relationship-deceased-toggle"><input type="checkbox" checked={isDeceased||managedCategory==='MEMORIAL'} onChange={event=>{setIsDeceased(event.target.checked);if(!event.target.checked){setManagedDateOfDeath('');if(managedCategory==='MEMORIAL')setManagedCategory('OTHER');}}}/><span>This person is deceased</span></label>
        {(isDeceased||managedCategory==='MEMORIAL')&&<label className="relationship-date-field"><span>Date of death</span><input type="date" value={managedDateOfDeath} onChange={event=>setManagedDateOfDeath(event.target.value)}/></label>}
        {directVisibility === 'COLLEAGUES' && <SearchableSelect className="quick-add-company" value={directCompany} placeholder="Company" options={employmentCompanies} onChange={setDirectCompany}/>}
        {identityType === 'MANAGED' && <div className="managed-person-fields"><SearchableSelect value={managedCategory === 'CHILD' ? 'Child / dependent' : managedCategory === 'MEMORIAL' ? 'Memorial person' : 'Other managed person'} placeholder="Managed category" options={['Child / dependent', 'Memorial person', 'Other managed person']} onChange={value => {setManagedCategory(value === 'Memorial person' ? 'MEMORIAL' : value === 'Other managed person' ? 'OTHER' : 'CHILD');setIsDeceased(value==='Memorial person');if(value!=='Memorial person')setManagedDateOfDeath('');}}/><textarea value={managedNotes} onChange={event => setManagedNotes(event.target.value)} placeholder="Biography or guardian notes (optional)" maxLength={2000}/><p>{managedCategory === 'MEMORIAL' ? 'Memorial profiles are permanently non-claimable.' : 'This profile is managed by you. Any future account claim requires guardian approval.'}</p></div>}
        <div className="relationship-form-actions">{identityType==='ACCOUNT'&&<button type="button" className="btn btn-secondary" disabled={busy||fullNameToAdd.trim().length<2} onClick={async()=>{setBusy(true);try{setExistingMatches((await discoverPeople(fullNameToAdd.trim())).people);}catch(error){setMessage(errorMessage(error));}finally{setBusy(false);}}}>Find existing person</button>}<button className="btn btn-primary" disabled={busy||!parentChoice.ready}>{busy ? 'Checking…' : 'Add person'}</button></div>
      </form>
      {identityType==='ACCOUNT'&&existingMatches&&<DiscoveryResults people={existingMatches}/>}
      {communication && <div className="invite-callout"><span>{communication.existing ? `${communication.name} was added. Send them a notification:` : `No user found for ${inviteMobile}. Send a registration invitation:`}</span><div className="communication-actions"><a className="btn btn-secondary" href={`sms:${communication.mobile}?body=${encodeURIComponent(communicationMessage(communication))}`}>Send SMS</a>{communication.email && <a className="btn btn-secondary" href={`mailto:${communication.email}?subject=${encodeURIComponent('MyAaptha relationship notification')}&body=${encodeURIComponent(communicationMessage(communication))}`}>Send email</a>}<button type="button" className="btn btn-secondary" onClick={copyInvitation}>Copy message</button></div></div>}
      </div>
    </details>
  );
  return <main className="container user-network-dashboard">
    {editingRelationship&&<RelationshipEditDialog relationship={editingRelationship} relationships={relationships} companies={employmentCompanies} onClose={()=>setEditingRelationship(null)} onSaved={async()=>{const id=editingRelationship?.person.id;await refresh();if(id)setFamilyRevealRequest({personId:id,token:Date.now()});}}/>}
    <PageHeading title={treeOnly?"Relationship tree":"Dashboard"} help="Find people you know, define relationships and organize them into circles."/>
    {!treeOnly&&<>
    <UpcomingOccasions/>
    <AppDownloadCard/>
    <section className="user-dashboard-metrics" aria-label="Your MyAaptha summary">
      <article><Link className="dashboard-metric-link" href="/relationship-tree"><span className="metric-symbol people">P</span><div><strong>{relationships.length}</strong><small>Relationships</small></div></Link></article>
      <article><Link className="dashboard-metric-link" href="/circles"><span className="metric-symbol circles">C</span><div><strong>{circles.length}</strong><small>Circles</small></div></Link></article>
      <article><Link className="dashboard-metric-link" href="/managed-profiles"><span className="metric-symbol managed">M</span><div><strong>{relationships.filter(item=>item.person.identityType==='MANAGED'||item.person.accountStatus==='MANAGED').length}</strong><small>Managed profiles</small></div></Link></article>
      <article><Link className="dashboard-metric-link" href="/messages?filter=unread"><span className="metric-symbol messages">✉</span><div><strong>{unreadMessages}</strong><small>Unread messages</small></div></Link></article>
      <article><Link className="dashboard-metric-link" href="/notifications"><span className="metric-symbol alerts">◇</span><div><strong>{unreadNotifications}</strong><small>Notifications</small></div></Link></article>
    </section>
    </>}
    {treeOnly&&<>
    {(networkView==='tree'||networkView==='chain')&&<div className="tree-top-tools" aria-label="Relationship tools">{addPersonPanel}
    <section id="relationship-broadcast" className={`network-section relationship-broadcast ${broadcastOpen?'is-open':''}`}>
      <div className="broadcast-heading"><button type="button" className="tree-tool-toggle" aria-expanded={broadcastOpen} aria-controls="tree-broadcast-fields" onClick={()=>setBroadcastOpen(value=>!value)}><span aria-hidden="true">&#8599;</span><strong>Message your tree</strong><span aria-hidden="true">{broadcastOpen?'−':'+'}</span></button><InfoTip label="Tree message audience"><p>Same level: message people exactly the selected number of generations below the starting person. Family branch: include the starting person and connections up to your chosen depth. Whole branch includes all available connections. You are excluded. Preview recipients before sending; each receives a private message.</p></InfoTip></div>
      {broadcastOpen&&<div className="broadcast-composer" id="tree-broadcast-fields">

        {broadcastType!=='LOCATION'&&<div className="broadcast-modes" role="radiogroup" aria-label="Family broadcast audience"><label><input type="radio" disabled={busy} checked={broadcastType==='HORIZONTAL'} onChange={()=>{setBroadcastType('HORIZONTAL');setBroadcastLevels('1');setBroadcastAudience(null);}}/><span>Same level</span></label><label><input type="radio" disabled={busy} checked={broadcastType==='VERTICAL'} onChange={()=>{setBroadcastType('VERTICAL');setBroadcastAudience(null);}}/><span>Family branch</span></label></div>}
        {broadcastType!=='LOCATION'&&<label className="broadcast-level-picker">{broadcastType==='HORIZONTAL'?'Generation':'Branch depth'}<select aria-label="Relationship levels" disabled={busy} value={broadcastLevels} onChange={event=>{setBroadcastLevels(event.target.value);setBroadcastAudience(null);}}>{Array.from({length:10},(_,i)=><option key={i+1} value={i+1}>{i+1} {i===0?'level':'levels'}</option>)}{broadcastType==='VERTICAL'&&<option value="">Whole branch</option>}</select></label>}
        <div className="broadcast-target">{broadcastType==='LOCATION'?<input disabled={busy} value={broadcastLocation} onChange={event=>{setBroadcastLocation(event.target.value);setBroadcastAudience(null);}} placeholder="City, town, or area"/>:<select aria-label="Starting person" disabled={busy} value={broadcastAnchor} onChange={event=>{setBroadcastAnchor(event.target.value);setBroadcastAudience(null);}}><option value="">Choose a family member</option>{relationships.filter((item,index,all)=>all.findIndex(candidate=>candidate.person.id===item.person.id)===index).map(item=><option key={item.person.id} value={item.person.id}>{item.person.displayName}</option>)}</select>}<button type="button" className="action-tag action-tag-admin" disabled={busy} onClick={()=>void previewBroadcast()}>Preview audience</button></div>
        {broadcastAudience&&<div className="broadcast-preview"><strong>{broadcastAudience.recipients.length} recipients</strong><div>{broadcastAudience.recipients.map(person=><span key={person.userId}><PersonAvatar name={person.displayName} photo={person.profilePhoto}/>{person.displayName}</span>)}</div>{broadcastAudience.excludedCount>0&&<small>{broadcastAudience.excludedCount} managed or inactive profiles excluded.</small>}</div>}
        <textarea value={broadcastDraft} onChange={event=>{setBroadcastDraft(event.target.value);setBroadcastError('');}} placeholder="Write one private message for this audience…" maxLength={4000}/><div className="broadcast-actions"><label className="action-tag action-tag-admin circle-file-button"><input type="file" onChange={event=>{chooseBroadcastFile(event.target.files?.[0]);event.currentTarget.value='';}}/>Attach file</label>{broadcastFile&&<span>{broadcastFile.name} · {formatFileSize(broadcastFile.size)}</span>}{broadcastProgress!==undefined&&<span className="circle-upload-progress" style={{background:`conic-gradient(#705bd1 ${broadcastProgress*3.6}deg,#e8e2f4 0deg)`}}><strong>{broadcastProgress}%</strong></span>}<button type="button" className="btn btn-primary" disabled={busy||(!broadcastDraft.trim()&&!broadcastFile)||(broadcastType==='LOCATION'?!broadcastLocation.trim():!broadcastAnchor)} onClick={()=>void submitBroadcast()}>Send privately</button></div>{broadcastError&&<p className="circle-composer-error" role="alert">{broadcastError}</p>}
      </div>}
    </section></div>}

    <div className="family-view-toolbar" role="group" aria-label="Relationship view"><button type="button" aria-pressed={networkView === 'tree'} className={networkView === 'tree' ? 'selected' : ''} onClick={() => chooseNetworkView('tree')}>Family tree</button><button type="button" aria-pressed={networkView === 'chain'} className={networkView === 'chain' ? 'selected' : ''} onClick={() => chooseNetworkView('chain')}>Chain explorer</button><button type="button" aria-pressed={networkView==='suggestions'} className={networkView==='suggestions'?'selected':''} onClick={()=>chooseNetworkView('suggestions')}>Suggested trees</button><button type="button" aria-pressed={networkView==='saved'} className={networkView==='saved'?'selected':''} onClick={()=>chooseNetworkView('saved')}>My trees</button><button type="button" aria-pressed={networkView==='whatsapp'} className={networkView==='whatsapp'?'selected':''} onClick={()=>chooseNetworkView('whatsapp')}>WhatsApp groups</button><button type="button" aria-pressed={networkView==='shared'} className={networkView==='shared'?'selected':''} onClick={()=>chooseNetworkView('shared')}>Shared trees</button></div>
    {(networkView==='suggestions'||networkView==='saved')&&<ReviewedTreeWorkspace key={networkView} mode={networkView}/>}
    {networkView==='shared'&&<SharedRelationshipTrees/>}
    {networkView==='whatsapp'&&<WhatsAppTreeImport/>}
    {networkView === 'chain' && <ChainExplorer people={uniqueGraphPeople.map(person => ({...person, gender: person.self ? selfGender : person.relationship?.person.gender}))} edges={displayGraphEdges} root={selfGraphId}/>}
    <div hidden={networkView !== 'tree'}>
    {selfUserId!==undefined&&relationships.length===0&&networkView==='tree'&&<SharedRelationshipTrees/>}
    {(relationships.length>0||selfUserId===undefined)&&<section className="network-section relationship-tree-section"><div className="section-heading"><div><div className="inline-help-heading"><h2>My relationships</h2><InfoTip label="Relationship tree help"><p>Blue: men. Pink: women. Grey: other or unspecified. Filled circles have branches; use + or minus to expand or collapse. Outlined circles mark the end of available branches. Only connections in your network are shown.</p></InfoTip></div></div><div className="family-view-toolbar" role="group" aria-label="Family tree view"><button type="button" className={treeView === 'modern' ? 'selected' : ''} onClick={() => selectTreeView('modern')}><i>◇</i><span>Modern</span></button><button type="button" className={treeView === 'heritage' ? 'selected' : ''} onClick={() => selectTreeView('heritage')}><i>♧</i><span>Heritage</span></button><button type="button" className={treeView === 'compact' ? 'selected' : ''} onClick={() => selectTreeView('compact')}><i>▦</i><span>Compact</span></button></div><button type="button" onClick={()=>setFamilyExpandToken(n=>n+1)}>Expand all</button><span>{relationships.length} relations</span></div><div className="tree-marker-legend"><span><i className="men"/>Men</span><span><i className="women"/>Women</span><span><i className="neutral"/>Other / unspecified</span><span><i className="filled"/>Has branches</span><span><i/>End node</span></div>{relationships.length ? <FamilyDiagram people={uniqueGraphPeople} relationships={relationships} root={selfGraphId} selfUserId={selfUserId} view={treeView} expandAllToken={familyExpandToken} revealRequest={familyRevealRequest} renderPerson={person=>person.self?<article tabIndex={0} aria-label="View relationships from you" className={`self-node ${genderClass({gender:selfGender} as NetworkPerson)}`}><span className="compact-relationship-label self-relationship-badge" data-self-relationship title={person.perspectiveLabel}>{person.perspectiveLabel||'You'}</span><PersonAvatar name={username} photo={selfPhoto} self/><div><strong>{username}</strong><small>You {selfUserId!=null&&<Link style={{padding:"1px 4px",lineHeight:"14px"}} className="action-tag action-tag-admin" onClick={event=>event.stopPropagation()} href={`/people/${selfUserId}#memories`}>+ Memory</Link>}</small></div></article>:relationshipNode(person.relationship!,false,'',person.perspectiveLabel,true)} /> : <p className="circle-empty-state">Add someone above to start your family tree.</p>}</section>}</div>

    </>}
    {!treeOnly&&<>
    <div className="dashboard-overview-grid"><NetworkInsights relationships={relationships} circles={circles}/>
    <LifeTimeline compact /></div>
    <WebContactOrganizer onImported={refresh}/>
    </>}

    <p className="network-message" role="status">{message}</p>

    {!treeOnly&&addPersonPanel}

    {!treeOnly&&<>


    <details open={!!searchParams.get('circleId')||undefined} className="card dashboard-tool-disclosure dashboard-circles-disclosure"><summary><span className="dashboard-tool-icon">◎</span><span><strong>My circles</strong><small><Link href="/circles?ownership=mine">{ownedCircles.length} created by me</Link> · <Link href="/circles?ownership=others">{circles.length-ownedCircles.length} added by others</Link></small></span><b><Link href="/circles">{circles.length}</Link></b><i>⌄</i></summary><section className="dashboard-tool-content circle-tree-section"><div className="circle-forest circle-forest-compact">{circles.map(renderCircle)}</div>{!circles.length&&<p className="circle-empty-state">You have not created or joined any circles yet.</p>}</section></details>
    </>}
    {directCallPerson&&<div className="direct-call-backdrop"><section className={`direct-call-panel ${directCall?.callType==='VIDEO'?'is-video':'is-audio'}`} role="dialog" aria-modal="true" aria-label={`${directCall?.callType==='VIDEO'?'Video':'Audio'} call with ${directCallPerson.displayName}`}><div className="direct-call-stage">{directCall?.callType==='VIDEO'&&<video ref={remoteVideoRef} autoPlay playsInline/>}<audio ref={remoteAudioRef} autoPlay/><div className="direct-call-identity"><PersonAvatar name={directCallPerson.displayName} photo={directCallPerson.profilePhoto}/><h3>{directCallPerson.displayName}</h3><p>{directCallPhase==='incoming'?`Incoming ${(directCall?.callType||'AUDIO').toLowerCase()} call`:directCallPhase==='preparing'?'Preparing devices…':directCallPhase==='ringing'?'Ringing…':directCallPhase==='connected'?'Connected':'Call ended'}</p></div>{directCall?.callType==='VIDEO'&&<video className="direct-call-local" ref={localVideoRef} autoPlay muted playsInline/>}</div>{directCallError&&<p className="direct-call-error" role="alert">{directCallError}</p>}<footer>{directCallPhase==='incoming'?<><button type="button" className="call-control accept" onClick={()=>void answerIncomingCall()}>Accept</button><button type="button" className="call-control end" onClick={()=>void declineIncomingCall()}>Decline</button></>:<button type="button" className="call-control end" onClick={()=>void closeDirectCall()}>End call</button>}</footer></section></div>}
    {directChatPerson&&<div className="direct-chat-backdrop" role="presentation" onMouseDown={event=>{if(event.target===event.currentTarget)setDirectChatPerson(null);}}><section className="direct-chat-panel" role="dialog" aria-modal="true" aria-label={`Private conversation with ${directChatPerson.displayName}`}>
      <header><PersonAvatar name={directChatPerson.displayName} photo={directChatPerson.profilePhoto}/><div><strong>{directChatPerson.displayName}</strong><small>{directPresence?.typingUsers.length?`${directPresence.typingUsers[0].displayName} is typing…`:directPresence?.online?'Online':directPresence?.lastActiveAt?`Last active ${formatDateTime(directPresence.lastActiveAt)}`:'Private conversation'}</small></div><input className="direct-chat-search" value={directSearch} placeholder="Search messages" onChange={async event=>{const value=event.target.value;setDirectSearch(value);setDirectView('all');setDirectMessages(value.trim()?await searchDirectMessages(directChatPerson.id,value):await fetchDirectMessages(directChatPerson.id));}}/><button type="button" className="action-tag action-tag-danger" onClick={()=>setDirectChatPerson(null)}>Close</button></header>
      <label style={{padding:8}}>Show messages <select aria-label="Show messages" value={directView} onChange={async e=>{const mode=e.target.value as 'all'|'starred'|'pinned';setDirectView(mode);setDirectSearch('');setDirectChatLoading(true);try{const items=mode==='all'?await fetchDirectMessages(directChatPerson.id):await fetchSavedMessages(directChatPerson.id,mode);setDirectMessages(items.sort((a,b)=>a.id-b.id));}catch(error){setDirectChatError(errorMessage(error));}finally{setDirectChatLoading(false);}}}><option value="all">All</option><option value="starred">Starred</option><option value="pinned">Pinned for me</option></select></label>
      <div className="direct-chat-messages">{!directSearch.trim()&&directMessages.length>=50&&<button disabled={directChatLoading} onClick={()=>void loadEarlierDirect()}>Load earlier messages</button>}{directChatLoading?<p className="circle-no-posts">Loading conversation…</p>:directMessages.some(item=>!item.hiddenForMe)?directMessages.filter(item=>!item.hiddenForMe).map(item=><article className={`direct-chat-message ${item.currentUserAuthor?'mine':''}`} key={item.id} data-message-id={item.id} data-needs-read={!item.currentUserAuthor&&!item.readAt?'yes':undefined}><header>{!item.currentUserAuthor&&<PersonAvatar name={item.senderName} photo={item.senderPhoto}/>}<div><strong>{item.currentUserAuthor?'You':item.senderName}</strong></div></header>{item.replyPreview&&<blockquote>{item.replyPreview}</blockquote>}{item.deletedAt?<p className="direct-deleted">This message was deleted</p>:<>{item.message&&<p>{item.message}</p>}<DirectMessageAttachment message={item} otherUserId={directChatPerson.id}/></>}{Object.keys(item.reactions||{}).length>0&&<div className="direct-message-reactions">{Object.entries(item.reactions).map(([emoji,count])=><span key={emoji}>{emoji} {count}</span>)}</div>}<MessageTimestamp createdAt={item.createdAt} editedAt={item.editedAt} mine={item.currentUserAuthor} deliveredAt={item.deliveredAt} readAt={item.readAt}/><DirectMessageActions onRemoved={()=>{setDirectMessages(current=>current.filter(value=>value.id!==item.id));if(directReply?.id===item.id)setDirectReply(null);}} item={item} other={directChatPerson.id} onReply={()=>setDirectReply(item)} onUpdated={updated=>setDirectMessages(current=>current.map(value=>value.id===updated.id?updated:value).filter(value=>directView==='all'||!value.deletedAt&&(directView==='starred'?value.starred:value.pinned)))}/></article>):<p className="circle-no-posts">No messages found.</p>}</div>
      <div className="direct-chat-composer">{directReply&&<div className="direct-reply-preview"><span>Replying to {directReply.currentUserAuthor?'yourself':directReply.senderName}: {directReply.message||directReply.attachmentName}</span><button onClick={()=>setDirectReply(null)}>×</button></div>}<textarea rows={1} aria-label="Message text" value={directDraft} onChange={event=>{setDirectDraft(event.target.value);setDirectChatError('');void setDirectTyping(directChatPerson.id,Boolean(event.target.value.trim())).catch(()=>{});}} placeholder={`Message ${directChatPerson.displayName}…`} maxLength={4000}/><div><label className="action-tag action-tag-admin circle-file-button"><input type="file" accept={attachmentAccept} onChange={event=>{chooseDirectFile(event.target.files?.[0]);event.currentTarget.value='';}}/>Attach file</label>{directFile&&<span className="circle-selected-file">{directFile.name} · {formatFileSize(directFile.size)}</span>}<span className="circle-file-limit">Maximum 25 MB</span>{directUploadProgress!==undefined&&<span className="circle-upload-progress" style={{background:`conic-gradient(#705bd1 ${directUploadProgress*3.6}deg,#e8e2f4 0deg)`}}><strong>{directUploadProgress}%</strong></span>}<button type="button" className="btn btn-primary" disabled={busy} onClick={()=>void submitDirectMessage()}>Send</button></div>{directChatError&&<p className="circle-composer-error" role="alert">{directChatError}</p>}</div>
    </section></div>}
  </main>;
}
