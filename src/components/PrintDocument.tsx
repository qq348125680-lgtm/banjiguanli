import {createPortal} from 'react-dom';
import type {ReactNode} from 'react';

/** Render the print sheet directly under body to avoid hidden app ancestors. */
export function PrintDocument({id,children}:{id:string;children:ReactNode}){
 return createPortal(<div className="print-document" id={id} aria-hidden="true">{children}</div>,document.body);
}
