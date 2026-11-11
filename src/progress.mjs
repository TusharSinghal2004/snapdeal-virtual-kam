export function buildProgressReview(input,baseline){
 if(input.comparable!==true)throw Error('Confirm that the periods cover a comparable product mix before reviewing.');
 const metrics={};
 for(const key of ['sales','orders','cancellationRate','stockouts','periodDays']){
  const value=input[key];
  if(typeof value!=='number'||!Number.isFinite(value)||value<0)throw Error('Enter a valid non-negative '+key+'.');
  metrics[key]=value;
 }
 if(!Number.isInteger(metrics.orders)||!Number.isInteger(metrics.stockouts))throw Error('Orders and stockouts must be whole numbers.');
 if(!Number.isInteger(metrics.periodDays)||metrics.periodDays<1||metrics.periodDays>90)throw Error('The review period must be 1–90 complete days.');
 if(metrics.cancellationRate>100)throw Error('Cancellation rate must be between 0 and 100.');
 if(typeof input.notes!=='undefined'&&(typeof input.notes!=='string'||input.notes.length>2000))throw Error('Notes must be under 2,000 characters.');
 const round=n=>Math.round(n*100)/100;
 const change=(now,before)=>before===0?null:round((now-before)/before*100);
 const beforeSales=baseline.sales/baseline.periodDays,nowSales=metrics.sales/metrics.periodDays;
 const beforeOrders=baseline.orders/baseline.periodDays,nowOrders=metrics.orders/metrics.periodDays;
 const comparison={salesPerDay:{before:round(beforeSales),after:round(nowSales),changePercent:change(nowSales,beforeSales)},ordersPerDay:{before:round(beforeOrders),after:round(nowOrders),changePercent:change(nowOrders,beforeOrders)},cancellationPoints:round(metrics.cancellationRate-baseline.cancellationRate),stockoutChange:metrics.stockouts-baseline.stockouts};
 const deltas=[nowSales-beforeSales,nowOrders-beforeOrders,-comparison.cancellationPoints,-comparison.stockoutChange];
 const improvements=deltas.filter(d=>d>0).length,declines=deltas.filter(d=>d<0).length;
 const assessment=improvements&&declines?'Mixed signals':declines?'Needs attention':improvements?'Improving indicators':'No measured change';
 return {metrics,comparison,assessment,notes:input.notes||'',limitations:['Seller-entered mock metrics; not connected to Snapdeal.','Revenue and orders are compared per day. Stockouts are point-in-time counts. Cancellation denominators must be consistent.','Different traffic, seasonality, product mix and small samples can affect the comparison. Changes do not prove that the plan caused the result.']};
}
