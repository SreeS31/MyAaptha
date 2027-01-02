import {expect,test} from '@playwright/test';

test('read actions refresh the shared dashboard badge across tabs without sending private data',async({context,page})=>{
  let unread=3;
  let reads=0;
  await context.addInitScript(()=>{
    if(!localStorage.getItem('myaaptha.web-session.metadata')){
      localStorage.setItem('myaaptha.web-session.metadata',JSON.stringify({
        expiresIn:3600,receivedAtEpochMs:Date.now(),expiresAtEpochMs:Date.now()+3600000
      }));
    }
  });
  await context.route('**/api/**',async route=>{
    const path=new URL(route.request().url()).pathname;
    if(path==='/api/notifications/read-all'){
      unread=0;
      return route.fulfill({status:204});
    }
    if(path==='/api/notifications/unread-count'&&route.request().frame().page()===page)reads++;
    const data=path==='/api/auth/me'?{id:1,username:'Member',role:'USER'}:
      path==='/api/profile/me'?{firstName:'Member',photos:[]}:
      path==='/api/address-book/providers'?{google:false,microsoft:false}:
      path==='/api/notifications/unread-count'?{count:unread}:
      path==='/api/notifications/preferences'?{}:[];
    await route.fulfill({json:data});
  });
  await page.goto('/dashboard');
  const badge=page.locator('.user-dashboard-metrics a[href="/notifications"] strong');
  await expect(badge).toHaveText('3');
  await page.evaluate(()=>{
    const events:unknown[]=[];
    const channel=new BroadcastChannel('myaaptha:notifications-read');
    channel.onmessage=event=>events.push(event.data);
    Object.assign(window,{events,channel});
  });
  const alerts=await context.newPage();
  await alerts.goto('/notifications');
  await alerts.getByRole('button',{name:'Mark all read'}).click();
  await expect.poll(()=>page.evaluate(()=>(window as unknown as {events:unknown[]}).events)).toEqual(['refresh']);
  await page.bringToFront();
  await expect(badge).toHaveText('0');
  const before=reads;
  unread=4;
  await page.evaluate(()=>window.dispatchEvent(new Event('myaaptha:notifications-read')));
  await expect(badge).toHaveText('4');
  expect(reads-before).toBe(1);
});
