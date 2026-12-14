import {test,expect,type Page} from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

async function fixture(page:Page,occasion?:{date:string;recurrenceDate:string}){
 await page.clock.setFixedTime(new Date(`${occasion?.date??'2026-12-06'}T12:00:00Z`));
 page.setDefaultTimeout(15000);
 await page.addInitScript(()=>localStorage.setItem('myaaptha.web-session.metadata',JSON.stringify({expiresIn:3600,receivedAtEpochMs:Date.now(),expiresAtEpochMs:Date.now()+3600000})));
 let events:any[]=[];let invitations=0,greetings=0,conflict=false;let sentMessage='',sentDate='';
 const suggestion={key:'u2-birth',kind:'BIRTHDAY',name:'Anand',date:'2026-12-06',personId:2,message:'Happy birthday, Anand! Wishing you a wonderful year.',...occasion};
 await page.route('**/api/**',async route=>{
  const req=route.request(),url=new URL(req.url()),path=url.pathname,method=req.method();let value:unknown=[];
  if(path==='/api/auth/me')value={id:1,username:'Calendar tester',role:'USER'};
  else if(path==='/api/profile/me')value={firstName:'Calendar',photos:[]};
  else if(path==='/api/calendar/options')value={people:[{userId:2,name:'Anand'}],circles:[{id:8,name:'Family circle',members:4}]};
  else if(path==='/api/calendar/suggestions')value=[suggestion];
  else if(path==='/api/calendar/events'&&method==='GET')value=events;
  else if(path==='/api/calendar/events'&&method==='POST'){const input=req.postDataJSON();value={id:'new-event',version:0,ownerId:1,canEdit:true,response:'OWNER',data:input.data,dates:[input.data.date],responses:{}};events=[value];}
  else if(path==='/api/calendar/events/new-event'&&method==='PUT'){
   if(conflict)return route.fulfill({status:409,json:{message:'Event changed on another device. Reload it before saving; your draft has been kept.'}});
   const input=req.postDataJSON();value={...events[0],version:events[0].version+1,data:input.data};events=[value];
  }
  else if(path.endsWith('/invite')){invitations++;value={sent:3};}
  else if(path==='/api/calendar/greetings'){greetings++;({message:sentMessage,date:sentDate}=req.postDataJSON());value={sent:greetings===1,alreadySent:greetings>1};}
  else if(path.endsWith('/response')){const response=req.postDataJSON().response;events=events.map(e=>({...e,response}));value=events[0];}
  else if(path.includes('unread'))value={count:0};
  await route.fulfill({json:value});
 });
 return {get invitations(){return invitations;},get greetings(){return greetings;},get sentMessage(){return sentMessage;},get sentDate(){return sentDate;},set conflict(v:boolean){conflict=v;},set events(v:any[]){events=v;}};
}

test('calendar creates a meeting privately, invites explicitly and keeps conflicting edits',async({page})=>{
 const state=await fixture(page);await page.goto('/calendar');await expect(page.getByRole('heading',{name:'Calendar',exact:true})).toBeVisible();
 await page.getByRole('button',{name:'Add event',exact:true}).first().click();const dialog=page.getByRole('dialog',{name:'Add event',exact:true});
 await dialog.getByLabel('Event name',{exact:true}).fill('Family catch-up');await dialog.getByRole('combobox',{name:'Invite a person or circle',exact:true}).selectOption('c8');await dialog.getByRole('button',{name:'Save event',exact:true}).click();
 await expect(page.getByRole('heading',{name:'Family catch-up',exact:true})).toBeVisible();expect(state.invitations).toBe(0);
 await expect(page.locator('.calendar-when time')).toHaveText('06-12-2026');
 await page.getByRole('button',{name:'Send invitations',exact:true}).click();await expect(page.getByRole('status').filter({hasText:'3 invitations sent.'})).toHaveText('3 invitations sent.');expect(state.invitations).toBe(1);
 state.conflict=true;await page.getByRole('button',{name:'Edit',exact:true}).click();await page.getByLabel('Event name',{exact:true}).fill('Edited draft kept');await page.getByRole('button',{name:'Save event',exact:true}).click();
 await expect(page.getByRole('dialog').getByRole('alert')).toContainText('another device');await expect(page.getByLabel('Event name',{exact:true})).toHaveValue('Edited draft kept');
 await page.keyboard.press('Escape');await expect(page.getByRole('dialog')).toHaveCount(0);
 expect((await new AxeBuilder({page}).include('.calendar-page').withTags(['wcag2a','wcag2aa','wcag21aa']).analyze()).violations).toEqual([]);
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);
});

test('suggested occasions are reviewed, editable and never send automatically',async({page})=>{
 const state=await fixture(page);await page.goto('/calendar');await expect(page.getByRole('heading',{name:'Anand',exact:true})).toBeVisible();expect(state.greetings).toBe(0);
 await expect(page.locator('.calendar-suggestion time')).toHaveText('06-12-2026');
 await page.getByRole('button',{name:'Customize date',exact:true}).click();await expect(page.getByLabel('Repeat yearly',{exact:true})).toBeChecked();await page.getByLabel('Repeat yearly',{exact:true}).uncheck();await expect(page.getByLabel('Repeat yearly',{exact:true})).not.toBeChecked();await page.getByLabel('Repeat yearly',{exact:true}).check();
 await page.getByRole('button',{name:'Cancel',exact:true}).click();await page.getByRole('button',{name:'Review greeting',exact:true}).click();await page.getByRole('textbox',{name:'Message',exact:true}).fill('Anand, happy birthday from all of us!');
 expect(state.greetings).toBe(0);await page.getByRole('button',{name:'Send greeting',exact:true}).click();await expect(page.getByRole('status')).toHaveText('Greeting sent as a direct message.');expect(state.sentMessage).toBe('Anand, happy birthday from all of us!');
 expect(state.sentDate).toBe('2026-12-06');
 await page.getByRole('button',{name:'Review greeting',exact:true}).click();await page.getByRole('button',{name:'Send greeting',exact:true}).click();await expect(page.getByRole('status')).toContainText('already sent');
});

test('invited members can RSVP but cannot edit the organizer event',async({page})=>{
 const state=await fixture(page);state.events=[{id:'invited-event',version:2,ownerId:2,canEdit:false,response:'PENDING',data:{title:'Circle planning',kind:'MEETING',date:'2026-12-06',time:'10:00',durationMinutes:60,zone:'Asia/Kolkata',yearly:false,details:'',location:'',personId:null,circleId:8,sourceKey:null},dates:['2026-12-06'],responses:{PENDING:1}}];
 await page.goto('/calendar');await expect(page.getByRole('heading',{name:'Circle planning',exact:true})).toBeVisible();await expect(page.getByRole('button',{name:'Edit',exact:true})).toHaveCount(0);await page.getByRole('button',{name:'Going',exact:true}).click();await expect(page.getByRole('button',{name:'Going',exact:true})).toHaveAttribute('aria-pressed','true');
 await page.getByRole('button',{name:'Not going',exact:true}).click();await expect(page.getByRole('button',{name:'Voice meeting',exact:true})).toHaveCount(0);
});

test('customizing a leap-day suggestion preserves February 29',async({page})=>{
 await fixture(page,{date:'2027-02-28',recurrenceDate:'2000-02-29'});
 await page.goto('/calendar');
 await expect(page.locator('.calendar-suggestion time')).toHaveText('28-02-2027');
 await page.getByRole('button',{name:'Customize date',exact:true}).click();
 const editor=page.getByRole('dialog',{name:'Add event'});
 await expect(editor.getByLabel('Date',{exact:true})).toHaveValue('2000-02-29');
 await expect(editor.getByLabel('Repeat yearly',{exact:true})).toBeChecked();
});
