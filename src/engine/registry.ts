import type { AnyModel } from "./model";
import { cacheCreekModel } from "./models/cache-creek";
import { checkpointParadoxModel } from "./models/checkpoint-paradox";
import { expiringLeaseModel } from "./models/expiring-lease";
import { halfOpenStampedeModel } from "./models/half-open-stampede";
import { lastItemModel } from "./models/last-item";
import { overloadedOutpostModel } from "./models/overloaded-outpost";
import { poisonedDispatchModel } from "./models/poisoned-dispatch";
import { posseStaysTogetherModel } from "./models/posse-stays-together";
import { retryStampedeModel } from "./models/retry-stampede";
import { silentOutpostModel } from "./models/silent-outpost";
import { phantomPostModel } from "./models/phantom-post";
import { serviceCallModel } from "./models/service-call";

/** Allowlist of simulation models. Lab data can only name these. */
const MODELS: AnyModel[] = [overloadedOutpostModel, expiringLeaseModel, checkpointParadoxModel, cacheCreekModel, lastItemModel, serviceCallModel, phantomPostModel, halfOpenStampedeModel, posseStaysTogetherModel, retryStampedeModel, poisonedDispatchModel, silentOutpostModel];

/** Every registered model, in registry order (tests and checks). */
export const registeredModels = (): readonly AnyModel[] => MODELS;

export function getModel(id: string, version: number): AnyModel {
  const model = MODELS.find((m) => m.id === id && m.version === version);
  if (!model) throw new Error(`unknown simulation model ${id}@${version}`);
  return model;
}
