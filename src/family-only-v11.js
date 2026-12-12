/* v1.1 family-first UI gate. Preserves browser-local backups; never merges them with server data. */
(() => {
  'use strict';
  const routes=[
    ['가족 대시보드','⌂','home'],
    ['수입·지출','▦','transactions'],
    ['지출 달력','▦','calendar'],
    ['분석·예산','◉','analysis'],
    ['카드 관리','▤','cloudCardV31'],
    ['고정비 관리','♧','cloudFixedV33'],
    ['저축·부채','♧','v37Hub'],
    ['가족 계정·백업','⚙','cloudBridgeV30'],
    ['파일 등록·엑셀 내보내기','⇅','financeToolsV12'],
    ['내 금융현황','◈','personalV13'],
    ['저축·부채 파일 관리','▣','planFilesV13']
  ];
  const allowed=new Set(routes.map(x=>x[2]).concat(['v37Plans','v37Budget','v37Backup']));
  const authenticated=()=>Boolean(window.cloudV30Snapshot?.().authenticated);
  const formerRender=render;
  const formerSwitch=switchView;
  // Route guard, including direct old links. Do not expose local controls in the shared release.
  switchView=function(destination){
    if(!allowed.has(destination)) destination='cloudBridgeV30';
    if(!authenticated()) destination='cloudBridgeV30';
    if(['financeToolsV12','personalV13','planFilesV13'].includes(destination)){view=destination;render();return;}
    if(['home','transactions','calendar','analysis'].includes(destination)){
      window.cloudV304SetSource?.('cloud');
    }
    if(destination==='cloudCardV31') return window.cloudV31Open?.();
    if(destination==='cloudFixedV33') return window.cloudV33Open?.();
    if(['v37Hub','v37Plans','v37Budget','v37Backup'].includes(destination))return window.v37Go?.(destination);
    return formerSwitch(destination);
  };
  navRender=function(){
    const buttons=routes.map(([name,symbol,dest])=>`<button class="navbtn ${view===dest?'active':''}" onclick="switchView('${dest}')"><span style="font-size:18px">${symbol}</span>${name}</button>`).join('');
    const nav=document.getElementById('desktopNav');if(nav)nav.innerHTML=buttons;
    const mobile=document.getElementById('mobileNav');if(mobile)mobile.innerHTML=routes.filter((_,i)=>[0,1,2,6,7,8,9,10].includes(i)).map(([name,symbol,dest])=>{const target=dest==='v37Hub'?'v37Plans':dest;const label=dest==='v37Hub'?'저축·부채':dest==='financeToolsV12'?'파일 관리':dest==='cloudBridgeV30'?'계정':name;return `<button class="navbtn ${view===target?'active':''}" onclick="switchView('${target}')" aria-label="${label}"><span>${symbol}</span>${label}</button>`}).join('');
  };
  // Suppress the local-data UI while waiting for authentication; lock cloud source on success.
  let selectingCloud=false;
  render=function(){
    if(!authenticated() || !allowed.has(view))view='cloudBridgeV30';
    if(authenticated() && !selectingCloud){
      selectingCloud=true;try{window.cloudV304SetSource?.('cloud');}finally{selectingCloud=false;}
    }
    if(view==='financeToolsV12') window.financeV12Draw?.(); else if(view==='personalV13')window.financeV13PersonalDraw?.(); else if(view==='planFilesV13')window.financeV13PlanDraw?.(); else formerRender();
    const footer=document.querySelector('.sidefoot');
    if(footer)footer.textContent='가족 공동 서버 자료만 표시합니다. 이전 브라우저의 로컬 거래는 삭제되지 않으며, 서버 자료와 자동 합산되지 않습니다.';
  };
  window.v39Navigate=(i)=>switchView(routes[i]?.[2]||'cloudBridgeV30');
  window.v39Settings=()=>switchView('cloudBridgeV30');
  view='cloudBridgeV30';render();
})();
