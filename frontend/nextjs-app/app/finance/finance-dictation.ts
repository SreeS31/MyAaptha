import type {PlanItem} from '../lib/household-finance';

export const languages={
 'en-IN':{label:'English',income:'Salary 50000 monthly',expense:'Home rent 15000 monthly',periods:'monthly, quarterly, yearly, once'},
 'te-IN':{label:'తెలుగు',income:'నెలకు జీతం 50000',expense:'ఇంటి అద్దె 15000 నెలకు',periods:'నెలకు, ప్రతి మూడు నెలలకు, సంవత్సరానికి, ఒక్కసారి'},
 'hi-IN':{label:'हिन्दी',income:'हर महीने वेतन 50000',expense:'घर का किराया 15000 हर महीने',periods:'हर महीने, हर तीन महीने, सालाना, एक बार'}
};

const periods:Record<PlanItem['frequency'],string[]>={
 MONTHLY:['monthly','per month','every month','నెలకు','నెలకి','ప్రతి నెల','నెలవారీ','हर महीने','प्रति माह','मासिक','महीने का'],
 QUARTERLY:['quarterly','every three months','త్రైమాసికం','ప్రతి మూడు నెలలకు','మూడు నెలలకు ఒకసారి','हर तीन महीने','तिमाही'],
 YEARLY:['yearly','annually','per year','every year','ఏడాదికి','సంవత్సరానికి','ప్రతి సంవత్సరం','वार्षिक','हर साल','सालाना'],
 ONCE:['once','one time','one-time','ఒక్కసారి','ఒకసారి','एक बार']
};
const aliases=Object.entries(periods).flatMap(([frequency,words])=>words.map(word=>({
 frequency:frequency as PlanItem['frequency'],word
}))).sort((a,b)=>b.word.length-a.word.length);
const categories:Record<string,string[]>={
 SALARY:['salary','జీతం','వేతనం','वेतन','तनख्वाह','सैलरी'],
 BUSINESS:['business','వ్యాపారం','व्यापार'],PENSION:['pension','పెన్షన్','पेंशन'],
 FREELANCE:['freelance'],RENT:['rent','అద్దె','किराया'],
 EDUCATION:['education','school','college','చదువు','స్కూల్','పాఠశాల','स्कूल','शिक्षा','कॉलेज'],
 GROCERIES:['groceries','కిరాణా','किराना'],FOOD:['food','ఆహారం','खाना'],
 CLOTHING:['clothing','బట్టలు','कपड़े'],HEALTH:['health','medical','వైద్యం','మందులు','दवाई','इलाज'],
 INSURANCE:['insurance','బీమా','बीमा'],UTILITIES:['utilities','electricity','విద్యుత్','बिजली'],
 TRANSPORT:['transport','రవాణా','परिवहन'],TRAVEL:['travel','ప్రయాణం','यात्रा'],
 TAX:['tax','పన్ను','कर'],'EMI / LOAN':['emi','loan','రుణం','किस्त','ऋण']
};
const income=new Set(['SALARY','BUSINESS','RENT','PENSION','FREELANCE']);

export function parseDictation(raw:string,direction:PlanItem['direction']){
 if(raw.length>200)return;
 let text=raw.normalize('NFC').replace(/[०-९౦-౯]/g,c=>String(c.charCodeAt(0)-(c>='౦'?0x0c66:0x0966)))
  .trim().replace(/[.!।]$/,'').replace(/\s+/g,' ');
 const findPeriod=()=>aliases.find(({word})=>(' '+text.toLowerCase()+' ').includes(' '+word+' '));
 const period=findPeriod();
 if(!period)return;
 const start=(' '+text.toLowerCase()+' ').indexOf(' '+period.word+' ');
 text=(text.slice(0,start)+' '+text.slice(start+period.word.length)).trim().replace(/\s+/g,' ');
 if(findPeriod())return;
 // Require a single explicit numeric amount. Never guess at a range or a second payment.
 const match=text.match(/^([^\d]+?)\s+(?:(?:₹|rs\.?|rupees|రూ\.?|रु\.?)\s*)?(\d{1,3}(?:,\d{2})*,\d{3}|\d+)(\.\d{1,2})?(?:\s+(?:rupees|రూపాయలు|रुपये|रुपए))?$/i);
 if(!match)return;
 const name=match[1].trim();
 const amount=Number(match[2].replaceAll(',','')+(match[3]||''));
 if(!name||name.length>100||!/[a-z\u0904-\u0939\u0c05-\u0c39]/i.test(name)||/[-+₹.,]$/.test(name)||amount<=0||amount>1e12)return;
 const tokens=name.toLowerCase().split(/\s+/);
 const category=Object.keys(categories).find(key=>
  (direction==='INCOME'?income.has(key):key==='RENT'||!income.has(key))&&
  categories[key].some(word=>tokens.includes(word)))||'OTHER '+direction;
 return {name,amount,frequency:period.frequency,category};
}
