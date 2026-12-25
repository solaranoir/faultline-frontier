import { trailHelpers, type LearningModule } from "./module-types";

/*
 * The full registry: every module with its content, imported eagerly. Tests
 * and tools use it; application code uses the catalog (./catalog) and loads
 * a module's content on demand (./bodies), so lesson content stays out of the
 * shared bundle (#405). ESLint keeps application code from importing this.
 */

import circuitBreakerRecoveryModule from "./modules/circuit-breaker-recovery";
import gracefulDegradationModule from "./modules/graceful-degradation";
import duplicateWritesModule from "./modules/duplicate-writes";
import taskgroupModule from "./modules/taskgroup";
import toThreadModule from "./modules/to-thread";
import contextVarsModule from "./modules/context-vars";
import missingSupplyCrateModule from "./modules/missing-supply-crate";
import silentRelayModule from "./modules/silent-relay";
import shipmentArrivedTwiceModule from "./modules/shipment-arrived-twice";
import fracturedWatchModule from "./modules/fractured-watch";
import badgeWithoutBloodlineModule from "./modules/badge-without-bloodline";
import yesterdaysWeatherModule from "./modules/yesterdays-weather";
import distributedSystemsFailureRecovery01Module from "./modules/distributed-systems-failure-recovery-01";
import requestDeadlinesModule from "./modules/request-deadlines";
import concurrencyLimitsModule from "./modules/concurrency-limits";
import readAfterWriteConsistencyModule from "./modules/read-after-write-consistency";
import faultInjectionModule from "./modules/fault-injection";
import deadlinesAndConcurrencyModule from "./modules/deadlines-and-concurrency";
import backpressureAndQueuesModule from "./modules/backpressure-and-queues";
import cancellationAndRollbackModule from "./modules/cancellation-and-rollback";
import exceptionGroupsModule from "./modules/exception-groups";
import asyncIteratorsModule from "./modules/async-iterators";
import backpressureAndFailuresModule from "./modules/backpressure-and-failures";
import optimisticConcurrencyModule from "./modules/optimistic-concurrency";
import distributedTracingModule from "./modules/distributed-tracing";
import serviceContractsModule from "./modules/service-contracts";
import dataclassesAndValueObjectsModule from "./modules/dataclasses-and-value-objects";
import configuredCallablesAndErrorsModule from "./modules/configured-callables-and-errors";
import serviceBoundariesModule from "./modules/service-boundaries";
import isolationAndInvariantsModule from "./modules/isolation-and-invariants";
import transactionalOutboxModule from "./modules/transactional-outbox";
import replaySafeConsumersModule from "./modules/replay-safe-consumers";
import singleDispatchModule from "./modules/single-dispatch";
import descriptorsModule from "./modules/descriptors";
import pytestFixturesModule from "./modules/pytest-fixtures";
import outboxAndReplaySafetyModule from "./modules/outbox-and-replay-safety";
import errorBudgetsModule from "./modules/error-budgets";
import queueTracingModule from "./modules/queue-tracing";
import sagasAndClockSkewModule from "./modules/sagas-and-clock-skew";
import clocksDisagreeModule from "./modules/clocks-disagree";
import findTheCounterexampleModule from "./modules/find-the-counterexample";
import preserveTheContractModule from "./modules/preserve-the-contract";
import dispatchManifestModule from "./modules/dispatch-manifest";
import replicationAndQuorumsModule from "./modules/replication-and-quorums";
import lateDispatchModule from "./modules/late-dispatch";
import oneTruthManyCopiesModule from "./modules/one-truth-many-copies";
import waitForTheSignalModule from "./modules/wait-for-the-signal";
import ghostsInTheRegistryModule from "./modules/ghosts-in-the-registry";
import oneContractModule from "./modules/one-contract";
import fifthOutpostModule from "./modules/fifth-outpost";
import missingDispatchesModule from "./modules/missing-dispatches";
import incompleteSignalModule from "./modules/incomplete-signal";
import closeEveryGateModule from "./modules/close-every-gate";
import yesterdaysCoordinatesModule from "./modules/yesterdays-coordinates";
import dataDistributionAndRepairModule from "./modules/data-distribution-and-repair";
import crowdedClaimModule from "./modules/crowded-claim";
import rebuildingTheBridgeModule from "./modules/rebuilding-the-bridge";
import termsOfEntryModule from "./modules/terms-of-entry";
import mutantInTheMachineModule from "./modules/mutant-in-the-machine";
import testingAssumptionsModule from "./modules/testing-assumptions";
import poisonMessagesAndSheddingModule from "./modules/poison-messages-and-shedding";
import retriesAndShutdownModule from "./modules/retries-and-shutdown";
import tailLatencyAndIsolationModule from "./modules/tail-latency-and-isolation";
import controllingDownstreamWorkModule from "./modules/controlling-downstream-work";
import recoveryStampedeModule from "./modules/recovery-stampede";
import lastItemModule from "./modules/last-item";
import expiringClaimModule from "./modules/expiring-claim";
import whatHappenedVsKnownModule from "./modules/what-happened-vs-known";
import vanishingCheckpointModule from "./modules/vanishing-checkpoint";
import cacheCreekModule from "./modules/cache-creek";
import overloadedOutpostModule from "./modules/overloaded-outpost";
import noisyNeighborModule from "./modules/noisy-neighbor";
import adaptiveLimitsModule from "./modules/adaptive-limits";
import phantomCommitModule from "./modules/phantom-commit";
import outOfOrderModule from "./modules/out-of-order";
import snapshotSmugglerModule from "./modules/snapshot-smuggler";
import greenDashboardModule from "./modules/green-dashboard";
import missingDispatchModule from "./modules/missing-dispatch";
import yesterdaysOrdersModule from "./modules/yesterdays-orders";
import twoVersionFrontierModule from "./modules/two-version-frontier";
import staleMarshalModule from "./modules/stale-marshal";

export { getLessonPath, getModuleActivities, type LearningModule } from "./module-types";

/**
 * The learning trail, in recommended order. The six core lessons come
 * first, then the six lessons decomposed from When Everything Works Until It
 * Doesn't and that lesson as their capstone (issue 287), then the four
 * lessons decomposed from Out of Time and its Last Dispatch lab (issue 325),
 * then the four lessons decomposed from Accepting Work Isn't Finishing It and
 * its Signal Processing Pipeline lab (issue 322), then the later splits
 * (issues 338, 329, 326 and 330) with their labs, then the remaining Daily
 * Engineering Brief labs in edition order, then the
 * Stale Marshal capstone.
 */
export const learningPath: readonly LearningModule[] = [
  circuitBreakerRecoveryModule,
  gracefulDegradationModule,
  duplicateWritesModule,
  taskgroupModule,
  toThreadModule,
  contextVarsModule,
  missingSupplyCrateModule,
  silentRelayModule,
  shipmentArrivedTwiceModule,
  fracturedWatchModule,
  badgeWithoutBloodlineModule,
  yesterdaysWeatherModule,
  distributedSystemsFailureRecovery01Module,
  requestDeadlinesModule,
  concurrencyLimitsModule,
  readAfterWriteConsistencyModule,
  faultInjectionModule,
  deadlinesAndConcurrencyModule,
  backpressureAndQueuesModule,
  cancellationAndRollbackModule,
  exceptionGroupsModule,
  asyncIteratorsModule,
  backpressureAndFailuresModule,
  optimisticConcurrencyModule,
  distributedTracingModule,
  serviceContractsModule,
  dataclassesAndValueObjectsModule,
  configuredCallablesAndErrorsModule,
  serviceBoundariesModule,
  isolationAndInvariantsModule,
  transactionalOutboxModule,
  replaySafeConsumersModule,
  singleDispatchModule,
  descriptorsModule,
  pytestFixturesModule,
  outboxAndReplaySafetyModule,
  errorBudgetsModule,
  queueTracingModule,
  greenDashboardModule,
  missingDispatchModule,
  yesterdaysOrdersModule,
  outOfOrderModule,
  clocksDisagreeModule,
  findTheCounterexampleModule,
  preserveTheContractModule,
  dispatchManifestModule,
  sagasAndClockSkewModule,
  replicationAndQuorumsModule,
  lateDispatchModule,
  oneTruthManyCopiesModule,
  waitForTheSignalModule,
  ghostsInTheRegistryModule,
  oneContractModule,
  fifthOutpostModule,
  missingDispatchesModule,
  incompleteSignalModule,
  closeEveryGateModule,
  yesterdaysCoordinatesModule,
  dataDistributionAndRepairModule,
  crowdedClaimModule,
  rebuildingTheBridgeModule,
  termsOfEntryModule,
  mutantInTheMachineModule,
  testingAssumptionsModule,
  poisonMessagesAndSheddingModule,
  retriesAndShutdownModule,
  tailLatencyAndIsolationModule,
  controllingDownstreamWorkModule,
  recoveryStampedeModule,
  lastItemModule,
  expiringClaimModule,
  whatHappenedVsKnownModule,
  vanishingCheckpointModule,
  cacheCreekModule,
  overloadedOutpostModule,
  noisyNeighborModule,
  adaptiveLimitsModule,
  phantomCommitModule,
  snapshotSmugglerModule,
  twoVersionFrontierModule,
  staleMarshalModule,
];

export const { learningModules, getLearningModule, getNextModule, getPreviousModule, getChallenge } =
  trailHelpers(learningPath);
