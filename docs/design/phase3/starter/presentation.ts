export type Activity = 'manual' | 'simulation' | 'quiz' | 'challenge';
export type Presentation = { sections?: readonly {id:string; title:string; blockIndex:number}[]; diagrams?: readonly {id:string; blockIndex:number; asset:string; description:string}[] };
export const activityOrder: readonly Activity[] = ['manual','simulation','quiz','challenge'];
export function availableActivities(module: {simulation?:unknown;quiz?:unknown;challenge?:unknown}): Activity[] { return activityOrder.filter(a=>a==='manual'||Boolean(module[a])); }
export function validAnchor(id:string, sections: Presentation['sections']): boolean {return !!sections?.some(s=>s.id===id);}
// Adapt to actual registry; no persistence or completion writes here.
export const presentation: Record<string, Presentation> = {'circuit-breaker-recovery':{diagrams:[{id:'breaker-state',blockIndex:0,asset:'breaker-state.svg',description:'Closed, open and half-open states with labeled transitions.'}]}};
