import React from 'react';
import { AppWindow } from 'lucide-react';
import { ACTIVITY_CATEGORIES, formatMinutes } from '@shared/categories';
import type { ActivityCategory } from '@shared/types';
import { useCompanionState } from '@renderer/app/CompanionStateContext';
import { Card, CardHeader } from '@renderer/components/Card';
import { CategoryBadge, DemoBadge } from '@renderer/components/Badge';

export const ApplicationsPage: React.FC = () => {
  const { applications, updateApplicationCategory } = useCompanionState();

  return (
    <div className="space-y-5">
      <Card>
        <CardHeader
          title="Demo Applications & Category Rules"
          subtitle="Reassign demo categories below to see Overview and Activity breakdowns update live."
          rightSlot={<DemoBadge label="MOCK APPLICATIONS" />}
        />

        <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2">
          {applications.map((app) => (
            <div
              key={app.id}
              className="flex flex-col justify-between gap-4 rounded-2xl border border-white/10 bg-surface-950/75 p-4"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-start gap-3">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-white/10 bg-surface-900 text-orange-300">
                    <AppWindow className="h-5 w-5" aria-hidden="true" />
                  </div>
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-sm font-semibold text-white">
                        {app.name}
                      </h3>
                      <CategoryBadge category={app.category} />
                    </div>
                    <p className="mt-0.5 font-mono text-[11px] text-slate-400">
                      {app.executable} · {formatMinutes(app.minutesToday)} (
                      {app.sessionsCount} demo sessions)
                    </p>
                  </div>
                </div>
              </div>

              <p className="text-xs text-slate-300">{app.description}</p>

              <div className="flex items-center justify-between gap-3 border-t border-white/5 pt-3">
                <label
                  htmlFor={`app-category-${app.id}`}
                  className="text-xs font-medium text-slate-400"
                >
                  Demo Category
                </label>
                <select
                  id={`app-category-${app.id}`}
                  aria-label={`Category for ${app.name}`}
                  value={app.category}
                  onChange={(e) =>
                    updateApplicationCategory(
                      app.id,
                      e.target.value as ActivityCategory
                    )
                  }
                  className="rounded-xl border border-white/10 bg-surface-900 px-3 py-1.5 text-xs font-medium text-slate-100 focus:border-orange-400 focus:outline-none"
                >
                  {ACTIVITY_CATEGORIES.map((category) => (
                    <option key={category.id} value={category.id}>
                      {category.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
};
