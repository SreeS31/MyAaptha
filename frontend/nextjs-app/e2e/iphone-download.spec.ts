import {expect,test} from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import {iphoneInstallLink} from '../app/lib/mobile-download';

test('iPhone instructions are public and distinguish the web app from the pending native beta',async({page})=>{
 await page.goto('/download#iphone');
 const iphone=page.getByRole('region',{name:'MyAaptha on iPhone',exact:true});
 await expect(iphone).toBeVisible();await expect(iphone.getByText('Web app available now.',{exact:true})).toBeVisible();
 await expect(iphone.getByRole('link',{name:'Open MyAaptha on iPhone',exact:true})).toHaveAttribute('href','https://35-244-31-192.sslip.io/dashboard');
 await expect(iphone.getByRole('link',{name:/Install iPhone beta|Download on the App Store/})).toHaveCount(0);
 await expect(iphone).toContainText('Add to Home Screen');await expect(iphone).toContainText('requires internet');
 await iphone.getByText('App owner: enable the native iPhone beta',{exact:true}).click();
 await expect(iphone.getByRole('link',{name:'Enroll in the Apple Developer Program',exact:true})).toHaveAttribute('href','https://developer.apple.com/programs/enroll/');
 expect((await new AxeBuilder({page}).include('.download-iphone').withTags(['wcag2a','wcag2aa','wcag21aa']).analyze()).violations).toEqual([]);
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);
});

test('home card includes iPhone access and web app install metadata is public',async({page,request})=>{
 await page.goto('/');const card=page.getByRole('region',{name:'Mobile app downloads',exact:true});
 await card.getByRole('link',{name:'Use on iPhone',exact:true}).click();await expect(page).toHaveURL(/\/download#iphone$/);
 const response=await request.get('/manifest.webmanifest');expect(response.ok()).toBe(true);const manifest=await response.json();expect(manifest.start_url).toBe('/dashboard');expect(manifest.display).toBe('standalone');expect(manifest.scope).toBe('/');
 await expect(page.locator('meta[name="apple-mobile-web-app-capable"]')).toHaveAttribute('content','yes');
});

test('only valid official Apple install links can activate native installation',()=>{
 expect(iphoneInstallLink({testFlightUrl:'https://testflight.apple.com/join/Ab12Cd34',appStoreUrl:null})?.label).toBe('Install iPhone beta');
 for(const url of ['javascript:alert(1)','https://evil.example/app.ipa','https://testflight.apple.com.evil.example/join/Ab12Cd34','https://testflight.apple.com/join/Ab12Cd34?token=secret'])expect(iphoneInstallLink({testFlightUrl:url,appStoreUrl:null})).toBeNull();
});
