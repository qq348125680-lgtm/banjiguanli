/** V7 RC test-only transport fault injector.
 * The original HTTP request MUST finish successfully; only then do we discard
 * the response as if a phone lost reception just after the server committed.
 * This is NOT a packet-level network emulator and never retries a mutation.
 */
export function simulateLostSuccessfulResponseOnce({method='POST',path,realFetch=globalThis.fetch}={}){
 if(typeof realFetch!=='function'||typeof path!=='string'||!path.startsWith('/rest/v1/'))
  throw Error('需要明确的单一 Supabase REST 测试端点');
 const expected=method.toUpperCase();
 if(!['POST','PATCH'].includes(expected))throw Error('只允许模拟测试性变更请求的回执丢失');
 let lost=0;
 const wrapped=async(input,init)=>{
  const url=new URL(typeof input==='string'||input instanceof URL?String(input):input.url);
  const verb=String(init?.method ?? input?.method ?? 'GET').toUpperCase();
  const res=await realFetch(input,init);
  if(lost===0 && verb===expected && url.pathname===path && res.ok){
   lost++;
   throw new TypeError('V7_TEST_RESPONSE_LOST_AFTER_SERVER_SUCCESS');
  }
  return res;
 };
 return Object.freeze({fetch:wrapped,get lostCount(){return lost;}});
}
/** A network interruption cannot be interpreted as a confirmed business failure. */
export async function expectUncertainOutcome(operation,label){
 try{await operation();}
 catch(error){
  // The server may have committed: the caller must reconcile by a separate
  // authenticated read, never blindly submit/review again.
  if(!error)throw Error(label+' 未返回异常对象');
  return;
 }
 throw Error(label+'：模拟丢失服务器回执后，客户端意外报告操作成功');
}
