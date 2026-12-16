/* v1.4.3 — family-friendly navigation, safe Excel backup, legacy-owner repair.
 * No automatic migrations, no ledger mutation on page load. */
(function(){
 'use strict';
 const h=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const t=()=>window.cloudV37Transport;
 const snap=()=>window.cloudV30Snapshot?.();
 let exporting=false,checking=false,repairing=false,accountMessage='';
 let restoreInfo=null;
 const sheets=[
  ['ledger_entries','수입지출_원본'],['family_fixed_items','고정비_원본'],
  ['family_card_events','카드기록_원본'],['family_financial_plans','자산상품_원본'],
  ['family_plan_events','자산입출금_원본'],['family_monthly_budgets','월별예산_원본'],
  ['family_personal_attributions','거래소유자_원본'],['family_recurring_decisions','반복지출검토_원본']
 ];
 const dateNow=()=>{const d=new Date();return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');};
 const fileInfo=()=>'<p class="hint">백업은 엑셀 파일(.xlsx)로 저장됩니다. 수입·지출과 고정비는 등록 화면에서 다시 가져올 수 있는 양식도 함께 넣습니다. 전체 복원은 같은 가족 백업만 지원합니다. 기존 기록은 덮어쓰지 않고, 없는 자료만 확인 후 추가합니다.</p>';
 const status=()=>accountMessage?`<div class="notice" role="status">${h(accountMessage)}</div>`:'';
 window.v143AccountDraw=()=>{
  const main=document.getElementById('main');if(!main)return;
  const s=snap();if(!s?.authenticated)return;
  main.innerHTML=`<div class="top"><div><h2>가족 계정·백업</h2></div></div>
    <div class="panel" style="margin-top:14px"><div class="flex" style="align-items:center;justify-content:space-between;flex-wrap:wrap;gap:10px"><div><b>${h(s.displayName||'가족 구성원')}</b><div class="hint">가족 계정으로 로그인되어 있습니다.</div></div><button class="btn line" onclick="cloudV30Logout()">로그아웃</button></div></div>
    <div class="panel" style="margin-top:14px"><h3>가계부 자료 백업하기</h3><p>우리 가족의 가계부 데이터를 엑셀로 저장합니다.</p>${fileInfo()}
      <button class="btn" ${exporting?'disabled':''} onclick="v143DownloadBackup()">${exporting?'자료 저장 중…':'전체 데이터 엑셀로 저장'}</button></div>
    <div class="panel" style="margin-top:14px"><h3>백업 파일 확인하기</h3><p>전에 저장한 엑셀을 열어 자료가 있는지 확인합니다. 확인만으로 기존 데이터가 바뀌지 않습니다.</p>
      <input class="control full" type="file" accept=".xlsx" onchange="v143CheckBackup(this)" ${checking?'disabled':''}>
      ${restoreInfo?`<div class="notice" style="margin-top:10px">${h(restoreInfo)}</div>`:''}
      <button class="btn line" style="margin-top:12px" onclick="switchView('financeToolsV12')">수입·지출 파일 가져오기</button>
      <p class="hint">다시 등록할 때는 반드시 중복 검사를 진행해 주세요. 아래에서 전체 백업을 안전하게 비교·복원할 수 있습니다. 다른 가족의 파일은 사용할 수 없습니다.</p></div>
      ${status()}`;
 };
 function withTimeout(promise,ms,label){
  return Promise.race([Promise.resolve(promise),new Promise((_,reject)=>setTimeout(()=>reject(Error(label+' 시간이 초과됐습니다. 인터넷 연결과 로그인 상태를 확인해 주세요.')),ms))]);
 }
 function progress(message){accountMessage=message;window.v143AccountDraw();}
 async function xlsx(){
  if(window.XLSX)return window.XLSX;
  const sources=[
   'https://cdn.sheetjs.com/xlsx-0.20.3/package/dist/xlsx.full.min.js',
   'https://cdn.jsdelivr.net/npm/xlsx@0.18.5/dist/xlsx.full.min.js',
   'https://unpkg.com/xlsx@0.18.5/dist/xlsx.full.min.js'
  ];
  for(const url of sources){
   if(window.XLSX)return window.XLSX;
   const loaded=await new Promise(resolve=>{
    const element=document.createElement('script');let completed=false;
    const done=ok=>{if(completed)return;completed=true;clearTimeout(timer);element.onload=null;element.onerror=null;if(!ok)element.remove();resolve(ok&&Boolean(window.XLSX));};
    const timer=setTimeout(()=>done(false),8000);
    element.async=true;element.src=url;element.onload=()=>done(true);element.onerror=()=>done(false);document.head.appendChild(element);
   });
   if(loaded)return window.XLSX;
  }
  throw Error('엑셀 파일 생성 도구를 불러오지 못했습니다. 인터넷 연결 또는 브라우저의 사이트 차단 설정을 확인해 주세요.');
 }
 function aoaSheet(lib,rows){const ws=lib.utils.aoa_to_sheet(rows);ws['!cols']=rows[0].map(k=>({wch:Math.max(14,Math.min(33,String(k).length*2))}));return ws;}
 window.v143DownloadBackup=async()=>{
  if(exporting||!t()?.status()?.ready)return;
  if(!confirm('가족 금융정보가 포함된 엑셀 파일을 이 기기에 저장할까요? 다른 사람에게 공유하지 마세요.'))return;
  exporting=true;progress('엑셀 파일을 준비하고 있습니다…');
  try{
   const user=t().status().userId,household=t().status().householdId;
   const XLSX=await xlsx();
   const data={};
   for(let i=0;i<sheets.length;i++){
    const [table,label]=sheets[i];progress(`자료 읽는 중 (${i+1}/${sheets.length}): ${label}`);
    data[table]=await withTimeout(table==='ledger_entries'?t().ledgerAll():t().query(table,'*',{limit:10000}),30000,`${label} 조회`);
    if(t().status().userId!==user||t().status().householdId!==household)throw Error('사용자 또는 가족이 변경되어 백업을 중단했습니다.');
   }
   progress('엑셀 파일을 만들고 있습니다…');
   const wb=XLSX.utils.book_new();
   const owners=new Map(data.family_personal_attributions.filter(r=>r.item_kind==='ledger').map(r=>[r.item_id,r.owner_user_id]));
   const register=[['번호','거래일','시간','구분','금융기관·결제매체','거래형태','금액(+수입/-지출)','거래처·내용','고정비 구분','거래상태','집계금액','판정·비고','청구월','원본파일','원본행','거래월']];
   const ledger=data.ledger_entries;
   ledger.forEach((r,i)=>{const n=Number(r.amount)||0;register.push([i+1,r.transaction_date,'',r.entry_type==='income'?'수입':'지출',r.payment_method||'',r.entry_type==='income'?'입금':'출금',r.entry_type==='income'?n:-n,r.description||'',r.category==='fixed'?'고정비':'고정비 외','집계',r.entry_type==='income'?n:-n,'백업 원본 ID: '+r.id+' / 소유자: '+(owners.get(r.id)||'미지정'),'','우리집 가계부 백업',i+2,(r.transaction_date||'').slice(0,7)]);});
   XLSX.utils.book_append_sheet(wb,aoaSheet(XLSX,register),'통합 수입지출');
   const fixed=[['고정비명','예상 월 금액','결제매체','분류','메모']];
   data.family_fixed_items.forEach(r=>fixed.push([r.name||'',Number(r.expected_amount)||0,r.payment_method||'',r.category||'',r.memo||'']));
   XLSX.utils.book_append_sheet(wb,aoaSheet(XLSX,fixed),'고정비 복원용');
   for(const [table,label] of sheets){const rows=data[table],keys=[...new Set(rows.flatMap(r=>Object.keys(r)))];const all=[keys,...rows.map(r=>keys.map(k=>r[k]===null?'':typeof r[k]==='object'?JSON.stringify(r[k]):r[k]))];
    XLSX.utils.book_append_sheet(wb,aoaSheet(XLSX,all.length&&all[0].length?all:[['기록 없음']]),label);
   }
   XLSX.utils.book_append_sheet(wb,aoaSheet(XLSX,[['구분','내용'],['버전','1.4.3'],['생성일',new Date().toISOString()],['가족 ID',household],['안내','통합 수입지출: 수입지출 등록에서 중복 검토 후 가져오기'],['안내','고정비 복원용: 고정비 관리에서 다시 가져오기 가능'],['주의','원본 시트는 v1.5.1에서 같은 가족 자료의 없는 기록만 복원할 수 있습니다.'],['주의','이미 서버에 존재하는 거래는 다시 저장하지 마세요.']]),'백업 설명');
   await withTimeout(Promise.resolve(XLSX.writeFile(wb,`우리집_가계부_전체백업_${dateNow()}.xlsx`)),30000,'엑셀 저장');
   accountMessage=`다운로드를 요청했습니다. 수입·지출 ${ledger.length}건, 고정비 ${data.family_fixed_items.length}건 등 전체 자료를 포함합니다. 파일이 보이지 않으면 브라우저의 다운로드 목록을 확인해 주세요.`;
  }catch(e){accountMessage='백업을 완료하지 못했습니다: '+e.message;}
  finally{exporting=false;window.v143AccountDraw();}
 };
 window.v143CheckBackup=async input=>{
  const file=input.files?.[0];if(!file)return;checking=true;restoreInfo='엑셀을 확인하고 있습니다.';window.v143AccountDraw();
  try{if(file.size>30*1024*1024)throw Error('30MB가 넘는 파일은 열 수 없습니다.');const XLSX=await xlsx(),book=XLSX.read(await file.arrayBuffer(),{type:'array',bookSheets:false});const required=['통합 수입지출','백업 설명'];if(!required.every(x=>book.SheetNames.includes(x)))throw Error('우리집 가계부 v1.4.3 백업 양식이 아닙니다.');const row=XLSX.utils.sheet_to_json(book.Sheets['통합 수입지출'],{header:1});if(!row[0]||!row[0].includes('금액(+수입/-지출)'))throw Error('수입·지출 복원 양식이 아닙니다.');restoreInfo=`파일 확인 완료: 수입·지출 ${Math.max(0,row.length-1)}건, 보관 시트 ${book.SheetNames.length}개. 여기서는 서버에 저장하지 않았습니다.`;}
  catch(e){restoreInfo='백업 확인 실패: '+e.message;}
  finally{checking=false;window.v143AccountDraw();}
 };
 // Historical pre-December 2026 ledger belongs to 시응, as confirmed by the user.
 // Only ownerless rows are eligible; never reassign another family member.
 let ownerCheck=null;
 async function getLegacy(){
  if(!t()?.status()?.ready)throw Error('가족 로그인이 필요합니다.');
  const names=await window.cloudV12MemberNames();const matches=Object.entries(names).filter(([,name])=>String(name).trim()==='시응');
  if(matches.length!==1)throw Error('시응 계정을 정확히 하나 찾지 못했습니다. 가족 계정 이름을 확인하세요.');
  const [ledger,owners]=await Promise.all([t().ledgerAll(),t().query('family_personal_attributions','*',{limit:10000})]);
  const taken=new Set(owners.filter(r=>r.item_kind==='ledger').map(r=>String(r.item_id)));
  return {owner:matches[0][0],rows:ledger.filter(r=>r.transaction_date<'2026-12-01'&&!taken.has(String(r.id)))};
 }
 window.v143OwnerRepair=async()=>{
  if(repairing)return;repairing=true;
  const b=document.getElementById('v143OwnerRepair');if(b)b.disabled=true;
  try{
   const current=t().status().userId,household=t().status().householdId;
   const result=await getLegacy();ownerCheck=result.rows.length;
   if(!result.rows.length){alert('2026년 11월까지 소유자가 비어 있는 거래가 없습니다.');return;}
   if(!confirm(`2026년 11월까지 소유자 미지정 거래 ${result.rows.length}건을 '시응' 거래로 연결할까요?\n이미 다른 가족 소유로 등록된 거래와 금액은 변경하지 않습니다.`))return;
   let count=0,failed=0;
   for(const row of result.rows){
    if(t().status().userId!==current||t().status().householdId!==household)throw Error('계정이 바뀌어 중단했습니다.');
    try{await t().insert('family_personal_attributions',{item_kind:'ledger',item_id:row.id,owner_user_id:result.owner});count++;}catch(e){failed++;if(failed===1)console.warn('소유자 연결 실패:',e.message);}
   }
   alert(`소유자 연결: 성공 ${count}건 / 재확인 필요 ${failed}건. 개인 현황을 다시 불러옵니다.`);
   await window.financeV13PersonalReload?.();
  }catch(e){alert('기존 거래 연결 중단: '+e.message);}
  finally{repairing=false;const b=document.getElementById('v143OwnerRepair');if(b)b.disabled=false;}
 };
 const oldPersonal=window.financeV13PersonalDraw;
 if(typeof oldPersonal==='function')window.financeV13PersonalDraw=function(){oldPersonal();if(view!=='personalV13'||!snap()?.authenticated)return;
  const main=document.getElementById('main');if(!main||main.querySelector('#v143Legacy'))return;
  const root=main.querySelector('.v13stack');if(!root)return;
  const section=document.createElement('section');section.className='panel';section.id='v143Legacy';
  section.style.margin='12px 0';
  section.innerHTML='<h3>예전 거래를 내 계정에 연결</h3><p class="hint">2026년 11월까지의 거래 중 소유자가 비어 있는 것만 시응에게 연결합니다. 가족 전체 합계와 거래 금액은 바뀌지 않습니다.</p><button id="v143OwnerRepair" type="button" class="btn line" onclick="v143OwnerRepair()">시응 거래로 연결하기</button>';
  root.insertBefore(section,root.children[2]||null);
 };
 // Small terminology improvements (visible text only, never SQL/keys or form values).
 const labels={'등록 후보 전체 선택':'저장할 내역 전체 선택','선택 거래 서버 등록':'선택한 내역 가계부에 저장','월 순수지':'이번 달 차액','순수지':'수입 − 지출'};
 function simplify(){
  const main=document.getElementById('main');if(!main||!snap()?.authenticated)return;
  if(view==='calendar'&&!document.getElementById('v143Welcome')){
   let seen=true;
   try{seen=localStorage.getItem('v143_intro_seen')==='1';}catch(_){}
   if(!seen){
    const info=document.createElement('section');info.id='v143Welcome';info.className='panel';info.style.marginBottom='12px';
    info.innerHTML='<div class="flex" style="gap:12px;flex-wrap:wrap"><div><b>처음 사용하시나요?</b><p class="hint">① 지출 달력에서 확인 → ② 수입지출 등록에서 입력 → ③ 소비 현황 분석에서 비교</p></div><button type="button" class="btn line tiny" onclick="v143DismissWelcome()">알겠어요</button></div>';
    main.prepend(info);
   }
  }
  const walk=document.createTreeWalker(main,NodeFilter.SHOW_TEXT);
  while(walk.nextNode()){
   const node=walk.currentNode;if(!node.parentElement||['SCRIPT','STYLE','OPTION'].includes(node.parentElement.tagName))continue;
   let value=node.nodeValue;
   for(const [from,to] of Object.entries(labels))if(value.includes(from))value=value.replaceAll(from,to);
   if(value!==node.nodeValue)node.nodeValue=value;
  }
 }
 window.v143DismissWelcome=()=>{try{localStorage.setItem('v143_intro_seen','1');}catch(_){}document.getElementById('v143Welcome')?.remove();};
 const priorRender=render;
 render=function(){priorRender();simplify();};
 // Existing card tab already separates current actuals and next-month expected charges.
 // Show registered fixed-expense estimate as a non-billable reference, never counted as actual.
 const oldCard=window.cloudV31Open;
 if(oldCard)window.cloudV31Open=async function(){await oldCard();if(view==='cloudCardV31')await window.v143FixedEstimate();};
 window.v143FixedEstimate=async()=>{
  if(view!=='cloudCardV31'||!window.cloudV33FixedTransport?.status()?.ready)return;
  const s=t()?.status();if(!s?.ready)return;
  try{
   const rows=await window.cloudV33FixedTransport.list();if(!t()?.status()?.ready||view!=='cloudCardV31')return;
   let el=document.getElementById('v143FixedEstimate');if(el)return;
   el=document.createElement('section');el.id='v143FixedEstimate';el.className='panel';el.style.margin='12px 0';
   const monthly=rows.filter(r=>r.active!==false).reduce((sum,r)=>sum+(Number(r.expected_amount)||0),0);
   el.innerHTML='<h3>다음 달 예상 고정비</h3><div class="v"><strong>'+monthly.toLocaleString('ko-KR')+'원</strong></div><p class="hint">등록된 고정비 기준 추정액입니다. 카드대금 청구액과 일부 겹칠 수 있으므로 합산하지 않습니다. 실제 출금액은 카드대금 출금 기록이 있을 때만 표시합니다.</p>';
   const main=document.getElementById('main');if(main)main.insertBefore(el,main.querySelector('.grid4')||main.firstChild);
  }catch(e){console.warn('고정비 예상액 표시를 생략했습니다:',e.message);}
 };
})();
