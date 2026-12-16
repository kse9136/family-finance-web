/* Family finance v1.2: client-side file intake, conservative multi-row OCR, XLSX export.
 * Never uploads source files; user must approve each row. No writes to savings/debts.
 */
(function(){
'use strict';
const html=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const money=n=>Math.round(Number(n)||0).toLocaleString('ko-KR')+'원';
const state={rows:[],filename:'',info:'',busy:false,source:'',start:'',end:''};
const ss=()=>window.cloudV30Snapshot?.()||{authenticated:false,entries:[],truncated:true};
const transport=()=>window.cloudV313ImportTransport;
const options=(sel,vals)=>vals.map(([v,l])=>`<option value="${html(v)}" ${sel===v?'selected':''}>${html(l)}</option>`).join('');
function live(){const s=ss();if(!s.authenticated||s.truncated||!transport()?.ready())throw Error('가족 서버에 로그인하고 전체 거래를 불러온 후 사용해 주세요.');return s;}
function normalize(s){return String(s??'').replace(/\s+/g,' ').trim();}
function onlyNumber(x){if(typeof x==='number')return x;const s=String(x??'').replace(/[₩원\s,]/g,'').replace(/[−–]/g,'-').replace(/^\((.*)\)$/,'-$1');return /^[-+]?\d+(?:\.\d+)?$/.test(s)?Number(s):NaN;}
function parseDate(x){if(x instanceof Date && !isNaN(x))return [x.getFullYear(),String(x.getMonth()+1).padStart(2,'0'),String(x.getDate()).padStart(2,'0')].join('-');if(typeof x==='number'&&x>30000&&x<80000){const d=new Date(Math.round((x-25569)*86400000));return d.toISOString().slice(0,10);}let s=String(x??'').trim();let m=s.match(/(20\d{2})[.\/\-년\s]+(\d{1,2})[.\/\-월\s]+(\d{1,2})/);if(!m)return '';const y=+m[1],mm=+m[2],d=+m[3],check=new Date(y,mm-1,d);return check.getFullYear()===y&&check.getMonth()===mm-1&&check.getDate()===d?`${y}-${String(mm).padStart(2,'0')}-${String(d).padStart(2,'0')}`:'';}
const dateTime=x=>{const m=String(x??'').match(/(?:^|\s)([01]?\d|2[0-3]):([0-5]\d)(?::([0-5]\d))?/);return m?`${m[1].padStart(2,'0')}:${m[2]}`:''};
function identify(name){const s=normalize(name).toLowerCase();return /하나은행/.test(s)?'하나은행':/신한은행/.test(s)?'신한은행':/국민은행|kb국민/.test(s)?'국민은행':/우리은행/.test(s)?'우리은행':/현대카드/.test(s)?'현대카드 · 신용':/하나카드/.test(s)?'하나카드 · 신용':/신한카드/.test(s)?'신한카드 · 신용':/롯데카드/.test(s)?'롯데카드 · 신용':'';}
function makeRow(v){return {date:parseDate(v.date),time:dateTime(v.time||v.date),type:v.type==='income'?'income':'expense',description:normalize(v.description).slice(0,120),amount:Math.abs(onlyNumber(v.amount)),payment:normalize(v.payment).slice(0,80),category:v.category||'variable',memo:normalize(v.memo),checked:false,status:'',reason:''};}
function validate(r){if(!r.date||!Number.isSafeInteger(r.amount)||r.amount<=0||r.amount>999999999999||!r.description)return '날짜·거래처·금액 확인';return '';}
const strictKey=r=>[r.date,r.type,normalize(r.description).toLowerCase().replace(/\s/g,''),r.amount,normalize(r.payment).toLowerCase().replace(/\s/g,'')].join('|');
function categorize(rows){
 const snap=ss(),server=new Set(snap.entries.map(x=>strictKey({date:x.transaction_date,type:x.entry_type,description:x.description,amount:Number(x.amount),payment:x.payment_method})));
 const batch=new Set();
 for(const r of rows){
  const previous=!!r.checked, hadStatus=!!r.status, key=strictKey(r), valid=validate(r);
  if(valid){r.status='invalid';r.reason=valid;r.checked=false;continue;}
  // An explicit exception remains valid only while the reviewed transaction fields stay unchanged.
  if(r._overrideKey&&r._overrideKey!==key){r._overrideKey='';r._overrideReason='';r._reviewConfirmed=false;r.checked=false;}
  if(r._blockedImport){r.status='review';r.reason=r._blockReason||'별도 처리 대상';r.checked=false;batch.add(key);continue;}
  if(r._forceReview&&!r._reviewConfirmed){r.status='review';r.reason=r._forceReview;r.checked=false;batch.add(key);continue;}
  const lower=(r.description+' '+r.memo).toLowerCase();
  let code='',reason='';
  if(/취소|승인취소|가승인|환불취소/.test(lower)){code='review';reason='취소·가승인 여부 검토';}
  else if(/이체|송금|대체|카드대금|카드결제|카드출금|결제대금|원금상환/.test(lower)){code='review';reason='내부 이체·카드대금·원금상환 가능성';}
  else if(server.has(key)||batch.has(key)){code='duplicate';reason='동일 날짜·거래처·금액·수단';}
  else if(snap.entries.some(x=>x.transaction_date===r.date&&x.entry_type===r.type&&Number(x.amount)===r.amount)){code='review';reason='서버에 같은 날짜·금액의 거래 존재';}
  else if(r._uncertain&&!r._reviewConfirmed){code='review';reason=r.memo||'거래 유형·청구 원액 직접 확인';}
  batch.add(key);
  if(!code||r._overrideKey===key){
   r.status='new';r.reason=r._overrideKey===key?'사용자 별도 거래 확인 · '+(r._overrideReason||'사유 확인'): '등록 후보';
   r.checked=r._selectedTouched?previous:false;
  }else{r.status=code;r.reason=reason;r.checked=false;}
 }
}
function setRows(rows,filename,source){live();state.rows=rows.slice(0,2000);state.filename=filename;state.source=source;categorize(state.rows);const hold=state.rows.filter(r=>r.status==='review'||r.status==='invalid').length;const duplicates=state.rows.filter(r=>r.status==='duplicate').length;state.info=`${rows.length}건 읽음 · 확인 필요 ${hold}건 · 중복 의심 ${duplicates}건. 카드 취소·카드대금 출금은 일반 소비로 저장하지 않습니다.`;draw();}
function csvParse(text){const separator=(text.split(/\r?\n/)[0].match(/\t/g)||[]).length>(text.split(/\r?\n/)[0].match(/,/g)||[]).length?'\t':',';const lines=[];let row=[],field='',quote=false;for(let i=0;i<text.length;i++){let c=text[i];if(c==='"'){if(quote&&text[i+1]==='"'){field+='"';i++;}else quote=!quote;}else if(!quote&&c===separator){row.push(field);field='';}else if(!quote&&(c==='\n'||c==='\r')){if(c==='\r'&&text[i+1]==='\n')i++;row.push(field);if(row.some(x=>x.trim()))lines.push(row);row=[];field='';}else field+=c;}row.push(field);if(row.some(x=>x.trim()))lines.push(row);return lines;}
let xlsxLoading=null;
async function ensureXLSX(){if(window.XLSX)return window.XLSX;if(xlsxLoading)return xlsxLoading;xlsxLoading=new Promise((resolve,reject)=>{const s=document.createElement('script');s.src='https://cdn.sheetjs.com/xlsx-0.20.3/package/dist/xlsx.full.min.js';s.onload=()=>window.XLSX?resolve(window.XLSX):reject(Error('엑셀 처리 모듈 초기화 실패'));s.onerror=()=>reject(Error('엑셀 처리 모듈을 내려받을 수 없습니다. 인터넷 연결을 확인해 주세요.'));document.head.append(s);}).catch(e=>{xlsxLoading=null;throw e});return xlsxLoading;}
const headPattern=/거래일|거래일시|거래일자|이용일|이용일자|승인일|사용일|거래시간|거래처|적요|거래내용|내역|입금액|출금액|찾으신금액|맡기신금액|금액|수입|지출|구분|사용처|가맹점|상호|은행명|결제수단/i;
function unifiedLedgerRows(grid){
  const h=(grid[0]||[]).map(x=>normalize(x).replace(/\s/g,''));
  const find=x=>h.indexOf(x);
  const date=find('거래일'), signed=find('금액(+수입/-지출)'), kind=find('구분'), desc=find('거래처·내용'), pay=find('금융기관·결제매체'), status=find('거래상태'), fixed=find('고정비구분'), memo=find('판정·비고'), time=find('시간');
  if(date<0||signed<0||kind<0||desc<0||pay<0||status<0)return null;
  const list=[];
  for(const line of grid.slice(1)){
    if(normalize(line[status])!=='집계')continue; // 정산·중복·보류 원본은 등록 대상이 아닙니다.
    const amount=onlyNumber(line[signed]);
    if(!Number.isSafeInteger(amount)||amount===0)continue;
    const classification=normalize(line[kind]);
    const type=classification==='수입'?'income':classification==='지출'?'expense':'';
    if(!type||(type==='income'&&amount<0)||(type==='expense'&&amount>0))continue;
    const flag=normalize(line[fixed]);
    const cat=type==='income'?'other':flag==='고정비'?'fixed':'variable';
    const r=makeRow({date:line[date],time:line[time],type,description:line[desc],amount:Math.abs(amount),payment:line[pay],category:cat,memo:line[memo]});
    // 통합 엑셀은 분석 파일이지 서버 중복 검증이 아닙니다. 모든 행을 먼저 수동확인하도록 둡니다.
    r._uncertain=true;
    r._integrated=true;
    r._analysisMemo=r.memo;
    r.memo=[r.memo,'2026 통합 분석본: 중복·청구월·고정비 분류 최종 확인 필요'].filter(Boolean).join(' / ');
    list.push(r);
  }
  return list;
}
function gridRows(grid,defaultPay){
 const unified=unifiedLedgerRows(grid);if(unified!==null)return unified;
 let best=-1,score=0;
 for(let i=0;i<Math.min(40,grid.length);i++){
  const h=(grid[i]||[]).map(normalize);const sc=h.filter(x=>headPattern.test(x)).length;
  if(sc>score&&h.some(x=>/거래일|거래일자|거래일시|이용일|승인일|사용일|날짜/.test(x))){score=sc;best=i;}
 }
 if(best<0||score<2)throw Error('날짜와 금액 헤더를 찾지 못했습니다. 원본의 열 제목이 포함된 파일을 선택해 주세요.');
 const keys=grid[best].map(x=>normalize(x).toLowerCase().replace(/\s/g,''));
 const col=patterns=>keys.findIndex(x=>patterns.some(p=>p.test(x)));
 const dateIdx=col([/거래일/,/이용일/,/승인일/,/사용일/,/^날짜$/]);
 const timeIdx=col([/거래시간/,/이용시간/,/거래시각/]);
 const descIdx=col([/가맹점명/,/거래내용/,/거래처/,/적요/,/^내용$/, /가맹점/,/사용처/,/받는분/,/상호/,/기재내용/]);
 const outIdx=col([/출금액/,/출금금액/,/찾으신금액/,/지급금액/,/지출금액/,/^지출$/]);
 const inIdx=col([/입금액/,/입금금액/,/맡기신금액/,/수입금액/,/^수입$/]);
 const amtIdx=col([/^승인금액$/, /^이용금액$/, /^거래금액$/, /^금액$/, /^결제금액$/, /이용총액/,/이번달입금하실금액/,/이번달납부금액/]);
 const installmentsIdx=col([/할부기간/,/할부개월/,/회차/]);
 const kindIdx=col([/^구분$/, /입출금/,/거래구분/,/이용구분/]);
 const payIdx=col([/결제수단/,/은행명/,/카드명/,/지출매체/]);
 const memoIdx=col([/비고/,/메모/]);
 const statusIdx=col([/^상태$/, /승인상태/,/거래상태/,/매입상태/]);
 const approvalIdx=col([/승인번호/,/거래번호/]);
 const reversalIdx=col([/매입취소금액/,/취소금액/]);
 const isCard=/카드/.test(defaultPay)||keys.some(x=>/승인번호|이용카드|매입취소금액/.test(x));
 if(dateIdx<0||(outIdx<0&&inIdx<0&&amtIdx<0))throw Error('거래일과 거래 금액 열을 인식하지 못했습니다.');
 const rows=[];
 for(const line of grid.slice(best+1)){
  if(rows.length>=2000)break;
  const val=i=>i<0?'':line[i]??'';
  const date=parseDate(val(dateIdx));if(!date)continue;
  const out=onlyNumber(val(outIdx)),inc=onlyNumber(val(inIdx)),generic=onlyNumber(val(amtIdx));
  let type='',amount=NaN;
  if(isCard){
   if(Number.isFinite(generic)&&generic!==0){type=generic<0?'income':'expense';amount=Math.abs(generic);}
   else if(Number.isFinite(out)&&out>0){type='expense';amount=out;}
  }else if(Number.isFinite(inc)&&inc>0){type='income';amount=inc;}
  else if(Number.isFinite(out)&&out>0){type='expense';amount=out;}
  else if(Number.isFinite(generic)&&generic!==0){const k=normalize(val(kindIdx));type=/입금|수입|환급/.test(k)?'income':'expense';amount=Math.abs(generic);}
  if(!type||!Number.isSafeInteger(amount)||amount<=0)continue;
  const description=normalize(val(descIdx))||normalize(val(kindIdx));if(!description)continue;
  const status=normalize(val(statusIdx)),kind=normalize(val(kindIdx));
  const pay=normalize(val(payIdx))||defaultPay||'확인 필요';
  const approval=normalize(val(approvalIdx));
  const r=makeRow({date,time:val(timeIdx),type,description,amount,payment:pay,memo:val(memoIdx)});
  r._sourceKind=isCard?'card':'bank';r._approvalNumber=approval;
  r._sourceStatus=status;
  if(isCard){
   if(/취소|거절|무효/.test(status+' '+kind)||/승인취소|매입취소/.test(description)||Number(val(reversalIdx))>0){
    r._blockedImport=true;r._blockReason='카드 승인 취소·거절 거래는 소비로 저장하지 않습니다.';
   }else if((statusIdx>=0&&!/정상|승인|매입/.test(status))||/미매입/.test(kind)){
    r._uncertain=true;r._forceReview='카드 승인·매입 상태 확인 필요';
   }
   if(installmentsIdx>=0&&Number(val(installmentsIdx))>1){r._uncertain=true;r._forceReview='할부 원거래·청구 중복 확인 필요';}
  }else{
   if(/(?:^|\s)(?:타행이체|계좌이체|대체|송금)(?:$|\s)/.test(kind)&&!/카드/.test(description)){
    r._uncertain=true;r._forceReview='계좌 간 이체인지 확인 필요';
   }
   if(/(?:카드대금|카드결제|카드출금|카드납부|결제대금|^하나카드$|^롯데카드$|^현대카드$|^신한카드$|^KB국민카드$)/i.test(description)&&type==='expense'){
    r._blockedImport=true;r._blockReason='은행 카드대금 출금은 고정비 관리의 카드·결제에서 별도로 관리해 주세요.';
   }
  }
  if(amtIdx>=0&&outIdx<0&&inIdx<0&&!isCard&&kindIdx<0){r._uncertain=true;r._forceReview='입금·출금 구분 확인 필요';}
  rows.push(r);
 }
 return rows;
}
function finalizeRows(rows){categorize(rows);}
window.financeV12File=async function(input){const files=Array.from(input.files||[]);if(!files.length)return;try{live();state.busy=true;state.info='파일을 분석하고 있습니다.';draw();const collected=[];for(const f of files){if(f.size>15*1024*1024)throw Error('파일당 15MB 이하만 지원합니다.');const name=f.name.toLowerCase(),pay=identify(f.name);let sheets=[];if(/\.csv$|\.tsv$/.test(name)){const bytes=new Uint8Array(await f.arrayBuffer());let raw=new TextDecoder('utf-8').decode(bytes);if((raw.match(/\uFFFD/g)||[]).length>3){try{raw=new TextDecoder('euc-kr').decode(bytes);}catch(_){}}sheets=[csvParse(raw.replace(/^\uFEFF/,''))];}else if(/\.xlsx?$/.test(name)){const XLSX=await ensureXLSX();const wb=XLSX.read(await f.arrayBuffer(),{type:'array',cellDates:true});sheets=wb.SheetNames.map(n=>XLSX.utils.sheet_to_json(wb.Sheets[n],{header:1,defval:'',raw:false}));}else throw Error('지원 파일은 .xls, .xlsx, .csv, .tsv입니다.');for(const g of sheets){try{collected.push(...gridRows(g,pay));}catch(err){if(sheets.length===1)throw err;}}}if(!collected.length)throw Error('변환할 거래가 없습니다. 은행 원본 형식을 확인해 주세요.');setRows(collected,files.map(f=>f.name).join(', '),'excel');finalizeRows(state.rows);draw();}catch(e){state.info='오류: '+e.message;draw();}finally{state.busy=false;input.value='';draw();}};
const OCR_CDN='https://cdn.jsdelivr.net/npm/tesseract.js@5/dist/tesseract.min.js';let ocrLoading=null;
async function ocrModule(){if(window.Tesseract)return window.Tesseract;if(ocrLoading)return ocrLoading;ocrLoading=new Promise((resolve,reject)=>{const s=document.createElement('script');s.src=OCR_CDN;s.onload=()=>window.Tesseract?resolve(window.Tesseract):reject(Error('OCR 초기화 실패'));s.onerror=()=>reject(Error('OCR 모듈 다운로드 실패'));document.head.append(s);}).catch(e=>{ocrLoading=null;throw e});return ocrLoading;}
function parseOcr(text,year){
 // Strict-by-default OCR: never invent amounts from years, times, balances, account numbers,
 // headings or card performance summary values. Ambiguous candidates are not returned as transactions.
 const lines=String(text||'').split(/\r?\n/).map(normalize).filter(Boolean),rows=[];
 const explicitDate=/20\d{2}[.\/-]\s*\d{1,2}[.\/-]\s*\d{1,2}/;
 const shortDate=/(?:^|\s)(\d{1,2})[.\/-](\d{1,2})(?=\s|$)/;
 const skip=/계좌번호|카드번호|출금가능|인출가능|잔액|포인트|이용금액\s*\(|실적산정|실적포함|실적미포함|총합|합계|조회기간|조회일|기준일|서비스 제공|이용실적|거래내역조회/;
 const amountPattern=/([+\-−]?\s*(?:₩\s*)?\d{1,3}(?:,\d{3})+\s*원?|[+\-−]?\s*\d{1,12}\s*원)/g;
 function dateOf(line){const full=line.match(explicitDate);if(full)return parseDate(full[0]);const small=line.match(shortDate);if(small&&year)return parseDate(`${year}-${small[1]}-${small[2]}`);return '';}
 function readAmounts(line){
  if(skip.test(line))return [];
  const withoutDate=line.replace(/20\d{2}[.\/-]\s*\d{1,2}[.\/-]\s*\d{1,2}/g,' ').replace(/\b\d{1,2}:\d{2}(?::\d{2})?\b/g,' ');
  return [...withoutDate.matchAll(amountPattern)].map(m=>({raw:m[0],value:onlyNumber(m[0])})).filter(a=>Number.isSafeInteger(a.value)&&Math.abs(a.value)>0);
 }
 let activeDate='';
 const bankScreen=/거래내역조회|출금가능금액|달달하나통장|CMS|하나머니환급/.test(text);
 for(let i=0;i<lines.length;i++){
  const line=lines[i];const date=dateOf(line);if(date)activeDate=date;
  if(skip.test(line))continue;
  const amounts=readAmounts(line);
  if(amounts.length!==1)continue; // Many prices on one line: do not guess.
  // In bank screenshots the merchant and signed amount often occupy separate lines.
  // A bare unsigned balance on its own line is not a transaction.
  const bareAmount=/^[+\-−]?\s*(?:₩\s*)?\d{1,3}(?:,\d{3})+\s*원?$/.test(line);
  if(bankScreen&&bareAmount&&!/^[+\-−]/.test(line))continue;
  // Card list: amount appears next to merchant; date is directly below it.
  const nearby=[dateOf(lines[i+1]||''),dateOf(lines[i+2]||''),date,activeDate].filter(Boolean);
  const foundDate=bankScreen?(date||activeDate||nearby[0]):nearby[0];if(!foundDate)continue;
  const amount=amounts[0];
  let description=normalize(line.replace(amount.raw,'').replace(explicitDate,'').replace(/\b\d{1,2}:\d{2}(?::\d{2})?\b/g,'').replace(/^[+\-\s:·|]+|[+\-\s:·|]+$/g,''));
  if(bankScreen&&bareAmount){
   const previous=lines.slice(Math.max(0,i-3),i).reverse().find(x=>!dateOf(x)&&!skip.test(x)&&!readAmounts(x).length&&/[가-힣A-Za-z]/.test(x));
   description=normalize(previous||'');
  }
  if(!description||description.length<2||/^(?:CMS|입금|출금|원|실적|매입|일시불|전체)$/.test(description))continue;
  const type=/^\s*\+/.test(amount.raw)||/환급|입금|캐시백|취소입금/.test(description)?'income':'expense';
  const r=makeRow({date:foundDate,type,description,amount:Math.abs(amount.value),payment:'확인 필요',memo:'이미지에서 읽은 거래 · 원본 날짜/금액/거래처 확인 필요'});
  r._uncertain=true;r._forceReview='사진 원본과 대조 후 편집해 주세요.';
  // Preserve distinct same-day equal-price transactions; categorize() holds duplicates for confirmation.
  rows.push(r);if(rows.length>=200)break;
 }
 return rows;
}
window.financeV12Image=async function(input){const files=Array.from(input.files||[]);if(!files.length)return;let worker;try{live();if(files.some(f=>!f.type.startsWith('image/')||f.size>10*1024*1024))throw Error('이미지 파일만 가능하며 한 장당 10MB 이하입니다.');state.busy=true;state.info='이미지 문자 인식 중입니다. 여러 거래를 추출한 뒤 반드시 확인해 주세요.';draw();const OCR=await ocrModule();worker=await OCR.createWorker('kor+eng');const rows=[];const yr=Number(document.getElementById('fv12YearHint')?.value||new Date().getFullYear());for(const f of files){const result=await worker.recognize(f);rows.push(...parseOcr(result.data.text,yr));}if(!rows.length)throw Error('날짜와 금액이 함께 인식된 거래를 찾지 못했습니다. 선명한 이미지로 다시 시도해 주세요.');setRows(rows,files.map(f=>f.name).join(', '),'ocr');finalizeRows(state.rows);draw();}catch(e){state.info='OCR 오류: '+e.message;draw();}finally{try{await worker?.terminate();}catch(e){}state.busy=false;input.value='';draw();}};
window.financeV12Toggle=function(idx,checked){const r=state.rows[idx];if(!r||r.status!=='new')return;r._selectedTouched=true;r.checked=!!checked;draw();};
// v1.4.1: explicitly reviewed analysis workbook rows, never auto register.
// The existing server ledger is refreshed before deciding which rows can move to candidate state.
const v141RiskText=/(?:승인취소|가승인|취소|환불|이체|송금|대체|카드대금|카드결제|카드출금|결제대금|원금상환|할부|분할|청구|결제예정|상환|자동이체)/i;
window.financeV141ReviewIntegrated=async function(){
 if(state.busy)return;
 const targets=state.rows.filter(r=>r._integrated&&r._uncertain);
 if(!targets.length){state.info='일괄 검토할 통합 분석본의 보류 거래가 없습니다.';draw();return;}
 if(!confirm(`통합 엑셀 ${targets.length}건을 서버 원장과 다시 비교해 안전 검토 후보를 추릴까요?\n이 작업은 거래를 등록하지 않습니다.\n같은 날짜·금액 거래, 취소·정산·이체·할부 의심 거래는 계속 보류됩니다.`))return;
 try{
  state.busy=true;state.info='서버 기존 거래와 다시 대조 중입니다.';draw();
  await window.cloudV30RefreshForViews();const snap=live();
  const exact=new Set(snap.entries.map(x=>strictKey({date:x.transaction_date,type:x.entry_type,description:x.description,amount:Number(x.amount),payment:x.payment_method})));
  const dayAmount=new Set(snap.entries.map(x=>[x.transaction_date,x.entry_type,Number(x.amount)].join('|')));
  const within=new Set();let eligible=0,dup=0,held=0;
  // Imported rows are kept in original order. Repeated keys inside this file stay on hold.
  for(const r of state.rows){
   if(!r._integrated)continue;
   const key=strictKey(r),sameDay=[r.date,r.type,r.amount].join('|');
   if(exact.has(key)||within.has(key)){r._uncertain=true;r._reviewConfirmed=false;r._batchRisk='동일 거래 후보';dup++;}
   else if(validate(r)||dayAmount.has(sameDay)||v141RiskText.test(r.description+' '+(r._analysisMemo||''))||!r.payment){
    r._uncertain=true;r._reviewConfirmed=false;r._batchRisk='동일 금액 또는 거래 성격 확인 필요';held++;
   }else{
    r._uncertain=false;r._reviewConfirmed=true;r._batchRisk='';r._selectedTouched=true;r.checked=false;eligible++;
   }
   within.add(key);
  }
  finalizeRows(state.rows);
  // The categorizer is the final authority: if it still flags a risk, do not select it.
  const actual=state.rows.filter(r=>r._integrated&&r._reviewConfirmed&&r.status==='new').length;
  state.info=`일괄 대조 결과: 등록 검토 후보 ${actual}건 · 정확한 중복 의심 ${dup}건 · 추가 확인 필요 ${held}건. 등록 검토 후보만 전체 선택할 수 있습니다. 파일 분석상의 집계 판정은 서버 중복 검증을 대신하지 않습니다.`;
 }catch(e){state.info='일괄 대조 오류: '+e.message;}finally{state.busy=false;draw();}
};
window.financeV12SelectAll=function(value){if(state.busy)return;let count=0;for(const r of state.rows){if(r.status==='new'){r.checked=!!value;r._selectedTouched=true;count++;}else if(!value)r.checked=false;}state.info=value?`등록 검토 후보 ${count}건을 선택했습니다. 중복·수동확인 거래는 선택하지 않습니다. 최종 저장 전 원본 거래를 확인하세요.`:'모든 거래 선택을 해제했습니다.';draw();};
window.financeV12ConfirmReview=function(idx){const r=state.rows[idx];if(!r||r.status==='invalid')return;
 if(r._blockedImport){alert(r._blockReason||'이 거래는 일반 수입·지출로 저장할 수 없습니다.');return;}
 const reason=prompt('이 거래가 실제 별도 수입·지출이며 카드대금 정산·이체·취소가 아님을 확인하셨나요?\n등록 사유(예: 같은 날 별도 승인 2건, 거래번호 다름)를 입력하세요.');
 if(reason===null)return;const note=normalize(reason).slice(0,180);
 if(note.length<5){alert('검토 사유를 5자 이상 입력해 주세요.');return;}
 if(!confirm(`다음 거래를 별도 건으로 등록할 수 있게 허용합니다.\n${r.date} / ${r.description} / ${money(r.amount)}\n\n같은 거래를 이중 등록하면 수입·지출 합계가 틀어집니다. 증빙을 확인하셨나요?`))return;
 r._overrideKey=strictKey(r);r._overrideReason=note;r._reviewConfirmed=true;r._uncertain=false;r._selectedTouched=true;r.checked=false;
 finalizeRows(state.rows);state.info='별도 거래임을 확인했습니다. 해당 거래의 체크박스를 선택해야 등록됩니다.';draw();
};
window.financeV12Edit=function(idx,field,value){const r=state.rows[idx];if(!r||!['date','time','type','description','amount','payment','category','memo'].includes(field))return;if(field==='amount')r.amount=onlyNumber(value);else if(field==='date')r.date=parseDate(value);else r[field]=field==='description'?normalize(value).slice(0,120):field==='payment'?normalize(value).slice(0,80):value;r._uncertain=false;finalizeRows(state.rows);draw();};
window.financeV12Commit=async function(){if(state.busy)return;try{live();const selected=state.rows.filter(r=>r.checked&&r.status==='new');if(!selected.length)throw Error('등록할 신규 거래를 선택해 주세요.');if(!confirm(`가족 공동 가계부에 ${selected.length}건을 등록할까요? 수입·지출 구분과 결제수단을 확인했는지 확인해 주세요.`))return;state.busy=true;state.info='최신 서버 원장과 다시 대조 중입니다.';draw();await window.cloudV30RefreshForViews();live();finalizeRows(state.rows);const now=state.rows.filter(r=>r.checked&&r.status==='new');if(now.length!==selected.length)throw Error('서버 새로고침 후 중복·검토 항목이 발견됐습니다. 다시 확인해 주세요.');let done=0;for(const r of now){const record={transaction_date:r.date,entry_type:r.type,description:r.description,amount:r.amount,category:r.type==='income'?(r.category==='salary'?'salary':r.category==='refund'?'refund':'other'):(r.category==='fixed'?'fixed':'variable'),payment_method:r.payment||null};if(r._overrideKey===strictKey(r))record.description=r.description;const inserted=await transport().add(record);try{if(state.ownerChoice!=='family')await window.financeV131SaveOwner?.('ledger',inserted.id,state.ownerChoice||'self');}catch(e){state.info='거래는 저장됐으나 개인 연결 실패: '+e.message+' (내 금융현황에서 일괄 연결 가능)';}r.checked=false;r._overrideKey='';r.status='duplicate';r.reason='이번 작업에서 등록됨';done++;state.info=`${done}/${now.length}건 등록 중`;if(done%10===0)draw();}await window.cloudV30RefreshForViews();state.info=`${done}건 등록 완료. 가족 원장 새로고침까지 완료했습니다.`;draw();}catch(e){state.info=`등록 중지: ${e.message} 이미 저장된 건이 있다면 서버 새로고침 후 중복 여부를 확인해 주세요.`;try{await window.cloudV30RefreshForViews();finalizeRows(state.rows);}catch(_){}draw();}finally{state.busy=false;draw();}};
function exportRows(s,start,end,kind){return s.entries.filter(x=>x.transaction_date>=start&&x.transaction_date<=end&&(kind==='all'||x.entry_type===kind)).sort((a,b)=>a.transaction_date.localeCompare(b.transaction_date)||String(a.created_at||'').localeCompare(String(b.created_at||''))).map((x,i)=>({번호:i+1,'수입·지출 날짜':x.transaction_date,'등록자':x.created_by?String(x.created_by):'확인 불가','지출매체':x.payment_method||'미지정','금액':x.entry_type==='income'?Number(x.amount):-Number(x.amount),'지출처':x.description,'구분':x.entry_type==='income'?'수입':x.category==='fixed'?'고정비':'고정비 외','비고':'','수입·지출':x.entry_type==='income'?'수입':'지출'}));}
window.financeV12Export=async function(){try{const s=live(),start=document.getElementById('fv12Start')?.value,end=document.getElementById('fv12End')?.value,kind=document.getElementById('fv12ExportKind')?.value||'all';if(!parseDate(start)||!parseDate(end)||start>end)throw Error('기간을 확인해 주세요.');const rows=exportRows(s,start,end,kind);try{const names=await window.cloudV12MemberNames?.();for(const r of rows)r['등록자']=names?.[r['등록자']]||r['등록자'];}catch(_){}if(!rows.length)throw Error('해당 기간에 거래가 없습니다.');const XLSX=await ensureXLSX();const ws=XLSX.utils.json_to_sheet(rows,{header:['번호','수입·지출 날짜','등록자','지출매체','금액','지출처','구분','비고','수입·지출']});ws['!cols']=[{wch:7},{wch:17},{wch:40},{wch:22},{wch:16},{wch:30},{wch:15},{wch:24},{wch:12}];for(let i=2;i<=rows.length+1;i++){const c=ws['E'+i];if(c){c.t='n';c.z='#,##0;[Red]-#,##0';}}ws['!autofilter']={ref:`A1:I${rows.length+1}`};const wb=XLSX.utils.book_new();XLSX.utils.book_append_sheet(wb,ws,'가족 거래 내역');XLSX.writeFile(wb,`우리집가계부_${start}_${end}.xlsx`);state.info=`${rows.length}건 엑셀 파일을 생성했습니다. 등록자는 고유 ID로 기록하여 다른 가족을 잘못 표시하지 않습니다.`;draw();}catch(e){state.info='내보내기 오류: '+e.message;draw();}};
function draw(){if(view!=='financeToolsV12')return;const s=ss();if(!s.authenticated){switchView('cloudBridgeV30');return;}const now=new Date(),start=state.start||`${now.getFullYear()}-01-01`,end=state.end||`${now.getFullYear()}-12-31`;const status={new:'등록 후보',review:'수동 확인',duplicate:'중복 제외',invalid:'정보 오류'};document.getElementById('main').innerHTML=pageHead('파일에서 수입·지출 등록 · 엑셀 내보내기',`<button class="btn line" onclick="switchView('transactions')">거래 목록</button>`)+(window.financeV131OwnerField?.('import')||'')+`<div class="notice">가족 서버에 로그인한 상태에서만 사용할 수 있습니다. 파일은 브라우저 안에서 처리하며 원본 이미지·엑셀을 서버에 보관하지 않습니다. 인식된 거래는 <b>확정 버튼을 누르기 전까지 저장되지 않습니다.</b> 카드대금 자동이체와 카드 사용액은 중복으로 등록하지 마세요. 카드 명세서의 할부 청구액은 원거래와 중복될 수 있어 반드시 확인하세요.</div><div class="cols" style="margin-top:16px"><div class="panel"><h3>① 은행·카드 엑셀 가져오기</h3><p class="hint">.xlsx / .xls / .csv / .tsv · 여러 파일 지원 · 첫 행이 아닌 은행별 제목 줄 탐색</p><input class="control full" type="file" accept=".xlsx,.xls,.csv,.tsv" multiple onchange="financeV12File(this)" ${state.busy?'disabled':''}></div><div class="panel"><h3>② 사진에서 거래내역 읽기</h3><p class="hint">사진 한 장에 여러 날짜·거래가 있어도 분리합니다. 숫자·날짜·잔액이 헷갈리면 거래를 만들지 않습니다. <b>사진에서 읽은 거래는 모두 원본 확인 후 저장</b>합니다.</p><label for="fv12YearHint">연도가 없는 날짜의 기준 연도</label><input class="control" id="fv12YearHint" type="number" min="2020" max="2099" value="${now.getFullYear()}"><input class="control full" style="margin-top:8px" type="file" accept="image/*" multiple onchange="financeV12Image(this)" ${state.busy?'disabled':''}></div></div><div class="panel" style="margin-top:16px"><h3>③ 기간 선택 엑셀 내보내기</h3><div class="filters" style="margin-top:12px"><label>시작일 <input class="control" id="fv12Start" type="date" value="${start}" onchange="financeV12SetRange('start',this.value)"></label><label>종료일 <input class="control" id="fv12End" type="date" value="${end}" onchange="financeV12SetRange('end',this.value)"></label><label>내보내기 <select id="fv12ExportKind" class="control"><option value="all">수입·지출 전체</option><option value="income">수입만</option><option value="expense">지출만</option></select></label><button class="btn" onclick="financeV12Export()">엑셀 다운로드 (.xlsx)</button></div><p class="hint">번호 · 날짜 · 등록자(ID) · 은행/카드 · 수입(+)·지출(-) · 거래처 · 고정비 구분 · 비고 · 수입/지출 유형 포함. 기존 원장에 없는 메모는 임의로 만들지 않습니다.</p></div>${state.info?`<div class="notice" style="margin-top:14px">${html(state.info)}</div>`:''}${state.rows.length?`<div class="section"><h3>거래 미리보기 · ${state.rows.length}건</h3>${state.rows.some(r=>r._integrated)?`<button class="btn line" onclick="financeV141ReviewIntegrated()" ${state.busy?'disabled':''}>통합 엑셀 일괄 중복·위험 검토</button> `:''}<button class="btn line" onclick="financeV12SelectAll(true)" ${state.busy?'disabled':''}>등록 후보 전체 선택</button> <button class="btn line" onclick="financeV12SelectAll(false)" ${state.busy?'disabled':''}>전체 해제</button> <button class="btn" onclick="financeV12Commit()" ${state.busy?'disabled':''}>선택 거래 서버 등록 (${state.rows.filter(x=>x.checked&&x.status==='new').length}건)</button></div><div class="panel"><p class="hint">편집 버튼을 눌러 날짜·수입/지출·거래처·금액·수단·구분을 수정할 수 있습니다. 중복·수동확인은 자동 선택하지 않습니다. 실제 별도 거래인 경우 '별도 거래 확인'에서 사유를 입력하면 선택할 수 있습니다.</p><div class="tablewrap"><table><thead><tr><th>선택</th><th>거래일</th><th>수입/지출</th><th>거래처</th><th>금액</th><th>은행/카드</th><th>판정</th><th>편집·확인</th></tr></thead><tbody>${state.rows.map((r,i)=>`<tr><td><input type="checkbox" ${r.checked?'checked':''} ${r.status!=='new'?'disabled':''} onchange="financeV12Toggle(${i},this.checked)"></td><td>${html(r.date||'확인 필요')}</td><td>${r.type==='income'?'수입':'지출'}</td><td>${html(r.description)}</td><td class="${r.type==='income'?'pos':'neg'}">${html(money(r.amount))}</td><td>${html(r.payment)}</td><td>${html(status[r.status]||r.status)}<div class="hint">${html(r.reason)}</div></td><td><button class="btn tiny line" onclick="financeV12OpenEdit(${i})">편집</button> ${r.status==='review'||r.status==='duplicate'?`<button class="btn tiny line" onclick="financeV12ConfirmReview(${i})">별도 거래 확인</button>`:''}</td></tr>`).join('')}</tbody></table></div></div>`:''}`;}
window.financeV12OpenEdit=function(i){const r=state.rows[i];if(!r)return;openModal('거래 인식 결과 수정',`<form class="stack" onsubmit="financeV12SaveEdit(event,${i})"><label>날짜 <input class="control full" name="date" type="date" required value="${html(r.date)}"></label><label>시각 (선택) <input class="control full" name="time" type="time" value="${html(r.time)}"></label><label>수입/지출 <select class="control full" name="type">${['expense','income'].map(x=>`<option value="${x}" ${r.type===x?'selected':''}>${x==='income'?'수입':'지출'}</option>`).join('')}</select></label><label>거래처 <input class="control full" name="description" required maxlength="120" value="${html(r.description)}"></label><label>금액 <input class="control full" name="amount" type="number" min="1" step="1" required value="${Number(r.amount)||''}"></label><label>결제수단 <input class="control full" name="payment" maxlength="80" value="${html(r.payment)}"></label><label>분류 <select class="control full" name="category">${options(r.category,[['variable','고정비 외'],['fixed','고정비'],['other','기타'],['salary','급여'],['refund','환급']])}</select></label><label>비고 <input class="control full" name="memo" value="${html(r.memo)}"></label><button class="btn" type="submit">검토 내용 적용</button></form>`);};
window.financeV12SaveEdit=function(e,i){e.preventDefault();const f=new FormData(e.currentTarget),r=state.rows[i];if(!r)return;for(const k of ['date','time','type','description','amount','payment','category','memo'])r[k]=String(f.get(k)||'');r.date=parseDate(r.date);r.amount=onlyNumber(r.amount);r._uncertain=!!r._forceReview;r._reviewConfirmed=false;r._overrideKey='';r._overrideReason='';r._selectedTouched=true;r.checked=false;closeModal();finalizeRows(state.rows);draw();};
window.financeV12SetRange=function(which,v){if(which==='start')state.start=v;else state.end=v;};
// These are invoked by the family-only route after authentication.
window.financeV12SetOwner=value=>{state.ownerChoice=String(value||'self');};
window.financeV12Draw=draw;
})();
