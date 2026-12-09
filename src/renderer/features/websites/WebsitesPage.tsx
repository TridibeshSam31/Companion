import React, { useState } from 'react';
import { Ban, Globe, Plus, RotateCcw, Shield, Trash2 } from 'lucide-react';
import { ACTIVITY_CATEGORIES, formatDurationSeconds } from '@shared/categories';
import type { ActivityCategory } from '@shared/types';
import { useCompanionState } from '@renderer/app/CompanionStateContext';
import { Card, CardHeader } from '@renderer/components/Card';
import { CategoryBadge } from '@renderer/components/Badge';
import { EmptyStatePanel } from '@renderer/components/StatusViews';

function formatVisitedTime(iso: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

const SOURCE_LABELS: Record<string, string> = {
  user_override: 'User override',
  user_rule: 'Custom rule',
  default_rule: 'Suggested default',
  unknown: 'Uncertain',
};

export const WebsitesPage: React.FC = () => {
  const {
    activityData,
    setClassification,
    resetClassification,
    upsertDomainRule,
    deleteDomainRule,
  } = useCompanionState();

  const [pattern, setPattern] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [category, setCategory] = useState<ActivityCategory>('learning');
  const [isEnabled, setIsEnabled] = useState(true);
  const [ruleError, setRuleError] = useState<string | null>(null);

  const handleRuleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = pattern.trim().toLowerCase();
    if (!clean) {
      setRuleError('Enter a domain or wildcard pattern (e.g., github.com or *.google.com).');
      return;
    }
    setRuleError(null);
    try {
      await upsertDomainRule({
        domainPattern: clean,
        displayName: displayName.trim() || undefined,
        category,
        isEnabled,
      });
      setPattern('');
      setDisplayName('');
    } catch (err) {
      setRuleError(err instanceof Error ? err.message : 'Invalid domain rule');
    }
  };

  return (
    <div className="space-y-5">
      {/* Detected Websites Table */}
      <Card>
        <CardHeader
          title="Website Activity & Classification"
          subtitle="Normalized domains observed inside focused browser tabs. Override any category or exclude domains anytime."
        />

        {activityData.websites.length === 0 ? (
          <EmptyStatePanel
            title="No website activity recorded yet"
            description="Connect the Chrome extension and browse in a focused non-incognito tab while tracking is active to see domain breakdown."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-white/10 text-xs uppercase tracking-wider text-slate-400">
                  <th className="py-2.5 pr-4 font-medium">Domain</th>
                  <th className="py-2.5 pr-4 font-medium">Category</th>
                  <th className="py-2.5 pr-4 font-medium">Rule Source</th>
                  <th className="py-2.5 pr-4 font-medium">Duration</th>
                  <th className="py-2.5 pr-4 font-medium">Sessions</th>
                  <th className="py-2.5 pr-4 font-medium">Last Visited</th>
                  <th className="py-2.5 pr-4 font-medium">Goal</th>
                  <th className="py-2.5 font-medium">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {activityData.websites.map((site) => (
                  <tr key={site.domain} className="hover:bg-surface-800/40">
                    <td className="py-2.5 pr-4">
                      <div className="flex items-center gap-2">
                        <Globe className="h-4 w-4 shrink-0 text-orange-400" aria-hidden="true" />
                        <div>
                          <div className="font-medium text-white">{site.displayName}</div>
                          <div className="font-mono text-[11px] text-slate-400">
                            {site.domain}
                          </div>
                        </div>
                      </div>
                    </td>
                    <td className="py-2.5 pr-4">
                      <select
                        aria-label={`Category for ${site.domain}`}
                        value={site.category}
                        onChange={(e) =>
                          void setClassification({
                            targetType: 'domain',
                            targetIdentifier: site.domain,
                            category: e.target.value as ActivityCategory,
                          })
                        }
                        className="rounded-xl border border-white/10 bg-surface-900 px-2.5 py-1 text-xs text-slate-100 focus:border-orange-400 focus:outline-none"
                      >
                        {ACTIVITY_CATEGORIES.map((cat) => (
                          <option key={cat.id} value={cat.id}>
                            {cat.label}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="py-2.5 pr-4 text-xs text-slate-300">
                      {SOURCE_LABELS[site.classificationSource] ?? site.classificationSource}
                    </td>
                    <td className="whitespace-nowrap py-2.5 pr-4 font-mono text-xs text-orange-200">
                      {formatDurationSeconds(site.totalSeconds)}
                    </td>
                    <td className="py-2.5 pr-4 font-mono text-xs text-slate-300">
                      {site.sessionsCount}
                    </td>
                    <td className="whitespace-nowrap py-2.5 pr-4 font-mono text-xs text-slate-300">
                      {formatVisitedTime(site.lastVisitedAt)}
                    </td>
                    <td className="py-2.5 pr-4 text-xs text-slate-300">
                      {site.associatedGoalTitle ?? '—'}
                    </td>
                    <td className="py-2.5">
                      <div className="flex items-center gap-1.5">
                        {site.classificationSource === 'user_override' && (
                          <button
                            type="button"
                            onClick={() =>
                              void resetClassification('domain', site.domain)
                            }
                            aria-label={`Reset classification for ${site.domain}`}
                            title="Reset override"
                            className="rounded-lg border border-white/10 bg-surface-900 p-1.5 text-slate-300 hover:border-orange-500/35 hover:text-white"
                          >
                            <RotateCcw className="h-3.5 w-3.5" />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() =>
                            void upsertDomainRule({
                              domainPattern: site.domain,
                              displayName: site.displayName,
                              category: site.category,
                              isEnabled: false,
                            })
                          }
                          aria-label={`Exclude domain ${site.domain}`}
                          title="Exclude domain from tracking"
                          className="rounded-lg border border-white/10 bg-surface-900 p-1.5 text-slate-300 hover:border-rose-500/40 hover:text-rose-300"
                        >
                          <Ban className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {/* Custom Domain Rules & Exclusions */}
      <Card>
        <CardHeader
          title="Custom Domain Rules & Exclusions"
          subtitle="Define explicit classification rules or disable tracking for sensitive domains."
          rightSlot={<Shield className="h-4 w-4 text-emerald-400" />}
        />

        <form
          onSubmit={(e) => void handleRuleSubmit(e)}
          className="mb-4 grid grid-cols-1 gap-3 rounded-2xl border border-white/10 bg-surface-950/75 p-4 md:grid-cols-12"
        >
          <div className="md:col-span-4">
            <label
              htmlFor="rule-domain-pattern"
              className="mb-1 block text-xs text-slate-400"
            >
              Domain or Wildcard Pattern
            </label>
            <input
              id="rule-domain-pattern"
              type="text"
              value={pattern}
              onChange={(e) => setPattern(e.target.value)}
              placeholder="e.g. github.com or *.google.com"
              className="w-full rounded-xl border border-white/10 bg-surface-900 px-3 py-2 font-mono text-xs text-white placeholder-slate-500 focus:border-orange-400 focus:outline-none"
            />
          </div>
          <div className="md:col-span-3">
            <label
              htmlFor="rule-display-name"
              className="mb-1 block text-xs text-slate-400"
            >
              Display Name (optional)
            </label>
            <input
              id="rule-display-name"
              type="text"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              placeholder="e.g. GitHub"
              className="w-full rounded-xl border border-white/10 bg-surface-900 px-3 py-2 text-xs text-white placeholder-slate-500 focus:border-orange-400 focus:outline-none"
            />
          </div>
          <div className="md:col-span-2">
            <label
              htmlFor="rule-category"
              className="mb-1 block text-xs text-slate-400"
            >
              Category
            </label>
            <select
              id="rule-category"
              value={category}
              onChange={(e) => setCategory(e.target.value as ActivityCategory)}
              className="w-full rounded-xl border border-white/10 bg-surface-900 px-2.5 py-2 text-xs text-white focus:border-orange-400 focus:outline-none"
            >
              {ACTIVITY_CATEGORIES.map((cat) => (
                <option key={cat.id} value={cat.id}>
                  {cat.label}
                </option>
              ))}
            </select>
          </div>
          <div className="flex items-end gap-2 md:col-span-3">
            <label className="flex cursor-pointer items-center gap-1.5 pb-2 text-xs text-slate-300">
              <input
                type="checkbox"
                checked={isEnabled}
                onChange={(e) => setIsEnabled(e.target.checked)}
                className="accent-orange-500"
              />
              Track domain
            </label>
            <button
              type="submit"
              className="ml-auto inline-flex items-center gap-1.5 rounded-xl bg-orange-500 px-3.5 py-2 text-xs font-semibold text-slate-950 hover:bg-orange-400"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              Save Rule
            </button>
          </div>
          {ruleError && (
            <p className="text-xs text-rose-300 md:col-span-12">{ruleError}</p>
          )}
        </form>

        {activityData.domainRules.length === 0 ? (
          <p className="text-xs text-slate-400">
            No custom domain rules added yet. Add a rule above or change any domain&apos;s
            category in the table.
          </p>
        ) : (
          <div className="space-y-2">
            {activityData.domainRules.map((rule) => (
              <div
                key={rule.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/5 bg-surface-950/60 px-3.5 py-2.5 text-xs"
              >
                <div className="flex flex-wrap items-center gap-2.5">
                  <span className="font-mono font-semibold text-white">
                    {rule.domainPattern}
                  </span>
                  <span className="text-slate-400">({rule.displayName})</span>
                  <CategoryBadge category={rule.category} />
                  {!rule.isEnabled && (
                    <span className="rounded-full border border-rose-500/35 bg-rose-500/15 px-2 py-0.5 text-[10px] font-semibold text-rose-200">
                      Excluded
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      void upsertDomainRule({
                        domainPattern: rule.domainPattern,
                        displayName: rule.displayName,
                        category: rule.category,
                        isEnabled: !rule.isEnabled,
                      })
                    }
                    className="rounded-lg border border-white/10 bg-surface-900 px-2.5 py-1 text-[11px] text-slate-200 hover:border-orange-500/35"
                  >
                    {rule.isEnabled ? 'Exclude' : 'Re-enable'}
                  </button>
                  <button
                    type="button"
                    onClick={() => void deleteDomainRule(rule.domainPattern)}
                    aria-label={`Delete rule ${rule.domainPattern}`}
                    className="rounded-lg border border-white/10 bg-surface-900 p-1.5 text-slate-400 hover:text-rose-300"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
};
