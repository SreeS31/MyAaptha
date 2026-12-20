import {test,expect} from '@playwright/test';

test('address suggestions are editable and only saved on confirmation',async({page})=>{
 await page.addInitScript(()=>localStorage.setItem('myaaptha.web-session.metadata',JSON.stringify({expiresIn:3600,receivedAtEpochMs:Date.now(),expiresAtEpochMs:Date.now()+3600000})));
 const writes:unknown[]=[];
 await page.route('**/api/**',async route=>{
  const req=route.request(),path=new URL(req.url()).pathname;
  let json:unknown=[];
  if(path==='/api/auth/me')json={id:1,username:'Member',role:'USER'};
  if(path==='/api/settings/me')json={};
  if(path.includes('unread'))json={count:0};
  if(path==='/api/profile/me'){
   if(req.method()==='PUT')writes.push(req.postDataJSON());
   json=writes[0]??{firstName:'Member',phoneNumber:'5555550100',photos:[],city:'',state:'',country:''};
  }
  await route.fulfill({json});
 });
 await page.goto('/profile');
 const edit=page.getByRole('button',{name:'Edit Address',exact:true});
 await edit.click();
 const address=page.getByRole('region',{name:'Address',exact:true});
 const field=(name:string)=>address.getByRole('combobox',{name,exact:true});
 const apply=address.getByRole('button',{name:'Use suggested address fields'});
 await field('City').fill('Vizag');
 await address.getByRole('option',{name:'Visakhapatnam',exact:true}).click();
 await expect(field('State')).toHaveValue('');
 await apply.click();
 await expect(field('State')).toHaveValue('Andhra Pradesh');
 await expect(field('Country')).toHaveValue('India');
 await address.getByRole('button',{name:'Cancel',exact:true}).click();
 await edit.click();
 await expect(field('City')).toHaveValue('');
 await field('City').fill('Bangalore');
 await field('City').press('Escape');
 await apply.click();
 await field('City').fill('Mysuru');
 await field('City').press('Escape');
 expect(writes).toHaveLength(0);
 await address.getByRole('button',{name:'Save Address'}).click();
 await expect(edit).toBeVisible();
 expect(writes).toEqual([expect.objectContaining({city:'Mysuru',state:'Karnataka',country:'India'})]);
});
