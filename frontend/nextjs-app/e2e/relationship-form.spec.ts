import {test,expect,type Page} from '@playwright/test';
async function mount(page:Page){
 await page.addInitScript(()=>localStorage.setItem('myaaptha.web-session.metadata',JSON.stringify({expiresIn:3600,receivedAtEpochMs:Date.now(),expiresAtEpochMs:Date.now()+3600000})));
 let submitted:Record<string,unknown>|undefined;
 await page.route('**/api/**',async route=>{
  const path=new URL(route.request().url()).pathname;let data:unknown=[];
  if(path==='/api/auth/me')data={id:1,username:'Owner',role:'USER'};
  else if(path==='/api/profile/me')data={photos:[]};
  else if(path==='/api/settings/me')data={};
  else if(path.includes('unread'))data={count:0};
  else if(path==='/api/network/relationships/add-person'){
   submitted=route.request().postDataJSON();data={id:4,type:submitted!.type,person:{id:2,displayName:'Test person',identityType:submitted!.identityType,accountStatus:'MANAGED',gender:submitted!.gender}};
  }
  await route.fulfill({json:data});
 });
 await page.goto('/relationship-tree');const panel=page.locator('#add-network-person');await panel.locator(':scope > summary').click();
 return {panel,submitted:()=>submitted};
}
test('dropdowns filter by typing and support Enter, arrows and Escape',async({page})=>{
 const {panel,submitted}=await mount(page),relation=panel.locator('.quick-add-relationship');
 await relation.locator('summary').focus();await page.keyboard.type('Husband');
 const input=relation.getByRole('searchbox',{name:'Search relation'});
 await expect(input).toBeFocused();await expect(input).toHaveValue('Husband');await input.press('Enter');
 await expect(relation.locator('summary')).toHaveText('Husband');expect(submitted()).toBeUndefined();
 await relation.locator('summary').click();await expect(input).toBeFocused();await input.fill('no such relation');await input.press('Enter');
 await expect(relation.getByRole('status')).toHaveText('No matching options');expect(submitted()).toBeUndefined();
 await input.press('Escape');await expect(relation).not.toHaveAttribute('open');await expect(relation.locator('summary')).toBeFocused();
 await relation.locator('summary').press('ArrowDown');await input.press('ArrowDown');await page.keyboard.press('ArrowDown');await page.keyboard.press('Enter');
 await expect(relation.locator('summary')).toHaveText('Mother');
 const country=panel.locator('.country-code-select');await country.locator('summary').focus();await page.keyboard.type('United States');const countrySearch=country.getByRole('searchbox');await expect(countrySearch).toHaveValue('United States');await countrySearch.press('Enter');await expect(country.locator('summary')).toContainText('United States');await country.locator('summary').press('ArrowDown');await countrySearch.press('Escape');await expect(country).not.toHaveAttribute('open');
});
for(const managed of [false,true])test(`personal fields and reversible checkbox work for ${managed?'managed':'account'} relationships`,async({page},info)=>{
 const {panel,submitted}=await mount(page);
 if(managed)await panel.getByRole('radio',{name:'Managed person',exact:true}).check();
 await panel.getByPlaceholder('Full name',{exact:true}).fill('Test person');
 if(!managed)await panel.getByPlaceholder('Mobile number',{exact:true}).fill('9876543210');
 const relation=panel.locator('.quick-add-relationship');await relation.locator('summary').click();await relation.getByRole('searchbox').fill('Father');await relation.getByRole('searchbox').press('Enter');
 const view=panel.locator('.quick-add-visibility');await view.locator('summary').click();await view.getByRole('searchbox').fill('Relatives');await view.getByRole('searchbox').press('Enter');
 await panel.getByRole('combobox',{name:'Gender (optional)',exact:true}).selectOption('MALE');
 const birth=panel.getByLabel('Date of birth (optional)',{exact:true});await expect(birth).toHaveCount(1);await birth.fill('1960-02-04');
 const deceased=panel.getByRole('checkbox',{name:'This person is deceased'});
 if(managed){const category=panel.locator('.managed-person-fields .searchable-select');await category.locator('summary').click();await category.getByRole('button',{name:'Memorial person',exact:true}).click();await expect(deceased).toBeChecked();}
 else await deceased.click();
 await panel.getByLabel('Date of death',{exact:true}).fill('2020-03-01');await deceased.click();await expect(deceased).not.toBeChecked();await expect(panel.getByLabel('Date of death',{exact:true})).toHaveCount(0);
 await deceased.click();await expect(panel.getByLabel('Date of death',{exact:true})).toHaveValue('');await deceased.click();await expect(deceased).not.toBeChecked();
 const boxes=await panel.locator('.quick-add-relationship,.quick-add-visibility').evaluateAll(nodes=>nodes.map(n=>n.getBoundingClientRect().top));if(!info.project.name.includes('mobile'))expect(Math.abs(boxes[0]-boxes[1])).toBeLessThan(2);
 if(!info.project.name.includes('mobile')){const controls=await panel.locator('.relationship-gender-field select,.relationship-birth-field input').evaluateAll(nodes=>nodes.map(n=>({top:n.getBoundingClientRect().top,height:n.getBoundingClientRect().height})));expect(Math.abs(controls[0].top-controls[1].top)).toBeLessThan(2);expect(Math.abs(controls[0].height-controls[1].height)).toBeLessThan(2);}
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);
 await page.screenshot({path:info.outputPath('relationship-form.png'),fullPage:true});
 await panel.getByRole('button',{name:'Add person',exact:true}).click();
 await expect.poll(()=>submitted()?.gender).toBe('MALE');expect(submitted()?.dateOfBirth).toBe('1960-02-04');expect(submitted()).not.toHaveProperty('dateOfDeath');if(managed)expect(submitted()?.managedCategory).toBe('OTHER');
});

test('spoken relationship instructions use only local voices and omit personal data',async({page})=>{
 await page.addInitScript(()=>{
  Object.defineProperty(window,'speechSynthesis',{value:{
   getVoices:()=>[{lang:'hi-IN',localService:false},{lang:'te-IN',localService:true},{lang:'en-IN',localService:true}],
   speak:(speech:SpeechSynthesisUtterance)=>{document.body.dataset.spoken=speech.lang+' '+speech.text;},
   cancel:()=>{delete document.body.dataset.spoken;}
  }});
  Object.assign(window,{SpeechSynthesisUtterance:class{constructor(public text:string){}},SpeechRecognition:class{
   onresult?:(e:unknown)=>void;
   start(){this.onresult?.({results:[[{transcript:document.body.dataset.command}]]});}
   abort(){}
  }});
 });
 const {panel,submitted}=await mount(page);
 await panel.getByText('Fill name and relationship by voice').click();
 const audio=panel.getByLabel('Read instructions aloud on this device');
 const language=panel.getByLabel('Relationship voice language');
 const body=page.locator('body');
 async function say(text:string){
  await page.evaluate(t=>{document.body.dataset.command=t;},text);
  await panel.getByRole('button',{name:/^Speak (name|relationship and name)$/}).click();
 }
 await language.selectOption('en-IN');
 await say('Sister');
 await expect(body).not.toHaveAttribute('data-spoken',/.+/);
 await audio.check();
 await panel.getByText('Repeat instructions').click();
 await expect(body).toHaveAttribute('data-spoken',/^en-IN What is their name/);
 await say('Mira');
 await expect(body).toHaveAttribute('data-spoken',/^en-IN Review/);
 await expect(body).not.toHaveAttribute('data-spoken',/Mira/);
 await language.selectOption('hi-IN');
 await say('Mother');
 await expect(panel.getByText(/No matching on-device voice/)).toBeVisible();
 await expect(body).not.toHaveAttribute('data-spoken',/.+/);
 await language.selectOption('te-IN');
 await say('అక్క');
 await expect(body).toHaveAttribute('data-spoken',/^te-IN వారి/);
 await panel.locator(':scope > summary').click();
 await expect(body).not.toHaveAttribute('data-spoken',/.+/);
 expect(submitted()).toBeUndefined();
});

test('voice draft requires review and never submits the invitation',async({page})=>{
 await page.addInitScript(()=>Object.assign(window,{SpeechRecognition:class {
  onresult?:(e:unknown)=>void;
  start(){this.onresult?.({results:[[{transcript:document.body.dataset.command}]]});}
  abort(){}
 }}));
 const {panel,submitted}=await mount(page);
 await panel.getByText('Fill name and relationship by voice').click();
 const name=panel.getByPlaceholder('Full name',{exact:true});
 const speak=panel.getByRole('button',{name:'Speak relationship and name'});
 await page.evaluate(()=>{document.body.dataset.command='Sister Mira 123';});
 await speak.click();
 await expect(panel.getByText(/Please try a family/)).toBeVisible();
 for(const [code,command,value] of [['en-IN','Sister Mira','Mira'],['te-IN','అక్క మీరా','మీరా'],['hi-IN','बहन मीरा','मीरा']]){
  await panel.getByLabel('Relationship voice language').selectOption(code);
  await page.evaluate(t=>{document.body.dataset.command=t;},command);
  await speak.click();
  await expect(name).toHaveValue('');
  await panel.getByText('Use these details').click();
  await expect(name).toHaveValue(value);
  await expect(panel.locator('.quick-add-relationship summary')).toHaveText('Sister');
  await name.clear();
 }
 async function say(text:string){
  await page.evaluate(t=>{document.body.dataset.command=t;},text);
  await panel.getByRole('button',{name:/^Speak (name|relationship and name)$/}).click();
 }
 for(const [code,relation,prompt,person] of [
  ['en-IN','Add my sister','What is their name?','Mira'],
  ['te-IN','నా అక్క','వారి పేరు చెప్పండి','మీరా'],
  ['hi-IN','मेरी बहन','उनका नाम बताएं','मीरा']
 ]){
  await panel.getByLabel('Relationship voice language').selectOption(code);
  await say(relation);
  await expect(panel.getByText(prompt,{exact:false})).toBeVisible();
  await expect(panel.getByText('Use these details')).toHaveCount(0);
  await say('123456');
  await expect(panel.getByText(/only the name/)).toBeVisible();
  await say('Wrong Name');
  await panel.getByRole('button',{name:'Change name'}).click();
  await say(person);
  await expect(name).toHaveValue('');
  await panel.getByText('Use these details').click();
  await expect(name).toHaveValue(person);
  await expect(panel.locator('.quick-add-relationship summary')).toHaveText('Sister');
  await name.clear();
 }
 await say('Mother');
 await panel.getByRole('button',{name:'Discard'}).click();
 await expect(speak).toBeVisible();
 await panel.getByPlaceholder('Email address (optional)').fill('example@example.com');
 await expect(speak).toHaveCount(0);
 expect(submitted()).toBeUndefined();
});
