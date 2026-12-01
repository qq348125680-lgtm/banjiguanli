# V7 正式版：独立 Supabase 真实登录与只读权限验收

**执行状态：工具已经提交，尚未运行实际 Supabase 四账号验收。** 本文不是上线通过证明，也不是将 GitHub Pages 公开技术预览改成正式系统的操作指南。

## 为什么必须这样测

隔离 PostgreSQL 自动测试（SQL/RLS/并发/回滚）已通过，但不能替代真正 Supabase Auth 身份令牌、PostgREST 公开函数权限、班主任与班干部的登录及跨班越权验证。正式版最小可用业务必须先通过这些测试。

## 不修改正式系统的准备顺序

1. **建立独立 Supabase 测试项目或开发分支。** 可能产生费用，必须先确认成本。不使用现有的班级管理生产项目作为测试环境，也不复制真实学生资料/家长信息。
2. 独立测试项目必须有与 V7 方案相符的表、RLS 策略及 `sql/alpha45_STAGING_ONLY_SAFE_MIGRATION.sql`；执行前先用 `sql/alpha45_PREFLIGHT_READONLY.sql` 核验结构，并确保所有数据是自行生成的虚构测试数据。
3. 在测试项目的 Supabase Auth 建立**四名相互独立**的测试账号：A 班班主任、A 班已启用班干部、B 班班主任（无 A 班权限）、A 班已停用班干部。设置不同的测试班 A 和测试班 B UUID；A 班和 B 班**各至少 2 个、最多 300 个虚构在读学生**。B 班必须由第三名账号真实拥有，不能使用完全空白的 B 班蒙混跨班权限检查。A 班干部不得同时是 A 班班主任，也不得拥有 B 班的授权。**同时在 A、B 两班的六类业务表里分别准备最近 30 天内至少一条虚构业务记录（共至少 12 条；不得复制真实学生信息）**，作为直接 RLS 计数的正向对照。停用干部必须在 A 班 `class_delegates` 中保留且仅保留一条对应本人、`enabled=false` 的记录；不能用从未有过授权的无关账号冒充停用账号。**必须在 A 班预先准备至少两名虚构在读学生，以及两条虚构申请：一条由当前测试干部提交，一条由另一名虚构干部提交**（仅在隔离库造样本）。用于同时证明：班主任能读取学生、干部能读取自己的申请、干部不能读取他人申请。不允许靠空表“通过”权限测试。
4. 在 GitHub 仓库的 `v7-staging` **Environment secrets** 中安全配置以下变量（绝不要放进公开仓库、issue、聊天消息、构建日志或客户端 Vite 环境变量）：

| Secret | 用途 |
| --- | --- |
| `V7_STAGING_URL` | 独立 Supabase 项目 HTTPS API 根地址 |
| `V7_STAGING_EXPECTED_REF` | 项目 ref，必须与 URL 的子域名精确一致 |
| `V7_STAGING_EXCLUDED_REFS` | 其他**现存非 V7 业务** Supabase 项目的 ref（20 位小写字母数字，以英文逗号分隔，不含 V7 正式班级管理项目）。只放在 GitHub Environment secrets，不提交公开代码；填写后任一项目匹配即拒绝连接 |
| `V7_STAGING_PUBLISHABLE_KEY` | 测试项目浏览器可用 publishable/anon key，绝非 secret/service_role |
| `V7_STAGING_CLASS_ID` | 虚构 A 班 UUID |
| `V7_STAGING_OTHER_CLASS_ID` | 虚构 B 班 UUID |
| `V7_STAGING_OWNER_EMAIL` / `V7_STAGING_OWNER_PASSWORD` | 测试班主任 |
| `V7_STAGING_CADRE_EMAIL` / `V7_STAGING_CADRE_PASSWORD` | 测试班干部 |
| `V7_STAGING_OUTSIDER_EMAIL` / `V7_STAGING_OUTSIDER_PASSWORD` | B 班班主任账号（与 A 班无关） |
| `V7_STAGING_REVOKED_EMAIL` / `V7_STAGING_REVOKED_PASSWORD` | A 班已停用的虚构班干部账号；真实 `enabled=false` 授权样本，不得与前三个账号重合 |

5. 验收运行入口：当前安全工作流仍只保存在 `test/v7-build-verification` 分支，GitHub 的 `workflow_dispatch` 按官方规则须在默认分支有同名工作流才能显示“Run workflow”按钮。为**不修改 main 分支**，此工作流同时支持仅对明确命名的 Git tag `v7-staging-check-*` 触发。配置上述 secrets 后，将该前缀的标签指向**已审核的 V7 测试分支提交**并推送即可启动一次验收（不要创建指向 main 的标签）：`git tag v7-staging-check-<日期或编号> <已审查的测试提交SHA>`，`git push origin v7-staging-check-<日期或编号>`。工作流仅对指定标签触发，不跟随普通分支推送运行。**任何形式都不会自动执行业务写入。**
6. 验收查询账号归属、授权班级、有限字段花名册、只读申请记录，**必须先验证 B 班存在真实的虚构在读学生，再检查 A 班班主任不能越权读取 B 班**；同时直接查询学生表、班干部表和申请表的七条高风险 RLS 路径；同时使用已预置的“其他干部申请”核实班干部不能读取他人记录。跨班级、无授权、未登录调用 RPC 必须返回错误。并用最近 30 天窗口逐个测试 A、B 两班的六类班务精确数量读取；每类至少存在一条真实虚构测试记录才能将 RLS 检查记为有效。对 A 班班主任查 B、A 班干部查 B、B 班班主任查 A、匿名账号查 A，逐类直接执行 HEAD 精确计数，共 **30 条跨班、匿名和停用干部直接数据库 API 反向校验**。干部不能查看班主任专属全班学期统计，班主任不能查看其他班。额外检查停用干部不在有效授权名单中、不能调用 A 班花名册 RPC（必须是 SQLSTATE 42501）、不能直接读取 A 班在读学生，也不能读取 A 班综合学期统计。未知网络错误不能冒充权限已拒绝，任何一项失败都阻止标记验收通过。
7. 只记录 GitHub Actions 运行链接、四种账号（A 班班主任、A 班班干部、B 班班主任、A 班已停用干部）的测试结论和必要的脱敏汇总。验证过后及时停用测试账号、销毁不再使用的独立测试资源，防止产生持续费用。

## 防误连接保护

- `V7_STAGING_MODE` 必须精确为 `READ_ONLY_SYNTHETIC`；只允许 `https://<20字符ref>.supabase.co/` 根地址。
- 强制排除当前班级管理正式项目，并通过 `V7_STAGING_EXCLUDED_REFS` 排除其他既有业务项目，防止误用报名或评审业务项目。项目 URL、ref 与两个班级 UUID 必须匹配规则；排除清单不填则停止。
- 所有读取基于 Supabase Auth、RLS 和 `v7_cadre_roster` RPC 的实际响应，不使用 service_role，也不访问真实学生名单。
- 验证脚本不包含 INSERT/UPDATE/DELETE/UPSERT、考勤审批 RPC 或自动补发请求；仅执行测试账号登录、只读访问及登出。
- 本脚本是**登录与只读权限第一道验收**，即使打印 PARTIAL ACCEPTANCE PASS，也只证明预置 `enabled=false` 的账号在只读测试时被拒绝，**不证明在登录状态下实时执行停用操作后的会话撤销/授权生效时延**。完整停用过渡、写入/审核原子事务、手机实机、生产备份和正式发布审批仍需独立验收。

## 验收过后怎么推进

按顺序：四账号真实只读验收成功 → 在独立测试项目使用虚构学生进行单条考勤提交与审批 → 停用干部、双端并发、断网重试、跨班安全及数据恢复 → 满足 `release-readiness.json` 所有门槛 → 经人工审查后设计正式版入口和回退。任何阶段失败都保持原系统不变。
