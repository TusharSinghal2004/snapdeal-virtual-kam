import {test} from 'node:test';
import assert from 'node:assert/strict';
import {MicrophoneQueue} from '../public/audio-queue.js';
test('lookup backlog removes idle edges but preserves quiet speech and internal pauses',()=>{
 const q=new MicrophoneQueue(),sent=[];
 for(let i=0;i<100;i++)q.push(Uint8Array.of(i),i===30||i===60);
 q.trimQuietEdges();q.drain(b=>sent.push(b[0]),()=>true);
 assert.deepEqual(sent,Array.from({length:48},(_,i)=>i+26));
 assert.equal(q.bytes,0);
});
test('an idle lookup retains only a short microphone pre-roll',()=>{
 const q=new MicrophoneQueue();for(let i=0;i<100;i++)q.push(new Uint8Array(1280));
 q.trimQuietEdges();assert.equal(q.frames.length,4);assert.equal(q.bytes,5120);
});
test('speech arriving during a tool call is retained and sent in order afterwards',()=>{const q=new MicrophoneQueue(),sent=[];q.push(Uint8Array.of(1),true);q.push(Uint8Array.of(2),true);q.drain(b=>sent.push(b[0]),()=>false);assert.deepEqual(sent,[]);q.drain(b=>sent.push(b[0]),()=>true);assert.deepEqual(sent,[1,2]);assert.equal(q.bytes,0);});
test('queue respects backpressure without losing subsequent frames',()=>{const q=new MicrophoneQueue(),sent=[];for(const n of [1,2,3])q.push(Uint8Array.of(n));q.drain(b=>sent.push(b[0]),()=>sent.length<1);assert.equal(q.frames.length,2);q.drain(b=>sent.push(b[0]),()=>true);assert.deepEqual(sent,[1,2,3]);});
test('bounded buffering warns when voiced input is lost, but not for dropped silence',()=>{let warnings=0;const q=new MicrophoneQueue({maxBytes:2,onOverflow:()=>warnings++});q.push(Uint8Array.of(0,0),false);q.push(Uint8Array.of(1,1),true);assert.equal(warnings,0);q.push(Uint8Array.of(2,2),true);q.push(Uint8Array.of(3,3),true);assert.equal(warnings,1);q.clear();assert.equal(q.bytes,0);});
