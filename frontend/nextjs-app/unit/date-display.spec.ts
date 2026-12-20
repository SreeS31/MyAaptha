import {test,expect} from '@playwright/test';
import {formatDate,formatTime,formatDateTime,formatMonth,formatPartialDate,formatReportPeriod} from '../app/lib/date-display';
import {localDateInputValue} from '../app/lib/date-input';
import {familyAge} from '../app/lib/family-search';

test('birthday changes at local midnight even when UTC is still yesterday',()=>{
  const midnight=new Date('2026-12-31T18:30:00Z');
  midnight.getFullYear=()=>2027;
  midnight.getMonth=()=>0;
  midnight.getDate=()=>1;
  expect(familyAge('2000-01-01',midnight)).toBe(27);
  expect(familyAge('2000-01-02',midnight)).toBe(26);
});
test('calendar days have no invented time and remain fixed across report zones',()=>{
  for(const timeZone of ['Pacific/Kiritimati','Pacific/Pago_Pago','Asia/Kolkata']){
    expect(formatDateTime('2024-02-29',{timeZone})).toBe('29-02-2024');
    expect(formatTime('2024-02-29',{timeZone})).toBe('');
    expect(formatMonth('2026-12-31',{timeZone})).toBe('12-2026');
  }
  expect(formatReportPeriod('2026-12-31 to 2027-01-02')).toBe('31-12-2026 – 02-01-2027');
  expect(formatReportPeriod('2026-12 – 2027-01')).toBe('12-2026 – 01-2027');
});

test('finance report periods preserve quarters and distinguish month ranges',()=>{
  expect(formatReportPeriod('2026-12 ? 2027-11')).toBe('12-2026 – 11-2027');
  expect(formatReportPeriod('2026-12')).toBe('12-2026');
  expect(formatReportPeriod('2026-12-19')).toBe('19-12-2026');
  expect(formatReportPeriod('2026 Q4')).toBe('2026 Q4');
});

test('dates use day-month-year and midnight uses 00 rather than 12 or 24',()=>{
  expect(formatDateTime('2026-12-05T00:05:00Z',{timeZone:'UTC'})).toBe('05-12-2026 00:05');
  expect(formatTime('2026-12-05T13:04:00Z',{timeZone:'UTC'})).toBe('13:04');
  expect(formatDate('2024-02-29')).toBe('29-02-2024');
  expect(formatMonth('2026-12-05')).toBe('12-2026');
  expect(formatPartialDate('1944')).toBe('1944');
  expect(formatPartialDate('1944-05')).toBe('05-1944');
});
test('explicit report timezones cross date boundaries without changing source timestamps',()=>{
  const timestamp='2026-12-31T20:10:00Z';
  expect(formatDateTime(timestamp,{timeZone:'Asia/Kolkata'})).toBe('01-01-2027 01:40');
  expect(formatDateTime(timestamp,{timeZone:'America/New_York'})).toBe('31-12-2026 15:10');
  expect(timestamp).toBe('2026-12-31T20:10:00Z');
  const local=new Date('2026-12-31T20:10:00Z');local.getTimezoneOffset=()=>-330;
  expect(localDateInputValue(local)).toBe('2027-01-01');
});
test('calendar-only days do not shift with the browser timezone and invalid dates stay empty',()=>{
  expect(formatDate('1983-10-31')).toBe('31-10-1983');
  for(const value of [null,undefined,'','invalid','2026-02-30'])expect(formatDate(value)).toBe('');
});
