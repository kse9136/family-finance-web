/* v39 - unified seven-section navigation and non-destructive thousand separators. */
(function(){
'use strict';
const moneyPattern=/^(amount|balance|monthly_amount|income_target|fixed_target|living_target|saving_target|expected_amount|payment|principal|interest|monthly|total|price)$/i;
const moneyIds=/^(tamount|sbalance|smonthly|damount|dpayment|int_monthly|cloudAmount|int_balance|int_amount|hist_principal_\d+|hist_interest_\d+|ramt\d+)$/i;
const toDigits=s=>String(s??'').replace(/[^0-9]/g,'');
const comma=s=>toDigits(s).replace(/\B(?=(\d{3})+(?!\d))/g,',');
function isMoney(el){if(el.tagName!=='INPUT'||el.type!=='number'||el.dataset.moneyDone)return false;
  const name=el.name||'',id=el.id||'';
  return moneyPattern.test(name)||moneyIds.test(id)||/amount|balance|target|principal|interest|payment/i.test(name)||/원금|금액|잔액|납입액|상환액|수입 목표|생활비 목표|저축 목표|고정비 목표|출금액/.test(el.closest('label')?.textContent||'');
}
function apply(el){if(!isMoney(el))return;const value=el.value;el.dataset.moneyDone='1';el.type='text';el.inputMode='numeric';el.setAttribute('pattern','[0-9,]*');el.autocomplete='off';el.value=comma(value);
  el.addEventListener('input',()=>{const pos=el.selectionStart??el.value.length;const before=toDigits(el.value.slice(0,pos)).length;el.value=comma(el.value);let p=0,count=0;while(p<el.value.length&&count<before){if(/\d/.test(el.value[p]))count++;p++;}el.setSelectionRange(p,p);});
}
function scan(root){if(root.nodeType!==1)return;if(root.matches?.('input'))apply(root);root.querySelectorAll?.('input[type="number"]').forEach(apply);}
// Resolve global form values before existing submit handlers parse Number(...) and FormData.
document.addEventListener('submit',e=>{e.target.querySelectorAll('input[data-money-done]').forEach(el=>{el.value=toDigits(el.value);});},true);
// For click-only legacy forms reading input.value, normalize on capture and restore display after synchronous click.
document.addEventListener('click',e=>{const btn=e.target.closest('button');if(!btn||btn.type==='submit'||btn.form||!/(저장|등록|적용)/.test(btn.textContent||''))return;
 const focused=document.activeElement;if(focused?.dataset?.moneyDone)focused.value=toDigits(focused.value);
},true);
const observer=new MutationObserver(records=>{records.forEach(r=>r.addedNodes.forEach(scan));});
observer.observe(document.documentElement,{childList:true,subtree:true});
scan(document.documentElement);
const groups=[
 ['대시보드','⌂',()=>{switchView('home');window.cloudV304SetSource?.('cloud');}],
 ['가계부','▦',()=>{switchView('transactions');window.cloudV304SetSource?.('cloud');}],
 ['분석·예산','◉',()=>window.v37Go('v37Budget')],
 ['카드 관리','▤',()=>window.cloudV31Open()],
 ['고정비 관리','♧',()=>window.cloudV33Open()],
 ['자산·부채','♧',()=>window.v37Go('v37Plans')],
 ['설정·백업','⚙',()=>window.v39Settings()]
];
window.v39Navigate=i=>groups[i]?.[2]();
window.v39Settings=()=>{view='v39Settings';render();};
const priorRender=render;
render=function(){if(view==='v39Settings'){
 document.title=data.title;document.getElementById('brand').textContent=data.title;navRender();document.getElementById('main').innerHTML=pageHead('설정 · 백업 · 자료 이전')+`<div class="panel"><h3>가족 공용 관리</h3><p class="hint">가족 계정 로그인과 기존 자료 확인 기능입니다. 서버 자료는 자동으로 덮어쓰지 않습니다.</p><div class="flex" style="flex-wrap:wrap"><button class="btn" onclick="switchView('cloudBridgeV30')">가족 로그인·로그아웃</button><button class="btn line" onclick="v37Go('v37Backup')">서버 백업·자료 이전 준비</button><button class="btn line" onclick="v37Go('v37Hub')">가족 관리 상세</button></div></div><div class="panel"><h3>기존 로컬 가계부</h3><p class="hint">v26 원본 자료는 별도로 유지합니다. 서버와 합산하거나 자동 이전하지 않습니다.</p><button class="btn line" onclick="switchView('settings')">기존 로컬 설정</button><button class="btn line" onclick="switchView('home');cloudV304SetSource('local')">로컬 자료 조회</button></div>`;
 }else priorRender();};
const prevNav=navRender;
navRender=function(){prevNav();const active=view;const current=[['home','cloudBridgeV30'],['calendar','transactions'],['v37Budget','analysis'],['cloudCardV31','cardPlannerV30'],['cloudFixedV33'],['v37Plans','savings','debts'],['v39Settings','settings','v37Backup','v37Hub','v391Review','v392Import']].findIndex(a=>a.includes(active));
 const html=groups.map(([label,ic],i)=>`<button class="navbtn ${current===i?'active':''}" onclick="v39Navigate(${i})"><span style="font-size:18px">${ic}</span> ${label}</button>`).join('');
 const desktop=document.getElementById('desktopNav'),mobile=document.getElementById('mobileNav');if(desktop)desktop.innerHTML=html;if(mobile)mobile.innerHTML=groups.filter((_,i)=>[0,1,2,6].includes(i)).map(([l,ic],j)=>`<button class="navbtn" onclick="v39Navigate(${[0,1,2,6][j]})"><span>${ic}</span>${l}</button>`).join('');
};
navRender();
})();
