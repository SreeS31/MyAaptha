import {useEffect,useState} from 'react';
import {authenticatedRequest} from './api';
import {kinshipTerms} from './mother-tongues';
import {teluguFamilyLabels} from './telugu-family-labels';

const teluguTerms:Record<string,string> = {
  Nanna:'నాన్న', Amma:'అమ్మ', Attamma:'అత్తమ్మ', Mamaiah:'మామయ్య',
  'Pedda Nanna':'పెద్ద నాన్న', 'Chinna Nanna':'చిన్న నాన్న',
};

const directTerms = ['Father','Mother','Brother','Sister','Husband','Wife','Son','Daughter'];

export function localizedFamilyLabels(language:string,...args:Parameters<typeof teluguFamilyLabels>) {
  const terms=kinshipTerms[language];
  const english=args[3];
  if(!terms) return english;
  const evidence=teluguFamilyLabels(...args);
  return new Map(Array.from(english,([id,label])=>{
    const specific=evidence.get(id);
    const grandmother=specific==='Nannamma'?terms[8]:specific==='Ammamma'?terms[9]:undefined;
    const telugu=language==='te'&&specific?teluguTerms[specific]:undefined;
    return [id,grandmother||telugu||terms[directTerms.indexOf(label)]||label];
  }));
}

export function useFamilyLabelLanguage() {
  const [language,setLanguage]=useState('en');
  const [saving,setSaving]=useState(true);
  const [error,setError]=useState('');
  useEffect(()=>{
    let active=true;
    void authenticatedRequest<{motherTongue:string|null}>('/api/account/mother-tongue').then(preference=>{
      if(active) setLanguage(preference.motherTongue||(localStorage.getItem('myaaptha.family-label-mode')==='telugu'?'te':'en'));
    }).catch(()=>{
      if(active) setError('Could not load your saved language.');
    }).finally(()=>{if(active)setSaving(false);});
    return ()=>{active=false;};
  },[]);
  async function saveLanguage(next:string) {
    setSaving(true);
    setError('');
    try {
      await authenticatedRequest('/api/account/mother-tongue',{method:'PUT',body:JSON.stringify({motherTongue:next})});
      setLanguage(next);
    } catch {
      setError('Could not save your language. Try again.');
    } finally {
      setSaving(false);
    }
  }
  return {language,saveLanguage,saving,error};
}
