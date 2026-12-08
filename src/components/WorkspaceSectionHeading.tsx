import {BarChart3,BookOpenCheck,GraduationCap,ShieldCheck} from 'lucide-react';

type Area='students'|'records'|'reports';
type Props={area:Area;title:string;description:string;meta:string;preview?:boolean};
const AREA={
 students:{english:'STUDENT CENTER',title:'成长与档案',Icon:GraduationCap},
 records:{english:'CLASS RECORDS',title:'班务记录',Icon:BookOpenCheck},
 reports:{english:'INSIGHTS & REPORTS',title:'数据分析',Icon:BarChart3}
} as const;

/** Shared visual header; caller owns all authorization, data and actions. */
export function WorkspaceSectionHeading({area,title,description,meta,preview=false}:Props){
 const {english,Icon}=AREA[area];
 return <header className={'v7-section-hero v7-section-hero-'+area}>
  <div className="v7-section-hero-main">
   <span className="v7-section-hero-icon" aria-hidden="true"><Icon size={27} strokeWidth={1.8}/></span>
   <div className="v7-section-hero-copy">
    <span className="v7-section-overline">{english}</span>
    <h2>{title}</h2>
    <p>{description}</p>
   </div>
  </div>
  <div className="v7-section-hero-foot">
   <span className="v7-section-hero-meta" aria-live="polite">{meta}</span>
   <span className="v7-section-hero-safe"><ShieldCheck size={14}/>{preview?'无数据预览':'授权内展示'}</span>
  </div>
 </header>;
}
