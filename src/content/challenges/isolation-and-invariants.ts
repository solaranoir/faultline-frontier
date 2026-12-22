import { CodingChallengeSchema } from "../../schemas";

/** The Proving Grounds for Atomicity Has Boundaries: Database Isolation and Business Invariants (issue 329): a withdrawal that can't overspend and a summary from one snapshot, against real SQLite connections. */
export const isolationAndInvariantsChallenge = CodingChallengeSchema.parse({
  "id": "challenge-isolation-and-invariants",
  "title": "Atomicity Has Boundaries: Every Dollar Once",
  "description": "Validate a withdrawal, let the database refuse it when the balance can't cover it, record the payout in the same transaction, and read a summary from one consistent view.",
  "difficulty": "intermediate",
  "language": "python",
  "pythonVersion": "3.12",
  "starterCode": "import sqlite3\n\n\nclass InvalidAmount(ValueError):\n    \"\"\"The amount is not a positive whole number of dollars.\"\"\"\n\n\nclass UnknownAccount(LookupError):\n    \"\"\"No account has this id.\"\"\"\n\n\nclass InsufficientFunds(Exception):\n    \"\"\"The account exists but its balance does not cover the amount.\"\"\"\n\n\ndef withdraw(conn: sqlite3.Connection, account_id: int, amount: int) -> int:\n    \"\"\"Pay out amount from the account and return the new balance.\n\n    Tables:\n      accounts(id INTEGER PRIMARY KEY, balance INTEGER NOT NULL)\n      payouts(id INTEGER PRIMARY KEY, account_id INTEGER NOT NULL, amount INTEGER NOT NULL)\n\n    - amount must be an int greater than 0 (not a bool, float or string):\n      otherwise raise InvalidAmount before touching the database.\n    - In one transaction, lower the balance and record a payouts row, but only\n      if the balance covers the amount. Two withdrawals must never both spend\n      the same dollars, however their statements interleave.\n    - No such account: raise UnknownAccount. Not enough money: raise\n      InsufficientFunds. Either way, change nothing.\n    - A database error must leave both tables as they were: let it propagate.\n    - Never leave a transaction open when the function returns or raises.\n    \"\"\"\n    pass\n\n\ndef payout_summary(conn: sqlite3.Connection) -> tuple[int, int]:\n    \"\"\"Return (number of payouts, total amount paid) from one consistent view.\n\n    Another connection may record a payout while this runs. The two numbers\n    must describe the same set of rows. Leave no transaction open.\n    \"\"\"\n    pass\n",
  "instructions": "Implement withdraw(conn, account_id, amount) and payout_summary(conn) against accounts(id, balance) and payouts(id, account_id, amount). withdraw accepts only an int amount greater than 0 (not a bool, float or string) and raises InvalidAmount otherwise, before touching the database. In one transaction it lowers the balance and inserts a payouts row, only if the balance covers the amount, and returns the new balance. A missing account raises UnknownAccount and a short balance raises InsufficientFunds; neither changes anything. A database error propagates with both tables unchanged. payout_summary returns (number of payouts, total paid), and both numbers must describe the same rows even if another connection records a payout while it runs. Leave no transaction open. The tests run real SQLite files in WAL mode with separate connections, pause workers between their statements to force the worst interleaving, and fail a write partway through. Keep the signatures and the three exception classes.",
  "expectedFunction": "withdraw",
  "hints": [
    "Put the balance check in the UPDATE: UPDATE accounts SET balance = balance - ? WHERE id = ? AND balance >= ?.",
    "Check cursor.rowcount. Only when it is 0 do you need a SELECT, to tell UnknownAccount from InsufficientFunds.",
    "with conn: wraps the UPDATE and the INSERT in one transaction: both commit, or both roll back.",
    "Two separate SELECTs outside a transaction can see two different states of the table. Use one statement, or BEGIN, both SELECTs, then end the transaction."
  ],
  "timeLimitSeconds": 15,
  "memoryLimitMb": 128,
  "tests": [
    {
      "id": "withdraw-success",
      "name": "Pays out and records it",
      "description": "A withdrawal lowers the balance, writes one payout row, returns the new balance and leaves no transaction open.",
      "visibility": "public",
      "testId": "iso_withdraw_success",
      "points": 15
    },
    {
      "id": "rejects-invalid-amounts",
      "name": "Amounts are validated first",
      "description": "Zero, negatives, floats, bools, strings and None raise InvalidAmount and change nothing.",
      "visibility": "public",
      "testId": "iso_rejects_invalid_amounts",
      "points": 15
    },
    {
      "id": "insufficient-and-unknown",
      "name": "Refusals change nothing",
      "description": "Too large a withdrawal raises InsufficientFunds, an unknown account raises UnknownAccount, and neither touches either table.",
      "visibility": "public",
      "testId": "iso_insufficient_and_unknown",
      "points": 10
    },
    {
      "id": "concurrent-withdrawals-keep-the-invariant",
      "name": "Eight workers, $100",
      "description": "Eight connections withdraw $30 at once: exactly three are paid, and payouts plus balance still equal $100.",
      "visibility": "public",
      "testId": "iso_concurrent_withdrawals_keep_the_invariant",
      "points": 15
    },
    {
      "id": "check-and-write-cannot-interleave",
      "name": "No window between check and write",
      "description": "Two $80 withdrawals are paused after every read until both have read. A read-then-write pays both; a conditional UPDATE pays one.",
      "visibility": "hidden",
      "testId": "iso_check_and_write_cannot_interleave",
      "points": 15
    },
    {
      "id": "balance-and-payout-commit-together",
      "name": "Balance and ledger are one step",
      "description": "The second write fails as a full disk would: the error propagates and neither the balance nor the payouts table changed.",
      "visibility": "hidden",
      "testId": "iso_balance_and_payout_commit_together",
      "points": 15
    },
    {
      "id": "summary-is-one-snapshot",
      "name": "One consistent view",
      "description": "Another client records a payout between the summary's statements: the count and total still describe the same rows.",
      "visibility": "hidden",
      "testId": "iso_summary_is_one_snapshot",
      "points": 15
    }
  ],
  "tags": [
    "isolation-levels",
    "sqlite",
    "transactions",
    "testing"
  ]
});
