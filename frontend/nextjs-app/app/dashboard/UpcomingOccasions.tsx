'use client';

import Link from 'next/link';
import {useEffect,useState} from 'react';
import {calendarSuggestions,type CalendarSuggestion} from '../lib/calendar';
import {localDateInputValue} from '../lib/date-input';
import {formatDate} from '../lib/date-display';
import styles from './UpcomingOccasions.module.css';

const labels=new Map([['BIRTHDAY','Birthday'],['ANNIVERSARY','Anniversary'],['REMEMBRANCE','Remembrance']]);
type Preview=Pick<CalendarSuggestion,'key'|'date'|'kind'|'name'>;

export default function UpcomingOccasions(){
 const [items,setItems]=useState<Preview[]>([]);
 const [today,setToday]=useState('');
 const [tomorrow,setTomorrow]=useState('');
 const [failed,setFailed]=useState(false);
 const [retry,setRetry]=useState(0);
 useEffect(()=>{
  let version=0,timer:number,lastDay='';
  function load(){
   const now=new Date();
   const day=(offset:number)=>new Date(now.getFullYear(),now.getMonth(),now.getDate()+offset);
   const from=localDateInputValue(now),to=localDateInputValue(day(6));
   window.clearTimeout(timer);
   timer=window.setTimeout(load,day(1).getTime()-now.getTime()+100);
   if(lastDay===from)return;
   lastDay=from;
   const run=++version;
   setToday(from);setTomorrow(localDateInputValue(day(1)));setItems([]);setFailed(false);
   calendarSuggestions(from,to).then(rows=>{
    if(run!==version)return;
    setItems(rows.filter(row=>labels.has(row.kind)&&row.date>=from&&row.date<=to)
     .map(({key,date,kind,name})=>({key,date,kind,name}))
     .sort((a,b)=>a.date.localeCompare(b.date)));
   }).catch(()=>{if(run===version)setFailed(true);});
  }
  function resume(){if(document.visibilityState==='visible')load();}
  load();
  document.addEventListener('visibilitychange',resume);
  return ()=>{version++;window.clearTimeout(timer);document.removeEventListener('visibilitychange',resume);};
 },[retry]);

 if(failed)return <div className={styles.panel} role="status">Upcoming occasions couldn’t load. <button type="button" onClick={()=>setRetry(n=>n+1)}>Try again</button></div>;
 if(!items.length)return null;
 const due=items.filter(item=>item.date===today).length;
 return <details key={today} className={styles.panel}>
  <summary>Upcoming occasions · {items.length} in the next 7 days{due>0&&<strong>{due} today</strong>}</summary>
  <ul>{items.map(item=><li key={item.key+'-'+item.date}>
   <Link href={`/calendar?day=${item.date}`}>
    <time dateTime={item.date}>{item.date===today?'Today':item.date===tomorrow?'Tomorrow':formatDate(item.date)}</time>
    <span>{item.name}</span><small>{labels.get(item.kind)}</small>
   </Link>
  </li>)}</ul>
  <Link href="/calendar">Open calendar</Link>
 </details>;
}
