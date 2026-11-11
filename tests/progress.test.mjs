import {test} from 'node:test';
import assert from 'node:assert/strict';
import {buildProgressReview} from '../src/progress.mjs';
const baseline={sales:135000,orders:270,cancellationRate:14,stockouts:18,periodDays:30};
const input={sales:42000,orders:84,cancellationRate:10,stockouts:8,periodDays:7,comparable:true};
test('progress normalises unequal periods instead of comparing raw totals',()=>{const r=buildProgressReview(input,baseline);assert.equal(r.comparison.salesPerDay.changePercent,33.33);assert.equal(r.comparison.ordersPerDay.after,12);assert.equal(r.comparison.cancellationPoints,-4);assert.equal(r.assessment,'Improving indicators');});
test('progress distinguishes mixed outcomes from recovery',()=>{const r=buildProgressReview({...input,cancellationRate:20},baseline);assert.equal(r.assessment,'Mixed signals');});
test('invalid periods, rates and unconfirmed comparisons are rejected',()=>{for(const patch of [{periodDays:0},{cancellationRate:101},{orders:2.5},{comparable:false},{sales:Infinity}])assert.throws(()=>buildProgressReview({...input,...patch},baseline));});
test('zero baselines do not produce infinite growth claims',()=>{const r=buildProgressReview(input,{...baseline,sales:0,orders:0});assert.equal(r.comparison.salesPerDay.changePercent,null);assert.equal(r.comparison.ordersPerDay.changePercent,null);});
