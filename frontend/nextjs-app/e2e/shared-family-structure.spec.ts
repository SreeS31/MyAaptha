import {test,expect} from '@playwright/test';
test('shared family restores wife, spouse hearts, fixed generations and working zoom',async({page},info)=>{
 await page.addInitScript(()=>localStorage.setItem('myaaptha.web-session.metadata',JSON.stringify({expiresIn:3600,receivedAtEpochMs:Date.now(),expiresAtEpochMs:Date.now()+3600000})));
 const owner={id:5,displayName:'Vighneshwar',gender:'MALE',accountStatus:'ACTIVE',identityType:'ACCOUNT'};
 const names:Record<number,string>={88:'Sreelatha',10:'Father',12:'Mother',11:'Grandfather',90:'Wife father',91:'Wife mother',7:'Brother',8:'Brother wife',13:'Child'};
 const nodes=[[88,'Wife',5,null],[10,'Father',5,null],[12,'Mother',5,null],[11,'Father',10,null],[90,'Father',88,null],[91,'Mother',88,null],[7,'Brother',5,null],[8,'Wife',7,null],[13,'Son',5,88]].map(([id,relationship,anchorId,coParentId])=>({relationshipId:id,relationship,anchorId,coParentId,anchorVisible:true,visibilityScope:id===88?'FRIENDS':'RELATIVES',person:{...owner,id,displayName:names[id as number],gender:['Wife','Mother'].includes(relationship as string)?'FEMALE':'MALE'}}));
 let writes=0;const paths:string[]=[];
 await page.route('**/api/**',async route=>{const path=new URL(route.request().url()).pathname;paths.push(path);if(route.request().method()!=='GET'&&!path.endsWith('/heartbeat'))writes++;let data:unknown=[];
  if(path==='/api/auth/me')data={id:88,username:'Sreelatha',role:'USER'};
  else if(path==='/api/profile/me')data={firstName:'Sreelatha',gender:'FEMALE',photos:[]};
  else if(path==='/api/settings/me')data={};else if(path.includes('unread'))data={count:0};
  else if(path==='/api/network/shared-trees')data={items:[{owner,audience:'RELATIVES',people:nodes.length}],nextCursor:null};
  else if(path==='/api/network/shared-trees/5')data={owner,audience:'RELATIVES',readOnly:true,nodes,edges:[]};
  await route.fulfill({json:data});
 });
 await page.goto('/relationship-tree?view=tree');const shared=page.getByRole('region',{name:'Shared relationship trees'});await shared.getByRole('button',{name:/Vighneshwar.*shared people/}).click();await shared.getByRole('button',{name:'Expand all',exact:true}).click();
 const graph=shared.locator('.family-diagram');const generation=async(id:number)=>graph.locator(`[data-family-person="${id}"]`).getAttribute('data-generation');
 await expect(graph.getByRole('button',{name:'View Sreelatha',exact:true})).toBeVisible();await expect(graph.locator('[data-parent-pair="5:88"] .family-pair-heart')).toContainText('♥');
 for(const id of [5,88,7,8])expect(await generation(id)).toBe('0');for(const id of [10,12,90,91])expect(await generation(id)).toBe('-1');expect(await generation(11)).toBe('-2');expect(await generation(13)).toBe('1');
 await expect(graph.locator('[data-parent-group="5:88"]')).toHaveAttribute('data-children','13');
 const slider=graph.getByRole('slider');const old=Number(await slider.inputValue());await graph.getByRole('button',{name:'Zoom in',exact:true}).click();await expect.poll(async()=>Number(await slider.inputValue())).toBeGreaterThan(old);const bigger=Number(await slider.inputValue());await graph.getByRole('button',{name:'Zoom out',exact:true}).click();await expect.poll(async()=>Number(await slider.inputValue())).toBeLessThan(bigger);
 await graph.getByRole('button',{name:'100%',exact:true}).click();await expect(slider).toHaveValue('1');
 for(const mode of ['Compact','Heritage','Modern']){await shared.getByRole('group',{name:'Shared family display'}).getByRole('button',{name:mode,exact:true}).click();await expect.poll(async()=>graph.locator('.shared-family-person').evaluateAll(elements=>new Set(elements.map(e=>(e as HTMLElement).offsetHeight)).size)).toBe(1);for(const id of [5,88,7,8])expect(await generation(id)).toBe('0');}
 await graph.getByRole('button',{name:'View Sreelatha',exact:true}).click();await expect(shared.locator('aside')).toContainText('Wife of Vighneshwar');await expect(shared.locator('aside')).toContainText('Contact details are private');expect(writes).toBe(0);expect(paths.some(p=>p.includes('/search-metadata')||p.startsWith('/api/people/'))).toBe(false);
 await page.screenshot({path:info.outputPath('restored-shared-family.png'),fullPage:true});
});
