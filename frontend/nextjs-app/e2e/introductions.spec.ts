import {test,expect} from '@playwright/test';

test('people search lets members request a connection without a mutual contact',async({page})=>{
 await page.addInitScript(()=>localStorage.setItem('myaaptha.web-session.metadata',JSON.stringify({expiresIn:3600,receivedAtEpochMs:Date.now(),expiresAtEpochMs:Date.now()+3600000})));
 const person={id:12,name:'Rao'};
 const sent:unknown[]=[];
 await page.route('**/api/**',async route=>{
  const req=route.request(),path=new URL(req.url()).pathname;
  let json:unknown=[];
  if(path==='/api/auth/me')json={id:1,username:'Member',role:'USER'};
  if(path==='/api/profile/me')json={photos:[]};
  if(path.includes('unread'))json={count:0};
  if(path==='/api/network/discover')json={people:[{person:{id:12,displayName:'Rao',accountStatus:'ACTIVE',identityType:'ACCOUNT'},
   alreadyConnected:false,reasons:[],sharedInterests:[],mutualConnections:[]}]};
  if(path==='/api/introductions/people')json={paths:[],next:null};
  if(path==='/api/introductions/candidate/12')json=person;
  if(path==='/api/introductions'){
   if(req.method()==='POST')sent.push(req.postDataJSON());
   json={enabled:true,network:true,ready:true,invitations:sent.length?[{id:'a',person,purpose:'Work question',accepted:false,incoming:false}]:[]};
  }
  await route.fulfill({json});
 });
 await page.goto('/discover?q=Rao');
 await page.getByRole('link',{name:'Connect',exact:true}).first().click();
 await page.waitForURL('**/introductions?connect=12',{timeout:45000});
 await expect(page.getByRole('heading',{name:'Connect with Rao'})).toBeVisible();
 expect(sent).toEqual([]);
 await page.getByRole('button',{name:'Send connection request'}).click();
 await expect(page.getByText('Request sent',{exact:true})).toBeVisible();
 expect(sent).toEqual([{personId:12,viaId:0,purpose:'Work question'}]);
});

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
   const focused=new URL(req.url()).searchParams.get('via')==='4';
   json={paths:focused?[{cursor:22,via:{id:4,name:'Alex'},person:{id:5,name:'Mira'},category:'Relative'}]:
    requested?[]:[{cursor:11,via:{id:2,name:'Asha'},person,category:'Friend'}],next:null};
  }
  if(path==='/api/introductions'&&req.method()==='POST'){
   expect(req.postDataJSON()).toEqual({personId:3,viaId:2,purpose:'Career guidance'});
   requested=true;
  }
  if(path==='/api/introductions/incoming/decision'){
   expect(req.postDataJSON()).toEqual({accept:true});accepted=true;
  }
  if(path==='/api/introductions')json={enabled,network:enabled,ready:true,invitations:requested?[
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
 await main.getByRole('button',{name:'Connect',exact:true}).click();
 await main.getByLabel('Reason for introduction').selectOption('Career guidance');
 expect(requested).toBe(false);
 await main.getByText('Send request').click();
 await expect(main.getByText('Request sent',{exact:true})).toBeVisible();
 await expect(main.getByRole('link',{name:'Message',exact:true})).toHaveCount(0);
 await main.getByText('Accept connection').click();
 await expect(main.getByRole('link',{name:'Message',exact:true})).toHaveAttribute('href','/messages?person=4');
 await main.getByText('View friends & relatives').click();
 await expect(main.getByText('Relative · Through Alex')).toBeVisible();
 await main.getByRole('button',{name:'Friends',exact:true}).click();
 await expect(main.getByText('Mira')).toHaveCount(0);
 await main.getByRole('button',{name:'Relatives',exact:true}).click();
 await expect(main.getByText('Mira')).toBeVisible();
 await main.getByText('Turn off introductions').click();
 await expect(main.getByText('Enable introductions')).toBeVisible();
});
