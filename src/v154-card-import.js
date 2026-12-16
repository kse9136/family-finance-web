/* v1.5.4.1 — one-time bank card payment import, without inserting into spending ledger.
   Excel data is held in browser memory and is never bundled in public website files.
*/
(function(){
'use strict';
const T=()=>window.cloudV37Transport;
let pending=null,busy=false,message='';
const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const money=x=>Number(x||0).toLocaleString('ko-KR')+'원';
const key=r=>[r.event_kind,r.event_date,String(r.card_name||'').trim().toLowerCase(),Number(r.amount),String(r.profile_name||'').trim()].join('|');
function sess(){const s=T()?.status?.();if(!s?.ready||!s.userId||!s.householdId)throw Error('로그인 상태를 확인해 주세요.');return {user:s.userId,household:s.householdId};}
function same(s){const now=sess();if(s.user!==now.user||s.household!==now.household)throw Error('로그인 계정이 달라져 중단했습니다.');}
function notice(text){message=text;const el=document.getElementById('v154CardImportStatus');if(el)el.textContent=text;}
async function loadXlsx(){
 if(window.XLSX)return window.XLSX;
 const sources=['https://cdn.sheetjs.com/xlsx-0.20.3/package/dist/xlsx.full.min.js','https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js'];
 for(const url of sources){
  const success=await new Promise(resolve=>{const script=document.createElement('script');let settled=false;
   const finish=ok=>{if(settled)return;settled=true;clearTimeout(timer);if(!ok)script.remove();resolve(ok&&Boolean(window.XLSX));};
   const timer=setTimeout(()=>finish(false),8000);script.src=url;script.async=true;script.onload=()=>finish(true);script.onerror=()=>finish(false);document.head.appendChild(script);
  });if(success)return window.XLSX;
 }
 throw Error('엑셀을 여는 데 실패했습니다. 인터넷 연결을 확인해 주세요.');
}
function interpret(sheet,lib){
 const all=lib.utils.sheet_to_json(sheet,{header:1,raw:false,defval:''});
 const expected=['출금일','카드사','출금액','관리계정','출금계좌','원본번호'];
 if(!all.length||expected.some((n,i)=>String(all[0][i]||'').trim()!==n))throw Error('카드대금 출금 등록용 엑셀의 제목 행이 다릅니다.');
 if(all.length>2001)throw Error('한 번에 2,000건까지 확인할 수 있습니다.');
 const rows=[];const used=new Set();
 for(const [index,r] of all.slice(1).entries()){
  if(!r.some(x=>String(x||'').trim()))continue;
  const date=String(r[0]||'').trim();const name=String(r[1]||'').trim();const amount=Number(String(r[2]).replace(/[,원\s]/g,''));const owner=String(r[3]||'').trim();
  if(!/^20\d\d-(0[1-9]|1[0-2])-([0-2]\d|3[01])$/.test(date)||new Date(Date.UTC(Number(date.slice(0,4)),Number(date.slice(5,7))-1,Number(date.slice(8,10)))).toISOString().slice(0,10)!==date)throw Error((index+2)+'행 출금일을 확인해 주세요.');
  if(!['시응','수민'].includes(owner)||!/카드/.test(name)||/체크/.test(name)||!Number.isSafeInteger(amount)||amount<=0||amount>1e10)throw Error((index+2)+'행 카드명·금액·관리계정을 확인해 주세요.');
  const v={event_kind:'payment',event_date:date,due_date:null,amount,card_name:name,profile_name:owner,merchant:null};
  const id=key(v);if(used.has(id))throw Error((index+2)+'행에 앞선 행과 동일한 출금이 있습니다. 별도 거래인지 확인해 주세요.');used.add(id);rows.push(v);
 }
 if(!rows.length)throw Error('출금 거래가 들어 있지 않습니다.');
 return rows;
}
async function compare(s,rows){
 const existing=await T().query('family_card_events','*',{limit:10000});same(s);
 const previous=new Set(existing.filter(x=>x.event_kind==='payment').map(key));
 return {missing:rows.filter(x=>!previous.has(key(x))),already:rows.filter(x=>previous.has(key(x)))};
}
window.v154ReadCardPayments=async input=>{
 if(busy)return;const file=input?.files?.[0];if(!file)return;
 pending=null;if(file.size>5*1024*1024){notice('파일은 5MB 이하로 선택해 주세요.');return;}
 busy=true;notice('카드대금 출금과 기존 등록 내역을 비교하고 있습니다.');
 try{
  const s=sess();const lib=await loadXlsx();same(s);
  const book=lib.read(await file.arrayBuffer(),{type:'array'});
  if(!book.SheetNames.includes('카드대금 출금'))throw Error('카드대금 출금 시트가 없습니다.');
  const rows=interpret(book.Sheets['카드대금 출금'],lib);
  const plan=await compare(s,rows);pending={s,rows};
  notice('엑셀 '+rows.length+'건 / 이미 저장 '+plan.already.length+'건 / 추가 가능 '+plan.missing.length+'건 ('+money(plan.missing.reduce((a,r)=>a+r.amount,0))+'). 기존 소비 지출에는 추가하지 않습니다.');
 }catch(e){notice('가져오기 확인 실패: '+e.message);pending=null;}
 finally{busy=false;const button=document.getElementById('v154CardImportApply');if(button)button.disabled=!pending;}
};
window.v154ApplyCardPayments=async()=>{
 if(busy||!pending)return;
 const {s,rows}=pending;let completed=0;
 busy=true;const btn=document.getElementById('v154CardImportApply');if(btn)btn.disabled=true;
 try{
  same(s);const plan=await compare(s,rows);
  if(!plan.missing.length){notice('모든 카드대금이 이미 저장되어 있습니다.');return;}
  if(!confirm('은행 출금으로 확인된 카드대금 '+plan.missing.length+'건, '+money(plan.missing.reduce((a,x)=>a+x.amount,0))+'을 카드대금 기록에 추가할까요? 일반 소비 지출은 변경하지 않습니다.'))return;
  for(const row of plan.missing){
   same(s);
   // Retry-safe exact match before each write. Avoids overwriting an existing record.
   const recent=await compare(s,[row]);if(!recent.missing.length)continue;
   await T().insert('family_card_events',row);completed++;
   notice('카드대금 기록 저장 중: '+completed+' / '+plan.missing.length+'건');
  }
  notice('카드대금 출금 '+completed+'건 등록 완료. 카드 화면을 새로고침하면 반영됩니다. 기존 수입·지출에는 다시 더하지 않았습니다.');
  pending=null;
 }catch(e){notice('등록 중단: 이번 작업에서 '+completed+'건 저장했습니다. '+e.message+' · 같은 파일을 다시 선택하면 이미 저장된 거래는 제외됩니다.');pending=null;}
 finally{busy=false;if(btn)btn.disabled=true;}
};
function panel(){
 if(typeof view==='undefined'||view!=='cloudCardV31'||!T()?.status?.().ready)return;
 const main=document.getElementById('main');if(!main||main.querySelector('#v154CardImport'))return;
 const el=document.createElement('section');el.id='v154CardImport';el.className='panel';el.style.margin='14px 0';
 el.innerHTML='<h3>은행에서 빠져나간 카드대금 가져오기</h3><p class="hint">이전에 제외한 카드대금 출금만 별도 기록합니다. 이미 입력된 소비 내역에는 다시 더하지 않습니다. 등록 전 중복 건수를 자동으로 확인합니다.</p><input class="control full" type="file" accept=".xlsx" aria-label="카드대금 출금 엑셀" onchange="v154ReadCardPayments(this)"><p id="v154CardImportStatus" class="hint" role="status">'+esc(message||'카드대금 출금 등록용 엑셀 파일을 선택하세요.')+'</p><button type="button" id="v154CardImportApply" class="btn" disabled onclick="v154ApplyCardPayments()">확인된 카드대금만 저장</button>';
 main.appendChild(el);
}
let queued=false;const main=document.getElementById('main');
if(main){const observer=new MutationObserver(()=>{if(queued)return;queued=true;Promise.resolve().then(()=>{queued=false;panel();});});observer.observe(main,{childList:true,subtree:false});}
panel();
window.V154CardImportTest={interpret,key};
})();
