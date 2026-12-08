import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');

test('full archive printing verifies all pages and never silently truncates older cases',()=>{
 const panel=read('src/components/ClosedCaseArchivePanel.tsx');
 const model=read('src/lib/complete-case-archive.mjs');
 assert.match(model,/MAX_ARCHIVE_PRINT_ROWS=300/);
 assert.match(model,/reply\.count!==expectedCount/);
 assert.match(model,/seen\.has\(row\.id\)/);
 assert.match(model,/all\.length!==count/);
 assert.match(panel,/collectCompleteArchive\(load,\{kind,from,to\}\)/);
 assert.match(panel,/打印已核对的全部/);
 assert.match(panel,/PrintDocument id="print-archive-all"/);
 assert.match(panel,/打印当前页档案/);
 assert.match(panel,/超过上限必须缩小筛选范围/);
 assert.doesNotMatch(panel,/window\.print\(\)/);
});
test('print scope selects one report rather than mixing multiple teacher documents',()=>{
 const print=read('src/lib/print-scope.mjs');
 const portal=read('src/components/PrintDocument.tsx');
 const css=read('src/style.css');
 assert.match(print,/\.print-document\.print-active/);
 assert.match(print,/view\.addEventListener\?\.\('afterprint',clear/);
 assert.match(portal,/createPortal/);
 assert.match(portal,/document\.body/);
 assert.match(css,/body > \.print-document:not\(\.print-active\)/);
 assert.match(css,/body > \.print-document\.print-active/);
 for(const p of ['src/components/MonthlyCaseReportPanel.tsx','src/components/ClosedCaseArchivePanel.tsx','src/components/StudentGrowthReportPanel.tsx','src/components/SemesterCaseSummaryPanel.tsx']){
  const data=read(p);assert.match(data,/activatePrintArea\(/,p);
  assert.match(data,/<PrintDocument id=/,p);
 }
});
test('student growth report is parent owner read-only and refuses to fabricate individual assessments',()=>{
 const panel=read('src/components/StudentGrowthReportPanel.tsx');
 const dossier=read('src/components/StudentDossierPanel.tsx');
 const app=read('src/App.tsx');
 const model=read('src/lib/student-growth-report.mjs');
 assert.match(dossier,/<StudentGrowthReportPanel key=\{student\.id\}/);
 assert.match(app,/fetchCaseSummary=\{fetchDossierCaseSummary\}/);
 assert.match(app,/bridges\.reader\.dossierPageForOwner\(classId,dossierId,section/);
 assert.match(panel,/Promise\.all\(SECTIONS\.map\(/);
 assert.match(panel,/verifyGrowthSnapshot\(student,sections,summary\)/);
 assert.match(model,/成绩、品行或成长水平评价/);
 assert.doesNotMatch(panel,/\.insert\(|\.update\(|\.delete\(/);
});
test('semester summary reuses six monthly RPCs, aborts on missing data and labels partial semester',()=>{
 const report=read('src/components/SemesterCaseSummaryPanel.tsx');
 const helper=read('src/lib/class-semester-case-summary.mjs');
 const app=read('src/App.tsx');
 assert.match(helper,/Array\.from\(\{length:6\}/);
 assert.match(helper,/months\.filter\(m=>m<=nowMonth\)/);
 assert.match(helper,/monthRows\.length!==period\.activeMonths\.length/);
 assert.match(report,/period\.activeMonths\.map\(async month/);
 assert.match(report,/summarizeSemester\(period,rows\)/);
 assert.match(report,/本学期尚未结束/);
 assert.match(app,/<SemesterCaseSummaryPanel key=/);
 assert.match(app,/load=\{fetchMonthlyCaseReport\}/);
 assert.doesNotMatch(report,/fakeRows|hardcodedCount|simulatedStudent/);
});
test('preview does not create imaginary student records or allow printing sample class information',()=>{
 const preview=read('src/components/WeeklyCaseArchivePreview.tsx');
 const workspace=read('src/components/SafePreviewWorkspace.tsx');
 assert.match(preview,/StudentGrowthPreview/);
 assert.match(preview,/无数据预览/);
 assert.match(preview,/生成学期总结（预览不可用）/);
 assert.match(preview,/核对并打印全部页（预览不可用）/);
 assert.match(workspace,/<StudentGrowthPreview\/>/);
 assert.doesNotMatch(preview,/\.rpc\(|\.from\(|\.insert\(|\.update\(/);
});
