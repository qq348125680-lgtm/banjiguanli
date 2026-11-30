import {schoolToday,validateSchoolDate} from './case-deadline-model.mjs';

/** Elapsed school calendar days since a nudge was created; never use local device TZ. */
export function nudgeAgeDays(createdAt,today=schoolToday()){
 validateSchoolDate(today);
 if(typeof createdAt!=='string'||!new RegExp('^[0-9]{4}-[0-9]{2}-[0-9]{2}T').test(createdAt))return null;
 const instant=new Date(createdAt);
 if(!Number.isFinite(instant.getTime()))return null;
 const createdSchoolDay=schoolToday(instant);
 const diff=Math.round((Date.parse(today+'T00:00:00Z')-Date.parse(createdSchoolDay+'T00:00:00Z'))/86400000);
 return diff<0?0:diff;
}
/** Filtering affects only the most recent loaded page, not the server-side total. */
export function filterNudgePreview(items,{query='',age='all',today=schoolToday()}={}){
 if(!Array.isArray(items))return [];
 const needle=String(query).trim().toLocaleLowerCase();
 return items.filter(item=>{
  const ageDays=nudgeAgeDays(item.createdAt,today);
  if(age==='aging'&&(ageDays===null||ageDays<3))return false;
  if(age==='recent'&&(ageDays===null||ageDays>=3))return false;
  return !needle||String(item.note??'').toLocaleLowerCase().includes(needle);
 });
}
