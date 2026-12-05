export type Status='satisfied'|'unsatisfied'|'insufficient-evidence'|'not-applicable';
export type Level=0|1|2|3|4;
export type Outcome={kind:'completion';completed:boolean}|{kind:'assessment';passed:boolean;score?:number}|{kind:'experiment';termination:'completed'|'cancelled'|'budget-exhausted'|'error';assertions:{id:string;outcome:'passed'|'failed'|'inconclusive'|'not-evaluated'}[]}|{kind:'reflection';text:string};
export type Evidence={id:string;schemaVersion:1;source:{kind:string;id:string;version?:string;attempt?:string};origin:'native'|'imported'|'reflection';verification:'recorded-completion'|'automated-assessment'|'experiment-replay'|'self-report';integrity:'validated'|'unverified'|'invalidated'|'unavailable';recordedAt:string;outcome:Outcome};
export type Predicate={sourceId:string;version?:string;verification:Evidence['verification'];outcome:'completion'|'assessment'|'experiment';assertionId?:string};
export type Rule={id:string;applicable?:boolean}&({kind:'all'|'any';children:Rule[]}|{kind:'at-least';count:number;children:Rule[]}|{kind:'evidence';predicate:Predicate;minDistinctRecords:number}|{kind:'competency';competencyId:string;minimumLevel:Level});
export type Evaluation={id:string;status:Status;reason:string;evidenceIds:string[];children:Evaluation[]};
export type Award={id:string;definitionId:string;version:number;digest:string;recordedAt:string;evidenceIds:string[];affected:boolean;origin:'native'|'imported'};
