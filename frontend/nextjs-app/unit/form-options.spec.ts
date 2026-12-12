import {test,expect} from '@playwright/test';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import options from '../app/lib/form-options.json';
test('web, native and API use identical structured choices with broad country coverage',()=>{
 for(const path of ['../../backend/spring-boot-app/src/main/resources/form-options.json','../../mobile/flutter-app/assets/form-options.json'])expect(JSON.parse(readFileSync(resolve(process.cwd(),path),'utf8'))).toEqual(options);
 expect(options.country.length).toBeGreaterThan(200);expect(options.location).toContain('Hyderabad');expect(options.gender).toEqual(['Male','Female','Other','Prefer not to say']);
 for(const values of Object.values(options))expect(new Set(values).size).toBe(values.length);
});
