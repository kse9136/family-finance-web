/* v1.1 deployment safety gate: shared-family mode only. No migration or local-data writes. */
(()=>{'use strict';
  const cloudReady=()=>Boolean(window.cloudV30Snapshot?.().authenticated);
  const groups=[
    ['대시보드','⌂','home'],['가계부','▦','transactions'],['지출 달력','▦','calendar'],
    ['분석','◉','analysis'],['카드 관리','▤','cloudCardV31'],
    ['고정비 관리','♧','cloudFixedV33'],['가족 자산·부채','♧','v37Hub'],
    ['가족 계정·백업','⚙','cloudBridgeV30']
  ];
  const routes=new Set(groups.map(g=>g[2]));
  // Block legacy local views even when invoked by an obsolete link or an old bookmark.
  const previousRender=render;
  const previousSwitch=switchView;
  switchView=function(route){
    const dest=routes.has(route)?route:'cloudBridgeV30';
    if(!cloudReady()&&dest!=='cloudBridgeV30')return previousSwitch('cloudBridgeV30');
    if(dest==='cloudCardV31')return window.cloudV31Open?.();
    if(dest==='cloudFixedV33')return window.cloudV33Open?.();
    if(dest==='v37Hub')return window.v37Go?.('v37Hub');
    return previousSwitch(dest);
  };
  navRender=function(){
    const html=groups.map(([name,symbol,route])=>`<button class="navbtn ${view===route?'active':''}" onclick="switchView('${route}')"><span style="font-size:18px">${symbol}</span> ${name}</button>`).join('');
    const desktop=document.getElementById('desktopNav');if(desktop)desktop.innerHTML=html;
    const mobile=document.getElementById('mobileNav');if(mobile)mobile.innerHTML=groups.filter((_,i)=>[0,1,2,7].includes(i)).map(([name,symbol,route])=>`<button class="navbtn ${view===route?'active':''}" onclick="switchView('${route}')"><span>${symbol}</span> ${name}</button>`).join('');
  };
  render=function(){
    if(!cloudReady() && view!=='cloudBridgeV30')view='cloudBridgeV30';
    if(!routes.has(view))view='cloudBridgeV30';
    previousRender();
    const side=document.querySelector('.sidefoot');if(side)side.textContent='가계부 거래는 로그인한 가족의 공동 서버에 저장됩니다. 처음에는 기존 자료를 가져오지 말고 연결 및 권한을 확인하세요.';
  };
  // v39 hooks are still referenced in older components; redirect to shared routes.
  window.v39Navigate=i=>switchView(groups[i]?.[2]||'cloudBridgeV30');
  window.v39Settings=()=>switchView('cloudBridgeV30');
  view='cloudBridgeV30';render();
})();
