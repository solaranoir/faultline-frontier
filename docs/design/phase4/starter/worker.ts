import {Scheduler} from './core';
// Protocol specimen: scheduler only. Production adds model registry, validation,
// runtime faults, snapshots, reports, cancellation and bounded run batches.
let q=new Scheduler(); let generation=0;
self.onmessage=(message: MessageEvent)=>{
 const m=message.data;
 try {
  if(m.type==='reset'){generation=m.generation;q=new Scheduler();}
  else if(m.generation!==generation) return;
  else if(m.type==='schedule') q.schedule(m.event);
  else if(m.type!=='step') throw Error('unsupported command');
  self.postMessage({generation,commandId:m.commandId,event:m.type==='step'?q.step():undefined,now:q.now});
 } catch(e){self.postMessage({generation,commandId:m.commandId,error:String(e)});}
};
