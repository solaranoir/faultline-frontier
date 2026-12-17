import { competencyDefinitions, qualificationDefinitions, sealDefinitions, stampDefinitions } from "../../passport/definitions";
import type { Registry } from "../../passport/rules";

/** Every definition the passport evaluates. */
export const REGISTRY: Registry = {
  competencies: competencyDefinitions,
  qualifications: qualificationDefinitions,
  stamps: stampDefinitions,
  seals: sealDefinitions,
};
