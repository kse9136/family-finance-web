/* v26 — PWA registration + responsive quality-of-life fixes. No cloud sync. */
(()=>{
  if('serviceWorker' in navigator && (location.protocol==='https:' || location.hostname==='localhost' || location.hostname==='127.0.0.1')){
    window.addEventListener('load',()=>navigator.serviceWorker.register('./sw.js').catch(err=>console.warn('오프라인 기능을 활성화할 수 없습니다.',err)));
  }
  // A permanent warning if the page is opened as a file instead of a served website.
  if(location.protocol==='file:')console.info('PWA 설치는 HTTPS 또는 localhost에서 지원됩니다.');
})();
