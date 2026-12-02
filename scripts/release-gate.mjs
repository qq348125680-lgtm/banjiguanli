import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {summarizeReleasePhases,RELEASE_REQUIRED_IDS} from '../src/lib/release-phases.mjs';

const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const manifest=JSON.parse(fs.readFileSync(path.join(root,'release-readiness.json'),'utf8'));
const summary=summarizeReleasePhases(manifest);
for(const row of manifest.requirements){
 if(row.status==='passed'){
  if(!Array.isArray(row.evidence)||!row.evidence.length||
   row.evidence.some(url=>typeof url!=='string'||!/^https:\/\/github\.com\//.test(url)))
   throw Error('已通过项目缺少可核实构建记录: '+row.id);
 }else if(typeof row.reason!=='string'||row.reason.trim().length<4)
  throw Error('未通过项目必须说明阻断原因: '+row.id);
}
const args=new Set(process.argv.slice(2));
if(args.has('--json')){
 console.log(JSON.stringify({
  target:manifest.release_target,asOf:manifest.as_of,...summary
 },null,2));
}else{
 const names={passed:'已具备证据',blocked:'阻断',not_tested:'待实测'};
 console.log('# V7 正式版上线门槛');
 console.log('');
 console.log('**当前判定：'+(summary.evidenceLedgerComplete?'台账齐全，仍须人工审查批准':'尚不能上线')+'**');
 console.log('统计：'+summary.passedCount+' 项已具备证据；'+summary.remaining.length+
  ' 项未满足。此统计不是研发进度百分比。');
 console.log('');
 console.log('- [基础构建] '+(summary.technicalBaseline?'通过':'不通过')+
  '：自动化测试、无数据安全预览、隔离 PostgreSQL');
 console.log('- [真实账号试运行] '+(summary.realAccountPilotEligible?'具备验收证据':'不具备条件')+
  '：必须完成独立 Supabase、实际权限、考勤闭环、恢复及设备检查');
 console.log('- [正式上线] '+(summary.evidenceLedgerComplete?'台账齐全，仍须审批':'禁止开放')+
  '：最后由明确授权的人审查、批准地址和回退计划');
 console.log('');
 for(const id of RELEASE_REQUIRED_IDS){
  const row=manifest.requirements.find(x=>x.id===id);
  console.log('- ['+names[row.status]+'] '+row.name+(row.reason?' — '+row.reason:''));
 }
 console.log('');
 if(summary.nextDependency)
  console.log('下一项关键依赖：'+summary.nextDependency.name+' — '+(summary.nextDependency.reason??'等待验收证据'));
 console.log('注意：仅检查台账和证据链接格式，不自动验证真实 Supabase 权限，也绝不自动打开生产写入。');
}
if(args.has('--require-pilot')&&!summary.realAccountPilotEligible){
 console.error('PILOT BLOCKED: real-account acceptance is incomplete.');
 process.exitCode=1;
}
if(args.has('--require-ready')&&!summary.evidenceLedgerComplete){
 console.error('RELEASE BLOCKED: '+summary.remaining.length+' required acceptance items are not satisfied.');
 process.exitCode=1;
}
