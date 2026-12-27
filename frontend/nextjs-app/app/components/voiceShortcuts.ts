export const shortcuts = {
  'en-IN': ['English','Sign in with code','Join MyAaptha','Forgot password','Show pending','Show joined','Open shared trees','Open contacts'],
  'te-IN': ['తెలుగు','కోడ్‌తో లాగిన్','ఖాతా తెరవండి','పాస్‌వర్డ్ మర్చిపోయాను','పెండింగ్ చూపించు','చేరిన వారిని చూపించు','షేర్డ్ ట్రీలు తెరువు','కాంటాక్ట్స్ తెరువు'],
  'hi-IN': ['हिन्दी','कोड से लॉगिन','खाता बनाएं','पासवर्ड भूल गया','लंबित दिखाएं','जुड़े लोग दिखाएं','साझा पेड़ खोलें','संपर्क खोलें'],
} as const;

export function phrases(language:string){
  const code=language||navigator.language;
  if(code.startsWith('te'))return shortcuts['te-IN'];
  if(code.startsWith('hi'))return shortcuts['hi-IN'];
  return shortcuts['en-IN'];
}

export function normalizeVoice(value:string){
  return value.normalize('NFKC').toLowerCase().replace(/[\u200c\u200d]/g,'').trim().replace(/[.!?।]+$/,'').replace(/\s+/g,' ').trim();
}

export function shortcut(text:string,language:string){
  const spoken=normalizeVoice(text);
  for(const list of [phrases(language),shortcuts['en-IN']]){
    const index=list.findIndex(value=>normalizeVoice(value)===spoken);
    if(index>0)return index;
  }
  return -1;
}
