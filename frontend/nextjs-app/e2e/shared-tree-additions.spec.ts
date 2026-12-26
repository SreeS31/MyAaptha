import {test,expect,type Page} from '@playwright/test';
import type {SharedNode} from '../app/lib/shared-trees';
test('members can update visible dates and add to an administered circle',async({page})=>{
 const {shared}=await setup(page);
 let update:any,added=false;
 await page.route('**/api/network/shared-trees/5/relationships/89/dates',route=>{
  if(route.request().method()==='PUT')update=route.request().postDataJSON();
  return route.fulfill({json:{birth:'2000-05-10',anniversary:null,remembrance:null}});
 });
 await page.route('**/api/network/circles',route=>route.fulfill({json:[{id:4,name:'Home',currentUserAdmin:true,members:[]}]}));
 await page.route('**/api/network/shared-trees/5/people/89/circles/4',route=>{
  added=route.request().method()==='POST';return route.fulfill({status:204});
 });
 await shared.getByRole('button',{name:'View Other spouse',exact:true}).click();
 const panel=shared.locator('aside');
 await expect(panel.getByText('Full profile')).toHaveAttribute('href','/people/89?treeOwnerId=5');
 await panel.getByText('Quick edit').click();
 await panel.getByLabel('Anniversary').fill('2021-05-11');
 await panel.getByText('Save tree dates').click();
 await expect(panel.getByText(/Tree dates saved/)).toBeVisible();
 expect(update.dates).toEqual({birth:'2000-05-10',anniversary:'2021-05-11',remembrance:''});
 await panel.getByText('+ Circle').click();
 await panel.getByLabel('Choose a circle').selectOption('4');
 await panel.getByText('Add Other spouse to circle').click();
 await expect(panel.getByText('Added to circle.')).toBeVisible();
 expect(added).toBe(true);
});
const owner={id:5,displayName:'Tree owner',gender:'MALE',accountStatus:'ACTIVE',identityType:'ACCOUNT'};
function wife(id:number,name:string):SharedNode{return {relationshipId:id,person:{...owner,id,displayName:name,gender:'FEMALE'},relationship:'Wife',visibilityScope:'RELATIVES',anchorId:5,anchorVisible:true,coParentId:null};}
async function setup(page:Page,canAdd=true,retry=false,metadata?:()=>unknown){
 await page.addInitScript(()=>localStorage.setItem('myaaptha.web-session.metadata',JSON.stringify({expiresIn:3600,receivedAtEpochMs:Date.now(),expiresAtEpochMs:Date.now()+3600000})));
 const nodes=[wife(88,'Sreelatha'),wife(89,'Other spouse')];const payloads:Record<string,unknown>[]=[];
 await page.route('**/api/**',async route=>{const path=new URL(route.request().url()).pathname;let data:unknown=[];
  if(path==='/api/auth/me')data={id:88,username:'Sreelatha',role:'USER'};
  else if(path==='/api/profile/me')data={firstName:'Sreelatha',gender:'FEMALE',photos:[]};
  else if(path==='/api/settings/me')data={};else if(path.includes('unread'))data={count:0};
  else if(path==='/api/network/shared-trees')data={items:[{owner,audience:canAdd?'RELATIVES':'PUBLIC',people:nodes.length}],nextCursor:null};
  else if(path==='/api/network/shared-trees/5/search-metadata'&&metadata){
   const rows=metadata();
   return rows?route.fulfill({json:rows}):route.fulfill({status:503,json:{}});
  }
  else if(path==='/api/network/shared-trees/5')data={owner,audience:canAdd?'RELATIVES':'PUBLIC',readOnly:true,canAddRelationships:canAdd,nodes,edges:[],parentOptions:{'5':[88,89],'88':[5],'89':[5]}};
  else if(path==='/api/network/shared-trees/5/relationships'){
   payloads.push(route.request().postDataJSON());if(retry&&payloads.length===1){await route.fulfill({status:503,json:{message:'Please retry adding this relationship.'}});return;}
   const input=payloads.at(-1)!;const added={relationshipId:100,person:{...owner,id:100,displayName:String(input.fullName),gender:String(input.gender||'')},relationship:String(input.type),visibilityScope:String(input.visibilityScope),anchorId:Number(input.relativeToUserId),anchorVisible:true,coParentId:input.coParentUserId?Number(input.coParentUserId):null};nodes.push(added);data=added;
  }
  await route.fulfill({json:data});
 });
 await page.goto('/relationship-tree?view=tree');const shared=page.getByRole('region',{name:'Shared relationship trees'});await shared.getByRole('button',{name:/Tree owner.*shared people/}).click();return {shared,payloads,nodes};
}
test('connected wife adds a relationship to the existing tree and retries without losing fields',async({page},info)=>{
 const {shared,payloads,nodes}=await setup(page,true,true);await shared.getByRole('button',{name:'+ Add relationship',exact:true}).click();const form=shared.getByRole('form',{name:'Add relationship to shared tree'});
 await expect(form.getByRole('combobox',{name:'Relationship to',exact:true})).toHaveValue('88');await form.getByRole('combobox',{name:'Relationship',exact:true}).selectOption('Mother');await form.getByLabel('Full name',{exact:true}).fill('New mother');await form.getByRole('combobox',{name:'Person type',exact:true}).selectOption('MANAGED');await form.getByRole('combobox',{name:'Gender',exact:true}).selectOption('FEMALE');await form.getByLabel('Date of birth',{exact:true}).fill('1960-05-02');
 await form.getByRole('button',{name:'Add relationship',exact:true}).click();await expect(form.getByRole('alert')).toBeVisible();await expect(form.getByLabel('Full name',{exact:true})).toHaveValue('New mother');await form.getByRole('button',{name:'Add relationship',exact:true}).click();await expect(form).toHaveCount(0);await expect(shared.getByRole('status').filter({hasText:'Relationship added'})).toContainText('Relationship added');
 expect(payloads).toHaveLength(2);expect(payloads[1]).toMatchObject({relativeToUserId:88,type:'Mother',identityType:'MANAGED',dateOfBirth:'1960-05-02',gender:'FEMALE'});expect(nodes[0].relationship).toBe('Wife');await shared.getByRole('button',{name:'Expand all',exact:true}).click();await expect(shared.locator('[data-family-person="100"]')).toHaveAttribute('data-generation','-1');await page.screenshot({path:info.outputPath('shared-tree-add.png'),fullPage:true});
});
test('child additions select the correct spouse and unknown-parent checkbox can be unchecked',async({page})=>{
 const {shared,payloads}=await setup(page);await shared.getByRole('button',{name:'+ Add relationship',exact:true}).click();const form=shared.getByRole('form',{name:'Add relationship to shared tree'});await form.getByRole('combobox',{name:'Relationship to',exact:true}).selectOption('5');await form.getByRole('combobox',{name:'Relationship',exact:true}).selectOption('Son');await form.getByLabel('Full name',{exact:true}).fill('New child');await form.getByRole('combobox',{name:'Person type',exact:true}).selectOption('MANAGED');const unknown=form.getByRole('checkbox',{name:'Other parent not known'});await unknown.check();await expect(form.getByRole('combobox',{name:'Other parent',exact:true})).toHaveCount(0);await unknown.uncheck();await expect(form.getByRole('combobox',{name:'Other parent',exact:true})).toBeVisible();await form.getByRole('combobox',{name:'Other parent',exact:true}).selectOption('88');await form.getByRole('button',{name:'Add relationship',exact:true}).click();await expect(form).toHaveCount(0);expect(payloads[0]).toMatchObject({relativeToUserId:5,coParentUserId:88,otherParentUnknown:false});
});
test('public browsing alone offers no add controls',async({page})=>{
 const {shared,payloads}=await setup(page,false);await expect(shared.getByRole('button',{name:'+ Add relationship',exact:true})).toHaveCount(0);expect(payloads).toHaveLength(0);
});

test('member metadata retries, highlights authorized keywords and marks only confirmed missing dates',async({page})=>{
 let available=false;
 const {shared}=await setup(page,true,false,()=>!available?null:[
  {id:88,occupation:'Engineer',location:'Hyderabad',dateOfBirth:'1992-04-05'},
  {id:89,dateOfBirth:null}
 ]);
 await expect(shared.getByText('Retry search details')).toBeVisible();
 available=true;
 await shared.getByText('Retry search details').click();
 await shared.getByRole('button',{name:'Review missing birth dates'}).click();
 await expect(shared.locator('.family-missing-birth-date')).toHaveCount(1);
 await shared.getByText('Next missing birth date').click();
 await shared.getByRole('searchbox',{name:'Search tree keywords'}).fill('profession:engineer location:hyderabad age:20-60');
 await expect(shared.locator('[data-family-person="88"]')).toHaveAttribute('data-search-match','true');
 await expect(shared.locator('[data-family-person="89"]')).not.toHaveAttribute('data-search-match','true');
});
test('public browsing never requests member search metadata',async({page})=>{
 let reads=0;
 const {shared}=await setup(page,false,false,()=>{reads++;return [];});
 await expect(shared.getByRole('button',{name:'View Other spouse'})).toBeVisible();
 await expect(shared.getByText('Review missing birth dates')).toHaveCount(0);
 expect(reads).toBe(0);
});
