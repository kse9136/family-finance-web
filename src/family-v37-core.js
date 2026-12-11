/* v37.0 shared financial calculations. Pure, testable helpers. */
(function(root){
  'use strict';
  const month=s=>/^\d{4}-(0[1-9]|1[0-2])$/.test(String(s||''));
  const amount=n=>Number.isSafeInteger(Number(n))&&Number(n)>=0&&Number(n)<=999999999999;
  const totals=(rows,m)=>rows.filter(x=>x.transaction_date?.slice(0,7)===m).reduce((a,x)=>{if(x.entry_type==='income')a.income+=Number(x.amount)||0;else if(x.entry_type==='expense')a.expense+=Number(x.amount)||0;return a;},{income:0,expense:0});
  const planTotal=(rows,plans,kind)=>plans.filter(p=>p.kind===kind&&p.active).reduce((s,p)=>s+Number(p.balance||0),0);
  const allocation=(value,budget)=>({used:Number(value)||0,target:Number(budget)||0,difference:(Number(budget)||0)-(Number(value)||0)});
  const validPlan=x=>!!String(x.name||'').trim()&&['saving','debt'].includes(x.kind)&&amount(x.balance)&&amount(x.monthly_amount)&&String(x.name).length<=120;
  const validEvent=x=>/^\d{4}-\d{2}-\d{2}$/.test(x.event_date)&&['deposit','interest','repayment','charge','adjustment'].includes(x.event_kind)&&Number.isSafeInteger(Number(x.amount))&&Number(x.amount)>0;
  const chartRows=(rows,year)=>Array.from({length:12},(_,i)=>{const m=`${year}-${String(i+1).padStart(2,'0')}`;return {month:m,...totals(rows,m)}});
  // Baseline balance is never mutated: recalculation is idempotent across edits/deletes/reloads.
  // Only repayments of principal for matching debt plan count; interest/fees never reduce principal.
  const principalPaid=(plan,events)=>Array.isArray(events)?events.filter(e=>e.plan_id===plan?.id&&e.event_kind==='repayment').reduce((sum,e)=>sum+(Number(e.amount)||0),0):0;
  const remainingDebt=(plan,events)=>plan?.kind==='debt'?Math.max(0,(Number(plan.balance)||0)-principalPaid(plan,events)):(Number(plan?.balance)||0);
  const api={month,amount,totals,planTotal,allocation,validPlan,validEvent,chartRows,principalPaid,remainingDebt};
  root.FamilyV37Core=api;
  if(typeof module!=='undefined'&&module.exports)module.exports=api;
})(typeof window!=='undefined'?window:globalThis);
