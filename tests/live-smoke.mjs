import {liveSetup,toolResultForVoice} from '../public/live-config.js';
// Optional, uses live API quota. Run after starting the configured local server.
import assert from 'node:assert/strict';
const base='http://127.0.0.1:3000';
const post=async(path,body)=>{const r=await fetch(base+path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});if(!r.ok)throw Error(path+' returned '+r.status);return r.json();};
const config=await post('/api/live-token',{});
const ws=new WebSocket('wss://generativelanguage.googleapis.com/ws/google.ai.generativelanguage.v1alpha.GenerativeService.BidiGenerateContentConstrained?access_token='+encodeURIComponent(config.token));
let gotAudio=false,grounding=null,text='',phase=0,ids=[],gotPlan=false,readSource=false,complete;
const finished=new Promise(resolve=>{complete=resolve;});
const timeout=setTimeout(()=>{console.error('Live test timed out. Transcript:',text.slice(0,2000),'metadata:',Boolean(grounding));process.exitCode=1;ws.close();complete();},90000);
const send=text=>ws.send(JSON.stringify({clientContent:{turns:[{role:'user',parts:[{text}]}],turnComplete:true}}));
ws.onopen=()=>ws.send(JSON.stringify({setup:liveSetup(config)}));
ws.onmessage=async e=>{try{
 const m=JSON.parse(typeof e.data==='string'?e.data:await e.data.text());
 if(m.setupComplete){console.log('Live + Search + business tools setup accepted');send('Stock is healthy and traffic is steady, but my home-goods conversion is poor. I have a 2000 rupee budget. Search Google for product-content conversion evidence, then read https://baymard.com/research-articles/product-descriptions with read_public_business_source. Explain one useful finding and its limitation in two short sentences. Do not read the full article aloud.');}
 const sc=m.serverContent;
 if(sc?.outputTranscription?.text)text+=sc.outputTranscription.text;
 if(sc?.modelTurn?.parts?.some(p=>p.inlineData?.data))gotAudio=true;
 if(sc?.groundingMetadata)grounding=sc.groundingMetadata;
 if(m.toolCall){const responses=[];for(const call of m.toolCall.functionCalls){console.log('Tool:',call.name);let result;if(call.name==='get_seller_metrics')result=await (await fetch(base+'/api/seller')).json();else if(call.name==='read_public_business_source'){result=await post('/api/research/read',call.args);readSource=true;ids.push(result.id);console.log('Actual article read:',result.sources[0].title);}else if(call.name==='prepare_recovery_plan'){result=await post('/api/plan/draft',{...call.args,researchIds:ids});assert.ok(result.actions.length>=2);gotPlan=true;console.log('Original plan actions:',result.actions.map(a=>a.title).join(' | '));}else result={error:'Do not save anything in this test.'};responses.push({id:call.id,name:call.name,response:{result:toolResultForVoice(call.name,result)}});}ws.send(JSON.stringify({toolResponse:{functionResponses:responses}}));}
 if(sc?.turnComplete){
  if(grounding){const record=await post('/api/research/record',{question:'Low-budget product content conversion case study',text,metadata:grounding});console.log('Grounded:',record.grounded,'Sources:',record.sources.length);assert.ok(record.grounded||record.searched);if(record.grounded)ids.push(record.id);grounding=null;}
  text='';
  if(phase===0){assert.ok(readSource,'An actual article was not read');assert.ok(ids.length,'No article sources returned');phase=1;send('Please draft two or three concrete actions for my limited-budget conversion problem, including measurement and a review date three days from today. Use prepare_recovery_plan now. Do not save it. Keep your spoken response under 40 words.');}
  else if(gotPlan){assert.ok(gotAudio);console.log('PASS: researched voice response, an actual source read and custom conversion plan.');clearTimeout(timeout);ws.close();complete();}
 }
 if(m.error)throw Error(m.error.message);
}catch(e){console.error(e.message);process.exitCode=1;clearTimeout(timeout);ws.close();complete();}};
ws.onclose=e=>{clearTimeout(timeout);if(!gotPlan){console.error('Closed before custom plan:',e.code,e.reason);process.exitCode=1;}complete();};
ws.onerror=()=>{console.error('Live network error');process.exitCode=1;complete();};
await finished;
