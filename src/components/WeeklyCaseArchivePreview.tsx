/** No-data preview only. These placeholders are not class-wide statistics. */
export function WeeklyCaseArchivePreview(){
 return <div aria-label="事件周报和结案档案预览">
  <section className="panel weekly-case-report">
   <div className="panel-head"><div><h2>班主任事件跟进周报</h2><p>按学校周一至周日生成工单与处理流水摘要</p></div><span className="count">只读预览</span></div>
   <div className="weekly-metrics">{['新建工单','结案操作','提交反馈','人工催办','家校沟通跟进'].map(k=><div key={k} className="weekly-metric"><strong>—</strong><span>{k}</span><small>尚无授权数据</small></div>)}</div>
   <div className="preview-empty">正式系统可以选择周次、核对各事件类别，并复制或导出不含学生隐私的周报文字。公开预览不会编造数据，也不能导出虚构的工作成果。</div>
  </section>
  <section className="panel monthly-case-report">
   <div className="panel-head"><div><h2>班主任事件跟进月报</h2><p>按自然月读取工单汇总，可复制、下载 TXT 和 A4 打印</p></div><span className="count">无数据预览</span></div>
   <div className="weekly-metrics">{['本月新建','本月结案','本月反馈','本月催办','家校回访'].map(label=><div className="weekly-metric" key={label}><strong>—</strong><span>{label}</span><small>没有授权数据</small></div>)}</div>
   <div className="preview-empty">已设计月报打印版式，但没有班主任授权时不会生成或打印虚构的月报成果。</div>
   <button type="button" className="button secondary" disabled>打印月报（预览不可用）</button>
  </section>
  <section className="panel semester-case-summary">
   <div className="panel-head"><div><h2>班主任学期事件跟进总结</h2><p>学期起始月可调整，按连续六个月的真实处理流水汇总</p></div><span className="count">无数据预览</span></div>
   <div className="weekly-metrics">{['学期新建','结案操作','处理反馈','人工催办','家校跟进'].map(k=><div className="weekly-metric" key={k}><strong>—</strong><span>{k}</span><small>尚未核验</small></div>)}</div>
   <p className="muted">学期未结束时会标注阶段性总结。正式版需班主任授权并读取每个月真实数据；无法读取的月份不会视为零。</p>
   <button type="button" className="button secondary" disabled>生成学期总结（预览不可用）</button>
  </section>
  <section className="panel closed-case-archive">
   <div className="panel-head"><div><h2>结案工单归档</h2><p>按结案日期、类别筛选原工单及完整处理流水</p></div><span className="count">无数据预览</span></div>
   <div className="preview-empty">尚未连接有效班主任账号，不能读取真实结案记录或家校沟通内容。退回重办的工单会离开“已结案”列表，而不会复制历史档案。</div>
   <button className="button secondary" type="button" disabled>查看结案处理流水（预览不可用）</button>
   <button className="button secondary" type="button" disabled>打印当前页（预览不可用）</button>
   <button className="button secondary" type="button" disabled>核对并打印全部页（预览不可用）</button>
  </section>
 </div>;
}

export function StudentGrowthPreview(){
 return <section className="panel student-growth-report" aria-label="学生个人成长报告无数据预览">
  <div className="student-growth-report-head"><div><strong>学生个人成长报告</strong><p className="muted">班主任授权生成六类业务记录及跟进工单状态的统计概览</p></div><span className="count">数据未知</span></div>
  <div className="student-growth-summary">{['六类业务记录','跟进工单','已结案工单'].map(k=><div key={k}><b>—</b><span>{k}</span></div>)}</div>
  <div className="preview-empty">没有连接学生资料，不能生成学生姓名、成长评价、家庭联系人或个人业务记录。正式版需要六类数据全部成功读取后才开放 A4 打印。</div>
  <button type="button" className="button secondary" disabled>生成学生成长报告（预览不可用）</button>
 </section>;
}
