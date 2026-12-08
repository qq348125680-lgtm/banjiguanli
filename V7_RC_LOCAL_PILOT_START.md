# V7 RC 本地核心试运行 — 第一步（无真实学生、无云端费用）

此步骤仅准备 **本地 Auth/PostgREST 的只读预检**。代码提交不代表 Docker/Supabase 已运行，也不代表 RLS/考勤审批通过。

## 1. 在自己的电脑准备

安装 Docker Desktop、Supabase CLI 和 Node.js。确认 Docker 处于运行状态，在仓库测试分支执行：

```powershell
supabase --version
docker version
supabase init
supabase start
supabase status
```

> 仓库目前没有经审查的完整初始数据库 schema，也没有直接可安全重放到空数据库的全量迁移链。**不要直接在新本地库执行 `sql/alpha45_STAGING_ONLY_SAFE_MIGRATION.sql`**：它是针对已有且已验证表结构的增量迁移。先建立独立的、审查通过的基础 schema（含 Auth/RLS），再对照 `sql/alpha45_PREFLIGHT_READONLY.sql` 检查差异。

## 2. 使用本地 API 地址（仅示例）

```powershell
$env:VITE_SUPABASE_URL="http://127.0.0.1:54321/"
$env:VITE_V7_CORE_PILOT="true"
$env:VITE_ENABLE_WORKFLOW_WRITES="false"
$env:VITE_V7_WRITE_GATE_ACKNOWLEDGED="false"
$env:VITE_V7_ENABLE_CASE_WRITES="false"
$env:VITE_V7_ENABLE_GUARDIAN_WRITES="false"
node scripts/local-pilot-preflight.mjs
```

预检仅核对 **本机地址、无高权限密钥、五个开关明确保持只读**；不会连接数据库、读取/写入个人信息或自动打开考勤写入。它不能发现 CLI 的实际状态，也不能证明本地数据库已经建立。

## 3. 后续真实验收顺序

- 在本地独立 schema 创建两个虚构班级和四个虚构账号，先检查班主任、干部、跨班及停用后的 RLS。
- 预置非空的虚构学生及业务记录，确保负向验证不是因空表而假通过。
- 按 `STAGING_READONLY_ACCEPTANCE.md` 跑授权读取；**再**在隔离环境单独审批考勤写入测试。
- 验证重复提交、双人并发、断网未知结果、恢复和 Windows/安卓设备交互。

本地运行通过 ≠ 独立云端验收通过 ≠ 正式版获准发布。正式 `main`、既有 Supabase 和学校业务数据不得用于本步骤。
