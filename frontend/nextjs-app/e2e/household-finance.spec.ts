import {test,expect,type Page} from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import type {HouseholdPlan,SavedPlan} from '../app/lib/household-finance';

async function mount(page:Page,review=false){
 let saved:SavedPlan[]=[];let failSave=false;let preview:HouseholdPlan|undefined;let owner=1;let delay=0;const keys:string[]=[];
 await page.addInitScript(()=>localStorage.setItem('myaaptha.web-session.metadata',JSON.stringify({expiresIn:3600,receivedAtEpochMs:Date.now(),expiresAtEpochMs:Date.now()+3600000})));
 await page.route('**/api/**',async route=>{
  const path=new URL(route.request().url()).pathname,method=route.request().method();let value:unknown=[];
  if(path==='/api/auth/me')value={id:owner,username:'Planner',role:'USER'};
  else if(path==='/api/finance/plans/people')value=[{relationshipId:10,name:'Child example',relationship:'Son',birthDate:'2015-05-01',suggestedSupportUntilAge:21}];
  else if(path==='/api/finance/plans'&&method==='GET')value=saved;
  else if((path==='/api/finance/plans'&&method==='POST')||(path==='/api/finance/plans/1'&&method==='PUT')){
   if(failSave){await route.fulfill({status:409,json:{message:'Plan changed on another device. Reload it before saving; your draft has been kept.'}});return;}
   const body=route.request().postDataJSON();if(body.clientRequestId)keys.push(body.clientRequestId);if(delay){const wait=delay;delay=0;await new Promise(resolve=>setTimeout(resolve,wait));}value={id:1,version:saved.length?saved[0].version+1:0,data:body.data,updatedAt:'2026-12-05T00:00:00Z'};saved=[value as SavedPlan];
  }else if(path==='/api/finance/plans/1'&&method==='DELETE'){saved=[];await route.fulfill({status:204});return;}
  else if(path==='/api/finance/plans/year-details')value=[{direction:'EXPENSE',name:'Home rent',category:'RENT',payments:12,first:'2027-01',last:'2027-12',total:48000}];
  else if(path==='/api/finance/plans/preview'){
   preview=route.request().postDataJSON();const point={period:'2027',income:120000,spending:48000,net:72000,balance:72000,realBalance:72000};
   const annual=Array.from({length:30},(_,index)=>({...point,period:String(2027+index),balance:72000*(index+1)}));
   const budgetOptions=[
    {name:'Current budget',action:'Review regular costs.',firstYearSavings:{},firstYearNet:72000,firstCashShortfall:null,years:annual},
    {name:'Small spending cuts',action:'Review flexible costs.',firstYearSavings:{TRAVEL:600},firstYearNet:72600,firstCashShortfall:null,years:annual.map((row,index)=>({...row,balance:row.balance+600*(index+1)}))}
   ];
   value={budgetOptions,months:[{...point,period:'2027-01'}],quarters:[{...point,period:'2027 Q1'}],years:[point,{...point,period:'2028',balance:144000,realBalance:140000}],horizons:[{years:5,income:600000,spending:240000,balance:360000,realBalance:360000}],scenarios:[{name:'Base',balance:360000,realBalance:360000},{name:'Cautious',balance:300000,realBalance:300000}],goals:[{name:'College',years:1,target:84000,balance:72000,shortfall:12000}],incomeCategories:{SALARY:120000},expenseCategories:{RENT:48000},firstYearIncome:120000,firstYearSpending:48000,insights:['First 12 months: cash surplus 72000 INR.'],notice:'Editable assumptions; actual transactions stay separate.'};
   if(review)Object.assign(value as object,{months:Array.from({length:24},(_,i)=>({
    period:String(2027+Math.floor(i/12))+'-'+String(i%12+1).padStart(2,'0'),
    income:10000,spending:i===1||i===12?13000:8000,net:i===1||i===12?-3000:2000,
    balance:i===1?-1000:2000,realBalance:0
   }))});
  }else if(path==='/api/finance/plans/export'){await route.fulfill({contentType:'text/csv',body:'Period,Currency,Income\r\n2027,INR,120000.00\r\n'});return;}
  else if(path==='/api/finance/reports')value={period:'MONTH',anchor:'2026-12',zone:'Asia/Kolkata',currency:'INR',income:0,spending:0,net:0,transfers:0,categories:{},incomeCategories:{},timeline:[],transactions:[]};
  await route.fulfill({json:value});
 });await page.goto('/finance');return {saved:()=>saved,preview:()=>preview,failSave:(v:boolean)=>{failSave=v;},setOwner:(v:number)=>{owner=v;},delayNextSave:(ms:number)=>{delay=ms;},keys:()=>keys};
}
async function addItem(page:Page,direction:'income'|'expense',name:string,amount:string){
 const planner=page.getByRole('region',{name:'Income, expenses & household planning'});
 await planner.getByRole('button',{name:direction==='income'?'+ Add income source':'+ Add expense',exact:true}).click();
 const dialog=page.getByRole('dialog',{name:direction==='income'?'Income source editor':'Expense editor'});
 await dialog.getByLabel('Name',{exact:true}).fill(name);await dialog.getByLabel('Amount at start date',{exact:true}).fill(amount);await dialog.getByLabel('Start date',{exact:true}).fill('2027-01-01');
 await dialog.getByRole('button',{name:'Add to plan',exact:true}).click();return planner;
}

import {parseDictation} from '../app/finance/finance-dictation';

test('dictation accepts Indian grouping and rejects conflicting frequencies and amounts',()=>{
 expect(parseDictation('ప్రతి మూడు నెలలకు స్కూల్ ఫీజు ౨౫,౦౦౦ రూపాయలు','EXPENSE')).toEqual({name:'స్కూల్ ఫీజు',amount:25000,frequency:'QUARTERLY',category:'EDUCATION'});
 expect(parseDictation('बीमा १२,००० रुपये सालाना।','EXPENSE')).toMatchObject({amount:12000,category:'INSURANCE',frequency:'YEARLY'});
 expect(parseDictation('एक बार बोनस ₹१,५०,०००.२५','INCOME')).toMatchObject({amount:150000.25,frequency:'ONCE'});
 for(const input of ['Rent 5000 monthly yearly','वेतन १०० २०० मासिक','అద్దె ౦ నెలకు','Rent 1,23 monthly','Rent -500 monthly','Rent 500']){
  expect(parseDictation(input,'EXPENSE')).toBeUndefined();
 }
});

for(const sample of [
 {locale:'te-IN',spoken:'నెలకు జీతం ౫౦,౦౦౦',name:'జీతం',amount:50000,category:'SALARY',income:true},
 {locale:'hi-IN',spoken:'घर का किराया १५००० हर महीने',name:'घर का किराया',amount:15000,category:'RENT',income:false}
]){
 test(sample.locale+' voice entry reviews the amount before saving',async({page})=>{
  await page.addInitScript(({locale,spoken})=>Object.defineProperty(window,'SpeechRecognition',{value:class {
   lang='';processLocally=false;
   onresult!:(e:unknown)=>void;onend!:()=>void;
   start(){if(!this.processLocally||this.lang!==locale)throw Error();this.onresult({results:[[{transcript:spoken}]]});this.onend();}
   abort(){}
  }}),sample);
  const state=await mount(page);
  await page.getByRole('button',{name:sample.income?'+ Add income source':'+ Add expense',exact:true}).click();
  const dialog=page.getByRole('dialog',{name:sample.income?'Income source editor':'Expense editor'});
  await dialog.getByText('Voice entry',{exact:true}).click();
  await dialog.getByLabel('Dictation language').selectOption(sample.locale);
  await dialog.getByText('Start microphone').click();
  await dialog.getByText('Fill for review').click();
  await expect(dialog.getByLabel('Amount at start date')).toHaveValue(String(sample.amount));
  expect(state.saved()).toHaveLength(0);
  await dialog.getByText('Add to plan',{exact:true}).click();
  await expect.poll(()=>state.saved()[0]?.data.items[0]).toMatchObject({name:sample.name,category:sample.category,frequency:'MONTHLY',amount:sample.amount});
 });
}

test('monthly alerts and emergency savings are temporary and respect the plan window',async({page})=>{
 const state=await mount(page,true);
 await page.getByRole('button',{name:'Calculate projections',exact:true}).click();
 const panel=page.getByRole('region',{name:'Monthly spending and emergency fund'});
 await expect(panel.getByRole('listitem')).toHaveCount(1);
 await expect(panel).toContainText(/Income gap .*3,000/);
 await expect(panel).toContainText(/Closing shortfall .*1,000/);
 await panel.getByLabel('Monthly spending limit').fill('8000');
 await expect(panel).toContainText(/Over limit by .*5,000/);
 await expect(panel.getByRole('listitem')).toHaveCount(1);
 await panel.getByLabel('Monthly spending limit').fill('7999');
 await expect(panel.getByRole('listitem')).toHaveCount(12);
 await panel.getByLabel('Monthly essentials').fill('5000');
 await panel.getByLabel('Emergency savings available').fill('3000');
 await expect(panel).toContainText(/1,000.* per month/);
 await expect(panel).toContainText('1 of the first 12 months');
 await panel.getByLabel('Months to build fund').selectOption('24');
 await expect(panel).toContainText('2 of the first 24 months');
 await panel.getByLabel('Months to cover').selectOption('6');
 await panel.getByLabel('Emergency savings available').fill('30000');
 await expect(panel).toContainText('cover this target');
 await panel.getByLabel('Emergency savings available').fill('-1');
 await expect(panel.getByRole('alert')).toBeVisible();
 expect(state.saved()).toHaveLength(0);
});

test('voice drafts require review and year details expand on demand',async({page})=>{
 await page.addInitScript(()=>Object.defineProperty(window,'SpeechRecognition',{value:class {
  processLocally=false;
  onresult!:(e:unknown)=>void;onend!:()=>void;
  start(){if(!this.processLocally)throw Error();this.onresult({results:[[{transcript:'Home rent 4,000 monthly'}]]});this.onend();}
  abort(){}
 }}));
 const state=await mount(page);
 await page.getByRole('button',{name:'+ Add expense',exact:true}).click();
 const dialog=page.getByRole('dialog',{name:'Expense editor'});
 await dialog.getByText('Voice entry',{exact:true}).click();
 await dialog.getByText('Start microphone').click();
 await dialog.getByText('Fill for review').click();
 await expect(dialog.getByLabel('Amount at start date')).toHaveValue('4000');
 expect(state.saved()).toHaveLength(0);
 await dialog.getByText('Add to plan',{exact:true}).click();
 await expect.poll(()=>state.saved()[0]?.data.items[0]?.name).toBe('Home rent');
 await page.getByRole('button',{name:'Calculate projections',exact:true}).click();
 const advice=page.getByRole('complementary',{name:'Savings and investment choices'});
 await expect(advice).toContainText(/extra .*1,000.*month/);
 await expect(advice).toContainText(/Review travel first/);
 const region=page.getByRole('region',{name:'Compare budget plans'});
 await region.getByRole('button',{name:'See more for year 1',exact:true}).click();
 await expect(region.getByText(/12 payments/)).toBeVisible();
 await region.getByRole('button',{name:'See less for year 1',exact:true}).click();
 await expect(region.getByText(/12 payments/)).toHaveCount(0);
});

test('income and expenses persist as plans, project and export independently of actual transactions',async({page},info)=>{
 const state=await mount(page);const planner=await addItem(page,'income','Monthly salary','10000');await addItem(page,'expense','Home rent','4000');
 await expect(planner.locator('.household-entry').filter({hasText:'Monthly salary'})).toContainText('from 01-01-2027');
 await planner.getByLabel('Plan starts',{exact:true}).fill('2027-01-01');await planner.getByRole('button',{name:'Save plan',exact:true}).click();
 await expect.poll(()=>state.saved()[0]?.data.items.length).toBe(2);await expect(planner.locator('.household-save-status')).toHaveText('All changes saved to your account.');expect(state.saved()[0].data.items.map(i=>i.direction)).toEqual(['INCOME','EXPENSE']);
 expect(state.saved()[0].data.items[0].startDate).toBe('2027-01-01');
 await page.reload();await expect(planner.getByText('Monthly salary',{exact:true})).toBeVisible();await expect(planner.getByText('Home rent',{exact:true})).toBeVisible();
 await planner.getByRole('combobox',{name:'Projection horizon',exact:true}).selectOption('5');await planner.getByRole('button',{name:'Calculate projections',exact:true}).click();await expect(planner.getByRole('heading',{name:'5-year outlook',exact:true})).toBeVisible();expect(state.preview()?.items[0].amount).toBe(10000);
 await expect(page.getByRole('heading',{name:'Transaction activity 0'})).toBeVisible();
 expect((await new AxeBuilder({page}).include('.household-planner').withTags(['wcag2a','wcag2aa','wcag21aa']).analyze()).violations).toEqual([]);
 const download=page.waitForEvent('download');await planner.getByRole('button',{name:'Export projection CSV',exact:true}).click();expect((await download).suggestedFilename()).toBe('household-projection.csv');
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBeTruthy();await page.screenshot({path:info.outputPath('household-planning.png'),fullPage:true});
});
test('relationship suggestions are reviewed and save conflicts retain the entered income',async({page})=>{
 const state=await mount(page);const planner=page.getByRole('region',{name:'Income, expenses & household planning'});
 await planner.getByText('Family & dependants',{exact:false}).click();await planner.getByText('Choose from relationships',{exact:true}).click();await planner.getByRole('button',{name:/Child example/}).click();
 const editor=page.getByRole('dialog',{name:'Dependant editor'});await expect(editor.getByLabel('Birth date',{exact:true})).toHaveValue('2015-05-01');await expect(editor.getByLabel('Support until age',{exact:true})).toHaveValue('21');await editor.getByLabel('School costs / month',{exact:true}).fill('2000');await editor.getByRole('button',{name:'Add to plan',exact:true}).click();
 await addItem(page,'income','Business income','20000');state.failSave(true);await planner.getByRole('button',{name:'Save plan',exact:true}).click();await expect(planner.getByRole('alert')).toContainText('Plan changed on another device');await expect(planner.getByText('Business income',{exact:true})).toBeVisible();
 state.failSave(false);await planner.getByRole('button',{name:'Save plan',exact:true}).click();await expect.poll(()=>state.saved()[0]?.data.dependants[0]?.relationshipId).toBe(10);expect(state.saved()[0].data.dependants[0].schoolMonthly).toBe(2000);
});


test('each completed entry autosaves without the final Save button and survives dashboard navigation',async({page})=>{
 const state=await mount(page);const planner=await addItem(page,'expense','Electricity bill','2500');
 await expect.poll(()=>state.saved()[0]?.data.items[0]?.name).toBe('Electricity bill');
 await expect(planner.locator('.household-save-status')).toHaveText('All changes saved to your account.');
 await page.goto('/dashboard');await page.goto('/finance');await expect(planner.getByText('Electricity bill',{exact:true})).toBeVisible();
 await planner.getByRole('button',{name:'Edit Electricity bill',exact:true}).click();const dialog=page.getByRole('dialog',{name:'Expense editor'});await dialog.getByLabel('Amount at start date',{exact:true}).fill('2700');await dialog.getByRole('button',{name:'Update entry',exact:true}).click();
 await expect.poll(()=>state.saved()[0]?.data.items[0]?.amount).toBe(2700);
 page.once('dialog',d=>d.accept());await planner.getByRole('button',{name:'Remove Electricity bill',exact:true}).click();await expect.poll(()=>state.saved()[0]?.data.items.length).toBe(0);
 await page.reload();await expect(planner.getByText('Electricity bill',{exact:true})).toHaveCount(0);
});

test('failed automatic saves retain a recoverable draft through reload and retry',async({page})=>{
 const state=await mount(page);state.failSave(true);const planner=await addItem(page,'expense','School fees','4500');
 await expect(planner.getByRole('alert')).toContainText('Your changes are kept in this tab.');
 expect(state.saved()).toHaveLength(0);page.on('dialog',d=>d.accept());await page.reload();
 await expect(planner.getByText('School fees',{exact:true})).toBeVisible();await expect(planner.getByRole('alert')).toContainText('Your changes are kept in this tab.');
 state.failSave(false);await planner.getByRole('button',{name:'Save plan',exact:true}).click();await expect.poll(()=>state.saved()[0]?.data.items[0]?.name).toBe('School fees');
 await expect(planner.locator('.household-save-status')).toHaveText('All changes saved to your account.');
 expect(await page.evaluate(()=>sessionStorage.getItem('myaaptha.finance.draft.1'))).toBeNull();
});

test('unfinished entry text is recovered in its editor after reload',async({page})=>{
 await mount(page);const planner=page.getByRole('region',{name:'Income, expenses & household planning'});await planner.getByRole('button',{name:'+ Add expense',exact:true}).click();
 const dialog=page.getByRole('dialog',{name:'Expense editor'});await dialog.getByLabel('Name',{exact:true}).fill('Draft grocery entry');await dialog.getByLabel('Amount at start date',{exact:true}).fill('1234');
 page.on('dialog',d=>d.accept());await page.reload();await expect(dialog).toBeVisible();await expect(dialog.getByLabel('Name',{exact:true})).toHaveValue('Draft grocery entry');await expect(dialog.getByLabel('Amount at start date',{exact:true})).toHaveValue('1234');
});


test('edits during a delayed save are serialized and the last entry wins without duplicate creation',async({page})=>{
 const state=await mount(page);state.delayNextSave(1500);const planner=await addItem(page,'expense','Groceries','1500');
 await expect(planner.locator('.household-save-status')).toHaveText(/Saving to your account/);
 await planner.getByLabel('Plan name',{exact:true}).fill('Latest household name');
 await expect.poll(()=>state.saved()[0]?.data.name).toBe('Latest household name');
 await expect(planner.locator('.household-save-status')).toHaveText('All changes saved to your account.');
 expect(state.keys()).toHaveLength(1);expect(state.keys()[0]).toMatch(/^[0-9a-f-]{36}$/);
 await page.reload();await expect(planner.getByLabel('Plan name',{exact:true})).toHaveValue('Latest household name');
});

test('a failed-save draft is visible only after verifying the same account',async({page})=>{
 const state=await mount(page);state.failSave(true);const planner=await addItem(page,'expense','Private fees','3000');await expect(planner.getByRole('alert')).toContainText('Your changes are kept in this tab.');
 page.on('dialog',d=>d.accept());state.setOwner(2);await page.reload();await expect(planner.getByRole('button',{name:'+ Add expense',exact:true})).toBeEnabled();await expect(planner.getByText('Private fees',{exact:true})).toHaveCount(0);
 state.setOwner(1);await page.reload();await expect(planner.getByText('Private fees',{exact:true})).toBeVisible();
});


test('clicking Dashboard immediately after adding an expense waits for its account save',async({page})=>{
 const state=await mount(page);state.delayNextSave(3000);await addItem(page,'expense','Immediate navigation bill','765');
 if((page.viewportSize()?.width||1440)<900)await page.getByRole('button',{name:'Toggle main menu',exact:true}).click();
 await page.getByRole('link',{name:'Dashboard',exact:true}).click();await expect(page).toHaveURL(/\/dashboard$/);
 expect(state.saved()[0]?.data.items[0]?.name).toBe('Immediate navigation bill');
 await page.goto('/finance');await expect(page.getByText('Immediate navigation bill',{exact:true})).toBeVisible();
});

test('budget comparison shows all 30 years and previews a different cash outlook without saving',async({page})=>{
 const server=await mount(page);
 await page.getByRole('button',{name:'Calculate projections',exact:true}).click();
 const comparison=page.getByRole('region',{name:'Compare budget plans'});
 const table=comparison.getByRole('table');
 await expect(table.getByRole('row')).toHaveCount(31);
 await expect(table.getByRole('rowheader',{name:/Year 30.*2056/})).toBeVisible();
 const previous=await table.getByRole('row').last().innerText();
 await comparison.getByRole('combobox',{name:'Plan',exact:true}).selectOption('1');
 await expect(table).toHaveAccessibleName(/Small spending cuts/);
 await expect(table.getByRole('row').last()).not.toHaveText(previous);
 await expect(comparison.getByText(/TRAVEL.*less spending/)).toBeVisible();
 expect(server.saved()).toHaveLength(0);
});

test('calendar projections align to January without moving dated items',async({page})=>{
 const state=await mount(page);
 const planner=await addItem(page,'income','Monthly salary','10000');
 await planner.getByLabel('Plan starts',{exact:true}).fill('2027-06-14');
 await planner.getByRole('button',{name:'Calculate projections'}).click();
 await expect.poll(()=>state.preview()?.startDate).toBe('2027-01-01');
 await planner.locator('.household-summary').getByRole('button',{name:'Investment suggestions'}).click();
 await expect(planner.locator('.household-summary')).toContainText('Projected surplus');
});
