/* v33.0 — 가족 공용 고정비 관리와 3개월 반복 후보. 자료 자동 분류/자동 등록 없음. */
(function(){
 'use strict';
 let items=[],decisions=[],candidateEntries=[],statusMessage='',errorMessage='',busy=false,loaded=false,editingId=null,candidatePrompted=false;
 const safe=s=>esc(String(s??''));
 const money=n=>Number(n||0).toLocaleString('ko-KR')+'원';
 const state=()=>window.cloudV33FixedTransport?.status()||{ready:false};
 const core=window.FamilyFixedCore33;
 const categories=['주거비','교육비','통신비','보험료','구독료','교통비','기타 고정비'];
 const today=()=>{const d=new Date();return new Date(d.getTime()-d.getTimezoneOffset()*60000).toISOString().slice(0,10)};
 const candidateList=()=>loaded?core.findCandidates(candidateEntries,items,decisions,today()):[];
 const label=()=>'<div class="notice"><b>고정비는 계획 기록입니다.</b> 수입·지출 또는 카드대금과 자동 합산되지 않습니다. 실제 거래가 발생하면 가족 공용 수입·지출에 별도로 기록하세요. 최근 3개월 반복 거래는 사용자가 승인해야 고정비로 등록됩니다.</div>';
 const choices=(selected)=>categories.map(c=>`<option ${c===selected?'selected':''}>${safe(c)}</option>`).join('');
 const attr=v=>safe(v).replace(/`/g,'&#96;');
 function form(){const s=items.find(x=>x.id===editingId)||{name:'',category:'기타 고정비',payment_method:'',expected_amount:'',due_day:'',memo:'',active:true};return `<div class="panel"><div class="flex"><h3>${editingId?'가족 공동 고정비 수정':'가족 공동 고정비 등록'}</h3>${editingId?'<button class="btn line tiny" onclick="cloudV33Cancel()">취소</button>':''}</div>
 <form class="stack" id="v33fixedForm" onsubmit="cloudV33Save(event)">
 <label>항목 이름</label><input class="control full" name="name" maxlength="120" value="${attr(s.name)}" placeholder="예: 위버스마인드 영어 구독료" required>
 <label>고정비 분류</label><select class="control full" name="category">${choices(s.category)}</select>
 <label>예상 결제액 (원)</label><input class="control full" type="number" name="amount" min="1" max="999999999999" step="1" value="${attr(s.expected_amount)}" required>
 <label>은행·카드·결제수단</label><input class="control full" name="payment_method" maxlength="80" value="${attr(s.payment_method)}" placeholder="예: 하나 JADE">
 <label>매월 결제일 (선택, 1~31일)</label><input class="control full" type="number" name="due_day" min="1" max="31" value="${attr(s.due_day??'')}" placeholder="예: 15 (카드 결제일과 가맹점 결제일은 다를 수 있습니다)">
 <label>메모 (선택)</label><textarea class="control full" name="memo" maxlength="300" rows="2">${safe(s.memo||'')}</textarea>
 <label><input type="checkbox" name="active" ${s.active?'checked':''}> 관리 중인 고정비</label>
 <button class="btn" type="submit" ${busy?'disabled':''}>${editingId?'고정비 수정 저장':'가족 고정비 저장'}</button></form>
 <p class="hint">이 화면의 등록은 실제 계좌 출금 또는 신용카드 사용내역을 생성하지 않습니다. 중복 집계하지 않습니다.</p></div>`;}
 function list(){return `<div class="panel"><div class="flex"><h3>가족 공동 고정비 (${items.length}개)</h3><button class="btn line tiny" onclick="cloudV33Refresh()" ${busy?'disabled':''}>서버 새로고침</button></div>
 ${items.length?items.map(x=>`<div class="listitem"><div class="detail"><div class="name">${safe(x.name)} ${x.active?'':'(중지)'}</div><div class="sub">${safe(x.category)} · ${safe(x.payment_method||'결제수단 미등록')} · ${x.due_day?`매월 ${x.due_day}일`:'결제일 미확인'} · 등록: ${safe(x.created_by===state().userId?'본인':'가족')}</div><div class="flex" style="gap:8px;margin-top:8px"><button class="btn line tiny" onclick="cloudV33Edit('${x.id}')">수정</button><button class="btn line tiny" onclick="cloudV33Delete('${x.id}')">삭제</button></div></div><strong>${money(x.expected_amount)}</strong></div>`).join(''):'<p class="hint">등록된 고정비가 없습니다. 기존 로컬 기록은 자동으로 옮겨지지 않습니다.</p>'}
 <p class="hint">관리 중인 항목 예상 월납 총액: ${money(items.filter(x=>x.active).reduce((s,x)=>s+Number(x.expected_amount),0))} · 실제 지출 합계와 별개입니다.</p></div>`;}
 function candidateUI(){const cs=candidateList();const months=core.previousMonths(today());return `<div class="panel"><h3>최근 3개월 반복 지출 후보</h3><p class="hint">${months.join(' / ')} 각 월에 같은 거래처·결제수단이 한 번씩 있고, 월 금액 차이가 10% 또는 1,000원 이내일 때만 후보로 표시합니다. 거래 누락이나 서버 조회 오류가 있으면 정확하지 않을 수 있습니다.</p>
 ${cs.length?`<div class="notice"><b>3개월간 반복되는 지출이 있습니다. 확인해 주세요. 설정에서 확인해 주세요.</b> 아래 각 항목의 근거를 보고 직접 승인하세요.</div>`:'<p class="hint">현재 조회된 자료에서 조건을 충족하는 반복 지출 후보가 없습니다. 고정비가 없다는 뜻은 아닙니다.</p>'}
 ${cs.map((c,i)=>`<div class="listitem"><div class="detail"><div class="name">${safe(c.name)}</div><div class="sub">${safe(c.payment_method||'결제수단 미지정')} · 월평균 ${money(c.average)}</div><div class="sub">${c.examples.map((e,j)=>`${safe(months[j])}: ${money(e.amount)} (${safe(e.transaction_date)})`).join(' / ')}</div><div class="flex" style="gap:8px;margin-top:8px;flex-wrap:wrap"><button class="btn tiny secondary" onclick="cloudV33Approve(${i})">근거 확인 후 고정비 승인</button><button class="btn tiny line" onclick="cloudV33Dismiss(${i})">후보 제외</button></div></div></div>`).join('')}
 <p class="hint">후보를 승인해도 기존 거래의 분류를 변경하거나 결제 예정 금액을 추가하지 않습니다. 후보 제외는 가족 계정에 공유됩니다.</p></div>`;}
 function page(){const st=state();const head=pageHead('가족 공동 고정비 관리 — v33.0',`<button class="btn line" onclick="cloudV33Refresh()" ${busy?'disabled':''}>서버 새로고침</button>`);
 if(!st.ready)return head+`<div class="panel"><h3>가족 계정 로그인이 필요합니다</h3><button class="btn" onclick="switchView('cloudBridgeV30')">가족 클라우드 로그인</button></div>`;
 return head+label()+(window.financeV132FixedPanel?.()||'')+(errorMessage?`<div class="notice" role="alert">${safe(errorMessage)}${/family_fixed_items|family_recurring_decisions|schema cache|relation/i.test(errorMessage)?' — V33_DB설정.sql을 Supabase SQL Editor에서 한 번 실행해 주세요.':''}</div>`:'')+(statusMessage?`<div class="panel"><p>${safe(statusMessage)}</p></div>`:'')+(loaded?`<div class="cols">${list()}${form()}</div><div class="section"><h3>설정 &gt; 고정비 관리 &gt; 반복 지출 후보</h3></div>${candidateUI()}`:'<div class="panel"><h3>서버 자료를 불러오세요</h3><button class="btn" onclick="cloudV33Refresh()">고정비 불러오기</button></div>');}
 function draw(){document.title=data.title;document.getElementById('brand').textContent=data.title;navRender();document.getElementById('main').innerHTML=page();window.financeV132FixedDraw?.()}
 const render0=render;render=function(){if(view==='cloudFixedV33')draw();else {render0();if(view==='settings'&&state().ready){document.getElementById('main')?.insertAdjacentHTML('afterbegin',`<div class="panel" style="margin-bottom:12px"><div class="flex"><div><b>설정 &gt; 가족 고정비 관리</b><p class="hint">3개월 반복 지출 후보는 직접 확인·승인합니다. 기존 로컬 고정비 기록과 분리됩니다.</p></div><button class="btn secondary" onclick="cloudV33Open()">가족 고정비 관리</button></div></div>`);}}};
 const nav0=navRender;navRender=function(){nav0();const nav=document.getElementById('desktopNav');if(nav&&!nav.querySelector('[data-cloud-fixed-v33]'))nav.insertAdjacentHTML('beforeend',`<button data-cloud-fixed-v33="1" class="navbtn ${view==='cloudFixedV33'?'active':''}" onclick="cloudV33Open()"><span>♧</span> 가족 고정비 관리</button>`);};
 window.cloudV33Open=async()=>{view='cloudFixedV33';render();await window.cloudV33Refresh()};
 window.cloudV33Refresh=async()=>{if(busy||!state().ready)return;busy=true;errorMessage='';statusMessage='';try{const t=window.cloudV33FixedTransport;const [fs,ds,ls]=await Promise.all([t.list(),t.listDecisions(),t.ledgerRecent()]);items=fs;decisions=ds;candidateEntries=ls;loaded=true;}catch(e){errorMessage='고정비 서버 조회 실패: '+e.message;loaded=false;}finally{busy=false;render();if(loaded&&!candidatePrompted&&candidateList().length){candidatePrompted=true;alert('3개월간 반복되는 지출이 있습니다. 확인해 주세요. 설정에서 확인해 주세요.');}}};
 window.cloudV33Edit=id=>{editingId=id;render();document.getElementById('v33fixedForm')?.scrollIntoView({behavior:'smooth',block:'start'})};
 window.cloudV33Cancel=()=>{editingId=null;render()};
 window.cloudV33Save=async e=>{e.preventDefault();if(busy||!state().ready)return;const f=new FormData(e.currentTarget);const name=String(f.get('name')||'').trim(),category=String(f.get('category')||''),amount=Number(f.get('amount')),payment=String(f.get('payment_method')||'').trim(),due=String(f.get('due_day')||'').trim(),memo=String(f.get('memo')||'').trim();
 if(!name||name.length>120||!categories.includes(category)||!Number.isSafeInteger(amount)||amount<1||amount>999999999999||payment.length>80||memo.length>300||(due!==''&&(!Number.isInteger(Number(due))||Number(due)<1||Number(due)>31))){alert('이름·분류·금액·결제일을 확인해 주세요.');return}
 const payload={name,category,expected_amount:amount,payment_method:payment,due_day:due===''?null:Number(due),memo,active:f.has('active')};
 if(!confirm(`${name} / 예상 월 ${money(amount)}을 ${editingId?'수정':'고정비로 등록'}할까요? 실제 수입·지출에는 자동 반영되지 않습니다.`))return;
 busy=true;try{const t=window.cloudV33FixedTransport;if(editingId)await t.update(editingId,payload);else await t.add(payload);editingId=null;items=await t.list();statusMessage='고정비가 가족 공동 서버에 저장되었습니다.';}catch(err){errorMessage='고정비 저장 실패: '+err.message;}finally{busy=false;render()}
 };
 window.cloudV33Delete=async id=>{const x=items.find(e=>e.id===id);if(!x||busy||!state().ready)return;if(!confirm(`${x.name} 고정비 계획을 가족 공동 목록에서 삭제하시겠습니까? 기존 수입·지출 거래는 삭제되지 않습니다.`))return;busy=true;try{await window.cloudV33FixedTransport.remove(id);items=await window.cloudV33FixedTransport.list();if(editingId===id)editingId=null;statusMessage='고정비 계획을 삭제했습니다.'}catch(e){errorMessage='고정비 삭제 실패: '+e.message}finally{busy=false;render()}};
 window.cloudV33Approve=async index=>{const c=candidateList()[index];if(!c||busy)return;const details=c.examples.map(x=>`${x.transaction_date} ${money(x.amount)}`).join('\n');if(!confirm(`반복 거래 근거:\n${c.name}\n${details}\n\n월평균 ${money(c.average)}을 고정비 관리에 추가할까요? 기존 거래는 변경하지 않습니다.`))return;
 busy=true;try{await window.cloudV33FixedTransport.add({name:c.name,category:'기타 고정비',expected_amount:c.average,payment_method:c.payment_method,due_day:null,memo:'최근 3개월 반복 지출 후보에서 직접 승인',active:true});items=await window.cloudV33FixedTransport.list();statusMessage='반복 지출 후보를 고정비로 승인했습니다. 분류·결제일은 고정비 수정에서 지정할 수 있습니다.';}catch(e){errorMessage='후보 승인 실패: '+e.message}finally{busy=false;render()}};
 window.cloudV33Dismiss=async index=>{const c=candidateList()[index];if(!c||busy)return;if(!confirm(`${c.name}을 반복 지출 후보에서 제외할까요? 가족 계정 모두에 반영됩니다.`))return;busy=true;try{await window.cloudV33FixedTransport.dismiss(c.key);decisions=await window.cloudV33FixedTransport.listDecisions();statusMessage='후보에서 제외했습니다.';}catch(e){errorMessage='후보 제외 실패: '+e.message}finally{busy=false;render()}};
 render();
})();
