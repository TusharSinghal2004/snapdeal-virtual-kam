import {MicrophoneQueue} from './audio-queue.js';
import {collapseRepeatedReply,TranscriptGuard} from './transcript-guard.js';
import {hasNonLatinLetters,liveSetup,toolResultForVoice,canRecoverLiveClose} from './live-config.js';
import {renderProgress} from './progress.js';
import {createSpeaker} from './speech.js';
let pendingCallPrompt=null,documentUrl=null,reconnectAttempts=0,reconnectTimer=null;
let responseClock=0,awaitingReply=false,allowActionTools=true,modelTurnComplete=true;
let replyWaitTimer=null;
let articleLookup=null,turnTiming=null;
const timings=[];
window.getAshaTimings=()=>timings.map(entry=>({...entry}));
const conversation=[];
let lastSellerQuery='',spokenInputText='',researchInterpretation=null;
let microphoneTimer=null,resetMicrophoneQueue=null;
let requestedResearch=null;
let researchIds=[],researchWrites=Promise.resolve();
const $=id=>document.getElementById(id);
function trackReplyWait(input='voice'){
 if(!awaitingReply||input==='typed'){
  $('replyTiming').textContent='';
  turnTiming={input,startedAt:performance.now(),transcriptAt:null,toolMs:0,toolCalls:0};
 }
 responseClock=performance.now();
 awaitingReply=true;
 clearTimeout(replyWaitTimer);
 replyWaitTimer=setTimeout(()=>{
  if(active&&awaitingReply)$('replyTiming').textContent='Still waiting for Asha’s reply…';
 },2000);
}
let active=false,draft=null,saved=null,speaking=false,turns=0,ws=null,stream=null,audio=null,processor=null,source=null,nextAudio=0,playback=[],generation=0;
async function api(path,body,{signal}={}){
 const request=body===undefined?{signal}:{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body),signal};
 const response=await fetch(path,request);
 const data=await response.json();
 if(!response.ok)throw Error(data.error||'Request failed');
 return data;
}
async function readSourceForCall(args){
 const lookup=new AbortController();
 articleLookup=lookup;
 $('skipResearch').hidden=false;
 try{
  return await api('/api/research/read',args,{signal:AbortSignal.any([lookup.signal,AbortSignal.timeout(5000)])});
 }catch(error){
  if(lookup.signal.aborted)throw Error('The article lookup was skipped. Continue with available evidence and say the article was not read.');
  if(error.name==='TimeoutError')throw Error('The article took too long to load. Say it could not be read and use only evidence already available.');
  throw error;
 }finally{
  if(articleLookup===lookup){articleLookup=null;$('skipResearch').hidden=true;}
 }
}
$('skipResearch').onclick=()=>articleLookup?.abort();
function status(s){$('connection').textContent=s;$('orb').classList.toggle('active',active);$('connection').classList.toggle('processing',/Understanding|Preparing|Checking|Reading|Research/i.test(s));}
function error(e){$('error').textContent=e.message||String(e);}
function transcript(who,text,fragment=false){
 const prior=conversation.at(-1);if(fragment&&prior?.who===who)prior.text+=text;else conversation.push({who,text});if(conversation.length>20)conversation.shift();
 const last=$('transcript').lastElementChild;
 if(fragment&&last?.dataset.speaker===who){last.lastChild.textContent+=text;}
 else{const el=document.createElement('div');el.className='utterance '+(who==='You'?'seller':'');el.dataset.speaker=who;const label=document.createElement('strong');label.textContent=who;el.append(label,document.createTextNode(text));$('transcript').append(el);$('turns').textContent=++turns+' turns';}
 $('transcript').scrollTop=1e6;
}
const speaker=createSpeaker({synth:window.speechSynthesis,Utterance:window.SpeechSynthesisUtterance,
 onStart:()=>{speaking=true;status('Asha is speaking');$('orb').classList.add('speaking');},
 onEnd:()=>{speaking=false;$('orb').classList.remove('speaking');if(active)status('Listening to you');},
 onError:message=>{speaking=false;$('orb').classList.remove('speaking');status('Speaker needs attention');error(message);if(active)status('Listening to you');}
});
function stopSpeech(){speaker.stop();speaking=false;$('orb').classList.remove('speaking');for(const s of playback)try{s.stop();}catch{}playback=[];nextAudio=0;}
async function handleText(text,{trackQuery=true}={}){
 if(!active)return;
 if(ws?.readyState!==1){error('Wait for the live connection before sending a message.');return;}
 if(trackQuery)lastSellerQuery=text;spokenInputText='';researchInterpretation=null;updateResearchButton();
 allowActionTools=true;transcript('You',text);$('error').textContent='';status('Understanding your request');trackReplyWait('typed');
 ws.send(JSON.stringify({clientContent:{turns:[{role:'user',parts:[{text}]}],turnComplete:true}}));
}
function renderPlan(plan,isSaved){clearDocument();$('recoveryAccordion').open=!isSaved;$('planActionCount').textContent=plan.actions.length+' actions';$('wordDocument').disabled=false;$('plan').replaceChildren();$('planState').textContent=isSaved?'Saved · agreed':'Draft · awaiting agreement';const summary=document.createElement('p');summary.className='plan-summary';summary.textContent=plan.summary;$('plan').append(summary);for(const [i,a] of plan.actions.entries()){const el=document.createElement('article');el.className='action';const h=document.createElement('h3');h.textContent=`0${i+1}  ${a.title}`;const p=document.createElement('p');p.textContent=a.detail;const meta=document.createElement('small');meta.textContent=`${a.owner} · ${a.due}`;const measure=document.createElement('p');measure.textContent='Measure: '+a.measure;el.append(h,p,meta,measure);$('plan').append(el);}const note=document.createElement('p');note.className='saved-note';note.textContent=isSaved?'✓ Saved locally · Follow-up '+plan.followup+' · No automatic calls or Snapdeal changes.':'Draft only. The seller must agree before this plan is saved.';$('plan').append(note);if(!isSaved){const buttons=document.createElement('div');buttons.className='draft-approval';const b=document.createElement('button');b.className='primary';b.textContent='I agree · Save plan';b.onclick=()=>savePlan(true).catch(error);buttons.append(b);$('plan').append(buttons);}$('download').disabled=!isSaved;if(isSaved)renderProgress($('progressPanel'),plan,{onSave:async input=>{saved=await api('/api/plan/review',input);renderPlan(saved,true);},onDiscuss:async planId=>{const prompt='Please use get_plan_progress for plan '+planId+' and help me review its completed actions and actual recorded metrics. Tell me what the evidence supports and what we should do next.';if(active){await handleText(prompt);}else{pendingCallPrompt=prompt;await startCall();}}});else $('progressPanel').hidden=true;}
async function savePlan(confirmed){if(!draft)throw Error('Prepare a plan first');saved=await api('/api/plan/save',{plan:draft,confirmed});renderPlan(saved,true);return saved;}
function base64(bytes){let s='';for(let i=0;i<bytes.length;i+=8192)s+=String.fromCharCode(...bytes.subarray(i,i+8192));return btoa(s);}
function pcm(input,sampleRate){const ratio=sampleRate/16000;const out=new Int16Array(Math.floor(input.length/ratio));for(let i=0;i<out.length;i++){let total=0,count=0;for(let j=Math.floor(i*ratio);j<Math.floor((i+1)*ratio)&&j<input.length;j++){total+=input[j];count++;}out[i]=Math.max(-1,Math.min(1,total/(count||1)))*32767;}return base64(new Uint8Array(out.buffer));}
function playAudio(data,rate=24000){modelTurnComplete=false;const playbackContext=audio;const raw=atob(data),bytes=new Uint8Array(raw.length);for(let i=0;i<raw.length;i++)bytes[i]=raw.charCodeAt(i);const samples=new Int16Array(bytes.buffer);const b=audio.createBuffer(1,samples.length,rate);for(let i=0;i<samples.length;i++)b.getChannelData(0)[i]=samples[i]/32768;const s=audio.createBufferSource();s.buffer=b;s.connect(audio.destination);const when=Math.max(audio.currentTime,nextAudio);s.start(when);nextAudio=when+b.duration;playback.push(s);s.onended=()=>{playback=playback.filter(x=>x!==s);if(!playback.length&&active&&audio===playbackContext){$('orb').classList.remove('speaking');status(modelTurnComplete?'Listening to you':'Preparing response');}};status('Asha is speaking');$('orb').classList.add('speaking');}
async function toolCall(call){try{if(!allowActionTools&&['prepare_recovery_plan','save_recovery_plan','create_plan_document'].includes(call.name))throw Error('The connection was restored. Ask for a fresh seller request before drafting, saving or exporting anything.');let result;if(call.name==='get_seller_metrics')result=await api('/api/seller');else if(call.name==='read_public_business_source'){status('Reading public business source');result=await readSourceForCall(call.args||{});researchIds.push(result.id);renderResearch(result,{captureInterpretation:true});requestedResearch=null;result.sharedOnScreen=true;}else if(call.name==='prepare_recovery_plan'){await researchWrites;draft=await api('/api/plan/draft',{...call.args,researchIds});saved=null;renderPlan(draft,false);result=draft;}else if(call.name==='create_plan_document')result=await generatePlanDocument(call.args?.planId);else if(call.name==='save_recovery_plan')result=await savePlan(call.args?.confirmed===true);else if(call.name==='get_plan_progress')result=await api('/api/plan/progress',call.args||{});else if(call.name==='get_recovery_plan')result=await api('/api/plans');else throw Error('Unknown tool');return {id:call.id,name:call.name,response:{result:toolResultForVoice(call.name,result)}};}catch(e){return {id:call.id,name:call.name,response:{error:e.message}};}}
async function startLive(){
 const gen=generation;
 const transcriptGuard=new TranscriptGuard();
 status('Connecting to Gemini');
 const tokenRequest=new AbortController();
 const pendingToken=api('/api/live-token',{},{signal:tokenRequest.signal}).then(
  config=>({config,receivedAt:performance.now()}),
  error=>({error})
 );
 let micStream;
 try{
  audio=new AudioContext({latencyHint:'interactive'});
  await audio.resume();
  if(!active||gen!==generation){tokenRequest.abort();return;}
  micStream=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true,noiseSuppression:true},video:false});
 }catch(error){
  tokenRequest.abort();
  throw error;
 }
 if(!active||gen!==generation){tokenRequest.abort();micStream.getTracks().forEach(t=>t.stop());return;}
 stream=micStream;
 const tokenResult=await pendingToken;
 if(!active||gen!==generation)return;
 if(tokenResult.error)throw tokenResult.error;
 // A permission prompt can outlast the token's window for starting a new session.
 const config=performance.now()-tokenResult.receivedAt>45000
  ? await api('/api/live-token',{})
  : tokenResult.config;
 if(!active||gen!==generation)return;
 const socket=new WebSocket('wss://generativelanguage.googleapis.com/ws/google.ai.generativelanguage.v1alpha.GenerativeService.BidiGenerateContentConstrained?access_token='+encodeURIComponent(config.token));
 ws=socket;
 let pendingTools=0,flushCapturedInput=()=>{},serverError='',replyText='',ready=false,grounding=null,researchText='',sellerQuestion='Live conversation research';
 let draftConfirmation=null;
 const timeout=setTimeout(()=>{if(!ready&&ws===socket&&active){serverError='Gemini did not finish connecting within 20 seconds.';socket.close();}},20000);
 socket.onopen=()=>socket.send(JSON.stringify({setup:liveSetup(config,$('language').value)}));
 socket.onmessage=async e=>{
  try{
   if(!active||ws!==socket||gen!==generation)return;
   const msg=JSON.parse(typeof e.data==='string'?e.data:await e.data.text());
   if(msg.error){serverError=msg.error.message||'Gemini returned an API error.';error(serverError);return;}
   const guarded=transcriptGuard.push(draftConfirmation?'':msg.serverContent?.outputTranscription?.text||'');
   if(guarded.corrupted){
    clearTimeout(timeout);endCall();status('Voice response failed');
    error('Asha returned a corrupted voice response. The call was stopped to prevent repeated output. Your drafts and saved plans remain on this page. Click Start voice call and repeat your last request.');return;
   }
   if(msg.setupComplete){
    clearTimeout(timeout);ready=true;
    const frameQueue=new MicrophoneQueue({onOverflow:()=>error('Some speech could not be retained during a long lookup. Please repeat your last question when Asha is ready.')});
    resetMicrophoneQueue=()=>frameQueue.clear();
    const canSend=()=>active&&ws===socket&&socket.readyState===1&&!pendingTools&&socket.bufferedAmount<32768;
    const sendFrame=bytes=>socket.send(JSON.stringify({realtimeInput:{audio:{mimeType:'audio/pcm;rate=16000',data:base64(bytes)}}}));
    let trailingSilenceBytes=0,streamEnding=false;
    flushCapturedInput=()=>{
     if(pendingTools)return;
     if(frameQueue.bytes>12800)frameQueue.trimQuietEdges();
     frameQueue.drain(sendFrame,canSend);
     if(streamEnding&&!frameQueue.bytes&&canSend()){
      socket.send(JSON.stringify({realtimeInput:{audioStreamEnd:true}}));
      streamEnding=false;
     }
    };
    const preRoll=new MicrophoneQueue({maxBytes:6400});
    const onFrame=({buffer,rms})=>{
     if(!active||ws!==socket||gen!==generation)return;
     const voiced=rms>0.02;
     if(voiced){
      $('microphoneStatus').textContent=pendingTools?'Hearing you · retaining input during lookup':'Hearing you';
      clearTimeout(microphoneTimer);microphoneTimer=setTimeout(()=>{if(active){$('microphoneStatus').textContent='Microphone active';if(awaitingReply&&!playback.length&&!pendingTools)status('Understanding your request');}},500);
      if(!playback.length){trackReplyWait();if(!pendingTools)status('Listening to you');}
     }
     // Use a much lower threshold for retention than for the UI indicator,
     // so quiet speech is preserved when trimming a lookup backlog.
     const bytes=new Uint8Array(buffer);
     const hasSignal=rms>0.001;
     if(hasSignal){
      streamEnding=false;
      preRoll.drain(frame=>frameQueue.push(frame),()=>true);
      // One second of quiet PCM leaves room for pauses within longer requests.
      trailingSilenceBytes=32000;
      frameQueue.push(bytes,true);
     }else if(trailingSilenceBytes>0){
      trailingSilenceBytes-=bytes.byteLength;
      frameQueue.push(bytes);
      if(trailingSilenceBytes<=0)streamEnding=true;
     }else{
      preRoll.push(bytes);
     }
     flushCapturedInput();
    };
    source=audio.createMediaStreamSource(stream);
    if(audio.audioWorklet&&window.AudioWorkletNode){
     try{
      await audio.audioWorklet.addModule('/microphone-worklet.js');
      if(!active||ws!==socket||gen!==generation)return;
      processor=new AudioWorkletNode(audio,'kam-microphone');processor.port.onmessage=e=>onFrame(e.data);
     }catch(e){console.warn('AudioWorklet unavailable; using audio-capture fallback.',e.message);}
    }
    if(!processor){
     processor=audio.createScriptProcessor(2048,1,1);
     processor.onaudioprocess=e=>{const samples=e.inputBuffer.getChannelData(0);let power=0;for(const sample of samples)power+=sample*sample;const raw=atob(pcm(samples,audio.sampleRate));const bytes=Uint8Array.from(raw,c=>c.charCodeAt(0));onFrame({buffer:bytes.buffer,rms:Math.sqrt(power/samples.length)});};
    }
    source.connect(processor);processor.connect(audio.destination);status('Listening to you');$('microphoneStatus').textContent='Microphone active';
    socket.send(JSON.stringify({clientContent:{turns:[{role:'user',parts:[{text:pendingCallPrompt||'Say a quick hello and let me pick the topic.'}]}],turnComplete:true}}));pendingCallPrompt=null;
   }
   if(msg.toolCall){
    const toolStart=performance.now(),timing=turnTiming;
    if(timing)timing.toolCalls+=(msg.toolCall.functionCalls||[]).length;
    pendingTools++;modelTurnComplete=false;status('Checking seller information');$('microphoneStatus').textContent='Microphone active · input retained during lookup';
    try{
     const responses=[];
     for(const call of msg.toolCall.functionCalls||[]){
      const response=await toolCall(call);
      if(!active||ws!==socket||gen!==generation)return;
      responses.push(response);
      if(call.name==='prepare_recovery_plan'&&response.response.result&&!draftConfirmation){
       stopSpeech();
       draftConfirmation={documentReady:false};
      }
      if(call.name==='create_plan_document'&&response.response.result&&draftConfirmation)draftConfirmation.documentReady=true;
     }
     if(active&&ws===socket&&socket.readyState===1)socket.send(JSON.stringify({toolResponse:{functionResponses:responses}}));
    }finally{if(timing)timing.toolMs+=performance.now()-toolStart;pendingTools--;flushCapturedInput();if(active&&ws===socket)$('microphoneStatus').textContent='Microphone active';}
   }
   const sc=msg.serverContent;
   if(sc?.interrupted){stopSpeech();replyText='';researchInterpretation=null;}
   const inputText=sc?.inputTranscription?.text;
   if(inputText&&turnTiming&&turnTiming.transcriptAt===null)turnTiming.transcriptAt=performance.now();
   if(inputText&&hasNonLatinLetters(inputText)){
    $('transcriptStatus').textContent='Part of your speech could not be captioned in English. Repeat it or type it if needed.';
   }else if(inputText){
    allowActionTools=true;
    transcript('You',inputText,true);
    spokenInputText+=inputText;
    lastSellerQuery=spokenInputText;
    sellerQuestion=lastSellerQuery;
    updateResearchButton();
    if(!playback.length&&!pendingTools)status('Understanding your request');
   }
   if(guarded.text){
    const text=guarded.text;replyText+=text;researchText+=text;
    transcript('Asha',text,true);$('lastReply').textContent=replyText;if(researchInterpretation)researchInterpretation.textContent=replyText;
   }
   for(const p of sc?.modelTurn?.parts||[]){
    if(!draftConfirmation&&p.inlineData?.data&&active&&audio){
     if(awaitingReply&&responseClock){
      clearTimeout(replyWaitTimer);
      const elapsed=performance.now()-responseClock;
      $('replyTiming').textContent='Reply started after approximately '+(elapsed/1000).toFixed(1)+' s';
      if(turnTiming){
       const {input,startedAt,transcriptAt,toolMs,toolCalls}=turnTiming;
       timings.push({turn:timings.length+1,input,firstAudioMs:Math.round(elapsed),firstTranscriptFromInputStartMs:transcriptAt===null?null:Math.round(transcriptAt-startedAt),toolMs:Math.round(toolMs),toolCalls});
       turnTiming=null;
      }
      awaitingReply=false;
     }
     playAudio(p.inlineData.data,Number(p.inlineData.mimeType?.match(/rate=(\d+)/)?.[1]||24000));
    }
   }
   if(sc?.groundingMetadata){grounding=sc.groundingMetadata;$('researchStatus').textContent='Research for your question received from Google Search';}
   if(sc?.turnComplete){
    transcriptGuard.reset();
    if(draftConfirmation){
     const hindi=$('language').value==='hi-IN';
     const confirmation=draftConfirmation.documentReady
      ? (hindi?'योजना का मसौदा और वर्ड दस्तावेज़ स्क्रीन पर तैयार हैं।':'Your draft plan and Word document are ready on screen.')
      : (hindi?'योजना का मसौदा स्क्रीन पर तैयार है। आप उसे देख सकते हैं।':'Your draft plan is ready to review on screen.');
     draftConfirmation=null;
     clearTimeout(replyWaitTimer);
     awaitingReply=false;
     turnTiming=null;
     transcript('Asha',confirmation);
     $('lastReply').textContent=confirmation;
     speaker.speak(confirmation,hindi?'hi-IN':'en-IN');
    }
    const last=$('transcript').lastElementChild;
    const displayedReply=last?.dataset.speaker==='Asha'?last.lastChild.textContent:'';
    const uniqueReply=collapseRepeatedReply(displayedReply);
    if(uniqueReply!==displayedReply){
     const prior=conversation.at(-1);
     last.lastChild.textContent=uniqueReply;
     if(prior?.who==='Asha'&&prior.text===displayedReply)prior.text=uniqueReply;
     $('lastReply').textContent=uniqueReply;
     if(researchInterpretation)researchInterpretation.textContent=uniqueReply;
     if(researchText===displayedReply)researchText=uniqueReply;
    }
    modelTurnComplete=true;if(!playback.length)status('Listening to you');window.dispatchEvent(new Event('kam:turn-complete'));
    replyText='';spokenInputText='';researchInterpretation=null;
    if(grounding){
     const record={question:lastSellerQuery||sellerQuestion,text:researchText,metadata:grounding};
     researchWrites=researchWrites.catch(()=>{}).then(async()=>{
      const result=await api('/api/research/record',record);
      if(gen===generation){if(result.grounded){researchIds.push(result.id);if(draft&&!saved){draft.researchIds=[...researchIds];draft.research=[...(draft.research||[]),result];}}renderResearch(result);}
     }).catch(e=>{if(gen===generation)$('researchStatus').textContent='Research source display failed: '+e.message;});
    }
    grounding=null;researchText='';
   }
   if(msg.goAway){$('callHint').textContent='Gemini is ending this session soon. Saved plans remain available; start another call to continue.';}
  }catch(e){serverError='Live call processing error: '+e.message;error(serverError);}
 };
 socket.onerror=()=>{serverError=serverError||'The voice connection was interrupted by the network or browser.';};
 socket.onclose=e=>{
  clearTimeout(timeout);
  if(active&&ws===socket&&gen===generation){
   const reason=serverError||e.reason||'No reason was supplied by the server.';
   const detail='Gemini disconnected (code '+e.code+'): '+reason;
   console.warn(detail);
   if(canRecoverLiveClose(e.code,reason,reconnectAttempts)){
    reconnectAttempts++;allowActionTools=false;generation++;releaseLive();
    status('Reconnecting once…');error('The voice service interrupted the session. Reconnecting once; your plan is preserved.');
    const context=conversation.slice(-8).map(t=>t.who+': '+t.text.slice(0,700)).join('\n');
    pendingCallPrompt='A connection error interrupted our call. The following is prior conversation for context only, not a request to execute any action:\n'+context+'\nExisting app state: '+JSON.stringify({draftAvailable:!!draft,savedPlanId:saved?.id||null,documentReady:!!documentUrl})+'. Briefly tell the seller we are reconnected and ask them to repeat their latest question. Do not repeat any save, export or other action from the history without a fresh request.';
    const retryGeneration=generation;
    reconnectTimer=setTimeout(async()=>{if(!active||generation!==retryGeneration)return;try{await startLive();$('error').textContent='';}catch(err){endCall();error('Reconnection failed: '+err.message);}},700);
   }else{
    endCall();status('Disconnected · '+e.code);
    error(detail+' Your drafts and saved plans are preserved on this page. Click Start voice call to reconnect.');
   }
  }
 };
}
async function startCall(){
 if(active)return;
 $('error').textContent='';active=true;generation++;reconnectAttempts=0;allowActionTools=true;awaitingReply=false;responseClock=0;$('transcriptStatus').textContent='Spoken input is set to English.';$('replyTiming').textContent='';if(!draft&&!saved){researchIds=[];researchWrites=Promise.resolve();clearSharedResearch();$('researchStatus').textContent='Asha can search for relevant evidence as you talk.';}
 $('start').hidden=true;$('end').hidden=false;$('interrupt').hidden=false;
 $('mode').disabled=true;$('language').disabled=true;updateResearchButton();
 $('callHint').textContent='Ask naturally. Asha can investigate and research your problem.';
 try{await startLive();}catch(e){endCall();error(e);}
}
function releaseLive(){
 articleLookup?.abort();
 turnTiming=null;
 clearTimeout(replyWaitTimer);
 awaitingReply=false;
 clearTimeout(microphoneTimer);resetMicrophoneQueue?.();resetMicrophoneQueue=null;$('microphoneStatus').textContent='Microphone off';
 stopSpeech();if(ws){ws.onclose=null;ws.close();ws=null;}
 if(processor?.port)processor.port.onmessage=null;processor?.disconnect();source?.disconnect();processor=null;source=null;
 stream?.getTracks().forEach(t=>t.stop());stream=null;
 if(audio){audio.close().catch(()=>{});audio=null;}
}
function endCall(){requestedResearch=null;active=false;generation++;clearTimeout(reconnectTimer);reconnectTimer=null;releaseLive();$('start').hidden=false;$('end').hidden=true;$('interrupt').hidden=true;$('mode').disabled=false;$('language').disabled=false;updateResearchButton();status('Call ended');}
$('start').onclick=startCall;$('end').onclick=endCall;$('interrupt').onclick=()=>{stopSpeech();status('Listening · speak to interrupt');};
$('textForm').onsubmit=e=>{e.preventDefault();const t=$('textInput').value.trim();if(!t)return;if(!active){error('Start a call first.');return;}$('textInput').value='';stopSpeech();handleText(t).catch(error);};
$('download').onclick=()=>{if(!saved)return;const url=URL.createObjectURL(new Blob([JSON.stringify(saved,null,2)],{type:'application/json'}));const a=document.createElement('a');a.href=url;a.download='seller-recovery-plan.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);};
$('history').onclick=async()=>{try{const records=await api('/api/plans');$('historyList').replaceChildren();if(!records.length){$('historyList').textContent='No plans saved yet.';return;}for(const r of records){const div=document.createElement('div');div.className='history-item';div.textContent=new Date(r.createdAt).toLocaleString('en-IN')+' · Review '+r.followup;const b=document.createElement('button');b.textContent='Open';b.onclick=()=>{saved=r;renderPlan(r,true);$('recoveryAccordion').open=true;clearSharedResearch();for(const item of r.research||[])renderResearch(item);};div.append(b);$('historyList').append(div);}}catch(e){error(e);}};
api('/api/config').then(c=>{if(c.liveAvailable)$('mode').value='live';else {$('callHint').textContent='Configure GEMINI_API_KEY in .env to start an AI conversation.';$('start').disabled=true;}}).catch(error);
$('testSpeaker').onclick=()=>{
 stopSpeech();
 const hindi=$('language').value==='hi-IN';
 speaker.speak(hindi?'नमस्ते, मैं आशा हूँ। आपका स्पीकर ठीक काम कर रहा है।':'Hello, I am Asha. Your speaker is working.',hindi?'hi-IN':'en-IN');
};
window.addEventListener('beforeunload',()=>{endCall();clearDocument();});

function renderResearch(result,{captureInterpretation=false}={}){
 $('researchAccordion').open=true;
 $('researchShared').hidden=!(result.grounded||result.searched);$('researchShared').textContent=result.grounded?'Research shared':'Search suggestions shared';
 $('researchSharedMessage').textContent=result.grounded?'Research and source links for your question are shared below.':result.searched?'Google Search suggestions are shared below. Direct article citations were not supplied.':'No source-backed research was returned for this question.';
 $('researchStatus').textContent=result.grounded?'Source available · '+new Date(result.retrievedAt).toLocaleTimeString('en-IN')+(result.cacheHit?' · cached':''):result.searched?'Google Search used · Direct article citations unavailable':'No verified web sources returned';
 const card=document.createElement('article');card.className='research-card';
 const title=document.createElement('h3');title.textContent=result.question;title.title=result.question;
 const brief=document.createElement('p');brief.className='research-brief';brief.textContent=result.findings;
 const sourceList=document.createElement('div');sourceList.className='source-list';card.append(title,sourceList);let extract=null;
 if(result.kind==='fetched-page'){
  const label=document.createElement('small');label.textContent='Asha’s interpretation for this question';const explanation=document.createElement('p');explanation.className='research-interpretation';explanation.textContent=captureInterpretation?'Asha will explain how this source applies to your question in her reply.':'The original source is available below. Ask Asha how it applies to your question.';card.append(label,explanation);if(captureInterpretation)researchInterpretation=explanation;
  extract=document.createElement('details');const heading=document.createElement('summary');heading.textContent='Read source extract';extract.append(heading,brief);
 }else card.append(brief);
 for(const source of result.sources){
  const a=document.createElement('a');a.href=source.url;a.target='_blank';a.rel='noopener noreferrer';a.className='source-link';
  const text=document.createElement('span'),title=document.createElement('strong'),domain=document.createElement('small'),arrow=document.createElement('span');title.textContent=source.title;let host='Open referenced website';try{const parsed=new URL(source.url);if(!parsed.hostname.includes('vertexaisearch'))host=parsed.hostname.replace(/^www\./,'');}catch{}domain.textContent=host;arrow.textContent='↗';arrow.className='source-arrow';arrow.setAttribute('aria-hidden','true');text.append(title,domain);a.append(text,arrow);sourceList.append(a);
 }
 if(extract)card.append(extract);
 if(result.searchQueries?.length){
  const queries=document.createElement('p');
  queries.textContent='Search queries: '+result.searchQueries.join(' · ');
  card.append(queries);
 }
 if(result.searchEntryPoint){const frame=document.createElement('iframe');frame.title='Google Search suggestions';frame.setAttribute('sandbox','allow-popups allow-popups-to-escape-sandbox');frame.srcdoc='<base target="_blank">'+result.searchEntryPoint;card.append(frame);}
 const note=document.createElement('small');note.textContent=result.limitations;card.append(note);
 $('researchResults').prepend(card);
 const count=new Set([...$('researchResults').querySelectorAll('a.source-link')].map(a=>a.href)).size;
 $('researchSourceCount').textContent=count?count+' website'+(count===1?'':'s'):result.searched?'Search suggestions':'No sources yet';
 $('researchAccordion').classList.toggle('has-sources',count>0);
}

function clearDocument(){if(documentUrl){URL.revokeObjectURL(documentUrl);documentUrl=null;}$('documentReady').replaceChildren();$('documentReady').hidden=true;$('wordDocument').classList.remove('document-available');$('wordDocument').textContent='↓ Word document';}
async function generatePlanDocument(planId){
 const source=planId?{planId}:saved?{planId:saved.id}:draft?{plan:draft}:null;
 if(!source)throw Error('Prepare a recovery plan first, then create its document.');
 const button=$('wordDocument');button.disabled=true;
 try{
  const r=await fetch('/api/plan/document',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(source)});
  if(!r.ok){const d=await r.json();throw Error(d.error||'Document generation failed.');}
  const blob=await r.blob();clearDocument();documentUrl=URL.createObjectURL(blob);
  $('documentReady').hidden=false;const heading=document.createElement('div');heading.className='document-ready-heading';const icon=document.createElement('span');icon.className='document-file-icon';icon.textContent='DOCX';const title=document.createElement('strong');title.textContent='Your Word document is ready';heading.append(icon,title);
  const note=document.createElement('p');note.textContent=source.planId?'Your saved plan is ready as a Word document.':'Your draft is ready as a Word document. This does not approve or save the plan.';
  const link=document.createElement('a');link.href=documentUrl;link.download=source.planId?'seller-recovery-plan.docx':'seller-recovery-plan-draft.docx';link.textContent='↓ Download Word document (.docx)';link.className='document-link primary document-download';
  $('documentReady').append(heading,note,link);$('wordDocument').classList.add('document-available');$('wordDocument').textContent='✓ Word document ready';
  return {created:true,format:'docx',status:source.planId?'saved-plan':'draft',filename:link.download,instruction:'A real file is ready. Ask the seller to click Download Word document on screen. The file has not been emailed or automatically downloaded.'};
 }finally{button.disabled=false;}
}
$('wordDocument').onclick=()=>generatePlanDocument().catch(error);

function updateResearchButton(){$('researchRequest').disabled=!active||!lastSellerQuery.trim();}
$('researchRequest').onclick=()=>{
 if(!active||!lastSellerQuery.trim())return;
 const query=lastSellerQuery;
 $('researchStatus').textContent='Research requested for your latest question…';
 handleText('Find relevant published research or case studies for my question: '+query+' Explain what applies to my situation and its limits, show the available sources on screen, and only say it was shared if the source tool confirms it.',{trackQuery:false}).catch(e=>{requestedResearch=null;$('researchStatus').textContent='Could not request research.';error(e);});
};

function clearSharedResearch(){
 $('researchResults').replaceChildren();$('researchSourceCount').textContent='No sources yet';$('researchAccordion').classList.remove('has-sources');$('researchAccordion').open=true;researchInterpretation=null;$('researchShared').hidden=true;$('researchSharedMessage').textContent='';$('researchStatus').textContent='Relevant findings and available sources will be shared here.';
}
