import {test,expect,type Page} from '@playwright/test';

async function setup(page:Page,enabled=true){
 const sent:unknown[]=[];
 await page.addInitScript(()=>localStorage.setItem('myaaptha.web-session.metadata',JSON.stringify({expiresIn:3600,receivedAtEpochMs:Date.now(),expiresAtEpochMs:Date.now()+3600000})));
 await page.route('**/api/**',async route=>{
  const req=route.request(),path=new URL(req.url()).pathname;
  let json:unknown=[];
  if(path==='/api/auth/me')json={id:1,username:'Robin',role:'USER'};
  if(path==='/api/profile/me')json={photos:[],gender:'OTHER'};
  if(path==='/api/settings/me')json={};
  if(path.includes('unread'))json={count:0};
  if(path==='/api/ai/preferences')json={aiEnabled:true,allowSensitiveData:enabled};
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
