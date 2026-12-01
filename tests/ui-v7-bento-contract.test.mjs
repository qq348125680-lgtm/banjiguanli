import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const app=readFileSync(new URL('../src/App.tsx',import.meta.url),'utf8');
const preview=readFileSync(new URL('../src/components/SafePreviewWorkspace.tsx',import.meta.url),'utf8');
const dashboard=readFileSync(new URL('../src/components/DashboardOverview.tsx',import.meta.url),'utf8');
const workflow=readFileSync(new URL('../src/components/WorkflowHeading.tsx',import.meta.url),'utf8');
const entry=readFileSync(new URL('../src/components/AttendanceEntryPanel.tsx',import.meta.url),'utf8');
const review=readFileSync(new URL('../src/components/ReviewPanel.tsx',import.meta.url),'utf8');
const css=readFileSync(new URL('../src/style.css',import.meta.url),'utf8');

test('same B-end overview is used in authorized app and no-data safe preview',()=>{
 assert.match(app,/view==='dashboard'&&<><DashboardOverview/);
 assert.match(preview,/tab==='overview'&&<><DashboardOverview preview/);
 assert.match(preview,/studentCount="—" pendingCount="—" role="仅预览"/);
 assert.match(app,/studentCount=\{rosterLoaded\?String\(owned\?students\.length:roster\.length\):'—'\}/);
 assert.match(app,/pendingCount=\{owned\?pendingLabel\(pendingCount\):'—'\}/);
 assert.match(dashboard,/onClick=\{\(\)=>p\.onNavigate\('entry'\)\}/);
 assert.match(dashboard,/onClick=\{\(\)=>p\.onNavigate\('review'\)\}/);
 assert.match(dashboard,/entries\.map\(/);
 assert.doesNotMatch(dashboard,/Math\.random\(|fetch\(|\.rpc\(|\.insert\(|\.update\(/);
});
test('new navigation shortcuts retain meaningful original sections',()=>{
 for(const id of ["'students'","'entry'","'review'","'events'","'cases'","'relations'"]){
  assert.ok(dashboard.includes("id:"+id),"missing shortcut "+id);
 }
 assert.match(app,/setRecordTab\('events'\);selectView\('records'\)/);
 assert.match(app,/setRecordTab\('cases'\);selectView\('records'\)/);
 assert.match(preview,/if\(action==='entry'\)\{change\('attendance'\)/);
 assert.match(preview,/if\(action==='review'\)\{change\('review'\)/);
});
test('entry and review share reusable workflow UI without changing handler props',()=>{
 assert.match(entry,/<WorkflowHeading mode="entry"/);
 assert.match(review,/<WorkflowHeading mode="review"/);
 assert.match(preview,/<WorkflowHeading mode="entry" preview/);
 assert.match(preview,/<WorkflowHeading mode="review" preview/);
 assert.match(workflow,/role="list" aria-label="操作流程提示"/);
 assert.match(entry,/submit=\{\(\)=>void submit\(\)\}/.source==='unused'?/never/:/p\.submit/);
 assert.match(review,/p\.review\(i\.id,'approve'\)/);
 assert.match(entry,/!p\.completed\.includes\(p\.selected\)/);
 assert.match(review,/!p\.canWrite/);
});
test('visual layer is responsive, keyboard accessible, and keeps print layouts clean',()=>{
 assert.match(css,/\.bento-dashboard-grid\{display:grid/);
 assert.match(css,/\.bento-shortcuts\{display:grid/);
 assert.match(css,/@media\(max-width:1120px\)/);
 assert.match(css,/@media\(max-width:700px\)/);
 assert.match(css,/@media\(prefers-reduced-motion:reduce\)/);
 assert.match(css, /input:focus-visible,select:focus-visible,textarea:focus-visible,button:focus-visible/);
 assert.match(css,/@media print\{\s*\.bento-dashboard,\.bento-secondary-preview,\.bento-hero/);
 assert.match(preview,/className="notice safe-preview-banner"/);
});
