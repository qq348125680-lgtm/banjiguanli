import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {
 pilotRouteAllowed,pilotDashboardActionAllowed,pilotNav
} from '../src/lib/rc-core-pilot.mjs';

const app=readFileSync(new URL('../src/App.tsx',import.meta.url),'utf8');
const dashboard=readFileSync(new URL('../src/components/DashboardOverview.tsx',import.meta.url),'utf8');
const env=readFileSync(new URL('../.env.example',import.meta.url),'utf8');

const items=['dashboard','students','entry','review','records','reports','archive']
 .map(v=>[v,v,null]);

test('regular V7 mode preserves original routes and reference-inspired dashboard',()=>{
 assert.equal(items.every(([route])=>pilotRouteAllowed(route,false)),true);
 assert.equal(pilotDashboardActionAllowed('cases',false),true);
 assert.deepEqual(pilotNav(items,true,false).map(([id])=>id),items.map(([id])=>id));
 assert.deepEqual(pilotNav(items,false,false).map(([id])=>id),
  ['dashboard','students','entry','review','records','reports']);
 assert.match(dashboard,/entries\.map\(/);
});
test('RC core pilot hides unaccepted routes without removing core teacher functionality',()=>{
 assert.equal(pilotRouteAllowed('archive',true),false);
 assert.equal(pilotRouteAllowed('students',true),true);
 assert.equal(pilotRouteAllowed('review',true),true);
 assert.equal(pilotDashboardActionAllowed('cases',true),false);
 assert.equal(pilotDashboardActionAllowed('events',true),false);
 assert.equal(pilotDashboardActionAllowed('relations',true),false);
 assert.equal(pilotDashboardActionAllowed('archive',true),false);
 assert.equal(pilotDashboardActionAllowed('entry',true),true);
 assert.equal(pilotDashboardActionAllowed('reports',true),true);
 assert.deepEqual(pilotNav(items,true,true).map(([id])=>id),
  ['dashboard','students','entry','review','records','reports']);
});
test('app isolates optional data loaders in core pilot and keeps authorization checks',()=>{
 assert.match(app,/const rcCorePilot=import\.meta\.env\.VITE_V7_CORE_PILOT==='true'/);
 assert.match(app,/if\(!pilotRouteAllowed\(next,rcCorePilot\)\)return/);
 assert.match(app,/items=\{pilotNav\(nav,owned,rcCorePilot\)\}/);
 assert.match(app,/<DashboardOverview coreOnly=\{rcCorePilot\}/);
 assert.match(app,/if\(!pilotDashboardActionAllowed\(action,rcCorePilot\)\)return/);
 assert.match(app,/!rcCorePilot&&!authorizationChecking&&!authorizationBlocked&&isAuthorizedClass&&<><TaskInboxPanel/);
 assert.match(app,/owned&&!rcCorePilot&&studentTab==='guardians'&&<GuardianLinksPanel/);
 assert.match(app,/owned&&!rcCorePilot&&!loading&&students\.length>0&&<BulkGrowthReportPanel/);
 assert.match(app,/view==='records'&&rcCorePilot&&\(owned\?/);
 assert.match(app,/view==='records'&&!rcCorePilot&&\(!owned\?/);
 assert.match(app,/owned&&!rcCorePilot&&reportTab==='semester'&&<SemesterCaseSummaryPanel/);
 assert.match(app,/view==='archive'&&!rcCorePilot&&owned&&<>/);
 assert.match(app,/const canWrite=writesEnabled&&!offline&&!networkNeedsRevalidation&&Boolean\(bridges\)/);
 assert.match(app,/const moduleWrites=rcWriteScope\(/);
});
test('RC mode remains explicitly off by default and cannot enable any business writes',()=>{
 assert.match(env,/VITE_V7_CORE_PILOT=false/);
 assert.match(env,/VITE_ENABLE_WORKFLOW_WRITES=false/);
 assert.match(env,/VITE_V7_WRITE_GATE_ACKNOWLEDGED=false/);
 assert.match(env,/VITE_V7_ENABLE_CASE_WRITES=false/);
 assert.match(env,/VITE_V7_ENABLE_GUARDIAN_WRITES=false/);
 assert.doesNotMatch(app,/createClient\([^)]*service_role/);
});
