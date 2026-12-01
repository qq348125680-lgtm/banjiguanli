# V7 · 考勤业务回执与异常恢复验收（2026-12-01）

> **状态：测试分支已提交；仅使用内存虚构数据模拟客户端到服务端的完整操作链。尚无独立 Supabase Auth/RLS 测试项目；不得凭本文件宣称正式考勤业务已在真实账号或数据库中验收通过。**

## 本轮修复的实际缺陷

以前 `createSafeWorkflow.submit()`、`review()` 只要 HTTP/SDK 没返回 `error`，即使 `data=null` 或服务器返回的状态/ID 和本次请求不一致，调用方也可能认为提交已成功，从而提前清除写入意向标记。

现已增加 `src/lib/attendance-server-receipt.mjs`：

1. **考勤提交确认：** 必须得到合法 UUID 申请 ID、**同一班级和学生**以及 `待审核` 状态。否则抛出 `V7_OUTCOME_UNKNOWN`，由现有前端写入意向锁保持未确认状态，不自动重发。
2. **审核确认：** 必须返回**本次申请 UUID**，同意时必须 `已通过` 且 `posted:true` 以及受支持的考勤状态；驳回时必须 `已驳回` 且 `posted:false`。缺项、空值或不匹配都算结果未知。
3. **服务器明确拒绝：** 真实 `42501`、`23505` 等 SQLSTATE 仍归入明确拒绝，依现有客户端异常处理提示，不虚构已成功的考勤。
4. **结果未知：** 用户需核对 `verifySubmission` 或 `verifyReview` 的确切记录，再解锁操作；不得用自动重试去赌数据库是否提交。

## 隔离测试覆盖

`tests/attendance-server-receipt.test.mjs` 对照真实 RPC JSON 结构校验合法及异常回执；`tests/attendance-workflow-ledger.test.mjs` 使用 **内存模拟后端** 跑完整业务流：

- 启用干部提交申请：`待审核`，正式考勤表仍为空
- 班主任审批成功：生成**一条**正式考勤，第二次审批被拒绝
- 同一学生同一天，待审核或已通过记录阻止重复申请
- 驳回不生成正式考勤，可更正后再提交
- 无权限账号不能审批；停用干部在 INSERT 前被花名册权限拦下
- 提交已写入而回执丢失：前端保持结果未知，服务器历史可核对，不能重复 INSERT
- 审批事务已完成而回执丢失：保持待核对状态，核实已通过后才能消除锁定
- 写入意向标记在两个丢失回执场景中仍保留，直到只读核对给出确定证据

**请勿混淆：** 这些模拟测试证明前端调用链与失败恢复逻辑的一致性；它们不会执行真实 PostgreSQL 事务，也不测试真实 JWT、RLS、并发竞争、隔离项目网络、手机浏览器或学校正式数据库。

## 正式版仍被阻断

独立 Supabase 测试项目、四账号只读验收、数据库迁移审查、现场启用/停用、写入与审批的真实事务、并发/断网、手机电脑端、备份与回退等必须逐项拿到可核验的独立证据；不得修改正式库代替隔离验收。

相关入口：`STAGING_READONLY_ACCEPTANCE.md`、`STAGING_ACCEPTANCE_ALPHA45.md`、`release-readiness.json`。

## 本次加固：已批准申请的正式考勤一致性

在班主任从“审核结果未知”恢复时，原来只读取 `cadre_submissions.status`；现在读取并核对该申请的班级、学生 UUID、日期、类型、原考勤状态、审核人和审核时间：

- **已通过：** 额外只读查询 `attendance`，以同一学生 + 同一日期核对正式考勤记录存在且状态相同；查询失败、未找到、状态不一致、申请字段缺失，统一保持未知操作锁定，绝不重新审批
- **已驳回：** 核对申请与审核元数据，但**不要求正式考勤表为空**，因为可能已有独立、较早的正式考勤；不应从此次驳回推断所有历史考勤不存在
- **待审核：** 只返回未完成状态，继续锁定，不能凭“现在没有正式记录”就重试未知请求
- **本地状态：** 服务器核对成功后仍必须确认浏览器未确认操作标记确实清除；若本机存储失败，不解锁操作

这属于两次只读查询的交叉核对，**不是数据库事务快照**，也无法仅凭相同日期/状态证明某一条历史正式考勤必然源于此次申请；真正的并发、授权与原子事务保障仍须在独立 Supabase 测试项目验证。

新增 `src/lib/attendance-review-reconciliation.mjs` 与 `tests/attendance-review-reconciliation.test.mjs`，并扩展内存联动测试覆盖正式考勤丢失、状态冲突、读取错误、旧版 Alpha46 回归，以及本机标记清除失败时不解锁。

## 本轮加固：双干部并发登记与存储删除回读

- **浏览器异常处理：** `clearPendingMarker()` 不再把 `removeItem()` 没有抛异常等同于成功。必须在删除后使用 `getItem()` 确认该键确实不存在，否则返回失败；上层现有流程将继续保留锁定并提示人工核对。用不删除数据但正常返回的模拟 Storage 做了回归测试。
- **并行双干部登记：** `tests/postgres/concurrent-submission.sh` 让 A 班两位不同虚构班干部在 PostgreSQL 17 中并行插入同一学生/日期的待审核考勤，实际检查一笔提交成功、另一笔因唯一性约束失败，最终只有一条待审核记录。
- **正式考勤已存在：** `sql/alpha45_STAGING_ONLY_SAFE_MIGRATION.sql` 的私有行级触发器现在拒绝在已经存在正式 `attendance(student_id,on_date)` 的情况下，新增或改写成同日待审核考勤；不同班干部均受同样约束。`tests/postgres/permission-transactions.sql` 实际验证批准之后再提交会被拒绝，且同日请假申请不受影响。
- **预迁移旧数据检查：** `sql/alpha45_PREFLIGHT_READONLY.sql` 新增 `pending_after_official_attendance` 只读统计。若旧数据已经出现已落库考勤与待审核申请并存，应停下检查并人工处理，**绝不自动删除原记录**。
- **安全边界：** 多标签页之间的 `sessionStorage` 不共享，因此前端标记不是分布式锁。最终的并发保障仍是数据库待审核唯一索引和正式考勤唯一约束。新触发器还可阻止已经提交完成后的重复待审核登记，但并不等于已经验证了所有可能的同时“批准与新提交”交错时序。
- **可追溯证据：** [465 项 Node 测试与构建](https://github.com/qq348125680-lgtm/banjiguanli/actions/runs/46638382619)、[隔离 PostgreSQL 17 权限、并发、回滚与恢复](https://github.com/qq348125680-lgtm/banjiguanli/actions/runs/46638382434)。这些是独立虚构测试环境的证据，不是 Supabase 真账号或学校正式数据库验收。

## 2026-12-01：审批事务与新提交交错的实际并发验收

前一轮的两种并发测试分别模拟“两个干部同时 INSERT”和“两个班主任审批同时执行”，但没有覆盖第三种跨操作竞争：**审批已经插入正式考勤、事务尚未提交时，另一个干部尝试新建同一学生/日期的待审核申请**。

在没有统一锁时，干部 INSERT 的 BEFORE trigger 可能先看到“正式考勤不存在”，随后等待原待审核记录的唯一索引变更；等审批提交并把原申请改成已通过后，新申请可能成功插入，形成**已通过正式考勤＋新的待审核申请并存**。

本轮修订仅针对 `sql/alpha45_STAGING_ONLY_SAFE_MIGRATION.sql`（**尚未应用至任何 Supabase 项目**）：

- 在干部考勤 INSERT 的触发器中：先取得按学生 UUID＋日期生成的 PostgreSQL `pg_advisory_xact_lock` 事务锁，再读取正式考勤是否存在；若已经落库，返回 `23505`，拒绝重复申请
- 在班主任审批 RPC 中：先读取申请并核实班主任身份；随后取得同一学生／日期事务锁，再对申请 `SELECT FOR UPDATE`。如等待过程中学生或日期被改动，则拒绝处理，避免使用错误的锁
- 两条路径采用一致的先加事务锁、后访问申请行的顺序，降低锁顺序相反导致死锁的风险；待审核唯一索引和正式考勤唯一约束继续作为不可省略的兜底
- 新增 `tests/postgres/approve-submit-overlap.sh`：在临时 PostgreSQL 17 中故意让审批 RPC 已返回、事务保持未提交三秒，期间让另一名干部 INSERT，核查审批完成、插入被拒绝、最终“正式考勤 1 条／新待审核 0 条／已批准申请 1 条”；清理只涉及这次创建的虚构测试记录
- 新增 `tests/approval-submission-lock.test.mjs`，防止未来开发时改回相反锁顺序，或删除关键并发演练

**通过的 GitHub Actions 证据：**
- [隔离 PostgreSQL 17 事务、真实并发、回滚、备份恢复](https://github.com/qq348125680-lgtm/banjiguanli/actions/runs/46647941501)
- [467 项 Node 测试、TypeScript/Vite 构建和 HTTP 冒烟](https://github.com/qq348125680-lgtm/banjiguanli/actions/runs/46647986215)
- [无真实数据库、关闭写入的安全技术预览](https://github.com/qq348125680-lgtm/banjiguanli/actions/runs/46647986339)

**限制：** 上述数据库是 GitHub 临时独立 PostgreSQL，不是具有学校真实数据库结构与 Supabase Auth/JWT、API 限制、真实班主任干部账号的独立 Supabase 测试环境；尚不能据此打开正式业务写入。其他可能直接写入正式考勤、但未使用此事务锁的旧业务入口仍需在上线前单独评估并发兼容性。
