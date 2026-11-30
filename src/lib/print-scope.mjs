/** Print only the explicitly selected report. Never print multiple class
 * documents or a stale hidden report from another module at once.
 */
export function activatePrintArea(id,doc=typeof document==='undefined'?null:document){
 if(typeof id!=='string'||!/^print-[a-z0-9-]{4,80}$/.test(id))
  throw Error('打印目标无效');
 const element=doc?.getElementById?.(id);
 if(!element?.classList?.contains('print-document'))throw Error('打印资料尚未完整生成');
 const view=doc.defaultView;
 if(!view?.print)throw Error('当前浏览器不支持打印');
 for(const prior of doc.querySelectorAll('.print-document.print-active'))
  prior.classList.remove('print-active');
 element.classList.add('print-active');
 let cleared=false;
 const clear=()=>{
  if(cleared)return;
  cleared=true;element.classList.remove('print-active');
  view.removeEventListener?.('afterprint',clear);
 };
 view.addEventListener?.('afterprint',clear,{once:true});
 try{view.print()}catch(e){clear();throw e}
 return clear;
}
