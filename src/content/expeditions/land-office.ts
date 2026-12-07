import type { ExpeditionContent } from "../../schemas/expedition";
import { expeditionTestConcepts } from "./concepts";

const concepts = (testId: string) => [...(expeditionTestConcepts["land-office"][testId] ?? [])];

/**
 * The Land Office Rush (ADR 0005 §6): display content. The runner's definition
 * (services/runner/src/faultline_runner/expeditions/land_office) is authoritative
 * for stages, files and tests. Hints go from a nudge to nearly the answer; the
 * walkthrough is shown once a stage has passed (ADR 0005 §11).
 */
export const landOfficeContent: ExpeditionContent = {
  id: "expedition-land-office",
  title: "The Land Office Rush",
  summary: "Build the service that files land claims, then keep it honest through a rush and a fire.",
  briefing: [
    "Word has come down the valley: the new survey opens at dawn, and every prospector for a hundred miles will be at the Land Office door. The office needs a service that files claims on plots, and it has to be right. Two owners for one plot means a gunfight; a lost filing means a lawsuit.",
    "You'll build it in four stages, each adding to the last. Verifying a stage runs its tests and every earlier stage's, so you'll know at once if a change breaks something that worked.",
    "The ledger is SQLite, inside the sandbox. It models transactions, constraints and locking honestly, but it isn't a server database: it allows one writer at a time, every transaction is serializable, and there are no row locks and no SELECT … FOR UPDATE. Each stage's walkthrough says where that matters.",
  ],
  // In stage order: idempotent retries, the rush, then crash recovery.
  recommendedLessons: ["duplicate-writes", "last-item", "stale-marshal", "phantom-commit", "outbox-and-replay-safety"],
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
        "The reference keeps two models. Filing is what arrives: a prospector (Field(min_length=1)) and a plot (Field(gt=0)). Claim is what the office records and returns, with the time it was filed. Keeping them apart means a client can never set a field only the office should, like filed_at.",
        "Because the POST route takes a Filing, FastAPI refuses a bad body with 422 before your code runs: an empty name, plot 0, or \"three\" for a plot never reach the dict. The route sets status_code=201, and the lookup raises HTTPException(404) for a plot nobody holds.",
        "Honest status codes are a contract. A client can retry on a 5xx, give up on a 4xx, and trust a 201; get them wrong and every caller has to guess.",
      ],
      tests: {
        office_files_a_claim: { name: "Filing a claim", description: "A valid filing answers 201 with the recorded claim.", concepts: concepts("office_files_a_claim") },
        office_looks_up_a_claim: { name: "Looking up a claim", description: "A filed plot can be read back with its owner.", concepts: concepts("office_looks_up_a_claim") },
        office_rejects_a_bad_filing: { name: "Bad filings", description: "A missing name or a plot below 1 answers 422 and records nothing.", concepts: concepts("office_rejects_a_bad_filing") },
        office_unknown_plot_is_404: { name: "Unclaimed plots", description: "Looking up a plot nobody holds answers 404.", concepts: concepts("office_unknown_plot_is_404") },
      },
    },
    {
      id: "stage-2-ledger",
      title: "Keep the ledger",
      goal: "Keep claims in SQLite: one owner per plot, enforced by the database, and retries that never file twice.",
      instructions: [
        "Implement ClaimStore in app/store.py, opening a new connection with db.connect() for each call. create_schema() runs at every startup, so make it safe to repeat (CREATE TABLE IF NOT EXISTS).",
        "Keep claims in a table named claims, with (at least) a plot column and a prospector column. A plot has at most one owner, and the database must refuse a second one, not only your code: the tests read the schema to check.",
        "Every filing carries an Idempotency-Key header. The same filing retried with its key gets the same answer (201 and the original claim) and files nothing new. A key sent again for a different filing is refused with 409, and so is a filing for a plot someone else holds.",
        "Then switch app/main.py from the dict to the store: create the schema in the app's lifespan, read the key with Header(), and turn PlotTaken and KeyReused into 409s.",
      ],
      hints: [
        "A UNIQUE constraint (or making plot the primary key) turns \"one owner per plot\" into something the database guarantees, whatever your code does.",
        "Store the idempotency key with the claim, in a UNIQUE column. Before filing, look the key up: found with the same plot and prospector, return that claim; found with anything else, raise KeyReused.",
        "Do the key lookup, the plot check and the INSERT inside one BEGIN \u2026 COMMIT, and catch sqlite3.IntegrityError as PlotTaken in case another filing got there first. Store filed_at as text so a retry returns exactly the same claim.",
      ],
      walkthrough: [
        "The reference's claims table makes plot the primary key and idempotency_key UNIQUE, so the database refuses a second owner and a second row for one filing, even if the code has a bug.",
        "file_claim looks the key up first. A match with the same filing returns the stored claim unchanged, filed_at and all: that's what makes a retry safe. A match for a different filing is a KeyReused. Only then does it check the plot and insert.",
        "This version opens its transaction with a plain BEGIN. That's fine one filing at a time. The next stage shows what happens when twenty arrive at once.",
      ],
      tests: {
        ledger_keeps_claims: { name: "Claims are kept", description: "A claim is still there after the office reopens: it lives in the ledger's claims table, not in memory.", concepts: concepts("ledger_keeps_claims") },
        ledger_one_owner_per_plot: { name: "One owner per plot", description: "A second filing for a taken plot answers 409, and the database's own schema refuses a second owner.", concepts: concepts("ledger_one_owner_per_plot") },
        ledger_retry_is_idempotent: { name: "Retries are safe", description: "The same filing retried with its key answers 201 with the original claim, and files nothing new.", concepts: concepts("ledger_retry_is_idempotent") },
        ledger_key_reused_for_another_plot: { name: "Reused keys", description: "A key sent again for a different plot is refused with 409, and that plot stays unclaimed.", concepts: concepts("ledger_key_reused_for_another_plot") },
      },
    },
    {
      id: "stage-3-rush",
      title: "The rush",
      goal: "Many filings at once, from threads and from concurrent requests: exactly one winner per plot, nothing lost.",
      instructions: [
        "The tests now file for one plot from twenty threads at once, calling ClaimStore.file_claim directly, and again from twenty concurrent HTTP requests. Exactly one may win; the rest must get PlotTaken (409), never an error.",
        "The rush is arranged to be as unlucky as possible, every time: each filer reads the ledger before any of them writes. If your store can be beaten between its check and its insert, it will be.",
        "A hidden test mixes filings for several plots, and has some prospectors send the same filing twice at the same moment. Both sends must get the same answer.",
      ],
      hints: [
        "SQLite allows one writer at a time. A plain BEGIN doesn't take the write lock until the first write, so twenty filers can all read, and then all but one find the database locked when they try to write.",
        "BEGIN IMMEDIATE takes the write lock at the start, so the others wait at BEGIN (connect() waits up to ten seconds) and the check and the insert see the same world.",
        "Leaning only on the UNIQUE constraint stops double owners, but a filing sent twice at once then loses to itself and is told the plot is taken. Take the lock before reading, and the second send finds the first's key and returns its claim.",
      ],
      walkthrough: [
        "The reference changes one line from stage 2: BEGIN becomes BEGIN IMMEDIATE. Now the first filer holds the write lock from the moment it starts, and everyone else queues at BEGIN instead of failing halfway through.",
        "This is the Last Item problem in a database. A read under a shared lock tells you what was true, not what will be true when you write. Either take the write lock before you read, or let a constraint refuse the loser and turn that refusal into a clear answer. The reference does both: the lock for correct answers, the constraint as the last line of defence.",
        "SQLite has no SELECT \u2026 FOR UPDATE and no row locks; a server database would let filings for different plots go ahead in parallel. The shape of the fix is the same.",
      ],
      tests: {
        rush_threads_one_winner: { name: "Threads racing", description: "Twenty threads file for one plot, each reading before any writes: exactly one wins, the rest hear it's taken.", concepts: concepts("rush_threads_one_winner") },
        rush_async_one_winner: { name: "Requests racing", description: "Twenty concurrent requests for one plot: one 201 and nineteen 409s, never an error.", concepts: concepts("rush_async_one_winner") },
        rush_no_lost_or_double_claims: { name: "Nothing lost, nothing doubled", description: "Filings for several plots at once, some sent twice: every plot gets one owner, winners are told the truth, and a filing sent twice gets the same answer twice.", concepts: concepts("rush_no_lost_or_double_claims") },
      },
    },
    {
      id: "stage-4-fire",
      title: "After the fire",
      goal: "Filing charges a fee and records the claim. Survive a crash between the two, and recover without double charging.",
      instructions: [
        "Filing a claim now costs a fee, paid at the Territorial Bank (app/bank.py, read-only). The bank keeps its own books in its own database, so a charge can never share a transaction with the claim. Charge the fee, then call faults.point(\"after_fee\"), then record the claim.",
        "The tests make the office fail at after_fee, and lose a reply after the filing has committed. Afterwards nobody may be charged without a claim, or hold a claim they didn't pay for, and a client that retries must not pay twice.",
        "Implement reconcile() in app/recovery.py: repair whatever a failure left half done, and return how many filings it repaired. Running it a second time changes nothing.",
      ],
      hints: [
        "bank.charge() is idempotent by reference: charging a reference twice takes the money once. What reference would a retry of the same filing repeat?",
        "Before charging, write down what you're about to do: a row in a journal table (the filing's key, prospector, plot, and a state like charging) committed before the bank is called. After recording the claim, mark it done. A failure in between leaves a row that says exactly what's unfinished.",
        "reconcile() reads the journal's unfinished rows. If bank.charged(key), record the claim and mark it done; if not, the filing never paid, so drop it and free the plot. A retry with the same key does the same thing for its own row, and a lost reply's retry finds the row done and answers 201.",
      ],
      walkthrough: [
        "The reference keeps a journal, a filings table, next to the claims. A filing is first recorded there as charging, holding its plot, in one transaction. Then the bank is charged with the idempotency key as the reference. Then the claim is recorded and the journal row marked done, in a second transaction.",
        "Every failure now leaves evidence. A crash after the fee leaves a charging row with a charge behind it, so a retry, or reconcile(), records the claim. A crash before the fee leaves a charging row without one, so reconcile() cancels it. A reply lost after commit leaves a done row, so the retry returns the claim and charges nothing.",
        "This is the outbox pattern from the inside. When two systems can't share a transaction, write your intent where you can commit it, make every step idempotent, and have a reconciler that finishes or undoes what was left. Running it again is always safe, because each step checks before it acts.",
      ],
      tests: {
        fire_crash_after_fee: { name: "Crash after the fee", description: "The office fails between the charge and the claim; after reconcile(), nobody is charged without a claim.", concepts: concepts("fire_crash_after_fee") },
        fire_timeout_after_commit: { name: "Reply lost after commit", description: "A filing commits but its reply is lost; the retry answers 201 and the fee is charged once.", concepts: concepts("fire_timeout_after_commit") },
        fire_retry_after_crash: { name: "Retry after a crash", description: "Retrying a filing that failed after the fee finishes it, and charges once.", concepts: concepts("fire_retry_after_crash") },
        fire_reconcile_is_idempotent: { name: "Reconcile twice", description: "After three crashes, reconcile() balances the books; running it again repairs nothing and changes nothing.", concepts: concepts("fire_reconcile_is_idempotent") },
      },
    },
  ],
};
