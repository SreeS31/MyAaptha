import {test,expect,type Page} from '@playwright/test';

test('anniversary drafts require consent and clear when switching occasions',async({page})=>{
 const sent=await setup(page);
 const reads:unknown[]=[];
 await page.route('**/api/ai/companion/anniversaries',route=>{
  reads.push(route.request().postDataJSON());
  return route.fulfill({json:[{name:'Sam',date:'2027-01-02',source:'People calendar'}]});
 });
 await page.getByRole('button',{name:/Anniversary greetings/}).click();
 expect(reads).toHaveLength(0);
 await page.getByText('Show my upcoming anniversaries').click();
 await page.getByLabel('Greeting language').selectOption('te');
 await page.getByText(/Sam.*02-01-2027/).click();
 expect(reads).toEqual([{zone:expect.any(String),consent:true}]);
 await expect(page.getByLabel(/Greeting draft/)).toHaveValue(/వివాహ వార్షికోత్సవ/);
 await page.getByRole('button',{name:/Birthday greetings/}).click();
 await expect(page.getByLabel(/Greeting draft/)).toHaveCount(0);
 expect(sent).toEqual([]);
});

test('Hindi greeting reads only through a local voice and stops on edit',async({page})=>{
 await page.addInitScript(()=>{
  Object.defineProperty(window,'SpeechSynthesisUtterance',{value:class {constructor(public text:string){}}});
  Object.defineProperty(window,'speechSynthesis',{value:{
   getVoices:()=>[{lang:'hi-IN',localService:false},{lang:'hi-IN',localService:true}],
   speak:(u:SpeechSynthesisUtterance)=>{document.body.dataset.voice=u.voice?.localService?u.lang:'remote';},
   cancel:()=>{document.body.dataset.voice='stopped';}
  }});
 });
 const sent=await setup(page);
 await page.route('**/api/ai/companion/birthdays',route=>route.fulfill({json:[{name:'Ravi',date:'2026-12-31',source:'Calendar'}]}));
 await page.getByRole('button',{name:/Birthday greetings/}).click();
 await page.getByText('Show my upcoming birthdays').click();
 await page.getByLabel('Greeting language').selectOption('hi');
 await page.getByText(/1\. Ravi/).click();
 const draft=page.getByLabel(/Greeting draft/);
 await expect(draft).toHaveValue(/जन्मदिन/);
 await page.getByText('Read greeting aloud').click();
 await expect(page.locator('body')).toHaveAttribute('data-voice','hi-IN');
 await draft.fill('नया संदेश');
 await expect(page.locator('body')).toHaveAttribute('data-voice','stopped');
 expect(sent).toEqual([]);
});

test('birthday pilot drafts locally in both languages and clears with chat',async({page})=>{
 const sent=await setup(page);
 const reads:unknown[]=[];
 await page.route('**/api/ai/companion/birthdays',route=>{
  reads.push(route.request().postDataJSON());
  return route.fulfill({json:reads.length>2?[]:['2026-12-31','2027-01-01'].map(date=>({name:'Sam',date,source:'Calendar'}))});
 });
 await page.getByRole('button',{name:/Birthday greetings/}).click();
 const panel=page.getByRole('region',{name:'Birthday assistant'});
 const lookup=panel.getByText('Show my upcoming birthdays');
 expect(reads).toHaveLength(0);
 await lookup.click();
 await panel.getByText(/1\. Sam/).click();
 const area=panel.getByLabel(/Greeting draft/);
 await expect(area).toHaveValue(/^Happy birthday, Sam/);
 await area.fill('Private edit');
 await panel.getByText('Discard greeting').click();
 await lookup.click();
 await panel.getByLabel('Greeting language').selectOption('te');
 await panel.getByText(/2\. Sam/).click();
 await expect(area).toHaveValue(/పుట్టినరోజు/);
 await panel.getByText('Discard greeting').click();
 await lookup.click();
 await expect(panel.getByText(/No visible birthdays/)).toBeVisible();
 await page.getByText('Clear chat',{exact:true}).click();
 await expect(panel).toHaveCount(0);
 expect(reads).toEqual(Array(3).fill({consent:true,zone:expect.any(String)}));
 expect(sent).toEqual([]);
});

async function setup(page:Page,enabled=true){
 const sent:unknown[]=[];
 let note:{text:string|null;revision:string|null}={text:null,revision:null};
 await page.addInitScript(()=>localStorage.setItem('myaaptha.web-session.metadata',JSON.stringify({expiresIn:3600,receivedAtEpochMs:Date.now(),expiresAtEpochMs:Date.now()+3600000})));
 await page.route('**/api/**',async route=>{
  const req=route.request(),path=new URL(req.url()).pathname;
  let json:unknown=[];
  if(path==='/api/auth/me')json={id:1,username:'Robin',role:'USER'};
  if(path==='/api/profile/me')json={photos:[],gender:'OTHER'};
  if(path==='/api/settings/me')json={};
  if(path.includes('unread'))json={count:0};
  if(path==='/api/ai/preferences')json={aiEnabled:true,allowSensitiveData:enabled,allowPersonalization:enabled};
  if(path==='/api/ai/companion/memory'){
   if(req.method()==='PUT')note={text:req.postDataJSON().text,revision:'rev1'};
   if(req.method()==='DELETE')note={text:null,revision:null};
   json=note;
  }
  if(path==='/api/ai/help')json={aiConfigured:true};
  if(path==='/api/ai/companion'){
   sent.push(req.postDataJSON());
   json={answer:'What would you like to change?'};
  }
  await route.fulfill({json});
 });
 await page.goto('/myaaptha-ai');
 return sent;
}

test('companion asks for consent, uses recent context and clears the session',async({page})=>{
 const sent=await setup(page);
 const area=page.locator('section[aria-labelledby="companion-title"]');
 await area.getByRole('button',{name:/Career/}).click();
 const input=area.getByRole('textbox'),send=area.getByRole('button',{name:'Send',exact:true});
 const first=await input.inputValue();
 await expect(send).toBeDisabled();
 expect(sent).toHaveLength(0);
 await area.getByRole('checkbox').check();
 await send.click();
 await expect(area.getByRole('log')).toContainText('What would you like to change?');
 await page.evaluate(()=>Object.defineProperty(window,'speechSynthesis',{configurable:true,value:{
  getVoices:()=>[{lang:'en',localService:false}],speak:()=>{throw Error('Remote voice selected');}
 }}));
 await area.getByRole('button',{name:'Read aloud'}).click();
 await expect(area.getByRole('alert')).toContainText('only uses local voices');
 await input.fill('I need shorter hours');
 await send.click();
 await expect(area.getByText('What would you like to change?',{exact:true})).toHaveCount(2);
 expect(sent[1]).toEqual({message:'I need shorter hours',consent:true,history:[
  {role:'user',content:first},{role:'assistant',content:'What would you like to change?'}]});
 await area.getByRole('button',{name:'Clear chat'}).click();
 await expect(area.getByRole('log')).toHaveCount(0);
 await expect(area.getByRole('checkbox')).not.toBeChecked();
 expect(await page.evaluate(()=>JSON.stringify([localStorage,sessionStorage]))).not.toContain('shorter hours');
});
test('companion respects disabled sensitive processing',async({page})=>{
 const sent=await setup(page,false);
 const area=page.locator('section[aria-labelledby="companion-title"]');
 await expect(area.getByRole('link',{name:'AI controls'})).toHaveAttribute('href','/ai-activity');
 await expect(area.getByRole('button',{name:'Send',exact:true})).toBeDisabled();
 expect(sent).toHaveLength(0);
});

test('memory is saved separately, shared by choice and deletable',async({page})=>{
 const sent=await setup(page);
 const area=page.locator('section[aria-labelledby="companion-title"]');
 await area.locator('summary').click();
 await area.getByText('View or create note').click();
 await area.getByLabel('My saved context').fill('I study at night');
 await area.getByText('Save to my account').click();
 const share=area.getByLabel(/Include this note/);
 await expect(share).not.toBeChecked();
 await share.check();
 await area.getByLabel(/I agree/).check();
 await area.getByLabel('Your message').fill('Plan my week');
 await area.getByRole('button',{name:'Send',exact:true}).click();
 await expect(area.getByRole('log')).toContainText('What would you like');
 expect(sent[0]).toEqual({message:'Plan my week',consent:true,history:[],memoryRevision:'rev1'});
 await area.getByRole('button',{name:'Clear chat',exact:true}).click();
 await area.locator('summary').click();
 await area.getByText('View or create note').click();
 await expect(share).not.toBeChecked();
 await expect(area.getByLabel('My saved context')).toHaveValue('I study at night');
 await area.getByText('Delete saved note').click();
 await area.getByText('Confirm deletion').click();
 await expect(area.getByLabel('My saved context')).toHaveValue('');
});

test('voice reviews text before sending and speaks the answer locally',async({page})=>{
 await page.addInitScript(()=>{
  class Recognition {
   onresult?:(event:unknown)=>void;
   onend?:()=>void;
   start(){this.onresult?.({results:[[{transcript:'My voice draft'}]]});this.onend?.();}
   abort(){}
  }
  Object.defineProperty(window,'SpeechRecognition',{value:Recognition});
  Object.defineProperty(window,'SpeechSynthesisUtterance',{value:class {constructor(public text:string){}}});
  Object.defineProperty(window,'speechSynthesis',{value:{
   getVoices:()=>[{lang:'en-IN',localService:true}],cancel:()=>{},
   speak:(reply:{text:string})=>{document.body.dataset.spoken=reply.text;}
  }});
 });
 const sent=await setup(page);
 const area=page.locator('section[aria-labelledby="companion-title"]');
 const talk=area.getByText('Tap to speak');
 await expect(talk).toBeDisabled();
 await area.getByLabel(/I agree/).check();
 await area.getByLabel('Voice language').selectOption('en-IN');
 await talk.click();
 await expect(area.getByLabel('Your message')).toHaveValue('My voice draft');
 expect(sent).toHaveLength(0);
 await area.getByLabel('Your message').fill('Edited transcript');
 await area.getByRole('button',{name:'Send',exact:true}).click();
 await expect(page.locator('body')).toHaveAttribute('data-spoken','What would you like to change?');
 expect(sent[0]).toEqual({message:'Edited transcript',history:[],consent:true});
});
