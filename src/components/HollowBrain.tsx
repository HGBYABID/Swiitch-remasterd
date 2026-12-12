import { useEffect, useState } from 'react';

interface HollowBrainProps {
  isLocked: boolean;
  setIsLocked: (locked: boolean) => void;
  onReply: (input: string) => void;
}

export function HollowBrain({ isLocked, setIsLocked, onReply }: HollowBrainProps) {
  const [input, setInput] = useState('');
  const [display, setDisplay] = useState('');

  const sendReply = () => {
    const trimmed = input.trim();
    if (!trimmed) return;
    setInput('');
    onReply(trimmed);
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter') {
      sendReply();
    } else if (e.key === 'Escape') {
      setDisplay('');
    }
  };

  // Receive a reply line from the Rust backend via Tauri command.
  // The App.tsx layer wires up the Tauri event; this effect just ensures
  // the display state can be updated from outside if needed.
  useEffect(() => {
    // No-op: replies arrive through the App's event system.
    return () => {};
  }, []);

  // Typewriter effect for incoming lines.
  useEffect(() => {
    if (!display) return;
    const chars = display.split('');
    let i = 0;
    const timer = setInterval(() => {
      setDisplay((prev) => prev + chars[i]);
      i++;
      if (i >= chars.length) {
        clearInterval(timer);
      }
    }, 35);
    return () => clearInterval(timer);
  }, [display]);

  return (
    <div className="hollow-brain-view" style={{ display: isLocked ? 'block' : 'none' }}>
      <h2 className="hollow-brain-title">Inner Hollow</h2>

      {/* Figure visualization with locked state. */}
      <div className="hollow-brain-figure">
        <svg
          width={100}
          height={100}
          viewBox="0 0 24 24"
          fill="none"
          stroke={isLocked ? '#ff0000' : '#444'}
          strokeWidth={2}
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <circle cx="12" cy="18" r="3" stroke={isLocked ? '#ff0000' : '#444'} strokeWidth="2" fill="none" />
          <circle cx="12" cy="8" r="5" stroke={isLocked ? '#ff0000' : '#444'} strokeWidth="2" fill="none" />
          <circle cx="8" cy="9" r="1.5" stroke={isLocked ? '#ff0000' : '#444'} strokeWidth="2" fill="none" />
          <circle cx="16" cy="9" r="1.5" stroke={isLocked ? '#ff0000' : '#444'} strokeWidth="2" fill="none" />
          <path d="M8 13 Q12 16 16 13" stroke={isLocked ? '#ff0000' : '#444'} strokeWidth="2" fill="none" />
          <line x1="6" y1="8" x2="6" y2="16" stroke={isLocked ? '#ff0000' : '#444'} strokeWidth="1.5" strokeDasharray="4 2" />
          <line x1="18" y1="8" x2="18" y2="16" stroke={isLocked ? '#ff0000' : '#444'} strokeWidth="1.5" strokeDasharray="4 2" />
        </svg>
      </div>

      {/* Lock/Free buttons. */}
      <div className="hollow-brain-controls">
        <button
          className="hollow-brain-btn"
          onClick={() => setIsLocked(!isLocked)}
          disabled={isLocked}
        >
          FREE
        </button>
        <button
          className="hollow-brain-btn"
          onClick={() => setIsLocked(true)}
          disabled={!isLocked}
        >
          LOCK
        </button>
      </div>

      {/* Typing area. */}
      <div className="hollow-brain-input-area">
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder="Type your message..."
          disabled={isLocked}
        />
        <button className="hollow-brain-btn-small" onClick={sendReply} disabled={isLocked}>
          Send
        </button>
      </div>

      {/* Reply area – Hollow's typed responses appear here. */}
      <div className="hollow-brain-reply-area" style={{ display: display ? 'block' : 'none' }}>
        <p className="hollow-brain-reply-text">{display}</p>
      </div>
    </div>
  );
}
