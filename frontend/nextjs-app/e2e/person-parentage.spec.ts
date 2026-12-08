import {test,expect,type Page} from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
async function mount(page:Page,fail=false){
 const person=(id:number,name:string,gender='MALE')=>({id,displayName:name,gender,identityType:'MANAGED',managedCategory:'OTHER',accountStatus:'MANAGED'});
 const row=(id:number,name:string,type:string,anchor?:number,co?:number)=>({id,type,relativeToUserId:anchor,coParentUserId:co,visibilityScope:'RELATIVES',canEditManagedProfile:true,person:person(id,name,type==='Wife'||type==='Mother'||type==='Daughter'?'FEMALE':'MALE')});
 let rows:any[]=[row(2,'Father child','Father'),row(3,'My mother','Mother'),row(12,'Grandfather','Father',2),row(13,'First grandmother','Wife',12),row(14,'Second grandmother','Wife',12),row(15,'First family child','Son',12,13),row(16,'Second family child','Daughter',12,14)];const requests:any[]=[];
 await page.addInitScript(()=>localStorage.setItem('myaaptha.web-session.metadata',JSON.stringify({expiresIn:3600,receivedAtEpochMs:Date.now(),expiresAtEpochMs:Date.now()+3600000})));
 await page.route('**/api/**',async route=>{const url=new URL(route.request().url()),path=url.pathname;let value:any=[];
  if(path==='/api/auth/me')value={id:1,username:'Owner',role:'USER'};
  else if(path==='/api/profile/me')value={gender:'MALE',photos:[]};else if(path==='/api/settings/me')value={};else if(path.includes('unread'))value={count:0};
  else if(path==='/api/network/relationships')value=rows;
  else if(path==='/api/network/relationships/parent-options')value=url.searchParams.get('parentUserId')==='12'?[person(13,'First grandmother','FEMALE'),person(14,'Second grandmother','FEMALE')]:url.searchParams.get('parentUserId')==='2'?[person(3,'My mother','FEMALE')]:[];
  else if(path==='/api/network/relationships/2'&&route.request().method()==='PUT'){
   const body=route.request().postDataJSON();requests.push(body);if(fail&&requests.length===1){await route.fulfill({status:409,json:{message:'Parent links changed. Review your selection.'}});return;}
   rows=rows.map(r=>r.id===2?{...r,person:{...r.person,displayName:body.contactName}}:r.id===12&&body.parentage?{...r,coParentUserId:body.parentage.otherParentUnknown?null:body.parentage.coParentUserId}:r);value=rows[0];
  }
  await route.fulfill({json:value});
 });await page.goto('/relationship-tree');await page.getByRole('button',{name:'Expand all',exact:true}).click();
 const card=page.locator('[data-family-person="2"] article.relationship-node');await card.focus();await card.press('Enter');await card.getByRole('button',{name:'Quick edit',exact:true}).click();
 return {requests,rows:()=>rows,dialog:page.getByRole('dialog',{name:'Edit relationship',exact:true})};
}

test('editing a father selects his own mother and separates her child family without moving siblings',async({page},info)=>{
 const state=await mount(page),dialog=state.dialog,choice=dialog.getByRole('combobox',{name:'Mother of Father child',exact:true});
 await expect(choice).toBeVisible();await expect(choice).toHaveValue('unknown');await choice.selectOption('14');
 expect((await new AxeBuilder({page}).include('.relationship-edit-dialog').withTags(['wcag2a','wcag2aa','wcag21aa']).analyze()).violations).toEqual([]);
 await page.screenshot({path:info.outputPath('choose-person-mother.png'),fullPage:true});await dialog.getByRole('button',{name:'Save',exact:true}).click();await expect(dialog).toHaveCount(0);
 expect(state.requests[0].parentage).toEqual({relationshipId:12,expectedCoParentUserId:null,coParentUserId:14,otherParentUnknown:false});expect(state.requests[0].coParentUserId).toBeUndefined();
 const graph=page.locator('.family-diagram');await expect(graph.locator('[data-parent-group="12:14"]')).toHaveAttribute('data-children','2,16');await expect(graph.locator('[data-parent-group="12:13"]')).toHaveAttribute('data-children','15');
 expect(state.rows().find(r=>r.id===15).coParentUserId).toBe(13);
 const colors=await graph.locator('[data-parent-group^="12:"]').evaluateAll(nodes=>nodes.map(n=>(n as SVGElement).style.getPropertyValue('--parent-family-color')));expect(new Set(colors).size).toBe(2);
 await graph.getByRole('button',{name:'100%',exact:true}).click();await graph.getByRole('searchbox',{name:'Find a person in this family',exact:true}).fill('Grandfather');await graph.getByRole('button',{name:'Grandfather',exact:true}).click();
 await page.screenshot({path:info.outputPath('separate-mother-families.png'),fullPage:true});
});

test('a rejected parent edit keeps the selected mother and can be retried',async({page})=>{
 const state=await mount(page,true),dialog=state.dialog,choice=dialog.getByRole('combobox',{name:'Mother of Father child',exact:true});
 await choice.selectOption('13');await dialog.getByRole('button',{name:'Save',exact:true}).click();await expect(dialog.getByRole('alert')).toContainText('Parent links changed');await expect(choice).toHaveValue('13');expect(state.rows().find(r=>r.id===12).coParentUserId).toBeUndefined();
 await dialog.getByRole('button',{name:'Save',exact:true}).click();await expect(dialog).toHaveCount(0);expect(state.rows().find(r=>r.id===12).coParentUserId).toBe(13);
});


test('parent arrows terminate at cards and relationship badges do not overlap branch controls in every view',async({page},info)=>{
 const state=await mount(page);await state.dialog.getByRole('button',{name:'Cancel',exact:true}).click();
 for(const view of ['Modern','Heritage','Compact']){
  await page.locator('.relationship-tree-section').getByRole('button',{name:new RegExp(view)}).click();
  await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
  const graph=page.locator('.family-diagram');const boxes=await graph.locator('[data-family-person]').evaluateAll(nodes=>nodes.map(n=>{const card=n.querySelector('.relationship-node,.self-node')!,label=card.querySelector('.compact-relationship-label'),marker=n.querySelector('.family-branch-marker'),name=card.querySelector('.relationship-identity>strong');const box=(el:Element|null)=>el?.getBoundingClientRect().toJSON();return {id:n.getAttribute('data-family-person'),top:(n as HTMLElement).offsetTop,card:box(card),label:box(label),marker:box(marker),name:box(name)};}));
  for(const b of boxes){if(b.label){expect(b.label.top).toBeGreaterThanOrEqual(b.card.top-1);expect(b.label.bottom).toBeLessThanOrEqual(b.card.bottom+1);if(b.marker)expect(Math.min(b.label.right,b.marker.right)-Math.max(b.label.left,b.marker.left)<=0||Math.min(b.label.bottom,b.marker.bottom)-Math.max(b.label.top,b.marker.top)<=0,view+' person '+b.id+' badge and branch button').toBe(true);}if(b.name)expect(b.name.bottom).toBeLessThanOrEqual(b.card.bottom+1);}
  const drops=await graph.locator('.family-child-group path[data-child]').evaluateAll(paths=>paths.map(p=>({id:p.getAttribute('data-child'),d:p.getAttribute('d')})));
  for(const drop of drops){const node=boxes.find(b=>b.id===drop.id)!;expect(Number(drop.d!.match(/V ([0-9.]+)$/)![1])).toBeCloseTo(node.top-1,3);}
  await graph.getByRole('button',{name:'100%',exact:true}).click();await graph.getByRole('searchbox',{name:'Find a person in this family',exact:true}).fill('Grandfather');await graph.getByRole('button',{name:'Grandfather',exact:true}).click();await graph.locator('.family-diagram-viewport').screenshot({path:info.outputPath('parent-family-'+view.toLowerCase()+'.png')});
 }
});
