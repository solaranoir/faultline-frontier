"""Server-side challenge definitions: the authoritative tests, points, and limits.

The frontend's copy of each challenge (src/content/challenges) is display-only.
contract/challenges.json is generated from here and checked against the frontend.
"""

from dataclasses import dataclass
from pathlib import Path
from typing import Literal

CHALLENGES_DIR = Path(__file__).parent


@dataclass(frozen=True)
class ChallengeTest:
    test_id: str
    visibility: Literal["public", "hidden"]
    points: int


@dataclass(frozen=True)
class ChallengeDefinition:
    id: str
    python_version: str
    time_limit_seconds: int
    memory_limit_mb: int
    tests: tuple[ChallengeTest, ...]
    test_module: Path
    starter_code: str

    @property
    def points_possible(self) -> int:
        return sum(test.points for test in self.tests)


def _module(name: str) -> Path:
    return CHALLENGES_DIR / f"tests_{name}.py"


def _starter(name: str) -> str:
    return (CHALLENGES_DIR / f"starter_{name}.py").read_text(encoding="utf-8")


CHALLENGES: dict[str, ChallengeDefinition] = {
    challenge.id: challenge
    for challenge in (
        ChallengeDefinition(
            id="challenge-circuit-breaker",
            python_version="3.12",
            time_limit_seconds=5,
            memory_limit_mb=128,
            tests=(
                ChallengeTest("circuit_breaker_threshold", "public", 10),
                ChallengeTest("circuit_breaker_stays_closed", "public", 10),
                ChallengeTest("circuit_breaker_success_resets", "public", 10),
                ChallengeTest("circuit_breaker_custom_threshold", "hidden", 10),
            ),
            test_module=_module("circuit_breaker"),
            starter_code=_starter("circuit_breaker"),
        ),
        ChallengeDefinition(
            id="challenge-stale-marshal",
            python_version="3.12",
            time_limit_seconds=5,
            memory_limit_mb=128,
            tests=(
                ChallengeTest("fenced_store_initial_write", "public", 10),
                ChallengeTest("fenced_store_reject_stale", "public", 20),
                ChallengeTest("fenced_store_equal_token", "public", 10),
                ChallengeTest("fenced_store_independent_keys", "public", 10),
                ChallengeTest("fenced_store_concurrent_writes", "hidden", 30),
                ChallengeTest("fenced_store_missing_key", "public", 10),
            ),
            test_module=_module("stale_marshal"),
            starter_code=_starter("stale_marshal"),
        ),
        ChallengeDefinition(
            id="challenge-half-open-stampede",
            python_version="3.12",
            time_limit_seconds=5,
            memory_limit_mb=128,
            tests=(
                ChallengeTest("half_open_opens_after_threshold", "public", 10),
                ChallengeTest("half_open_success_resets_count", "public", 10),
                ChallengeTest("half_open_rejects_while_open", "public", 10),
                ChallengeTest("half_open_probe_success_closes", "public", 15),
                ChallengeTest("half_open_probe_failure_reopens", "public", 15),
                ChallengeTest("half_open_single_probe_under_concurrency", "public", 20),
                ChallengeTest("half_open_stampede_after_failed_probe", "hidden", 20),
            ),
            test_module=_module("half_open_stampede"),
            starter_code=_starter("half_open_stampede"),
        ),
        ChallengeDefinition(
            id="challenge-last-item",
            python_version="3.12",
            time_limit_seconds=10,
            memory_limit_mb=128,
            tests=(
                ChallengeTest("last_item_one_winner", "public", 25),
                ChallengeTest("last_item_out_of_stock", "public", 10),
                ChallengeTest("last_item_idempotent_retry", "public", 15),
                ChallengeTest("last_item_failure_before_commit", "public", 15),
                ChallengeTest("last_item_release_once", "public", 15),
                ChallengeTest("last_item_concurrent_retries_and_releases", "hidden", 20),
            ),
            test_module=_module("last_item"),
            starter_code=_starter("last_item"),
        ),
        ChallengeDefinition(
            id="challenge-expiring-claim",
            python_version="3.12",
            time_limit_seconds=5,
            memory_limit_mb=128,
            tests=(
                ChallengeTest("expiring_claim_timeline", "public", 20),
                ChallengeTest("expiring_claim_boundary", "public", 15),
                ChallengeTest("expiring_claim_renewal", "public", 15),
                ChallengeTest("expiring_claim_release", "public", 10),
                ChallengeTest("expiring_claim_concurrent_acquire", "public", 20),
                ChallengeTest("expiring_claim_tokens_never_reused", "hidden", 20),
            ),
            test_module=_module("expiring_claim"),
            starter_code=_starter("expiring_claim"),
        ),
        ChallengeDefinition(
            id="challenge-vanishing-checkpoint",
            python_version="3.12",
            time_limit_seconds=10,
            memory_limit_mb=128,
            tests=(
                ChallengeTest("vanishing_checkpoint_normal_run", "public", 15),
                ChallengeTest("vanishing_checkpoint_crash_after_event_6", "public", 20),
                ChallengeTest("vanishing_checkpoint_crash_before_checkpoint", "public", 20),
                ChallengeTest("vanishing_checkpoint_crash_before_commit", "public", 15),
                ChallengeTest("vanishing_checkpoint_invalid_event_quarantined", "public", 10),
                ChallengeTest("vanishing_checkpoint_every_crash_point", "hidden", 20),
            ),
            test_module=_module("vanishing_checkpoint"),
            starter_code=_starter("vanishing_checkpoint"),
        ),
        ChallengeDefinition(
            id="challenge-cache-creek",
            python_version="3.12",
            time_limit_seconds=10,
            memory_limit_mb=128,
            tests=(
                ChallengeTest("cache_creek_coalesce_100", "public", 15),
                ChallengeTest("cache_creek_distinct_keys_concurrent", "public", 10),
                ChallengeTest("cache_creek_failure_not_cached", "public", 15),
                ChallengeTest("cache_creek_cancel_one_caller", "public", 15),
                ChallengeTest("cache_creek_ttl_with_jitter", "public", 20),
                ChallengeTest("cache_creek_upstream_cap", "hidden", 25),
            ),
            test_module=_module("cache_creek"),
            starter_code=_starter("cache_creek"),
        ),
        ChallengeDefinition(
            id="challenge-overloaded-outpost",
            python_version="3.12",
            time_limit_seconds=10,
            memory_limit_mb=128,
            tests=(
                ChallengeTest("overloaded_outpost_accepts_and_processes", "public", 10),
                ChallengeTest("overloaded_outpost_rejects_when_full", "public", 20),
                ChallengeTest("overloaded_outpost_concurrency_limit", "public", 15),
                ChallengeTest("overloaded_outpost_timeouts_and_failures", "public", 20),
                ChallengeTest("overloaded_outpost_graceful_shutdown", "public", 15),
                ChallengeTest("overloaded_outpost_queue_age", "hidden", 20),
            ),
            test_module=_module("overloaded_outpost"),
            starter_code=_starter("overloaded_outpost"),
        ),
        ChallengeDefinition(
            id="challenge-noisy-neighbor",
            python_version="3.12",
            time_limit_seconds=10,
            memory_limit_mb=128,
            tests=(
                ChallengeTest("noisy_neighbor_single_tenant_fifo", "public", 10),
                ChallengeTest("noisy_neighbor_round_robin", "public", 15),
                ChallengeTest("noisy_neighbor_does_not_starve", "public", 15),
                ChallengeTest("noisy_neighbor_leaves_and_reenters", "public", 20),
                ChallengeTest("noisy_neighbor_per_tenant_limit", "public", 20),
                ChallengeTest("noisy_neighbor_random_workloads", "hidden", 20),
            ),
            test_module=_module("noisy_neighbor"),
            starter_code=_starter("noisy_neighbor"),
        ),
        ChallengeDefinition(
            id="challenge-adaptive-client",
            python_version="3.12",
            time_limit_seconds=10,
            memory_limit_mb=128,
            tests=(
                ChallengeTest("adaptive_client_healthy_increases", "public", 10),
                ChallengeTest("adaptive_client_timeout_decreases", "public", 20),
                ChallengeTest("adaptive_client_floor_and_ceiling", "public", 15),
                ChallengeTest("adaptive_client_cancel_releases", "public", 15),
                ChallengeTest("adaptive_client_respects_limit", "public", 20),
                ChallengeTest("adaptive_client_lowered_limit", "hidden", 20),
            ),
            test_module=_module("adaptive_client"),
            starter_code=_starter("adaptive_client"),
        ),
        ChallengeDefinition(
            id="challenge-phantom-commit",
            python_version="3.12",
            time_limit_seconds=10,
            memory_limit_mb=128,
            tests=(
                ChallengeTest("phantom_commit_one_order", "public", 15),
                ChallengeTest("phantom_commit_lost_response_discoverable", "public", 15),
                ChallengeTest("phantom_commit_key_reuse_rejected", "public", 20),
                ChallengeTest("phantom_commit_failure_before_commit", "public", 15),
                ChallengeTest("phantom_commit_outbox_in_transaction", "public", 15),
                ChallengeTest("phantom_commit_concurrent_retries", "hidden", 20),
            ),
            test_module=_module("phantom_commit"),
            starter_code=_starter("phantom_commit"),
        ),
        ChallengeDefinition(
            id="challenge-out-of-order",
            python_version="3.12",
            time_limit_seconds=10,
            memory_limit_mb=128,
            tests=(
                ChallengeTest("out_of_order_brief_events", "public", 15),
                ChallengeTest("out_of_order_duplicate_delivery", "public", 15),
                ChallengeTest("out_of_order_failure_before_commit", "public", 15),
                ChallengeTest("out_of_order_poison_messages", "public", 20),
                ChallengeTest("out_of_order_equal_versions_and_entities", "public", 15),
                ChallengeTest("out_of_order_concurrent_deliveries", "hidden", 20),
            ),
            test_module=_module("out_of_order"),
            starter_code=_starter("out_of_order"),
        ),
        ChallengeDefinition(
            id="challenge-snapshot-smuggler",
            python_version="3.12",
            time_limit_seconds=10,
            memory_limit_mb=128,
            tests=(
                ChallengeTest("snapshot_smuggler_brief_events", "public", 15),
                ChallengeTest("snapshot_smuggler_stream_before_snapshot", "public", 15),
                ChallengeTest("snapshot_smuggler_deletes", "public", 20),
                ChallengeTest("snapshot_smuggler_shuffled_delivery", "public", 15),
                ChallengeTest("snapshot_smuggler_conflict_retry", "public", 15),
                ChallengeTest("snapshot_smuggler_concurrent_updates", "hidden", 20),
            ),
            test_module=_module("snapshot_smuggler"),
            starter_code=_starter("snapshot_smuggler"),
        ),
        ChallengeDefinition(
            id="challenge-green-dashboard",
            python_version="3.12",
            time_limit_seconds=10,
            memory_limit_mb=128,
            tests=(
                ChallengeTest("green_dashboard_brief_dataset", "public", 15),
                ChallengeTest("green_dashboard_edge_cases", "public", 15),
                ChallengeTest("green_dashboard_percentile_boundaries", "public", 15),
                ChallengeTest("green_dashboard_open_loop", "public", 20),
                ChallengeTest("green_dashboard_burn_rate", "public", 15),
                ChallengeTest("green_dashboard_randomized", "hidden", 20),
            ),
            test_module=_module("green_dashboard"),
            starter_code=_starter("green_dashboard"),
        ),
        ChallengeDefinition(
            id="challenge-two-version",
            python_version="3.12",
            time_limit_seconds=10,
            memory_limit_mb=128,
            tests=(
                ChallengeTest("two_version_both_versions", "public", 15),
                ChallengeTest("two_version_unsupported_versions", "public", 15),
                ChallengeTest("two_version_missing_and_invalid_fields", "public", 15),
                ChallengeTest("two_version_conflicting_identifiers", "public", 20),
                ChallengeTest("two_version_replay", "public", 15),
                ChallengeTest("two_version_randomized", "hidden", 20),
            ),
            test_module=_module("two_version"),
            starter_code=_starter("two_version"),
        ),
        # Practical work for the runtime and tracing concepts (#188).
        ChallengeDefinition(
            id="challenge-to-thread",
            python_version="3.12",
            time_limit_seconds=10,
            memory_limit_mb=128,
            tests=(
                ChallengeTest("to_thread_returns_result", "public", 15),
                ChallengeTest("to_thread_loop_stays_responsive", "public", 25),
                ChallengeTest("to_thread_errors_propagate", "public", 15),
                ChallengeTest("to_thread_runs_in_parallel_within_limit", "public", 20),
                ChallengeTest("to_thread_cancel_keeps_the_bound", "hidden", 25),
            ),
            test_module=_module("to_thread"),
            starter_code=_starter("to_thread"),
        ),
        ChallengeDefinition(
            id="challenge-context-vars",
            python_version="3.12",
            time_limit_seconds=5,
            memory_limit_mb=128,
            tests=(
                ChallengeTest("context_vars_logs_carry_request_id", "public", 15),
                ChallengeTest("context_vars_generates_id_when_missing", "public", 10),
                ChallengeTest("context_vars_concurrent_requests_isolated", "public", 25),
                ChallengeTest("context_vars_reset_after_request", "public", 10),
                ChallengeTest("context_vars_outgoing_headers", "public", 15),
                ChallengeTest("context_vars_queue_hop", "hidden", 25),
            ),
            test_module=_module("context_vars"),
            starter_code=_starter("context_vars"),
        ),
        # Greenhorn warm-ups (#136): about ten minutes each.
        ChallengeDefinition(
            id="challenge-warmup-dedupe",
            python_version="3.12",
            time_limit_seconds=5,
            memory_limit_mb=128,
            tests=(
                ChallengeTest("warmup_dedupe_retry_returns_original", "public", 25),
                ChallengeTest("warmup_dedupe_independent_keys", "public", 15),
                ChallengeTest("warmup_dedupe_key_reuse_rejected", "public", 20),
                ChallengeTest("warmup_dedupe_failure_not_remembered", "public", 20),
                ChallengeTest("warmup_dedupe_concurrent_retries", "hidden", 20),
            ),
            test_module=_module("warmup_dedupe"),
            starter_code=_starter("warmup_dedupe"),
        ),
        ChallengeDefinition(
            id="challenge-missing-supply-crate",
            python_version="3.12",
            time_limit_seconds=10,
            memory_limit_mb=128,
            tests=(
                ChallengeTest("supply_crate_single_purchase", "public", 15),
                ChallengeTest("supply_crate_insufficient_stock", "public", 15),
                ChallengeTest("supply_crate_invalid_quantity", "public", 10),
                ChallengeTest("supply_crate_unknown_item", "public", 10),
                ChallengeTest("supply_crate_two_orders_read_together", "public", 25),
                ChallengeTest("supply_crate_last_crates", "hidden", 25),
            ),
            test_module=_module("missing_supply_crate"),
            starter_code=_starter("missing_supply_crate"),
        ),
        ChallengeDefinition(
            id="challenge-silent-relay",
            python_version="3.12",
            time_limit_seconds=5,
            memory_limit_mb=128,
            tests=(
                ChallengeTest("relay_recovers_after_two_failures", "public", 20),
                ChallengeTest("relay_unhealthy_answer_not_retried", "public", 15),
                ChallengeTest("relay_exhaustion_returns_false", "public", 15),
                ChallengeTest("relay_bug_not_retried", "public", 15),
                ChallengeTest("relay_invalid_arguments", "public", 10),
                ChallengeTest("relay_delays_capped_with_jitter", "hidden", 25),
            ),
            test_module=_module("silent_relay"),
            starter_code=_starter("silent_relay"),
        ),
        ChallengeDefinition(
            id="challenge-shipment-arrived-twice",
            python_version="3.12",
            time_limit_seconds=10,
            memory_limit_mb=128,
            tests=(
                ChallengeTest("shipment_new_event_applied", "public", 15),
                ChallengeTest("shipment_redelivery_ignored", "public", 20),
                ChallengeTest("shipment_distinct_events_both_apply", "public", 15),
                ChallengeTest("shipment_failure_rolls_back", "public", 25),
                ChallengeTest("shipment_concurrent_duplicates_apply_once", "hidden", 25),
            ),
            test_module=_module("shipment_arrived_twice"),
            starter_code=_starter("shipment_arrived_twice"),
        ),
        ChallengeDefinition(
            id="challenge-fractured-watch",
            python_version="3.12",
            time_limit_seconds=5,
            memory_limit_mb=128,
            tests=(
                ChallengeTest("watch_all_healthy", "public", 15),
                ChallengeTest("watch_runs_concurrently", "public", 20),
                ChallengeTest("watch_expected_failure_is_unhealthy", "public", 20),
                ChallengeTest("watch_unexpected_error_cancels_siblings", "public", 25),
                ChallengeTest("watch_cancellation_propagates", "hidden", 20),
            ),
            test_module=_module("fractured_watch"),
            starter_code=_starter("fractured_watch"),
        ),
        ChallengeDefinition(
            id="challenge-badge-without-bloodline",
            python_version="3.12",
            time_limit_seconds=5,
            memory_limit_mb=128,
            tests=(
                ChallengeTest("badge_protocol_defined", "public", 15),
                ChallengeTest("badge_checkers_conform_without_inheriting", "public", 20),
                ChallengeTest("badge_substitutes_a_test_double", "public", 20),
                ChallengeTest("badge_rejects_incompatible_objects", "public", 20),
                ChallengeTest("badge_duplicate_names_rejected", "hidden", 10),
                ChallengeTest("badge_report_reflects_current_state", "hidden", 15),
            ),
            test_module=_module("badge_without_bloodline"),
            starter_code=_starter("badge_without_bloodline"),
        ),
        ChallengeDefinition(
            id="challenge-yesterdays-weather",
            python_version="3.12",
            time_limit_seconds=5,
            memory_limit_mb=128,
            tests=(
                ChallengeTest("weather_travel_time_correct", "public", 15),
                ChallengeTest("weather_travel_time_memoized", "public", 25),
                ChallengeTest("weather_route_plan_accepts_lists", "public", 20),
                ChallengeTest("weather_forecast_never_cached", "public", 15),
                ChallengeTest("weather_reload_invalidates", "hidden", 25),
            ),
            test_module=_module("yesterdays_weather"),
            starter_code=_starter("yesterdays_weather"),
        ),
        ChallengeDefinition(
            id="challenge-recovery-coordinator",
            python_version="3.12",
            time_limit_seconds=5,
            memory_limit_mb=128,
            tests=(
                ChallengeTest("coordinator_retry_one_service", "public", 20),
                ChallengeTest("coordinator_full_report", "public", 20),
                ChallengeTest("coordinator_checks_concurrently", "public", 20),
                ChallengeTest("coordinator_bug_cancels_siblings_mid_backoff", "public", 20),
                ChallengeTest("coordinator_cancellation_propagates", "hidden", 20),
            ),
            test_module=_module("recovery_coordinator"),
            starter_code=_starter("recovery_coordinator"),
        ),
        ChallengeDefinition(
            id="challenge-request-deadlines",
            python_version="3.12",
            time_limit_seconds=10,
            memory_limit_mb=128,
            tests=(
                ChallengeTest("deadline_remaining_shrinks", "public", 10),
                ChallengeTest("deadline_expires_and_never_goes_negative", "public", 10),
                ChallengeTest("call_within_uses_smaller_limit", "public", 20),
                ChallengeTest("call_within_expired_does_not_start", "public", 15),
                ChallengeTest("retry_within_stops_at_deadline", "public", 20),
                ChallengeTest("retry_within_retries_only_transient", "public", 15),
                ChallengeTest("retry_within_caller_cancellation", "hidden", 10),
            ),
            test_module=_module("request_deadlines"),
            starter_code=_starter("request_deadlines"),
        ),
        ChallengeDefinition(
            id="challenge-concurrency-limits",
            python_version="3.12",
            time_limit_seconds=10,
            memory_limit_mb=128,
            tests=(
                ChallengeTest("concurrency_limit_validated", "public", 10),
                ChallengeTest("concurrency_limit_returns_result", "public", 10),
                ChallengeTest("concurrency_limit_never_exceeded", "public", 25),
                ChallengeTest("concurrency_limit_released_after_failure", "public", 20),
                ChallengeTest("concurrency_limit_released_after_cancellation", "public", 20),
                ChallengeTest("concurrency_limit_cancelled_while_waiting", "hidden", 15),
            ),
            test_module=_module("concurrency_limits"),
            starter_code=_starter("concurrency_limits"),
        ),
        ChallengeDefinition(
            id="challenge-read-after-write",
            python_version="3.12",
            time_limit_seconds=10,
            memory_limit_mb=128,
            tests=(
                ChallengeTest("raw_write_returns_versions", "public", 10),
                ChallengeTest("raw_reads_own_write_immediately", "public", 25),
                ChallengeTest("raw_other_sessions_stay_on_replica", "public", 20),
                ChallengeTest("raw_caught_up_reads_use_replica", "public", 15),
                ChallengeTest("raw_eventually_returns_when_visible", "public", 15),
                ChallengeTest("raw_eventually_times_out", "hidden", 15),
            ),
            test_module=_module("read_after_write"),
            starter_code=_starter("read_after_write"),
        ),
        ChallengeDefinition(
            id="challenge-fault-injection",
            python_version="3.12",
            time_limit_seconds=10,
            memory_limit_mb=128,
            tests=(
                ChallengeTest("fi_baseline_read_through", "public", 15),
                ChallengeTest("fi_cache_outage_degrades", "public", 20),
                ChallengeTest("fi_hanging_cache_is_bounded", "public", 20),
                ChallengeTest("fi_cache_write_failure_ignored", "public", 10),
                ChallengeTest("fi_recovers_after_outage", "public", 20),
                ChallengeTest("fi_real_errors_propagate", "hidden", 15),
            ),
            test_module=_module("fault_injection"),
            starter_code=_starter("fault_injection"),
        ),
        ChallengeDefinition(
            id="challenge-last-dispatch",
            python_version="3.12",
            time_limit_seconds=15,
            memory_limit_mb=128,
            tests=(
                ChallengeTest("dispatch_all_succeed", "public", 15),
                ChallengeTest("dispatch_respects_limit", "public", 15),
                ChallengeTest("dispatch_per_dependency_timeouts", "public", 15),
                ChallengeTest("dispatch_shared_deadline_covers_queueing", "public", 20),
                ChallengeTest("dispatch_connection_errors_are_failures", "public", 10),
                ChallengeTest("dispatch_bug_cancels_siblings", "hidden", 15),
                ChallengeTest("dispatch_caller_cancellation", "hidden", 10),
            ),
            test_module=_module("last_dispatch"),
            starter_code=_starter("last_dispatch"),
        ),
        ChallengeDefinition(
            id="challenge-backpressure-and-queues",
            python_version="3.12",
            time_limit_seconds=10,
            memory_limit_mb=128,
            tests=(
                ChallengeTest("queue_offer_rejects_when_full", "public", 15),
                ChallengeTest("queue_drain_processes_everything", "public", 15),
                ChallengeTest("queue_drain_records_failures", "public", 20),
                ChallengeTest("queue_drain_uses_the_worker_count", "public", 15),
                ChallengeTest("queue_drain_task_done_accounting", "public", 15),
                ChallengeTest("queue_drain_cancellation_cleans_up", "hidden", 20),
            ),
            test_module=_module("backpressure_and_queues"),
            starter_code=_starter("backpressure_and_queues"),
        ),
        ChallengeDefinition(
            id="challenge-cancellation-and-rollback",
            python_version="3.12",
            time_limit_seconds=10,
            memory_limit_mb=128,
            tests=(
                ChallengeTest("tx_commits_on_success", "public", 15),
                ChallengeTest("tx_rolls_back_on_error", "public", 15),
                ChallengeTest("tx_cancel_before_commit_rolls_back", "public", 20),
                ChallengeTest("tx_cancel_after_commit_keeps_the_write", "public", 20),
                ChallengeTest("deposit_is_idempotent", "public", 15),
                ChallengeTest("deposit_retry_after_ambiguous_commit", "hidden", 15),
            ),
            test_module=_module("cancellation_and_rollback"),
            starter_code=_starter("cancellation_and_rollback"),
        ),
        ChallengeDefinition(
            id="challenge-exception-groups",
            python_version="3.12",
            time_limit_seconds=10,
            memory_limit_mb=128,
            tests=(
                ChallengeTest("eg_leaves_flatten_nested", "public", 15),
                ChallengeTest("eg_check_all_runs_every_item", "public", 20),
                ChallengeTest("eg_check_all_lets_base_exceptions_through", "public", 15),
                ChallengeTest("eg_import_batch_accepts_clean_batch", "public", 10),
                ChallengeTest("eg_import_batch_rejects_expected_failures", "public", 20),
                ChallengeTest("eg_unexpected_failures_propagate", "hidden", 20),
            ),
            test_module=_module("exception_groups"),
            starter_code=_starter("exception_groups"),
        ),
        ChallengeDefinition(
            id="challenge-async-iterators",
            python_version="3.12",
            time_limit_seconds=10,
            memory_limit_mb=128,
            tests=(
                ChallengeTest("stream_yields_in_order", "public", 15),
                ChallengeTest("stream_is_pull_based", "public", 15),
                ChallengeTest("stream_partial_delivery_then_failure", "public", 15),
                ChallengeTest("take_closes_early", "public", 20),
                ChallengeTest("follow_resumes_from_checkpoint", "public", 20),
                ChallengeTest("follow_gives_up_after_reconnects", "hidden", 15),
            ),
            test_module=_module("async_iterators"),
            starter_code=_starter("async_iterators"),
        ),
        ChallengeDefinition(
            id="challenge-signal-pipeline",
            python_version="3.12",
            time_limit_seconds=10,
            memory_limit_mb=128,
            tests=(
                ChallengeTest("pipeline_accounts_for_every_observation", "public", 20),
                ChallengeTest("pipeline_queue_is_bounded", "public", 20),
                ChallengeTest("pipeline_honors_workers_and_capacity", "public", 15),
                ChallengeTest("pipeline_completion_order_is_recorded", "public", 10),
                ChallengeTest("pipeline_source_failure_drains_accepted", "public", 15),
                ChallengeTest("pipeline_cancellation_cleans_up", "hidden", 20),
            ),
            test_module=_module("signal_pipeline"),
            starter_code=_starter("signal_pipeline"),
        ),
    )
}


def get_challenge(challenge_id: str) -> ChallengeDefinition | None:
    return CHALLENGES.get(challenge_id)
