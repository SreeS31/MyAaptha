import {useState} from 'react';
import {formatPartialDate} from '../lib/date-display';
import type {ProjectionPoint} from '../lib/household-finance';

export function cashReview(months:ProjectionPoint[],limit:number){
 const year=months.slice(0,12);
 const alerts=year.filter(m=>m.balance<0||m.spending>m.income||m.spending>limit);
 const firstNegative=year.find(m=>m.balance<0);
 const lowest=year.reduce<ProjectionPoint|undefined>((low,m)=>!low||m.balance<low.balance?m:low,undefined);
 return {alerts,firstNegative,lowest};
}

function readAmount(value:string){
 const n=Number(value);
 return value.trim()!==''&&Number.isFinite(n)&&n>=0&&n<=1e15&&/^\d+(?:\.\d{1,2})?$/.test(value)?n:null;
}

export default function CashReview({months,money}:{months:ProjectionPoint[];money:(n:number)=>string}){
 const [limit,setLimit]=useState('');
 const [essential,setEssential]=useState('');
 const [saved,setSaved]=useState('0');
 const [coverage,setCoverage]=useState(3);
 const [deadline,setDeadline]=useState(12);
 const year=months.slice(0,12);
 if(!year.length)return null;
 const average=Math.round(year.reduce((sum,m)=>sum+m.spending,0)*100/year.length)/100;
 const cap=limit===''?Infinity:readAmount(limit);
 const costs=essential===''?average:readAmount(essential);
 const reserve=readAmount(saved);
 const {alerts,firstNegative,lowest}=cashReview(year,cap??Infinity);
 const target=costs===null?null:Math.round(costs*coverage*100)/100;
 const gap=target===null||reserve===null?null:Math.max(0,Math.round((target-reserve)*100)/100);
 const monthly=gap===null?null:Math.ceil(Math.round(gap*100)/deadline)/100;
 const tight=monthly===null?[]:months.slice(0,deadline).filter(m=>m.net<monthly);
 return <section className="cash-review" aria-label="Monthly spending and emergency fund">
  <h4>Monthly spending alerts</h4>
  <p>Base plan · {formatPartialDate(year[0].period)} – {formatPartialDate(year[year.length-1].period)}. These checks use projected amounts. No notifications are sent.</p>
  <label>Monthly spending limit (optional)
   <input inputMode="decimal" placeholder="No limit" value={limit} onChange={e=>setLimit(e.target.value)}/>
  </label>
  {cap===null&&<p role="alert">Enter a non-negative limit with up to two decimal places.</p>}
  <p role="status">{firstNegative&&lowest?<>Cash first falls below zero in <strong>{formatPartialDate(firstNegative.period)}</strong>. The largest closing shortfall is <strong>{money(-lowest.balance)}</strong> in {formatPartialDate(lowest.period)}.</>:alerts.length?'Closing cash stays non-negative. Check the months below.':'No monthly shortfalls or limit breaches in this period.'}</p>
  {alerts.length>0&&<ul>{alerts.map(m=><li key={m.period}>
   <strong>{formatPartialDate(m.period)}</strong>
   <span>Spending {money(m.spending)} · Income {money(m.income)}</span>
   {m.spending>m.income&&<span>Income gap {money(-m.net)}</span>}
   {cap!==null&&m.spending>cap&&<span>Over limit by {money(m.spending-cap)}</span>}
   {m.balance<0&&<span>Closing shortfall {money(-m.balance)}</span>}
  </li>)}</ul>}
  <h4>Emergency fund calculator</h4>
  <p>Start with average planned spending of {money(average)} per month, or enter just the essentials. Count only savings already set aside for emergencies.</p>
  <div className="household-grid">
   <label>Monthly essentials<input inputMode="decimal" placeholder={String(average)} value={essential} onChange={e=>setEssential(e.target.value)}/></label>
   <label>Emergency savings available<input inputMode="decimal" value={saved} onChange={e=>setSaved(e.target.value)}/></label>
   <label>Months to cover<select value={coverage} onChange={e=>setCoverage(Number(e.target.value))}>{[1,3,6,9,12].map(n=><option key={n}>{n}</option>)}</select></label>
   <label>Months to build fund<select value={deadline} onChange={e=>setDeadline(Number(e.target.value))}>{[3,6,12,18,24].map(n=><option key={n}>{n}</option>)}</select></label>
  </div>
  {gap===null||monthly===null||target===null?<p role="alert">Enter non-negative amounts with up to two decimal places.</p>:target===0?<p>Enter monthly essentials to estimate your target.</p>:<div aria-live="polite">
   <p>Target <strong>{money(target)}</strong> · Remaining <strong>{money(gap)}</strong></p>
   {gap===0?<p>Your stated savings cover this target.</p>:<>
    <p>Set aside <strong>{money(monthly)} per month</strong> for {deadline} months assuming no interest or withdrawals.</p>
    {tight.length>0&&<p>Planned surplus falls short in {tight.length} of the first {deadline} months, starting in {formatPartialDate(tight[0].period)}. Try a longer timeline or review flexible costs before committing.</p>}
   </>}
  </div>}
  <small>These inputs reset when the projection closes. They do not change your balances, create transfers or reserve money for other goals.</small>
 </section>;
}
