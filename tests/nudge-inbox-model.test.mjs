import test from 'node:test';
import assert from 'node:assert/strict';
import {nudgeAgeDays,filterNudgePreview} from '../src/lib/nudge-inbox-model.mjs';

const today='2026-11-30';
const entries=[
 {id:'older',note:'联系处理老师确认进度',createdAt:'2026-11-26T20:30:00Z'},
 {id:'newer',note:'补齐处理反馈',createdAt:'2026-11-29T04:00:00Z'},
 {id:'unknown',note:'待核对',createdAt:'invalid'}
];

test('nudge age follows China school day even when UTC calendar differs',()=>{
 assert.equal(nudgeAgeDays('2026-11-27T16:30:00Z',today),2);
 assert.equal(nudgeAgeDays('2026-11-26T20:30:00Z',today),3);
});
test('future clock skew does not show negative pending days',()=>{
 assert.equal(nudgeAgeDays('2026-12-01T00:00:00Z',today),0);
});
test('invalid timestamps never get classified as aged',()=>{
 assert.equal(nudgeAgeDays('invalid',today),null);
 assert.deepEqual(filterNudgePreview(entries,{age:'aging',today}).map(x=>x.id),['older']);
});
test('recent nudges and search apply only to loaded rows',()=>{
 assert.deepEqual(filterNudgePreview(entries,{age:'recent',today}).map(x=>x.id),['newer']);
 assert.deepEqual(filterNudgePreview(entries,{query:'反馈',today}).map(x=>x.id),['newer']);
});
test('source order and input remain unchanged',()=>{
 const copy=structuredClone(entries);
 assert.deepEqual(filterNudgePreview(entries,{today}),entries);
 assert.deepEqual(entries,copy);
});
