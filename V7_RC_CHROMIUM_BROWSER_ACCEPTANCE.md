# V7 RC · Chromium 浏览器双端布局与断网表单自动验收

2026-12-08 在原有 Node 静态测试、临时真实 Supabase Auth/RLS 测试之上，增加**真正运行 Chromium** 的界面验证。此前仅做静态源码断言不能证明按钮在窄屏上可见、能点击或没有水平溢出。

## 两条完全隔离的验收路径

1. **公开无数据技术预览**：使用 Vite 的根页面，通过“查看各模块界面布局（无数据）”进入原有真实 React 页面。自动检查工作台、考勤、审核和学期总结的导航、可见性、页面横向溢出，以及所有预览提交/审批/打印按钮保持禁用。
2. **仅本地开发服务器的虚构组件夹具**：`tests/browser/fixture.html` 和 `fixture.tsx` 引用实际 `AttendanceEntryPanel` / `ReviewPanel` 组件，提供两条虚构学生 UUID 与考勤申请，不使用 Supabase、真实身份或网络业务请求。自动模拟 offline、恢复后待核验、授权核验完成三个组件状态，验证提交/审批按钮和二次确认，防止重复点击已提交学生。

四组 Chromium 视口：360×780、390×844、768×1024、1440×900。手机模式使用 Playwright 的触控与设备比例模拟；**这不是安卓、iPhone 或 Windows 实物设备验收。**

## CI 自动运行

- workflow：`.github/workflows/v7-rc-browser-ui.yml`
- 在隔离分支 `test/v7-build-verification` 的 UI/相关脚本变更或手工触发时自动运行。
- GitHub Runner 固定 Ubuntu 24.04，因为 Playwright 1.56.1 不支持 GitHub 新默认 Ubuntu 26.04 运行器。
- CI 只安装浏览器控制库到临时 runner（`npm install --no-save --no-package-lock playwright@1.56.1`），直接驱动 Ubuntu 24.04 预装 Google Chrome，不再下载大型浏览器文件。
- 只在 `127.0.0.1:4179` 启动 Vite，拦截非本机资源、非 GET/HEAD HTTP 请求；不传入 Supabase URL、公钥或任何正式账号。
- 成功和失败都留存 `artifacts/v7-rc-browser-ui` 图片；成功包含 `results.json`，可在对应 GitHub Actions 的 `v7-rc-browser-synthetic` 附件查看。
- 该目录不进入正式网站构建；`fixture.html` 不应被用作生产路由。

## 本地复现

```bash
git switch test/v7-build-verification
npm install --no-audit --no-fund
npm install --no-save --no-package-lock playwright@1.56.1
google-chrome --version # Windows 可直接确保本机 Chrome 已安装
npm run browser:ui
```

运行前必须保证 `VITE_SUPABASE_URL`、`VITE_SUPABASE_PUBLISHABLE_KEY` 未配置，所有 V7 写入开关没有设为 true，否则脚本会拒绝运行。

## 不能据此宣布完成的项目

- 未在真实安卓/iOS 设备上测试浏览器系统权限、软键盘和网络切换。
- 没有验证班主任和班干部真实登录后全部业务链路；本地夹具只验证 React 表单及导航交互。
- 没有测试独立云端 Supabase、生产数据迁移、生产备份/恢复和学校正式发布。
- 即使 Chromium CI 全部通过，正式版 10 项门禁仍不能自动记作更多通过，只有可复核的完整验收证据才可更改状态。


## 2026-12-08 本轮已通过的真实浏览器证据

- [Chrome / Playwright · 四种模拟屏幕规格全部 PASS（安装中文字体后的最终截图）](https://github.com/qq348125680-lgtm/banjiguanli/actions/runs/48079853568)
- 工作流成功验证：公开无数据页面的导航、考勤/审核/打印禁用和无水平溢出；独立虚构数据的真实 React 考勤/审核组件在 offline / reconnect-recheck / ready 三种状态下按钮正确锁定及解锁，并完成审核二次确认。
- 四种视口：360×780、390×844、768×1024、1440×900；**零个外部网络请求，零个模拟页面业务 API 写入**。
- GitHub Action 附件 `v7-rc-browser-synthetic` 包含 20 张截图和 `results.json`，有效期按照工作流设置为七天。首次截图曾因 Linux 测试运行器缺少中文字体显示方框；现已通过安装 Noto CJK 字体修复，第二轮实际截图中文正常。
- 这是**浏览器模拟视口**的工程验收，不是实际手机、平板或 Windows 电脑上的完整账号验收，因此 `device_acceptance` 门禁仍保持 `not_tested`。
