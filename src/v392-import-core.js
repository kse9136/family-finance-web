/* v39.2: strict 2026-11 approval parser, no mutation in this module. */
(function(root){'use strict';
const base=root.FamilyV391Review || (typeof require==='function'?require('./v391-review-core.js'):null);
const normalize=x=>String(x??'').normalize('NFKC').toLowerCase().replace(/[\s()\[\]·.,_\-]/g,'');
const int=x=>{const s=String(x??'').replace(/[,원\s]/g,'');if(!/^\d+$/.test(s))throw Error('금액 형식이 올바르지 않습니다.');const n=Number(s);if(!Number.isSafeInteger(n)||n<=0||n>999999999999)throw Error('거래금액 범위가 올바르지 않습니다.');return n;};
const validDay=s=>/^2026-11-\d\d$/.test(s)&&new Date(s+'T12:00:00').toISOString().slice(0,10)===s;
const headers=['날짜','시간','기관·카드','종류','거래처','은행 출금','은행 입금','카드 승인액','원본 상태','처리 분류','검토 의견','기존 메모 후보','연결 상태'];
const excluded=['카드 취소','카드대금/계좌거래','인증 입금'];
const manual=['이체 검토'];
// v39.5: 2026-11 source-specific exceptions. Do not broadly bypass transfer/payment blocks.
const lotteryDates=new Set(['2026-11-14','2026-11-21','2026-11-24']);
function verifiedMerchantException({date,institution,merchant,amount,direction,kind,status,bucket}){
 if(status!=='정상'||kind!=='은행')return null;
 const bank=normalize(institution),name=normalize(merchant);
 if(direction==='expense'&&lotteryDates.has(date)&&amount===5000&&bank===normalize('하나 달달하나')&&name===normalize('동행복권_김시응')&&bucket==='이체 검토')
  return {category:'variable',detail:'복권 구매',reason:'거래처·금액 기준 복권 구매 후보 — 건별 승인 필요'};
 if(direction==='income'&&date==='2026-11-16'&&amount===158&&bank===normalize('신한 일확천금')&&name===normalize('신한카드캐시백')&&bucket==='카드대금/계좌거래')
  return {category:'refund',detail:'카드 캐시백',reason:'실제 입금된 카드 캐시백 후보 — 건별 승인 필요'};
 return null;
}

function parseReview(text){
 const table=base.parseCSV(text);if(!table.length||!headers.every(h=>table[0].includes(h)))throw Error('v39.1 검토 결과 CSV가 아닙니다. 헤더를 확인하세요.');if(table.length>2001)throw Error('2,000건 이하의 거래만 처리할 수 있습니다.');
 const idx=Object.fromEntries(table[0].map((h,i)=>[h,i]));const seen=new Set();
 return table.slice(1).map((row,i)=>{
  const v=h=>String(row[idx[h]]??'').trim();const date=v('날짜'),kind=v('종류'),institution=v('기관·카드'),merchant=v('거래처'),bucket=v('처리 분류'),status=v('원본 상태');
  if(!validDay(date)||!institution||institution.length>80||!merchant||merchant.length>120||!['은행','카드'].includes(kind))throw Error(`${i+2}행 날짜·기관·거래처를 확인하세요.`);
  const debit=v('은행 출금')?int(v('은행 출금')):0,credit=v('은행 입금')?int(v('은행 입금')):0,card=v('카드 승인액')?int(v('카드 승인액')):0;
  if(kind==='카드'&&(!card||debit||credit)||kind==='은행'&&(card||Boolean(debit)===Boolean(credit)))throw Error(`${i+2}행 금액 또는 거래 유형이 잘못됐습니다.`);
  const amt=card||debit||credit, direction=credit?'income':'expense';
  if(!['카드 이용','카드 취소','은행 직접 출금','은행 입금','이체 검토','카드대금/계좌거래','인증 입금'].includes(bucket))throw Error(`${i+2}행 처리 분류를 확인하세요.`);
  if((kind==='카드'&&!['카드 이용','카드 취소'].includes(bucket))||(kind==='은행'&&['카드 이용','카드 취소'].includes(bucket)))throw Error(`${i+2}행 거래 유형과 분류가 일치하지 않습니다.`);
  const exception=verifiedMerchantException({date,institution,merchant,amount:amt,direction,kind,status,bucket});
  const blocked=(!exception&&(excluded.includes(bucket)||manual.includes(bucket)))||status==='취소'||status!=='정상'&&status!=='전표접수';
  const reason=bucket==='인증 입금'?'인증 목적 1원은 가계 수입에서 제외':excluded.includes(bucket)?'취소·카드대금은 소비로 재등록 금지':manual.includes(bucket)?'계좌이체는 임의로 소비 분류하지 않음':status!=='정상'&&status!=='전표접수'?'원본 상태 미확인':'';
  const signature=[date,v('시간'),institution,kind,merchant,debit,credit,card].map(normalize).join('|');
  const repeated=seen.has(signature);seen.add(signature);
  const userCategory=v('확정 대분류');
  const allowed=direction==='income'?['other','salary','refund']:['other','fixed','variable'];
  if(userCategory&&!allowed.includes(userCategory))throw Error(`${i+2}행 확인 분류가 지원되지 않습니다.`);
  const detail=v('확정 세부분류'),note=v('확정 메모');
  if(detail.length>80||note.length>240)throw Error(`${i+2}행 메모 길이를 확인하세요.`);
  return {i:i+1,date,time:v('시간'),institution,kind,merchant,bucket,status,amount:amt,direction,reference:v('기존 메모 후보'),match:v('연결 상태'),decision:'보류',category:exception?.category||userCategory||(direction==='income'?'other':'variable'),detail:exception?.detail||detail,note,confirmed:v('분류 확인')==='사용자 확인',blocked:blocked||repeated,blockReason:repeated?'파일 내부 동일 거래 후보':exception?.reason||reason,serverExact:false,serverSimilar:false,serverChecked:false,uploaded:false,exceptionCandidate:Boolean(exception)};
 });
}
function sourceKey(r){
 return 'nov2026|'+[r.date,r.time,r.institution,r.kind,r.merchant,r.amount,r.direction].map(normalize).join('|');
}
function lookup(r,server){let exact=false,similar=false;const key=sourceKey(r);
 for(const s of server||[]){if(s.source_key===key){exact=true;continue;}if(s.transaction_date!==r.date||s.entry_type!==r.direction||Number(s.amount)!==r.amount)continue;
  const sameName=normalize(s.description)===normalize(r.merchant);const sameMethod=normalize(s.payment_method)===normalize(r.institution);
  if(sameName&&sameMethod)exact=true;else similar=true;
 }
 return {exact,similar};
}
function audit(rows,server){return rows.map(r=>{const match=lookup(r,server);return {...r,serverExact:match.exact,serverSimilar:match.similar,serverChecked:true,decision:match.exact||match.similar?'보류':r.decision};});}
function eligible(r){return r.serverChecked&&!r.blocked&&!r.serverExact&&!r.serverSimilar&&!r.uploaded&&r.decision==='승인';}
function payload(r){
 if(!eligible(r))throw Error('검증 또는 승인이 되지 않은 거래입니다.');
 const detail=String(r.detail||'').trim(),memo=String(r.note||'').trim();
 if(detail.length>80||memo.length>240)throw Error('세부분류 또는 메모 길이를 확인해 주세요.');
 return {transaction_date:r.date,entry_type:r.direction,description:r.merchant,amount:r.amount,category:r.category,payment_method:r.institution,detail_category:detail,entry_memo:memo,source_key:sourceKey(r),source_label:'2026년11월 금융기관 신규거래'};
}
root.FamilyV392Import={parseReview,lookup,audit,eligible,payload,sourceKey};if(typeof module!=='undefined'&&module.exports)module.exports=root.FamilyV392Import;
})(typeof window!=='undefined'?window:globalThis);
