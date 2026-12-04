import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readTrainingResults,saveTrainingResult} from '../../frontend/lib/training-results.ts';
test('saving the same AI observation is idempotent and results stay scoped to the account',()=>{
 const values=new Map();
 const original=globalThis.localStorage;
 globalThis.localStorage={getItem:key=>values.get(key)??null,setItem:(key,value)=>values.set(key,value)};
 try {
  const result={id:'observation-1',exerciseId:'squat',exerciseName:'Squat',source:'video',scope:'whole',savedAt:'2026-12-04T00:00:00Z',repCount:null,feedback:null,result:{status:'UNAVAILABLE'}};
  assert.equal(saveTrainingResult('audit-one',result),true);
  assert.equal(saveTrainingResult('audit-one',result),false);
  assert.equal(readTrainingResults('audit-one').length,1);
  assert.deepEqual(readTrainingResults('audit-two'),[]);
  assert.equal(saveTrainingResult('audit-two',result),true);
  assert.equal(readTrainingResults('audit-one').length,1);
 } finally {if(original===undefined)delete globalThis.localStorage;else globalThis.localStorage=original;}
});
