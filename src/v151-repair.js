/* v1.5.1. Read-only reconciliation + guarded, additive same-family Excel backup restore.
   No automatic writes, no overwrite/deletes, no card debit fabrication. */
(function(){
'use strict';
const C=window.V151DataCore;
const T=()=>window.cloudV37Transport;
const auth=()=>T()?.status?.().ready===true;
const won=n=>Number(n||0).toLocaleString('ko-KR')+'원';
const escText=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
let restoreFile=null, restorePlan=null, busy=false, auditBusy=false, restoreMessage='';
const captured=()=>{const s=T()?.status?.();if(!s?.ready)throw Error('가족 로그인이 필요합니다.');return {household:s.householdId,user:s.userId};};
const same=s=>{const current=captured();if(current.household!==s.household||current.user!==s.user)throw Error('가족 계정이 바뀌었습니다. 작업을 중단합니다.');};
const tables=C.TABLES;
async function readAll(s){const result={};for(const [table] of tables){same(s);result[table]=table==='ledger_entries'?await T().ledgerAll():await T().query(table,'*',{limit:10000});same(s);}return result;}
function setMessage(text){restoreMessage=text;const target=document.getElementById('v151RestoreStatus');if(target)target.textContent=text;}
function panel(){return `<section class="panel" id="v151RestorePanel" style="margin-top:14px">
 <h3>엑셀 백업 복원하기</h3>
 <p class="hint">우리집 가계부에서 저장한 백업 엑셀만 사용할 수 있습니다. 먼저 현재 서버에 없는 자료를 확인합니다. <b>이미 저장된 자료는 덮어쓰거나 삭제하지 않습니다.</b></p>
 <input aria-label="복원할 전체 백업 엑셀" class="control full" type="file" accept=".xlsx" onchange="v151PreviewRestore(this)" ${busy?'disabled':''}>
 <div id="v151RestoreStatus" class="notice" role="status" style="margin-top:9px">${escText(restoreMessage||'파일을 선택하면 복원할 자료를 먼저 비교합니다.')}</div>
 <button type="button" id="v151RestoreApply" class="btn" onclick="v151ApplyRestore()" ${restorePlan?.totalMissing&&!busy?'':'disabled'}>없는 자료만 복원하기${restorePlan?.totalMissing?' ('+restorePlan.totalMissing+'건)':''}</button>
 <p class="hint">복원 중 인터넷이 끊겨도 다시 비교하면 이미 저장한 자료를 건너뜁니다. 금액·소유자 등 기존 기록과 다른 내용은 자동으로 덮어쓰지 않습니다.</p>
 </section>`;}
function showBackupPanel(){if(!auth()||view!=='cloudBridgeV30')return;const main=document.getElementById('main');if(!main||main.querySelector('#v151RestorePanel'))return;main.insertAdjacentHTML('beforeend',panel());}
window.v151PreviewRestore=async input=>{
 if(busy)return;restoreFile=null;restorePlan=null;
 const file=input?.files?.[0];if(!file)return;
 if(file.size>30*1024*1024){setMessage('파일이 30MB를 초과합니다.');return;}
 busy=true;setMessage('백업 파일과 현재 가계부를 비교하는 중입니다.');
 try{
  const session=captured();let XLSX=window.XLSX;
  if(!XLSX){XLSX=await new Promise((resolve,reject)=>{const s=document.createElement('script');s.src='https://cdn.sheetjs.com/xlsx-0.20.3/package/dist/xlsx.full.min.js';s.onload=()=>window.XLSX?resolve(window.XLSX):reject(Error('엑셀 기능을 열 수 없습니다.'));s.onerror=()=>reject(Error('인터넷 연결을 확인해 주세요.'));document.head.appendChild(s);});}
  if(file.size===0)throw Error('파일이 비어 있습니다.');
  const book=XLSX.read(await file.arrayBuffer(),{type:'array'});
  const parsed=C.parseWorkbook(XLSX,book,session.household);
  const current=await readAll(session);same(session);
  const plan=C.planRestore(parsed,current);
  if(plan.conflicts?.length)throw Error('기존 기록과 내용이 다른 동일 ID '+plan.conflicts.length+'건이 있습니다. 현재 서버 데이터는 변경하지 않고 복원을 중단합니다.');
  restoreFile={parsed,session};restorePlan=plan;
  setMessage('복원 미리보기 — 파일에 있는 기록 '+(plan.totalMissing+plan.totalExisting+plan.totalSuspected)+'건 / 이미 저장된 기록 '+plan.totalExisting+'건 / 중복 의심 보류 '+plan.totalSuspected+'건 / 추가 가능한 기록 '+plan.totalMissing+'건. '+parsed.counts.filter(x=>plan.missing[x.table].length).map(x=>x.label+' '+plan.missing[x.table].length+'건').join(' · ')+(plan.totalMissing?' · 복원 전 확인이 필요합니다.':' · 새로 추가할 기록이 없습니다.'));
 }catch(e){restoreFile=null;restorePlan=null;setMessage('복원 파일 확인 실패: '+e.message);}
 finally{busy=false;const apply=document.getElementById('v151RestoreApply');if(apply){apply.disabled=!restorePlan?.totalMissing;apply.textContent='없는 자료만 복원하기'+(restorePlan?.totalMissing?' ('+restorePlan.totalMissing+'건)':'');}}
};
window.v151ApplyRestore=async()=>{
 if(busy||!restoreFile||!restorePlan?.totalMissing)return;
 const {parsed,session}=restoreFile;
 try{same(session);}catch(e){return setMessage(e.message);}
 // A backup is not an authority to replace live edits. Only add IDs that are missing *now*.
 if(!confirm('현재 서버에 없는 '+restorePlan.totalMissing+'건만 추가합니다. 기존 기록은 변경하거나 삭제하지 않습니다. 계속할까요?'))return;
 const answer=prompt('안전 확인: 복원을 진행하려면 아래 칸에 복원이라고 입력해 주세요.');
 if(answer!=='복원')return;
 busy=true;let written=0,failed=0,reason='';const created=[];
 try{
  const now=await readAll(session);same(session);const plan=C.planRestore(parsed,now);
  if(plan.conflicts?.length)throw Error('동일 거래 ID에 서로 다른 내용이 '+plan.conflicts.length+'건 발견되어 복원을 중단했습니다.');
  if(plan.totalMissing===0){setMessage('이미 모든 거래가 저장되어 있습니다. 추가할 자료가 없습니다.');return;}
  // Resolve ownership foreign-key dependencies and avoid falsely succeeding on partial failure.
  for(const [table] of tables){
   for(const row of plan.missing[table]){
    same(session);
    try{
     const payload={...row};delete payload.household_id;delete payload.created_by;
     // Database-generated timestamps may not be writable. Original IDs and owner links are retained.
     delete payload.created_at;delete payload.updated_at;
     await T().insert(table,payload);
     created.push({table,id:table==='family_recurring_decisions'?payload.candidate_key:payload.id});
     written++;setMessage('복원 중: '+written+'건 저장했습니다. 페이지를 닫지 마세요.');
    }catch(e){
     failed++;reason=table+' 복원에 실패했습니다: '+e.message;
     // Stop on first error; retry uses ID-based comparison to skip already inserted rows.
     throw Error(reason);
    }
   }
  }
  setMessage('완료: '+written+'건 추가, 기존 기록 '+plan.totalExisting+'건 유지, 중복 의심 '+plan.totalSuspected+'건 보류. 가족 화면을 새로고침해 주세요.');
 }catch(e){
  let rolled=0,rollbackFailed=0;
  // Best effort cleanup in reverse table/foreign-key dependency order.
  for(const item of created.reverse()){try{same(session);await T().remove(item.table,item.id);rolled++;}catch(err){rollbackFailed++;console.warn('복원 롤백 실패',item.table,err.message);}}
  setMessage('복원 중단: '+e.message+'. 이번 작업에서 추가된 '+written+'건 중 '+rolled+'건 취소'+(rollbackFailed?' / '+rollbackFailed+'건은 취소 실패하여 서버 확인 필요':' 완료')+'. 다시 시도할 때 현재 서버와 새로 비교합니다.');
 }
 finally{busy=false;restoreFile=null;restorePlan=null;const btn=document.getElementById('v151RestoreApply');if(btn)btn.disabled=true;
  try{await window.cloudV30RefreshForViews?.();}catch(e){console.warn('복원 뒤 새로고침:',e.message);}
 }
};
window.v151CheckOwner=async()=>{
 if(auditBusy)return;const output=document.getElementById('v151AuditResult');const month=document.getElementById('v151AuditMonth')?.value;
 if(!/^\d{4}-(0[1-9]|1[0-2])$/.test(month||''))return;
 auditBusy=true;if(output)output.textContent='실제 거래와 소유자 정보를 비교하는 중입니다.';
 try{const s=captured();const [ledger,owners]=await Promise.all([T().ledgerAll(),T().query('family_personal_attributions','*',{limit:10000})]);same(s);
  const result=C.reconcileOwner(ledger,owners,month,s.user);
  if(output)output.textContent=`${month} 가족 수입 ${won(result.family.income)} · 지출 ${won(result.family.expense)} / 내 수입 ${won(result.personal.income)} · 지출 ${won(result.personal.expense)} / 소유자 미지정 ${result.unknown.count}건 (수입 ${won(result.unknown.income)}, 지출 ${won(result.unknown.expense)}) / 다른 가족 소유 ${result.others.count}건 (수입 ${won(result.others.income)}, 지출 ${won(result.others.expense)}). ${result.conflicts?'소유자가 충돌하는 거래 '+result.conflicts+'건도 확인하세요.':'거래 합계 구분은 일치합니다.'}`;
 }catch(e){if(output)output.textContent='검산 실패: '+e.message;}finally{auditBusy=false;}
};
function ownerPanel(){if(!auth()||view!=='personalV13')return;const main=document.getElementById('main');if(!main||main.querySelector('#v151Audit'))return;
 const m=document.querySelector('#main input[type=month]')?.value||new Date().toISOString().slice(0,7);
 main.insertAdjacentHTML('beforeend',`<section class="panel" id="v151Audit" style="margin-top:14px"><h3>가족 금액과 내 금액 비교</h3><p class="hint">서버에 저장된 전체 거래를 읽어 누가 사용했는지 확인합니다. 데이터를 변경하지 않습니다.</p><div class="flex"><input class="control" type="month" id="v151AuditMonth" value="${escText(m)}"><button type="button" class="btn line" onclick="v151CheckOwner()">비교하기</button></div><p id="v151AuditResult" class="hint" role="status"></p></section>`);
}
function cardPanel(){if(!auth()||view!=='cloudCardV31')return;const main=document.getElementById('main');if(!main||main.querySelector('#v151SafeCard'))return;
 const node=document.createElement('section');node.id='v151SafeCard';node.className='panel';node.innerHTML='<h3>은행 출금과 카드 사용 구분</h3><div class="hint" id="v151CardResult">자료를 확인하는 중입니다.</div>';
 main.append(node);
 Promise.resolve().then(async()=>{
  const month=document.querySelector('#main input[aria-label="조회 월"]')?.value;if(!/^\d{4}-\d{2}$/.test(month||''))return;
  const target=document.getElementById('v151CardResult');
  try{const s=captured();const [ledger,cards]=await Promise.all([T().ledgerAll(),T().query('family_card_events','*',{limit:10000})]);same(s);
   const v=C.cardCashflow(ledger,cards,month);
   if(target)target.textContent=`은행 원장의 카드대금 출금 후보: ${v.actualBank.length}건 / ${won(v.bankCandidateTotal)} (실제 출금 확인 필요). 별도 카드대금 출금 기록: ${v.confirmed.length}건 / ${won(v.confirmedTotal)}. ${v.nextMonth} 카드 결제 예정 등록: ${v.due.length}건 / ${v.dueState==='missing'?'자료 없음':won(v.dueTotal)}. ${month} 카드 사용 참고액: ${won(v.referenceTotal)}. 서로 다른 출처의 금액은 합산하지 않습니다.`;
  }catch(e){if(target)target.textContent='출금 자료를 확인하지 못했습니다: '+e.message;}
 });
}
let queued=false;
const observer=new MutationObserver(()=>{if(queued)return;queued=true;Promise.resolve().then(()=>{queued=false;showBackupPanel();ownerPanel();cardPanel();});});
const main=document.getElementById('main');if(main)observer.observe(main,{childList:true,subtree:false});
window.V151RepairTest={panel,ownerPanel};
showBackupPanel();ownerPanel();cardPanel();
})();
