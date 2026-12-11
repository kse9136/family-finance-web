/* v33 fixed-cost candidate detection: pure functions, no side effects. */
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.FamilyFixedCore33=api;})(typeof globalThis!=='undefined'?globalThis:this,function(){
 'use strict';
 const norm=s=>String(s||'').normalize('NFKC').replace(/\s+/g,' ').trim().toLowerCase();
 function yearMonth(date){return String(date||'').slice(0,7)}
 function previousMonths(today){const d=new Date(String(today).slice(0,7)+'-01T12:00:00');if(Number.isNaN(d.getTime()))throw Error('올바른 기준 날짜가 아닙니다.');return [3,2,1].map(n=>{const x=new Date(d.getFullYear(),d.getMonth()-n,1);return x.getFullYear()+'-'+String(x.getMonth()+1).padStart(2,'0')});}
 function key(e){return [norm(e.description),norm(e.payment_method)].join('||').slice(0,300)}
 function findCandidates(entries,fixedItems,decisions,today){
  const months=previousMonths(today), allowed=new Set(months), buckets=new Map();
  const existing=new Set((fixedItems||[]).map(e=>norm(e.name)+'||'+norm(e.payment_method)));
  const dismissed=new Set((decisions||[]).filter(x=>x.decision==='dismissed').map(x=>x.candidate_key));
  for(const e of entries||[]){if(e.entry_type!=='expense'||!allowed.has(yearMonth(e.transaction_date))||!norm(e.description)||!(Number(e.amount)>0))continue;
    const k=key(e);if(existing.has(k)||dismissed.has(k))continue;
    const bucket=buckets.get(k)||{key:k,name:String(e.description).trim(),payment_method:String(e.payment_method||'').trim(),byMonth:new Map()};
    const mon=yearMonth(e.transaction_date), arr=bucket.byMonth.get(mon)||[];arr.push(e);bucket.byMonth.set(mon,arr);buckets.set(k,bucket);
  }
  const candidates=[];
  for(const b of buckets.values()){
    // 한 달에 같은 거래처가 여러 번 등장했다면 정확한 정기 청구액 추정 불가: 후보에서 제외
    if(months.some(m=>!b.byMonth.has(m)||b.byMonth.get(m).length!==1))continue;
    const examples=months.map(m=>b.byMonth.get(m)[0]);const amounts=examples.map(e=>Number(e.amount)),average=Math.round(amounts.reduce((a,b)=>a+b,0)/3);
    const range=Math.max(...amounts)-Math.min(...amounts);
    if(range>Math.max(1000,average*0.1))continue;
    candidates.push({key:b.key,name:b.name,payment_method:b.payment_method,average,months,amounts,examples});
  }
  return candidates.sort((a,b)=>b.average-a.average);
 }
 return {norm,key,previousMonths,findCandidates};
});
