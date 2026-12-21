import {test,expect} from '@playwright/test';

test('gallery search stays local and filters multilingual titles, notes and file names',async({page})=>{
 await page.addInitScript(()=>localStorage.setItem('myaaptha.web-session.metadata',JSON.stringify({expiresIn:3600,receivedAtEpochMs:Date.now(),expiresAtEpochMs:Date.now()+3600000})));
 const requests:string[]=[];
 await page.route('**/api/**',async route=>{
  const request=route.request(),path=new URL(request.url()).pathname;
  requests.push(request.url()+' '+request.postData());
  let json:unknown=[];
  if(path==='/api/auth/me')json={id:1,username:'Robin',role:'USER'};
  if(path==='/api/profile/me')json={photos:[],gender:'OTHER'};
  if(path==='/api/settings/me')json={};
  if(path.includes('unread'))json={count:0};
  if(path==='/api/people/53/profile')json={displayName:'Sam',memories:[
   {id:1,title:'Goa trip',note:'పుట్టినరోజు',createdAt:'2026-12-20T12:00:00Z'},
   {id:2,title:'परिवार',note:'Family gathering',mediaName:'Sunday.pdf',createdAt:'2026-12-20T12:00:00Z'}]};
  await route.fulfill({json});
 });
 await page.goto('/people/53');
 await page.getByText('Memory gallery',{exact:true}).click();
 const input=page.getByRole('searchbox',{name:'Search memories'});
 for(const term of ['పుట్టినరోజు','परिवार','sunday.PDF',' FAMILY   gathering ']){
  await input.fill(term);
  await expect(page.locator('.memory-tile')).toHaveCount(1);
 }
 await input.fill('never-send-this-query');
 await expect(page.getByText(/No matching memories/)).toBeVisible();
 await page.locator('.memory-gallery-disclosure').getByText('Clear search').click();
 await expect(page.locator('.memory-tile')).toHaveCount(2);
 expect(requests.join(' ')).not.toContain('never-send-this-query');
 expect(page.url()).not.toContain('never-send-this-query');
});
