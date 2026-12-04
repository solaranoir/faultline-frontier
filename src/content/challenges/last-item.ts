import { CodingChallengeSchema } from "../../schemas";

export const lastItemChallenge = CodingChallengeSchema.parse({
  id: "challenge-last-item",
  title: "The Proving Grounds: The Last Item Problem",
  description: "Implement inventory reservations that never oversell, survive retries and mid-transaction failures, and compensate exactly once.",
  difficulty: "advanced",
  language: "python",
  pythonVersion: "3.12",
  starterCode: "import sqlite3\n\n# Schema (created by the tests):\n#   inventory(sku TEXT PRIMARY KEY, quantity INTEGER NOT NULL)\n#   reservations(idempotency_key TEXT PRIMARY KEY, order_id TEXT NOT NULL UNIQUE,\n#                sku TEXT NOT NULL, status TEXT NOT NULL)  -- 'reserved' or 'released'\n\n\nclass InventoryService:\n    def __init__(self, connect):\n        self.connect = connect      # call it to get a new sqlite3.Connection\n\n    def reserve(self, sku: str, order_id: str, idempotency_key: str) -> bool:\n        \"\"\"Reserve one unit of sku for order_id.\n\n        Return True if the unit is reserved, including when this idempotency_key\n        already reserved it (a retry must not take a second unit).\n        Return False if the sku is out of stock. Never let quantity go below 0.\n        The stock change and the reservation row must commit together.\n        Database errors propagate.\n        \"\"\"\n        pass\n\n    def release(self, order_id: str) -> bool:\n        \"\"\"Return the order's unit to stock exactly once (a saga compensation).\n\n        Return True if this call released it; False if it was already\n        released or the order is unknown.\n        \"\"\"\n        pass\n",
  instructions: "Implement reserve() and release() on the SQLite schema in the starter comment. Call self.connect() to get a new connection for each operation and close it when you are done. reserve() takes one unit of stock for an order: it must never let quantity go below zero, even when 20 threads ask for the last unit at once, and the stock change and the reservation row must commit in one transaction, so a database error partway through leaves no trace. A retry with the same idempotency_key must report success without taking a second unit, including when the retries arrive concurrently. release() is the saga compensation for a failed payment: it returns the order's unit to stock exactly once, even under concurrent calls. Let the database enforce these rules (conditional UPDATEs, rowcount, and the PRIMARY KEY and UNIQUE constraints) rather than checking first in Python. Do not change the public method signatures.",
  expectedFunction: "InventoryService.reserve",
  timeLimitSeconds: 10,
  memoryLimitMb: 128,
  tests: [
    { id: "winner", name: "The last unit, 20 buyers", description: "Stock is 1 and 20 threads reserve at once: exactly one succeeds and stock ends at 0, never below.", visibility: "public", testId: "last_item_one_winner", points: 25 },
    { id: "empty", name: "Out of stock", description: "With stock 0 every reservation returns False and no reservation row is written.", visibility: "public", testId: "last_item_out_of_stock", points: 10 },
    { id: "retry", name: "Idempotent retry", description: "Retrying with the same idempotency key reports success without taking a second unit.", visibility: "public", testId: "last_item_idempotent_retry", points: 15 },
    { id: "rollback", name: "Failure before commit", description: "If the database fails partway through a reservation, the stock change rolls back too.", visibility: "public", testId: "last_item_failure_before_commit", points: 15 },
    { id: "release", name: "Release exactly once", description: "Releasing an order returns its unit once; a second release and an unknown order return False.", visibility: "public", testId: "last_item_release_once", points: 15 },
    { id: "concurrent", name: "Concurrent retries and releases", description: "Ten concurrent retries of one key take one unit, and ten concurrent releases return it once.", visibility: "hidden", testId: "last_item_concurrent_retries_and_releases", points: 20 },
  ],
  tags: ["concurrency", "sqlite", "idempotency", "transactions", "sagas"],
});
