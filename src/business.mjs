export const seller = {id:'SD-10482',name:'Meera',business:'Meera Home Essentials',category:'Home & Kitchen',periodNote:'Mock comparison: two complete, comparable 30-day periods.',last:{sales:200000,orders:400,cancellationRate:8,asp:500,stockouts:5},current:{sales:135000,orders:270,cancellationRate:14,asp:500,stockouts:18}};
export function analyze(data=seller){
 const {last:a,current:b}=data;
 return {salesChangePercent:Math.round((b.sales-a.sales)/a.sales*1000)/10,orderChangePercent:Math.round((b.orders-a.orders)/a.orders*1000)/10,salesGap:a.sales-b.sales,cancellationChangePoints:b.cancellationRate-a.cancellationRate,additionalStockouts:b.stockouts-a.stockouts,aspChange:b.asp-a.asp,observations:['Order volume and revenue both declined 32.5%; average selling price is unchanged.','Stockouts and cancellations increased. These are investigation priorities, not proven causes.'],unknowns:['Which stockouts affect best sellers','Cancellation reasons','Traffic and conversion','Stockout duration'],assumptions:[data.periodNote,'Sales and orders are supplied aggregates; whether orders include cancellations is unspecified. Do not double count cancellation losses.']};
}
export function validatePlan(plan){
 if(!plan || typeof plan.summary!=='string'||plan.summary.length>2000||!Array.isArray(plan.actions)||plan.actions.length<2||plan.actions.length>3) throw new Error('A summary and 2–3 actions are required.');
 for(const a of plan.actions)for(const k of ['title','detail','owner','due','measure'])if(typeof a[k]!=='string'||!a[k].trim()||a[k].length>2000)throw new Error('Each action needs a valid '+k);
 if(!/^\d{4}-\d{2}-\d{2}$/.test(plan.followup)||Number.isNaN(Date.parse(plan.followup)))throw new Error('A valid follow-up date is required.');
 return plan;
}
