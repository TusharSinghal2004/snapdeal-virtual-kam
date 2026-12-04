import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createSourceCache} from '../src/source-cache.mjs';
import {hasNonLatinLetters,liveSetup,toolResultForVoice} from '../public/live-config.js';

test('spoken input stays English for every reply mode',()=>{
 const config={model:'gemini-2.5-flash-native-audio-preview-12-2025',instruction:'Test',tools:[]};
 const replyRules={
  'en-IN':/^Reply in English/,
  'hi-IN':/^Reply in Hindi or natural Hinglish/,
  auto:/^Match the language.*previous reply language/
 };
 for(const [reply,rule] of Object.entries(replyRules)){
  const setup=liveSetup(config,reply);
  assert.match(setup.systemInstruction.parts[0].text,rule);
  assert.deepEqual(setup.inputAudioTranscription,{languageCodes:['en-IN']});
 }
 assert.deepEqual(liveSetup(config).inputAudioTranscription,{languageCodes:['en-IN']});
});
test('wrong-script captions are detected without rejecting Latin letters or symbols',()=>{
 assert.equal(hasNonLatinLetters('Hello Asha, ₹500 at the café.'),false);
 assert.equal(hasNonLatinLetters('à คำ'),true);
 assert.equal(hasNonLatinLetters('हेलो Asha'),true);
});
test('repeated source requests reuse the fetch while preserving retrieval time',async()=>{let count=0,clock=0;const read=createSourceCache(async()=>{count++;return {id:'first',retrievedAt:'original-time',findings:'evidence'};},{now:()=>clock,ttlMs:100});const a=await read({url:'https://example.org/a'});const b=await read({url:'https://example.org/a',question:'Another question'});assert.equal(a.cacheHit,false);assert.equal(b.cacheHit,true);assert.equal(b.retrievedAt,'original-time');assert.equal(b.question,'Another question');assert.equal(count,1);clock=101;assert.equal((await read({url:'https://example.org/a'})).cacheHit,false);assert.equal(count,2);});
test('failed source requests are retried rather than cached',async()=>{let calls=0;const read=createSourceCache(async()=>{if(++calls===1)throw Error('unavailable');return {id:'ok'};});await assert.rejects(()=>read({url:'https://example.org/a'}));assert.equal((await read({url:'https://example.org/a'})).id,'ok');assert.equal(calls,2);});
test('voice tool context retains citations but excludes duplicate full research payloads',()=>{const source={title:'Primary source',url:'https://example.org/article'};const result=toolResultForVoice('prepare_recovery_plan',{id:'p',summary:'Plan',actions:[],research:[{findings:'x'.repeat(16000),sources:[source]}],evidence:{}});assert.equal(result.summary,'Plan');assert.deepEqual(result.researchSources,[source]);assert.equal(result.research,undefined);const page=toolResultForVoice('read_public_business_source',{findings:'x'.repeat(16000),sources:[source],limitations:'Partial extract'});assert.equal(page.findings.length,8000);assert.deepEqual(page.sources,[source]);});
