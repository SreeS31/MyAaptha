// Suggestions stay on the device. Never infer a home address from a work location.
const groups:Record<string,string[]>={
 Telangana:['Hyderabad','Secunderabad','Warangal','Karimnagar','Nizamabad','Khammam','Nalgonda','Siddipet','Sircilla'],
 'Andhra Pradesh':['Vijayawada','Visakhapatnam','Guntur','Tirupati','Nellore','Kurnool','Rajahmundry','Kakinada'],
 Karnataka:['Bengaluru','Mysuru','Mangaluru'],
 'Tamil Nadu':['Chennai','Coimbatore','Madurai','Salem'],
 Kerala:['Kochi','Thiruvananthapuram','Kozhikode'],
 Maharashtra:['Mumbai','Pune','Nagpur','Nashik'],
 Delhi:['New Delhi'],Haryana:['Gurugram','Faridabad'],
 'Uttar Pradesh':['Noida','Ghaziabad','Lucknow','Kanpur','Varanasi','Prayagraj','Agra'],
 'West Bengal':['Kolkata','Howrah'],Gujarat:['Ahmedabad','Surat','Vadodara','Rajkot'],
 Rajasthan:['Jaipur','Jodhpur','Udaipur'],'Madhya Pradesh':['Bhopal','Indore','Gwalior'],
 Bihar:['Patna'],Jharkhand:['Ranchi'],Odisha:['Bhubaneswar','Cuttack'],Chhattisgarh:['Raipur'],
 Chandigarh:['Chandigarh'],Punjab:['Amritsar','Ludhiana','Jalandhar'],'Himachal Pradesh':['Shimla'],
 Uttarakhand:['Dehradun','Haridwar'],'Jammu and Kashmir':['Jammu','Srinagar'],Assam:['Guwahati'],
 Meghalaya:['Shillong'],Manipur:['Imphal'],Tripura:['Agartala'],Sikkim:['Gangtok'],Goa:['Panaji'],
 Puducherry:['Puducherry'],'Andaman and Nicobar Islands':['Port Blair'],
};
const aliases:Record<string,string[]>={
 Visakhapatnam:['Vizag','Vishakhapatnam'],Mysuru:['Mysore'],
 Mangaluru:['Mangalore'],Chennai:['Madras'],Mumbai:['Bombay'],Kolkata:['Calcutta'],
 Gurugram:['Gurgaon'],Kochi:['Cochin'],Kozhikode:['Calicut'],Thiruvananthapuram:['Trivandrum'],
 Prayagraj:['Allahabad'],Puducherry:['Pondicherry'],Rajahmundry:['Rajamahendravaram'],
 Sircilla:['Siricilla'],Hyderabad:['హైదరాబాద్'],Bengaluru:['Bangalore','ಬೆಂಗಳೂರು'],
};
const normalize=(v:string)=>v.trim().normalize('NFKC').toLowerCase().replace(/\s+/g,' ');
const states=new Map<string,string>();
for(const [state,cities] of Object.entries(groups)){
 for(const city of cities)for(const name of [city,...(aliases[city]??[])])states.set(normalize(name),state);
}

export function matchingChoices(field:string,options:string[],query:string){
 const term=normalize(query);
 if(!term)return options;
 const locations=['city','location','workLocation'].includes(field);
 const prefix:string[]=[],partial:string[]=[];
 for(const option of options){
  const names=[option,...(locations?aliases[option]??[]:[])].map(normalize);
  if(names.some(n=>n.startsWith(term)))prefix.push(option);
  else if(names.some(n=>n.includes(term)))partial.push(option);
 }
 return [...prefix,...partial];
}

export function suggestAddress(city:string,state:string,country:string){
 const suggested=states.get(normalize(city));
 if(!suggested||country.trim()&&normalize(country)!=='india'||state.trim()&&normalize(state)!==normalize(suggested))return null;
 if(state.trim()&&country.trim())return null;
 return {...(!state.trim()?{state:suggested}:{}),...(!country.trim()?{country:'India'}:{})};
}
