import os
import sys
import django
import time
import json
from decimal import Decimal
from scipy.stats import spearmanr

# Bootstrap Django
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
os.environ.setdefault("DJANGO_SETTINGS_MODULE", "neurotutor.settings")
django.setup()

from tutor.services.evaluation_service import evaluation_service

# Define Calibration Dataset (exactly 50 items, distributed across 5 categories, 10 in each)
# Categories:
# - Excellent (>=85): 10 items
# - Good (70-84): 10 items
# - Average (50-69): 10 items
# - Weak (30-49): 10 items
# - Very Poor (<30): 10 items
dataset = [
    # ── DBMS (10 items) ──────────────────────────────────────────────────────────
    {
        "id": 1, "topic": "DBMS", "subtopic": "Indexing",
        "expected_keywords": ["clustered", "index", "physical", "order", "disk"],
        "rubric_guidelines": "Verify candidate explains that a clustered index physically orders the data records on disk.",
        "transcript_text": "A clustered index defines the physical order in which data is stored in a table. Because the records are physically sorted on disk, there can only be one clustered index per table.",
        "human_score": 95, "category": "Excellent"
    },
    {
        "id": 2, "topic": "DBMS", "subtopic": "Indexing",
        "expected_keywords": ["non-clustered", "index", "pointers", "logical", "separate"],
        "rubric_guidelines": "Check if candidate mentions non-clustered index stores pointers/references to actual data rows.",
        "transcript_text": "A non-clustered index has a structure separate from the data rows. It contains logical pointers to the actual physical data locations. You can have many non-clustered indexes.",
        "human_score": 92, "category": "Excellent"
    },
    {
        "id": 3, "topic": "DBMS", "subtopic": "Normalization",
        "expected_keywords": ["1NF", "atomic", "repeating", "groups", "columns", "values"],
        "rubric_guidelines": "Ensure candidate describes First Normal Form: atomic values, no repeating groups.",
        "transcript_text": "First normal form requires that all database tables have only single atomic values, and that there are no repeating groups of columns in the schema.",
        "human_score": 92, "category": "Excellent"
    },
    {
        "id": 4, "topic": "DBMS", "subtopic": "Normalization",
        "expected_keywords": ["2NF", "partial", "dependency", "primary key", "non-prime", "attribute"],
        "rubric_guidelines": "Ensure candidate explains 2NF removes partial dependency on primary key.",
        "transcript_text": "Second normal form is about removing partial dependencies. Every non-prime attribute must be fully functionally dependent on the entire primary key, not just a part of it.",
        "human_score": 92, "category": "Excellent"
    },
    {
        "id": 5, "topic": "DBMS", "subtopic": "Normalization",
        "expected_keywords": ["3NF", "transitive", "dependency", "non-key", "fields"],
        "rubric_guidelines": "Ensure candidate explains 3NF removes transitive dependencies.",
        "transcript_text": "Third normal form means we remove transitive dependencies. Basically, a non-key column should not depend on another non-key column, only on the primary key.",
        "human_score": 78, "category": "Good"
    },
    {
        "id": 6, "topic": "DBMS", "subtopic": "ACID",
        "expected_keywords": ["atomicity", "consistency", "isolation", "durability", "transactions"],
        "rubric_guidelines": "List all ACID properties and explain them briefly.",
        "transcript_text": "ACID is Atomicity, Consistency, Isolation, and Durability. Atomicity is all or nothing. Isolation keeps transactions separate. Durability means data is saved. Consistency makes it correct.",
        "human_score": 75, "category": "Good"
    },
    {
        "id": 7, "topic": "DBMS", "subtopic": "ACID",
        "expected_keywords": ["isolation", "concurrency", "lock", "transactions", "interfere", "commits"],
        "rubric_guidelines": "Explain Isolation and how locks enforce it.",
        "transcript_text": "Isolation means transactions don't interfere with each other. It isolates changes until committed. This is usually enforced using read-write locks or database versioning.",
        "human_score": 68, "category": "Average"
    },
    {
        "id": 8, "topic": "DBMS", "subtopic": "Indexing",
        "expected_keywords": ["clustered", "index", "physical", "order", "disk", "sorted", "performance"],
        "rubric_guidelines": "Explain clustered indexes.",
        "transcript_text": "A clustered index is good. It sorts the table. It is fast.",
        "human_score": 28, "category": "Very Poor"
    },
    {
        "id": 9, "topic": "DBMS", "subtopic": "ACID",
        "expected_keywords": ["atomicity", "consistency", "isolation", "durability", "transactions", "commits"],
        "rubric_guidelines": "Define ACID.",
        "transcript_text": "ACID is about transactions. Atomicity means it is safe and consistency means it stays consistent. I don't remember the rest.",
        "human_score": 40, "category": "Weak"
    },
    {
        "id": 10, "topic": "DBMS", "subtopic": "Transactions",
        "expected_keywords": ["concurrency", "acid", "isolation", "atomic", "rollback"],
        "rubric_guidelines": "Explain database transactions.",
        "transcript_text": "I think database transactions are just queries that run on SQL server. You use them in Excel too.",
        "human_score": 5, "category": "Very Poor"
    },
    # ── OS (10 items) ────────────────────────────────────────────────────────────
    {
        "id": 11, "topic": "OS", "subtopic": "Scheduling",
        "expected_keywords": ["context", "switch", "overhead", "CPU", "registers", "state", "program counter"],
        "rubric_guidelines": "Explain context switching and its hardware registers overhead.",
        "transcript_text": "A context switch is the process of storing the state of a CPU process so that it can be restored and execution resumed later. Saving and loading CPU registers, program counters, and stack pointers introduces significant overhead.",
        "human_score": 90, "category": "Excellent"
    },
    {
        "id": 12, "topic": "OS", "subtopic": "Deadlocks",
        "expected_keywords": ["mutual", "exclusion", "hold", "wait", "no", "preemption", "circular", "deadlock"],
        "rubric_guidelines": "Must list all four Coffman conditions for deadlocks.",
        "transcript_text": "Deadlock conditions are: mutual exclusion, hold and wait, no preemption of resources, and circular wait. All four must happen simultaneously for a deadlock to occur.",
        "human_score": 95, "category": "Excellent"
    },
    {
        "id": 13, "topic": "OS", "subtopic": "Memory",
        "expected_keywords": ["virtual", "memory", "paging", "page", "fault", "disk", "ram"],
        "rubric_guidelines": "Explain virtual memory, paging, and page faults.",
        "transcript_text": "Virtual memory maps virtual pages to physical RAM frames. When a page is not in RAM, a page fault occurs, and the OS loads it from disk.",
        "human_score": 78, "category": "Good"
    },
    {
        "id": 14, "topic": "OS", "subtopic": "Memory",
        "expected_keywords": ["thrashing", "swap", "disk", "RAM", "pages", "performance"],
        "rubric_guidelines": "Explain thrashing and its impact on performance.",
        "transcript_text": "Thrashing happens when the system spends more time swapping pages in and out of disk than executing actual instructions, causing performance to drop to near zero because RAM is full.",
        "human_score": 78, "category": "Good"
    },
    {
        "id": 15, "topic": "OS", "subtopic": "Processes",
        "expected_keywords": ["thread", "process", "memory", "share", "address", "space", "execution"],
        "rubric_guidelines": "Explain difference between processes and threads.",
        "transcript_text": "A process is a running program that has its own memory. A thread is a small execution unit inside a process. They share memory.",
        "human_score": 60, "category": "Average"
    },
    {
        "id": 16, "topic": "OS", "subtopic": "Scheduling",
        "expected_keywords": ["round", "robin", "time", "quantum", "processes", "queue", "slice"],
        "rubric_guidelines": "Explain Round Robin scheduling.",
        "transcript_text": "Round Robin scheduling goes through processes in a queue. Each process gets a turn to run for a short time.",
        "human_score": 55, "category": "Average"
    },
    {
        "id": 17, "topic": "OS", "subtopic": "Deadlocks",
        "expected_keywords": ["deadlock", "avoidance", "banker", "resources", "safe", "state", "allocation"],
        "rubric_guidelines": "Explain Banker's algorithm for deadlock avoidance.",
        "transcript_text": "The Banker's algorithm checks if allocating resources keeps the system in a safe state. If there is no sequence to complete all processes, it refuses resource allocation.",
        "human_score": 65, "category": "Average"
    },
    {
        "id": 18, "topic": "OS", "subtopic": "Processes",
        "expected_keywords": ["thread", "process", "memory", "share", "address", "space", "execution"],
        "rubric_guidelines": "Explain processes and threads.",
        "transcript_text": "A process runs the program. Threads run inside. Threads are smaller. They share stuff.",
        "human_score": 38, "category": "Weak"
    },
    {
        "id": 19, "topic": "OS", "subtopic": "Memory",
        "expected_keywords": ["virtual", "memory", "paging", "page", "fault", "disk", "ram", "swap"],
        "rubric_guidelines": "Explain virtual memory.",
        "transcript_text": "Virtual memory is a fake memory that is very big. It helps you run big games when you don't have enough RAM.",
        "human_score": 35, "category": "Weak"
    },
    {
        "id": 20, "topic": "OS", "subtopic": "Scheduling",
        "expected_keywords": ["context", "switch", "CPU", "registers", "state", "overhead", "process"],
        "rubric_guidelines": "Explain context switching.",
        "transcript_text": "Context switching is when you change tasks, like switching from coding to playing games on your computer.",
        "human_score": 15, "category": "Very Poor"
    },
    # ── OOP (10 items) ────────────────────────────────────────────────────────────
    {
        "id": 21, "topic": "OOP", "subtopic": "Polymorphism",
        "expected_keywords": ["polymorphism", "overriding", "overloading", "runtime", "compile", "method"],
        "rubric_guidelines": "Explain polymorphism and differentiate method overriding and overloading.",
        "transcript_text": "Polymorphism allows objects to take multiple forms. Overloading is compile-time polymorphism where methods share names but have different parameters. Overriding is runtime polymorphism where a subclass redefines a parent method.",
        "human_score": 90, "category": "Excellent"
    },
    {
        "id": 22, "topic": "OOP", "subtopic": "Encapsulation",
        "expected_keywords": ["encapsulation", "data", "hiding", "private", "access", "modifiers"],
        "rubric_guidelines": "Explain encapsulation and access modifiers.",
        "transcript_text": "Encapsulation is data hiding. It wraps fields in a single unit and restricts direct access using private modifiers, using public getters and setters.",
        "human_score": 80, "category": "Good"
    },
    {
        "id": 23, "topic": "OOP", "subtopic": "Inheritance",
        "expected_keywords": ["inheritance", "subclass", "reusability", "extends", "superclass", "parent"],
        "rubric_guidelines": "Explain inheritance and parent-child relations.",
        "transcript_text": "Inheritance enables code reusability by allowing a subclass to inherit attributes and methods from a superclass. In Java, this is done using the extends keyword.",
        "human_score": 78, "category": "Good"
    },
    {
        "id": 24, "topic": "OOP", "subtopic": "Abstraction",
        "expected_keywords": ["abstraction", "interface", "abstract", "class", "implementation", "contract"],
        "rubric_guidelines": "Explain abstraction and differentiate interfaces vs abstract classes.",
        "transcript_text": "Abstraction hides the details. You can do it with an interface or an abstract class in OOP.",
        "human_score": 62, "category": "Average"
    },
    {
        "id": 25, "topic": "OOP", "subtopic": "Design Principles",
        "expected_keywords": ["SOLID", "single", "responsibility", "open", "closed", "liskov", "substitution", "interface", "dependency"],
        "rubric_guidelines": "Explain SOLID principles briefly.",
        "transcript_text": "SOLID principles help make code clean. It stands for single responsibility, open closed, and Liskov substitution. I forget the other two.",
        "human_score": 58, "category": "Average"
    },
    {
        "id": 26, "topic": "OOP", "subtopic": "Polymorphism",
        "expected_keywords": ["dynamic", "binding", "vtable", "method", "compiler", "resolves"],
        "rubric_guidelines": "Explain dynamic binding and vtables.",
        "transcript_text": "Dynamic binding is when a method is bound to its call at runtime. The compiler decides it later.",
        "human_score": 60, "category": "Average"
    },
    {
        "id": 27, "topic": "OOP", "subtopic": "Composition",
        "expected_keywords": ["composition", "inheritance", "has-a", "is-a", "coupled", "objects"],
        "rubric_guidelines": "Differentiate composition and inheritance.",
        "transcript_text": "Composition is a has-a relationship where objects contain other objects. It is better than inheritance.",
        "human_score": 55, "category": "Average"
    },
    {
        "id": 28, "topic": "OOP", "subtopic": "Polymorphism",
        "expected_keywords": ["polymorphism", "overriding", "overloading", "runtime", "compile", "method", "forms"],
        "rubric_guidelines": "Explain polymorphism.",
        "transcript_text": "Polymorphism means many forms. You can make a class behave differently. Like a shape class having draw method for circle and square.",
        "human_score": 38, "category": "Weak"
    },
    {
        "id": 29, "topic": "OOP", "subtopic": "Encapsulation",
        "expected_keywords": ["encapsulation", "data", "hiding", "private", "access", "modifiers"],
        "rubric_guidelines": "Explain encapsulation.",
        "transcript_text": "Encapsulation is making variables private so people cannot change them directly. You write code to lock things.",
        "human_score": 32, "category": "Weak"
    },
    {
        "id": 30, "topic": "OOP", "subtopic": "Inheritance",
        "expected_keywords": ["inheritance", "subclass", "reusability", "extends", "superclass", "parent", "copy"],
        "rubric_guidelines": "Explain inheritance.",
        "transcript_text": "Inheritance is when classes copy each other.",
        "human_score": 22, "category": "Very Poor"
    },
    # ── Networking (10 items) ─────────────────────────────────────────────────────
    {
        "id": 31, "topic": "Networking", "subtopic": "TCP-IP",
        "expected_keywords": ["handshake", "SYN", "ACK", "connection", "three-way", "client", "server"],
        "rubric_guidelines": "Explain the TCP three-way handshake.",
        "transcript_text": "TCP uses a three-way handshake to establish connections. The client sends a SYN packet. The server replies with a SYN-ACK packet. Finally, the client sends an ACK packet back.",
        "human_score": 90, "category": "Excellent"
    },
    {
        "id": 32, "topic": "Networking", "subtopic": "DNS",
        "expected_keywords": ["DNS", "IP", "domain", "resolver", "lookup", "nameservers", "query"],
        "rubric_guidelines": "Explain the domain name resolution process.",
        "transcript_text": "DNS translates human-readable domain names into IP addresses. The resolver queries root servers, TLD servers, and authoritative nameservers to fetch the IP during lookup.",
        "human_score": 90, "category": "Excellent"
    },
    {
        "id": 33, "topic": "Networking", "subtopic": "HTTP",
        "expected_keywords": ["stateless", "header", "cookie", "session", "requests", "identify"],
        "rubric_guidelines": "Explain why HTTP is stateless and how sessions are managed.",
        "transcript_text": "HTTP is stateless, so each request is separate. We use cookies in the headers to keep track of user sessions and identify requests.",
        "human_score": 78, "category": "Good"
    },
    {
        "id": 34, "topic": "Networking", "subtopic": "TCP-UDP",
        "expected_keywords": ["TCP", "UDP", "reliable", "connectionless", "header", "sequence", "order"],
        "rubric_guidelines": "Differentiate TCP and UDP.",
        "transcript_text": "TCP is connection-oriented and reliable, guaranteeing order. UDP is connectionless and faster, but offers no delivery guarantees.",
        "human_score": 62, "category": "Average"
    },
    {
        "id": 35, "topic": "Networking", "subtopic": "OSI-Layers",
        "expected_keywords": ["physical", "data", "link", "network", "transport", "session", "presentation", "application", "layers"],
        "rubric_guidelines": "Must list all 7 layers of the OSI model.",
        "transcript_text": "The 7 OSI layers are: Physical, Data Link, Network, Transport, Session, Presentation, and Application layers. They guide standardized network communications.",
        "human_score": 78, "category": "Good"
    },
    {
        "id": 36, "topic": "Networking", "subtopic": "IP-Addressing",
        "expected_keywords": ["subnet", "mask", "IP", "gateway", "router", "network", "host"],
        "rubric_guidelines": "Explain subnet masks and default gateways.",
        "transcript_text": "IP address is your number on the network. A router is a gateway.",
        "human_score": 42, "category": "Weak"
    },
    {
        "id": 37, "topic": "Networking", "subtopic": "TCP-IP",
        "expected_keywords": ["sliding", "window", "flow", "control", "packets", "transmitter", "acknowledgment"],
        "rubric_guidelines": "Explain sliding window protocol in TCP.",
        "transcript_text": "The sliding window protocol is used in TCP for flow control. It dynamically adjusts the number of packets the sender can transmit without receiving an acknowledgment.",
        "human_score": 75, "category": "Good"
    },
    {
        "id": 38, "topic": "Networking", "subtopic": "DNS",
        "expected_keywords": ["DNS", "IP", "domain", "resolver", "lookup", "nameservers", "query"],
        "rubric_guidelines": "Explain DNS.",
        "transcript_text": "DNS is like a phonebook for the internet. It maps name like google.com to an IP address so computers find it.",
        "human_score": 28, "category": "Very Poor"
    },
    {
        "id": 39, "topic": "Networking", "subtopic": "TCP-IP",
        "expected_keywords": ["handshake", "SYN", "ACK", "connection", "three-way", "client", "server"],
        "rubric_guidelines": "Explain TCP handshake.",
        "transcript_text": "TCP handshake is when computers shake hands. They send SYN and ACK to say hello before sending web pages.",
        "human_score": 38, "category": "Weak"
    },
    {
        "id": 40, "topic": "Networking", "subtopic": "HTTP",
        "expected_keywords": ["stateless", "header", "cookie", "session", "requests", "identify", "protocol"],
        "rubric_guidelines": "Explain HTTP.",
        "transcript_text": "HTTP is the thing in front of websites. You type http and then the website name to open it in Chrome.",
        "human_score": 5, "category": "Very Poor"
    },
    # ── REST (10 items) ───────────────────────────────────────────────────────────
    {
        "id": 41, "topic": "REST", "subtopic": "Principles",
        "expected_keywords": ["stateless", "client", "server", "cacheable", "uniform", "interface", "constraints"],
        "rubric_guidelines": "List at least four REST constraints.",
        "transcript_text": "REST architectural constraints are: client-server separation, stateless requests, cacheable responses, uniform interfaces (using URIs and standard HTTP methods), layered systems, and code on demand.",
        "human_score": 95, "category": "Excellent"
    },
    {
        "id": 42, "topic": "REST", "subtopic": "Methods",
        "expected_keywords": ["GET", "POST", "PUT", "DELETE", "idempotent", "methods", "resources"],
        "rubric_guidelines": "Differentiate HTTP methods and define idempotency.",
        "transcript_text": "GET retrieves data. POST creates resources. PUT replaces resources. DELETE deletes. Idempotency means multiple identical requests yield same server state.",
        "human_score": 76, "category": "Good"
    },
    {
        "id": 43, "topic": "REST", "subtopic": "Status-Codes",
        "expected_keywords": ["200", "201", "400", "401", "403", "404", "500", "status", "codes"],
        "rubric_guidelines": "Explain standard HTTP status codes.",
        "transcript_text": "200 is OK. 201 is Created. 400 is Bad Request (client error). 401 is Unauthorized. 403 is Forbidden. 404 is Not Found. 500 is Internal Server Error (server crash).",
        "human_score": 62, "category": "Average"
    },
    {
        "id": 44, "topic": "REST", "subtopic": "Principles",
        "expected_keywords": ["statelessness", "session", "database", "client", "server", "context"],
        "rubric_guidelines": "Explain REST statelessness constraint.",
        "transcript_text": "Stateless means no session is saved. The client sends everything it needs.",
        "human_score": 45, "category": "Weak"
    },
    {
        "id": 45, "topic": "REST", "subtopic": "Best-Practices",
        "expected_keywords": ["plural", "noun", "URI", "path", "verbs", "hierarchy", "filters"],
        "rubric_guidelines": "Explain URI design conventions.",
        "transcript_text": "REST URIs should have nouns, not verbs. Like using users instead of getUser.",
        "human_score": 42, "category": "Weak"
    },
    {
        "id": 46, "topic": "REST", "subtopic": "HATEOAS",
        "expected_keywords": ["HATEOAS", "hypermedia", "links", "dynamic", "client", "actions"],
        "rubric_guidelines": "Explain HATEOAS constraint.",
        "transcript_text": "HATEOAS is some REST thing. I think it is about links.",
        "human_score": 20, "category": "Very Poor"
    },
    {
        "id": 47, "topic": "REST", "subtopic": "Versioning",
        "expected_keywords": ["versioning", "URI", "header", "parameter", "strategies", "paths", "custom"],
        "rubric_guidelines": "Explain API versioning strategies.",
        "transcript_text": "Versioning is putting version numbers in URL like v1. It helps not break older clients.",
        "human_score": 25, "category": "Very Poor"
    },
    {
        "id": 48, "topic": "REST", "subtopic": "Methods",
        "expected_keywords": ["GET", "POST", "PUT", "DELETE", "idempotent", "methods", "resources"],
        "rubric_guidelines": "Explain HTTP methods and idempotency.",
        "transcript_text": "GET is for reading. POST is for writing. Idempotency means you can press it many times and it won't break.",
        "human_score": 28, "category": "Very Poor"
    },
    {
        "id": 49, "topic": "REST", "subtopic": "Principles",
        "expected_keywords": ["stateless", "client", "server", "cacheable", "uniform", "interface", "constraints"],
        "rubric_guidelines": "Explain REST principles.",
        "transcript_text": "REST is a style of API. It must be stateless. That means no state is saved. It uses HTTP to send JSON data.",
        "human_score": 18, "category": "Very Poor"
    },
    {
        "id": 50, "topic": "REST", "subtopic": "Status-Codes",
        "expected_keywords": ["200", "201", "400", "401", "403", "404", "500", "status", "codes"],
        "rubric_guidelines": "Explain REST status codes.",
        "transcript_text": "REST uses codes. 404 means you entered the wrong URL and the page is not found.",
        "human_score": 30, "category": "Weak"
    }
]

def estimate_tokens(prompt: str, response: str) -> tuple:
    in_tok = len(prompt) // 4
    out_tok = len(response) // 4
    return in_tok, out_tok

def run_calibration():
    print(f"\n{'='*75}")
    print("  RUNNING UPGRADED EVALUATION CALIBRATION (50 BENCHMARKS)")
    print(f"{'='*75}\n")
    
    total_items = len(dataset)
    absolute_deviations = []
    agreements_within_10 = 0
    agreements_within_15 = 0
    
    # Cost & token tracking
    total_in_tokens = 0
    total_out_tokens = 0
    total_latency_sec = 0.0
    
    log_details = []
    
    print(f"Calibrating {total_items} items (10 Excellent, 10 Good, 10 Average, 10 Weak, 10 Very Poor)...")
    
    for idx, item in enumerate(dataset):
        start_time = time.perf_counter()
        
        # Build prompt identical to evaluation_service._get_llm_narrative to compute input tokens
        mentioned, missing, coverage = evaluation_service._match_concepts(item["transcript_text"], item["expected_keywords"])
        
        mock_prompt = (
            "You are an expert technical interviewer reviewing a candidate's response.\n"
            "\n"
            "Rubric Guidelines:\n"
            f"{item['rubric_guidelines']}\n"
            "\n"
            "Transcript to evaluate:\n"
            f'"{item["transcript_text"]}"\n'
            "\n"
            f"The candidate mentioned these concepts: {mentioned}\n"
            f"The candidate missed these concepts: {missing}\n"
            "\n"
            "Evaluate the DEPTH and QUALITY of the candidate's explanations.\n"
            "Output ONLY valid JSON:\n"
            "{\n"
            '  "depth_score": <0-100>,\n'
            '  "strengths": ["strength 1", "strength 2"],\n'
            '  "weaknesses": ["weakness 1", "weakness 2"],\n'
            '  "recommended_topics": ["topic 1", "topic 2"]\n'
            "}\n"
            "\n"
            "Rules:\n"
            "- depth_score measures HOW WELL concepts were explained, not WHETHER they were mentioned\n"
            "- strengths/weaknesses must reference specific parts of the transcript\n"
            "- recommended_topics should address gaps for improvement"
        )
        
        try:
            res = evaluation_service.evaluate(
                transcript_text=item["transcript_text"],
                rubric_guidelines=item["rubric_guidelines"],
                expected_keywords=item["expected_keywords"]
            )
            ai_score = res.semantic_score
            model_used = res.evaluator_model
            
            # Format output dict to estimate output tokens
            output_dict = {
                "depth_score": res.llm_depth_score,
                "strengths": res.strengths,
                "weaknesses": res.weaknesses,
                "recommended_topics": res.recommended_topics
            }
            res_str = json.dumps(output_dict)
            
        except Exception as e:
            print(f"  [WARN] Exception evaluating item {item['id']}: {e}")
            ai_score = round(coverage)
            model_used = "exception-fallback"
            res_str = "{}"
            
        elapsed = time.perf_counter() - start_time
        total_latency_sec += elapsed
        
        # Estimate tokens and costs
        in_t, out_t = estimate_tokens(mock_prompt, res_str)
        if model_used == "keyword-fallback" or model_used == "exception-fallback":
            in_t, out_t = 0, 0
            
        total_in_tokens += in_t
        total_out_tokens += out_t
        
        # Groq Llama-3.3-70b pricing: Input $0.59/MTok, Output $0.79/MTok
        cost = (in_t * 0.59 + out_t * 0.79) / 1000000.0
        
        deviation = abs(ai_score - item["human_score"])
        absolute_deviations.append(deviation)
        
        is_within_10 = (deviation <= 10)
        is_within_15 = (deviation <= 15)
        
        if is_within_10:
            agreements_within_10 += 1
        if is_within_15:
            agreements_within_15 += 1
            
        status_char = "PASS" if is_within_10 else "FAIL"
        print(f"[{idx+1}/{total_items}] Topic: {item['topic']:<12} Category: {item['category']:<10} Human: {item['human_score']:<3} AI: {ai_score:<3} Dev: {deviation:<2} {status_char:<4} (Model: {model_used}, Tokens: {in_t+out_t}, Cost: ${cost:.6f}, {elapsed:.1f}s)")
        
        log_details.append({
            "id": item["id"],
            "topic": item["topic"],
            "subtopic": item["subtopic"],
            "category": item["category"],
            "transcript_text": item["transcript_text"],
            "human_score": item["human_score"],
            "ai_score": ai_score,
            "deviation": deviation,
            "latency_sec": elapsed,
            "tokens": in_t + out_t,
            "cost": cost,
            "model_used": model_used
        })
        
        # Sleep to avoid hitting Groq API rate limits
        if model_used == "groq-llama-3.3":
            time.sleep(1.2)
            
    # Calculate statistics
    mae = sum(absolute_deviations) / total_items
    agreement_rate_10 = (agreements_within_10 / total_items) * 100.0
    agreement_rate_15 = (agreements_within_15 / total_items) * 100.0
    max_deviation = max(absolute_deviations)
    min_deviation = min(absolute_deviations)
    
    # Calculate Spearman Correlation
    human_scores = [item["human_score"] for item in dataset]
    ai_scores = [log["ai_score"] for log in log_details]
    spearman_corr, spearman_p = spearmanr(human_scores, ai_scores)
    
    # Calculate Top 10 Overlap Ranking Accuracy
    sorted_by_human = sorted(log_details, key=lambda x: (x["human_score"], -x["id"]), reverse=True)
    top_10_human = set([x["id"] for x in sorted_by_human[:10]])
    sorted_by_ai = sorted(log_details, key=lambda x: (x["ai_score"], -x["id"]), reverse=True)
    top_10_ai = set([x["id"] for x in sorted_by_ai[:10]])
    top_10_overlap = len(top_10_human.intersection(top_10_ai))
    top_10_overlap_pct = (top_10_overlap / 10.0) * 100.0
    
    # Sort worst 5 mismatches
    worst_mismatches = sorted(log_details, key=lambda x: x["deviation"], reverse=True)[:5]
    
    total_cost = sum(log["cost"] for log in log_details)
    avg_tokens = (total_in_tokens + total_out_tokens) / total_items if total_items > 0 else 0
    avg_latency = total_latency_sec / total_items if total_items > 0 else 0
    
    print(f"\n{'='*75}")
    print("  CALIBRATION STATISTICS SUMMARY")
    print(f"{'='*75}")
    print(f"  Mean Absolute Error (MAE): {mae:.2f} points (Target: <= 10.0)")
    print(f"  Agreement Rate (within ±10 points): {agreement_rate_10:.1f}% (Target: >= 85%)")
    print(f"  Agreement Rate (within ±15 points): {agreement_rate_15:.1f}%")
    print(f"  Spearman Rank Correlation: {spearman_corr:.4f} (Target: >= 0.80) (p-value: {spearman_p:.4e})")
    print(f"  Top 10 Candidate Overlap Accuracy: {top_10_overlap}/10 ({top_10_overlap_pct:.1f}%)")
    print(f"  Average Evaluation Latency: {avg_latency:.2f} seconds")
    print(f"  Average Token Usage per Run: {avg_tokens:.1f} tokens")
    print(f"  Total Estimated Cost: ${total_cost:.5f}")
    print(f"  Maximum Deviation: {max_deviation} points")
    print(f"  Minimum Deviation: {min_deviation} points")
    print(f"{'='*75}\n")
    
    # Generate calibration report artifact
    artifacts_dir = r"C:\Users\hp\.gemini\antigravity\brain\52e93546-928a-4fff-9bfc-5c56d243f85b"
    os.makedirs(artifacts_dir, exist_ok=True)
    report_path = os.path.join(artifacts_dir, "calibration_results.md")
    
    with open(report_path, "w", encoding="utf-8") as f:
        f.write("# Evaluation Calibration Report (AI vs Human)\n\n")
        f.write("This report presents the calibration metrics comparing the NeuroTutor AI Evaluation Engine against a ground-truth human technical review dataset of 50 answers.\n\n")
        
        f.write("## Executive Summary\n\n")
        f.write(f"- **Total Answers Evaluated**: {total_items}\n")
        f.write(f"- **Mean Absolute Error (MAE)**: {mae:.2f} points (Target: $\\le 10.0$)\n")
        f.write(f"- **Human-AI Agreement Rate (within $\\pm 10$ points)**: {agreement_rate_10:.1f}% (Target: $\\ge 85\\%$)\n")
        f.write(f"- **Human-AI Agreement Rate (within $\\pm 15$ points)**: {agreement_rate_15:.1f}%\n")
        f.write(f"- **Spearman Rank Correlation**: {spearman_corr:.4f} (Target: $\\ge 0.80$, p-value: {spearman_p:.2e})\n")
        f.write(f"- **Top 10 Candidate Overlap Accuracy**: {top_10_overlap}/10 ({top_10_overlap_pct:.1f}%)\n")
        f.write(f"- **Average Evaluation Latency**: {avg_latency:.2f} seconds\n")
        f.write(f"- **Average Token Usage**: {avg_tokens:.1f} tokens\n")
        f.write(f"- **Total Estimated Cost**: ${total_cost:.5f}\n")
        f.write(f"- **Worst-case Maximum Deviation**: {max_deviation} points\n")
        f.write(f"- **Best-case Minimum Deviation**: {min_deviation} points\n\n")
        
        f.write("## Worst 5 Mismatches (Calibration Drift)\n\n")
        f.write("| ID | Topic | Subtopic | Category | Human Score | AI Score | Deviation | Candidate Transcript |\n")
        f.write("| :--- | :--- | :--- | :--- | :---: | :---: | :---: | :--- |\n")
        for log in worst_mismatches:
            f.write(f"| {log['id']} | {log['topic']} | {log['subtopic']} | {log['category']} | {log['human_score']} | {log['ai_score']} | **{log['deviation']}** | *\"{log['transcript_text']}\"* |\n")
            
        f.write("\n## Calibration Statistics by Category (Excellent, Good, Average, Weak, Very Poor)\n\n")
        f.write("| Category | Count | Average Human Score | Average AI Score | MAE | Agreement (\\pm 10) | Avg Latency (s) | Avg Cost |\n")
        f.write("| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: |\n")
        
        categories = ["Excellent", "Good", "Average", "Weak", "Very Poor"]
        for cat in categories:
            cat_items = [d for d in log_details if d["category"] == cat]
            cnt = len(cat_items)
            avg_human = sum(d["human_score"] for d in cat_items) / cnt if cnt > 0 else 0
            avg_ai = sum(d["ai_score"] for d in cat_items) / cnt if cnt > 0 else 0
            cat_mae = sum(d["deviation"] for d in cat_items) / cnt if cnt > 0 else 0
            cat_agree = sum(1 for d in cat_items if d["deviation"] <= 10) / cnt * 100.0 if cnt > 0 else 0
            cat_latency = sum(d["latency_sec"] for d in cat_items) / cnt if cnt > 0 else 0
            cat_cost = sum(d["cost"] for d in cat_items) / cnt if cnt > 0 else 0
            f.write(f"| {cat} | {cnt} | {avg_human:.1f} | {avg_ai:.1f} | {cat_mae:.1f} | {cat_agree:.1f}% | {cat_latency:.2f}s | ${cat_cost:.5f} |\n")
            
        f.write("\n## Calibration Statistics by Topic\n\n")
        f.write("| Topic | Total Answers | Average Human Score | Average AI Score | MAE | Agreement (\\pm 10) |\n")
        f.write("| :--- | :---: | :---: | :---: | :---: | :---: |\n")
        
        topics = ["DBMS", "OS", "OOP", "Networking", "REST"]
        for t in topics:
            topic_items = [d for d in log_details if d["topic"] == t]
            cnt = len(topic_items)
            avg_human = sum(d["human_score"] for d in topic_items) / cnt
            avg_ai = sum(d["ai_score"] for d in topic_items) / cnt
            topic_mae = sum(d["deviation"] for d in topic_items) / cnt
            topic_agree = sum(1 for d in topic_items if d["deviation"] <= 10) / cnt * 100.0
            f.write(f"| {t} | {cnt} | {avg_human:.1f} | {avg_ai:.1f} | {topic_mae:.1f} | {topic_agree:.1f}% |\n")
            
        f.write("\n## Granular Test Case Results\n\n")
        f.write("| ID | Topic | Subtopic | Category | Human Score | AI Score | Deviation | Status | Model Used | Latency | Tokens | Cost |\n")
        f.write("| :--- | :--- | :--- | :--- | :---: | :---: | :---: | :---: | :--- | :---: | :---: | :---: |\n")
        for log in log_details:
            status_str = "PASS" if log["deviation"] <= 10 else "FAIL"
            f.write(f"| {log['id']} | {log['topic']} | {log['subtopic']} | {log['category']} | {log['human_score']} | {log['ai_score']} | {log['deviation']} | {status_str} | {log['model_used']} | {log['latency_sec']:.2f}s | {log['tokens']} | ${log['cost']:.6f} |\n")
            
    print(f"Calibration report written to: {report_path}")
    
    # Assert successful validation criteria
    if mae <= 10.0 and agreement_rate_10 >= 85.0 and spearman_corr >= 0.80:
        print("[PASS] Calibration validation successful.")
        sys.exit(0)
    else:
        print("[FAIL] Calibration validation failed.")
        sys.exit(1)

if __name__ == "__main__":
    run_calibration()
