/** UI-only gate for a narrow synthetic-data attendance pilot.
 * This does not replace DB RLS, Auth or per-feature write acknowledgements.
 */
const coreViews=new Set(['dashboard','students','entry','review','records','reports']);
const coreDashboardActions=new Set(['students','entry','review','reports']);
export function pilotRouteAllowed(view,coreOnly=false){
 return !coreOnly||coreViews.has(view);
}
export function pilotDashboardActionAllowed(action,coreOnly=false){
 return !coreOnly||coreDashboardActions.has(action);
}
export function pilotNav(items,owned,coreOnly=false){
 return items.filter(([view])=>(!coreOnly||coreViews.has(view))&&(owned||view!=='archive'));
}
