import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Circle,
  Link2,
  Pencil,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import {
  ACTIVITY_CATEGORIES,
  formatDurationSeconds,
  formatMinutes,
} from '@shared/categories';
import type { ActivityCategory, PersistedGoalItem } from '@shared/types';
import { useCompanionState } from '@renderer/app/CompanionStateContext';
import { Card, CardHeader } from '@renderer/components/Card';
import { CategoryBadge } from '@renderer/components/Badge';
import { ProgressBar } from '@renderer/components/ProgressBar';

interface GoalFormState {
  title: string;
  targetMinutes: number;
  category: ActivityCategory;
  notes: string;
}

const DEFAULT_FORM: GoalFormState = {
  title: '',
  targetMinutes: 60,
  category: 'productive',
  notes: '',
};

export const GoalsPage: React.FC = () => {
  const {
    goals,
    activityData,
    addGoal,
    updateGoal,
    deleteGoal,
    toggleGoalCompleted,
    setGoalMappings,
  } = useCompanionState();

  const [newGoalForm, setNewGoalForm] = useState<GoalFormState>(DEFAULT_FORM);
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [editingGoalId, setEditingGoalId] = useState<string | null>(null);
  const [editForm, setEditForm] = useState<GoalFormState>(DEFAULT_FORM);
  const [mappingGoalId, setMappingGoalId] = useState<string | null>(null);
  const [draftApps, setDraftApps] = useState<string[]>([]);
  const [draftDomains, setDraftDomains] = useState<string[]>([]);

  const goalOwnerByApp = useMemo(() => {
    const map = new Map<string, PersistedGoalItem>();
    for (const g of goals) {
      for (const appId of g.mappedApplications) {
        map.set(appId, g);
      }
    }
    return map;
  }, [goals]);

  const goalOwnerByDomain = useMemo(() => {
    const map = new Map<string, PersistedGoalItem>();
    for (const g of goals) {
      for (const domain of g.mappedDomains) {
        map.set(domain, g);
      }
    }
    return map;
  }, [goals]);

  const handleCreateSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!newGoalForm.title.trim()) {
      return;
    }
    await addGoal({
      title: newGoalForm.title.trim(),
      targetMinutes: newGoalForm.targetMinutes,
      category: newGoalForm.category,
      notes: newGoalForm.notes.trim() || undefined,
    });
    setNewGoalForm(DEFAULT_FORM);
    setShowCreateForm(false);
  };

  const startEditing = (goal: PersistedGoalItem) => {
    setEditingGoalId(goal.id);
    setEditForm({
      title: goal.title,
      targetMinutes: goal.targetMinutes,
      category: goal.category,
      notes: goal.notes ?? '',
    });
  };

  const handleEditSubmit = async (event: React.FormEvent, goalId: string) => {
    event.preventDefault();
    if (!editForm.title.trim()) {
      return;
    }
    await updateGoal({
      id: goalId,
      title: editForm.title.trim(),
      targetMinutes: editForm.targetMinutes,
      category: editForm.category,
      notes: editForm.notes.trim() || undefined,
    });
    setEditingGoalId(null);
  };

  const openMappingEditor = (goal: PersistedGoalItem) => {
    if (mappingGoalId === goal.id) {
      setMappingGoalId(null);
      return;
    }
    setMappingGoalId(goal.id);
    setDraftApps(goal.mappedApplications);
    setDraftDomains(goal.mappedDomains);
  };

  const toggleDraftApp = (appId: string) => {
    setDraftApps((prev) =>
      prev.includes(appId) ? prev.filter((id) => id !== appId) : [...prev, appId],
    );
  };

  const toggleDraftDomain = (domain: string) => {
    setDraftDomains((prev) =>
      prev.includes(domain)
        ? prev.filter((d) => d !== domain)
        : [...prev, domain],
    );
  };

  const handleSaveMappings = async (goalId: string) => {
    await setGoalMappings({
      goalId,
      mappedApplications: draftApps,
      mappedDomains: draftDomains,
    });
    setMappingGoalId(null);
  };

  const completedCount = goals.filter((goal) => goal.completed).length;

  return (
    <div className="space-y-5">
      <Card>
        <CardHeader
          title="Daily Goals & Explicit Activity Mapping"
          subtitle="Persisted in SQLite. Map specific applications or website domains to track goal progress without double-counting."
          rightSlot={
            <button
              type="button"
              onClick={() => setShowCreateForm((prev) => !prev)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-orange-500 to-amber-500 px-3.5 py-2 text-xs font-semibold text-slate-950 shadow-sm transition hover:brightness-110 focus:outline-none focus:ring-2 focus:ring-orange-300"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              New Goal
            </button>
          }
        />

        <div className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/5 bg-surface-950/60 px-4 py-2.5 text-xs text-slate-300">
          <span>
            <strong className="text-white">{completedCount}</strong> of{' '}
            <strong className="text-white">{goals.length}</strong> goals completed
          </span>
          <span className="text-slate-400">
            Exclusive mapping: each app or domain counts toward at most one goal;
            unclassified (&ldquo;Unknown&rdquo;) time is excluded.
          </span>
        </div>

        {showCreateForm && (
          <form
            onSubmit={(e) => void handleCreateSubmit(e)}
            className="mb-5 space-y-3 rounded-2xl border border-orange-500/30 bg-surface-950/85 p-4"
            aria-label="Create new goal"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-white">Create Goal</h3>
              <button
                type="button"
                onClick={() => setShowCreateForm(false)}
                aria-label="Cancel new goal"
                className="rounded-lg p-1 text-slate-400 hover:bg-surface-800 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 gap-3 md:grid-cols-12">
              <div className="md:col-span-6">
                <label
                  htmlFor="new-goal-title"
                  className="mb-1 block text-xs font-medium text-slate-300"
                >
                  Goal Title
                </label>
                <input
                  id="new-goal-title"
                  type="text"
                  required
                  value={newGoalForm.title}
                  onChange={(e) =>
                    setNewGoalForm((prev) => ({ ...prev, title: e.target.value }))
                  }
                  placeholder="e.g., Learn System Design"
                  className="w-full rounded-xl border border-white/10 bg-surface-900 px-3 py-2 text-sm text-white placeholder-slate-500 focus:border-orange-400 focus:outline-none"
                />
              </div>

              <div className="md:col-span-3">
                <label
                  htmlFor="new-goal-target"
                  className="mb-1 block text-xs font-medium text-slate-300"
                >
                  Target Minutes
                </label>
                <input
                  id="new-goal-target"
                  type="number"
                  min={5}
                  max={720}
                  step={5}
                  required
                  value={newGoalForm.targetMinutes}
                  onChange={(e) =>
                    setNewGoalForm((prev) => ({
                      ...prev,
                      targetMinutes: Number(e.target.value) || 30,
                    }))
                  }
                  className="w-full rounded-xl border border-white/10 bg-surface-900 px-3 py-2 font-mono text-sm text-white focus:border-orange-400 focus:outline-none"
                />
              </div>

              <div className="md:col-span-3">
                <label
                  htmlFor="new-goal-category"
                  className="mb-1 block text-xs font-medium text-slate-300"
                >
                  Category
                </label>
                <select
                  id="new-goal-category"
                  value={newGoalForm.category}
                  onChange={(e) =>
                    setNewGoalForm((prev) => ({
                      ...prev,
                      category: e.target.value as ActivityCategory,
                    }))
                  }
                  className="w-full rounded-xl border border-white/10 bg-surface-900 px-3 py-2 text-sm text-white focus:border-orange-400 focus:outline-none"
                >
                  {ACTIVITY_CATEGORIES.map((cat) => (
                    <option key={cat.id} value={cat.id}>
                      {cat.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label
                htmlFor="new-goal-notes"
                className="mb-1 block text-xs font-medium text-slate-300"
              >
                Notes (optional)
              </label>
              <input
                id="new-goal-notes"
                type="text"
                value={newGoalForm.notes}
                onChange={(e) =>
                  setNewGoalForm((prev) => ({ ...prev, notes: e.target.value }))
                }
                placeholder="Optional focus intention..."
                className="w-full rounded-xl border border-white/10 bg-surface-900 px-3 py-2 text-sm text-white placeholder-slate-500 focus:border-orange-400 focus:outline-none"
              />
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowCreateForm(false)}
                className="rounded-xl border border-white/10 bg-surface-800 px-3.5 py-2 text-xs font-medium text-slate-300 hover:bg-surface-700"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="rounded-xl bg-orange-500 px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-orange-400"
              >
                Create Goal
              </button>
            </div>
          </form>
        )}

        {goals.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-white/15 bg-surface-950/50 p-8 text-center">
            <p className="text-sm font-medium text-slate-300">No goals created yet.</p>
            <p className="mt-1 text-xs text-slate-500">
              Click &ldquo;New Goal&rdquo; above and explicitly associate apps or
              domains to measure progress from your recorded activity.
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {goals.map((goal) => {
              const isEditing = editingGoalId === goal.id;
              const isMapping = mappingGoalId === goal.id;

              if (isEditing) {
                return (
                  <form
                    key={goal.id}
                    onSubmit={(e) => void handleEditSubmit(e, goal.id)}
                    aria-label={`Edit goal ${goal.title}`}
                    className="space-y-3 rounded-2xl border border-orange-500/35 bg-surface-950/90 p-4"
                  >
                    <div className="grid grid-cols-1 gap-3 md:grid-cols-12">
                      <div className="md:col-span-6">
                        <label
                          htmlFor={`edit-title-${goal.id}`}
                          className="mb-1 block text-xs text-slate-400"
                        >
                          Title
                        </label>
                        <input
                          id={`edit-title-${goal.id}`}
                          type="text"
                          required
                          value={editForm.title}
                          onChange={(e) =>
                            setEditForm((prev) => ({
                              ...prev,
                              title: e.target.value,
                            }))
                          }
                          className="w-full rounded-xl border border-white/10 bg-surface-900 px-3 py-1.5 text-sm text-white focus:border-orange-400 focus:outline-none"
                        />
                      </div>
                      <div className="md:col-span-3">
                        <label
                          htmlFor={`edit-target-${goal.id}`}
                          className="mb-1 block text-xs text-slate-400"
                        >
                          Target (min)
                        </label>
                        <input
                          id={`edit-target-${goal.id}`}
                          type="number"
                          min={5}
                          max={720}
                          value={editForm.targetMinutes}
                          onChange={(e) =>
                            setEditForm((prev) => ({
                              ...prev,
                              targetMinutes: Number(e.target.value) || 30,
                            }))
                          }
                          className="w-full rounded-xl border border-white/10 bg-surface-900 px-3 py-1.5 font-mono text-sm text-white focus:border-orange-400 focus:outline-none"
                        />
                      </div>
                      <div className="md:col-span-3">
                        <label
                          htmlFor={`edit-cat-${goal.id}`}
                          className="mb-1 block text-xs text-slate-400"
                        >
                          Category
                        </label>
                        <select
                          id={`edit-cat-${goal.id}`}
                          value={editForm.category}
                          onChange={(e) =>
                            setEditForm((prev) => ({
                              ...prev,
                              category: e.target.value as ActivityCategory,
                            }))
                          }
                          className="w-full rounded-xl border border-white/10 bg-surface-900 px-3 py-1.5 text-sm text-white focus:border-orange-400 focus:outline-none"
                        >
                          {ACTIVITY_CATEGORIES.map((cat) => (
                            <option key={cat.id} value={cat.id}>
                              {cat.label}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

                    <div>
                      <label
                        htmlFor={`edit-notes-${goal.id}`}
                        className="mb-1 block text-xs text-slate-400"
                      >
                        Notes (optional)
                      </label>
                      <input
                        id={`edit-notes-${goal.id}`}
                        type="text"
                        value={editForm.notes}
                        onChange={(e) =>
                          setEditForm((prev) => ({
                            ...prev,
                            notes: e.target.value,
                          }))
                        }
                        placeholder="Optional focus intention..."
                        className="w-full rounded-xl border border-white/10 bg-surface-900 px-3 py-1.5 text-sm text-white placeholder-slate-500 focus:border-orange-400 focus:outline-none"
                      />
                    </div>

                    <div className="flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setEditingGoalId(null)}
                        className="rounded-xl border border-white/10 bg-surface-800 px-3 py-1.5 text-xs text-slate-300"
                      >
                        Cancel
                      </button>
                      <button
                        type="submit"
                        className="rounded-xl bg-orange-500 px-3.5 py-1.5 text-xs font-semibold text-slate-950"
                      >
                        Save Changes
                      </button>
                    </div>
                  </form>
                );
              }

              const targetSeconds = Math.max(60, goal.targetMinutes * 60);

              return (
                <div
                  key={goal.id}
                  className="rounded-2xl border border-white/10 bg-surface-950/70 p-4 transition hover:border-white/15"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="flex items-start gap-3">
                      <button
                        type="button"
                        onClick={() => void toggleGoalCompleted(goal.id)}
                        aria-label={
                          goal.completed
                            ? `Mark "${goal.title}" incomplete`
                            : `Mark "${goal.title}" completed`
                        }
                        className="mt-0.5 rounded-full text-slate-400 transition hover:text-orange-300 focus:outline-none focus:ring-2 focus:ring-orange-400/60"
                      >
                        {goal.completed ? (
                          <CheckCircle2 className="h-5 w-5 text-emerald-400" />
                        ) : (
                          <Circle className="h-5 w-5" />
                        )}
                      </button>
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span
                            className={`text-sm font-semibold ${
                              goal.completed
                                ? 'text-emerald-300 line-through decoration-emerald-400/60'
                                : 'text-white'
                            }`}
                          >
                            {goal.title}
                          </span>
                          <CategoryBadge category={goal.category} />
                        </div>
                        {goal.notes && (
                          <p className="mt-0.5 text-xs text-slate-400">
                            {goal.notes}
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => openMappingEditor(goal)}
                        className="inline-flex items-center gap-1 rounded-lg border border-white/10 bg-surface-900 px-2.5 py-1 text-[11px] font-medium text-slate-200 transition hover:border-orange-500/35 hover:text-orange-200"
                      >
                        <Link2 className="h-3 w-3" aria-hidden="true" />
                        Map Apps &amp; Domains
                      </button>
                      <button
                        type="button"
                        onClick={() => startEditing(goal)}
                        aria-label={`Edit goal ${goal.title}`}
                        className="rounded-lg border border-white/10 bg-surface-900 p-1.5 text-slate-400 transition hover:text-white"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => void deleteGoal(goal.id)}
                        aria-label={`Delete goal ${goal.title}`}
                        className="rounded-lg border border-white/10 bg-surface-900 p-1.5 text-slate-400 transition hover:border-rose-500/40 hover:text-rose-300"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>

                  {/* Mapped badges */}
                  <div className="mt-2.5 flex flex-wrap items-center gap-1.5 text-[11px]">
                    {goal.mappedApplications.length === 0 &&
                    goal.mappedDomains.length === 0 ? (
                      <span className="text-slate-500">
                        No applications or domains mapped yet.
                      </span>
                    ) : (
                      <>
                        {goal.mappedApplications.map((appId) => (
                          <span
                            key={`app-${appId}`}
                            className="rounded-md border border-white/10 bg-surface-900 px-2 py-0.5 font-mono text-slate-300"
                          >
                            app:{appId}
                          </span>
                        ))}
                        {goal.mappedDomains.map((domain) => (
                          <span
                            key={`dom-${domain}`}
                            className="rounded-md border border-orange-500/25 bg-orange-500/10 px-2 py-0.5 font-mono text-orange-200"
                          >
                            {domain}
                          </span>
                        ))}
                      </>
                    )}
                  </div>

                  {/* Progress bar backed by SQLite trackedSecondsToday */}
                  <div className="mt-3 flex items-center gap-3">
                    <div className="flex-1">
                      <ProgressBar
                        value={goal.trackedSecondsToday}
                        max={targetSeconds}
                        barClassName={
                          goal.completed
                            ? 'bg-emerald-400'
                            : 'bg-gradient-to-r from-orange-500 to-amber-400'
                        }
                        ariaLabel={`${goal.title} progress`}
                      />
                    </div>
                    <span className="w-36 text-right font-mono text-xs text-slate-300">
                      {formatDurationSeconds(goal.trackedSecondsToday)} /{' '}
                      {formatMinutes(goal.targetMinutes)}
                    </span>
                  </div>

                  {/* Explicit Mapping Drawer */}
                  {isMapping && (
                    <div className="mt-4 space-y-3 rounded-xl border border-orange-500/25 bg-surface-900/90 p-3.5">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-semibold text-white">
                          Associate Applications &amp; Domains with &ldquo;{goal.title}&rdquo;
                        </span>
                        <button
                          type="button"
                          onClick={() => setMappingGoalId(null)}
                          className="text-xs text-slate-400 hover:text-white"
                        >
                          Close
                        </button>
                      </div>

                      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                        <div>
                          <div className="mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                            Applications
                          </div>
                          {activityData.applications.length === 0 ? (
                            <p className="text-xs text-slate-500">
                              No detected applications recorded yet.
                            </p>
                          ) : (
                            <div className="max-h-40 space-y-1.5 overflow-y-auto pr-1">
                              {activityData.applications.map((app) => {
                                const checked = draftApps.includes(app.id);
                                const owner = goalOwnerByApp.get(app.id);
                                const ownedElsewhere =
                                  owner && owner.id !== goal.id;
                                return (
                                  <label
                                    key={app.id}
                                    className="flex items-start justify-between gap-2 rounded-lg border border-white/5 bg-surface-950/70 px-2.5 py-1.5 text-xs"
                                  >
                                    <span className="flex items-center gap-2 text-slate-200">
                                      <input
                                        type="checkbox"
                                        checked={checked}
                                        onChange={() => toggleDraftApp(app.id)}
                                        className="accent-orange-500"
                                      />
                                      <span>{app.displayName}</span>
                                    </span>
                                    <span className="text-[10px] text-slate-400">
                                      {app.category === 'unknown'
                                        ? 'Unknown (excluded)'
                                        : ownedElsewhere
                                          ? `On "${owner.title}"`
                                          : app.category}
                                    </span>
                                  </label>
                                );
                              })}
                            </div>
                          )}
                        </div>

                        <div>
                          <div className="mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                            Website Domains
                          </div>
                          {activityData.websites.length === 0 ? (
                            <p className="text-xs text-slate-500">
                              No website domains recorded yet.
                            </p>
                          ) : (
                            <div className="max-h-40 space-y-1.5 overflow-y-auto pr-1">
                              {activityData.websites.map((site) => {
                                const checked = draftDomains.includes(site.domain);
                                const owner = goalOwnerByDomain.get(site.domain);
                                const ownedElsewhere =
                                  owner && owner.id !== goal.id;
                                return (
                                  <label
                                    key={site.domain}
                                    className="flex items-start justify-between gap-2 rounded-lg border border-white/5 bg-surface-950/70 px-2.5 py-1.5 text-xs"
                                  >
                                    <span className="flex items-center gap-2 font-mono text-slate-200">
                                      <input
                                        type="checkbox"
                                        checked={checked}
                                        onChange={() =>
                                          toggleDraftDomain(site.domain)
                                        }
                                        className="accent-orange-500"
                                      />
                                      <span>{site.domain}</span>
                                    </span>
                                    <span className="text-[10px] text-slate-400">
                                      {site.category === 'unknown'
                                        ? 'Unknown (excluded)'
                                        : ownedElsewhere
                                          ? `On "${owner.title}"`
                                          : site.category}
                                    </span>
                                  </label>
                                );
                              })}
                            </div>
                          )}
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/5 pt-2.5">
                        <span className="inline-flex items-center gap-1.5 text-[11px] text-slate-400">
                          <AlertCircle className="h-3.5 w-3.5 text-amber-400" />
                          Classify &ldquo;Unknown&rdquo; entries in Applications or
                          Websites before expecting goal credit.
                        </span>
                        <button
                          type="button"
                          onClick={() => void handleSaveMappings(goal.id)}
                          className="rounded-lg bg-orange-500 px-3 py-1.5 text-xs font-semibold text-slate-950 hover:bg-orange-400"
                        >
                          Save Mappings
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </Card>
    </div>
  );
};
