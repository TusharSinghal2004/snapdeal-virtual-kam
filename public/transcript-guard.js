// The preview voice model can leak internal control tokens, including across
// WebSocket chunks. Withhold incomplete markers and stop the broken turn.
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
