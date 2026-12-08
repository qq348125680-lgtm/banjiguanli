# V7 RC · 本地真实 Auth / RLS 四账号只读验收（2026-12-02）

**已加入仓库的能力**：本地专用四账号验收脚本 `scripts/local-pilot-readonly-check.mjs`，自动执行真实登录、身份复查、班级所有权、两班学生正向读取、跨班直接 RLS、干部 RPC 花名册、真实禁用授权及历史申请权限。脚本只读取；运行前的凭证、虚构数据和数据库结构需另行准备。**本文件不是实际 Supabase 验收通过的证据。**

## 隔离要求
- 仅使用你个人电脑上已启动的本地 Supabase。只接受 `http://127.0.0.1:<port>/`、`localhost` 等回环地址。禁止使用任何现存学校业务项目、生产快照、个人姓名或真实家长信息
- 脚本没有数据库管理员密钥、服务端 secret、建表、安装迁移、账号创建或业务写入功能
- **本地 Supabase 需要单独的、审查通过的基础 schema 和 Alpha45 函数**。仓库的 `tests/postgres/bootstrap.sql` 是普通 PostgreSQL 17 临时服务专用，不能直接复制到真实 Supabase：它模拟 `auth.uid()` 并创建角色，可能与真实 Auth 系统冲突
- 按当前官方 CLI v3 文档，先检查 `supabase --version`、`supabase --help`、`supabase start --help` 和 `supabase status --help`，确认命令本地作用范围。**不要使用 `--remote`、`db push --remote` 或 `db reset --remote`**

## 在本地手工准备的非空虚构样本
1. **四个不同的本地 Auth 用户**：OWNER（A班班主任）、CADRE（A班启用干部）、OUTSIDER（B班班主任）、REVOKED（A班实际被停用干部）
2. 在 `classes` 中创建两个不同 UUID 的虚构班级 A/B，owner_id 分别绑定 OWNER/OUTSIDER 的真实 Auth UID
3. 每班至少两个虚构在读学生；A 班 `class_delegates` 中分别有一条 CADRE 的 `enabled=true` 和 REVOKED 的 `enabled=false`
4. A 班 `cadre_submissions` 至少两条虚构申请，分别由 CADRE 和 REVOKED 提交；不得仅用空表验收
5. 确认 local PostgREST 已暴露必要表和 `v7_cadre_roster`，并对 `authenticated` 正确授予 API 所需的 `SELECT`/`EXECUTE`，RLS 必须开启。不要把 service_role 密钥放到 Vite 或公开 GitHub

## 仅在本机 PowerShell 配置环境变量（示例占位符，不是真实密码）

```powershell
$env:VITE_SUPABASE_URL='http://127.0.0.1:54321/'
$env:VITE_V7_CORE_PILOT='true'
$env:VITE_ENABLE_WORKFLOW_WRITES='false'
$env:VITE_V7_WRITE_GATE_ACKNOWLEDGED='false'
$env:VITE_V7_ENABLE_CASE_WRITES='false'
$env:VITE_V7_ENABLE_GUARDIAN_WRITES='false'
$env:V7_LOCAL_MODE='SYNTHETIC_READ_ONLY'
$env:V7_LOCAL_PUBLISHABLE_KEY='<粘贴本地Supabase anon/publishable key>'
$env:V7_LOCAL_CLASS_A_ID='<虚构A班 UUID>'
$env:V7_LOCAL_CLASS_B_ID='<虚构B班 UUID>'
$env:V7_LOCAL_OWNER_EMAIL='<虚构OWNER邮箱>'
$env:V7_LOCAL_OWNER_PASSWORD='<本地测试密码>'
$env:V7_LOCAL_CADRE_EMAIL='<虚构CADRE邮箱>'
$env:V7_LOCAL_CADRE_PASSWORD='<本地测试密码>'
$env:V7_LOCAL_OUTSIDER_EMAIL='<虚构OUTSIDER邮箱>'
$env:V7_LOCAL_OUTSIDER_PASSWORD='<本地测试密码>'
$env:V7_LOCAL_REVOKED_EMAIL='<虚构REVOKED邮箱>'
$env:V7_LOCAL_REVOKED_PASSWORD='<本地测试密码>'
npm install --no-audit --no-fund
npm run local:readonly
```

成功仅代表本地真实 Auth/RLS **只读阶段**符合这一组样本；还不代表考勤事务写入、自动恢复、设备验收和独立云端发布门禁通过。严禁将测试账号密码或服务密钥贴到 GitHub、共享截图及聊天中。

说明：本地测试运行时会在本机命令行显示必要的汇总结果，不输出学生行、账户 UID、token、密码。正式数据库及 `main` 分支不发生变化。

参考：Supabase 官方 [Local development workflow](https://supabase.com/docs/guides/local-development/cli-workflows) 与 [CLI v3 migration](https://supabase.com/docs/guides/local-development/cli/migrating-to-v3)。
