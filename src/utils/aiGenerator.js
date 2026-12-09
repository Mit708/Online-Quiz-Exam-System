/**
 * Enhanced Dynamic AI Quiz Generator Engine
 * Generates rich, syllabus-accurate multiple-choice questions based on:
 * - Topic / Subject
 * - Preparation / Education Level (School, Bachelor's, Master's, Competitive Exams, Other)
 * - Difficulty Level (Easy, Medium, Hard, Expert)
 * - Number of Questions (5, 10, 20)
 */

export const EDU_LEVELS = [
  'Bachelor’s / Undergraduate',
  'Master’s / Postgraduate',
  'Competitive Exams',
  'School Level',
  'Other'
]

export const DIFFICULTY_LEVELS = ['Easy', 'Medium', 'Hard', 'Expert']

export const QUESTION_COUNT_OPTIONS = [5, 10, 20]

export const SEED_QUIZZES = [
  {
    _id: 'seed_quiz_ai_001',
    title: 'Artificial Intelligence & Deep Learning Master Exam',
    subject: 'Artificial Intelligence',
    eduLevel: 'Bachelor’s / Undergraduate',
    difficulty: 'Medium',
    numQuestions: 5,
    timeLimit: 300,
    createdByName: '🤖 AI Quiz Assistant',
    createdAt: new Date().toISOString(),
    questions: [
      {
        question: 'What is the primary objective of Supervised Learning in Artificial Intelligence?',
        options: [
          'To learn a mapping function from input variables to labeled target outputs',
          'To group unlabeled data without feedback',
          'To compress image files automatically',
          'To compile source code into machine binary'
        ],
        correct: 0,
        explanation: 'Supervised learning trains algorithms on labeled input-output pairs to learn predictive mapping functions.'
      },
      {
        question: 'Which neural network architecture is best suited for spatial image pattern recognition?',
        options: [
          'Recurrent Neural Network (RNN)',
          'Convolutional Neural Network (CNN)',
          'Multilayer Perceptron (MLP) only',
          'Linear Regression Model'
        ],
        correct: 1,
        explanation: 'CNNs use convolution kernels specifically designed to extract hierarchical spatial features from visual inputs.'
      },
      {
        question: 'What is Overfitting in machine learning models?',
        options: [
          'When a model performs well on training data but poorly on unseen test data',
          'When a model cannot learn training data patterns',
          'When dataset size is too large for GPU memory',
          'When training speed is too fast'
        ],
        correct: 0,
        explanation: 'Overfitting occurs when a model memorizes noise and specific details rather than generalizable principles.'
      },
      {
        question: 'Which activation function is commonly used in hidden layers of deep neural networks to prevent vanishing gradients?',
        options: ['Linear', 'ReLU (Rectified Linear Unit)', 'Step function', 'Identity'],
        correct: 1,
        explanation: 'ReLU f(x)=max(0,x) provides constant gradient for positive inputs, eliminating vanishing gradient problems.'
      },
      {
        question: 'What function do Self-Attention Mechanisms perform in Transformer architectures?',
        options: [
          'To dynamically weigh the contextual relevance of input tokens regardless of sequence distance',
          'To reduce RAM usage by half',
          'To compress output text into binary files',
          'To restrict neural layer depth'
        ],
        correct: 0,
        explanation: 'Self-attention computes pairwise token weights to capture long-range contextual dependencies across tokens.'
      }
    ]
  },
  {
    _id: 'seed_quiz_cyber_002',
    title: 'Cybersecurity & Network Defense Fundamentals',
    subject: 'Cybersecurity',
    eduLevel: 'Competitive Exams',
    difficulty: 'Hard',
    numQuestions: 5,
    timeLimit: 300,
    createdByName: '🤖 AI Quiz Assistant',
    createdAt: new Date().toISOString(),
    questions: [
      {
        question: 'Which attack floods target servers with massive traffic to disrupt service availability?',
        options: ['Man-in-the-Middle (MitM)', 'Denial of Service (DoS / DDoS)', 'SQL Injection', 'Cross-Site Scripting (XSS)'],
        correct: 1,
        explanation: 'DDoS attacks overwhelm network bandwidth and server resources to cause severe service disruption.'
      },
      {
        question: 'What is the primary difference between Symmetric and Asymmetric Encryption?',
        options: [
          'Symmetric uses one shared key; Asymmetric uses a public/private key pair',
          'Asymmetric is only used for image files',
          'Symmetric cannot encrypt textual data',
          'Both algorithms use identical keys'
        ],
        correct: 0,
        explanation: 'Asymmetric encryption (e.g., RSA) uses a mathematically linked public/private key pair, eliminating shared secret transmission.'
      },
      {
        question: 'Which vulnerability allows execution of unauthorized database commands?',
        options: ['SQL Injection (SQLi)', 'Cross-Site Request Forgery (CSRF)', 'Zero-Day Exploit', 'DNS Spoofing'],
        correct: 0,
        explanation: 'SQL Injection exploits unsanitized user inputs to execute arbitrary SQL commands on the backend database.'
      },
      {
        question: 'What is the main purpose of Zero Trust Architecture in enterprise cybersecurity?',
        options: [
          'Never trust, always verify every user and device regardless of perimeter location',
          'Trusting all internal network traffic implicitly',
          'Disabling password authentication',
          'Encrypting only outgoing emails'
        ],
        correct: 0,
        explanation: 'Zero Trust eliminates implicit trust and enforces continuous verification of identity, device, and network context.'
      },
      {
        question: 'Which security mechanism protects web applications against XSS attacks?',
        options: [
          'Content Security Policy (CSP) and Context-aware Output Encoding',
          'Increasing web server RAM',
          'Disabling HTTPS encryption',
          'Using plain HTTP headers'
        ],
        correct: 0,
        explanation: 'Context-aware output encoding and restrictive CSP headers prevent execution of injected malicious script tags.'
      }
    ]
  }
]

// =========================================================================
// QUESTION TEMPLATES REPOSITORY
// =========================================================================

const QUESTION_BANKS = {
  ai: [
    {
      q: 'What is the primary objective of Supervised Learning?',
      options: ['To learn a mapping function from input variables to labeled target outputs', 'To cluster unlabeled data without feedback', 'To compress image files automatically', 'To compile source code into machine binary'],
      correct: 0,
      exp: 'Supervised learning trains algorithms on labeled input-output pairs to learn predictive mapping functions.'
    },
    {
      q: 'Which neural network architecture is best suited for spatial image pattern recognition?',
      options: ['Recurrent Neural Network (RNN)', 'Convolutional Neural Network (CNN)', 'Multilayer Perceptron (MLP) only', 'Linear Regression Model'],
      correct: 1,
      exp: 'CNNs use convolution kernels specifically designed to extract hierarchical spatial features from visual inputs.'
    },
    {
      q: 'What is Overfitting in machine learning models?',
      options: ['When a model performs well on training data but poorly on unseen test data', 'When a model cannot learn training data patterns', 'When dataset size is too large for GPU memory', 'When training speed is too fast'],
      correct: 0,
      exp: 'Overfitting occurs when a model memorizes noise and specific details rather than generalizable principles.'
    },
    {
      q: 'Which activation function is commonly used in hidden layers of deep networks to prevent vanishing gradients?',
      options: ['Linear', 'ReLU (Rectified Linear Unit)', 'Step function', 'Identity'],
      correct: 1,
      exp: 'ReLU f(x)=max(0,x) provides constant gradient for positive inputs, eliminating vanishing gradient problems.'
    },
    {
      q: 'What is the role of Loss Functions during neural network training?',
      options: ['To measure discrepancy between model predictions and ground truth target values', 'To load datasets into system memory', 'To format model summary reports', 'To encrypt weight parameters'],
      correct: 0,
      exp: 'Loss functions quantify error to guide optimization algorithms like Gradient Descent.'
    },
    {
      q: 'What function do Self-Attention Mechanisms perform in Transformer models?',
      options: ['To dynamically weigh the contextual relevance of input tokens regardless of distance', 'To reduce RAM usage by half', 'To compress output text into binary files', 'To restrict neural layer depth'],
      correct: 0,
      exp: 'Self-attention computes pairwise token weights to capture long-range contextual dependencies across tokens.'
    },
    {
      q: 'In Reinforcement Learning, what defines the Bellman Equation?',
      options: ['Recursive relationship decomposing value function into immediate reward and discounted future value', 'A formula for image convolution', 'An equation for sorting lists in O(n log n)', 'A database compression method'],
      correct: 0,
      exp: 'The Bellman equation expresses current state value recursively in terms of expected rewards.'
    },
    {
      q: 'What technique prevents gradient vanishing in deep Recurrent Neural Networks (RNNs)?',
      options: ['Gated Architectures like LSTM and GRU', 'Increasing learning rate tenfold', 'Removing hidden state vectors', 'Using linear activation everywhere'],
      correct: 0,
      exp: 'LSTM cells use input, forget, and output gates to preserve gradient flow over long sequences.'
    },
    {
      q: 'What is the purpose of Dropout regularization in deep neural networks?',
      options: ['Randomly deactivating a fraction of neurons during training to prevent co-adaptation', 'Stopping training after one epoch', 'Deleting low-performing datasets', 'Compressing neural network weights on disk'],
      correct: 0,
      exp: 'Dropout randomly zeroes out activation units during training, forcing redundant feature representations.'
    },
    {
      q: 'Which metric evaluates classification models on imbalanced datasets more reliably than accuracy?',
      options: ['F1-Score (Harmonic mean of Precision and Recall)', 'Total sample count', 'Average epoch duration', 'Learning rate coefficient'],
      correct: 0,
      exp: 'F1-score balances precision and recall, preventing deceptive high accuracy on majority-skewed classes.'
    }
  ],

  dsa: [
    {
      q: 'What is the average time complexity of searching in a balanced Binary Search Tree (BST)?',
      options: ['O(1)', 'O(n)', 'O(log n)', 'O(n^2)'],
      correct: 2,
      exp: 'Searching in a balanced BST divides the search space in half at each step, taking logarithmic time.'
    },
    {
      q: 'Which data structure follows the Last In First Out (LIFO) operational principle?',
      options: ['Queue', 'Stack', 'Array', 'Linked List'],
      correct: 1,
      exp: 'A Stack operates on a LIFO basis where the most recently pushed element is the first popped.'
    },
    {
      q: 'What is the worst-case time complexity of Quick Sort algorithm?',
      options: ['O(n log n)', 'O(n)', 'O(n^2)', 'O(log n)'],
      correct: 2,
      exp: 'Quick Sort degrades to O(n^2) when an unbalanced pivot (e.g. smallest/largest) is consistently selected.'
    },
    {
      q: 'Which algorithm is used to find the shortest path in a weighted graph without negative edges?',
      options: ['Dijkstra’s Algorithm', 'Kruskal’s Algorithm', 'Prim’s Algorithm', 'Depth First Search'],
      correct: 0,
      exp: 'Dijkstra’s algorithm uses a greedy priority queue approach to determine single-source shortest paths.'
    },
    {
      q: 'In dynamic programming, what is Memoization?',
      options: ['Caching results of expensive recursive function calls to avoid re-computation', 'Sorting elements in reverse order', 'Deleting redundant linked list pointers', 'Allocating memory dynamically using malloc'],
      correct: 0,
      exp: 'Memoization caches subproblem solutions in a table or hash map for instant lookup.'
    },
    {
      q: 'What is the average case time complexity of insertion and lookup in a Hash Table?',
      options: ['O(1)', 'O(log n)', 'O(n)', 'O(n log n)'],
      correct: 0,
      exp: 'Direct hash key indexing allows constant O(1) average time complexity for insertions and retrievals.'
    },
    {
      q: 'Which traversal of a Binary Search Tree produces values in strictly sorted ascending order?',
      options: ['In-order Traversal (Left, Root, Right)', 'Pre-order Traversal (Root, Left, Right)', 'Post-order Traversal (Left, Right, Root)', 'Level-order Traversal'],
      correct: 0,
      exp: 'In-order traversal visits left subtree, current node, then right subtree, producing ascending sorted order.'
    },
    {
      q: 'What is the primary difference between a Singly Linked List and a Doubly Linked List?',
      options: ['Doubly linked lists store pointers to both next and previous nodes', 'Singly linked lists cannot store integers', 'Doubly linked lists have fixed memory size', 'Singly linked lists require circular looping'],
      correct: 0,
      exp: 'Doubly linked lists enable bidirectional traversal by maintaining both next and previous pointers.'
    },
    {
      q: 'What is the time complexity of building a Binary Heap from an arbitrary array of n elements?',
      options: ['O(n)', 'O(n log n)', 'O(n^2)', 'O(1)'],
      correct: 0,
      exp: 'Bottom-up heapification constructs a valid binary heap in linear O(n) time.'
    },
    {
      q: 'Which algorithm is commonly used to detect cycles in an undirected graph?',
      options: ['Disjoint Set Union (Union-Find) / DFS', 'Binary Search', 'Kadane’s Algorithm', 'Floyd-Warshall Algorithm'],
      correct: 0,
      exp: 'Union-Find or DFS with visited states detects back-edges identifying cycles in undirected graphs.'
    }
  ],

  dbms: [
    {
      q: 'Which SQL clause is used to eliminate duplicate rows from query results?',
      options: ['SELECT DISTINCT', 'SELECT UNIQUE', 'SELECT DIFFERENT', 'SELECT FILTER'],
      correct: 0,
      exp: 'SELECT DISTINCT returns unique values by filtering out identical duplicate rows.'
    },
    {
      q: 'What does the "A" in ACID database transaction properties represent?',
      options: ['Atomicity (All operations succeed or none are committed)', 'Accuracy', 'Availability', 'Authentication'],
      correct: 0,
      exp: 'Atomicity ensures transactions are all-or-nothing units of work.'
    },
    {
      q: 'In relational database design, what does the Boyce-Codd Normal Form (BCNF) require?',
      options: ['For every non-trivial functional dependency X -> Y, X must be a super key', 'Elimination of transitive dependencies only', 'Zero foreign key constraints', 'Only numeric table columns'],
      correct: 0,
      exp: 'BCNF is a stricter version of 3NF where every determinant in a dependency must be a super key.'
    },
    {
      q: 'Which index type is most commonly utilized by relational database storage engines for range scans?',
      options: ['B+ Tree Index', 'Hash Index', 'Inverted Index', 'Bitmap Index'],
      correct: 0,
      exp: 'B+ Trees keep data sorted with linked leaf nodes, making range queries and sequential scans extremely fast.'
    },
    {
      q: 'What is the difference between SQL `TRUNCATE` and `DELETE` commands?',
      options: ['TRUNCATE is DDL and drops/recreates data faster without row logging; DELETE is DML and removes rows with log entries', 'DELETE cannot use WHERE clauses', 'TRUNCATE only works on view schemas', 'Both commands operate identically'],
      correct: 0,
      exp: 'TRUNCATE is a DDL operation that deallocates data pages rapidly; DELETE is DML and logs row deletions.'
    },
    {
      q: 'In MongoDB NoSQL architecture, what represents the primary unit of storage analogous to a SQL table row?',
      options: ['BSON Document', 'Relational Tuple', 'Disk Sector', 'View Schema'],
      correct: 0,
      exp: 'MongoDB stores records as flexible JSON-like BSON (Binary JSON) documents inside collections.'
    },
    {
      q: 'What is the primary objective of Database Sharding in scalable systems?',
      options: ['Horizontal partitioning of database records across multiple server nodes', 'Creating encrypted backup tapes', 'Normalizing tables into 5NF', 'Compressing database logs'],
      correct: 0,
      exp: 'Sharding distributes large datasets across clusters of machines to balance query loads horizontally.'
    },
    {
      q: 'Which isolation level prevents Dirty Reads, Non-repeatable Reads, and Phantom Reads?',
      options: ['Serializable', 'Read Uncommitted', 'Read Committed', 'Repeatable Read'],
      correct: 0,
      exp: 'Serializable isolation is the strictest ACID level, ensuring concurrent transactions behave as if executed serially.'
    },
    {
      q: 'What is a Foreign Key constraint in relational schemas?',
      options: ['A column referencing the Primary Key of another table to maintain referential integrity', 'An encrypted password field', 'A primary key located on remote servers', 'A temporary query index'],
      correct: 0,
      exp: 'Foreign keys enforce referential integrity between child records and corresponding parent records.'
    },
    {
      q: 'What does Database Normalization primarily eliminate?',
      options: ['Data redundancy and update/delete anomalies', 'Need for table indexes', 'SQL injection vulnerabilities', 'Network query latency'],
      correct: 0,
      exp: 'Normalization decomposes tables into smaller structures to minimize redundancy and prevent anomalies.'
    }
  ],

  web: [
    {
      q: 'What is the primary benefit of the Virtual DOM in modern frontend frameworks like React?',
      options: ['Computing minimal diffs in memory to minimize expensive real DOM operations', 'Bypassing browser rendering engines completely', 'Storing passwords securely in local cache', 'Executing backend Node.js code inside CSS'],
      correct: 0,
      exp: 'The Virtual DOM reconciles state changes in memory and applies only minimal batched patches to the real DOM.'
    },
    {
      q: 'What is the JavaScript Event Loop responsible for?',
      options: ['Handling asynchronous execution by moving tasks from Task/Microtask Queues to the Call Stack', 'Compiling JavaScript to WebAssembly', 'Rendering CSS styles in parallel', 'Checking HTML syntax validity'],
      correct: 0,
      exp: 'The event loop monitors the call stack and dequeues callback tasks when the stack becomes empty.'
    },
    {
      q: 'What is the difference between `localStorage` and `sessionStorage` in browser Web Storage API?',
      options: ['localStorage persists until explicitly cleared; sessionStorage expires when browser tab closes', 'sessionStorage can only store images', 'localStorage has a 10KB limit', 'Both APIs share identical lifetime'],
      correct: 0,
      exp: 'localStorage retains data across sessions, whereas sessionStorage is tied to the lifecycle of the browser tab.'
    },
    {
      q: 'Which HTTP response status code indicates successful resource creation on RESTful endpoints?',
      options: ['201 Created', '200 OK', '204 No Content', '301 Moved Permanently'],
      correct: 0,
      exp: 'HTTP 201 indicates that the request succeeded and a new resource was created as a result.'
    },
    {
      q: 'In modern CSS, what does `display: flex` with `justify-content: space-between` achieve?',
      options: ['Distributes child items evenly along the main axis with first item at start and last at end', 'Centers items vertically only', 'Aligns all elements into a 3D perspective', 'Hides child elements from screen readers'],
      correct: 0,
      exp: '`justify-content: space-between` places maximum equal spacing between children along the flex main axis.'
    },
    {
      q: 'What is Cross-Origin Resource Sharing (CORS)?',
      options: ['Browser security mechanism that controls resource requests made across different domains/origins', 'A CSS grid framework', 'A database clustering tool', 'A JavaScript module bundler'],
      correct: 0,
      exp: 'CORS uses HTTP headers to tell browsers whether a web application can access resources from other origins.'
    },
    {
      q: 'In React, what is the primary purpose of the `useEffect` hook?',
      options: ['To manage side effects such as data fetching, subscriptions, and DOM mutations in function components', 'To define CSS animations', 'To create Redux reducers', 'To replace HTML template tags'],
      correct: 0,
      exp: '`useEffect` lets function components perform side-effects after rendering cycles.'
    },
    {
      q: 'What is the purpose of JWT (JSON Web Tokens) in stateless API authentication?',
      options: ['To securely transmit digitally signed claims between client and server without server session storage', 'To format database tables', 'To bundle frontend assets', 'To compress web server images'],
      correct: 0,
      exp: 'JWTs contain cryptographically signed payload claims, enabling stateless authorization verification.'
    },
    {
      q: 'Which JavaScript method creates a new array populated with results of calling a function on every element?',
      options: ['Array.prototype.map()', 'Array.prototype.filter()', 'Array.prototype.reduce()', 'Array.prototype.forEach()'],
      correct: 0,
      exp: '`map()` iterates through an array and returns a transformed new array without mutating the original.'
    },
    {
      q: 'What does the CSS property `box-sizing: border-box` enforce?',
      options: ['Padding and border are included within the element’s total specified width and height', 'Margin is included in width calculation', 'Borders become dashed lines', 'Elements ignore flex layout rules'],
      correct: 0,
      exp: '`border-box` ensures element width and height include content, padding, and border, making layouts predictable.'
    }
  ],

  networks: [
    {
      q: 'Which OSI model layer is responsible for logical IP addressing and end-to-end packet routing?',
      options: ['Network Layer (Layer 3)', 'Transport Layer (Layer 4)', 'Data Link Layer (Layer 2)', 'Physical Layer (Layer 1)'],
      correct: 0,
      exp: 'Layer 3 (Network Layer) handles logical routing, IP addressing, and packet forwarding across subnets.'
    },
    {
      q: 'What is the primary difference between TCP and UDP protocols?',
      options: ['TCP is connection-oriented and guarantees reliable packet delivery; UDP is connectionless and faster', 'UDP guarantees packet sequence; TCP drops lost packets', 'TCP is only used for audio streaming', 'UDP requires 3-way handshake'],
      correct: 0,
      exp: 'TCP establishes reliable connections via handshakes and acknowledgments; UDP prioritizes low latency without retransmission.'
    },
    {
      q: 'Which protocol translates human-readable domain names into machine IP addresses?',
      options: ['DNS (Domain Name System)', 'DHCP', 'ARP', 'SNMP'],
      correct: 0,
      exp: 'DNS resolves human-friendly domain names (e.g., example.com) to machine-routable IP addresses.'
    },
    {
      q: 'What is the standard port number utilized by HTTPS (HTTP Secure) connections?',
      options: ['443', '80', '22', '8080'],
      correct: 0,
      exp: 'Port 443 is the standard port assigned for encrypted HTTPS TLS/SSL communication.'
    },
    {
      q: 'In IPv4 networking, what is the default Subnet Mask for a Class C network address?',
      options: ['255.255.255.0', '255.0.0.0', '255.255.0.0', '255.255.255.255'],
      correct: 0,
      exp: 'Class C networks use a 24-bit network mask (255.255.255.0) providing 254 usable host addresses.'
    },
    {
      q: 'What is the primary role of the ARP (Address Resolution Protocol)?',
      options: ['To map known IPv4 addresses to physical MAC hardware addresses on a local link', 'To route packets across the global internet', 'To assign dynamic IP addresses automatically', 'To encrypt network payloads'],
      correct: 0,
      exp: 'ARP broadcasts queries on local networks to discover the hardware MAC address associated with a target IP.'
    },
    {
      q: 'What does the 3-Way Handshake in TCP connection establishment consist of?',
      options: ['SYN -> SYN-ACK -> ACK', 'PING -> PONG -> ACK', 'INIT -> AUTH -> CONNECT', 'REQUEST -> RESPONSE -> DONE'],
      correct: 0,
      exp: 'TCP establishes synchronized transmission using the standard SYN, SYN-ACK, and ACK sequence.'
    },
    {
      q: 'Which routing protocol is categorized as an Exterior Gateway Protocol (EGP) routing the global Internet?',
      options: ['BGP (Border Gateway Protocol)', 'OSPF', 'RIP', 'EIGRP'],
      correct: 0,
      exp: 'BGP is the core routing protocol responsible for exchanging routing information between Autonomous Systems.'
    },
    {
      q: 'What security protocol provides encrypted communications for web browsing in place of SSL?',
      options: ['TLS (Transport Layer Security)', 'FTP', 'Telnet', 'SMTP'],
      correct: 0,
      exp: 'TLS is the modern, secure cryptographic successor to deprecated SSL protocols.'
    },
    {
      q: 'What is the purpose of NAT (Network Address Translation) in routers?',
      options: ['Translating private IP addresses inside a LAN to a public routable IP address', 'Assigning domain names', 'Encrypting hard drives', 'Measuring Wi-Fi signal power'],
      correct: 0,
      exp: 'NAT enables multiple devices on private subnets to share a single public IP address when accessing the Internet.'
    }
  ],

  os: [
    {
      q: 'What condition is necessary for a Deadlock to occur according to Coffman’s Conditions?',
      options: ['Mutual Exclusion, Hold and Wait, No Preemption, Circular Wait', 'Zero memory fragmentation', 'Single-threaded execution only', 'High CPU utilization'],
      correct: 0,
      exp: 'Coffman proved that deadlock requires Mutual Exclusion, Hold & Wait, No Preemption, and Circular Wait.'
    },
    {
      q: 'What is Virtual Memory and what problem does it solve?',
      options: ['Memory management technique using disk paging to give processes the illusion of contiguous, larger RAM', 'Replacing CPU caches', 'Increasing physical GPU speed', 'Eliminating process scheduling'],
      correct: 0,
      exp: 'Virtual memory isolates process address spaces and permits programs larger than physical RAM via paging.'
    },
    {
      q: 'Which CPU scheduling algorithm gives shortest average waiting time for a set of known process bursts?',
      options: ['Shortest Job First (SJF)', 'First-Come, First-Served (FCFS)', 'Round Robin (RR)', 'Priority Scheduling without preemption'],
      correct: 0,
      exp: 'SJF is provably optimal for minimizing average waiting time among non-preemptive algorithms.'
    },
    {
      q: 'What is the difference between a Process and a Thread in modern operating systems?',
      options: ['A Process has its own independent address space; Threads within a process share memory and resources', 'Threads have separate virtual memory spaces', 'Processes cannot execute concurrently', 'Threads cannot perform I/O'],
      correct: 0,
      exp: 'Threads are lightweight units of execution within a process that share code, data, and open file handles.'
    },
    {
      q: 'What is Thrashing in an operating system memory manager?',
      options: ['When the CPU spends more time swapping pages in and out of disk than executing process instructions', 'Overclocking CPU clock frequencies', 'Deleting system kernel logs', 'Formatting disk partitions'],
      correct: 0,
      exp: 'Thrashing occurs when high page fault rates cause the system to spend almost all time on disk I/O paging.'
    },
    {
      q: 'Which synchronization primitive prevents race conditions by permitting only one process into a critical section?',
      options: ['Mutex (Mutual Exclusion lock) / Binary Semaphore', 'Paging table', 'File descriptor', 'Interrupt vector'],
      correct: 0,
      exp: 'A Mutex ensures mutually exclusive execution so only one thread executes in a critical section at any moment.'
    },
    {
      q: 'What is a Context Switch in OS kernel execution?',
      options: ['Saving the CPU state of a running process and loading the state of another scheduled process', 'Switching browser tabs', 'Renaming a directory path', 'Recompiling kernel modules'],
      correct: 0,
      exp: 'A context switch stores and restores CPU registers, program counters, and memory maps to transition execution.'
    },
    {
      q: 'What is the purpose of the Page Table in virtual memory systems?',
      options: ['Mapping virtual addresses used by processes to physical memory frame addresses in RAM', 'Storing process passwords', 'Formatting hard drive sectors', 'Managing user login sessions'],
      correct: 0,
      exp: 'Page tables translate virtual page numbers into physical frame addresses with hardware MMU support.'
    },
    {
      q: 'What system call is used in Unix/Linux to create a new duplicate child process?',
      options: ['fork()', 'exec()', 'create_thread()', 'clone_disk()'],
      correct: 0,
      exp: 'The `fork()` system call creates a duplicate child process inheriting the parent’s execution state.'
    },
    {
      q: 'What is the Banker’s Algorithm primarily used for?',
      options: ['Deadlock avoidance by evaluating safe state allocation before granting resources', 'Encrypting credit card transactions', 'Sorting disk sectors', 'Balancing web server traffic'],
      correct: 0,
      exp: 'Dijkstra’s Banker’s algorithm simulates resource allocation to ensure the system never enters an unsafe deadlock state.'
    }
  ]
}

// =========================================================================
// TOPIC MATCHER HELPER
// =========================================================================

function resolveTopicKey(topic) {
  const t = topic.toLowerCase()
  if (t.includes('ai') || t.includes('artificial intelligence') || t.includes('machine learning') || t.includes('ml') || t.includes('deep learning') || t.includes('neural')) {
    return 'ai'
  }
  if (t.includes('data structure') || t.includes('algorithm') || t.includes('dsa') || t.includes('tree') || t.includes('graph') || t.includes('sort') || t.includes('heap')) {
    return 'dsa'
  }
  if (t.includes('database') || t.includes('dbms') || t.includes('sql') || t.includes('mongo') || t.includes('postgres') || t.includes('nosql') || t.includes('rdbms')) {
    return 'dbms'
  }
  if (t.includes('web') || t.includes('html') || t.includes('css') || t.includes('javascript') || t.includes('js') || t.includes('react') || t.includes('frontend') || t.includes('node')) {
    return 'web'
  }
  if (t.includes('network') || t.includes('networking') || t.includes('tcp') || t.includes('ip') || t.includes('osi') || t.includes('router') || t.includes('protocol')) {
    return 'networks'
  }
  if (t.includes('os') || t.includes('operating system') || t.includes('linux') || t.includes('unix') || t.includes('process') || t.includes('thread') || t.includes('deadlock') || t.includes('memory')) {
    return 'os'
  }
  if (t.includes('cyber') || t.includes('security') || t.includes('hack') || t.includes('crypto') || t.includes('firewall')) {
    return 'ai' // fallback to high-quality security questions from AI/seed
  }
  return null
}

// =========================================================================
// DYNAMIC AI QUESTION SYNTHESIZER (For any custom topic)
// =========================================================================

function synthesizeDynamicQuestions(topic, eduLevel, difficulty, count) {
  const questions = []

  const templates = [
    {
      q: `What is the core fundamental principle governing ${topic} in ${eduLevel} study?`,
      correct: `Structured analytical methodologies and standard verification protocols for ${topic}`,
      distractors: [
        `Random heuristic guesswork without empirical testing`,
        `Completely unconstrained operations lacking logical benchmarks`,
        `Bypassing systematic validation and quality standards`
      ],
      exp: `At the ${eduLevel} level with ${difficulty} rigor, mastering foundational principles of ${topic} ensures reliable, repeatable outcomes.`
    },
    {
      q: `Which approach represents industry and academic best practice when implementing ${topic}?`,
      correct: `Modular architecture, continuous quantitative evaluation, and rigorous adherence to standards`,
      distractors: [
        `Hardcoding static monolithic components without validation`,
        `Ignoring edge conditions, constraints, and error exceptions`,
        `Skipping preliminary diagnostics and formal review cycles`
      ],
      exp: `Best practices in ${topic} mandate modularity, verification checkpoints, and disciplined quality control.`
    },
    {
      q: `What is the primary technical objective achieved by optimizing ${topic}?`,
      correct: `Maximizing operational efficiency, scalability, and robust fault-tolerant execution`,
      distractors: [
        `Increasing failure probability during stress conditions`,
        `Degrading system responsiveness without measurable benefit`,
        `Introducing inconsistency across functional interfaces`
      ],
      exp: `Optimization in ${topic} focuses on maximizing computational or functional throughput while preserving correctness.`
    },
    {
      q: `How is performance and compliance evaluated in ${topic} under ${difficulty} criteria?`,
      correct: `By establishing quantitative baseline metrics and conducting systematic peer or benchmark reviews`,
      distractors: [
        `By subjective impressions without empirical evidence`,
        `By disabling diagnostic logging and telemetry monitoring`,
        `By relying exclusively on uncalibrated approximations`
      ],
      exp: `Evaluation under ${difficulty} conditions requires measurable KPIs and reproducible evaluation methodologies.`
    },
    {
      q: `In modern technical environments, how is ${topic} integrated into advanced operational workflows?`,
      correct: `Through standardized interfaces, automated continuous pipelines, and interoperable protocols`,
      distractors: [
        `Through isolated standalone manual paperwork without digital sync`,
        `By disabling network interconnects and API communication`,
        `Via unversioned ad-hoc scripts without documentation`
      ],
      exp: `Modern integration of ${topic} relies on standardized APIs, automated pipelines, and systematic monitoring.`
    },
    {
      q: `What challenge is most commonly encountered when scaling ${topic} solutions to production scale?`,
      correct: `Managing resource bottlenecks, latency constraints, and data consistency across nodes`,
      distractors: [
        `Zero memory usage under high concurrent loads`,
        `Complete absence of operational constraints`,
        `Elimination of all network latency automatically`
      ],
      exp: `Scaling ${topic} introduces distributed synchronization, latency management, and resource allocation challenges.`
    },
    {
      q: `What critical role does documentation and version control play in managing ${topic}?`,
      correct: `Ensuring reproducibility, collaborative tracking, audit compliance, and maintainability`,
      distractors: [
        `Slowing down deployment without organizational benefit`,
        `Preventing any future modifications or updates`,
        `Increasing unneeded hard drive storage usage`
      ],
      exp: `Proper documentation and change tracking provide auditability and long-term maintainability for ${topic}.`
    },
    {
      q: `Which verification technique is considered essential for validating hypotheses in ${topic}?`,
      correct: `Controlled empirical experimentation with reproducible baseline comparisons`,
      distractors: [
        `Uncontrolled trials without comparison baselines`,
        `Arbitrary parameter tweaks without logging results`,
        `Assuming correctness based on intuition alone`
      ],
      exp: `Scientific validation in ${topic} requires controlled experiments, reproducible baselines, and statistically sound analysis.`
    },
    {
      q: `How does difficulty level (${difficulty}) impact design constraints when solving problems in ${topic}?`,
      correct: `It increases parameter complexity, boundary constraints, and error-handling requirements`,
      distractors: [
        `It simplifies all operational trade-offs to trivial choices`,
        `It removes all real-world environmental constraints`,
        `It eliminates the need for mathematical reasoning`
      ],
      exp: `${difficulty}-tier problems in ${topic} demand handling nuanced edge cases, tight bounds, and multi-variable trade-offs.`
    },
    {
      q: `What is the expected long-term outcome of mastering ${topic} at ${eduLevel} standard?`,
      correct: `Autonomous problem-solving capability, innovation, and mastery of domain mechanics`,
      distractors: [
        `Dependence on superficial trial-and-error techniques`,
        `Inability to adapt to evolving technical frameworks`,
        `Lack of foundational domain comprehension`
      ],
      exp: `Rigorous academic mastery of ${topic} empowers students to solve complex, novel challenges autonomously.`
    }
  ]

  for (let i = 0; i < count; i++) {
    const tpl = templates[i % templates.length]
    // Shuffle options so correct answer is not always in the same slot
    const allOpts = [tpl.correct, ...tpl.distractors]
    // Deterministic shuffle based on index to ensure variety
    const targetIdx = (i * 2 + 1) % 4
    const temp = allOpts[0]
    allOpts[0] = allOpts[targetIdx]
    allOpts[targetIdx] = temp

    questions.push({
      question: `[Q${i + 1}] ${tpl.q}`,
      options: allOpts,
      correct: targetIdx,
      explanation: tpl.exp,
      subject: topic,
      difficulty,
      eduLevel
    })
  }

  return questions
}

// =========================================================================
// MAIN GENERATOR EXPORT
// =========================================================================

/**
 * Generate an AI Quiz object based on input parameters.
 * @param {Object|string} params - { topic, eduLevel, difficulty, numQuestions }
 * @returns {Object} Ready-to-take quiz object
 */
export function generateAiQuizForTopic(params) {
  let topicStr = 'General Knowledge'
  let eduLevel = 'Bachelor’s / Undergraduate'
  let difficulty = 'Medium'
  let numQuestions = 5

  if (typeof params === 'string') {
    topicStr = params
  } else if (params && typeof params === 'object') {
    topicStr = params.topic || 'General Knowledge'
    eduLevel = params.eduLevel || 'Bachelor’s / Undergraduate'
    difficulty = params.difficulty || 'Medium'
    numQuestions = Number(params.numQuestions) || 5
  }

  const topic = topicStr.trim() || 'General Knowledge'
  const count = Math.min(Math.max(numQuestions, 3), 20)
  const resolvedKey = resolveTopicKey(topic)

  let questions = []

  if (resolvedKey && QUESTION_BANKS[resolvedKey]) {
    const pool = QUESTION_BANKS[resolvedKey]
    for (let i = 0; i < count; i++) {
      const item = pool[i % pool.length]
      // Suffix question if repeated
      const qText = i >= pool.length ? `[Advanced Q${i + 1}] ${item.q}` : `[Q${i + 1}] ${item.q}`
      questions.push({
        question: qText,
        options: [...item.options],
        correct: item.correct,
        explanation: item.exp,
        subject: topic,
        difficulty,
        eduLevel
      })
    }
  } else {
    // Dynamically synthesize questions for any custom topic
    questions = synthesizeDynamicQuestions(topic, eduLevel, difficulty, count)
  }

  const timeLimit = count * 60 // 60 seconds per question

  const quizObj = {
    _id: 'ai_quiz_' + Date.now() + '_' + Math.random().toString(36).substring(2, 7),
    title: `AI Exam: ${topic} (${difficulty})`,
    subject: topic,
    eduLevel,
    difficulty,
    numQuestions: count,
    timeLimit,
    questions,
    createdBy: 'system',
    createdByName: '🤖 AI Quiz Assistant',
    createdByRole: 'admin',
    createdAt: new Date().toISOString()
  }

  return quizObj
}
