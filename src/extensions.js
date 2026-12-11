// v13: Unified savings summary, transparent insurance accounting, and evidence uploads.
function savingsV13Stats(asof){
  const bankPrincipal=data.savings.reduce((n,s)=>n+num(s.balance),0);
  const insurancePaid=data.insurancePayments.filter(p=>p.date<=asof).reduce((n,p)=>n+num(p.amount),0);
  // Interest is recorded only when confirmed, never inferred from a life policy's illustrative rate.
  const recordedInterest=data.savings.reduce((n,s)=>n+num(s.actualInterestReceived||0),0)
      + (Array.isArray(data.savingInterestPayments)?data.savingInterestPayments.filter(x=>x.date<=asof).reduce((n,x)=>n+num(x.amount),0):0);
  return {bankPrincipal,insurancePaid,principal:bankPrincipal+insurancePaid,interest:recordedInterest,
    count:data.savings.length+data.insurancePlans.length};
}
function savingInsuranceSummaryV13(){
  const asof=window.savingAsOf||todayISO,stats=savingsV13Stats(asof);
  const card=(name,value,sub,cls='')=>`<div class="panel metric ${cls}"><div class="k">${name}</div><div class="v">${value}</div><div class="foot">${sub}</div></div>`;
  return pageHead('일반 저축상품과 보험형 저축 목표를 함께 관리합니다.',`<button class="btn" onclick="openSaving()">＋ 일반 저축상품 등록</button>`)
  +`<div class="panel"><div class="filters"><label>조회 기준일 <input class="control" type="date" value="${asof}" onchange="window.savingAsOf=this.value;render()"></label><button class="btn line" onclick="window.savingAsOf=todayISO;render()">오늘</button></div>
  <div class="grid4 saving-summary-v13">${card('누적 원금(납입액)',money(stats.principal),'예금 잔액 + 보험료 납입 누계','mint')}${card('누적 이자 금액',money(stats.interest),'실제로 확인·기록된 이자만 합산')}${card('누적 합계',money(stats.principal+stats.interest),'누적 원금(납입액) + 확인된 이자')}${card('저축상품 수',stats.count+'건',`일반 저축 ${data.savings.length}건 · 보험형 ${data.insurancePlans.length}건`)}</div></div>
  <div class="notice" style="margin-top:12px">⚠️ <b>중요:</b> 보험형 저축의 원금 항목은 <b>보험료 누적 납입액</b>입니다. 실제 인출 가능한 잔액이나 해약환급금이 아닙니다. 보험사에서 확인되지 않은 이자는 0원으로 계산하지 않고 '미확인'으로 관리합니다. 위 누적 합계 역시 현재 수령 가능 금액을 의미하지 않습니다.</div>
  <div class="section"><h3>저축상품별 원금·이자 현황</h3></div>
  <div class="panel">${savingsV13Rows(asof)}</div>
  <div class="section"><h3>보험형 저축 목표 · ${data.insurancePlans.length}개 상품 / 보험료 납입내역 반영</h3></div>
  <div class="panel"><div class="notice">보장성 종신보험을 가족의 저축 목표로 관리합니다. 10년·20년은 희망 보유 기간이며 계약 만기일이 아닙니다. 목표일 환급금은 보험사가 발행한 계약별 환급금표로 확인해야 합니다.</div>${data.insurancePlans.map(p=>insuranceV13Card(p,asof)).join('')}</div>
  <div class="section"><h3>일반 저축 계약서 및 사진 등록</h3></div><div class="panel"><button class="btn" onclick="intakeForm('saving')">📎 계약서 분석 후 일반 저축상품 등록</button><p class="hint">보험형 상품의 사진·PDF는 각 상품의 '사진·증빙 등록' 버튼을 사용해 주세요.</p></div>`;
}
function savingsV13Rows(asof){
 if(!data.savings.length)return '<div class="empty">일반 예·적금 상품은 아직 등록되지 않았습니다. 보험형 저축은 아래에 별도로 표시됩니다.</div>';
 return data.savings.map(s=>{
 const p=savingProjection(s,asof), actual=num(s.actualInterestReceived||0);
 return `<div class="listitem"><div class="detail"><div class="name">${esc(s.name)} <span class="tag">일반 저축</span></div><div class="sub">${esc(s.bank)} · 시작 ${esc(s.startDate||s.asOf||'미확인')} · 만기 ${esc(s.maturity||'미확인')} · 월 납입 ${money(s.monthly||0)}</div><div class="sub">현재 원금 ${money(s.balance)} · 기록된 이자 ${money(actual)} · 조회일 예상 이자 ${money(p.interest)} (추정)</div></div><div class="filters"><button class="btn line tiny" onclick="openSavingPayment('${s.id}')">납입 이력</button><button class="btn line tiny" onclick="openSaving('${s.id}')">수정</button><button class="btn line tiny" onclick="openSavingsPhotoV13('${s.id}','saving')">사진·증빙</button></div></div>`;
 }).join('');
}
function insuranceV13Card(p,asof){
 const payments=data.insurancePayments.filter(x=>x.planId===p.id&&x.date<=asof);
 const count=payments.length,paid=payments.reduce((s,x)=>s+num(x.amount),0);
 const allPayments=data.insurancePayments.filter(x=>x.planId===p.id);
 const first=allPayments.length?allPayments.map(x=>x.date).sort()[0]:'';
 const start=p.contractStart||'';
 const goalBase=start||first;
 let goal='미확인';if(goalBase && p.goalYears){let d=new Date(goalBase+'T12:00:00');d.setFullYear(d.getFullYear()+Number(p.goalYears));goal=d.toISOString().slice(0,10)}
 const open=expandedInsurance===p.id;
 const files=data.attachments.filter(a=>a.linkId===p.id);
 return `<div class="insurance-card">
 <button class="insurance-toggle" type="button" onclick="toggleInsurance('${p.id}')"><span><b>${esc(p.name)}</b><small>${esc(p.bank)} · ${esc(p.contractType||'보장성 종신보험')} · ${p.goalYears}년 목표${p.goalTemporary?' (임시 배정)':''}</small></span><b>${open?'접기 ▲':'상세 보기 ▼'}</b></button>
 <div class="ins-info ins-info-v13">
  <div>계약 시작일 <b>${esc(start||'미확인')}</b><small>${!start&&first?'첫 보험료 납부일 '+esc(first)+' (계약 시작일과 다를 수 있음)':''}</small></div>
  <div>목표일(희망 보유기간) <b>${esc(goal)}</b><small>${!start&&first?'첫 납부일 기준 참고 날짜 · 실제 만기 아님':''}</small></div>
  <div>월 납입 금액 <b>${insuranceWon(p.monthlyPremium)}</b></div>
  <div>누적 보험료 납입액 <b>${money(paid)}</b><small>${count}건 · 조회일까지</small></div>
 </div>
 <div class="filters"><button class="btn secondary tiny" onclick="openSavingsPhotoV13('${p.id}','insurance')">📷 사진·증빙 등록</button><button class="btn line tiny" onclick="editInsurance('${p.id}')">상품 정보 수정</button><button class="btn line tiny" onclick="addInsurancePayment('${p.id}')">납입 기록 추가</button></div>
 ${open?`<div class="insurance-expanded"><div class="grid4">${metric('누적 보험료 납입액',paid,'납입원금과 해약환급금은 다릅니다')}${metric('이자 수익(확인)',0,'보험사 지급 이자내역 미확인')}${metric('현재 해약환급금',p.surrenderValue??0,p.surrenderValue==null?'미확인 · 0원 확정 아님':'보험사 확인 값')}${metric('목표일 예상 환급금',p.goalSurrenderValue??0,p.goalSurrenderValue==null?'미확인 · 환급금표 필요':'보험사 입력 금액')}</div>
 <p class="hint">보험상품에서 '이자 수익(확인)' 0원은 실제 발생 이자가 0원임을 뜻하지 않으며 아직 등록된 지급 이자내역이 없다는 의미입니다.</p>
 <h4 style="margin:17px 0 8px">보험료 납입 이력 · ${count}건</h4>
 ${payments.slice().sort((a,b)=>b.date.localeCompare(a.date)).map(x=>`<div class="listitem"><span>${esc(x.date)} · ${money(x.amount)}${x.installment?' · '+x.installment+'회차':''}</span><button class="btn line tiny" onclick="removeInsurancePayment('${x.id}')">삭제</button></div>`).join('')||'<div class="empty">해당 기준일까지 납부 이력이 없습니다.</div>'}
 <h4 style="margin:17px 0 8px">첨부한 증빙 파일 · ${files.length}건</h4>
 ${files.map(a=>`<div class="listitem"><span>📎 ${esc(a.name)}</span><div class="filters"><button class="btn line tiny" onclick="viewAttachment('${a.id}')">열기·저장</button><button class="btn line tiny" onclick="deleteAttachment('${a.id}')">삭제</button></div></div>`).join('')||'<p class="hint">아직 첨부된 사진이 없습니다.</p>'}</div>`:''}
 </div>`;
}
async function openSavingsPhotoV13(id,kind){
 const found=kind==='insurance'?data.insurancePlans.find(x=>x.id===id):data.savings.find(x=>x.id===id);if(!found)return;
 const files=data.attachments.filter(a=>a.linkId===id);
 openModal('상품 사진·증빙 등록 — '+found.name,`<div class="stack">
 <p class="hint">이미지(JPG·PNG·WEBP), PDF, 엑셀 파일을 이 상품에 연결해 보관합니다. 보험사 개인정보가 포함된 파일은 서버 연결·보안 검증 전까지 테스트 용도로만 사용하세요.</p>
 <label>사진·문서 선택<input id="sv13_file" type="file" class="control full" accept="image/*,.pdf,.xlsx,.xls,.csv" onchange="previewSavingsPhotoV13(event)"></label><div id="sv13_preview" class="hint">파일을 선택하세요.</div>
 <button class="btn" type="button" onclick="saveSavingsPhotoV13('${id}','${kind}')">선택 파일 등록</button>
 <h4>현재 첨부된 증빙 (${files.length}건)</h4>${files.map(a=>`<div class="listitem"><span>${esc(a.name)}</span><button class="btn line tiny" onclick="viewAttachment('${a.id}')">열기·저장</button></div>`).join('')||'<p class="hint">아직 첨부가 없습니다.</p>'}</div>`);
}
function previewSavingsPhotoV13(e){const f=e.target.files?.[0],target=document.getElementById('sv13_preview');if(!f||!target)return;
 target.replaceChildren();const name=document.createElement('p');name.textContent=`${f.name} · ${(f.size/1024).toFixed(1)}KB`;target.appendChild(name);
 if(f.type.startsWith('image/')){const img=document.createElement('img');img.alt='선택한 증빙 사진 미리보기';img.style='max-height:250px;max-width:100%;border-radius:12px;margin-top:10px';const url=URL.createObjectURL(f);img.src=url;img.onload=()=>URL.revokeObjectURL(url);target.appendChild(img)}
}
async function saveSavingsPhotoV13(id,kind){const f=document.getElementById('sv13_file')?.files?.[0];if(!f)return alert('사진 또는 파일을 먼저 선택해 주세요.');
 try{await saveAttachment(f,kind==='insurance'?'보험형 저축 증빙':'일반 저축 증빙',id);closeModal();if(kind==='insurance')expandedInsurance=id;render();alert('사진·증빙 파일이 상품에 연결되었습니다.')}catch(e){alert('파일 저장 실패: '+e.message+'\n사용 중인 브라우저의 파일 저장 기능을 확인해 주세요.')}
}
// Keep the original premium entries and their persistent storage untouched.
enhancedSavings=savingInsuranceSummaryV13;
if(view==='savings')render();

// v14 — Unified transaction ledger -> savings and debt histories.
// Original transaction remains the canonical source; linked product entries have a stable transactionId.
function linkCandidate14(t){
 const desc=String(t.description||'').replace(/\s/g,'').toLowerCase(),amount=num(t.amount),cat=String(t.category||'');
 if(t.type==='income')return '';
 if(cat==='대출이자'||desc.includes('대출이자')||desc.includes('이자를납입')){
   const d=data.debts.find(d=>{
     const account=String(d.maskedAccount||'').replace(/[^0-9]/g,'');
     return account.length>=4&&desc.includes(account);
   });
   if(d)return 'debtInterest:'+d.id;
 }
 return '';
}
function linkOptions14(selected=''){
 const options=[['','연결 안 함 (일반 거래)'],...data.insurancePlans.map(p=>['insurance:'+p.id,'저축 · '+p.name]),...data.savings.map(p=>['saving:'+p.id,'저축 · '+p.name]),...data.debts.flatMap(p=>[['debtInterest:'+p.id,'부채 이자 · '+p.name],['debtPrincipal:'+p.id,'부채 원금 · '+p.name]])];
 return options.map(([value,label])=>`<option value="${esc(value)}" ${value===selected?'selected':''}>${esc(label)}</option>`).join('');
}
function linkValue14(t){return t.linkTarget||linkCandidate14(t)||''}
function decorateTransactionModal14(id){
 const form=document.getElementById('txForm');if(!form)return;
 const t=data.transactions.find(x=>x.id===id)||{};
 const row=document.createElement('div');row.className='ledger-link-row14';
 row.innerHTML=`<label for="tlink14">연결할 저축·부채 상품</label><select id="tlink14" class="control full">${linkOptions14(linkValue14(t))}</select><p class="hint">한 번 연결하면 저축·부채 현황에도 자동 반영됩니다. 기존 납입 기록이 있으면 연결만 하고 중복 추가하지 않습니다. 미확인 거래는 '연결 안 함'으로 두세요.</p>`;
 const notice=form.querySelector('.notice');if(notice)notice.before(row);else form.prepend(row);
}
const transactionOpenBefore14=openTransaction;
openTransaction=function(id=null,date=null){transactionOpenBefore14(id,date);decorateTransactionModal14(id)};
function unlinkProductPayment14(txId){
 for(const field of ['insurancePayments','savingPayments','debtPayments']){
   data[field]??=[];
   data[field]=data[field].filter(p=>{
     if(p.linkedTransactionId!==txId)return true;
     if(p.autoFromTransaction)return false;
     delete p.linkedTransactionId;return true;
   });
 }
}
function syncProductLink14(tx){
 const target=tx.linkTarget||'',amount=num(tx.amount);
 unlinkProductPayment14(tx.id);
 if(!target||!amount||!tx.date||tx.type==='income')return;
 const [kind,id]=target.split(':');
 const withinMonth=p=>String(p.date||'').slice(0,7)===String(tx.date).slice(0,7)&&num(p.amount)===amount;
 if(kind==='insurance'){
   if(!data.insurancePlans.some(x=>x.id===id))return;
   const prior=data.insurancePayments.find(p=>p.planId===id&&withinMonth(p)&&(!p.linkedTransactionId||p.linkedTransactionId===tx.id));
   if(prior){prior.linkedTransactionId=tx.id;return;}
   // Planned future transactions must not appear as completed insurance contributions.
   if(tx.date>todayISO)return;
   data.insurancePayments.push({id:'tx-ins-'+tx.id,planId:id,date:tx.date,amount,linkedTransactionId:tx.id,autoFromTransaction:true,source:'수입·지출 연동'});
 } else if(kind==='saving'){
   if(!data.savings.some(x=>x.id===id))return;
   const prior=data.savingPayments.find(p=>p.savingId===id&&withinMonth(p)&&(!p.linkedTransactionId||p.linkedTransactionId===tx.id));
   if(prior){prior.linkedTransactionId=tx.id;return;}
   if(tx.date>todayISO)return;
   data.savingPayments.push({id:'tx-save-'+tx.id,savingId:id,date:tx.date,amount,linkedTransactionId:tx.id,autoFromTransaction:true,source:'수입·지출 연동'});
   // Do not adjust s.balance here: bank balance may already include the transfer.
 } else if(kind==='debtInterest'||kind==='debtPrincipal'){
   const d=data.debts.find(x=>x.id===id);if(!d)return;
   const principal=kind==='debtPrincipal'?amount:0,interest=kind==='debtInterest'?amount:0;
   const prior=data.debtPayments.find(p=>p.debtId===id&&p.date===tx.date&&num(p.principal)===principal&&num(p.interest)===interest&&(!p.linkedTransactionId||p.linkedTransactionId===tx.id));
   if(prior){prior.linkedTransactionId=tx.id;return;}
   if(tx.date>todayISO)return;
   const snapshotDate=d.balanceAsOf||'';
   data.debtPayments.push({id:'tx-debt-'+tx.id,debtId:id,date:tx.date,principal,interest,bank:tx.institution,linkedTransactionId:tx.id,autoFromTransaction:true,principalBeforeSnapshot:!!(principal&&snapshotDate&&tx.date<=snapshotDate),source:'수입·지출 연동'});
 }
}
// The current loan balance is a snapshot; repayments dated before the snapshot should not reduce it twice.
const previousDebtBalance14=debtBalance;
debtBalance=function(d){
 const earlier=data.debtPayments.filter(x=>x.debtId===d.id&&x.principalBeforeSnapshot).reduce((s,x)=>s+num(x.principal),0);
 return Math.max(0,previousDebtBalance14(d)+earlier);
};
const saveTransactionBefore14=saveTransaction;
saveTransaction=function(e,id){
 const link=document.getElementById('tlink14')?.value||'';
 const ids=new Set(data.transactions.map(x=>x.id));
 saveTransactionBefore14(e,id);
 const saved=id?data.transactions.find(x=>x.id===id):data.transactions.find(x=>!ids.has(x.id));
 if(!saved)return;
 saved.linkTarget=link;syncProductLink14(saved);persist();render();
};
const deleteTransactionBefore14=deleteTransaction;
deleteTransaction=function(id){const existed=data.transactions.some(x=>x.id===id);deleteTransactionBefore14(id);if(existed&&!data.transactions.some(x=>x.id===id)){unlinkProductPayment14(id);persist();render()}};
function reconcileExisting14(){
 let count=0;
 for(const t of data.transactions){
   if(t.linkTarget){syncProductLink14(t);continue;}
   const guess=linkCandidate14(t);
   if(!guess)continue;
   t.linkTarget=guess;syncProductLink14(t);count++;
 }
 if(count){data.linkReconciled14=true;persist()}
 return count;
}
const commitDocumentsBefore14=commitDocuments;
commitDocuments=function(){
 const ids=new Set(data.transactions.map(x=>x.id));commitDocumentsBefore14();
 for(const t of data.transactions.filter(x=>!ids.has(x.id))){const guess=linkCandidate14(t);if(guess){t.linkTarget=guess;syncProductLink14(t)}}
 persist();render();
};
const savingsPaymentBefore14=saveSavingPayment;
// Manual product entries remain supported but don't create duplicate household spending.
const savingSummaryBefore14=savingInsuranceSummaryV13;
savingInsuranceSummaryV13=function(){
 const html=savingSummaryBefore14();
 return html.replace('예금 잔액 + 보험료 납입 누계','예금 잔액 + 보험료 납입 누계 (기존 거래와 연결 가능)')
 .replace('일반 저축상품과 보험형 저축 목표를 함께 관리합니다.','수입·지출 거래와 연결된 저축 납입 내역을 함께 관리합니다.');
};
// Add a visible reconciliation status without adding more navigation menus.
const transactionViewBefore14=transactionView;
transactionView=function(){
 return transactionViewBefore14()+`<div class="notice" style="margin-top:14px"><b>저축·부채 연동:</b> 거래의 <b>수정</b>에서 '연결할 저축·부채 상품'을 선택하면 상품 이력에도 반영됩니다. 계좌번호가 일치하는 대출이자는 자동 연결될 수 있으니 결과를 확인하세요. 같은 거래를 다시 수입·지출로 추가하지 않습니다.</div>`;
};

/* v15: Always start in the present month; preserve the separately selected annual graph year.
   Monthly budget status is shared by Calendar and Analysis (single source of truth). */
function budgetStatus15(){
 const t=monthTotals();const b=data.budgets||{};
 const fixed=Math.max(0,Number(b.fixed)||0),living=Math.max(0,Number(b.variable)||0);
 const totalGoal=fixed+living,totalSpent=t.fixed+t.variable;
 const card=(label,goal,spent)=>{
  const remaining=goal-spent,pct=goal?Math.round(spent/goal*100):0;
  const state=remaining<0?'초과':remaining===0?'잔액 없음':'사용 가능';
  return `<div class="budget-card-v15"><div class="budget-label-v15">${label}</div>
    <div class="budget-amount-v15">${money(goal)} <small>목표</small></div>
    <div class="budget-row-v15"><span>사용</span><strong class="neg">${money(spent)}</strong></div>
    <div class="budget-row-v15"><span>${state}</span><strong class="${remaining<0?'neg':'pos'}">${money(Math.abs(remaining))}</strong></div>
    <div class="bartrack" aria-label="${label} 예산 사용률 ${pct}%"><div class="barfill ${spent>goal?'over':''}" style="width:${goal?Math.min(100,pct):0}%"></div></div>
    <div class="hint">${goal?pct+'% 사용':'목표 미설정'}</div></div>`;
 };
 return `<section class="budget-section-v15" aria-label="${esc(month)} 지출 예산과 잔액">
  <div class="budget-header-v15"><h3>${esc(month)} 지출 예산·잔액</h3><button type="button" class="btn tiny line" onclick="switchView('settings')">목표 수정</button></div>
  <div class="budget-grid-v15">${card('전체 지출 (고정비 + 생활비)',totalGoal,totalSpent)}${card('고정비',fixed,t.fixed)}${card('생활비',living,t.variable)}</div>
  <p class="hint">설정에 저장된 월 목표를 기준으로 계산하며, 자금이동은 지출에서 제외합니다. 목표가 없는 항목은 설정에서 입력해 주세요.</p>
 </section>`;
}
const calendarViewBefore15=calendarView;
calendarView=function(){
 const html=calendarViewBefore15();
 const point='<div class="panel"><div class="flex" style="margin-bottom:14px';
 return html.includes(point)?html.replace(point,budgetStatus15()+point):html.replace('<div class="calendar">',budgetStatus15()+'<div class="calendar">');
};
const analysisViewBefore15=analysisView;
analysisView=function(){
 const html=analysisViewBefore15();
 const point='<div class="analysis-totals-grid">';
 return html.includes(point)?html.replace(point,budgetStatus15()+point):html+budgetStatus15();
};

/* v16: Repair legacy imported transaction dates WITHOUT modifying report month / amount.
   The Excel source preserves separate (1) actual use date and (2) billed/report month.
   Manual transactions are untouched; user edits that removed the source ID are untouched.
   Legacy insurance/debt payments already linked are not duplicated by this migration. */
const SOURCE_DATE_V16 = Object.fromEntries(VERIFIED_2026_TRANSACTIONS.map(t=>[t.id,t.actualDate]));
function migrateSourceDatesV16(){
 const summary={corrected:0,skipped:0,invalidBefore:0};
 for(const t of data.transactions){
   if(t.importBatch!=='confirmed-2026-sep-nov' || !SOURCE_DATE_V16[t.id])continue;
   if(t.userEdited){summary.skipped++;continue;}
   const reference=SOURCE_DATE_V16[t.id];
   const valid=d=>{if(!/^\d{4}-\d{2}-\d{2}$/.test(d||''))return false;
     const [y,m,day]=d.split('-').map(Number);const x=new Date(y,m-1,day);
     return x.getFullYear()===y && x.getMonth()===m-1 && x.getDate()===day;};
   if(!valid(t.date))summary.invalidBefore++;
   if(t.date!==reference){
     // Only source-imported records with an exact validated sourceRow are auto-corrected.
     // Their original transaction dates came from the spreadsheet's actual-use column.
     if(t.sourceSheet!=='통합 지출내역' || !Number.isInteger(t.sourceRow)) {summary.skipped++;continue;}
     t.date=reference;summary.corrected++;
   }
   t.actualDate=reference;
   t.dateBasis='actual';
 }
 if(summary.corrected){
   data.dateMigrationV16={at:new Date().toISOString(),...summary};
   persist();
 }
 return summary;
}
const dateMigrationResultV16=migrateSourceDatesV16();
// Actual-use date drives calendar days; bill-month remains the basis of budget and monthly reporting.
function actualDayV16(t){return t.actualDate&&t.importBatch==='confirmed-2026-sep-nov'?t.actualDate:t.date;}
function calendarActualV16(){
 const [y,m]=month.split('-').map(Number),first=new Date(y,m-1,1).getDay(),cnt=new Date(y,m,0).getDate();
 const ts=data.transactions.filter(t=>actualDayV16(t).slice(0,7)===month)
     .filter(t=>summaryScope==='all'?t.type!=='transfer':scopeMatch(t));
 let html='';for(let j=0;j<first;j++)html+='<div class="day blank"></div>';
 for(let i=1;i<=cnt;i++){
   const date=`${month}-${String(i).padStart(2,'0')}`,dayRows=ts.filter(t=>actualDayV16(t)===date),income=sum(dayRows,t=>t.type==='income'),expense=sum(dayRows,exp);
   html+=`<button class="day ${date===isoDate(today)?'today':''} ${date===selectedDate?'selected':''}" onclick="selectedDate='${date}';render()"><strong>${i}</strong>${income?`<span class="dayamt pos">+${money(income)}</span>`:''}${expense?`<span class="dayamt neg">−${money(expense)}</span>`:''}</button>`;
 }
 const income=sum(ts,t=>t.type==='income'),expense=sum(ts,exp),sel=selectedDate.slice(0,7)===month?selectedDate:month+'-01';
 const selected=scopeRows(data.transactions.filter(t=>actualDayV16(t)===sel));
 return pageHead('달력은 실제 이용일·입출금일 기준입니다. 카드 청구월과 다를 수 있습니다.',`<button class="btn" onclick="openTransaction(null,'${sel}')">＋ 등록</button>`)
 +`<div class="section"><h3>실제 거래일 달력</h3>${monthSelector()}</div>`+scopeButtons()+budgetStatus15()
 +`<div class="panel"><p class="notice" style="margin-bottom:13px">달력 일별 금액은 <b>실제 사용일</b> 기준입니다. 위 예산 사용액은 원본 엑셀의 <b>청구월</b> 기준이므로 일별 달력 합계와 차이가 날 수 있습니다.</p><div class="flex" style="margin-bottom:14px;flex-wrap:wrap"><b class="pos">실제일 수입 ${money(income)}</b><b class="neg">실제일 지출 ${money(expense)}</b></div><div class="calendar">${['일','월','화','수','목','금','토'].map(d=>`<div class="weekday">${d}</div>`).join('')}${html}</div></div>`
 +`<div class="section"><h3>${sel} 실제 거래</h3></div><div class="panel">${recentList(selected)}</div>`;
}
calendarView=calendarActualV16;
// Transaction table: actual date as main value, bill month separately (never show a fabricated date).
transactionRows=function(){
 const a=scopeRows(period()).filter(t=>!search||[t.description,t.category,t.institution,profile(t.profileId),t.memo].some(x=>String(x||'').toLowerCase().includes(search.toLowerCase())))
   .sort((a,b)=>String(actualDayV16(b)).localeCompare(String(actualDayV16(a)))||String(b.id).localeCompare(String(a.id)));
 return a.length?a.map(t=>`<tr><td>${esc(actualDayV16(t))}${t.reportMonth&&t.reportMonth!==actualDayV16(t).slice(0,7)?`<div class="muted">청구 ${esc(t.reportMonth)}</div>`:''}</td><td>${esc(t.description)}</td><td><span class="tag ${t.type==='income'?'income-badge':exp(t)?'expense-badge':''}">${typen[t.type]}</span></td><td>${esc(t.category)}</td><td>${esc(t.institution||'-')}</td><td>${esc(profile(t.profileId))}</td><td class="amount ${t.type==='income'?'pos':exp(t)?'neg':''}">${t.type==='income'?'+':exp(t)?'−':''}${money(t.amount)}</td><td><button class="btn line tiny" onclick="openTransaction('${t.id}')">수정</button></td></tr>`).join(''):'<tr><td colspan="8" class="empty">해당 거래가 없습니다.</td></tr>';
};
const transactionsBeforeV16=transactionView;
transactionView=function(){let h=transactionsBeforeV16();h=h.replace('<th>날짜</th>','<th>실제 거래일 / 청구월</th>');return h.replace('<div class="tablewrap"><table>',`<p class="hint" style="margin:0 0 12px">이 목록은 <b>${esc(month)} 청구·집계월</b>에 속하는 거래입니다. 날짜는 실제 이용일로 표시하며, 전월 사용 카드 내역도 포함될 수 있습니다.</p><div class="tablewrap"><table>`);};
// Editing an imported row should not silently change the original billed/report month.
const editBeforeV16=openTransaction;
openTransaction=function(id=null,date=null){editBeforeV16(id,date);const t=data.transactions.find(x=>x.id===id);
  const frm=document.getElementById('txForm');if(!frm)return;
  const wrap=document.createElement('div');wrap.className='ledger-link-row14';
  wrap.innerHTML=`<label for="tReportMonthV16">월별 집계 기준 (청구월)</label><input class="control full" id="tReportMonthV16" type="month" value="${esc(t?.reportMonth||t?.date?.slice(0,7)||month)}"><p class="hint">위의 거래 날짜는 실제 이용일, 이 항목은 예산·월별 분석에 반영할 청구월입니다. 카드 명세서는 두 날짜가 다를 수 있습니다.</p>`;
  frm.querySelector('.notice')?.before(wrap);
  const lab=frm.querySelector('label');if(lab&&lab.textContent==='날짜')lab.textContent='실제 이용·거래일';
};
const saveBeforeV16=saveTransaction;
saveTransaction=function(e,id){
 const report=document.getElementById('tReportMonthV16')?.value;
 const original=id?data.transactions.find(t=>t.id===id):null;
 saveBeforeV16(e,id);
 const saved=id?data.transactions.find(t=>t.id===id):data.transactions.at(-1);
 if(!saved)return;
 saved.reportMonth=report||saved.date.slice(0,7);
 saved.actualDate=saved.date;
 if(original){
  for(const field of ['sourceSheet','sourceRow','sourceStatus','sourceRepeat','sourceConfirmed','paymentMethod','sourceLocked','importBatch','importOriginalRow','linkTarget']){
    if(original[field]!==undefined && saved[field]===undefined)saved[field]=original[field];
  }
  saved.userEdited=true;
 }
 month=saved.reportMonth;
 persist();render();
};
// No historical screenshot/import counts are displayed in the public starter.

reconcileExisting14();

// Card statement imports are explicit through the normal user-approved import workflow.

/* v18 — user-approved budget rule:
 * Financial spending by use date 1st-last is assigned to NEXT reporting month.
 * Historic confirmed Excel rows preserve their verified billed/report month.
 * The 20 JADE screenshot rows are migrated once from November to December.
 * Real transaction date is NEVER changed. This migration is safe to rerun.
 */
function nextBudgetMonthV18(actualDate){
 const a=String(actualDate||'').slice(0,7);if(!/^\d{4}-\d{2}$/.test(a))return '';
 const [y,m]=a.split('-').map(Number);return `${y}-${String(m).padStart(2,'0')}`;
}
function expectedReportingMonthV18(date,type){
 return (type==='fixed'||type==='variable')?nextBudgetMonthV18(date):String(date||'').slice(0,7);
}
function migrateJadeBudgetMonthV18(){
 let count=0,skipped=0;
 for(const t of data.transactions){
  if(t.importBatch!=='hana-jade-nov-2026-20261121-screen')continue;
  if(t.userEdited){skipped++;continue;}
  const correct=nextBudgetMonthV18(t.actualDate||t.date);
  if(correct&&t.reportMonth!==correct){t.reportMonth=correct;count++;}
 }
 if(count||!data.jadeBillingV18){data.jadeBillingV18={rule:'actual-month-plus-one',corrected:count,skipped,at:new Date().toISOString()};persist();}
 return {count,skipped};
}
const jadeBillingResultV18=migrateJadeBudgetMonthV18();
// For freshly added spending, the reporting month defaults to NEXT month.
// Users can still override it explicitly for unusual billing arrangements.
const openTransactionPriorV18=openTransaction;
openTransaction=function(id=null,date=null){
 openTransactionPriorV18(id,date);
 const actual=document.getElementById('tdate'),kind=document.getElementById('ttype'),bill=document.getElementById('tReportMonthV16');
 if(!actual||!kind||!bill)return;
 const existing=id?data.transactions.find(x=>x.id===id):null;
 if(!existing)bill.value=expectedReportingMonthV18(actual.value,kind.value);
 const hint=bill.parentElement?.querySelector('.hint');
 if(hint)hint.textContent='수입·지출은 실제 거래가 일어난 달에만 합산합니다. 원본 카드 청구월은 참고 정보로 보관합니다.';
 let auto=!existing || (existing.importBatch!=='confirmed-2026-sep-nov' && existing.reportMonth===expectedReportingMonthV18(existing.date,existing.type));
 bill.addEventListener('change',()=>{auto=false;});
 function sync(){if(auto)bill.value=expectedReportingMonthV18(actual.value,kind.value);}
 actual.addEventListener('change',sync);kind.addEventListener('change',sync);
};
// Older v16 save wrapper already saves the explicit month form value, so the
// selected reporting month (automatic or manually overridden) is preserved.
const csvCommitPriorV18=commitCsv;
commitCsv=function(){
 // Assign next-month reporting for imported spending before the existing commit.
 for(const row of csvReview){if(row&&row.valid&&row.date){row.reportMonth=expectedReportingMonthV18(row.date,row.type);row.actualDate=row.date;}}
 csvCommitPriorV18();
};
// Explicit arithmetic reconciliation uses the same monthTotals() totals as budgets.
const budgetStatusBeforeV18=budgetStatus15;
budgetStatus15=function(){
 const t=monthTotals();
 const variance=t.all-(t.fixed+t.variable);
 const rule=`<p class="hint" style="margin-top:10px"><b>월 집계 기준:</b> 각 달 1일~말일의 실제 이용·거래일 기준으로 집계합니다. 원본 청구월은 별도 기록으로만 보존합니다.<br><b>생활비 검산:</b> 총지출 ${money(t.all)} − 고정비 ${money(t.fixed)} = 생활비 ${money(t.variable)} ${variance===0?'✓ 일치':'⚠ 불일치 ('+money(variance)+')'}<br>저축 이체·대출 원금상환·중복 제외 건은 소비지출에서 제외합니다.</p>`;
 const original=budgetStatusBeforeV18();
 return original.replace('</section>',rule+'</section>');
};
// Previous v17 notice is for 11월 only. Clarify where new JADE spending appears.
const transactionViewPriorV18=transactionView;
transactionView=function(){return transactionViewPriorV18();};


/* v19 — single consistent calendar-month accounting (actual transaction date).
   Statement/billing month is archival metadata only; never used for totals.
   Reconciliation is idempotent, records remain distinct, and amounts are unchanged.
*/
function normalizeActualMonthV19(){
 let updated=0,archived=0;
 for(const t of data.transactions){
  const date=String(t.actualDate&&t.importBatch==='confirmed-2026-sep-nov'?t.actualDate:t.date||'');
  if(!/^\d{4}-\d{2}-\d{2}$/.test(date))continue;
  const actualMonth=date.slice(0,7);
  if(t.reportMonth&&t.reportMonth!==actualMonth&&!t.sourceBillingMonth){t.sourceBillingMonth=t.reportMonth;archived++;}
  if(t.reportMonth!==actualMonth){t.reportMonth=actualMonth;updated++;}
 }
 if(updated||archived||data.monthPolicyV19!=='actual-date-only'){
  data.monthPolicyV19='actual-date-only';data.monthMigrationV19={updated,archived,at:new Date().toISOString()};persist();
 }
 return {updated,archived};
}
const monthMigrationResultV19=normalizeActualMonthV19();
// Avoid showing old imported month as a separate accounting date in the table.
const txRowsPreV19=transactionRows;
transactionRows=function(...args){return txRowsPreV19(...args).replaceAll('청구 ','원본 청구 ');};
// Keep the edit UI simple: the transaction date determines its month, always.
const openTxPreV19=openTransaction;
openTransaction=function(id=null,date=null){
 openTxPreV19(id,date);
 const t=document.getElementById('tReportMonthV16'),d=document.getElementById('tdate');
 if(t){
  t.value=String(d?.value||'').slice(0,7);
  const wrapper=t.closest('.ledger-link-row14');
  if(wrapper)wrapper.style.display='none';
  if(d)d.addEventListener('change',()=>{t.value=String(d.value||'').slice(0,7);});
 }
};
// Normalize immediately after saving a manual transaction; date, not billed month.
const saveTxPreV19=saveTransaction;
saveTransaction=function(e,id){
 saveTxPreV19(e,id);
 normalizeActualMonthV19();
 render();
};
const restoreExcelPreV19=restoreConfirmedExcel;
restoreConfirmedExcel=function(){restoreExcelPreV19();normalizeActualMonthV19();render();};
const incomeRestorePreV19=restoreIncomeExcel;
restoreIncomeExcel=function(){incomeRestorePreV19();normalizeActualMonthV19();render();};
const csvCommitPreV19=commitCsv;
commitCsv=function(){csvCommitPreV19();normalizeActualMonthV19();render();};
const docCommitPreV19=commitDocuments;
commitDocuments=function(){docCommitPreV19();normalizeActualMonthV19();render();};
// Make the summary, calendar and category analytics use the same actual-month totals.
const viewCalendarPreV19=calendarView;
calendarView=function(){
 const h=viewCalendarPreV19();
 return h.replace('달력 일별 금액은 <b>실제 사용일</b> 기준입니다. 위 예산 사용액은 원본 엑셀의 <b>청구월</b> 기준이므로 일별 달력 합계와 차이가 날 수 있습니다.',
 '달력·예산·분석은 모두 <b>실제 거래일이 속한 월</b>을 기준으로 동일하게 집계합니다.');
};
const viewTransactionsPreV19=transactionView;
transactionView=function(){
 return viewTransactionsPreV19()
  .replace('2026년 9~11월 엑셀 확정 자료를 반영했습니다. 청구월 기준 조회입니다.','거래가 실제 발생한 달 기준으로 조회합니다.')
  .replace('이 목록은 <b>'+esc(month)+' 청구·집계월</b>에 속하는 거래입니다. 날짜는 실제 이용일로 표시하며, 전월 사용 카드 내역도 포함될 수 있습니다.',
           '이 목록은 <b>'+esc(month)+' 실제 거래월</b>에 속한 거래입니다. 이전 청구월 정보는 참고용입니다.');
};
const viewOverviewPreV19=overview;
overview=function(){
 return viewOverviewPreV19().replace('2026년 9~11월 확정 지출은 엑셀 청구월 기준입니다.',
 '모든 수입·지출은 실제 거래가 발생한 월 기준입니다.');
};
// The migration on first load changes the monthly split: clearly display the rule.
const budgetStatusPreV19=budgetStatus15;
budgetStatus15=function(){return budgetStatusPreV19();};


/* v20: strict actual-transaction-month reporting + 3-month recurring candidates.
   Detection is advisory; only explicit approval creates a fixed-expense rule.
   Historical transactions are never reclassified by approval. */
const V20_INVALID_PATTERNS=/^(?:쿠팡|쿠페이|네이버페이|카카오페이|배달|이체|송금|현금|온라인|카드|편의점|마트|주유|결제|개인송금)/i;
function recurringKey20(value){
 return String(value||'').toLowerCase().replace(/\([^)]*(?:주|주식회사)\)/g,'').replace(/주식회사|㈜|\(주\)|자동이체|자동납부|정기결제|정기납부/g,'').replace(/[\s\-_()\[\].,·]/g,'').trim();
}
function actualMonth20(tx){return String(tx.actualDate&&tx.importBatch==='confirmed-2026-sep-nov'?tx.actualDate:tx.date||'').slice(0,7)}
function monthShift20(str,diff){const [y,m]=str.split('-').map(Number);const d=new Date(y,m-1+diff,1,12);return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}`}
function monthDistance20(a,b){return Number(b.slice(0,4))*12+Number(b.slice(5,7))-(Number(a.slice(0,4))*12+Number(a.slice(5,7)))}
function median20(nums){const a=nums.slice().sort((a,b)=>a-b);return a[Math.floor(a.length/2)]||0}
function recurringSource20(){return data.transactions.filter(t=>(t.type==='fixed'||t.type==='variable')&&Number(t.amount)>0&&/^\d{4}-\d{2}-\d{2}$/.test(t.date||''))}
function recurringCandidates20(){
 const src=recurringSource20(),latest=currentMonth,allMonths=[monthShift20(latest,-2),monthShift20(latest,-1),latest];
 // Current month may be incomplete. Also inspect the last three complete months,
 // without proposing the same pattern twice.
 const periods=[allMonths,[monthShift20(latest,-3),monthShift20(latest,-2),monthShift20(latest,-1)]];
 const groups=new Map();
 for(const t of src){
  if(t.type!=='variable')continue;
  const key=recurringKey20(t.description),inst=recurringKey20(t.institution);
  if(key.length<4||V20_INVALID_PATTERNS.test(key)||/(약국|편의점|gs25|세븐일레븐|이마트24|다이소|트레이더스|스타필드|커피|카페|베이커리)/i.test(key))continue;
  const id=key+'|'+inst;
  if(!groups.has(id))groups.set(id,[]);
  groups.get(id).push(t);
 }
 const found=[];
 for(const [id,rows] of groups){
  if((data.recurringRules20||[]).some(x=>x.key===id)||data.recurringRejected20?.includes(id))continue;
  let best=null;
  for(const months of periods){
   const byMonth=months.map(m=>rows.filter(t=>actualMonth20(t)===m));
   if(byMonth.some(a=>a.length===0))continue;
   // One representative transaction per month, close in amount and payment date.
   let triples=[];
   for(const a of byMonth[0])for(const b of byMonth[1])for(const c of byMonth[2]){
    const arr=[a,b,c],amounts=arr.map(t=>Number(t.amount)),med=median20(amounts),days=arr.map(t=>Number((t.date||'').slice(8,10)));
    const stableAmount=amounts.every(n=>Math.abs(n-med)<=Math.max(5000,med*.35));
    const closeDay=Math.max(...days)-Math.min(...days)<=10;
    const recurringType=/(보험|통신|구독|멤버십|렌탈|렌털|관리비|전기|가스|이자|학원|어린이집|도시가스|넷플릭스|인터넷|정기)/.test(arr[0].description+' '+arr[0].category);
    // Everyday shopping, dining and medicine often repeat, but are not monthly obligations.
    const tightMatch=amounts.every(n=>Math.abs(n-med)<=Math.max(1000,med*.05))&&Math.max(...days)-Math.min(...days)<=3;
    if(!stableAmount||!closeDay||(!recurringType&&!tightMatch))continue;
    // Multiple monthly payments with matching merchant should not be merged by sum.
    const score=amounts.reduce((s,n)=>s+Math.abs(n-med),0)/Math.max(med,1)+(Math.max(...days)-Math.min(...days))/30;
    triples.push({arr,score,amounts});
   }
   triples.sort((a,b)=>a.score-b.score);
   if(triples.length&&(!best||triples[0].score<best.score))best={...triples[0],months};
  }
  if(!best)continue;
  const matches=best.arr,med=median20(best.amounts);
  found.push({key:id,name:matches[2].description,institution:matches[2].institution||'확인 필요',paymentMethod:matches[2].paymentMethod||'확인 필요',category:matches[2].category||'기타 고정비',average:Math.round(best.amounts.reduce((a,b)=>a+b,0)/3),monthCount:3,months:best.months,transactions:matches,latest:matches[2].date,stable:best.amounts.every(x=>x===med)});
 }
 return found.sort((a,b)=>b.average-a.average);
}
function setRecurringSettingsTab20(tab){window.recurringSettingsTab20=tab;render();}
function recurringFixedExisting20(){
 const groups=new Map();
 for(const t of recurringSource20().filter(t=>t.type==='fixed')){
  const key=recurringKey20(t.description)+'|'+recurringKey20(t.institution);
  if(!groups.has(key))groups.set(key,[]);groups.get(key).push(t);
 }
 return [...groups.entries()].map(([key,rows])=>{
  rows.sort((a,b)=>String(b.date).localeCompare(String(a.date)));
  const m=rows[0],months=[...new Set(rows.map(x=>actualMonth20(x)))].sort().reverse();
  return {key,name:m.description,institution:m.institution||'미확인',paymentMethod:m.paymentMethod||'미확인',last:m,months,rows,monthlyAmount:Math.round(rows.filter(x=>actualMonth20(x)===months[0]).reduce((s,t)=>s+Number(t.amount||0),0))};
 }).sort((a,b)=>b.monthlyAmount-a.monthlyAmount);
}
function recurringSettings20(){
 const tab=window.recurringSettingsTab20||'existing',registered=recurringFixedExisting20(),rules=data.recurringRules20||[],pending=recurringCandidates20();
 const summary=registered.reduce((sum,x)=>sum+x.monthlyAmount,0);
 const ruleList=rules.map(x=>`<div class="rec20-row"><div><b>${esc(x.name)}</b><div class="hint">${esc(x.institution)} · ${esc(x.paymentMethod)} · 월 예상 ${money(x.monthlyAmount)}</div><div class="hint">승인: ${esc(x.approvedAt.slice(0,10))} · 향후 거래에 적용</div></div><button class="btn line tiny" onclick="removeRecurringRule20('${encodeURIComponent(x.key)}')">승인 해제</button></div>`).join('');
 const existingRows=registered.map((r,i)=>`<div class="rec20-row"><div style="min-width:0;flex:1"><b>${esc(r.name)}</b><div class="hint">${esc(r.institution)} · ${esc(r.paymentMethod)}</div><div class="hint">최근 거래: ${esc(r.last.date)} · ${r.months.length}개월에 지출 기록</div><details style="margin-top:7px"><summary>거래 내역 보기</summary><div class="hint">${r.rows.slice(0,12).map(x=>`${esc(x.date)} · ${money(x.amount)} · ${esc(x.institution)}`).join('<br>')}</div></details></div><b style="white-space:nowrap">${money(r.monthlyAmount)}</b></div>`).join('');
 const pendingRows=pending.map((c,i)=>`<div class="rec20-candidate"><div class="flex"><b>${esc(c.name)}</b><span class="chip">3개월 반복</span></div><div class="hint">결제수단: ${esc(c.institution)}${c.paymentMethod==='확인 필요'?'':' · '+esc(c.paymentMethod)}</div><div class="hint">예상 월 지출: <b>${money(c.average)}</b> ${c.stable?'(동일 금액)':'(3개월 평균)'}</div><table class="rec20-table"><thead><tr><th>사용월</th><th>실제 사용일</th><th>지출금액</th></tr></thead><tbody>${c.transactions.map((t,j)=>`<tr><td>${esc(c.months[j])}</td><td>${esc(t.date)}</td><td>${money(t.amount)}</td></tr>`).join('')}</tbody></table><p class="hint">승인 전까지 분류는 변경되지 않습니다. 승인 이후 입력하는 해당 거래부터 고정비로 분류되며, 과거 지출은 그대로 유지합니다.</p><div class="filters"><button class="btn" onclick="approveRecurring20('${encodeURIComponent(c.key)}')">고정비 등록 승인</button><button class="btn line" onclick="rejectRecurring20('${encodeURIComponent(c.key)}')">제외</button><button class="btn secondary" onclick="postponeRecurring20('${encodeURIComponent(c.key)}')">나중에 검토</button></div></div>`).join('');
 return `<div class="section"><h3>고정비 관리</h3><small>사용자 승인 기반 · 실제 지출월 기준</small></div><div class="panel"><div class="rec20-stats"><div><small>월 고정비 예산 목표</small><b>${money(data.budgets.fixed)}</b></div><div><small>최근 확인된 고정비 합계</small><b>${money(summary)}</b></div><div><small>반복 지출 승인 대기</small><b>${pending.length}건</b></div></div><p class="hint">최근 확인된 고정비 합계는 각 거래처의 가장 최근 거래월 금액을 합한 참고치입니다. 월별 실제 고정비 집계나 정기납부 약정액과 다를 수 있습니다.</p><div class="tabbar"><button class="btn ${tab==='existing'?'':'line'}" onclick="setRecurringSettingsTab20('existing')">기존 고정비 (${registered.length})</button><button class="btn ${tab==='pending'?'':'line'}" onclick="setRecurringSettingsTab20('pending')">반복 지출 확인 (${pending.length})</button><button class="btn ${tab==='approved'?'':'line'}" onclick="setRecurringSettingsTab20('approved')">승인한 항목 (${rules.length})</button></div>${tab==='existing'?(existingRows||'<div class="empty">등록된 고정비 거래가 없습니다.</div>'):tab==='pending'?(pendingRows||'<div class="empty">최근 3개월에 걸쳐 유사한 지출 패턴이 발견되지 않았습니다.</div>'):(ruleList||'<div class="empty">아직 승인한 반복 지출 항목이 없습니다.</div>')}</div>`;
}
function approveRecurring20(encoded){
 const key=decodeURIComponent(encoded),c=recurringCandidates20().find(c=>c.key===key);
 if(!c)return alert('후보가 변경되었거나 이미 처리되었습니다.');
 if(!confirm(`${c.name}\n최근 3개월 평균 ${money(c.average)}\n고정비로 등록하시겠습니까?\n\n※ 과거 거래는 변경하지 않고 앞으로 새로 입력하는 거래부터 적용됩니다.`))return;
 data.recurringRules20=data.recurringRules20||[];
 if(data.recurringRules20.some(r=>r.key===key))return;
 data.recurringRules20.push({key,name:c.name,institution:c.institution,paymentMethod:c.paymentMethod,monthlyAmount:c.average,category:'기타 고정비',approvedAt:new Date().toISOString()});
 data.recurringPrompted20=[...new Set([...(data.recurringPrompted20||[]),key])];
 eventLog('반복 지출 고정비 승인: '+c.name);persist();window.recurringSettingsTab20='approved';render();
}
function rejectRecurring20(encoded){const key=decodeURIComponent(encoded);if(!confirm('이 반복 지출 후보를 고정비 등록 대상에서 제외할까요?'))return;data.recurringRejected20=[...new Set([...(data.recurringRejected20||[]),key])];data.recurringPrompted20=[...new Set([...(data.recurringPrompted20||[]),key])];eventLog('반복 지출 고정비 제외');persist();render();}
function postponeRecurring20(encoded){const key=decodeURIComponent(encoded);data.recurringPrompted20=[...new Set([...(data.recurringPrompted20||[]),key])];persist();render();}
function removeRecurringRule20(encoded){const key=decodeURIComponent(encoded);if(!confirm('고정비 자동 분류 승인을 해제할까요? 기존 거래는 바뀌지 않습니다.'))return;data.recurringRules20=(data.recurringRules20||[]).filter(r=>r.key!==key);data.recurringRejected20=[...new Set([...(data.recurringRejected20||[]),key])];persist();render();}
function applyApprovedRecurring20(tx){
 if(!tx||tx.type!=='variable')return false;
 const key=recurringKey20(tx.description)+'|'+recurringKey20(tx.institution);
 const rule=(data.recurringRules20||[]).find(r=>r.key===key);
 if(!rule)return false;
 tx.type='fixed';tx.category=rule.category||'기타 고정비';tx.recurringRuleKey20=key;
 return true;
}
const saveTxBefore20=saveTransaction;
saveTransaction=function(e,id){
 // Explicit manual type choices take priority; new transactions only.
 if(!id && document.getElementById('ttype')?.value==='variable'){
  const description=document.getElementById('tdesc')?.value||document.querySelector('#txForm input[id*="desc"]')?.value||'';
  const institution=document.getElementById('tbank')?.value||document.getElementById('tinstitution')?.value||'';
  const key=recurringKey20(description)+'|'+recurringKey20(institution);
  if((data.recurringRules20||[]).some(r=>r.key===key)){
   document.getElementById('ttype').value='fixed';updateCat('기타 고정비');
  }
 }
 saveTxBefore20(e,id);
};
const commitCsvBefore20=commitCsv;
commitCsv=function(){
 const before=new Set(data.transactions.map(t=>t.id));commitCsvBefore20();
 let changed=false;
 for(const t of data.transactions)if(!before.has(t.id))changed=applyApprovedRecurring20(t)||changed;
 if(changed){persist();render();}
};
const settingsBefore20=enhancedSettings;
enhancedSettings=function(){
 const original=settingsBefore20();
 const marker='<div class="section"><h3>자동 분류 규칙</h3></div>';
 return original.includes(marker)?original.replace(marker,recurringSettings20()+marker):original+recurringSettings20();
};
// Live accounting explicitly relies on dates, never on legacy billing-month fields.
const reportMonthActual20=t=>actualMonth20(t);
// Do not redeclare the earlier const; equivalent lookup logic is already in use.
function recurringPop20(){
 const candidates=recurringCandidates20(),shown=new Set(data.recurringPrompted20||[]),fresh=candidates.filter(x=>!shown.has(x.key));
 if(!fresh.length||document.getElementById('modal').classList.contains('open'))return;
 data.recurringPrompted20=[...new Set([...(data.recurringPrompted20||[]),...fresh.map(x=>x.key)])];persist();
 openModal('반복 지출 발견',`<div class="stack" style="text-align:center"><div style="font-size:36px">🔔</div><h3>3개월간 반복되는 지출이 있습니다.</h3><p>확인해 주세요. 설정에서 확인해 주세요.</p><p class="hint">반복 지출 후보 ${fresh.length}건 · 아직 고정비로 등록되지 않았습니다.</p><button class="btn" onclick="closeModal();window.recurringSettingsTab20='pending';switchView('settings')">설정에서 확인하기</button><button class="btn line" onclick="closeModal()">나중에 확인</button></div>`);
}
// The popup is displayed once for newly found candidates. Pending entries remain
// available for explicit approval even after the notification is dismissed.
setTimeout(recurringPop20,120);


/* v21 — profile identity/bright pastels, fixed-expense aliases, transaction sorting.
   Persistent profile IDs, original descriptions, amounts, dates and source records are untouched. */
const V21_COLORS=[['연두','#D9FFC7'],['분홍','#FFD6EB'],['하늘','#D4F1FF'],['노랑','#FFF5B8'],['라벤더','#E8D9FF'],['민트','#CCFFF0'],['살구','#FFE6C7'],['코랄','#FFDAD5']];
function initV21(){
 if(!Array.isArray(data.profiles))data.profiles=[{id:'p1',name:'가족 공용',color:'#D9FFC7'}];
 let dirty=false;
 for(const p of data.profiles){
  if(!p.color){p.color=p.id==='p1'?'#D9FFC7':V21_COLORS[data.profiles.indexOf(p)%V21_COLORS.length][1];dirty=true;}
 }
 if(!data.fixedAliases21){data.fixedAliases21=[];dirty=true;}
 if(!data.profileMigrationV21){data.profileMigrationV21=true;dirty=true;}
 if(dirty)persist();
}
initV21();
function rgba21(hex,alpha=.42){const c=String(hex||'#D9FFC7').replace('#','');if(!/^[0-9A-Fa-f]{6}$/.test(c))return 'rgba(217,255,199,'+alpha+')';return 'rgba('+[0,2,4].map(i=>parseInt(c.slice(i,i+2),16)).join(',')+','+alpha+')'}
function profileObj21(id){return data.profiles.find(p=>p.id===id)||{id,name:'알 수 없음',color:'#D9FFC7'}}
function badge21(id){const p=profileObj21(id);return `<span class="profile-tag21" style="background:${rgba21(p.color,.7)};border-color:${rgba21(p.color,.96)}">${esc(p.name)}</span>`}
function aliasBase21(t){return recurringKey20(t.description)+'|'+recurringKey20(t.institution)+'|'+String(t.profileId||'p1')}
function aliasFor21(t){if(t.type!=='fixed')return '';const key=aliasBase21(t),list=data.fixedAliases21||[];return (list.find(a=>a.key===key&&a.amount!==null&&a.amount!==undefined&&Number(a.amount)===Number(t.amount))||list.find(a=>a.key===key&&(a.amount===null||a.amount===undefined)))?.alias||''}
function nameBlock21(t){const a=aliasFor21(t),original=esc(t.description||t.category||'내용 없음');return a?`<div class="tx-primary21">${esc(a)}</div><div class="tx-original21">${original}</div>`:`<div class="tx-primary21">${original}</div>`}
function displaySearch21(t){return [t.description,t.category,t.institution,profile(t.profileId),t.memo,aliasFor21(t)].some(x=>String(x||'').toLocaleLowerCase().includes(search.toLocaleLowerCase()))}
let transactionSort21='date',transactionDirection21='desc';
function sortTransactions21(rows){return rows.slice().sort((a,b)=>{let cmp=0;switch(transactionSort21){case 'amount':cmp=Number(a.amount||0)-Number(b.amount||0);break;case 'name':cmp=String(aliasFor21(a)||a.description||'').localeCompare(String(aliasFor21(b)||b.description||''),'ko');break;case 'profile':cmp=profile(a.profileId).localeCompare(profile(b.profileId),'ko');break;case 'institution':cmp=String(a.institution||'').localeCompare(String(b.institution||''),'ko');break;default:cmp=String(actualDayV16(a)).localeCompare(String(actualDayV16(b)));}
 return (transactionDirection21==='asc'?cmp:-cmp)||String(a.id).localeCompare(String(b.id));})}
function changeSort21(field,val){if(field==='field')transactionSort21=val;else transactionDirection21=val;const body=document.getElementById('transactionRows');if(body)body.innerHTML=transactionRows()}
transactionRows=function(){const rows=sortTransactions21(scopeRows(period()).filter(t=>!search||displaySearch21(t)));return rows.length?rows.map(t=>`<tr style="background:${rgba21(profileObj21(t.profileId).color,.33)}"><td>${esc(actualDayV16(t))}${t.sourceBillingMonth&&t.sourceBillingMonth!==actualDayV16(t).slice(0,7)?`<div class="muted">원본 청구 ${esc(t.sourceBillingMonth)}</div>`:''}</td><td>${nameBlock21(t)}</td><td><span class="tag ${t.type==='income'?'income-badge':exp(t)?'expense-badge':''}">${typen[t.type]||esc(t.type)}</span></td><td>${esc(t.category)}</td><td>${esc(t.institution||'-')}</td><td>${badge21(t.profileId)}</td><td class="amount ${t.type==='income'?'pos':exp(t)?'neg':''}">${t.type==='income'?'+':exp(t)?'−':''}${money(t.amount)}</td><td><button class="btn line tiny" onclick="openTransaction('${t.id}')">수정</button></td></tr>`).join(''):'<tr><td colspan="8" class="empty">해당 거래가 없습니다.</td></tr>'}
const transactionViewPre21=transactionView;
transactionView=function(){const h=transactionViewPre21();const sortControls=`<div class="filters sort21"><label>정렬 기준 <select class="control" onchange="changeSort21('field',this.value)">${[['date','거래일'],['amount','금액'],['name','항목명'],['profile','등록 프로필'],['institution','은행·카드']].map(([v,n])=>`<option value="${v}" ${transactionSort21===v?'selected':''}>${n}</option>`).join('')}</select></label><label>정렬 순서 <select class="control" onchange="changeSort21('direction',this.value)"><option value="desc" ${transactionDirection21==='desc'?'selected':''}>내림차순</option><option value="asc" ${transactionDirection21==='asc'?'selected':''}>오름차순</option></select></label></div>`;return h.replace('<div class="tablewrap"><table>',sortControls+'<div class="tablewrap"><table>').replace('내용·카테고리 검색','별명·원래 거래처·카테고리 검색')}
recentList=function(ts){return ts.length?ts.slice().sort((a,b)=>String(b.date).localeCompare(String(a.date))||String(b.id).localeCompare(String(a.id))).slice(0,7).map(t=>`<div class="listitem recent21" style="background:${rgba21(profileObj21(t.profileId).color,.32)}"><div class="detail">${nameBlock21(t)}<div class="sub">${esc(t.date)} · ${esc(t.category)} · ${badge21(t.profileId)}</div></div><div style="text-align:right"><div class="amount ${t.type==='income'?'pos':exp(t)?'neg':''}">${t.type==='income'?'+':exp(t)?'−':'↔'} ${money(t.amount)}</div><button class="btn tiny line" style="margin-top:6px" onclick="openTransaction('${t.id}')">수정</button></div></div>`).join(''):'<div class="empty">등록된 내역이 없습니다.</div>'}
const settingsViewPre21=settingsView;
settingsView=function(){let i=0;return settingsViewPre21().replace(/<span class="profilepill"><span class="swatch"><\/span>(.*?)<\/span>/g,(whole,n)=>{const p=data.profiles[i++];return p?`<span class="profilepill" style="background:${rgba21(p.color,.45)}"><span class="swatch" style="background:${esc(p.color)}"></span>${esc(p.name)}</span>`:whole})}
openProfile=function(id){const p=data.profiles.find(x=>x.id===id)||{name:'',color:V21_COLORS[data.profiles.length%V21_COLORS.length][1]};openModal(id?'프로필 수정':'프로필 추가',`<form class="stack" onsubmit="saveProfile21(event,'${id||''}')"><div><label>프로필 이름</label><input id="pname" class="control full" required maxlength="25" value="${esc(p.name)}"></div><div><label>밝은 파스텔 구분 색상</label><div class="color-grid21">${V21_COLORS.map(([label,color])=>`<label class="color-choice21"><input type="radio" name="profileColor21" value="${color}" ${p.color===color?'checked':''}><span class="color-dot21" style="background:${color}"></span><small>${label}</small></label>`).join('')}</div></div><p class="hint">이름이나 색상을 변경하면 이 프로필이 등록한 과거 거래까지 최신 설정으로 표시합니다. 거래 금액과 날짜는 변경하지 않습니다.</p><div class="flex">${id&&data.profiles.length>1?`<button type="button" class="btn danger" onclick="deleteProfile('${id}')">삭제</button>`:'<span></span>'}<button class="btn" type="submit">저장</button></div></form>`)};
function saveProfile21(e,id){e.preventDefault();const name=document.getElementById('pname')?.value.trim(),color=document.querySelector('input[name="profileColor21"]:checked')?.value;if(!name||!V21_COLORS.some(x=>x[1]===color))return alert('이름과 색상을 선택해 주세요.');if(id){const p=data.profiles.find(x=>x.id===id);if(!p)return;p.name=name;p.color=color;}else{data.profiles.push({id:uid(),name,color})}persist();closeModal();render()}
function aliasGroups21(){const groups=new Map();for(const t of data.transactions.filter(t=>t.type==='fixed')){const key=aliasBase21(t);if(!groups.has(key))groups.set(key,[]);groups.get(key).push(t)}return [...groups].map(([key,rows])=>({key,rows:rows.sort((a,b)=>String(b.date).localeCompare(String(a.date))),source:rows[0]})).sort((a,b)=>String(a.source.description).localeCompare(String(b.source.description),'ko'))}
function openFixedAlias21(groupIdx){const g=aliasGroups21()[groupIdx];if(!g)return;const available=[...new Set(g.rows.map(t=>Number(t.amount)))].sort((a,b)=>b-a);const existing=data.fixedAliases21.find(x=>x.key===g.key&&(x.amount===null||x.amount===undefined))||data.fixedAliases21.find(x=>x.key===g.key);openModal('고정비 별명 설정',`<form class="stack" onsubmit="saveFixedAlias21(event,'${encodeURIComponent(g.key)}')"><div><label>원래 거래처명 (원본 유지)</label><div class="control full" style="background:#f7faf8">${esc(g.source.description)}</div></div><div><label>구분 프로필</label><div>${badge21(g.source.profileId)}</div></div><div><label>은행·카드</label><div>${esc(g.source.institution||'미확인')}</div></div><div><label>표시할 별명</label><input id="fixedAliasInput21" maxlength="70" class="control full" placeholder="예: 가족 A 휴대폰 요금" value="${esc(existing?.alias||'')}"></div><div><label>이 별명을 적용할 거래</label><select id="fixedAliasAmount21" class="control full"><option value="all" ${existing?.amount==null?'selected':''}>같은 원래 거래처 + 결제수단 + 프로필 (금액 변동 포함)</option>${available.map(a=>`<option value="${a}" ${existing?.amount===a?'selected':''}>${money(a)}인 거래만</option>`).join('')}</select><p class="hint">한 프로필이 동일 결제처로 가족 여러 명의 요금을 납부하는 경우, 금액별로 구분하거나 거래별 고정비 연결을 확인해 주세요.</p></div><p class="hint">별명은 원래 거래처명 위에 크게 표시됩니다. 별명을 비우고 저장하면 해당 연결의 별명을 삭제합니다.</p><button class="btn" type="submit">별명 저장</button></form>`)}
function saveFixedAlias21(e,encoded){e.preventDefault();const key=decodeURIComponent(encoded),alias=document.getElementById('fixedAliasInput21').value.trim(),v=document.getElementById('fixedAliasAmount21').value,amount=v==='all'?null:Number(v);data.fixedAliases21=(data.fixedAliases21||[]).filter(a=>!(a.key===key&&a.amount===amount));if(alias)data.fixedAliases21.push({key,amount,alias});persist();closeModal();render()}
function fixedAliasPanel21(){const groups=aliasGroups21();return `<div class="section"><h3>고정비 별명 관리</h3><small>원본 거래처명 보존 · 전체 화면 연동</small></div><div class="panel"><p class="hint">아래 항목별로 별명을 설정할 수 있습니다. 같은 통신사를 쓰더라도 등록 프로필과 결제수단으로 연결합니다. 별명 변경은 과거 거래에도 표시되지만 실제 원본 거래명·금액은 변경하지 않습니다.</p>${groups.length?groups.map((g,i)=>{const display=aliasFor21(g.source);return `<div class="listitem"><div class="detail"><div class="name">${display?esc(display):esc(g.source.description)}</div>${display?`<div class="tx-original21">${esc(g.source.description)}</div>`:''}<div class="sub">${badge21(g.source.profileId)} · ${esc(g.source.institution||'미확인')} · 최근 ${money(g.source.amount)}</div></div><button class="btn line tiny" onclick="openFixedAlias21(${i})">별명 ${display?'수정':'설정'}</button></div>`}).join(''):'<div class="empty">고정비 거래가 아직 없습니다.</div>'}</div>`}
const recurringSettingsBefore21=recurringSettings20;
recurringSettings20=function(){return recurringSettingsBefore21()+fixedAliasPanel21()};
const renderPre21=render;
render=function(){if(!data.profileMigrationV21||!Array.isArray(data.fixedAliases21)||data.profiles.some(p=>!p.color))initV21();return renderPre21()};


// Profiles and card entries are created by the user; no personal seed is embedded.

/* v23 — quick edit ledger title from the brand heading; shared with existing settings field. */
function openTitleEditor23(){
  openModal('가계부 제목 변경',`<form class="stack" onsubmit="saveTitleEditor23(event)">
    <div><label for="titleInput23">가계부 이름</label><input id="titleInput23" class="control full" maxlength="40" required value="${esc(data.title||'우리집 가계부')}" placeholder="가계부 제목" autocomplete="off"></div>
    <p class="hint">변경한 이름은 모든 메뉴의 제목과 브라우저 탭에 적용됩니다. 기존 거래·가족 프로필·예산은 바뀌지 않습니다.</p>
    <div class="filters"><button class="btn" type="submit">저장</button><button class="btn line" type="button" onclick="closeModal()">취소</button></div>
  </form>`);
  document.getElementById('titleInput23')?.focus();
}
function saveTitleEditor23(event){
  event.preventDefault();
  const name=document.getElementById('titleInput23')?.value.trim();
  if(!name){alert('가계부 제목을 입력해 주세요.');return;}
  const previous=data.title;
  data.title=name;
  if(!persist()){data.title=previous;return;}
  closeModal();render();
}

render();
