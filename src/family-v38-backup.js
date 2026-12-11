/* Read-only backup inspection: never writes to the database. */
(function(root){
 'use strict';
 const tables=['ledger_entries','financial_plans','plan_events','monthly_budgets','fixed_items','card_events'];
 function inspect(doc){
  if(!doc||Array.isArray(doc)||typeof doc!=='object'||doc.format!=='family-finance-v37-backup')throw Error('우리집 가계부 가족 백업 형식이 아닙니다.');
  if(!/^\d{4}-\d{2}-\d{2}T/.test(doc.exported_at||''))throw Error('백업 생성 시각이 유효하지 않습니다.');
  for(const key of tables){if(!Array.isArray(doc[key]))throw Error(key+' 배열이 없습니다.');if(doc[key].length>10000)throw Error(key+' 데이터가 허용 범위를 초과합니다.');for(const row of doc[key]){if(!row||typeof row!=='object'||Array.isArray(row)||!row.id||!row.household_id)throw Error(key+'에서 불완전한 거래를 발견했습니다.');if(doc.household_id&&row.household_id!==doc.household_id)throw Error(key+'에서 다른 가족 데이터를 발견했습니다.');}}
  return tables.map(key=>({name:key,count:doc[key].length}));
 }
 root.FamilyV38Backup={inspect};
 if(typeof module!=='undefined'&&module.exports)module.exports={inspect};
})(typeof window!=='undefined'?window:globalThis);
