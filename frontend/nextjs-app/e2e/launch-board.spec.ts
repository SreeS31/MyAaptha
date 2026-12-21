import {test,expect,type Page} from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
test('agent roadmap waits for review and recognizes renamed tasks',async({page})=>{
 const state=await mount(page,true,false,true);
 const roadmap=page.locator('#agent-roadmap');
 await roadmap.locator('summary').first().click();
 await roadmap.getByText(/2\. Pilot birthday/).click();
 await roadmap.getByRole('button',{name:'Review draft'}).click();
 const editor=page.getByRole('region',{name:'Task editor'});
 await expect(editor.getByLabel('Module')).toHaveValue('M12');
 expect(state.saved()).toBeUndefined();
 await editor.getByLabel('Title').fill('Greeting experiment');
 await editor.getByRole('button',{name:'Add task'}).click();
 await roadmap.getByRole('button',{name:'Open T2'}).click();
 await expect(editor.getByLabel('Title')).toHaveValue('Greeting experiment');
 expect(state.saved().status).toBe('BACKLOG');
});
async function mount(page:Page,admin=true,populated=false,roadmap=false){
 const modules=[{key:'family',name:'Relationships',summary:'Family trees and connections',version:1},{key:'chat',name:'Messaging',summary:'Private and circle messages',version:1}];
 if(roadmap)modules.push({key:'M12',name:'AI assistance',summary:'Controls',version:1});
 const original={key:'T1',moduleKey:'family',title:'Family tree export',originalIdea:'Export the family tree',brief:'Export a readable family tree.',acceptance:'Verify export output.',recommendations:'',questions:'',status:'BACKLOG',owner:'Product',priority:'NORMAL',version:1,updatedAt:'2026-12-03T00:00:00Z'};const tasks=[original];let saved:any;
 if(populated)tasks.push({...original,key:'T2',moduleKey:'chat',title:'Verify notification delivery',status:'BLOCKED',owner:'Integrations',priority:'HIGH',questions:'Configure a push provider and record delivery on a physical device.'},{...original,key:'T3',moduleKey:'chat',title:'Conversation accessibility',status:'IN_PROGRESS',owner:'Frontend',brief:'Review keyboard navigation, focus indicators and contrast.'},{...original,key:'T4',title:'Relationship display',status:'DONE',brief:'Responsive family tree layouts and person details.'});
 await page.addInitScript(()=>localStorage.setItem('myaaptha.web-session.metadata',JSON.stringify({expiresIn:3600,receivedAtEpochMs:Date.now(),expiresAtEpochMs:Date.now()+3600000})));
 await page.route('**/api/**',async route=>{const path=new URL(route.request().url()).pathname,method=route.request().method();let data:unknown=[];
  if(path==='/api/auth/me')data={id:1,username:'Admin',role:admin?'ADMIN':'USER'};
  else if(path==='/api/admin/launch-board')data={modules,tasks,aiConfigured:false,baselineDate:'2026-11-09'};
  else if(path.endsWith('/analyze')){const idea=route.request().postDataJSON().idea,duplicate=idea==='Export the family tree';data={mode:duplicate?'DUPLICATE':'RULES',notice:duplicate?'This task is already assigned.':'Structured draft ready for review.',draft:{...original,key:undefined,version:0,title:'Family export improvements',originalIdea:idea,brief:'Add accessible print controls.',acceptance:'Verify keyboard and mobile export.',recommendations:'Review readable labels.',questions:'Confirm output format.'},matches:[{task:original,score:.8,reason:'Related wording; review this task.'}]};}
  else if(path.includes('/tasks')&&(method==='POST'||method==='PUT')){saved=route.request().postDataJSON();data={...saved,key:method==='PUT'?'T1':'T2',version:saved.version+1,updatedAt:'2026-12-03T01:00:00Z'};if(method==='POST')tasks.push(data as typeof original);else tasks[0]=data as typeof original;}
  else if(path.endsWith('/history'))data=[{snapshot:original,changedAt:'2026-12-03T00:00:00Z'}];
  else if(path.endsWith('/modules')&&method==='POST'){const value=route.request().postDataJSON();data={...value,key:'new',version:1};modules.push(data as typeof modules[0]);}
  await route.fulfill({json:data});
 });await page.goto('/launch-board');return {saved:()=>saved};
}
test('admin refines an idea and merges it without losing existing scope',async({page},info)=>{
 const state=await mount(page);await page.getByRole('button',{name:'+ Add idea',exact:true}).click();const panel=page.getByRole('region',{name:'Add an idea',exact:true});await panel.getByLabel('Your task or idea').fill('Please add print controls to the family tree export');await panel.getByRole('button',{name:'Refine & check existing tasks'}).click();await panel.getByRole('button',{name:'Update this task'}).click();
 const editor=page.getByRole('region',{name:'Task editor'});await expect(editor.getByLabel('Implementation brief')).toHaveValue(/Export a readable family tree/);await expect(editor.getByLabel('Implementation brief')).toHaveValue(/Add accessible print controls/);await editor.getByRole('button',{name:'Save changes',exact:true}).click();await expect.poll(()=>state.saved()?.version).toBe(1);await expect(page.locator('.launch-notice[role=status]')).toContainText('Existing task updated');expect(state.saved().originalIdea).toBe('Export the family tree');await page.screenshot({path:info.outputPath('launch-board.png'),fullPage:true});
});
test('duplicate opens existing task and new modules remain editable',async({page})=>{
 await mount(page);await page.getByRole('button',{name:'+ Add idea',exact:true}).click();const panel=page.getByRole('region',{name:'Add an idea',exact:true});await panel.getByLabel('Your task or idea').fill('Export the family tree');await panel.getByRole('button',{name:'Refine & check existing tasks'}).click();await expect(panel.getByRole('status')).toContainText('already assigned');await expect(page.getByRole('region',{name:'Task editor'})).toHaveCount(0);await panel.getByRole('button',{name:'Open task',exact:true}).click();await expect(page.getByRole('region',{name:'Task editor'}).getByLabel('Title')).toHaveValue('Family tree export');await page.getByRole('region',{name:'Task editor'}).getByRole('button',{name:'Close editor'}).click();
 await page.getByRole('button',{name:'+ Module',exact:true}).click();const form=page.getByRole('region',{name:'Module editor'});await form.getByLabel('Module name').fill('Accessibility');await form.getByLabel('Scope').fill('Inclusive navigation and readable content');await form.getByRole('button',{name:'Save module'}).click();await page.getByRole('button',{name:'Module status',exact:true}).click();await expect(page.locator('.launch-module-name').filter({hasText:'Accessibility'})).toBeVisible();
});
test('members cannot open the administration page',async({page})=>{await mount(page,false);await expect(page).toHaveURL(/\/dashboard/,{timeout:15000});await expect(page.getByRole('heading',{name:'Launch board',exact:true})).toHaveCount(0);});

test('board moves persist task versions and module progress uses real statuses',async({page},info)=>{
 const state=await mount(page);
 const planned=page.getByRole('region',{name:'Planned tasks',exact:true});
 await expect(planned.getByRole('button',{name:'Family tree export',exact:true})).toBeVisible();
 await planned.getByLabel('Move Family tree export',{exact:true}).selectOption('IN_PROGRESS');
 await expect.poll(()=>state.saved()?.status).toBe('IN_PROGRESS');
 const working=page.getByRole('region',{name:'In progress tasks',exact:true});
 await expect(working.getByRole('button',{name:'Family tree export',exact:true})).toBeVisible();
 await working.getByLabel('Move Family tree export',{exact:true}).selectOption('DONE');
 await expect.poll(()=>state.saved()?.version).toBe(2);
 await expect(page.getByRole('region',{name:'Done tasks',exact:true}).getByText('Completion evidence recorded',{exact:false})).toBeVisible();
 await expect(page.getByRole('progressbar',{name:'Overall task completion'})).toHaveAttribute('value','1');
 expect((await new AxeBuilder({page}).include('.launch-board').withTags(['wcag2a','wcag2aa','wcag21aa']).analyze()).violations).toEqual([]);
 await page.screenshot({path:info.outputPath('launch-colour-board.png'),fullPage:true});
 await page.getByRole('button',{name:'Module status',exact:true}).click();
 const module=page.locator('.launch-module-summary').filter({hasText:'Relationships'});
 await module.locator('summary').click();
 await expect(module.getByRole('table')).toBeVisible();
 await expect(module.getByRole('progressbar',{name:'Relationships completion'})).toHaveAttribute('value','1');
 await expect(module.locator('.launch-status.status-done')).toHaveText('Done');
 await page.screenshot({path:info.outputPath('launch-module-status.png'),fullPage:true});
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBeTruthy();
});

test('dragging a task updates the same persisted status as the move menu',async({page},info)=>{
 test.skip(info.project.name.toLowerCase().includes('mobile'),'Touch users use the accessible Move to control.');
 const state=await mount(page);
 const card=page.locator('.launch-kanban-card').filter({hasText:'Family tree export'});
 await card.dragTo(page.getByRole('region',{name:'Needs input tasks',exact:true}));
 await expect.poll(()=>state.saved()?.status).toBe('BLOCKED');
 await expect(page.getByRole('region',{name:'Needs input tasks',exact:true}).getByRole('button',{name:'View required input'})).toBeVisible();
});

test('populated lanes are readable and fit desktop and mobile layouts',async({page},info)=>{
 await mount(page,true,true);
 await expect(page.getByRole('progressbar',{name:'Overall task completion'})).toHaveAttribute('max','4');
 for(const name of ['Planned tasks','In progress tasks','Needs input tasks','Done tasks']){
  const lane=page.getByRole('region',{name,exact:true});
  await expect(lane.locator('.launch-kanban-card')).toHaveCount(1);
  await expect(lane.getByRole('heading')).toHaveCSS('color','rgb(255, 255, 255)');
 }
 const cards=await page.locator('.launch-kanban-card').evaluateAll(nodes=>nodes.map(node=>({left:node.getBoundingClientRect().left,right:node.getBoundingClientRect().right})));
 const viewportWidth=page.viewportSize()?.width||1280;
 expect(cards.every(card=>card.left>=0&&card.right<=viewportWidth)).toBeTruthy();
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBeTruthy();
 await page.screenshot({path:info.outputPath('launch-populated-board.png'),fullPage:true});
 await page.getByRole('button',{name:'Module status',exact:true}).click();
 await page.locator('.launch-module-summary').filter({hasText:'Messaging'}).locator('summary').click();
 await expect(page.getByRole('table',{name:'Tasks in Messaging'})).toBeVisible();
 await page.screenshot({path:info.outputPath('launch-populated-modules.png'),fullPage:true});
});
