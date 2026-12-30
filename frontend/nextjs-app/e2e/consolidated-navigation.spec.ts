import {test,expect,type Page} from '@playwright/test';
async function mount(page:Page,role='USER',verified=false,owner=false){
 let invited=false,complete=false;await page.addInitScript(()=>localStorage.setItem('myaaptha.web-session.metadata',JSON.stringify({expiresIn:3600,receivedAtEpochMs:Date.now(),expiresAtEpochMs:Date.now()+3600000})));
 await page.route('**/api/**',async route=>{const path=new URL(route.request().url()).pathname;let value:unknown=[];
 if(path==='/api/auth/me')value={id:1,username:'Owner',role};else if(path==='/api/settings/me')value={};else if(path.includes('unread'))value={count:0};
 else if(path==='/api/account/admin-enrollment')value={invited:true,phoneVerified:verified,admin:role==='ADMIN',username:'Owner',owner};
 else if(path==='/api/account/admin-enrollment/start')value={secret:'JBSWY3DPEHPK3PXP',account:'Owner',issuer:'MyAaptha'};
 else if(path==='/api/account/admin-enrollment/complete'){complete=true;value={message:'Enrollment complete'};}
 else if(path==='/api/admin/access')value=invited?[{userId:2,username:'New admin',email:'invite@example.org',role:'USER',phoneVerified:false,invitationStatus:'PENDING'}]:[];
 else if(path==='/api/admin/access/invite'){invited=true;value={};}
 else if(path.startsWith('/api/trust/'))value={people:[],hasNext:false};
 await route.fulfill({json:value});});return {complete:()=>complete};
}
test('seven main items keep the tree first and related pages inside their hubs',async({page})=>{
 test.setTimeout(90000);
 await mount(page);await page.goto('/relationship-tree');const aside=page.getByRole('complementary',{name:'Main navigation'});if((await page.getByRole('button',{name:'Toggle main menu'}).getAttribute('aria-expanded'))==='false')await page.getByRole('button',{name:'Toggle main menu'}).click();
 await expect(aside.locator('.workspace-nav-group')).toHaveCount(7);await expect(aside.locator('.workspace-nav-group').first()).toContainText('Relationship tree');
 for(const name of ['My posts','Followers','Following','Diary & memories','Launch board','Moderation'])await expect(aside.getByRole('link',{name,exact:true})).toHaveCount(0);
 await aside.getByRole('button',{name:'Expand Messages menu'}).click();await expect(aside.getByRole('link',{name:'My contacts',exact:true})).toBeVisible();await aside.getByRole('button',{name:'Collapse Messages menu'}).click();await expect(aside.getByRole('link',{name:'My contacts',exact:true})).toHaveCount(0);
 await aside.getByRole('link',{name:'Feed',exact:true}).click();await page.getByRole('navigation',{name:'Feed sections'}).getByRole('link',{name:'My posts',exact:true}).click();await expect(page.getByRole('navigation',{name:'My posts sections'}).getByRole('link',{name:'Followers',exact:true})).toBeVisible();await page.getByRole('navigation',{name:'My posts sections'}).getByRole('link',{name:'Followers',exact:true}).click();await expect(page).toHaveURL(/\/followers/);await expect(page.getByRole('navigation',{name:'Feed sections'}).getByRole('link',{name:'Diary & memories'})).toHaveAttribute('href','/feed');
});
test('admin can invite an existing user while launch board stays admin-only',async({page},info)=>{
 await mount(page,'ADMIN');await page.goto('/admin-access');const aside=page.getByRole('complementary',{name:'Main navigation'});if((await page.getByRole('button',{name:'Toggle main menu'}).getAttribute('aria-expanded'))==='false')await page.getByRole('button',{name:'Toggle main menu'}).click();await expect(aside.getByRole('link',{name:'Launch board',exact:true})).toBeVisible();await page.keyboard.press('Escape');
 await page.getByLabel('Username or email').fill('invite@example.org');await page.getByRole('button',{name:'Invite administrator',exact:true}).click();await expect(page.getByRole('status')).toContainText('Invitation saved');await expect(page.getByRole('region',{name:'Administrator accounts'})).toContainText('Awaiting setup');await page.screenshot({path:info.outputPath('administrators.png'),fullPage:true});
});
test('invited user must verify phone before authenticator setup',async({page})=>{
 await mount(page);await page.goto('/admin-enrollment');await expect(page.getByRole('heading',{name:'Verify your phone',exact:true})).toBeVisible();await expect(page.getByRole('button',{name:'Get setup key'})).toHaveCount(0);await expect(page.getByRole('link',{name:'Verify phone',exact:true})).toHaveAttribute('href','/verify-phone');
});
test('verified invitee confirms authenticator inside the app',async({page})=>{
 const state=await mount(page,'USER',true);await page.goto('/admin-enrollment');await page.getByRole('button',{name:'Get setup key',exact:true}).click();await expect(page.getByText('JBSWY3DPEHPK3PXP',{exact:true})).toBeVisible();await page.getByLabel('Authenticator code').fill('123456');await page.getByRole('button',{name:'Confirm and enable Admin'}).click();await expect.poll(()=>state.complete()).toBe(true);await expect(page.getByRole('heading',{name:'Authenticator confirmed'})).toBeVisible();
});

test('operator-approved owner can confirm authenticator without an SMS setup dependency',async({page})=>{
 const state=await mount(page,'USER',false,true);await page.goto('/admin-enrollment');
 await expect(page.locator('a[href="/admin-enrollment"]').filter({hasText:'Launch board setup'})).toHaveCount(1);
 await expect(page.getByRole('heading',{name:'Owner / Super Admin setup',exact:true})).toBeVisible();await expect(page.getByRole('link',{name:'Verify phone',exact:true})).toHaveCount(0);
 await page.getByRole('button',{name:'Get setup key',exact:true}).click();await page.getByLabel('Authenticator code').fill('123456');await page.getByRole('button',{name:'Confirm and enable owner access',exact:true}).click();await expect.poll(()=>state.complete()).toBe(true);await expect(page.getByRole('heading',{name:'Authenticator confirmed'})).toBeVisible();
});

for(const owner of [true,false])test('tree lab opens from the admin menu with owner access '+owner,async({page})=>{
 await mount(page,'ADMIN',true,owner);
 await page.goto('/admin-access');
 const menu=page.getByRole('button',{name:'Toggle main menu'});
 // Wait for the admin profile and mobile layout before reading the menu state.
 await expect(page.locator('#workspace-navigation a[href="/tree-lab"]')).toHaveCount(1);
 if(await menu.getAttribute('aria-expanded')==='false')await menu.click();
 const link=page.getByRole('link',{name:'Tree lab · 1 lakh+',exact:true});
 await expect(link).toHaveAttribute('href','/tree-lab');
 await link.click();
 await expect(page.getByRole('heading',{name:'Family tree lab'})).toBeVisible();
 await expect(page.getByLabel('Search all people')).toBeVisible();
 await expect(page.locator('a[href="/tree-lab"][aria-current="page"]')).toHaveCount(1);
 await expect(page.getByText(/Whole tree map/)).toContainText('1,11,023');
});
