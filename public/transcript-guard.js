// Collapse a fully repeated confirmation, allowing the observed plan/summary wording change.
export function collapseRepeatedReply(text){
 const sentences=text.match(/[^.!?]+[.!?]+|[^.!?]+$/g)||[];
 const normalize=value=>(value.toLowerCase().match(/[\p{L}\p{N}]+/gu)||[]).join(' ');
 const normalizeConfirmation=value=>normalize(value).replace(/\bthe (plan|summary) focuses\b/g,'the plan focuses');
 for(let length=Math.floor(sentences.length/2);length>=2;length--){
  const first=sentences.slice(-2*length,-length),second=sentences.slice(-length);
  if(normalize(first[0]).split(' ').length<5||normalize(first.at(-1)).split(' ').length<5)continue;
  if(normalizeConfirmation(first.join(' '))===normalizeConfirmation(second.join(' '))){
   return sentences.slice(0,-length).join('').trimEnd();
  }
 }
 return text;
}

// The preview voice model can leak internal control tokens across chunks.
export class TranscriptGuard {
 constructor(){this.pending='';this.failed=false;}
 push(text){
  if(this.failed)return {text:'',corrupted:true};
  const combined=this.pending+text;this.pending='';
  if(/<ctrl\d+>/i.test(combined)){this.failed=true;return {text:'',corrupted:true};}
  const partial=combined.match(/<(?:c(?:t(?:r(?:l\d*)?)?)?)?$/i);
  if(partial){this.pending=partial[0];return {text:combined.slice(0,-partial[0].length),corrupted:false};}
  return {text:combined,corrupted:false};
 }
 reset(){this.pending='';this.failed=false;}
}
