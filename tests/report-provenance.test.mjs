import test from 'node:test';
import assert from 'node:assert/strict';
import {reportProvenance,provenanceText} from '../src/lib/report-provenance.mjs';

const valid={type:'student-growth',generatedOn:'2026-11-30',scope:'2026级多媒体制作班 · 历史累计',sources:['授权记录精确计数','工单状态精确计数'],limitations:'不等于品行评价'};
test('report scope, sources and school date appear in export-ready text',()=>{
 const info=reportProvenance(valid),text=provenanceText(info);
 assert.match(text,/生成日期：2026-11-30/);
 assert.match(text,/统计范围：2026级多媒体制作班/);
 assert.match(text,/授权记录精确计数、工单状态精确计数/);
 assert.match(text,/不等于品行评价/);
 assert.equal(text.split('\n').length,4);
});
test('missing scope or provenance is rejected',()=>{
 assert.throws(()=>reportProvenance({...valid,scope:' '}),/范围/);
 assert.throws(()=>reportProvenance({...valid,sources:[]}),/来源/);
 assert.throws(()=>reportProvenance({...valid,limitations:''}),/口径/);
 assert.throws(()=>reportProvenance({...valid,type:'other'}),/类别/);
});
test('invalid report calendar date is rejected',()=>{
 assert.throws(()=>reportProvenance({...valid,generatedOn:'2026-02-30'}),/日期/);
});
test('metadata cannot be silently changed after verification',()=>{
 const info=reportProvenance(valid);
 assert.equal(Object.isFrozen(info),true);
 assert.equal(Object.isFrozen(info.sources),true);
});
