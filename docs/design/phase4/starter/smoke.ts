import {Scheduler,stream} from './core';
import {phantom} from './phantom';
function check(v:boolean){if(!v)throw Error('smoke failed');}
const q=new Scheduler(); q.schedule({at:10,priority:20,type:'timeout',payload:{}});q.schedule({at:10,priority:10,type:'response',payload:{}});check(q.step()?.type==='response');check(q.step()?.type==='timeout');
check(JSON.stringify(phantom(true))===JSON.stringify(phantom(true)));check(phantom(true).commits===1);check(phantom(false).commits===2);
const a=stream(42,'workload'),b=stream(42,'workload'),c=stream(42,'faults');check(a()===b());c();check(a()===b());
console.log('starter smoke passed');
