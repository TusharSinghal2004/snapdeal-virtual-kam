import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const source=readFileSync(new URL('../public/microphone-worklet.js',import.meta.url),'utf8');
for(const rate of [44100,48000])test(`microphone worklet produces exact 16 kHz PCM from ${rate} Hz input`,()=>{
 const frames=[];let Processor;
 vm.runInNewContext(source,{sampleRate:rate,AudioWorkletProcessor:class{constructor(){this.port={postMessage:frame=>frames.push(frame)};}},registerProcessor:(name,klass)=>{Processor=klass;}});
 const processor=new Processor();
 for(let offset=0;offset<rate;offset+=128)processor.process([[new Float32Array(Math.min(128,rate-offset)).fill(0.5)]]);
 assert.equal(frames.length,25);assert.equal(frames.reduce((n,f)=>n+f.buffer.byteLength,0),32000);
 for(const frame of frames){assert.ok(Math.abs(frame.rms-0.5)<0.001);assert.ok(new Int16Array(frame.buffer).every(v=>v===16383));}
});
