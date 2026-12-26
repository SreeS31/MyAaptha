import {useEffect,useState} from 'react';
import {formatReportPeriod} from '../lib/date-display';
import {financeReport,type FinanceReport} from '../lib/finance-statements';

type Totals=Pick<FinanceReport,'income'|'spending'|'net'|'categories'|'incomeCategories'>;
type Money=(value:number)=>string;

export function precedingMonth(anchor:string){
 const [year,month]=anchor.split('-').map(Number);
 return month===1?(year-1)+'-12':year+'-'+String(month-1).padStart(2,'0');
}

function Comparison({current,money,prior}:{current:FinanceReport;money:Money;prior:string}){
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
   const {income,spending,net,categories,incomeCategories}=result;
   setPrevious({income,spending,net,categories,incomeCategories});
  }).catch(()=>{if(active)setFailed(true);}),0);
  return ()=>{active=false;window.clearTimeout(timer);};
 },[prior,zone,currency,attempt]);
 if(failed)return <p role="alert">The report for {formatReportPeriod(prior)} is unavailable. <button type="button" onClick={()=>{setFailed(false);setAttempt(a=>a+1);}}>Retry comparison</button></p>;
 if(!previous)return <p role="status">Loading {formatReportPeriod(prior)}…</p>;
 const from=formatReportPeriod(prior),to=formatReportPeriod(current.anchor);
 if(!previous.income&&!previous.spending)return <p>No recorded income or spending in {from}. Add or import records before comparing.</p>;
 const delta=(a:number,b:number)=>Math.round(a*100)-Math.round(b*100);
 const change=(a:number,b:number)=>{
  const cents=delta(a,b);
  return cents===0?'Unchanged':money(Math.abs(cents)/100)+(cents>0?' higher':' lower');
 };
 const compareCategories=(before:Record<string,number>,now:Record<string,number>)=>
  Array.from(new Set([...Object.keys(before),...Object.keys(now)]))
   .map(name=>({name,before:before[name]??0,now:now[name]??0}))
   .sort((a,b)=>delta(b.now,b.before)-delta(a.now,a.before));
 const categories=compareCategories(previous.categories,current.categories);
 const income=compareCategories(previous.incomeCategories??{},current.incomeCategories??{});
 const biggest=categories[0];
 return <>
  <p>{from} → {to} · {zone}. Transfers are excluded. Check that both months include all accounts.</p>
  {Date.parse(current.to)>Date.now()&&<p><strong>This period is incomplete.</strong> Recorded totals can change as transactions arrive.</p>}
  <div className="review-totals">
   {([['Income','income'],['Spending','spending'],['Net saved','net']] as const).map(([label,key])=>
    <div key={key}><strong>{label}</strong><span>{money(previous[key])} → {money(current[key])}</span><b>{change(current[key],previous[key])}</b></div>)}
  </div>
  {biggest&&biggest.now>biggest.before&&<p>Largest spending increase · <strong>{biggest.name.replaceAll('_',' ')} — {money(delta(biggest.now,biggest.before)/100)}</strong>. Check for one-off bills or duplicate entries before changing your budget.</p>}
  {([['spending',categories],['income',income]] as const).map(([label,rows])=>rows.length>0&&
   <details key={label}><summary>Compare {label} by category</summary>
    {rows.map(({name,before,now})=><p key={name}><strong>{name.replaceAll('_',' ')}</strong> &middot; {money(before)} &rarr; {money(now)} &middot; {change(now,before)}</p>)}
   </details>)}
 </>;
}

export default function MonthlyReview({report,money}:{report:FinanceReport;money:Money}){
 const [open,setOpen]=useState(false);
 const [annual,setAnnual]=useState(false);
 const year=Number(report.anchor.slice(0,4));
 const prior=annual?String(year-1).padStart(4,'0')+report.anchor.slice(4):precedingMonth(report.anchor);
 if(!report.income&&!report.spending)return null;
 return <section className="card monthly-review" aria-label="Monthly review">
  <button type="button" aria-expanded={open} onClick={()=>{setAnnual(false);setOpen(!open);}}>{open?'Close monthly review':'Compare with previous month or last year'}</button>
  {open&&<>
   <label>Compare against
    <select value={annual?'year':'month'} onChange={event=>setAnnual(event.target.value==='year')}>
     <option value="month">Previous month</option>
     <option value="year" disabled={year<=1}>Same month last year</option>
    </select>
   </label>
   <Comparison key={prior+report.currency} prior={prior} current={report} money={money}/>
  </>}
 </section>;
}
