/* v1.5.1 shared finance reconciliation and additive backup validation. No browser or network dependencies. */
(function(root){
'use strict';
const TABLES=[
 ['ledger_entries','수입지출_원본'],
 ['family_fixed_items','고정비_원본'],
 ['family_card_events','카드기록_원본'],
 ['family_financial_plans','자산상품_원본'],
 ['family_plan_events','자산입출금_원본'],
 ['family_monthly_budgets','월별예산_원본'],
 ['family_personal_attributions','거래소유자_원본'],
 ['family_recurring_decisions','반복지출검토_원본']
];
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const clean=v=>String(v??'').trim();
const sum=rows=>rows.reduce((s,r)=>s+(Number(r.amount)||0),0);
const byMonth=(value,month)=>clean(value).slice(0,7)===month;
const bankPayment=/(?:카드대금|카드결제|결제대금|카드출금|카드사용대금|신용카드대금|카드값|카드.*자동이체|롯데카드.*대금|현대카드.*대금|신한카드.*대금|하나카드.*대금)/i;
const cancel=/(?:가승인|승인취소|매출취소|취소|환불|반품)/i;
const credit=/(?:신용|롯데카드|현대카드|하나카드|신한카드|국민카드|KB카드|삼성카드|우리카드|농협카드|BC카드)/i;
function ledgerTotals(rows,month){
 const current=rows.filter(r=>byMonth(r.transaction_date,month));
 return {income:sum(current.filter(r=>r.entry_type==='income')),expense:sum(current.filter(r=>r.entry_type==='expense')),count:current.length};
}
function reconcileOwner(rows,owners,month,userId){
 const current=rows.filter(r=>byMonth(r.transaction_date,month));
 const mapping=new Map();const conflicted=new Set();
 for(const owner of owners){if(owner.item_kind!=='ledger')continue;const id=clean(owner.item_id);if(!id)continue;
   if(mapping.has(id)&&mapping.get(id)!==owner.owner_user_id)conflicted.add(id);
   mapping.set(id,owner.owner_user_id);
 }
 const mine=[],unknown=[],others=[],conflicts=[];
 for(const r of current){const id=clean(r.id);if(conflicted.has(id))conflicts.push(r);else if(!mapping.has(id))unknown.push(r);else if(mapping.get(id)===userId)mine.push(r);else others.push(r);}
 const family=ledgerTotals(current,month), personal=ledgerTotals(mine,month);
 return {family,personal,unknown:{...ledgerTotals(unknown,month),rows:unknown},others:{...ledgerTotals(others,month),rows:others},conflicts:conflicts.length,
   balanced:family.income===personal.income+sum(unknown.filter(r=>r.entry_type==='income'))+sum(others.filter(r=>r.entry_type==='income'))+sum(conflicts.filter(r=>r.entry_type==='income'))
       &&family.expense===personal.expense+sum(unknown.filter(r=>r.entry_type==='expense'))+sum(others.filter(r=>r.entry_type==='expense'))+sum(conflicts.filter(r=>r.entry_type==='expense'))};
}
function cardCashflow(ledger,cardEvents,month){
 const actualBank=ledger.filter(r=>byMonth(r.transaction_date,month)&&r.entry_type==='expense'&&bankPayment.test(clean(r.description))&&!cancel.test(clean(r.description)));
 const confirmed=cardEvents.filter(r=>r.event_kind==='payment'&&byMonth(r.event_date,month));
 const nextMonth=(()=>{const [y,m]=month.split('-').map(Number);if(!y||m<1||m>12)throw Error('조회 월이 유효하지 않습니다.');const d=new Date(y,m,1);return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0');})();
 const due=cardEvents.filter(r=>r.event_kind==='charge'&&byMonth(r.due_date,nextMonth));
 const used=ledger.filter(r=>byMonth(r.transaction_date,month)&&r.entry_type==='expense'&&credit.test(clean(r.payment_method))&&!bankPayment.test(clean(r.description))&&!cancel.test(clean(r.description)));
 // A bank debit cannot be claimed as verified from a free-text match alone.
 return {actualBank,confirmed,due,used,nextMonth,bankCandidateTotal:sum(actualBank),confirmedTotal:sum(confirmed),dueTotal:sum(due),referenceTotal:sum(used),
    actualState:confirmed.length?'recorded':actualBank.length?'needs-bank-confirmation':'missing',
    dueState:due.length?'recorded':'missing'};
}
function cell(v){if(v===undefined||v===null)return null;if(typeof v==='number'||typeof v==='boolean')return v;
 const s=String(v);if(!s)return null;
 if((s.startsWith('{')&&s.endsWith('}'))||(s.startsWith('[')&&s.endsWith(']'))){try{return JSON.parse(s);}catch(e){return s;}}
 return s;
}
function parseWorkbook(lib,book,household){
 if(!book.SheetNames.includes('백업 설명'))throw Error('우리집 가계부에서 만든 백업 파일이 아닙니다.');
 const meta=lib.utils.sheet_to_json(book.Sheets['백업 설명'],{header:1,defval:''});
 const m=new Map(meta.map(r=>[String(r[0]||'').trim(),String(r[1]||'').trim()]));
 const householdFromFile=m.get('가족 ID');
 if(!UUID.test(householdFromFile||''))throw Error('백업 파일에 유효한 가족 ID가 없습니다.');
 if(householdFromFile!==household)throw Error('현재 로그인한 가족과 다른 백업입니다. 복원을 중단합니다.');
 const out={};
 for(const [table,sheet] of TABLES){
   if(!book.SheetNames.includes(sheet))throw Error(sheet+' 시트가 없습니다. 일부만 복원할 수 없어 중단합니다.');
   const raw=lib.utils.sheet_to_json(book.Sheets[sheet],{header:1,raw:true,defval:''});
   if(raw.length===1&&raw[0].length===1&&raw[0][0]==='기록 없음'){out[table]=[];continue;}
   const headers=raw[0]?.map(x=>clean(x));
   const keyField=table==='family_recurring_decisions'?'candidate_key':'id';
   if(!headers?.includes(keyField)||!headers.includes('household_id')||new Set(headers).size!==headers.length)throw Error(sheet+' 시트의 제목 행을 확인해 주세요.');
   if(raw.length>10001)throw Error(sheet+'에 거래가 10,000건을 초과합니다.');
   const rows=[];const ids=new Set();
   for(const cells of raw.slice(1)){
     if(cells.every(c=>clean(c)===''))continue;
     const row={};headers.forEach((key,i)=>{if(key){const v=cell(cells[i]);if(v!==null)row[key]=v;}});
     if(table==='family_recurring_decisions'){if(!clean(row.candidate_key))throw Error(sheet+'에서 반복 지출 후보 번호가 없습니다.');}
     else if(!UUID.test(clean(row.id)))throw Error(sheet+'에서 거래 ID 형식이 잘못되었습니다.');
     if(row.household_id!==household)throw Error(sheet+'에서 다른 가족 거래를 발견했습니다.');
     const identity=clean(row[keyField]);
     if(ids.has(identity))throw Error(sheet+'에서 같은 거래가 반복됩니다.');
     ids.add(identity);rows.push(row);
   }
   out[table]=rows;
 }
 return {household,rows:out,counts:TABLES.map(([t,label])=>({table:t,label,count:out[t].length}))};
}
function planRestore(backup,existing){
 const result={missing:{},existing:{},suspectedDuplicates:{},conflicts:[],totalMissing:0,totalExisting:0,totalSuspected:0};
 const fingerprint=r=>[clean(r.transaction_date),clean(r.entry_type),Number(r.amount)||0,clean(r.description).replace(/\s+/g,' ').toLowerCase(),clean(r.payment_method).replace(/\s+/g,' ').toLowerCase()].join('|');
 for(const [table] of TABLES){
  const current=existing[table]||[];
  const keyField=table==='family_recurring_decisions'?'candidate_key':'id';
  const ids=new Set(current.map(r=>clean(r[keyField])));
  const sameIds=backup.rows[table].filter(r=>ids.has(clean(r[keyField])));
  // Never overwrite current records. Detect substantive differences to warn users.
  const currentById=new Map(current.map(r=>[clean(r[keyField]),r]));
  const compareFields=table==='ledger_entries'?['transaction_date','entry_type','amount','description','category','payment_method']:table==='family_fixed_items'?['name','expected_amount','payment_method','category','active']:table==='family_personal_attributions'?['item_kind','item_id','owner_user_id']:table==='family_card_events'?['event_kind','event_date','due_date','amount','card_name','profile_name','merchant']:[];
  for(const r of sameIds){const live=currentById.get(clean(r[keyField]));if(compareFields.some(k=>clean(live?.[k])!==clean(r[k])))result.conflicts.push({table,id:clean(r[keyField])});}
  let absent=backup.rows[table].filter(r=>!ids.has(clean(r[keyField])));
  let suspected=[];
  if(table==='ledger_entries'){
    const existingKeys=new Set(current.map(fingerprint));
    suspected=absent.filter(r=>existingKeys.has(fingerprint(r)));
    const blocked=new Set(suspected.map(r=>r.id));
    absent=absent.filter(r=>!blocked.has(r.id));
  }
  result.missing[table]=absent;result.existing[table]=sameIds.length;result.suspectedDuplicates[table]=suspected;
  result.totalMissing+=absent.length;result.totalExisting+=sameIds.length;result.totalSuspected+=suspected.length;
 }
 return result;
}

root.V151DataCore={TABLES,ledgerTotals,reconcileOwner,cardCashflow,parseWorkbook,planRestore};
if(typeof module!=='undefined'&&module.exports)module.exports=root.V151DataCore;
})(typeof window!=='undefined'?window:globalThis);
