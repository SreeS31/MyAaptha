import {test,expect,type Page} from '@playwright/test';
async function mount(page:Page,url='/relationship-tree'){
 const person=(id:number,name:string)=>({id,displayName:name,accountStatus:'MANAGED',identityType:'MANAGED'}),row=(id:number,type:string,anchor?:number,co?:number)=>({id,type,relativeToUserId:anchor,coParentUserId:co,person:person(id,id===7?'New aunt':`Person ${id}`),visibilityScope:'RELATIVES'});
 const rows=[row(2,'Father'),row(3,'Father',2),row(4,'Father',3),row(5,'Wife',4),row(6,'Wife',4),row(7,'Daughter',4,5),row(8,'Wife'),row(9,'Mother',8),row(10,'Father',8)];
 await page.addInitScript(()=>localStorage.setItem('myaaptha.web-session.metadata',JSON.stringify({expiresIn:3600,receivedAtEpochMs:Date.now(),expiresAtEpochMs:Date.now()+3600000})));
 await page.route('**/api/**',async route=>{const path=new URL(route.request().url()).pathname;let data:unknown=[];
  if(path==='/api/auth/me')data={id:1,username:'Owner',role:'USER'};else if(path==='/api/profile/me')data={photos:[]};else if(path==='/api/settings/me')data={};else if(path.includes('unread'))data={count:0};else if(path==='/api/network/relationships')data=rows;else if(path==='/api/network/relationships/search-metadata')data=[{id:8,dateOfBirth:null},{id:9,dateOfBirth:'1960-01-01'}];else if(path==='/api/network/relationships/parent-options')data=[person(5,'First partner'),person(6,'Second partner')];else if(path==='/api/network/relationships/add-person'){const body=route.request().postDataJSON();const added={...row(20,body.type,body.relativeToUserId,body.coParentUserId),person:person(20,body.fullName)};rows.push(added);data=added;}
  await route.fulfill({json:data});
 });await page.goto(url);return page.locator('.family-diagram');
}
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
});

test('owner can switch to Telugu labels without moving the family nodes',async({page})=>{
 const graph=await mount(page);
 const father=graph.locator('[data-family-person="2"]');
 await expect(father).toBeVisible();
 const position=await father.getAttribute('style');
 await graph.getByRole('combobox',{name:'Relationship labels'}).selectOption('telugu');
 await expect(father.getByTitle('Nanna',{exact:true})).toBeVisible();
 await expect(father).toHaveAttribute('style',position!);
 await page.reload();
 await expect(graph.getByRole('combobox',{name:'Relationship labels'})).toHaveValue('telugu');
});
