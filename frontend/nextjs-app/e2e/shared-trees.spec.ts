import {test,expect} from '@playwright/test';
test('incoming wife connection opens shared trees; visible people show read-only details',async({page},info)=>{
 await page.addInitScript(()=>localStorage.setItem('myaaptha.web-session.metadata',JSON.stringify({expiresIn:3600,receivedAtEpochMs:Date.now(),expiresAtEpochMs:Date.now()+3600000})));
 const owner={id:5,displayName:'Tree owner',gender:'MALE',accountStatus:'ACTIVE',identityType:'ACCOUNT'};
 const wife={id:88,displayName:'Partner',gender:'FEMALE',accountStatus:'ACTIVE',identityType:'ACCOUNT'};
 let writes=0;
 await page.route('**/api/**',async route=>{const path=new URL(route.request().url()).pathname;if(route.request().method()!=='GET'&&!path.includes('heartbeat'))writes++;let data:unknown=[];
 if(path==='/api/auth/me')data={id:88,username:'Partner',role:'USER'};
 else if(path==='/api/profile/me')data={firstName:'Partner',gender:'FEMALE',photos:[]};
 else if(path==='/api/settings/me')data={};else if(path.includes('unread'))data={count:0};
 else if(path==='/api/network/shared-trees')data={items:[{owner,audience:'RELATIVES',people:1}],nextCursor:null};
 else if(path==='/api/network/shared-trees/5')data={owner,audience:'RELATIVES',readOnly:true,nodes:[{relationshipId:1,person:wife,relationship:'Wife',visibilityScope:'FRIENDS_RELATIVES',anchorId:5,anchorVisible:true,coParentId:null}],edges:[{from:5,to:88,kind:'PARTNER'}]};
 await route.fulfill({json:data});});
 await page.goto('/relationship-tree');const shared=page.getByRole('region',{name:'Shared relationship trees'});
 await expect(shared).toBeVisible();await expect(shared.getByRole('button',{name:/Tree owner.*shared people/})).toHaveAttribute('aria-expanded','false');
 await shared.getByRole('button',{name:/Tree owner.*shared people/}).click();await shared.getByRole('button',{name:'View Partner',exact:true}).click();
 await expect(shared.locator('aside')).toContainText('Contact details are private');await expect(shared.getByRole('button',{name:'Edit person'})).toHaveCount(0);expect(writes).toBe(0);
 await page.screenshot({path:info.outputPath('shared-partner-tree.png'),fullPage:true});
});
test('already joined contact receives welcoming sign-in route only after code proof',async({page})=>{
 await page.route('**/api/**',async route=>{const path=new URL(route.request().url()).pathname;await route.fulfill({json:path.endsWith('/policy')?{enabled:true,email:true,sms:false,smsPurposes:[]}:path.endsWith('/start')?{challengeId:'11111111-1111-1111-1111-111111111111'}:{action:'SIGN_IN',setupTicket:null,savedConnection:false}});});
 await page.goto('/verify-access?purpose=REGISTER');await expect(page.getByRole('button',{name:'Send verification code'})).toBeEnabled();await page.getByLabel('Email address',{exact:true}).fill('member@example.test');await page.getByRole('button',{name:'Send verification code'}).click();await expect(page.getByLabel('Username',{exact:true})).toHaveCount(0);await page.getByLabel('Verification code',{exact:true}).fill('123456');await page.getByRole('button',{name:'Verify and continue'}).click();await expect(page.getByRole('status')).toContainText('Welcome back');await expect(page.getByRole('link',{name:'Password sign-in'})).toBeVisible();
});
