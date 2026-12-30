import {test,expect,type Page} from '@playwright/test';
async function mock(page:Page,savedConnection=true){
 const requests:{path:string;body:Record<string,unknown>}[]=[];
 await page.route('**/api/**',async route=>{const path=new URL(route.request().url()).pathname;
  if(route.request().method()==='POST')requests.push({path,body:route.request().postDataJSON()});
  if(path==='/api/auth/otp/policy')return route.fulfill({json:{enabled:true,email:true,sms:true,smsPurposes:['REGISTER','LOGIN','RECOVER','VERIFY'],expiryMinutes:10}});
  if(path==='/api/auth/security-policy')return route.fulfill({json:{phoneVerificationRequired:false,verifiedAccessEnabled:true}});
  if(path.endsWith('/start'))return route.fulfill({json:{challengeId:'11111111-1111-1111-1111-111111111111'}});
  if(path==='/api/web-auth/otp-login')return route.fulfill({json:{expiresIn:900}});
  if(path.endsWith('/registration-route'))return route.fulfill({json:{action:'SETUP',setupTicket:'22222222-2222-2222-2222-222222222222',savedConnection}});
  if(path.endsWith('/registration-setup'))return route.fulfill({json:{userId:88}});
  if(path.endsWith('/register'))return route.fulfill({json:{userId:88}});
  if(path.endsWith('/recover')||path.endsWith('/complete'))return route.fulfill({status:204,body:''});
  if(path==='/api/auth/me')return route.fulfill({json:{id:5,username:'Member',role:'USER'}});
  if(path.includes('unread'))return route.fulfill({json:{count:0}});
  return route.fulfill({json:[]});
 });return requests;
}
for(const saved of [true,false])test('email registration clears credentials and explains next steps, saved connection '+saved,async({page})=>{
 const requests=await mock(page,saved);await page.goto('/verify-access?purpose=REGISTER');await expect(page.getByRole('heading',{name:'Create your account'})).toBeVisible();await expect(page.getByRole('button',{name:'Send verification code'})).toBeEnabled();
 await page.getByLabel('Email address',{exact:true}).fill('member@example.test');await page.getByRole('button',{name:'Send verification code'}).click();
 await page.getByLabel('Verification code',{exact:true}).fill('123456');await expect(page.getByLabel('Username',{exact:true})).toHaveCount(0);await page.getByRole('button',{name:'Verify and continue'}).click();await expect(page.getByRole('status')).toContainText(saved?'have not joined':'Contact verified');await page.getByLabel('Username',{exact:true}).fill('new_member');await page.getByLabel('Choose a password').fill('NewPassword123');
 await page.getByRole('button',{name:'Create my account'}).click();await expect(page.getByRole('status')).toContainText('Account ready');await expect(page.getByRole('status')).toContainText(saved?'Shared trees':'start your tree');
 expect(requests.find(r=>r.path.endsWith('/registration-setup'))?.body).toMatchObject({username:'new_member',setupTicket:'22222222-2222-2222-2222-222222222222'});await expect(page.getByLabel('Choose a password')).toHaveCount(0);
 await expect(page.getByRole('link',{name:'Password sign-in'})).toHaveAttribute('href',saved?'/auth?after=shared':'/auth');
 await page.getByRole('button',{name:'Send a sign-in code to the same email'}).click();
 await expect(page.getByLabel('Verification code',{exact:true})).toHaveValue('');
 expect(requests.filter(r=>r.path.endsWith('/start')).at(-1)?.body).toMatchObject({purpose:'LOGIN',channel:'EMAIL',destination:'member@example.test'});
 await page.getByLabel('Verification code',{exact:true}).fill('654321');
 await page.getByRole('button',{name:'Verify and continue'}).click();
 await expect(page).toHaveURL(saved?/\/relationship-tree\?view=shared/:/\/dashboard/,{timeout:30000});
});
for(const shared of [true,false])test('password sign-in uses only a fixed return destination '+shared,async({page})=>{
 await mock(page);
 await page.route('**/api/web-auth/login',route=>route.fulfill({json:{expiresIn:900}}));
 await page.goto('/auth?after='+(shared?'shared':'https://outside.invalid'));
 await page.getByPlaceholder('Username or mobile number').fill('new_member');
 const field=page.getByPlaceholder('Enter your password');
 await expect(field).toHaveAttribute('type','password');
 await page.getByLabel('Show password').check();
 await expect(field).toHaveAttribute('type','text');
 await page.getByLabel('Show password').uncheck();
 await expect(field).toHaveAttribute('type','password');
 await page.getByPlaceholder('Enter your password').fill('TestPassword123');
 await page.locator('form button[type=submit]').click();
 await expect(page).toHaveURL(shared?/\/relationship-tree\?view=shared/:/\/dashboard/,{timeout:30000});
});
test('voice menu ignores digits and navigates without sending a code',async({page})=>{
 const requests=await mock(page);
 await page.addInitScript(()=>{
  Object.assign(window,{SpeechRecognition:class {
   onresult?: (e:unknown)=>void;
   start(){this.onresult?.({results:[[{transcript:document.body.dataset.command||'123456'}]]});}
   abort(){}
  }});
 });
 await page.goto('/auth');
 await page.getByText('Voice shortcuts',{exact:true}).click();
 await page.getByRole('button',{name:'Speak a menu choice'}).click();
 await expect(page.getByText(/Please say one/)).toBeVisible();
 await expect(page.locator('input[type=password]')).toHaveValue('');
 await page.getByLabel('Voice language').selectOption('hi-IN');
 await page.evaluate(()=>{document.body.dataset.command='खाता बनाएं';});
 await page.getByRole('button',{name:'Speak a menu choice'}).click();
 await expect(page).toHaveURL(/verify-access\?purpose=REGISTER/,{timeout:30000});
 expect(requests).toEqual([]);
});
test('code login creates the normal browser session and opens dashboard',async({page})=>{
 await mock(page);await page.goto('/verify-access');await expect(page.getByRole('button',{name:'Send verification code'})).toBeEnabled();await page.getByLabel('Email address',{exact:true}).fill('member@example.test');await page.getByRole('button',{name:'Send verification code'}).click();await page.getByLabel('Verification code',{exact:true}).fill('123456');await page.getByRole('button',{name:'Verify and continue'}).click();await expect(page).toHaveURL(/\/dashboard/,{timeout:30000});
 const keys=await page.evaluate(()=>Object.keys(localStorage));expect(keys).toContain('myaaptha.web-session.metadata');expect(await page.evaluate(()=>localStorage.getItem('myaaptha.web-session.metadata'))).not.toContain('accessToken');
});
test('SMS password recovery keeps its purpose and uses country-code number',async({page})=>{
 const requests=await mock(page);await page.goto('/verify-access?purpose=RECOVER');await expect(page.getByRole('heading',{name:'Reset password'})).toBeVisible();await page.getByLabel('Send code by').selectOption('SMS');await page.getByRole('textbox',{name:'Mobile number',exact:true}).fill('9876543210');await page.getByRole('button',{name:'Send verification code'}).click();
 await page.getByLabel('Verification code',{exact:true}).fill('123456');await page.getByLabel('New password').fill('Replacement123');await page.getByRole('button',{name:'Verify and continue'}).click();await expect(page.getByRole('status')).toContainText('Password updated');await expect(page.getByRole('link',{name:'Sign in with your new password'})).toHaveAttribute('href','/auth');expect(requests.find(r=>r.path.endsWith('/start'))?.body).toMatchObject({channel:'SMS',purpose:'RECOVER',destination:'+919876543210'});
});
test('contact verification never allows entering somebody else recipient',async({page})=>{
 const requests=await mock(page);await page.addInitScript(()=>localStorage.setItem('myaaptha.web-session.metadata',JSON.stringify({expiresIn:3600,receivedAtEpochMs:Date.now(),expiresAtEpochMs:Date.now()+3600000})));
 await page.goto('/verify-contact');await expect(page.getByRole('button',{name:'Send verification code'})).toBeEnabled();await expect(page.getByLabel('Email address',{exact:true})).toHaveCount(0);await page.getByRole('button',{name:'Send verification code'}).click();await page.getByLabel('Verification code',{exact:true}).fill('123456');await page.getByRole('button',{name:'Verify and continue'}).click();await expect(page.getByRole('status')).toContainText('Contact verified');expect(requests.find(r=>r.path.includes('contact-verification/start'))?.body).toEqual({channel:'EMAIL'});
});
test('existing forgot-password URL offers the new verification flow',async({page})=>{
 await mock(page);await page.goto('/recover-account');await expect(page.getByRole('heading',{name:'Reset password'})).toBeVisible();await expect(page.getByLabel('Send code by')).toBeVisible();await expect(page.getByRole('button',{name:'Send verification code'})).toBeEnabled();
});

test('invitation voice shortcut keeps shared trees through code sign-in',async({page})=>{
 const requests=await mock(page);
 await page.addInitScript(()=>{Object.assign(window,{SpeechRecognition:class{
  onresult?:(event:unknown)=>void;
  start(){this.onresult?.({results:[[{transcript:'Open shared trees.'}]]});}
  abort(){}
 }});});
 await page.goto('/auth');
 await page.getByText('Voice shortcuts',{exact:true}).click();
 await page.getByRole('button',{name:'Speak a menu choice'}).click();
 await expect(page.getByText(/Shared trees will open/)).toBeVisible();
 await expect(page.getByRole('link',{name:/Invited or new/})).toHaveAttribute('href','/verify-access?purpose=REGISTER&after=shared');
 await page.getByRole('link',{name:'Sign in with SMS or email'}).click();
 await expect(page.getByRole('link',{name:'Password sign-in'})).toHaveAttribute('href','/auth?after=shared');
 expect(requests).toEqual([]);
 await page.getByLabel('Email address',{exact:true}).fill('member@example.test');
 await page.getByRole('button',{name:'Send verification code'}).click();
 await page.getByLabel('Verification code',{exact:true}).fill('123456');
 await page.getByRole('button',{name:'Verify and continue'}).click();
 await expect(page).toHaveURL(/\/relationship-tree\?view=shared/,{timeout:30000});
});
