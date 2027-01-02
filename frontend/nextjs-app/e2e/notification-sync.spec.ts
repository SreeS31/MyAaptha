import {expect,test} from '@playwright/test';

test('read actions refresh the shared dashboard badge across tabs without sending private data',async({context,page})=>{
  let unread=3;
  let reads=0;
  let failRead=true;
  await context.addInitScript(()=>{
    if(!localStorage.getItem('myaaptha.web-session.metadata')){
      localStorage.setItem('myaaptha.web-session.metadata',JSON.stringify({
        expiresIn:3600,receivedAtEpochMs:Date.now(),expiresAtEpochMs:Date.now()+3600000
      }));
    }
  });
  await context.route('**/api/**',async route=>{
    const path=new URL(route.request().url()).pathname;
    if(path==='/api/notifications'){
      return route.fulfill({json:[
        {id:1,title:'Invitation',body:'Join the family circle',type:'INVITATION',createdAt:new Date().toISOString(),readAt:unread?null:new Date().toISOString()},
        {id:2,title:'Call',body:'Missed call',type:'CALL',createdAt:new Date().toISOString(),readAt:new Date().toISOString()}
      ]});
    }
    if(path==='/api/notifications/read-all'){
      if(failRead){failRead=false;return route.fulfill({status:503,json:{}});}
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
  const preference=alerts.getByRole('checkbox',{name:'Invitations'});
  await preference.check();
  const search=alerts.getByRole('searchbox',{name:'Search recent notifications'});
  await search.fill('FAMILY invitation');
  await expect(alerts.locator('.notification-item')).toHaveCount(1);
  await search.clear();
  await alerts.getByRole('checkbox',{name:'Unread only'}).check();
  await expect(alerts.locator('.notification-item')).toHaveCount(1);
  const mark=alerts.getByRole('button',{name:'Mark all read'});
  await mark.click();
  await expect(alerts.getByText('Could not mark as read. Please try again.')).toBeVisible();
  await mark.click();
  await expect(alerts.getByText('No matching notifications.')).toBeVisible();
  await expect(preference).toBeChecked();
  await expect.poll(()=>page.evaluate(()=>(window as unknown as {events:unknown[]}).events)).toEqual(['refresh']);
  await page.bringToFront();
  await expect(badge).toHaveText('0');
  const before=reads;
  unread=4;
  await page.evaluate(()=>window.dispatchEvent(new Event('myaaptha:notifications-read')));
  await expect(badge).toHaveText('4');
  expect(reads-before).toBe(1);
});
