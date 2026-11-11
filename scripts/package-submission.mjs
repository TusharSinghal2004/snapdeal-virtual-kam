import {readFile,readdir,mkdir,writeFile} from 'node:fs/promises';
import {resolve,join,relative} from 'node:path';
import {zipPackage} from '../src/plan-document.mjs';

const root=resolve('.'),files={};
const include=async path=>{
 const name=relative(root,path).replaceAll('\\','/');
 if(!/\.(mjs|js|json|html|css|md|cmd)$/.test(name)&&name!=='.env.example'&&name!=='.gitignore')return;
 const content=await readFile(path,'utf8');
 if((process.env.GEMINI_API_KEY&&content.includes(process.env.GEMINI_API_KEY))||/AIza[\w-]{30,}/.test(content))throw Error('Potential credential found in source file: '+name);
 files[name]=content;
};
for(const name of ['package.json','README.md','.env.example','.gitignore','start-demo.cmd'])await include(join(root,name));
async function collect(directory){for(const item of await readdir(directory,{withFileTypes:true})){if(item.name.startsWith('.'))continue;const path=join(directory,item.name);if(item.isDirectory())await collect(path);else if(item.isFile())await include(path);}}
for(const directory of ['src','public','tests','docs','scripts'])await collect(join(root,directory));
files['SUBMISSION_CONTENTS.md']='# Mini AI Virtual KAM submission source\n\nRun instructions are in README.md. The short model and workflow note is docs/TECHNOLOGY_NOTE.md. Final validation is documented in docs/VALIDATION.md.\n\nThis archive deliberately excludes API keys, .env, seller history, recordings, browser profiles and preview screenshots. Supply your own Gemini API key in .env to run the voice agent. Attach the separately recorded 1–2 minute human voice demonstration to your submission.\n\nIncluded source files:\n\n'+Object.keys(files).sort().map(name=>'- '+name).join('\n')+'\n';
const output=resolve('output/submission');await mkdir(output,{recursive:true});
const path=join(output,'snapdeal-virtual-kam-source.zip');await writeFile(path,zipPackage(files));
console.log('Created '+path+' with '+Object.keys(files).length+' allowlisted source files. No credentials, saved account data or browser profiles included.');
