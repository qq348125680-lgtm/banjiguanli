import {Archive,CalendarCheck2,HeartHandshake,KanbanSquare,NotebookPen,ShieldCheck} from 'lucide-react';

type Module='family'|'duty'|'cases'|'semester'|'archive';
const definitions={
 family:{label:'FAMILY RELATIONSHIPS',Icon:HeartHandshake},
 duty:{label:'DUTY & FAIRNESS',Icon:CalendarCheck2},
 cases:{label:'CASE WORKFLOW',Icon:KanbanSquare},
 semester:{label:'SEMESTER REPORT',Icon:NotebookPen},
 archive:{label:'ARCHIVE & AUDIT',Icon:Archive}
} as const;

export function WorkspaceModuleBanner({module,title,description,meta,preview=false}:{
 module:Module;title:string;description:string;meta?:string;preview?:boolean;
}){
 const {label,Icon}=definitions[module];
 return <header className={'v7-module-banner v7-module-'+module}>
  <div className="v7-module-main">
   <span className="v7-module-icon" aria-hidden="true"><Icon size={23}/></span>
   <div className="v7-module-copy">
    <span className="v7-module-overline">{label}</span>
    <h2>{title}</h2>
    <p>{description}</p>
   </div>
  </div>
  <div className="v7-module-footer">
   <span className="v7-module-meta" aria-live="polite">{meta??(preview?'未连接数据':'工作区')}</span>
   <span className="v7-module-privacy"><ShieldCheck size={14}/>{preview?'安全布局预览':'按权限展示'}</span>
  </div>
 </header>;
}
