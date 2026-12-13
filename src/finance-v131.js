/* v1.3.1 : Consolidated navigation + explicit owner attribution.
   All ownership metadata is stored separately from the shared ledger.
   No historical entry is implicitly assigned to whoever entered it. */
(function () {
  'use strict';
  const T = () => window.cloudV37Transport;
  const x = v => String(v ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const uid = value => /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
  let members = null, memberUser = '', loading = null;
  const saved = {manual:'self',import:'self'};
  const selected = new Set();
  let filterType='ledger', filterMonth='all', applyBusy=false, notice='';
  const currentUser = () => T()?.status()?.userId || '';
  const validMember = id => (members || []).some(m => m.id === id);
  const options = () => {
    const opts=[['self','내 거래'],['family','가족 공용 (개인 통계 제외)']];
    for (const m of members || []) if (m.id !== currentUser()) opts.push(['user:'+m.id,m.name+'님의 거래']);
    return opts;
  };
  window.financeV131LoadMembers = async () => {
    const u=currentUser();
    if(!u)throw Error('가족 계정 로그인이 필요합니다.');
    if(members && memberUser===u)return members;
    if(loading)return loading;
    loading=(async()=>{
      const names=await window.cloudV12MemberNames();
      if(currentUser()!==u)throw Error('로그인 계정이 바뀌었습니다.');
      members=Object.entries(names).filter(([id,name])=>uid(id)&&name).map(([id,name])=>({id,name:String(name).slice(0,50)}));
      if(!members.some(m=>m.id===u))members.push({id:u,name:'본인'});
      memberUser=u;
      return members;
    })();
    try{return await loading;}finally{loading=null;}
  };
  window.financeV131OwnerField = context => {
    const choice=saved[context]||'self';
    const selectName=context==='manual'?'personal_owner':'import_owner';
    const handler=context==='manual'?'financeV131RememberOwner(\'manual\',this.value)':'financeV131RememberOwner(\'import\',this.value)';
    return `<div class="panel v131-owner-box" style="margin:12px 0"><label for="v131-${context}"><b>이 거래는 누구의 거래인가요?</b></label><select class="control full" id="v131-${context}" name="${selectName}" onfocus="financeV131EnsureOwnerOptions(this)" onchange="${handler}">${options().map(([id,label])=>`<option value="${x(id)}" ${id===choice?'selected':''}>${x(label)}</option>`).join('')}</select><p class="hint">공동 가계부에는 언제나 포함됩니다. ‘내 거래’로 지정하면 내 금융현황에도 표시됩니다. 다른 가족 구성원의 거래를 선택하려면 위 선택창을 열어주세요.</p></div>`;
  };
  window.financeV131RememberOwner=(context,value)=>{
    if(!['manual','import'].includes(context))return;
    if(!['self','family'].includes(value)&&!/^user:[0-9a-f-]{36}$/i.test(value))return;
    saved[context]=value;
    if(context==='import')window.financeV12SetOwner?.(value);
  };
  window.financeV131EnsureOwnerOptions=async select=>{
    if (!select || select.dataset.fetching==='1')return;
    select.dataset.fetching='1';
    const old=select.value;
    try {
      await window.financeV131LoadMembers();
      if(!select.isConnected)return;
      select.innerHTML=options().map(([id,name])=>`<option value="${x(id)}">${x(name)}</option>`).join('');
      if(options().some(([id])=>id===old))select.value=old;
    }catch(e){console.warn('구성원 불러오기 실패:',e.message);}
    finally{select.dataset.fetching='0';}
  };
  function ownerId(choice){
    if(choice==='family')return null;
    if(choice==='self')return currentUser();
    if(/^user:[0-9a-f-]{36}$/i.test(choice)){
      const id=choice.slice(5);
      if(!validMember(id))throw Error('선택한 가족 구성원을 확인할 수 없습니다. 계정 목록을 다시 불러오세요.');
      return id;
    }
    throw Error('거래 소유자 선택값이 올바르지 않습니다.');
  }
  window.financeV131SaveOwner=async (kind,itemId,choice)=>{
    if(!['ledger','card','fixed'].includes(kind) || !uid(String(itemId))) throw Error('거래 식별값이 잘못되었습니다.');
    if(choice==='family')return;
    const owner=ownerId(choice);
    if(!owner) return;
    if(!T()?.status()?.ready)throw Error('로그인 연결이 끊겼습니다.');
    // Read own and authored rows so a retry cannot silently change another person's assignment.
    const rows=await T().query('family_personal_attributions','id,item_kind,item_id,owner_user_id,created_by',{limit:10000});
    const found=rows.find(r=>r.item_kind===kind && r.item_id===String(itemId));
    if(found){
      if(found.owner_user_id===owner)return;
      throw Error('이미 귀속된 기록입니다. 내 금융현황에서 기존 귀속을 해제한 뒤 다시 지정하세요.');
    }
    await T().insert('family_personal_attributions',{item_kind:kind,item_id:String(itemId),owner_user_id:owner});
  };
  const itemList = state => ({ledger:state.ledger||[],card:state.cards||[],fixed:state.fixed||[]});
  const key = (kind,id) => kind+'|'+String(id);
  const kindNames={ledger:'수입·지출',card:'카드 예정·결제',fixed:'고정비'};
  const describe=(kind,r)=>kind==='ledger'?`${r.transaction_date} · ${r.description}`:kind==='card'?`${r.due_date||r.event_date||'날짜 없음'} · ${r.card_name||r.merchant||'카드'}`:`${r.name||''} · 매월 ${r.due_day||'?'}일`;
  const amount=(kind,r)=>Number(kind==='fixed'?r.expected_amount:r.amount||0).toLocaleString('ko-KR')+'원';
  const visible = data => (itemList(data)[filterType]||[]).filter(r=>filterMonth==='all'||filterType!=='ledger'||String(r.transaction_date||'').slice(0,7)===filterMonth).slice(0,1000);
  window.financeV131BatchPanel=data=>{
    const u=currentUser();
    if(memberUser!==u){members=null;memberUser='';}
    const list=visible(data),all=itemList(data);
    const owned=new Map((data.owners||[]).map(r=>[key(r.item_kind,r.item_id),r]));
    const monthChoices=[...new Set((data.ledger||[]).map(r=>String(r.transaction_date||'').slice(0,7)).filter(a=>/^\d{4}-\d{2}$/.test(a)))].sort().reverse();
    return `<section class="panel v13stack" id="v131-batch"><h3>기존 거래 개인별 일괄 연결</h3><p class="hint">기존 수입·지출 금액은 바꾸지 않습니다. 실제 거래 소유자를 확인한 뒤 선택하세요. 등록자와 소유자가 같다고 자동 연결하지 않습니다.</p>
      <div class="filters"><label>거래 종류<select class="control" onchange="financeV131Filter('kind',this.value)">${Object.entries(kindNames).map(([v,n])=>`<option value="${v}" ${filterType===v?'selected':''}>${n} (${all[v].length})</option>`).join('')}</select></label>
      ${filterType==='ledger'?`<label>조회 월<select class="control" onchange="financeV131Filter('month',this.value)"><option value="all">전체 기간</option>${monthChoices.map(m=>`<option value="${m}" ${filterMonth===m?'selected':''}>${m}</option>`).join('')}</select></label>`:''}</div>
      <div class="filters"><label>연결할 구성원<select class="control" id="v131BatchOwner" onfocus="financeV131EnsureOwnerOptions(this)">${options().map(([k,v])=>`<option value="${x(k)}">${x(v)}</option>`).join('')}</select></label>
      <button type="button" class="btn line tiny" onclick="financeV131SelectVisible()">현재 목록 선택</button><button type="button" class="btn line tiny" onclick="financeV131ClearSelection()">선택 해제</button></div>
      <p class="hint">선택 ${selected.size}건 · 화면 ${list.length}건 ${list.length===1000?'(최대 1000건 표시)':''}</p>
      <div class="v13details" style="max-height:340px;overflow:auto">${list.map(r=>{const k=key(filterType,r.id),assigned=owned.get(k);const label=assigned?(assigned.owner_user_id===u?'내 거래로 연결됨':assigned.created_by===u?'다른 가족에게 연결함':'다른 구성원에게 연결됨'):'미연결';return `<label class="v13row" style="font-weight:normal;padding:7px 0;border-bottom:1px solid #e9eeee"><span><input type="checkbox" class="v13checkbox" ${selected.has(k)?'checked':''} onchange="financeV131BatchToggle('${filterType}','${x(r.id)}',this.checked)"> ${x(describe(filterType,r))}<small class="hint"> · ${x(label)}</small></span><b>${x(amount(filterType,r))}</b></label>`;}).join('')||'<p class="hint">대상 거래가 없습니다.</p>'}</div>
      <button class="btn" type="button" ${applyBusy?'disabled':''} onclick="financeV131ApplyBatch()">선택 거래 귀속 일괄 적용</button>${notice?`<div class="notice">${x(notice)}</div>`:''}
    </section>`;
  };
  window.financeV131Filter=(type,value)=>{if(type==='kind'&&kindNames[value]){filterType=value;filterMonth='all';}if(type==='month'&&(value==='all'||/^\d{4}-\d{2}$/.test(value)))filterMonth=value;window.financeV13PersonalDraw?.();};
  window.financeV131BatchToggle=(kind,id,yes)=>{const k=key(kind,id);if(yes)selected.add(k);else selected.delete(k);};
  window.financeV131SelectVisible=()=>{
    const rows=document.querySelectorAll('#v131-batch .v13details input[type=checkbox]');
    const entries=Array.from(rows).slice(0,1000);
    entries.forEach(el=>{const m=el.getAttribute('onchange')?.match(/^financeV131BatchToggle\('([^']+)','([^']+)'/);if(m){selected.add(key(m[1],m[2]));el.checked=true;}});
    const line=document.querySelector('#v131-batch p.hint:nth-of-type(2)');if(line)line.textContent=`선택 ${selected.size}건 · 화면 ${entries.length}건`;
  };
  window.financeV131ClearSelection=()=>{selected.clear();window.financeV13PersonalDraw?.();};
  window.financeV131ApplyBatch=async()=>{
    if(applyBusy)return;
    const ownerChoice=document.getElementById('v131BatchOwner')?.value||'self';
    const u=currentUser();if(!u)return alert('다시 로그인하세요.');
    let dest;
    try{dest=ownerId(ownerChoice);}catch(e){return alert(e.message);}
    const targets=[...selected];if(!targets.length)return alert('연결할 거래를 선택해 주세요.');
    if(!confirm(`${targets.length}건을 ${dest?'선택한 구성원의 거래로 연결':'가족 공용(개인 통계 제외)'}할까요? 기존 금액·분류는 바뀌지 않습니다.`))return;
    applyBusy=true;let done=0,skipped=0,failed=0;
    try{
      const q=T(),all=await q.query('family_personal_attributions','id,item_kind,item_id,owner_user_id,created_by',{limit:10000});
      const available=new Map(all.map(r=>[key(r.item_kind,r.item_id),r]));
      const lists=itemList({ledger:await q.ledgerAll(),cards:await q.query('family_card_events','*',{limit:10000}),fixed:await q.query('family_fixed_items','*',{limit:10000})});
      for(const k of targets){
        const sep=k.indexOf('|'),kind=k.slice(0,sep),id=k.slice(sep+1);
        if(!lists[kind]?.some(r=>String(r.id)===id)){failed++;continue;}
        const prev=available.get(k);
        try {
          if(prev){
            if(prev.owner_user_id===dest){skipped++;selected.delete(k);continue;}
            if(prev.created_by!==u && prev.owner_user_id!==u){failed++;continue;}
            if(dest){
              await q.change('family_personal_attributions',prev.id,{owner_user_id:dest});
              available.set(k,{...prev,owner_user_id:dest});
              done++;selected.delete(k);continue;
            }
            await q.remove('family_personal_attributions',prev.id);
            available.delete(k);
          }
          if(dest){
            const row=await q.insert('family_personal_attributions',{item_kind:kind,item_id:id,owner_user_id:dest});
            available.set(k,{...row,owner_user_id:dest,created_by:u,item_kind:kind,item_id:id});
          }
          done++;selected.delete(k);
        } catch(e){failed++;}
      }
      notice=`개인 연결 처리: ${done}건 적용, ${skipped}건 이미 연결, ${failed}건 보류. ${failed?'보류 항목은 변경하지 않았습니다.':'완료되었습니다.'}`;
      await window.financeV13PersonalReload?.();
    } catch(e){notice='일괄 연결 중단: '+e.message+' — 기존 가족 원장은 변경되지 않았습니다.';}
    finally{applyBusy=false;window.financeV13PersonalDraw?.();}
  };
  window.FinanceV131Test={ownerId,key,options};
})();
