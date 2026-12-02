import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const r=p=>readFileSync(new URL(p,import.meta.url),'utf8');
const app=r('../src/App.tsx');
const preview=r('../src/components/SafePreviewWorkspace.tsx');
const header=r('../src/components/WorkspaceModuleBanner.tsx');
const css=r('../src/style.css');
const mods={
 family:r('../src/components/GuardianLinksPanel.tsx'),
 duty:r('../src/components/DutyAdvisorPanel.tsx'),
 cases:r('../src/components/EventCaseBoard.tsx'),
 semester:r('../src/components/SemesterCaseSummaryPanel.tsx'),
 archive:r('../src/components/ClosedCaseArchivePanel.tsx')
};
test('family duty cases semester and archive use one cohesive heading without changing business data',()=>{
 for(const [key,source] of Object.entries(mods)){
  assert.match(source,new RegExp('<WorkspaceModuleBanner module="'+key+'"'));
  assert.doesNotMatch(header,/\.insert\(|\.update\(|\.rpc\(|fetch\(/);
 }
 assert.match(header,/preview\?'安全布局预览':'按权限展示'/);
 assert.match(header,/aria-live="polite"/);
});
test('core authorizations, writes and safety restrictions remain attached to original actions',()=>{
 assert.match(mods.family,/maskGuardianPhone\(item\.contact_phone\)/);
 assert.match(mods.family,/!canWrite/);
 assert.match(mods.family,/onSubmit=\{e=>\{e\.preventDefault\(\);void create\(\)\}\}/);
 assert.match(mods.duty,/proposeDutySubstitute\(/);
 assert.match(mods.duty,/planDutyRotation\(/);
 assert.match(mods.duty,/生成建议不会修改任何值日安排/);
 assert.match(mods.cases,/!canWrite/);
 assert.match(mods.cases,/onSubmit=\{e=>\{e\.preventDefault\(\);void create\(\)\}\}/);
 assert.match(mods.semester,/verifySemesterBusinessCounts\(/);
 assert.match(mods.semester,/ready&&value&&business/);
 assert.match(mods.semester,/makeSemesterDraft\(/);
 assert.match(mods.semester,/restoreSemesterDraft\(/);
 assert.match(mods.archive,/collectCompleteArchive\(/);
 assert.match(mods.archive,/allArchive&&<button/);
 assert.match(mods.archive,/activatePrintArea\("print-archive-page"\)/);
});
test('reports and archive use accessible mutually exclusive secondary tabs, mounted only on selection',()=>{
 assert.match(app,/setReportTab\]=useState<'overview'\|'week'\|'month'\|'semester'>\('overview'\)/);
 assert.match(app,/setArchiveTab\]=useState<'closed'\|'audit'>\('closed'\)/);
 for(const kind of ['overview','week','month','semester'])assert.match(app,new RegExp("aria-pressed=\\{reportTab==='"+kind+"'\\}"));
 for(const kind of ['closed','audit'])assert.match(app,new RegExp("aria-pressed=\\{archiveTab==='"+kind+"'\\}"));
 assert.match(app,/owned&&!rcCorePilot&&reportTab==='week'&&<WeeklyCaseReportPanel/);
 assert.match(app,/owned&&!rcCorePilot&&reportTab==='month'&&<MonthlyCaseReportPanel/);
 assert.match(app,/owned&&!rcCorePilot&&reportTab==='semester'&&<SemesterCaseSummaryPanel/);
 assert.match(app,/archiveTab==='closed'&&<ClosedCaseArchivePanel/);
 assert.match(app,/archiveTab==='audit'&&<AuditPanel/);
 assert.match(app,/\(!owned\|\|reportTab==='overview'\)&&<ReportsPanel/);
});
test('safe public preview exposes new module layouts with no imaginary accounts or business writes',()=>{
 for(const id of ['cases','semester','archive'])assert.match(preview,new RegExp("\\['"+id+"'"));
 for(const id of ['family','duty','cases','semester','archive'])assert.match(preview,new RegExp('<WorkspaceModuleBanner module="'+id+'" preview'));
 assert.match(preview,/工单数量未知/);
 assert.match(preview,/档案数量未知/);
 assert.match(preview,/学期数据尚未核验/);
 assert.match(preview,/不含模拟学生和虚构业务记录/);
 assert.doesNotMatch(preview,/\.rpc\(|\.insert\(|\.update\(|\.delete\(|fetch\(/);
});
test('new module visual layer supports responsive tab scrolling, focus and printing',()=>{
 assert.match(css,/\.v7-module-tabs\{display:flex/);
 assert.match(css,/\.v7-module-tabs button\[aria-pressed=true\]/);
 assert.match(css,/@media\(max-width:700px\)/);
 assert.match(css,/\.v7-module-tabs\{display:flex;flex-wrap:nowrap;overflow-x:auto/);
 assert.match(css,/@media print\{\.v7-module-banner,\.v7-module-toolbar,\.v7-module-tabs\{display:none!important\}\}/);
 assert.match(css,/button:focus-visible/);
});
