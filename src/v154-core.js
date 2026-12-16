/* v1.5.4 — strict, read-only owner repair eligibility and restoration verification helpers. */
(function(root){
'use strict';
const validId=id=>/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(String(id||''));
const num=x=>Number(x)||0;
const APPROVED_HASHES=new Set(["d190a9783709ee84df5a9f35e2516d4ced5083cd8e6ecc44d74938ac54d2c2d1", "8a60503f56d0f5837fa9416b671409486575543d4f8a7ca36ca2e1be813e8c6d", "68cf76420dee8e7fe3ef5ed27d81fc9adbed8bf249e3f7c092ac772213595757", "7b7da4be8980936fd1f58da12a9bd15b83c9636f96c61d307fa4d6b0f2579d37", "54395bfcc1f2fb71610d4669420f1cfda4387ca0b2286910ef21b4a56e6e8750", "6824d5bff878743299090a43dfcc71888849fac057d49bb4689f1851410746ff", "369e4bcaabe3ca3071854a1567ac3a580fc8a8d46ee871b31c7f5caece383c71", "ccc9ffd1fffb71ef3e4691b97850bf13e58798cfa3ab16db82f2bc48144bcfc5"]);
async function hashId(id){const result=await globalThis.crypto.subtle.digest('SHA-256',new TextEncoder().encode(String(id||'').toLowerCase()));return Array.from(new Uint8Array(result),x=>x.toString(16).padStart(2,'0')).join('');}
async function ownerRepairEligibility(ledger, attributions, ownerId){
 if(!validId(ownerId))return {ok:false,reason:'시응 계정을 확인하지 못했습니다.',rows:[]};
 const matches=[];
 for(const entry of (ledger||[])){
  if(!validId(entry.id))continue;
  if(APPROVED_HASHES.has(await hashId(entry.id)))matches.push(entry);
 }
 if(matches.length!==8 || new Set(matches.map(x=>x.id)).size!==8)return {ok:false,reason:'확정된 거래 8건을 모두 찾지 못했습니다. 다른 거래는 수정하지 않습니다.',rows:[]};
 const assigned=new Map();
 for(const row of (attributions||[]).filter(x=>x.item_kind==='ledger')){
  const key=String(row.item_id);
  if(assigned.has(key) && assigned.get(key)!==row.owner_user_id)return {ok:false,reason:'서로 다른 소유자로 연결된 거래가 있어 중단합니다.',rows:[]};
  assigned.set(key,row.owner_user_id);
 }
 if(matches.some(x=>x.created_by!==ownerId || String(x.transaction_date||'').slice(0,7)!=='2026-12'))return {ok:false,reason:'확정된 거래의 등록 계정이나 날짜가 달라 중단합니다.',rows:[]};
 if(matches.some(x=>assigned.has(x.id)&&assigned.get(x.id)!==ownerId))return {ok:false,reason:'다른 가족에게 연결된 거래가 있어 변경하지 않습니다.',rows:[]};
 const income=matches.filter(x=>x.entry_type==='income').reduce((a,x)=>a+num(x.amount),0);
 const expense=matches.filter(x=>x.entry_type==='expense').reduce((a,x)=>a+num(x.amount),0);
 const inCount=matches.filter(x=>x.entry_type==='income').length, outCount=matches.filter(x=>x.entry_type==='expense').length;
 if(inCount!==1||outCount!==7||income!==75500||expense!==366370)return {ok:false,reason:'거래 금액이 승인된 8건과 다릅니다.',rows:[]};
 const missing=matches.filter(x=>!assigned.has(x.id));
 if(!missing.length)return {ok:false,done:true,reason:'확정된 거래 8건이 이미 모두 시응에게 연결되어 있습니다.',rows:[]};
 return {ok:true,rows:missing,approved:8,connected:8-missing.length,income,expense,reason:'승인된 거래 8건만 대상으로 확인했습니다.'};
}

root.V154Core={ownerRepairEligibility};
if(typeof module!=='undefined'&&module.exports)module.exports=root.V154Core;
})(typeof window!=='undefined'?window:globalThis);
