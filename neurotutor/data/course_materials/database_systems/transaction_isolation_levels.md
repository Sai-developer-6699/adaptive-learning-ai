# Transaction Isolation Levels

## Overview
Transaction Isolation Levels represent the architectural trade-off spectrum between concurrent query throughput and transactional correctness in Relational Database Management Systems (RDBMS). While the "I" in ACID guarantees that concurrently executing transactions appear isolated from one another, enforcing total isolation (Serializable) incurs high lock contention, thread blocking, and performance degradation. As a result, the ANSI/ISO SQL-92 standard defines four progressive isolation levels: Read Uncommitted, Read Committed, Repeatable Read, and Serializable. Understanding these levels, their corresponding concurrency anomalies (Dirty Read, Non-Repeatable Read, Phantom Read, Write Skew), and their modern implementations via Multi-Version Concurrency Control (MVCC) is one of the highest-yield topics in campus technical interviews.

## Key Concepts
- **Concurrency Anomalies (Phenomena)**:
  - *Dirty Read*: Transaction A reads data modified by Transaction B that has not yet been committed. If B rolls back, A acted on invalid data.
  - *Non-Repeatable Read (Fuzzy Read)*: Transaction A reads a row, Transaction B modifies or deletes that row and commits. Transaction A re-reads the row and observes altered data.
  - *Phantom Read*: Transaction A reads a set of rows satisfying a `WHERE` condition. Transaction B inserts and commits new rows satisfying that condition. Transaction A re-executes the query and sees new "phantom" rows.
  - *Lost Update*: Two concurrent transactions read the same initial value and write updates based on it; the later commit overwrites the earlier commit without incorporating its changes.
  - *Write Skew*: In Snapshot Isolation, two transactions read overlapping datasets, make disjoint updates to separate rows based on the observed state, and commit, violating a global business rule.
- **ANSI Isolation Levels**:
  - *Read Uncommitted*: Lowest isolation; dirty reads permitted.
  - *Read Committed*: Prevents dirty reads; readers only observe committed data.
  - *Repeatable Read*: Prevents dirty reads and non-repeatable reads; repeated reads of the same row return identical values.
  - *Serializable*: Complete isolation; concurrent execution is mathematically equivalent to serial execution.
- **Multi-Version Concurrency Control (MVCC)**: A concurrency control technique where each update creates a new timestamped version of a row rather than overwriting it in place, allowing readers to read a consistent snapshot without blocking concurrent writers.
- **Two-Phase Locking (2PL)**: A pessimistic locking protocol divided into a Growing Phase (acquiring locks) and a Shrinking Phase (releasing locks) to guarantee serializability.

## Detailed Explanation

### 1. The ANSI SQL-92 Isolation Matrix
The SQL-92 standard defines isolation levels by which phenomena they permit:

| Isolation Level | Dirty Read | Non-Repeatable Read | Phantom Read |
| :--- | :--- | :--- | :--- |
| **Read Uncommitted** | **Allowed** | **Allowed** | **Allowed** |
| **Read Committed** | *Prevented* | **Allowed** | **Allowed** |
| **Repeatable Read** | *Prevented* | *Prevented* | **Allowed** (SQL-92 spec)* |
| **Serializable** | *Prevented* | *Prevented* | *Prevented* |

*\*Note on Real Implementations*: In MySQL InnoDB, Repeatable Read also prevents Phantom Reads using **Next-Key Locks** (combining Record Lock + Gap Lock). In PostgreSQL, Repeatable Read uses Snapshot Isolation, which prevents Phantom Reads but remains vulnerable to Write Skew.

### 2. Implementation Mechanisms: Pessimistic 2PL vs Optimistic MVCC
- **Pessimistic Concurrency (Two-Phase Locking / 2PL)**:
  - Transactions acquire Shared (S) locks for reading and Exclusive (X) locks for writing.
  - Multiple transactions can hold S-locks concurrently, but an X-lock requires exclusive access.
  - *Downside*: Readers block writers, and writers block readers. High lock contention kills throughput under heavy read traffic.
- **Optimistic Concurrency (MVCC - The Modern Standard)**:
  - Used by PostgreSQL, MySQL (InnoDB), Oracle, and SQL Server.
  - **Fundamental Rule**: *Readers never block writers, and writers never block readers.*
  - When a row is updated, the database does not overwrite the old tuple; it creates a new version with metadata tracking the transaction ID (e.g., `xmin` creation transaction, `xmax` deletion transaction in PostgreSQL).
  - When Transaction A begins a query, it takes a Snapshot. It reads only tuple versions committed prior to its snapshot, completely ignoring in-flight or subsequent modifications by other transactions.

### 3. Write Skew: The Classic Concurrency Bug in Snapshot Isolation
Consider a hospital where at least one on-call doctor must be on duty at all times. Currently, Doctors Alice and Bob are both on-call (`count = 2`).
1. Doctor Alice initiates a request to take time off. Her transaction checks `SELECT COUNT(*) WHERE on_call = true`. The count is 2.
2. Simultaneously, Doctor Bob initiates a request to take time off. His transaction checks `SELECT COUNT(*) WHERE on_call = true`. His snapshot also returns 2.
3. Alice's transaction updates Alice's record to `on_call = false` and commits.
4. Bob's transaction updates Bob's record to `on_call = false` and commits.
5. **Result**: Both transactions committed cleanly under Snapshot Isolation without row-level conflicts because they modified *disjoint rows*. However, the total on-call doctors is now `0`, violating the hospital's invariant!
**Solution**: True Serializable isolation via Serializable Snapshot Isolation (SSI) or explicit locking (`SELECT ... FOR UPDATE`).

## Code Examples

### Example 1: Basic Usage - Demonstrating Isolation Levels & Dirty Read Prevention
```python
import sqlite3
import threading
import time

def setup_database():
    conn = sqlite3.connect("test_bank.db")
    cur = conn.cursor()
    cur.execute("CREATE TABLE IF NOT EXISTS accounts (id INT PRIMARY KEY, balance REAL)")
    cur.execute("DELETE FROM accounts")
    cur.execute("INSERT INTO accounts VALUES (1, 1000.0)")
    conn.commit()
    conn.close()

def transaction_updater():
    """Simulates an uncommitted balance update."""
    conn = sqlite3.connect("test_bank.db")
    cur = conn.cursor()
    print("[T1] Deducting $500 from account 1 (Uncommitted)...")
    cur.execute("UPDATE accounts SET balance = balance - 500 WHERE id = 1")
    time.sleep(1.0)  # Hold uncommitted state
    print("[T1] Rolling back transaction!")
    conn.rollback()  # Rollback changes
    conn.close()

def transaction_reader():
    """Reads account balance under Read Committed isolation."""
    time.sleep(0.3)
    conn = sqlite3.connect("test_bank.db")
    cur = conn.cursor()
    # SQLite in WAL mode enforces Read Committed / Snapshot Isolation
    cur.execute("SELECT balance FROM accounts WHERE id = 1")
    row = cur.fetchone()
    print(f"[T2 - Read Committed] Observed Balance: ${row[0]}")  # Sees 1000.0, NOT 500.0!
    conn.close()

setup_database()
t1 = threading.Thread(target=transaction_updater)
t2 = threading.Thread(target=transaction_reader)
t1.start(); t2.start()
t1.join(); t2.join()
```
**Explanation:** This code demonstrates dirty read prevention. Transaction 1 modifies a balance to $500 but has not committed. Under Read Committed isolation, concurrent Transaction 2 cannot observe the uncommitted modification; it reads the clean $1,000 balance. When T1 rolls back, T2 has avoided acting on corrupted data.

### Example 2: Practical Application - Lost Update Prevention via `SELECT ... FOR UPDATE`
```python
import sqlite3
import threading
import time

def transfer_funds_pessimistic(thread_id: int, lock: threading.Lock):
    """
    Demonstrates explicit row-level locking (SELECT ... FOR UPDATE simulation)
    to prevent Lost Update anomalies in concurrent balance increments.
    """
    conn = sqlite3.connect("test_bank.db")
    cur = conn.cursor()
    
    # In production PostgreSQL / MySQL:
    # BEGIN;
    # SELECT balance FROM accounts WHERE id = 1 FOR UPDATE;
    with lock:  # Simulates row-level exclusive lock
        cur.execute("SELECT balance FROM accounts WHERE id = 1")
        current_balance = cur.fetchone()[0]
        time.sleep(0.01)  # Simulate network / calculation delay
        new_balance = current_balance + 100.0
        cur.execute("UPDATE accounts SET balance = ? WHERE id = 1", (new_balance,))
        conn.commit()
        print(f"[Thread {thread_id}] Updated balance to: {new_balance}")
    
    conn.close()

# Run two concurrent transfers of $100 simultaneously
db_lock = threading.Lock()
t1 = threading.Thread(target=transfer_funds_pessimistic, args=(1, db_lock))
t2 = threading.Thread(target=transfer_funds_pessimistic, args=(2, db_lock))
t1.start(); t2.start()
t1.join(); t2.join()
```
**Explanation:** This code demonstrates lost update prevention. When two transactions execute read-modify-write operations concurrently without pessimistic locking, both read the original balance and overwrite each other's additions. Using `SELECT ... FOR UPDATE` acquires an exclusive lock on the row, serializing modifications.

### Example 3: Advanced Pattern - In-Memory Multi-Version Concurrency Control (MVCC) Engine
```python
from typing import Dict, List, Optional
import time

class MVCCRecord:
    def __init__(self, key: str, value: str, created_tx: int):
        self.key = key
        self.value = value
        self.created_tx = created_tx    # xmin: Transaction that inserted this version
        self.deleted_tx: Optional[int] = None  # xmax: Transaction that deleted/overwrote this

class MVCCDatabase:
    """
    Conceptual implementation of MVCC snapshot isolation (PostgreSQL model).
    Readers read snapshot based on transaction ID without locking writers.
    """
    def __init__(self):
        self.versions: Dict[str, List[MVCCRecord]] = {}
        self.global_tx_counter = 0

    def begin_transaction(self) -> int:
        self.global_tx_counter += 1
        return self.global_tx_counter

    def write(self, tx_id: int, key: str, value: str):
        if key not in self.versions:
            self.versions[key] = []
        # Mark previous active version as deleted by current transaction
        for record in self.versions[key]:
            if record.deleted_tx is None:
                record.deleted_tx = tx_id
        # Append new version created by current transaction
        self.versions[key].append(MVCCRecord(key, value, created_tx=tx_id))

    def read(self, tx_id: int, key: str) -> Optional[str]:
        """Reads consistent snapshot: visible if created_tx <= tx_id and not deleted before tx_id."""
        if key not in self.versions:
            return None
        for record in reversed(self.versions[key]):
            # A record is visible to tx_id if:
            # 1. It was created before or by this transaction
            # 2. It was NOT deleted, OR deleted by a future transaction
            if record.created_tx <= tx_id:
                if record.deleted_tx is None or record.deleted_tx > tx_id:
                    return record.value
        return None

# Demonstration
db = MVCCDatabase()
tx1 = db.begin_transaction()  # TX 1 starts
db.write(tx1, "user:101", "Alice - Active")

tx2 = db.begin_transaction()  # TX 2 starts (Snapshot at TX 2)
tx3 = db.begin_transaction()  # TX 3 updates data
db.write(tx3, "user:101", "Alice - Suspended")

# TX 2 reads user:101: Even though TX 3 changed it, TX 2 sees its consistent snapshot!
print(f"TX 2 Snapshot Read: {db.read(tx2, 'user:101')}")  # Returns 'Alice - Active'
print(f"TX 4 Fresh Read:    {db.read(4, 'user:101')}")        # Returns 'Alice - Suspended'
```
**Explanation:** This code models PostgreSQL-style MVCC. Each record stores `xmin` (`created_tx`) and `xmax` (`deleted_tx`). A transaction sees only records created before its start time and not deleted before its start time. Writers append new records rather than overwriting old ones, enabling non-blocking concurrent reads.

## Common Mistakes
1. **Confusing Non-Repeatable Read with Phantom Read**:
   - *Non-Repeatable Read*: Focuses on **row modifications or deletes** (`UPDATE` or `DELETE` on existing rows). A single row read twice returns different column values. Prevented by row-level shared locks.
   - *Phantom Read*: Focuses on **row insertions** (`INSERT` of new rows). A range query (`WHERE age > 30`) returns additional rows that did not exist before. Prevented by range/gap locks or predicate locks.
2. **Assuming Repeatable Read Prevents All Concurrency Anomalies**: Assuming Repeatable Read eliminates all bugs. As demonstrated by the on-call doctors problem, Snapshot Isolation (Repeatable Read) is vulnerable to **Write Skew**.
3. **Table Bloat in MVCC**: Forgetting that MVCC never deletes records in place. Dead row versions remain on disk until cleaned up by an asynchronous background process (`VACUUM` in PostgreSQL). Long-running transactions hold open old snapshots, preventing `VACUUM` from reclaiming dead tuples and causing severe disk bloat.
4. **Blindly Choosing Serializable for Everything**: Selecting Serializable isolation for all tables without considering performance. High concurrency under Serializable causes high transaction rollback rates (`could not serialize access`), requiring extensive application-level retry logic.

## Best Practices
- **Use Read Committed as Default**: For 90%+ of standard web application workloads, Read Committed provides the optimal balance of high throughput and protection against dirty reads.
- **Use `SELECT ... FOR UPDATE` for Financial / Counter Logic**: When performing read-modify-write operations on critical balances or inventory stocks, use explicit row-level locking to prevent lost updates under Read Committed.
- **Keep Transactions As Short As Possible**: Never include external HTTP API calls, third-party payment gateway requests, or user input prompts inside a database transaction block. Long transactions hold database locks and bloat MVCC undo logs.
- **Implement Application-Level Retries for Serializable Transactions**: When using Serializable isolation, always wrap transaction execution in a retry loop that handles database serialization conflicts (PostgreSQL error code `40001`).

## Practice Tips
- Open two separate terminal windows with `psql` or `mysql` CLI clients, initiate concurrent transactions with `BEGIN;`, and manually simulate Dirty Reads, Non-Repeatable Reads, and Deadlocks.
- Inspect the default isolation level of PostgreSQL using `SHOW default_transaction_isolation;` and MySQL using `SELECT @@transaction_isolation;`.
- Experiment with PostgreSQL's `VACUUM VERBOSE table_name;` after performing 100,000 updates to observe dead tuple reclamation.

## Technical Interview & Discussion Deep Dive (College Campus & Fresher Focus)

### 1. High-Frequency Interview Comparison Table
| Isolation Level | Dirty Read | Non-Repeatable Read | Phantom Read | Typical Implementation | Default in |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Read Uncommitted**| Yes | Yes | Yes | Reads uncommitted dirty pages | Rarely used |
| **Read Committed**  | **No** | Yes | Yes | MVCC (New snapshot per query) | **PostgreSQL, Oracle, SQL Server** |
| **Repeatable Read** | **No** | **No** | Engine Dependent | MVCC (Snapshot per transaction) + Next-Key Locks | **MySQL InnoDB** |
| **Serializable**    | **No** | **No** | **No** | Strict 2PL or SSI (Serializable Snapshot Isolation) | CockroachDB |

---

## Frequently Asked Campus Interview Questions

### Q1: What is the exact difference between a Non-Repeatable Read and a Phantom Read?
**Model Answer:**
1. **Type of SQL Operation**:
   - Non-Repeatable Read occurs when a concurrent transaction **updates or deletes** existing rows.
   - Phantom Read occurs when a concurrent transaction **inserts** brand new rows that satisfy a search condition.
2. **Locking Requirement to Prevent**:
   - To prevent Non-Repeatable Read in lock-based engines, you only need **Row-Level Shared Locks** on the accessed rows to prevent them from being modified.
   - Row-level locks *cannot* prevent Phantom Reads because the newly inserted rows do not exist yet when the query runs; there are no existing row locks to acquire! Preventing Phantom Reads requires **Gap Locks / Next-Key Locks** (locking the gaps between index entries) or full **Predicate Locks**.
3. **Example**:
   - *Non-Repeatable Read*: Query 1 reads User 5's salary as $50,000. T2 updates User 5's salary to $60,000 and commits. Query 1 re-reads User 5 and sees $60,000.
   - *Phantom Read*: Query 1 runs `SELECT * FROM users WHERE salary > 50000` and gets 3 rows. T2 inserts a new employee with salary $70,000 and commits. Query 1 re-runs the exact same query and gets 4 rows.

### Q2: How does Multi-Version Concurrency Control (MVCC) eliminate read locks without blocking writes?
**Model Answer:**
In traditional 2PL locking, a reader must acquire a shared lock on a row, preventing any writer from acquiring an exclusive lock on that row until the reader finishes.
**MVCC eliminates this bottleneck** by ensuring that updates do not overwrite data in place:
1. When a transaction updates a row, it creates a new physical version of that row with metadata indicating the current transaction's ID.
2. The old version remains in storage (or is moved to an Undo Log).
3. When a reader queries the database, it reads a consistent snapshot of the data based on its transaction start timestamp. The reader simply inspects the older, committed version of the row, completely ignoring the newer uncommitted version being created by the writer.
4. As a result, **readers never block writers, and writers never block readers**.

### Q3: What is the Lost Update problem, and how do you resolve it?
**Model Answer:**
The Lost Update problem occurs when two transactions read the same initial data concurrently, calculate new values independently, and commit their updates. The transaction that commits second inadvertently overwrites the update made by the first transaction without incorporating its changes.
**Example**: Account balance is $100. T1 and T2 both read $100. T1 adds $20 and writes $120. T2 adds $50 and writes $150. The final balance becomes $150 instead of $170; T1's $20 deposit is completely lost.
**Resolution**:
1. **Pessimistic Locking**: Use `SELECT ... FOR UPDATE` to lock the target row exclusively before reading, forcing the second transaction to wait.
2. **Atomic In-Place Updates**: Use atomic database arithmetic: `UPDATE accounts SET balance = balance + 20 WHERE id = 1;`.
3. **Optimistic Locking**: Add a `version` column to the table. Update with `WHERE id = 1 AND version = current_version`. If another transaction incremented the version first, the update affects 0 rows, prompting an application retry.

### Q4: Why does MySQL InnoDB choose Repeatable Read as its default isolation level, while PostgreSQL chooses Read Committed?
**Model Answer:**
- **MySQL's Historical Reason**: In older versions of MySQL, database replication and point-in-time recovery relied on **statement-based binary logging** (`binlog_format = STATEMENT`). Under Read Committed, if transactions committed out of execution order, executing the raw SQL statements in the binary log on a replica would produce different results than the master. Repeatable Read with Next-Key Locking ensured strict serializable order in statement-based replication.
- **PostgreSQL's Reason**: PostgreSQL was architected around MVCC from inception. Under Read Committed, each SQL statement within a transaction sees a fresh snapshot of the latest committed data, drastically reducing transaction serialization failures and rollbacks while providing high concurrency for typical web applications.

### Q5: What is Write Skew, and why does Snapshot Isolation fail to prevent it?
**Model Answer:**
Write Skew occurs under Snapshot Isolation when two concurrent transactions read overlapping datasets, verify a shared constraint, modify **different, disjoint rows**, and commit successfully.
Because neither transaction modified the same physical row, Snapshot Isolation detects no write-write conflict and allows both to commit. However, the combination of their changes violates a global integrity constraint (e.g., the two on-call doctors simultaneously booking time off).
Snapshot Isolation fails to prevent Write Skew because it only checks for conflicts on **identical rows written**. To prevent Write Skew, a database must use **Serializable Snapshot Isolation (SSI)**—which tracks read-write dependency cycles (si-edges)—or developers must enforce explicit locking via `SELECT ... FOR UPDATE`.

## Related Concepts
- **Prerequisites:** ACID Properties, Transactions, SQL Basics.
- **Next Steps:** Database Recovery & Logging (WAL), B+ Trees & Indexing, Query Optimization.

## Quick Reference
```sql
-- Set Transaction Isolation Level in ANSI SQL
SET TRANSACTION ISOLATION LEVEL READ COMMITTED;
SET TRANSACTION ISOLATION LEVEL REPEATABLE READ;
SET TRANSACTION ISOLATION LEVEL SERIALIZABLE;

-- Explicit Pessimistic Locking to Prevent Lost Update
BEGIN;
SELECT balance FROM accounts WHERE id = 10 FOR UPDATE;
UPDATE accounts SET balance = balance + 50 WHERE id = 10;
COMMIT;
```
