import { CodingChallengeSchema } from "../../schemas";

/** The Proving Grounds for The Missing Supply Crate (issue 287): an atomic inventory decrement. */
export const missingSupplyCrateChallenge = CodingChallengeSchema.parse({
  "id": "challenge-missing-supply-crate",
  "title": "The Missing Supply Crate: A Safe Decrement",
  "description": "Take stock from a shared inventory row so that concurrent orders never lose an update and never oversell.",
  "difficulty": "intermediate",
  "language": "python",
  "pythonVersion": "3.12",
  "starterCode": "import sqlite3\n\n\ndef purchase(conn: sqlite3.Connection, item: str, qty: int = 1) -> bool:\n    \"\"\"Take qty of item from the inventory table, if enough is left.\n\n    Table: inventory(item TEXT PRIMARY KEY, stock INTEGER NOT NULL).\n\n    - qty must be a positive int; otherwise raise ValueError and change nothing.\n    - If item has no row, raise KeyError(item) and change nothing.\n    - If stock >= qty, subtract qty, commit, and return True.\n    - Otherwise change nothing and return False.\n\n    Many orders run at once, each with its own connection, so two of them\n    must never both succeed from the same stock count. Use conn.execute().\n    \"\"\"\n    pass\n",
  "instructions": "Implement purchase(conn, item, qty=1) against the table inventory(item TEXT PRIMARY KEY, stock INTEGER NOT NULL). If qty is not a positive int, raise ValueError and change nothing. If the item has no row, raise KeyError(item) and change nothing. If stock >= qty, subtract qty, commit, and return True; otherwise change nothing and return False. Many orders run at the same time, each on its own connection to the same database file, so the tests pause every order right after its first SELECT until the others have read too: a purchase that reads the stock into Python and writes back a computed number will lose updates. Use conn.execute(). Do not change the function signature.",
  "expectedFunction": "purchase",
  "hints": [
    "Reading the stock and then writing stock - qty leaves a gap where another order can read the same number.",
    "One UPDATE can check and change the stock together: SET stock = stock - ? WHERE item = ? AND stock >= ?.",
    "cursor.rowcount tells you whether that UPDATE matched a row. When it didn't, a SELECT afterwards tells an unknown item apart from too little stock."
  ],
  "timeLimitSeconds": 10,
  "memoryLimitMb": 128,
  "tests": [
    {
      "id": "single",
      "name": "One purchase",
      "description": "Stock 10: purchase returns True and the stock is 9, committed so another connection sees it.",
      "visibility": "public",
      "testId": "supply_crate_single_purchase",
      "points": 15
    },
    {
      "id": "insufficient",
      "name": "Not enough stock",
      "description": "Asking for more than is left returns False and changes nothing; the last crate can still be bought once.",
      "visibility": "public",
      "testId": "supply_crate_insufficient_stock",
      "points": 15
    },
    {
      "id": "invalid",
      "name": "Invalid quantity",
      "description": "qty 0 or -1 raises ValueError and leaves the stock alone.",
      "visibility": "public",
      "testId": "supply_crate_invalid_quantity",
      "points": 10
    },
    {
      "id": "unknown",
      "name": "Unknown item",
      "description": "An item with no row raises KeyError.",
      "visibility": "public",
      "testId": "supply_crate_unknown_item",
      "points": 10
    },
    {
      "id": "two-orders",
      "name": "Two orders read together",
      "description": "Two orders that both read before either writes: both succeed and the stock ends at 8.",
      "visibility": "public",
      "testId": "supply_crate_two_orders_read_together",
      "points": 25
    },
    {
      "id": "last-crates",
      "name": "The last crates",
      "description": "Six concurrent orders for three crates: exactly three succeed and the stock ends at 0.",
      "visibility": "hidden",
      "testId": "supply_crate_last_crates",
      "points": 25
    }
  ],
  "tags": [
    "concurrency",
    "race-conditions",
    "transactions",
    "sqlite"
  ]
});
