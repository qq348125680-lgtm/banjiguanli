/** Deterministic release status calculation. No network or production actions.
 * A complete ledger is NOT itself an authorization to deploy a live system.
 */
export const RELEASE_REQUIRED_IDS=Object.freeze([
 'react_ci','safe_preview','isolated_postgres','supabase_staging','auth_rls',
 'attendance_flow','security_review','recovery','device_acceptance','formal_deployment'
]);
export const TECHNICAL_BASELINE_IDS=Object.freeze(['react_ci','safe_preview','isolated_postgres']);
export const REAL_ACCOUNT_PILOT_IDS=Object.freeze([
 'react_ci','safe_preview','isolated_postgres','supabase_staging','auth_rls',
 'attendance_flow','security_review','recovery','device_acceptance'
]);
export function summarizeReleasePhases(manifest){
 if(!manifest||manifest.schema_version!==1||!Array.isArray(manifest.requirements))
  throw Error('无效正式版验收台账');
 const items=new Map();
 for(const row of manifest.requirements){
  if(!RELEASE_REQUIRED_IDS.includes(row?.id)||items.has(row.id)||
   !['passed','blocked','not_tested'].includes(row.status))
   throw Error('正式版验收状态重复或不合法');
  items.set(row.id,row);
 }
 if(RELEASE_REQUIRED_IDS.some(id=>!items.has(id)))throw Error('缺少必需发布验收项');
 const passed=RELEASE_REQUIRED_IDS.filter(id=>items.get(id).status==='passed');
 const remaining=RELEASE_REQUIRED_IDS.filter(id=>items.get(id).status!=='passed')
  .map(id=>({id,name:items.get(id).name,status:items.get(id).status,reason:items.get(id).reason}));
 const technicalBaseline=TECHNICAL_BASELINE_IDS.every(id=>passed.includes(id));
 const realAccountPilotEligible=REAL_ACCOUNT_PILOT_IDS.every(id=>passed.includes(id));
 const evidenceLedgerComplete=RELEASE_REQUIRED_IDS.every(id=>passed.includes(id));
 return {
  passedCount:passed.length,total:RELEASE_REQUIRED_IDS.length,
  technicalBaseline,realAccountPilotEligible,evidenceLedgerComplete,
  // Explicit human review is required EVEN after all recorded evidence passes.
  productionAutomaticallyAuthorized:false,
  remaining,
  nextDependency:remaining.find(x=>x.id==='supabase_staging')??
   remaining[0]??null
 };
}
