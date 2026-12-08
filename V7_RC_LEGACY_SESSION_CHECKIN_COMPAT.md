# V7 RC · 原有课时签到与日考勤兼容方案（2026-12-08）

## 已核实的**生产数据库结构**（只读）

在当前班级管理 Supabase 项目，通过只读 SQL 核实：
- `class_sessions` 有 57 个课次，56 个“进行中”、1 个“已结算”，按第1—6节标记。
- `session_attendance` 共 2970 条记录，当前查询显示全部状态为“已签到”。
- `attendance` 是**另一张独立的日考勤表**，当前 0 条。
- `cadre_submissions` 当前 0 条；`class_delegates` 当前 0 条。
- V7 设计的 `v7_cadre_roster(uuid)` 与 `v7_review_attendance(uuid,text,text)` RPC 尚未安装；`v7_pending_student_day_unique` 约束索引也尚未安装。
- 读取者权限检查：`class_sessions` 和 `session_attendance` 均启用 RLS，现有策略仅允许班级负责人读取其班级数据。

**重要：2970 不是旷课节数，也不是已结算课时的学生出勤总人数。** 这些签到记录与现有日考勤写入不同，不能通过简单同步或相加转化成正式考勤，更不能触发自动扣分或处分。

## 本次代码已做

1. `src/lib/class-session-checkin-summary.mjs`：建立独立的历史课时记录统计模型，仅计课次、已结算、进行中和当前在读学生的签到记录条数；严格拒绝重复 ID、不可靠计数和异常记录数；输出清晰的数据来源与使用局限。
2. `src/lib/supabase-readonly-adapter.mjs`：新增 `classSessionCheckinSummaryForOwner(classId,startOn,endOn)`。
   - 必须经当前已登录班主任的 `verifyOwner` 校验，再读取授权班级的真实课次 ID 和当前在读的真实学生 ID。
   - `session_attendance` 只使用 scoped `IN(session_id)` + `IN(student_id)` 的 `HEAD + exact count` 查询；不读取学生姓名、备注、签到行明细，也没有 INSERT/UPDATE/DELETE/RPC。
   - 限制课次数量和每批 ID 数；超过阈值提示缩短日期范围。任何 RLS/网络/分页不完整情况都中断，不会伪造“0 条”。
3. `src/components/SessionCheckinSummaryPanel.tsx`：在班主任「数据分析 → 数据概览」增加独立课时签到台账，日期可筛选，包含明确的“不是旷课节数”和“进行中未结算”的提示。切换班级时销毁旧数据实例，切换日期时清空旧统计、核验后再展示。
4. `tests/rc-session-checkin-compat.test.mjs`：模拟真实表结构，核查跨班越权拒绝、归档排除、跨日期排除、错误/计数缺失 Fail Closed、数量阈值、与原 `attendance` 独立等。
5. 本地 Chromium 虚构数据 UI 夹具中加入独立签到卡片并检查窄屏/电脑布局、来源说明；不把生产数据搬进截图或前端包。

## 尚未解决的正式发布阻塞

- 新模块**只读**，不代表班干部登记和班主任审核已经通到生产数据库。
- 尚未设计并验收 `class_sessions/session_attendance` 与 V7 日考勤/干部审批的生产级写入策略；原 `sql/alpha45_STAGING_ONLY_SAFE_MIGRATION.sql` 只针对另一套日考勤，**不得直接当作旧系统课时考勤数据迁移脚本执行**。
- 班干部授权表暂无真实干部绑定；正式 RLS 负向测试与安全顾问高权限函数权限审查仍未全部完成。
- 没有备份/回滚演练，也没有真实安卓和 Windows 的账号验收。不得自动合并 Draft PR #1 或开启生产写入。

## 后续技术验收顺序

先在临时本地 Supabase 用真实 Auth/RLS 跑通旧课时读取，随后验证两套考勤数据的业务区分和报表口径；独立环境验收完成后再考虑生产迁移与正式发布。已有课时历史必须保留原状，不能用 `attendance=0` 去覆盖或重置 `session_attendance`。
