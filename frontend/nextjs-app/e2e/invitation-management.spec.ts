import {test,expect} from '@playwright/test';

test('people are counted once, voice search stays local and refresh shows a join',async({page})=>{
 await page.addInitScript(()=>{
  localStorage.setItem('myaaptha.web-session.metadata',JSON.stringify({expiresIn:3600,receivedAtEpochMs:Date.now(),expiresAtEpochMs:Date.now()+3600000}));
  Object.assign(window,{SpeechRecognition:class {
   lang=''; onresult?: (e:unknown)=>void; onend?:()=>void;
   start(){this.onresult?.({results:[[{transcript:document.body.dataset.command||'Mira'}]]});this.onend?.();}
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
  else if(path==='/api/network/shared-trees')data={items:[{owner:person(6,'Shared owner','ACTIVE'),people:1,audience:'RELATIVES'}],nextCursor:null};
  else if(path==='/api/network/shared-trees/6')data={owner:person(6,'Shared owner','ACTIVE'),audience:'RELATIVES',readOnly:true,edges:[],nodes:[{relationshipId:3,person:mira,relationship:'Sister',anchorId:6,anchorVisible:true,visibilityScope:'RELATIVES'}]};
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
 await panel.getByRole('button',{name:'Show Mira in tree'}).click();
 await expect(page.locator('[data-family-person="2"]').first()).toBeVisible();
 await panel.getByRole('button',{name:/1 pending.*1 joined/}).click();
 await panel.getByRole('button',{name:'Speak a name'}).click();
 await expect(panel.getByRole('searchbox')).toHaveValue('Mira');
 joined=true;
 await panel.getByRole('button',{name:'Refresh status'}).click();
 await panel.getByRole('button',{name:'Joined (2)'}).click();
 await expect(panel.getByRole('listitem')).toHaveCount(1);
 await expect(panel.getByRole('listitem')).toContainText('Mira');
 await page.evaluate(()=>{document.body.dataset.command='Show pending.';});
 await panel.getByRole('button',{name:'Speak a name'}).click();
 await expect(panel.getByRole('button',{name:'Pending (0)'})).toHaveAttribute('aria-pressed','true');
 await panel.getByLabel('Invitation voice language').selectOption('te-IN');
 await page.evaluate(()=>{document.body.dataset.command='చేరిన వారిని చూపించు';});
 await panel.getByRole('button',{name:'Speak a name'}).click();
 await expect(panel.getByRole('listitem')).toHaveCount(2);
 await page.evaluate(()=>{document.body.dataset.command='Open shared trees';});
 await panel.getByRole('button',{name:'Speak a name'}).click();
 await expect(page).toHaveURL(/view=shared/);
 const shared=page.getByRole('region',{name:'Shared relationship trees'});
 await shared.getByRole('button',{name:/Shared owner.*shared people/}).click();
 await shared.getByText('Voice search',{exact:true}).click();
 await page.evaluate(()=>{document.body.dataset.command='Mira.';});
 await shared.getByText('Speak to search').click();
 await expect(shared.locator('[data-family-person="2"]')).toHaveAttribute('data-search-selected','true');
 await page.getByRole('button',{name:'Family tree',exact:true}).click();
 await expect(page).toHaveURL(/view=tree/);
 await panel.getByRole('link',{name:'See trees I belong to'}).click();
 await expect(shared).toBeVisible();
 expect(writes).toEqual([]);
});

test('signed-in member sees actual inviters and opens the correct shared tree',async({page})=>{
 await page.addInitScript(()=>{
  localStorage.setItem('myaaptha.web-session.metadata',JSON.stringify({expiresIn:3600,receivedAtEpochMs:Date.now(),expiresAtEpochMs:Date.now()+3600000}));
  Object.assign(window,{SpeechRecognition:class{
   onresult?:(e:unknown)=>void;
   start(){this.onresult?.({results:[[{transcript:'Asha.'}]]});}
   abort(){}
  }});
 });
 const owner={id:6,displayName:'Mira',accountStatus:'ACTIVE',identityType:'ACCOUNT'};
 await page.route('**/api/**',async route=>{
  const path=new URL(route.request().url()).pathname;
  let data:unknown=[];
  if(path==='/api/auth/me')data={id:1,username:'Member',role:'USER'};
  else if(path==='/api/profile/me')data={firstName:'Member',photos:[]};
  else if(path==='/api/settings/me')data={};
  else if(path.includes('unread'))data={count:0};
  else if(path==='/api/network/shared-trees/memberships')data=[
   {kind:'TREE',id:6,label:'Relationship tree',owner:'Mira',addedBy:'Asha'},
   {kind:'CIRCLE',id:7,label:'Neighbours',owner:'Lee',addedBy:null},
   {kind:'GROUP',id:8,label:'Book club',owner:'Sam',addedBy:'Ravi'}];
  else if(path==='/api/network/shared-trees')data={items:[],nextCursor:null};
  else if(path==='/api/network/shared-trees/6')data={owner,audience:'RELATIVES',nodes:[{relationshipId:9,person:{...owner,id:1,displayName:'Member'},relationship:'Sister',anchorId:6,anchorVisible:true,visibilityScope:'RELATIVES'}],edges:[]};
  await route.fulfill({json:data});
 });
 await page.goto('/dashboard');
 const inbox=page.getByRole('region',{name:'Who added me'});
 await expect(inbox).toContainText('Added by Asha');
 await expect(inbox).toContainText('Owner: Lee');
 await expect(inbox).not.toContainText('Added by Lee');
 await expect(inbox.getByRole('link',{name:'Open circle'})).toHaveAttribute('href','/circles?circle=7');
 await expect(inbox.getByRole('link',{name:'Open group'})).toHaveAttribute('href','/circles?circle=8');
 await inbox.getByRole('button',{name:'Speak a membership name'}).click();
 await expect(inbox.getByRole('listitem')).toHaveCount(1);
 await inbox.getByRole('link',{name:'Open tree'}).click();
 await expect(page.getByRole('button',{name:/Mira.*shared people/})).toHaveAttribute('aria-expanded','true');
});
