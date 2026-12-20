import {test,expect} from '@playwright/test';

test.use({timezoneId:'Asia/Kolkata'});
test('dashboard reminds privately across New Year and opens only the chosen day',async({page})=>{
 await page.clock.install({time:new Date('2026-12-31T18:25:00Z')});
 await page.addInitScript(()=>localStorage.setItem('myaaptha.web-session.metadata',JSON.stringify({expiresIn:3600,receivedAtEpochMs:Date.now(),expiresAtEpochMs:Date.now()+3600000})));
 const ranges:string[]=[],writes:string[]=[];
 const dates=[
  {key:'2',kind:'ANNIVERSARY',date:'2027-01-01',name:'Alex'},
  {key:'1',kind:'BIRTHDAY',date:'2026-12-31',name:'Robin'},
  {key:'3',kind:'REMEMBRANCE',date:'2027-01-02',name:'Sam'},
  {key:'4',kind:'OTHER',date:'2027-01-02',name:'Unrelated'},
 ];
 await page.route('**/api/**',async route=>{
  const request=route.request(),url=new URL(request.url()),path=url.pathname;
  let json:unknown=[];
  if(path==='/api/auth/me')json={id:1,username:'Member',role:'USER'};
  if(path==='/api/profile/me')json={firstName:'Member',photos:[]};
  if(path.includes('unread'))json={count:0};
  if(path==='/api/calendar/options')json={people:[],circles:[]};
  if(path.startsWith('/api/calendar/')&&request.method()!=='GET')writes.push(path);
  if(path==='/api/calendar/suggestions'){
   ranges.push(url.search);
   json=dates.filter(d=>d.date>=url.searchParams.get('from')!&&d.date<=url.searchParams.get('to')!);
  }
  await route.fulfill({json});
 });
 await page.goto('/dashboard');
 const panel=page.locator('details').filter({hasText:'Upcoming occasions'});
 await expect(panel.locator('summary')).toContainText('3 in the next 7 days');
 expect(ranges).toContain('?from=2026-12-31&to=2027-01-06');
 await expect(panel.getByText('Robin')).toBeHidden();
 await panel.locator('summary').click();
 await expect(panel.getByRole('listitem')).toHaveCount(3);
 await expect(panel.getByRole('link').first()).toContainText('Today');
 await expect(panel.getByRole('link',{name:/Alex/})).toContainText('Tomorrow');
 await page.clock.fastForward(360000);
 await expect(panel.locator('summary')).toContainText('2 in the next 7 days');
 await panel.locator('summary').click();
 await expect(panel.getByRole('link',{name:/Alex/})).toContainText('Today');
 await panel.getByRole('link',{name:/Sam/}).click();
 await expect(page).toHaveURL(/calendar\?day=2027-01-02/);
 await expect(page.locator('.calendar-agenda h2')).toHaveText('02-01-2027');
 await expect(page.locator('.calendar-suggestion h3')).toHaveText(['Sam','Unrelated']);
 expect(writes).toEqual([]);
});
