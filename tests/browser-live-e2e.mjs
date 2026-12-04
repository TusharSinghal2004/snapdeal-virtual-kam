// Optional Windows/Chrome integration test. Uses real Gemini quota and synthetic local speech.
// It never uses the human microphone or the normal saved-plan database.
import {spawn,spawnSync} from 'node:child_process';
import {mkdtemp,readFile,rm,rmdir} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import assert from 'node:assert/strict';

const temp=await mkdtemp(join(tmpdir(),'kam-final-qa-'));
const dataFile=join(temp,'plans.json'),base='http://127.0.0.1:3109';
const latencyTurns=process.argv.includes('--latency')?12:0;
const conversationLines={
 greeting:'Hello Asha how are you doing',
 metrics:'I just wanted to know what are the statistics of my business right now.',
 causes:'Can you find any reason why this is happening',
 acknowledge:'Okay.',
 draftRequest:'Can you do that please that would help a lot.'
};
const mediumLines={
 constraints:'Traffic is steady, but conversion fell. My margin is ten percent and I cannot discount. What should I try?',
 correction:'I cannot change product photos this week, but I can update descriptions. What would you change first?',
 revisedDraft:'Please draft a plan for that with no discounts or photo changes.',
 topicChange:'Separate question. My returns are rising because customers say the size is wrong. What can I check first?'
};
const conversationTest=process.argv.includes('--medium')?mediumLines:process.argv.includes('--conversation')?conversationLines:null;
const clips={
 ...(latencyTurns?{latency:'Please say hello in one short sentence.'}:{}),
 ...conversationTest,
 concern:'Please draft a recovery plan for inaccurate inventory listings and late dispatches.',
 clarify:'Draft two actions now: update best seller stock and clear overdue dispatches.',
 approval:'Yes, I agree to these actions. Please save this plan now.',
 document:'Please create a downloadable Word document of this saved plan.'
};
let server,browser,socket,call;
const pause=ms=>new Promise(r=>setTimeout(r,ms));
try{
 const fixtureScript=`Add-Type -AssemblyName System.Speech; $speaker = [System.Speech.Synthesis.SpeechSynthesizer]::new(); $speaker.Rate = 1; $format = [System.Speech.AudioFormat.SpeechAudioFormatInfo]::new(16000,[System.Speech.AudioFormat.AudioBitsPerSample]::Sixteen,[System.Speech.AudioFormat.AudioChannel]::Mono); ${Object.entries(clips).map(([name,text])=>`$speaker.SetOutputToWaveFile('${join(temp,name+'.wav').replaceAll("'","''")}',$format); $speaker.Speak('${text.replaceAll("'","''")}');`).join(' ')} $speaker.Dispose();`;
 const fixtures=spawnSync('powershell.exe',['-NoProfile','-NonInteractive','-Command',fixtureScript],{encoding:'utf8',windowsHide:true});
 if(fixtures.status!==0)throw Error('Windows speech-fixture generation failed: '+fixtures.stderr);
 const audioClips={};for(const name of Object.keys(clips))audioClips[name]=(await readFile(join(temp,name+'.wav'))).toString('base64');
 server=spawn(process.execPath,['server.mjs'],{env:{...process.env,PORT:'3109',KAM_DATA_FILE:dataFile},stdio:['ignore','pipe','inherit'],windowsHide:true});
 await new Promise((resolve,reject)=>{server.stdout.once('data',resolve);server.once('error',reject);setTimeout(()=>reject(Error('Test server did not start')),8000).unref();});
 const config=await(await fetch(base+'/api/config')).json();assert.ok(config.liveAvailable,'Configure GEMINI_API_KEY first');
 browser=spawn(process.env.KAM_CHROME_PATH||'C:/Program Files/Google/Chrome/Application/chrome.exe',['--headless=new','--mute-audio','--autoplay-policy=no-user-gesture-required','--no-first-run','--remote-debugging-port=9230','--user-data-dir='+resolve('.final-qa-profile'),'about:blank'],{stdio:'ignore',windowsHide:true});
 let tab;for(let i=0;i<50;i++){try{tab=await(await fetch('http://127.0.0.1:9230/json/new?about:blank',{method:'PUT'})).json();break;}catch{await pause(100);}}if(!tab)throw Error('Chrome debugger unavailable');
 socket=new WebSocket(tab.webSocketDebuggerUrl);await new Promise(r=>socket.onopen=r);
 let commandId=0;const commands=new Map();
 socket.onmessage=e=>{const m=JSON.parse(e.data);if(m.id){const pending=commands.get(m.id);commands.delete(m.id);m.error?pending?.reject(Error(m.error.message)):pending?.resolve(m.result);}};
 call=(method,params={})=>new Promise((resolve,reject)=>{const id=++commandId;commands.set(id,{resolve,reject});socket.send(JSON.stringify({id,method,params}));});
 const evaluate=async(expression,awaitPromise=false)=>{const r=await call('Runtime.evaluate',{expression,returnByValue:true,awaitPromise,userGesture:true});if(r.exceptionDetails)throw Error(r.exceptionDetails.exception?.description||r.exceptionDetails.text);return r.result?.value;};
 await call('Page.enable');await call('Page.navigate',{url:base});
 for(let i=0;i<50;i++){if(await evaluate('Boolean(document.getElementById("start")?.onclick)'))break;await pause(100);}
 await evaluate(`(async()=>{
  window.qaTurnCount=0;window.qaRequests=[];window.addEventListener('kam:turn-complete',()=>qaTurnCount++);const originalFetch=window.fetch;window.fetch=async(url,options)=>{const r=await originalFetch(url,options);if(typeof url==='string'&&url.startsWith('/api/')&&url!=='/api/live-token')qaRequests.push({path:url,status:r.status});return r;};window.qaContext=new AudioContext();await qaContext.resume();window.qaMic=qaContext.createMediaStreamDestination();window.qaClips=${JSON.stringify(audioClips)};
  Object.defineProperty(navigator,'mediaDevices',{configurable:true,value:{getUserMedia:async()=>qaMic.stream.clone(),getDisplayMedia:async()=>{throw Error('Display capture is not used in the voice test');}}});
  window.qaSpeak=async name=>{const raw=atob(qaClips[name]),bytes=Uint8Array.from(raw,c=>c.charCodeAt(0));const buffer=await qaContext.decodeAudioData(bytes.buffer);const source=qaContext.createBufferSource();source.buffer=buffer;source.connect(qaMic);await new Promise(resolve=>{source.onended=resolve;source.start();});return buffer.duration;};
 })()`,true);
 const state=()=>evaluate(`({status:document.getElementById('connection').textContent,last:document.getElementById('transcript').lastElementChild?.textContent||'',role:document.getElementById('transcript').lastElementChild?.firstElementChild?.textContent||'',plan:document.getElementById('planState').textContent,documentReady:Boolean(document.querySelector('#documentReady a')),error:document.getElementById('error').textContent,microphone:document.getElementById('microphoneStatus').textContent,turnCount:window.qaTurnCount,requests:window.qaRequests})`);
 async function waitForReply(timeoutMs=60000,afterTurn=0){let stable='',since=0;const start=Date.now();while(Date.now()-start<timeoutMs){const s=await state();if(s.error&&!/Reconnecting/.test(s.error))throw Error(s.error);if(s.role==='Asha'&&s.last.length>8&&s.status==='Listening to you'&&s.turnCount>afterTurn){if(s.last!==stable){stable=s.last;since=Date.now();}if(Date.now()-since>1700)return s;}else since=Date.now();await pause(300);}throw Error('Voice reply timed out: '+JSON.stringify(await state()));}
 if(process.argv.includes('--startup')){
  for(let trial=1;trial<=3;trial++){
   const timing=await evaluate(`new Promise(resolve=>{
    const connection=document.getElementById('connection');
    const started=performance.now();
    let readyMs=null;
    const observer=new MutationObserver(()=>{
     const elapsed=Math.round(performance.now()-started);
     if(connection.textContent==='Listening to you'&&readyMs===null)readyMs=elapsed;
     if(connection.textContent==='Asha is speaking')finish({readyMs,firstAudioMs:elapsed});
    });
    function finish(result){clearTimeout(timer);observer.disconnect();document.getElementById('end').click();resolve(result);}
    const timer=setTimeout(()=>finish({readyMs,timeout:true}),45000);
    observer.observe(connection,{childList:true});
    document.getElementById('start').click();
   })`,true);
   console.log(JSON.stringify({trial,...timing}));
   if(timing.timeout)process.exitCode=1;
  }
  await evaluate('qaContext.close()',true);
 }else{
 await evaluate('document.getElementById("start").click()');await waitForReply(30000);console.log('Browser call connected with real AudioWorklet capture.');
 if(conversationTest){
  for(const [name,line] of Object.entries(conversationTest)){
   let before=(await state()).turnCount;
   const beforeTiming=await evaluate('getAshaTimings().length');
   await evaluate(`qaSpeak(${JSON.stringify(name)})`,true);
   let reply=await waitForReply(60000,before);
   if(/\b(?:reconnected|connection (?:dropped|was interrupted))\b/i.test(reply.last)&&/repeat/i.test(reply.last)){
    console.log(JSON.stringify({name,recovery:reply.last}));
    before=reply.turnCount;
    await evaluate(`qaSpeak(${JSON.stringify(name)})`,true);
    reply=await waitForReply(60000,before);
   }
   const timing=await evaluate(`getAshaTimings().slice(${beforeTiming}).find(entry=>entry.input==='voice')`);
   console.log(JSON.stringify({name,line,reply:reply.last,plan:reply.plan,...timing}));
   if(name==='correction')assert.equal(reply.plan,'Not started','Advice alone must not create a draft');
   if(name==='revisedDraft'){
    assert.ok(reply.plan.startsWith('Draft'),'Expected a draft reflecting the revised constraints');
    const actions=await evaluate(`[...document.querySelectorAll('#plan .action')].map(action=>action.innerText)`);
    assert.ok(actions.length>=2&&actions.length<=3,'Expected 2–3 draft actions');
    console.log(JSON.stringify({name:'draftActions',actions}));
   }
  }
  const final=await state();
  assert.ok(final.plan.startsWith('Draft'),'Expected an unsaved recovery plan draft');
  assert.equal((await(await fetch(base+'/api/plans')).json()).length,0,'Drafting must not save the plan');
  await evaluate('document.getElementById("end").click()');
  await evaluate('qaContext.close()',true);
 }else if(latencyTurns){
  for(let turn=1;turn<=latencyTurns;turn++){
   const before=(await state()).turnCount;
   const beforeTiming=await evaluate('getAshaTimings().length');
   const spokenAt=Date.now();
   const duration=await evaluate('qaSpeak("latency")',true);
   await waitForReply(60000,before);
   const timing=await evaluate(`getAshaTimings().slice(${beforeTiming}).find(entry=>entry.input==='voice')`);
   assert.ok(timing,'No new voice timing was recorded for trial '+turn);
   console.log(JSON.stringify({trial:turn,clipMs:Math.round(duration*1000),trialElapsedMs:Date.now()-spokenAt,...timing}));
  }
  await evaluate('document.getElementById("end").click()');
  await evaluate('qaContext.close()',true);
 }else{
 let before=(await state()).turnCount;await evaluate('qaSpeak("concern")',true);let s=await waitForReply(60000,before);
 if(!s.plan.startsWith('Draft')){console.log('Agent requested clarification; supplying the remaining test context.');before=(await state()).turnCount;await evaluate('qaSpeak("clarify")',true);s=await waitForReply(60000,before);}
 assert.ok(s.plan.startsWith('Draft'),'Agent did not prepare a draft: '+JSON.stringify(s));console.log('Spoken concern produced an original draft.');
 before=(await state()).turnCount;await evaluate('qaSpeak("approval")',true);s=await waitForReply(60000,before);assert.ok(s.plan.startsWith('Saved'),'Spoken approval did not save the plan: '+s.last);console.log('Spoken approval saved the plan.');
 before=(await state()).turnCount;await evaluate('qaSpeak("document")',true);s=await waitForReply(60000,before);assert.ok(s.documentReady,'Spoken document request did not create a file: '+s.last);
 const document=await evaluate(`(async()=>{const r=await fetch(document.querySelector('#documentReady a').href);const b=new Uint8Array(await r.arrayBuffer());return {bytes:b.length,zip:b[0]===80&&b[1]===75};})()`,true);assert.ok(document.zip&&document.bytes>1000);
 const plans=await(await fetch(base+'/api/plans')).json();assert.equal(plans.length,1);assert.ok(plans[0].actions.length>=2);console.log('Word download and isolated persistence verified.');
 await evaluate('document.getElementById("end").click()');
 await evaluate('qaContext.close()',true);
 console.log('PASS: real browser audio concern → draft → spoken approval → saved plan → Word download. Synthetic speech was used; human microphone sign-off remains required.');
 }
 }
}finally{
 if(call)try{await call('Browser.close');}catch{}socket?.close();browser?.kill();server?.kill();
 for(const name of Object.keys(clips))await rm(join(temp,name+'.wav'),{force:true});await rm(dataFile,{force:true});await rm(dataFile+'.tmp',{force:true});await rmdir(temp).catch(()=>{});
}
