/** Guard before ANY staging Auth request. This is defensive routing, not
 * authorization. All runtime checks use synthetic accounts in an isolated DB.
 */
const knownProductionRef='maqxyvqayilmibdrkmxu';
const validUuid=value=>typeof value==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
export function validateStagingReadOnlyTarget(config){
 if(config.mode!=='READ_ONLY_SYNTHETIC')throw Error('缺少独立测试环境显式确认，拒绝发起访问');
 let url;
 try{url=new URL(config.url??'')}catch{throw Error('测试项目 URL 不合法')}
 const match=/^([a-z0-9]{20})\.supabase\.co$/.exec(url.hostname);
 if(url.protocol!=='https:'||!match||url.username||url.password||url.search||url.hash||url.pathname!=='/')throw Error('只允许独立 Supabase 项目根地址');
 const projectRef=match[1];
 if(projectRef===knownProductionRef)throw Error('拒绝连接现有班级管理生产 Supabase 项目');
 // The user also operates unrelated business projects. Their refs are supplied
 // as environment secrets, never committed to the publicly visible V7 source.
 if(typeof config.excludedRefs!=='string'||!config.excludedRefs.trim())
  throw Error('未填写其他既有业务项目排除清单；为防误连接，拒绝测试');
 const exclusions=config.excludedRefs.split(',').map(x=>x.trim());
 if(exclusions.some(x=>!/^[a-z0-9]{20}$/.test(x))||new Set(exclusions).size!==exclusions.length)
  throw Error('其他业务项目排除清单格式无效或包含重复项目');
 if(exclusions.includes(projectRef))throw Error('拒绝把现有其他业务 Supabase 项目用作 V7 测试库');
 if(config.expectedRef!==projectRef)throw Error('指定测试项目与 URL 不匹配');
 if(!validUuid(config.classId)||!validUuid(config.otherClassId)||config.classId===config.otherClassId)throw Error('需要两个不同的虚构班级 UUID');
 if(typeof config.publishableKey!=='string'||!config.publishableKey.trim()||/service_role|sb_secret_/i.test(config.publishableKey))throw Error('不得使用 service_role / secret key');
 return {url:url.origin,projectRef,classId:config.classId,otherClassId:config.otherClassId};
}
