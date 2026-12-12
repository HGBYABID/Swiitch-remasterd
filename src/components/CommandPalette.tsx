import { useState, useCallback, useMemo, useEffect } from 'react';
import { useUIStore } from '../store/useUIStore';
import { useStudyStore } from '../store/useStudyStore';
import { useMusicStore } from '../store/useMusicStore';
import type { AppTab } from '../types';
import {
  SearchIcon,
  CloseIcon,
  DashboardIcon,
  PomodoroIcon,
  StopwatchIcon,
  TimerIcon,
  TreeIcon,
  TasksIcon,
  TargetIcon,
  MindMapIcon,
  NoteIcon,
  ChartPieIcon,
  MusicIcon,
  DownloadIcon,
  SparklesIcon,
  VideoIcon,
  CalculatorIcon,
  AIIcon,
  BookOpenIcon,
  PaletteIcon,
  EqualizerIcon,
  BellIcon,
  HollowIcon,
} from './Icons';

interface CommandPaletteProps {
  isOpen: boolean;
  onClose: () => void;
}

type CommandKind = 'tab' | 'subject' | 'task' | 'action';

interface CommandItem {
  kind: CommandKind;
  id: string;
  label: string;
  subtitle?: string;
  icon: React.ComponentType<{ size?: number; className?: string; color?: string }>;
  iconColor?: string;
  run: () => void;
}

const TAB_ICONS: Record<AppTab, React.ComponentType<{ size?: number; className?: string; color?: string }>> = {
  dashboard: DashboardIcon,
  pomodoro: PomodoroIcon,
  stopwatch: StopwatchIcon,
  timer: TimerIcon,
  forest: TreeIcon,
  tasks: TasksIcon,
  goals: TargetIcon,
  mindmaps: MindMapIcon,
  notes: NoteIcon,
  analytics: ChartPieIcon,
  music: MusicIcon,
  namida: DownloadIcon,
  remix: SparklesIcon,
  cinematic: VideoIcon,
  videoplay: VideoIcon,
  calculator: CalculatorIcon,
  ai: AIIcon,
  hollow: HollowIcon,
};

const TAB_LABELS: Record<AppTab, string> = {
  dashboard: 'Overview',
  pomodoro: 'Pomodoro Timer',
  stopwatch: 'Stopwatch',
  timer: 'Countdown Timer',
  forest: 'Forest',
  tasks: 'Tasks',
  goals: 'Goals',
  mindmaps: 'Mind Maps',
  notes: 'Notes',
  analytics: 'Analytics',
  music: 'Library',
  namida: 'Discover',
  remix: 'Remix Lab',
  cinematic: 'Cinema',
  videoplay: 'Video Play',
  calculator: 'Calculator',
  ai: 'AI Workspace',
  hollow: 'Inner Hollow',
};
export function CommandPalette({ isOpen, onClose }: CommandPaletteProps) {
  const [query, setQuery] = useState('');
  const [selectedIndex, setSelectedIndex] = useState(-1);
  const setActiveTab = useUIStore((state) => state.setActiveTab);
  const openPreferences = useUIStore((state) => state.openPreferences);
  const isHollowMode = useUIStore((state) => state.isHollowMode);
  const setIsHollowMode = useUIStore((state) => state.setIsHollowMode);
  const subjects = useStudyStore((state) => state.subjects);
  const setSelectedSubjectId = useStudyStore((state) => state.setSelectedSubjectId);
  const tasks = useStudyStore((state) => state.tasks);
  const setActiveTaskId = useStudyStore((state) => state.setActiveTaskId);
  const isPlaying = useMusicStore((state) => state.isPlaying);
  const setIsPlaying = useMusicStore((state) => state.setIsPlaying);
  useEffect(() => {
    if (isOpen) {
      setQuery('');
      setSelectedIndex(-1);
    }
  }, [isOpen]);
  const commands = useMemo<CommandItem[]>(() => {
    const items: CommandItem[] = [];
    (Object.keys(TAB_LABELS) as AppTab[]).forEach((tab) => {
      items.push({
        kind: 'tab',
        id: `tab:${tab}`,
        label: TAB_LABELS[tab],
        subtitle: `Switch to ${TAB_LABELS[tab]}`,
        icon: TAB_ICONS[tab],
        iconColor: '#8aa4bf',
        run: () => { setActiveTab(tab); onClose(); },
      });
    });
    subjects.forEach((subject) => {
      items.push({
        kind: 'subject',
        id: `subject:${subject.id}`,
        label: subject.name,
        subtitle: `Switch to subject • ${subject.name}`,
        icon: BookOpenIcon,
        iconColor: subject.color || '#a8a49a',
        run: () => { setSelectedSubjectId(subject.id); onClose(); },
      });
    });
    const pendingTasks = tasks.filter((t) => !t.completed);
    pendingTasks.forEach((task) => {
      items.push({
        kind: 'task',
        id: `task:${task.id}`,
        label: task.title,
        subtitle: 'Task',
        icon: TasksIcon,
        iconColor: '#d4a373',
        run: () => { setActiveTaskId(task.id); setActiveTab('pomodoro'); onClose(); },
      });
    });
    items.push(
      {
        kind: 'action',
        id: 'action:toggle-hollow',
        label: isHollowMode ? 'Switch to Human Mode' : 'Switch to Hollow Mode',
        subtitle: 'Toggle The Switch persona',
        icon: BellIcon,
        iconColor: isHollowMode ? '#d946ef' : '#8aa4bf',
        run: () => { setIsHollowMode(!isHollowMode); onClose(); },
      },
      {
        kind: 'action',
        id: 'action:toggle-music',
        label: isPlaying ? 'Pause Music' : 'Play Music',
        subtitle: 'Toggle playback',
        icon: MusicIcon,
        iconColor: '#c6ff00',
        run: () => { setIsPlaying(!isPlaying); onClose(); },
      },
      {
        kind: 'action',
        id: 'action:preferences',
        label: 'Preferences',
        subtitle: 'Open themes and settings',
        icon: PaletteIcon,
        iconColor: '#c084fc',
        run: () => { openPreferences('themes'); onClose(); },
      },
      {
        kind: 'action',
        id: 'action:sound-eq',
        label: 'Sound & EQ',
        subtitle: 'Open equalizer and audio settings',
        icon: EqualizerIcon,
        iconColor: '#38bdf8',
        run: () => { openPreferences('layout'); onClose(); },
      },
    );
    return items;
  }, [query, setActiveTab, onClose, subjects, setSelectedSubjectId, tasks, setActiveTaskId, isHollowMode, setIsHollowMode, isPlaying, setIsPlaying, openPreferences]);
  const filtered = useMemo(() => {
    if (!query.trim()) return commands;
    const q = query.toLowerCase();
    return commands.filter((c) => {
      const text = (c.label + ' ' + (c.subtitle || '')).toLowerCase();
      let qi = 0;
      for (const ch of text) {
        if (ch === q[qi]) qi++;
        if (qi === q.length) return true;
      }
      return false;
    });
  }, [commands, query]);

  const handleKeyDown = useCallback((e: KeyboardEvent) => {
    if (e.key === 'Escape') { onClose(); return; }
    if (e.key === 'Enter') {
      const item = filtered[selectedIndex];
      if (item) { item.run(); } else if (filtered.length > 0) { filtered[0].run(); }
      return;
    }
    if (e.key === 'ArrowDown') { e.preventDefault(); setSelectedIndex((i) => (i + 1 < filtered.length ? i + 1 : i)); return; }
    if (e.key === 'ArrowUp') { e.preventDefault(); setSelectedIndex((i) => (i - 1 >= 0 ? i - 1 : i)); return; }
  }, [filtered, selectedIndex, onClose]);

  useEffect(() => {
    if (!isOpen) return;
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, handleKeyDown]);

  if (!isOpen) return null;

  return (
    <div className="command-palette-overlay" onClick={onClose}>
      <div className="command-palette-panel" onClick={(e) => e.stopPropagation()}>
        <div className="command-palette-header">
          <SearchIcon size={18} color="#a8a49a" className="command-palette-search-icon" />
          <input className="command-palette-search" type="text" value={query} onChange={(e) => setQuery(e.target.value)} onFocus={() => setSelectedIndex(-1)} autoFocus placeholder="Type a command…" />
          <button type="button" className="command-palette-close" onClick={onClose} aria-label="Close command palette">
            <CloseIcon size={18} color="#a8a49a" />
          </button>
        </div>
        <div className="command-palette-sections">
          {filtered.length === 0 ? (
            <div className="command-palette-empty">No commands match</div>
          ) : (
            filtered.map((cmd, idx) => (
              <button key={cmd.id} type="button" className={`command-palette-item ${selectedIndex === idx ? 'selected' : ''}`} onClick={() => cmd.run()}>
                <cmd.icon size={16} color={cmd.iconColor} className="command-palette-item-icon" />
                <div className="command-palette-item-text">
                  <div className="command-palette-item-label">{cmd.label}</div>
                  {cmd.subtitle && <div className="command-palette-item-subtitle">{cmd.subtitle}</div>}
                </div>
              </button>
            ))
          )}
        </div>
        <div className="command-palette-footer">
          <span className="command-palette-footer-text">↑↓ to navigate • Enter to run • Esc to close</span>
        </div>
      </div>
    </div>
  );
}