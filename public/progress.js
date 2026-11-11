export function renderProgress(host,plan,{onSave,onDiscuss}){
 host.hidden=false;
 host.innerHTML=`<div class="panel-top"><div><p class="eyebrow">FOLLOW THROUGH, THEN ADAPT</p><h2>Recovery progress review</h2></div><span class="tag">Seller-reported metrics</span></div><p class="progress-intro">Record what happened after your plan. Compare daily performance, check completed actions, and discuss the next step with Asha.</p><div class="progress-layout"><form id="progressForm"><div class="progress-fields"><label>Complete days in this review<input name="periodDays" type="number" min="1" max="90" step="1" value="7" required></label><label>Sales in this period (₹)<input name="sales" type="number" min="0" step="0.01" required></label><label>Orders in this period<input name="orders" type="number" min="0" step="1" required></label><label>Cancellation rate (%)<input name="cancellationRate" type="number" min="0" max="100" step="0.01" required></label><label>Products out of stock now<input name="stockouts" type="number" min="0" step="1" required></label></div><fieldset><legend>Which actions have you completed?</legend><div id="completionList"></div></fieldset><label class="notes-label">What changed? <textarea name="notes" maxlength="2000" placeholder="For example: stock updated, supplier delayed, or product photos changed."></textarea></label><label class="comparison-confirm"><input name="comparable" type="checkbox" required> These periods use comparable products and the same cancellation definition.</label><button class="primary" type="submit">Save progress review</button><p class="review-message" role="status"></p></form><div><div id="progressComparison"></div><button id="discussProgress" type="button">Discuss this plan with Asha</button><p class="progress-caution">This records a review; it does not schedule a call. Traffic, seasonality and small samples can affect results. Improvement does not prove the plan caused it.</p><details><summary>Review history</summary><div id="reviewHistory"></div></details></div></div>`;
 const select=id=>host.querySelector('#'+id);
 for(const [i,action] of plan.actions.entries()){
  const label=document.createElement('label');label.className='action-check';const input=document.createElement('input');input.type='checkbox';input.name='completed';input.value=String(i);input.checked=action.status==='Completed';label.append(input,document.createTextNode(action.title));select('completionList').append(label);
 }
 const baseline=plan.baseline||{sales:135000,orders:270,cancellationRate:14,stockouts:18,periodDays:30};
 const info=document.createElement('p');info.className='baseline-note';info.textContent=`Baseline: ₹${baseline.sales.toLocaleString('en-IN')} sales / ${baseline.orders} orders across ${baseline.periodDays} days; ${baseline.cancellationRate}% cancellations; ${baseline.stockouts} stockouts. ${plan.baseline?'Snapshot at plan creation.':'Assignment mock baseline used for this older plan.'}`;select('progressComparison').append(info);
 const latest=plan.reviews?.at(-1);
 if(latest){
  const title=document.createElement('h3');title.textContent=latest.assessment;select('progressComparison').append(title);
  const table=document.createElement('table');table.className='progress-table';
  const head=document.createElement('thead');head.innerHTML='<tr><th>Metric</th><th>Baseline</th><th>Review</th><th>Change</th></tr>';table.append(head);const body=document.createElement('tbody');
  const pct=n=>n===null?'No baseline':`${n>0?'+':''}${n}%`;
  const signed=n=>`${n>0?'+':''}${n}`;
  const c=latest.comparison;
  for(const row of [['Sales / day',`₹${c.salesPerDay.before}`,`₹${c.salesPerDay.after}`,pct(c.salesPerDay.changePercent)],['Orders / day',c.ordersPerDay.before,c.ordersPerDay.after,pct(c.ordersPerDay.changePercent)],['Cancellation rate',`${baseline.cancellationRate}%`,`${latest.metrics.cancellationRate}%`,signed(c.cancellationPoints)+' pp'],['Stockouts',baseline.stockouts,latest.metrics.stockouts,signed(c.stockoutChange)]]){
   const tr=document.createElement('tr');for(const value of row){const td=document.createElement('td');td.textContent=value;tr.append(td);}body.append(tr);
  }table.append(body);select('progressComparison').append(table);
  const note=document.createElement('p');note.className='saved-note';note.textContent='Latest review saved '+new Date(latest.createdAt).toLocaleString('en-IN')+'. Metrics are normalised per day, not compared as unequal totals.';select('progressComparison').append(note);
 }else{const empty=document.createElement('p');empty.className='progress-intro';empty.textContent='No progress review yet. Enter fresh metrics to assess the plan. Completed actions alone do not establish recovery.';select('progressComparison').append(empty);}
 for(const review of [...(plan.reviews||[])].reverse()){
  const entry=document.createElement('p');entry.className='history-item';entry.textContent=`${new Date(review.createdAt).toLocaleString('en-IN')} · ${review.assessment} · ${review.metrics.periodDays} days · ${review.notes||'No notes'}`;select('reviewHistory').append(entry);
 }
 select('discussProgress').onclick=()=>onDiscuss(plan.id);
 select('progressForm').onsubmit=async e=>{
  e.preventDefault();const form=e.currentTarget,data=new FormData(form),button=form.querySelector('button[type=submit]'),message=form.querySelector('.review-message');button.disabled=true;message.textContent='Saving review…';
  const input={planId:plan.id,notes:data.get('notes'),comparable:data.get('comparable')==='on',completedActions:data.getAll('completed').map(Number)};
  for(const key of ['sales','orders','cancellationRate','stockouts','periodDays'])input[key]=Number(data.get(key));
  try{await onSave(input);}catch(err){message.textContent=err.message;button.disabled=false;}
 };
}
