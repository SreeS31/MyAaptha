import {test,expect} from '@playwright/test';

test('people are counted once, voice search stays local and refresh shows a join',async({page})=>{
 await page.addInitScript(()=>{
  localStorage.setItem('myaaptha.web-session.metadata',JSON.stringify({expiresIn:3600,receivedAtEpochMs:Date.now(),expiresAtEpochMs:Date.now()+3600000}));
  Object.assign(window,{SpeechRecognition:class {
   lang=''; onresult?: (e:unknown)=>void; onend?:()=>void;
   start(){this.onresult?.({results:[[{transcript:'Mira'}]]});this.onend?.();}
   abort(){}
  }});
 });
 let joined=false;
 const writes:string[]=[];
 await page.route('**/api/**',async route=>{
  const path=new URL(route.request().url()).pathname;
  if(route.request().method()!=='GET'&&!path.includes('heartbeat'))writes.push(path);
  const person=(id:number,displayName:string,accountStatus:string)=>({id,displayName,accountStatus,identityType:accountStatus==='MANAGED'?'MANAGED':'ACCOUNT'});
  const mira=person(2,'Mira',joined?'ACTIVE':'INVITED');
  let data:unknown=[];
  if(path==='/api/auth/me')data={id:1,username:'Owner',role:'USER'};
  else if(path==='/api/profile/me')data={firstName:'Owner',photos:[]};
  else if(path==='/api/settings/me')data={};
  else if(path.includes('unread'))data={count:0};
  else if(path==='/api/network/relationships')data=[{id:2,type:'Sister',person:mira,visibilityScope:'RELATIVES'}];
  else if(path==='/api/network/circles')data=[{id:8,name:'Home',currentUserAdmin:true,ownedByCurrentUser:true,members:[
    person(1,'Owner','ACTIVE'),mira,person(3,'Child','MANAGED'),person(4,'Sam','ACTIVE')
  ].map(person=>({person,admin:false,creator:false}))}];
  await route.fulfill({json:data});
 });
 await page.goto('/relationship-tree');
 const panel=page.getByRole('region',{name:'Invitation management'});
 await panel.getByRole('button',{name:/1 pending.*1 joined/}).click();
 await expect(panel.getByRole('link',{name:'See trees I belong to'})).toHaveAttribute('href','/relationship-tree?view=shared');
 await expect(panel.getByRole('listitem')).toHaveCount(1);
 await expect(panel.getByRole('listitem')).toContainText('Sister / Home');
 await panel.getByRole('button',{name:'Speak a name'}).click();
 await expect(panel.getByRole('searchbox')).toHaveValue('Mira');
 joined=true;
 await panel.getByRole('button',{name:'Refresh status'}).click();
 await panel.getByRole('button',{name:'Joined (2)'}).click();
 await expect(panel.getByRole('listitem')).toHaveCount(1);
 await expect(panel.getByRole('listitem')).toContainText('Mira');
 expect(writes).toEqual([]);
});
