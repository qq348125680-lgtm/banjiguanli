/** Enforces a complete, non-truncated server-paged archive before bulk print.
 * Every page is owner-scoped by its existing API; concurrent edits abort the job.
 */
export const MAX_ARCHIVE_PRINT_ROWS=300;
export function assertArchivePage(reply,{page,pageSize,expectedCount=null}){
 if(!reply||!Array.isArray(reply.items)||!Number.isSafeInteger(reply.count)||reply.count<0)
  throw Error('档案查询未返回完整数量');
 if(reply.page!==page||reply.pageSize!==pageSize)throw Error('档案分页响应与请求不一致');
 if(expectedCount!==null&&reply.count!==expectedCount)
  throw Error('打印期间档案总数发生变化，请重新读取');
 const expected=Math.max(0,Math.min(pageSize,reply.count-(page-1)*pageSize));
 if(reply.items.length!==expected)throw Error('档案页数据不完整，不能打印部分结果');
 return reply;
}
function pageFingerprint(reply){
 return JSON.stringify(reply.items.map(row=>[
  row.id,row.class_id,row.student_id,row.kind,row.title,row.status,row.created_at,row.closed_at
 ]));
}
export async function collectCompleteArchive(load,filters,{maxRows=MAX_ARCHIVE_PRINT_ROWS,pageSize=20,parallel=3}={}){
 if(typeof load!=='function'||!Number.isSafeInteger(maxRows)||maxRows<1||
    ![5,10,20].includes(pageSize)||!Number.isSafeInteger(parallel)||parallel<1||parallel>4)
  throw Error('完整档案打印参数无效');
 const args={...filters,page:1,pageSize};
 const first=assertArchivePage(await load(args),{page:1,pageSize});
 const count=first.count;
 if(count>maxRows)throw Error('筛选结果有'+count+'条，超过安全打印上限'+maxRows+'条；请缩小结案日期或类别范围');
 const pages=Math.ceil(count/pageSize);
 const results=[first];
 for(let start=2;start<=pages;start+=parallel){
  const requests=Array.from({length:Math.min(parallel,pages-start+1)},(_,offset)=>start+offset);
  const next=await Promise.all(requests.map(async page=>
   assertArchivePage(await load({...filters,page,pageSize}),{page,pageSize,expectedCount:count})));
  results.push(...next);
 }
 // A second independent pass detects concurrent changes even when the count
 // stays constant. This is not a database transaction or an immutable snapshot.
 for(let start=1;start<=pages;start+=parallel){
  const requested=Array.from({length:Math.min(parallel,pages-start+1)},(_,offset)=>start+offset);
  const checks=await Promise.all(requested.map(async page=>
   assertArchivePage(await load({...filters,page,pageSize}),{page,pageSize,expectedCount:count})));
  for(let offset=0;offset<checks.length;offset++){
   const index=requested[offset]-1;
   if(pageFingerprint(checks[offset])!==pageFingerprint(results[index]))
    throw Error('核对期间档案内容或顺序发生变化，请刷新后重新生成');
  }
 }
 const all=results.flatMap(p=>p.items);
 const seen=new Set();
 for(const row of all){
  if(!row||typeof row.id!=='string'||!row.id||seen.has(row.id)||row.status!=='已结案'||!row.closed_at)
   throw Error('档案打印包含重复或不符合结案条件的工单');
  seen.add(row.id);
 }
 if(all.length!==count)throw Error('档案打印条目与服务器数量不一致');
 return {items:all,count,filters:{...filters},pageCount:pages,limit:maxRows};
}
