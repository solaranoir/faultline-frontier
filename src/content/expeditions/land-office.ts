import type { ExpeditionContent } from "../../schemas/expedition";

/**
 * The Land Office Rush (ADR 0005 §6): display content. The runner's definition
 * (services/runner/src/faultline_runner/expeditions/land_office) is authoritative
 * for stages, files and tests; this text is a first draft that 6.5 (#178) finishes.
 */
export const landOfficeContent: ExpeditionContent = {
  id: "expedition-land-office",
  title: "The Land Office Rush",
  summary: "Build the service that files land claims, then keep it honest through a rush and a fire.",
  briefing: [
    "Word has come down the valley: the new survey opens at dawn, and every prospector for a hundred miles will be at the Land Office door. The office needs a service that files claims on plots, and it has to be right. Two owners for one plot means a gunfight; a lost filing means a lawsuit.",
    "You'll build it in four stages, each adding to the last. Verifying a stage runs its tests and every earlier stage's, so you'll know at once if a change breaks something that worked.",
    "The ledger is SQLite, inside the sandbox. It models transactions, constraints and locking honestly, but not everything a server database does: it has no MVCC isolation levels and no SELECT … FOR UPDATE. The lessons in each stage say where that matters.",
  ],
  recommendedLessons: ["last-item", "stale-marshal", "phantom-commit"],
  stages: [
    {
      id: "stage-1-office",
      title: "Open the office",
      goal: "File a claim and look one up over HTTP, with honest status codes.",
      instructions: [
        "Describe a filing (who is claiming which plot) and a claim in app/models.py. Plot numbers are positive; names aren't empty.",
        "In app/main.py, add POST /claims to file a claim and GET /claims/{plot} to look one up. A new claim answers 201; an unclaimed plot answers 404; a filing that doesn't make sense answers 422.",
        "Keep the claims in memory for now. The ledger comes in the next stage.",
      ],
      hints: [
        "FastAPI validates a request body for you when the route's parameter is a Pydantic model.",
        "Field(gt=0) and Field(min_length=1) express \"positive\" and \"not empty\". Raise HTTPException(status_code=404) for a plot nobody holds.",
        "Set status_code=201 on the POST route's decorator, and keep a dict from plot to claim at module level for this stage.",
      ],
      walkthrough: [
        "The reference keeps two models: Filing for what arrives and Claim for what the office records, with the time it was filed. Separating them means a client can never set fields only the office should.",
      ],
      tests: {
        office_files_a_claim: { name: "Filing a claim", description: "A valid filing answers 201 with the recorded claim.", concepts: ["C-FG-03", "C-XT-02"] },
        office_looks_up_a_claim: { name: "Looking up a claim", description: "A filed plot can be read back with its owner.", concepts: ["C-FG-03"] },
        office_rejects_a_bad_filing: { name: "Bad filings", description: "A missing name or a plot below 1 answers 422 and records nothing.", concepts: ["C-XT-02"] },
        office_unknown_plot_is_404: { name: "Unclaimed plots", description: "Looking up a plot nobody holds answers 404.", concepts: ["C-FG-03"] },
      },
    },
    {
      id: "stage-2-ledger",
      title: "Keep the ledger",
      goal: "Keep claims in SQLite: one owner per plot, enforced by the database, and retries that never file twice.",
      instructions: [
        "Implement ClaimStore in app/store.py with app/db.py's connect(). Create the tables and constraints in create_schema().",
        "A plot has at most one owner. Make the database refuse a second one, not just your code.",
        "Every filing carries an Idempotency-Key header. The same key retried gets the same answer and never a second claim; the same key reused for a different plot is refused with 409.",
      ],
      hints: [
        "A UNIQUE constraint turns \"one owner per plot\" into something the database guarantees.",
        "Store the idempotency key with the claim (or in its own table) and look it up before filing.",
        "Do the lookup and the insert in one transaction, and catch sqlite3.IntegrityError to tell \"already yours\" from \"someone else's\".",
      ],
      walkthrough: [
        "The reference stores each key with the filing it produced. A retry finds the key and returns the stored answer; a new key for a taken plot hits the UNIQUE constraint and answers 409.",
      ],
      tests: {
        ledger_keeps_claims: { name: "Claims are kept", description: "Claims survive a new connection to the same database.", concepts: ["C-PF-02"] },
        ledger_one_owner_per_plot: { name: "One owner per plot", description: "A second filing for a taken plot answers 409, and the database itself refuses it.", concepts: ["C-PF-03", "C-XT-02"] },
        ledger_retry_is_idempotent: { name: "Retries are safe", description: "The same filing retried with its key returns the same claim and files nothing new.", concepts: ["C-PF-01"] },
        ledger_key_reused_for_another_plot: { name: "Reused keys", description: "A key reused for a different plot is refused.", concepts: ["C-PF-01"] },
      },
    },
    {
      id: "stage-3-rush",
      title: "The rush",
      goal: "Many filings at once, from threads and from async tasks: exactly one winner per plot, nothing lost.",
      instructions: [
        "The tests now file claims concurrently: twenty threads racing for one plot, and the same through async requests. Exactly one may win; the rest must get a clear 409, never an error.",
        "Each thread or task needs its own connection. Think about when your transaction takes its lock.",
      ],
      hints: [
        "SQLite allows one writer at a time. A transaction that reads first and writes later can be beaten between the two.",
        "BEGIN IMMEDIATE takes the write lock at the start, so the read and the write see the same world.",
        "When the lock is busy, connect()'s timeout makes SQLite wait. Make sure a \"database is locked\" error that still slips through becomes a retry, not a 500.",
      ],
      walkthrough: [
        "The reference wraps each filing in BEGIN IMMEDIATE, so the check and the insert can't be split by another writer, and relies on the UNIQUE constraint as the last line of defence.",
      ],
      tests: {
        rush_threads_one_winner: { name: "Threads racing", description: "Twenty threads file for one plot; exactly one succeeds.", concepts: ["C-DC-03"] },
        rush_async_one_winner: { name: "Async requests racing", description: "Concurrent async filings for one plot; exactly one succeeds.", concepts: ["C-DC-03", "C-FG-01"] },
        rush_no_lost_or_double_claims: { name: "Nothing lost", description: "Under load across many plots, every plot has exactly one owner and every winning filing is recorded.", concepts: ["C-DC-03", "C-XT-02"] },
      },
    },
    {
      id: "stage-4-fire",
      title: "After the fire",
      goal: "Filing charges a fee and records the claim. Survive a crash between the two, and recover without double charging.",
      instructions: [
        "Filing now charges the prospector a fee as well as recording the claim. Call faults.point(\"after_fee\") between the two, and faults.point(\"after_commit\") just before answering.",
        "A crash at either point must leave nobody charged without a claim, and nobody holding a claim they didn't pay for. A client that timed out may retry; the retry must not charge twice.",
        "Implement reconcile() in app/recovery.py to repair anything a crash left half done. Running it twice changes nothing more.",
      ],
      hints: [
        "If the fee and the claim are written in one transaction, a crash between them rolls both back.",
        "Some work can't be in the transaction. Record what you intend to do first, and mark it done after: a journal reconcile() can read.",
        "A timeout after commit means the filing succeeded. The retry's idempotency key should find it and answer as if nothing went wrong.",
      ],
      walkthrough: [
        "The reference writes the fee and the claim in one transaction, keyed by the idempotency key, and keeps a small journal of filings in progress. reconcile() completes or undoes each journal entry, and is safe to run any number of times.",
      ],
      tests: {
        fire_crash_after_fee: { name: "Crash after the fee", description: "A failure between charging and recording leaves no charge without a claim.", concepts: ["C-PF-02", "C-XT-01"] },
        fire_timeout_after_commit: { name: "Timeout after commit", description: "A filing that committed but never answered is found by its retry, charged once.", concepts: ["C-PF-01", "C-SB-02"] },
        fire_retry_after_crash: { name: "Retry after a crash", description: "Retrying a filing that crashed completes it, charging once.", concepts: ["C-PF-01", "C-BR-03"] },
        fire_reconcile_is_idempotent: { name: "Reconcile twice", description: "Running recovery again changes nothing.", concepts: ["C-BR-03", "C-PF-01"] },
      },
    },
  ],
};
