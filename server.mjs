import http from 'node:http';
import {readFile,mkdir,writeFile,rename} from 'node:fs/promises';
import {resolve,extname,dirname} from 'node:path';
import {randomUUID} from 'node:crypto';
import {seller,analyze,validatePlan} from './src/business.mjs';
import {createPlanDocument} from './src/plan-document.mjs';
import {buildProgressReview} from './src/progress.mjs';
import {tools,instruction} from './src/agent.mjs';
import {extractResearch} from './src/research.mjs';
import {readPublicSource} from './src/web-source.mjs';
import {createSourceCache} from './src/source-cache.mjs';
const cachedReadSource=createSourceCache(readPublicSource);
const researchCache=new Map();
const root=resolve('public'),port=Number(process.env.PORT||3000),file=resolve(process.env.KAM_DATA_FILE||'data/plans.json');
let queue=Promise.resolve();
async function plans(){try{return JSON.parse(await readFile(file,'utf8'));}catch(e){if(e.code==='ENOENT')return [];throw e;}}
function updatePlans(mutator){
 const task=queue.catch(()=>{}).then(async()=>{const all=await plans();const result=mutator(all);await mkdir(dirname(file),{recursive:true});await writeFile(file+'.tmp',JSON.stringify(all.slice(0,100),null,2));await rename(file+'.tmp',file);return result;});queue=task;return task;
}
async function body(req){let s='';for await(const c of req){s+=c;if(s.length>180000)throw new Error('Request too large');}return JSON.parse(s||'{}');}
const server=http.createServer(async(req,res)=>{
 const url=new URL(req.url,'http://localhost');
 const json=(status,value)=>{res.writeHead(status,{'Content-Type':'application/json','Cache-Control':'no-store'});res.end(JSON.stringify(value));};
 try{
 if(req.method==='GET'&&url.pathname==='/api/config')return json(200,{liveAvailable:!!process.env.GEMINI_API_KEY,model:process.env.GEMINI_LIVE_MODEL||'gemini-2.5-flash-native-audio-preview-12-2025'});
 if(req.method==='GET'&&url.pathname==='/api/seller')return json(200,{seller,analysis:analyze()});
 if(req.method==='GET'&&url.pathname==='/api/plans')return json(200,await plans());
 if(req.method==='POST'&&url.pathname.startsWith('/api/')){
 if(req.headers.origin && req.headers.origin!==`http://${req.headers.host}` && req.headers.origin!==`https://${req.headers.host}`)return json(403,{error:'Origin rejected'});
 const b=await body(req);
 if(url.pathname==='/api/research/read'){
 const result=await cachedReadSource(b);researchCache.set(result.id,result);if(researchCache.size>100)researchCache.delete(researchCache.keys().next().value);return json(200,result);
 }
 if(url.pathname==='/api/research/record'){
 if(typeof b.text!=='string'||b.text.length>20000||!b.metadata||typeof b.metadata!=='object')return json(400,{error:'A grounded Live response is required.'});
 const result=extractResearch({candidates:[{content:{parts:[{text:b.text}]},groundingMetadata:b.metadata}]},{question:typeof b.question==='string'?b.question.slice(0,1500):'Live conversation research',context:'Anonymous seller conversation'});
 researchCache.set(result.id,result);
 if(researchCache.size>100)researchCache.delete(researchCache.keys().next().value);
 return json(200,result);
 }
 if(url.pathname==='/api/plan/document'){
 let plan,agreed=false;
 if(b.planId){plan=(await plans()).find(p=>p.id===b.planId);if(!plan)return json(404,{error:'Saved plan not found.'});agreed=true;}
 else plan=validatePlan(b.plan);
 const doc=createPlanDocument(plan,{agreed});
 res.writeHead(200,{'Content-Type':'application/vnd.openxmlformats-officedocument.wordprocessingml.document','Content-Disposition':'attachment; filename="seller-recovery-plan.docx"','Cache-Control':'no-store'});return res.end(doc);
 }
 if(url.pathname==='/api/plan/draft'){
 const plan=validatePlan(b);
 const researchIds=Array.isArray(b.researchIds)?b.researchIds:[];
 const research=researchIds.map(id=>researchCache.get(id)).filter(Boolean);
 return json(200,{summary:plan.summary,actions:plan.actions.map(a=>({title:a.title,detail:a.detail,owner:a.owner,due:a.due,measure:a.measure,status:'Open'})),followup:plan.followup,evidence:analyze(),researchIds:research.map(r=>r.id),research:research.map(({searchEntryPoint,...r})=>r),assumptions:['Mock seller data. Seller statements and research are separate evidence.','Follow-up is a saved checkpoint, not an automatic call.']});
 }
 if(url.pathname==='/api/plan/save'){
 if(b.confirmed!==true)return json(400,{error:'Seller approval required'});
 const plan=validatePlan(b.plan);const record={...plan,id:randomUUID(),createdAt:new Date().toISOString(),baseline:{...seller.current,periodDays:30},reviews:[]};
 await updatePlans(all=>{all.unshift(record);});return json(201,record);
 }
 if(url.pathname==='/api/plan/progress'){
 const all=await plans();const plan=b.planId?all.find(p=>p.id===b.planId):all[0];
 if(!plan)return json(404,{error:'Save or select a plan first.'});
 return json(200,{planId:plan.id,summary:plan.summary,baseline:plan.baseline||{...seller.current,periodDays:30},actions:plan.actions,reviews:plan.reviews||[],latestReview:plan.reviews?.at(-1)||null});
 }
 if(url.pathname==='/api/plan/review'){
 const updated=await updatePlans(all=>{
  const plan=all.find(p=>p.id===b.planId);if(!plan)throw Error('Saved plan not found.');
  const completed=b.completedActions;
  if(!Array.isArray(completed)||completed.some(i=>!Number.isInteger(i)||i<0||i>=plan.actions.length))throw Error('Invalid completed actions.');
  if((plan.reviews||[]).length>=100)throw Error('Review history limit reached.');
  const review={...buildProgressReview(b,plan.baseline||{...seller.current,periodDays:30}),id:randomUUID(),createdAt:new Date().toISOString(),completedActions:completed};
  plan.actions=plan.actions.map((action,i)=>({...action,status:completed.includes(i)?'Completed':'Open'}));
  plan.reviews=[...(plan.reviews||[]),review];return plan;
 });return json(200,updated);
 }
 if(url.pathname==='/api/live-token'){
 if(!process.env.GEMINI_API_KEY)return json(503,{error:'Set GEMINI_API_KEY in .env and restart to enable Gemini Live.'});
 const model=process.env.GEMINI_LIVE_MODEL||'gemini-2.5-flash-native-audio-preview-12-2025';
 const response=await fetch('https://generativelanguage.googleapis.com/v1alpha/auth_tokens',{method:'POST',headers:{'Content-Type':'application/json','x-goog-api-key':process.env.GEMINI_API_KEY},body:JSON.stringify({uses:1,expireTime:new Date(Date.now()+30*60000).toISOString(),newSessionExpireTime:new Date(Date.now()+60000).toISOString()}) ,signal:AbortSignal.timeout(15000)});
 if(!response.ok)return json(502,{error:'Gemini could not create a live session. Check your key, billing, model access and quota.'});
 const token=await response.json();return json(200,{token:token.name,model,instruction:instruction(),tools,sellerContext:{seller,analysis:analyze()}});
 }
 return json(404,{error:'Unknown endpoint'});
 }
 if(req.method!=='GET')return json(405,{error:'Method not allowed'});
 const path=resolve(root,'.'+decodeURIComponent(url.pathname==='/'?'/index.html':url.pathname));
 if(!path.startsWith(root+'\\')&&!path.startsWith(root+'/'))return json(403,{error:'Forbidden'});
 const content=await readFile(path);res.writeHead(200,{'Cache-Control':'no-store','Content-Type':({'.html':'text/html','.css':'text/css','.js':'text/javascript'})[extname(path)]||'application/octet-stream'});res.end(content);
 }catch(e){json(e.code==='ENOENT'?404:400,{error:e.code==='ENOENT'?'Not found':e.message});}
});
server.listen(port,'127.0.0.1',()=>console.log(`Virtual KAM ready: http://localhost:${port}`));
