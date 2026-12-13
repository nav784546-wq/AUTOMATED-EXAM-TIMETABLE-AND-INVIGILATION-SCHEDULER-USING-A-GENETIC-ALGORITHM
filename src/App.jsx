import React, { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard,
  Cpu,
  Database,
  FileSpreadsheet,
  Play,
  Building2,
  Layers,
  GraduationCap,
  BookOpen,
  DoorOpen,
  Users,
  UserCheck,
  CalendarDays,
  Grid3X3,
  AlertTriangle,
  CheckCircle2,
  XCircle,
  Loader2,
  X,
  Menu,
  RotateCcw,
  Square,
  UserCog,
  Settings,
  Presentation,
} from 'lucide-react';
import { LoginScreen } from './components/LoginScreen.jsx';
import { ResetPassword } from './components/auth/ResetPassword.jsx';
import { OverviewDashboard } from './components/OverviewDashboard.jsx';
import { SidebarNav } from './components/SidebarNav.jsx';
import { ProtectedRoute } from './components/ProtectedRoute.jsx';
import { ConfirmDialog } from './components/ConfirmDialog.jsx';
import { DashboardSkeleton } from './components/DashboardSkeleton.jsx';
import { useAuth } from './contexts/AuthContext.js';
import { isLocalPreviewAutostart } from './services/authHeaders.js';
import { persistenceService } from './services/persistenceService.js';
import { parsePasswordResetActionParams } from './utils/authErrors.js';
import {
  clearCohortFilter,
  loadCohortFilter,
  normalizePersistedCohortFilter,
  saveCohortFilter,
} from './utils/cohortFilterStorage.js';
import { formatErrorMessage, useToastConfirm } from './hooks/useToastConfirm.js';
import { useExamEntities } from './hooks/useExamEntities.js';
import { useScheduleState } from './hooks/useScheduleState.js';
import { useFocusTrap } from './hooks/useFocusTrap.js';

const AdministratorManagementView = lazy(() =>
  import('./components/AdministratorManagementView.jsx').then((m) => ({
    default: m.AdministratorManagementView,
  }))
);
const GASchedulerView = lazy(() =>
  import('./components/GASchedulerView.jsx').then((m) => ({ default: m.GASchedulerView }))
);
const EntityManagerView = lazy(() =>
  import('./components/EntityManagerView.jsx').then((m) => ({ default: m.EntityManagerView }))
);
const DepartmentManagementView = lazy(() =>
  import('./components/DepartmentManagementView.jsx').then((m) => ({
    default: m.DepartmentManagementView,
  }))
);
const SubjectManagementView = lazy(() =>
  import('./components/SubjectManagementView.jsx').then((m) => ({
    default: m.SubjectManagementView,
  }))
);
const HallManagementView = lazy(() =>
  import('./components/HallManagementView.jsx').then((m) => ({ default: m.HallManagementView }))
);
const FacultyManagementView = lazy(() =>
  import('./components/FacultyManagementView.jsx').then((m) => ({
    default: m.FacultyManagementView,
  }))
);
const ExamSchedulerView = lazy(() =>
  import('./components/ExamSchedulerView.jsx').then((m) => ({ default: m.ExamSchedulerView }))
);
const SeatingArrangementView = lazy(() =>
  import('./components/SeatingArrangementView.jsx').then((m) => ({
    default: m.SeatingArrangementView,
  }))
);
const ConflictReportView = lazy(() =>
  import('./components/ConflictReportView.jsx').then((m) => ({ default: m.ConflictReportView }))
);
const ReportsExportView = lazy(() =>
  import('./components/ReportsExportView.jsx').then((m) => ({ default: m.ReportsExportView }))
);
const BatchManagementView = lazy(() =>
  import('./components/BatchManagementView.jsx').then((m) => ({
    default: m.BatchManagementView,
  }))
);
const StudentManagementView = lazy(() =>
  import('./components/StudentManagementView.jsx').then((m) => ({
    default: m.StudentManagementView,
  }))
);
const InvigilatorAllocationView = lazy(() =>
  import('./components/InvigilatorAllocationView.jsx').then((m) => ({
    default: m.InvigilatorAllocationView,
  }))
);
const SettingsView = lazy(() =>
  import('./components/SettingsView.jsx').then((m) => ({ default: m.SettingsView }))
);
const ProjectPresentationView = lazy(() =>
  import('./components/ProjectPresentationView.jsx').then((m) => ({
    default: m.ProjectPresentationView,
  }))
);

const PAGE_TITLES = {
  overview: 'Examination Control Overview',
  departments: 'Department Management',
  batches: 'Batch Management',
  students: 'Student Management',
  subjects: 'Subject Management',
  faculty: 'Faculty Management',
  halls: 'Examination Hall Management',
  'exam-scheduler': 'Visual Exam Scheduler',
  seating: 'Student Seating Arrangement',
  invigilators: 'Invigilator Allocation',
  ga: 'Genetic Algorithm Scheduler',
  conflicts: 'Conflict Report & Overrides',
  reports: 'Reports and Exports',
  presentation: 'Project Presentation',
  entities: 'Academic Data Registry',
  'admin-management': 'Admin Management',
  settings: 'Settings',
};

const SIDEBAR_COLLAPSE_KEY = 'examgrid.sidebar.collapsed.v1';

export default function App() {
  const { user, loading: authLoading, logout } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();

  const autostart =
    !import.meta.env.PROD &&
    (new URLSearchParams(location.search).get('autostart') === '1' || isLocalPreviewAutostart());

  const adminEmail =
    user?.email || user?.displayName || (autostart ? 'controller@university.edu' : '');

  const resetAction = useMemo(
    () => parsePasswordResetActionParams(location.search, location.pathname, location.hash),
    [location.search, location.pathname, location.hash]
  );

  const [loginReturnState, setLoginReturnState] = useState({
    email: '',
    resetSuccess: false,
  });

  const [activeTab, setActiveTab] = useState('overview');
  const [isMobileNavOpen, setIsMobileNavOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(() => {
    try {
      return typeof window !== 'undefined' && window.localStorage?.getItem(SIDEBAR_COLLAPSE_KEY) === 'true';
    } catch {
      return false;
    }
  });
  const [isDataLoading, setIsDataLoading] = useState(true);
  const [loadError, setLoadError] = useState(null);
  const [undoBusy, setUndoBusy] = useState(false);
  const [cohortFilter, setCohortFilter] = useState(() =>
    loadCohortFilter(typeof window !== 'undefined' ? window.localStorage : null)
  );
  const didSyncInitialCohortScopeRef = useRef(false);

  useEffect(() => {
    if (typeof document !== 'undefined' && document.documentElement) {
      document.documentElement.scrollTop = 0;
    }
  }, [activeTab]);

  const toggleSidebarCollapse = useCallback(() => {
    setSidebarCollapsed((prev) => {
      const next = !prev;
      try {
        if (typeof window !== 'undefined' && window.localStorage) {
          window.localStorage.setItem(SIDEBAR_COLLAPSE_KEY, String(next));
        }
      } catch {
        // Ignore storage restrictions
      }
      return next;
    });
  }, []);

  const closeMobileNav = useCallback(() => {
    setIsMobileNavOpen(false);
  }, []);

  const mobileNavRef = useFocusTrap({
    isOpen: isMobileNavOpen,
    onClose: closeMobileNav,
    lockScroll: true,
  });

  const {
    statusBanner,
    showSuccess,
    showError,
    dismissBanner,
    confirmState,
    confirmLoading,
    requestDeleteConfirmation,
    handleConfirmDelete,
    cancelConfirmation,
  } = useToastConfirm();

  const {
    departmentRecords,
    departments,
    batches,
    sectionsByDept,
    subjects,
    halls,
    faculty,
    students,
    hallAllocations,
    exams,
    setEntitiesFromHydration,
    handleAddDepartment,
    handleRenameDepartment,
    handleDeleteDepartment,
    handleAddBatch,
    handleEditBatch,
    handleDeleteBatch,
    handleAddSubject,
    handleUpdateSubject,
    handleDeleteSubject,
    handleAddHall,
    handleUpdateHall,
    handleToggleHall,
    handleDeleteHall,
    handleAddFaculty,
    handleUpdateFaculty,
    handleToggleFaculty,
    handleDeleteFaculty,
    handleAddStudent,
    handleUpdateStudent,
    handleDeleteStudent,
    handleSaveHallAllocation,
    handleDeleteHallAllocation,
  } = useExamEntities({
    showSuccess,
    showError,
    requestDeleteConfirmation,
    actorEmail: adminEmail,
    actorUid: user?.uid || '',
  });

  const handleRequireGASetup = useCallback(() => {
    setActiveTab('ga');
  }, []);

  const {
    gaConfig,
    setGaConfig,
    savedGAConfig,
    isSavingGAConfig,
    handleSaveGAConfig,
    gaResult,
    activePolicy,
    scheduleValidation,
    timetableConfirmed,
    latestConflictReport,
    optimizationRuns,
    singleDaySelections,
    setSingleDaySelections,
    singleDayDate,
    setSingleDayDate,
    singleDaySession,
    setSingleDaySession,
    isGARunning,
    gaProgress,
    cancelGA,
    hydrateScheduleFromData,
    handleRunGA,
    handleFinalizeSingleDaySchedule,
    handleUpdateScheduledExam,
    handleBatchUpdateScheduledExams,
    handleOverrideFaculty,
    handleSaveConflictReport,
    handleConfirmFinalizeTimetable,
    handleRestoreOptimizationRun,
    handleDeleteOptimizationRun,
  } = useScheduleState({
    departmentRecords,
    departments,
    subjects,
    halls,
    faculty,
    students,
    exams,
    showSuccess,
    showError,
    onRequireGASetup: handleRequireGASetup,
    actorEmail: adminEmail,
    actorUid: user?.uid || '',
  });

  const hydrateFromDatabase = useCallback(async () => {
    setIsDataLoading(true);
    setLoadError(null);
    try {
      const data = await persistenceService.loadAllData();
      setEntitiesFromHydration(data);
      await hydrateScheduleFromData(data);
    } catch (err) {
      const msg = formatErrorMessage(err);
      setLoadError(msg);
      showError(msg);
    } finally {
      setIsDataLoading(false);
    }
  }, [setEntitiesFromHydration, hydrateScheduleFromData, showError]);

  useEffect(() => {
    if (resetAction?.isResetRoute) {
      setIsDataLoading(false);
      return;
    }
    if (authLoading && !autostart) return;
    if (!user && !autostart) {
      setIsDataLoading(false);
      return;
    }
    hydrateFromDatabase();
  }, [resetAction?.isResetRoute, authLoading, user, autostart, hydrateFromDatabase]);

  const availableSidebarBatches = useMemo(() => {
    const set = new Set(Array.isArray(batches) ? batches : []);
    subjects.forEach((s) => {
      if (s?.batch) set.add(String(s.batch).trim());
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [batches, subjects]);

  const syncGaScopeToCohort = useCallback(
    (nextCohort) => {
      const hasDept = nextCohort.department !== 'ALL';
      const hasBatch = nextCohort.batch !== 'ALL';
      setGaConfig((prev) => ({
        ...prev,
        scope: hasDept || hasBatch ? 'SELECTED' : 'ALL',
        selectedDepartments: hasDept ? [nextCohort.department] : [],
        selectedBatches: hasBatch ? [nextCohort.batch] : [],
        selectedCourses: [],
      }));
    },
    [setGaConfig]
  );

  useEffect(() => {
    if (isDataLoading || departments.length === 0) return;
    setCohortFilter((prev) => {
      const normalized = normalizePersistedCohortFilter(
        prev,
        departments,
        availableSidebarBatches
      );
      if (
        normalized.department !== prev.department ||
        normalized.batch !== prev.batch
      ) {
        saveCohortFilter(
          normalized,
          typeof window !== 'undefined' ? window.localStorage : null
        );
      }
      if (!didSyncInitialCohortScopeRef.current) {
        didSyncInitialCohortScopeRef.current = true;
        if (normalized.department !== 'ALL' || normalized.batch !== 'ALL') {
          syncGaScopeToCohort(normalized);
        }
      }
      if (
        normalized.department !== prev.department ||
        normalized.batch !== prev.batch
      ) {
        return normalized;
      }
      return prev;
    });
  }, [isDataLoading, departments, availableSidebarBatches, syncGaScopeToCohort]);

  const updateCohortFilter = useCallback(
    (patch) => {
      setCohortFilter((prev) => {
        const next = normalizePersistedCohortFilter(
          { ...prev, ...patch },
          departments,
          availableSidebarBatches
        );
        saveCohortFilter(
          next,
          typeof window !== 'undefined' ? window.localStorage : null
        );
        syncGaScopeToCohort(next);
        return next;
      });
    },
    [departments, availableSidebarBatches, syncGaScopeToCohort]
  );

  const resetCohortFilter = useCallback(() => {
    const cleared = clearCohortFilter(
      typeof window !== 'undefined' ? window.localStorage : null
    );
    setCohortFilter(cleared);
    syncGaScopeToCohort(cleared);
  }, [syncGaScopeToCohort]);

  const handleReturnFromPasswordReset = useCallback(
    async (prefillEmail = '', resetSuccess = false) => {
      if (resetSuccess && user) {
        try {
          await logout();
        } catch {
          // Continue returning to login URL even if signOut rejects
        }
      }
      setLoginReturnState({
        email: String(prefillEmail || ''),
        resetSuccess: Boolean(resetSuccess),
      });
      navigate(resetSuccess ? '/?reset=success' : '/', { replace: true });
    },
    [user, logout, navigate]
  );

  const handleSignOut = async () => {
    try {
      await logout();
      if (autostart && typeof window !== 'undefined') {
        const cleanUrl = window.location.pathname;
        window.history.replaceState({}, '', cleanUrl);
        window.location.reload();
      }
    } catch (err) {
      showError(err);
    }
  };

  const handleUndoClick = async () => {
    if (!statusBanner?.onUndo || undoBusy) return;
    setUndoBusy(true);
    try {
      await statusBanner.onUndo();
    } finally {
      setUndoBusy(false);
    }
  };

  const navItems = useMemo(
    () => [
      { id: 'overview', group: 'Overview', label: 'Examination Overview', icon: <LayoutDashboard className="w-4 h-4" /> },
      { id: 'departments', group: 'Academic Setup', label: 'Department Management', icon: <Building2 className="w-4 h-4" /> },
      { id: 'batches', group: 'Academic Setup', label: 'Batch Management', icon: <Layers className="w-4 h-4" /> },
      { id: 'students', group: 'Academic Setup', label: 'Student Management', icon: <GraduationCap className="w-4 h-4" /> },
      { id: 'subjects', group: 'Academic Setup', label: 'Subject Management', icon: <BookOpen className="w-4 h-4" /> },
      { id: 'faculty', group: 'Academic Setup', label: 'Faculty Management', icon: <Users className="w-4 h-4" /> },
      { id: 'halls', group: 'Academic Setup', label: 'Exam Hall Management', icon: <DoorOpen className="w-4 h-4" /> },
      { id: 'exam-scheduler', group: 'Scheduling & Operations', label: 'Visual Exam Scheduler', icon: <CalendarDays className="w-4 h-4" /> },
      { id: 'seating', group: 'Scheduling & Operations', label: 'Student Seating', icon: <Grid3X3 className="w-4 h-4" /> },
      { id: 'invigilators', group: 'Scheduling & Operations', label: 'Invigilator Allocation', icon: <UserCheck className="w-4 h-4" /> },
      { id: 'ga', group: 'Scheduling & Operations', label: 'GA Scheduler', icon: <Cpu className="w-4 h-4" /> },
      { id: 'conflicts', group: 'Scheduling & Operations', label: 'Conflict Report', icon: <AlertTriangle className="w-4 h-4" /> },
      { id: 'reports', group: 'Administration', label: 'Reports & Exports', icon: <FileSpreadsheet className="w-4 h-4" /> },
      { id: 'presentation', group: 'Administration', label: 'Project Presentation', icon: <Presentation className="w-4 h-4" /> },
      { id: 'entities', group: 'Administration', label: 'Bulk Data Manager', icon: <Database className="w-4 h-4" /> },
      { id: 'admin-management', group: 'Administration', label: 'Admin Management', icon: <UserCog className="w-4 h-4" /> },
      { id: 'settings', group: 'Administration', label: 'Settings', icon: <Settings className="w-4 h-4" /> },
    ],
    []
  );

  const shouldRedirectToResetRoute =
    !resetAction.isResetPath && resetAction.isResetRoute;

  const protectedDashboard = shouldRedirectToResetRoute ? (
    <Navigate to={`/reset-password${location.search}${location.hash}`} replace />
  ) : (
    <ProtectedRoute
      fallback={
        <LoginScreen
          initialEmail={loginReturnState.email}
          initialResetSuccess={loginReturnState.resetSuccess}
        />
      }
    >
      <div className="min-h-screen bg-slate-50 text-slate-900 flex overflow-x-clip">
        {isMobileNavOpen && (
          <div
            aria-hidden="true"
            onClick={closeMobileNav}
            className="fixed inset-0 z-40 bg-slate-900/40 lg:hidden no-print"
          />
        )}

        <SidebarNav
          navItems={navItems}
          activeTab={activeTab}
          onSelectTab={setActiveTab}
          departments={departments}
          batches={availableSidebarBatches}
          subjects={subjects}
          selectedDepartment={cohortFilter.department}
          selectedBatch={cohortFilter.batch}
          onChangeDepartment={(dept) => updateCohortFilter({ department: dept })}
          onChangeBatch={(batch) => updateCohortFilter({ batch })}
          onResetCohortFilter={resetCohortFilter}
          adminEmail={adminEmail}
          onSignOut={handleSignOut}
          isMobileNavOpen={isMobileNavOpen}
          onCloseMobileNav={closeMobileNav}
          mobileNavRef={mobileNavRef}
          collapsed={sidebarCollapsed}
          onToggleCollapse={toggleSidebarCollapse}
        />

        <div className="flex-1 flex flex-col min-w-0">
          <header className="sticky top-0 z-30 h-16 w-full bg-white border-b border-slate-200 px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-3 shrink-0 no-print">
            <div className="flex items-center gap-2.5 text-sm min-w-0 flex-1">
              <button
                type="button"
                onClick={() => setIsMobileNavOpen(true)}
                aria-label="Open navigation menu"
                aria-expanded={isMobileNavOpen}
                className="lg:hidden p-2 -ml-1.5 rounded-lg text-slate-600 hover:text-slate-900 hover:bg-slate-100 cursor-pointer shrink-0"
              >
                <Menu className="w-5 h-5" />
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('overview')}
                className="hidden sm:inline shrink-0 whitespace-nowrap text-slate-600 hover:text-blue-700 cursor-pointer transition-colors"
              >
                ExamGrid
              </button>
              <span className="hidden sm:inline shrink-0 text-slate-400">/</span>
              <span className="font-semibold text-slate-900 truncate min-w-0">
                {PAGE_TITLES[activeTab] || 'Examination Control'}
              </span>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {isGARunning && (
                <button
                  type="button"
                  onClick={cancelGA}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-red-700 bg-red-50 border border-red-200 hover:bg-red-100 rounded-lg cursor-pointer whitespace-nowrap"
                >
                  <Square className="w-3.5 h-3.5" />
                  Cancel GA
                </button>
              )}
              <button
                type="button"
                onClick={handleRunGA}
                disabled={isDataLoading || isGARunning}
                className="inline-flex items-center gap-1.5 px-3 sm:px-4 py-2 text-xs font-medium text-white bg-blue-700 hover:bg-blue-800 disabled:opacity-50 rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                {isGARunning ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Play className="w-3.5 h-3.5" />
                )}
                <span className="hidden sm:inline">
                  {isGARunning
                    ? `Optimizing ${gaProgress?.percent ?? 0}%`
                    : 'Run GA Scheduler'}
                </span>
                <span className="sm:hidden">
                  {isGARunning ? `${gaProgress?.percent ?? 0}%` : 'Run GA'}
                </span>
              </button>
            </div>
          </header>

          <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto space-y-4 min-w-0">
            {isGARunning && activeTab !== 'ga' && (
              <div
                data-testid="global-ga-progress-banner"
                className="bg-blue-50 border border-blue-200 rounded-xl px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs text-blue-900 no-print"
              >
                <div className="flex items-center gap-2.5">
                  <Loader2 className="w-4 h-4 text-blue-700 animate-spin shrink-0" />
                  <span>
                    <strong className="font-semibold">Genetic Algorithm Running:</strong>{' '}
                    Generation{' '}
                    <span className="font-mono tabular-nums">
                      {gaProgress?.generation ?? 0}/{gaProgress?.totalGenerations ?? gaConfig.generations}
                    </span>{' '}
                    ({gaProgress?.percent ?? 0}%) · Best fitness{' '}
                    <span className="font-mono tabular-nums">{gaProgress?.bestFitness ?? 0}</span>
                  </span>
                </div>
                <button
                  type="button"
                  onClick={cancelGA}
                  className="px-2.5 py-1 text-xs font-medium text-red-700 bg-white border border-red-200 rounded-lg hover:bg-red-50 cursor-pointer"
                >
                  Cancel Optimization
                </button>
              </div>
            )}

            {statusBanner && (
              <div
                role="alert"
                data-testid="status-banner"
                className={`p-3.5 rounded-xl border flex items-start justify-between gap-3 text-sm no-print ${
                  statusBanner.type === 'error'
                    ? 'bg-red-50 border-red-200 text-red-800'
                    : 'bg-emerald-50 border-emerald-200 text-emerald-800'
                }`}
              >
                <div className="flex items-start gap-2.5 flex-1 min-w-0">
                  {statusBanner.type === 'error' ? (
                    <XCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
                  ) : (
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                  )}
                  <span className="break-words">{statusBanner.message}</span>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  {statusBanner.onUndo && (
                    <button
                      type="button"
                      disabled={undoBusy}
                      onClick={handleUndoClick}
                      data-testid="status-banner-undo"
                      className="inline-flex items-center gap-1.5 px-3 py-1 text-xs font-semibold text-emerald-900 bg-white border border-emerald-300 hover:bg-emerald-100 rounded-lg cursor-pointer disabled:opacity-50"
                    >
                      {undoBusy ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <RotateCcw className="w-3.5 h-3.5" />
                      )}
                      {statusBanner.undoLabel || 'Undo'}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={dismissBanner}
                    aria-label="Dismiss notification"
                    className="p-1 rounded hover:bg-black/5 cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>
            )}

            {isDataLoading ? (
              <DashboardSkeleton
                variant={
                  activeTab === 'overview'
                    ? 'overview'
                    : activeTab === 'exam-scheduler' || activeTab === 'seating'
                    ? 'scheduler'
                    : 'table'
                }
              />
            ) : loadError && departmentRecords.length === 0 ? (
              <div className="bg-white border border-red-200 rounded-xl p-8 text-center space-y-3">
                <p className="text-sm font-medium text-red-800">{loadError}</p>
                <button
                  type="button"
                  onClick={hydrateFromDatabase}
                  className="px-4 py-2 text-xs font-medium text-white bg-blue-700 hover:bg-blue-800 rounded-lg cursor-pointer"
                >
                  Retry Database Connection
                </button>
              </div>
            ) : (
              <Suspense
                fallback={
                  <DashboardSkeleton
                    variant={
                      activeTab === 'overview'
                        ? 'overview'
                        : activeTab === 'exam-scheduler' || activeTab === 'seating'
                        ? 'scheduler'
                        : 'table'
                    }
                  />
                }
              >
                {activeTab === 'overview' && (
                  <OverviewDashboard
                    gaResult={gaResult}
                    halls={halls}
                    faculty={faculty}
                    students={students}
                    departments={departments}
                    departmentRecords={departmentRecords}
                    batches={batches}
                    subjects={subjects}
                    policy={activePolicy}
                    availableDates={gaConfig.availableDates}
                    optimizationRuns={optimizationRuns}
                    adminEmail={adminEmail}
                    adminUid={user?.uid || ''}
                    isGARunning={isGARunning}
                    onRunGA={handleRunGA}
                    onUpdateScheduledExam={handleUpdateScheduledExam}
                    onBatchApplyQuickFix={handleBatchUpdateScheduledExams}
                    onNavigate={(tab) => setActiveTab(tab)}
                    selectedDepartment={cohortFilter.department}
                    onSelectDepartment={(dept) => updateCohortFilter({ department: dept })}
                    selectedBatch={cohortFilter.batch}
                    onSelectBatch={(batch) => updateCohortFilter({ batch })}
                  />
                )}

                {activeTab === 'ga' && (
                  <GASchedulerView
                    config={gaConfig}
                    savedConfig={savedGAConfig}
                    isSavingConfig={isSavingGAConfig}
                    onSaveConfig={handleSaveGAConfig}
                    onChangeConfig={setGaConfig}
                    gaResult={gaResult}
                    optimizationRuns={optimizationRuns}
                    onRestoreOptimizationRun={handleRestoreOptimizationRun}
                    onDeleteOptimizationRun={handleDeleteOptimizationRun}
                    onRunGA={handleRunGA}
                    isGARunning={isGARunning}
                    gaProgress={gaProgress}
                    onCancelGA={cancelGA}
                    departments={departments}
                    subjects={subjects}
                    students={students}
                    batches={batches}
                    sectionsByDept={sectionsByDept}
                    singleDaySelections={singleDaySelections}
                    onChangeSingleDaySelections={setSingleDaySelections}
                    singleDayDate={singleDayDate}
                    onChangeSingleDayDate={setSingleDayDate}
                    singleDaySession={singleDaySession}
                    onChangeSingleDaySession={setSingleDaySession}
                    onFinalizeSingleDaySchedule={handleFinalizeSingleDaySchedule}
                    onNavigate={setActiveTab}
                  />
                )}

                {activeTab === 'exam-scheduler' && (
                  <ExamSchedulerView
                    departments={departments}
                    departmentRecords={departmentRecords}
                    batches={batches}
                    dates={gaConfig.availableDates}
                    halls={halls}
                    faculty={faculty}
                    subjects={subjects}
                    students={students}
                    schedule={gaResult.schedule}
                    policy={activePolicy}
                    scheduleValidation={scheduleValidation}
                    timetableConfirmed={timetableConfirmed}
                    onConfirmFinalizeTimetable={handleConfirmFinalizeTimetable}
                    singleDaySelections={singleDaySelections}
                    onChangeSingleDaySelections={setSingleDaySelections}
                    singleDayDate={singleDayDate}
                    onChangeSingleDayDate={setSingleDayDate}
                    singleDaySession={singleDaySession}
                    onChangeSingleDaySession={setSingleDaySession}
                    onFinalizeSingleDaySchedule={handleFinalizeSingleDaySchedule}
                    onUpdateScheduledExam={handleUpdateScheduledExam}
                    activeDepartmentFilter={cohortFilter.department}
                    activeBatchFilter={cohortFilter.batch}
                  />
                )}

                {activeTab === 'seating' && (
                  <SeatingArrangementView
                    departments={departments}
                    students={students}
                    halls={halls}
                    schedule={gaResult.schedule}
                    availableDates={gaConfig.availableDates}
                    hallAllocations={hallAllocations}
                    onSaveHallAllocation={handleSaveHallAllocation}
                    onDeleteHallAllocation={handleDeleteHallAllocation}
                    showError={showError}
                    onNavigate={setActiveTab}
                  />
                )}

                {activeTab === 'conflicts' && (
                  <ConflictReportView
                    gaResult={gaResult}
                    faculty={faculty}
                    halls={halls}
                    departments={departments}
                    subjects={subjects}
                    availableDates={gaConfig.availableDates}
                    selectedDepartment={cohortFilter.department}
                    selectedBatch={cohortFilter.batch}
                    latestSavedReport={latestConflictReport}
                    onSaveConflictReport={handleSaveConflictReport}
                    onOverrideFaculty={handleOverrideFaculty}
                    onUpdateScheduledExam={handleUpdateScheduledExam}
                    onNavigateToScheduler={() => setActiveTab('exam-scheduler')}
                    onNavigate={setActiveTab}
                  />
                )}

                {activeTab === 'departments' && (
                  <DepartmentManagementView
                    departments={departments}
                    students={students}
                    faculty={faculty}
                    subjects={subjects}
                    onAddDepartment={handleAddDepartment}
                    onRenameDepartment={handleRenameDepartment}
                    onDeleteDepartment={handleDeleteDepartment}
                  />
                )}

                {activeTab === 'subjects' && (
                  <SubjectManagementView
                    departments={departments}
                    batches={batches}
                    subjects={subjects}
                    activeDepartmentFilter={cohortFilter.department}
                    activeBatchFilter={cohortFilter.batch}
                    onChangeCohortFilter={updateCohortFilter}
                    onAddSubject={handleAddSubject}
                    onUpdateSubject={handleUpdateSubject}
                    onDeleteSubject={handleDeleteSubject}
                  />
                )}

                {activeTab === 'halls' && (
                  <HallManagementView
                    halls={halls}
                    onAddHall={handleAddHall}
                    onUpdateHall={handleUpdateHall}
                    onToggleHall={handleToggleHall}
                    onDeleteHall={handleDeleteHall}
                  />
                )}

                {activeTab === 'faculty' && (
                  <FacultyManagementView
                    departments={departments}
                    faculty={faculty}
                    onAddFaculty={handleAddFaculty}
                    onUpdateFaculty={handleUpdateFaculty}
                    onToggleFaculty={handleToggleFaculty}
                    onDeleteFaculty={handleDeleteFaculty}
                  />
                )}

                {activeTab === 'entities' && (
                  <EntityManagerView
                    departments={departments}
                    batches={batches}
                    sectionsByDept={sectionsByDept}
                    subjects={subjects}
                    halls={halls}
                    faculty={faculty}
                    students={students}
                    activeDepartmentFilter={cohortFilter.department}
                    activeBatchFilter={cohortFilter.batch}
                    onAddDepartment={handleAddDepartment}
                    onRenameDepartment={handleRenameDepartment}
                    onDeleteDepartment={handleDeleteDepartment}
                    onAddBatch={handleAddBatch}
                    onEditBatch={handleEditBatch}
                    onDeleteBatch={handleDeleteBatch}
                    onAddSubject={handleAddSubject}
                    onUpdateSubject={handleUpdateSubject}
                    onDeleteSubject={handleDeleteSubject}
                    onAddHall={handleAddHall}
                    onToggleHall={handleToggleHall}
                    onDeleteHall={handleDeleteHall}
                    onAddFaculty={handleAddFaculty}
                    onToggleFaculty={handleToggleFaculty}
                    onDeleteFaculty={handleDeleteFaculty}
                    onAddStudent={handleAddStudent}
                    onUpdateStudent={handleUpdateStudent}
                    onDeleteStudent={handleDeleteStudent}
                    onNavigate={setActiveTab}
                  />
                )}

                {activeTab === 'reports' && (
                  <ReportsExportView
                    gaResult={gaResult}
                    departments={departments}
                    batches={batches}
                    subjects={subjects}
                    availableDates={gaConfig.availableDates}
                    activeDepartmentFilter={cohortFilter.department}
                    activeBatchFilter={cohortFilter.batch}
                    onNavigate={setActiveTab}
                  />
                )}

                {activeTab === 'batches' && (
                  <BatchManagementView
                    batches={batches}
                    departments={departments}
                    subjects={subjects}
                    students={students}
                    schedule={gaResult.schedule}
                    onAddBatch={handleAddBatch}
                    onEditBatch={handleEditBatch}
                    onDeleteBatch={handleDeleteBatch}
                    onNavigate={setActiveTab}
                  />
                )}

                {activeTab === 'students' && (
                  <StudentManagementView
                    departments={departments}
                    batches={batches}
                    sectionsByDept={sectionsByDept}
                    subjects={subjects}
                    students={students}
                    activeDepartmentFilter={cohortFilter.department}
                    activeBatchFilter={cohortFilter.batch}
                    onAddStudent={handleAddStudent}
                    onUpdateStudent={handleUpdateStudent}
                    onDeleteStudent={handleDeleteStudent}
                    onNavigate={setActiveTab}
                  />
                )}

                {activeTab === 'invigilators' && (
                  <InvigilatorAllocationView
                    schedule={gaResult.schedule}
                    faculty={faculty}
                    departments={departments}
                    activeDepartmentFilter={cohortFilter.department}
                    onOverrideFaculty={handleOverrideFaculty}
                    onNavigate={setActiveTab}
                  />
                )}

                {activeTab === 'admin-management' && (
                  <AdministratorManagementView
                    adminEmail={adminEmail}
                    adminUid={user?.uid || ''}
                    showSuccess={showSuccess}
                    showError={showError}
                    requestDeleteConfirmation={requestDeleteConfirmation}
                    onNavigate={setActiveTab}
                  />
                )}

                {activeTab === 'settings' && (
                  <SettingsView
                    config={gaConfig}
                    savedConfig={savedGAConfig}
                    isSavingConfig={isSavingGAConfig}
                    onChangeConfig={setGaConfig}
                    onSaveConfig={handleSaveGAConfig}
                    onNavigate={setActiveTab}
                  />
                )}

                {activeTab === 'presentation' && (
                  <ProjectPresentationView onNavigate={setActiveTab} />
                )}
              </Suspense>
            )}
          </main>
        </div>
      </div>

      <ConfirmDialog
        open={Boolean(confirmState)}
        title={confirmState?.title}
        message={confirmState?.message}
        confirmLabel={confirmState?.confirmLabel}
        loading={confirmLoading}
        onConfirm={handleConfirmDelete}
        onCancel={cancelConfirmation}
      />
    </ProtectedRoute>
  );

  return (
    <Routes>
      <Route
        path="/reset-password"
        element={<ResetPassword onReturnToLogin={handleReturnFromPasswordReset} />}
      />
      <Route path="*" element={protectedDashboard} />
    </Routes>
  );
}
