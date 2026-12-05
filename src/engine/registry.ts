import type { AnyModel } from "./model";
import { checkpointParadoxModel } from "./models/checkpoint-paradox";
import { expiringLeaseModel } from "./models/expiring-lease";
import { overloadedOutpostModel } from "./models/overloaded-outpost";

/** Allowlist of simulation models. Lab data can only name these. */
const MODELS: AnyModel[] = [overloadedOutpostModel, expiringLeaseModel, checkpointParadoxModel];

export function getModel(id: string, version: number): AnyModel {
  const model = MODELS.find((m) => m.id === id && m.version === version);
  if (!model) throw new Error(`unknown simulation model ${id}@${version}`);
  return model;
}
