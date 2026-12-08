# V7 RC · 现有生产数据库函数只读安全盘点（2026-12-08）

> **只读调查，未执行 REVOKE/GRANT/DDL，未修改正式数据库或账号。**

## 已验证的旧接口（可以与不能复用）

- `public.my_cadre_roster()`：已有旧版班干部花名册 RPC；函数本身限定 `d.user_id = auth.uid()`、`d.enabled`、未归档学生。本轮 V7 `createSafeWorkflow().roster()` 只在新 `v7_cadre_roster(uuid)` 不存在（PostgREST PGRST202 / PostgreSQL 42883）时调用它，客户端再次限定请求的 `class_id`，验证 UUID、必填字段和重复行，且只返回三个花名册字段。**超时或 RLS 失败绝不触发旧接口降级。**
- `public.review_cadre_submission(p_submission_id,p_approve,p_note)`：存在旧版审核 RPC，能向旧 `attendance` 表写入；对考勤日期冲突使用 `ON CONFLICT (student_id,on_date) DO UPDATE`。这会覆盖既有状态和备注，不满足 V7“重复事务只能有一次入账、对既有日考勤不覆盖”的发布约束。**严禁在 V7 中自动降级调用旧审核函数**，必须保留更严格的独立原子审核事务及并发/恢复测试。
- `public.close_session_default_present_v625(p_session_id)`：旧版课次结算 RPC，属于另一套课时签到流程，会用批量“已签到”补全并结算。V7 新增的课时台账只做读，不触发自动结算，也不将历史“已签到”解释成旷课。

## SECURITY DEFINER 权限清单：当前观察

2026-12-08 的 Supabase 安全顾问报告 **19 条 anon 可执行、33 条 authenticated 可执行 SECURITY DEFINER 警告**。对系统目录的只读检查显示：

- 19 条匿名可执行项目中，16 条返回 `trigger`（包括审计、提醒、账号撤销触发器）；这些主要是内部触发器函数，仍需确认直接执行授权是否应移除，不能因为返回 trigger 就认为不存在任何风险。
- 另外 **3 条**不是触发器：`my_class_message_contacts_v470(uuid)`、`v470_is_class_message_member(uuid,uuid)`、`v503_my_linked_message_statuses(uuid)`。前后两条函数体检查 `auth.uid()` 和班级成员资格；中间一条接受任意 `p_user`，函数体只判断传入用户是否属于班级，**没有将传入 `p_user` 限定为登录者**。需要核验是否存在匿名探测班级成员身份的风险，并在隔离测试环境验证对匿名角色移除 EXECUTE 不影响现有 RLS 调用。
- `bulk_delete_students_v617(uuid,uuid[])`、`preview_student_delete_v617`、`close_session_default_present_v625` 等虽然仅对已登录角色开放，但具有高影响操作或特权读取能力，应优先审查函数内的班主任身份校验、记录所属班级校验、search_path 与事务保护。

## 上线前必须通过的测试

1. 对 3 条非触发器匿名 RPC 做未登录、普通学生、其他班级账号的负向测试。
2. 对 16 条触发器做撤销 PUBLIC/anon 直接执行的隔离回归，确认原有审计、值日、通知和学生操作仍可正常触发。
3. 对旧的 `review_cadre_submission` 做历史日期冲突负向测试，确保 V7 路由不再调用旧覆盖式审批；V7 新审核事务必须对冲突失败而不是覆盖。
4. 对 `bulk_delete_students_v617` 等高影响 RPC 做班主任身份、跨班、任意数组参数和恢复测试。
5. 对候选修复执行新的 Supabase advisor 检查，与修复前逐项比较，所有影响生产的 DDL 先备份再经真实账号验收。

此文件是实际目录与函数定义的**审查线索**，不能替代逐函数审计，也不等于全部高权限函数安全。当前正式发布门禁 `security_review=blocked` 保持不变。
