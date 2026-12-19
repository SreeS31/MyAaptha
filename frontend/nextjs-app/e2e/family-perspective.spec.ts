import {test,expect,type Page} from '@playwright/test';
async function mount(page:Page,distant=false){
 const rows=[[2,'Father','Dad','MALE'],[3,'Mother','Mum','FEMALE'],[4,'Brother','Brother','MALE'],[5,'Wife','Partner','FEMALE']].map(([id,type,name,gender])=>({id,type,person:{id,displayName:name,gender,accountStatus:'MANAGED'},visibilityScope:'RELATIVES'}));
 if(distant)rows.push(...[[7,'Father','Grandfather','MALE',2],[8,'Father','Great-grandfather','MALE',7],[9,'Wife','Ancestor partner','FEMALE',8],[10,'Father','Partner father','MALE',5],[11,'Mother','Partner mother','FEMALE',5],[12,'Sister','Sister','FEMALE',1],[13,'Husband','Sister husband','MALE',12],[14,'Father','Sister father-in-law','MALE',13],[15,'Mother','Sister mother-in-law','FEMALE',13]].map(([id,type,name,gender,anchor])=>({id,type,relativeToUserId:anchor,person:{id,displayName:name,gender,accountStatus:'MANAGED'},visibilityScope:'RELATIVES'})));
 let writes=0;
 await page.addInitScript(()=>localStorage.setItem('myaaptha.web-session.metadata',JSON.stringify({expiresIn:3600,receivedAtEpochMs:Date.now(),expiresAtEpochMs:Date.now()+3600000})));
 await page.route('**/api/**',async route=>{const path=new URL(route.request().url()).pathname;if(route.request().method()!=='GET'&&path!=='/api/network/presence/heartbeat')writes++;let data:unknown=[];
 if(path==='/api/auth/me')data={id:1,username:'Owner',role:'USER'};
 else if(path==='/api/profile/me')data={firstName:'Owner',gender:'MALE',photos:[]};
 else if(path==='/api/settings/me')data={};else if(path.includes('unread'))data={count:0};else if(path==='/api/network/relationships')data=rows;
 await route.fulfill({json:data});});
 await page.goto('/relationship-tree');return ()=>writes;
}
test('selecting any person changes kinship labels and both parents have a heart',async({page},info)=>{
 const writes=await mount(page),graph=page.locator('.family-diagram'),wife=graph.locator('[data-family-person="5"]'),dad=graph.locator('[data-family-person="2"]'),mum=graph.locator('[data-family-person="3"]');
 await expect(dad.locator('.compact-relationship-label')).toHaveText('Father');await expect(graph.locator('[data-parent-pair="2:3"] .family-pair-heart')).toHaveText('Partners♥');
 await wife.locator('article').focus();await wife.locator('article').press('Enter');
 await expect(wife).toHaveAttribute('data-family-reference','true');await expect(dad.locator('.compact-relationship-label')).toHaveText('Father-in-law');await expect(mum.locator('.compact-relationship-label')).toHaveText('Mother-in-law');
 await expect(graph.locator('[data-family-self] [data-self-relationship]')).toHaveText('Husband');
 await wife.getByRole('button',{name:'Quick edit',exact:true}).click();await expect(page.getByRole('dialog',{name:'Edit relationship',exact:true}).getByRole('combobox',{name:'Relationship',exact:true})).toHaveValue('Wife');await page.getByRole('dialog',{name:'Edit relationship',exact:true}).getByRole('button',{name:'Cancel',exact:true}).click();
 await graph.getByRole('button',{name:'My view',exact:true}).click();await expect(dad.locator('.compact-relationship-label')).toHaveText('Father');
 await wife.locator('.person-avatar-link').click();await expect(page).toHaveURL(/relationship-tree/);await expect(dad.locator('.compact-relationship-label')).toHaveText('Father-in-law');
 expect(writes()).toBe(0);
 for(const mode of ['Heritage','Compact','Modern']){await page.getByRole('group',{name:'Family tree view',exact:true}).getByRole('button',{name:new RegExp(mode)}).click();await expect(dad.locator('.compact-relationship-label')).toHaveText('Father-in-law');}
 await page.screenshot({path:info.outputPath('selected-person-perspective.png'),fullPage:true});
});
test('distant connections are named and your node shows a clear reciprocal relationship badge',async({page},info)=>{
 await mount(page,true);await page.getByRole('button',{name:'Expand all',exact:true}).click();
 const graph=page.locator('.family-diagram'),sister=graph.locator('[data-family-person="12"] article'),badge=graph.locator('[data-family-self] [data-self-relationship]');
 await sister.focus();await sister.press('Enter');await expect(badge).toBeVisible();await expect(badge).toHaveText('Brother');await expect(graph.locator('.family-self-perspective')).toHaveText('Your relationship to Sister: Brother');
 await expect(graph.locator('[data-family-person="9"] .compact-relationship-label')).toHaveText('Great-grandfather’s wife');await expect(graph.locator('[data-family-person="14"] .compact-relationship-label')).toHaveText('Father-in-law');
 await expect(graph.getByText('Extended family',{exact:true})).toHaveCount(0);await graph.locator('.family-perspective-toolbar').click();await page.screenshot({path:info.outputPath('specific-kinship-and-your-badge.png'),fullPage:true});
});
test('only one person popup opens and outside clicks or Escape dismiss it',async({page})=>{
 await mount(page);
 const graph=page.locator('.family-diagram'),wife=graph.locator('[data-family-person="5"] article'),dad=graph.locator('[data-family-person="2"] article'),open=page.locator('.relationship-node.is-expanded');
 await wife.focus();await wife.press('Enter');await expect(open).toHaveCount(1);
 await dad.locator('.relationship-identity>strong').click();await expect(dad).toHaveClass(/is-expanded/);await expect(wife).not.toHaveClass(/is-expanded/);await expect(open).toHaveCount(1);
 await graph.locator('.family-perspective-toolbar').click();await expect(open).toHaveCount(0);
 await wife.hover();await expect(wife).not.toHaveClass(/is-expanded/);await expect(wife.locator('.relationship-actions')).toBeHidden();
 await wife.focus();await wife.press('Enter');await expect(open).toHaveCount(1);await wife.press('Escape');await expect(open).toHaveCount(0);
 await wife.press('Enter');await wife.getByRole('button',{name:'Quick edit',exact:true}).click();await expect(open).toHaveCount(0);
 const editor=page.getByRole('dialog',{name:'Edit relationship',exact:true});await expect(editor).toBeVisible();await editor.getByLabel('Person name',{exact:true}).fill('Edited name');await expect(editor).toBeVisible();
 await page.locator('.relationship-edit-backdrop').click({position:{x:2,y:2}});await expect(editor).toHaveCount(0);await expect(open).toHaveCount(0);
});
