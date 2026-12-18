'use client';
import {formatReportPeriod} from '../lib/date-display';
import {useState,type ReactNode} from 'react';
import type {Projection,ProjectionPoint} from '../lib/household-finance';

export default function BudgetOptions({projection,money,chart}:{
 projection:Projection;money:(amount:number)=>string;chart:(points:ProjectionPoint[])=>ReactNode;
}){
 const [choice,setChoice]=useState(0);
 const options=projection.budgetOptions ?? [];
 const selected=options[choice] ?? options[0];
 const rows=selected?.years ?? projection.years;
 const finalBalance=rows.at(-1)?.balance ?? 0;
 const baseline=options[0]?.years.at(-1)?.balance ?? finalBalance;
 return <section aria-label="Compare budget plans">
   <h4>Compare budget plans</h4>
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
     <tbody>{rows.map((row,index)=><tr key={row.period}><th scope="row">{selected&&`Year ${index+1} · `}{formatReportPeriod(row.period)}</th><td>{money(row.income)}</td><td>{money(row.spending)}</td><td>{money(row.net)}</td><td>{money(row.balance)}</td><td>{money(row.realBalance)}</td></tr>)}</tbody>
   </table></div>
 </section>;
}
