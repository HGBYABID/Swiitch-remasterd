import React, { useEffect, useMemo } from "react";
import {
  SongItem,
  Subject,
  StudySession,
  PlantedTree,
  AmbientSoundPreferences,
  TaskItem,
  MindMapData,
} from "./types";
import { audioEngine } from "./audioEngine";
import {
  findThemeById,
} from "./themes";
import { ambientEngine } from "./utils/ambientSoundscapes";
import { Visualizer } from "./components/Visualizer";
import { VinylDisc } from "./components/VinylDisc";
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
import { ScientificCalculator } from "./components/ScientificCalculator";
import { TaskManager } from "./components/TaskManager";
import { MindMapStudio } from "./components/MindMapStudio";
import { LyricsPanel } from "./components/LyricsPanel";
import { GoalManager } from "./components/GoalManager";
import { NamidaPlayer } from "./components/NamidaPlayer";
import { VideoPlay } from "./components/VideoPlay";
import { Sidebar } from "./components/Sidebar";
import { useUIStore } from "./store/useUIStore";
import { useMusicStore } from "./store/useMusicStore";
import { useStudyStore } from "./store/useStudyStore";
import { applyRateAndPitch, useAudioEngine } from "./hooks/useAudioEngine";
import { useTimers } from "./hooks/useTimers";
import { useStudyPersistence } from "./hooks/useStudyPersistence";
import { useWorkspaceBackup } from "./hooks/useWorkspaceBackup";

import switchHumanSound from "./assets/switch.mp3";
import switchHollowSound from "./assets/switch_zangetsu.mp3";
import {
  PlayIcon,
  PauseIcon,
  SkipBackIcon,
  SkipForwardIcon,
  ShuffleIcon,
  LoopIcon,
  VolumeIcon,
  EqualizerIcon,
  FolderIcon,
  RefreshIcon,
  SearchIcon,
  MusicIcon,
  PaletteIcon,
  HeartIcon,
  LyricsIcon,
} from "./components/Icons";
import { getTrackVisualTheme, formatTime } from "./utils/artUtils";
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
  const lastCompletedPrompt = useStudyStore(
    (state) => state.lastCompletedPrompt,
  );
  const setLastCompletedPrompt = useStudyStore(
    (state) => state.setLastCompletedPrompt,
  );
  const mindMaps = useStudyStore((state) => state.mindMaps);
  const setMindMaps = useStudyStore((state) => state.setMindMaps);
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
  const isSwitchFlashing = useUIStore((state) => state.isSwitchFlashing);
  const setIsSwitchFlashing = useUIStore(
    (state) => state.setIsSwitchFlashing,
  );

  // Modals state
  const isThemeModalOpen = useUIStore((state) => state.isThemeModalOpen);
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
  const isLoadingSongs = useMusicStore((state) => state.isLoadingSongs);
  const appNotice = useUIStore((state) => state.appNotice);
  const setAppNotice = useUIStore((state) => state.setAppNotice);
  const showNotice = useUIStore((state) => state.showNotice);
  const musicSearchQuery = useMusicStore((state) => state.musicSearchQuery);
  const setMusicSearchQuery = useMusicStore(
    (state) => state.setMusicSearchQuery,
  );
  const musicFormatFilter = useMusicStore((state) => state.musicFormatFilter);
  const setMusicFormatFilter = useMusicStore(
    (state) => state.setMusicFormatFilter,
  );
  const musicSortBy = useMusicStore((state) => state.musicSortBy);
  const setMusicSortBy = useMusicStore((state) => state.setMusicSortBy);
  const favorites = useMusicStore((state) => state.favorites);
  const toggleFavoriteId = useMusicStore((state) => state.toggleFavorite);

  const isPlaying = useMusicStore((state) => state.isPlaying);
  const currentTime = useMusicStore((state) => state.currentTime);
  const duration = useMusicStore((state) => state.duration);
  const volume = useMusicStore((state) => state.volume);
  const isMuted = useMusicStore((state) => state.isMuted);
  const loopMode = useMusicStore((state) => state.loopMode);
  const isShuffle = useMusicStore((state) => state.isShuffle);
  const setIsShuffle = useMusicStore((state) => state.setIsShuffle);
  const playbackRate = useMusicStore((state) => state.playbackRate);
  const setPlaybackRate = useMusicStore((state) => state.setPlaybackRate);
  const preservesPitch = useMusicStore((state) => state.preservesPitch);
  const setPreservesPitch = useMusicStore((state) => state.setPreservesPitch);
  const visualizerMode = useMusicStore((state) => state.visualizerMode);
  const setVisualizerMode = useMusicStore((state) => state.setVisualizerMode);
  const bumpAudioSettingsRev = useMusicStore(
    (state) => state.bumpAudioSettingsRev,
  );
  const audioError = useMusicStore((state) => state.audioError);
  const setAudioError = useMusicStore((state) => state.setAudioError);

  useStudyPersistence();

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

  const toggleFavorite = (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    toggleFavoriteId(id);
  };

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

  // Filter & Sort Songs in Music Tab
  const filteredSongs = useMemo(() => {
    return songs
      .filter((song) => {
        if (musicSearchQuery) {
          const q = musicSearchQuery.toLowerCase();
          const matches =
            song.title.toLowerCase().includes(q) ||
            song.artist.toLowerCase().includes(q) ||
            song.filename.toLowerCase().includes(q);
          if (!matches) return false;
        }

        if (musicFormatFilter === "MP3") return song.extension === "MP3";
        if (musicFormatFilter === "M4A") return song.extension === "M4A";
        if (musicFormatFilter === "favorites") return favorites.has(song.id);

        return true;
      })
      .sort((a, b) => {
        if (musicSortBy === "title") return a.title.localeCompare(b.title);
        if (musicSortBy === "artist") return a.artist.localeCompare(b.artist);
        if (musicSortBy === "size") return b.size - a.size;
        return 0;
      });
  }, [songs, musicSearchQuery, musicFormatFilter, musicSortBy, favorites]);

  // Track Artwork Visual Theme
  const currentArtTheme = useMemo(() => {
    return currentSong
      ? getTrackVisualTheme(currentSong.title || currentSong.filename)
      : null;
  }, [currentSong]);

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
          };
        }
        return t;
      }),
    );
  };

  const handleDeleteTask = (taskId: string) => {
    setTasks((prev) => prev.filter((t) => t.id !== taskId));
  };

  const handleUpdateTask = (updated: TaskItem) => {
    setTasks((prev) => prev.map((t) => (t.id === updated.id ? updated : t)));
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

  return (
    <div
      className={`startup-app-viewport ${isHollowMode ? "hollow-active" : ""}`}
    >
      {isSwitchFlashing && <div className="switch-screen-flash" />}

      {/* Hidden Persistent Audio Element */}
      <audio ref={audioRef} {...audioProps} />

      <Sidebar />

      <div className="startup-main-wrapper">
        <header className="startup-top-bar">
          <div className="topbar-left-cluster">
            <div className="topbar-breadcrumb">
              <span className="topbar-brand-crumb">Switch</span>
              <span className="topbar-crumb-sep">/</span>
              <span className="view-breadcrumb-title">
                {activeTab === "dashboard"
                  ? "Overview"
                  : activeTab === "pomodoro"
                    ? "Pomodoro"
                    : activeTab === "stopwatch"
                      ? "Stopwatch"
                      : activeTab === "timer"
                        ? "Countdown"
                        : activeTab === "forest"
                          ? "Forest"
                          : activeTab === "tasks"
                            ? "Tasks"
                            : activeTab === "goals"
                              ? "Goals"
                              : activeTab === "mindmaps"
                                ? "Mind Maps"
                                : activeTab === "analytics"
                                  ? "Analytics"
                                  : activeTab === "music"
                                    ? "Library"
                                    : activeTab === "namida"
                                      ? "Discover"
                                      : activeTab === "videoplay"
                                        ? "Video Play"
                                        : activeTab === "remix"
                                        ? "Remix Lab"
                                        : activeTab === "cinematic"
                                          ? "Cinema"
                                          : "Calculator"}
              </span>
            </div>

            {currentSubject && (
              <button
                type="button"
                className="topbar-subject-tag"
                onClick={() => setIsSubjectModalOpen(true)}
                title="Switch active subject"
              >
                <span
                  className="subject-dot"
                  style={{ backgroundColor: currentSubject.color }}
                />
                <span>{currentSubject.name}</span>
              </button>
            )}
          </div>

          <div className="topbar-center-pill">
            <span className="pill-text-primary">
              Target <strong>{dailyGoalHours}h</strong>
            </span>
            <span className="pill-divider">/</span>
            <span className="pill-text-sub">
              {(totalStudyMinutes / 60).toFixed(1)}h logged
            </span>
          </div>

          <div className="topbar-right-tools">
            <button
              type="button"
              className={`topbar-persona-toggle ${isHollowMode ? "hollow" : ""}`}
              onClick={handleToggleSwitch}
              title={
                isHollowMode ? "Switch to Human mode" : "Switch to Hollow mode"
              }
            >
              <span className="persona-toggle-indicator" />
              <span className="persona-toggle-mode">
                {isHollowMode ? "Hollow" : "Human"}
              </span>
              {userProfile && (
                <span className="persona-toggle-user">
                  {isHollowMode
                    ? userProfile.hollowName
                    : userProfile.humanName}
                </span>
              )}
            </button>

            {(swIsRunning || pomoIsRunning || cdIsRunning) && (
              <button
                type="button"
                className="topbar-live-timer-indicator"
                onClick={() =>
                  setActiveTab(
                    swIsRunning
                      ? "stopwatch"
                      : pomoIsRunning
                        ? "pomodoro"
                        : "timer",
                  )
                }
                title="Active timer running. Click to view."
              >
                <span className="live-pulse-dot" />
                <span className="live-timer-text">
                  {swIsRunning
                    ? `${Math.floor(swElapsedMs / 60000)}:${String(Math.floor((swElapsedMs % 60000) / 1000)).padStart(2, "0")}`
                    : pomoIsRunning
                      ? `${Math.floor(pomoTimeLeft / 60)}:${String(pomoTimeLeft % 60).padStart(2, "0")}`
                      : `${Math.floor(cdSecondsRemaining / 60)}:${String(cdSecondsRemaining % 60).padStart(2, "0")}`}
                </span>
              </button>
            )}

            <button
              type="button"
              className="topbar-quick-action-btn primary"
              onClick={() => setActiveTab("pomodoro")}
            >
              <span>Start Focus</span>
            </button>

            <button
              type="button"
              className="topbar-icon-btn"
              onClick={() => setIsThemeModalOpen(true)}
              title="Preferences"
            >
              <PaletteIcon size={16} />
            </button>

            <button
              type="button"
              className="topbar-icon-btn"
              onClick={() => setIsSoundSettingsOpen(true)}
              title="Sound & EQ"
            >
              <EqualizerIcon size={16} />
            </button>
          </div>
        </header>

        {audioError && activeTab !== "cinematic" && (
          <div className="audio-error-banner" role="alert">
            <span>{audioError}</span>
            <button type="button" onClick={() => setAudioError(null)}>
              Dismiss
            </button>
          </div>
        )}

        {appNotice && activeTab !== "cinematic" && (
          <div
            className="audio-error-banner"
            role="status"
            style={
              appNotice.tone === "success"
                ? {
                    background: "rgba(16, 185, 129, 0.12)",
                    borderColor: "rgba(16, 185, 129, 0.35)",
                    color: "#6ee7b7",
                  }
                : appNotice.tone === "info"
                  ? {
                      background: "var(--accent-muted)",
                      borderColor: "var(--accent-primary)",
                      color: "var(--text-main)",
                    }
                  : undefined
            }
          >
            <span>{appNotice.text}</span>
            <button type="button" onClick={() => setAppNotice(null)}>
              Dismiss
            </button>
          </div>
        )}

        {lastCompletedPrompt && (
          <div
            role="status"
            style={{
              position: "fixed",
              bottom: "92px",
              right: "24px",
              zIndex: 75,
              maxWidth: "420px",
              padding: "12px 14px",
              borderRadius: "8px",
              background: "var(--bg-card)",
              border: "1px solid var(--accent-primary)",
              boxShadow: "0 14px 32px rgba(0, 0, 0, 0.45)",
              color: "var(--text-main)",
              display: "flex",
              flexDirection: "column",
              gap: "8px",
              fontSize: "12px",
            }}
          >
            <span style={{ fontWeight: 600 }}>
              Logged {lastCompletedPrompt.durationMinutes}m
              {lastCompletedPrompt.taskTitle
                ? ` on "${lastCompletedPrompt.taskTitle}"`
                : ""}
              .
            </span>
            <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
              {lastCompletedPrompt.taskId && (
                <button
                  type="button"
                  className="btn-primary"
                  style={{ padding: "4px 10px", fontSize: "11px" }}
                  onClick={() => {
                    const t = tasks.find(
                      (item) => item.id === lastCompletedPrompt.taskId,
                    );
                    if (t && !t.completed) handleToggleTask(t.id);
                    setActiveTaskId("");
                    setLastCompletedPrompt(null);
                  }}
                >
                  Mark Task Done
                </button>
              )}
              {lastCompletedPrompt.goalId && (
                <button
                  type="button"
                  className="btn-secondary"
                  style={{ padding: "4px 10px", fontSize: "11px" }}
                  onClick={() => {
                    const gId = lastCompletedPrompt.goalId!;
                    setGoals((prev) =>
                      prev.map((g) => {
                        if (g.id !== gId) return g;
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
                          completedAt:
                            nextPct >= 100 ? g.completedAt || Date.now() : undefined,
                        };
                      }),
                    );
                    setLastCompletedPrompt(null);
                  }}
                >
                  Advance Goal
                </button>
              )}
              <button
                type="button"
                className="btn-secondary"
                style={{ padding: "4px 10px", fontSize: "11px" }}
                onClick={() => setLastCompletedPrompt(null)}
              >
                Dismiss
              </button>
            </div>
          </div>
        )}

        <main
          className={`startup-workspace-scroll ${activeTab === "cinematic" ? "cinematic-active-mode" : ""}`}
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
              onUpdateTask={handleUpdateTask}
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
            <div className="music-tab-view">
              {/* Top Toolbar */}
              <div className="music-toolbar">
                <div className="music-search-wrap">
                  <SearchIcon size={16} className="search-icon-inside" />
                  <input
                    type="text"
                    placeholder="Search tracks, artists..."
                    value={musicSearchQuery}
                    onChange={(e) => setMusicSearchQuery(e.target.value)}
                    className="music-search-input"
                  />
                </div>

                {/* Filter Chips */}
                <div className="music-filter-chips">
                  {(["all", "MP3", "M4A", "favorites"] as const).map(
                    (filter) => (
                      <button
                        key={filter}
                        type="button"
                        className={`filter-chip ${musicFormatFilter === filter ? "active" : ""}`}
                        onClick={() => setMusicFormatFilter(filter)}
                      >
                        {filter === "all"
                          ? "All"
                          : filter === "favorites"
                            ? "Favorites"
                            : filter}
                      </button>
                    ),
                  )}
                </div>

                {/* Folder Selector, Lyrics and Refresh */}
                <div className="music-folder-controls">
                  <button
                    type="button"
                    className={`secondary-pill-btn ${isLyricsOpen ? "active" : ""}`}
                    onClick={() => setIsLyricsOpen(!isLyricsOpen)}
                    title={
                      isLyricsOpen ? "Hide lyrics panel" : "Show lyrics panel"
                    }
                  >
                    <LyricsIcon size={15} />
                    <span>{isLyricsOpen ? "Hide Lyrics" : "Show Lyrics"}</span>
                  </button>

                  <button
                    type="button"
                    className="secondary-pill-btn"
                    onClick={handleSelectFolder}
                    title={currentFolder}
                  >
                    <FolderIcon size={15} />
                    <span>Browse Folder</span>
                  </button>

                  <button
                    type="button"
                    className="secondary-pill-btn icon-only"
                    onClick={() => loadSongs()}
                    title="Reload folder"
                  >
                    <RefreshIcon size={15} />
                  </button>
                </div>
              </div>

              {/* Split View */}
              <div className="music-split-layout">
                {/* Left Vinyl Artwork & Realtime Spectrum */}
                <div className="music-nowplaying-card">
                  <div className="card-artwork-banner">
                    <VinylDisc
                      isPlaying={isPlaying}
                      artBg={currentArtTheme?.bg}
                      title={currentSong?.title}
                      artist={currentSong?.artist}
                      size={172}
                    />
                  </div>

                  <div className="nowplaying-details">
                    <h3 className="nowplaying-title">
                      {currentSong ? currentSong.title : "No track selected"}
                    </h3>
                    <p className="nowplaying-artist">
                      {currentSong
                        ? currentSong.artist
                        : "Select a track from the library"}
                    </p>
                  </div>

                  {/* Realtime Audio Visualizer */}
                  <div className="embedded-visualizer-container">
                    <div className="visualizer-header-row">
                      <span className="visualizer-label">
                        Realtime Spectrum
                      </span>
                      <button
                        type="button"
                        className="visualizer-mode-toggle"
                        onClick={() =>
                          setVisualizerMode(
                            visualizerMode === "bars" ? "wave" : "bars",
                          )
                        }
                      >
                        {visualizerMode === "bars" ? "Waveform" : "Bars"}
                      </button>
                    </div>
                    <Visualizer isPlaying={isPlaying} mode={visualizerMode} />
                  </div>
                </div>

                {/* Right Tracks List Table */}
                <div className="music-tracks-container">
                  <div className="tracks-header-row">
                    <span className="th-col col-idx">#</span>
                    <span
                      className="th-col col-title"
                      style={{ cursor: "pointer" }}
                      onClick={() => setMusicSortBy("title")}
                      title="Sort by Title"
                    >
                      Title {musicSortBy === "title" ? "•" : ""}
                    </span>
                    <span
                      className="th-col col-artist"
                      style={{ cursor: "pointer" }}
                      onClick={() => setMusicSortBy("artist")}
                      title="Sort by Artist"
                    >
                      Artist {musicSortBy === "artist" ? "•" : ""}
                    </span>
                    <span
                      className="th-col col-size"
                      style={{ cursor: "pointer" }}
                      onClick={() => setMusicSortBy("size")}
                      title="Sort by Size"
                    >
                      Size {musicSortBy === "size" ? "•" : ""}
                    </span>
                    <span className="th-col col-fav">Fav</span>
                  </div>

                  {isLoadingSongs ? (
                    <div className="tracks-loading-state">
                      <RefreshIcon size={24} className="spinning-icon" />
                      <p>Loading tracks from library...</p>
                    </div>
                  ) : filteredSongs.length === 0 ? (
                    <div className="tracks-empty-state">
                      <MusicIcon size={36} color="var(--text-muted)" />
                      <p>No audio files found matching criteria.</p>
                      <button
                        type="button"
                        className="secondary-pill-btn"
                        onClick={handleSelectFolder}
                      >
                        Select another folder
                      </button>
                    </div>
                  ) : (
                    <div className="tracks-scroll-list">
                      {filteredSongs.map((song, idx) => {
                        const isCurrent = currentSong?.id === song.id;
                        const isFav = favorites.has(song.id);

                        return (
                          <div
                            key={song.id}
                            className={`track-item-row ${isCurrent ? "active-playing" : ""}`}
                            onClick={() => {
                              const originalIdx = songs.findIndex(
                                (s) => s.id === song.id,
                              );
                              if (originalIdx !== -1)
                                playSongAtIndex(originalIdx);
                            }}
                          >
                            <span className="col-idx">
                              {isCurrent && isPlaying ? (
                                <span className="track-equalizer-bar" />
                              ) : (
                                idx + 1
                              )}
                            </span>

                            <div className="col-title track-title-group">
                              <span className="track-title-text">
                                {song.title}
                              </span>
                              <span className="track-badge-ext">
                                {song.extension}
                              </span>
                            </div>

                            <span className="col-artist">{song.artist}</span>

                            <span className="col-size">
                              {song.sizeFormatted}
                            </span>

                            <div className="col-fav">
                              <button
                                type="button"
                                className={`fav-button ${isFav ? "favorited" : ""}`}
                                onClick={(e) => toggleFavorite(song.id, e)}
                                title={
                                  isFav
                                    ? "Remove from favorites"
                                    : "Add to favorites"
                                }
                              >
                                <HeartIcon
                                  size={15}
                                  filled={isFav}
                                  color={
                                    isFav ? "#f43f5e" : "var(--text-muted)"
                                  }
                                />
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
            </div>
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
              selectedSubject={currentSubject}
              subjects={subjects}
              onSelectSubject={(id) => setSelectedSubjectId(id)}
              onOpenSubjectManager={() => setIsSubjectModalOpen(true)}
              swElapsedMs={swElapsedMs}
              swIsRunning={swIsRunning}
              swLaps={swLaps}
              onToggleSw={toggleSw}
              onResetSw={resetSw}
              onLapSw={lapSw}
              onSaveSw={saveSw}
              pomoTimeLeft={pomoTimeLeft}
              pomoIsRunning={pomoIsRunning}
              pomoMode={pomoMode}
              pomoFocusMinutes={pomoFocusMinutes}
              pomoShortBreakMinutes={timerPreferences.shortBreakMinutes}
              pomoLongBreakMinutes={timerPreferences.longBreakMinutes}
              pomoCycleCount={pomoCycleCount}
              pomoSelectedTree={pomoSelectedTree}
              onTogglePomo={togglePomo}
              onResetPomo={resetPomo}
              onSkipPomo={skipPomo}
              onSetPomoMode={handleSwitchPomoMode}
              onSetPomoFocusMinutes={handleChangePomoFocusMinutes}
              onSetPomoTree={(species) => setPomoSelectedTree(species)}
              cdSecondsRemaining={cdSecondsRemaining}
              cdIsRunning={cdIsRunning}
              cdInitialMinutes={cdInitialMinutes}
              onToggleCd={toggleCd}
              onResetCd={resetCd}
              onSetCdMinutes={handleSelectCdPreset}
              songs={songs}
              currentSong={currentSong}
              isPlayingSong={isPlaying}
              songCurrentTime={currentTime}
              songDuration={duration}
              songVolume={volume}
              isSongMuted={isMuted}
              songLoopMode={loopMode}
              isSongShuffle={isShuffle}
              onTogglePlaySong={togglePlayPause}
              onPlayNextSong={playNextTrack}
              onPlayPrevSong={playPrevTrack}
              onSeekSong={handleSeek}
              onSongVolumeChange={handleVolumeChange}
              onToggleSongMute={toggleMute}
              onCycleSongLoop={cycleLoopMode}
              onToggleSongShuffle={() => setIsShuffle(!isShuffle)}
              onSelectSongIndex={playSongAtIndex}
              onToggleLyrics={() => setIsLyricsOpen(!isLyricsOpen)}
              isLyricsOpen={isLyricsOpen}
              onOpenSoundSettings={() => setIsSoundSettingsOpen(true)}
              tasks={tasks}
              goals={goals}
              activeTaskId={activeTaskId}
              activeGoalId={activeGoalId}
              onSelectTask={setActiveTaskId}
              onSelectGoal={setActiveGoalId}
              ambientPreferences={ambientPreferences}
              onChangeAmbientPreferences={handleChangeAmbientPreferences}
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

          {activeTab === "calculator" && (
            <ScientificCalculator isHollow={isHollowMode} />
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
                };
                void playDirectSongItem(streamSong);
              }}
              localSongs={songs}
              onRefreshLocalSongs={() => {
                void loadSongs();
              }}
              onOpenVideoPlay={openVideoPlay}
              isHollowMode={isHollowMode}
            />
          )}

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

        {/* =========================================================================
            FLOATING DOCKED BOTTOM PLAYER BAR (Image 2 Luxury Floating Dock Style)
            ========================================================================= */}
        {activeTab !== "cinematic" && layoutSettings.showBottomPlayer && (
          <footer className="docked-floating-player">
            {/* Track Thumbnail & Titles */}
            <div
              className="docked-track-meta"
              onClick={() => setActiveTab("music")}
            >
              <div
                className={`docked-thumb ${isPlaying ? "docked-thumb-spin" : ""}`}
                style={{
                  background: currentArtTheme
                    ? currentArtTheme.bg
                    : "linear-gradient(135deg, var(--accent-primary) 0%, #1e1b4b 100%)",
                }}
              >
                <MusicIcon size={18} color="#ffffff" />
              </div>
              <div className="docked-text">
                <span className="docked-title">
                  {currentSong ? currentSong.title : "No track selected"}
                </span>
                <span className="docked-artist">
                  {currentSong
                    ? currentSong.artist
                    : "Select a song from library"}
                </span>
              </div>
            </div>

            {/* Center Controls & Progress Bar */}
            <div className="docked-center-controls">
              <div className="docked-buttons-row">
                <button
                  type="button"
                  className={`player-sub-btn ${isShuffle ? "active" : ""}`}
                  onClick={() => setIsShuffle(!isShuffle)}
                  title={isShuffle ? "Shuffle enabled" : "Shuffle disabled"}
                >
                  <ShuffleIcon
                    size={15}
                    color={isShuffle ? "var(--accent-primary)" : "currentColor"}
                  />
                </button>

                <button
                  type="button"
                  className="player-main-btn"
                  onClick={playPrevTrack}
                  title="Previous Track"
                >
                  <SkipBackIcon size={17} />
                </button>

                <button
                  type="button"
                  className="player-play-btn"
                  onClick={togglePlayPause}
                  title={isPlaying ? "Pause" : "Play"}
                >
                  {isPlaying ? <PauseIcon size={18} /> : <PlayIcon size={18} />}
                </button>

                <button
                  type="button"
                  className="player-main-btn"
                  onClick={playNextTrack}
                  title="Next Track"
                >
                  <SkipForwardIcon size={17} />
                </button>

                <button
                  type="button"
                  className={`player-sub-btn ${loopMode !== "none" ? "active" : ""}`}
                  onClick={cycleLoopMode}
                  title={`Loop: ${loopMode}`}
                >
                  <LoopIcon
                    size={15}
                    mode={loopMode}
                    color={
                      loopMode !== "none"
                        ? "var(--accent-primary)"
                        : "currentColor"
                    }
                  />
                </button>
              </div>

              {/* Seek Progress Bar */}
              <div className="docked-progress-row">
                <span className="time-label">{formatTime(currentTime)}</span>

                <div
                  className="progress-bar-track"
                  onClick={(e) => {
                    if (!duration) return;
                    const rect = e.currentTarget.getBoundingClientRect();
                    const clickX = e.clientX - rect.left;
                    const ratio = Math.max(0, Math.min(1, clickX / rect.width));
                    handleSeek(ratio * duration);
                  }}
                >
                  <div
                    className="progress-fill"
                    style={{
                      width: `${duration > 0 ? (currentTime / duration) * 100 : 0}%`,
                    }}
                  />
                </div>

                <span className="time-label">{formatTime(duration)}</span>
              </div>
            </div>

            {/* Right Tools: Volume & EQ */}
            <div className="docked-right-tools">
              <button
                type="button"
                className="player-sub-btn"
                onClick={toggleMute}
                title={isMuted ? "Unmute" : "Mute"}
              >
                <VolumeIcon size={16} volume={volume} muted={isMuted} />
              </button>

              <input
                type="range"
                min="0"
                max="1"
                step="0.01"
                value={isMuted ? 0 : volume}
                onChange={(e) => handleVolumeChange(parseFloat(e.target.value))}
                onInput={(e) =>
                  handleVolumeChange(
                    parseFloat((e.target as HTMLInputElement).value),
                  )
                }
                className="docked-volume-slider"
                title={`Volume: ${Math.round((isMuted ? 0 : volume) * 100)}%`}
                aria-label="Volume"
              />

              <button
                type="button"
                className={`player-sub-btn ${isLyricsOpen ? "active" : ""}`}
                onClick={() => setIsLyricsOpen(!isLyricsOpen)}
                title={isLyricsOpen ? "Hide Lyrics Panel" : "Show Lyrics Panel"}
              >
                <LyricsIcon
                  size={16}
                  color={
                    isLyricsOpen ? "var(--accent-primary)" : "currentColor"
                  }
                />
              </button>

              <button
                type="button"
                className="player-sub-btn"
                onClick={() => setIsSoundSettingsOpen(true)}
                title="Sound Settings & Equalizer"
              >
                <EqualizerIcon size={16} />
              </button>
            </div>
          </footer>
        )}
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
        }}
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
    </div>
  );
}
