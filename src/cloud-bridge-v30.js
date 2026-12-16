/* v30.4 — Family cloud: isolated shared-ledger CRUD pilot.
   No legacy JSON migration; local ledger never modified or double counted.
   This file intentionally excludes credentials. RLS is enforced by Supabase. */
(function () {
  'use strict';
  const cfg = window.FAMILY_CLOUD_CONFIG || {};
  let client = null, user = null, familyId = null, profile = null;
  let entries = [], fault = '', state = 'off', busy = false;
  let editing = null;
  let monthFilter = 'all';
  const safe = value => esc(String(value ?? ''));
  const krw = n => Number(n || 0).toLocaleString('ko-KR') + '원';
  const money = n => Number(n || 0).toLocaleString('ko-KR');
  const escapeAttr = value => safe(value).replace(/`/g, '&#96;');
  const validConfig = () => /^https:\/\/[a-z0-9-]+\.supabase\.co$/i.test(cfg.url || '') &&
    typeof cfg.publishableKey === 'string' && cfg.publishableKey.length > 20 &&
    /^(sb_publishable_|eyJ)/.test(cfg.publishableKey) && !/service_role|sb_secret_/i.test(cfg.publishableKey);
  const dateToday = () => { const now = new Date(); const offset = now.getTimezoneOffset() * 60000; return new Date(now.getTime() - offset).toISOString().slice(0,10); };
  const note = () => `<div class="notice"><b>가족 공동 가계부:</b> 로그인한 가족의 서버 거래를 사용합니다. 이전 브라우저 로컬 기록은 자동으로 가져오거나 합산하지 않습니다.</div>`;
  const header = () => pageHead('가족 공용 수입·지출', `<button class="btn line" onclick="switchView('home')">대시보드로</button>`);
  const labels = {income:'수입',expense:'지출',fixed:'고정비',variable:'생활비',other:'기타지출'};
  const displayCategory = e => e.entry_type === 'income'
    ? ({other:'일반 수입',salary:'급여',refund:'환급',income:'일반 수입',transfer:'이체 (확인 필요)'}[e.category] || e.category || '일반 수입')
    : (labels[e.category] || e.category || '미분류');
  const entryList = () => monthFilter === 'all' ? entries : entries.filter(e => e.transaction_date.slice(0,7) === monthFilter);
  const summary = rows => ({income:rows.filter(e=>e.entry_type==='income').reduce((s,e)=>s+Number(e.amount),0),expense:rows.filter(e=>e.entry_type==='expense').reduce((s,e)=>s+Number(e.amount),0)});
  function formMarkup() {
    const selected=editing ? entries.find(e=>e.id===editing) : null;
    const v=selected || {transaction_date:dateToday(),entry_type:'expense',description:'',amount:'',category:'variable',payment_method:''};
    const fmtOption=(code,label,chosen)=>`<option value="${code}" ${code===chosen?'selected':''}>${label}</option>`;
    return `<div class="panel" style="margin-top:12px"><div class="flex"><h3>${selected?'공유 거래 수정':'가족 공유 거래 등록'}</h3>${selected?'<button type="button" class="btn line tiny" onclick="cloudV30CancelEdit()">수정 취소</button>':''}</div>
      <p class="hint">이 화면의 거래는 가족 공용 서버에 저장됩니다. 신용카드 사용액과 카드대금 출금은 이중 지출되지 않도록 확인하세요. 기존 v26 자료의 일괄 이전은 별도로 진행합니다.</p>
      <form id="cloudV30EntryForm" onsubmit="cloudV30Save(event)" class="stack">
      <label for="cloudDate">거래 날짜</label><input id="cloudDate" class="control full" type="date" name="date" value="${escapeAttr(v.transaction_date)}" required>
      <label for="cloudType">구분</label><select id="cloudType" class="control full" name="entry_type" onchange="cloudV30TypeChange(this.value)">${fmtOption('expense','지출',v.entry_type)}${fmtOption('income','수입',v.entry_type)}</select>
      <label for="cloudCategory">분류</label><select id="cloudCategory" class="control full" name="category" data-selected="${escapeAttr(v.category||'other')}"></select>
      <label for="cloudName">거래처 / 내용</label><input id="cloudName" class="control full" name="description" maxlength="120" value="${escapeAttr(v.description)}" required placeholder="예: 테스트 카페">
      <label for="cloudAmount">금액 (원)</label><input id="cloudAmount" class="control full" type="number" name="amount" min="1" max="999999999999" step="1" value="${escapeAttr(v.amount)}" required placeholder="예: 1000">
      <label for="cloudPayment">은행 / 카드 / 결제수단 (선택)</label><input id="cloudPayment" class="control full" maxlength="80" name="payment_method" value="${escapeAttr(v.payment_method||'')}" placeholder="예: 하나은행, JADE 카드">
      ${selected?'':(window.financeV131OwnerField?.('manual')||'')}
      <button class="btn" type="submit" ${busy?'disabled':''}>${busy?'저장 중...': selected?'수정 저장':'가족 공용 거래 저장'}</button>
      </form></div>`;
  }
  function fillCategories(type) {
    const node=document.getElementById('cloudCategory'); if(!node)return;
    const old=node.dataset.selected || (type==='income'?'other':'variable');
    const opts=type==='income'?[['other','수입'],['salary','급여'],['refund','환급'],['transfer','이체 (수입 아님 확인 필요)']]:[['variable','생활비'],['fixed','고정비'],['other','기타지출']];
    node.innerHTML=opts.map(([code,label])=>`<option value="${code}" ${code===old?'selected':''}>${label}</option>`).join('');
    node.dataset.selected='';
  }
  function mainContent() {
    if (!validConfig()) return header()+note()+`<div class="panel"><h3>클라우드 연결 설정 필요</h3><p class="hint">cloud/config.example.js를 복사해 cloud/config.js를 만들고, Project URL과 Publishable key를 설정하세요. Secret/service_role 키는 사용하지 마세요.</p></div>`;
    if (state==='loading') return header()+note()+`<div class="panel">클라우드 연결 확인 중...</div>`;
    if (state==='error') return header()+note()+`<div class="panel"><h3>연결 오류</h3><p>${safe(fault)}</p><button class="btn line" onclick="cloudV30Retry()">다시 시도</button></div>`;
    if (!user) return header()+note()+`<div class="panel"><h3>가족 계정 로그인</h3><p class="hint">기존 Supabase 가족 계정으로 로그인하세요. 비밀번호는 가계부 거래 기록에 저장하지 않습니다.</p><form class="stack" onsubmit="cloudV30Login(event)"><label>이메일</label><input name="email" class="control full" type="email" autocomplete="username" required><label>비밀번호</label><input name="password" class="control full" type="password" autocomplete="current-password" required><button class="btn" type="submit" ${busy?'disabled':''}>로그인</button></form><p class="hint" style="margin-top:12px"><a href="./password-reset.html">비밀번호를 잊으셨나요? 이메일로 재설정하기</a></p>${fault?`<p class="notice">${safe(fault)}</p>`:''}</div>`;
    const shown=entryList(), sums=summary(shown);
    const monthOptions=Array.from(new Set(entries.map(e=>e.transaction_date.slice(0,7)))).sort().reverse();
    const monthSelect=`<select class="control" aria-label="조회월" onchange="cloudV30MonthChange(this.value)"><option value="all">전체 기간</option>${monthOptions.map(m=>`<option value="${m}" ${monthFilter===m?'selected':''}>${m}</option>`).join('')}</select>`;
    const rows=shown.length?shown.map(e=>`<div class="listitem"><div class="detail"><div class="name">${safe(e.description)}</div><div class="sub">${safe(e.transaction_date)} · ${safe(displayCategory(e))} · ${safe(e.payment_method||'수단 미지정')} · 등록: ${e.created_by===user.id?safe(profile?.display_name||'본인'):'다른 가족'}</div><div class="flex" style="margin-top:8px;gap:8px"><button type="button" class="btn line tiny" onclick="cloudV30Edit('${e.id}')">수정</button><button type="button" class="btn line tiny" onclick="cloudV30Delete('${e.id}')">삭제</button></div></div><strong class="${e.entry_type==='income'?'pos':'neg'}">${e.entry_type==='income'?'+':'−'}${krw(e.amount)}</strong></div>`).join(''):'<p class="hint">해당 기간의 가족 공유 거래가 없습니다.</p>';
    return header()+note()+`<div class="panel"><div class="flex"><div><b>${safe(profile?.display_name||'가족')} · ${safe(user.email)}</b><div class="hint">${safe(profile?.households?.name||'우리집 가계부')}</div></div><button class="btn secondary" onclick="cloudV30Logout()">로그아웃</button></div></div>
    <div class="grid4" style="margin-top:12px"><div class="panel metric"><div class="k">공유 수입 (현재 조회 조건)</div><div class="v">${krw(sums.income)}</div></div><div class="panel metric"><div class="k">공유 지출 (현재 조회 조건)</div><div class="v">${krw(sums.expense)}</div></div></div>
    <div class="panel" style="margin-top:12px"><div class="flex"><h3>가족 공용 거래</h3><button class="btn line tiny" onclick="cloudV30Refresh()" ${busy?'disabled':''}>새로고침</button></div><div class="flex" style="margin:8px 0">${monthSelect}<span class="hint">${shown.length}건 표시</span></div><p class="hint">최대 10,000건까지 전체 거래를 나눠 조회합니다. 상한을 넘거나 조회 오류가 있으면 합계를 표시하지 않습니다. 새로고침 시 서버 거래를 다시 읽으며 실시간 자동 갱신은 지원하지 않습니다.</p>${rows}</div>${formMarkup()}`;
  }
  function draw(){document.title=data.title;document.getElementById('brand').textContent=data.title;navRender();document.getElementById('main').innerHTML=mainContent();if(user)fillCategories(document.querySelector('#cloudV30EntryForm [name=entry_type]')?.value||'expense');}
  function show(){if(view==='cloudBridgeV30'||(view==='transactions'&&window.cloudV32CloudActive?.()))render();}
  const prevRender=render;
  render=function(){if(view==='cloudBridgeV30')draw();else prevRender();};
  const prevNav=navRender;
  navRender=function(){prevNav();const nav=document.getElementById('desktopNav');if(nav&&!nav.querySelector('[data-cloud-v30]'))nav.insertAdjacentHTML('beforeend',`<button data-cloud-v30="1" class="navbtn ${view==='cloudBridgeV30'?'active':''}" onclick="switchView('cloudBridgeV30')"><span>☁</span> 가족 클라우드</button>`);};
  async function init(){if(!validConfig()){state='invalid';show();return;}state='loading';show();try{const mod=await import('https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm');client=mod.createClient(cfg.url,cfg.publishableKey,{auth:{autoRefreshToken:true,persistSession:true,detectSessionInUrl:true}});const {data:auth,error}=await client.auth.getUser();if(error&&error.name!=='AuthSessionMissingError')throw error;if(auth?.user)await load(auth.user);else{state='ready';show();}}catch(error){state='error';fault='클라우드 연결 실패: '+error.message;show();}}
  // Fetch the complete household ledger in stable pages. Never present a partial sum as total.
  async function fetchLedger(household, maxRows=10000){
    const all=[], pageSize=500;
    for(let offset=0;offset<maxRows;offset+=pageSize){
      const {data:rows,error}=await client.from('ledger_entries')
        .select('id,transaction_date,entry_type,category,description,amount,payment_method,created_by,created_at')
        .eq('household_id',household)
        .order('transaction_date',{ascending:false})
        .order('created_at',{ascending:false})
        .order('id',{ascending:true})
        .range(offset,offset+pageSize-1);
      if(error)throw error;
      all.push(...(rows||[]));
      if((rows||[]).length<pageSize)return all;
    }
    // Exactly maxRows might be complete: check one more record before accepting the result.
    const {data:extra,error}=await client.from('ledger_entries').select('id')
      .eq('household_id',household).range(maxRows,maxRows);
    if(error)throw error;
    if(extra?.length)throw Error('공동 거래가 10,000건을 초과합니다. 일부 거래만으로 합계를 계산하지 않도록 조회를 중단했습니다.');
    return all;
  }
  function invalidateLedger(error){entries=[];editing=null;fault='서버 원장을 완전히 조회하지 못했습니다. 잘못된 합계를 방지하기 위해 화면과 스냅샷을 차단했습니다: '+error.message;state='error';show();}
  async function load(u){
    const {data:members,error:memberError}=await client.from('household_members')
      .select('household_id,display_name,profile_color,households(name)')
      .eq('user_id',u.id).limit(1);
    if(memberError)throw memberError;
    if(!members?.length)throw Error('이 계정은 가족 그룹에 등록되어 있지 않습니다.');
    const m=members[0];
    const records=await fetchLedger(m.household_id);
    user=u;familyId=m.household_id;profile=m;entries=records;
    fault='';state='ready';show();
  }
  window.cloudV30Login=async function(event){event.preventDefault();if(!client||busy)return;const fd=new FormData(event.currentTarget);busy=true;fault='';try{const {data:auth,error}=await client.auth.signInWithPassword({email:String(fd.get('email')||'').trim(),password:String(fd.get('password')||'')});if(error)throw error;await load(auth.user);}catch(error){state='ready';fault='로그인 실패: '+error.message;show();}finally{busy=false;show();}};
  window.cloudV30Logout=async function(){if(!client||busy)return;const {error}=await client.auth.signOut();if(error){alert('로그아웃 실패: '+error.message);return;}user=null;familyId=null;profile=null;entries=[];editing=null;monthFilter='all';state='ready';show();};
  window.cloudV30Refresh=async function(){if(!user||busy)return;busy=true;try{await load(user);}catch(error){invalidateLedger(error);alert('새로고침 실패: '+error.message);}finally{busy=false;show();}};
  window.cloudV30Retry=()=>init();
  window.cloudV30TypeChange=function(type){fillCategories(type);};
  window.cloudV32SharedForm=function(){return Boolean(user && familyId && state==='ready')?formMarkup():'';};
  window.cloudV32FillForm=function(){fillCategories(document.querySelector('#cloudV30EntryForm [name=entry_type]')?.value||'expense');};
  window.cloudV30MonthChange=function(value){monthFilter=/^\d{4}-\d{2}$/.test(value)?value:'all';show();};
  window.cloudV30CancelEdit=function(){editing=null;show();};
  window.cloudV30Edit=function(id){if(!entries.some(e=>e.id===id))return;editing=id;monthFilter='all';if(view!=='cloudBridgeV30' && !(view==='transactions'&&window.cloudV32CloudActive?.()))view='cloudBridgeV30';show();document.getElementById('cloudV30EntryForm')?.scrollIntoView({behavior:'smooth',block:'start'});};
  window.cloudV30Save=async function(event){event.preventDefault();if(!user||!familyId||!client||state!=='ready'||busy)return;
    const fd=new FormData(event.currentTarget);const date=String(fd.get('date')||''),description=String(fd.get('description')||'').trim(),amount=Number(fd.get('amount'));
    const kind=String(fd.get('entry_type')||''),category=String(fd.get('category')||'other'),payment=String(fd.get('payment_method')||'').trim();
    const personalOwner=String(fd.get('personal_owner')||'family');
    if(!/^\d{4}-\d{2}-\d{2}$/.test(date)||!Number.isInteger(amount)||amount<=0||amount>999999999999||!['income','expense'].includes(kind)||!description||description.length>120||payment.length>80){alert('입력한 날짜·거래처·금액을 확인해 주세요.');return;}
    const record={transaction_date:date,entry_type:kind,description,amount,category,payment_method:payment||null};
    if(!editing){
      try{entries=await fetchLedger(familyId);}catch(error){invalidateLedger(error);alert('중복 확인을 위해 전체 거래를 읽을 수 없습니다. 저장을 중단합니다: '+error.message);return;}
      const duplicate=entries.some(e=>e.transaction_date===date&&e.entry_type===kind&&e.description.trim()===description&&Number(e.amount)===amount&&(e.payment_method||'')===payment);
      if(duplicate&&!confirm('같은 날짜·거래처·금액·결제수단의 기록이 이미 있습니다. 실제로 서로 다른 거래라면 계속 진행하세요. 추가하시겠습니까?'))return;
      if(!confirm(`${description} / ${money(amount)}원을 가족 공용 서버에 저장할까요? 가족 클라우드 대시보드와 달력에 반영됩니다. 기존 로컬 가계부와는 별개입니다.`))return;
    }else if(!confirm('가족 공용 거래의 내용을 수정할까요?'))return;
    busy=true;try{let error,data; if(editing){({data,error}=await client.from('ledger_entries').update(record).eq('id',editing).eq('household_id',familyId).select('id').single());}else{({data,error}=await client.from('ledger_entries').insert({...record,household_id:familyId,created_by:user.id}).select('id').single());}if(error)throw error;let ownerWarning='';if(!editing&&personalOwner!=='family'){try{await window.financeV131SaveOwner?.('ledger',data.id,personalOwner);}catch(e){ownerWarning='\n개인 귀속 저장 실패: '+e.message+'\n거래는 정상 저장됐으며 내 금융현황에서 다시 연결할 수 있습니다.';}}editing=null;try{await load(user);alert('가족 공용 DB에 거래가 저장되었습니다.'+ownerWarning);}catch(refreshError){invalidateLedger(refreshError);alert('서버 저장은 완료됐지만 화면 새로고침에 실패했습니다: '+refreshError.message+ownerWarning);}}catch(error){alert('저장 실패: '+error.message);}finally{busy=false;show();}
  };
  window.cloudV30Delete=async function(id){if(!user||!familyId||state!=='ready'||busy)return;const entry=entries.find(e=>e.id===id);if(!entry)return;
    if(!confirm(`${entry.description} / ${money(entry.amount)}원 공유 거래를 서버에서 삭제하시겠습니까? 가족 두 계정에서 모두 사라집니다.`))return;
    busy=true;try{const {data:deleted,error}=await client.from('ledger_entries').delete().eq('id',id).eq('household_id',familyId).select('id');if(error)throw error;if(!deleted?.length)throw Error('삭제할 거래를 찾지 못했습니다.');if(editing===id)editing=null;try{await load(user);alert('가족 공용 거래가 삭제되었습니다.');}catch(refreshError){invalidateLedger(refreshError);alert('서버 삭제는 완료됐지만 화면 새로고침에 실패했습니다: '+refreshError.message);}}catch(error){alert('삭제 실패: '+error.message);}finally{busy=false;show();}
  };
  // Read-only snapshot for the explicit cloud-mode views. Never copies into local data.
  window.cloudV30Snapshot = () => ({
    authenticated: Boolean(user && familyId && state==='ready'), status: state,
    displayName: profile?.display_name || '', householdId: familyId,
    totalFetched: entries.length, truncated: state!=='ready',
    entries: entries.map(e => ({...e}))
  });
  window.cloudV30RefreshForViews = async () => {
    if (!user || busy) return;
    busy = true;
    try { await load(user); } catch(error){invalidateLedger(error);throw error;} finally { busy = false; }
  };
  // Optional display names for exports; household RLS is still enforced.
  window.cloudV12MemberNames = async function(){if(!client||!user||!familyId)throw Error('로그인이 필요합니다.');const {data:rows,error}=await client.from('household_members').select('user_id,display_name').eq('household_id',familyId);if(error)throw error;return Object.fromEntries((rows||[]).filter(r=>r.user_id&&r.display_name).map(r=>[r.user_id,r.display_name]));};
  // v31.0 shared card-planner transport: authenticated client, household-scoped RLS.
  window.cloudV31CardTransport = {
    status: () => ({ready:Boolean(client && user && familyId && state==='ready'), name:profile?.display_name||'', householdId:familyId}),
    async list() {
      if (!client || !user || !familyId) throw Error('가족 클라우드에서 먼저 로그인해 주세요.');
      // Match shared-ledger safety: complete ordered pages, or fail closed.
      const all=[];
      for(let offset=0;offset<10000;offset+=500){
        const {data,error}=await client.from('family_card_events')
          .select('id,household_id,created_by,event_kind,event_date,due_date,amount,card_name,merchant,profile_name,created_at')
          .eq('household_id',familyId).order('event_date',{ascending:false})
          .order('created_at',{ascending:false}).order('id',{ascending:true}).range(offset,offset+499);
        if(error)throw error;
        all.push(...(data||[]));
        if((data||[]).length<500)return all;
      }
      const {data:extra,error}=await client.from('family_card_events').select('id').eq('household_id',familyId).range(10000,10000);
      if(error)throw error;
      if(extra?.length)throw Error('카드 내역 10,000건 초과: 일부 내역만 비교하지 않도록 조회를 중단했습니다.');
      return all;
    },
    async add(record) {
      if(!client||!user||!familyId)throw Error('먼저 로그인해 주세요.');
      const {data,error}=await client.from('family_card_events').insert({...record,household_id:familyId,created_by:user.id}).select('id').single();
      if(error)throw error;return data;
    },
    async remove(id) {
      if(!client||!user||!familyId)throw Error('먼저 로그인해 주세요.');
      const {data,error}=await client.from('family_card_events').delete().eq('id',id).eq('household_id',familyId).select('id');
      if(error)throw error;if(!data?.length)throw Error('삭제할 기록이 없습니다.');
    }
  };
  // v31.3 guarded ledger import: only existing authenticated family membership; RLS applies to writes.
  window.cloudV313ImportTransport = {
    ready: () => Boolean(client && user && familyId && state==='ready'),
    async listAll() {
      if (!client || !user || !familyId) throw Error('로그인이 필요합니다.');
      const result=[];let offset=0;
      for(let page=0;page<20;page++) {
        const {data:items,error}=await client.from('ledger_entries').select('id,transaction_date,entry_type,description,amount,payment_method').eq('household_id',familyId).order('id',{ascending:true}).range(offset,offset+499);
        if(error) throw error;
        result.push(...(items||[]));
        if((items||[]).length<500)return result;
        offset+=500;
      }
      throw Error('조회 제한을 초과하여 자동 등록을 중단합니다.');
    },
    async add(record) {
      if(!client||!user||!familyId)throw Error('로그인 정보가 없습니다.');
      const {data,error}=await client.from('ledger_entries').insert({...record,household_id:familyId,created_by:user.id}).select('id').single();
      if(error)throw error;
      return data;
    }
  };
  // v39.4: annotated import is a single atomic insert. Requires explicit safe SQL upgrade.
  window.cloudV394AnnotatedImport = {
    ready: () => Boolean(client && user && familyId && state==='ready'),
    async listAll() {
      if(!client||!user||!familyId) throw Error('가족 계정 로그인이 필요합니다.');
      const sourceFamily=familyId, result=[];let offset=0;
      for(let page=0;page<20;page++){
        const {data,error}=await client.from('ledger_entries')
          .select('id,transaction_date,entry_type,description,amount,payment_method,source_key,detail_category,entry_memo')
          .eq('household_id',sourceFamily).order('id',{ascending:true}).range(offset,offset+499);
        if(error)throw Error('v39.4 DB 설정이 필요하거나 조회에 실패했습니다: '+error.message);
        if(familyId!==sourceFamily)throw Error('가족 계정이 변경됐습니다.');
        result.push(...(data||[]));
        if((data||[]).length<500)return result;
        offset+=500;
      }
      throw Error('서버 조회 상한에 도달했습니다. 등록을 중단합니다.');
    },
    async add(record){
      if(!client||!user||!familyId)throw Error('로그인이 필요합니다.');
      if(!record||!record.source_key||!record.transaction_date||!record.entry_type)throw Error('원본 식별값이 없어 등록할 수 없습니다.');
      const sourceFamily=familyId,sourceUser=user.id;
      const {data,error}=await client.from('ledger_entries')
        .insert({...record,household_id:sourceFamily,created_by:sourceUser}).select('id').single();
      if(error)throw error;
      if(familyId!==sourceFamily)throw Error('저장 후 계정이 변경됐습니다. 다시 조회해 주세요.');
      return data;
    }
  };
  // v33: shared fixed items and 3-month recurring candidates; authorized by Supabase RLS.
  window.cloudV33FixedTransport = {
    status: () => ({ready: Boolean(client&&user&&familyId&&state==='ready'), userId:user?.id||null}),
    async list() {
      if(!client||!user||!familyId)throw Error('가족 클라우드 로그인이 필요합니다.');
      const {data,error}=await client.from('family_fixed_items').select('id,household_id,created_by,name,category,payment_method,expected_amount,due_day,memo,active,created_at,updated_at').eq('household_id',familyId).order('active',{ascending:false}).order('name',{ascending:true}).limit(500);
      if(error)throw error;if(data?.length>=500)throw Error('고정비가 500건 이상이라 일부만 조회될 수 있어 작업을 중단합니다.');return data||[];
    },
    async add(record){if(!client||!user||!familyId)throw Error('로그인이 필요합니다.');const {error}=await client.from('family_fixed_items').insert({...record,household_id:familyId,created_by:user.id}).select('id').single();if(error)throw error;},
    async update(id,record){if(!client||!user||!familyId)throw Error('로그인이 필요합니다.');const {data,error}=await client.from('family_fixed_items').update(record).eq('id',id).eq('household_id',familyId).select('id').single();if(error)throw error;if(!data)throw Error('수정할 항목을 찾지 못했습니다.');},
    async remove(id){if(!client||!user||!familyId)throw Error('로그인이 필요합니다.');const {data,error}=await client.from('family_fixed_items').delete().eq('id',id).eq('household_id',familyId).select('id');if(error)throw error;if(!data?.length)throw Error('삭제할 항목이 없습니다.');},
    async listDecisions(){if(!client||!user||!familyId)throw Error('로그인이 필요합니다.');const {data,error}=await client.from('family_recurring_decisions').select('candidate_key,decision').eq('household_id',familyId).limit(500);if(error)throw error;if(data?.length>=500)throw Error('후보 제외 기록이 많아 일부만 조회되었습니다.');return data||[];},
    async dismiss(candidateKey){if(!client||!user||!familyId)throw Error('로그인이 필요합니다.');const {error}=await client.from('family_recurring_decisions').upsert({household_id:familyId,candidate_key:candidateKey,decision:'dismissed',created_by:user.id},{onConflict:'household_id,candidate_key'});if(error)throw error;},
    async ledgerRecent(){
      if(!client||!user||!familyId)throw Error('로그인이 필요합니다.');
      const now=new Date(),start=new Date(now.getFullYear(),now.getMonth()-3,1);
      const from=start.getFullYear()+'-'+String(start.getMonth()+1).padStart(2,'0')+'-01';
      const end=now.getFullYear()+'-'+String(now.getMonth()+1).padStart(2,'0')+'-01';
      const results=[];
      for(let offset=0;offset<2000;offset+=500){
        const {data,error}=await client.from('ledger_entries').select('id,transaction_date,entry_type,description,amount,payment_method,category').eq('household_id',familyId).gte('transaction_date',from).lt('transaction_date',end).order('transaction_date',{ascending:false}).order('id',{ascending:true}).range(offset,offset+499);
        if(error)throw error;results.push(...(data||[]));if((data||[]).length<500)return results;
      }
      throw Error('최근 3개월 거래가 2,000건 이상입니다. 일부 자료로 반복 후보를 제안하지 않습니다.');
    }
  };
  // v37 shared savings/debts, plan events, monthly budgets and backup transport.
  window.cloudV37Transport = {
    status: () => ({ready: Boolean(client&&user&&familyId&&state==='ready'), householdId:familyId, userId:user?.id||null}),
    async query(table, columns, opts={}) {
      if(!client||!user||!familyId)throw Error('가족 클라우드 로그인이 필요합니다.');
      // Supabase returns up to 1,000 rows per request by default. Page through results
      // instead of silently dropping records or failing when there are exactly 500.
      const cap=Number.isSafeInteger(opts.limit)&&opts.limit>0?opts.limit:10000;
      if(cap>10000)throw Error('최대 조회 건수는 10,000건입니다.');
      const rows=[];
      const pageSize=Math.min(500,cap);
      for(let offset=0;offset<cap;offset+=pageSize){
        const count=Math.min(pageSize,cap-offset);
        let q=client.from(table).select(columns).eq('household_id',familyId);
        // A recurring decision is keyed by (household_id, candidate_key); this table has no id column.
        const rowKey=table==='family_recurring_decisions'?'candidate_key':'id';
        if(opts.order)q=q.order(opts.order,{ascending:opts.ascending??false});
        // Stable secondary ordering prevents records being skipped at page boundaries.
        if(opts.order!==rowKey)q=q.order(rowKey,{ascending:true});
        const {data,error}=await q.range(offset,offset+count-1);
        if(error)throw error;
        rows.push(...(data||[]));
        if((data||[]).length<count)return rows;
      }
      // One further row distinguishes a complete result of exactly cap records
      // from an incomplete result. Never export a misleading partial backup.
      const key=table==='family_recurring_decisions'?'candidate_key':'id';
      const {data:extra,error:extraError}=await client.from(table).select(key).eq('household_id',familyId).range(cap,cap);
      if(extraError)throw extraError;
      if(extra?.length)throw Error(`데이터가 ${cap}건을 초과합니다. 누락 방지를 위해 조회를 중단합니다.`);
      return rows;
    },
    async insert(table, payload) {
      if(!client||!user||!familyId)throw Error('가족 클라우드 로그인이 필요합니다.');
      const key=table==='family_recurring_decisions'?'candidate_key':'id';
      const {data,error}=await client.from(table).insert({...payload,household_id:familyId,created_by:user.id}).select(key).single();
      if(error)throw error;return data;
    },
    async change(table,id,payload){
      if(!client||!user||!familyId)throw Error('가족 클라우드 로그인이 필요합니다.');
      const {data,error}=await client.from(table).update(payload).eq('id',id).eq('household_id',familyId).select('id').single();
      if(error)throw error;return data;
    },
    async remove(table,id){
      if(!client||!user||!familyId)throw Error('가족 클라우드 로그인이 필요합니다.');
      const key=table==='family_recurring_decisions'?'candidate_key':'id';
      const {data,error}=await client.from(table).delete().eq(key,id).eq('household_id',familyId).select(key);
      if(error)throw error;if(!data?.length)throw Error('삭제할 자료가 없습니다.');
    },
    async saveBudget(month,values){
      if(!client||!user||!familyId)throw Error('가족 클라우드 로그인이 필요합니다.');
      const {error}=await client.from('family_monthly_budgets').upsert({...values,month,household_id:familyId,created_by:user.id},{onConflict:'household_id,month'});
      if(error)throw error;
    },
    async ledgerAll(){
      if(!client||!user||!familyId)throw Error('가족 클라우드 로그인이 필요합니다.');
      const all=[];
      for(let offset=0;offset<10000;offset+=500){
        const {data,error}=await client.from('ledger_entries').select('id,household_id,created_by,transaction_date,entry_type,description,amount,category,payment_method,created_at').eq('household_id',familyId).order('id',{ascending:true}).range(offset,offset+499);
        if(error)throw error;all.push(...(data||[]));if((data||[]).length<500)return all;
      }
      const {data:extra,error}=await client.from('ledger_entries').select('id').eq('household_id',familyId).range(10000,10000);
      if(error)throw error;
      if(extra?.length)throw Error('거래 10,000건 초과: 불완전 백업을 만들지 않습니다.');
      return all;
    }
  };
  render();init();
})();
