import {test,expect} from '@playwright/test';
for(const explicitFamily of [false,true])test(`incoming wife sees shared trees inside Family tree (${explicitFamily?'explicit view':'default view'})`,async({page},info)=>{
 await page.addInitScript(()=>{Object.assign(window,{SpeechRecognition:class {
  onresult?:(e:unknown)=>void;
  start(){this.onresult?.({results:[[{transcript:'Reset zoom'}]]});}
  abort(){}
 }});});
 await page.addInitScript(()=>localStorage.setItem('myaaptha.web-session.metadata',JSON.stringify({expiresIn:3600,receivedAtEpochMs:Date.now(),expiresAtEpochMs:Date.now()+3600000})));
 await page.addInitScript(()=>{localStorage.setItem('myaaptha-network-view','saved');localStorage.setItem('myaaptha-network-view:5','chain');localStorage.setItem('myaaptha-network-view:88','tree');});
 const owner={id:5,displayName:'Tree owner',gender:'MALE',accountStatus:'ACTIVE',identityType:'ACCOUNT'};
 const wife={id:88,displayName:'Partner',gender:'FEMALE',accountStatus:'ACTIVE',identityType:'ACCOUNT'};
 let writes=0;
 await page.route('**/api/**',async route=>{const path=new URL(route.request().url()).pathname;if(route.request().method()!=='GET'&&!path.includes('heartbeat'))writes++;let data:unknown=[];
 if(path==='/api/auth/me')data={id:88,username:'Partner',role:'USER'};
 else if(path==='/api/profile/me')data={firstName:'Partner',gender:'FEMALE',photos:[]};
 else if(path==='/api/settings/me')data={};else if(path.includes('unread'))data={count:0};
 else if(path==='/api/network/shared-trees')data={items:[{owner,audience:'RELATIVES',people:1}],nextCursor:null};
 else if(path==='/api/network/shared-trees/5')data={owner,audience:'RELATIVES',readOnly:true,nodes:[{relationshipId:1,person:{...wife,accountStatus:explicitFamily?'INVITED':'MANAGED',identityType:explicitFamily?'ACCOUNT':'MANAGED'},relationship:'Wife',visibilityScope:'FRIENDS_RELATIVES',anchorId:5,anchorVisible:true,coParentId:null}],edges:[{from:5,to:88,kind:'PARTNER'}]};
 await route.fulfill({json:data});});
 await page.goto(explicitFamily?'/relationship-tree?view=tree':'/relationship-tree');await expect(page.getByRole('button',{name:'Family tree',exact:true})).toHaveAttribute('aria-pressed','true');const shared=page.getByRole('region',{name:'Shared relationship trees'});
 await expect(shared).toBeVisible();await expect(shared.getByRole('button',{name:/Tree owner.*shared people/})).toHaveAttribute('aria-expanded','false');
 await shared.getByRole('button',{name:/Tree owner.*shared people/}).click();await shared.getByRole('button',{name:'View Partner',exact:true}).click();
 await shared.getByText('Voice search',{exact:true}).click();
 await shared.getByRole('button',{name:'Speak to search'}).click();
 await expect(shared.getByRole('slider',{name:/Zoom/})).toHaveValue('1');
 await shared.getByText('Voice search',{exact:true}).click();
 const pending=shared.locator('.pending-tree-members');
 await expect(pending).toHaveCount(explicitFamily?1:0);
 if(explicitFamily){
   await pending.locator('summary').click();
   await expect(pending.locator('summary')).toHaveText('Not joined yet (1)');
   await pending.getByRole('button',{name:'Partner (Wife)',exact:true}).click();
 }
 await expect(shared.locator('[data-invite-pending="true"]')).toHaveCount(explicitFamily?1:0);
 await expect(shared.locator('aside')).toContainText(explicitFamily?'Not joined yet':'Managed profile');
 await expect(shared.locator('aside')).toContainText('Contact details are private');await expect(shared.getByRole('button',{name:'Edit person'})).toHaveCount(0);expect(writes).toBe(0);
 await page.screenshot({path:info.outputPath('shared-partner-tree.png'),fullPage:true});
});
test('already joined contact receives welcoming sign-in route only after code proof',async({page})=>{
 await page.route('**/api/**',async route=>{const path=new URL(route.request().url()).pathname;await route.fulfill({json:path.endsWith('/policy')?{enabled:true,email:true,sms:false,smsPurposes:[]}:path.endsWith('/start')?{challengeId:'11111111-1111-1111-1111-111111111111'}:{action:'SIGN_IN',setupTicket:null,savedConnection:false}});});
 await page.goto('/verify-access?purpose=REGISTER');await expect(page.getByRole('button',{name:'Send verification code'})).toBeEnabled();await page.getByLabel('Email address',{exact:true}).fill('member@example.test');await page.getByRole('button',{name:'Send verification code'}).click();await expect(page.getByLabel('Username',{exact:true})).toHaveCount(0);await page.getByLabel('Verification code',{exact:true}).fill('123456');await page.getByRole('button',{name:'Verify and continue'}).click();await expect(page.getByRole('status')).toContainText('Welcome back');await expect(page.getByRole('link',{name:'Password sign-in'})).toBeVisible();
});
test('empty Family tree shows a sharing error and allows retry instead of silently hiding trees',async({page})=>{
 let attempts=0;
 await page.addInitScript(()=>localStorage.setItem('myaaptha.web-session.metadata',JSON.stringify({expiresIn:3600,receivedAtEpochMs:Date.now(),expiresAtEpochMs:Date.now()+3600000})));
 await page.route('**/api/**',async route=>{const path=new URL(route.request().url()).pathname;
  if(path==='/api/auth/me')return route.fulfill({json:{id:88,username:'Partner',role:'USER'}});
  if(path==='/api/profile/me')return route.fulfill({json:{firstName:'Partner',photos:[]}});
  if(path==='/api/network/shared-trees')return ++attempts===1?route.fulfill({status:503,json:{message:'Sharing service unavailable'}}):route.fulfill({json:{items:[{owner:{id:5,displayName:'Tree owner'},audience:'RELATIVES',people:29}],nextCursor:null}});
  return route.fulfill({json:path.includes('unread')?{count:0}:[]});
 });
 await page.goto('/relationship-tree?view=tree');const shared=page.getByRole('region',{name:'Shared relationship trees'});
 await expect(shared.getByRole('alert')).toContainText('Sharing service unavailable');await shared.getByRole('button',{name:'Refresh',exact:true}).click();await expect(shared.getByRole('button',{name:/Tree owner.*29 shared people/})).toBeVisible();
});
