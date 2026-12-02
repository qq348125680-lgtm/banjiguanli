import {PENDING_KEY_PREFIX} from './pending-write-marker.mjs';

/**
 * Durable browser recovery storage, scoped by account/class/operation ID.
 * Storage contains UUIDs and timestamps ONLY; never store student names,
 * notes, passwords or authorization tokens.
 *
 * Fail closed if legacy session markers cannot be copied safely. Do not
 * silently prefer one of two conflicting markers for the same scope.
 */
export function createDurablePendingStorage(durable,legacy){
 if(!durable||!legacy)return null;
 try{
  const count=legacy.length;
  if(!Number.isSafeInteger(count)||count<0||count>5000)return null;
  const keys=[];
  for(let i=0;i<count;i++){
   const key=legacy.key(i);
   if(typeof key!=='string')return null;
   if(key.startsWith(PENDING_KEY_PREFIX+':'))keys.push(key);
  }
  // Validate all existing keys before copying; conflicting evidence must
  // never be overwritten by an automatic migration.
  const copy=[];
  for(const key of keys){
   const oldValue=legacy.getItem(key);
   if(typeof oldValue!=='string')return null;
   const current=durable.getItem(key);
   if(current!==null&&current!==oldValue)return null;
   if(current===null)copy.push([key,oldValue]);
  }
  for(const [key,value] of copy){
   durable.setItem(key,value);
   if(durable.getItem(key)!==value)return null;
  }
  return Object.freeze({
   get length(){return durable.length;},
   key(index){return durable.key(index);},
   getItem(key){
    const current=durable.getItem(key);
    if(key.startsWith(PENDING_KEY_PREFIX+':')){
     const old=legacy.getItem(key);
     if(old!==null&&current!==old)throw Error('未确认操作历史标记无法安全核对');
    }
    return current;
   },
   setItem(key,value){
    if(key.startsWith(PENDING_KEY_PREFIX+':')&&legacy.getItem(key)!==null)
     throw Error('已有历史未确认操作，禁止覆盖');
    durable.setItem(key,value);
    if(durable.getItem(key)!==value)throw Error('持久化存储未能确认写入');
   },
   removeItem(key){
    if(key.startsWith(PENDING_KEY_PREFIX+':')){
     // Clear both only after the caller has confirmed the server outcome.
     legacy.removeItem(key);
     if(legacy.getItem(key)!==null)throw Error('历史未确认标记清除失败');
    }
    durable.removeItem(key);
    if(durable.getItem(key)!==null)throw Error('持久化未确认标记清除失败');
   }
  });
 }catch{return null;}
}
/** Browser localStorage is mandatory for writes; no unsafe session fallback. */
export function browserDurablePendingStorage(){
 if(typeof window==='undefined')return null;
 try{return createDurablePendingStorage(window.localStorage,window.sessionStorage)}
 catch{return null}
}
