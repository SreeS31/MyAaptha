import {test,expect,type Page} from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import {androidRelease} from '../app/lib/mobile-download';

test('Android download and QR page are public, shareable and accessible',async({page},info)=>{
 await page.addInitScript(()=>Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:async(text:string)=>{(window as unknown as {downloadCopied:string}).downloadCopied=text;}}}));
 await page.goto('/download');
 await expect(page.getByText(`Build ${androidRelease.versionCode}`,{exact:true})).toBeVisible();
 await expect(page.getByRole('heading',{name:'Your MyAaptha, on your phone.',exact:true})).toBeVisible();
 await expect(page.getByRole('complementary',{name:'Main navigation'})).toHaveCount(0);
 await expect(page.getByRole('link',{name:'Download Android APK',exact:false})).toHaveAttribute('href',androidRelease.apkUrl);
 const qr=page.getByRole('img',{name:/Scan this QR code with your phone/});
 await expect(qr).toBeVisible();expect(await qr.evaluate(node=>(node as HTMLImageElement).naturalWidth)).toBeGreaterThan(200);
 await page.getByRole('button',{name:'Copy download link',exact:true}).click();
 await expect(page.getByRole('status')).toHaveText('Download link copied.');expect(await page.evaluate(()=>(window as unknown as {downloadCopied:string}).downloadCopied)).toBe(androidRelease.downloadPageUrl);
 await page.getByText('Android says “App not installed”').click();
 await expect(page.getByRole('link',{name:'Use MyAaptha in your browser'})).toHaveAttribute('href','/auth');
 await page.getByText('File details & checksum',{exact:true}).click();await expect(page.getByText(androidRelease.sha256,{exact:true})).toBeVisible();
 expect((await new AxeBuilder({page}).include('.mobile-download-page').withTags(['wcag2a','wcag2aa','wcag21aa']).analyze()).violations).toEqual([]);
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBeTruthy();await page.screenshot({path:info.outputPath('android-download.png'),fullPage:true});
});

test('blocked clipboard selects the complete download URL for manual copying',async({page})=>{
 await page.addInitScript(()=>Object.defineProperty(navigator,'clipboard',{configurable:true,value:undefined}));
 await page.goto('/download');
 await page.getByRole('button',{name:'Copy download link'}).click();
 const field=page.getByLabel('Share this page');
 await expect(field).toBeFocused();
 await expect(page.getByRole('status')).toContainText('Link selected');
 expect(await field.evaluate((input:HTMLInputElement)=>input.value.slice(input.selectionStart!,input.selectionEnd!))).toBe(androidRelease.downloadPageUrl);
});

test('homepage exposes the APK and QR without sign-in',async({page})=>{
 await page.goto('/');const card=page.getByRole('region',{name:'Mobile app downloads',exact:true});await expect(card).toBeVisible();await expect(card.getByRole('link',{name:'Download Android APK',exact:true})).toHaveAttribute('href',androidRelease.apkUrl);await expect(card.getByRole('img',{name:/QR code for/})).toBeVisible();await card.getByRole('link',{name:'Download page & share link',exact:true}).click();await expect(page).toHaveURL(/\/download$/);
});

async function session(page:Page,role:string){
 await page.addInitScript(()=>localStorage.setItem('myaaptha.web-session.metadata',JSON.stringify({expiresIn:3600,receivedAtEpochMs:Date.now(),expiresAtEpochMs:Date.now()+3600000})));
 await page.route('**/api/**',async route=>{const path=new URL(route.request().url()).pathname;const value=path==='/api/auth/me'?{id:1,username:'Download tester',role}:path==='/api/profile/me'?{firstName:'Download',photos:[]}:path==='/api/dashboard/summary'?{userCount:0,personCount:0,circleCount:0,relationshipCount:0,permissionCount:0}:path==='/api/settings/me'?{}:path.includes('unread')?{count:0}:[];await route.fulfill({json:value});});
}
for(const role of ['USER','ADMIN'])test(`${role.toLowerCase()} dashboard exposes the shared Android download`,async({page})=>{
 await session(page,role);await page.goto('/dashboard');const card=page.getByRole('region',{name:'Mobile app downloads',exact:true});await expect(card).toBeVisible();await expect(card.getByRole('link',{name:'Download Android APK',exact:true})).toHaveAttribute('href',androidRelease.apkUrl);expect((await new AxeBuilder({page}).include('.app-download-card').withTags(['wcag2a','wcag2aa']).analyze()).violations).toEqual([]);
});
