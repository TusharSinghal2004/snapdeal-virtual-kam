import {randomUUID} from 'node:crypto';
export function extractResearch(payload,{question,context,id=randomUUID()}={}){
 const candidate=payload.candidates?.[0],meta=candidate?.groundingMetadata||{};
 const text=(candidate?.content?.parts||[]).filter(p=>!p.thought).map(p=>p.text||'').join('\n');
 const sources=(meta.groundingChunks||[]).flatMap((chunk,index)=>{
  try{const url=new URL(chunk.web?.uri);if(!['https:','http:'].includes(url.protocol))return [];return [{index,title:chunk.web.title||url.hostname,url:url.href}];}catch{return [];}
 });
 // A generated answer without search metadata is not verified web research.
 const searched=Boolean(meta.webSearchQueries?.length||meta.searchEntryPoint?.renderedContent);
 const grounded=Boolean(sources.length);
 const findings=grounded?text:searched?'Google Search was used, but the Live API did not return direct article citations. The spoken answer is search-assisted; specific case-study claims are not independently source-verified here.':'No verifiable web research was returned.';
 return {id,question,context,retrievedAt:new Date().toISOString(),grounded,searched,findings,sources:grounded?sources:[],searchQueries:meta.webSearchQueries||[],supports:grounded?(meta.groundingSupports||[]).map(s=>({text:s.segment?.text||'',sourceIndices:s.groundingChunkIndices||[]})):[],searchEntryPoint:meta.searchEntryPoint?.renderedContent||'',limitations:'Search-grounded synthesis, not a full-text systematic literature review. Case-study outcomes may not generalise. A vendor guide is not a case study.'};
}
