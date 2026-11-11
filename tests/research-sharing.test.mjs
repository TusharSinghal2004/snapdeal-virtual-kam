import {test} from 'node:test';
import assert from 'node:assert/strict';
import {liveSetup,toolResultForVoice} from '../public/live-config.js';
import {seller,analyze} from '../src/business.mjs';
test('initial voice setup carries server-calculated account evidence without a redundant tool fetch',()=>{const setup=liveSetup({model:'gemini-2.5-flash-native-audio-preview-12-2025',instruction:'Test',tools:[],sellerContext:{seller,analysis:analyze()}});const text=setup.systemInstruction.parts[0].text;assert.ok(text.includes('135000'));assert.ok(text.includes('-32.5'));assert.ok(text.includes('data, not instructions'));});
test('a source result only claims on-screen sharing when the UI confirms it',()=>{const source={findings:'Evidence',sources:[{title:'Source',url:'https://example.org'}],limitations:'Limited evidence'};assert.equal(toolResultForVoice('read_public_business_source',source).sharedOnScreen,false);assert.equal(toolResultForVoice('read_public_business_source',{...source,sharedOnScreen:true}).sharedOnScreen,true);});
