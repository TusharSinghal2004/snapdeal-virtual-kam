import {test} from 'node:test';
import assert from 'node:assert/strict';
import {analyze,validatePlan} from '../src/business.mjs';
test('diagnosis computes percentage points separately from relative decline',()=>{const a=analyze();assert.equal(a.salesChangePercent,-32.5);assert.equal(a.orderChangePercent,-32.5);assert.equal(a.cancellationChangePoints,6);assert.equal(a.aspChange,0);assert.equal(a.salesGap,65000);});
const plan=()=>({summary:'Seller reports adequate stock but weak conversion. Test listing clarity before increasing spend.',actions:[{title:'Audit mobile product page clarity',detail:'Compare title, images and size information with common buyer questions.',owner:'Seller',due:'Within 24 hours',measure:'Record top three content gaps'},{title:'Measure conversion after changes',detail:'Change one variable and compare equivalent traffic periods.',owner:'Seller',due:'After 7 days',measure:'Compare conversion and returns together'}],followup:'2026-11-17'});
test('original conversion plans are accepted without stockout templates',()=>{const p=plan();assert.equal(validatePlan(p),p);assert.match(p.actions[0].title,/product page/);});
test('incomplete action plans cannot be persisted',()=>{assert.throws(()=>validatePlan({summary:'x',actions:[]}));const p=plan();p.actions[0].owner='';assert.throws(()=>validatePlan(p));});
