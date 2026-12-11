/* v31.1: Shared family-card cashflow ledger. Separate from income/expense and local history. */
(function(){
'use strict';
let records=[], loaded=false, busy=false, preview=null, error='', selectedMonth=new Date().toISOString().slice(0,7);
const clean=s=>String(s??'').trim();
const safe=s=>esc(clean(s));
const krw=n=>Number(n||0).toLocaleString('ko-KR')+'원';
const sum=a=>a.reduce((t,x)=>t+Number(x.amount),0);
const monthAdd=(month,n)=>{const [y,m]=month.split('-').map(Number);const d=new Date(y,m-1+n,1);return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}`};
const validDate=s=>{if(!/^\d{4}-\d{2}-\d{2}$/.test(s))return false;const d=new Date(s+'T12:00:00');return !isNaN(d)&&d.toISOString().slice(0,10)===s;};
const transport=()=>window.cloudV31CardTransport;
const status=()=>transport()?.status()||{ready:false};
const note='<div class="notice"><b>이중 집계 방지:</b> 이 화면의 카드 사용 예정액과 카드대금 계좌 출금액은 별도 카드 관리 기록입니다. 기존 수입·지출/대시보드 합계에 자동 가산하지 않습니다. 실거래 자료를 일괄 이전하지 마세요.</div>';
const group=a=>{const g=new Map();for(const e of a){const k=`${e.profile_name} · ${e.card_name}`;g.set(k,(g.get(k)||0)+Number(e.amount))}return [...g.entries()].sort((a,b)=>a[0].localeCompare(b[0],'ko'))};
function cardRows(rows){return rows.length?rows.map(x=>`<div class="listitem"><div class="detail"><div class="name">${safe(x.merchant||'카드대금 출금')}</div><div class="sub">${safe(x.event_date)} · ${safe(x.profile_name)} · ${safe(x.card_name)}${x.due_date?' · 결제 예정 '+safe(x.due_date):' · 실제 출금'} </div><button type="button" class="btn line tiny" onclick="cloudV31Remove('${x.id}')">삭제</button></div><strong>${krw(x.amount)}</strong></div>`).join(''):'<p class="hint">등록된 내역이 없습니다.</p>'}
function csvRows(t){
  const rows=[];let row=[],field='',quoted=false;
  t=t.replace(/^\uFEFF/,'');
  for(let i=0;i<t.length;i++){
    const c=t[i];
    if(quoted){if(c==='"'&&t[i+1]==='"'){field+='"';i++}else if(c==='"'){quoted=false}else field+=c}
    else if(c==='"'){quoted=true}
    else if(c===','){row.push(field);field=''}
    else if(c==='\r'||c==='\n'){if(c==='\r'&&t[i+1]==='\n')i++;row.push(field);if(row.some(v=>v.trim()))rows.push(row);row=[];field=''}
    else field+=c;
  }
  if(quoted)throw Error('CSV 따옴표가 닫히지 않았습니다.');
  row.push(field);if(row.some(v=>v.trim()))rows.push(row);
  return rows;
}
function compareCSV(text){
  const rows=csvRows(text);if(rows.length<2)throw Error('제목 행과 거래 내역이 필요합니다.');
  const keys=['종류','날짜','결제예정일','금액','카드명','관리계정','가맹점'];
  const header=rows[0].map(s=>s.trim());if(!keys.every(k=>header.includes(k)))throw Error('CSV 제목 행에 필요한 7개 항목이 없습니다. 양식을 다운로드해 사용해 주세요.');
  if(rows.length>501)throw Error('한 번에 500건까지만 비교할 수 있습니다.');
  const index=Object.fromEntries(keys.map(k=>[k,header.indexOf(k)]));
  const norm=v=>clean(v).replace(/\s+/g,' ').toLowerCase();
  const full=x=>[x.event_kind,x.event_date,x.due_date||'',Number(x.amount),norm(x.card_name),norm(x.profile_name),norm(x.merchant)].join('|');
  const near=x=>[x.event_kind,x.event_date,Number(x.amount),norm(x.card_name)].join('|');
  const existingFull=new Set(records.map(full)), existingNear=new Set(records.map(near));
  const seenFull=new Set(), result=[];
  for(let i=1;i<rows.length;i++){
    const col=k=>clean(rows[i][index[k]]),kind=col('종류')==='사용'?'charge':col('종류')==='출금'?'payment':null;
    const raw=col('금액').replace(/[ ,원]/g,''), amount=Number(raw);
    const v={event_kind:kind,event_date:col('날짜'),due_date:kind==='charge'?col('결제예정일'):null,amount,card_name:col('카드명'),profile_name:col('관리계정'),merchant:kind==='charge'?col('가맹점'):null};
    let label='신규 후보',reason='기존 서버 기록에서 일치 항목 없음';
    if(!kind||!validDate(v.event_date)||(kind==='charge'&&!validDate(v.due_date))||!Number.isSafeInteger(amount)||amount<=0||!v.card_name||!['시응','수민'].includes(v.profile_name)||(kind==='charge'&&!v.merchant)){
      label='형식 확인',reason='날짜·금액·종류·계정 등 필수값 확인';
    }else if(existingFull.has(full(v))||seenFull.has(full(v))){label='중복 후보',reason='날짜·금액·카드·계정·거래처 등이 일치'}
    else if(existingNear.has(near(v))){label='확인 필요',reason='날짜·금액·카드 일치, 상세 정보 다름'}
    if(label!=='형식 확인')seenFull.add(full(v));
    result.push({line:i+1,label,reason,record:v});
  }
  return result;
}
function renderPreview(){
 if(!preview)return '';
 if(preview.error)return `<div class="notice" role="alert">${safe(preview.error)}</div>`;
 const all=preview.rows,counts=Object.fromEntries(['중복 후보','확인 필요','신규 후보','형식 확인'].map(x=>[x,all.filter(r=>r.label===x).length]));
 return `<div style="margin-top:12px"><p><b>비교 결과 ${all.length}건:</b> 중복 후보 ${counts['중복 후보']}건 · 확인 필요 ${counts['확인 필요']}건 · 신규 후보 ${counts['신규 후보']}건 · 형식 확인 ${counts['형식 확인']}건</p><p class="hint">비교는 서버에서 완전히 조회된 카드 기록을 대상으로 합니다. ‘신규 후보’도 자동 등록되지 않습니다. 동일 날짜·금액의 실제 별도 거래는 수동 확인이 필요합니다.</p><div style="max-height:320px;overflow:auto">${all.map(r=>`<div class="listitem"><div class="detail"><b>${safe(r.label)}</b><span class="sub">행 ${r.line} · ${safe(r.record.event_date)} · ${safe(r.record.card_name)} · ${safe(r.record.merchant||'카드대금 출금')} · ${safe(r.reason)}</span></div><b>${Number.isFinite(r.record.amount)?krw(r.record.amount):'금액 확인'}</b></div>`).join('')}</div></div>`;
}
window.cloudV311Template=()=>{
 const content='\uFEFF종류,날짜,결제예정일,금액,카드명,관리계정,가맹점\r\n';
 const blob=new Blob([content],{type:'text/csv;charset=utf-8'}),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='가족카드_중복비교_빈양식_v31.1.csv';a.click();setTimeout(()=>URL.revokeObjectURL(url),500);
};
window.cloudV311Preview=async input=>{
 const file=input.files?.[0];if(!file)return;
 if(file.size>2*1024*1024){preview={error:'CSV 파일은 2MB 이하로 선택해 주세요.'};render();return}
 if(!loaded){preview={error:'서버 카드 내역이 아직 조회되지 않았습니다. 서버 새로고침 후 다시 시도해 주세요.'};render();return}
 try{const contents=await file.text();preview={rows:compareCSV(contents)};}catch(e){preview={error:'CSV 비교 실패: '+e.message}}
 render();
};
function renderBody(){
 const st=status();
 if(!st.ready)return pageHead('가족 신용카드 결제월 — v31.1')+note+`<div class="panel"><h3>가족 로그인 필요</h3><p class="hint">가족 클라우드에서 먼저 로그인하세요.</p><button class="btn" onclick="switchView('cloudBridgeV30')">가족 클라우드 로그인</button></div>`;
 const upcoming=monthAdd(selectedMonth,1);
 const charges=records.filter(x=>x.event_kind==='charge'&&x.due_date?.slice(0,7)===upcoming);
 const actual=records.filter(x=>x.event_kind==='payment'&&x.event_date.slice(0,7)===selectedMonth);
 const groups=(arr)=>group(arr).map(([name,amount])=>`<div class="listitem"><span>${safe(name)}</span><b>${krw(amount)}</b></div>`).join('');
 const warning=error?`<div class="notice" role="alert">${safe(error)}${/family_card_events|schema cache|relation .*does not exist|Could not find the table/i.test(error)?' — ZIP 안의 V31_DB설정.sql을 Supabase SQL Editor에서 실행해야 합니다.':''}</div>`:'';
 return pageHead('가족 공용 카드 사용·현금 출금 — v31.1',`<button class="btn line" onclick="cloudV31Refresh()" ${busy?'disabled':''}>서버 새로고침</button>`)+note+`<div class="section"><h3>카드 결제월</h3><div class="flex"><button class="btn line tiny" onclick="cloudV31ChangeMonth(-1)">〈</button><input aria-label="조회 월" type="month" class="control" value="${selectedMonth}" onchange="cloudV31SetMonth(this.value)"><button class="btn line tiny" onclick="cloudV31ChangeMonth(1)">〉</button></div></div>${warning}
 <div class="grid4"><div class="panel metric"><div class="k">${selectedMonth} 실제 카드대금 출금</div><div class="v">${krw(sum(actual))}</div><div class="foot">계좌 출금일 기준 · 확인한 금액만</div></div><div class="panel metric"><div class="k">${upcoming} 카드 결제 예정</div><div class="v">${krw(sum(charges))}</div><div class="foot">결제 예정일 기준 · 명세서 확인 필요</div></div></div>
 <div class="cols" style="margin-top:15px"><div class="panel"><h3>다음 달 결제 예정 (${upcoming})</h3>${groups(charges)}${cardRows(charges)}</div><div class="panel"><h3>이번 달 실제 계좌 출금 (${selectedMonth})</h3>${groups(actual)}${cardRows(actual)}</div></div>
 <div class="cols" style="margin-top:15px"><div class="panel"><h3>신용카드 사용 / 결제 예정 등록</h3><form class="stack" onsubmit="cloudV31Save(event,'charge')"><label>카드 사용일</label><input class="control full" type="date" name="date" value="${selectedMonth}-01" required><label>결제 예정일 (명세서 기준)</label><input class="control full" type="date" name="due" value="${upcoming}-01" required><label>금액 (원)</label><input class="control full" type="number" name="amount" min="1" step="1" required><label>카드사·카드명</label><input class="control full" name="card" maxlength="80" required placeholder="예: 하나 JADE"><label>관리 계정</label><select class="control full" name="profile"><option>시응</option><option>수민</option></select><label>가맹점</label><input class="control full" name="merchant" maxlength="120" required placeholder="예: 테스트 마트"><button class="btn" type="submit" ${busy?'disabled':''}>결제 예정 저장</button></form></div>
 <div class="panel"><h3>실제 카드대금 계좌 출금 등록</h3><form class="stack" onsubmit="cloudV31Save(event,'payment')"><label>실제 계좌 출금일</label><input class="control full" type="date" name="date" value="${selectedMonth}-01" required><label>실제 출금액 (원)</label><input class="control full" type="number" name="amount" min="1" step="1" required><label>카드사·카드명</label><input class="control full" name="card" maxlength="80" required placeholder="예: 하나 JADE"><label>관리 계정</label><select class="control full" name="profile"><option>시응</option><option>수민</option></select><button class="btn" type="submit" ${busy?'disabled':''}>계좌 출금 저장</button></form><p class="hint">현재 기록은 카드 거래와 은행 출금을 자동 대조·연결하지 않습니다. 이미 소비로 기록한 카드 이용대금은 지출에 다시 더하지 마세요.</p></div></div>
 <div class="panel" style="margin-top:15px"><h3>CSV 카드내역 중복 비교 (미리보기)</h3>
 <p class="hint">기존 계좌·카드 내역을 서버에 등록하기 <b>전에</b> 중복을 확인합니다. CSV는 브라우저 안에서만 읽고 서버로 전송하지 않습니다. <b>이 화면에는 가져오기/일괄 저장 기능이 없습니다.</b></p>
 <div class="flex" style="flex-wrap:wrap;gap:8px"><button type="button" class="btn line" onclick="cloudV311Template()">CSV 양식 받기</button><label class="btn line" for="v311csv">CSV 비교 파일 선택</label><input id="v311csv" type="file" accept=".csv,text/csv" style="max-width:220px" onchange="cloudV311Preview(this)"></div>
 <p class="hint">양식 열: 종류,날짜,결제예정일,금액,카드명,관리계정,가맹점. 종류는 사용 또는 출금입니다. 카드 사용에는 결제예정일과 가맹점이 필요합니다.</p>
 ${renderPreview()}
 </div>
 <div class="notice" style="margin-top:12px"><b>시험 내역 확인:</b> 현재 서버 기록 중 ‘테스트’ 거래명 등은 시험 기록일 수 있습니다. 의심 기록을 자동 삭제하지 않습니다. 가족 카드 결제월 목록의 ‘삭제’로 항목별 확인 후 정리하세요.</div>
 <p class="hint" style="margin-top:15px">최대 500개 카드 기록만 표시합니다. 초과 시 합계가 일부일 수 있습니다. 서버 실시간 자동 갱신은 아직 지원하지 않습니다.</p>`;
}
function draw(){document.title=data.title;document.getElementById('brand').textContent=data.title;navRender();document.getElementById('main').innerHTML=renderBody()}
const prevRender=render;render=function(){if(view==='cloudCardV31')draw();else prevRender()};
const prevNav=navRender;navRender=function(){prevNav();const nav=document.getElementById('desktopNav');if(nav&&!nav.querySelector('[data-cloud-card-v31]'))nav.insertAdjacentHTML('beforeend',`<button data-cloud-card-v31="1" class="navbtn ${view==='cloudCardV31'?'active':''}" onclick="cloudV31Open()"><span>▤</span> 가족 카드 결제월</button>`)};
window.cloudV31Open=async()=>{view='cloudCardV31';render();await window.cloudV31Refresh()};
window.cloudV31ChangeMonth=n=>{selectedMonth=monthAdd(selectedMonth,n);render()};
window.cloudV31SetMonth=m=>{if(/^\d{4}-(0[1-9]|1[0-2])$/.test(m)){selectedMonth=m;render()}};
window.cloudV31Refresh=async()=>{if(!status().ready){error='먼저 로그인해 주세요.';loaded=false;render();return}if(busy)return;busy=true;error='';try{records=await transport().list();loaded=true;preview=null;}catch(e){error='서버 카드 내역 조회 실패: '+e.message;loaded=false;}finally{busy=false;render()}};
window.cloudV31Save=async(event,kind)=>{event.preventDefault();if(busy||!status().ready)return;
 const f=new FormData(event.currentTarget),date=clean(f.get('date')),due=clean(f.get('due')),amount=Number(f.get('amount')),card=clean(f.get('card')),profile=clean(f.get('profile')),merchant=kind==='charge'?clean(f.get('merchant')):null;
 if(!validDate(date)||(kind==='charge'&&!validDate(due))||!Number.isSafeInteger(amount)||amount<=0||amount>999999999999||!card||card.length>80||!['시응','수민'].includes(profile)||(kind==='charge'&&(!merchant||merchant.length>120))){alert('날짜·금액·카드명·계정을 확인해 주세요.');return}
 const record={event_kind:kind,event_date:date,due_date:kind==='charge'?due:null,amount,card_name:card,profile_name:profile,merchant};
 const signature=x=>[x.event_kind,x.event_date,x.due_date||'',Number(x.amount),x.card_name.trim().toLowerCase(),x.profile_name,(x.merchant||'').trim().toLowerCase()].join('|');
 if(records.some(x=>signature(x)===signature(record))&&!confirm('같은 날짜·금액·카드·가맹점의 기록이 존재합니다. 실제로 다른 거래일 때만 추가하세요. 계속할까요?'))return;
 if(!confirm(`${kind==='charge'?'카드 결제 예정':'카드대금 출금'} ${krw(amount)}을 가족 공용 카드 관리 DB에 저장할까요? 기존 수입·지출에는 합산되지 않습니다.`))return;
 busy=true;try{await transport().add(record);records=await transport().list();loaded=true;preview=null;error='';alert('가족 공용 카드 기록을 저장했습니다.')}catch(e){error='저장 오류: '+e.message;alert(error)}finally{busy=false;render()}
};
window.cloudV31Remove=async id=>{if(busy||!records.some(r=>r.id===id))return;if(!confirm('가족 모두에게 공유된 카드 관리 기록을 삭제하시겠습니까?'))return;busy=true;try{await transport().remove(id);records=await transport().list();error='';alert('카드 기록을 삭제했습니다.')}catch(e){error='삭제 오류: '+e.message;alert(error)}finally{busy=false;render()}};
render();
})();
