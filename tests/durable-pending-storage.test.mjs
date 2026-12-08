import test from 'node:test';
import assert from 'node:assert/strict';
import {createDurablePendingStorage,browserDurablePendingStorage} from '../src/lib/durable-pending-storage.mjs';
import {pendingMarkerKey,savePendingMarker,loadPendingMarker} from '../src/lib/pending-write-marker.mjs';
import {beginWriteIntent,finishKnownWrite} from '../src/lib/write-intent-guard.mjs';
import {listAuthorizedPendingMarkers} from '../src/lib/pending-marker-index.mjs';

const accountId='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const classId='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const studentId='cccccccc-cccc-4ccc-8ccc-cccccccccccc';
const scope={accountId,classId,day:'2026-12-02'};
const key=pendingMarkerKey('submit',scope);
function storage(){
 const m=new Map();
 return {
  get length(){return m.size},
  key(i){return [...m.keys()][i]??null},
  getItem(k){return m.get(k)??null},
  setItem(k,v){m.set(k,String(v))},
  removeItem(k){m.delete(k)}
 };
}
test('durable marker survives simulated browser close and fresh session after unknown write',()=>{
 const local=storage(),oldSession=storage();
 const first=createDurablePendingStorage(local,oldSession);
 assert.equal(beginWriteIntent(first,'submit',scope,studentId).ok,true);
 const second=createDurablePendingStorage(local,storage());
 assert.equal(loadPendingMarker(second,'submit',scope),studentId);
 assert.equal(beginWriteIntent(second,'submit',scope,studentId).reason,'pending');
 assert.equal(listAuthorizedPendingMarkers(second,accountId,[classId]).items.length,1);
 assert.equal(finishKnownWrite(second,'submit',scope,studentId),true);
 assert.equal(beginWriteIntent(createDurablePendingStorage(local,storage()),'submit',scope,studentId).ok,true);
});
test('legacy session marker migrates without deletion or overwriting original',()=>{
 const local=storage(),legacy=storage();
 savePendingMarker(legacy,'submit',scope,studentId);
 const before=legacy.getItem(key);
 const adapter=createDurablePendingStorage(local,legacy);
 assert.ok(adapter);
 assert.equal(local.getItem(key),before);
 assert.equal(legacy.getItem(key),before);
 assert.equal(beginWriteIntent(adapter,'submit',scope,studentId).reason,'pending');
 assert.equal(finishKnownWrite(adapter,'submit',scope,studentId),true);
 assert.equal(legacy.getItem(key),null);
 assert.equal(local.getItem(key),null);
});
test('conflicting persistent/legacy markers fail closed without silently choosing one',()=>{
 const local=storage(),legacy=storage();
 savePendingMarker(legacy,'submit',scope,studentId);
 local.setItem(key,JSON.stringify({id:'dddddddd-dddd-4ddd-8ddd-dddddddddddd',savedAt:Date.now()}));
 const previous=local.getItem(key);
 assert.equal(createDurablePendingStorage(local,legacy),null);
 assert.equal(local.getItem(key),previous);
 assert.equal(legacy.getItem(key)!==null,true);
});
test('storage denial or dropped writes never allow business writes',()=>{
 assert.equal(createDurablePendingStorage(null,storage()),null);
 assert.equal(createDurablePendingStorage(storage(),null),null);
 const local=storage(),session=storage();
 const bad={...local,setItem(){}};
 const adapter=createDurablePendingStorage(bad,session);
 assert.ok(adapter);
 assert.equal(beginWriteIntent(adapter,'submit',scope,studentId).ok,false);
 const cannotRead={get length(){throw Error('blocked')}};
 assert.equal(createDurablePendingStorage(local,cannotRead),null);
});
test('legacy cleared but durable removal fails, marker stays locked',()=>{
 const local=storage(),session=storage();
 const adapter=createDurablePendingStorage(local,session);
 assert.ok(adapter);
 assert.equal(beginWriteIntent(adapter,'submit',scope,studentId).ok,true);
 const broken={...local,removeItem(){}};
 const next=createDurablePendingStorage(broken,session);
 assert.equal(finishKnownWrite(next,'submit',scope,studentId),false);
 assert.ok(local.getItem(key));
});
test('all users and unauthorized classes remain masked even when marker survives sign-out',()=>{
 const local=storage(),session=storage();
 const adapter=createDurablePendingStorage(local,session);
 assert.equal(beginWriteIntent(adapter,'submit',scope,studentId).ok,true);
 const other='eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee';
 assert.equal(listAuthorizedPendingMarkers(adapter,other,[classId]).items.length,0);
 assert.equal(listAuthorizedPendingMarkers(adapter,accountId,[other]).items.length,0);
});
test('without window no browser storage is exposed',()=>{
 assert.equal(browserDurablePendingStorage(),null);
});
