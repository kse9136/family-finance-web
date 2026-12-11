/* v41.0: pure, read-only ledger reconciliation. Does not combine local and cloud. */
(function(root){'use strict';
 const validMonth=m=>/^\d{4}-(0[1-9]|1[0-2])$/.test(String(m||''));
 const validDate=d=>{if(!/^\d{4}-\d{2}-\d{2}$/.test(String(d||'')))return false;const x=new Date(d+'T12:00:00Z');return !Number.isNaN(+x)&&x.toISOString().slice(0,10)===d};
 const total=a=>a.reduce((s,x)=>s+x.amount,0);
 function normalize(rows,mode){if(!Array.isArray(rows))throw Error('거래 목록이 배열이 아닙니다.');if(rows.length>100000)throw Error('거래가 너무 많습니다.');if(!['local','cloud'].includes(mode))throw Error('데이터 원본을 선택하세요.');return rows.map((r,i)=>{
  const date=String(mode==='cloud'?r.transaction_date:(r.actualDate&&r.importBatch==='confirmed-2026-sep-nov'?r.actualDate:r.date)||'');
  const type=mode==='cloud'?(r.entry_type==='income'?'income':r.entry_type==='expense'?'expense':'transfer'):(r.type==='income'?'income':['fixed','variable'].includes(r.type)?'expense':'transfer');
  const amount=Number(r.amount);
  return {id:String(r.id||''),date,type,amount,category:String(r.category||''),source:String(r.institution||r.payment_method||''),invalid:(!validDate(date)||!Number.isSafeInteger(amount)||amount<0||!r.id),index:i};
 });}
 function inspect(rows,mode,months=['2026-09','2026-10','2026-11']){if(!months.length||!months.every(validMonth))throw Error('조회 월이 올바르지 않습니다.');const parsed=normalize(rows,mode);const invalid=parsed.filter(x=>x.invalid);const valid=parsed.filter(x=>!x.invalid);const duplicateIds=[];const ids=new Set();for(const t of valid){if(ids.has(t.id))duplicateIds.push(t.id);ids.add(t.id)}
 const details=months.map(m=>{const a=valid.filter(x=>x.date.startsWith(m));const days={};for(const t of a){const d=days[t.date]||(days[t.date]={income:0,expense:0,transfer:0});d[t.type]+=t.amount;}
 const monthIncome=total(a.filter(x=>x.type==='income')),monthExpense=total(a.filter(x=>x.type==='expense')),monthTransfer=total(a.filter(x=>x.type==='transfer'));
 const dayIncome=Object.values(days).reduce((s,d)=>s+d.income,0),dayExpense=Object.values(days).reduce((s,d)=>s+d.expense,0);
 return {month:m,count:a.length,income:monthIncome,expense:monthExpense,transfer:monthTransfer,days:Object.keys(days).length,dayIncome,dayExpense,consistent:dayIncome===monthIncome&&dayExpense===monthExpense};});
 return {mode,details,invalidCount:invalid.length,invalidIndices:invalid.map(x=>x.index+1).slice(0,25),duplicateIds:duplicateIds.slice(0,25),truncated:false,allConsistent:!invalid.length&&!duplicateIds.length&&details.every(x=>x.consistent)};
 }
 root.FamilyV41Audit={inspect,normalize,validDate,validMonth};if(typeof module!=='undefined'&&module.exports)module.exports=root.FamilyV41Audit;
})(typeof window!=='undefined'?window:globalThis);
