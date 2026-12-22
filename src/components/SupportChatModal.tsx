import {type FormEvent, useEffect, useRef, useState} from 'react';
import {
  Bell,
  LogIn,
  MessageSquare,
  Send,
  ShieldCheck,
  X,
} from 'lucide-react';
import type {SupportMessage} from '../types/editor';
import {formatRelativeTime} from '../utils/timecode';
import {useVisualViewport} from '../utils/useVisualViewport';

interface SupportChatModalProps {
  authUser: {id: string; email?: string} | null;
  messages: SupportMessage[];
  sending: boolean;
  unreadBroadcastsCount: number;
  onSendMessage: (body: string) => Promise<{ok: boolean; error?: string}>;
  onOpenAuth: () => void;
  onOpenAnnouncements: () => void;
  onClose: () => void;
}

export function SupportChatModal({
  authUser,
  messages,
  sending,
  unreadBroadcastsCount,
  onSendMessage,
  onOpenAuth,
  onOpenAnnouncements,
  onClose,
}: SupportChatModalProps) {
  const [draft, setDraft] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const bottomRef = useRef<HTMLDivElement>(null);
  const sendingRef = useRef(false);
  const vp = useVisualViewport(true);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({behavior: 'smooth'});
  }, [messages.length]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const trimmed = draft.trim();
    if (!trimmed || !authUser || sendingRef.current) return;
    sendingRef.current = true;
    setErrorMsg(null);
    // Clear immediately so mobile typing feels instant
    setDraft('');
    try {
      const res = await onSendMessage(trimmed);
      if (!res.ok) {
        setDraft(trimmed);
        setErrorMsg(res.error || 'network unstable please try again later');
      }
    } catch {
      setDraft(trimmed);
      setErrorMsg('network unstable please try again later');
    } finally {
      sendingRef.current = false;
    }
  };

  return (
    <div
      className="fixed inset-x-0 z-[60] bg-[#831843]/45 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
      style={
        vp
          ? {top: `${vp.offsetTop}px`, height: `${vp.height}px`}
          : {top: 0, bottom: 0}
      }
      role="dialog"
      aria-modal="true"
      aria-labelledby="support-chat-title"
    >
      <div
        className={`w-full sm:max-w-md sm:h-[540px] rounded-t-2xl sm:rounded-2xl bg-white border border-[#F9A8D4] overflow-hidden shadow-2xl flex flex-col ${
          vp?.keyboardOpen ? 'h-full pb-0' : 'h-[82dvh] pb-[env(safe-area-inset-bottom,0px)]'
        }`}
      >
        {/* Compact Header */}
        <div className="px-4 py-3 border-b border-[#FBCFE8] bg-white flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-lg voomcut-gradient flex items-center justify-center text-white shrink-0">
              <MessageSquare className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h2
                id="support-chat-title"
                className="text-sm font-semibold text-[#831843] truncate"
              >
                Support / Message Voomcut
              </h2>
              <p className="text-[11px] text-[#9D174D] truncate">
                Direct live channel with Voomcut Admin Hub
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenAnnouncements();
              }}
              className="relative h-8 px-2.5 rounded-lg bg-[#FFF5FA] border border-[#FBCFE8] hover:border-[#FF2E93] text-[11px] font-medium text-[#831843] flex items-center gap-1 cursor-pointer touch-manipulation"
            >
              <Bell className="w-3.5 h-3.5 text-[#FF2E93]" />
              <span>Inbox</span>
              {unreadBroadcastsCount > 0 && (
                <span className="w-2 h-2 rounded-full bg-[#FF2E93]" />
              )}
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close support chat"
              className="w-8 h-8 flex items-center justify-center rounded-lg text-[#BE185D] hover:text-[#831843] hover:bg-[#FFF5FA] cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Message Stream */}
        <div className="flex-1 min-h-0 overflow-y-auto voomcut-scroll p-3.5 space-y-2.5 bg-[#FFF5FA]">
          {!authUser ? (
            <div className="h-full flex flex-col items-center justify-center text-center px-4 space-y-3">
              <div className="w-11 h-11 rounded-2xl bg-white border border-[#FBCFE8] flex items-center justify-center text-[#FF2E93]">
                <LogIn className="w-5 h-5" />
              </div>
              <div className="space-y-1 max-w-xs">
                <p className="text-xs font-semibold text-[#831843]">
                  Sign in to message Voomcut Support
                </p>
                <p className="text-[11px] text-[#9D174D] leading-relaxed">
                  Messages and admin replies sync in real time to your Voomcut account.
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenAuth();
                }}
                className="voomcut-gradient text-white text-xs font-semibold px-4 py-2 rounded-xl cursor-pointer touch-manipulation"
              >
                Sign In / Sign Up
              </button>
            </div>
          ) : messages.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-center px-4 space-y-2">
              <div className="w-10 h-10 rounded-xl bg-white border border-[#FBCFE8] flex items-center justify-center text-[#FF2E93]">
                <ShieldCheck className="w-5 h-5" />
              </div>
              <p className="text-xs font-semibold text-[#831843]">
                Start a conversation with Voomcut
              </p>
              <p className="text-[11px] text-[#9D174D] max-w-xs leading-relaxed">
                Ask about templates, creator verification, or report a bug. Admin replies appear here live.
              </p>
            </div>
          ) : (
            messages.map((msg) => {
              const isUser = msg.senderRole === 'user';
              return (
                <div
                  key={msg.id}
                  className={`flex flex-col ${isUser ? 'items-end' : 'items-start'}`}
                >
                  <div
                    className={`max-w-[82%] rounded-2xl px-3 py-2 text-xs leading-relaxed break-words ${
                      isUser
                        ? 'voomcut-gradient text-white rounded-br-sm'
                        : 'bg-white border border-[#FBCFE8] text-[#831843] rounded-bl-sm'
                    }`}
                  >
                    {!isUser && (
                      <div className="text-[10px] font-semibold text-[#DB2777] mb-0.5 flex items-center gap-1">
                        <ShieldCheck className="w-3 h-3" />
                        <span>Voomcut Admin</span>
                      </div>
                    )}
                    <p className="whitespace-pre-wrap">{msg.body}</p>
                  </div>
                  <span className="mt-1 px-1 text-[10px] font-mono-tabular text-[#BE185D]">
                    {formatRelativeTime(msg.createdAt)}
                  </span>
                </div>
              );
            })
          )}
          <div ref={bottomRef} />
        </div>

        {/* Error notice */}
        {errorMsg && (
          <div className="px-3.5 py-2 bg-[#FFE4F1] border-t border-[#FF2E93] text-[11px] text-[#DB2777] shrink-0">
            {errorMsg}
          </div>
        )}

        {/* Composer */}
        {authUser && (
          <form
            onSubmit={(e) => void handleSubmit(e)}
            className="p-2.5 border-t border-[#FBCFE8] bg-white flex items-center gap-2 shrink-0"
          >
            <input
              type="text"
              enterKeyHint="send"
              autoComplete="off"
              value={draft}
              maxLength={1000}
              onChange={(e) => setDraft(e.target.value)}
              placeholder="Write a message to Voomcut Admin..."
              className="flex-1 h-9 px-3 rounded-xl bg-[#FFF5F9] border border-[#F3E8EE] text-xs text-[#111827] placeholder-[#6B7280]/70 focus:outline-none focus:border-[#FF2E93]"
            />
            <button
              type="submit"
              disabled={!draft.trim()}
              aria-label="Send message"
              className="w-9 h-9 rounded-full bg-[#FF2E93] hover:bg-[#EC4899] text-white flex items-center justify-center disabled:opacity-45 cursor-pointer touch-manipulation shrink-0 transition active:scale-95"
            >
              <Send className="w-4 h-4" />
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
