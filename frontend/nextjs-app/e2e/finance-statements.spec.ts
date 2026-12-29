import {test,expect,Page} from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import {precedingMonth} from '../app/finance/MonthlyReview';

test('monthly review compares recorded categories across years on request',async({page})=>{
 expect(precedingMonth('2026-01')).toBe('2025-12');
 expect(precedingMonth('2026-10')).toBe('2026-09');
 await mount(page);
 let reads=0,annualReads=0;
 await page.route('**/api/finance/reports?*',route=>{
  const params=new URL(route.request().url()).searchParams;
  const anchor=params.get('anchor'),prior=anchor==='2025-12';
  if(prior)reads++;
  if(anchor==='2025-01'){
   annualReads++;
   return route.fulfill({json:{anchor,zone:params.get('zone'),period:'MONTH',currency:annualReads===1?'USD':'INR',
    income:4000,spending:1800,net:2200,transfers:0,transactions:[],timeline:[],
    incomeCategories:{SALARY:3800,BONUS:200},categories:{FOOD:1800},to:'2025-02-01T00:00:00Z'}});
  }
  return route.fulfill({json:{anchor,zone:params.get('zone'),period:'MONTH',currency:'INR',income:5000,
   spending:prior?1500:1900,net:prior?3500:3100,transfers:0,transactions:[],timeline:[],incomeCategories:{SALARY:5000},
   categories:prior?{FOOD:1000,TRAVEL:500}:{FOOD:1100,HEALTH:800},to:'2099-02-01T00:00:00Z'}});
 });
 await page.goto('/finance');await page.getByRole('combobox',{name:'Report',exact:true}).selectOption('MONTH');
 await page.locator('input[type=month]').first().fill('2026-01');
 const panel=page.getByRole('region',{name:'Monthly review'});
 await expect(panel).toBeVisible();
 expect(reads).toBe(0);
 await panel.getByRole('button',{name:'Compare with previous month or last year'}).click();
 await expect(panel).toContainText('This period is incomplete');
 await expect(panel).toContainText(/HEALTH.*800\.00/);
 await expect(panel).toContainText(/400\.00 higher/);
 await panel.getByText('Compare spending by category').click();
 await expect(panel).toContainText(/TRAVEL.*500\.00 lower/);
 expect(reads).toBe(1);
 expect(annualReads).toBe(0);
 const comparison=panel.getByRole('combobox',{name:'Compare against'});
 await comparison.selectOption('year');
 await expect(panel.getByRole('alert')).toContainText('unavailable');
 await expect(panel.getByText('Compare spending by category')).toHaveCount(0);
 await panel.getByRole('button',{name:'Retry comparison'}).click();
 await panel.getByText('Compare income by category').click();
 await expect(panel).toContainText(/BONUS.*200\.00 lower/);
 await expect(panel).toContainText(/900\.00 higher/);
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);
 await comparison.selectOption('month');
 await expect(panel).toContainText(/400\.00 higher/);
 expect(annualReads).toBe(2);
 await panel.getByText('Close monthly review').click();
 await expect(panel.getByText('Compare spending by category')).toHaveCount(0);
});
async function mount(page:Page){
 await page.addInitScript(()=>localStorage.setItem('myaaptha.web-session.metadata',JSON.stringify({expiresIn:3600,receivedAtEpochMs:Date.now(),expiresAtEpochMs:Date.now()+3600000})));
 let committed:{account:string;rows:{category:string;sourceKey:string}[]}|undefined;let period='MONTH';
 const rows=[{line:2,sourceKey:'a'.repeat(64),amount:1000,direction:'INCOME',category:'SALARY',merchant:'Payroll',description:'Monthly salary',occurredAt:'2026-01-31T18:30:00Z',duplicate:false,issues:[]},{line:3,sourceKey:'b'.repeat(64),amount:50,direction:'EXPENSE',category:'CLOTHING',merchant:'Store',description:'Clothes and groceries',occurredAt:'2026-02-01T18:30:00Z',duplicate:false,issues:[]},{line:4,sourceKey:'c'.repeat(64),amount:100,direction:'EXPENSE',category:'GROCERIES',merchant:'Already saved',description:'Duplicate row',occurredAt:'2026-02-01T18:30:00Z',duplicate:true,issues:[]},{line:5,sourceKey:'d'.repeat(64),amount:10,direction:'EXPENSE',category:'OTHER',merchant:'Bad row',description:'Unreadable date',occurredAt:null,duplicate:false,issues:['Invalid date']}];
 await page.route('**/api/**',async route=>{const request=route.request(),url=new URL(request.url()),path=url.pathname;let value:unknown=[];
  if(path==='/api/auth/me')value={id:1,username:'Alex',role:'USER'};
  else if(path==='/api/settings/me')value={};else if(path.includes('unread'))value={count:0};
  else if(path==='/api/finance/reports'){period=url.searchParams.get('period')||'';value={period,anchor:'2026-02',zone:'Asia/Kolkata',currency:'INR',income:committed?1000:0,spending:committed?50:0,net:committed?950:0,transfers:200,categories:committed?{GROCERIES:50}:{},incomeCategories:committed?{SALARY:1000}:{},timeline:[{label:'2026-02',income:1000,spending:50,net:950}],transactions:committed?[{id:1,amount:50,direction:'EXPENSE',category:committed.rows[1].category,merchant:'Store',description:'Imported purchase',occurredAt:'2026-02-01T18:30:00Z',source:'IMPORT'}]:[]};}
  else if(path==='/api/finance/statements/preview')value={rows,warnings:['Review every row before saving.','INR only.'],currency:'INR'};
  else if(path==='/api/finance/statements/commit'){committed=request.postDataJSON();value={imported:2,duplicates:0};}
  else if(path==='/api/finance/reports/export'){await route.fulfill({contentType:'text/csv',headers:{'Content-Disposition':'attachment; filename="report.csv"'},body:'Date,Amount,Currency\n2026-02-01,50,INR\n'});return;}
  await route.fulfill({json:value});
 });return {committed:()=>committed,period:()=>period};
}
test('statement review excludes duplicates and invalid rows and saves corrected purposes',async({page},info)=>{
 const server=await mount(page);await page.goto('/finance');await page.getByRole('button',{name:'Upload statement',exact:true}).click();const pane=page.getByRole('dialog',{name:'Import bank statement'});await pane.getByLabel('Account label',{exact:true}).fill('Savings');await pane.getByLabel('Statement file',{exact:true}).setInputFiles({name:'bank.csv',mimeType:'text/csv',buffer:Buffer.from('Date,Description,Amount,Type\n01/02/2026,Salary,1000,CR\n')});await pane.getByRole('button',{name:'Review transactions',exact:true}).click();await expect(pane.getByText('2 selected',{exact:true})).toBeVisible();await expect(pane.getByLabel('Row 4',{exact:true})).toBeDisabled();await expect(pane.getByLabel('Row 5',{exact:true})).toBeDisabled();await pane.getByLabel('Category for row 3',{exact:true}).selectOption('GROCERIES');expect((await new AxeBuilder({page}).include('dialog').withTags(['wcag2a','wcag2aa']).analyze()).violations).toEqual([]);await page.screenshot({path:info.outputPath('statement-review.png'),fullPage:true});await pane.getByRole('button',{name:'Save selected transactions',exact:true}).click();await expect(pane.getByRole('status')).toHaveText('2 transactions saved; 0 duplicates skipped.');expect(server.committed()?.rows.map(row=>row.category)).toEqual(['SALARY','GROCERIES']);await pane.getByRole('button',{name:'Close',exact:true}).click();await expect(page.getByText('Imported purchase',{exact:true})).toBeVisible();expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);
});
test('quarterly and yearly reports and CSV export stay usable on both layouts',async({page},info)=>{
 const server=await mount(page);await page.goto('/finance');await expect.poll(()=>server.period()).toBe('YEAR');await expect(page.getByRole('button',{name:'Export CSV',exact:true})).toBeEnabled();await page.getByRole('combobox',{name:'Report',exact:true}).selectOption('QUARTER');await expect.poll(()=>server.period()).toBe('QUARTER');await page.getByRole('combobox',{name:'Report',exact:true}).selectOption('YEAR');await expect.poll(()=>server.period()).toBe('YEAR');await expect(page.getByText(/transfer movements excluded/)).toBeVisible();const download=page.waitForEvent('download');await page.getByRole('button',{name:'Export CSV',exact:true}).click();expect((await download).suggestedFilename()).toMatch(/myaaptha-year-.*\.csv/);await page.screenshot({path:info.outputPath('yearly-report.png'),fullPage:true});expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);
});
