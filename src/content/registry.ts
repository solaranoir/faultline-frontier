import type { Lesson } from "../schemas/lesson";
import type { Simulation } from "../schemas/simulation";
import type { Quiz } from "../schemas/quiz";
import type { CodingChallenge } from "../schemas/coding-challenge";

import {
  circuitBreakerChallenge,
  circuitBreakerLesson,
} from "./lessons/circuit-breaker";
import { circuitBreakerSimulation } from "./simulations/circuit-breaker";
import { circuitBreakerQuiz } from "./quizzes/circuit-breaker";

import { gracefulDegradationLesson } from "./lessons/graceful-degradation";
import { gracefulDegradationSimulation } from "./simulations/graceful-degradation";
import { gracefulDegradationQuiz } from "./quizzes/graceful-degradation";

import { duplicateWritesLesson } from "./lessons/duplicate-writes";
import { duplicateWritesSimulation } from "./simulations/duplicate-writes";
import { duplicateWritesQuiz } from "./quizzes/duplicate-writes";

import { taskGroupLesson } from "./lessons/taskgroup";
import { taskGroupSimulation } from "./simulations/taskgroup";
import { taskGroupQuiz } from "./quizzes/taskgroup";

import { toThreadLesson } from "./lessons/to-thread";
import { toThreadSimulation } from "./simulations/to-thread";
import { toThreadQuiz } from "./quizzes/to-thread";
import { toThreadChallenge } from "./challenges/to-thread";

import { contextVarsLesson } from "./lessons/context-vars";
import { contextVarsSimulation } from "./simulations/context-vars";
import { contextVarsQuiz } from "./quizzes/context-vars";
import { contextVarsChallenge } from "./challenges/context-vars";

import { missingSupplyCrateLesson } from "./lessons/missing-supply-crate";
import { missingSupplyCrateSimulation } from "./simulations/missing-supply-crate";
import { missingSupplyCrateQuiz } from "./quizzes/missing-supply-crate";
import { missingSupplyCrateChallenge } from "./challenges/missing-supply-crate";

import { silentRelayLesson } from "./lessons/silent-relay";
import { silentRelaySimulation } from "./simulations/silent-relay";
import { silentRelayQuiz } from "./quizzes/silent-relay";
import { silentRelayChallenge } from "./challenges/silent-relay";

import { shipmentArrivedTwiceLesson } from "./lessons/shipment-arrived-twice";
import { shipmentArrivedTwiceSimulation } from "./simulations/shipment-arrived-twice";
import { shipmentArrivedTwiceQuiz } from "./quizzes/shipment-arrived-twice";
import { shipmentArrivedTwiceChallenge } from "./challenges/shipment-arrived-twice";

import { fracturedWatchLesson } from "./lessons/fractured-watch";
import { fracturedWatchSimulation } from "./simulations/fractured-watch";
import { fracturedWatchQuiz } from "./quizzes/fractured-watch";
import { fracturedWatchChallenge } from "./challenges/fractured-watch";

import { badgeWithoutBloodlineLesson } from "./lessons/badge-without-bloodline";
import { badgeWithoutBloodlineSimulation } from "./simulations/badge-without-bloodline";
import { badgeWithoutBloodlineQuiz } from "./quizzes/badge-without-bloodline";
import { badgeWithoutBloodlineChallenge } from "./challenges/badge-without-bloodline";

import { yesterdaysWeatherLesson } from "./lessons/yesterdays-weather";
import { yesterdaysWeatherSimulation } from "./simulations/yesterdays-weather";
import { yesterdaysWeatherQuiz } from "./quizzes/yesterdays-weather";
import { yesterdaysWeatherChallenge } from "./challenges/yesterdays-weather";

import { failureRecoveryLesson } from "./lessons/failure-recovery";
import { recoveryCoordinatorChallenge } from "./challenges/recovery-coordinator";
import { failureRecoverySimulation } from "./simulations/failure-recovery";
import { failureRecoveryQuiz } from "./quizzes/failure-recovery";

import { requestDeadlinesLesson } from "./lessons/request-deadlines";
import { requestDeadlinesSimulation } from "./simulations/request-deadlines";
import { requestDeadlinesQuiz } from "./quizzes/request-deadlines";
import { requestDeadlinesChallenge } from "./challenges/request-deadlines";
import { concurrencyLimitsLesson } from "./lessons/concurrency-limits";
import { concurrencyLimitsSimulation } from "./simulations/concurrency-limits";
import { concurrencyLimitsQuiz } from "./quizzes/concurrency-limits";
import { concurrencyLimitsChallenge } from "./challenges/concurrency-limits";
import { readAfterWriteConsistencyLesson } from "./lessons/read-after-write-consistency";
import { readAfterWriteConsistencySimulation } from "./simulations/read-after-write-consistency";
import { readAfterWriteConsistencyQuiz } from "./quizzes/read-after-write-consistency";
import { readAfterWriteChallenge } from "./challenges/read-after-write";
import { faultInjectionLesson } from "./lessons/fault-injection";
import { faultInjectionSimulation } from "./simulations/fault-injection";
import { faultInjectionQuiz } from "./quizzes/fault-injection";
import { faultInjectionChallenge } from "./challenges/fault-injection";
import { deadlinesAndConcurrencyLesson } from "./lessons/deadlines-and-concurrency";
import { deadlinesAndConcurrencySimulation } from "./simulations/deadlines-and-concurrency";
import { deadlinesAndConcurrencyQuiz } from "./quizzes/deadlines-and-concurrency";

import { backpressureAndQueuesLesson } from "./lessons/backpressure-and-queues";
import { backpressureAndQueuesSimulation } from "./simulations/backpressure-and-queues";
import { backpressureAndQueuesQuiz } from "./quizzes/backpressure-and-queues";
import { backpressureAndQueuesChallenge } from "./challenges/backpressure-and-queues";
import { cancellationAndRollbackLesson } from "./lessons/cancellation-and-rollback";
import { cancellationAndRollbackSimulation } from "./simulations/cancellation-and-rollback";
import { cancellationAndRollbackQuiz } from "./quizzes/cancellation-and-rollback";
import { cancellationAndRollbackChallenge } from "./challenges/cancellation-and-rollback";
import { exceptionGroupsLesson } from "./lessons/exception-groups";
import { exceptionGroupsSimulation } from "./simulations/exception-groups";
import { exceptionGroupsQuiz } from "./quizzes/exception-groups";
import { exceptionGroupsChallenge } from "./challenges/exception-groups";
import { asyncIteratorsLesson } from "./lessons/async-iterators";
import { asyncIteratorsSimulation } from "./simulations/async-iterators";
import { asyncIteratorsQuiz } from "./quizzes/async-iterators";
import { asyncIteratorsChallenge } from "./challenges/async-iterators";
import { backpressureAndFailuresLesson } from "./lessons/backpressure-and-failures";
import { backpressureAndFailuresSimulation } from "./simulations/backpressure-and-failures";
import { backpressureAndFailuresQuiz } from "./quizzes/backpressure-and-failures";

import { optimisticConcurrencyLesson } from "./lessons/optimistic-concurrency";
import { optimisticConcurrencySimulation } from "./simulations/optimistic-concurrency";
import { optimisticConcurrencyQuiz } from "./quizzes/optimistic-concurrency";
import { optimisticConcurrencyChallenge } from "./challenges/optimistic-concurrency";
import { distributedTracingLesson } from "./lessons/distributed-tracing";
import { distributedTracingSimulation } from "./simulations/distributed-tracing";
import { distributedTracingQuiz } from "./quizzes/distributed-tracing";
import { distributedTracingChallenge } from "./challenges/distributed-tracing";
import { serviceContractsLesson } from "./lessons/service-contracts";
import { serviceContractsSimulation } from "./simulations/service-contracts";
import { serviceContractsQuiz } from "./quizzes/service-contracts";
import { serviceContractsChallenge } from "./challenges/service-contracts";
import { dataclassesAndValueObjectsLesson } from "./lessons/dataclasses-and-value-objects";
import { dataclassesAndValueObjectsSimulation } from "./simulations/dataclasses-and-value-objects";
import { dataclassesAndValueObjectsQuiz } from "./quizzes/dataclasses-and-value-objects";
import { dataclassesAndValueObjectsChallenge } from "./challenges/dataclasses-and-value-objects";
import { configuredCallablesAndErrorsLesson } from "./lessons/configured-callables-and-errors";
import { configuredCallablesAndErrorsSimulation } from "./simulations/configured-callables-and-errors";
import { configuredCallablesAndErrorsQuiz } from "./quizzes/configured-callables-and-errors";
import { configuredCallablesAndErrorsChallenge } from "./challenges/configured-callables-and-errors";
import { serviceBoundariesLesson } from "./lessons/service-boundaries";
import { serviceBoundariesSimulation } from "./simulations/service-boundaries";
import { serviceBoundariesQuiz } from "./quizzes/service-boundaries";

import { isolationAndInvariantsLesson } from "./lessons/isolation-and-invariants";
import { isolationAndInvariantsSimulation } from "./simulations/isolation-and-invariants";
import { isolationAndInvariantsQuiz } from "./quizzes/isolation-and-invariants";
import { isolationAndInvariantsChallenge } from "./challenges/isolation-and-invariants";
import { transactionalOutboxLesson } from "./lessons/transactional-outbox";
import { transactionalOutboxSimulation } from "./simulations/transactional-outbox";
import { transactionalOutboxQuiz } from "./quizzes/transactional-outbox";
import { transactionalOutboxChallenge } from "./challenges/transactional-outbox";
import { replaySafeConsumersLesson } from "./lessons/replay-safe-consumers";
import { replaySafeConsumersSimulation } from "./simulations/replay-safe-consumers";
import { replaySafeConsumersQuiz } from "./quizzes/replay-safe-consumers";
import { replaySafeConsumersChallenge } from "./challenges/replay-safe-consumers";
import { singleDispatchLesson } from "./lessons/single-dispatch";
import { singleDispatchSimulation } from "./simulations/single-dispatch";
import { singleDispatchQuiz } from "./quizzes/single-dispatch";
import { singleDispatchChallenge } from "./challenges/single-dispatch";
import { descriptorsLesson } from "./lessons/descriptors";
import { descriptorsSimulation } from "./simulations/descriptors";
import { descriptorsQuiz } from "./quizzes/descriptors";
import { descriptorsChallenge } from "./challenges/descriptors";
import { pytestFixturesLesson } from "./lessons/pytest-fixtures";
import { pytestFixturesSimulation } from "./simulations/pytest-fixtures";
import { pytestFixturesQuiz } from "./quizzes/pytest-fixtures";
import { pytestFixturesChallenge } from "./challenges/pytest-fixtures";
import { outboxAndReplaySafetyLesson } from "./lessons/outbox-and-replay-safety";
import { outboxAndReplaySafetySimulation } from "./simulations/outbox-and-replay-safety";
import { outboxAndReplaySafetyQuiz } from "./quizzes/outbox-and-replay-safety";

import { sagasAndClockSkewLesson } from "./lessons/sagas-and-clock-skew";
import { sagasAndClockSkewSimulation } from "./simulations/sagas-and-clock-skew";
import { sagasAndClockSkewQuiz } from "./quizzes/sagas-and-clock-skew";

import { replicationAndQuorumsLesson } from "./lessons/replication-and-quorums";
import { replicationAndQuorumsSimulation } from "./simulations/replication-and-quorums";
import { replicationAndQuorumsQuiz } from "./quizzes/replication-and-quorums";

import { dataDistributionAndRepairLesson } from "./lessons/data-distribution-and-repair";
import { dataDistributionAndRepairSimulation } from "./simulations/data-distribution-and-repair";
import { dataDistributionAndRepairQuiz } from "./quizzes/data-distribution-and-repair";

import { testingAssumptionsLesson } from "./lessons/testing-assumptions";
import { testingAssumptionsSimulation } from "./simulations/testing-assumptions";
import { testingAssumptionsQuiz } from "./quizzes/testing-assumptions";

import { poisonMessagesAndSheddingLesson } from "./lessons/poison-messages-and-shedding";
import { poisonMessagesAndSheddingSimulation } from "./simulations/poison-messages-and-shedding";
import { poisonMessagesAndSheddingQuiz } from "./quizzes/poison-messages-and-shedding";

import { retriesAndShutdownLesson } from "./lessons/retries-and-shutdown";
import { retriesAndShutdownSimulation } from "./simulations/retries-and-shutdown";
import { retriesAndShutdownQuiz } from "./quizzes/retries-and-shutdown";

import { tailLatencyAndIsolationLesson } from "./lessons/tail-latency-and-isolation";
import { tailLatencyAndIsolationSimulation } from "./simulations/tail-latency-and-isolation";
import { tailLatencyAndIsolationQuiz } from "./quizzes/tail-latency-and-isolation";

import { controllingDownstreamWorkLesson } from "./lessons/controlling-downstream-work";
import { controllingDownstreamWorkSimulation } from "./simulations/controlling-downstream-work";
import { controllingDownstreamWorkQuiz } from "./quizzes/controlling-downstream-work";

import { recoveryStampedeLesson } from "./lessons/recovery-stampede";
import { recoveryStampedeSimulation } from "./simulations/recovery-stampede";
import { recoveryStampedeQuiz } from "./quizzes/recovery-stampede";
import { halfOpenStampedeChallenge } from "./challenges/half-open-stampede";

import { lastItemLesson } from "./lessons/last-item";
import { lastItemSimulation } from "./simulations/last-item";
import { lastItemQuiz } from "./quizzes/last-item";
import { lastItemChallenge } from "./challenges/last-item";

import { expiringClaimLesson } from "./lessons/expiring-claim";
import { expiringClaimSimulation } from "./simulations/expiring-claim";
import { expiringClaimQuiz } from "./quizzes/expiring-claim";
import { expiringClaimChallenge } from "./challenges/expiring-claim";

import { whatHappenedLesson } from "./lessons/what-happened-vs-known";
import { whatHappenedSimulation } from "./simulations/what-happened-vs-known";
import { whatHappenedQuiz } from "./quizzes/what-happened-vs-known";

import { vanishingCheckpointLesson } from "./lessons/vanishing-checkpoint";
import { vanishingCheckpointSimulation } from "./simulations/vanishing-checkpoint";
import { vanishingCheckpointQuiz } from "./quizzes/vanishing-checkpoint";
import { vanishingCheckpointChallenge } from "./challenges/vanishing-checkpoint";

import { cacheCreekLesson } from "./lessons/cache-creek";
import { cacheCreekSimulation } from "./simulations/cache-creek";
import { cacheCreekQuiz } from "./quizzes/cache-creek";
import { cacheCreekChallenge } from "./challenges/cache-creek";

import { overloadedOutpostLesson } from "./lessons/overloaded-outpost";
import { overloadedOutpostSimulation } from "./simulations/overloaded-outpost";
import { overloadedOutpostQuiz } from "./quizzes/overloaded-outpost";
import { overloadedOutpostChallenge } from "./challenges/overloaded-outpost";

import { noisyNeighborLesson } from "./lessons/noisy-neighbor";
import { noisyNeighborSimulation } from "./simulations/noisy-neighbor";
import { noisyNeighborQuiz } from "./quizzes/noisy-neighbor";
import { noisyNeighborChallenge } from "./challenges/noisy-neighbor";

import { adaptiveLimitsLesson } from "./lessons/adaptive-limits";
import { adaptiveLimitsSimulation } from "./simulations/adaptive-limits";
import { adaptiveLimitsQuiz } from "./quizzes/adaptive-limits";
import { adaptiveClientChallenge } from "./challenges/adaptive-client";

import { phantomCommitLesson } from "./lessons/phantom-commit";
import { phantomCommitSimulation } from "./simulations/phantom-commit";
import { phantomCommitQuiz } from "./quizzes/phantom-commit";
import { phantomCommitChallenge } from "./challenges/phantom-commit";

import { outOfOrderLesson } from "./lessons/out-of-order";
import { outOfOrderSimulation } from "./simulations/out-of-order";
import { outOfOrderQuiz } from "./quizzes/out-of-order";
import { outOfOrderChallenge } from "./challenges/out-of-order";

import { snapshotSmugglerLesson } from "./lessons/snapshot-smuggler";
import { snapshotSmugglerSimulation } from "./simulations/snapshot-smuggler";
import { snapshotSmugglerQuiz } from "./quizzes/snapshot-smuggler";
import { snapshotSmugglerChallenge } from "./challenges/snapshot-smuggler";

import { greenDashboardLesson } from "./lessons/green-dashboard";
import { greenDashboardSimulation } from "./simulations/green-dashboard";
import { greenDashboardQuiz } from "./quizzes/green-dashboard";
import { greenDashboardChallenge } from "./challenges/green-dashboard";

import { twoVersionLesson } from "./lessons/two-version-frontier";
import { twoVersionSimulation } from "./simulations/two-version-frontier";
import { twoVersionQuiz } from "./quizzes/two-version-frontier";
import { twoVersionChallenge } from "./challenges/two-version-frontier";

import { staleMarshalLesson } from "./lessons/stale-marshal";
import { staleMarshalSimulation } from "./simulations/stale-marshal";
import { staleMarshalQuiz } from "./quizzes/stale-marshal";
import { staleMarshalChallenge } from "./challenges/stale-marshal";

import { warmupDedupeChallenge } from "./challenges/warmup-dedupe";
import { lastDispatchChallenge } from "./challenges/last-dispatch";
import { signalPipelineChallenge } from "./challenges/signal-pipeline";
import { observationCorrectionsChallenge } from "./challenges/observation-corrections";
import { observationRelayChallenge } from "./challenges/observation-relay";

export type LearningModule = {
  lesson: Lesson;
  simulation?: Simulation;
  quiz?: Quiz;
  challenge?: CodingChallenge;
};

/**
 * The learning trail, in recommended order. The six core lessons come
 * first, then the six lessons decomposed from When Everything Works Until It
 * Doesn't and that lesson as their capstone (issue 287), then the four
 * lessons decomposed from Out of Time and its Last Dispatch lab (issue 325),
 * then the four lessons decomposed from Accepting Work Isn't Finishing It and
 * its Signal Processing Pipeline lab (issue 322), then the remaining Daily
 * Engineering Brief labs in edition order, then the
 * Stale Marshal capstone.
 */
export const learningPath: readonly LearningModule[] = [
  {
    lesson: circuitBreakerLesson,
    simulation: circuitBreakerSimulation,
    quiz: circuitBreakerQuiz,
    challenge: circuitBreakerChallenge,
  },
  {
    lesson: gracefulDegradationLesson,
    simulation: gracefulDegradationSimulation,
    quiz: gracefulDegradationQuiz,
  },
  {
    lesson: duplicateWritesLesson,
    simulation: duplicateWritesSimulation,
    quiz: duplicateWritesQuiz,
    challenge: warmupDedupeChallenge,
  },
  {
    lesson: taskGroupLesson,
    simulation: taskGroupSimulation,
    quiz: taskGroupQuiz,
  },
  {
    lesson: toThreadLesson,
    simulation: toThreadSimulation,
    quiz: toThreadQuiz,
    challenge: toThreadChallenge,
  },
  {
    lesson: contextVarsLesson,
    simulation: contextVarsSimulation,
    quiz: contextVarsQuiz,
    challenge: contextVarsChallenge,
  },
  {
    lesson: missingSupplyCrateLesson,
    simulation: missingSupplyCrateSimulation,
    quiz: missingSupplyCrateQuiz,
    challenge: missingSupplyCrateChallenge,
  },
  {
    lesson: silentRelayLesson,
    simulation: silentRelaySimulation,
    quiz: silentRelayQuiz,
    challenge: silentRelayChallenge,
  },
  {
    lesson: shipmentArrivedTwiceLesson,
    simulation: shipmentArrivedTwiceSimulation,
    quiz: shipmentArrivedTwiceQuiz,
    challenge: shipmentArrivedTwiceChallenge,
  },
  {
    lesson: fracturedWatchLesson,
    simulation: fracturedWatchSimulation,
    quiz: fracturedWatchQuiz,
    challenge: fracturedWatchChallenge,
  },
  {
    lesson: badgeWithoutBloodlineLesson,
    simulation: badgeWithoutBloodlineSimulation,
    quiz: badgeWithoutBloodlineQuiz,
    challenge: badgeWithoutBloodlineChallenge,
  },
  {
    lesson: yesterdaysWeatherLesson,
    simulation: yesterdaysWeatherSimulation,
    quiz: yesterdaysWeatherQuiz,
    challenge: yesterdaysWeatherChallenge,
  },
  {
    lesson: failureRecoveryLesson,
    simulation: failureRecoverySimulation,
    quiz: failureRecoveryQuiz,
    challenge: recoveryCoordinatorChallenge,
  },
  {
    lesson: requestDeadlinesLesson,
    simulation: requestDeadlinesSimulation,
    quiz: requestDeadlinesQuiz,
    challenge: requestDeadlinesChallenge,
  },
  {
    lesson: concurrencyLimitsLesson,
    simulation: concurrencyLimitsSimulation,
    quiz: concurrencyLimitsQuiz,
    challenge: concurrencyLimitsChallenge,
  },
  {
    lesson: readAfterWriteConsistencyLesson,
    simulation: readAfterWriteConsistencySimulation,
    quiz: readAfterWriteConsistencyQuiz,
    challenge: readAfterWriteChallenge,
  },
  {
    lesson: faultInjectionLesson,
    simulation: faultInjectionSimulation,
    quiz: faultInjectionQuiz,
    challenge: faultInjectionChallenge,
  },
  {
    lesson: deadlinesAndConcurrencyLesson,
    simulation: deadlinesAndConcurrencySimulation,
    quiz: deadlinesAndConcurrencyQuiz,
    challenge: lastDispatchChallenge,
  },
  {
    lesson: backpressureAndQueuesLesson,
    simulation: backpressureAndQueuesSimulation,
    quiz: backpressureAndQueuesQuiz,
    challenge: backpressureAndQueuesChallenge,
  },
  {
    lesson: cancellationAndRollbackLesson,
    simulation: cancellationAndRollbackSimulation,
    quiz: cancellationAndRollbackQuiz,
    challenge: cancellationAndRollbackChallenge,
  },
  {
    lesson: exceptionGroupsLesson,
    simulation: exceptionGroupsSimulation,
    quiz: exceptionGroupsQuiz,
    challenge: exceptionGroupsChallenge,
  },
  {
    lesson: asyncIteratorsLesson,
    simulation: asyncIteratorsSimulation,
    quiz: asyncIteratorsQuiz,
    challenge: asyncIteratorsChallenge,
  },
  {
    lesson: backpressureAndFailuresLesson,
    simulation: backpressureAndFailuresSimulation,
    quiz: backpressureAndFailuresQuiz,
    challenge: signalPipelineChallenge,
  },
  {
    lesson: optimisticConcurrencyLesson,
    simulation: optimisticConcurrencySimulation,
    quiz: optimisticConcurrencyQuiz,
    challenge: optimisticConcurrencyChallenge,
  },
  {
    lesson: distributedTracingLesson,
    simulation: distributedTracingSimulation,
    quiz: distributedTracingQuiz,
    challenge: distributedTracingChallenge,
  },
  {
    lesson: serviceContractsLesson,
    simulation: serviceContractsSimulation,
    quiz: serviceContractsQuiz,
    challenge: serviceContractsChallenge,
  },
  {
    lesson: dataclassesAndValueObjectsLesson,
    simulation: dataclassesAndValueObjectsSimulation,
    quiz: dataclassesAndValueObjectsQuiz,
    challenge: dataclassesAndValueObjectsChallenge,
  },
  {
    lesson: configuredCallablesAndErrorsLesson,
    simulation: configuredCallablesAndErrorsSimulation,
    quiz: configuredCallablesAndErrorsQuiz,
    challenge: configuredCallablesAndErrorsChallenge,
  },
  {
    lesson: serviceBoundariesLesson,
    simulation: serviceBoundariesSimulation,
    quiz: serviceBoundariesQuiz,
    challenge: observationCorrectionsChallenge,
  },
  {
    lesson: isolationAndInvariantsLesson,
    simulation: isolationAndInvariantsSimulation,
    quiz: isolationAndInvariantsQuiz,
    challenge: isolationAndInvariantsChallenge,
  },
  {
    lesson: transactionalOutboxLesson,
    simulation: transactionalOutboxSimulation,
    quiz: transactionalOutboxQuiz,
    challenge: transactionalOutboxChallenge,
  },
  {
    lesson: replaySafeConsumersLesson,
    simulation: replaySafeConsumersSimulation,
    quiz: replaySafeConsumersQuiz,
    challenge: replaySafeConsumersChallenge,
  },
  {
    lesson: singleDispatchLesson,
    simulation: singleDispatchSimulation,
    quiz: singleDispatchQuiz,
    challenge: singleDispatchChallenge,
  },
  {
    lesson: descriptorsLesson,
    simulation: descriptorsSimulation,
    quiz: descriptorsQuiz,
    challenge: descriptorsChallenge,
  },
  {
    lesson: pytestFixturesLesson,
    simulation: pytestFixturesSimulation,
    quiz: pytestFixturesQuiz,
    challenge: pytestFixturesChallenge,
  },
  {
    lesson: outboxAndReplaySafetyLesson,
    simulation: outboxAndReplaySafetySimulation,
    quiz: outboxAndReplaySafetyQuiz,
    challenge: observationRelayChallenge,
  },
  {
    lesson: sagasAndClockSkewLesson,
    simulation: sagasAndClockSkewSimulation,
    quiz: sagasAndClockSkewQuiz,
  },
  {
    lesson: replicationAndQuorumsLesson,
    simulation: replicationAndQuorumsSimulation,
    quiz: replicationAndQuorumsQuiz,
  },
  {
    lesson: dataDistributionAndRepairLesson,
    simulation: dataDistributionAndRepairSimulation,
    quiz: dataDistributionAndRepairQuiz,
  },
  {
    lesson: testingAssumptionsLesson,
    simulation: testingAssumptionsSimulation,
    quiz: testingAssumptionsQuiz,
  },
  {
    lesson: poisonMessagesAndSheddingLesson,
    simulation: poisonMessagesAndSheddingSimulation,
    quiz: poisonMessagesAndSheddingQuiz,
  },
  {
    lesson: retriesAndShutdownLesson,
    simulation: retriesAndShutdownSimulation,
    quiz: retriesAndShutdownQuiz,
  },
  {
    lesson: tailLatencyAndIsolationLesson,
    simulation: tailLatencyAndIsolationSimulation,
    quiz: tailLatencyAndIsolationQuiz,
  },
  {
    lesson: controllingDownstreamWorkLesson,
    simulation: controllingDownstreamWorkSimulation,
    quiz: controllingDownstreamWorkQuiz,
  },
  {
    lesson: recoveryStampedeLesson,
    simulation: recoveryStampedeSimulation,
    quiz: recoveryStampedeQuiz,
    challenge: halfOpenStampedeChallenge,
  },
  {
    lesson: lastItemLesson,
    simulation: lastItemSimulation,
    quiz: lastItemQuiz,
    challenge: lastItemChallenge,
  },
  {
    lesson: expiringClaimLesson,
    simulation: expiringClaimSimulation,
    quiz: expiringClaimQuiz,
    challenge: expiringClaimChallenge,
  },
  {
    lesson: whatHappenedLesson,
    simulation: whatHappenedSimulation,
    quiz: whatHappenedQuiz,
  },
  {
    lesson: vanishingCheckpointLesson,
    simulation: vanishingCheckpointSimulation,
    quiz: vanishingCheckpointQuiz,
    challenge: vanishingCheckpointChallenge,
  },
  {
    lesson: cacheCreekLesson,
    simulation: cacheCreekSimulation,
    quiz: cacheCreekQuiz,
    challenge: cacheCreekChallenge,
  },
  {
    lesson: overloadedOutpostLesson,
    simulation: overloadedOutpostSimulation,
    quiz: overloadedOutpostQuiz,
    challenge: overloadedOutpostChallenge,
  },
  {
    lesson: noisyNeighborLesson,
    simulation: noisyNeighborSimulation,
    quiz: noisyNeighborQuiz,
    challenge: noisyNeighborChallenge,
  },
  {
    lesson: adaptiveLimitsLesson,
    simulation: adaptiveLimitsSimulation,
    quiz: adaptiveLimitsQuiz,
    challenge: adaptiveClientChallenge,
  },
  {
    lesson: phantomCommitLesson,
    simulation: phantomCommitSimulation,
    quiz: phantomCommitQuiz,
    challenge: phantomCommitChallenge,
  },
  {
    lesson: outOfOrderLesson,
    simulation: outOfOrderSimulation,
    quiz: outOfOrderQuiz,
    challenge: outOfOrderChallenge,
  },
  {
    lesson: snapshotSmugglerLesson,
    simulation: snapshotSmugglerSimulation,
    quiz: snapshotSmugglerQuiz,
    challenge: snapshotSmugglerChallenge,
  },
  {
    lesson: greenDashboardLesson,
    simulation: greenDashboardSimulation,
    quiz: greenDashboardQuiz,
    challenge: greenDashboardChallenge,
  },
  {
    lesson: twoVersionLesson,
    simulation: twoVersionSimulation,
    quiz: twoVersionQuiz,
    challenge: twoVersionChallenge,
  },
  {
    lesson: staleMarshalLesson,
    simulation: staleMarshalSimulation,
    quiz: staleMarshalQuiz,
    challenge: staleMarshalChallenge,
  },
];

export const learningModules: Record<string, LearningModule> =
  Object.fromEntries(
    learningPath.map((module) => [module.lesson.slug, module]),
  );

export function getLearningModule(slug: string): LearningModule | undefined {
  return Object.hasOwn(learningModules, slug)
    ? learningModules[slug]
    : undefined;
}

export function getNextModule(slug: string): LearningModule | undefined {
  const index = learningPath.findIndex((module) => module.lesson.slug === slug);

  return index === -1 ? undefined : learningPath[index + 1];
}

/** The lesson before this one in trail order, or undefined for the first (#99). */
export function getPreviousModule(slug: string): LearningModule | undefined {
  const index = learningPath.findIndex((module) => module.lesson.slug === slug);
  return index > 0 ? learningPath[index - 1] : undefined;
}

export function getChallenge(challengeId: string): CodingChallenge | undefined {
  return learningPath.find((module) => module.challenge?.id === challengeId)
    ?.challenge;
}

export function getLessonPath(slug: string): string {
  return `/lessons/${encodeURIComponent(slug)}`;
}

/**
 * Which activities count toward a module's completion. An optional
 * challenge (the warm-ups) is still offered on the page, but not counted.
 */
export function getModuleActivities(module: LearningModule) {
  return {
    hasSimulation: Boolean(module.simulation),
    hasQuiz: Boolean(module.quiz),
    hasChallenge: Boolean(module.challenge && !module.challenge.optional),
  };
}
