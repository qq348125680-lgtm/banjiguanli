/** V7 RC: real Chromium layout and no-data browser component acceptance.
 * Tests emulate viewports, NOT physical Android/iOS/Windows devices.
 * Every server request must stay on loopback. No credentials or business data.
 */
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {mkdir,writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {setTimeout as delay} from 'node:timers/promises';
import {chromium} from 'playwright';

const host='http://127.0.0.1:4179';
const artifacts=resolve('artifacts/v7-rc-browser-ui');
const profiles=[
 {name:'phone-360',viewport:{width:360,height:780},isMobile:true,hasTouch:true,deviceScaleFactor:2},
 {name:'phone-390',viewport:{width:390,height:844},isMobile:true,hasTouch:true,deviceScaleFactor:2},
 {name:'tablet-768',viewport:{width:768,height:1024},isMobile:false,hasTouch:true,deviceScaleFactor:1},
 {name:'desktop-1440',viewport:{width:1440,height:900},isMobile:false,hasTouch:false,deviceScaleFactor:1}
];

function assertSafeEnvironment(){
 const e=process.env;
 for(const key of ['VITE_SUPABASE_URL','VITE_SUPABASE_PUBLISHABLE_KEY']){
  if(e[key]?.trim())throw Error('浏览器 UI 测试禁止携带任何 Supabase 连接参数: '+key);
 }
 for(const key of ['VITE_ENABLE_WORKFLOW_WRITES','VITE_V7_WRITE_GATE_ACKNOWLEDGED',
                    'VITE_V7_ENABLE_CASE_WRITES','VITE_V7_ENABLE_GUARDIAN_WRITES']){
  if(e[key]==='true')throw Error('浏览器 UI 测试禁止业务写入开关: '+key);
 }
}
async function waitLocalServer(server){
 for(let i=0;i<150;i++){
  if(server.exitCode!==null)throw Error('仅本机 Vite 开发服务器提前退出');
  try{
   const res=await fetch(host,{signal:AbortSignal.timeout(1200)});
   if(res.ok)return;
  }catch{}
  await delay(200);
 }
 throw Error('仅本机 Vite 服务器未能在安全端口启动');
}
function localOnly(page,problems){
 page.on('pageerror',e=>problems.push('JS exception: '+e.message));
 page.on('request',req=>{
  const url=req.url();
  if(!url.startsWith('http://127.0.0.1:4179/')){
   problems.push('unexpected remote request: '+new URL(url).origin);
  }
  if(!['GET','HEAD'].includes(req.method())){
   problems.push('unexpected mutating HTTP request: '+req.method());
  }
 });
 page.route('**/*',route=>{
  const url=route.request().url();
  if(!url.startsWith('http://127.0.0.1:4179/'))return route.abort('blockedbyclient');
  return route.continue();
 }).catch(e=>problems.push('request guard: '+e.message));
}
async function assertNoHorizontalOverflow(page,where){
 const measured=await page.evaluate(()=>({
  documentWidth:document.documentElement.scrollWidth,
  viewport:document.documentElement.clientWidth,
  bodyWidth:document.body.scrollWidth
 }));
 assert.ok(measured.documentWidth-measured.viewport<=3,
  where+': horizontal overflow '+JSON.stringify(measured));
}
async function expectText(locator,value,label){
 await locator.waitFor({state:'visible'});
 const actual=(await locator.textContent())?.trim()??'';
 assert.ok(actual.includes(value),label+' expected '+value+', got '+actual);
}
async function mustBeDisabled(locator,label,disabled){
 await locator.waitFor({state:'visible'});
 assert.equal(await locator.isDisabled(),disabled,label);
}
async function testPublicPreview(page,name,small){
 await page.goto(host+'/',{waitUntil:'domcontentloaded'});
 await page.getByRole('button',{name:/查看各模块界面布局/}).click();
 await page.locator('.safe-workspace').waitFor({state:'visible'});
 await expectText(page.locator('.safe-workspace .top-heading h1'),'工作台','preview heading');
 await assertNoHorizontalOverflow(page,name+' overview');
 await page.screenshot({path:resolve(artifacts,name+'-dashboard.png')});

 if(small){
  await page.locator('.safe-workspace .bottom-nav').getByRole('button',{name:'考勤登记'}).click();
 }else{
  await page.locator('.safe-workspace .v7-primary-navigation').getByRole('button',{name:'考勤登记'}).click();
 }
 await expectText(page.locator('.safe-workspace .top-heading h1'),'考勤登记','preview attendance');
 await mustBeDisabled(page.getByRole('button',{name:'提交考勤（不可用）'}),'public attendance cannot write',true);
 await assertNoHorizontalOverflow(page,name+' attendance');
 await page.screenshot({path:resolve(artifacts,name+'-attendance.png')});

 if(small){
  await page.locator('.safe-workspace .bottom-nav').getByRole('button',{name:'审核中心'}).click();
 }else{
  await page.locator('.safe-workspace .v7-primary-navigation').getByRole('button',{name:'审核中心'}).click();
 }
 await mustBeDisabled(page.getByRole('button',{name:'确认入账（不可用）'}),'public approval cannot write',true);
 await assertNoHorizontalOverflow(page,name+' review');

 if(small){
  await page.getByRole('button',{name:'打开预览菜单'}).click();
  await page.locator('.safe-workspace .sidebar.shown').waitFor({state:'visible'});
 }
 await page.locator('.safe-workspace .v7-more-nav-toggle').click();
 await page.locator('.safe-workspace .v7-extra-navigation').getByRole('button',{name:'学期总结'}).click();
 await expectText(page.locator('.safe-workspace .top-heading h1'),'学期总结','extra navigation');
 await mustBeDisabled(page.getByRole('button',{name:'打印学期总结（预览不可用）'}),'public print locked',true);
 await assertNoHorizontalOverflow(page,name+' semester');
 await page.screenshot({path:resolve(artifacts,name+'-semester.png')});

 // On phones, switching an extra module must dismiss the mobile drawer.
 if(small)assert.equal(await page.locator('.safe-workspace .sidebar.shown').count(),0,'mobile drawer stays open');
 console.log('PASS '+name+' safe preview navigation/disabled writes/overflow');
}
async function testSyntheticForms(page,name){
 await page.goto(host+'/tests/browser/fixture.html',{waitUntil:'domcontentloaded'});
 await page.getByTestId('fixture-network-controls').waitFor({state:'visible'});
 const ledger=page.getByRole('region',{name:'课时签到台账（独立只读）'});
 await ledger.waitFor({state:'visible'});
 await expectText(ledger,'当前在读学生签到条数','separate legacy ledger');
 await expectText(ledger,'不是旷课节数','checkin not absence');
 await expectText(ledger,'3','synthetic check-in sample');
 await assertNoHorizontalOverflow(page,name+' synthetic class check-ins');
 const submit=page.getByRole('button',{name:'提交待审核'});
 const approve=page.getByRole('button',{name:'批准并入账'});
 await mustBeDisabled(submit,'fixture ready submit',false);
 await mustBeDisabled(approve,'fixture ready review',false);

 await page.getByTestId('net-offline').click();
 await expectText(page.getByTestId('network-phase'),'offline','offline phase');
 await mustBeDisabled(submit,'offline submit locked',true);
 await mustBeDisabled(approve,'offline review locked',true);
 await page.screenshot({path:resolve(artifacts,name+'-offline-form.png')});

 await page.getByTestId('net-recheck').click();
 await mustBeDisabled(submit,'reconnected but unverified submit locked',true);
 await mustBeDisabled(approve,'reconnected but unverified review locked',true);
 await expectText(page.getByTestId('network-phase'),'recheck','reconnect phase');

 await page.getByTestId('net-ready').click();
 await mustBeDisabled(submit,'verified submit unlocked',false);
 await mustBeDisabled(approve,'verified review unlocked',false);
 await approve.click();
 const finalApprove=page.getByRole('button',{name:'确认批准并入账'});
 await mustBeDisabled(finalApprove,'review confirmation before server action',false);
 await finalApprove.click();
 await expectText(page.getByTestId('review-count'),'审批按钮回调：1','review click');
 await submit.click();
 await expectText(page.getByTestId('submit-count'),'提交按钮回调：1','submit click');
 await mustBeDisabled(submit,'completed student cannot be submitted twice',true);
 await assertNoHorizontalOverflow(page,name+' synthetic forms');
 await page.screenshot({path:resolve(artifacts,name+'-verified-form.png')});
 console.log('PASS '+name+' actual React attendance/review offline/reconnect/confirmation controls');
}
async function main(){
 assertSafeEnvironment();
 await mkdir(artifacts,{recursive:true});
 const vite=spawn(process.execPath,['node_modules/vite/bin/vite.js',
    '--host','127.0.0.1','--port','4179','--strictPort'],{
    cwd:process.cwd(),
    env:{...process.env,
     VITE_SUPABASE_URL:'',VITE_SUPABASE_PUBLISHABLE_KEY:'',
     VITE_ENABLE_WORKFLOW_WRITES:'false',
     VITE_V7_WRITE_GATE_ACKNOWLEDGED:'false',
     VITE_V7_ENABLE_CASE_WRITES:'false',
     VITE_V7_ENABLE_GUARDIAN_WRITES:'false'},
    stdio:['ignore','pipe','pipe']
 });
 let browser;
 const results=[];
 try{
  await waitLocalServer(vite);
  browser=await chromium.launch({headless:true,channel:'chrome'});
  for(const profile of profiles){
   const context=await browser.newContext({
    viewport:profile.viewport,isMobile:profile.isMobile,
    hasTouch:profile.hasTouch,deviceScaleFactor:profile.deviceScaleFactor,
    serviceWorkers:'block'
   });
   const page=await context.newPage();
   page.setDefaultTimeout(12000);
   const problems=[];
   localOnly(page,problems);
   try{
    await testPublicPreview(page,profile.name,profile.viewport.width<=700);
    await testSyntheticForms(page,profile.name);
    assert.deepEqual(problems,[],profile.name+' remote requests or JavaScript exceptions');
    results.push({profile:profile.name,width:profile.viewport.width,height:profile.viewport.height,
      preview:'passed',synthetic_controls:'passed',externalRequests:0,mutations:0});
   }catch(error){
    await page.screenshot({path:resolve(artifacts,profile.name+'-FAILED.png')}).catch(()=>{});
    throw Error(profile.name+': '+error.message);
   }finally{await context.close()}
  }
  await writeFile(resolve(artifacts,'results.json'),JSON.stringify({
   classification:'synthetic browser emulation only - not physical device acceptance',
   testedAt:new Date().toISOString(),results
  },null,2));
  console.log('PASS '+results.length+' Chromium viewport profiles; synthetic only, no production writes');
 }finally{
  if(browser)await browser.close();
  vite.kill('SIGTERM');
 }
}
await main().catch(e=>{console.error('V7 browser UI smoke FAILED: '+e.message);process.exitCode=1});
