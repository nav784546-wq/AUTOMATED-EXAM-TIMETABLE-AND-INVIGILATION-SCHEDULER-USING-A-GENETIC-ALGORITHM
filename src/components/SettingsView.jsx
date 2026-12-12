import React, { useEffect, useState } from 'react';
import {
  Save,
  RotateCcw,
  ShieldCheck,
  Sliders,
  Cpu,
  Monitor,
  CheckCircle2,
  Loader2,
} from 'lucide-react';
import { PageHeader } from './ui/PageHeader.jsx';
import { DEFAULT_GA_PARAMETERS, normalizeGAParameters } from '../utils/gaConfig.js';
import { DEFAULT_CONSTRAINT_CONFIG } from '../utils/geneticAlgorithm.js';

const UI_PREFS_STORAGE_KEY = 'examgrid.ui.prefs.v1';

export function loadUIPreferences() {
  if (typeof window === 'undefined' || !window.localStorage) {
    return { defaultPageSize: 25, tableDensity: 'comfortable' };
  }
  try {
    const raw = window.localStorage.getItem(UI_PREFS_STORAGE_KEY);
    if (!raw) return { defaultPageSize: 25, tableDensity: 'comfortable' };
    const parsed = JSON.parse(raw);
    return {
      defaultPageSize: Number(parsed?.defaultPageSize) || 25,
      tableDensity: parsed?.tableDensity === 'compact' ? 'compact' : 'comfortable',
    };
  } catch {
    return { defaultPageSize: 25, tableDensity: 'comfortable' };
  }
}

export const SettingsView = ({
  config,
  savedConfig,
  isSavingConfig = false,
  onChangeConfig,
  onSaveConfig,
  onNavigate,
}) => {
  const [localConfig, setLocalConfig] = useState(() => config || DEFAULT_GA_PARAMETERS);
  const [uiPrefs, setUiPrefs] = useState(() => loadUIPreferences());
  const [savedNotice, setSavedNotice] = useState('');

  useEffect(() => {
    if (config) {
      setLocalConfig(config);
    }
  }, [config]);

  const policy = localConfig.constraintConfig || DEFAULT_CONSTRAINT_CONFIG;

  const updatePolicy = (patch) => {
    const next = {
      ...localConfig,
      constraintConfig: {
        ...policy,
        ...patch,
      },
    };
    setLocalConfig(next);
    onChangeConfig?.(next);
    setSavedNotice('');
  };

  const updateParam = (key, value) => {
    const next = {
      ...localConfig,
      [key]: value,
    };
    setLocalConfig(next);
    onChangeConfig?.(next);
    setSavedNotice('');
  };

  const handleSaveAll = async (e) => {
    e.preventDefault();
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        window.localStorage.setItem(UI_PREFS_STORAGE_KEY, JSON.stringify(uiPrefs));
      }
      if (onSaveConfig) {
        const normalized = normalizeGAParameters(localConfig);
        await onSaveConfig({ ...localConfig, ...normalized });
      }
      setSavedNotice('Settings and scheduling constraints saved.');
    } catch {
      // Errors handled upstream by useScheduleState
    }
  };

  const handleResetDefaults = () => {
    const base = savedConfig || DEFAULT_GA_PARAMETERS;
    const next = {
      ...localConfig,
      ...base,
      constraintConfig: { ...DEFAULT_CONSTRAINT_CONFIG },
    };
    setLocalConfig(next);
    onChangeConfig?.(next);
    setUiPrefs({ defaultPageSize: 25, tableDensity: 'comfortable' });
    setSavedNotice('Reset draft settings to institutional defaults. Click Save to persist.');
  };

  return (
    <form
      onSubmit={handleSaveAll}
      className="space-y-5"
      data-testid="settings-view"
    >
      <PageHeader
        breadcrumbs={[
          { label: 'ExamGrid', tabId: 'overview' },
          { label: 'Administration' },
          { label: 'Settings' },
        ]}
        onNavigate={onNavigate}
        title="System & Scheduling Settings"
        description="Configure institutional examination policy constraints, Genetic Algorithm solver defaults, and dashboard interface preferences."
        actions={
          <>
            <button
              type="button"
              onClick={handleResetDefaults}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Reset Defaults
            </button>
            <button
              type="submit"
              disabled={isSavingConfig}
              data-testid="settings-save-btn"
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-blue-700 hover:bg-blue-800 disabled:opacity-50 rounded-lg cursor-pointer"
            >
              {isSavingConfig ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Save className="w-3.5 h-3.5" />
              )}
              Save Settings
            </button>
          </>
        }
      />

      {savedNotice && (
        <div
          role="status"
          className="px-4 py-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs font-medium text-emerald-800 flex items-center gap-2"
        >
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>{savedNotice}</span>
        </div>
      )}

      {/* Mandatory Enforced Hard Constraints Banner */}
      <section className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
        <div className="flex items-center gap-2">
          <ShieldCheck className="w-4 h-4 text-emerald-700" />
          <h2 className="text-sm font-semibold text-slate-900">
            Mandatory Institutional Hard Constraints (Always Enforced)
          </h2>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
          <div className="border border-slate-200 rounded-lg p-3 bg-slate-50/70">
            <div className="font-semibold text-slate-900">Sunday Holiday Exclusion</div>
            <p className="text-slate-600 mt-0.5">
              Both FN and AN sessions are permanently blocked on Sundays. Sundays within the date range appear as red HOLIDAY – SUNDAY rows across all timetables and exports.
            </p>
          </div>
          <div className="border border-slate-200 rounded-lg p-3 bg-slate-50/70">
            <div className="font-semibold text-slate-900">Per-Cohort FN / AN Session Consistency</div>
            <p className="text-slate-600 mt-0.5">
              All subjects belonging to the same department and academic batch share a consistent FN or AN examination session during GA generation and manual slot edits.
            </p>
          </div>
        </div>
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* Examination Policy Rules */}
        <section className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          <div className="flex items-center gap-2">
            <Sliders className="w-4 h-4 text-blue-700" />
            <h2 className="text-sm font-semibold text-slate-900">Examination Scheduling Policy</h2>
          </div>

          <div className="space-y-3.5 text-xs">
            <div>
              <label htmlFor="set-gap-days" className="block font-medium text-slate-700 mb-1">
                Minimum Gap Days Between Same-Department Exams
              </label>
              <input
                id="set-gap-days"
                type="number"
                min={0}
                max={7}
                value={policy.minGapDaysBetweenExams ?? 1}
                onChange={(e) =>
                  updatePolicy({ minGapDaysBetweenExams: Math.max(0, Number(e.target.value) || 0) })
                }
                className="w-32 px-3 py-1.5 text-sm font-mono border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>

            <label className="flex items-start gap-2.5 cursor-pointer">
              <input
                type="checkbox"
                checked={!policy.allowMultipleExamsPerDepartmentPerDay}
                onChange={(e) =>
                  updatePolicy({ allowMultipleExamsPerDepartmentPerDay: !e.target.checked })
                }
                className="mt-0.5 rounded text-blue-700"
              />
              <span>
                <strong className="block text-slate-900">
                  Strict One Examination Per Department Per Day
                </strong>
                <span className="text-slate-500">
                  Prevents scheduling two papers from the same department on the same calendar date.
                </span>
              </span>
            </label>

            <label className="flex items-start gap-2.5 cursor-pointer">
              <input
                type="checkbox"
                checked={Boolean(policy.allowMultipleDepartmentsOnSameDate)}
                onChange={(e) =>
                  updatePolicy({ allowMultipleDepartmentsOnSameDate: e.target.checked })
                }
                className="mt-0.5 rounded text-blue-700"
              />
              <span>
                <strong className="block text-slate-900">
                  Allow Parallel Scheduling Across Different Departments
                </strong>
                <span className="text-slate-500">
                  Permits distinct departments to hold exams simultaneously when separate halls are available.
                </span>
              </span>
            </label>
          </div>
        </section>

        {/* GA Engine Defaults & UI Preferences */}
        <div className="space-y-5">
          <section className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
            <div className="flex items-center gap-2">
              <Cpu className="w-4 h-4 text-blue-700" />
              <h2 className="text-sm font-semibold text-slate-900">
                Genetic Algorithm Solver Defaults
              </h2>
            </div>

            <div className="grid grid-cols-2 gap-3 text-xs">
              <div>
                <label htmlFor="set-pop-size" className="block font-medium text-slate-700 mb-1">
                  Population Size
                </label>
                <input
                  id="set-pop-size"
                  type="number"
                  min={20}
                  max={400}
                  value={localConfig.populationSize ?? 80}
                  onChange={(e) => updateParam('populationSize', Number(e.target.value) || 80)}
                  className="w-full px-3 py-1.5 text-sm font-mono border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label htmlFor="set-generations" className="block font-medium text-slate-700 mb-1">
                  Max Generations
                </label>
                <input
                  id="set-generations"
                  type="number"
                  min={10}
                  max={500}
                  value={localConfig.generations ?? 60}
                  onChange={(e) => updateParam('generations', Number(e.target.value) || 60)}
                  className="w-full px-3 py-1.5 text-sm font-mono border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label htmlFor="set-crossover" className="block font-medium text-slate-700 mb-1">
                  Crossover Rate
                </label>
                <input
                  id="set-crossover"
                  type="number"
                  step="0.05"
                  min={0.1}
                  max={1}
                  value={localConfig.crossoverRate ?? 0.85}
                  onChange={(e) => updateParam('crossoverRate', Number(e.target.value) || 0.85)}
                  className="w-full px-3 py-1.5 text-sm font-mono border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label htmlFor="set-mutation" className="block font-medium text-slate-700 mb-1">
                  Mutation Rate
                </label>
                <input
                  id="set-mutation"
                  type="number"
                  step="0.01"
                  min={0.01}
                  max={0.5}
                  value={localConfig.mutationRate ?? 0.12}
                  onChange={(e) => updateParam('mutationRate', Number(e.target.value) || 0.12)}
                  className="w-full px-3 py-1.5 text-sm font-mono border border-slate-300 rounded-lg"
                />
              </div>
            </div>
          </section>

          <section className="bg-white border border-slate-200 rounded-xl p-5 space-y-3.5">
            <div className="flex items-center gap-2">
              <Monitor className="w-4 h-4 text-blue-700" />
              <h2 className="text-sm font-semibold text-slate-900">Display Preferences</h2>
            </div>

            <div className="grid grid-cols-2 gap-3 text-xs">
              <div>
                <label htmlFor="set-page-size" className="block font-medium text-slate-700 mb-1">
                  Default Table Page Size
                </label>
                <select
                  id="set-page-size"
                  value={uiPrefs.defaultPageSize}
                  onChange={(e) =>
                    setUiPrefs((p) => ({ ...p, defaultPageSize: Number(e.target.value) || 25 }))
                  }
                  className="w-full px-3 py-1.5 text-sm font-mono border border-slate-300 rounded-lg bg-white"
                >
                  <option value={10}>10 rows</option>
                  <option value={25}>25 rows</option>
                  <option value={50}>50 rows</option>
                </select>
              </div>
              <div>
                <label htmlFor="set-density" className="block font-medium text-slate-700 mb-1">
                  Table Row Density
                </label>
                <select
                  id="set-density"
                  value={uiPrefs.tableDensity}
                  onChange={(e) => setUiPrefs((p) => ({ ...p, tableDensity: e.target.value }))}
                  className="w-full px-3 py-1.5 text-sm border border-slate-300 rounded-lg bg-white"
                >
                  <option value="comfortable">Comfortable</option>
                  <option value="compact">Compact</option>
                </select>
              </div>
            </div>
          </section>
        </div>
      </div>
    </form>
  );
};
