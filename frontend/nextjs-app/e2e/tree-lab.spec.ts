import {test,expect} from '@playwright/test';
import {build,branch,predicate} from '../app/tree-lab/data';

test('large synthetic graph has valid branches and exact filters',()=>{
 const data=build();
 expect(data.nodes.length).toBeGreaterThan(100000);
 expect(data.levels).toHaveLength(60);
 expect(data.groups[0].members).toHaveLength(4);
 expect(new Set(data.groups[0].children.map(x=>data.nodes[x-1].relationship?.coParentUserId)).size).toBe(3);
 for(const id of [...data.levels,data.nodes.length]){
  const {layout,people}=branch(data,id,2);
  expect(layout.positions.size).toBe(people.length);
  expect(new Set(Array.from(layout.positions.values(),p=>p.x+','+p.y)).size).toBe(people.length);
 }
 const last=branch(data,data.nodes.length,60);
 for(const query of ['स्तर ६०','స్థాయి ౬౦','show me level sixty']){
  expect(predicate(query)(data.nodes[data.nodes.length-1])).toBe(true);
  expect(predicate(query)(data.nodes[0])).toBe(false);
 }
 expect(new Set(last.people.map(p=>p.level)).size).toBe(60);
 for(const term of ['gender:female age:30-50','place:"New Delhi"','profession:Teacher','relation:Wife','surname:Reddy level:60','Ravi Rao']){
  expect(data.nodes.some(predicate(term)),term).toBeTruthy();
 }
 console.log('Synthetic nodes',data.nodes.length,'households',data.groups.length);
});

test('tree lab searches all levels by text and voice without member calls',async({page})=>{
 test.setTimeout(120000);
 const calls:string[]=[];
 await page.route('**/api/**',route=>{calls.push(route.request().url());return route.fulfill({json:[]});});
 await page.addInitScript(()=>{Object.assign(window,{SpeechRecognition:class{
  onresult?:(e:unknown)=>void;
  start(){this.onresult?.({results:[[{transcript:document.body.dataset.say||'Level sixty.'}]]});}
  abort(){}
 }});});
 await page.goto('/tree-lab');
 await expect(page.locator('.labNode')).toHaveCount(12,{timeout:20000});
 await page.getByText(/Whole tree map/).click();
 const map=page.locator('.generationMap');
 await expect(map.locator('canvas')).toHaveAttribute('height','840');
 await map.locator('canvas').click({position:{x:5,y:7}});
 await expect(map).toContainText('Person 3 of 4');
 await map.getByRole('button',{name:'Next person'}).click();
 await expect(map).toContainText('Person 4 of 4');
 await map.getByRole('combobox').selectOption('60');
 await expect(page.getByLabel('Jump to level')).toHaveValue('60');
 await page.getByText(/Whole tree map/).click();
 await page.getByRole('button',{name:'Last person'}).click();
 await page.getByLabel('Branch depth').selectOption('60');
 await expect(page.locator('.labNode').filter({hasText:'Founder'})).toHaveCount(1);
 await page.getByLabel('Branch depth').selectOption('1');
 await page.getByLabel('Search all people').fill('gender:female age:30-50');
 await expect(page.getByRole('status')).toHaveText(/^[1-9].* matches/,{timeout:30000});
 console.log(await page.getByRole('status').innerText());
 await page.getByText('Voice search',{exact:true}).click();
 await page.getByRole('button',{name:'Speak to search'}).click();
 await expect(page.getByLabel('Jump to level')).toHaveValue('60',{timeout:20000});
 await page.getByRole('button',{name:'Next',exact:true}).click();
 const speak=page.getByRole('button',{name:'Speak to search'});
 await speak.click();
 await expect(page.getByRole('status')).toHaveText(/^[1-9].* matches/);
 await page.evaluate(()=>{document.body.dataset.say='Next page';});
 await speak.click();
 await expect(page.getByRole('button',{name:'Previous page'})).toBeEnabled();
 await page.getByRole('button',{name:'Last match'}).click();
 await expect(page.getByRole('button',{name:'Next page'})).toBeDisabled();
 await expect(page.locator('h2')).toContainText('#');
 expect(calls.filter(x=>x.includes('/network/'))).toEqual([]);
});
