import React from 'react';
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { OverviewDashboard } from '../OverviewDashboard.jsx';
import { ReportsExportView } from '../ReportsExportView.jsx';
import { ProtectedRoute } from '../ProtectedRoute.jsx';
import { SubjectManagementView } from '../SubjectManagementView.jsx';
import { EntityManagerView } from '../EntityManagerView.jsx';
import { SidebarNav } from '../SidebarNav.jsx';
import { ConflictReportView } from '../ConflictReportView.jsx';
import { ExamSchedulerView } from '../ExamSchedulerView.jsx';
import { DashboardSummary } from '../DashboardSummary.jsx';
import { BatchManagementView } from '../BatchManagementView.jsx';
import { StudentManagementView } from '../StudentManagementView.jsx';
import { InvigilatorAllocationView } from '../InvigilatorAllocationView.jsx';
import { SettingsView } from '../SettingsView.jsx';
import { ProjectPresentationView } from '../ProjectPresentationView.jsx';
import {
  clearCohortFilter,
  loadCohortFilter,
  saveCohortFilter,
} from '../../utils/cohortFilterStorage.js';
import { AuthContext } from '../../contexts/AuthContext.js';

vi.mock('recharts', async (importOriginal) => {
  const actual = await importOriginal();
  return {
    ...actual,
    ResponsiveContainer: ({ children }) => (
      <div style={{ width: 800, height: 240 }}>{children}</div>
    ),
  };
});

const SAMPLE_DEPARTMENTS = ['Computer Science', 'Mathematics'];
const SAMPLE_SUBJECTS = [
  { id: 'sub-1', code: 'CS301', name: 'Algorithms', department: 'Computer Science', semester: 3 },
  { id: 'sub-2', code: 'CS501', name: 'Compilers', department: 'Computer Science', semester: 5 },
  { id: 'sub-3', code: 'MA301', name: 'Linear Algebra', department: 'Mathematics', semester: 3 },
];
const SAMPLE_HALLS = [
  { id: 'h-1', hallNumber: 'H-101', building: 'Main', capacity: 60, available: true },
  { id: 'h-2', hallNumber: 'H-102', building: 'Main', capacity: 60, available: true },
];
const SAMPLE_FACULTY = [
  { id: 'f-1', name: 'Dr. Rao', department: 'Computer Science', available: true },
  { id: 'f-2', name: 'Prof. Iyer', department: 'Mathematics', available: true },
];
const SAMPLE_STUDENTS = [
  { id: 'st-1', regNo: 'CS01', name: 'Asha', department: 'Computer Science', semester: 3 },
  { id: 'st-2', regNo: 'CS02', name: 'Vikram', department: 'Computer Science', semester: 5 },
  { id: 'st-3', regNo: 'MA01', name: 'Meera', department: 'Mathematics', semester: 3 },
];

const SAMPLE_SCHEDULE = [
  {
    examId: 'ex-1',
    subjectId: 'sub-1',
    subjectCode: 'CS301',
    subjectName: 'Algorithms',
    department: 'Computer Science',
    semester: 3,
    batch: '2024',
    date: '2026-11-16',
    session: 'FN (09:30 - 12:30)',
    hallId: 'h-1',
    hallNumber: 'H-101',
    hallCapacity: 60,
    enrolledCount: 45,
    invigilatorId: 'f-1',
    invigilatorName: 'Dr. Rao',
    invigilatorDept: 'Computer Science',
    hasStudentClash: false,
    hasInvigilatorConflict: false,
  },
  {
    examId: 'ex-2',
    subjectId: 'sub-2',
    subjectCode: 'CS501',
    subjectName: 'Compilers',
    department: 'Computer Science',
    semester: 5,
    batch: '2023',
    date: '2026-11-18',
    session: 'AN (14:00 - 17:00)',
    hallId: 'h-2',
    hallNumber: 'H-102',
    hallCapacity: 60,
    enrolledCount: 60,
    invigilatorId: '',
    invigilatorName: '',
    invigilatorDept: '',
    hasStudentClash: true,
    hasInvigilatorConflict: false,
  },
  {
    examId: 'ex-3',
    subjectId: 'sub-3',
    subjectCode: 'MA301',
    subjectName: 'Linear Algebra',
    department: 'Mathematics',
    semester: 3,
    batch: '2024',
    date: '2026-11-20',
    session: 'FN (09:30 - 12:30)',
    hallId: 'h-1',
    hallNumber: 'H-101',
    hallCapacity: 60,
    enrolledCount: 30,
    invigilatorId: '',
    invigilatorName: '',
    invigilatorDept: '',
    hasStudentClash: false,
    hasInvigilatorConflict: false,
  },
];

describe('Dashboard QA Audit Suite', () => {
  it('1. ReportsExportView handles null/missing fields cleanly during search and omits Section controls/columns', () => {
    render(
      <ReportsExportView
        gaResult={{
          schedule: [
            {
              examId: 'null-row',
              subjectCode: null,
              subjectName: undefined,
              department: 'Computer Science',
              hallNumber: null,
              invigilatorName: undefined,
              date: '2026-11-16',
              session: 'FN (09:30 - 12:30)',
              enrolledCount: 25,
              hallCapacity: 60,
            },
            SAMPLE_SCHEDULE[0],
          ],
          conflicts: { utilizationRate: 58 },
        }}
      />
    );

    expect(screen.queryByLabelText(/Filter by section/i)).not.toBeInTheDocument();
    expect(screen.queryByRole('columnheader', { name: /Section/i })).not.toBeInTheDocument();

    const searchInput = screen.getByLabelText(/Search timetable report/i);
    fireEvent.change(searchInput, { target: { value: 'CS301' } });
    const tables = screen.getAllByRole('table');
    expect(within(tables[0]).getByText('Algorithms')).toBeInTheDocument();
  });

  it('2. OverviewDashboard cross-filtering by department and semester synchronizes KPI cards and assignments table', () => {
    render(
      <OverviewDashboard
        gaResult={{
          schedule: SAMPLE_SCHEDULE,
          bestFitness: 960,
          convergedAtGeneration: 18,
          executionTimeMs: 42,
          conflicts: {
            totalHardViolations: 1,
            departmentWarnings: 0,
            utilizationRate: 75,
            workloadStdDev: 0.4,
          },
        }}
        halls={SAMPLE_HALLS}
        faculty={SAMPLE_FACULTY}
        students={SAMPLE_STUDENTS}
        departments={SAMPLE_DEPARTMENTS}
        subjects={SAMPLE_SUBJECTS}
        availableDates={['2026-11-16', '2026-11-18', '2026-11-20']}
        onNavigate={vi.fn()}
        onRunGA={vi.fn()}
      />
    );

    expect(within(screen.getByTestId('kpi-card-scheduled-exams')).getByText('3')).toBeInTheDocument();

    // Filter by Computer Science via Quick Select button
    fireEvent.click(screen.getByTestId('dept-bar-btn-Computer Science'));
    expect(within(screen.getByTestId('kpi-card-scheduled-exams')).getByText('2')).toBeInTheDocument();
    expect(screen.queryByTestId('assignment-row-MA301')).not.toBeInTheDocument();

    // Also filter by Semester 3 -> only CS301 remains and KPI updates to 1
    fireEvent.click(screen.getByRole('button', { name: 'Sem 3' }));
    expect(within(screen.getByTestId('kpi-card-scheduled-exams')).getByText('1')).toBeInTheDocument();
    expect(screen.getByTestId('assignment-row-CS301')).toBeInTheDocument();
    expect(screen.queryByTestId('assignment-row-CS501')).not.toBeInTheDocument();
  });

  it('3. ProtectedRoute renders fallback login view when unauthenticated', () => {
    render(
      <AuthContext.Provider value={{ user: null, loading: false, logout: vi.fn() }}>
        <ProtectedRoute fallback={<div data-testid="mock-login-fallback">Please Sign In</div>}>
          <div data-testid="protected-content">Dashboard Secret</div>
        </ProtectedRoute>
      </AuthContext.Provider>
    );

    expect(screen.getByTestId('mock-login-fallback')).toBeInTheDocument();
    expect(screen.queryByTestId('protected-content')).not.toBeInTheDocument();
  });

  it('4. OverviewDashboard renders clean empty states when schedule and entities are empty', () => {
    render(
      <OverviewDashboard
        gaResult={{
          schedule: [],
          bestFitness: 0,
          convergedAtGeneration: 0,
          executionTimeMs: 0,
          conflicts: { totalHardViolations: 0, utilizationRate: 0, workloadStdDev: 0 },
        }}
        halls={[]}
        faculty={[]}
        students={[]}
        departments={[]}
        subjects={[]}
        onNavigate={vi.fn()}
        onRunGA={vi.fn()}
      />
    );

    expect(within(screen.getByTestId('kpi-card-scheduled-exams')).getByText('0')).toBeInTheDocument();
    expect(
      screen.getByText(/No scheduled examinations found for this semester filter/i)
    ).toBeInTheDocument();
    expect(
      screen.getByText(/No room or invigilation assignments match the current search and filters/i)
    ).toBeInTheDocument();
  });

  it('5. OverviewDashboard displays Verified, Conflict, and Pending badges accurately per assignment', () => {
    render(
      <OverviewDashboard
        gaResult={{
          schedule: SAMPLE_SCHEDULE,
          bestFitness: 880,
          convergedAtGeneration: 20,
          executionTimeMs: 55,
          conflicts: { totalHardViolations: 1, utilizationRate: 75, workloadStdDev: 0.5 },
        }}
        halls={SAMPLE_HALLS}
        faculty={SAMPLE_FACULTY}
        students={SAMPLE_STUDENTS}
        departments={SAMPLE_DEPARTMENTS}
        subjects={SAMPLE_SUBJECTS}
        onNavigate={vi.fn()}
        onRunGA={vi.fn()}
      />
    );

    expect(within(screen.getByTestId('assignment-row-CS301')).getByText('Verified')).toBeInTheDocument();
    expect(within(screen.getByTestId('assignment-row-CS501')).getByText('Conflict')).toBeInTheDocument();
    expect(within(screen.getByTestId('assignment-row-MA301')).getByText('Pending')).toBeInTheDocument();
  });

  it('6. SubjectManagementView isolates subjects strictly by department and academic batch without mixing', () => {
    const onAddSubject = vi.fn().mockResolvedValue(true);
    const deptSubjects = [
      { id: 's-1', code: 'PY101', name: 'Python', department: 'BCA', batch: '2024', semester: 3, enrolledCount: 50 },
      { id: 's-2', code: 'JV101', name: 'Java', department: 'BCA', batch: '2025', semester: 1, enrolledCount: 55 },
      { id: 's-3', code: 'ML201', name: 'Machine Learning', department: 'BCA (AI & DS)', batch: '2024', semester: 3, enrolledCount: 45 },
    ];

    render(
      <SubjectManagementView
        departments={['BCA', 'BCA (AI & DS)']}
        batches={['2024', '2025']}
        subjects={deptSubjects}
        onAddSubject={onAddSubject}
        onUpdateSubject={vi.fn()}
        onDeleteSubject={vi.fn()}
      />
    );

    // Default cohort is BCA + Batch 2024
    const table = screen.getByTestId('subject-cohort-table');
    expect(within(table).getByText('Python')).toBeInTheDocument();
    expect(within(table).queryByText('Java')).not.toBeInTheDocument();
    expect(within(table).queryByText('Machine Learning')).not.toBeInTheDocument();

    // Switch to Batch 2025 -> only Java shown
    fireEvent.click(screen.getByTestId('subject-batch-tab-2025'));
    expect(within(table).getByText('Java')).toBeInTheDocument();
    expect(within(table).queryByText('Python')).not.toBeInTheDocument();

    // Add subject to BCA Batch 2025
    fireEvent.change(screen.getByTestId('subject-add-code'), { target: { value: 'OS202' } });
    fireEvent.change(screen.getByTestId('subject-add-name'), { target: { value: 'Operating Systems' } });
    fireEvent.click(screen.getByTestId('subject-add-submit'));

    expect(onAddSubject).toHaveBeenCalledWith(
      expect.objectContaining({
        code: 'OS202',
        name: 'Operating Systems',
        department: 'BCA',
        batch: '2025',
      })
    );

    // Switch department to BCA (AI & DS) and batch to 2024
    fireEvent.change(screen.getByTestId('subject-cohort-dept-select'), { target: { value: 'BCA (AI & DS)' } });
    fireEvent.click(screen.getByTestId('subject-batch-tab-2024'));
    expect(within(table).getByText('Machine Learning')).toBeInTheDocument();
    expect(within(table).queryByText('Python')).not.toBeInTheDocument();
  });

  it('7. ReportsExportView filters batches strictly and PrintableTimetableView separates multi-batch tables', () => {
    const multiBatchSchedule = [
      { ...SAMPLE_SCHEDULE[0], examId: 'ex-24', subjectCode: 'PY101', subjectName: 'Python', department: 'BCA', batch: '2024' },
      { ...SAMPLE_SCHEDULE[1], examId: 'ex-25', subjectCode: 'JV101', subjectName: 'Java', department: 'BCA', batch: '2025' },
      { ...SAMPLE_SCHEDULE[2], examId: 'ex-nb', subjectCode: 'NB01', subjectName: 'Unbatched Legacy', department: 'BCA', batch: '' },
    ];

    render(
      <ReportsExportView
        gaResult={{ schedule: multiBatchSchedule, conflicts: { utilizationRate: 72 } }}
        departments={['BCA']}
        batches={['2024', '2025']}
        subjects={[]}
      />
    );

    // Select Batch 2024 -> hides 2025 and missing-batch entries
    fireEvent.change(screen.getByLabelText(/Filter by academic year batch/i), { target: { value: '2024' } });
    const tables = screen.getAllByRole('table');
    expect(within(tables[0]).getByText('Python')).toBeInTheDocument();
    expect(screen.queryByText('Java')).not.toBeInTheDocument();
    expect(screen.queryByText('Unbatched Legacy')).not.toBeInTheDocument();

    // Reset to ALL and open Print Preview -> separate batch sub-tables inside BCA
    fireEvent.change(screen.getByLabelText(/Filter by academic year batch/i), { target: { value: 'ALL' } });
    fireEvent.click(screen.getByTestId('reports-view-print-btn'));
    expect(screen.getByTestId('print-batch-section-BCA-2024')).toBeInTheDocument();
    expect(screen.getByTestId('print-batch-section-BCA-2025')).toBeInTheDocument();
  });

  it('8. EntityManagerView shows auto-matched batch subjects per student and registers students with selected batch', () => {
    const onAddStudent = vi.fn().mockResolvedValue(true);
    const cohortSubjects = [
      { id: 's-24-py', code: 'PY101', name: 'Python', department: 'BCA', batch: '2024', enrolledCount: 50 },
      { id: 's-25-jv', code: 'JV101', name: 'Java', department: 'BCA', batch: '2025', enrolledCount: 50 },
    ];
    const cohortStudents = [
      { id: 'st-24', regNo: '24BCA01', name: 'Riya', department: 'BCA', batch: '2024', enrolledSubjectIds: ['s-24-py'] },
      { id: 'st-25', regNo: '25BCA01', name: 'Arjun', department: 'BCA', batch: '2025', enrolledSubjectIds: ['s-25-jv'] },
    ];

    render(
      <EntityManagerView
        departments={['BCA']}
        batches={['2024', '2025']}
        sectionsByDept={{ BCA: ['Section A'] }}
        subjects={cohortSubjects}
        halls={SAMPLE_HALLS}
        faculty={SAMPLE_FACULTY}
        students={cohortStudents}
        onAddDepartment={vi.fn()}
        onRenameDepartment={vi.fn()}
        onDeleteDepartment={vi.fn()}
        onAddBatch={vi.fn()}
        onEditBatch={vi.fn()}
        onDeleteBatch={vi.fn()}
        onAddSubject={vi.fn()}
        onUpdateSubject={vi.fn()}
        onDeleteSubject={vi.fn()}
        onAddHall={vi.fn()}
        onToggleHall={vi.fn()}
        onDeleteHall={vi.fn()}
        onAddFaculty={vi.fn()}
        onToggleFaculty={vi.fn()}
        onDeleteFaculty={vi.fn()}
        onAddStudent={onAddStudent}
        onUpdateStudent={vi.fn()}
        onDeleteStudent={vi.fn()}
      />
    );

    const riyaRow = screen.getByText('24BCA01').closest('tr');
    const arjunRow = screen.getByText('25BCA01').closest('tr');
    expect(within(riyaRow).getByText('PY101')).toBeInTheDocument();
    expect(within(riyaRow).queryByText('JV101')).not.toBeInTheDocument();
    expect(within(arjunRow).getByText('JV101')).toBeInTheDocument();
    expect(within(arjunRow).queryByText('PY101')).not.toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/Reg\. Number/i), { target: { value: '24BCA09' } });
    fireEvent.change(screen.getByLabelText(/Student Name/i), { target: { value: 'Kiran' } });
    fireEvent.change(screen.getByLabelText(/^Batch$/i), { target: { value: '2024' } });
    fireEvent.click(screen.getByRole('button', { name: /Register Student/i }));

    expect(onAddStudent).toHaveBeenCalledWith(
      expect.objectContaining({
        regNo: '24BCA09',
        name: 'Kiran',
        department: 'BCA',
        batch: '2024',
      })
    );
  });

  it('9. SidebarNav filters matching subject count by Department and Academic Batch and resets cleanly', () => {
    const onChangeDepartment = vi.fn();
    const onChangeBatch = vi.fn();
    const onResetCohortFilter = vi.fn();
    const cohortSubjects = [
      { id: 's-1', code: 'PY101', name: 'Python', department: 'BCA', batch: '2024' },
      { id: 's-2', code: 'JV101', name: 'Java', department: 'BCA', batch: '2025' },
      { id: 's-3', code: 'ML201', name: 'Machine Learning', department: 'BCA (AI & DS)', batch: '2024' },
    ];
    const navItems = [
      { id: 'overview', label: 'Overview', icon: null },
      { id: 'subjects', label: 'Subjects', icon: null },
    ];

    const { rerender } = render(
      <SidebarNav
        navItems={navItems}
        activeTab="subjects"
        onSelectTab={vi.fn()}
        departments={['BCA', 'BCA (AI & DS)']}
        batches={['2024', '2025']}
        subjects={cohortSubjects}
        selectedDepartment="ALL"
        selectedBatch="ALL"
        onChangeDepartment={onChangeDepartment}
        onChangeBatch={onChangeBatch}
        onResetCohortFilter={onResetCohortFilter}
      />
    );

    expect(screen.getByTestId('sidebar-subjects-count')).toHaveTextContent('3');
    expect(screen.queryByTestId('sidebar-cohort-reset')).not.toBeInTheDocument();

    fireEvent.change(screen.getByTestId('sidebar-dept-filter'), { target: { value: 'BCA' } });
    expect(onChangeDepartment).toHaveBeenCalledWith('BCA');

    fireEvent.change(screen.getByTestId('sidebar-batch-filter'), { target: { value: '2025' } });
    expect(onChangeBatch).toHaveBeenCalledWith('2025');

    rerender(
      <SidebarNav
        navItems={navItems}
        activeTab="subjects"
        onSelectTab={vi.fn()}
        departments={['BCA', 'BCA (AI & DS)']}
        batches={['2024', '2025']}
        subjects={cohortSubjects}
        selectedDepartment="BCA"
        selectedBatch="2025"
        onChangeDepartment={onChangeDepartment}
        onChangeBatch={onChangeBatch}
        onResetCohortFilter={onResetCohortFilter}
      />
    );

    expect(screen.getByTestId('sidebar-subjects-count')).toHaveTextContent('1');
    expect(screen.getByTestId('sidebar-subject-scope-summary')).toHaveTextContent('1/3 subj');
    fireEvent.click(screen.getByTestId('sidebar-cohort-reset'));
    expect(onResetCohortFilter).toHaveBeenCalledTimes(1);
  });

  it('10. Persisted cohort filter synchronizes OverviewDashboard and SubjectManagementView across reloads', () => {
    clearCohortFilter(window.localStorage);
    saveCohortFilter({ department: 'Computer Science', batch: '2024' }, window.localStorage);
    const restored = loadCohortFilter(window.localStorage);
    expect(restored).toEqual({ department: 'Computer Science', batch: '2024' });

    const { unmount } = render(
      <OverviewDashboard
        gaResult={{
          schedule: SAMPLE_SCHEDULE,
          bestFitness: 960,
          convergedAtGeneration: 18,
          executionTimeMs: 42,
          conflicts: { totalHardViolations: 0, utilizationRate: 75, workloadStdDev: 0.4 },
        }}
        halls={SAMPLE_HALLS}
        faculty={SAMPLE_FACULTY}
        students={SAMPLE_STUDENTS}
        departments={SAMPLE_DEPARTMENTS}
        batches={['2023', '2024']}
        subjects={SAMPLE_SUBJECTS.map((s, idx) => ({ ...s, batch: idx === 1 ? '2023' : '2024' }))}
        selectedDepartment={restored.department}
        selectedBatch={restored.batch}
        onNavigate={vi.fn()}
        onRunGA={vi.fn()}
      />
    );

    expect(within(screen.getByTestId('kpi-card-scheduled-exams')).getByText('1')).toBeInTheDocument();
    expect(screen.getByTestId('assignment-row-CS301')).toBeInTheDocument();
    expect(screen.queryByTestId('assignment-row-CS501')).not.toBeInTheDocument();
    expect(screen.queryByTestId('assignment-row-MA301')).not.toBeInTheDocument();
    unmount();

    const cohortSubjects = [
      { id: 's-cs-24', code: 'CS301', name: 'Algorithms', department: 'Computer Science', batch: '2024', semester: 3 },
      { id: 's-cs-23', code: 'CS501', name: 'Compilers', department: 'Computer Science', batch: '2023', semester: 5 },
      { id: 's-ma-24', code: 'MA301', name: 'Linear Algebra', department: 'Mathematics', batch: '2024', semester: 3 },
    ];
    render(
      <SubjectManagementView
        departments={SAMPLE_DEPARTMENTS}
        batches={['2023', '2024']}
        subjects={cohortSubjects}
        activeDepartmentFilter={restored.department}
        activeBatchFilter={restored.batch}
        onAddSubject={vi.fn()}
        onUpdateSubject={vi.fn()}
        onDeleteSubject={vi.fn()}
      />
    );

    const table = screen.getByTestId('subject-cohort-table');
    expect(within(table).getByText('Algorithms')).toBeInTheDocument();
    expect(within(table).queryByText('Compilers')).not.toBeInTheDocument();
    expect(within(table).queryByText('Linear Algebra')).not.toBeInTheDocument();
    clearCohortFilter(window.localStorage);
  });

  it('11. ConflictReportView displays Batch Session Consistency card and cohort lock badges cleanly', () => {
    const mixedSchedule = [
      {
        ...SAMPLE_SCHEDULE[0],
        examId: 'mix-1',
        subjectCode: 'TAM',
        subjectName: 'Tamil',
        department: 'BCA',
        batch: '2024',
        session: 'AN (14:00 - 17:00)',
        hasSessionConsistencyViolation: true,
      },
      {
        ...SAMPLE_SCHEDULE[0],
        examId: 'mix-2',
        subjectCode: 'ENG',
        subjectName: 'English',
        department: 'BCA',
        batch: '2024',
        date: '2026-11-19',
        session: 'FN (09:30 - 12:30)',
        hasSessionConsistencyViolation: true,
      },
    ];

    render(
      <ConflictReportView
        gaResult={{
          schedule: mixedSchedule,
          conflicts: {
            studentClashes: 0,
            invigilatorConflicts: 0,
            capacityViolations: 0,
            hallDoubleBookings: 0,
            sessionConsistencyViolations: 1,
            departmentSameDayViolations: 0,
            departmentGapViolations: 0,
            validationWarnings: ['Invalid Schedule: BCA (Batch 2024) mixes examination sessions (FN: 1, AN: 1).'],
          },
        }}
        faculty={SAMPLE_FACULTY}
        onOverrideFaculty={vi.fn()}
      />
    );

    const card = screen.getByTestId('batch-session-consistency-card');
    expect(within(card).getByText('1')).toBeInTheDocument();
    expect(within(card).getByText('Action Needed')).toBeInTheDocument();
    expect(screen.getByTestId('conflict-report-cohort-badge-BCA-2024')).toHaveTextContent('Mixed (FN/AN)');
    expect(screen.getAllByText('Mixed Batch Session')).toHaveLength(2);
  });

  it('12. ExamSchedulerView renders per-batch session badges and cohort sync note during manual session edit', () => {
    const cohortSched = [
      {
        ...SAMPLE_SCHEDULE[0],
        examId: 'bca24-1',
        subjectCode: 'TAM',
        subjectName: 'Tamil',
        department: 'BCA',
        batch: '2024',
        date: '2026-11-16',
        session: 'FN (09:30 - 12:30)',
      },
      {
        ...SAMPLE_SCHEDULE[0],
        examId: 'bca25-1',
        subjectCode: 'JAV',
        subjectName: 'Java',
        department: 'BCA',
        batch: '2025',
        date: '2026-11-19',
        session: 'AN (14:00 - 17:00)',
      },
    ];

    render(
      <ExamSchedulerView
        departments={['BCA']}
        batches={['2024', '2025']}
        dates={['2026-11-16', '2026-11-19']}
        halls={SAMPLE_HALLS}
        faculty={SAMPLE_FACULTY}
        subjects={[]}
        students={[]}
        schedule={cohortSched}
        onUpdateScheduledExam={vi.fn().mockResolvedValue(true)}
      />
    );

    fireEvent.click(screen.getByTestId('view-mode-department-btn'));
    expect(screen.getByTestId('dept-batch-session-badge-BCA-2024')).toHaveTextContent('Batch 2024 · FN');
    expect(screen.getByTestId('dept-batch-session-badge-BCA-2025')).toHaveTextContent('Batch 2025 · AN');

    fireEvent.click(screen.getByTestId('dept-edit-btn-TAM'));
    fireEvent.change(screen.getByTestId('dept-edit-session-TAM'), {
      target: { value: 'AN (14:00 - 17:00)' },
    });
    expect(screen.getByText(/Syncs all subjects in BCA/i)).toBeInTheDocument();
  });

  it('13. ConflictDashboard visualizes overlapping sessions, capacity violations, and filters in real time', () => {
    const conflictSchedule = [
      {
        ...SAMPLE_SCHEDULE[0],
        examId: 'ov-1',
        subjectCode: 'CS401',
        subjectName: 'Distributed Systems',
        department: 'B.Sc. CS',
        batch: '2024',
        date: '2026-11-16',
        session: 'FN (09:30 - 12:30)',
        hallId: 'hall-small',
        hallNumber: 'B-202',
        hallCapacity: 45,
        enrolledCount: 60,
        invigilatorId: SAMPLE_FACULTY[0].id,
        invigilatorName: SAMPLE_FACULTY[0].name,
        hasCapacityIssue: true,
        hasHallDoubleBooking: true,
        hasInvigilatorConflict: false,
      },
      {
        ...SAMPLE_SCHEDULE[0],
        examId: 'ov-2',
        subjectCode: 'EC402',
        subjectName: 'VLSI Design',
        department: 'ECE',
        batch: '2024',
        date: '2026-11-16',
        session: 'FN (09:30 - 12:30)',
        hallId: 'hall-small',
        hallNumber: 'B-202',
        hallCapacity: 45,
        enrolledCount: 38,
        invigilatorId: SAMPLE_FACULTY[1]?.id || SAMPLE_FACULTY[0].id,
        invigilatorName: SAMPLE_FACULTY[1]?.name || SAMPLE_FACULTY[0].name,
        hasCapacityIssue: false,
        hasHallDoubleBooking: true,
        hasInvigilatorConflict: false,
      },
    ];

    render(
      <ConflictReportView
        gaResult={{
          schedule: conflictSchedule,
          conflicts: {
            studentClashes: 0,
            invigilatorConflicts: 0,
            capacityViolations: 1,
            hallDoubleBookings: 2,
            sessionConsistencyViolations: 0,
            departmentSameDayViolations: 0,
            departmentGapViolations: 0,
          },
        }}
        halls={[
          { id: 'hall-small', hallNumber: 'B-202', capacity: 45, available: true },
          { id: 'hall-big', hallNumber: 'D-105', capacity: 120, available: true },
        ]}
        faculty={SAMPLE_FACULTY}
        onOverrideFaculty={vi.fn()}
        onUpdateScheduledExam={vi.fn()}
      />
    );

    const dashboard = screen.getByTestId('conflict-dashboard');
    expect(within(dashboard).getByTestId('conflict-dashboard-status-label')).toHaveTextContent(
      '3 active errors'
    );
    expect(within(dashboard).getByTestId('capacity-bar-CS401')).toHaveTextContent('+15 over');
    expect(within(dashboard).getByTestId('slot-cell-2026-11-16-FN')).toHaveTextContent('1 hall clash');

    fireEvent.click(within(dashboard).getByTestId('conflict-filter-capacity'));
    expect(within(dashboard).getByTestId('conflict-issue-row-CS401')).toBeInTheDocument();
    expect(within(dashboard).queryByTestId('conflict-issue-row-EC402')).not.toBeInTheDocument();
  });

  it('14. DashboardSummary renders 4 primary KPIs and 6 secondary KPIs cleanly', () => {
    render(
      <DashboardSummary
        totalStudents={120}
        activeDepartments={4}
        totalBatches={3}
        totalSubjects={18}
        scheduledExams={12}
        totalFaculty={16}
        availableClassrooms={8}
        totalClassrooms={10}
        pendingInvigilations={2}
        hallUtilizationRate={78}
        totalHardViolations={0}
        bestFitness={985}
        convergedAtGeneration={24}
        executionTimeMs={48}
        workloadStdDev={0.3}
      />
    );

    const primary = screen.getByTestId('primary-kpi-row');
    expect(within(primary).getByTestId('kpi-card-schedule-integrity')).toHaveTextContent('0 Conflicts');
    expect(within(primary).getByTestId('kpi-card-scheduled-exams')).toHaveTextContent('12');
    expect(within(primary).getByTestId('kpi-card-hall-utilization')).toHaveTextContent('78%');
    expect(within(primary).getByTestId('kpi-card-pending-invigilations')).toHaveTextContent('2');

    const secondary = screen.getByTestId('secondary-kpi-grid');
    expect(within(secondary).getByText('Total Students')).toBeInTheDocument();
    expect(within(secondary).getByText('Active Departments')).toBeInTheDocument();
    expect(within(secondary).getByText('Total Academic Batches')).toBeInTheDocument();
    expect(within(secondary).getByText('Total Faculty')).toBeInTheDocument();
    expect(within(secondary).getByText('Available Examination Halls')).toBeInTheDocument();
    expect(within(secondary).getByText('Total Subjects')).toBeInTheDocument();
  });

  it('15. SidebarNav supports desktop collapse toggle and all navigation entries', () => {
    const onToggleCollapse = vi.fn();
    const onSelectTab = vi.fn();
    const navItems = [
      { id: 'overview', label: 'Examination Control Overview', group: 'Overview', icon: () => <span /> },
      { id: 'batches', label: 'Batch Management', group: 'Academic Setup', icon: () => <span /> },
      { id: 'students', label: 'Student Management', group: 'Academic Setup', icon: () => <span /> },
      { id: 'invigilators', label: 'Invigilator Allocation', group: 'Scheduling & Operations', icon: () => <span /> },
      { id: 'settings', label: 'Settings', group: 'Administration', icon: () => <span /> },
    ];

    const { rerender } = render(
      <SidebarNav
        navItems={navItems}
        activeTab="overview"
        onSelectTab={onSelectTab}
        departments={SAMPLE_DEPARTMENTS}
        batches={['2024', '2025']}
        subjects={SAMPLE_SUBJECTS}
        collapsed={false}
        onToggleCollapse={onToggleCollapse}
      />
    );

    fireEvent.click(screen.getByTestId('sidebar-collapse-btn'));
    expect(onToggleCollapse).toHaveBeenCalledTimes(1);

    rerender(
      <SidebarNav
        navItems={navItems}
        activeTab="overview"
        onSelectTab={onSelectTab}
        departments={SAMPLE_DEPARTMENTS}
        batches={['2024', '2025']}
        subjects={SAMPLE_SUBJECTS}
        collapsed={true}
        onToggleCollapse={onToggleCollapse}
      />
    );

    expect(screen.getByTestId('sidebar-expand-btn')).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('nav-batches'));
    expect(onSelectTab).toHaveBeenCalledWith('batches');
  });

  it('16. BatchManagementView, StudentManagementView, InvigilatorAllocationView, and SettingsView function cleanly', async () => {
    const onAddBatch = vi.fn().mockResolvedValue(true);
    const onOverrideFaculty = vi.fn();
    const onSaveConfig = vi.fn().mockResolvedValue(true);

    const { unmount } = render(
      <BatchManagementView
        batches={['2024', '2025']}
        departments={['BCA']}
        subjects={[{ id: 's1', code: 'CS1', name: 'Python', department: 'BCA', batch: '2024' }]}
        students={[{ id: 'st1', regNo: '24BCA01', name: 'Asha', department: 'BCA', batch: '2024' }]}
        schedule={[]}
        onAddBatch={onAddBatch}
        onEditBatch={vi.fn()}
        onDeleteBatch={vi.fn()}
      />
    );
    fireEvent.click(screen.getByTestId('batch-add-open-btn'));
    expect(screen.getByText('Add Academic Batch')).toBeInTheDocument();
    unmount();

    const { unmount: unmountStudents } = render(
      <StudentManagementView
        departments={['BCA']}
        batches={['2024', '2025']}
        sectionsByDept={{ BCA: ['Section A', 'Section B'] }}
        subjects={[{ id: 's1', code: 'CS101', name: 'Python', department: 'BCA', batch: '2024' }]}
        students={[
          { id: 'st1', regNo: '24BCA01', name: 'Asha', department: 'BCA', batch: '2024', section: 'Section A' },
        ]}
        onAddStudent={vi.fn()}
        onUpdateStudent={vi.fn()}
        onDeleteStudent={vi.fn()}
      />
    );
    expect(screen.getByText('24BCA01')).toBeInTheDocument();
    expect(screen.getByText('CS101')).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('student-add-open-btn'));
    expect(screen.getByText('Auto-Assigned Subjects (1)')).toBeInTheDocument();
    unmountStudents();

    const { unmount: unmountInv } = render(
      <InvigilatorAllocationView
        schedule={SAMPLE_SCHEDULE}
        faculty={SAMPLE_FACULTY}
        departments={SAMPLE_DEPARTMENTS}
        onOverrideFaculty={onOverrideFaculty}
      />
    );
    expect(screen.getByTestId('invigilator-allocation-view')).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText(/Assign invigilator for CS501/i), {
      target: { value: 'f-2' },
    });
    expect(onOverrideFaculty).toHaveBeenCalledWith('ex-2', 'f-2');
    unmountInv();

    render(
      <SettingsView
        config={{ populationSize: 40, generations: 60, mutationRate: 0.15, constraintConfig: { minGapDaysBetweenExams: 2 } }}
        savedConfig={{ populationSize: 40, generations: 60, mutationRate: 0.15 }}
        onChangeConfig={vi.fn()}
        onSaveConfig={onSaveConfig}
      />
    );
    expect(screen.getByTestId('settings-view')).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('settings-save-btn'));
    expect(onSaveConfig).toHaveBeenCalledTimes(1);
  });

  it('17. ExamSchedulerView Calendar mode blocks Sundays as red HOLIDAY – SUNDAY cells', () => {
    render(
      <ExamSchedulerView
        departments={['BCA']}
        batches={['2024']}
        dates={['2026-12-12', '2026-12-13', '2026-12-14']}
        halls={SAMPLE_HALLS}
        faculty={SAMPLE_FACULTY}
        subjects={[]}
        students={[]}
        schedule={[
          {
            ...SAMPLE_SCHEDULE[0],
            examId: 'cal-1',
            subjectCode: 'TAM',
            subjectName: 'Tamil',
            department: 'BCA',
            batch: '2024',
            date: '2026-12-14',
            session: 'FN (09:30 - 12:30)',
          },
        ]}
        onUpdateScheduledExam={vi.fn()}
      />
    );

    fireEvent.click(screen.getByTestId('view-mode-calendar-btn'));
    const calendar = screen.getByTestId('scheduler-calendar-view');
    expect(calendar).toBeInTheDocument();
    const sundayCell = within(calendar).getByTestId('calendar-sunday-cell-2026-12-13');
    expect(sundayCell).toHaveTextContent(/HOLIDAY\s*[–-]\s*SUNDAY/i);
  });

  it('18. ProjectPresentationView supports slide navigation, speaker notes, overview grid, fullscreen viewer, and exports', () => {
    const createUrlOrig = URL.createObjectURL;
    const revokeUrlOrig = URL.revokeObjectURL;
    URL.createObjectURL = vi.fn(() => 'blob:mock-presentation');
    URL.revokeObjectURL = vi.fn();

    try {
      render(<ProjectPresentationView onNavigate={vi.fn()} />);

      expect(screen.getByTestId('presentation-slide-counter')).toHaveTextContent('Slide 1 / 12');
      expect(screen.getByTestId('presentation-slide-stage')).toHaveTextContent(
        /Automated Examination Management/i
      );

      // Next button advances to Slide 2
      fireEvent.click(screen.getByTestId('presentation-next-btn'));
      expect(screen.getByTestId('presentation-slide-counter')).toHaveTextContent('Slide 2 / 12');
      expect(screen.getByTestId('presentation-slide-stage')).toHaveTextContent(
        /Problem Statement & Project Objectives/i
      );

      // Toggle Speaker Notes off and on
      expect(screen.getByTestId('presentation-speaker-notes')).toBeInTheDocument();
      fireEvent.click(screen.getByTestId('presentation-toggle-notes-btn'));
      expect(screen.queryByTestId('presentation-speaker-notes')).not.toBeInTheDocument();
      fireEvent.click(screen.getByTestId('presentation-toggle-notes-btn'));
      expect(screen.getByTestId('presentation-speaker-notes')).toBeInTheDocument();

      // Overview Grid jump to Slide 7
      fireEvent.click(screen.getByTestId('presentation-mode-grid-btn'));
      expect(screen.getByTestId('presentation-grid-view')).toBeInTheDocument();
      fireEvent.click(screen.getByTestId('presentation-grid-card-7'));
      expect(screen.getByTestId('presentation-slide-counter')).toHaveTextContent('Slide 7 / 12');
      expect(screen.getByTestId('presentation-slide-stage')).toHaveTextContent(
        /Genetic Algorithm Engine & Hard Constraints/i
      );

      // Fullscreen theater mode open + advance + close
      fireEvent.click(screen.getByTestId('presentation-fullscreen-btn'));
      const overlay = screen.getByTestId('presentation-fullscreen-overlay');
      expect(overlay).toBeInTheDocument();
      fireEvent.click(within(overlay).getByTestId('presentation-fs-next-btn'));
      expect(within(overlay).getAllByText('8 / 12').length).toBeGreaterThanOrEqual(1);
      fireEvent.click(within(overlay).getByTestId('presentation-exit-fullscreen-btn'));
      expect(screen.queryByTestId('presentation-fullscreen-overlay')).not.toBeInTheDocument();

      // Export Markdown & HTML downloads trigger cleanly
      fireEvent.click(screen.getByTestId('export-presentation-md-btn'));
      expect(screen.getByTestId('presentation-export-status')).toHaveTextContent(
        /examgrid_project_presentation\.md/i
      );
      fireEvent.click(screen.getByTestId('export-presentation-html-btn'));
      expect(screen.getByTestId('presentation-export-status')).toHaveTextContent(
        /examgrid_interactive_slideshow\.html/i
      );
    } finally {
      URL.createObjectURL = createUrlOrig;
      URL.revokeObjectURL = revokeUrlOrig;
    }
  });
});





