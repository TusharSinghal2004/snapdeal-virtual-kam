import {randomUUID} from 'node:crypto';
export function createSourceCache(reader,{now=Date.now,ttlMs=10*60000,maxEntries=32}={}){
 const cache=new Map();
 return async input=>{
  const key=new URL(input.url).href;
  const previous=cache.get(key);
  if(previous&&now()-previous.storedAt<ttlMs){
   const result=await previous.pending;
   return {...result,id:randomUUID(),question:typeof input.question==='string'?input.question.slice(0,1500):result.question,cacheHit:true};
  }
  const entry={storedAt:now(),pending:Promise.resolve().then(()=>reader(input))};cache.set(key,entry);
  if(cache.size>maxEntries)cache.delete(cache.keys().next().value);
  try{return {...await entry.pending,cacheHit:false};}catch(e){if(cache.get(key)===entry)cache.delete(key);throw e;}
 };
}
