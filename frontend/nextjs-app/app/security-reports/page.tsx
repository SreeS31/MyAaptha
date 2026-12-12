'use client';
import {formatDateTime} from '../lib/date-display';
 
import InfoTip from '../components/InfoTip';
import {useCallback,useEffect,useState} from 'react';
import {useRouter} from 'next/navigation';
import {fetchSecurityReports,fetchSessionProfile,updateSecurityReport,SecurityIncident} from '../lib/api';
import styles from './page.module.css';
export default function SecurityReports(){
 const router=useRouter();const [items,setItems]=useState<SecurityIncident[]>([]);const [page,setPage]=useState(0);const [ready,setReady]=useState(false);const [email,setEmail]=useState(false);const [error,setError]=useState('');const [busy,setBusy]=useState(false);
 const load=useCallback(async()=>{setBusy(true);try{const user=await fetchSessionProfile();if(user.role!=='ADMIN'){router.replace('/dashboard');return;}const data=await fetchSecurityReports(page);setItems(data.items);setReady(data.antivirusReady);setEmail(data.emailConfigured);setError('');}catch(e){setError((e as Error).message);}finally{setBusy(false);}},[page,router]);
 useEffect(()=>{void load();},[load]);
 const update=async(id:number,action:'resolve'|'unblock')=>{setBusy(true);try{await updateSecurityReport(id,action);await load();}catch(e){setError((e as Error).message);}finally{setBusy(false);}};
 return <main className={styles.page}><header><div><div className="inline-help-heading"><h1>Security & errors</h1><InfoTip label="About Security & errors">Upload protection, blocked addresses and application failures.<p>Unsupported files are rejected without banning the user. Confirmed malware blocks the source IP for one hour. Shared networks may affect multiple users; review before unblocking. Email alerts are deduplicated and retried. Reports omit file contents, passwords and request bodies; events are retained for 90 days. Hosting-level DDoS protection is also required.</p></InfoTip></div></div><button disabled={busy} onClick={()=>void load()}>Refresh</button></header>
 <section className={styles.status}><article><strong>Antivirus</strong><span>{ready?'Ready - scans required before saving':'Unavailable - uploads fail closed'}</span></article><article><strong>Admin email</strong><span>{email?'Configured':'Setup required - alerts remain queued'}</span></article><article><strong>Automatic protection</strong><span>Confirmed malware: 1-hour IP block</span></article></section>
 
 {error&&<p role="alert">{error}</p>}<section className={styles.list} aria-label="Security incidents">{items.map(item=><article key={item.id}><header><strong>{item.category.replaceAll('_',' ')}</strong><time>{formatDateTime(item.occurredAt)}</time></header><h2>{item.summary}</h2><dl><div><dt>Source IP</dt><dd>{item.ipAddress}</dd></div><div><dt>Account</dt><dd>{item.actor||'Unknown'}</dd></div><div><dt>Route</dt><dd>{item.requestPath}</dd></div><div><dt>Email</dt><dd>{item.emailStatus}</dd></div></dl>{item.blockedUntil&&<p>Block expires: {formatDateTime(item.blockedUntil)}</p>}<footer>{!item.resolvedAt&&<button disabled={busy} onClick={()=>void update(item.id,'resolve')}>Mark reviewed</button>}{item.blockedUntil&&Date.parse(item.blockedUntil)>Date.now()&&<button disabled={busy} onClick={()=>void update(item.id,'unblock')}>Unblock IP</button>}{item.resolvedAt&&<span>Reviewed</span>}</footer></article>)}{!items.length&&!busy&&<p>No incidents on this page.</p>}</section><nav aria-label="Report pages"><button disabled={busy||page===0} onClick={()=>setPage(p=>p-1)}>Previous</button><span>Page {page+1}</span><button disabled={busy||items.length<50} onClick={()=>setPage(p=>p+1)}>Next</button></nav></main>;
}
