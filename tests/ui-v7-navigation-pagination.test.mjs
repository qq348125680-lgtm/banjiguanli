import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL(p,import.meta.url),'utf8');
const app=read('../src/App.tsx'),preview=read('../src/components/SafePreviewWorkspace.tsx');
const nav=read('../src/components/WorkspaceNavigation.tsx'),css=read('../src/style.css');
const sources=[
 ['student',read('../src/components/StudentsPanel.tsx'),'student-grid','resultsRef'],
 ['records',read('../src/components/ClassRecordsPanel.tsx'),'record-list','resultsRef'],
 ['cases',read('../src/components/EventCaseBoard.tsx'),'case-list','caseListRef'],
 ['archive',read('../src/components/ClosedCaseArchivePanel.tsx'),'closed-case-list','archiveListRef']
];

test('all seven workbench routes still exist with primary and secondary grouping',()=>{
 for(const key of ["dashboard","students","entry","review","records","reports","archive"])
  assert.match(app,new RegExp("\\['"+key+"','"));
 assert.match(app,/<WorkspaceNavigation items=\{owned\?nav:nav\.filter\(\(\[key\]\)=>key!=='archive'\)\}/);
 assert.match(app,/onNavigate=\{selectView\} expanded=\{moreOpen\} onExpand=\{setMoreOpen\}/);
 assert.match(app,/nav\.slice\(4\)\.some\(\(\[key\]\)=>key===next\)/);
 assert.match(app,/nav\.slice\(0,4\)\.map/);
 assert.match(app,/authorizationBlocked/);
});

test('preview keeps all thirteen existing routes, with explicit active route and usable submenu',()=>{
 for(const key of ['overview','students','attendance','review','records','reports','duty','events','relations','guardians','cases','semester','archive'])
  assert.match(preview,new RegExp("\\['"+key+"','"));
 assert.match(preview,/<WorkspaceNavigation items=\{TABS\} current=\{tab\}/);
 assert.match(preview,/TABS\.slice\(4\)\.some/);
 assert.match(nav,/const primary=items\.slice\(0,primaryCount\)/);
 assert.match(nav,/const extra=items\.slice\(primaryCount\)/);
 assert.match(nav,/aria-current=\{current===key\?'page':undefined\}/);
 assert.match(nav,/aria-expanded=\{expanded\}/);
 assert.match(nav,/onClick=\{\(\)=>onExpand\(!expanded\)\}/);
 assert.match(nav,/onClick=\{\(\)=>onNavigate\(key\)\}/);
});

test('list page buttons retain server or in-memory paging and return to visible results',()=>{
 for(const [name,source,cls,ref] of sources){
  assert.match(source,new RegExp('const '+ref+'=useRef<HTMLDivElement>\\(null\\)'),'missing ref: '+name);
  assert.match(source,new RegExp('className="[^"]*'+cls+'[^"]*" ref=\\{'+ref+'\\} tabIndex=\\{-1\\}'),'missing list target: '+name);
  assert.match(source,new RegExp('const goPage=\\(next:number\\)=>\\{setPage\\(next\\);'+ref+'\\.current\\?\\.scrollIntoView'),'missing paging controller: '+name);
  assert.match(source,/onClick=\{\(\)=>goPage\(/);
 }
 assert.match(sources[0][1],/pageStudents\(students,search,page,pageSize\)/);
 assert.match(sources[1][1],/withReadDeadline\(\(\)=>load\(kind,page,pageSize/);
 assert.match(sources[2][1],/api\.list/);
 assert.match(sources[3][1],/load\(\{page,pageSize:10,kind,from,to\}\)/);
});

test('navigation and pagination retain responsive scrolling and keyboard visibility',()=>{
 assert.match(css,/\.sidebar>\.v7-primary-navigation\{flex:0 0 auto/);
 assert.match(css,/\.sidebar \.v7-extra-navigation\{display:block;flex:1 1 auto;min-height:0;overflow-y:auto/);
 assert.match(css,/\.v7-more-nav-toggle:focus-visible/);
 assert.match(css,/\.v7-more-nav-toggle\{[^}]*min-height:43px/);
 assert.match(css,/@media\(max-width:700px\)/);
 assert.match(css,/scroll-margin-top:92px/);
 assert.match(css,/\.record-pagination button\{min-height:42px/);
 assert.match(css,/@media print\{\.v7-secondary-navigation,\.v7-primary-navigation\{display:none!important\}\}/);
});
