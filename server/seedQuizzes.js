export const DEFAULT_SEED_QUIZZES = [
  {
    title: 'Artificial Intelligence & Deep Learning Master Exam',
    subject: 'Artificial Intelligence',
    eduLevel: 'Bachelor’s / Undergraduate',
    difficulty: 'Medium',
    numQuestions: 5,
    timeLimit: 300,
    createdByName: '🤖 AI Quiz Assistant',
    createdBy: 'system',
    createdByRole: 'admin',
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
        explanation: 'Supervised learning trains algorithms on input-output pairs to learn prediction mappings.'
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
        explanation: 'CNNs use spatial convolution kernels specifically optimized for image processing.'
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
        explanation: 'Overfitting happens when a model memorizes noise instead of learning general principles.'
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
        explanation: 'Self-attention computes pairwise token weights to capture long-range contextual dependencies.'
      }
    ]
  },
  {
    title: 'Cybersecurity & Network Defense Fundamentals',
    subject: 'Cybersecurity',
    eduLevel: 'Competitive Exams',
    difficulty: 'Hard',
    numQuestions: 5,
    timeLimit: 300,
    createdByName: 'System Admin',
    createdBy: 'system',
    createdByRole: 'admin',
    questions: [
      {
        question: 'Which attack floods target servers with massive traffic to disrupt service availability?',
        options: ['Man-in-the-Middle (MitM)', 'Denial of Service (DoS / DDoS)', 'SQL Injection', 'Cross-Site Scripting (XSS)'],
        correct: 1,
        explanation: 'DDoS attacks consume bandwidth and computing resources to render target servers unavailable.'
      },
      {
        question: 'What is the fundamental difference between Symmetric and Asymmetric Encryption?',
        options: [
          'Symmetric uses one shared key; Asymmetric uses a public/private key pair',
          'Asymmetric is only used for image files',
          'Symmetric cannot encrypt textual data',
          'Both algorithms use identical keys'
        ],
        correct: 0,
        explanation: 'Asymmetric encryption relies on mathematically linked public and private key pairs.'
      },
      {
        question: 'Which vulnerability allows execution of unauthorized raw database queries via unsanitized input?',
        options: ['SQL Injection (SQLi)', 'Cross-Site Request Forgery (CSRF)', 'Zero-Day Exploit', 'DNS Spoofing'],
        correct: 0,
        explanation: 'SQL Injection embeds malicious SQL commands into application parameters sent to a database.'
      },
      {
        question: 'What is the core principle of Zero Trust Security architecture?',
        options: [
          'Never trust, always verify every user and device regardless of network perimeter',
          'Trusting all internal network traffic implicitly',
          'Disabling multi-factor authentication',
          'Encrypting only outgoing emails'
        ],
        correct: 0,
        explanation: 'Zero Trust assumes no implicit trust and requires continuous authentication for all requests.'
      },
      {
        question: 'Which browser security mechanism helps mitigate Cross-Site Scripting (XSS) vulnerabilities?',
        options: [
          'Content Security Policy (CSP) and Context-aware Output Encoding',
          'Increasing web server RAM',
          'Disabling HTTPS encryption',
          'Using plain HTTP headers'
        ],
        correct: 0,
        explanation: 'CSP headers restrict unauthorized script execution sources.'
      }
    ]
  },
  {
    title: 'Python Programming & Data Structures Master Quiz',
    subject: 'Python & Data Structures',
    eduLevel: 'Bachelor’s / Undergraduate',
    difficulty: 'Medium',
    numQuestions: 5,
    timeLimit: 300,
    createdByName: 'System Admin',
    createdBy: 'system',
    createdByRole: 'admin',
    questions: [
      {
        question: 'What is the worst-case time complexity of searching in a balanced Binary Search Tree (BST)?',
        options: ['O(1)', 'O(n)', 'O(log n)', 'O(n^2)'],
        correct: 2,
        explanation: 'Balanced BSTs halve the remaining search space with each comparison, taking logarithmic time.'
      },
      {
        question: 'Which linear data structure operates on a Last In, First Out (LIFO) order?',
        options: ['Queue', 'Stack', 'Array', 'Linked List'],
        correct: 1,
        explanation: 'A Stack pushes and pops elements from the top, adhering strictly to LIFO ordering.'
      },
      {
        question: 'In Python, which sequence data structure is immutable once created?',
        options: ['List', 'Tuple', 'Dictionary', 'Set'],
        correct: 1,
        explanation: 'Python Tuples cannot be modified after creation.'
      },
      {
        question: 'What objective is achieved through Object-Oriented Encapsulation?',
        options: [
          'Bundling data state and methods while restricting direct external access',
          'Executing multiple threads simultaneously',
          'Translating code to machine assembly',
          'Deleting unused objects automatically'
        ],
        correct: 0,
        explanation: 'Encapsulation shields private object attributes from unauthorized outside modification.'
      },
      {
        question: 'Which stable comparison sorting algorithm guarantees O(n log n) time complexity in all cases?',
        options: ['Merge Sort', 'Quick Sort', 'Bubble Sort', 'Selection Sort'],
        correct: 0,
        explanation: 'Merge Sort divides arrays recursively, ensuring O(n log n) performance even in worst cases.'
      }
    ]
  },
  {
    title: 'Cloud Computing & DevOps Architecture Exam',
    subject: 'Cloud Computing & DevOps',
    eduLevel: 'Master’s / Postgraduate',
    difficulty: 'Easy',
    numQuestions: 5,
    timeLimit: 300,
    createdByName: '🤖 AI Quiz Assistant',
    createdBy: 'system',
    createdByRole: 'admin',
    questions: [
      {
        question: 'Which cloud service model delivers virtualized computing hardware, servers, and storage on demand?',
        options: [
          'Infrastructure as a Service (IaaS)',
          'Platform as a Service (PaaS)',
          'Software as a Service (SaaS)',
          'Function as a Service (FaaS)'
        ],
        correct: 0,
        explanation: 'IaaS provides raw compute, networking, and storage resources over the cloud.'
      },
      {
        question: 'What is the primary purpose of containerization tools like Docker in DevOps?',
        options: [
          'To package applications and all dependencies into standardized portable units',
          'To monitor CPU temperature',
          'To design graphics interfaces',
          'To format source code formatting'
        ],
        correct: 0,
        explanation: 'Containers isolate applications and runtime environments for consistent deployment.'
      },
      {
        question: 'In Kubernetes container orchestration, what is a Pod?',
        options: [
          'The smallest deployable unit representing one or more co-located containers',
          'A physical database server',
          'A hardware router',
          'A build script file'
        ],
        correct: 0,
        explanation: 'Pods are the smallest execution units in Kubernetes, wrapping container instances.'
      },
      {
        question: 'What does CI/CD stand for in modern DevOps engineering practices?',
        options: [
          'Continuous Integration & Continuous Deployment / Delivery',
          'Computer Interface & Computer Design',
          'Central Information & Code Data',
          'Cloud Infrastructure & Container Disk'
        ],
        correct: 0,
        explanation: 'CI/CD automates code building, testing, and release deployment pipelines.'
      },
      {
        question: 'Which cloud characteristic enables automatic dynamic allocation of compute resources during peak traffic spikes?',
        options: [
          'Rapid Elasticity',
          'Static Provisioning',
          'Manual Server Setup',
          'Fixed Disk Partitioning'
        ],
        correct: 0,
        explanation: 'Rapid elasticity automatically scales cloud infrastructure up or down according to workload demand.'
      }
    ]
  }
]
