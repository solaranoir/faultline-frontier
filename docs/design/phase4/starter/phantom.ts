import {Scheduler} from './core';
// Small deterministic reference model, not production lab.
export function phantom(protectedWrite: boolean) {
 const q=new Scheduler(); const events=[]; let commits=0;
 q.schedule({at:0,priority:30,type:'request',payload:{attempt:1}});
 for(let e=q.step();e;e=q.step()) {
  events.push(e);
  if(e.type==='request') {
   if(!protectedWrite || commits===0) commits++;
   if(e.payload.attempt===1) q.schedule({at:100,priority:20,type:'timeout',payload:{}});
   else q.schedule({at:e.at+10,priority:10,type:'response',payload:{}});
  } else if(e.type==='timeout') q.schedule({at:e.at,priority:30,type:'request',payload:{attempt:2}});
 }
 return {events,commits,assertion:commits<=1?'passed':'failed'};
}
