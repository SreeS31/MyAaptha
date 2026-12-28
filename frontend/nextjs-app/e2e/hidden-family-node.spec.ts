import {test,expect,type Page} from '@playwright/test';
async function mount(page:Page,url='/relationship-tree',withPending=false){
 const person=(id:number,name:string)=>({id,displayName:name,accountStatus:'MANAGED',identityType:'MANAGED'}),row=(id:number,type:string,anchor?:number,co?:number)=>({id,type,relativeToUserId:anchor,coParentUserId:co,person:person(id,id===7?'New aunt':`Person ${id}`),visibilityScope:'RELATIVES'});
 const rows=[row(2,'Father'),row(3,'Father',2),row(4,'Father',3),row(5,'Wife',4),row(6,'Wife',4),row(7,'Daughter',4,5),row(8,'Wife'),row(9,'Mother',8),row(10,'Father',8)];
 if(withPending){
   for(let id=11;id<=22;id++){
     const pending=row(id,'Daughter',4,5);
     Object.assign(pending.person,{accountStatus:'INVITED',identityType:'ACCOUNT'});
     rows.push(pending);
   }
 }
 let motherTongue:string|null=null;
 await page.addInitScript(()=>localStorage.setItem('myaaptha.web-session.metadata',JSON.stringify({expiresIn:3600,receivedAtEpochMs:Date.now(),expiresAtEpochMs:Date.now()+3600000})));
 await page.route('**/api/**',async route=>{const path=new URL(route.request().url()).pathname;let data:unknown=[];
  if(path==='/api/account/mother-tongue'){
   if(route.request().method()==='PUT')motherTongue=route.request().postDataJSON().motherTongue;
   await route.fulfill({json:{motherTongue}});
   return;
  }
  if(path==='/api/auth/me')data={id:1,username:'Owner',role:'USER'};else if(path==='/api/profile/me')data={photos:[]};else if(path==='/api/settings/me')data={};else if(path.includes('unread'))data={count:0};else if(path==='/api/network/relationships')data=rows;else if(path==='/api/network/relationships/search-metadata')data=[{id:8,dateOfBirth:null},{id:9,dateOfBirth:'1960-01-01'}];else if(path==='/api/network/relationships/parent-options')data=[person(5,'First partner'),person(6,'Second partner')];else if(path==='/api/network/relationships/add-person'){const body=route.request().postDataJSON();const added={...row(20,body.type,body.relativeToUserId,body.coParentUserId),person:person(20,body.fullName)};rows.push(added);data=added;}
  await route.fulfill({json:data});
 });await page.goto(url);return page.locator('.family-diagram');
}
test('voice finds a person and steps between matches without editing the tree',async({page})=>{
 await page.addInitScript(()=>{
  Object.assign(window,{SpeechRecognition:class {
   onresult?: (e:unknown)=>void;
   start(){this.onresult?.({results:[[{transcript:document.body.dataset.command}]]});}
   abort(){}
  }});
 });
 const graph=await mount(page);
 await graph.getByText('Voice search',{exact:true}).click();
 async function say(text:string){
  await page.evaluate(value=>{document.body.dataset.command=value;},text);
  await graph.getByRole('button',{name:'Speak to search'}).click();
 }
 const zoom=graph.getByRole('slider',{name:/Zoom/});
 await say('Reset zoom');
 await expect(zoom).toHaveValue('1');
 await say('Zoom in');
 await expect(zoom).toHaveValue('1.2');
 await graph.getByLabel('Tree voice language').selectOption('te-IN');
 await say('చిన్నగా చూపించు');
 await expect(zoom).toHaveValue('1');
 await graph.getByLabel('Tree voice language').selectOption('hi-IN');
 await say('पूरा परिवार दिखाएं');
 await expect(graph.getByRole('searchbox',{name:'Search tree keywords'})).toHaveValue('');
 await say('Person');
 const selected=graph.locator('[data-search-selected=true]');
 await expect(selected).toHaveCount(1);
 const first=await selected.getAttribute('data-family-person');
 await say('Next match.');
 await expect(selected).not.toHaveAttribute('data-family-person',first!);
 await graph.getByLabel('Tree voice language').selectOption('te-IN');
 await say('మునుపటి ఫలితం');
 await expect(selected).toHaveAttribute('data-family-person',first!);
 await graph.getByLabel('Tree voice language').selectOption('hi-IN');
 await say('खोज हटाएं');
 await expect(graph.getByRole('searchbox',{name:'Search tree keywords'})).toHaveValue('');
});
test.describe('local birthday boundary',()=>{
 test.use({timezoneId:'Asia/Kolkata'});
 test('age search refreshes at Indian midnight without reloading',async({page})=>{
  await page.clock.install({time:new Date('2026-12-31T18:25:00Z')});
  const graph=await mount(page);
  const search=graph.getByRole('searchbox',{name:'Search tree keywords'});
  const person=graph.locator('[data-family-person="9"]');
  await search.fill('age:66');
  await expect(person).toHaveAttribute('data-search-match','true');
  await page.clock.fastForward(6*60*1000);
  await expect(person).not.toHaveAttribute('data-search-match','true');
  await search.fill('age:67');
  await expect(person).toHaveAttribute('data-search-match','true');
 });
});
test('latest hidden addition and person links reveal collapsed branches',async({page})=>{
 const graph=await mount(page);for(const id of [7,9,10])await expect(graph.locator(`[data-family-person="${id}"]`)).toBeVisible();await page.reload();for(const id of [7,9,10])await expect(graph.locator(`[data-family-person="${id}"]`)).toBeVisible();await graph.getByRole('button',{name:'Focus my family',exact:true}).click();await expect(graph.locator('[data-family-person="10"]')).toBeVisible();await graph.getByRole('button',{name:'Show latest addition: Person 10',exact:true}).click();await expect(graph.locator('[data-family-person="10"]')).toBeVisible();
 await page.goto('/relationship-tree?person=7');await expect(graph.locator('[data-family-person="7"]')).toBeVisible();await expect(graph.locator('[data-parent-group="4:5"]')).toHaveAttribute('data-children','7');
});
test('search reveals a spouse parent even when the branch is collapsed',async({page})=>{
 const graph=await mount(page);await graph.getByRole('button',{name:'Focus my family',exact:true}).click();await graph.getByRole('searchbox',{name:'Search tree keywords'}).fill('Person 9');await graph.getByRole('button',{name:'Next match',exact:true}).click();await expect(graph.locator('[data-family-person="9"]')).toBeVisible();await expect(graph.locator('[data-parent-group="9:10"]')).toHaveAttribute('data-children','8');
});
test('adding a daughter to a collapsed ancestor automatically reveals her saved node',async({page},info)=>{
 const graph=await mount(page),card=graph.locator('[data-family-person="4"] article.relationship-node');await graph.getByRole('button',{name:'Focus my family',exact:true}).click();await card.focus();await card.press('Enter');await card.locator('.relationship-bottom-actions').getByRole('button',{name:'+ Relation',exact:true}).first().click();
 const form=page.locator('#add-network-person');await form.getByRole('radio',{name:'Managed person',exact:true}).check();await form.getByPlaceholder('Full name',{exact:true}).fill('Newly added daughter');const relation=form.locator('.quick-add-relationship');await relation.locator('summary').click();await relation.getByRole('searchbox').fill('Daughter');await relation.getByRole('searchbox').press('Enter');const view=form.locator('.quick-add-visibility');await view.locator('summary').click();await view.getByRole('searchbox').fill('Relatives');await view.getByRole('searchbox').press('Enter');await form.getByRole('combobox',{name:'Other parent',exact:true}).selectOption('5');await form.getByRole('button',{name:'Add person',exact:true}).click();
 const added=graph.locator('[data-family-person="20"]');await expect(added).toBeVisible();await expect(added).toBeInViewport({ratio:.5});await expect(graph.locator('[data-parent-group="4:5"]')).toHaveAttribute('data-children',/20/);await page.screenshot({path:info.outputPath('revealed-new-relative.png'),fullPage:true});
});

test('birth date review marks only confirmed missing dates and leaves nodes in place',async({page})=>{
 const graph=await mount(page);
 const node=graph.locator('[data-family-person="8"]');
 const before=await node.getAttribute('style');
 const review=graph.getByRole('button',{name:'Review missing birth dates',exact:true});
 await review.click();
 await expect(graph.getByRole('img',{name:'Person 8: birth date not recorded'})).toBeVisible();
 await expect(graph.locator('.family-missing-birth-date')).toHaveCount(1);
 await expect(node).toHaveAttribute('style',before!);
 await review.click();
 await expect(graph.locator('.family-missing-birth-date')).toHaveCount(0);
 await graph.getByRole('button',{name:'Review missing details',exact:true}).click();
 await expect(node.getByRole('img',{name:'Person 8: missing Gender, Date of birth, Location, Profession'})).toBeVisible();
 await expect(graph.locator('[data-family-person="10"] .family-missing-birth-date')).toHaveCount(0);
 await expect(node).toHaveAttribute('style',before!);
});

test('owner can switch to Telugu labels without moving the family nodes',async({page})=>{
 const graph=await mount(page);
 const father=graph.locator('[data-family-person="2"]');
 await expect(father).toBeVisible();
 const position=await father.getAttribute('style');
 await graph.getByRole('combobox',{name:'Relationship labels'}).selectOption('te');
 await expect(father.getByTitle('నాన్న',{exact:true})).toBeVisible();
 await expect(father).toHaveAttribute('style',position!);
 await page.reload();
 await expect(graph.getByRole('combobox',{name:'Relationship labels'})).toHaveValue('te');
});

test('owner wheel zoom keeps the same tree point under the pointer',async({page})=>{
 const graph=await mount(page);
 const viewport=graph.getByLabel('Family tree canvas');
 const canvas=viewport.locator('.family-graph-canvas');
 const slider=graph.getByRole('slider',{name:'Zoom'});
 await viewport.evaluate(el=>{el.style.maxWidth='380px';el.style.height='420px';});
 await graph.getByRole('button',{name:'100%',exact:true}).click();
 await expect(slider).toHaveValue('1');
 const before=await viewport.evaluate(async el=>{
  await new Promise<void>(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve())));
  el.scrollTo({left:(el.scrollWidth-el.clientWidth)/2,top:(el.scrollHeight-el.clientHeight)/2,behavior:'instant'});
  const view=el.getBoundingClientRect(),scene=el.querySelector('.family-graph-canvas')!.getBoundingClientRect();
  const x=el.clientWidth*.65,y=el.clientHeight*.65;
  el.dispatchEvent(new WheelEvent('wheel',{clientX:view.left+x,clientY:view.top+y,ctrlKey:true,deltaY:-100,cancelable:true,bubbles:true}));
  return {x,y,left:scene.left-view.left,top:scene.top-view.top,width:scene.width};
 });
 await expect(slider).not.toHaveValue('1');
 const after=await canvas.evaluate(el=>{
  const scene=el.getBoundingClientRect(),view=el.closest('.family-diagram-viewport')!.getBoundingClientRect();
  return {left:scene.left-view.left,top:scene.top-view.top,width:scene.width};
 });
 const scale=after.width/before.width;
 expect(scale).toBeGreaterThan(1);
 expect(Math.abs((before.x-after.left)/scale-(before.x-before.left))).toBeLessThan(2);
 expect(Math.abs((before.y-after.top)/scale-(before.y-before.top))).toBeLessThan(2);
});

test('AI tree review requires consent and sends only temporary IDs and links',async({page})=>{
 const graph=await mount(page);
 let requests=0;
 await page.route('**/api/ai/family/insights',async route=>{
  requests++;
  const input=route.request().postDataJSON();
  expect(input.consent).toBe(true);
  expect(input.people).toEqual(Array.from({length:10},(_,index)=>({id:index+1})));
  expect(input.relationships).toContainEqual({source_id:2,target_id:1,relationship:'child'});
  await route.fulfill({json:[{title:'Check parent links',detail:'Review this person.',related_ids:[2]}]});
 });
 const review=graph.locator('details').filter({has:page.getByText('AI tree review',{exact:true})});
 await review.getByText('AI tree review',{exact:true}).click();
 const run=review.getByRole('button',{name:'Review tree',exact:true});
 await expect(run).toBeDisabled();
 expect(requests).toBe(0);
 await review.getByRole('checkbox',{name:'Allow this tree review'}).check();
 await run.click();
 const results=review.getByRole('list',{name:'Tree review results'});
 await expect(results).toContainText('Check parent links');
 await expect(results.getByRole('button',{name:'Person 2',exact:true})).toBeVisible();
 await expect(run).toBeDisabled();
 expect(requests).toBe(1);
});

test('owner finds a pending account beyond the first ten in a collapsed branch',async({page})=>{
 const graph=await mount(page,'/relationship-tree',true);
 await graph.getByRole('button',{name:'Focus my family',exact:true}).click();
 const pending=graph.locator('.pending-tree-members');
 await pending.locator('summary').click();
 await expect(pending.locator('summary')).toHaveText('Not joined yet (12)');
 const target=pending.getByRole('button',{name:'Person 22 (Daughter)',exact:true});
 await expect(target).toHaveCount(0);
 await pending.getByRole('searchbox').fill('brother');
 await expect(pending.getByText('No matching names')).toBeVisible();
 await pending.getByRole('searchbox').fill('DAUGHTER');
 await expect(pending.getByRole('button',{name:'Show more names'})).toBeVisible();
 await pending.getByRole('searchbox').fill('person 22');
 await target.click();
 await expect(graph.locator('[data-family-person="22"] [data-invite-pending="true"]')).toBeVisible();
});
