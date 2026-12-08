/** Explicit download/import only. Does not access browser storage or the network. */
import {validateSchoolDate} from './case-deadline-model.mjs';
import {validateSemesterNotes} from './semester-report-editor.mjs';

export const SEMESTER_DRAFT_FORMAT='smart-class-v7-semester-notes';
export const MAX_SEMESTER_DRAFT_BYTES=12000;
const isPlainRecord=value=>Boolean(value)&&typeof value==='object'&&!Array.isArray(value)&&
 (Object.getPrototypeOf(value)===Object.prototype||Object.getPrototypeOf(value)===null);
function verifyScope(scope){
 if(!isPlainRecord(scope)||typeof scope.classId!=='string'||
  !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(scope.classId))
  throw Error('班级身份无效，不能导入草稿');
 if(typeof scope.startMonth!=='string'||!/^\d{4}-(0[1-9]|1[0-2])$/.test(scope.startMonth))
  throw Error('学期起始月无效');
 return {classId:scope.classId,startMonth:scope.startMonth};
}
export function makeSemesterDraft(notes,scope,createdOn){
 const checkedScope=verifyScope(scope);
 validateSchoolDate(createdOn);
 return JSON.stringify({
  format:SEMESTER_DRAFT_FORMAT,version:1,
  classId:checkedScope.classId,startMonth:checkedScope.startMonth,
  createdOn,notes:validateSemesterNotes(notes)
 },null,2);
}
export function restoreSemesterDraft(json,scope){
 const expected=verifyScope(scope);
 if(typeof json!=='string'||json.length===0||json.length>MAX_SEMESTER_DRAFT_BYTES)
  throw Error('草稿内容过大或格式无效');
 let draft;
 try{draft=JSON.parse(json)}catch{throw Error('草稿不是有效的 JSON 文件')}
 if(!isPlainRecord(draft)||draft.format!==SEMESTER_DRAFT_FORMAT||draft.version!==1)
  throw Error('草稿文件版本或类型不匹配');
 if(draft.classId!==expected.classId||draft.startMonth!==expected.startMonth)
  throw Error('草稿属于其他班级或学期，已拒绝恢复');
 validateSchoolDate(draft.createdOn);
 if(!isPlainRecord(draft.notes))throw Error('草稿字段格式无效');
 const keys=Object.keys(draft.notes);
 if(keys.some(k=>!['calendar','highlights','challenges','nextSteps'].includes(k)))
  throw Error('草稿包含未知字段，拒绝导入');
 return validateSemesterNotes(draft.notes);
}
