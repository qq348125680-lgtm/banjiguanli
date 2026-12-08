import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL(p,import.meta.url),'utf8');
const fixture=read('./browser/fixture.tsx');
const fixtureHtml=read('./browser/fixture.html');
const runner=read('../scripts/browser-rc-smoke.mjs');
const workflow=read('../.github/workflows/v7-rc-browser-ui.yml');
const vite=read('../vite.config.ts');

test('browser synthetic fixture uses real React UI components but NO service clients',()=>{
 assert.match(fixture,/import \{AttendanceEntryPanel\}/);
 assert.match(fixture,/import \{ReviewPanel\}/);
 assert.match(fixture,/recheckRequired=\{recheckRequired\}/);
 assert.match(fixture,/offline=\{offline\}/);
 assert.match(fixture,/canSubmit=\{true\}/);
 assert.match(fixture,/canWrite=\{true\}/);
 assert.doesNotMatch(fixture,/createClient\(|getBridges\(|supabase-js|\.from\(|\.rpc\(|fetch\(/i);
 assert.doesNotMatch(fixture,/service_role|sb_secret_|supabase\.co/i);
 assert.match(fixtureHtml,/\/tests\/browser\/fixture\.tsx/);
});
test('runner refuses database credentials and only permits read-only loopback HTTP',()=>{
 assert.match(runner,/assertSafeEnvironment\(\)/);
 assert.match(runner,/VITE_SUPABASE_URL/);
 assert.match(runner,/VITE_SUPABASE_PUBLISHABLE_KEY/);
 assert.match(runner,/VITE_V7_WRITE_GATE_ACKNOWLEDGED/);
 assert.match(runner,/if\(!\['GET','HEAD'\]\.includes\(req\.method\(\)\)\)/);
 assert.match(runner,/127\.0\.0\.1:4179/);
 assert.match(runner,/if\(!url\.startsWith\('http:\/\/127\.0\.0\.1:4179\/''\)/);
 assert.doesNotMatch(runner,/v7_review_attendance|\.insert\(|\.update\(|\.delete\(/);
 assert.match(vite,/server:\{host:'127\.0\.0\.1'/);
});
test('CI browser viewport test cannot deploy or activate writes',()=>{
 assert.match(workflow,/runs-on: ubuntu-24\.04/);
 assert.match(workflow,/VITE_ENABLE_WORKFLOW_WRITES: 'false'/);
 assert.match(workflow,/VITE_V7_WRITE_GATE_ACKNOWLEDGED: 'false'/);
 assert.match(workflow,/VITE_SUPABASE_URL: ''/);
 assert.match(workflow,/npm run browser:ui/);
 assert.match(workflow,/v7-rc-browser-synthetic/);
 assert.doesNotMatch(workflow,/supabase login|supabase link|supabase db push|workflow_dispatch:\s*.*inputs/);
});
