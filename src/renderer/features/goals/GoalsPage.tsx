import React, { useState } from 'react';
import { CheckCircle2, Circle, Pencil, Plus, Trash2, X } from 'lucide-react';
import { ACTIVITY_CATEGORIES, formatMinutes } from '@shared/categories';
import type { ActivityCategory, GoalItem } from '@shared/types';
import { useCompanionState } from '@renderer/app/CompanionStateContext';
import { Card, CardHeader } from '@renderer/components/Card';
import { CategoryBadge, DemoBadge } from '@renderer/components/Badge';
import { ProgressBar } from '@renderer/components/ProgressBar';

interface GoalFormState {
  title: string;
  targetMinutes: number;
  completedMinutes: number;
  category: ActivityCategory;
  notes: string;
}

const DEFAULT_FORM: GoalFormState = {
  title: '',
  targetMinutes: 60,
  completedMinutes: 0,
  category: 'productive',
  notes: '',
};

export const GoalsPage: React.FC = () => {
  const { goals, addGoal, updateGoal, deleteGoal, toggleGoalCompleted } =
    useCompanionState();

  const [newGoalForm, setNewGoalForm] = useState<GoalFormState>(DEFAULT_FORM);
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [editingGoalId, setEditingGoalId] = useState<string | null>(null);
  const [editForm, setEditForm] = useState<GoalFormState>(DEFAULT_FORM);

  const handleCreateSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    if (!newGoalForm.title.trim()) {
      return;
    }
    addGoal({
      title: newGoalForm.title,
      targetMinutes: newGoalForm.targetMinutes,
      category: newGoalForm.category,
      notes: newGoalForm.notes,
    });
    setNewGoalForm(DEFAULT_FORM);
    setShowCreateForm(false);
  };

  const startEditing = (goal: GoalItem) => {
    setEditingGoalId(goal.id);
    setEditForm({
      title: goal.title,
      targetMinutes: goal.targetMinutes,
      completedMinutes: goal.completedMinutes,
      category: goal.category,
      notes: goal.notes ?? '',
    });
  };

  const handleEditSubmit = (event: React.FormEvent, goalId: string) => {
    event.preventDefault();
    if (!editForm.title.trim()) {
      return;
    }
    updateGoal(goalId, {
      title: editForm.title,
      targetMinutes: editForm.targetMinutes,
      completedMinutes: editForm.completedMinutes,
      category: editForm.category,
      notes: editForm.notes.trim() || undefined,
    });
    setEditingGoalId(null);
  };

  const completedCount = goals.filter((goal) => goal.completed).length;

  return (
    <div className="space-y-5">
      <Card>
        <CardHeader
          title="Daily Goals (In-Memory Demo)"
          subtitle="Create, edit, complete, or remove goals for this session. Persistence arrives in Phase 1."
          rightSlot={
            <div className="flex items-center gap-2">
              <DemoBadge label="IN-MEMORY ONLY" />
              <button
                type="button"
                onClick={() => setShowCreateForm((prev) => !prev)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-orange-500 to-amber-500 px-3.5 py-2 text-xs font-semibold text-slate-950 shadow-sm transition hover:brightness-110 focus:outline-none focus:ring-2 focus:ring-orange-300"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                New Goal
              </button>
            </div>
          }
        />

        <div className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/5 bg-surface-950/60 px-4 py-2.5 text-xs text-slate-300">
          <span>
            <strong className="font-semibold text-white">{completedCount}</strong> of{' '}
            <strong className="font-semibold text-white">{goals.length}</strong> goals
            completed
          </span>
          <span className="text-slate-400">
            Goal-to-application mapping &amp; goal SQLite sync will arrive in Phase 2.
          </span>
        </div>

        {showCreateForm && (
          <form
            onSubmit={handleCreateSubmit}
            aria-label="Create new goal"
            className="mb-5 space-y-3 rounded-2xl border border-orange-500/30 bg-surface-950/90 p-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-orange-200">
                Create Demo Goal
              </h3>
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
                  placeholder="e.g., Study algorithms for 90 minutes"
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

        {/* Goals List */}
        {goals.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-white/15 bg-surface-950/50 p-8 text-center">
            <p className="text-sm font-medium text-slate-300">No demo goals yet.</p>
            <p className="mt-1 text-xs text-slate-500">
              Click &ldquo;New Goal&rdquo; above to add one for this session.
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {goals.map((goal) => {
              const isEditing = editingGoalId === goal.id;
              if (isEditing) {
                return (
                  <form
                    key={goal.id}
                    onSubmit={(e) => handleEditSubmit(e, goal.id)}
                    aria-label={`Edit goal ${goal.title}`}
                    className="space-y-3 rounded-2xl border border-orange-500/35 bg-surface-950/90 p-4"
                  >
                    <div className="grid grid-cols-1 gap-3 md:grid-cols-12">
                      <div className="md:col-span-5">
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
                      <div className="md:col-span-2">
                        <label
                          htmlFor={`edit-completed-${goal.id}`}
                          className="mb-1 block text-xs text-slate-400"
                        >
                          Done (min)
                        </label>
                        <input
                          id={`edit-completed-${goal.id}`}
                          type="number"
                          min={0}
                          max={720}
                          value={editForm.completedMinutes}
                          onChange={(e) =>
                            setEditForm((prev) => ({
                              ...prev,
                              completedMinutes: Number(e.target.value) || 0,
                            }))
                          }
                          className="w-full rounded-xl border border-white/10 bg-surface-900 px-3 py-1.5 font-mono text-sm text-white focus:border-orange-400 focus:outline-none"
                        />
                      </div>
                      <div className="md:col-span-2">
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

              return (
                <div
                  key={goal.id}
                  className="rounded-2xl border border-white/10 bg-surface-950/70 p-4 transition hover:border-white/15"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="flex items-start gap-3">
                      <button
                        type="button"
                        onClick={() => toggleGoalCompleted(goal.id)}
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
                        onClick={() =>
                          updateGoal(goal.id, {
                            completedMinutes: goal.completedMinutes + 15,
                          })
                        }
                        className="rounded-lg border border-white/10 bg-surface-900 px-2.5 py-1 font-mono text-[11px] text-slate-300 transition hover:border-orange-500/35 hover:text-orange-200"
                      >
                        +15m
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
                        onClick={() => deleteGoal(goal.id)}
                        aria-label={`Delete goal ${goal.title}`}
                        className="rounded-lg border border-white/10 bg-surface-900 p-1.5 text-slate-400 transition hover:border-rose-500/40 hover:text-rose-300"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>

                  <div className="mt-3 flex items-center gap-3">
                    <div className="flex-1">
                      <ProgressBar
                        value={goal.completedMinutes}
                        max={goal.targetMinutes}
                        barClassName={
                          goal.completed
                            ? 'bg-emerald-400'
                            : 'bg-gradient-to-r from-orange-500 to-amber-400'
                        }
                        ariaLabel={`${goal.title} progress`}
                      />
                    </div>
                    <span className="w-28 text-right font-mono text-xs text-slate-300">
                      {formatMinutes(goal.completedMinutes)} /{' '}
                      {formatMinutes(goal.targetMinutes)}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </Card>
    </div>
  );
};
