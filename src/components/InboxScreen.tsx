import {useMemo, useState} from 'react';
import {
  Award,
  BellOff,
  CheckCheck,
  ChevronLeft,
  ChevronRight,
  Megaphone,
  Shield,
  TrendingUp,
} from 'lucide-react';
import type {
  CreatorNotification,
  NotificationCategory,
  NotificationChannel,
} from '../types/editor';
import {formatRelativeTime} from '../utils/timecode';

const CATEGORY_FILTERS: {
  id: NotificationCategory;
  label: string;
  icon: typeof TrendingUp;
}[] = [
  {id: 'Growth', label: 'Growth', icon: TrendingUp},
  {id: 'Rewards', label: 'Rewards', icon: Award},
  {id: 'Campaigns', label: 'Campaigns', icon: Megaphone},
  {id: 'Account', label: 'Account', icon: Shield},
];

interface InboxScreenProps {
  notifications: CreatorNotification[];
  onBack: () => void;
  onMarkAllRead: () => void;
  onNavigateTarget: (target?: CreatorNotification['targetScreen']) => void;
}

export function InboxScreen({
  notifications,
  onBack,
  onMarkAllRead,
  onNavigateTarget,
}: InboxScreenProps) {
  const [channel, setChannel] = useState<NotificationChannel>('messages');
  const [selectedCategory, setSelectedCategory] = useState<
    NotificationCategory | 'All'
  >('All');

  const messagesUnread = useMemo(
    () =>
      notifications.filter((n) => n.channel === 'messages' && !n.read).length,
    [notifications]
  );
  const interactionsUnread = useMemo(
    () =>
      notifications.filter((n) => n.channel === 'interactions' && !n.read)
        .length,
    [notifications]
  );

  const visibleItems = useMemo(() => {
    return notifications
      .filter((n) => n.channel === channel)
      .filter((n) =>
        selectedCategory === 'All' ? true : n.category === selectedCategory
      )
      .sort((a, b) => b.createdAt - a.createdAt);
  }, [notifications, channel, selectedCategory]);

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
          Inbox
        </h1>

        <button
          type="button"
          onClick={onMarkAllRead}
          aria-label="Mark all notifications read"
          className="w-9 h-9 rounded-xl flex items-center justify-center text-[#9D174D] hover:text-[#831843] hover:bg-[#FFF5FA] cursor-pointer touch-manipulation"
        >
          <CheckCheck className="w-4 h-4" />
        </button>
      </header>

      {/* Main Content */}
      <div className="flex-1 min-h-0 overflow-y-auto voomcut-scroll">
        <div className="max-w-3xl mx-auto px-4 sm:px-6 py-3 space-y-4 pb-10">
          {/* Top Tabs: Creator messages & Interactions */}
          <div className="grid grid-cols-2 border-b border-[#FBCFE8]">
            <button
              type="button"
              onClick={() => setChannel('messages')}
              className={`relative py-3 text-xs sm:text-sm font-semibold flex items-center justify-center gap-1.5 cursor-pointer touch-manipulation ${
                channel === 'messages'
                  ? 'text-[#831843]'
                  : 'text-[#9D174D] hover:text-[#831843]'
              }`}
            >
              <span>Creator messages</span>
              {messagesUnread > 0 && (
                <span className="px-1.5 py-0.5 rounded-full voomcut-gradient text-[10px] font-mono-tabular text-white">
                  {messagesUnread}
                </span>
              )}
              {channel === 'messages' && (
                <span className="absolute inset-x-4 bottom-0 h-0.5 rounded-full voomcut-gradient" />
              )}
            </button>

            <button
              type="button"
              onClick={() => setChannel('interactions')}
              className={`relative py-3 text-xs sm:text-sm font-semibold flex items-center justify-center gap-1.5 cursor-pointer touch-manipulation ${
                channel === 'interactions'
                  ? 'text-[#831843]'
                  : 'text-[#9D174D] hover:text-[#831843]'
              }`}
            >
              <span>Interactions</span>
              {interactionsUnread > 0 && (
                <span className="px-1.5 py-0.5 rounded-full voomcut-gradient text-[10px] font-mono-tabular text-white">
                  {interactionsUnread}
                </span>
              )}
              {channel === 'interactions' && (
                <span className="absolute inset-x-4 bottom-0 h-0.5 rounded-full voomcut-gradient" />
              )}
            </button>
          </div>

          {/* 4 Category Filter Icons: Growth, Rewards, Campaigns, Account */}
          <div className="grid grid-cols-4 gap-2">
            {CATEGORY_FILTERS.map((cat) => {
              const Icon = cat.icon;
              const active = selectedCategory === cat.id;
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() =>
                    setSelectedCategory((prev) =>
                      prev === cat.id ? 'All' : cat.id
                    )
                  }
                  className={`rounded-2xl p-2.5 border flex flex-col items-center gap-1 transition-colors cursor-pointer touch-manipulation ${
                    active
                      ? 'bg-[#FFE4F1] border-[#FF2E93] text-[#831843]'
                      : 'bg-[#FFF5FA] border-[#FBCFE8] text-[#9D174D] hover:text-[#831843]'
                  }`}
                >
                  <div
                    className={`w-8 h-8 rounded-xl flex items-center justify-center ${
                      active
                        ? 'voomcut-gradient text-white'
                        : 'bg-white border border-[#FBCFE8] text-[#FF2E93]'
                    }`}
                  >
                    <Icon className="w-4 h-4" />
                  </div>
                  <span className="text-[11px] font-medium">{cat.label}</span>
                </button>
              );
            })}
          </div>

          {/* Notification Feed */}
          {visibleItems.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-[#F9A8D4] bg-[#FFF5FA] p-6 text-center space-y-2">
              <BellOff className="w-7 h-7 text-[#BE185D] mx-auto" />
              <div className="text-sm font-semibold text-[#831843]">
                {selectedCategory === 'All'
                  ? 'No notifications yet'
                  : `No ${selectedCategory} messages yet`}
              </div>
              <p className="text-xs text-[#9D174D] max-w-sm mx-auto">
                Activity from published templates, creator rewards, and account
                updates will appear here.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {visibleItems.map((item) => (
                <article
                  key={item.id}
                  className={`rounded-2xl bg-[#FFF5FA] border p-3.5 space-y-2 ${
                    item.isAnnouncement && !item.read
                      ? 'border-[#FF2E93]'
                      : 'border-[#FBCFE8]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 text-[11px] text-[#9D174D]">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span className="font-semibold text-[#DB2777]">
                        {item.category}
                      </span>
                      {item.isAnnouncement && (
                        <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-[#FFE4F1] border border-[#FF2E93]/40 text-[10px] font-semibold text-[#DB2777]">
                          <Megaphone className="w-2.5 h-2.5" />
                          <span>Announcement</span>
                        </span>
                      )}
                      {!item.read && (
                        <span
                          className="w-1.5 h-1.5 rounded-full bg-[#FF2E93] shrink-0"
                          aria-label="Unread"
                        />
                      )}
                    </div>
                    <span className="font-mono-tabular shrink-0">
                      {formatRelativeTime(item.createdAt)}
                    </span>
                  </div>
                  <h2 className="text-sm font-semibold text-[#831843]">
                    {item.title}
                  </h2>
                  {item.body && (
                    <p className="text-xs text-[#9D174D] leading-relaxed">
                      {item.body}
                    </p>
                  )}
                  {(item.ctaUrl || item.targetScreen || item.learnMoreLabel) && (
                    <div className="pt-1 flex justify-end">
                      {item.ctaUrl ? (
                        <a
                          href={item.ctaUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-xs font-semibold text-[#DB2777] hover:text-[#831843] inline-flex items-center gap-0.5"
                        >
                          <span>{item.learnMoreLabel || 'Learn more'}</span>
                          <ChevronRight className="w-3.5 h-3.5" />
                        </a>
                      ) : (
                        <button
                          type="button"
                          onClick={() => onNavigateTarget(item.targetScreen)}
                          className="text-xs font-semibold text-[#DB2777] hover:text-[#831843] inline-flex items-center gap-0.5 cursor-pointer"
                        >
                          <span>{item.learnMoreLabel || 'Learn more'}</span>
                          <ChevronRight className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  )}
                </article>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
