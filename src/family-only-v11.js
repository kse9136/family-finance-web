/* v1.1 family-first UI gate. Preserves browser-local backups; never merges them with server data. */
(() => {
  'use strict';
  const routes=[
    ['가족 대시보드','⌂','home'],
    ['수입·지출','▦','transactions'],
    ['지출 달력','▦','calendar'],
    ['분석·예산','◉','analysis'],
    ['결제·고정비 관리','▤','paymentsFixedV142'],
    ['저축·부채','♧','v37Plans'],
    ['가족 계정·백업','⚙','cloudBridgeV30'],
    ['내 금융현황','◈','personalV13'],
  ];
  const allowed=new Set(routes.map(x=>x[2]).concat(['cloudCardV31','cloudFixedV33','v37Plans','v37Budget','v37Backup','financeToolsV12','planFilesV13']));
  const authenticated=()=>Boolean(window.cloudV30Snapshot?.().authenticated);
  const formerRender=render;
  const formerSwitch=switchView;
  // Route guard, including direct old links. Do not expose local controls in the shared release.
  switchView=function(destination){
    if(!allowed.has(destination)) destination='cloudBridgeV30';
    if(!authenticated()) destination='cloudBridgeV30';
    if(['financeToolsV12','personalV13','planFilesV13'].includes(destination)){view=destination;render();if(destination==='personalV13')window.financeV13PersonalReload?.();return;}
    if(['home','transactions','calendar','analysis'].includes(destination)){
      window.cloudV304SetSource?.('cloud');
    }
    if(destination==='paymentsFixedV142') return window.cloudV31Open?.();
    if(destination==='cloudCardV31') return window.cloudV31Open?.();
    if(destination==='cloudFixedV33') return window.cloudV33Open?.();
    if(['v37Hub','v37Plans','v37Budget','v37Backup'].includes(destination))return window.v37Go?.(destination);
    return formerSwitch(destination);
  };
  navRender=function(){
    const buttons=routes.map(([name,symbol,dest])=>`<button class="navbtn ${(view===dest||(dest==='paymentsFixedV142'&&['cloudCardV31','cloudFixedV33'].includes(view))||(dest==='transactions'&&view==='financeToolsV12')||(dest==='v37Plans'&&view==='planFilesV13'))?'active':''}" onclick="switchView('${dest}')"><span style="font-size:18px">${symbol}</span>${name}</button>`).join('');
    const nav=document.getElementById('desktopNav');if(nav)nav.innerHTML=buttons;
    const mobile=document.getElementById('mobileNav');if(mobile)mobile.innerHTML=routes.map(([name,symbol,dest])=>{const target=dest;const label=dest==='cloudBridgeV30'?'계정':name;const active=view===target||(dest==='paymentsFixedV142'&&['cloudCardV31','cloudFixedV33'].includes(view))||(dest==='transactions'&&view==='financeToolsV12')||(dest==='v37Plans'&&view==='planFilesV13');return `<button class="navbtn ${active?'active':''}" onclick="switchView('${target}')" aria-label="${label}"><span>${symbol}</span>${label}</button>`}).join('');
  };
  // Suppress the local-data UI while waiting for authentication; lock cloud source on success.
  let selectingCloud=false;
  render=function(){
    if(!authenticated() || !allowed.has(view))view='cloudBridgeV30';
    if(authenticated() && !selectingCloud){
      selectingCloud=true;try{window.cloudV304SetSource?.('cloud');}finally{selectingCloud=false;}
    }
    if(view==='financeToolsV12') window.financeV12Draw?.(); else if(view==='personalV13')window.financeV13PersonalDraw?.(); else if(view==='planFilesV13')window.financeV13PlanDraw?.(); else formerRender();
    // v1.4.2: one navigation entry; retain original card/fixed data and server logic.
    if(authenticated() && ['cloudCardV31','cloudFixedV33'].includes(view)){
      const main=document.getElementById('main');
      if(main && !main.querySelector('#v142PaymentFixedTabs')){
        const active=view==='cloudCardV31'?'card':'fixed';
        const toolbar=document.createElement('section');
        toolbar.id='v142PaymentFixedTabs';
        toolbar.className='panel v142-payment-switch';
        toolbar.setAttribute('aria-label','결제·고정비 관리 화면 전환');
        toolbar.innerHTML='<h2 style="margin:0 0 10px">결제·고정비 관리</h2><div class="flex" role="group" aria-label="관리 유형" style="gap:8px;flex-wrap:wrap">'+
          '<button type="button" class="btn '+(active==='card'?'secondary':'line')+'" aria-pressed="'+(active==='card')+'" onclick="cloudV31Open()">카드·결제</button>'+
          '<button type="button" class="btn '+(active==='fixed'?'secondary':'line')+'" aria-pressed="'+(active==='fixed')+'" onclick="cloudV33Open()">고정비</button>'+
          '<button type="button" class="btn line" onclick="financeV142OpenRecurring()">반복 지출 후보</button></div>'+
          '<p class="hint" style="margin:9px 0 0">카드대금 정산과 고정비 예상액은 조회 목적이 다르며, 두 금액을 합산해 지출로 계산하지 않습니다.</p>';
        main.prepend(toolbar);
      }
    }
    const footer=document.querySelector('.sidefoot');
    if(footer)footer.textContent='가족 공동 서버 자료만 표시합니다. 이전 브라우저의 로컬 거래는 삭제되지 않으며, 서버 자료와 자동 합산되지 않습니다.';
  };
  window.financeV142OpenRecurring=async()=>{
    await window.cloudV33Open?.();
    const target=[...document.querySelectorAll('#main h3')].find(el=>el.textContent.includes('최근 3개월 반복 지출 후보'));
    target?.scrollIntoView({behavior:'smooth',block:'start'});
  };
  window.v39Navigate=(i)=>switchView(routes[i]?.[2]||'cloudBridgeV30');
  window.v39Settings=()=>switchView('cloudBridgeV30');
  view='cloudBridgeV30';render();
})();
