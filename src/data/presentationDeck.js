export const PRESENTATION_META = {
  title: 'ExamGrid — Project Presentation (12-Slide PPT Deck)',
  shortTitle: 'ExamGrid Presentation Deck',
  subtitle: 'Automated Examination Management & Genetic Algorithm Scheduling Suite',
  techTagline: 'React 19 · Vite · Tailwind CSS · Node.js (worker_threads) · Python · SQLite & Firebase',
  author: 'Office of the Controller of Examinations · ExamGrid Engineering',
};

export const PRESENTATION_SLIDES = [
  {
    id: 'slide-1',
    number: 1,
    kicker: 'Title Slide',
    layout: 'hero',
    title: 'ExamGrid — Automated Examination Management & Genetic Algorithm Scheduling Suite',
    subtitle:
      'Conflict-Free Timetabling, Batch-Wise Session Control, Seating Allocation & Institutional Reporting',
    tagline:
      'React 19 · Vite · Tailwind CSS · Node.js (worker_threads) · Python · SQLite & Firebase',
    sections: [],
    speakerNotes:
      'Introduce ExamGrid as a full-stack university examination control platform designed to eliminate manual scheduling errors, enforce institutional exam policies, and automate end-to-end exam operations.',
  },
  {
    id: 'slide-2',
    number: 2,
    kicker: 'Context & Goals',
    layout: 'split',
    title: 'Problem Statement & Project Objectives',
    sections: [
      {
        heading: 'Challenges in Manual Examination Scheduling',
        items: [
          'Student timetable clashes across shared or multi-department electives.',
          'Examination hall double-bookings and seating capacity overflows.',
          'Inconsistent FN/AN sessions within the same batch and accidental Sunday scheduling.',
          'Uneven invigilation workload across faculty members.',
        ],
      },
      {
        heading: 'Project Objectives',
        items: [
          'Automate conflict-free timetable generation using a configurable Genetic Algorithm (GA).',
          'Enforce strict department-wise and academic batch-wise subject isolation.',
          'Provide interactive conflict visualization with one-click automated resolution.',
          'Generate publication-ready Excel, PDF, CSV, and printable schedules.',
        ],
      },
    ],
    speakerNotes:
      'Highlight how manual spreadsheet workflows break down as departments, batches, and elective combinations scale, motivating an automated constraint-driven engine.',
  },
  {
    id: 'slide-3',
    number: 3,
    kicker: 'System Architecture',
    layout: 'cards',
    title: 'System Architecture & Technology Stack',
    sections: [
      {
        heading: 'Frontend Layer',
        items: [
          'React 19, Vite 8, React Router DOM 7, Tailwind CSS v4',
          'Recharts (analytics & convergence charts), Lucide Icons',
        ],
      },
      {
        heading: 'Compute & Middleware Layer',
        items: [
          'Node.js + Express 4 (server.ts)',
          'Dual GA execution: Browser Web Workers (live progress) & Node worker_threads (/api/ga/optimize)',
        ],
      },
      {
        heading: 'Backend, Persistence & Auth',
        items: [
          'Python 3 REST API (backend/server.py) + SQLite (backend/examgrid.db)',
          'Firebase Authentication (Email/Password & Google) + Cloud Firestore',
        ],
      },
      {
        heading: 'Document Export Engine',
        items: ['exceljs, xlsx, jsPDF, jspdf-autotable'],
      },
    ],
    speakerNotes:
      'Explain the dual persistence and dual worker design: local SQLite preview (?autostart=1) and Cloud Firestore production sync, with background worker execution keeping the UI responsive.',
  },
  {
    id: 'slide-4',
    number: 4,
    kicker: 'Design System & Shell',
    layout: 'split',
    title: 'Unified UI/UX & Persistent Navigation',
    sections: [
      {
        heading: 'Design System',
        items: [
          'Clean navy (#0F172A / #1E3A8A / #1D4ED8), white, and slate palette with consistent PageHeader, clickable breadcrumbs, and sortable tabular-nums tables.',
        ],
      },
      {
        heading: 'Stable Shell & Collapsible Sidebar (16 Modules)',
        items: [
          'Sticky top header bar and viewport-pinned sidebar (brand header, Academic Scope filter, scrollable nav, sign-out footer).',
          'Overview: Examination Control Overview',
          'Academic Setup: Departments, Batches, Students, Subjects, Faculty, Exam Halls, Bulk Data Manager',
          'Scheduling & Operations: Visual Exam Scheduler, Student Seating, Invigilator Allocation, GA Scheduler, Conflict Report',
          'Administration: Reports & Exports, Project Presentation, Admin Management, Settings',
        ],
      },
    ],
    speakerNotes:
      'Walk through the persistent Academic Scope filter in the sidebar that keeps department and batch context synchronized across views.',
  },
  {
    id: 'slide-5',
    number: 5,
    kicker: 'Control Dashboard',
    layout: 'kpis',
    title: 'Examination Control Overview & Analytics',
    highlights: [
      { label: 'Primary KPI 01', value: 'Schedule Integrity & Conflicts' },
      { label: 'Primary KPI 02', value: 'Total Scheduled Examinations' },
      { label: 'Primary KPI 03', value: 'Examination Hall Utilization' },
      { label: 'Primary KPI 04', value: 'Pending Invigilator Allocations' },
    ],
    sections: [
      {
        heading: '6 Secondary KPI Cards',
        items: [
          'Total Students · Active Departments · Total Academic Batches · Total Faculty · Available Examination Halls · Total Subjects',
        ],
      },
      {
        heading: 'Interactive Dashboard Analytics',
        items: [
          'Department-wise Exam Distribution & Department/Batch Student Distribution charts',
          'FN vs. AN Session Split & Hall Peak Utilization bars',
          'Sunday-aware Examination Schedule Calendar, Conflict Heatmap, Upcoming Exams & Recent Audit Trail',
        ],
      },
    ],
    speakerNotes:
      'Show how controllers get an immediate single-screen health check of upcoming exams, hall utilization, and unresolved conflicts with interactive cross-filtering.',
  },
  {
    id: 'slide-6',
    number: 6,
    kicker: 'Cohort Isolation',
    layout: 'split',
    title: 'Batch-Wise Subject & Student Isolation',
    sections: [
      {
        heading: 'Strict Cohort Separation',
        items: [
          'Every subject is scoped independently to (Department, Academic Batch) (e.g., BCA 2024 vs. BCA 2025, BCA (AI & DS) 2024 vs. 2025).',
          'Identical subject codes can exist safely across different batches without collision.',
        ],
      },
      {
        heading: 'Student & Timetable Integration',
        items: [
          'Students automatically inherit subjects matching their exact department and academic batch.',
          'Visual Scheduler, Calendar, Seating, and Exports isolate schedules by batch so no cross-batch subjects leak into another cohort\'s timetable.',
        ],
      },
    ],
    speakerNotes:
      'Use the BCA 2024 (Python, C, DBMS) vs. BCA 2025 (Java, Data Structures, OS) example to demonstrate clean cohort isolation.',
  },
  {
    id: 'slide-7',
    number: 7,
    kicker: 'Optimization Engine',
    layout: 'split',
    title: 'Genetic Algorithm Engine & Hard Constraints',
    sections: [
      {
        heading: 'Configurable GA Pipeline',
        items: [
          'Population Size, Max Generations, Mutation Rate, Crossover Rate, Elitism Count, Tournament Size, Early Stopping.',
        ],
      },
      {
        heading: 'Mandatory Hard Constraints',
        numbered: true,
        items: [
          'Batch-Wise Session Consistency: All subjects in the same (Department, Batch) share strictly one session (FN or AN)—enforced across initialization, tournament selection, elitism, cohort-preserving crossover, cohort-level mutation, and final repair.',
          'Sunday Holiday Exclusion: Sundays are blocked across GA generation, date extension, quick fixes, and manual edits, displaying HOLIDAY – SUNDAY in red.',
          'Department Rules: Maximum 1 exam per department per day and minimum intervening gap days (default: 2 complete days).',
          'Resource & Student Rules: Zero student clashes, no hall double-bookings, capacity enforcement, and faculty availability/max-duty compliance.',
        ],
      },
    ],
    speakerNotes:
      'Emphasize that different batches or departments can independently take FN or AN—only mixing FN and AN within the same cohort is forbidden.',
  },
  {
    id: 'slide-8',
    number: 8,
    kicker: 'Scheduling & Conflict Repair',
    layout: 'split',
    title: 'Visual Exam Scheduler & Conflict Resolution',
    sections: [
      {
        heading: 'Multi-Mode Visual Exam Scheduler',
        items: [
          'Switch seamlessly between Date Grid (FN / AN), Interactive Calendar, Department-Wise, and Print View.',
          'Editing one subject\'s session automatically syncs sibling subjects in that (Department, Batch) cohort.',
        ],
      },
      {
        heading: 'Real-Time Conflict Dashboard & Quick Fix Engine',
        items: [
          'Interactive Cohort × Date/Session Conflict Heatmap highlighting overlaps, capacity issues, and policy violations.',
          'Top-3 minimal-disruption Quick Fix recommendations per conflict and atomic Auto-Resolve All with one-click Undo.',
        ],
      },
    ],
    speakerNotes:
      'Demonstrate how administrators retain full manual control alongside automated Quick Fix suggestions and undo safety.',
  },
  {
    id: 'slide-9',
    number: 9,
    kicker: 'Halls & Invigilation',
    layout: 'split',
    title: 'Student Seating & Invigilator Allocation',
    sections: [
      {
        heading: 'Automated Hall Seating Arrangement',
        items: [
          'Best-Fit multi-hall seating algorithm preserving ascending student registration ranges (24AIDS001 – 24AIDS045).',
          'Configurable maximum departments per hall and target fill percentages.',
          'Visual room seat-map grids + instant Student Seat Lookup by registration number.',
        ],
      },
      {
        heading: 'Invigilator Allocation',
        items: [
          'Fair duty balancing (workloadStdDev) minimizing department bias and respecting maxDuties and leave availability.',
          'Dedicated view for filtering by department/session and overriding invigilator assignments cleanly.',
        ],
      },
    ],
    speakerNotes:
      'Highlight how seating allocation integrates directly with the generated timetable and exports multi-sheet hall reports.',
  },
  {
    id: 'slide-10',
    number: 10,
    kicker: 'Publishing & Governance',
    layout: 'split',
    title: 'Reports, Exports & Security (RBAC)',
    sections: [
      {
        heading: 'Publication-Ready Exports',
        items: [
          'Excel (.xlsx): Formatted multi-sheet workbooks (exceljs) with department-wise & batch-wise timetables and red HOLIDAY – SUNDAY rows.',
          'PDF & Print View: Clean DD.MM.YYYY chronological schedules (jsPDF + autotable) with Sunday holiday highlighting.',
          'CSV Exports: One-click spreadsheet exports across timetables and management tables.',
        ],
      },
      {
        heading: 'Security & Governance',
        items: [
          'Firebase Authentication (Email/Password + Google Sign-In) & password reset flow with strength validation.',
          'Role-Based Admin Management (Admin / Super Admin) and immutable System Audit Logs.',
        ],
      },
    ],
    speakerNotes:
      'Note that exports validate dates before generation so no unvalidated Sunday slots can be published accidentally.',
  },
  {
    id: 'slide-11',
    number: 11,
    kicker: 'Verification & QA',
    layout: 'metrics',
    title: 'Verification & Automated Testing Results',
    highlights: [
      { label: 'JS Unit Tests (node:test)', value: '114 / 114 Passing' },
      { label: 'Python Backend Tests (unittest)', value: '33 / 33 Passing' },
      { label: 'React UI Tests (Vitest)', value: '17 / 17 Passing' },
      { label: 'Browser & Build Checks', value: '0 Errors (1440px & 390px)' },
    ],
    sections: [
      {
        heading: 'Comprehensive Quality Assurance',
        items: [
          '114 / 114 JavaScript unit tests passing (node:test): GA constraints, batch-session consistency, Sunday exclusion, Quick Fix, seating allocator, Excel/PDF/CSV exports, dashboard metrics.',
          '33 / 33 Python backend tests passing (unittest): API validation, SQLite persistence, Python GA & hall allocation service.',
          '17 / 17 React UI integration tests passing (Vitest + Testing Library): dashboard rendering, cross-filtering, cohort isolation, responsive controls.',
          'Build & Browser Checks: Zero TypeScript/Vite errors (tsc --noEmit, vite build) and verified desktop (1440×900) & mobile (390×844) rendering via Playwright.',
        ],
      },
    ],
    speakerNotes:
      'Point out that every scheduling invariant is enforced identically in both the JavaScript worker and Python backend with parity test coverage.',
  },
  {
    id: 'slide-12',
    number: 12,
    kicker: 'Summary & Roadmap',
    layout: 'closing',
    title: 'Conclusion & Future Scope',
    sections: [
      {
        heading: 'Conclusion',
        items: [
          'ExamGrid delivers an end-to-end, policy-compliant examination control platform combining Genetic Algorithm optimization, strict batch-wise integrity, visual conflict resolution, and instant reporting.',
        ],
      },
      {
        heading: 'Future Enhancements',
        items: [
          'Multi-campus seating coordination and automated SMS/email exam duty notifications for faculty and students.',
          'Direct ERP/LMS student roster synchronization and dynamic room-maintenance scheduling.',
        ],
      },
    ],
    closingStatement: 'Thank You — Q&A',
    speakerNotes:
      'Conclude by inviting faculty and stakeholders to inspect live timetable optimization, Sunday holiday highlighting, and batch-level export workflows.',
  },
];
