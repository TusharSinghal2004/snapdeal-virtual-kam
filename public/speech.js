// Keep the utterance alive and wait for asynchronously loaded system voices.
export function createSpeaker({synth,Utterance,onStart,onEnd,onError,timers=globalThis}){
 let current=null,version=0,watchdog=null;
 function stop(){version++;if(watchdog)timers.clearTimeout(watchdog);if(current){current.onend=null;current.onerror=null;current.onstart=null;}current=null;synth?.cancel();}
 async function speak(text,lang='en-IN'){
  stop();const ticket=version;
  if(!synth||!Utterance){onError('This browser does not support spoken replies. Open this page in Chrome or Edge.');return;}
  let voices=synth.getVoices();
  if(!voices.length){await new Promise(resolve=>{let timer;const done=()=>{synth.removeEventListener?.('voiceschanged',done);timers.clearTimeout(timer);resolve();};synth.addEventListener?.('voiceschanged',done);timer=timers.setTimeout(done,1200);});voices=synth.getVoices();}
  if(ticket!==version)return;
  const u=new Utterance(text);current=u;u.lang=lang;u.volume=1;u.rate=1;
  const voice=voices.find(v=>v.lang.toLowerCase()===lang.toLowerCase())||voices.find(v=>v.lang.toLowerCase().startsWith(lang.slice(0,2)));
  if(voice)u.voice=voice;
  u.onstart=()=>{if(ticket!==version)return;timers.clearTimeout(watchdog);onStart();};
  u.onend=()=>{if(ticket!==version)return;timers.clearTimeout(watchdog);current=null;onEnd();};
  u.onerror=e=>{if(ticket!==version)return;timers.clearTimeout(watchdog);current=null;onError('Speaker playback failed ('+(e.error||'unknown')+'). Check your audio output and try Test speaker.');};
  watchdog=timers.setTimeout(()=>{if(ticket!==version)return;stop();onError('The browser did not start audio playback. Check site sound permissions and your audio output, then try Test speaker.');},7000);
  try{synth.resume();synth.speak(u);}catch(e){stop();onError(e.message);}
 }
 return {speak,stop};
}
