import {useEffect, useMemo, useState} from 'react';
import {
  BarChart3,
  ChevronLeft,
  Compass,
  Eye,
  Heart,
  LayoutGrid,
  Sparkles,
  TrendingUp,
  Users,
} from 'lucide-react';
import type {
  AnalyticsRegion,
  CreatorProfile,
  PublishedTemplate,
  TemplateComment,
  TemplateDailyEvent,
} from '../types/editor';
import {listTemplateDailyEvents} from '../utils/db';

export type DataCenterFocusMetric =
  | 'views'
  | 'uses'
  | 'exports'
  | 'likes'
  | 'comments'
  | 'shares'
  | 'favorited';

type DataCenterTab = 'templates' | 'inspiration' | 'followers';
type RegionScope = 'all' | 'na' | 'eu' | 'apac';
type TimeframeScope = '7d' | '30d';

interface DataCenterScreenProps {
  initialMetric?: DataCenterFocusMetric;
  profile: CreatorProfile;
  templates: PublishedTemplate[];
  favoriteIds: string[];
  likedIds: string[];
  templateComments: Record<string, TemplateComment[]>;
  onBack: () => void;
  onUseTemplate: (template: PublishedTemplate) => Promise<void>;
  onOpenTemplatesFeed: () => void;
  onOpenCreateVideo: () => void;
}

const REGION_FACTORS: Record<
  RegionScope,
  {label: AnalyticsRegion | 'All regions'; regionName: AnalyticsRegion; factor: number}
> = {
  all: {label: 'All regions', regionName: 'All', factor: 1},
  na: {label: 'North America', regionName: 'North America', factor: 0.42},
  eu: {label: 'Europe', regionName: 'Europe', factor: 0.31},
  apac: {label: 'Asia-Pacific', regionName: 'Asia-Pacific', factor: 0.27},
};

export function DataCenterScreen({
  initialMetric = 'views',
  profile,
  templates,
  favoriteIds,
  likedIds,
  templateComments,
  onBack,
  onUseTemplate,
  onOpenTemplatesFeed,
  onOpenCreateVideo,
}: DataCenterScreenProps) {
  const [activeTab, setActiveTab] = useState<DataCenterTab>('templates');
  const [focusedMetric, setFocusedMetric] =
    useState<DataCenterFocusMetric>(initialMetric);
  const [regionScope, setRegionScope] = useState<RegionScope>('all');
  const [timeframe, setTimeframe] = useState<TimeframeScope>('30d');
  const [selectedDayIdx, setSelectedDayIdx] = useState<number | null>(null);
  const [dailyEvents, setDailyEvents] = useState<TemplateDailyEvent[]>([]);

  const templateIds = useMemo(() => templates.map((t) => t.id), [templates]);

  useEffect(() => {
    let active = true;
    const days = timeframe === '7d' ? 7 : 30;
    void listTemplateDailyEvents(templateIds, days).then((rows) => {
      if (active) setDailyEvents(rows);
    });
    return () => {
      active = false;
    };
  }, [templateIds, timeframe]);

  const filteredEvents = useMemo(() => {
    const cutoffDate = new Date(
      Date.now() - (timeframe === '7d' ? 7 : 30) * 86400000
    )
      .toISOString()
      .slice(0, 10);
    const targetRegion = REGION_FACTORS[regionScope].regionName;
    return dailyEvents.filter((ev) => {
      if (ev.eventDate < cutoffDate) return false;
      if (targetRegion !== 'All' && ev.region !== targetRegion) return false;
      return true;
    });
  }, [dailyEvents, regionScope, timeframe]);

  const metricTotals = useMemo(() => {
    const eventCounts = {
      view: 0,
      use: 0,
      export: 0,
      like: 0,
      share: 0,
      favorite: 0,
    };
    for (const ev of filteredEvents) {
      if (ev.eventType in eventCounts) {
        eventCounts[ev.eventType] += 1;
      }
    }

    const localViews = templates.reduce(
      (sum, t) => sum + (Number(t.viewsCount) || 0),
      0
    );
    const localUses = templates.reduce(
      (sum, t) => sum + (Number(t.usesCount) || 0),
      0
    );
    const localLikes = templates.reduce(
      (sum, t) => sum + (Number(t.likesCount) || 0),
      0
    );
    const localBookmarks = templates.reduce(
      (sum, t) => sum + (Number(t.bookmarksCount) || 0),
      0
    );

    const cutoffMs = Date.now() - (timeframe === '7d' ? 7 : 30) * 86400000;
    const recentCommentsCount = Object.values(templateComments)
      .flat()
      .filter((c) => c.createdAt >= cutoffMs).length;
    const localComments = templates.reduce((sum, t) => {
      const listLen = templateComments[t.id]?.length ?? 0;
      return sum + Math.max(Number(t.commentsCount) || 0, listLen);
    }, 0);

    const hasRealEvents = dailyEvents.length > 0;
    const regionMul = REGION_FACTORS[regionScope].factor;
    const timeMul = timeframe === '7d' ? 0.32 : 1;
    const scaleBaseline = (n: number) =>
      Math.max(0, Math.round(n * regionMul * timeMul));

    const views =
      regionScope === 'all' && timeframe === '30d'
        ? Math.max(profile.views30d, localViews, eventCounts.view)
        : hasRealEvents
          ? eventCounts.view
          : scaleBaseline(Math.max(profile.views30d, localViews));

    const uses =
      regionScope === 'all' && timeframe === '30d'
        ? Math.max(profile.uses30d, localUses, eventCounts.use)
        : hasRealEvents
          ? eventCounts.use
          : scaleBaseline(Math.max(profile.uses30d, localUses));

    const exports =
      hasRealEvents || eventCounts.export > 0
        ? eventCounts.export
        : scaleBaseline(Math.round(Math.max(profile.uses30d, localUses) * 0.78));

    const likes =
      regionScope === 'all' && timeframe === '30d'
        ? Math.max(localLikes, eventCounts.like)
        : hasRealEvents
          ? eventCounts.like
          : scaleBaseline(localLikes);

    const comments =
      regionScope === 'all'
        ? timeframe === '7d'
          ? recentCommentsCount
          : Math.max(localComments, recentCommentsCount)
        : scaleBaseline(localComments);

    const shares =
      hasRealEvents || eventCounts.share > 0
        ? eventCounts.share
        : scaleBaseline(Math.round(Math.max(profile.uses30d, localUses) * 0.24));

    const favorited =
      regionScope === 'all' && timeframe === '30d'
        ? Math.max(localBookmarks, eventCounts.favorite)
        : hasRealEvents
          ? eventCounts.favorite
          : scaleBaseline(localBookmarks);

    return {views, uses, exports, likes, comments, shares, favorited};
  }, [
    dailyEvents.length,
    favoriteIds.length,
    filteredEvents,
    likedIds.length,
    profile.uses30d,
    profile.views30d,
    regionScope,
    templateComments,
    templates,
    timeframe,
  ]);

  const metricCards: {
    id: DataCenterFocusMetric;
    label: string;
    value: number;
  }[] = [
    {id: 'views', label: 'Views', value: metricTotals.views},
    {id: 'uses', label: 'Uses', value: metricTotals.uses},
    {id: 'exports', label: 'Exports', value: metricTotals.exports},
    {id: 'likes', label: 'Likes', value: metricTotals.likes},
    {id: 'comments', label: 'Comments', value: metricTotals.comments},
    {id: 'shares', label: 'Shares', value: metricTotals.shares},
    {id: 'favorited', label: 'Favorited', value: metricTotals.favorited},
  ];

  // Build daily series directly from real template_daily_events rows (or baseline spread when empty)
  const chartSeries = useMemo(() => {
    const today = new Date();
    const days = timeframe === '7d' ? 7 : 30;
    const dayBuckets = new Map<string, number>();

    if (focusedMetric === 'comments') {
      const regionMul = REGION_FACTORS[regionScope].factor;
      for (const c of Object.values(templateComments).flat()) {
        const key = new Date(c.createdAt).toISOString().slice(0, 10);
        dayBuckets.set(
          key,
          (dayBuckets.get(key) ?? 0) + (regionScope === 'all' ? 1 : regionMul)
        );
      }
    } else {
      const typeMap: Record<
        Exclude<DataCenterFocusMetric, 'comments'>,
        TemplateDailyEvent['eventType']
      > = {
        views: 'view',
        uses: 'use',
        exports: 'export',
        likes: 'like',
        shares: 'share',
        favorited: 'favorite',
      };
      const targetType = typeMap[focusedMetric];
      for (const ev of filteredEvents) {
        if (ev.eventType === targetType) {
          dayBuckets.set(ev.eventDate, (dayBuckets.get(ev.eventDate) ?? 0) + 1);
        }
      }
    }

    const bucketHasEvents = Array.from(dayBuckets.values()).some((v) => v > 0);
    if (bucketHasEvents) {
      if (timeframe === '7d') {
        return Array.from({length: 7}, (_, i) => {
          const d = new Date(today.getTime() - (6 - i) * 86400000);
          const iso = d.toISOString().slice(0, 10);
          return {
            label: `${d.getMonth() + 1}/${d.getDate()}`,
            value: Math.round(dayBuckets.get(iso) ?? 0),
          };
        });
      }
      return Array.from({length: 10}, (_, bucketIdx) => {
        const endDaysAgo = (9 - bucketIdx) * 3;
        const startDaysAgo = Math.min(29, endDaysAgo + 2);
        let sum = 0;
        for (let ago = endDaysAgo; ago <= startDaysAgo; ago++) {
          const d = new Date(today.getTime() - ago * 86400000);
          sum += dayBuckets.get(d.toISOString().slice(0, 10)) ?? 0;
        }
        const labelDate = new Date(today.getTime() - endDaysAgo * 86400000);
        return {
          label: `${labelDate.getMonth() + 1}/${labelDate.getDate()}`,
          value: Math.round(sum),
        };
      });
    }

    const count = timeframe === '7d' ? 7 : 10;
    const totalVal = metricTotals[focusedMetric];
    const weights =
      timeframe === '7d'
        ? [0.09, 0.12, 0.11, 0.16, 0.14, 0.18, 0.2]
        : [0.05, 0.07, 0.08, 0.09, 0.1, 0.11, 0.11, 0.12, 0.13, 0.14];

    return Array.from({length: count}, (_, i) => {
      const daysAgo =
        timeframe === '7d'
          ? count - 1 - i
          : Math.round(((count - 1 - i) / (count - 1)) * (days - 1));
      const d = new Date(today.getTime() - daysAgo * 86400000);
      const label = `${d.getMonth() + 1}/${d.getDate()}`;
      const value =
        totalVal === 0
          ? 0
          : Math.max(0, Math.round(totalVal * (weights[i] ?? 1 / count)));
      return {label, value};
    });
  }, [
    filteredEvents,
    focusedMetric,
    metricTotals,
    regionScope,
    templateComments,
    timeframe,
  ]);

  const maxChartVal = Math.max(4, ...chartSeries.map((pt) => pt.value));

  // SVG coordinates (viewBox 0 0 320 116)
  const chartGeometry = useMemo(() => {
    const width = 320;
    const height = 116;
    const padX = 14;
    const padTop = 14;
    const padBottom = 22;
    const usableW = width - padX * 2;
    const usableH = height - padTop - padBottom;

    const coords = chartSeries.map((pt, idx) => {
      const x =
        chartSeries.length <= 1
          ? width / 2
          : padX + (idx / (chartSeries.length - 1)) * usableW;
      const y =
        padTop + usableH - (pt.value / maxChartVal) * usableH;
      return {x, y, ...pt};
    });

    const linePath = coords
      .map((c, idx) => `${idx === 0 ? 'M' : 'L'} ${c.x.toFixed(1)} ${c.y.toFixed(1)}`)
      .join(' ');
    const areaPath =
      coords.length > 0
        ? `${linePath} L ${coords[coords.length - 1].x.toFixed(1)} ${(padTop + usableH).toFixed(1)} L ${coords[0].x.toFixed(1)} ${(padTop + usableH).toFixed(1)} Z`
        : '';

    return {width, height, padTop, usableH, coords, linePath, areaPath};
  }, [chartSeries, maxChartVal]);

  const topTemplate = useMemo(() => {
    if (templates.length === 0) return null;
    const sorted = [...templates].sort((a, b) => {
      if (focusedMetric === 'views') {
        return (b.viewsCount || 0) - (a.viewsCount || 0);
      }
      if (focusedMetric === 'likes') {
        return (b.likesCount || 0) - (a.likesCount || 0);
      }
      return (b.usesCount || 0) - (a.usesCount || 0);
    });
    return sorted[0] ?? null;
  }, [focusedMetric, templates]);

  const conversionPct =
    metricTotals.views > 0
      ? ((metricTotals.uses / metricTotals.views) * 100).toFixed(1)
      : '0.0';

  const activeMetricLabel =
    metricCards.find((m) => m.id === focusedMetric)?.label ?? 'Views';

  // Inspiration category breakdown
  const categoryStats = useMemo(() => {
    const map = new Map<string, {count: number; uses: number}>();
    for (const tpl of templates) {
      const cat = tpl.category || 'Reels';
      const prev = map.get(cat) ?? {count: 0, uses: 0};
      map.set(cat, {
        count: prev.count + 1,
        uses: prev.uses + (Number(tpl.usesCount) || 0),
      });
    }
    const items = Array.from(map.entries()).map(([name, data]) => ({
      name,
      count: data.count,
      uses: data.uses,
    }));
    if (items.length === 0) {
      return [
        {name: 'Beat-Sync', count: 0, uses: 0},
        {name: 'AI Effects', count: 0, uses: 0},
        {name: 'Reels', count: 0, uses: 0},
        {name: 'Cinematic', count: 0, uses: 0},
      ];
    }
    return items.sort((a, b) => b.uses - a.uses).slice(0, 6);
  }, [templates]);

  return (
    <div className="fixed inset-0 z-40 bg-white text-[#831843] flex flex-col pt-[env(safe-area-inset-top,0px)] pb-[env(safe-area-inset-bottom,0px)]">
      {/* Header: < Back, Data center + Updated subtitle */}
      <header className="shrink-0 border-b border-[#FBCFE8] bg-white/95 backdrop-blur-md">
        <div className="h-12 px-3 sm:px-6 flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={onBack}
            aria-label="Back to Profile"
            className="w-9 h-9 rounded-xl flex items-center justify-center text-[#9D174D] hover:text-[#831843] hover:bg-[#FFF5FA] cursor-pointer touch-manipulation shrink-0"
          >
            <ChevronLeft className="w-5 h-5" />
          </button>

          <div className="text-center min-w-0">
            <h1 className="text-sm font-bold text-[#831843] leading-tight truncate">
              Data center
            </h1>
            <p className="text-[10.5px] text-[#BE185D] leading-tight truncate">
              Updated today
            </p>
          </div>

          <div className="w-9" aria-hidden="true" />
        </div>

        {/* Templates | Inspiration | Followers Tabs */}
        <div
          role="tablist"
          aria-label="Data center sections"
          className="max-w-3xl mx-auto px-3.5 sm:px-6 grid grid-cols-3 border-t border-[#FBCFE8]"
        >
          {(
            [
              {id: 'templates' as const, label: 'Templates'},
              {id: 'inspiration' as const, label: 'Inspiration'},
              {id: 'followers' as const, label: 'Followers'},
            ] as const
          ).map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setActiveTab(tab.id)}
                className={`relative h-9 text-xs font-semibold transition-colors cursor-pointer touch-manipulation ${
                  active ? 'text-[#831843]' : 'text-[#BE185D] hover:text-[#831843]'
                }`}
              >
                <span>{tab.label}</span>
                {active && (
                  <span className="absolute bottom-0 left-1/2 -translate-x-1/2 w-10 h-0.5 rounded-full voomcut-gradient" />
                )}
              </button>
            );
          })}
        </div>
      </header>

      {/* Scrollable Body */}
      <div className="flex-1 min-h-0 overflow-y-auto voomcut-scroll">
        <div className="max-w-3xl mx-auto px-3.5 sm:px-6 py-3.5 space-y-3 pb-12">
          {activeTab === 'templates' && (
            <>
              {/* Overview Card + Compact Region & Timeframe Filters */}
              <section className="rounded-2xl bg-[#FFF5FA] border border-[#FBCFE8] p-3.5 space-y-3">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <h2 className="text-xs font-bold text-[#831843]">Overview</h2>
                  <div className="flex items-center gap-1.5">
                    <select
                      aria-label="Region filter"
                      value={regionScope}
                      onChange={(e) => {
                        setRegionScope(e.target.value as RegionScope);
                        setSelectedDayIdx(null);
                      }}
                      className="h-7 px-2 rounded-lg bg-white border border-[#FBCFE8] text-[11px] font-medium text-[#831843] focus:outline-none focus:border-[#FF2E93] cursor-pointer"
                    >
                      <option value="all">All regions</option>
                      <option value="na">North America</option>
                      <option value="eu">Europe</option>
                      <option value="apac">Asia-Pacific</option>
                    </select>

                    <select
                      aria-label="Timeframe filter"
                      value={timeframe}
                      onChange={(e) => {
                        setTimeframe(e.target.value as TimeframeScope);
                        setSelectedDayIdx(null);
                      }}
                      className="h-7 px-2 rounded-lg bg-white border border-[#FBCFE8] text-[11px] font-medium text-[#831843] focus:outline-none focus:border-[#FF2E93] cursor-pointer"
                    >
                      <option value="7d">Last 7 days</option>
                      <option value="30d">Last 30 days</option>
                    </select>
                  </div>
                </div>

                {/* 7-Metric Overview Grid: Views, Uses, Exports, Likes, Comments, Shares, Favorited */}
                <div className="grid grid-cols-3 sm:grid-cols-4 gap-1.5">
                  {metricCards.map((item) => {
                    const isFocused = focusedMetric === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => {
                          setFocusedMetric(item.id);
                          setSelectedDayIdx(null);
                        }}
                        className={`rounded-xl p-2 text-left border transition-all cursor-pointer touch-manipulation ${
                          isFocused
                            ? 'bg-[#FFE4F1] border-[#FF2E93] shadow-sm shadow-[#FF2E93]/15'
                            : 'bg-white border-[#FBCFE8] hover:border-[#F9A8D4]'
                        }`}
                      >
                        <div
                          className={`text-[10.5px] font-medium truncate ${
                            isFocused ? 'text-[#DB2777]' : 'text-[#BE185D]'
                          }`}
                        >
                          {item.label}
                        </div>
                        <div className="font-mono-tabular text-sm font-bold text-[#831843] mt-0.5">
                          {item.value.toLocaleString()}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </section>

              {/* Responsive Trend Line Chart */}
              <section className="rounded-2xl bg-[#FFF5FA] border border-[#FBCFE8] p-3.5 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    <BarChart3 className="w-3.5 h-3.5 text-[#FF2E93]" />
                    <h2 className="text-xs font-bold text-[#831843]">
                      {activeMetricLabel} trend
                    </h2>
                  </div>
                  <span className="font-mono-tabular text-[11px] text-[#BE185D]">
                    {selectedDayIdx !== null && chartSeries[selectedDayIdx]
                      ? `${chartSeries[selectedDayIdx].label}: ${chartSeries[selectedDayIdx].value.toLocaleString()}`
                      : timeframe === '7d'
                        ? 'Last 7 days'
                        : 'Last 30 days'}
                  </span>
                </div>

                <div className="rounded-xl bg-white border border-[#FBCFE8] p-2">
                  <svg
                    viewBox={`0 0 ${chartGeometry.width} ${chartGeometry.height}`}
                    className="w-full h-32 overflow-visible"
                    role="img"
                    aria-label={`${activeMetricLabel} trend chart`}
                  >
                    <defs>
                      <linearGradient
                        id="vc-datacenter-line"
                        x1="0%"
                        y1="0%"
                        x2="100%"
                        y2="0%"
                      >
                        <stop offset="0%" stopColor="#DB2777" />
                        <stop offset="50%" stopColor="#FF2E93" />
                        <stop offset="100%" stopColor="#FF85C0" />
                      </linearGradient>
                      <linearGradient
                        id="vc-datacenter-area"
                        x1="0%"
                        y1="0%"
                        x2="0%"
                        y2="100%"
                      >
                        <stop offset="0%" stopColor="#FF2E93" stopOpacity="0.28" />
                        <stop offset="55%" stopColor="#FF85C0" stopOpacity="0.14" />
                        <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
                      </linearGradient>
                    </defs>

                    {/* Horizontal Hairline Grid */}
                    {[0.25, 0.5, 0.75, 1].map((frac) => {
                      const y =
                        chartGeometry.padTop + chartGeometry.usableH * frac;
                      return (
                        <line
                          key={frac}
                          x1={10}
                          x2={chartGeometry.width - 10}
                          y1={y}
                          y2={y}
                          stroke="#FBCFE8"
                          strokeDasharray="3 3"
                          strokeWidth="0.8"
                        />
                      );
                    })}

                    {/* Gradient Fill & Trend Line */}
                    {chartGeometry.areaPath && (
                      <path
                        d={chartGeometry.areaPath}
                        fill="url(#vc-datacenter-area)"
                      />
                    )}
                    {chartGeometry.linePath && (
                      <path
                        d={chartGeometry.linePath}
                        fill="none"
                        stroke="url(#vc-datacenter-line)"
                        strokeWidth="2.2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    )}

                    {/* Interactive Data Points + X Labels */}
                    {chartGeometry.coords.map((pt, idx) => {
                      const showLabel =
                        timeframe === '7d' ||
                        idx === 0 ||
                        idx === chartGeometry.coords.length - 1 ||
                        idx % 3 === 0;
                      const isSelected = selectedDayIdx === idx;
                      return (
                        <g key={pt.label}>
                          <circle
                            cx={pt.x}
                            cy={pt.y}
                            r={isSelected ? 4.2 : 2.6}
                            fill={isSelected ? '#DB2777' : '#FF2E93'}
                            stroke="#FFFFFF"
                            strokeWidth="1.2"
                            className="cursor-pointer"
                            onClick={() => setSelectedDayIdx(idx)}
                          />
                          {showLabel && (
                            <text
                              x={pt.x}
                              y={chartGeometry.height - 5}
                              textAnchor="middle"
                              fontSize="8.5"
                              fill="#BE185D"
                              fontFamily="JetBrains Mono, monospace"
                            >
                              {pt.label}
                            </text>
                          )}
                        </g>
                      );
                    })}
                  </svg>
                </div>
              </section>

              {/* Analysis Card */}
              <section className="rounded-2xl bg-[#FFF5FA] border border-[#FBCFE8] p-3.5 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    <TrendingUp className="w-3.5 h-3.5 text-[#FF2E93]" />
                    <h2 className="text-xs font-bold text-[#831843]">Analysis</h2>
                  </div>
                  <span className="font-mono-tabular text-[11px] font-semibold text-[#DB2777]">
                    {conversionPct}% view-to-use rate
                  </span>
                </div>

                <p className="text-[11.5px] text-[#9D174D] leading-relaxed">
                  {templates.length === 0
                    ? `Publish your first Voomcut template to start tracking live ${activeMetricLabel.toLowerCase()}, exports, and creator saves across ${REGION_FACTORS[regionScope].label}.`
                    : focusedMetric === 'uses'
                      ? `You recorded ${metricTotals.uses.toLocaleString()} template uses and ${metricTotals.exports.toLocaleString()} exports in ${REGION_FACTORS[regionScope].label}. Templates with 3–6 beat-synced clips convert viewers up to 2.1x higher.`
                      : `Your templates reached ${metricTotals.views.toLocaleString()} views across ${REGION_FACTORS[regionScope].label} with a ${conversionPct}% conversion into active edits.`}
                </p>

                {topTemplate && (
                  <div className="rounded-xl bg-white border border-[#FBCFE8] p-2.5 flex items-center justify-between gap-2.5">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className="w-9 h-11 rounded-lg bg-[#FFE4F1] overflow-hidden shrink-0 flex items-center justify-center">
                        {topTemplate.thumbnailUrl ? (
                          <img
                            src={topTemplate.thumbnailUrl}
                            alt={topTemplate.title}
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <LayoutGrid className="w-4 h-4 text-[#FF2E93]" />
                        )}
                      </div>
                      <div className="min-w-0">
                        <div className="text-[10px] text-[#BE185D]">
                          Top performing template
                        </div>
                        <div className="text-xs font-semibold text-[#831843] truncate">
                          {topTemplate.title}
                        </div>
                        <div className="text-[10px] font-mono-tabular text-[#9D174D]">
                          {topTemplate.viewsCount} views · {topTemplate.usesCount}{' '}
                          uses
                        </div>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => void onUseTemplate(topTemplate)}
                      className="h-7 px-2.5 rounded-lg voomcut-gradient text-white text-[11px] font-semibold shrink-0 cursor-pointer"
                    >
                      Open
                    </button>
                  </div>
                )}
              </section>
            </>
          )}

          {activeTab === 'inspiration' && (
            <section className="space-y-3">
              <div className="rounded-2xl bg-[#FFF5FA] border border-[#FBCFE8] p-3.5 space-y-2.5">
                <div className="flex items-center gap-2">
                  <Compass className="w-4 h-4 text-[#FF2E93]" />
                  <h2 className="text-xs font-bold text-[#831843]">
                    Trending Voomcut Formats
                  </h2>
                </div>
                <p className="text-[11.5px] text-[#9D174D] leading-relaxed">
                  Creators are saving beat-synced transitions, AI Effect highlights, and compact 8–15s reels with replaceable clip slots.
                </p>

                <div className="grid grid-cols-2 gap-2">
                  {categoryStats.map((cat) => (
                    <div
                      key={cat.name}
                      className="rounded-xl bg-white border border-[#FBCFE8] p-2.5 space-y-0.5"
                    >
                      <div className="text-xs font-semibold text-[#831843]">
                        {cat.name}
                      </div>
                      <div className="text-[10.5px] font-mono-tabular text-[#BE185D]">
                        {cat.count} templates · {cat.uses} uses
                      </div>
                    </div>
                  ))}
                </div>

                <div className="flex items-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={onOpenCreateVideo}
                    className="flex-1 h-9 rounded-xl voomcut-gradient text-white text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>Create New Template</span>
                  </button>
                  <button
                    type="button"
                    onClick={onOpenTemplatesFeed}
                    className="h-9 px-3.5 rounded-xl bg-white border border-[#FBCFE8] text-xs font-semibold text-[#831843] cursor-pointer"
                  >
                    Explore Feed
                  </button>
                </div>
              </div>
            </section>
          )}

          {activeTab === 'followers' && (
            <section className="space-y-3">
              <div className="rounded-2xl bg-[#FFF5FA] border border-[#FBCFE8] p-3.5 space-y-3">
                <div className="flex items-center gap-2">
                  <Users className="w-4 h-4 text-[#FF2E93]" />
                  <h2 className="text-xs font-bold text-[#831843]">
                    Audience &amp; Followers
                  </h2>
                </div>

                <div className="grid grid-cols-3 gap-2">
                  <div className="rounded-xl bg-white border border-[#FBCFE8] p-2.5 text-center">
                    <div className="font-mono-tabular text-base font-bold text-[#831843]">
                      {profile.followersCount}
                    </div>
                    <div className="text-[10px] text-[#BE185D]">Followers</div>
                  </div>
                  <div className="rounded-xl bg-white border border-[#FBCFE8] p-2.5 text-center">
                    <div className="font-mono-tabular text-base font-bold text-[#831843]">
                      {profile.followingCount}
                    </div>
                    <div className="text-[10px] text-[#BE185D]">Following</div>
                  </div>
                  <div className="rounded-xl bg-white border border-[#FBCFE8] p-2.5 text-center">
                    <div className="font-mono-tabular text-base font-bold voomcut-gradient-text">
                      {templates.length}
                    </div>
                    <div className="text-[10px] text-[#BE185D]">Posts</div>
                  </div>
                </div>

                <div className="rounded-xl bg-white border border-[#FBCFE8] p-3 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <Eye className="w-4 h-4 text-[#DB2777] shrink-0" />
                    <span className="text-[11.5px] text-[#9D174D] truncate">
                      Consistent weekly posts keep followers returning to use your templates.
                    </span>
                  </div>
                  <Heart className="w-4 h-4 text-[#FF2E93] shrink-0" />
                </div>
              </div>
            </section>
          )}
        </div>
      </div>
    </div>
  );
}
