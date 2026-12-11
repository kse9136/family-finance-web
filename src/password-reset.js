// Supabase recovery flow — publishable key only; no database modification.
import {createClient} from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm';
const $=id=>document.getElementById(id);
const cfg=window.FAMILY_CLOUD_CONFIG||{};
const valid=/^https:\/\/[a-z0-9-]+\.supabase\.co$/i.test(cfg.url||'') && /^(sb_publishable_|eyJ)/.test(cfg.publishableKey||'') && !/sb_secret_|service_role/i.test(cfg.publishableKey||'');
const status=s=>{$('status').textContent=s;};
const request=$('requestPane'),update=$('updatePane');
// Supabase appends type=recovery to the redirect fragment during implicit flow.
const wasRecovery=/^(?:#|\?)/.test(location.hash) && new URLSearchParams(location.hash.slice(1)).get('type')==='recovery' || new URLSearchParams(location.search).get('type')==='recovery';
if(!valid){$('sendBtn').disabled=true;status('Supabase 연결 설정이 필요합니다. 관리자가 cloud/config.js를 확인해야 합니다.');}
else{
 const client=createClient(cfg.url,cfg.publishableKey,{auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:true}});
 let recovery=false;
 const showReset=()=>{recovery=true;request.classList.add('hidden');update.classList.remove('hidden');status('이메일 인증을 확인했습니다. 새 비밀번호를 입력해 주세요.');};
 client.auth.onAuthStateChange((event,session)=>{
   if(event==='PASSWORD_RECOVERY' && session)showReset();
 });
 // Handles a recovery link even if the recovery event fired before the listener was attached.
 if(wasRecovery){client.auth.getSession().then(({data,error})=>{
   if(!error && data.session)showReset();
   else status('복구 링크를 확인할 수 없습니다. 이메일을 다시 요청해 주세요.');
 });}
 else if(location.hash.includes('error='))status('복구 링크가 만료되었거나 유효하지 않습니다. 이메일을 다시 요청해 주세요.');
 $('requestForm').addEventListener('submit',async e=>{
   e.preventDefault();const email=$('email').value.trim();if(!email)return;
   const btn=$('sendBtn');btn.disabled=true;status('이메일 발송을 요청하고 있습니다.');
   try{const redirectTo=new URL('./password-reset.html',location.href).href;
     const {error}=await client.auth.resetPasswordForEmail(email,{redirectTo});
     if(error)throw error;
     status('등록된 계정이라면 비밀번호 재설정 이메일이 발송됩니다. 받은편지함과 스팸함을 확인해 주세요.');
   }catch(err){status('이메일 요청에 실패했습니다: '+err.message);}finally{btn.disabled=false;}
 });
 $('updateForm').addEventListener('submit',async e=>{
   e.preventDefault();if(!recovery){status('먼저 이메일의 비밀번호 재설정 링크를 열어 주세요.');return;}
   const password=$('password').value,confirm=$('confirm').value;
   if(password.length<8){status('8자 이상 비밀번호를 입력해 주세요.');return;}
   if(password!==confirm){status('두 비밀번호가 일치하지 않습니다.');return;}
   const btn=$('updateBtn');btn.disabled=true;status('비밀번호를 변경하고 있습니다.');
   try{const {error}=await client.auth.updateUser({password});if(error)throw error;
      await client.auth.signOut();recovery=false;update.classList.add('hidden');request.classList.remove('hidden');
      $('password').value='';$('confirm').value='';
      status('비밀번호 변경이 완료됐습니다. 가계부로 돌아가 새 비밀번호로 로그인하세요.');
      if(location.hash)history.replaceState(null,'',location.pathname);
   }catch(err){status('비밀번호 변경 실패: '+err.message);}finally{btn.disabled=false;}
 });
}
