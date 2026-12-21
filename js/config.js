/* Supabase 設定：建立專案後，把 Project URL 與 anon public key 填在這裡。
   anon key 是公開金鑰，可以放在前端；真正的權限由資料庫 RLS 政策控制。
   還沒填之前，網站會自動退回原本的 localStorage 示範模式。 */
window.SUPABASE_CONFIG = {
  url: "https://absdvbazndgvkizgyayi.supabase.co",      // 例如 https://xxxxxxxx.supabase.co
  anonKey: "sb_publishable_ONtHOTx8lYNEiKwPEStOQQ_HQ2FMac2"   // 例如 eyJhbGciOi...
};
