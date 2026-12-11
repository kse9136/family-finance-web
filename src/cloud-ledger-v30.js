/* v30.4: Explicit read-only family cloud reporting; never merges server rows into local records. */
(function () {
  'use strict';
  let source='local';
  let pickedDate='';
  const supported = new Set(['home','calendar','transactions','analysis']);
  const label={income:'수입',expense:'지출',fixed:'고정비',variable:'생활비',other:'기타지출',salary:'급여',refund:'환급',transfer:'이체'};
  const displayCategory = e => e.entry_type === 'income'
    ? ({other:'일반 수입',salary:'급여',refund:'환급',income:'일반 수입',transfer:'이체 (확인 필요)'}[e.category] || e.category || '일반 수입')
    : (label[e.category] || e.category || '미분류');
  const safe=x=>esc(String(x??''));
  const format=n=>Math.round(Number(n)||0).toLocaleString('ko-KR')+'원';
  const snapshot=()=>typeof window.cloudV30Snapshot==='function'?window.cloudV30Snapshot():{authenticated:false,status:'loading',entries:[],truncated:false};
  const list=s=>s.entries.filter(x=>x.transaction_date.startsWith(month));
  const total=(arr,type)=>arr.filter(x=>x.entry_type===type).reduce((v,x)=>v+Number(x.amount||0),0);
  const distinctSum=(arr)=>({income:total(arr,'income'),expense:total(arr,'expense')});
  const details=e=>`${safe(e.transaction_date)} · ${safe(displayCategory(e))} · ${safe(e.payment_method||'수단 미지정')}`;
  const items=(arr,limit=100)=>arr.slice(0,limit).map(e=>`<div class="listitem"><div class="detail"><div class="name">${safe(e.description)}</div><div class="sub">${details(e)}</div></div><strong class="${e.entry_type==='income'?'pos':'neg'}">${e.entry_type==='income'?'+':'−'}${format(e.amount)}</strong></div>`).join('')||'<p class="hint">이 기간의 공유 거래가 없습니다.</p>';
  const marker=()=>`<div class="notice"><b>가족 공용 서버 모드</b> — Supabase 공유 거래만 사용합니다. 기존 로컬 데이터와 합산하지 않습니다. 과거 시험 거래 2건도 포함되어 있으니 실제 지출과 구별하세요.</div>`;
  const filter=()=>`<div class="section"><h3>조회 월</h3>${monthSelector()}</div>`;
  const controls=()=>`<div class="panel" style="margin-bottom:15px"><b>가족 공동 데이터</b><span class="hint"> · Supabase 서버 기준, 이전 로컬 자료와 별도 보관</span></div>`;
  const warning=s=>s.truncated?'<p class="hint">주의: 조회 결과가 불완전합니다. 합계를 신뢰하지 마세요.</p>':'<p class="hint">공유 거래는 현재 불러온 서버 자료 기준이며 자동 실시간 갱신은 아직 지원하지 않습니다.</p>';
  function monthly(s){const rows=list(s),sums=distinctSum(rows);return {rows,sums};}
  function cloudHome(s){const {rows,sums}=monthly(s);let fixed=0,variable=0;for(const e of rows){if(e.entry_type!=='expense')continue;if(e.category==='fixed')fixed+=Number(e.amount);else variable+=Number(e.amount)}
    const months=Array.from({length:12},(_,i)=>`${month.slice(0,4)}-${String(i+1).padStart(2,'0')}`);
    return pageHead('가족 공용 월별 수입·지출 — Supabase 연동',`<button class="btn secondary" onclick="switchView('transactions')">거래 등록·수정</button> <button class="btn line" onclick="cloudV304Refresh()">서버 새로고침</button>`)+controls()+marker()+filter()+`<div class="grid4">${metric('가족 공용 수입',sums.income,month)}${metric('가족 공용 지출',sums.expense,month)}${metric('월 순수지',sums.income-sums.expense,'수입 − 지출')}${metric('조회 거래 건수',rows.length,'건 (금액 단위 표시 제외)')}</div><div class="cols" style="margin-top:15px"><div class="panel"><h3>지출 분류 요약</h3><div class="listitem"><span>고정비</span><strong>${format(fixed)}</strong></div><div class="listitem"><span>생활비·기타</span><strong>${format(variable)}</strong></div><p class="hint">현재 서버에 기록된 분류만 기준으로 계산합니다.</p></div><div class="panel"><div class="flex"><h3>최근 가족 거래</h3><button class="btn line tiny" onclick="switchView('transactions')">전체 보기</button></div>${items(rows.slice(0,7),7)}</div></div><div class="section"><h3>${safe(month.slice(0,4))}년 가족 공용 월별 현황</h3></div><div class="panel"><div class="tablewrap"><table><thead><tr><th>월</th><th>수입</th><th>지출</th><th>순수지</th></tr></thead><tbody>${months.map(m=>{const r=s.entries.filter(e=>e.transaction_date.startsWith(m)),inc=total(r,'income'),out=total(r,'expense');return `<tr><td>${safe(m)}</td><td>${format(inc)}</td><td>${format(out)}</td><td>${format(inc-out)}</td></tr>`}).join('')}</tbody></table></div>${warning(s)}</div>`;
  }
  function cloudCalendar(s){const {rows,sums}=monthly(s),[year,m]=month.split('-').map(Number),start=new Date(year,m-1,1).getDay(),days=new Date(year,m,0).getDate();if(!pickedDate.startsWith(month))pickedDate=month+'-01';let html='';for(let x=0;x<start;x++)html+='<div class="day blank"></div>';for(let d=1;d<=days;d++){const date=month+'-'+String(d).padStart(2,'0'),amount=total(rows.filter(x=>x.transaction_date===date),'expense');html+=`<button class="day ${pickedDate===date?'selected':''}" onclick="cloudV304PickDate('${date}')"><strong>${d}</strong>${amount?`<span class="dayamt">${format(amount)}</span>`:''}</button>`}return pageHead('가족 공용 지출 달력 — 실제 거래일 기준',`<button class="btn secondary" onclick="switchView('transactions')">거래 등록·수정</button> <button class="btn line" onclick="cloudV304Refresh()">서버 새로고침</button>`)+controls()+marker()+filter()+`<div class="panel"><div class="flex" style="margin-bottom:15px"><b>${safe(month)} 공유 지출 합계</b><strong class="neg">${format(sums.expense)}</strong></div><div class="calendar">${['일','월','화','수','목','금','토'].map(d=>`<div class="weekday">${d}</div>`).join('')}${html}</div></div><div class="section"><h3>${safe(pickedDate)} 가족 공용 거래</h3></div><div class="panel">${items(rows.filter(e=>e.transaction_date===pickedDate))}${warning(s)}</div>`;}
  function cloudTransactions(s){
    const {rows,sums}=monthly(s);
    const editable=rows.map(e=>`<div class="listitem"><div class="detail"><div class="name">${safe(e.description)}</div><div class="sub">${details(e)}</div><div class="flex" style="margin-top:8px;gap:8px;flex-wrap:wrap"><button type="button" class="btn line tiny" onclick="cloudV30Edit('${e.id}')">수정</button><button type="button" class="btn line tiny" onclick="cloudV30Delete('${e.id}')">삭제</button></div></div><strong class="${e.entry_type==='income'?'pos':'neg'}">${e.entry_type==='income'?'+':'−'}${format(e.amount)}</strong></div>`).join('')||'<p class="hint">이 기간의 거래가 없습니다.</p>';
    return pageHead('가족 공용 수입·지출 — 통합 등록·수정·삭제',`<button class="btn line" onclick="cloudV304Refresh()">서버 새로고침</button>`)+controls()+marker()+filter()+`<div class="grid4">${metric('조회 월 수입',sums.income)}${metric('조회 월 지출',sums.expense)}</div><div class="panel" style="margin-top:15px"><div class="flex"><h3>${safe(month)} 공유 거래 ${rows.length}건</h3><span class="hint">등록·수정·삭제는 두 계정에 반영됩니다.</span></div>${editable}${warning(s)}</div>`+(window.cloudV32SharedForm?.()||'');
  }
  function cloudAnalysis(s){const {rows,sums}=monthly(s),groups={};for(const e of rows){if(e.entry_type!=='expense')continue;const k=label[e.category]||e.category||'미분류';groups[k]=(groups[k]||0)+Number(e.amount||0)}return pageHead('가족 공용 지출 분석 — Supabase 조회 전용')+controls()+marker()+filter()+`<div class="grid4">${metric('월 수입',sums.income)}${metric('월 지출',sums.expense)}${metric('월 순수지',sums.income-sums.expense)}</div><div class="panel" style="margin-top:15px"><h3>지출 분류별 합계</h3>${Object.entries(groups).sort((a,b)=>b[1]-a[1]).map(([name,value])=>`<div class="listitem"><b>${safe(name)}</b><strong class="neg">${format(value)}</strong></div>`).join('')||'<p class="hint">조회한 기간의 지출이 없습니다.</p>'}${warning(s)}</div>`;}
  window.cloudV32CloudActive=()=>source==='cloud';
  window.cloudV304SetSource=function(next){if(next!=='cloud')return;const s=snapshot();if(!s.authenticated)return; if(source==='cloud')return;source='cloud';render();};
  window.cloudV304PickDate=function(d){if(/^\d{4}-\d{2}-\d{2}$/.test(d)){pickedDate=d;render();}};
  window.cloudV304Refresh=async function(){try{await window.cloudV30RefreshForViews();render();}catch(e){alert('서버 새로고침 실패: '+e.message)}};
  const priorRender=render;
  render=function(){if(!supported.has(view)){priorRender();return;}if(source!=='cloud'){priorRender();const main=document.getElementById('main');if(main)main.insertAdjacentHTML('afterbegin',controls());return;}const s=snapshot();if(!s.authenticated){source='local';priorRender();const main=document.getElementById('main');if(main)main.insertAdjacentHTML('afterbegin',controls());return;}document.title=data.title;document.getElementById('brand').textContent=data.title;navRender();document.getElementById('main').innerHTML=({home:cloudHome,calendar:cloudCalendar,transactions:cloudTransactions,analysis:cloudAnalysis})[view](s);if(view==='transactions')window.cloudV32FillForm?.();};
  // Cloud is opt-in. In v32 transactions share the existing guarded CRUD form; local records remain isolated.
  render();
})();
