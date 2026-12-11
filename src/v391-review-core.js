/* v39.1: client-only November bank/card transaction review, no network or DB writes. */
(function(root){
'use strict';
const parseCSV=(str)=>{
 const txt=String(str||'').replace(/^\uFEFF/,'');let quoted=false,field='',record=[],all=[];
 for(let i=0;i<txt.length;i++){
  const c=txt[i];if(quoted){if(c==='"'&&txt[i+1]==='"'){field+='"';i++;}else if(c==='"')quoted=false;else field+=c;}
  else if(c==='"'){if(field)throw Error('CSV 따옴표 형식이 잘못됐습니다.');quoted=true;}
  else if(c===','){record.push(field);field='';}
  else if(c==='\n'||c==='\r'){if(c==='\r'&&txt[i+1]==='\n')i++;record.push(field);if(record.some(x=>x.trim()))all.push(record);record=[];field='';}
  else field+=c;
 }
 if(quoted)throw Error('닫히지 않은 CSV 따옴표가 있습니다.');record.push(field);if(record.some(x=>x.trim()))all.push(record);return all;
};
const number=v=>{const s=String(v??'').replace(/[,원\s]/g,'');if(s==='')return 0;const n=Number(s);if(!Number.isSafeInteger(n)||n<0||n>1e12)throw Error('금액 형식 오류: '+v);return n;};
const norm=v=>String(v||'').normalize('NFKC').toLowerCase().replace(/[\s()\[\]·.,_\-]/g,'');
const day=v=>/^2026-11-\d\d$/.test(v)&&!Number.isNaN(Date.parse(v+'T12:00:00'))&&new Date(v+'T12:00:00').toISOString().slice(0,10)===v;
function recordsFrom(csv){
 const table=parseCSV(csv),required=['일자','기관·카드','종류','거래처·가맹점','은행 출금','은행 입금','카드 승인액','상태','분류·주의사항'];
 if(!table.length||!required.every(h=>table[0].includes(h)))throw Error('v39.1 신규 금융거래 CSV 형식이 아닙니다. 헤더를 확인하세요.');
 if(table.length>3000)throw Error('한 번에 2,999건 이하만 읽습니다.');
 const columns=Object.fromEntries(table[0].map((name,i)=>[name,i]));const rows=[],seen=new Set();
 for(let i=1;i<table.length;i++){
  const cell=key=>String(table[i][columns[key]]||'').trim();const date=cell('일자'),institution=cell('기관·카드'),kind=cell('종류'),merchant=cell('거래처·가맹점'),status=cell('상태'),category=cell('분류·주의사항'),memo=cell('참고 메모(매입·v26)'),approval=cell('승인번호');
  if(!day(date)||!['카드','은행'].includes(kind)||!institution||!merchant)throw Error(`${i+1}행: 2026년 11월 날짜·거래종류·기관·거래처를 확인하세요.`);
  const out=number(cell('은행 출금')),income=number(cell('은행 입금')),card=number(cell('카드 승인액'));
  if((kind==='카드'&&(!card||out||income))||(kind==='은행'&&(card||(!!out===!!income))))throw Error(`${i+1}행: 사용 금액 형식이 잘못됐습니다.`);
  let review='보류',reason='',bucket='';
  if(kind==='카드'){
   bucket='카드 이용';if(/취소/.test(status)||/취소·중복 반영 제외/.test(category)){bucket='카드 취소';review='제외';reason='카드 취소 — 지출로 합산하지 않음';}
   else if(!['정상','전표접수'].includes(status)){reason='상태 미확인 — 원본 확인 필요';}
   else{reason='이용액만 확인됨 — 실제 청구월·할인·매입은 별도 확인';}
  }else if(/카드대금 출금/.test(category)||/카드결제|타사카드/.test(cell('원본 적요·이용구분'))){bucket='카드대금/계좌거래';review='제외';reason='카드 이용액과 중복 집계 방지. 현금흐름 조회에는 유지';}
  else if(/이체 후보|자금이동/.test(category)){bucket='이체 검토';reason='가족·본인 계좌 이동 또는 소비 여부 별도 확인';}
  else if(income){bucket='은행 입금';reason='급여·환급·이자·계좌이체 여부 분류 확인';}
  else{bucket='은행 직접 출금';reason='카드 사용액과 중복 여부 및 고정비 분류 확인';}
  const key=[date,institution,kind,merchant,out,income,card,approval].map(norm).join('|');
  if(seen.has(key)){review='보류';reason+=' / 파일 내부 중복 후보';}else seen.add(key);
  rows.push({date,time:cell('시간'),institution,kind,merchant,out,income,card,status,category,memo,approval,bucket,review,reason,reference:[],match:'미대조'});
 }
 return rows;
}
function refsFrom(csv){
 const table=parseCSV(csv),required=['날짜','기존 금액','거래처','기존 금융기관','거래 유형','기존 비고'];
 if(!table.length||!required.every(k=>table[0].includes(k)))throw Error('v26 11월 참고 CSV 형식이 아닙니다.');
 if(table.length>3000)throw Error('참고자료는 2,999건 이하만 읽습니다.');
 const cols=Object.fromEntries(table[0].map((k,i)=>[k,i]));
 return table.slice(1).map((r,i)=>{const get=k=>String(r[cols[k]]??'').trim(),date=get('날짜'),n=Number(get('기존 금액').replace(/,/g,''));if(!day(date)||!Number.isSafeInteger(n))throw Error('참고파일 '+(i+2)+'행 날짜/금액 오류');return {date,amount:n,name:get('거래처'),institution:get('기존 금융기관'),kind:get('거래 유형'),note:get('기존 비고')};});
}
function attachReferences(rows,refs){return rows.map(row=>{
 const amount=row.kind==='카드'?-row.card:row.income?row.income:-row.out;
 const candidates=refs.filter(r=>r.date===row.date&&r.amount===amount);
 const strong=candidates.filter(r=>norm(r.name)===norm(row.merchant));
 const matches=strong.length?strong:candidates;
 return {...row,reference:matches.slice(0,6),match:strong.length===1?'거래처·날짜·금액 일치 (메모 자동 병합 금지)':matches.length?'날짜·금액 후보 (확인 필요)':'연결 후보 없음'};
});}
function summary(rows){const sums={total:rows.length,cardCount:0,cardAmount:0,cardCancel:0,bankCount:0,bankDebit:0,bankCredit:0,bankCardDebits:0,hold:0,excluded:0,noteCandidates:0};for(const r of rows){if(r.kind==='카드'){sums.cardCount++;if(r.bucket==='카드 취소')sums.cardCancel+=r.card;else sums.cardAmount+=r.card;}else{sums.bankCount++;sums.bankDebit+=r.out;sums.bankCredit+=r.income;if(r.bucket==='카드대금/계좌거래')sums.bankCardDebits+=r.out;}if(r.review==='보류')sums.hold++;if(r.review==='제외')sums.excluded++;if(r.reference.length)sums.noteCandidates++;}return sums;}
root.FamilyV391Review={parseCSV,recordsFrom,refsFrom,attachReferences,summary};
if(typeof module!=='undefined'&&module.exports)module.exports=root.FamilyV391Review;
})(typeof window!=='undefined'?window:globalThis);
