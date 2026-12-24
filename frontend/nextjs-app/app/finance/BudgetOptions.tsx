'use client';
import {YearRow} from './PlanGuidance';
import {useState,type ReactNode} from 'react';
import type {HouseholdPlan,Projection,ProjectionPoint} from '../lib/household-finance';

export default function BudgetOptions({plan,projection,money,chart}:{
 plan:HouseholdPlan;
 projection:Projection;money:(amount:number)=>string;chart:(points:ProjectionPoint[])=>ReactNode;
}){
 const [choice,setChoice]=useState(0);
 const options=projection.budgetOptions ?? [];
 const selected=options[choice] ?? options[0];
 const rows=selected?.years ?? projection.years;
 const finalBalance=rows.at(-1)?.balance ?? 0;
 const baseline=options[0]?.years.at(-1)?.balance ?? finalBalance;
 return <section aria-label="Compare budget plans">
   <h4>Compare budget plans</h4><p>Each plan year covers 12 months from the plan start month. Later starts, end dates and one-time payments affect individual totals.</p>
   {options.length>0&&<label>Plan <select value={choice} onChange={event=>setChoice(Number(event.target.value))}>
     {options.map((option,index)=><option key={option.name} value={index}>{option.name} · {money(option.years.at(-1)?.balance ?? 0)} ending cash</option>)}
   </select></label>}
   {selected&&<>
     <p>{selected.action}</p>
     <p>First-year surplus or deficit <strong>{money(selected.firstYearNet)}</strong> · Ending cash difference from current budget <strong>{money(finalBalance-baseline)}</strong></p>
     <p>{selected.firstCashShortfall?`First projected cash shortfall in ${selected.firstCashShortfall}.`:'Cash stays nonnegative throughout this projection.'}</p>
     {Object.keys(selected.firstYearSavings).length>0&&<ul>{Object.entries(selected.firstYearSavings).map(([category,amount])=><li key={category}>{category} · {money(amount)} less spending in year 1</li>)}</ul>}
     <p>Review projected shortfalls first. Once income covers spending, consider setting aside part of the surplus for emergencies and upcoming family goals. Selecting an option previews its assumptions.</p>
   </>}
   {chart(rows)}
   <div className="household-table-wrap" tabIndex={0}><table>
     <caption>Year-by-year cash outlook · {selected?.name ?? 'Current budget'}</caption>
     <thead><tr><th>Year</th><th>Income</th><th>Expenses</th><th>Surplus or deficit</th><th>Ending cash</th><th>Inflation-adjusted cash</th></tr></thead>
     <tbody>{rows.map((row,index)=><YearRow key={choice+"-"+row.period} row={row} plan={plan} option={selected?.name} index={index} money={money}/>)}</tbody>
   </table></div>
 </section>;
}
