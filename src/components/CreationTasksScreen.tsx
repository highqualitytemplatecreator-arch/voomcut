import {useMemo, useState} from 'react';
import {
  CheckCircle2,
  ChevronLeft,
  DollarSign,
  Film,
  ListChecks,
  RefreshCw,
  Sparkles,
} from 'lucide-react';
import type {TaskFilterCategory, VoomcutTask} from '../types/editor';

const TASK_FILTERS: readonly TaskFilterCategory[] = [
  'All',
  'Monetized',
  'Free',
  'AI effects',
];

interface CreationTasksScreenProps {
  rewardsUsd30d: number;
  tasks: VoomcutTask[];
  isLoading: boolean;
  onBack: () => void;
  onRefreshTasks: () => Promise<void>;
  onStartTaskProject: (task: VoomcutTask) => void;
}

export function CreationTasksScreen({
  rewardsUsd30d,
  tasks,
  isLoading,
  onBack,
  onRefreshTasks,
  onStartTaskProject,
}: CreationTasksScreenProps) {
  const [filter, setFilter] = useState<TaskFilterCategory>('All');
  const [refreshing, setRefreshing] = useState(false);

  const filteredTasks = useMemo(() => {
    if (filter === 'All') return tasks;
    return tasks.filter((t) => t.category === filter);
  }, [tasks, filter]);

  const ongoingCount = tasks.filter((t) => t.status === 'Ongoing').length;
  const completedCount = tasks.filter((t) => t.status === 'Completed').length;

  const handleRefresh = async () => {
    setRefreshing(true);
    try {
      await onRefreshTasks();
    } finally {
      setRefreshing(false);
    }
  };

  return (
    <div className="fixed inset-0 z-40 bg-white text-[#831843] flex flex-col pt-[env(safe-area-inset-top,0px)] pb-[env(safe-area-inset-bottom,0px)]">
      {/* Top Bar */}
      <header className="shrink-0 h-12 border-b border-[#FBCFE8] bg-white/95 backdrop-blur-md px-3 sm:px-6 flex items-center justify-between">
        <button
          type="button"
          onClick={onBack}
          aria-label="Back to Profile"
          className="w-9 h-9 rounded-xl flex items-center justify-center text-[#9D174D] hover:text-[#831843] hover:bg-[#FFF5FA] cursor-pointer touch-manipulation"
        >
          <ChevronLeft className="w-5 h-5" />
        </button>

        <h1 className="text-sm sm:text-base font-semibold text-[#831843] truncate px-2">
          Creation tasks
        </h1>

        <button
          type="button"
          onClick={() => void handleRefresh()}
          disabled={refreshing}
          aria-label="Refresh creation tasks"
          className="w-9 h-9 rounded-xl flex items-center justify-center text-[#9D174D] hover:text-[#831843] hover:bg-[#FFF5FA] cursor-pointer touch-manipulation disabled:opacity-50"
        >
          <RefreshCw
            className={`w-4 h-4 ${refreshing ? 'animate-spin text-[#FF2E93]' : ''}`}
          />
        </button>
      </header>

      {/* Main Content */}
      <div className="flex-1 min-h-0 overflow-y-auto voomcut-scroll">
        <div className="max-w-3xl mx-auto px-4 sm:px-6 py-4 space-y-4 pb-10">
          {/* Top 2-Column Summary Cards: Balance & Tasks */}
          <section className="grid grid-cols-2 gap-2.5">
            <div className="rounded-2xl bg-[#FFF5FA] border border-[#FBCFE8] p-3 space-y-1">
              <div className="flex items-center justify-between text-xs text-[#9D174D]">
                <span>Balance</span>
                <DollarSign className="w-4 h-4 text-[#FF2E93]" />
              </div>
              <div className="font-mono-tabular text-xl font-bold voomcut-gradient-text">
                ${rewardsUsd30d.toFixed(2)}
              </div>
              <div className="text-[11px] text-[#9D174D]">
                30 days creator rewards
              </div>
            </div>

            <div className="rounded-2xl bg-[#FFF5FA] border border-[#FBCFE8] p-3 space-y-1">
              <div className="flex items-center justify-between text-xs text-[#9D174D]">
                <span>Tasks</span>
                <ListChecks className="w-4 h-4 text-[#DB2777]" />
              </div>
              <div className="font-mono-tabular text-xl font-bold text-[#831843]">
                {ongoingCount}
                <span className="text-xs font-normal text-[#9D174D]">
                  {' '}
                  / {completedCount} done
                </span>
              </div>
              <div className="text-[11px] text-[#9D174D]">
                Active / completed
              </div>
            </div>
          </section>

          {/* Filter Buttons */}
          <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-0.5">
            {TASK_FILTERS.map((cat) => {
              const active = filter === cat;
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setFilter(cat)}
                  className={`px-3.5 py-2 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer touch-manipulation ${
                    active
                      ? 'voomcut-gradient text-white shadow-sm'
                      : 'bg-[#FFF5FA] border border-[#FBCFE8] text-[#9D174D] hover:text-[#831843]'
                  }`}
                >
                  {cat}
                </button>
              );
            })}
          </div>

          {/* Task List from voomcut_tasks */}
          {isLoading ? (
            <div className="space-y-3">
              {[1, 2, 3].map((idx) => (
                <div
                  key={idx}
                  className="h-24 rounded-2xl bg-[#FFF5FA] border border-[#FBCFE8] animate-pulse"
                />
              ))}
            </div>
          ) : filteredTasks.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-[#F9A8D4] bg-[#FFF5FA] p-6 text-center space-y-3">
              <div className="w-11 h-11 rounded-xl bg-white border border-[#FBCFE8] mx-auto flex items-center justify-center text-[#FF2E93]">
                <Sparkles className="w-5 h-5" />
              </div>
              <div className="space-y-1">
                <h2 className="text-sm sm:text-base font-semibold text-[#831843]">
                  No active creation tasks yet
                </h2>
                <p className="text-xs text-[#9D174D] max-w-sm mx-auto">
                  {filter === 'All'
                    ? 'New creator campaigns and reward challenges published in Voomcut will appear here.'
                    : `No tasks found under ${filter} right now.`}
                </p>
              </div>
              <button
                type="button"
                onClick={() => void handleRefresh()}
                className="px-4 py-2 rounded-xl bg-white border border-[#F9A8D4] text-xs font-semibold text-[#831843] cursor-pointer"
              >
                Check for new tasks
              </button>
            </div>
          ) : (
            <div className="space-y-3">
              {filteredTasks.map((task) => (
                <article
                  key={task.id}
                  className="rounded-2xl bg-[#FFF5FA] border border-[#FBCFE8] p-3.5 flex items-center gap-3.5"
                >
                  <div className="w-20 h-20 rounded-xl bg-white overflow-hidden shrink-0 border border-[#FBCFE8]">
                    {task.thumbnailUrl ? (
                      <img
                        src={task.thumbnailUrl}
                        alt={task.title}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center text-[#FF2E93]">
                        <Film className="w-6 h-6" />
                      </div>
                    )}
                  </div>

                  <div className="min-w-0 flex-1 space-y-1.5">
                    <div className="flex items-center gap-2">
                      <span
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-semibold ${
                          task.status === 'Ongoing'
                            ? 'bg-[#FFE4F1] text-[#DB2777]'
                            : 'bg-white border border-[#FBCFE8] text-[#831843]'
                        }`}
                      >
                        {task.status === 'Completed' && (
                          <CheckCircle2 className="w-3 h-3 text-[#FF2E93]" />
                        )}
                        <span>{task.status}</span>
                      </span>
                      <span className="text-[11px] text-[#9D174D]">
                        {task.category}
                      </span>
                    </div>

                    <h2 className="text-sm font-semibold text-[#831843] truncate">
                      {task.title}
                    </h2>

                    <div className="flex items-center justify-between gap-2 pt-0.5">
                      <span className="font-mono-tabular text-xs font-semibold text-[#DB2777]">
                        Share ${task.rewardUsd.toFixed(0)}
                      </span>
                      <button
                        type="button"
                        onClick={() => onStartTaskProject(task)}
                        className="voomcut-gradient text-white text-xs font-semibold px-3.5 py-1.5 rounded-lg cursor-pointer touch-manipulation"
                      >
                        Join task
                      </button>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
