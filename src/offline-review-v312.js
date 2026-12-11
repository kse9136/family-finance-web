/* v31.2 personal transaction offline reconciliation: no server or storage writes */
(function(){
 'use strict';
 let reference=null,incoming=null,results=null,warning='';
 const csvParse=(s)=>{s=s.replace(/^\uFEFF/,'');let res=[],row=[],cell='',quote=false;for(let i=0;i<s.length;i++){const c=s[i];if(quote){if(c==='"'&&s[i+1]==='"'){cell+='"';i++}else if(c==='"')quote=false;else cell+=c;}else if(c==='"')quote=true;else if(c===','){row.push(cell);cell='';}else if(c==='\r'||c==='\n'){if(c==='\r'&&s[i+1]==='\n')i++;row.push(cell);if(row.some(t=>t.trim()))res.push(row);row=[];cell='';}else cell+=c;}if(quote)throw Error('CSV 인용부호를 확인해 주세요.');row.push(cell);if(row.some(t=>t.trim()))res.push(row);return res;};
 const safe=s=>esc(String(s??''));
 const nrm=s=>String(s??'').toLowerCase().normalize('NFKC').replace(/[\s()\[\]_.,·\-]/g,'').replace(/주식회사|㈜|classic|1690/g,'').replace(/kicc|나이스/g,'');
 const family=s=>{const t=nrm(s);if(/jade|하나카드/.test(t))return 'hana-card';if(/하나은행/.test(t))return 'hana-bank';if(/국민|kb/.test(t))return 'kb';if(/롯데/.test(t))return 'lotte';return t;};
 const amount=v=>Number(String(v??'').replace(/[,원\s]/g,''));
 const header=['날짜','금액','거래처','금융기관','거래유형','비고'];
 const read=t=>{const rows=csvParse(t);if(!rows.length||!header.slice(0,4).every(k=>rows[0].includes(k)))throw Error('필수 열: 날짜,금액,거래처,금융기관');if(rows.length>2501)throw Error('한 파일 최대 2,500건까지 비교합니다.');const map=Object.fromEntries(header.map(k=>[k,rows[0].indexOf(k)]));return rows.slice(1).map((r,i)=>({line:i+2,date:(r[map['날짜']]||'').trim(),amount:amount(r[map['금액']]),merchant:(r[map['거래처']]||'').trim(),institution:(r[map['금융기관']]||'').trim(),kind:map['거래유형']<0?'':(r[map['거래유형']]||'').trim(),memo:map['비고']<0?'':(r[map['비고']]||'').trim()}));};
 const sameType=(a,b)=>!a.kind||!b.kind||a.kind===b.kind;
 function compare(ref,add){const prior=[...ref],seen=[];return add.map(r=>{let status='신규 후보',detail='기준 자료에서 같은 거래를 찾지 못함',hit=null;
 if(!/^\d{4}-\d{2}-\d{2}$/.test(r.date)||!r.merchant||!r.institution||!Number.isSafeInteger(r.amount)||r.amount===0){status='형식 확인';detail='날짜·금액·거래처·금융기관 확인';}
 else {const candidates=[...prior,...seen].filter(x=>x.date===r.date&&x.amount===r.amount&&sameType(x,r));const exact=candidates.find(x=>nrm(x.merchant)===nrm(r.merchant)&&family(x.institution)===family(r.institution));if(exact){status='중복 후보';detail='날짜·금액·거래처·기관 일치';hit=exact;}else if(candidates.length){status='확인 필요';detail='날짜·금액 일치, 거래처 또는 기관 확인 필요';hit=candidates[0];}}
 if(status!=='형식 확인')seen.push(r);return {...r,status,detail,match:hit?`${hit.date} / ${hit.merchant} / ${hit.institution}`:''};});}
 const csvEscape=s=>'"'+String(s??'').replace(/"/g,'""')+'"';
 const saveCSV=(rows,name)=>{const body='\uFEFF'+rows.map(r=>r.map(csvEscape).join(',')).join('\r\n');const blob=new Blob([body],{type:'text/csv;charset=utf-8'}),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);};
 const summary=()=>results?['중복 후보','확인 필요','신규 후보','형식 확인'].map(k=>`${k} ${results.filter(x=>x.status===k).length}건`).join(' · '):'';
 const info=()=>`<div class="notice"><b>오프라인 비교 전용:</b> 파일 내용은 이 브라우저 안에서만 읽습니다. 자동 저장·Supabase 전송·대시보드 합산·기존 자료 수정 기능이 없습니다. 은행 계좌 출금과 카드 결제 내역의 교차 중복은 자동 확정하지 않으므로 직접 확인하세요.</div>`;
 const markup=()=>pageHead('거래 중복 검토 — v31.2')+info()+`<div class="panel" style="margin-top:15px"><h3>① 기존 거래 기준 파일</h3><p class="hint">함께 제공한 <b>개인용 v26 거래 기준 CSV</b>를 선택하세요. 가계부 프로그램 ZIP 안에는 이 금융자료가 포함되어 있지 않습니다.</p><input id="v312ref" type="file" accept=".csv,text/csv" onchange="v312Load(event,'reference')"><p class="hint">${reference?`기준 자료 ${reference.length}건 읽음`:'아직 선택하지 않음'}</p></div>
 <div class="panel" style="margin-top:15px"><h3>② 새로 추가할 거래 CSV</h3><p class="hint">검토할 거래 목록을 선택하세요. 형식: 날짜,금액,거래처,금융기관,거래유형,비고. 수입은 +금액, 출금은 -금액으로 입력할 수 있습니다. 같은 은행·카드 거래는 같은 부호로 통일해 주세요.</p><input id="v312incoming" type="file" accept=".csv,text/csv" onchange="v312Load(event,'incoming')"><p class="hint">${incoming?`추가 후보 ${incoming.length}건 읽음`:'아직 선택하지 않음'}</p><button class="btn line" onclick="v312Template()">빈 거래 CSV 양식 받기</button></div>
 <div class="panel" style="margin-top:15px"><div class="flex"><h3>③ 중복 비교 결과</h3><button class="btn" ${!reference||!incoming?'disabled':''} onclick="v312Compare()">비교하기</button></div>${warning?`<p class="notice" role="alert">${safe(warning)}</p>`:''}${results?`<p><b>${summary()}</b></p><p class="hint">중복 후보도 자동 삭제되지 않습니다. 신규 후보는 v26 파일 안에서만 확인한 결과이며 다른 금융자료·현재 서버 기록과 중복될 수 있습니다.</p><button class="btn line" onclick="v312Export()">결과 CSV 저장</button><div style="max-height:480px;overflow:auto;margin-top:10px">${results.map(x=>`<div class="listitem"><div class="detail"><b>${safe(x.status)} · ${safe(x.merchant)}</b><div class="sub">${safe(x.date)} · ${safe(x.institution)} · ${safe(x.detail)}</div>${x.match?`<div class="sub">기준: ${safe(x.match)}</div>`:''}</div><strong>${Number(x.amount).toLocaleString('ko-KR')}원</strong></div>`).join('')}</div>`:'<p class="hint">위 두 CSV 파일을 선택한 뒤 비교하기를 눌러 주세요.</p>'}</div><div class="notice" style="margin-top:15px"><b>주의:</b> 카드 이용내역과 은행 카드대금 출금은 서로 다른 현금흐름 단계입니다. 단순 날짜·금액 비교만으로 같은 소비라고 확정하지 않습니다. 개인 간 이체·환급·급여는 소비지출과 구분해야 합니다.</div>`;
 function draw(){document.title='우리집 가계부 v31.2';document.getElementById('main').innerHTML=markup();}
 const oldRender=render;render=function(){if(view==='v312Review')draw();else oldRender();};
 const oldNav=navRender;navRender=function(){oldNav();const nav=document.getElementById('desktopNav');if(nav&&!nav.querySelector('[data-v312]'))nav.insertAdjacentHTML('beforeend',`<button class="navbtn ${view==='v312Review'?'active':''}" data-v312="1" onclick="v312Open()"><span>▤</span> 거래 중복 검토</button>`);};
 window.v312Open=()=>{view='v312Review';render();};
 window.v312Load=async(e,kind)=>{const file=e.target.files?.[0];if(!file)return;if(file.size>1024*1024){warning='파일당 최대 1MB까지 지원합니다.';render();return;}try{const rows=read(await file.text());if(kind==='reference')reference=rows;else incoming=rows;warning='';results=null;}catch(err){warning='CSV 읽기 실패: '+err.message;}render();};
 window.v312Compare=()=>{if(!reference||!incoming)return;results=compare(reference,incoming);warning='';render();};
 window.v312Template=()=>saveCSV([header], '가계부_거래비교_빈양식_v31.2.csv');
 window.v312Export=()=>{if(!results)return;saveCSV([['판정',...header,'판정사유','기존일치후보'],...results.map(x=>[x.status,x.date,x.amount,x.merchant,x.institution,x.kind,x.memo,x.detail,x.match])], '우리집_가계부_v31.2_중복검토_결과.csv');};
 navRender();
})();
