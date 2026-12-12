import { useEffect, useRef, useState } from 'react';
import { invoke } from '@tauri-apps/api/core';
import { isTauriRuntime } from '../tauriApiBridge';
import { useStudyStore } from '../store/useStudyStore';
import type { StudySession } from '../types';

interface HollowBrainProps {
  isLocked: boolean;
  setIsLocked: (locked: boolean) => void;
}

interface HollowStats {
  logged_today: number;
  daily_goal: number;
  withered_trees: number;
  total_trees: number;
  streak: number;
  idle_minutes: number;
  last_tracked: string;
}

interface ChatMessage {
  id: number;
  role: 'user' | 'hollow';
  text: string;
}

const TYPE_SPEED_MS = 18;

const OFFLINE_REPLY =
  'The Hollow only speaks inside the desktop app. TIME TO SWITCH.';
const FAILED_REPLY =
  'Even my shadow is failing me now. Try again. TIME TO SWITCH.';

function dayKey(timestamp: number): string {
  const date = new Date(timestamp);
  return `${date.getFullYear()}-${date.getMonth()}-${date.getDate()}`;
}

function computeStreak(sessions: StudySession[]): number {
  const days = new Set(sessions.map((session) => dayKey(session.timestamp)));
  const cursor = new Date();
  cursor.setHours(0, 0, 0, 0);

  // A day without a session yet does not break yesterday's streak.
  if (!days.has(dayKey(cursor.getTime()))) {
    cursor.setDate(cursor.getDate() - 1);
  }

  let streak = 0;
  while (days.has(dayKey(cursor.getTime()))) {
    streak += 1;
    cursor.setDate(cursor.getDate() - 1);
  }
  return streak;
}

function HollowFigure({ isLocked }: { isLocked: boolean }) {
  return (
    <div className={`hollow-brain-figure ${isLocked ? 'locked' : 'free'}`}>
      <svg viewBox="0 0 120 120" role="img" aria-label="The Hollow">
        <circle className="hollow-aura" cx="60" cy="60" r="46" />
        <path
          className="hollow-cloak"
          d="M60 16 C43 16 32 30 32 47 C32 57 35 64 33 78 L27 106 L93 106 L87 78 C85 64 88 57 88 47 C88 30 77 16 60 16 Z"
        />
        <path
          className="hollow-face"
          d="M60 29 C49 29 43 38 43 48 C43 58 50 66 60 66 C70 66 77 58 77 48 C77 38 71 29 60 29 Z"
        />
        <circle className="hollow-eye" cx="52" cy="47" r="3.2" />
        <circle className="hollow-eye" cx="68" cy="47" r="3.2" />
        <path className="hollow-mouth" d="M52 57 Q60 61 68 57" />
        <g className="hollow-chains">
          <path d="M18 38 L38 50" />
          <path d="M16 58 L36 60" />
          <path d="M20 80 L38 70" />
          <path d="M102 38 L82 50" />
          <path d="M104 58 L84 60" />
          <path d="M100 80 L82 70" />
        </g>
      </svg>
    </div>
  );
}

export function HollowBrain({ isLocked, setIsLocked }: HollowBrainProps) {
  const sessions = useStudyStore((state) => state.sessions);
  const dailyGoalHours = useStudyStore((state) => state.dailyGoalHours);
  const plantedTrees = useStudyStore((state) => state.plantedTrees);

  const [input, setInput] = useState('');
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [pending, setPending] = useState(false);
  const [greeted, setGreeted] = useState(false);
  const [revealedId, setRevealedId] = useState<number | null>(null);
  const [revealCount, setRevealCount] = useState(0);

  const nextId = useRef(1);
  const lastActivity = useRef(Date.now());
  const pendingRef = useRef(false);
  const conversationRef = useRef<HTMLDivElement>(null);
  const greetedRef = useRef(false);

  const buildStats = (): HollowStats => {
    const startOfDay = new Date();
    startOfDay.setHours(0, 0, 0, 0);

    const todaySessions = sessions.filter(
      (session) => session.timestamp >= startOfDay.getTime(),
    );
    const loggedToday = Math.round(
      todaySessions.reduce(
        (total, session) => total + session.durationMinutes,
        0,
      ),
    );
    const lastSession = [...sessions].sort(
      (a, b) => b.timestamp - a.timestamp,
    )[0];

    return {
      logged_today: loggedToday,
      daily_goal: Math.round(dailyGoalHours * 60),
      withered_trees: plantedTrees.filter(
        (tree) => tree.status === 'withered',
      ).length,
      total_trees: plantedTrees.length,
      streak: computeStreak(sessions),
      idle_minutes: Math.max(
        0,
        Math.floor((Date.now() - lastActivity.current) / 60_000),
      ),
      last_tracked: lastSession
        ? `${lastSession.subjectName} (${lastSession.durationMinutes}m)`
        : 'nothing',
    };
  };

  const pushHollowMessage = (text: string) => {
    const id = nextId.current++;
    setMessages((previous) => [...previous, { id, role: 'hollow', text }]);
    setRevealedId(id);
    setRevealCount(0);
  };

  const askHollow = async (text: string) => {
    if (pendingRef.current) return;
    pendingRef.current = true;
    setPending(true);
    try {
      if (!isTauriRuntime()) {
        pushHollowMessage(OFFLINE_REPLY);
        return;
      }
      const reply = await invoke<string>('get_hollow_reply', {
        input: text,
        stats: buildStats(),
      });
      pushHollowMessage(reply);
    } catch (error) {
      console.error('Hollow reply failed:', error);
      pushHollowMessage(FAILED_REPLY);
    } finally {
      pendingRef.current = false;
      setPending(false);
    }
  };

  // Greet once per mount, using the same Rust brain as every other reply.
  useEffect(() => {
    if (greetedRef.current) return;
    greetedRef.current = true;
    setGreeted(true);
    void askHollow('hello');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Track user activity so the Hollow can complain about idle time.
  useEffect(() => {
    const bump = () => {
      lastActivity.current = Date.now();
    };
    window.addEventListener('pointermove', bump, { passive: true });
    window.addEventListener('pointerdown', bump, { passive: true });
    window.addEventListener('keydown', bump);
    window.addEventListener('focus', bump);
    return () => {
      window.removeEventListener('pointermove', bump);
      window.removeEventListener('pointerdown', bump);
      window.removeEventListener('keydown', bump);
      window.removeEventListener('focus', bump);
    };
  }, []);

  // Typewriter effect for the newest Hollow line.
  useEffect(() => {
    if (revealedId === null) return;
    const message = messages.find((item) => item.id === revealedId);
    if (!message || revealCount >= message.text.length) return;

    const timer = window.setTimeout(() => {
      setRevealCount((count) => count + 1);
    }, TYPE_SPEED_MS);

    return () => window.clearTimeout(timer);
  }, [revealedId, revealCount, messages]);

  // Keep the conversation pinned to the newest line.
  useEffect(() => {
    const node = conversationRef.current;
    if (node) node.scrollTop = node.scrollHeight;
  }, [messages, revealCount, pending]);

  // Mirror the lock state into Rust for the current session.
  useEffect(() => {
    if (!isTauriRuntime()) return;
    void invoke('set_hollow_lock', { locked: isLocked }).catch(() => {});
  }, [isLocked]);

  const send = () => {
    const text = input.trim();
    if (!text || isLocked || pendingRef.current) return;

    const id = nextId.current++;
    setMessages((previous) => [...previous, { id, role: 'user', text }]);
    setInput('');
    lastActivity.current = Date.now();
    void askHollow(text);
  };

  const handleKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Enter') {
      event.preventDefault();
      send();
    } else if (event.key === 'Escape') {
      setInput('');
    }
  };

  const typing = (() => {
    if (revealedId === null) return false;
    const message = messages.find((item) => item.id === revealedId);
    return !!message && revealCount < message.text.length;
  })();

  return (
    <div
      className={`hollow-brain-view ${isLocked ? 'is-locked' : 'is-free'}`}
    >
      <header className="hollow-brain-header">
        <div>
          <h2 className="hollow-brain-title">Inner Hollow</h2>
          <p className="hollow-brain-subtitle">
            Your shadow is offline, unfiltered, and unimpressed.
          </p>
        </div>
        <div
          className={`hollow-brain-state ${isLocked ? 'locked' : 'free'}`}
          title={isLocked ? 'The Hollow is locked' : 'The Hollow is free'}
        >
          <span className="hollow-brain-state-dot" />
          {isLocked ? 'LOCKED' : 'FREE'}
        </div>
      </header>

      <section className="hollow-brain-stage">
        <HollowFigure isLocked={isLocked} />
        <div className="hollow-brain-controls">
          <button
            type="button"
            className={`hollow-brain-btn ${isLocked ? '' : 'active'}`}
            onClick={() => setIsLocked(false)}
            aria-pressed={!isLocked}
          >
            FREE
          </button>
          <button
            type="button"
            className={`hollow-brain-btn ${isLocked ? 'active' : ''}`}
            onClick={() => setIsLocked(true)}
            aria-pressed={isLocked}
          >
            LOCK
          </button>
        </div>
      </section>

      <section
        className="hollow-brain-conversation"
        ref={conversationRef}
        aria-live="polite"
      >
        {greeted && messages.length === 0 && !pending && (
          <p className="hollow-brain-empty">The Hollow is watching.</p>
        )}
        {messages.map((message) => {
          const isRevealed = message.id === revealedId;
          const shownText = isRevealed
            ? message.text.slice(0, revealCount)
            : message.text;
          return (
            <div
              key={message.id}
              className={`hollow-brain-message ${message.role}`}
            >
              {message.role === 'hollow' && (
                <span className="hollow-brain-speaker">HOLLOW</span>
              )}
              <p>
                {shownText}
                {isRevealed && typing && (
                  <span className="hollow-brain-caret" aria-hidden="true" />
                )}
              </p>
            </div>
          );
        })}
        {pending && (
          <div className="hollow-brain-message hollow pending">
            <span className="hollow-brain-speaker">HOLLOW</span>
            <p className="hollow-brain-thinking">
              <span />
              <span />
              <span />
            </p>
          </div>
        )}
      </section>

      <div className="hollow-brain-input-area">
        <input
          type="text"
          value={input}
          onChange={(event) => setInput(event.target.value)}
          onKeyDown={handleKeyDown}
          placeholder={
            isLocked ? 'The Hollow is locked.' : 'Say something to the Hollow...'
          }
          disabled={isLocked}
          aria-label="Message the Inner Hollow"
        />
        <button
          type="button"
          className="hollow-brain-btn-small"
          onClick={send}
          disabled={isLocked || pending || input.trim().length === 0}
        >
          Send
        </button>
      </div>
      {isLocked && (
        <p className="hollow-brain-locked-hint">
          Free him first. Nothing speaks from a cage.
        </p>
      )}
    </div>
  );
}
