from django.core.management.base import BaseCommand
from tutor.models import Question

class Command(BaseCommand):
    help = 'Seeds the database with initial questions'

    def handle(self, *args, **kwargs):
        questions_data = [
            # Python Basics
            {"text": "What is the output of print(type([]))?", "correct_answer": "<class 'list'>", "concept": "Python Types", "bloom_level": "Remember", "difficulty": 1},
            {"text": "Which keyword is used to define a function in Python?", "correct_answer": "def", "concept": "Python Syntax", "bloom_level": "Remember", "difficulty": 1},
            {"text": "How do you insert an element at the end of a list?", "correct_answer": "append()", "concept": "Python Lists", "bloom_level": "Understand", "difficulty": 1},
            {"text": "What is the result of 3 ** 2?", "correct_answer": "9", "concept": "Python Operators", "bloom_level": "Apply", "difficulty": 1},
            {"text": "Is Python interpreted or compiled?", "correct_answer": "Interpreted", "concept": "Python Concepts", "bloom_level": "Understand", "difficulty": 2},
            
            # Django
            {"text": "What architecture pattern does Django follow?", "correct_answer": "MVT", "concept": "Django Architecture", "bloom_level": "Remember", "difficulty": 2},
            {"text": "Which file is used to configure database settings in Django?", "correct_answer": "settings.py", "concept": "Django Config", "bloom_level": "Remember", "difficulty": 2},
            {"text": "What is the command to run the development server?", "correct_answer": "python manage.py runserver", "concept": "Django CLI", "bloom_level": "Apply", "difficulty": 1},
            {"text": "What does ORM stand for?", "correct_answer": "Object-Relational Mapping", "concept": "Database", "bloom_level": "Understand", "difficulty": 3},
            {"text": "Which function is used to render a template?", "correct_answer": "render()", "concept": "Django Views", "bloom_level": "Apply", "difficulty": 2},

            # React
            {"text": "What is the virtual DOM?", "correct_answer": "A lightweight copy of the real DOM", "concept": "React Internals", "bloom_level": "Understand", "difficulty": 3},
            {"text": "Which hook is used for side effects?", "correct_answer": "useEffect", "concept": "React Hooks", "bloom_level": "Apply", "difficulty": 2},
            {"text": "How do you pass data from parent to child?", "correct_answer": "Props", "concept": "React Data Flow", "bloom_level": "Understand", "difficulty": 2},
            {"text": "What is JSX?", "correct_answer": "JavaScript XML", "concept": "React Syntax", "bloom_level": "Remember", "difficulty": 1},
            {"text": "Which hook is used to manage state?", "correct_answer": "useState", "concept": "React Hooks", "bloom_level": "Apply", "difficulty": 1},

            # DSA
            {"text": "What is the time complexity of binary search?", "correct_answer": "O(log n)", "concept": "Algorithms", "bloom_level": "Analyze", "difficulty": 3},
            {"text": "Which data structure uses LIFO?", "correct_answer": "Stack", "concept": "Data Structures", "bloom_level": "Remember", "difficulty": 1},
            {"text": "Which data structure uses FIFO?", "correct_answer": "Queue", "concept": "Data Structures", "bloom_level": "Remember", "difficulty": 1},
            {"text": "What is the best case complexity of Bubble Sort?", "correct_answer": "O(n)", "concept": "Sorting", "bloom_level": "Analyze", "difficulty": 2},
            {"text": "What is a hash collision?", "correct_answer": "Two keys hashing to the same index", "concept": "Hashing", "bloom_level": "Understand", "difficulty": 3},

            # System Design
            {"text": "What does CAP stand for?", "correct_answer": "Consistency, Availability, Partition Tolerance", "concept": "Distributed Systems", "bloom_level": "Remember", "difficulty": 4},
            {"text": "What is a Load Balancer?", "correct_answer": "Distributes traffic across servers", "concept": "Scalability", "bloom_level": "Understand", "difficulty": 3},
            {"text": "What is Horizontal Scaling?", "correct_answer": "Adding more machines to the pool", "concept": "Scalability", "bloom_level": "Apply", "difficulty": 3},
            {"text": "What is Vertical Scaling?", "correct_answer": "Adding more power to an existing machine", "concept": "Scalability", "bloom_level": "Apply", "difficulty": 3},
            {"text": "What is Caching used for?", "correct_answer": "Reducing latency and database load", "concept": "Performance", "bloom_level": "Apply", "difficulty": 2},

            # More Python
            {"text": "What is a lambda function?", "correct_answer": "Anonymous function", "concept": "Python Functions", "bloom_level": "Understand", "difficulty": 3},
            {"text": "What is a generator?", "correct_answer": "Function that yields values", "concept": "Python Advanced", "bloom_level": "Analyze", "difficulty": 4},
            {"text": "What is the difference between list and tuple?", "correct_answer": "List is mutable, tuple is immutable", "concept": "Python Types", "bloom_level": "Analyze", "difficulty": 2},
            {"text": "What is a decorator?", "correct_answer": "Function that modifies another function", "concept": "Python Advanced", "bloom_level": "Analyze", "difficulty": 4},
            {"text": "What is PEP 8?", "correct_answer": "Python Style Guide", "concept": "Best Practices", "bloom_level": "Remember", "difficulty": 1},

            # More Django
            {"text": "What is middleware?", "correct_answer": "Hooks into request/response processing", "concept": "Django Core", "bloom_level": "Understand", "difficulty": 4},
            {"text": "What is a Signal?", "correct_answer": "Dispatcher for events", "concept": "Django Core", "bloom_level": "Understand", "difficulty": 4},
            {"text": "What is CSRF?", "correct_answer": "Cross-Site Request Forgery", "concept": "Security", "bloom_level": "Understand", "difficulty": 3},
            {"text": "What is models.ForeignKey used for?", "correct_answer": "Many-to-one relationship", "concept": "Database", "bloom_level": "Apply", "difficulty": 2},
            {"text": "What is models.ManyToManyField used for?", "correct_answer": "Many-to-many relationship", "concept": "Database", "bloom_level": "Apply", "difficulty": 2},

            # More React
            {"text": "What is the Context API?", "correct_answer": "Global state management", "concept": "React State", "bloom_level": "Understand", "difficulty": 3},
            {"text": "What is Redux?", "correct_answer": "State management library", "concept": "React Ecosystem", "bloom_level": "Remember", "difficulty": 3},
            {"text": "What is the difference between class and functional components?", "correct_answer": "Classes use this/state, functions uses hooks", "concept": "React Components", "bloom_level": "Analyze", "difficulty": 2},
            {"text": "What is prop drilling?", "correct_answer": "Passing props through multiple levels", "concept": "React Patterns", "bloom_level": "Understand", "difficulty": 3},
            {"text": "What is a key in a list?", "correct_answer": "Unique identifier for elements", "concept": "React Rendering", "bloom_level": "Apply", "difficulty": 2},

            # More DSA
            {"text": "What is a Binary Search Tree?", "correct_answer": "Left child < Code < Right child", "concept": "Trees", "bloom_level": "Understand", "difficulty": 3},
            {"text": "What is checking for a cycle in a graph?", "correct_answer": "DFS or BFS", "concept": "Graph Algorithms", "bloom_level": "Analyze", "difficulty": 4},
            {"text": "What is dynamic programming?", "correct_answer": "Breaking down problems into subproblems", "concept": "Algorithms", "bloom_level": "Analyze", "difficulty": 5},
            {"text": "What is memoization?", "correct_answer": "Caching results of function calls", "concept": "Optimization", "bloom_level": "Apply", "difficulty": 4},
            {"text": "What is Big O notation?", "correct_answer": "Describes algorithm performance", "concept": "Complexity", "bloom_level": "Understand", "difficulty": 2},

            # More System Design
            {"text": "What is Database Sharding?", "correct_answer": "Partitioning data across servers", "concept": "Database Scaling", "bloom_level": "Analyze", "difficulty": 5},
            {"text": "What is a Microservice?", "correct_answer": "Small, independent service", "concept": "Architecture", "bloom_level": "Understand", "difficulty": 3},
            {"text": "What is SQL vs NoSQL?", "correct_answer": "Structured vs Unstructured data", "concept": "Database", "bloom_level": "Analyze", "difficulty": 2},
            {"text": "What is a CDN?", "correct_answer": "Content Delivery Network", "concept": "Performance", "bloom_level": "Remember", "difficulty": 2},
            {"text": "What is Latency?", "correct_answer": "Time taken for data to travel", "concept": "Networking", "bloom_level": "Understand", "difficulty": 2},

            # --- High-Depth Campus Placement Technical Interview Questions ---
            # Scalability & System Design
            {
                "text": "How do you scale a web application from 100 users to 10 million users step-by-step?",
                "correct_answer": "1. Single box -> 2. Separate dedicated DB -> 3. Horizontal stateless web tier behind Load Balancer -> 4. Redis caching + CDN -> 5. DB Read Replicas (read/write split) -> 6. Asynchronous queues (Kafka/RabbitMQ) -> 7. DB Sharding via consistent hashing + Microservices.",
                "concept": "scalability",
                "category": "system_design",
                "sub_category": "scalability",
                "bloom_level": "Create",
                "difficulty": 4,
                "ideal_duration_seconds": 90,
                "evaluation_rubric": {"architectural_breadth": 0.4, "component_sequencing": 0.3, "bottleneck_awareness": 0.3}
            },
            {
                "text": "What is the difference between Latency and Throughput? Can throughput increase while latency degrades?",
                "correct_answer": "Latency is round-trip time for a single request (ms). Throughput is operations processed per second (RPS/QPS). Yes, under high load, concurrency increases throughput while queuing contention worsens individual latency (tail p99).",
                "concept": "scalability",
                "category": "system_design",
                "sub_category": "scalability",
                "bloom_level": "Analyze",
                "difficulty": 3,
                "ideal_duration_seconds": 60,
                "evaluation_rubric": {"definitions": 0.4, "trade_off_explanation": 0.4, "percentile_awareness": 0.2}
            },
            {
                "text": "What are Cache Penetration, Cache Breakdown (Stampede), and Cache Avalanche, and how do you prevent each?",
                "correct_answer": "Penetration: queries for non-existent keys bypass cache (fix: Bloom Filter or cached nulls). Breakdown/Stampede: high-traffic hotkey expires triggering concurrent DB spikes (fix: distributed mutex or XFetch). Avalanche: mass keys expire simultaneously (fix: TTL jitter).",
                "concept": "scalability",
                "category": "system_design",
                "sub_category": "caching",
                "bloom_level": "Evaluate",
                "difficulty": 4,
                "ideal_duration_seconds": 75,
                "evaluation_rubric": {"distinction": 0.5, "mitigations": 0.5}
            },
            {
                "text": "Why is Modulo Hashing problematic when scaling distributed cache nodes, and how does Consistent Hashing solve it?",
                "correct_answer": "hash(key) % N remaps almost 100% of keys when N changes, causing cluster-wide cache misses. Consistent hashing maps keys and nodes onto a circular 2^32 ring, remapping only 1/N of keys on node changes. Virtual nodes ensure uniform key distribution.",
                "concept": "scalability",
                "category": "system_design",
                "sub_category": "distributed_systems",
                "bloom_level": "Analyze",
                "difficulty": 4,
                "ideal_duration_seconds": 60,
                "evaluation_rubric": {"remapping_math": 0.5, "ring_concept": 0.3, "virtual_nodes": 0.2}
            },
            {
                "text": "How do you manage user session state across horizontally scaled web servers without sticky sessions?",
                "correct_answer": "By making web servers strictly stateless: store sessions in a centralized, highly-available in-memory Redis cluster or issue cryptographically signed stateless client tokens (JWT). Sticky sessions cause load imbalance and fail on node crashes.",
                "concept": "scalability",
                "category": "system_design",
                "sub_category": "statelessness",
                "bloom_level": "Apply",
                "difficulty": 3,
                "ideal_duration_seconds": 50,
                "evaluation_rubric": {"stateless_principle": 0.5, "redis_vs_jwt": 0.5}
            },

            # Operating Systems: Process Synchronization
            {
                "text": "What are the three mandatory criteria that any valid solution to the Critical Section problem must satisfy?",
                "correct_answer": "1. Mutual Exclusion (only one process in critical section). 2. Progress (selection of next entrant cannot be delayed indefinitely). 3. Bounded Waiting (finite bound on how many times others can enter before a waiting process enters, preventing starvation).",
                "concept": "process_synchronization",
                "category": "technical",
                "sub_category": "operating_systems",
                "bloom_level": "Understand",
                "difficulty": 3,
                "ideal_duration_seconds": 60,
                "evaluation_rubric": {"criteria_accuracy": 0.6, "starvation_link": 0.4}
            },
            {
                "text": "What is the fundamental difference between a Mutex and a Binary Semaphore?",
                "correct_answer": "Ownership: A Mutex has thread ownership (only the acquiring thread can unlock). A Binary Semaphore has no ownership (any thread or ISR can signal). Mutex is used for mutual exclusion; Semaphore is used for inter-thread signaling and event synchronization.",
                "concept": "process_synchronization",
                "category": "technical",
                "sub_category": "operating_systems",
                "bloom_level": "Analyze",
                "difficulty": 3,
                "ideal_duration_seconds": 60,
                "evaluation_rubric": {"ownership_distinction": 0.6, "use_case_clarity": 0.4}
            },
            {
                "text": "What is Priority Inversion, and how does the Priority Inheritance Protocol solve it?",
                "correct_answer": "Priority Inversion occurs when a high-priority task blocks on a lock held by a low-priority task, and an unrelated medium-priority task preempts the low-priority task, starving the high-priority task. Priority Inheritance temporarily boosts the low-priority task's priority to match the high-priority task until the lock is released.",
                "concept": "process_synchronization",
                "category": "technical",
                "sub_category": "operating_systems",
                "bloom_level": "Evaluate",
                "difficulty": 4,
                "ideal_duration_seconds": 75,
                "evaluation_rubric": {"scenario_description": 0.5, "pip_solution": 0.5}
            },
            {
                "text": "When is a Spinlock preferred over a Mutex in operating system design?",
                "correct_answer": "On multiprocessor (SMP) systems when the critical section is extremely short (shorter than the overhead of two context switches), and inside OS interrupt handlers where sleeping or yielding the CPU is forbidden.",
                "concept": "process_synchronization",
                "category": "technical",
                "sub_category": "operating_systems",
                "bloom_level": "Apply",
                "difficulty": 3,
                "ideal_duration_seconds": 50,
                "evaluation_rubric": {"smp_context": 0.5, "context_switch_tradeoff": 0.5}
            },

            # Operating Systems: Inter-Process Communication (IPC)
            {
                "text": "Why is Shared Memory the fastest Inter-Process Communication mechanism?",
                "correct_answer": "Because the kernel maps the same physical RAM frame directly into the virtual address spaces of both processes. Data transfer requires zero system calls, zero kernel context switches, and zero intermediate memory copies (Zero-Copy Architecture).",
                "concept": "inter_process_communication",
                "category": "technical",
                "sub_category": "operating_systems",
                "bloom_level": "Analyze",
                "difficulty": 3,
                "ideal_duration_seconds": 50,
                "evaluation_rubric": {"zero_copy": 0.5, "context_switch_avoidance": 0.5}
            },
            {
                "text": "What is the difference between an Anonymous Pipe and a Named Pipe (FIFO)?",
                "correct_answer": "Anonymous pipes work only between related processes sharing a fork() ancestor and exist only in process memory. Named pipes (FIFOs) have a persistent directory entry on the filesystem and can connect any two unrelated processes.",
                "concept": "inter_process_communication",
                "category": "technical",
                "sub_category": "operating_systems",
                "bloom_level": "Understand",
                "difficulty": 2,
                "ideal_duration_seconds": 45,
                "evaluation_rubric": {"process_relationship": 0.5, "filesystem_persistence": 0.5}
            },
            {
                "text": "What is the difference between SIGKILL and SIGTERM? Why cannot SIGKILL be caught or ignored?",
                "correct_answer": "SIGTERM (15) requests graceful termination, allowing processes to clean up resources. SIGKILL (9) forces immediate termination. SIGKILL cannot be caught or ignored because the operating system kernel must guarantee administrative control over runaway/malicious processes.",
                "concept": "inter_process_communication",
                "category": "technical",
                "sub_category": "operating_systems",
                "bloom_level": "Understand",
                "difficulty": 3,
                "ideal_duration_seconds": 50,
                "evaluation_rubric": {"graceful_vs_force": 0.5, "kernel_safety_invariant": 0.5}
            },

            # Operating Systems: System Calls & Interrupts
            {
                "text": "What happens step-by-step when fork() is called, and what is Copy-on-Write (COW)?",
                "correct_answer": "The kernel clones the parent PCB and descriptors, but instead of copying physical RAM, points child page table entries to the same frames marked read-only (Copy-on-Write). When either process writes to a page, a hardware page fault triggers the kernel to allocate and copy that single 4KB page.",
                "concept": "system_calls_and_interrupts",
                "category": "technical",
                "sub_category": "operating_systems",
                "bloom_level": "Analyze",
                "difficulty": 4,
                "ideal_duration_seconds": 70,
                "evaluation_rubric": {"cow_mechanism": 0.6, "page_fault_resolution": 0.4}
            },
            {
                "text": "What is the difference between a Zombie Process and an Orphan Process? How do you eliminate a zombie?",
                "correct_answer": "Zombie: terminated process whose PCB remains because parent has not called wait(). Orphan: running process whose parent terminated (adopted by PID 1 init/systemd). You cannot kill -9 a zombie; you must send SIGCHLD to the parent to call wait(), or kill the parent so init reaps it.",
                "concept": "system_calls_and_interrupts",
                "category": "technical",
                "sub_category": "operating_systems",
                "bloom_level": "Understand",
                "difficulty": 3,
                "ideal_duration_seconds": 60,
                "evaluation_rubric": {"state_distinction": 0.5, "reaping_mechanism": 0.5}
            },
            {
                "text": "What is the difference between Top Half and Bottom Half in OS interrupt handling?",
                "correct_answer": "Top Half runs immediately inside the ISR with interrupts disabled, doing time-critical tasks (reading hardware registers, acknowledging controller) in microseconds. Bottom Half runs later with interrupts enabled, performing heavy processing (packet parsing, disk blocks) via tasklets/softirqs.",
                "concept": "system_calls_and_interrupts",
                "category": "technical",
                "sub_category": "operating_systems",
                "bloom_level": "Analyze",
                "difficulty": 4,
                "ideal_duration_seconds": 60,
                "evaluation_rubric": {"timing_distinction": 0.5, "interrupt_masking_reason": 0.5}
            },

            # Operating Systems: Page Replacement Algorithms
            {
                "text": "What is Belady's Anomaly? Give an example and explain which algorithms are immune to it.",
                "correct_answer": "Belady's Anomaly is where allocating more physical frames causes an INCREASE in page faults under FIFO (e.g., string 1,2,3,4,1,2,5,1,2,3,4,5 has 9 faults for 3 frames, but 10 faults for 4 frames). Stack Algorithms (LRU, Optimal) are mathematically immune because M(N) is always a subset of M(N+1).",
                "concept": "page_replacement_algorithms",
                "category": "technical",
                "sub_category": "operating_systems",
                "bloom_level": "Evaluate",
                "difficulty": 4,
                "ideal_duration_seconds": 75,
                "evaluation_rubric": {"definition": 0.4, "counterexample": 0.3, "stack_algorithm_proof": 0.3}
            },
            {
                "text": "How does the Clock (Second-Chance) page replacement algorithm work, and why is it preferred over pure LRU in OS kernels?",
                "correct_answer": "Frames are in a circular buffer with a clock hand and 1-bit reference flag. When inspecting, if bit=1 it clears to 0 (second chance); if bit=0 it evicts. Preferred because pure LRU requires updating a timestamp/list on EVERY memory access (unacceptable overhead), while Clock needs only 1 hardware bit.",
                "concept": "page_replacement_algorithms",
                "category": "technical",
                "sub_category": "operating_systems",
                "bloom_level": "Analyze",
                "difficulty": 3,
                "ideal_duration_seconds": 65,
                "evaluation_rubric": {"algorithm_steps": 0.5, "hardware_efficiency": 0.5}
            },
            {
                "text": "What is Thrashing, what causes it, and how does the OS resolve it via the Working Set Model?",
                "correct_answer": "Thrashing occurs when the OS spends more time swapping pages to/from disk than executing code. Caused when sum of process working sets exceeds RAM. Resolved by monitoring working sets (WSS) and suspending/swapping out entire processes if total demand exceeds available frames.",
                "concept": "page_replacement_algorithms",
                "category": "technical",
                "sub_category": "operating_systems",
                "bloom_level": "Evaluate",
                "difficulty": 4,
                "ideal_duration_seconds": 60,
                "evaluation_rubric": {"definition": 0.4, "cause": 0.3, "working_set_fix": 0.3}
            },

            # Database Systems: Transaction Isolation Levels
            {
                "text": "What is the exact difference between a Non-Repeatable Read and a Phantom Read?",
                "correct_answer": "Non-Repeatable Read: a concurrent transaction updates or deletes existing rows (prevented by row-level shared locks). Phantom Read: a concurrent transaction inserts brand new rows matching a range query (prevented by gap locks, next-key locks, or predicate locks).",
                "concept": "transaction_isolation_levels",
                "category": "technical",
                "sub_category": "database_systems",
                "bloom_level": "Analyze",
                "difficulty": 3,
                "ideal_duration_seconds": 60,
                "evaluation_rubric": {"update_vs_insert": 0.6, "locking_mechanism": 0.4}
            },
            {
                "text": "How does Multi-Version Concurrency Control (MVCC) eliminate read locks without blocking writes?",
                "correct_answer": "Updates append a new timestamped version of the row rather than overwriting in place. Readers read a snapshot consistent with their transaction start time by looking up older committed versions, so readers never block writers and writers never block readers.",
                "concept": "transaction_isolation_levels",
                "category": "technical",
                "sub_category": "database_systems",
                "bloom_level": "Understand",
                "difficulty": 3,
                "ideal_duration_seconds": 60,
                "evaluation_rubric": {"versioning_concept": 0.5, "non_blocking_invariance": 0.5}
            },
            {
                "text": "What is Write Skew, and why does Repeatable Read (Snapshot Isolation) fail to prevent it?",
                "correct_answer": "Write Skew occurs when two transactions read overlapping data, verify a global constraint, update disjoint rows, and commit. Since distinct rows were modified, Snapshot Isolation detects no write-write conflict, yet the global constraint is violated (e.g. on-call doctors). True Serializable (SSI) or SELECT FOR UPDATE is required.",
                "concept": "transaction_isolation_levels",
                "category": "technical",
                "sub_category": "database_systems",
                "bloom_level": "Evaluate",
                "difficulty": 4,
                "ideal_duration_seconds": 70,
                "evaluation_rubric": {"disjoint_rows_explanation": 0.5, "mitigation": 0.5}
            },

            # Database Systems: B-Trees and B+ Trees
            {
                "text": "Why do relational databases use B+ Trees instead of Binary Search Trees for disk storage?",
                "correct_answer": "Disk I/O occurs in pages (4-16KB). A B+ Tree has massive fan-out (>1,000), keeping depth to 3-4 levels for 100M rows, requiring at most 1 disk I/O. A Binary Tree has height ~27, requiring up to 27 random disk seeks (~270ms). Furthermore, B+ Tree leaves are linked for fast O(log N + K) range queries.",
                "concept": "b_trees_and_b_plus_trees",
                "category": "technical",
                "sub_category": "database_systems",
                "bloom_level": "Analyze",
                "difficulty": 3,
                "ideal_duration_seconds": 70,
                "evaluation_rubric": {"fanout_depth_math": 0.6, "page_alignment": 0.4}
            },
            {
                "text": "What is the structural difference between a B-Tree and a B+ Tree?",
                "correct_answer": "In a B-Tree, keys and data pointers reside in all nodes (root, internal, leaf). In a B+ Tree, internal nodes store ONLY keys and child page pointers, and ALL actual data records reside in leaf nodes. B+ Tree leaves are also connected via a doubly linked list for range scans.",
                "concept": "b_trees_and_b_plus_trees",
                "category": "technical",
                "sub_category": "database_systems",
                "bloom_level": "Understand",
                "difficulty": 3,
                "ideal_duration_seconds": 55,
                "evaluation_rubric": {"data_location": 0.6, "leaf_linkage": 0.4}
            },
            {
                "text": "What is a Covering Index, and why is it faster than a standard Secondary Index lookup?",
                "correct_answer": "A Covering Index contains all columns referenced in the query. A standard secondary index must perform an extra 'Bookmark Lookup' into the clustered index to fetch full row columns. A Covering Index satisfies the query directly from secondary index leaves, cutting disk I/O in half.",
                "concept": "b_trees_and_b_plus_trees",
                "category": "technical",
                "sub_category": "database_systems",
                "bloom_level": "Apply",
                "difficulty": 3,
                "ideal_duration_seconds": 55,
                "evaluation_rubric": {"bookmark_lookup_avoidance": 0.6, "io_benefit": 0.4}
            },

            # Database Systems: Database Recovery and Logging
            {
                "text": "What is Write-Ahead Logging (WAL), and why is it faster than writing table data directly to disk?",
                "correct_answer": "WAL requires that any page modification log record be flushed to disk before the data page itself, and before commit acknowledgement. It is faster because WAL uses sequential disk writes to an append-only log file, whereas writing table pages requires slow random disk seeks across multiple index and data blocks.",
                "concept": "database_recovery_and_logging",
                "category": "technical",
                "sub_category": "database_systems",
                "bloom_level": "Understand",
                "difficulty": 3,
                "ideal_duration_seconds": 60,
                "evaluation_rubric": {"wal_invariants": 0.5, "sequential_vs_random_io": 0.5}
            },
            {
                "text": "Why do enterprise databases use a STEAL / NO-FORCE buffer pool management policy?",
                "correct_answer": "STEAL allows the buffer pool to evict dirty uncommitted pages to disk when RAM is full (requires UNDO logging). NO-FORCE allows transactions to commit without synchronously flushing dirty pages to disk (requires REDO logging). This gives maximum memory flexibility and high write throughput.",
                "concept": "database_recovery_and_logging",
                "category": "technical",
                "sub_category": "database_systems",
                "bloom_level": "Analyze",
                "difficulty": 4,
                "ideal_duration_seconds": 65,
                "evaluation_rubric": {"steal_undo_link": 0.5, "noforce_redo_link": 0.5}
            },
            {
                "text": "What are the three phases of the ARIES recovery algorithm?",
                "correct_answer": "1. Analysis: scans forward from checkpoint to rebuild active transaction table (losers) and dirty page table. 2. Redo (Repeating History): re-executes all logged operations to restore pre-crash state. 3. Undo: scans backward rolling back loser transactions using Compensation Log Records (CLRs).",
                "concept": "database_recovery_and_logging",
                "category": "technical",
                "sub_category": "database_systems",
                "bloom_level": "Understand",
                "difficulty": 4,
                "ideal_duration_seconds": 60,
                "evaluation_rubric": {"three_phases": 0.7, "clr_mention": 0.3}
            },

            # Database Systems: Joins and Query Execution
            {
                "text": "Compare Nested Loop Join, Hash Join, and Sort-Merge Join across time complexity, memory, and use cases.",
                "correct_answer": "Index Nested Loop: O(M log N), O(1) memory, optimal when outer table is small and inner table is indexed. Hash Join: O(M+N), requires O(smaller table) RAM, optimal for large unsorted tables on equi-joins. Sort-Merge: O(M+N) if pre-sorted, optimal for clustered/indexed data and range joins.",
                "concept": "joins_and_query_execution",
                "category": "technical",
                "sub_category": "database_systems",
                "bloom_level": "Analyze",
                "difficulty": 4,
                "ideal_duration_seconds": 75,
                "evaluation_rubric": {"comparative_matrix": 0.6, "optimal_conditions": 0.4}
            },
            {
                "text": "Why can't a Hash Join be used for non-equality joins like ON A.val > B.val?",
                "correct_answer": "Hash functions distribute keys uniformly and destroy ordering; if x > y, hash(x) has no mathematical relation to hash(y). Therefore, hash tables cannot look up range or inequality conditions. Nested Loop or Sort-Merge Joins must be used instead.",
                "concept": "joins_and_query_execution",
                "category": "technical",
                "sub_category": "database_systems",
                "bloom_level": "Understand",
                "difficulty": 3,
                "ideal_duration_seconds": 50,
                "evaluation_rubric": {"hash_ordering_property": 0.6, "alternative_joins": 0.4}
            },
            {
                "text": "What does 'Using temporary; Using filesort' indicate in an EXPLAIN query plan, and how do you fix it?",
                "correct_answer": "It means the database cannot satisfy GROUP BY or ORDER BY directly from an existing B+ Tree index, forcing it to create an in-memory/disk temporary table and run a sorting algorithm. Fix by adding a composite index matching the WHERE filters followed by the ORDER BY columns in exact sequence.",
                "concept": "joins_and_query_execution",
                "category": "technical",
                "sub_category": "database_systems",
                "bloom_level": "Apply",
                "difficulty": 3,
                "ideal_duration_seconds": 60,
                "evaluation_rubric": {"diagnosis": 0.5, "composite_index_fix": 0.5}
            },
        ]

        count = 0
        for q_data in questions_data:
            question, created = Question.objects.get_or_create(
                text=q_data['text'],
                defaults=q_data
            )
            if created:
                count += 1
        
        self.stdout.write(self.style.SUCCESS(f'Successfully seeded {count} new questions'))
