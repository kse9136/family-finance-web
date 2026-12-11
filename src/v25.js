/* v25 — monthly income/expense totals remain visible above the independently
 * scrolling transaction detail list. Every detail transaction receives a
 * displayed row number; financial data, sorting, and profile IDs are unchanged. */
(function(){
 'use strict';
 const baseRows25=transactionRows;
 function rowsForDisplay25(){
   return scopeRows(period()).filter(t=>!search||displaySearch21(t));
 }
 function count25(){return rowsForDisplay25().length;}
 transactionRows=function(){
   let serial=0;
   if(!count25())return baseRows25().replace(/colspan="8"/g,'colspan="9"');
   return baseRows25().replace(/<tr(?=[\s>])([^>]*)>/g,(tag,attrs)=>{
     if(tag.includes('class="empty"'))return tag;
     serial++;
     return `<tr${attrs}><td class="row-index25" aria-label="${serial}번 거래">${serial}</td>`;
   }).replace(/colspan="8"/g,'colspan="9"');
 };
 function updateTransactionCount25(){
   const count=document.getElementById('tx25-count');
   if(count)count.textContent=`현재 조회 ${count25().toLocaleString('ko-KR')}건`;
 }
 window.updateTransactionCount25=updateTransactionCount25;
 const oldTransaction25=transactionView;
 transactionView=function(){
   let html=oldTransaction25();
   const all=period();
   const income=sum(all,t=>t.type==='income');
   const expense=sum(all,exp);
   const summary=`<div class="tx25-summary" role="group" aria-label="${esc(month)} 월 수입 및 지출 합계">
     <div class="tx25-sum-card tx25-income"><span>수입 합계</span><strong>${money(income)}</strong></div>
     <div class="tx25-sum-card tx25-expense"><span>지출 합계</span><strong>${money(expense)}</strong></div>
     <div class="tx25-summary-meta"><span>선택 월 전체 거래 기준 · 자금이동 제외</span><b id="tx25-count">현재 조회 ${count25().toLocaleString('ko-KR')}건</b></div>
   </div>`;
   const anchor='<div class="tablewrap"><table>';
   if(!html.includes(anchor))return html;
   html=html.replace(anchor,summary+'<div class="tablewrap tx25-scroll" role="region" tabindex="0" aria-label="상세 거래 내역 스크롤 영역"><table class="tx25-table">');
   html=html.replace('<thead><tr><th>','<thead><tr><th class="row-index25">번호</th><th>');
   html=html.replace('document.getElementById(\'transactionRows\').innerHTML=transactionRows()',"document.getElementById('transactionRows').innerHTML=transactionRows();updateTransactionCount25()");
   return html;
 };
 // Give row numbers to detailed tables throughout the other categories.
 // Restrict to data tables with a header and rows; do not touch transaction
 // table which has live sortable numbering above.
 function numberDetailTables25(root){
   if(!root)return;
   for(const table of root.querySelectorAll('table:not(.tx25-table)')){
     if(table.dataset.numbered25==='yes')continue;
     const head=table.querySelector('thead tr'),body=table.tBodies?.[0];
     if(!head||!body||!body.rows.length)continue;
     const th=document.createElement('th');th.className='row-index25';th.textContent='번호';head.insertBefore(th,head.firstChild);
     Array.from(body.rows).forEach((tr,i)=>{
       const td=document.createElement('td');td.className='row-index25';td.textContent=String(i+1);td.setAttribute('aria-label',`${i+1}번`);tr.insertBefore(td,tr.firstChild);
     });
     table.dataset.numbered25='yes';
   }
 }
 const priorRender25=render;
 render=function(){priorRender25();numberDetailTables25(document.getElementById('main'));};
 const priorModal25=openModal;
 openModal=function(title,body){priorModal25(title,body);numberDetailTables25(document.getElementById('modalBody'));};
 render();
})();
