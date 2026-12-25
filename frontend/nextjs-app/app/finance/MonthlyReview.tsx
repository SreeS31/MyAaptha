import {useEffect,useState} from 'react';
import {formatReportPeriod} from '../lib/date-display';
import {financeReport,type FinanceReport} from '../lib/finance-statements';

type Totals=Pick<FinanceReport,'income'|'spending'|'net'|'categories'>;
type Money=(value:number)=>string;

export function precedingMonth(anchor:string){
 const [year,month]=anchor.split('-').map(Number);
 return month===1?(year-1)+'-12':year+'-'+String(month-1).padStart(2,'0');
}

function Comparison({current,money}:{current:FinanceReport;money:Money}){
 const prior=precedingMonth(current.anchor);
 const [previous,setPrevious]=useState<Totals>();
 const [failed,setFailed]=useState(false);
 const [attempt,setAttempt]=useState(0);
 const {zone,currency}=current;
 useEffect(()=>{
  let active=true;
  // Defer until mount settles so an immediate unmount never starts a second read.
  const timer=window.setTimeout(()=>void financeReport('MONTH',prior,zone).then(result=>{
   if(!active)return;
   if(result.anchor!==prior||result.period!=='MONTH'||result.zone!==zone||result.currency!==currency){
    setFailed(true);return;
   }
   const {income,spending,net,categories}=result;
   setPrevious({income,spending,net,categories});
  }).catch(()=>{if(active)setFailed(true);}),0);
  return ()=>{active=false;window.clearTimeout(timer);};
 },[prior,zone,currency,attempt]);
 if(failed)return <p role="alert">The previous month is unavailable. <button type="button" onClick={()=>{setFailed(false);setAttempt(a=>a+1);}}>Retry comparison</button></p>;
 if(!previous)return <p role="status">Loading the previous month…</p>;
 const from=formatReportPeriod(prior),to=formatReportPeriod(current.anchor);
 if(!previous.income&&!previous.spending)return <p>No recorded income or spending in {from}. Add or import records before comparing.</p>;
 const delta=(a:number,b:number)=>Math.round(a*100)-Math.round(b*100);
 const change=(a:number,b:number)=>{
  const cents=delta(a,b);
  return cents===0?'Unchanged':money(Math.abs(cents)/100)+(cents>0?' higher':' lower');
 };
 const categories=Array.from(new Set([...Object.keys(previous.categories),...Object.keys(current.categories)]))
  .map(name=>({name,before:previous.categories[name]??0,now:current.categories[name]??0}))
  .sort((a,b)=>delta(b.now,b.before)-delta(a.now,a.before));
 const biggest=categories[0];
 return <>
  <p>{from} → {to} · {zone}. Transfers are excluded. Check that both months include all accounts.</p>
  {Date.parse(current.to)>Date.now()&&<p><strong>This period is incomplete.</strong> Recorded totals can change as transactions arrive.</p>}
  <div className="review-totals">
   {([['Income','income'],['Spending','spending'],['Net saved','net']] as const).map(([label,key])=>
    <div key={key}><strong>{label}</strong><span>{money(previous[key])} → {money(current[key])}</span><b>{change(current[key],previous[key])}</b></div>)}
  </div>
  {biggest&&biggest.now>biggest.before&&<p>Largest spending increase · <strong>{biggest.name.replaceAll('_',' ')} — {money(delta(biggest.now,biggest.before)/100)}</strong>. Check for one-off bills or duplicate entries before changing your budget.</p>}
  {categories.length>0&&<details><summary>Compare spending by category</summary>
   {categories.map(({name,before,now})=><p key={name}><strong>{name.replaceAll('_',' ')}</strong> · {money(before)} → {money(now)} · {change(now,before)}</p>)}
  </details>}
 </>;
}

export default function MonthlyReview({report,money}:{report:FinanceReport;money:Money}){
 const [open,setOpen]=useState(false);
 if(!report.income&&!report.spending)return null;
 return <section className="card monthly-review" aria-label="Monthly review">
  <button type="button" aria-expanded={open} onClick={()=>setOpen(!open)}>{open?'Close monthly review':'Compare with previous month'}</button>
  {open&&<Comparison current={report} money={money}/>}
 </section>;
}
