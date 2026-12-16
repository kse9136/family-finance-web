/* v1.5.4 — guarded repair for the 8 previously approved December transactions.
   No automatic mutation; never reassign owned transactions or touch amounts.
*/
(function(){
'use strict';
let busy=false,message='';
const tr=()=>window.cloudV37Transport;
const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const session=()=>{const s=tr()?.status?.();if(!s?.ready||!s.userId||!s.householdId)throw Error('가족 계정으로 다시 로그인해 주세요.');return {user:s.userId,household:s.householdId};};
const verify=s=>{const now=session();if(s.user!==now.user||s.household!==now.household)throw Error('로그인 계정이 변경되어 작업을 중단했습니다.');};
async function load(){
 const s=session();
 const names=await window.cloudV12MemberNames();verify(s);
 const owners=Object.entries(names).filter(([,name])=>String(name).trim()==='시응');
 if(owners.length!==1)throw Error('시응 가족 계정을 하나만 찾을 수 있어야 합니다.');
 const owner=owners[0][0];
 const [ledger,attributions]=await Promise.all([tr().ledgerAll(),tr().query('family_personal_attributions','*',{limit:10000})]);verify(s);
 const result=await window.V154Core.ownerRepairEligibility(ledger,attributions,owner);
 return {...result,owner,session:s};
}
function setMessage(text){message=text;const el=document.getElementById('v154OwnerResult');if(el)el.textContent=text;}
window.v154RepairApprovedOwner=async()=>{
 if(busy)return;busy=true;const button=document.getElementById('v154OwnerButton');if(button)button.disabled=true;
 let succeeded=0;
 try{
  const first=await load();
  if(!first.ok){setMessage(first.reason);return;}
  if(!confirm(`확정하신 8건 중 아직 연결되지 않은 ${first.rows.length}건을 시응으로 연결할까요? 기존 금액은 바뀌지 않습니다.`))return;
  // Re-read immediately before writing. If anyone added or assigned an entry, abort.
  const latest=await load();
  if(!latest.ok || latest.owner!==first.owner || latest.rows.some((r,i)=>!first.rows.some(x=>x.id===r.id)))throw Error('거래가 변경되었습니다. 다시 확인한 후 실행해 주세요.');
  for(const row of latest.rows){
   verify(latest.session);
   // Confirm this exact row is still unassigned before the write.
   const assigned=await tr().query('family_personal_attributions','*',{limit:10000});verify(latest.session);
   if(assigned.some(x=>x.item_kind==='ledger'&&x.item_id===row.id))continue;
   try{await tr().insert('family_personal_attributions',{item_kind:'ledger',item_id:row.id,owner_user_id:latest.owner});succeeded++;}
   catch(err){throw Error('일부 거래 연결에 실패했습니다: '+err.message);}
  }
  setMessage('시응 소유자 연결 '+succeeded+'건 완료. 이 화면을 다시 열면 개인별 금액에 반영됩니다.');
  try{await window.financeV13PersonalReload?.();}catch(_){/* even if refresh fails the insert result is preserved */}
 }catch(err){setMessage('소유자 연결 확인: '+err.message+(succeeded?' · 이미 성공한 '+succeeded+'건은 유지됩니다. 다시 실행하지 말고 결과를 확인해 주세요.':''));}
 finally{busy=false;if(button)button.disabled=false;}
};
function addPanel(){
 if(typeof view==='undefined'||view!=='personalV13'||!tr()?.status?.().ready)return;
 const main=document.getElementById('main');if(!main||main.querySelector('#v154OwnerPanel'))return;
 const panel=document.createElement('section');panel.id='v154OwnerPanel';panel.className='panel';panel.style.margin='12px 0';
 panel.innerHTML='<h3>확정된 예전 거래 연결</h3><p class="hint">확인해 주신 2026년 12월 거래 8건만 시응으로 연결합니다. 다른 가족의 거래와 금액은 변경하지 않습니다. 이미 연결했다면 다시 저장하지 않습니다.</p><button type="button" id="v154OwnerButton" class="btn line" onclick="v154RepairApprovedOwner()">확정한 8건 시응으로 연결</button><p id="v154OwnerResult" class="hint" role="status">'+esc(message)+'</p>';
 const legacy=main.querySelector('#v143Legacy');if(legacy)legacy.replaceWith(panel);else main.appendChild(panel);
}
let queued=false;
const main=document.getElementById('main');
if(main){const observer=new MutationObserver(()=>{if(queued)return;queued=true;Promise.resolve().then(()=>{queued=false;addPanel();});});observer.observe(main,{childList:true,subtree:false});}
addPanel();
})();
