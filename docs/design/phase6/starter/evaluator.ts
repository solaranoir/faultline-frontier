import type {Evidence,Rule,Evaluation,Status,Level,Predicate} from './types';
export const sourceKey=(e:Evidence)=>JSON.stringify([e.source.kind,e.source.id,e.source.version??null,e.source.attempt??null]);
const sorted=(xs:string[])=>[...new Set(xs)].sort();
function outcome(e:Evidence,p:Predicate):boolean|undefined {
 const o=e.outcome;if(o.kind!==p.outcome)return undefined;
 if(o.kind==='completion')return o.completed;
 if(o.kind==='assessment')return o.passed;
 if(o.kind==='experiment'){if(o.termination!=='completed')return undefined;const a=o.assertions.find(a=>a.id===p.assertionId);return a?.outcome==='passed'?true:a?.outcome==='failed'?false:undefined;}
 return undefined;
}
export function validateRule(root:Rule){let count=0;const ids=new Set<string>();function visit(r:Rule,d:number){if(d>12||++count>500||ids.has(r.id))throw Error('invalid rule bounds or duplicate ID');ids.add(r.id);if('children'in r){if(!r.children.length||r.kind==='at-least'&&(!Number.isInteger(r.count)||r.count<1||r.count>r.children.length))throw Error('invalid group');r.children.forEach(c=>visit(c,d+1));}else if(r.kind==='evidence'&&(!Number.isInteger(r.minDistinctRecords)||r.minDistinctRecords<1||r.predicate.outcome==='experiment'&&!r.predicate.assertionId))throw Error('invalid predicate');}visit(root,1);}
export function evaluate(root:Rule,evidence:Evidence[],levels:Readonly<Record<string,Level>>={}):Evaluation {
 validateRule(root);
 function run(r:Rule):Evaluation {const result=(status:Status,reason:string,evidenceIds:string[]=[],children:Evaluation[]=[]):Evaluation=>({id:r.id,status,reason,evidenceIds:sorted(evidenceIds),children});
 if(r.applicable===false)return result('not-applicable','authored-exclusion');
 if(r.kind==='competency'){const l=levels[r.competencyId];return result(l===undefined?'insufficient-evidence':l>=r.minimumLevel?'satisfied':'unsatisfied','competency-level');}
 if(r.kind==='evidence'){const p=r.predicate;const groups=new Map<string,Evidence[]>();for(const e of evidence){if(e.source.id!==p.sourceId||p.version!==undefined&&e.source.version!==p.version)continue;const k=sourceKey(e);groups.set(k,[...(groups.get(k)??[]),e]);}let unknown=0,failed=0;const passed:string[]=[];for(const es of groups.values()){const trusted=es.filter(e=>e.origin==='native'&&e.integrity==='validated'&&e.verification===p.verification);const outcomes=trusted.map(e=>outcome(e,p));if(!trusted.length||outcomes.some(x=>x===undefined)||new Set(outcomes).size!==1){unknown++;continue;}if(outcomes[0])passed.push(trusted.map(e=>e.id).sort()[0]);else failed++;}const n=r.minDistinctRecords;return result(passed.length>=n?'satisfied':passed.length+unknown>=n||passed.length+failed<n?'insufficient-evidence':'unsatisfied','distinct-native-evidence',passed);}
 const children=r.children.map(run);const active=children.filter(c=>c.status!=='not-applicable');if(!active.length)return result('not-applicable','no-applicable-children',[],children);const n=r.kind==='at-least'?r.count:r.kind==='all'?active.length:1;const yes=active.filter(c=>c.status==='satisfied');const unknown=active.filter(c=>c.status==='insufficient-evidence').length;return result(yes.length>=n?'satisfied':yes.length+unknown>=n?'insufficient-evidence':'unsatisfied','group-threshold',yes.flatMap(c=>c.evidenceIds),children);
 }return run(root);
}
export function cumulative(rules:Rule[],evidence:Evidence[],levels:Readonly<Record<string,Level>>={}){if(rules.length!==4)throw Error('four levels required');const evaluations=rules.map(r=>evaluate(r,evidence,levels));let level=0;for(const e of evaluations){if(e.status!=='satisfied')break;level++;}return {level:level as Level,evaluations};}
