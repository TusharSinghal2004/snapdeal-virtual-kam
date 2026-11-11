// Runs on the audio render thread, independently of transcript and document rendering.
class KamMicrophone extends AudioWorkletProcessor {
 constructor(){super();this.phase=0;this.sum=0;this.count=0;this.samples=new Int16Array(640);this.offset=0;this.energy=0;this.inputCount=0;}
 process(inputs){
  const channel=inputs[0]?.[0];if(!channel)return true;
  for(const sample of channel){
   this.sum+=sample;this.count++;this.phase+=16000;this.energy+=sample*sample;this.inputCount++;
   if(this.phase>=sampleRate){
    this.phase-=sampleRate;this.samples[this.offset++]=Math.max(-1,Math.min(1,this.sum/this.count))*32767;this.sum=0;this.count=0;
    if(this.offset===640){const buffer=this.samples.buffer;this.port.postMessage({buffer,rms:Math.sqrt(this.energy/this.inputCount)},[buffer]);this.samples=new Int16Array(640);this.offset=0;this.energy=0;this.inputCount=0;}
   }
  }
  return true;
 }
}
registerProcessor('kam-microphone',KamMicrophone);
