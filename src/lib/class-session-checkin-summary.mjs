/** Read-only, provenance-conscious period check-in accounting.
 * Never merge these numbers into day-level attendance, absences, or sanctions.
 */
export const MAX_CLASS_SESSIONS=400;
export const SESSION_ID_BATCH=50;
export const STUDENT_ID_BATCH=100;

export function batchNonemptyIds(ids,size){
 if(!Array.isArray(ids)||!Number.isSafeInteger(size)||size<1||size>100)throw Error('课时查询分页配置无效');
 if(ids.some(id=>typeof id!=='string'||!/^[0-9a-f-]{36}$/i.test(id)))throw Error('课时查询返回了无效标识');
 if(new Set(ids).size!==ids.length)throw Error('课时查询存在重复标识，不能可靠计数');
 const out=[];
 for(let index=0;index<ids.length;index+=size)out.push(ids.slice(index,index+size));
 return out;
}

export function summarizeClassSessionCheckins({startOn,endOn,currentRosterCount,sessions,checkins}){
 if(typeof startOn!=='string'||typeof endOn!=='string'||startOn>endOn)throw Error('课时统计日期范围不合法');
 if(!Number.isSafeInteger(currentRosterCount)||currentRosterCount<0)throw Error('当前在读人数未核准');
 if(!Array.isArray(sessions)||sessions.length>MAX_CLASS_SESSIONS)throw Error('课次数量超过安全上限');
 if(!Number.isSafeInteger(checkins)||checkins<0)throw Error('签到数量未可靠返回');
 if(!currentRosterCount&&checkins!==0)throw Error('未授权学生名单却出现签到记录');
 const ids=new Set();
 let settled=0,ongoing=0,other=0;
 for(const s of sessions){
  if(!s||typeof s.id!=='string'||ids.has(s.id))throw Error('课次标识无效或重复');
  ids.add(s.id);
  if(s.state==='已结算')settled++;
  else if(s.state==='进行中')ongoing++;
  else other++;
 }
 // The number of individual student check-ins cannot exceed the number of
 // unique (session_id,student_id) pairs in a consistent ledger. Fail closed
 // if database records are anomalous instead of showing a credible-looking total.
 if(checkins>sessions.length*currentRosterCount)throw Error('课时签到存在重复记录或统计异常，暂停展示');
 return Object.freeze({
  startOn,endOn,currentRosterCount,sessionCount:sessions.length,
  settledSessionCount:settled,ongoingSessionCount:ongoing,
  otherSessionCount:other,checkinCount:checkins,
  basis:'课时签到台账（class_sessions + session_attendance）',
  limitation:'只统计当前在读学生的已登记课时签到条数，不等于学生出勤人数、旷课节数、迟到次数或正式处分依据；进行中课次尚未结算，原系统的日考勤另行统计。'
 });
}
