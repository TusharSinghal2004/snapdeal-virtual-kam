import {test} from 'node:test';
import assert from 'node:assert/strict';
import {collapseRepeatedReply,TranscriptGuard} from '../public/transcript-guard.js';
test('a repeated plan confirmation is shown once without discarding a distinct follow-up',()=>{
 const first='I have drafted a recovery plan for you. The plan focuses on analyzing the impact of stockouts and identifying the main reasons for cancellations. You can review the detailed actions, proposed deadlines, and measures on screen.';
 const repeated=first+first.replace('The plan focuses','The summary focuses');
 assert.equal(collapseRepeatedReply(repeated),first);
 const preamble='I can help with your inventory. ';
 assert.equal(collapseRepeatedReply(preamble+repeated),preamble+first);
 const distinct=first+first.replace('The plan focuses on analyzing the impact of stockouts and identifying the main reasons for cancellations.','Your new priority is to audit late dispatches and pause low-margin discounts.');
 assert.equal(collapseRepeatedReply(distinct),distinct);
});
test('normal spoken text streams unchanged',()=>{
 const g=new TranscriptGuard();assert.deepEqual(g.push('Okay, '),{text:'Okay, ',corrupted:false});assert.equal(g.push('let us review stock.').text,'let us review stock.');
});
test('control token loops fail before reaching the transcript',()=>{
 const g=new TranscriptGuard();assert.deepEqual(g.push('<ctrl46>'.repeat(30)),{text:'',corrupted:true});assert.deepEqual(g.push('more'),{text:'',corrupted:true});
});
test('control tokens split at every possible chunk boundary are caught',()=>{
 const token='<ctrl46>';for(let split=1;split<token.length;split++){
  const g=new TranscriptGuard();assert.deepEqual(g.push('Hello '+token.slice(0,split)),{text:'Hello ',corrupted:false});assert.deepEqual(g.push(token.slice(split)),{text:'',corrupted:true});
 }
});
test('ordinary angle brackets are preserved and a new turn resets state',()=>{
 const g=new TranscriptGuard();assert.equal(g.push('Price <').text,'Price ');assert.equal(g.push(' 500').text,'< 500');g.push('<ctrl46>');g.reset();assert.equal(g.push('Ready').text,'Ready');
});
