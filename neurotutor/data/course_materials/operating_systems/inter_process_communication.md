# Inter-Process Communication

## Overview
Inter-Process Communication (IPC) refers to the set of operating system mechanisms that allow concurrently executing processes to exchange data, transfer state, and synchronize activities. Because modern operating systems enforce strict virtual memory address space isolation to prevent processes from corrupting one another's memory, processes cannot directly read or write variables belonging to other processes. IPC provides secure, mediated kernel bridges to bypass this isolation. In college campus placements and fresher interviews, IPC is a core evaluation area covering pipes, named pipes (FIFOs), shared memory, message queues, sockets, and signals.

## Key Concepts
- **Cooperating Processes**: Processes that can affect or be affected by other processes executing in the system (sharing data, modular computation, speedup).
- **Shared Memory Model**: A region of physical memory mapped into the virtual address spaces of two or more processes. Reading and writing occurs at RAM speed without kernel intervention once initialized.
- **Message Passing Model**: Processes exchange discrete packets of data via operating system system calls (`send()` and `receive()`), handled entirely inside kernel space.
- **Anonymous Pipes**: Unidirectional byte streams established between related processes (sharing a parent-child relationship created via `fork()`).
- **Named Pipes (FIFOs)**: Bidirectional or unidirectional pipes represented as special files on the filesystem, accessible by unrelated processes.
- **Message Queues**: Kernel-maintained linked lists of messages, allowing processes to read and write messages asynchronously based on priority tags.
- **Unix Domain Sockets (UDS)**: High-performance bidirectional IPC endpoints using standard socket APIs (`AF_UNIX`) that communicate within the same operating system kernel without TCP/IP network protocol stack overhead.
- **Signals**: Asynchronous software notifications delivered by the operating system kernel to a process to notify it of a specific hardware or software event.

## Detailed Explanation

### 1. IPC Architectural Models: Shared Memory vs Message Passing
- **Shared Memory**: The operating system allocates a physical memory frame and maps it into the page tables of multiple participating processes. This is the **fastest possible IPC mechanism** because data transfer requires zero system calls and zero memory copies after initial setup. However, the OS provides no automatic synchronization: the application developers must manage race conditions using semaphores or mutexes.
- **Message Passing**: Processes invoke kernel system calls to copy data from the sender's user space into kernel buffers, and subsequently copy it from kernel buffers into the receiver's user space (two memory copies). It is slower than shared memory but inherently safe from race conditions and trivially extensible across distributed networks.

### 2. Pipes and FIFOs
- **Anonymous Pipes**: Created via `pipe()`. A pipe consists of a circular buffer in kernel memory (typically 64 KB on modern Linux) with two file descriptors: `fd[0]` for reading and `fd[1]` for writing. Data is read in First-In, First-Out (FIFO) order. Pipes are strictly unidirectional; bidirectional communication requires two independent pipes.
- **Named Pipes (FIFOs)**: Created via `mkfifo()`. Unlike anonymous pipes, a FIFO possesses a directory entry in the filesystem hierarchy (with file type `p`). Any two unrelated processes with filesystem permissions can open the FIFO by path name to communicate.

### 3. Sockets: Unix Domain Sockets vs Network Loopback
While internet sockets (`AF_INET`, e.g., connecting to `127.0.0.1:8080`) traverse the entire kernel TCP/IP stack—computing checksums, packet headers, TCP flow control, and TCP handshakes—**Unix Domain Sockets (`AF_UNIX`)** operate entirely in-memory within the VFS layer. They bypass network layer protocol encapsulation, deliver double the throughput with half the latency, and can securely pass open file descriptors and OS credentials between processes.

### 4. Signals and Asynchronous Control
Signals interrupt normal process execution flow. The process can handle a signal in three ways:
1. **Default Action**: Terminate process, generate core dump, ignore, or stop process.
2. **Catch / Custom Handler**: Execute an application-defined signal handler function.
3. **Ignore**: Disregard the signal completely.
**Critical Rule**: `SIGKILL` (signal 9) and `SIGSTOP` (signal 19) **cannot be caught, blocked, or ignored** by any user process; they are handled directly and unconditionally by the kernel scheduler.

## Code Examples

### Example 1: Basic Usage - Anonymous Pipe IPC between Parent and Child
```python
import os
import sys

def run_pipe_example():
    # os.pipe() returns two file descriptors: read_fd and write_fd
    read_fd, write_fd = os.pipe()

    pid = os.fork()

    if pid > 0:
        # Parent Process (Producer)
        os.close(read_fd)  # Close unused read end
        message = b"Greetings from Parent Process via Anonymous Pipe!"
        os.write(write_fd, message)
        os.close(write_fd)  # Closing sends EOF to reader
        
        # Wait for child process to terminate
        os.waitpid(pid, 0)
        print("[Parent] Child completed execution.")
    else:
        # Child Process (Consumer)
        os.close(write_fd)  # Close unused write end
        data = os.read(read_fd, 1024)
        print(f"[Child] Received message: {data.decode('utf-8')}")
        os.close(read_fd)
        sys.exit(0)

if __name__ == "__main__":
    if hasattr(os, 'fork'):
        run_pipe_example()
    else:
        print("Note: os.fork() is native to POSIX (Linux/macOS).")
```
**Explanation:** This code demonstrates an anonymous unidirectional pipe. The parent creates the pipe, calls `os.fork()`, and both processes close their unused file descriptors. The parent writes raw bytes to `write_fd`, and the child reads from `read_fd`. Closing the write descriptor signals an End-Of-File (EOF) condition to the reader.

### Example 2: Practical Application - Shared Memory with POSIX Synchronization
```python
from multiprocessing import Process, shared_memory, Lock
import time

def worker_process(shm_name: str, lock: Lock, worker_id: int):
    # Attach to existing shared memory block
    existing_shm = shared_memory.SharedMemory(name=shm_name)
    buffer = existing_shm.buf

    # Safely increment shared integer in shared memory buffer
    for _ in range(50):
        with lock:
            current_value = buffer[0]
            time.sleep(0.001)  # Simulate small calculation
            buffer[0] = current_value + 1

    existing_shm.close()

def main():
    # Allocate 10 bytes of shared physical RAM
    shm = shared_memory.SharedMemory(create=True, size=10)
    shm.buf[0] = 0  # Initialize shared counter to 0

    lock = Lock()  # IPC Process-safe lock backed by kernel semaphore

    p1 = Process(target=worker_process, args=(shm.name, lock, 1))
    p2 = Process(target=worker_process, args=(shm.name, lock, 2))

    p1.start(); p2.start()
    p1.join(); p2.join()

    print(f"Final Value in Shared Memory: {shm.buf[0]}")  # Expected: Exactly 100

    # Cleanup resources
    shm.close()
    shm.unlink()

if __name__ == "__main__":
    main()
```
**Explanation:** This code demonstrates zero-copy inter-process shared memory using Python's `multiprocessing.shared_memory`. Two isolated OS processes map the exact same physical memory block into their address spaces. Because shared memory lacks built-in synchronization, an IPC process lock protects the memory block against race conditions.

### Example 3: Advanced Pattern - Unix Domain Socket Server-Client IPC
```python
import socket
import os
import threading
import time

SOCKET_PATH = "/tmp/app_ipc_socket.sock"

def server_thread():
    if os.path.exists(SOCKET_PATH):
        os.remove(SOCKET_PATH)

    # AF_UNIX specifies a local Unix Domain Socket (faster than AF_INET)
    server = socket.socket(socket.AF_UNIX, socket.SOCK_STREAM)
    server.bind(SOCKET_PATH)
    server.listen(1)

    conn, _ = server.accept()
    request = conn.recv(1024).decode('utf-8')
    print(f"[UDS Server] Received query: {request}")
    conn.sendall(b"HTTP/1.1 200 OK Response via Kernel IPC")
    conn.close()
    server.close()
    if os.path.exists(SOCKET_PATH): os.remove(SOCKET_PATH)

def client_task():
    time.sleep(0.05)  # Wait for server to bind
    client = socket.socket(socket.AF_UNIX, socket.SOCK_STREAM)
    client.connect(SOCKET_PATH)
    client.sendall(b"PING: Payload Data")
    response = client.recv(1024).decode('utf-8')
    print(f"[UDS Client] Got response: {response}")
    client.close()

# Note: Unix domain sockets are supported on POSIX systems and Windows 10+
if hasattr(socket, 'AF_UNIX'):
    s = threading.Thread(target=server_thread)
    c = threading.Thread(target=client_task)
    s.start(); c.start()
    s.join(); c.join()
```
**Explanation:** This code demonstrates high-speed bidirectional communication via a Unix Domain Socket (`AF_UNIX`). Unlike TCP sockets connecting to `127.0.0.1`, Unix Domain Sockets communicate through a virtual filesystem inode and memory buffers, avoiding IP routing and TCP checksum calculations.

## Common Mistakes
1. **Forgetting to Close Unused Pipe File Descriptors**: If the parent process fails to close its read end of a pipe before writing, or the child fails to close its write end, EOF is never delivered. The reading process will hang indefinitely waiting for more data.
2. **Ignoring `SIGPIPE`**: Writing to a pipe or socket whose read end has been closed by the peer causes the kernel to deliver a `SIGPIPE` signal. By default, `SIGPIPE` immediately terminates the calling process without throwing a normal error unless caught or ignored.
3. **Unsynchronized Shared Memory**: Assuming that shared memory is thread-safe or process-safe. Memory reads and writes to shared memory bypass the OS kernel, meaning concurrent writes will silently produce corrupted data without mutual exclusion primitives.
4. **Blocking on Named Pipe `open()`**: By default, opening a FIFO for reading blocks until another process opens it for writing (and vice versa). Failing to account for this leads to indefinite process deadlocks if initialization ordering is mismatched.

## Best Practices
- **Choose the Right IPC Mechanism**:
  - *Shared Memory*: Highest throughput, high-frequency numerical data, large audio/video frames.
  - *Pipes*: Simple linear producer-consumer pipelines (e.g., shell commands `ls | grep`).
  - *Unix Domain Sockets*: Bidirectional client-server communication within the same host (e.g., Docker daemon communication).
  - *Signals*: Brief notifications and control states (e.g., graceful shutdown trigger).
- **Ensure Proper Cleanup**: Shared memory segments and Named Pipes persist in the operating system even after the creating process exits. Always unlink and remove IPC artifacts in termination handlers.
- **Enforce Message Boundaries**: When using stream-based IPC (pipes, streaming sockets), implement explicit message framing (length prefixing or delimiter bytes) because byte streams do not preserve packet boundaries.

## Practice Tips
- Implement a simple multi-process task worker where parent dispatches jobs over an anonymous pipe and workers return results via shared memory.
- Compare throughput and latency of Unix Domain Sockets vs TCP loopback (`127.0.0.1`) by benchmarking 100,000 small message transfers.
- Practice listing POSIX IPC objects in Linux using terminal commands: `ipcs -m` (shared memory), `ipcs -q` (message queues), and `ipcs -s` (semaphores).

## Technical Interview & Discussion Deep Dive (College Campus & Fresher Focus)

### 1. High-Frequency Interview Comparison Table
| IPC Mechanism | Speed / Latency | Direction | Relationship Required? | Kernel Copies | Persistence |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Anonymous Pipe** | Moderate | Unidirectional (Half-duplex) | Yes (Parent-Child) | 2 (User $\to$ Kernel $\to$ User) | Process Lifetime |
| **Named Pipe (FIFO)**| Moderate | Bidirectional / Half-duplex | No (Any unrelated process) | 2 | Filesystem (until deleted) |
| **Message Queue** | Moderate | Bidirectional (Tagged) | No | 2 | Kernel (survives process exit) |
| **Shared Memory** | **Fastest** (RAM speed) | Bidirectional (Full-duplex) | No | **0 (Zero Copy)** | Kernel / System reboot |
| **Unix Domain Socket**| Fast | Bidirectional (Full-duplex) | No | 1–2 | Filesystem path inode |
| **Network Socket** | Slowest | Bidirectional | No (Can span machines) | Multiple + TCP/IP overhead | Connection Lifetime |

---

## Frequently Asked Campus Interview Questions

### Q1: Why is Shared Memory the fastest Inter-Process Communication mechanism?
**Model Answer:**
In all other IPC mechanisms (pipes, message queues, sockets), transferring data requires copying data twice and switching between user and kernel modes:
1. Process A calls `write()`, requiring a user-to-kernel context switch, and data is copied from Process A's user space into kernel buffers.
2. Process B calls `read()`, requiring another user-to-kernel context switch, and data is copied from the kernel buffer into Process B's user space.

In **Shared Memory**, the OS maps the same physical memory frames directly into the page tables of both processes. Once established, data transfer occurs directly from RAM via CPU instructions (`MOV`, `memcpy`) without any system calls, context switches, or intermediate kernel buffer copies (**Zero-Copy Architecture**).

### Q2: What is the difference between an Anonymous Pipe and a Named Pipe (FIFO)?
**Model Answer:**
1. **Relationship**: Anonymous pipes can only be used between **related processes** that share a common ancestor through `fork()`. Named pipes have a directory entry on the filesystem and can be opened by any two **unrelated processes**.
2. **Lifetime**: Anonymous pipes exist only as long as the processes holding their open file descriptors are running. Named pipes persist on the filesystem until explicitly removed via `unlink()` or `rm`.
3. **Identification**: Anonymous pipes are referenced only via file descriptor integers returned by `pipe()`. Named pipes have a string path name (e.g., `/tmp/my_fifo`).

### Q3: What is the difference between `SIGKILL` and `SIGTERM`? Why can't `SIGKILL` be caught or ignored?
**Model Answer:**
- **`SIGTERM` (Signal 15)**: Requests a graceful termination. The target process can catch the signal, flush open file buffers, commit in-flight database transactions, close network sockets, and exit cleanly.
- **`SIGKILL` (Signal 9)**: Forces immediate, ungraceful termination.
- **Why can't `SIGKILL` be caught?** If an operating system permitted user processes to catch or block `SIGKILL`, a malicious or buggy program could enter an infinite loop, ignore all termination requests, and become impossible for the system administrator or kernel to kill. To guarantee that the operating system retains ultimate control over CPU and memory resources, the kernel acts on `SIGKILL` directly without dispatching it to user-space signal tables.

### Q4: What is a `SIGPIPE` signal, and when is it generated?
**Model Answer:**
`SIGPIPE` (Broken Pipe) is delivered to a process when it attempts to write to a pipe, socket, or FIFO where all reading processes have closed their reading file descriptors.
By default, `SIGPIPE` immediately terminates the writing process. In production server software (e.g., Nginx, web servers), this default must be overridden by setting the signal action to `SIG_IGN` (ignore) or using the socket flag `MSG_NOSIGNAL`; otherwise, a sudden client browser disconnect will crash the entire server process.

### Q5: How do Unix Domain Sockets compare to Network Sockets (localhost `127.0.0.1`)?
**Model Answer:**
Even when connecting to the loopback interface (`127.0.0.1`), network sockets execute the full TCP/IP networking stack: they generate TCP sequence numbers, compute checksums, verify flow control, handle sliding window acknowledgments, and construct packet headers.
**Unix Domain Sockets (`AF_UNIX`)** recognize that both endpoints reside on the exact same kernel. They completely bypass the TCP/IP stack, copying bytes directly between socket buffers in kernel RAM. As a result, Unix Domain Sockets exhibit roughly **2x higher throughput and 50% lower latency** than loopback TCP sockets. Additionally, Unix Domain Sockets allow transferring open file descriptors across processes using `sendmsg()`.

### Q6: What happens if a process writes data into a pipe faster than the consumer reads it?
**Model Answer:**
A pipe has a finite internal kernel buffer capacity (typically 64 KB on Linux).
- If the pipe buffer becomes completely full, subsequent `write()` calls by the producer will **block** by default until the consumer reads enough bytes to create free buffer space.
- If the write file descriptor was opened in non-blocking mode (`O_NONBLOCK`), the `write()` system call returns immediately with an error `EAGAIN` or `EWOULDBLOCK`.
- If the write size is less than or equal to `PIPE_BUF` (typically 4,096 bytes on Linux), the write is guaranteed to be **atomic** (it will not be interleaved with writes from other concurrent processes).

## Related Concepts
- **Prerequisites:** Process Management, Virtual Memory, File Systems.
- **Next Steps:** Process Synchronization, Sockets & Network Programming, Distributed Systems.

## Quick Reference
```bash
# Terminal Inspection of POSIX IPC objects
ipcs -m    # View active shared memory segments
ipcs -q    # View active message queues
ipcs -s    # View active semaphore arrays
ipcrm -m <shmid>  # Delete shared memory segment
```
```python
# Standard Pipe Creation
read_fd, write_fd = os.pipe()

# POSIX Signal Handling in Python
import signal
signal.signal(signal.SIGINT, custom_handler)   # Catch Ctrl+C
signal.signal(signal.SIGPIPE, signal.SIG_IGN)  # Prevent crash on broken pipe
```
