import {useEffect,useState} from 'react';
import {authenticatedRequest} from '../lib/api';
import {formatPartialDate,formatReportPeriod} from '../lib/date-display';
import type {HouseholdPlan,Projection,ProjectionPoint} from '../lib/household-finance';

type Money=(amount:number)=>string;
type Line={name:string;direction:string;category:string;payments:number;first:string;last:string;total:number};

function Breakdown({plan,year,option,money}:{plan:HouseholdPlan;year:number;option:string;money:Money}){
 const [lines,setLines]=useState<Line[]>();
 const [failed,setFailed]=useState(false);
 useEffect(()=>{
  const controller=new AbortController();
  authenticatedRequest<Line[]>('/api/finance/plans/year-details?year='+year+'&option='+encodeURIComponent(option),
    {method:'POST',body:JSON.stringify(plan),signal:controller.signal})
   .then(items=>{if(!controller.signal.aborted)setLines(items);})
   .catch(()=>{if(!controller.signal.aborted)setFailed(true);});
  return ()=>controller.abort();
 },[plan,year,option]);
 if(failed)return <p role="alert">Could not load this year. Close and reopen to retry.</p>;
 if(!lines)return <p role="status">Loading item totals…</p>;
 return <div className="plan-breakdown">
  {['INCOME','EXPENSE'].map(direction=>{
   const items=lines.filter(line=>line.direction===direction);
   return <section key={direction}><h5>{direction==='INCOME'?'Income sources':'Expenses, largest first'}</h5>
    {!items.length&&<p>No payments this year.</p>}
    {items.map((line,i)=><div key={i}><span><b>{line.name}</b> · {line.category}
     <small>{line.payments} {line.payments===1?'payment':'payments'} · {formatPartialDate(line.first)}{line.last!==line.first?' – '+formatPartialDate(line.last):''}</small></span>
     <strong>{money(line.total)}</strong></div>)}
   </section>;
  })}
 </div>;
}

export function InvestmentSuggestions({row,money,recorded}:{row:{net:number;balance?:number};money:Money;recorded?:string}){
 const [show,setShow]=useState(false);
 if(row.net<=0&&!(Number(row.balance)>0))return null;
 return <div style={{marginTop:8}}>
  <button type="button" aria-expanded={show} onClick={()=>setShow(!show)}>Investment suggestions</button>
  {show&&<div style={{whiteSpace:'normal',minWidth:210,maxWidth:350,textAlign:'left',fontWeight:400}}>
   {row.net<=0?<p>Closing cash is {money(row.balance!)} but this year has no surplus. Reserve enough to cover future deficits before committing funds.</p>:<p>{recorded?'Recorded net savings':'Projected surplus'} {money(row.net)}. {recorded?'Confirm that all expenses for the period are recorded.':'Monthly average '+money(row.net/12)+'.'} Check available cash before committing.</p>}
   {row.balance!==undefined&&row.balance<=0?<p>Closing cash is still zero or negative. Cover the shortfall before investing.</p>:<>
    <p>Keep upcoming bills and emergency savings accessible. Compare high-interest debt costs with potential investment returns first.</p>
    <p>For near-term goals, compare accessible savings and short deposits. Check withdrawal restrictions and applicable deposit protection.</p>
    <p>For longer goals, consider diversified low-cost funds only if you can tolerate losses. Compare fees, taxes and risk. Returns are uncertain.</p>
   </>}
   <small>Educational guidance only. <a href="https://investor.sebi.gov.in/" target="_blank" rel="noreferrer">SEBI investor education</a></small>
  </div>}
 </div>;
}

export function YearRow({plan,index,row,money,option='Current budget'}:{plan:HouseholdPlan;index:number;row:ProjectionPoint;money:Money;option?:string}){
 const [open,setOpen]=useState(false);
 return <><tr><th scope="row">Year {index+1} · {formatReportPeriod(row.period)}<br/>
  <button type="button" aria-expanded={open} aria-label={(open?'See less':'See more')+' for year '+(index+1)} onClick={()=>setOpen(!open)}>{open?'See less':'See more'}</button></th>
  {[row.income,row.spending,row.net,row.balance,row.realBalance].map((n,i)=><td key={i}>{money(n)}{i===2&&<InvestmentSuggestions row={row} money={money}/>}</td>)}</tr>
  {open&&<tr><td colSpan={6}><Breakdown plan={plan} year={index+1} option={option} money={money}/></td></tr>}</>;
}

export function Guidance({projection:p,money}:{projection:Projection;money:Money}){
 const surplus=(p.firstYearIncome-p.firstYearSpending)/12;
 return <aside className="household-insights" aria-label="Savings and investment choices">
  <h4>How could I reach my goals?</h4>
  {p.budgetOptions?.filter(o=>Object.keys(o.firstYearSavings).length>0).map(o=>{
   const entries=Object.entries(o.firstYearSavings).sort((a,b)=>b[1]-a[1]);
   const total=entries.reduce((sum,[,amount])=>sum+amount,0);
   return <p key={o.name}><strong>{o.name}</strong> could free up {money(total/12)}/month on average in year 1. Review {entries[0][0].toLowerCase()} first. Set a weekly limit for optional purchases and keep essentials covered.</p>;
  })}
  <p>Average monthly {surplus<0?'deficit':'surplus'} in year 1 · <strong>{money(Math.abs(surplus))}</strong>. {surplus<=0?'Review optional expenses and recurring charges before committing to investments.':'Keep essential bills and emergency cash accessible. Consider an automatic transfer after payday only if each month can support it.'}</p>
  {!p.goals.length&&<p>Add a savings goal under Assumptions and choose a projection long enough to include its deadline.</p>}
  {p.goals.map((g,i)=><section key={i}><h5>{g.name} · {money(g.target)} in {g.years} years</h5>
   <p>{g.shortfall>0?<>Projected gap <strong>{money(g.shortfall)}</strong>. To cover it, aim for an extra <strong>{money(Math.ceil(g.shortfall/(12*g.years)))}/month</strong> from the start, assuming no return on those extra savings. If that stretches your budget, compare a later deadline or smaller target.</>:'On track under these assumptions. Check whether a lower return or higher expenses would change that.'}</p>
   {p.budgetOptions?.slice(1).map(o=>{
    const point=o.years[g.years-1];
    return point&&<p key={o.name}>{o.name} · remaining gap {money(Math.max(0,g.target-point.balance))}</p>;
   })}
   <p>{g.years<=3?'For a near-term goal, compare accessible savings accounts and deposits that mature before the deadline. Check early withdrawal costs.':'For a longer horizon, compare deposits with diversified, low-cost funds. Consider market losses, fees and taxes. Move money needed soon into less volatile options as the deadline approaches.'}</p>
  </section>)}
  <p>Each goal uses the same balance independently. Do not count it twice. Returns can vary. These are planning examples. <a href="https://investor.sebi.gov.in/pdf/downloadable-documents/Financial%20Education%20Booklet%20-%20English.pdf" target="_blank" rel="noreferrer">SEBI financial education guide</a></p>
 </aside>;
}
