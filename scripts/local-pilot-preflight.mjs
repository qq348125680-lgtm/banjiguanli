// V7 RC local-only target guard. No network access and no database writes.
import {pathToFileURL} from 'node:url';

export function isLoopbackSupabaseUrl(raw) {
  if (typeof raw !== 'string' || !raw.trim()) return false;
  try {
    const url = new URL(raw);
    if (!['http:','https:'].includes(url.protocol)) return false;
    if (!['127.0.0.1','localhost','[::1]'].includes(url.hostname)) return false;
    if (url.username || url.password || url.search || url.hash) return false;
    return (url.pathname === '/' || url.pathname === '') && Boolean(url.port);
  } catch { return false; }
}

export function checkPilotEnvironment(env) {
  const errors=[];
  if (!isLoopbackSupabaseUrl(env.VITE_SUPABASE_URL)) {
    errors.push('VITE_SUPABASE_URL 必须为含端口的本机 Supabase 根地址；拒绝任何远程项目');
  }
  const expected={
    VITE_V7_CORE_PILOT:'true',
    VITE_ENABLE_WORKFLOW_WRITES:'false',
    VITE_V7_WRITE_GATE_ACKNOWLEDGED:'false',
    VITE_V7_ENABLE_CASE_WRITES:'false',
    VITE_V7_ENABLE_GUARDIAN_WRITES:'false'
  };
  for (const [key,value] of Object.entries(expected)) {
    if (env[key] !== value) errors.push(key+' 必须精确为 '+value);
  }
  for (const key of Object.keys(env)) {
    if (/^(?:SUPABASE_SERVICE_ROLE_KEY|SUPABASE_SECRET_KEY|VITE_.*(?:SERVICE_ROLE|SECRET_KEY))$/i.test(key) && env[key]) {
      errors.push('拒绝发现高权限密钥配置：'+key);
    }
  }
  return {ok:errors.length===0,errors};
}

if (process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href) {
  const result=checkPilotEnvironment(process.env);
  if (!result.ok) {
    console.error('V7 本地试运行预检未通过：\n'+result.errors.map(x=>' - '+x).join('\n'));
    process.exitCode=1;
  } else {
    console.log('V7 本地地址与只读开关预检通过；尚未验证 Auth、RLS 或数据库迁移。');
  }
}
