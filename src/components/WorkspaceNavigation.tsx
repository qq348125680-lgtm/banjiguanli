import type {LucideIcon} from 'lucide-react';
import {ChevronDown} from 'lucide-react';

/** Only routing and visual grouping. Permissions stay with the existing app. */
type Item<K extends string> = readonly [K,string,LucideIcon];
export function WorkspaceNavigation<K extends string>({
 items,current,onNavigate,expanded,onExpand,primaryCount=4,extraLabel='其他功能'
}:{
 items:readonly Item<K>[];
 current:K;
 onNavigate:(next:K)=>void;
 expanded:boolean;
 onExpand:(expanded:boolean)=>void;
 primaryCount?:number;
 extraLabel?:string;
}){
 const primary=items.slice(0,primaryCount);
 const extra=items.slice(primaryCount);
 const render=(group:readonly Item<K>[])=>group.map(([key,label,Icon])=>
  <button type="button" key={key} className={`nav-link ${current===key?'active':''}`}
   aria-current={current===key?'page':undefined}
   onClick={()=>onNavigate(key)}>
   <Icon size={19}/><span>{label}</span>
  </button>);
 return <>
  <div className="section-label">常用工作</div>
  <nav className="v7-primary-navigation" aria-label="常用模块导航">{render(primary)}</nav>
  {extra.length>0&&<section className="v7-secondary-navigation" aria-label="其他业务模块">
   <button type="button" className="v7-more-nav-toggle" aria-expanded={expanded}
    onClick={()=>onExpand(!expanded)}>
    <span>{extraLabel}</span><ChevronDown size={16} className={expanded?'rotated':''}/>
   </button>
   {expanded&&<nav className="v7-extra-navigation" aria-label="其他模块导航">{render(extra)}</nav>}
  </section>}
 </>;
}
