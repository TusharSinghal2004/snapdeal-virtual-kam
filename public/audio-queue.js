export class MicrophoneQueue {
 constructor({maxBytes=160000,onOverflow=()=>{}}={}){this.frames=[];this.bytes=0;this.maxBytes=maxBytes;this.onOverflow=onOverflow;this.warned=false;}
 push(bytes,voiced=false){
  const frame={bytes,voiced};this.frames.push(frame);this.bytes+=bytes.byteLength;
  while(this.bytes>this.maxBytes&&this.frames.length){const dropped=this.frames.shift();this.bytes-=dropped.bytes.byteLength;if(dropped.voiced&&!this.warned){this.warned=true;this.onOverflow();}}
 }
 drain(send,canSend){while(this.frames.length&&canSend()){const frame=this.frames.shift();this.bytes-=frame.bytes.byteLength;send(frame.bytes);}if(!this.frames.length)this.warned=false;}
 // Remove only quiet edges of a paused stream. Keep pre-roll, end-of-speech
 // silence, every speech frame, and pauses inside the utterance.
 trimQuietEdges(){
  const first=this.frames.findIndex(frame=>frame.voiced);
  if(first<0){while(this.frames.length>4)this.bytes-=this.frames.shift().bytes.byteLength;return;}
  let last=this.frames.length-1;while(last>first&&!this.frames[last].voiced)last--;
  const start=Math.max(0,first-4),end=Math.min(this.frames.length,last+14);
  this.frames=this.frames.slice(start,end);this.bytes=this.frames.reduce((total,frame)=>total+frame.bytes.byteLength,0);
 }
 clear(){this.frames=[];this.bytes=0;this.warned=false;}
}
