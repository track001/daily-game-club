// Dates are ISO calendar dates, not UTC conversions of historical puzzle days.
export function deviceZone(){return Intl.DateTimeFormat().resolvedOptions().timeZone||'UTC'}
export function validZone(zone){try{if(!zone)return false;new Intl.DateTimeFormat('en-US',{timeZone:zone});return true}catch{return false}}
export function activeZone(preference){return validZone(preference)?preference:deviceZone()}
export function calendarDate(zone,now=new Date()){
 const p=new Intl.DateTimeFormat('en-US',{timeZone:activeZone(zone),year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(now);
 const get=k=>p.find(x=>x.type===k).value;
 return get('year')+'-'+get('month')+'-'+get('day');
}
export function zoneChoices(current){
 const known=typeof Intl.supportedValuesOf==='function'?Intl.supportedValuesOf('timeZone'):['America/Los_Angeles','America/Denver','America/Chicago','America/New_York','America/Toronto','Europe/London','Europe/Paris','Asia/Kolkata','Asia/Tokyo','Australia/Sydney','Pacific/Auckland'];
 return [...new Set(['UTC',deviceZone(),...(validZone(current)?[current]:[]),...known])].sort();
}
