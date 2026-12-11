/* v30 first milestone — Local card payment planner.
 * Deliberately separate from data.transactions: NEVER increment normal expense totals
 * or write to Supabase until reconciliation is designed and approved.
 */
(function(){
'use strict';
const field='cardPlannerV30';
function state(){
  if(!data[field]||!Array.isArray(data[field].charges)||!Array.isArray(data[field].payments))data[field]={charges:[],payments:[]};
  return data[field];
}
function clean(v){return String(v||'').trim()}
function n(v){return Number(String(v||'').replace(/,/g,''))}
function validDate(s){return /^\d{4}-\d{2}-\d{2}$/.test(s)&&!Number.isNaN(Date.parse(s+'T12:00:00'))}
function shiftMonth(m,offset){const [y,mo]=m.split('-').map(Number);const d=new Date(y,mo-1+offset,1,12);return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}`}
function amt(rows){return rows.reduce((s,x)=>s+Number(x.amount||0),0)}
function group(rows){const r={};for(const x of rows){const k=(x.profileName||'미지정')+' · '+x.cardName;r[k]=(r[k]||0)+Number(x.amount)}return Object.entries(r).sort((a,b)=>a[0].localeCompare(b[0],'ko'))}
function escapeText(v){return esc(String(v||''))}
function cardRows(rows,type){return rows.length?rows.slice().sort((a,b)=>b.date.localeCompare(a.date)).map(x=>`<div class="listitem"><div class="detail"><div class="name">${escapeText(x.merchant||x.cardName)}</div><div class="sub">${escapeText(x.date)} · ${escapeText(x.profileName)} · ${escapeText(x.cardName)} ${type==='charge'?'· 결제예정 '+escapeText(x.dueDate):'· 실제 출금'}</div></div><div style="text-align:right"><b>${money(x.amount)}</b><div><button class="btn line tiny" onclick="removeCardPlanV30('${x.id}','${type}')">삭제</button></div></div></div>`).join(''):'<p class="hint">기록이 없습니다.</p>'}
function summary(){const s=state(),m=month,upcoming=shiftMonth(m,1);
 const actual=s.payments.filter(x=>x.date.slice(0,7)===m);
 const forecast=s.charges.filter(x=>x.dueDate.slice(0,7)===upcoming);
 return `<div class="section"><h3>신용카드 현금 출금 · 결제 예정</h3><small>별도 카드 관리 기록 · 기존 지출 합계에 더하지 않음</small></div><div class="grid4"><div class="panel metric"><div class="k">${escapeText(m)} 실제 카드대금 출금</div><div class="v">${money(amt(actual))}</div><div class="foot">확인하여 직접 등록한 계좌 출금만</div></div><div class="panel metric"><div class="k">${escapeText(upcoming)} 결제 예정</div><div class="v">${money(amt(forecast))}</div><div class="foot">카드별 명세서/예정일 직접 입력 기준</div></div></div>`}
function makeView(){const s=state(),m=month,upcoming=shiftMonth(m,1),actual=s.payments.filter(x=>x.date.slice(0,7)===m),forecast=s.charges.filter(x=>x.dueDate.slice(0,7)===upcoming);
 return pageHead('계정별 카드 사용·결제 예정일·은행 실제 출금을 분리합니다. 기존 거래 및 전체 지출 합계는 수정하지 않습니다.',`<button class="btn line" onclick="switchView('home')">대시보드로</button>`)+`<div class="section"><h3>신용카드 결제월 관리</h3>${monthSelector()}</div>`+summary()+`<div class="cols" style="margin-top:16px"><div class="panel"><h3>다음 달 결제 예정 · ${escapeText(upcoming)}</h3>${group(forecast).map(([k,a])=>`<div class="flex" style="padding:8px 0"><span>${escapeText(k)}</span><b>${money(a)}</b></div>`).join('')||'<p class="hint">기록 없음</p>'}${cardRows(forecast,'charge')}</div><div class="panel"><h3>이번 달 실제 카드대금 출금 · ${escapeText(m)}</h3>${group(actual).map(([k,a])=>`<div class="flex" style="padding:8px 0"><span>${escapeText(k)}</span><b>${money(a)}</b></div>`).join('')||'<p class="hint">기록 없음</p>'}${cardRows(actual,'payment')}</div></div>`+
 `<div class="section"><h3>카드 이력 추가</h3></div><div class="cols"><div class="panel"><h3>카드 사용 · 다음 결제 예정액</h3><form id="v30Charge" class="stack" onsubmit="saveCardPlanV30(event,'charge')"><div class="fieldgrid"><div><label>카드 사용일</label><input class="control full" name="date" type="date" value="${m}-01" required></div><div><label>실제 결제 예정일</label><input class="control full" name="dueDate" type="date" value="${upcoming}-01" required></div><div><label>이용 금액</label><input class="control full" name="amount" type="number" min="1" step="1" required></div><div><label>카드사·카드명</label><input class="control full" name="cardName" maxlength="60" placeholder="예: 하나 JADE" required></div><div><label>등록 계정</label><select name="profileName" class="control full"><option>시응</option><option>수민</option></select></div><div><label>가맹점</label><input class="control full" name="merchant" maxlength="100" required placeholder="예: 마트"></div></div><button class="btn" type="submit">결제 예정 이력 저장</button></form><p class="hint">카드별 결제일과 청구기간에 따라 실제 결제월이 달라질 수 있으므로 예정일을 직접 확인해 입력하세요.</p></div>`+
 `<div class="panel"><h3>계좌 실제 카드대금 출금</h3><form id="v30Payment" class="stack" onsubmit="saveCardPlanV30(event,'payment')"><div class="fieldgrid"><div><label>계좌 출금일</label><input name="date" type="date" class="control full" value="${m}-01" required></div><div><label>실제 출금액</label><input name="amount" type="number" min="1" step="1" class="control full" required></div><div><label>카드사·카드명</label><input name="cardName" class="control full" required maxlength="60" placeholder="예: 하나 JADE"></div><div><label>등록 계정</label><select name="profileName" class="control full"><option>시응</option><option>수민</option></select></div></div><button type="submit" class="btn">실제 출금 이력 저장</button></form><p class="hint">은행 출금은 현금흐름 참고용입니다. 이미 카드 이용금액을 소비로 기록했다면 출금액을 다시 가계지출에 더하지 않습니다.</p></div></div><p class="notice" style="margin-top:16px">이 카드 화면은 현재 PC 브라우저에만 저장됩니다. 가족 공동 데이터베이스 및 기존 거래와의 중복 통합은 후속 단계입니다. 과거 카드 내역은 기존 JSON과 대조하기 전 일괄 등록하지 마세요.</p>`
}
window.saveCardPlanV30=function(event,type){event.preventDefault();const form=event.currentTarget;const f=new FormData(form),x={id:'cp'+Date.now()+'_'+Math.random().toString(36).slice(2,9),date:clean(f.get('date')),amount:n(f.get('amount')),cardName:clean(f.get('cardName')),profileName:clean(f.get('profileName'))};
 if(type==='charge'){x.dueDate=clean(f.get('dueDate'));x.merchant=clean(f.get('merchant'))}
 if(!validDate(x.date)||(type==='charge'&&!validDate(x.dueDate))||!Number.isSafeInteger(x.amount)||x.amount<=0||!x.cardName||!['시응','수민'].includes(x.profileName)||(type==='charge'&&!x.merchant)){alert('날짜·금액·카드·계정을 확인하세요.');return}
 const s=state(),arr=type==='charge'?s.charges:s.payments;
 const key=y=>[y.date,y.dueDate||'',y.amount,y.cardName.toLocaleLowerCase(),y.profileName,(y.merchant||'').toLocaleLowerCase()].join('|');
 if(arr.some(y=>key(y)===key(x))){alert('같은 날짜·금액·카드·계정의 동일한 카드 관리 기록이 이미 존재합니다. 중복 등록을 건너뜁니다.');return}
 arr.push(x);if(!persist()){arr.pop();return}render();alert('카드 관리 이력을 저장했습니다. 기존 수입·지출 거래는 변경하지 않았습니다.');
};
window.removeCardPlanV30=function(id,type){if(!confirm('이 카드 관리 기록만 삭제할까요? 기존 거래는 변경되지 않습니다.'))return;const s=state(),arr=type==='charge'?s.charges:s.payments;const idx=arr.findIndex(x=>x.id===id);if(idx<0)return;const removed=arr.splice(idx,1)[0];if(!persist()){arr.splice(idx,0,removed);return}render()};
const oldOverview=overview;
overview=function(){return oldOverview()+`<div class="section"><h3>카드 결제월 관리</h3></div>${summary()}<div style="margin:10px 0 18px"><button class="btn secondary" onclick="switchView('cardPlannerV30')">신용카드 결제일·계정별 이력 관리</button> <button class="btn line" onclick="switchView('cloudBridgeV30')">가족 클라우드 거래 조회</button></div><p class="hint">가족 클라우드 거래는 본 프로그램에서 조회할 수 있지만 로컬 지출 합계와 자동 합산되지 않습니다.</p>`};
const oldRender=render;
render=function(){if(view==='cardPlannerV30'){document.title=data.title;navRender();document.getElementById('main').innerHTML=makeView()}else oldRender()};
const oldNav=navRender;
navRender=function(){oldNav();const el=document.getElementById('desktopNav');if(el)el.insertAdjacentHTML('beforeend',`<button class="navbtn ${view==='cardPlannerV30'?'active':''}" onclick="switchView('cardPlannerV30')"><span>▤</span> 카드 결제월</button>`)};
render();
})();
