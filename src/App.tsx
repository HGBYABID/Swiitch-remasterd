import { useEffect, useMemo, useState } from "react";
import {
  SongItem,
  Subject,
  StudySession,
  PlantedTree,
  AmbientSoundPreferences,
  TaskItem,
  MindMapData,
  NoteItem,
} from "./types";
import { audioEngine } from "./audioEngine";
import {
  findThemeById,
} from "./themes";
import { ambientEngine } from "./utils/ambientSoundscapes";
import { SoundSettings } from "./components/SoundSettings";
import { Dashboard } from "./components/Dashboard";
import { Pomodoro } from "./components/Pomodoro";
import { Stopwatch } from "./components/Stopwatch";
import { CountdownTimer } from "./components/CountdownTimer";
import { Forest } from "./components/Forest";
import { Analytics } from "./components/Analytics";
import { SubjectManager } from "./components/SubjectManager";
import { ThemeCustomizer } from "./components/ThemeCustomizer";
import { OnboardingModal } from "./components/OnboardingModal";
import { RemixLab } from "./components/RemixLab";
import { CinematicFocus } from "./components/CinematicFocus";
import { SimpleCalculator } from "./components/SimpleCalculator";
import { HollowBrain } from "./components/HollowBrain";
import { TaskManager } from "./components/TaskManager";
import { MindMapStudio } from "./components/MindMapStudio";
import { NotesStudio } from "./components/NotesStudio";
import { LyricsPanel } from "./components/LyricsPanel";
import { GoalManager } from "./components/GoalManager";
import { NamidaPlayer } from "./components/NamidaPlayer";
import { VideoPlay } from "./components/VideoPlay";
import { AITab } from "./components/AITab";
import { Sidebar } from "./components/Sidebar";
import { CommandPalette } from "./components/CommandPalette";
import { MobileBottomDock, MobileSubTabBar } from "./components/MobileNav";
import { MusicLibrary } from "./components/MusicLibrary";
import { BottomPlayer } from "./components/BottomPlayer";
import { TopBar } from "./components/TopBar";
import { useUIStore } from "./store/useUIStore";
import { useMusicStore } from "./store/useMusicStore";
import { useStudyStore } from "./store/useStudyStore";
import { applyRateAndPitch, useAudioEngine } from "./hooks/useAudioEngine";
import { useTimers } from "./hooks/useTimers";
import { useStudyPersistence } from "./hooks/useStudyPersistence";
import { useSyncEngine } from "./hooks/useSyncEngine";
import { useWorkspaceBackup } from "./hooks/useWorkspaceBackup";
import { mergeImportedNotes } from "./utils/markdownNotes";

import switchHumanSound from "./assets/switch.mp3";
import switchHollowSound from "./assets/switch_zangetsu.mp3";
import "./assets/main.css";

export default function App() {
  // Navigation and transient UI state (Phase 1 of the store refactor)
  const activeTab = useUIStore((state) => state.activeTab);
  const setActiveTab = useUIStore((state) => state.setActiveTab);
  const videoPlayRequest = useUIStore((state) => state.videoPlayRequest);
  const openVideoPlay = useUIStore((state) => state.openVideoPlay);

  // Study data (Phase 3 of the store refactor)
  const customThemes = useStudyStore((state) => state.customThemes);
  const setCustomThemes = useStudyStore((state) => state.setCustomThemes);
  const layoutSettings = useStudyStore((state) => state.layoutSettings);
  const setLayoutSettings = useStudyStore((state) => state.setLayoutSettings);
  const currentTheme = useStudyStore((state) => state.currentTheme);
  const setCurrentTheme = useStudyStore((state) => state.setCurrentTheme);
  const focusMinutes = useStudyStore((state) => state.focusMinutes);
  const setFocusMinutes = useStudyStore((state) => state.setFocusMinutes);
  const dailyGoalHours = useStudyStore((state) => state.dailyGoalHours);
  const setDailyGoalHours = useStudyStore((state) => state.setDailyGoalHours);
  const subjects = useStudyStore((state) => state.subjects);
  const setSubjects = useStudyStore((state) => state.setSubjects);
  const selectedSubjectId = useStudyStore((state) => state.selectedSubjectId);
  const setSelectedSubjectId = useStudyStore(
    (state) => state.setSelectedSubjectId,
  );
  const sessions = useStudyStore((state) => state.sessions);
  const setSessions = useStudyStore((state) => state.setSessions);
  const plantedTrees = useStudyStore((state) => state.plantedTrees);
  const setPlantedTrees = useStudyStore((state) => state.setPlantedTrees);
  const tasks = useStudyStore((state) => state.tasks);
  const setTasks = useStudyStore((state) => state.setTasks);
  const goals = useStudyStore((state) => state.goals);
  const setGoals = useStudyStore((state) => state.setGoals);
  const timerPreferences = useStudyStore((state) => state.timerPreferences);
  const setTimerPreferences = useStudyStore(
    (state) => state.setTimerPreferences,
  );
  const ambientPreferences = useStudyStore(
    (state) => state.ambientPreferences,
  );
  const setAmbientPreferences = useStudyStore(
    (state) => state.setAmbientPreferences,
  );
  const switchPersonaConfig = useStudyStore(
    (state) => state.switchPersonaConfig,
  );
  const setSwitchPersonaConfig = useStudyStore(
    (state) => state.setSwitchPersonaConfig,
  );
  const streakSettings = useStudyStore((state) => state.streakSettings);
  const setStreakSettings = useStudyStore(
    (state) => state.setStreakSettings,
  );
  const activeTaskId = useStudyStore((state) => state.activeTaskId);
  const setActiveTaskId = useStudyStore((state) => state.setActiveTaskId);
  const activeGoalId = useStudyStore((state) => state.activeGoalId);
  const setActiveGoalId = useStudyStore((state) => state.setActiveGoalId);
  const setLastCompletedPrompt = useStudyStore(
    (state) => state.setLastCompletedPrompt,
  );
  const mindMaps = useStudyStore((state) => state.mindMaps);
  const setMindMaps = useStudyStore((state) => state.setMindMaps);
  const notes = useStudyStore((state) => state.notes);
  const setNotes = useStudyStore((state) => state.setNotes);
  const songPlayRecords = useStudyStore((state) => state.songPlayRecords);
  const setSongPlayRecords = useStudyStore(
    (state) => state.setSongPlayRecords,
  );
  const activityLogs = useStudyStore((state) => state.activityLogs);
  const setActivityLogs = useStudyStore((state) => state.setActivityLogs);

  const handleChangeAmbientPreferences = (next: AmbientSoundPreferences) => {
    setAmbientPreferences(next);
    ambientEngine.sync(next, true);
  };

  useEffect(() => {
    return () => {
      ambientEngine.stopAll();
    };
  }, []);

  const [isCommandPaletteOpen, setIsCommandPaletteOpen] = useState(false);

  // Global Ctrl/Cmd+K Command Palette shortcut (guarded against text inputs)
  useEffect(() => {
    const handleGlobalKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === 'k') {
        e.preventDefault();
        const target = e.target as HTMLElement | null;
        const tag = target?.tagName;
        if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
        setIsCommandPaletteOpen((prev) => !prev);
      }
      if (e.key === 'Escape' && isCommandPaletteOpen) {
        setIsCommandPaletteOpen(false);
      }
    };
    window.addEventListener('keydown', handleGlobalKeyDown);
    return () => window.removeEventListener('keydown', handleGlobalKeyDown);
  }, [isCommandPaletteOpen]);

  // Lyrics Panel Visibility (User can show or hide at any time)
  const isLyricsOpen = useUIStore((state) => state.isLyricsOpen);
  const setIsLyricsOpen = useUIStore((state) => state.setIsLyricsOpen);

  // User Profile (Stored safely in userData outside app code)
  const userProfile = useStudyStore((state) => state.userProfile);
  const setUserProfile = useStudyStore((state) => state.setUserProfile);
  const isOnboardingOpen = useUIStore((state) => state.isOnboardingOpen);
  const setIsOnboardingOpen = useUIStore(
    (state) => state.setIsOnboardingOpen,
  );

  // The Switch: Dual Persona State (Human Focus vs Hollow Unleashed Mode)
  const isHollowMode = useUIStore((state) => state.isHollowMode);
  const setIsHollowMode = useUIStore((state) => state.setIsHollowMode);
  const isHollowLocked = useUIStore((state) => state.isHollowLocked);
  const setIsHollowLocked = useUIStore((state) => state.setIsHollowLocked);
  const isSwitchFlashing = useUIStore((state) => state.isSwitchFlashing);
  const setIsSwitchFlashing = useUIStore(
    (state) => state.setIsSwitchFlashing,
  );

  // Modals state
  const isThemeModalOpen = useUIStore((state) => state.isThemeModalOpen);
  const preferencesTab = useUIStore((state) => state.preferencesTab);
  const setIsThemeModalOpen = useUIStore(
    (state) => state.setIsThemeModalOpen,
  );
  const isSubjectModalOpen = useUIStore((state) => state.isSubjectModalOpen);
  const setIsSubjectModalOpen = useUIStore(
    (state) => state.setIsSubjectModalOpen,
  );
  const isSoundSettingsOpen = useUIStore(
    (state) => state.isSoundSettingsOpen,
  );
  const setIsSoundSettingsOpen = useUIStore(
    (state) => state.setIsSoundSettingsOpen,
  );

  // Music library and playback state (Phase 2 of the store refactor)
  const songs = useMusicStore((state) => state.songs);
  const currentFolder = useMusicStore((state) => state.currentFolder);
  const showNotice = useUIStore((state) => state.showNotice);

  const isPlaying = useMusicStore((state) => state.isPlaying);
  const currentTime = useMusicStore((state) => state.currentTime);
  const volume = useMusicStore((state) => state.volume);
  const loopMode = useMusicStore((state) => state.loopMode);
  const playbackRate = useMusicStore((state) => state.playbackRate);
  const setPlaybackRate = useMusicStore((state) => state.setPlaybackRate);
  const preservesPitch = useMusicStore((state) => state.preservesPitch);
  const setPreservesPitch = useMusicStore((state) => state.setPreservesPitch);
  const bumpAudioSettingsRev = useMusicStore(
    (state) => state.bumpAudioSettingsRev,
  );
  const audioError = useMusicStore((state) => state.audioError);
  const setAudioError = useMusicStore((state) => state.setAudioError);

  useStudyPersistence();
  const {
    syncNow,
    pairWithServer,
    authenticateAccount,
    disconnectSync,
  } = useSyncEngine();

  const handleOnboardingComplete = async (
    humanName: string,
    hollowName: string,
    initialGoalHours?: number,
  ) => {
    const profile = { humanName, hollowName };
    setUserProfile(profile);
    if (typeof initialGoalHours === "number" && initialGoalHours >= 1) {
      setDailyGoalHours(initialGoalHours);
    }
    setIsOnboardingOpen(false);
    try {
      if (window.api && window.api.saveUserProfile) {
        await window.api.saveUserProfile(profile);
      }
      if (window.api && window.api.saveStudyData) {
        await window.api.saveStudyData({
          volume,
          loopMode,
          currentFolder,
          subjects,
          sessions,
          plantedTrees,
          tasks,
          goals,
          mindMaps,
          userProfile: profile,
          currentTheme,
          customThemes,
          layoutSettings,
          timerPreferences,
          ambientPreferences,
          switchPersonaConfig,
          streakSettings,
          dailyGoalHours:
            typeof initialGoalHours === "number" && initialGoalHours >= 1
              ? initialGoalHours
              : dailyGoalHours,
          focusMinutes,
        });
      }
    } catch (err) {
      console.error("Failed to save user profile:", err);
    }
  };

  const handleSaveUserProfile = (profile: {
    humanName: string;
    hollowName: string;
  }) => {
    setUserProfile(profile);
    void window.api?.saveUserProfile?.(profile);
  };

  useEffect(() => {
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (!metaTheme) return;
    if (isHollowMode) {
      metaTheme.setAttribute("content", "#050102");
    } else {
      const theme = findThemeById(currentTheme, customThemes);
      metaTheme.setAttribute("content", theme.bgPrimary);
    }
  }, [isHollowMode, currentTheme, customThemes]);

  // Toggle THE SWITCH between Human Focus and Hollow Mode (applies & restores persona rules)
  const handleToggleSwitch = () => {
    const nextMode = !isHollowMode;
    setIsHollowMode(nextMode);
    try {
      localStorage.setItem("study_hollow_mode", String(nextMode));
    } catch {
      // Ignore
    }

    if (nextMode) {
      try {
        localStorage.setItem(
          "switch_pre_hollow_snapshot",
          JSON.stringify({
            theme: currentTheme,
            focusMinutes,
            eqPreset: audioEngine.currentPreset,
            bands: [...audioEngine.currentBands],
          }),
        );
      } catch {
        // Ignore
      }

      if (switchPersonaConfig.hollowThemeId) {
        const matched = findThemeById(
          switchPersonaConfig.hollowThemeId,
          customThemes,
        );
        setCurrentTheme(matched.id);
      }
      if (
        typeof switchPersonaConfig.hollowFocusMinutes === "number" &&
        switchPersonaConfig.hollowFocusMinutes > 0
      ) {
        setFocusMinutes(switchPersonaConfig.hollowFocusMinutes);
      }
      if (switchPersonaConfig.hollowEqPreset) {
        audioEngine.setPreset(switchPersonaConfig.hollowEqPreset);
        bumpAudioSettingsRev();
      }
      if (switchPersonaConfig.hollowOpenCinema) {
        setActiveTab("cinematic");
      }
    } else {
      try {
        const raw = localStorage.getItem("switch_pre_hollow_snapshot");
        if (raw) {
          const snap = JSON.parse(raw);
          if (switchPersonaConfig.hollowThemeId && snap.theme) {
            setCurrentTheme(findThemeById(snap.theme, customThemes).id);
          }
          if (
            switchPersonaConfig.hollowFocusMinutes &&
            typeof snap.focusMinutes === "number"
          ) {
            setFocusMinutes(snap.focusMinutes);
          }
          if (switchPersonaConfig.hollowEqPreset) {
            if (snap.eqPreset && snap.eqPreset !== "custom") {
              audioEngine.setPreset(snap.eqPreset);
            } else if (Array.isArray(snap.bands)) {
              audioEngine.applySnapshot({ bands: snap.bands, preset: "custom" });
            }
            bumpAudioSettingsRev();
          }
          localStorage.removeItem("switch_pre_hollow_snapshot");
        }
      } catch {
        // Ignore
      }
    }

    // High voltage screen flash
    setIsSwitchFlashing(true);
    setTimeout(() => setIsSwitchFlashing(false), 350);

    // Voice lines / sound effect
    try {
      const soundToPlay = nextMode ? switchHollowSound : switchHumanSound;
      const audio = new Audio(soundToPlay);
      audio.volume = 0.95;
      audio
        .play()
        .catch((err) => console.warn("Could not play switch voice line:", err));
    } catch (err) {
      console.warn("Switch audio error:", err);
    }
  };

  // Selected Subject object
  const currentSubject = useMemo(() => {
    return (
      subjects.find((s) => s.id === selectedSubjectId) || subjects[0] || null
    );
  }, [subjects, selectedSubjectId]);

  // Total Study Minutes
  const totalStudyMinutes = useMemo(() => {
    return sessions.reduce((acc, s) => acc + s.durationMinutes, 0);
  }, [sessions]);

  const recordSongPlay = (song: SongItem) => {
    setSongPlayRecords((prev) => {
      const idx = prev.findIndex(
        (r) =>
          r.songId === song.id ||
          (r.title.toLowerCase() === song.title.toLowerCase() &&
            r.artist.toLowerCase() === song.artist.toLowerCase()),
      );
      if (idx !== -1) {
        const copy = [...prev];
        copy[idx] = {
          ...copy[idx],
          playCount: copy[idx].playCount + 1,
          lastPlayed: Date.now(),
          genre: copy[idx].genre || song.genre,
          source: copy[idx].source || song.source || "local",
        };
        return copy;
      }
      return [
        ...prev,
        {
          songId: song.id,
          title: song.title,
          artist: song.artist,
          playCount: 1,
          totalListenSeconds: 0,
          lastPlayed: Date.now(),
          genre: song.genre,
          source: song.source || "local",
        },
      ];
    });

    setActivityLogs((prev) => [
      {
        id: `act_${Date.now()}`,
        type: "music",
        title: `Played "${song.title}" by ${song.artist}`,
        timestamp: Date.now(),
      },
      ...prev.slice(0, 49),
    ]);
  };

  const handleListeningTick = (song: SongItem, seconds: number) => {
    setSongPlayRecords((prev) => {
      const idx = prev.findIndex(
        (r) =>
          r.songId === song.id ||
          (r.title.toLowerCase() === song.title.toLowerCase() &&
            r.artist.toLowerCase() === song.artist.toLowerCase()),
      );
      if (idx !== -1) {
        const copy = [...prev];
        copy[idx] = {
          ...copy[idx],
          totalListenSeconds: copy[idx].totalListenSeconds + seconds,
          lastPlayed: Date.now(),
          genre: copy[idx].genre || song.genre,
          source: copy[idx].source || song.source || "local",
        };
        return copy;
      }
      return prev;
    });
  };

  const {
    audioRef,
    currentSong,
    audioProps,
    loadSongs,
    playSongAtIndex,
    playDirectSongItem,
    togglePlayPause,
    playNextTrack,
    playPrevTrack,
    handleVolumeChange,
    toggleMute,
    cycleLoopMode,
    handleSeek,
    handleSelectFolder,
  } = useAudioEngine({
    onSongPlay: recordSongPlay,
    onListeningTick: handleListeningTick,
  });

  // Add / Delete Subject Handlers
  const handleAddSubject = (name: string, color: string) => {
    const newSub: Subject = {
      id: "sub_" + Date.now(),
      name,
      color,
      createdAt: Date.now(),
    };
    setSubjects((prev) => [...prev, newSub]);
    setSelectedSubjectId(newSub.id);
  };

  const handleDeleteSubject = (id: string) => {
    if (subjects.length <= 1) return;
    setSubjects((prev) => prev.filter((s) => s.id !== id));
    if (selectedSubjectId === id) {
      const remaining = subjects.filter((s) => s.id !== id);
      if (remaining[0]) setSelectedSubjectId(remaining[0].id);
    }
  };

  // Focus launcher from a Task row
  const handleFocusTask = (task: TaskItem) => {
    setActiveTaskId(task.id);
    if (task.subjectId && subjects.some((s) => s.id === task.subjectId)) {
      setSelectedSubjectId(task.subjectId);
    }
    setActiveTab("pomodoro");
    showNotice(`Focus linked to "${task.title}"`, "info");
  };

  // Shared post-session task/goal attribution helper
  const recordSessionSynergy = (durationMins: number) => {
    const linkedTask = activeTaskId
      ? tasks.find((t) => t.id === activeTaskId)
      : undefined;
    const linkedGoal = activeGoalId
      ? goals.find((g) => g.id === activeGoalId)
      : undefined;

    if (linkedTask) {
      setTasks((prev) =>
        prev.map((t) =>
          t.id === linkedTask.id
            ? { ...t, loggedMinutes: (t.loggedMinutes || 0) + durationMins }
            : t,
        ),
      );
    }

    if (linkedTask || linkedGoal) {
      setLastCompletedPrompt({
        durationMinutes: durationMins,
        taskId: linkedTask?.id,
        taskTitle: linkedTask?.title,
        goalId: linkedGoal?.id,
      });
    }

    return { linkedTask, linkedGoal };
  };

  // Session Completed Handlers
  const handlePomodoroComplete = (
    durationMins: number,
    _mode: "pomodoro",
    treeSpecies: PlantedTree["species"],
  ) => {
    const sub = currentSubject || {
      id: "general",
      name: "General Focus",
      color: "#c6ff00",
    };
    const { linkedTask, linkedGoal } = recordSessionSynergy(durationMins);

    const newSess: StudySession = {
      id: "sess_" + Date.now(),
      subjectId: sub.id,
      subjectName: sub.name,
      subjectColor: sub.color,
      durationMinutes: durationMins,
      mode: "pomodoro",
      timestamp: Date.now(),
      treeType: treeSpecies,
      taskId: linkedTask?.id,
      taskTitle: linkedTask?.title,
      goalId: linkedGoal?.id,
      persona: isHollowMode ? "hollow" : "human",
    };
    setSessions((prev) => [newSess, ...prev]);

    // Plant tree in the forest
    const growthStage: 1 | 2 | 3 | 4 =
      durationMins >= 45 ? 4 : durationMins >= 25 ? 3 : 2;
    const newTree: PlantedTree = {
      id: "tree_" + Date.now(),
      species: treeSpecies,
      subjectId: sub.id,
      subjectName: sub.name,
      subjectColor: sub.color,
      durationMinutes: durationMins,
      plantedAt: Date.now(),
      growthStage,
      status: "alive",
    };
    setPlantedTrees((prev) => [newTree, ...prev]);
  };

  const handleAbandonStrictSession = (
    elapsedMins: number,
    treeSpecies: PlantedTree["species"],
  ) => {
    const sub = currentSubject || {
      id: "general",
      name: "General Focus",
      color: "#c6ff00",
    };
    const witheredTree: PlantedTree = {
      id: "tree_" + Date.now(),
      species: treeSpecies,
      subjectId: sub.id,
      subjectName: sub.name,
      subjectColor: sub.color,
      durationMinutes: Math.max(1, elapsedMins),
      plantedAt: Date.now(),
      growthStage: 1,
      status: "withered",
    };
    setPlantedTrees((prev) => [witheredTree, ...prev]);
    showNotice(
      "Strict Focus abandoned — withered tree added to your Forest.",
      "warn",
    );
  };

  const handleStudySessionComplete = (
    durationMins: number,
    mode: "stopwatch" | "timer",
  ) => {
    if (durationMins < 1) return;
    const sub = currentSubject || {
      id: "general",
      name: "General Focus",
      color: "#c6ff00",
    };
    const { linkedTask, linkedGoal } = recordSessionSynergy(durationMins);

    const newSess: StudySession = {
      id: "sess_" + Date.now(),
      subjectId: sub.id,
      subjectName: sub.name,
      subjectColor: sub.color,
      durationMinutes: durationMins,
      mode,
      timestamp: Date.now(),
      taskId: linkedTask?.id,
      taskTitle: linkedTask?.title,
      goalId: linkedGoal?.id,
      persona: isHollowMode ? "hollow" : "human",
    };
    setSessions((prev) => [newSess, ...prev]);

    if (durationMins >= 10) {
      const speciesPool: PlantedTree["species"][] = [
        "bonsai",
        "pine",
        "oak",
        "willow",
        "sakura",
      ];
      const chosenSpecies =
        speciesPool[Math.floor(Math.random() * speciesPool.length)];
      const growthStage: 1 | 2 | 3 | 4 =
        durationMins >= 45 ? 4 : durationMins >= 20 ? 3 : 2;
      const newTree: PlantedTree = {
        id: "tree_" + Date.now(),
        species: chosenSpecies,
        subjectId: sub.id,
        subjectName: sub.name,
        subjectColor: sub.color,
        durationMinutes: durationMins,
        plantedAt: Date.now(),
        growthStage,
        status: "alive",
      };
      setPlantedTrees((prev) => [newTree, ...prev]);
    }
  };

  const handleDeleteSession = (sessionId: string) => {
    setSessions((prev) => prev.filter((s) => s.id !== sessionId));
  };

  // App-level persistent timers (Phase 3)
  const {
    swElapsedMs,
    swIsRunning,
    swLaps,
    pomoMode,
    pomoFocusMinutes,
    pomoTimeLeft,
    pomoIsRunning,
    pomoCycleCount,
    pomoSelectedTree,
    cdInitialMinutes,
    cdSecondsRemaining,
    cdIsRunning,
    toggleSw,
    resetSw,
    lapSw,
    saveSw,
    togglePomo,
    resetPomo,
    skipPomo,
    handleSwitchPomoMode,
    handleChangePomoFocusMinutes,
    logPomoEarly,
    toggleCd,
    resetCd,
    handleSelectCdPreset,
    logCdEarly,
    setPomoSelectedTree,
  } = useTimers({
    onStudySessionComplete: handleStudySessionComplete,
    onPomodoroComplete: handlePomodoroComplete,
  });

  const { handleExportBackup, handleImportBackup } = useWorkspaceBackup({
    onVolumeChange: handleVolumeChange,
  });

  // Real Task Handlers (Requirements 5 & 8)
  const handleAddTask = (taskData: Omit<TaskItem, "id" | "createdAt">) => {
    const newTask: TaskItem = {
      ...taskData,
      id: `task_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
      createdAt: Date.now(),
    };
    setTasks((prev) => [newTask, ...prev]);
    setActivityLogs((prev) => [
      {
        id: `act_${Date.now()}`,
        type: "task",
        title: `Added task "${newTask.title}"`,
        details: newTask.startTime
          ? `Scheduled for ${newTask.startTime}`
          : undefined,
        timestamp: Date.now(),
      },
      ...prev.slice(0, 49),
    ]);
  };

  const handleToggleTask = (taskId: string) => {
    setTasks((prev) =>
      prev.map((t) => {
        if (t.id === taskId) {
          const completed = !t.completed;
          if (completed) {
            setActivityLogs((acts) => [
              {
                id: `act_${Date.now()}`,
                type: "task",
                title: `Completed task "${t.title}"`,
                timestamp: Date.now(),
              },
              ...acts.slice(0, 49),
            ]);
          }
          return {
            ...t,
            completed,
            completedAt: completed ? Date.now() : undefined,
            currentCount:
              typeof t.targetCount === "number" && t.targetCount > 0
                ? completed
                  ? t.targetCount
                  : 0
                : t.currentCount,
          };
        }
        return t;
      }),
    );
  };

  const handleAdvanceGoal = (goalId: string) => {
    setGoals((prev) =>
      prev.map((g) => {
        if (g.id !== goalId) return g;
        if (g.milestones && g.milestones.length > 0) {
          let updatedOne = false;
          const nextMs = g.milestones.map((m) => {
            if (!m.completed && !updatedOne) {
              updatedOne = true;
              return { ...m, completed: true };
            }
            return m;
          });
          const doneCount = nextMs.filter((m) => m.completed).length;
          const pct = Math.round((doneCount / nextMs.length) * 100);
          return {
            ...g,
            milestones: nextMs,
            progress: pct,
            completed: pct >= 100,
            completedAt: pct >= 100 ? g.completedAt || Date.now() : undefined,
          };
        }
        const nextPct = Math.min(100, g.progress + 15);
        return {
          ...g,
          progress: nextPct,
          completed: nextPct >= 100,
          completedAt: nextPct >= 100 ? g.completedAt || Date.now() : undefined,
        };
      }),
    );
  };

  const handleDeleteTask = (taskId: string) => {
    setTasks((prev) => prev.filter((t) => t.id !== taskId));
  };

  const handleChangeTaskCount = (taskId: string, delta: number) => {
    setTasks((prev) =>
      prev.map((t) => {
        if (t.id !== taskId || !t.targetCount) return t;
        const next = Math.min(
          t.targetCount,
          Math.max(0, (t.currentCount || 0) + delta),
        );
        const done = next >= t.targetCount;
        return {
          ...t,
          currentCount: next,
          completed: done,
          completedAt: done ? t.completedAt || Date.now() : undefined,
        };
      }),
    );
  };

  // Real Mind Map Handlers (Requirement 6)
  const handleSaveMindMap = (mapData: MindMapData) => {
    setMindMaps((prev) => {
      const idx = prev.findIndex((m) => m.id === mapData.id);
      if (idx !== -1) {
        const copy = [...prev];
        copy[idx] = mapData;
        return copy;
      }
      return [...prev, mapData];
    });
  };

  const handleDeleteMindMap = (mapId: string) => {
    setMindMaps((prev) => prev.filter((m) => m.id !== mapId));
  };

  const handleCreateNote = (): NoteItem => {
    const now = Date.now();
    const note: NoteItem = {
      id: `note_${now}_${Math.random().toString(36).slice(2, 8)}`,
      title: "Untitled note",
      body: "",
      tags: [],
      pinned: false,
      createdAt: now,
      updatedAt: now,
    };
    setNotes((prev) => [note, ...prev]);
    return note;
  };

  const handleUpdateNote = (note: NoteItem) => {
    setNotes((prev) => prev.map((entry) => (entry.id === note.id ? note : entry)));
  };

  const handleDeleteNote = (id: string) => {
    setNotes((prev) => prev.filter((note) => note.id !== id));
  };

  const handleImportNotes = (imported: NoteItem[]) => {
    const merged = mergeImportedNotes(notes, imported);
    setNotes(merged.notes);
    return {
      added: merged.added,
      updated: merged.updated,
      skipped: merged.skipped,
    };
  };

  return (
    <div
      className={`startup-app-viewport ${isHollowMode ? "hollow-active" : ""}`}
    >
      {isSwitchFlashing && <div className="switch-screen-flash" />}

      {/* Hidden Persistent Audio Element */}
      <audio ref={audioRef} {...audioProps} />

      <Sidebar />

      <div className="startup-main-wrapper">
        <TopBar
          audioError={audioError}
          onDismissAudioError={() => setAudioError(null)}
          onToggleTask={handleToggleTask}
          onAdvanceGoal={handleAdvanceGoal}
          onToggleSwitch={handleToggleSwitch}
          onSyncNow={() => syncNow()}
        />

        <MobileSubTabBar />

        <main
          className={`startup-workspace-scroll ${activeTab === "cinematic" ? "cinematic-active-mode" : ""} ${activeTab === "ai" ? "ai-active-mode" : ""} ${activeTab === "hollow" ? "hollow-active-mode" : ""}`}
        >
          {activeTab === "dashboard" && (
            <Dashboard
              subjects={subjects}
              sessions={sessions}
              trees={plantedTrees}
              tasks={tasks}
              goals={goals}
              songPlayRecords={songPlayRecords}
              activityLogs={activityLogs}
              currentSubject={currentSubject}
              dailyGoalHours={dailyGoalHours}
              focusMinutes={focusMinutes}
              pomoTimeLeft={pomoTimeLeft}
              pomoIsRunning={pomoIsRunning}
              currentSong={currentSong}
              isPlaying={isPlaying}
              userProfile={userProfile}
              isHollowMode={isHollowMode}
              streakSettings={streakSettings}
              onTogglePlayPause={togglePlayPause}
              onToggleTask={handleToggleTask}
              onFocusTask={handleFocusTask}
              onNavigateTab={(tab) => setActiveTab(tab)}
              onOpenSubjectModal={() => setIsSubjectModalOpen(true)}
              onOpenThemeModal={() => setIsThemeModalOpen(true)}
            />
          )}

          {activeTab === "pomodoro" && (
            <Pomodoro
              selectedSubject={currentSubject}
              onOpenSubjectManager={() => setIsSubjectModalOpen(true)}
              onSessionComplete={handlePomodoroComplete}
              focusDurationMinutes={focusMinutes}
              shortBreakMinutes={timerPreferences.shortBreakMinutes}
              longBreakMinutes={timerPreferences.longBreakMinutes}
              mode={pomoMode}
              activeFocusMinutes={pomoFocusMinutes}
              timeLeft={pomoTimeLeft}
              isRunning={pomoIsRunning}
              cycleCount={pomoCycleCount}
              selectedTree={pomoSelectedTree}
              onToggle={togglePomo}
              onReset={resetPomo}
              onSkip={skipPomo}
              onSwitchMode={handleSwitchPomoMode}
              onChangeFocusMinutes={handleChangePomoFocusMinutes}
              onChangeSelectedTree={(species) => setPomoSelectedTree(species)}
              onLogEarly={logPomoEarly}
              tasks={tasks}
              goals={goals}
              activeTaskId={activeTaskId}
              activeGoalId={activeGoalId}
              onSelectTask={setActiveTaskId}
              onSelectGoal={setActiveGoalId}
              totalStudyMinutes={totalStudyMinutes}
              strictFocusMode={Boolean(timerPreferences.strictFocusMode)}
              onToggleStrictFocus={(enabled) =>
                setTimerPreferences((prev) => ({
                  ...prev,
                  strictFocusMode: enabled,
                }))
              }
              onAbandonStrictSession={handleAbandonStrictSession}
            />
          )}

          {activeTab === "stopwatch" && (
            <Stopwatch
              selectedSubject={currentSubject}
              onOpenSubjectManager={() => setIsSubjectModalOpen(true)}
              onSessionComplete={handleStudySessionComplete}
              elapsedMs={swElapsedMs}
              isRunning={swIsRunning}
              laps={swLaps}
              onToggle={toggleSw}
              onReset={resetSw}
              onLap={lapSw}
              onSave={saveSw}
              tasks={tasks}
              goals={goals}
              activeTaskId={activeTaskId}
              activeGoalId={activeGoalId}
              onSelectTask={setActiveTaskId}
              onSelectGoal={setActiveGoalId}
            />
          )}

          {activeTab === "timer" && (
            <CountdownTimer
              selectedSubject={currentSubject}
              onOpenSubjectManager={() => setIsSubjectModalOpen(true)}
              onSessionComplete={handleStudySessionComplete}
              initialMinutes={cdInitialMinutes}
              secondsRemaining={cdSecondsRemaining}
              isRunning={cdIsRunning}
              onToggle={toggleCd}
              onReset={resetCd}
              onSelectPreset={handleSelectCdPreset}
              onApplyCustom={handleSelectCdPreset}
              onLogEarly={logCdEarly}
              tasks={tasks}
              goals={goals}
              activeTaskId={activeTaskId}
              activeGoalId={activeGoalId}
              onSelectTask={setActiveTaskId}
              onSelectGoal={setActiveGoalId}
            />
          )}

          {activeTab === "forest" && (
            <Forest
              trees={plantedTrees}
              totalStudyMinutes={totalStudyMinutes}
              subjects={subjects}
            />
          )}

          {activeTab === "tasks" && (
            <TaskManager
              tasks={tasks}
              subjects={subjects}
              onAddTask={handleAddTask}
              onToggleTask={handleToggleTask}
              onDeleteTask={handleDeleteTask}
              onChangeTaskCount={handleChangeTaskCount}
              onFocusTask={handleFocusTask}
            />
          )}

          {activeTab === "goals" && (
            <GoalManager
              goals={goals}
              subjects={subjects}
              onChangeGoals={setGoals}
              onAddActivityLog={(type, title, details) => {
                setActivityLogs((prev) => [
                  {
                    id: `act-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
                    type,
                    title,
                    details,
                    timestamp: Date.now(),
                  },
                  ...prev,
                ]);
              }}
            />
          )}

          {activeTab === "mindmaps" && (
            <MindMapStudio
              mindMaps={mindMaps}
              subjects={subjects}
              onSaveMindMap={handleSaveMindMap}
              onDeleteMindMap={handleDeleteMindMap}
            />
          )}

          {activeTab === "notes" && (
            <NotesStudio
              notes={notes}
              onCreateNote={handleCreateNote}
              onUpdateNote={handleUpdateNote}
              onDeleteNote={handleDeleteNote}
              onImportNotes={handleImportNotes}
              onShowNotice={showNotice}
            />
          )}

          {activeTab === "analytics" && (
            <Analytics
              subjects={subjects}
              sessions={sessions}
              tasks={tasks}
              songPlayRecords={songPlayRecords}
              dailyGoalHours={dailyGoalHours}
              streakSettings={streakSettings}
              onDeleteSession={handleDeleteSession}
            />
          )}

          {activeTab === "music" && (
            <MusicLibrary
              onSelectFolder={handleSelectFolder}
              onReload={() => loadSongs()}
              onPlaySongAtIndex={playSongAtIndex}
            />
          )}

          {activeTab === "remix" && (
            <RemixLab
              songs={songs}
              currentSong={currentSong}
              currentFolder={currentFolder}
              onRemixSaved={(_savedFilename, _savedPath) => {
                void loadSongs(currentFolder, currentSong?.id);
              }}
              onPlaySong={(song) => {
                void playDirectSongItem(song);
              }}
            />
          )}

          {activeTab === "cinematic" && (
            <CinematicFocus
              onToggleSw={toggleSw}
              onResetSw={resetSw}
              onLapSw={lapSw}
              onSaveSw={saveSw}
              onTogglePomo={togglePomo}
              onResetPomo={resetPomo}
              onSkipPomo={skipPomo}
              onSetPomoMode={handleSwitchPomoMode}
              onSetPomoFocusMinutes={handleChangePomoFocusMinutes}
              onSetPomoTree={(species) => setPomoSelectedTree(species)}
              onToggleCd={toggleCd}
              onResetCd={resetCd}
              onSetCdMinutes={handleSelectCdPreset}
              onTogglePlaySong={togglePlayPause}
              onPlayNextSong={playNextTrack}
              onPlayPrevSong={playPrevTrack}
              onSeekSong={handleSeek}
              onSongVolumeChange={handleVolumeChange}
              onToggleSongMute={toggleMute}
              onCycleSongLoop={cycleLoopMode}
              onSelectSongIndex={playSongAtIndex}
              onChangeAmbientPreferences={handleChangeAmbientPreferences}
              onAbandonStrictSession={handleAbandonStrictSession}
            />
          )}

          {activeTab === "calculator" && <SimpleCalculator />}

          {activeTab === "hollow" && (
            <HollowBrain
              isLocked={isHollowLocked}
              setIsLocked={setIsHollowLocked}
            />
          )}

          {activeTab === "namida" && (
            <NamidaPlayer
              currentSong={currentSong}
              isPlaying={isPlaying}
              currentFolder={currentFolder}
              onTogglePlay={togglePlayPause}
              onPlaySongItem={(song) => {
                void playDirectSongItem(song);
              }}
              onPlayOnlineTrack={(track) => {
                const streamSong: SongItem = {
                  id: track.id,
                  title: track.title,
                  artist: track.artist,
                  filename: `${track.artist} - ${track.title}.mp3`,
                  path: track.id,
                  url: track.audioStreamUrl,
                  size: 0,
                  sizeFormatted: "Online Stream",
                  extension: "MP3",
                  mtime: Date.now(),
                  genre: track.genre,
                  source: track.source,
                };
                void playDirectSongItem(streamSong);
              }}
              localSongs={songs}
              songPlayRecords={songPlayRecords}
              onRefreshLocalSongs={() => {
                void loadSongs();
              }}
              onOpenVideoPlay={openVideoPlay}
              isHollowMode={isHollowMode}
            />
          )}

          {activeTab === "ai" && <AITab />}

          {activeTab === "videoplay" && (
            <VideoPlay
              initialRequest={videoPlayRequest}
              folderPath={currentFolder}
              isHollowMode={isHollowMode}
              onDownloadComplete={() => {
                void loadSongs();
              }}
            />
          )}
        </main>

        <BottomPlayer
          onTogglePlay={togglePlayPause}
          onNext={playNextTrack}
          onPrev={playPrevTrack}
          onSeek={handleSeek}
          onVolumeChange={handleVolumeChange}
          onToggleMute={toggleMute}
          onCycleLoop={cycleLoopMode}
        />

        <MobileBottomDock />
      </div>

      {/* Lyrics Panel Modal / Drawer (Requirement 4: Auto & Manual, Show/Hide) */}
      {isLyricsOpen && (
        <LyricsPanel
          currentSong={currentSong}
          currentTime={currentTime}
          onSeek={handleSeek}
          onClose={() => setIsLyricsOpen(false)}
        />
      )}

      {/* Subject Manager Modal */}
      <SubjectManager
        isOpen={isSubjectModalOpen}
        onClose={() => setIsSubjectModalOpen(false)}
        subjects={subjects}
        onAddSubject={handleAddSubject}
        onDeleteSubject={handleDeleteSubject}
        selectedSubjectId={selectedSubjectId}
        onSelectSubject={(id) => {
          setSelectedSubjectId(id);
          setIsSubjectModalOpen(false);
        }}
        sessions={sessions}
      />

      {/* Theme & Study Preferences Modal */}
      <ThemeCustomizer
        isOpen={isThemeModalOpen}
        onClose={() => setIsThemeModalOpen(false)}
        currentTheme={currentTheme}
        customThemes={customThemes}
        onSelectTheme={setCurrentTheme}
        onSaveCustomTheme={(newTheme) => {
          setCustomThemes((prev) => {
            const exists = prev.some((t) => t.id === newTheme.id);
            if (exists) {
              return prev.map((t) => (t.id === newTheme.id ? newTheme : t));
            }
            return [...prev, newTheme];
          });
        }}
        onDeleteCustomTheme={(themeId) => {
          setCustomThemes((prev) => prev.filter((t) => t.id !== themeId));
          if (currentTheme === themeId) {
            setCurrentTheme("obsidian");
          }
        }}
        layoutSettings={layoutSettings}
        onChangeLayoutSettings={setLayoutSettings}
        focusMinutes={focusMinutes}
        onChangeFocusMinutes={setFocusMinutes}
        dailyGoalHours={dailyGoalHours}
        onChangeDailyGoalHours={setDailyGoalHours}
        timerPreferences={timerPreferences}
        onChangeTimerPreferences={setTimerPreferences}
        userProfile={userProfile}
        onSaveUserProfile={handleSaveUserProfile}
        switchPersonaConfig={switchPersonaConfig}
        onChangeSwitchPersonaConfig={setSwitchPersonaConfig}
        streakSettings={streakSettings}
        onChangeStreakSettings={setStreakSettings}
        onExportBackup={handleExportBackup}
        onImportBackup={handleImportBackup}
        dataSummary={{
          sessions: sessions.length,
          trees: plantedTrees.length,
          tasks: tasks.length,
          goals: goals.length,
          mindMaps: mindMaps.length,
          notes: notes.length,
        }}
        initialTab={preferencesTab}
        onSyncNow={syncNow}
        onPairWithServer={pairWithServer}
        onAuthenticateAccount={authenticateAccount}
        onDisconnectSync={disconnectSync}
      />

      {/* Equalizer & Audio Engine Modal */}
      <SoundSettings
        isOpen={isSoundSettingsOpen}
        onClose={() => setIsSoundSettingsOpen(false)}
        playbackRate={playbackRate}
        onPlaybackRateChange={(rate) => {
          setPlaybackRate(rate);
          if (audioRef.current) {
            applyRateAndPitch(audioRef.current, rate, preservesPitch);
          }
          bumpAudioSettingsRev();
        }}
        preservesPitch={preservesPitch}
        onPreservesPitchChange={(pres) => {
          setPreservesPitch(pres);
          if (audioRef.current) {
            applyRateAndPitch(audioRef.current, playbackRate, pres);
          }
          bumpAudioSettingsRev();
        }}
        onSettingsChanged={() => bumpAudioSettingsRev()}
        currentSong={currentSong}
        isPlaying={isPlaying}
        onTogglePlayPause={togglePlayPause}
        ambientPreferences={ambientPreferences}
        onChangeAmbientPreferences={handleChangeAmbientPreferences}
      />

      {/* Onboarding Persona Modal (Human & Hollow Name) */}
      <OnboardingModal
        isOpen={isOnboardingOpen}
        onComplete={handleOnboardingComplete}
      />
      {/* Command Palette (Ctrl/Cmd+K) */}
      {isCommandPaletteOpen && (
        <CommandPalette
          isOpen={isCommandPaletteOpen}
          onClose={() => setIsCommandPaletteOpen(false)}
        />
      )}
    </div>
  );
}
