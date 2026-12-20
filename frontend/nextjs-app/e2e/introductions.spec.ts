import {test,expect} from '@playwright/test';

test('introductions are opt-in, hide contacts and wait for recipient approval',async({page})=>{
 await page.addInitScript(()=>localStorage.setItem('myaaptha.web-session.metadata',JSON.stringify({expiresIn:3600,receivedAtEpochMs:Date.now(),expiresAtEpochMs:Date.now()+3600000})));
 let enabled=false,accepted=false,requested=false,reads=0;
 const person={id:3,name:'Sam',email:'hidden@example.org',phoneNumber:'5557778888'};
 await page.route('**/api/**',async route=>{
  const req=route.request(),path=new URL(req.url()).pathname;
  let json:unknown=[];
  if(path==='/api/auth/me')json={id:1,username:'Member',role:'USER'};
  if(path==='/api/profile/me')json={photos:[]};
  if(path.includes('unread'))json={count:0};
  if(path==='/api/introductions/preference')enabled=req.postDataJSON().enabled;
  if(path==='/api/introductions/people'){
   reads++;
   json={paths:requested?[]:[{cursor:11,via:{id:2,name:'Asha'},person}],next:null};
  }
  if(path==='/api/introductions'&&req.method()==='POST'){
   expect(req.postDataJSON()).toEqual({personId:3,viaId:2,purpose:'Career guidance'});
   requested=true;
  }
  if(path==='/api/introductions/incoming/decision'){
   expect(req.postDataJSON()).toEqual({accept:true});accepted=true;
  }
  if(path==='/api/introductions')json={enabled,ready:true,invitations:requested?[
   {id:'outgoing',person,via:'Asha',purpose:'Career guidance',incoming:false,accepted:false},
   {id:'incoming',person:{id:4,name:'Alex'},via:'Asha',purpose:'Reconnect',incoming:true,accepted}
  ]:[]};
  await route.fulfill({json});
 });
 await page.goto('/introductions');
 const main=page.locator('main').filter({has:page.getByRole('heading',{name:'Introductions',exact:true})}).last();
 await expect(main.getByText('Enable introductions')).toBeVisible();
 expect(reads).toBe(0);
 await main.getByText('Enable introductions').click();
 await expect(main.getByText('Through Asha')).toBeVisible();
 await expect(main).not.toContainText('hidden@example.org');
 await expect(main).not.toContainText('5557778888');
 await main.getByRole('searchbox').fill('Asha');
 await main.getByText('Request chat').click();
 await main.getByLabel('Reason for introduction').selectOption('Career guidance');
 expect(requested).toBe(false);
 await main.getByText('Send request').click();
 await expect(main.getByText('Request sent',{exact:true})).toBeVisible();
 await expect(main.getByText('Open chat')).toHaveCount(0);
 await main.getByText('Accept chat').click();
 await expect(main.getByText('Open chat')).toHaveAttribute('href','/messages?person=4');
 await main.getByText('Turn off introductions').click();
 await expect(main.getByText('Enable introductions')).toBeVisible();
});
