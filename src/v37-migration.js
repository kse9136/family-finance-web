/* v37 secure v26 local JSON -> CSV comparison candidate converter. No server writes. */
(function(root){
 'use strict';
 const validDate=s=>/^\d{4}-\d{2}-\d{2}$/.test(s)&&new Date(s+'T12:00:00').toISOString().slice(0,10)===s;
 const normalize=s=>String(s||'').normalize('NFKC').trim().replace(/\s+/g,' ').toLowerCase();
 const pickDate=t=>String(t.actualDate||t.date||'').slice(0,10);
 const convert=obj=>{
  if(!obj||!Array.isArray(obj.transactions))throw Error('v26 거래배열 transactions가 없습니다.');
  if(obj.transactions.length>10000)throw Error('거래가 10,000건을 넘어 자동 변환을 중지합니다.');
  const result=[],seen=new Set();let skipped=0,dupes=0,transfers=0;
  for(const t of obj.transactions){
   const day=pickDate(t),amount=Number(t.amount),name=String(t.description||'').trim(),bank=String(t.institution||t.bank||t.payment_method||'수단 미확인').trim(),kind=String(t.type||'');
   if(!validDate(day)||!Number.isSafeInteger(amount)||amount<=0||!name||name.length>120){skipped++;continue;}
   const signed=kind==='income'?amount:-amount;
   const key=[day,signed,normalize(name),normalize(bank)].join('|');if(seen.has(key)){dupes++;continue;}seen.add(key);
   if(kind==='transfer')transfers++;
   const type=kind==='transfer'?'계좌이체/자금이동 (자동 승인 금지)':kind==='income'?'수입':kind==='fixed'?'고정비':'생활비';
   result.push({date:day,amount:signed,name,bank,type,note:String(t.memo||'').slice(0,300)});
  }
  return {rows:result,skipped,dupes,transfers,total:obj.transactions.length};
 };
 root.FamilyV37Migration={convert};
 if(typeof module!=='undefined'&&module.exports)module.exports={convert};
})(typeof window!=='undefined'?window:globalThis);
