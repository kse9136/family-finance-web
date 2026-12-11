/* v39.9: read-only interpretation of the exported November server-audit CSV. */
(function(root){'use strict';
const base=root.FamilyV391Review||(typeof require==='function'?require('./v391-review-core.js'):null);
const headers=['처리','날짜','기관·카드','거래처','거래액','입출금','분류','원본 식별값','원본 유형','서버 동일','서버 유사','차단 사유','이번 등록','검사 상태'];
function parse(text){
 const table=base.parseCSV(text);if(!table.length||!headers.every(h=>table[0].includes(h)))throw Error('v39.8 서버 대조 CSV 형식이 아닙니다.');
 if(table.length>2001)throw Error('최대 2,000건까지만 분석합니다.');
 const idx=Object.fromEntries(table[0].map((h,i)=>[h,i]));const seen=new Set();
 return table.slice(1).map((row,i)=>{
  const v=h=>String(row[idx[h]]??'').trim();const amountText=v('거래액').replace(/[,원\s]/g,'');const amount=Number(amountText);
  if(!/^2026-11-\d\d$/.test(v('날짜'))||!Number.isFinite(Date.parse(v('날짜')+'T12:00:00'))||!/^\d+$/.test(amountText)||!Number.isSafeInteger(amount)||amount<=0||!['expense','income'].includes(v('입출금'))||!v('거래처')||!v('기관·카드'))throw Error(`${i+2}행 필수 거래 자료를 확인하세요.`);
  if(!['보류','승인','제외'].includes(v('처리'))||!['예','아니오'].includes(v('서버 동일'))||!['예','아니오'].includes(v('서버 유사'))||!['예','아니오'].includes(v('이번 등록')))throw Error(`${i+2}행 처리 상태를 확인하세요.`);
  const key=v('원본 식별값');if(!/^nov2026\|/.test(key)||seen.has(key))throw Error(`${i+2}행 원본 식별값 중복 또는 오류입니다.`);seen.add(key);
  const matched=v('서버 동일')==='예'||v('서버 유사')==='예';const excluded=/카드 취소|카드대금\/계좌거래|인증 입금|이체 검토/.test(v('원본 유형'));
  const state=v('이번 등록')==='예'?'등록 표시 (서버 재확인 필요)':matched?'서버 중복·유사 검토':excluded||v('차단 사유')?'자동 차단·별도 확인':v('처리')==='승인'?'승인 표시 (서버 재검사 필요)':'미승인 검토';
  return {date:v('날짜'),institution:v('기관·카드'),merchant:v('거래처'),amount,direction:v('입출금'),category:v('분류'),detail:v('확정 세부분류'),memo:v('확정 메모'),sourceKey:key,sourceType:v('원본 유형'),decision:v('처리'),state,matched,blocked:excluded||Boolean(v('차단 사유')),registered:v('이번 등록')==='예'};
 });
}
function summarize(rows){const sum=rs=>rs.reduce((n,r)=>n+r.amount,0);const byState=Object.fromEntries([...new Set(rows.map(r=>r.state))].map(k=>[k,rows.filter(r=>r.state===k).length]));const potential=rows.filter(r=>r.state==='미승인 검토'||r.state==='승인 표시 (서버 재검사 필요)');return {count:rows.length,byState,matched:rows.filter(r=>r.matched).length,blocked:rows.filter(r=>r.blocked).length,registered:rows.filter(r=>r.registered).length,potential:potential.length,potentialExpense:sum(potential.filter(r=>r.direction==='expense')),potentialIncome:sum(potential.filter(r=>r.direction==='income')),totalExpense:sum(rows.filter(r=>r.direction==='expense')),totalIncome:sum(rows.filter(r=>r.direction==='income'))};}
root.FamilyV399Report={parse,summarize};if(typeof module!=='undefined'&&module.exports)module.exports=root.FamilyV399Report;
})(typeof window!=='undefined'?window:globalThis);
