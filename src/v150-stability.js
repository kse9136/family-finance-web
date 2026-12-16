/* 우리집 가계부 v1.5.0 — read-only consistency check and card cashflow visibility.
 * Never fabricates a bank debit, changes ledger totals, or auto-assigns ownership.
 * Designed to degrade safely if cloud data is unavailable. */
(function(){
 'use strict';
 const clean = v => String(v??'').trim();
 const safe = v => clean(v).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const sum = a => a.reduce((t,r)=>t+(Number(r.amount)||0),0);
 const won = n => Math.round(Number(n)||0).toLocaleString('ko-KR')+'원';
 const monthAfter = m => {const x=/^(\d{4})-(\d{2})$/.exec(m);if(!x)return '';const d=new Date(+x[1],+x[2],1);return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}`;};
 const credit = /(?:신용|롯데카드|현대카드|하나카드|신한카드|국민카드|KB카드|삼성카드|우리카드|농협카드|비씨카드|BC카드)/i;
 const settlement = /(?:카드대금|카드결제|결제대금|카드출금|청구금액|신용카드대금|카드사용대금|자동이체.*카드)/i;
 const reversal = /(?:승인취소|가승인|취소|환불|반품|정산)/i;
 function classify(rows,m){
  const current=rows.filter(r=>clean(r.transaction_date).slice(0,7)===m);
  const actual=current.filter(r=>r.entry_type==='expense'&&settlement.test(clean(r.description)));
  const charges=current.filter(r=>r.entry_type==='expense'&&credit.test(clean(r.payment_method))&&!settlement.test(clean(r.description))&&!reversal.test(clean(r.description)));
  return {actual,charges,income:sum(current.filter(r=>r.entry_type==='income')),expense:sum(current.filter(r=>r.entry_type==='expense'))};
 }
 function snapshot(){const x=window.cloudV30Snapshot?.();return x?.authenticated&&!x.truncated?x:null;}
 // The card editor currently has a separate event table. A missing row here does NOT prove zero card bills.
 let readKey='', data=null, busy=false, lastError='';
 async function load(m,force=false){
  const snap=snapshot();if(!snap)return null;
  const uid=window.cloudV37Transport?.status?.().userId||window.cloudV313ImportTransport?.status?.().userId||'';
  const key=[snap.householdId,uid,m,snap.entries.length].join('|');
  if(!force&&readKey===key&&data)return data;
  const transport=window.cloudV37Transport;
  if(!transport?.status?.().ready)return null;
  const household=snap.householdId;
  const [ledger,cards,owners] = await Promise.all([
    transport.ledgerAll(),
    transport.query('family_card_events','*',{limit:10000}),
    transport.query('family_personal_attributions','*',{limit:10000})
  ]);
  if(!snapshot()||snapshot().householdId!==household)throw Error('로그인 계정이 변경되었습니다.');
  const byMonth=classify(ledger,m);const next=monthAfter(m);
  const paid=cards.filter(r=>r.event_kind==='payment'&&clean(r.event_date).slice(0,7)===m);
  const due=cards.filter(r=>r.event_kind==='charge'&&clean(r.due_date).slice(0,7)===next);
  const ownerRows=owners.filter(r=>r.item_kind==='ledger');
  data={ledger,cards,owners,byMonth,paid,due,next,month:m,unassigned:ledger.filter(r=>!ownerRows.some(o=>String(o.item_id)===String(r.id))),total:ledger.length};
  readKey=key;return data;
 }
 function cardPanel(m,info){
   const figures=info.byMonth;
   const settlementTotal=sum(figures.actual),recordedPaid=sum(info.paid),recordedDue=sum(info.due),nextUse=classify(info.ledger,m);
   const showActual=info.paid.length>0||figures.actual.length>0;
   const known=info.paid.length?recordedPaid:settlementTotal;
   let explanation='';
   if(!showActual)explanation='카드대금 출금 기록을 찾지 못했습니다. 실제 출금이 없었다는 뜻은 아닙니다.';
   else if(info.paid.length&&figures.actual.length)explanation='카드 관리 기록과 은행 원장에서 출금 후보가 모두 발견됐습니다. 중복 합산하지 않습니다.';
   else if(figures.actual.length)explanation='수입·지출에 기록된 카드대금 출금 후보입니다. 실제 은행 출금과 대조가 필요합니다.';
   else explanation='카드 관리에 확인하여 입력한 출금 기록 기준입니다.';
   const est= sum(nextUse.charges);
   const warning=info.due.length?'확인된 결제 예정 기록':'청구 확정액이 없어 이번 달 카드 사용액을 참고값으로만 보여줍니다.';
   return `<section class="panel v150-card-summary" id="v150CardSummary" aria-label="카드 결제 확인" style="margin:12px 0"><h3>카드대금 확인</h3><div class="v150-summary-grid"><div class="v150-summary-cell"><div class="hint">${safe(m)} 실제 출금</div><strong>${showActual?won(known):'확인 필요'}</strong><p class="hint">${safe(explanation)}</p></div><div class="v150-summary-cell"><div class="hint">${safe(info.next)} 카드 결제 예정</div><strong>${info.due.length?won(recordedDue):'청구 확인 필요'}</strong><p class="hint">${safe(warning)}</p></div></div><div class="hint" style="margin-top:10px">${safe(m)} 카드 사용 참고 금액: ${won(est)} (${nextUse.charges.length}건). 전체 신용카드 청구액은 아니며 결제일·할부·취소에 따라 달라질 수 있습니다.</div><p class="hint">은행 출금과 카드 사용 내역은 두 번 합산하지 않습니다. 아직 연결되지 않은 결제는 0원으로 확정하지 않습니다.</p></section>`;
 }
 function changeEmptyZero(info){
  const cards=[...document.querySelectorAll('#main .grid4 .metric')];
  if(cards.length<2)return;
  const noActual=info.paid.length===0, noDue=info.due.length===0;
  if(noActual){const amount=cards[0].querySelector('.v');if(amount&&amount.textContent.trim()==='0원')amount.textContent='확인 필요';}
  if(noDue){const amount=cards[1].querySelector('.v');if(amount&&amount.textContent.trim()==='0원')amount.textContent='청구 확인 필요';}
 }
 // Refresh the comparison after the user explicitly refreshes card records.
 const priorRefresh=window.cloudV31Refresh;
 if(typeof priorRefresh==='function')window.cloudV31Refresh=async function(...args){
   const result=await priorRefresh(...args);
   readKey='';data=null;
   await window.v150CardRefresh(true);
   return result;
 };
 window.v150CardMonth=m=>/^(20\d{2})-(0[1-9]|1[0-2])$/.test(m)?m:'';
 window.v150CardRefresh=async(force=false)=>{
   if(view!=='cloudCardV31'||busy)return;
   const date=document.querySelector('#main input[aria-label="조회 월"]')?.value;
   const m=window.v150CardMonth(date);if(!m)return;
   busy=true;
   try{
    const info=await load(m,force);if(!info||view!=='cloudCardV31')return;
    const current=document.querySelector('#main input[aria-label="조회 월"]')?.value;
    if(current!==m)return;
    document.getElementById('v150CardSummary')?.remove();
    const wrapper=document.createElement('div');wrapper.innerHTML=cardPanel(m,info);
    const near=document.querySelector('#main .grid4');if(near)near.parentNode.insertBefore(wrapper.firstElementChild,near);
    changeEmptyZero(info);lastError='';
   }catch(e){lastError=e.message;console.warn('v1.5 card check:',e.message);
     const near=document.querySelector('#main .grid4');if(near&&!document.getElementById('v150CardError')){
       const el=document.createElement('p');el.id='v150CardError';el.className='notice';el.textContent='카드 금액을 확인하지 못했습니다. 0원으로 확정하지 마세요. 새로고침하여 다시 확인해 주세요.';near.parentNode.insertBefore(el,near);
     }
   }finally{busy=false;}
 };
 // Navigation and card month changes both redraw. Observe only the active card view; no server writes.
 let queued=false;
 const observer=new MutationObserver(()=>{
  if(queued||view!=='cloudCardV31'||document.getElementById('v150CardSummary'))return;
  if(!document.querySelector('#main .grid4'))return;
  queued=true;Promise.resolve().then(()=>{queued=false;window.v150CardRefresh();});
 });
 const main=document.getElementById('main');if(main)observer.observe(main,{childList:true,subtree:true});
 // Simple, read-only personal-vs-family reconciliation. Never assigns a person automatically.
 window.v150CheckTotals=async()=>{
  if(busy)return;const snap=snapshot();if(!snap)return alert('가족 자료를 먼저 불러와 주세요.');
  const chosen=document.getElementById('v150CheckMonth')?.value||new Date().toISOString().slice(0,7);
  const result=document.getElementById('v150CheckResult');if(result)result.textContent='거래를 확인하는 중입니다.';
  try{const info=await load(chosen,true),own=new Set(info.owners.filter(o=>o.item_kind==='ledger').map(o=>String(o.item_id)));
    const m=classify(info.ledger,chosen),un=info.ledger.filter(r=>clean(r.transaction_date).slice(0,7)===chosen&&!own.has(String(r.id)));
    if(result)result.textContent=`가족 수입 ${won(m.income)} / 가족 지출 ${won(m.expense)} · 소유자가 정해지지 않은 거래 ${un.length}건 (수입 ${won(sum(un.filter(r=>r.entry_type==='income')))}, 지출 ${won(sum(un.filter(r=>r.entry_type==='expense')))}). 내 금융현황 차이는 다른 가족에게 연결된 거래도 확인해야 합니다.`;
  }catch(e){if(result)result.textContent='금액 비교에 실패했습니다: '+e.message;}
 };
 function auditWidget(){if(view!=='personalV13'||!snapshot())return;const root=document.querySelector('#main .v13stack');if(!root||root.querySelector('#v150Totals'))return;
 const month=document.querySelector('#main input[type=month]')?.value||new Date().toISOString().slice(0,7);
 const el=document.createElement('section');el.className='panel';el.id='v150Totals';el.innerHTML=`<h3>가족 금액과 비교하기</h3><p class="hint">숫자가 다르면 소유자가 정해지지 않은 거래가 있는지 확인할 수 있습니다. 데이터를 변경하지 않습니다.</p><div class="flex" style="gap:8px;flex-wrap:wrap"><input id="v150CheckMonth" class="control" type="month" value="${safe(month)}"><button type="button" class="btn line" onclick="v150CheckTotals()">금액 비교</button></div><p class="hint" id="v150CheckResult" role="status"></p>`;
 root.insertBefore(el,root.children[2]||null);
 }
 const oldDraw=window.financeV13PersonalDraw;
 if(typeof oldDraw==='function')window.financeV13PersonalDraw=function(){oldDraw();auditWidget();};
 window.V150Test={classify,monthAfter,cardPanel};
})();
