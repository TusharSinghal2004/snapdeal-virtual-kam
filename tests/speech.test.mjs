import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createSpeaker} from '../public/speech.js';
function fixture(voices=[{lang:'en-US'}]){
 const events=[];let utterance,load;
 const synth={getVoices:()=>voices,cancel(){},resume(){},speak(u){utterance=u;},addEventListener(type,fn){load=fn;},removeEventListener(){}};
 const speaker=createSpeaker({synth,Utterance:class{constructor(text){this.text=text;}},onStart:()=>events.push('start'),onEnd:()=>events.push('end'),onError:e=>events.push(e)});
 return {speaker,events,get utterance(){return utterance;},load:()=>{voices=[{lang:'en-IN'}];load();}};
}
test('speech waits for voices and selects requested locale',async()=>{const f=fixture([]);const pending=f.speaker.speak('Hello');assert.equal(f.utterance,undefined);f.load();await pending;assert.equal(f.utterance.voice.lang,'en-IN');f.utterance.onstart();f.utterance.onend();assert.deepEqual(f.events,['start','end']);});
test('playback errors surface instead of pretending speech completed',async()=>{const f=fixture();await f.speaker.speak('Hello');f.utterance.onerror({error:'not-allowed'});assert.match(f.events[0],/not-allowed/);assert.ok(!f.events.includes('end'));});
test('stopping speech detaches stale callbacks',async()=>{const f=fixture();await f.speaker.speak('Hello');const u=f.utterance;f.speaker.stop();assert.equal(u.onend,null);assert.equal(u.onerror,null);assert.deepEqual(f.events,[]);});
