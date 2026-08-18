# Database Recovery and Logging

## Overview
Database Recovery and Logging systems guarantee the **Atomicity** and **Durability** properties of ACID in modern Relational Database Management Systems (RDBMS). Because writing modified data pages directly to random disk sectors on every transaction commit is prohibitively slow, databases buffer data modifications in volatile RAM (the Buffer Pool) and rely on **Write-Ahead Logging (WAL)**. If power fails or the database crashes, the recovery subsystem replays the log to restore the exact state of committed transactions while undoing changes from incomplete transactions. In campus placements and fresher technical interviews, mastering WAL, buffer pool policies (Steal/No-Force), checkpointing, and the ARIES recovery algorithm is a hallmark of deep systems knowledge.

## Key Concepts
- **Volatile vs Non-Volatile Storage**: Volatile memory (RAM Buffer Pool) loses all contents upon power loss; non-volatile storage (SSD/HDD) retains data across reboots.
- **Write-Ahead Logging (WAL)**: The fundamental protocol requiring that any log record describing a database change must be written to non-volatile storage *before* the corresponding modified database page is written to disk.
- **Log Sequence Number (LSN)**: A monotonically increasing integer assigned to each log record. Both data pages and log records store LSNs to track modification state.
- **Steal vs No-Steal Policy**:
  - *Steal*: The buffer pool can write a dirty frame containing uncommitted changes to disk to free RAM for another transaction (requires UNDO logging).
  - *No-Steal*: Uncommitted changes can *never* be written to disk.
- **Force vs No-Force Policy**:
  - *Force*: All pages modified by a transaction must be flushed to disk before the transaction commits.
  - *No-Force*: Modified pages can remain dirty in volatile RAM after commit (requires REDO logging).
- **Fuzzy Checkpointing**: Periodically writing the current state of active transactions and dirty buffer pool pages to disk without pausing normal query processing.
- **ARIES Algorithm**: The industry-standard recovery algorithm (Algorithms for Recovery and Isolation Exploiting Semantics) consisting of three phases: Analysis, Redo, and Undo.
- **Compensation Log Record (CLR)**: A log record written during transaction rollback that records the undo action, ensuring that recovery itself is crash-safe and idempotent.

## Detailed Explanation

### 1. The Write-Ahead Logging (WAL) Invariants
WAL is governed by two core rules:
1. **Rule 1 (Undo Rule)**: Before a dirty data page in RAM is flushed to disk, the log record containing the *Undo* information for that modification must already be flushed to non-volatile storage.
2. **Rule 2 (Redo Rule)**: Before a transaction is reported to the client as committed, the `COMMIT` log record must be flushed to non-volatile storage (via `fsync`).

### 2. Why Is WAL Fast? (Sequential vs Random I/O)
If the database flushed actual modified table rows to disk on every commit, each commit would require multiple random disk writes to update various data pages, primary key B+ Trees, and secondary index B+ Trees across the storage volume.
In contrast, WAL records are appended sequentially to a single contiguous log file. **Sequential disk writes achieve orders of magnitude higher throughput** than random disk writes, especially on spinning disks and flash storage with write-amplification constraints.

### 3. Buffer Pool Management: Steal / No-Force
Modern databases (PostgreSQL, MySQL InnoDB, Oracle) universally choose **STEAL + NO-FORCE**:
- **Why STEAL?** In real workloads, transactions modify more data than can fit in RAM. A No-Steal policy would abort transactions whenever the buffer pool fills up. STEAL allows the buffer pool to evict dirty pages to disk, but requires **UNDO logging** to reverse uncommitted writes if the transaction aborts.
- **Why NO-FORCE?** Requiring every commit to synchronously flush all its dirty data pages to disk destroys throughput. NO-FORCE allows dirty pages to linger in RAM, flushing them asynchronously in batches, but requires **REDO logging** to reconstruct committed changes lost from RAM during a crash.

### 4. The ARIES Recovery Algorithm
When an RDBMS restarts following a crash, ARIES executes three sequential phases:
1. **Analysis Phase**:
   - Scans the log forward from the most recent Checkpoint.
   - Reconstructs the **Dirty Page Table (DPT)** (pages in RAM that had not been flushed to disk) and the **Transaction Table (TT)** (active transactions at the moment of the crash, known as "loser transactions").
2. **Redo Phase ("Repeating History")**:
   - Scans forward from the oldest unwritten change identified in the DPT.
   - Re-executes all logged operations—both committed *and* uncommitted—restoring the exact physical state of the database immediately prior to the crash.
3. **Undo Phase ("Rolling Back Losers")**:
   - Scans backward through the log.
   - Reverses all modifications made by active transactions that never committed before the crash.
   - Writes a **Compensation Log Record (CLR)** for each undone change to ensure idempotency.

## Code Examples

### Example 1: Basic Usage - Write-Ahead Logger & In-Memory Buffer Pool Simulator
```python
import os
import json
from typing import Dict, Any

class WriteAheadLogger:
    """Simulates a WAL engine adhering to the Write-Ahead Logging invariant."""
    def __init__(self, log_path: str = "database_wal.log"):
        self.log_path = log_path
        self.lsn_counter = 0
        # Initialize or clear log file
        with open(self.log_path, "w") as f: f.write("")

    def append_log(self, tx_id: int, op_type: str, page_id: int, old_val: Any, new_val: Any) -> int:
        self.lsn_counter += 1
        record = {
            "lsn": self.lsn_counter,
            "tx_id": tx_id,
            "type": op_type,
            "page_id": page_id,
            "old_val": old_val,
            "new_val": new_val
        }
        # Synchronously append and flush to disk (simulates fsync)
        with open(self.log_path, "a") as f:
            f.write(json.dumps(record) + "\n")
            f.flush()
            os.fsync(f.fileno())
        return self.lsn_counter

class BufferPool:
    def __init__(self, wal: WriteAheadLogger):
        self.wal = wal
        self.pages: Dict[int, Any] = {}
        self.page_lsn: Dict[int, int] = {}
        self.disk_storage: Dict[int, Any] = {}

    def update_page(self, tx_id: int, page_id: int, new_val: Any):
        old_val = self.pages.get(page_id, self.disk_storage.get(page_id, None))
        # WAL Invariant: Write to log BEFORE updating RAM page
        lsn = self.wal.append_log(tx_id, "UPDATE", page_id, old_val, new_val)
        self.pages[page_id] = new_val
        self.page_lsn[page_id] = lsn
        print(f"[BufferPool] Updated Page {page_id} to '{new_val}' (Page LSN: {lsn})")

    def flush_page_to_disk(self, page_id: int):
        # Steal / Flush policy: Write dirty page to persistent table storage
        if page_id in self.pages:
            self.disk_storage[page_id] = self.pages[page_id]
            print(f"[Disk Storage] Page {page_id} flushed to disk.")

wal = WriteAheadLogger()
bp = BufferPool(wal)
bp.update_page(tx_id=1, page_id=101, new_val="User:Alice Balance:500")
bp.flush_page_to_disk(101)
```
**Explanation:** This code demonstrates the Write-Ahead Logging invariant. The system writes and flushes (`fsync`) the update record containing both old and new values to the append-only log file *before* applying changes to the buffer pool page or writing it to table storage.

### Example 2: Practical Application - ARIES-Style Crash Recovery Simulator (Redo & Undo)
```python
import json
from typing import List, Dict, Any

def run_aries_recovery(wal_records: List[Dict[str, Any]]):
    """
    Executes Analysis, Redo, and Undo phases on raw WAL records after a crash.
    """
    print("\n--- PHASE 1: ANALYSIS ---")
    active_transactions = set()
    committed_transactions = set()
    
    for record in wal_records:
        tx_id = record["tx_id"]
        if record["type"] == "BEGIN":
            active_transactions.add(tx_id)
        elif record["type"] == "COMMIT":
            active_transactions.remove(tx_id)
            committed_transactions.add(tx_id)

    print(f"Committed Transactions: {committed_transactions}")
    print(f"Loser Transactions to Rollback: {active_transactions}")

    print("\n--- PHASE 2: REDO (Repeating History) ---")
    simulated_db_state = {}
    for record in wal_records:
        if record["type"] == "UPDATE":
            page = record["page_id"]
            simulated_db_state[page] = record["new_val"]
            print(f"[REDO] Applied change to Page {page} -> {record['new_val']}")

    print("\n--- PHASE 3: UNDO (Reversing Losers) ---")
    # Scan backwards to undo loser transactions
    for record in reversed(wal_records):
        if record["type"] == "UPDATE" and record["tx_id"] in active_transactions:
            page = record["page_id"]
            simulated_db_state[page] = record["old_val"]
            print(f"[UNDO] Rolled back Page {page} to {record['old_val']} (TX {record['tx_id']})")

    print("\n--- RECOVERY COMPLETED ---")
    print(f"Consistent Database State: {simulated_db_state}")

# Simulated WAL containing:
# TX 1: Commits cleanly
# TX 2: In-flight when power crashed!
log_stream = [
    {"lsn": 1, "tx_id": 1, "type": "BEGIN"},
    {"lsn": 2, "tx_id": 1, "type": "UPDATE", "page_id": 10, "old_val": "Bal: 100", "new_val": "Bal: 150"},
    {"lsn": 3, "tx_id": 1, "type": "COMMIT"},
    {"lsn": 4, "tx_id": 2, "type": "BEGIN"},
    {"lsn": 5, "tx_id": 2, "type": "UPDATE", "page_id": 20, "old_val": "Bal: 500", "new_val": "Bal: 200"},
    # <-- POWER CRASH OCCURS HERE! -->
]

run_aries_recovery(log_stream)
```
**Explanation:** This code demonstrates the three phases of ARIES recovery. Analysis identifies that Transaction 1 committed while Transaction 2 was interrupted by the crash. Redo applies all historical updates to reach the exact state at the time of the crash. Undo scans in reverse to roll back uncommitted changes made by Transaction 2.

### Example 3: Advanced Pattern - Fuzzy Checkpointing Architecture
```python
class FuzzyCheckpointManager:
    """
    Demonstrates Fuzzy Checkpointing: recording dirty pages and active transactions
    without blocking active database operations.
    """
    def __init__(self):
        self.active_tx_table = {}    # tx_id -> last_lsn
        self.dirty_page_table = {}    # page_id -> rec_lsn (first LSN that dirtied the page)

    def record_update(self, tx_id: int, page_id: int, lsn: int):
        self.active_tx_table[tx_id] = lsn
        if page_id not in self.dirty_page_table:
            self.dirty_page_table[page_id] = lsn

    def page_flushed_to_disk(self, page_id: int):
        if page_id in self.dirty_page_table:
            del self.dirty_page_table[page_id]

    def create_checkpoint(self, checkpoint_lsn: int) -> dict:
        """
        Creates checkpoint snapshot without stopping transaction processing.
        Recovery can start Redo from the minimum rec_lsn in the Dirty Page Table.
        """
        min_redo_lsn = min(self.dirty_page_table.values()) if self.dirty_page_table else checkpoint_lsn
        checkpoint_record = {
            "checkpoint_lsn": checkpoint_lsn,
            "min_redo_lsn": min_redo_lsn,
            "active_transactions": dict(self.active_tx_table),
            "dirty_pages": dict(self.dirty_page_table)
        }
        print(f"[CHECKPOINT] Created at LSN {checkpoint_lsn}. Min Redo LSN: {min_redo_lsn}")
        return checkpoint_record

cp_mgr = FuzzyCheckpointManager()
cp_mgr.record_update(tx_id=1, page_id=5, lsn=10)
cp_mgr.record_update(tx_id=2, page_id=8, lsn=15)
cp_mgr.page_flushed_to_disk(5)
cp = cp_mgr.create_checkpoint(checkpoint_lsn=20)
```
**Explanation:** This code illustrates fuzzy checkpointing. Instead of halting all transactions to flush all dirty memory pages to disk, the database records metadata: which transactions are currently active and which pages remain dirty in RAM along with their oldest unwritten LSN (`min_redo_lsn`). During crash recovery, the engine knows exactly which segment of the log needs replaying.

## Common Mistakes
1. **Assuming Committing Writes Data Directly to Tables**: Believing `COMMIT` writes rows to the table's data file. Writing to data files occurs asynchronously in background buffer pool flushes. The commit operation only writes sequentially to the Write-Ahead Log.
2. **Confusing Undo Logs with Redo Logs**:
   - *Redo Log*: Used to reconstruct committed changes lost from volatile RAM during a crash (Durability).
   - *Undo Log*: Used to reverse modifications from uncommitted transactions (Atomicity) and to support Multi-Version Concurrency Control (MVCC) snapshots.
3. **Disabling `fsync` for Benchmark Vanity**: Setting `innodb_flush_log_at_trx_commit = 0` or PostgreSQL `fsync = off` to inflate artificial write benchmark scores. If the server loses power, recent transactions are permanently lost and the database files can suffer unrecoverable page corruption.
4. **Failing to Account for Crashes During Recovery**: Assuming that crashes only occur during normal operation. A power failure can happen while the system is already recovering from a previous crash. ARIES solves this by logging Compensation Log Records (CLRs) during the Undo phase, ensuring idempotency.

## Best Practices
- **Never Disable `fsync` in Production**: Ensure that WAL commits execute synchronous flushes to non-volatile storage to guarantee ACID Durability.
- **Tune Checkpoint Frequency**:
  - Checkpointing too frequently causes high disk I/O and I/O spikes.
  - Checkpointing too infrequently causes crash recovery to take tens of minutes as thousands of log segments must be scanned.
- **Place WAL on Dedicated High-Speed NVMe Storage**: Separate the WAL storage volume from table data storage volumes so that sequential log flushes never compete with random query reads for disk IOPS.

## Practice Tips
- Inspect PostgreSQL Write-Ahead Log settings using `SHOW wal_level;` and `SHOW archive_mode;`.
- Trace InnoDB redo logging statistics in MySQL using `SHOW ENGINE INNODB STATUS\G` and inspect the `LOG` section (Log sequence number, Log flushed up to, Last checkpoint at).
- Simulate an unexpected crash by killing a test database container (`docker kill -s 9 db_container`) and inspect the startup recovery logs.

## Technical Interview & Discussion Deep Dive (College Campus & Fresher Focus)

### 1. High-Frequency Interview Comparison Table
| Buffer Pool Policy | Meaning | Requires Logging? | Performance Impact |
| :--- | :--- | :--- | :--- |
| **STEAL** | Buffer pool may flush dirty uncommitted pages to disk | **Requires UNDO Log** | High (memory flexibility) |
| **NO-STEAL** | Buffer pool cannot write uncommitted pages to disk | No Undo needed | Poor (transactions limited by RAM) |
| **FORCE** | Buffer pool must flush all dirty pages to disk on commit | No Redo needed | Catastrophic (random disk I/O per commit) |
| **NO-FORCE** | Buffer pool may leave dirty pages in RAM on commit | **Requires REDO Log** | **Optimal (Batched background I/O)** |

---

## Frequently Asked Campus Interview Questions

### Q1: What is Write-Ahead Logging (WAL), and why is it faster than writing data directly to disk?
**Model Answer:**
Write-Ahead Logging is an ACID recovery protocol dictating that any modification to a database page must be recorded in an append-only log on non-volatile storage *before* the dirty page itself is written to disk. Furthermore, a transaction is not committed until its `COMMIT` log record is safely flushed to disk.
**Why it is faster:**
1. Writing updated database pages directly requires **random disk I/O** across multiple pages, index trees, and storage files. Random writes have high seek times and low IOPS.
2. WAL appends log records to a single contiguous file using **sequential disk I/O**, which is orders of magnitude faster. Once the sequential log write completes, the transaction is safely durable; modified data pages can linger in RAM and be flushed asynchronously in batches.

### Q2: Why do enterprise databases use a STEAL / NO-FORCE buffer pool management policy?
**Model Answer:**
- **STEAL**: Allows the buffer pool to evict a dirty page to disk even if the modifying transaction has not yet committed. This is necessary because long-running transactions or bulk inserts can easily exceed physical RAM capacity. Because uncommitted data might land on disk, the system requires **UNDO logging** to roll back those changes if the transaction aborts.
- **NO-FORCE**: Allows a transaction to commit without immediately forcing all its dirty data pages to disk. This is necessary for write performance. Because committed updates remain in volatile RAM, the system requires **REDO logging** to reconstruct those updates if power fails.
- The combination of STEAL + NO-FORCE provides optimal memory utilization and write throughput.

### Q3: What is the ARIES recovery algorithm, and what are its three phases?
**Model Answer:**
ARIES (Algorithms for Recovery and Isolation Exploiting Semantics) is the industry-standard algorithm used for crash recovery:
1. **Analysis Phase**: Scans the log forward from the last checkpoint. It identifies all active transactions at the time of the crash (the "loser" transactions) and rebuilds the Dirty Page Table to determine the oldest log record needed for recovery.
2. **Redo Phase ("Repeating History")**: Scans forward from the oldest unwritten change. It re-executes all logged actions (both committed and uncommitted) to restore the exact physical database state immediately before the crash.
3. **Undo Phase**: Scans backward through the log. It rolls back the changes made by all loser transactions in reverse chronological order, writing Compensation Log Records (CLRs) to guarantee that recovery itself is crash-safe and idempotent.

### Q4: What happens if the database crashes AGAIN while executing crash recovery?
**Model Answer:**
The database handles crashes during recovery cleanly due to **Compensation Log Records (CLRs)** and the **idempotency of REDO operations**:
- When the Undo phase rolls back a change, it writes a CLR to the log containing an `UndoNextLSN` pointer that skips already-undone actions.
- If the system crashes midway through recovery, upon rebooting it runs ARIES again from the checkpoint.
- During the subsequent Redo phase, it repeats history including the CLRs. When it enters the Undo phase, it inspects the CLRs and resumes rolling back only the remaining unfinished operations without re-executing already-undone work.

### Q5: What is a Fuzzy Checkpoint and why is it preferred over a Naive Checkpoint?
**Model Answer:**
- In a **Naive (Synchronous) Checkpoint**, the database halts all query processing, flushes every dirty buffer page to disk, and writes a checkpoint record. This causes severe latency spikes and stalls active transactions.
- In a **Fuzzy Checkpoint**, the database does **not stop active queries** or force all dirty pages to disk immediately. Instead, it records the current Dirty Page Table (listing pages currently dirty in RAM and their oldest modification LSN) and active transactions. The database can then flush pages in the background, keeping normal query processing responsive.

## Related Concepts
- **Prerequisites:** ACID Properties, Transactions, File Systems, Virtual Memory.
- **Next Steps:** Transaction Isolation Levels, Database Sharding, Distributed Consensus (Raft/Paxos).

## Quick Reference
```sql
-- PostgreSQL WAL Inspection
SELECT pg_current_wal_lsn();
SHOW wal_level;

-- MySQL InnoDB Redo Log Status
SHOW ENGINE INNODB STATUS;
-- Look at: Log sequence number vs Log flushed up to
```
