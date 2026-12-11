// 공개 배포 안전 기본값: Supabase RLS 검증 전에는 연결을 비활성화합니다.
// 검증 후 공개용 publishable key만 설정하세요. service_role 및 sb_secret_ 키 금지.
window.FAMILY_CLOUD_CONFIG = {
  url: 'https://YOUR_PROJECT_REF.supabase.co',
  publishableKey: 'YOUR_SUPABASE_PUBLISHABLE_KEY'
};
