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
    ['가족 계정·백업','⚙','cloudBridgeV30']
  ];
  const allowed=new Set(routes.map(x=>x[2]).concat(['v37Plans','v37Budget','v37Backup']));
  const authenticated=()=>Boolean(window.cloudV30Snapshot?.().authenticated);
  const formerRender=render;
  const formerSwitch=switchView;
  // Route guard, including direct old links. Do not expose local controls in the shared release.
  switchView=function(destination){
    if(!allowed.has(destination)) destination='cloudBridgeV30';
    if(!authenticated()) destination='cloudBridgeV30';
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
    const mobile=document.getElementById('mobileNav');if(mobile)mobile.innerHTML=routes.filter((_,i)=>[0,1,2,7].includes(i)).map(([name,symbol,dest])=>`<button class="navbtn ${view===dest?'active':''}" onclick="switchView('${dest}')"><span>${symbol}</span>${name}</button>`).join('');
  };
  // Suppress the local-data UI while waiting for authentication; lock cloud source on success.
  let selectingCloud=false;
  render=function(){
    if(!authenticated() || !allowed.has(view))view='cloudBridgeV30';
    if(authenticated() && !selectingCloud){
      selectingCloud=true;try{window.cloudV304SetSource?.('cloud');}finally{selectingCloud=false;}
    }
    formerRender();
    const footer=document.querySelector('.sidefoot');
    if(footer)footer.textContent='가족 공동 서버 자료만 표시합니다. 이전 브라우저의 로컬 거래는 삭제되지 않으며, 서버 자료와 자동 합산되지 않습니다.';
  };
  window.v39Navigate=(i)=>switchView(routes[i]?.[2]||'cloudBridgeV30');
  window.v39Settings=()=>switchView('cloudBridgeV30');
  view='cloudBridgeV30';render();
})();
