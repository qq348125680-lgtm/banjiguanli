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
 const all=results.flatMap(p=>p.items);
 const seen=new Set();
 for(const row of all){
  if(!row||typeof row.id!=='string'||seen.has(row.id)||row.status!=='已结案'||!row.closed_at)
   throw Error('档案打印包含重复或不符合结案条件的工单');
  seen.add(row.id);
 }
 if(all.length!==count)throw Error('档案打印条目与服务器数量不一致');
 return {items:all,count,filters:{...filters},pageCount:pages,limit:maxRows};
}
