# V7 RC：零云端项目的真实 Auth / RLS / 考勤事务联调（本地一次性临时环境）

本轮增加了可以**自动准备四个基础账号、一个额外并发测试干部账号和虚构数据**的单命令本地联调，不再需要手工造 UID、登录邮箱或编写测试班级。所有数据都临时生成，与枣庄技师学院正式系统、既有 Supabase 云端业务项目无关。

## 运行前需要什么
- Windows 电脑安装 Docker Desktop 并已运行，安装 Supabase CLI 与 Node.js 22。
- 在测试分支 `test/v7-build-verification` 运行 `npm install --no-audit --no-fund`。
- 本地默认 Supabase 端口应可用；如果电脑已有本地项目占用端口，脚本会失败，不会主动停用其他项目。**不要使用学校真实学生数据。**

## 在测试分支执行

```powershell
supabase --version
supabase --help
npm run local:auth-e2e
```

这个命令会在系统临时目录里独立运行 `supabase init`，调用 CLI `migration new` 生成迁移文件，分别放入：
- `tests/local-supabase/real-auth-schema.sql`：真正利用 Supabase Auth 用户的最小 RLS 结构；**不覆盖 auth.uid()，不新建 authenticated/anon 角色**
- `sql/alpha45_STAGING_ONLY_SAFE_MIGRATION.sql`：仅在新建临时数据库测试班干部花名册和考勤审批事务

之后执行 `supabase start`，读取**本地** URL 与临时 API key（不会输出 key 或保存到仓库），用本地 Auth Admin API 创建四名基础身份及一名并发协作干部，共五个**完全虚构**且每次随机密码的账号，用测试公钥调用 PostgREST，进行：
1. A、B 两班班主任；A 班启用干部、真实 `enabled=false` 停用干部，共四个真实 Auth JWT 账号
2. 两班均有非空虚构学生；干部本人、已停用干部的历史申请用作非空权限正反对照
3. 跨班访问、匿名访问、干部越权读学生、他人申请隔离
4. 班干部提交虚构考勤，班主任审批，核对正式考勤恰好一条
5. 重复提交、重复审批、跨班审批被拒绝，驳回不生成正式考勤
6. **同一有效登录会话下实时撤权**：仅使用临时本地管理员测试密钥将启用干部的 enabled 设置为 false，验证原 JWT 再调用花名册 RPC、读取自身申请、提交新申请都被服务器拒绝，班主任仍能读取既有业务记录。此步骤未验证班主任前端的授权管理按钮。

无论成功失败，脚本都会尝试 `supabase stop --no-backup` 清理**此脚本自己创建的临时项目**，并删除系统临时目录；其他本地项目不应该受到影响。

## 需要注意的边界

- 脚本中临时 Auth 管理员密钥**仅用于本机虚构数据初始化**，不会导出到 `VITE_*`、GitHub Secrets、产物或构建日志；正式系统禁止使用这种方式初始化。
- 该脚本不安装完整学校业务库、不联网创建云端项目、不迁移真实学生数据。
- GitHub Actions 新增 `V7 RC real local Supabase Auth RLS and attendance E2E (disposable)`，只使用 GitHub Runner 的 Docker 和虚构数据；运行失败会阻止把本地 E2E 记为通过。
- CI 成功只证明**临时真实 Supabase Auth + RLS + 一条考勤事务**，不能替代云端隔离验收、SECURITY DEFINER 函数审计、真实安卓/Windows 双端测试与正式发布审批。
- GitHub Pages 仍是无真实学生数据的技术预览，不能视为正式运营入口。

## 2026-12-02 实际运行证据

- [真实本地 Supabase Auth + RLS + 考勤事务及原会话实时撤权：GitHub Actions 成功运行](https://github.com/qq348125680-lgtm/banjiguanli/actions/runs/46813922571)
- 运行使用了 Supabase CLI 3.5.0，GitHub Runner 的本地 Docker，随机生成的虚构账号与测试数据；日志明确显示三个 PASS：四账号权限、实时撤权、考勤完整事务。
- 本次仍未创建或修改任何云端 Supabase 项目。正式版台账仍然保持 3/10 项通过，不代表云端部署已获批准。

## 本轮追加真实本地 E2E：回执丢失与并发（2026-12-02）

[本轮 GitHub Actions 成功运行（含完整自动化步骤）](https://github.com/qq348125680-lgtm/banjiguanli/actions/runs/46818478939)

新增两类独立验收场景，仍只连接新建临时本地 Supabase，**无任何正式账号与学生资料**：

- **提交回执丢失**：考勤 INSERT 已被本地服务器成功处理，但测试 Fetch 层在返回成功响应前抛出网络异常；使用同一真实干部 Auth 身份读取服务器申请，证实恰好一条，重复提交被挡下。
- **审核回执丢失**：班主任审批 RPC 已成功事务提交，但客户端接收响应时失败；用班主任正常会话核对审核申请和正式考勤恰好一条，重复审批被挡下。
- **双干部同时提交**：额外创建一名虚构在职干部（不同 Auth UID），两人并发提交同一学生、同一日期的考勤；数据库待审记录只允许一条成功，审批后正式考勤恰好一条。
- **双班主任会话审批**：同一班主任的两个不同登录会话并发审批同一申请，只有一次成功、正式考勤恰好一条。

注意：这是**响应丢失模拟**，不是断开真实手机 Wi-Fi/蜂窝网络，不代表真实移动设备或生产网络已验收。客户端若收到未知结果，仍应先核对而非自动重发；现有 GitHub Pages 只是无真实学生数据的技术预览。

测试后续优先级：手机实机断网、服务端请求尚未到达的情况、未知结果持久化、重启恢复；随后才是独立云端隔离验收与正式上线。
