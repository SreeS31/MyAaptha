import {test,expect} from '@playwright/test';
import {matchingChoices,suggestAddress} from '../app/lib/profile-suggestions';
import catalogue from '../app/lib/form-options.json';

test('city aliases help search without replacing the typed value',()=>{
 for(const field of ['city','workLocation','location']){
  expect(matchingChoices(field,catalogue.city,'  BANgalore ')).toEqual(['Bengaluru']);
  expect(matchingChoices(field,catalogue.city,'Vizag')).toEqual(['Visakhapatnam']);
  expect(matchingChoices(field,catalogue.city,'హైదరాబాద్')).toEqual(['Hyderabad']);
 }
 expect(matchingChoices('employer',['Chennai'],'Madras')).toEqual([]);
 expect(matchingChoices('country',catalogue.country,'')).toHaveLength(catalogue.country.length);
 expect(matchingChoices('country',catalogue.country,'India')[0]).toBe('India');
});
test('only empty, compatible address fields are suggested',()=>{
 expect(suggestAddress('Vizag','','')).toEqual({state:'Andhra Pradesh',country:'India'});
 expect(suggestAddress(' Hyderabad ','','India')).toEqual({state:'Telangana'});
 expect(suggestAddress('Hyderabad','telangana','')).toEqual({country:'India'});
 for(const city of ['Hyd','Unknown','New York',''])expect(suggestAddress(city,'','')).toBeNull();
 expect(suggestAddress('Salem','','United States')).toBeNull();
 expect(suggestAddress('Hyderabad','Sindh','')).toBeNull();
 expect(suggestAddress('Hyderabad','Telangana','India')).toBeNull();
});
