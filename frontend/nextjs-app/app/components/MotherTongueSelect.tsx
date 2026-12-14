import {kinshipTerms,motherTongues} from '../lib/mother-tongues';

export default function MotherTongueSelect({value,onChange,disabled,registration=false}:{
  value:string; onChange:(value:string)=>void; disabled?:boolean; registration?:boolean;
}) {
  return <label>{registration?'Mother tongue (optional)':'Relationship labels'}{' '}
    <select value={value} onChange={event=>onChange(event.target.value)} disabled={disabled}>
      <option value="" disabled hidden>{registration?'Select your mother tongue':'Loading languages'}</option>
      {Object.entries(motherTongues).map(([code,name])=><option key={code} value={code}>{name}</option>)}
    </select>
    {!registration&&value&&value!=='en'&&!kinshipTerms[value]&&<small>English labels are shown for this language.</small>}
  </label>;
}
