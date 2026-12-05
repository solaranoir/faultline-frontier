import {z} from 'zod';
const id=z.string().min(1).max(128); const uint=z.number().int().min(0).max(4294967295);
const scalar=z.union([z.string().max(256),z.number().finite(),z.boolean()]);
export const Control=z.object({id,default:scalar,mutability:z.enum(['initial','runtime']),min:z.number().finite().optional(),max:z.number().finite().optional()}).strict();
export const Lab=z.object({id,version:uint,lessonSlug:id,modelId:id,modelVersion:uint,seed:uint,controls:z.array(Control).max(64),nodes:z.array(z.object({id,type:id}).strict()).max(30),edges:z.array(z.object({from:id,to:id}).strict()).max(200)}).strict();
export const Event=z.object({id,type:id,at:uint,priority:z.number().int(),sequence:uint,payload:z.record(z.string(),scalar)}).strict();
export const Command=z.object({ordinal:uint,at:uint,sequence:uint,type:z.enum(['inject','mitigate']),target:id,parameters:z.record(z.string(),scalar)}).strict();
export const Assertion=z.object({id,category:z.enum(['safety','liveness','performance']),outcome:z.enum(['passed','failed','inconclusive','not-evaluated']),evidence:z.array(id).max(25000)}).strict();
export const RecordSchema=z.object({schemaVersion:z.literal(1),engineVersion:id,labId:id,labVersion:uint,modelVersion:uint,prngVersion:id,seed:uint,configuration:z.record(z.string(),scalar),commands:z.array(Command).max(25000),events:z.array(Event).max(25000),metrics:z.record(z.string(),scalar),assertions:z.array(Assertion).max(100),finalState:z.record(z.string(),scalar),terminationReason:z.enum(['completed','cancelled','budget-exhausted','error'])}).strict();
// Production must add model-specific discriminated payloads, cross-field constraints,
// registry/version checks, command legality and pre-parse byte/depth limits.
