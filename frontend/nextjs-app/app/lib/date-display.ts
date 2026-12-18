/** Presentation only. API payloads, date-input values and exports stay ISO. */
type DateValue = string | number | Date | null | undefined;
type Zone = {timeZone?: string};

function parsed(value:DateValue):Date|null {
  if(value===null||value===undefined||value==='')return null;
  // A birthday/collection date is a calendar day, not midnight UTC.
  const dayOnly=typeof value==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(value);
  const date=dayOnly
    ?new Date(`${value}T12:00:00`):new Date(value);
  if(dayOnly&&(date.getFullYear()!==Number(value.slice(0,4))||date.getMonth()+1!==Number(value.slice(5,7))||date.getDate()!==Number(value.slice(8,10))))return null;
  return Number.isNaN(date.valueOf())?null:date;
}
function parts(value:DateValue,options:Intl.DateTimeFormatOptions):Record<string,string>|null {
  const date=parsed(value);if(!date)return null;
  return Object.fromEntries(new Intl.DateTimeFormat('en-GB-u-ca-gregory-nu-latn',options).formatToParts(date).map(p=>[p.type,p.value]));
}
export function formatDate(value:DateValue,zone:Zone={}):string {
  const p=parts(value,{day:'2-digit',month:'2-digit',year:'numeric',...zone});
  return p?`${p.day}-${p.month}-${p.year}`:'';
}
export function formatTime(value:DateValue,zone:Zone={}):string {
  const p=parts(value,{hour:'2-digit',minute:'2-digit',hourCycle:'h23',...zone});
  return p?`${p.hour}:${p.minute}`:'';
}
export function formatDateTime(value:DateValue,zone:Zone={}):string {
  const date=formatDate(value,zone);return date?`${date} ${formatTime(value,zone)}`:'';
}
export function formatMonth(value:DateValue,zone:Zone={}):string {
  const p=parts(value,{month:'2-digit',year:'numeric',...zone});return p?`${p.month}-${p.year}`:'';
}
export function formatReportPeriod(value = ''): string {
  const range = /^(\d{4}-\d{2}) \? (\d{4}-\d{2})$/.exec(value);
  if (range) return `${formatPartialDate(range[1])} – ${formatPartialDate(range[2])}`;
  return /^\d{4}-\d{2}(-\d{2})?$/.test(value) ? formatPartialDate(value) : value;
}

export function formatPartialDate(value:string):string {
  if(/^\d{4}$/.test(value))return value;
  if(/^\d{4}-\d{2}$/.test(value))return formatMonth(`${value}-01`);
  return formatDate(value)||value;
}
