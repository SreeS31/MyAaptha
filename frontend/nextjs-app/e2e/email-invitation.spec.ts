import {test,expect} from '@playwright/test';

test('email activation keeps the email fixed and submits a verified claim',async({page})=>{
  let claim:Record<string,unknown>|undefined;
  await page.route('**/api/auth/email-invitation/**',async route=>{
    const path=new URL(route.request().url()).pathname;
    if(path.endsWith('/policy'))return route.fulfill({json:{configured:true,codeLifetimeMinutes:10}});
    if(path.endsWith('/claim'))claim=route.request().postDataJSON();
    return route.fulfill({status:path.endsWith('/start')?202:204,body:''});
  });
  await page.goto('/activate-invitation');
  await expect(page.getByRole('button',{name:'Send email code'})).toBeEnabled();
  await page.getByLabel('Email address',{exact:true}).fill('invited@example.test');
  await page.getByRole('button',{name:'Send email code'}).click();
  await expect(page.getByLabel('Email address',{exact:true})).toBeDisabled();
  await page.getByLabel('Email code',{exact:true}).fill('123456');
  await page.getByLabel('Choose a username').fill('invited_member');
  await page.getByLabel('Choose a password').fill('MyChosenSecret123');
  await page.getByRole('button',{name:'Activate account',exact:true}).click();
  await expect(page.getByRole('status')).toContainText('Your account is ready');
  expect(claim).toEqual({email:'invited@example.test',code:'123456',username:'invited_member',password:'MyChosenSecret123'});
  await expect(page.getByLabel('Choose a password')).toHaveCount(0);
});
test('unconfigured mail does not offer fake code delivery',async({page})=>{
  await page.route('**/api/auth/email-invitation/policy',route=>route.fulfill({json:{configured:false,codeLifetimeMinutes:10}}));
  await page.goto('/activate-invitation');await expect(page.getByRole('status')).toContainText('awaiting email service setup');
  await expect(page.getByRole('button',{name:'Send email code'})).toBeDisabled();
  await expect(page.getByRole('link',{name:'Sign in',exact:true})).toHaveAttribute('href','/auth');
});
test('invalid code retains editable activation fields and never says activated',async({page})=>{
  await page.route('**/api/auth/email-invitation/**',async route=>{
    if(route.request().url().endsWith('/policy'))return route.fulfill({json:{configured:true}});
    if(route.request().url().endsWith('/claim'))return route.fulfill({status:400,json:{message:'The code is invalid or expired.'}});
    return route.fulfill({status:202,body:''});
  });
  await page.goto('/activate-invitation');await expect(page.getByRole('button',{name:'Send email code'})).toBeEnabled();
  await page.getByLabel('Email address',{exact:true}).fill('invited@example.test');await page.getByRole('button',{name:'Send email code'}).click();
  await page.getByLabel('Email code',{exact:true}).fill('123456');await page.getByLabel('Choose a username').fill('invited_member');await page.getByLabel('Choose a password').fill('MyChosenSecret123');
  await page.getByRole('button',{name:'Activate account',exact:true}).click();await expect(page.getByRole('status')).toContainText('invalid or expired');
  await expect(page.getByLabel('Email code',{exact:true})).toBeEnabled();
});
