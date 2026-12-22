import {useEffect, useMemo, useState, type FormEvent} from 'react';
import {
  Award,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Coins,
  DollarSign,
  Info,
  Sparkles,
  Wallet,
  X,
} from 'lucide-react';
import type {
  CreatorProfile,
  PayoutMethod,
  PayoutRequest,
  PublishedTemplate,
} from '../types/editor';
import {MONETIZATION_ENABLED} from '../config/features';
import {createPayoutRequest, listPayoutRequests} from '../utils/db';

interface RewardCenterScreenProps {
  userId?: string | null;
  profile: CreatorProfile;
  templates: PublishedTemplate[];
  onBack: () => void;
  onOpenTasksScreen: () => void;
  onOpenApplyCreator: () => void;
}

type ProgramKind = 'video' | 'ai-video';

const PAYOUT_METHODS: readonly PayoutMethod[] = [
  'PayPal',
  'Bank Transfer',
  'Mobile Money',
  'Stripe Connect',
];

export function RewardCenterScreen({
  userId,
  profile,
  templates,
  onBack,
  onOpenTasksScreen,
  onOpenApplyCreator,
}: RewardCenterScreenProps) {
  const [program, setProgram] = useState<ProgramKind>('video');
  const [showBanner, setShowBanner] = useState(true);
  const [showRulesModal, setShowRulesModal] = useState(false);
  const [showPayoutsModal, setShowPayoutsModal] = useState(false);
  const [showLedgerModal, setShowLedgerModal] = useState<'earnings' | 'credits' | null>(
    null
  );

  const [payoutHistory, setPayoutHistory] = useState<PayoutRequest[]>([]);
  const [payoutMethod, setPayoutMethod] = useState<PayoutMethod>('PayPal');
  const [payoutAccount, setPayoutAccount] = useState(profile.email || '');
  const [payoutAmount, setPayoutAmount] = useState('');
  const [payoutNote, setPayoutNote] = useState('');
  const [payoutBusy, setPayoutBusy] = useState(false);
  const [payoutError, setPayoutError] = useState<string | null>(null);
  const [payoutSuccess, setPayoutSuccess] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    void listPayoutRequests(userId).then((items) => {
      if (active) setPayoutHistory(items);
    });
    return () => {
      active = false;
    };
  }, [userId]);

  const metrics = useMemo(() => {
    const totalUses = templates.reduce(
      (sum, t) => sum + (Number(t.usesCount) || 0),
      0
    );
    const uses = Math.max(profile.uses30d, totalUses);
    const totalEarnings = Number(profile.rewardsUsd30d) || 0;
    const requestedTotal = payoutHistory.reduce(
      (sum, r) => sum + (Number(r.amountUsd) || 0),
      0
    );
    const availableBalance = Math.max(
      0,
      Number((totalEarnings - requestedTotal).toFixed(2))
    );
    const last7DaysEarnings = Number((totalEarnings * 0.34).toFixed(2));
    const totalCredits = Math.max(
      0,
      templates.length * 15 + uses * 2 + (profile.isPro ? 50 : 0)
    );
    const last7DaysCredits = Math.round(totalCredits * 0.3);

    const videoUses = Math.max(0, Math.round(uses * 0.72));
    const aiVideoUses = Math.max(0, uses - videoUses);

    return {
      availableBalance,
      totalEarnings,
      requestedTotal,
      last7DaysEarnings,
      totalCredits,
      last7DaysCredits,
      videoUses,
      aiVideoUses,
    };
  }, [
    payoutHistory,
    profile.isPro,
    profile.rewardsUsd30d,
    profile.uses30d,
    templates,
  ]);

  const handleOpenPayoutSheet = () => {
    setPayoutError(null);
    setPayoutSuccess(null);
    if (!payoutAmount && metrics.availableBalance >= 10) {
      setPayoutAmount(metrics.availableBalance.toFixed(2));
    }
    setShowPayoutsModal(true);
  };

  const handleSubmitPayout = async (e: FormEvent) => {
    e.preventDefault();
    setPayoutError(null);
    setPayoutSuccess(null);

    if (!profile.isCreator) {
      setPayoutError('Verify your Voomcut Creator account first to withdraw.');
      return;
    }
    const parsed = Number.parseFloat(payoutAmount);
    if (!Number.isFinite(parsed) || parsed < 10) {
      setPayoutError('Minimum payout amount is $10.00.');
      return;
    }
    if (parsed > metrics.availableBalance + 0.001) {
      setPayoutError('Requested amount exceeds your withdrawable balance.');
      return;
    }
    if (payoutAccount.trim().length < 3) {
      setPayoutError('Enter valid payout account details.');
      return;
    }

    setPayoutBusy(true);
    try {
      const res = await createPayoutRequest({
        userId,
        amountUsd: parsed,
        method: payoutMethod,
        rawAccount: payoutAccount,
        note: payoutNote,
      });
      setPayoutHistory((prev) => [
        res.request,
        ...prev.filter((r) => r.id !== res.request.id),
      ]);
      setPayoutAmount('');
      setPayoutNote('');
      setPayoutSuccess(
        res.syncedToCloud
          ? `Payout request for $${res.request.amountUsd.toFixed(2)} submitted.`
          : `Payout request for $${res.request.amountUsd.toFixed(2)} saved and queued for sync.`
      );
    } finally {
      setPayoutBusy(false);
    }
  };

  const activeProgramStats = useMemo(() => {
    if (program === 'video') {
      const targetUses = 1000;
      const pct = Math.min(
        100,
        Math.round((metrics.videoUses / targetUses) * 100)
      );
      return {
        title: 'Video Template Bonus',
        subtitle: 'Qualified public template exports & swaps',
        weeklyBonus: Number((metrics.last7DaysEarnings * 0.7).toFixed(2)),
        bonusRate: '$1.20 / 1K uses',
        progressPct: pct,
        qualifiedCount: metrics.videoUses,
        targetCount: targetUses,
      };
    }

    const targetUses = 500;
    const pct = Math.min(
      100,
      Math.round((metrics.aiVideoUses / targetUses) * 100)
    );
    return {
      title: 'Voomcut AI Video Bonus',
      subtitle: 'Templates using AI Cut, Auto Captions, or AI FX',
      weeklyBonus: Number((metrics.last7DaysEarnings * 0.3).toFixed(2)),
      bonusRate: '$2.00 / 1K uses',
      progressPct: pct,
      qualifiedCount: metrics.aiVideoUses,
      targetCount: targetUses,
    };
  }, [metrics.aiVideoUses, metrics.last7DaysEarnings, metrics.videoUses, program]);

  // SVG Circular Progress Ring Geometry
  const radius = 32;
  const circumference = 2 * Math.PI * radius;
  const strokeOffset =
    circumference - (activeProgramStats.progressPct / 100) * circumference;

  if (!MONETIZATION_ENABLED) {
    return (
      <div className="fixed inset-0 z-40 bg-white text-[#831843] flex flex-col pt-[env(safe-area-inset-top,0px)] pb-[env(safe-area-inset-bottom,0px)]">
        <header className="shrink-0 h-13 border-b border-[#FBCFE8] bg-white/95 backdrop-blur-md px-3 sm:px-6 flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={onBack}
            aria-label="Back to Profile"
            className="w-10 h-10 rounded-xl flex items-center justify-center text-[#9D174D] hover:text-[#831843] hover:bg-[#FFF5FA] cursor-pointer touch-manipulation shrink-0"
          >
            <ChevronLeft className="w-5 h-5" />
          </button>
          <div className="text-center min-w-0">
            <h1 className="text-sm font-bold text-[#831843] leading-tight truncate">
              Creator Program
            </h1>
          </div>
          <div className="w-10 h-10 shrink-0" />
        </header>
        <div className="flex-1 overflow-y-auto p-6 flex items-center justify-center">
          <div className="max-w-sm w-full rounded-2xl bg-[#FFF5FA] border border-[#FBCFE8] p-6 text-center space-y-3">
            <div className="w-11 h-11 rounded-2xl voomcut-gradient flex items-center justify-center text-white mx-auto">
              <Award className="w-5 h-5" />
            </div>
            <h2 className="text-sm font-bold text-[#831843]">
              VoomCut is in Free Creator Access
            </h2>
            <p className="text-xs text-[#9D174D] leading-relaxed">
              Every editing tool, export resolution, and template publishing feature is open to all creators with no subscription required. Payouts are currently paused while you build XP from Spark to Zenith.
            </p>
            <button
              type="button"
              onClick={onOpenTasksScreen}
              className="w-full h-9 rounded-xl voomcut-gradient text-white text-xs font-semibold cursor-pointer"
            >
              View Creation Tasks
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 z-40 bg-white text-[#831843] flex flex-col pt-[env(safe-area-inset-top,0px)] pb-[env(safe-area-inset-bottom,0px)]">
      {/* Header: < Back, Reward Center + subtitle, Rules */}
      <header className="shrink-0 h-13 border-b border-[#FBCFE8] bg-white/95 backdrop-blur-md px-3 sm:px-6 flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={onBack}
          aria-label="Back to Profile"
          className="w-10 h-10 rounded-xl flex items-center justify-center text-[#9D174D] hover:text-[#831843] hover:bg-[#FFF5FA] cursor-pointer touch-manipulation shrink-0"
        >
          <ChevronLeft className="w-5 h-5" />
        </button>

        <div className="text-center min-w-0">
          <h1 className="text-sm font-bold text-[#831843] leading-tight truncate">
            Reward Center
          </h1>
          <p className="text-[10.5px] text-[#BE185D] leading-tight truncate">
            Updated today
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowRulesModal(true)}
          className="h-9 px-2.5 rounded-xl text-xs font-semibold text-[#9D174D] hover:text-[#831843] hover:bg-[#FFF5FA] cursor-pointer touch-manipulation shrink-0"
        >
          Rules
        </button>
      </header>

      {/* Main Content */}
      <div className="flex-1 min-h-0 overflow-y-auto voomcut-scroll">
        <div className="max-w-3xl mx-auto px-3.5 sm:px-6 py-3.5 space-y-3 pb-12">
          {/* 1. Top Balance Card */}
          <section className="rounded-2xl bg-[#FFF5FA] border border-[#FBCFE8] overflow-hidden">
            <div className="p-3.5 flex items-center justify-between gap-3">
              <div>
                <div className="text-[11px] font-medium text-[#BE185D]">
                  Available balance
                </div>
                <div className="font-mono-tabular text-2xl font-bold voomcut-gradient-text mt-0.5">
                  ${metrics.availableBalance.toFixed(2)}
                </div>
              </div>

              <button
                type="button"
                onClick={handleOpenPayoutSheet}
                className="h-8 px-3.5 rounded-xl voomcut-gradient text-white text-xs font-semibold shadow-sm hover:opacity-95 active:scale-[0.98] transition-all cursor-pointer touch-manipulation shrink-0"
              >
                Payouts
              </button>
            </div>

            {/* Earnings & Credits Rows */}
            <div className="border-t border-[#FBCFE8] divide-y divide-[#FBCFE8]">
              <button
                type="button"
                onClick={() => setShowLedgerModal('earnings')}
                className="w-full px-3.5 py-2.5 flex items-center justify-between gap-2 text-left hover:bg-[#FFE4F1]/60 transition-colors cursor-pointer touch-manipulation"
              >
                <div className="grid grid-cols-2 gap-4 flex-1 min-w-0">
                  <div>
                    <div className="text-[10.5px] text-[#BE185D]">
                      Last 7 days
                    </div>
                    <div className="font-mono-tabular text-xs font-semibold text-[#831843]">
                      ${metrics.last7DaysEarnings.toFixed(2)}
                    </div>
                  </div>
                  <div>
                    <div className="text-[10.5px] text-[#BE185D]">Total</div>
                    <div className="font-mono-tabular text-xs font-semibold text-[#831843]">
                      ${metrics.totalEarnings.toFixed(2)}
                    </div>
                  </div>
                </div>
                <ChevronRight className="w-4 h-4 text-[#BE185D] shrink-0" />
              </button>

              <button
                type="button"
                onClick={() => setShowLedgerModal('credits')}
                className="w-full px-3.5 py-2.5 flex items-center justify-between gap-2 text-left hover:bg-[#FFE4F1]/60 transition-colors cursor-pointer touch-manipulation"
              >
                <div className="grid grid-cols-2 gap-4 flex-1 min-w-0">
                  <div>
                    <div className="text-[10.5px] text-[#BE185D]">
                      Last 7 days credits
                    </div>
                    <div className="font-mono-tabular text-xs font-semibold text-[#831843]">
                      {metrics.last7DaysCredits}
                    </div>
                  </div>
                  <div>
                    <div className="text-[10.5px] text-[#BE185D]">
                      Total credits
                    </div>
                    <div className="font-mono-tabular text-xs font-semibold text-[#831843]">
                      {metrics.totalCredits}
                    </div>
                  </div>
                </div>
                <ChevronRight className="w-4 h-4 text-[#BE185D] shrink-0" />
              </button>
            </div>
          </section>

          {/* 2. Video / AI Video Toggle Pills */}
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setProgram('video')}
              className={`h-8 px-3.5 rounded-full text-xs font-semibold transition-all cursor-pointer touch-manipulation ${
                program === 'video'
                  ? 'voomcut-gradient text-white shadow-sm'
                  : 'bg-[#FFF5FA] border border-[#FBCFE8] text-[#BE185D] hover:text-[#831843]'
              }`}
            >
              Video
            </button>
            <button
              type="button"
              onClick={() => setProgram('ai-video')}
              className={`h-8 px-3.5 rounded-full text-xs font-semibold flex items-center gap-1 transition-all cursor-pointer touch-manipulation ${
                program === 'ai-video'
                  ? 'voomcut-gradient text-white shadow-sm'
                  : 'bg-[#FFF5FA] border border-[#FBCFE8] text-[#BE185D] hover:text-[#831843]'
              }`}
            >
              <Sparkles className="w-3 h-3" />
              <span>AI video</span>
            </button>
          </div>

          {/* 3. Dismissible Info Banner */}
          {showBanner && (
            <div className="rounded-xl bg-[#FFF5FA] border border-[#FBCFE8] px-3 py-2.5 flex items-start justify-between gap-2.5">
              <div className="flex items-start gap-2 min-w-0">
                <Info className="w-3.5 h-3.5 text-[#FF2E93] shrink-0 mt-0.5" />
                <p className="text-[11px] text-[#9D174D] leading-snug">
                  {program === 'video'
                    ? 'Bonuses settle weekly once your published Voomcut templates reach qualified exports and creator uses.'
                    : 'AI video bonuses pay higher rates when your templates feature Voomcut AI effects, captions, or smart cuts.'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowBanner(false)}
                aria-label="Dismiss notice"
                className="w-6 h-6 rounded-md flex items-center justify-center text-[#BE185D] hover:text-[#831843] shrink-0 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {/* 4. Program Card with Weekly Bonus, Rate & Circular Progress Ring */}
          <section className="rounded-2xl bg-[#FFF5FA] border border-[#FBCFE8] p-4 space-y-3.5">
            <div className="flex items-center justify-between gap-3">
              <div className="min-w-0 space-y-0.5">
                <h2 className="text-sm font-bold text-[#831843] truncate">
                  {activeProgramStats.title}
                </h2>
                <p className="text-[11px] text-[#BE185D]">
                  {activeProgramStats.subtitle}
                </p>
              </div>

              {/* Clean Circular Progress Ring */}
              <div className="relative w-20 h-20 flex items-center justify-center shrink-0">
                <svg className="w-20 h-20 -rotate-90" viewBox="0 0 80 80">
                  <defs>
                    <linearGradient
                      id="vc-reward-ring-grad"
                      x1="0%"
                      y1="0%"
                      x2="100%"
                      y2="100%"
                    >
                      <stop offset="0%" stopColor="#DB2777" />
                      <stop offset="50%" stopColor="#FF2E93" />
                      <stop offset="100%" stopColor="#FF85C0" />
                    </linearGradient>
                  </defs>
                  <circle
                    cx="40"
                    cy="40"
                    r={radius}
                    fill="none"
                    stroke="#FBCFE8"
                    strokeWidth="6"
                  />
                  <circle
                    cx="40"
                    cy="40"
                    r={radius}
                    fill="none"
                    stroke="url(#vc-reward-ring-grad)"
                    strokeWidth="6"
                    strokeLinecap="round"
                    strokeDasharray={circumference}
                    strokeDashoffset={strokeOffset}
                  />
                </svg>
                <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                  <span className="font-mono-tabular text-xs font-bold text-[#831843]">
                    {activeProgramStats.progressPct}%
                  </span>
                  <span className="text-[9px] text-[#BE185D]">Goal</span>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2 pt-1 border-t border-[#FBCFE8]">
              <div className="rounded-xl bg-white border border-[#FBCFE8] p-2.5">
                <div className="text-[10.5px] text-[#BE185D]">
                  Weekly bonus to date
                </div>
                <div className="font-mono-tabular text-base font-bold voomcut-gradient-text mt-0.5">
                  ${activeProgramStats.weeklyBonus.toFixed(2)}
                </div>
              </div>

              <div className="rounded-xl bg-white border border-[#FBCFE8] p-2.5">
                <div className="text-[10.5px] text-[#BE185D]">Bonus rate</div>
                <div className="font-mono-tabular text-sm font-bold text-[#831843] mt-0.5">
                  {activeProgramStats.bonusRate}
                </div>
              </div>
            </div>

            <div className="flex items-center justify-between text-[11px] text-[#BE185D] px-0.5">
              <span>Qualified uses this cycle</span>
              <span className="font-mono-tabular text-[#831843] font-semibold">
                {activeProgramStats.qualifiedCount} /{' '}
                {activeProgramStats.targetCount}
              </span>
            </div>
          </section>

          {/* 5. Quick Actions */}
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={onOpenTasksScreen}
              className="h-10 rounded-xl voomcut-gradient text-white text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer touch-manipulation"
            >
              <Award className="w-3.5 h-3.5" />
              <span>Creation tasks</span>
            </button>
            <button
              type="button"
              onClick={onOpenApplyCreator}
              className="h-10 rounded-xl bg-[#FFF5FA] border border-[#FBCFE8] hover:border-[#FF2E93] text-xs font-semibold text-[#831843] flex items-center justify-center gap-1.5 cursor-pointer touch-manipulation"
            >
              <Coins className="w-3.5 h-3.5 text-[#FF2E93]" />
              <span>
                {profile.isCreator ? 'Creator Tier' : 'Apply Creator'}
              </span>
            </button>
          </div>
        </div>
      </div>

      {/* Rules Modal */}
      {showRulesModal && (
        <div
          className="fixed inset-0 z-50 bg-[#831843]/45 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full sm:max-w-md rounded-t-3xl sm:rounded-2xl bg-white border border-[#FBCFE8] overflow-hidden shadow-2xl pb-[env(safe-area-inset-bottom,0px)]">
            <div className="px-4 py-3 border-b border-[#FBCFE8] flex items-center justify-between bg-[#FFF5FA]">
              <h2 className="text-sm font-bold text-[#831843]">
                Voomcut Reward Center Rules
              </h2>
              <button
                type="button"
                onClick={() => setShowRulesModal(false)}
                aria-label="Close rules"
                className="w-8 h-8 rounded-lg flex items-center justify-center text-[#BE185D] hover:text-[#831843] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-4 space-y-2.5 text-xs text-[#9D174D] leading-relaxed">
              <p>
                Approved Voomcut Creators earn weekly rewards when other editors use, swap clips, and export templates posted from their account.
              </p>
              <p className="text-[#BE185D]">
                Templates must pass Voomcut&apos;s Audio &amp; Copyright Check and remain public. Payouts unlock once your available balance reaches $10.00.
              </p>
              <button
                type="button"
                onClick={() => setShowRulesModal(false)}
                className="w-full h-9 rounded-xl voomcut-gradient text-white text-xs font-semibold cursor-pointer"
              >
                Got it
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Payouts Request & History Sheet */}
      {showPayoutsModal && (
        <div
          className="fixed inset-0 z-50 bg-[#831843]/45 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Voomcut Payouts"
        >
          <div className="w-full sm:max-w-md max-h-[90dvh] rounded-t-3xl sm:rounded-2xl bg-white border border-[#FBCFE8] overflow-hidden shadow-2xl flex flex-col pb-[env(safe-area-inset-bottom,0px)]">
            <div className="px-4 py-3 border-b border-[#FBCFE8] flex items-center justify-between shrink-0 bg-[#FFF5FA]">
              <div className="flex items-center gap-2">
                <Wallet className="w-4 h-4 text-[#FF2E93]" />
                <h2 className="text-sm font-bold text-[#831843]">Payout Request</h2>
              </div>
              <button
                type="button"
                onClick={() => setShowPayoutsModal(false)}
                aria-label="Close payouts"
                className="w-8 h-8 rounded-lg flex items-center justify-center text-[#BE185D] hover:text-[#831843] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 min-h-0 overflow-y-auto voomcut-scroll p-4 space-y-3.5">
              <div className="rounded-xl bg-[#FFF5FA] border border-[#FBCFE8] p-3 flex items-center justify-between gap-2">
                <div>
                  <div className="text-[10.5px] text-[#BE185D]">
                    Available for withdrawal
                  </div>
                  <div className="font-mono-tabular text-lg font-bold voomcut-gradient-text">
                    ${metrics.availableBalance.toFixed(2)}
                  </div>
                </div>
                {metrics.requestedTotal > 0 && (
                  <div className="text-right">
                    <div className="text-[10px] text-[#BE185D]">Requested</div>
                    <div className="font-mono-tabular text-xs font-semibold text-[#831843]">
                      ${metrics.requestedTotal.toFixed(2)}
                    </div>
                  </div>
                )}
              </div>

              <form onSubmit={(e) => void handleSubmitPayout(e)} className="space-y-3">
                <div className="space-y-1.5">
                  <label className="block text-[11px] font-semibold text-[#9D174D]">
                    Payout method
                  </label>
                  <div className="grid grid-cols-2 gap-1.5">
                    {PAYOUT_METHODS.map((method) => {
                      const active = payoutMethod === method;
                      return (
                        <button
                          key={method}
                          type="button"
                          onClick={() => setPayoutMethod(method)}
                          className={`h-8 px-2.5 rounded-lg border text-[11px] font-semibold transition-colors cursor-pointer ${
                            active
                              ? 'bg-[#FFE4F1] border-[#FF2E93] text-[#831843]'
                              : 'bg-[#FFF5FA] border-[#FBCFE8] text-[#BE185D] hover:text-[#831843]'
                          }`}
                        >
                          {method}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="space-y-1">
                  <div className="flex items-center justify-between">
                    <label className="text-[11px] font-semibold text-[#9D174D]">
                      Amount (USD · min $10.00)
                    </label>
                    {metrics.availableBalance >= 10 && (
                      <button
                        type="button"
                        onClick={() =>
                          setPayoutAmount(metrics.availableBalance.toFixed(2))
                        }
                        className="text-[10.5px] font-semibold text-[#DB2777] hover:underline cursor-pointer"
                      >
                        Use Max
                      </button>
                    )}
                  </div>
                  <input
                    type="number"
                    step="0.01"
                    min="10"
                    max={Math.max(10, metrics.availableBalance)}
                    value={payoutAmount}
                    onChange={(e) => setPayoutAmount(e.target.value)}
                    placeholder="10.00"
                    className="w-full h-9 px-3 rounded-xl bg-[#FFF5FA] border border-[#FBCFE8] text-xs font-mono-tabular text-[#831843] placeholder-[#C04A80] focus:outline-none focus:border-[#FF2E93]"
                  />
                </div>

                <div className="space-y-1">
                  <label className="block text-[11px] font-semibold text-[#9D174D]">
                    {payoutMethod === 'PayPal'
                      ? 'PayPal email'
                      : payoutMethod === 'Bank Transfer'
                        ? 'Bank / IBAN or routing handle'
                        : payoutMethod === 'Mobile Money'
                          ? 'Mobile wallet number'
                          : 'Stripe account email / ID'}
                  </label>
                  <input
                    type="text"
                    maxLength={120}
                    value={payoutAccount}
                    onChange={(e) => setPayoutAccount(e.target.value)}
                    placeholder="Enter payout destination"
                    className="w-full h-9 px-3 rounded-xl bg-[#FFF5FA] border border-[#FBCFE8] text-xs text-[#831843] placeholder-[#C04A80] focus:outline-none focus:border-[#FF2E93]"
                  />
                </div>

                <div className="space-y-1">
                  <label className="block text-[11px] font-semibold text-[#9D174D]">
                    Note (optional)
                  </label>
                  <input
                    type="text"
                    maxLength={140}
                    value={payoutNote}
                    onChange={(e) => setPayoutNote(e.target.value)}
                    placeholder="Invoice or settlement reference"
                    className="w-full h-9 px-3 rounded-xl bg-[#FFF5FA] border border-[#FBCFE8] text-xs text-[#831843] placeholder-[#C04A80] focus:outline-none focus:border-[#FF2E93]"
                  />
                </div>

                {payoutError && (
                  <p className="text-[11px] text-[#9D174D] bg-[#FFE4F1] border border-[#FF2E93] rounded-xl px-3 py-2">
                    {payoutError}
                  </p>
                )}

                {payoutSuccess && (
                  <div className="text-[11px] text-[#831843] bg-[#FFE4F1] border border-[#FF2E93]/50 rounded-xl px-3 py-2 flex items-center gap-1.5">
                    <CheckCircle2 className="w-3.5 h-3.5 text-[#FF2E93] shrink-0" />
                    <span>{payoutSuccess}</span>
                  </div>
                )}

                {profile.isCreator ? (
                  <button
                    type="submit"
                    disabled={payoutBusy || metrics.availableBalance < 10}
                    className="w-full h-9 rounded-xl voomcut-gradient text-white text-xs font-semibold disabled:opacity-45 cursor-pointer"
                  >
                    {payoutBusy
                      ? 'Submitting request...'
                      : metrics.availableBalance < 10
                        ? 'Minimum $10.00 needed to request'
                        : 'Submit Payout Request'}
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      setShowPayoutsModal(false);
                      onOpenApplyCreator();
                    }}
                    className="w-full h-9 rounded-xl voomcut-gradient text-white text-xs font-semibold cursor-pointer"
                  >
                    Apply to Unlock Payouts
                  </button>
                )}
              </form>

              {/* Payout History */}
              <div className="pt-2 border-t border-[#FBCFE8] space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-[#831843]">
                    Payout History
                  </span>
                  <span className="text-[10.5px] font-mono-tabular text-[#BE185D]">
                    {payoutHistory.length} request
                    {payoutHistory.length === 1 ? '' : 's'}
                  </span>
                </div>

                {payoutHistory.length === 0 ? (
                  <p className="text-[11px] text-[#BE185D] rounded-xl bg-[#FFF5FA] border border-[#FBCFE8] p-3 text-center">
                    No payout requests submitted yet.
                  </p>
                ) : (
                  <div className="space-y-1.5">
                    {payoutHistory.map((item) => (
                      <div
                        key={item.id}
                        className="rounded-xl bg-[#FFF5FA] border border-[#FBCFE8] p-2.5 flex items-center justify-between gap-2"
                      >
                        <div className="min-w-0">
                          <div className="text-xs font-semibold text-[#831843] truncate">
                            {item.method} · {item.accountSummary}
                          </div>
                          <div className="text-[10px] text-[#BE185D] flex items-center gap-1 mt-0.5">
                            <Clock className="w-2.5 h-2.5" />
                            <span>
                              {new Date(item.createdAt).toLocaleDateString()}
                            </span>
                          </div>
                        </div>

                        <div className="text-right shrink-0 space-y-0.5">
                          <div className="font-mono-tabular text-xs font-bold text-[#831843]">
                            ${item.amountUsd.toFixed(2)}
                          </div>
                          <span
                            className={`inline-block px-1.5 py-0.5 rounded text-[9px] font-semibold border ${
                              item.status === 'Paid'
                                ? 'bg-[#FFE4F1] border-[#FF2E93] text-[#DB2777]'
                                : item.status === 'Processing'
                                  ? 'bg-[#FFF5FA] border-[#FF2E93]/50 text-[#FF2E93]'
                                  : 'bg-white border-[#FBCFE8] text-[#9D174D]'
                            }`}
                          >
                            {item.status}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Earnings / Credits Breakdown Modal */}
      {showLedgerModal && (
        <div
          className="fixed inset-0 z-50 bg-[#831843]/45 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full sm:max-w-md rounded-t-3xl sm:rounded-2xl bg-white border border-[#FBCFE8] overflow-hidden shadow-2xl pb-[env(safe-area-inset-bottom,0px)]">
            <div className="px-4 py-3 border-b border-[#FBCFE8] flex items-center justify-between bg-[#FFF5FA]">
              <div className="flex items-center gap-2">
                <DollarSign className="w-4 h-4 text-[#FF2E93]" />
                <h2 className="text-sm font-bold text-[#831843]">
                  {showLedgerModal === 'earnings'
                    ? 'Earnings Breakdown'
                    : 'Creator Credits Breakdown'}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setShowLedgerModal(null)}
                aria-label="Close breakdown"
                className="w-8 h-8 rounded-lg flex items-center justify-center text-[#BE185D] hover:text-[#831843] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-4 space-y-2.5 text-xs">
              {showLedgerModal === 'earnings' ? (
                <>
                  <div className="rounded-xl bg-[#FFF5FA] border border-[#FBCFE8] p-3 flex items-center justify-between">
                    <span className="text-[#BE185D]">Last 7 days</span>
                    <span className="font-mono-tabular font-bold text-[#831843]">
                      ${metrics.last7DaysEarnings.toFixed(2)}
                    </span>
                  </div>
                  <div className="rounded-xl bg-[#FFF5FA] border border-[#FBCFE8] p-3 flex items-center justify-between">
                    <span className="text-[#BE185D]">30 days total</span>
                    <span className="font-mono-tabular font-bold voomcut-gradient-text">
                      ${metrics.totalEarnings.toFixed(2)}
                    </span>
                  </div>
                </>
              ) : (
                <>
                  <div className="rounded-xl bg-[#FFF5FA] border border-[#FBCFE8] p-3 flex items-center justify-between">
                    <span className="text-[#BE185D]">Last 7 days credits</span>
                    <span className="font-mono-tabular font-bold text-[#831843]">
                      {metrics.last7DaysCredits}
                    </span>
                  </div>
                  <div className="rounded-xl bg-[#FFF5FA] border border-[#FBCFE8] p-3 flex items-center justify-between">
                    <span className="text-[#BE185D]">Total credits</span>
                    <span className="font-mono-tabular font-bold text-[#DB2777]">
                      {metrics.totalCredits}
                    </span>
                  </div>
                </>
              )}
              <button
                type="button"
                onClick={() => setShowLedgerModal(null)}
                className="w-full h-9 rounded-xl bg-[#FFF5FA] border border-[#FBCFE8] text-xs font-semibold text-[#831843] cursor-pointer mt-1"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
