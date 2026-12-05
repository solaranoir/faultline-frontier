import {z} from 'zod';
const id=z.string().min(1); const base=z.object({id,territoryId:id});
export const NodeSchema=z.discriminatedUnion('kind',[
 base.extend({kind:z.literal('concept'),conceptId:id}).strict(),
 base.extend({kind:z.literal('mission'),lessonId:id}).strict(),
 base.extend({kind:z.literal('lab'),labId:id}).strict()]);
export const RelationshipSchema=z.enum(['recommended-prerequisite','related','mitigates','contrasts','applied-in','extends']);
export const EdgeSchema=z.object({id,from:id,to:id,relationship:RelationshipSchema,explanation:z.string().trim().min(1),evidenceLessonIds:z.array(id).min(1)}).strict();
export const GraphSchema=z.object({nodes:z.array(NodeSchema),edges:z.array(EdgeSchema)}).strict();
export const PlacementSchema=z.object({nodeId:id,mapId:id,x:z.number().min(0).max(1),y:z.number().min(0).max(1),labelAnchor:z.enum(['left','right','top','bottom']),minDetailLevel:z.enum(['overview','territory'])}).strict();
export const ExpeditionSchema=z.object({id,title:id,description:id,learningObjectives:z.array(id).min(1),destinations:z.array(z.object({nodeId:id,rationale:id,optional:z.boolean()}).strict()).min(1)}).strict();
export const ConceptSchema=z.object({id,title:id,definition:id}).strict();
