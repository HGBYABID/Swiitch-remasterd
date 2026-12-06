import React, { useState, useEffect, useRef, useMemo } from "react";
import {
  SongItem,
  Subject,
  StudySession,
  PlantedTree,
  ThemeId,
  ThemeConfig,
  LayoutSettings,
  TimerPreferences,
  AmbientSoundPreferences,
  StreakSettings,
  SwitchPersonaConfig,
  WorkspaceBackupPayload,
  AppTab,
  TaskItem,
  GoalItem,
  MindMapData,
  SongPlayRecord,
  UserActivityLog,
  OnlineMusicTrack,
} from "./types";
import { audioEngine } from "./audioEngine";
import {
  DEFAULT_LAYOUT_SETTINGS,
  DEFAULT_TIMER_PREFERENCES,
  DEFAULT_AMBIENT_PREFERENCES,
  DEFAULT_STREAK_SETTINGS,
  DEFAULT_SWITCH_PERSONA_CONFIG,
  applyTheme,
  applyLayout,
  findThemeById,
} from "./themes";
import { sendStudyNotification } from "./utils/notifications";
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
import { VideoPlay, type VideoPlayRequest } from "./components/VideoPlay";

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
  DashboardIcon,
  PomodoroIcon,
  StopwatchIcon,
  TimerIcon,
  TreeIcon,
  ChartPieIcon,
  PaletteIcon,
  BookOpenIcon,
  HeartIcon,
  SparklesIcon,
  VideoIcon,
  CalculatorIcon,
  TasksIcon,
  MindMapIcon,
  LyricsIcon,
  TargetIcon,
  DownloadIcon,
} from "./components/Icons";
import { playStudyChime } from "./utils/chimes";
import { getTrackVisualTheme, formatTime } from "./utils/artUtils";
import "./assets/main.css";

// Default Starter Subjects
const DEFAULT_SUBJECTS: Subject[] = [
  {
    id: "math",
    name: "Mathematics",
    color: "#c6ff00",
    createdAt: 1700000000000,
  },
  {
    id: "cs",
    name: "Computer Science",
    color: "#38bdf8",
    createdAt: 1700000010000,
  },
  {
    id: "lit",
    name: "Literature & Writing",
    color: "#ff782d",
    createdAt: 1700000020000,
  },
  { id: "lang", name: "Languages", color: "#10b981", createdAt: 1700000030000 },
  {
    id: "science",
    name: "Natural Sciences",
    color: "#f43f5e",
    createdAt: 1700000040000,
  },
];

// Zero hardcoded sessions or trees - everything starts strictly at zero
const DEFAULT_SESSIONS: StudySession[] = [];
const DEFAULT_TREES: PlantedTree[] = [];

export default function App() {
  // Navigation Tab
  const [activeTab, setActiveTab] = useState<AppTab>(() => {
    try {
      const saved = localStorage.getItem("study_active_tab") as AppTab;
      if (
        [
          "dashboard",
          "pomodoro",
          "stopwatch",
          "timer",
          "forest",
          "tasks",
          "goals",
          "mindmaps",
          "analytics",
          "music",
          "namida",
          "videoplay",
          "remix",
          "cinematic",
          "calculator",
        ].includes(saved)
      ) {
        return saved;
      }
    } catch {
      // Ignore
    }
    return "dashboard";
  });

  const [videoPlayRequest, setVideoPlayRequest] =
    useState<VideoPlayRequest | null>(null);
  const videoPlayKeyRef = useRef(0);

  const openVideoPlay = (track: OnlineMusicTrack) => {
    videoPlayKeyRef.current += 1;
    setVideoPlayRequest({ key: videoPlayKeyRef.current, track });
    setActiveTab("videoplay");
  };

  const [customThemes, setCustomThemes] = useState<ThemeConfig[]>(() => {
    try {
      const saved = localStorage.getItem("switch_custom_themes");
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {
      // Ignore
    }
    return [];
  });

  const [layoutSettings, setLayoutSettings] = useState<LayoutSettings>(() => {
    try {
      const saved = localStorage.getItem("switch_layout_settings");
      if (saved) {
        return { ...DEFAULT_LAYOUT_SETTINGS, ...JSON.parse(saved) };
      }
    } catch {
      // Ignore
    }
    return DEFAULT_LAYOUT_SETTINGS;
  });

  // Theme Configuration (Built-in or Custom)
  const [currentTheme, setCurrentTheme] = useState<ThemeId>(() => {
    try {
      const saved = localStorage.getItem("study_theme") as ThemeId;
      if (saved) return saved;
    } catch {
      // Ignore
    }
    return "obsidian";
  });

  const [focusMinutes, setFocusMinutes] = useState<number>(() => {
    try {
      const saved = localStorage.getItem("study_focus_minutes");
      return saved ? parseInt(saved, 10) : 25;
    } catch {
      return 25;
    }
  });

  const [dailyGoalHours, setDailyGoalHours] = useState<number>(() => {
    try {
      const saved = localStorage.getItem("study_daily_goal");
      return saved ? parseFloat(saved) : 3;
    } catch {
      return 3;
    }
  });

  // Subjects Management
  const [subjects, setSubjects] = useState<Subject[]>(() => {
    try {
      const saved = localStorage.getItem("study_subjects");
      return saved ? JSON.parse(saved) : DEFAULT_SUBJECTS;
    } catch {
      return DEFAULT_SUBJECTS;
    }
  });

  const [selectedSubjectId, setSelectedSubjectId] = useState<string>(() => {
    try {
      const saved = localStorage.getItem("study_selected_subject_id");
      if (saved && subjects.some((s) => s.id === saved)) return saved;
    } catch {
      // Ignore
    }
    return subjects[0]?.id || "math";
  });

  // Sessions and Forest Tracking (Purge mock data, strictly starts at zero)
  const [sessions, setSessions] = useState<StudySession[]>(() => {
    try {
      const saved = localStorage.getItem("study_sessions");
      if (saved) {
        const parsed: StudySession[] = JSON.parse(saved);
        return parsed.filter((s) => !s.id.startsWith("init-"));
      }
    } catch {
      // Ignore
    }
    return DEFAULT_SESSIONS;
  });

  const [plantedTrees, setPlantedTrees] = useState<PlantedTree[]>(() => {
    try {
      const saved = localStorage.getItem("study_trees");
      if (saved) {
        const parsed: PlantedTree[] = JSON.parse(saved);
        return parsed.filter((t) => !t.id.startsWith("tree-init-"));
      }
    } catch {
      // Ignore
    }
    return DEFAULT_TREES;
  });

  // Real User Tasks (Strictly starts empty - zero fake data)
  const [tasks, setTasks] = useState<TaskItem[]>(() => {
    try {
      const saved = localStorage.getItem("study_tasks");
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  // Real User Goals (Unified with study_data.json + localStorage migration)
  const [goals, setGoals] = useState<GoalItem[]>(() => {
    try {
      const saved = localStorage.getItem("study_goals_data");
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  // Timer Preferences (break durations, auto-start, OS notifications, strict focus)
  const [timerPreferences, setTimerPreferences] = useState<TimerPreferences>(() => {
    try {
      const saved = localStorage.getItem("switch_timer_preferences");
      if (saved) {
        return { ...DEFAULT_TIMER_PREFERENCES, ...JSON.parse(saved) };
      }
    } catch {
      // Ignore
    }
    return DEFAULT_TIMER_PREFERENCES;
  });

  // Ambient Soundscape Mixer Preferences (offline Web Audio generator)
  const [ambientPreferences, setAmbientPreferences] =
    useState<AmbientSoundPreferences>(() => {
      try {
        const saved = localStorage.getItem("switch_ambient_preferences");
        if (saved) {
          const parsed = JSON.parse(saved);
          return {
            ...DEFAULT_AMBIENT_PREFERENCES,
            ...parsed,
            channels: {
              ...DEFAULT_AMBIENT_PREFERENCES.channels,
              ...(parsed.channels || {}),
            },
          };
        }
      } catch {
        // Ignore
      }
      return DEFAULT_AMBIENT_PREFERENCES;
    });

  // Dual Persona (Human vs. Hollow) Rule Configuration
  const [switchPersonaConfig, setSwitchPersonaConfig] =
    useState<SwitchPersonaConfig>(() => {
      try {
        const saved = localStorage.getItem("switch_persona_config");
        if (saved) {
          return { ...DEFAULT_SWITCH_PERSONA_CONFIG, ...JSON.parse(saved) };
        }
      } catch {
        // Ignore
      }
      return DEFAULT_SWITCH_PERSONA_CONFIG;
    });

  // Streak Protection Settings (rest days + weekly focus target)
  const [streakSettings, setStreakSettings] = useState<StreakSettings>(() => {
    try {
      const saved = localStorage.getItem("switch_streak_settings");
      if (saved) {
        return { ...DEFAULT_STREAK_SETTINGS, ...JSON.parse(saved) };
      }
    } catch {
      // Ignore
    }
    return DEFAULT_STREAK_SETTINGS;
  });

  // Active Focus Binding (Tasks & Goals synergy)
  const [activeTaskId, setActiveTaskId] = useState<string>("");
  const [activeGoalId, setActiveGoalId] = useState<string>("");
  const [lastCompletedPrompt, setLastCompletedPrompt] = useState<{
    durationMinutes: number;
    taskId?: string;
    taskTitle?: string;
    goalId?: string;
  } | null>(null);

  const handleChangeAmbientPreferences = (next: AmbientSoundPreferences) => {
    setAmbientPreferences(next);
    ambientEngine.sync(next, true);
  };

  useEffect(() => {
    return () => {
      ambientEngine.stopAll();
    };
  }, []);

  // Real User Mind Maps (Strictly starts empty - zero fake data)
  const [mindMaps, setMindMaps] = useState<MindMapData[]>(() => {
    try {
      const saved = localStorage.getItem("study_mindmaps");
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  // Song Playback Tracking for Analytics & Dashboard (Strictly calculated from real user actions)
  const [songPlayRecords, setSongPlayRecords] = useState<SongPlayRecord[]>(
    () => {
      try {
        const saved = localStorage.getItem("study_song_play_records");
        return saved ? JSON.parse(saved) : [];
      } catch {
        return [];
      }
    },
  );

  // Real User Activity Stream (Zero fake data)
  const [activityLogs, setActivityLogs] = useState<UserActivityLog[]>(() => {
    try {
      const saved = localStorage.getItem("study_activity_logs");
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  // Lyrics Panel Visibility (User can show or hide at any time)
  const [isLyricsOpen, setIsLyricsOpen] = useState<boolean>(() => {
    try {
      return localStorage.getItem("music_lyrics_open") === "true";
    } catch {
      return false;
    }
  });

  const lastTimeTickRef = useRef<number>(0);

  // User Profile (Stored safely in userData outside app code)
  const [userProfile, setUserProfile] = useState<{
    humanName: string;
    hollowName: string;
  } | null>(null);
  const [isOnboardingOpen, setIsOnboardingOpen] = useState<boolean>(false);

  // The Switch: Dual Persona State (Human Focus vs Hollow Unleashed Mode)
  const [isHollowMode, setIsHollowMode] = useState<boolean>(() => {
    try {
      return localStorage.getItem("study_hollow_mode") === "true";
    } catch {
      return false;
    }
  });
  const [isSwitchFlashing, setIsSwitchFlashing] = useState<boolean>(false);

  // Modals state
  const [isThemeModalOpen, setIsThemeModalOpen] = useState(false);
  const [isSubjectModalOpen, setIsSubjectModalOpen] = useState(false);
  const [isSoundSettingsOpen, setIsSoundSettingsOpen] = useState(false);

  // Music Player State (persisted folder; resolved dynamically on first run)
  const [songs, setSongs] = useState<SongItem[]>([]);
  const [currentFolder, setCurrentFolder] = useState<string>(() => {
    try {
      return localStorage.getItem("study_music_folder") || "";
    } catch {
      return "";
    }
  });
  const [isLoadingSongs, setIsLoadingSongs] = useState<boolean>(true);
  const [appNotice, setAppNotice] = useState<{
    text: string;
    tone: "info" | "success" | "warn";
  } | null>(null);
  const noticeTimerRef = useRef<number | null>(null);

  const showNotice = (
    text: string,
    tone: "info" | "success" | "warn" = "info",
  ) => {
    setAppNotice({ text, tone });
    if (noticeTimerRef.current) clearTimeout(noticeTimerRef.current);
    noticeTimerRef.current = window.setTimeout(() => {
      setAppNotice(null);
    }, 4500);
  };
  const [musicSearchQuery, setMusicSearchQuery] = useState<string>("");
  const [musicFormatFilter, setMusicFormatFilter] = useState<
    "all" | "MP3" | "M4A" | "favorites"
  >("all");
  const [musicSortBy, setMusicSortBy] = useState<"title" | "artist" | "size">(
    "title",
  );

  const [favorites, setFavorites] = useState<Set<string>>(() => {
    try {
      const saved = localStorage.getItem("study_music_favorites");
      return saved ? new Set(JSON.parse(saved)) : new Set();
    } catch {
      return new Set();
    }
  });

  // Audio Playback State
  const [currentSongIndex, setCurrentSongIndex] = useState<number>(-1);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [currentTime, setCurrentTime] = useState<number>(0);
  const [duration, setDuration] = useState<number>(0);
  const [volume, setVolume] = useState<number>(0.85);
  const [isMuted, setIsMuted] = useState<boolean>(false);
  const [loopMode, setLoopMode] = useState<"none" | "all" | "one">("all");
  const [isShuffle, setIsShuffle] = useState<boolean>(false);
  const [playbackRate, setPlaybackRate] = useState<number>(1.0);
  const [preservesPitch, setPreservesPitch] = useState<boolean>(true);
  const [visualizerMode, setVisualizerMode] = useState<"bars" | "wave">("bars");
  const [audioSettingsRev, setAudioSettingsRev] = useState<number>(0);
  const [audioError, setAudioError] = useState<string | null>(null);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const lastNonZeroVolumeRef = useRef<number>(0.85);

  // Keep audio volume & mute synced with both HTMLAudioElement (fallback) and WebAudio masterGain (primary in WebKitGTK)
  useEffect(() => {
    const targetGain = isMuted ? 0 : volume;
    audioEngine.setMasterVolume(targetGain);
    if (audioRef.current) {
      audioRef.current.muted = isMuted;
      audioRef.current.volume = audioEngine.hasActiveGraph() ? 1 : targetGain;
    }
  }, [volume, isMuted]);

  // Apply Theme & Custom Themes on change
  useEffect(() => {
    applyTheme(currentTheme, customThemes);
    try {
      localStorage.setItem("study_theme", currentTheme);
      localStorage.setItem("switch_custom_themes", JSON.stringify(customThemes));
    } catch {
      // Ignore
    }
  }, [currentTheme, customThemes]);

  // Apply Workspace Layout on change
  useEffect(() => {
    applyLayout(layoutSettings);
    try {
      localStorage.setItem(
        "switch_layout_settings",
        JSON.stringify(layoutSettings),
      );
    } catch {
      // Ignore
    }
  }, [layoutSettings]);

  // Save Tab
  useEffect(() => {
    try {
      localStorage.setItem("study_active_tab", activeTab);
    } catch {
      // Ignore
    }
  }, [activeTab]);

  // Save Subjects
  useEffect(() => {
    try {
      localStorage.setItem("study_subjects", JSON.stringify(subjects));
    } catch {
      // Ignore
    }
  }, [subjects]);

  // Save Selected Subject
  useEffect(() => {
    try {
      localStorage.setItem("study_selected_subject_id", selectedSubjectId);
    } catch {
      // Ignore
    }
  }, [selectedSubjectId]);

  // Save Sessions
  useEffect(() => {
    try {
      localStorage.setItem("study_sessions", JSON.stringify(sessions));
    } catch {
      // Ignore
    }
  }, [sessions]);

  // Save Planted Trees
  useEffect(() => {
    try {
      localStorage.setItem("study_trees", JSON.stringify(plantedTrees));
    } catch {
      // Ignore
    }
  }, [plantedTrees]);

  // Save Music Favorites
  useEffect(() => {
    try {
      localStorage.setItem(
        "study_music_favorites",
        JSON.stringify(Array.from(favorites)),
      );
    } catch {
      // Ignore
    }
  }, [favorites]);

  // Save Focus sprint minutes
  useEffect(() => {
    try {
      localStorage.setItem("study_focus_minutes", String(focusMinutes));
    } catch {
      // Ignore
    }
  }, [focusMinutes]);

  // Save Daily Goal
  useEffect(() => {
    try {
      localStorage.setItem("study_daily_goal", String(dailyGoalHours));
    } catch {
      // Ignore
    }
  }, [dailyGoalHours]);

  // Load All Study Data, Volume, Loop settings & User Profile from user's personal file outside app
  const isDataLoadedRef = useRef(false);

  useEffect(() => {
    const loadAllUserData = async () => {
      let resolvedFolder = "";
      try {
        resolvedFolder = localStorage.getItem("study_music_folder") || "";
      } catch {
        resolvedFolder = "";
      }

      try {
        if (window.api && window.api.getStudyData) {
          const studyData = await window.api.getStudyData();
          if (studyData) {
            // Restore volume if previously saved, else keep current
            if (
              typeof studyData.volume === "number" &&
              !isNaN(studyData.volume)
            ) {
              setVolume(studyData.volume);
              if (studyData.volume > 0)
                lastNonZeroVolumeRef.current = studyData.volume;
              audioEngine.setMasterVolume(studyData.volume);
              if (audioRef.current) {
                audioRef.current.volume = audioEngine.hasActiveGraph()
                  ? 1
                  : studyData.volume;
              }
            }

            // Loop mode defaults to 'all' on opening app (per requirement)
            setLoopMode("all");

            // Restore persisted music folder
            if (
              typeof studyData.currentFolder === "string" &&
              studyData.currentFolder.trim()
            ) {
              resolvedFolder = studyData.currentFolder.trim();
            }

            // Restore custom themes, layout settings & timer preferences
            if (Array.isArray(studyData.customThemes)) {
              setCustomThemes(studyData.customThemes);
            }
            if (
              studyData.layoutSettings &&
              typeof studyData.layoutSettings === "object"
            ) {
              setLayoutSettings({
                ...DEFAULT_LAYOUT_SETTINGS,
                ...studyData.layoutSettings,
              });
            }
            if (
              studyData.timerPreferences &&
              typeof studyData.timerPreferences === "object"
            ) {
              setTimerPreferences({
                ...DEFAULT_TIMER_PREFERENCES,
                ...studyData.timerPreferences,
              });
            }
            if (
              studyData.ambientPreferences &&
              typeof studyData.ambientPreferences === "object"
            ) {
              setAmbientPreferences({
                ...DEFAULT_AMBIENT_PREFERENCES,
                ...studyData.ambientPreferences,
                channels: {
                  ...DEFAULT_AMBIENT_PREFERENCES.channels,
                  ...(studyData.ambientPreferences.channels || {}),
                },
              });
            }
            if (
              studyData.switchPersonaConfig &&
              typeof studyData.switchPersonaConfig === "object"
            ) {
              setSwitchPersonaConfig({
                ...DEFAULT_SWITCH_PERSONA_CONFIG,
                ...studyData.switchPersonaConfig,
              });
            }
            if (
              studyData.streakSettings &&
              typeof studyData.streakSettings === "object"
            ) {
              setStreakSettings({
                ...DEFAULT_STREAK_SETTINGS,
                ...studyData.streakSettings,
              });
            }

            // Restore subjects
            if (
              Array.isArray(studyData.subjects) &&
              studyData.subjects.length > 0
            ) {
              setSubjects(studyData.subjects);
            }

            // Restore study sessions
            if (Array.isArray(studyData.sessions)) {
              setSessions(studyData.sessions);
            }

            // Restore planted trees
            if (Array.isArray(studyData.plantedTrees)) {
              setPlantedTrees(studyData.plantedTrees);
            }

            // Restore tasks
            if (Array.isArray(studyData.tasks)) {
              setTasks(studyData.tasks);
            }

            // Restore goals (preserving legacy localStorage goals if studyData predates goals)
            if (Array.isArray(studyData.goals)) {
              if (studyData.goals.length > 0) {
                setGoals(studyData.goals);
              } else {
                try {
                  const legacyGoals = localStorage.getItem("study_goals_data");
                  if (legacyGoals) {
                    const parsedLegacy = JSON.parse(legacyGoals);
                    if (Array.isArray(parsedLegacy) && parsedLegacy.length > 0) {
                      setGoals(parsedLegacy);
                    } else {
                      setGoals([]);
                    }
                  }
                } catch {
                  setGoals([]);
                }
              }
            }

            // Restore mind maps
            if (Array.isArray(studyData.mindMaps)) {
              setMindMaps(studyData.mindMaps);
            }

            // Restore song play records
            if (Array.isArray(studyData.songPlayRecords)) {
              setSongPlayRecords(studyData.songPlayRecords);
            }

            // Restore activity logs
            if (Array.isArray(studyData.activityLogs)) {
              setActivityLogs(studyData.activityLogs);
            }

            // Restore theme (supports built-in and saved custom themes)
            if (studyData.currentTheme) {
              const restoredCustom: ThemeConfig[] = Array.isArray(
                studyData.customThemes,
              )
                ? studyData.customThemes
                : customThemes;
              const matched = findThemeById(
                studyData.currentTheme as ThemeId,
                restoredCustom,
              );
              setCurrentTheme(matched.id);
            }

            // Restore focus duration & goal
            if (typeof studyData.focusMinutes === "number") {
              setFocusMinutes(studyData.focusMinutes);
            }
            if (typeof studyData.dailyGoalHours === "number") {
              setDailyGoalHours(studyData.dailyGoalHours);
            }

            // Restore saved equalizer & audio settings
            if (studyData.audioSettings) {
              audioEngine.applySnapshot(studyData.audioSettings);
              if (typeof studyData.audioSettings.playbackRate === "number") {
                setPlaybackRate(studyData.audioSettings.playbackRate);
              }
              if (typeof studyData.audioSettings.preservesPitch === "boolean") {
                setPreservesPitch(studyData.audioSettings.preservesPitch);
              }
            }

            // Restore user profile
            if (
              studyData.userProfile &&
              studyData.userProfile.humanName &&
              studyData.userProfile.hollowName
            ) {
              setUserProfile(studyData.userProfile);
            } else if (window.api.getUserProfile) {
              const p = await window.api.getUserProfile();
              if (p && p.humanName && p.hollowName) {
                setUserProfile(p);
              } else {
                setIsOnboardingOpen(true);
              }
            } else {
              setIsOnboardingOpen(true);
            }
          } else {
            // No study data file exists yet; check legacy profile
            setLoopMode("all");
            if (window.api && window.api.getUserProfile) {
              const profile = await window.api.getUserProfile();
              if (profile && profile.humanName && profile.hollowName) {
                setUserProfile(profile);
              } else {
                setIsOnboardingOpen(true);
              }
            } else {
              setIsOnboardingOpen(true);
            }
          }
        }

        if (!resolvedFolder && window.api?.getDefaultFolder) {
          resolvedFolder = await window.api.getDefaultFolder();
        }
      } catch (err) {
        console.error("Failed to load study data:", err);
      } finally {
        if (resolvedFolder) {
          setCurrentFolder(resolvedFolder);
          try {
            localStorage.setItem("study_music_folder", resolvedFolder);
          } catch {
            // Ignore
          }
        } else {
          setIsLoadingSongs(false);
        }
        isDataLoadedRef.current = true;
      }
    };

    loadAllUserData();
  }, []);

  // Auto-persist study data, subjects, sessions, trees, tasks, goals, mind maps, song plays outside the app
  useEffect(() => {
    if (!isDataLoadedRef.current) return;

    const persistTimeout = setTimeout(() => {
      try {
        localStorage.setItem("study_tasks", JSON.stringify(tasks));
        localStorage.setItem("study_goals_data", JSON.stringify(goals));
        localStorage.setItem("study_mindmaps", JSON.stringify(mindMaps));
        localStorage.setItem(
          "study_song_play_records",
          JSON.stringify(songPlayRecords),
        );
        localStorage.setItem(
          "study_activity_logs",
          JSON.stringify(activityLogs),
        );
        localStorage.setItem("music_lyrics_open", String(isLyricsOpen));
        localStorage.setItem(
          "switch_timer_preferences",
          JSON.stringify(timerPreferences),
        );
        localStorage.setItem(
          "switch_ambient_preferences",
          JSON.stringify(ambientPreferences),
        );
        localStorage.setItem(
          "switch_persona_config",
          JSON.stringify(switchPersonaConfig),
        );
        localStorage.setItem(
          "switch_streak_settings",
          JSON.stringify(streakSettings),
        );
        if (currentFolder) {
          localStorage.setItem("study_music_folder", currentFolder);
        }
      } catch {
        // Ignore
      }

      if (window.api && window.api.saveStudyData) {
        const payload = {
          volume,
          loopMode,
          currentFolder,
          subjects,
          sessions,
          plantedTrees,
          tasks,
          goals,
          mindMaps,
          songPlayRecords,
          activityLogs,
          userProfile,
          currentTheme,
          customThemes,
          layoutSettings,
          timerPreferences,
          ambientPreferences,
          switchPersonaConfig,
          streakSettings,
          dailyGoalHours,
          focusMinutes,
          audioSettings: {
            bands: audioEngine.currentBands,
            preset: audioEngine.currentPreset,
            bassBoostDb: audioEngine.bassBoostDb,
            pan: audioEngine.pan,
            spatialEnabled: audioEngine.spatialEnabled,
            spatialIntensity: audioEngine.spatialIntensity,
            playbackRate,
            preservesPitch,
          },
        };
        window.api
          .saveStudyData(payload)
          .catch((err) => console.error("Failed to save study data:", err));
      }
    }, 300);

    return () => clearTimeout(persistTimeout);
  }, [
    volume,
    loopMode,
    currentFolder,
    subjects,
    sessions,
    plantedTrees,
    tasks,
    goals,
    mindMaps,
    songPlayRecords,
    activityLogs,
    isLyricsOpen,
    userProfile,
    currentTheme,
    customThemes,
    layoutSettings,
    timerPreferences,
    ambientPreferences,
    switchPersonaConfig,
    streakSettings,
    dailyGoalHours,
    focusMinutes,
    playbackRate,
    preservesPitch,
    audioSettingsRev,
  ]);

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
        setAudioSettingsRev((r) => r + 1);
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
            setAudioSettingsRev((r) => r + 1);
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

  // Load songs from active directory
  const loadSongs = async (folder?: string, keepSongId?: string) => {
    setIsLoadingSongs(true);
    try {
      const target = folder || currentFolder;
      if (window.api && window.api.getSongs) {
        const list = await window.api.getSongs(target);
        setSongs(list || []);
        const targetId = keepSongId || songs[currentSongIndex]?.id;
        if (targetId && list) {
          const newIdx = list.findIndex((s) => s.id === targetId);
          if (newIdx !== -1) setCurrentSongIndex(newIdx);
        }
      } else {
        setSongs([]);
      }
    } catch (e) {
      console.error("Failed to load songs:", e);
      setSongs([]);
    } finally {
      setIsLoadingSongs(false);
    }
  };

  useEffect(() => {
    if (currentFolder && currentFolder.trim()) {
      void loadSongs(currentFolder);
    }
  }, [currentFolder]);

  // Current active song object
  const currentSong =
    currentSongIndex >= 0 && currentSongIndex < songs.length
      ? songs[currentSongIndex]
      : null;

  const applyRateAndPitch = (
    el: HTMLAudioElement,
    rate: number,
    preserve: boolean,
  ) => {
    el.playbackRate = rate;
    // @ts-ignore preservesPitch browser properties
    el.preservesPitch = preserve;
    // @ts-ignore webkit prefix fallback
    if ("webkitPreservesPitch" in el) el.webkitPreservesPitch = preserve;
  };

  // Ensure Audio Engine initialization and sync master volume
  const ensureAudioEngineInit = async () => {
    if (audioRef.current) {
      audioEngine.init(audioRef.current);
      await audioEngine.resume();
      const targetVol = isMuted ? 0 : volume;
      audioEngine.setMasterVolume(targetVol);
      audioRef.current.muted = isMuted;
      audioRef.current.volume = audioEngine.hasActiveGraph() ? 1 : targetVol;
    }
  };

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

  const startAudioElementPlayback = async (song: SongItem) => {
    setAudioError(null);
    await ensureAudioEngineInit();
    const el = audioRef.current;
    if (!el) return;

    let playUrl = song.url;
    if (
      playUrl.startsWith("media://") &&
      song.path &&
      window.api?.resolveMediaUrl
    ) {
      playUrl = await window.api.resolveMediaUrl(song.path);
    } else if (
      (playUrl.startsWith("https://") || playUrl.startsWith("http://")) &&
      !playUrl.startsWith("http://127.0.0.1") &&
      window.api?.proxyMediaUrl
    ) {
      playUrl = await window.api.proxyMediaUrl(playUrl);
    }

    if (el.src !== playUrl) {
      el.src = playUrl;
    }
    const targetVol = isMuted ? 0 : volume;
    audioEngine.setMasterVolume(targetVol);
    el.muted = isMuted;
    el.volume = audioEngine.hasActiveGraph() ? 1 : targetVol;
    applyRateAndPitch(el, playbackRate, preservesPitch);

    try {
      await el.play();
      setIsPlaying(true);
    } catch (err: any) {
      console.warn("Playback error:", err);
      setIsPlaying(false);
      setAudioError(
        `Could not play "${song.title}": ${err?.message || "Unsupported format"}`,
      );
    }
  };

  // Play Song by index
  const playSongAtIndex = async (index: number) => {
    if (index < 0 || index >= songs.length) return;
    const song = songs[index];
    setCurrentSongIndex(index);
    recordSongPlay(song);
    await startAudioElementPlayback(song);
  };

  // Play a SongItem directly (e.g., from Namida local or online stream)
  const playDirectSongItem = async (song: SongItem) => {
    const existingIdx = songs.findIndex((s) => s.id === song.id);
    if (existingIdx !== -1) {
      await playSongAtIndex(existingIdx);
      return;
    }
    setSongs((prev) => [song, ...prev.filter((s) => s.id !== song.id)]);
    setCurrentSongIndex(0);
    recordSongPlay(song);
    await startAudioElementPlayback(song);
  };

  // Toggle Play / Pause
  const togglePlayPause = async () => {
    if (!currentSong) {
      if (songs.length > 0) {
        await playSongAtIndex(0);
      }
      return;
    }

    await ensureAudioEngineInit();
    const el = audioRef.current;
    if (!el) return;

    if (isPlaying) {
      el.pause();
      setIsPlaying(false);
    } else {
      if (!el.src) {
        await startAudioElementPlayback(currentSong);
        return;
      }
      applyRateAndPitch(el, playbackRate, preservesPitch);
      try {
        await el.play();
        setIsPlaying(true);
      } catch (e: any) {
        console.warn("Play error:", e);
        setIsPlaying(false);
        setAudioError(`Playback failed: ${e?.message || "Error"}`);
      }
    }
  };

  // Next Track
  const playNextTrack = () => {
    if (songs.length === 0) return;

    if (isShuffle) {
      const nextIdx = Math.floor(Math.random() * songs.length);
      playSongAtIndex(nextIdx);
      return;
    }

    if (currentSongIndex < songs.length - 1) {
      playSongAtIndex(currentSongIndex + 1);
    } else if (loopMode === "all") {
      playSongAtIndex(0);
    } else {
      setIsPlaying(false);
    }
  };

  // Previous Track
  const playPrevTrack = () => {
    if (songs.length === 0) return;

    if (currentTime > 3 && audioRef.current) {
      audioRef.current.currentTime = 0;
      return;
    }

    if (currentSongIndex > 0) {
      playSongAtIndex(currentSongIndex - 1);
    } else if (loopMode === "all") {
      playSongAtIndex(songs.length - 1);
    } else {
      if (audioRef.current) {
        audioRef.current.currentTime = 0;
      }
    }
  };

  // Handle Track Completion
  const handleAudioEnded = () => {
    if (loopMode === "one") {
      if (audioRef.current) {
        audioRef.current.currentTime = 0;
        audioRef.current.play().catch(() => {});
      }
    } else {
      playNextTrack();
    }
  };

  // Volume & Mute (drives WebAudio masterGain + HTMLAudio fallback)
  const handleVolumeChange = (newVol: number) => {
    const safeVol = Math.max(0, Math.min(1, newVol));
    if (safeVol > 0) lastNonZeroVolumeRef.current = safeVol;

    setVolume(safeVol);
    setIsMuted(safeVol === 0);
    audioEngine.setMasterVolume(safeVol);

    if (audioRef.current) {
      audioRef.current.muted = safeVol === 0;
      audioRef.current.volume = audioEngine.hasActiveGraph() ? 1 : safeVol;
    }
  };

  const toggleMute = () => {
    const audio = audioRef.current;

    if (isMuted || volume === 0) {
      const restoredVolume = volume > 0 ? volume : lastNonZeroVolumeRef.current;
      setVolume(restoredVolume);
      setIsMuted(false);
      audioEngine.setMasterVolume(restoredVolume);
      if (audio) {
        audio.muted = false;
        audio.volume = audioEngine.hasActiveGraph() ? 1 : restoredVolume;
      }
    } else {
      if (volume > 0) lastNonZeroVolumeRef.current = volume;
      setIsMuted(true);
      audioEngine.setMasterVolume(0);
      if (audio) {
        audio.muted = true;
        audio.volume = audioEngine.hasActiveGraph() ? 1 : 0;
      }
    }
  };

  const cycleLoopMode = () => {
    if (loopMode === "none") setLoopMode("all");
    else if (loopMode === "all") setLoopMode("one");
    else setLoopMode("none");
  };

  const handleSeek = (newTime: number) => {
    setCurrentTime(newTime);
    if (audioRef.current) {
      audioRef.current.currentTime = newTime;
    }
  };

  const handleSelectFolder = async () => {
    if (window.api && window.api.selectFolder) {
      const selected = await window.api.selectFolder();
      if (selected) {
        setCurrentFolder(selected);
        try {
          localStorage.setItem("study_music_folder", selected);
        } catch {
          // Ignore
        }
      }
    }
  };

  const toggleFavorite = (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    setFavorites((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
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

  // =========================================================================
  // APP-LEVEL PERSISTENT TIMERS (Wall-clock driven, StrictMode-safe)
  // =========================================================================

  const initialTimerSnapshot = useMemo(() => {
    try {
      const raw = localStorage.getItem("switch_active_timers_v1");
      if (raw) return JSON.parse(raw);
    } catch {
      // Ignore
    }
    return null;
  }, []);

  // 1. Persistent Stopwatch
  const [swElapsedMs, setSwElapsedMs] = useState<number>(() =>
    typeof initialTimerSnapshot?.swElapsedMs === "number"
      ? Math.max(0, initialTimerSnapshot.swElapsedMs)
      : 0,
  );
  const [swIsRunning, setSwIsRunning] = useState<boolean>(false);
  const [swLaps, setSwLaps] = useState<
    Array<{ index: number; time: number; splitTime: number }>
  >(() =>
    Array.isArray(initialTimerSnapshot?.swLaps)
      ? initialTimerSnapshot.swLaps
      : [],
  );
  const swStartTimeRef = useRef<number>(0);
  const swIntervalRef = useRef<number | null>(null);
  const swElapsedRef = useRef<number>(swElapsedMs);
  swElapsedRef.current = swElapsedMs;

  useEffect(() => {
    if (swIsRunning) {
      swStartTimeRef.current = Date.now() - swElapsedRef.current;
      // If user is watching stopwatch or cinematic mode, animate smoothly at 40ms (25fps).
      // On other tabs (music, dashboard, etc.), throttle to 500ms to eliminate unnecessary root App re-renders.
      const intervalMs =
        activeTab === "stopwatch" || activeTab === "cinematic" ? 40 : 500;
      swIntervalRef.current = window.setInterval(() => {
        setSwElapsedMs(Date.now() - swStartTimeRef.current);
      }, intervalMs);
    } else {
      if (swIntervalRef.current) clearInterval(swIntervalRef.current);
    }
    return () => {
      if (swIntervalRef.current) clearInterval(swIntervalRef.current);
    };
  }, [swIsRunning, activeTab]);

  const toggleSw = () => {
    playStudyChime("tap");
    setSwIsRunning((prev) => !prev);
  };

  const resetSw = () => {
    setSwIsRunning(false);
    setSwElapsedMs(0);
    setSwLaps([]);
  };

  const lapSw = () => {
    if (!swIsRunning) return;
    const prevTime = swLaps.length > 0 ? swLaps[0].time : 0;
    const splitTime = swElapsedMs - prevTime;
    setSwLaps((prev) => [
      {
        index: prev.length + 1,
        time: swElapsedMs,
        splitTime,
      },
      ...prev,
    ]);
  };

  const saveSw = () => {
    const mins = Math.round(swElapsedMs / 60000);
    if (mins >= 1) {
      handleStudySessionComplete(mins, "stopwatch");
      playStudyChime("focusComplete");
      showNotice(
        `Logged ${mins}m stopwatch session to ${currentSubject?.name || "General Focus"}.`,
        "success",
      );
      resetSw();
    } else {
      showNotice(
        "Session is under 1 minute. Keep studying to log it.",
        "warn",
      );
    }
  };

  // 2. Persistent Pomodoro (Wall-clock + StrictMode-safe completion)
  const [pomoMode, setPomoMode] = useState<
    "focus" | "shortBreak" | "longBreak"
  >(() =>
    initialTimerSnapshot?.pomoMode === "shortBreak" ||
    initialTimerSnapshot?.pomoMode === "longBreak"
      ? initialTimerSnapshot.pomoMode
      : "focus",
  );
  const [pomoFocusMinutes, setPomoFocusMinutes] = useState<number>(() =>
    typeof initialTimerSnapshot?.pomoFocusMinutes === "number" &&
    initialTimerSnapshot.pomoFocusMinutes > 0
      ? initialTimerSnapshot.pomoFocusMinutes
      : focusMinutes,
  );
  const [pomoTimeLeft, setPomoTimeLeft] = useState<number>(() =>
    typeof initialTimerSnapshot?.pomoTimeLeft === "number" &&
    initialTimerSnapshot.pomoTimeLeft > 0
      ? initialTimerSnapshot.pomoTimeLeft
      : focusMinutes * 60,
  );
  const [pomoIsRunning, setPomoIsRunning] = useState<boolean>(false);
  const [pomoCycleCount, setPomoCycleCount] = useState<number>(() =>
    typeof initialTimerSnapshot?.pomoCycleCount === "number"
      ? initialTimerSnapshot.pomoCycleCount
      : 0,
  );
  const [pomoSelectedTree, setPomoSelectedTree] = useState<
    PlantedTree["species"]
  >(() =>
    initialTimerSnapshot?.pomoSelectedTree || "sakura",
  );

  const pomoTimerRef = useRef<number | null>(null);
  const pomoEndTimeRef = useRef<number | null>(null);
  const pomoTimeLeftRef = useRef<number>(pomoTimeLeft);
  pomoTimeLeftRef.current = pomoTimeLeft;
  const pomoCompletedRef = useRef<boolean>(false);
  const prevFocusSettingRef = useRef<number>(focusMinutes);
  const prevShortBreakRef = useRef<number>(timerPreferences.shortBreakMinutes);
  const prevLongBreakRef = useRef<number>(timerPreferences.longBreakMinutes);

  const pomoModeRef = useRef(pomoMode);
  pomoModeRef.current = pomoMode;
  const pomoFocusMinutesRef = useRef(pomoFocusMinutes);
  pomoFocusMinutesRef.current = pomoFocusMinutes;
  const pomoCycleCountRef = useRef(pomoCycleCount);
  pomoCycleCountRef.current = pomoCycleCount;
  const pomoSelectedTreeRef = useRef(pomoSelectedTree);
  pomoSelectedTreeRef.current = pomoSelectedTree;
  const timerPrefsRef = useRef(timerPreferences);
  timerPrefsRef.current = timerPreferences;
  const currentSubjectRef = useRef(currentSubject);
  currentSubjectRef.current = currentSubject;
  const handlePomodoroCompleteRef = useRef(handlePomodoroComplete);
  handlePomodoroCompleteRef.current = handlePomodoroComplete;
  const handleStudySessionCompleteRef = useRef(handleStudySessionComplete);
  handleStudySessionCompleteRef.current = handleStudySessionComplete;

  // Only sync when the focusMinutes preference itself changes (never reset when pausing!)
  useEffect(() => {
    const prevMins = prevFocusSettingRef.current;
    if (prevMins === focusMinutes) return;
    prevFocusSettingRef.current = focusMinutes;
    setPomoFocusMinutes(focusMinutes);
    if (!pomoIsRunning && pomoMode === "focus" && pomoTimeLeftRef.current === prevMins * 60) {
      const nextSecs = focusMinutes * 60;
      pomoTimeLeftRef.current = nextSecs;
      setPomoTimeLeft(nextSecs);
    }
  }, [focusMinutes, pomoIsRunning, pomoMode]);

  // Sync break duration preferences if changed while idle in that break mode
  useEffect(() => {
    const prevShort = prevShortBreakRef.current;
    const prevLong = prevLongBreakRef.current;
    prevShortBreakRef.current = timerPreferences.shortBreakMinutes;
    prevLongBreakRef.current = timerPreferences.longBreakMinutes;

    if (!pomoIsRunning && pomoMode === "shortBreak" && prevShort !== timerPreferences.shortBreakMinutes && pomoTimeLeftRef.current === prevShort * 60) {
      const nextSecs = timerPreferences.shortBreakMinutes * 60;
      pomoTimeLeftRef.current = nextSecs;
      setPomoTimeLeft(nextSecs);
    }
    if (!pomoIsRunning && pomoMode === "longBreak" && prevLong !== timerPreferences.longBreakMinutes && pomoTimeLeftRef.current === prevLong * 60) {
      const nextSecs = timerPreferences.longBreakMinutes * 60;
      pomoTimeLeftRef.current = nextSecs;
      setPomoTimeLeft(nextSecs);
    }
  }, [timerPreferences.shortBreakMinutes, timerPreferences.longBreakMinutes, pomoIsRunning, pomoMode]);

  useEffect(() => {
    if (pomoIsRunning) {
      pomoCompletedRef.current = false;
      pomoEndTimeRef.current = Date.now() + pomoTimeLeftRef.current * 1000;

      pomoTimerRef.current = window.setInterval(() => {
        const endMs = pomoEndTimeRef.current;
        if (!endMs) return;
        const rem = Math.max(0, Math.ceil((endMs - Date.now()) / 1000));
        if (rem !== pomoTimeLeftRef.current) {
          pomoTimeLeftRef.current = rem;
          setPomoTimeLeft(rem);
        }

        if (rem <= 0 && !pomoCompletedRef.current) {
          pomoCompletedRef.current = true;
          pomoEndTimeRef.current = null;

          const activeMode = pomoModeRef.current;
          const activeFocusMins = pomoFocusMinutesRef.current;
          const prefs = timerPrefsRef.current;
          const subName = currentSubjectRef.current?.name || "General Focus";

          if (activeMode === "focus") {
            playStudyChime("focusComplete");
            handlePomodoroCompleteRef.current(
              activeFocusMins,
              "pomodoro",
              pomoSelectedTreeRef.current,
            );
            const nextCycle = pomoCycleCountRef.current + 1;
            setPomoCycleCount(nextCycle);

            const nextMode = nextCycle % 4 === 0 ? "longBreak" : "shortBreak";
            const nextSecs =
              (nextMode === "longBreak"
                ? prefs.longBreakMinutes
                : prefs.shortBreakMinutes) * 60;
            setPomoMode(nextMode);
            pomoTimeLeftRef.current = nextSecs;
            setPomoTimeLeft(nextSecs);

            showNotice(
              `${activeFocusMins}m focus complete (${subName}). ${nextMode === "longBreak" ? "Long" : "Short"} break ready!`,
              "success",
            );
            if (prefs.enableDesktopNotifications) {
              void sendStudyNotification(
                "Focus Sprint Complete",
                `${activeFocusMins}m ${subName} logged. Time for a ${nextMode === "longBreak" ? "long" : "short"} break.`,
              );
            }

            if (prefs.autoStartBreaks) {
              pomoCompletedRef.current = false;
              pomoEndTimeRef.current = Date.now() + nextSecs * 1000;
            } else {
              setPomoIsRunning(false);
            }
          } else {
            playStudyChime("breakComplete");
            const nextSecs = activeFocusMins * 60;
            setPomoMode("focus");
            pomoTimeLeftRef.current = nextSecs;
            setPomoTimeLeft(nextSecs);

            showNotice("Break finished — ready to focus!", "info");
            if (prefs.enableDesktopNotifications) {
              void sendStudyNotification(
                "Break Complete",
                `Ready to start your next ${activeFocusMins}m sprint (${subName}).`,
              );
            }

            if (prefs.autoStartNextFocus) {
              pomoCompletedRef.current = false;
              pomoEndTimeRef.current = Date.now() + nextSecs * 1000;
            } else {
              setPomoIsRunning(false);
            }
          }
        }
      }, 250);
    } else {
      pomoEndTimeRef.current = null;
      if (pomoTimerRef.current) clearInterval(pomoTimerRef.current);
    }
    return () => {
      if (pomoTimerRef.current) clearInterval(pomoTimerRef.current);
    };
  }, [pomoIsRunning]);

  const togglePomo = () => {
    playStudyChime("tap");
    setPomoIsRunning((prev) => !prev);
  };

  const resetPomo = () => {
    setPomoIsRunning(false);
    const secs =
      pomoMode === "focus"
        ? pomoFocusMinutes * 60
        : pomoMode === "shortBreak"
          ? timerPreferences.shortBreakMinutes * 60
          : timerPreferences.longBreakMinutes * 60;
    pomoTimeLeftRef.current = secs;
    setPomoTimeLeft(secs);
  };

  const skipPomo = () => {
    setPomoIsRunning(false);
    if (pomoMode === "focus") {
      const secs = timerPreferences.shortBreakMinutes * 60;
      setPomoMode("shortBreak");
      pomoTimeLeftRef.current = secs;
      setPomoTimeLeft(secs);
    } else {
      const secs = pomoFocusMinutes * 60;
      setPomoMode("focus");
      pomoTimeLeftRef.current = secs;
      setPomoTimeLeft(secs);
    }
  };

  const handleSwitchPomoMode = (
    newMode: "focus" | "shortBreak" | "longBreak",
  ) => {
    setPomoIsRunning(false);
    setPomoMode(newMode);
    const secs =
      newMode === "focus"
        ? pomoFocusMinutes * 60
        : newMode === "shortBreak"
          ? timerPreferences.shortBreakMinutes * 60
          : timerPreferences.longBreakMinutes * 60;
    pomoTimeLeftRef.current = secs;
    setPomoTimeLeft(secs);
  };

  const handleChangePomoFocusMinutes = (mins: number) => {
    setPomoIsRunning(false);
    setPomoFocusMinutes(mins);
    setFocusMinutes(mins);
    if (pomoMode === "focus") {
      const secs = mins * 60;
      pomoTimeLeftRef.current = secs;
      setPomoTimeLeft(secs);
    }
  };

  const logPomoEarly = () => {
    if (pomoMode !== "focus") return;
    const elapsedMins = Math.floor(
      Math.max(0, pomoFocusMinutes * 60 - pomoTimeLeft) / 60,
    );
    if (elapsedMins < 1) return;
    playStudyChime("focusComplete");
    handlePomodoroComplete(elapsedMins, "pomodoro", pomoSelectedTree);
    showNotice(
      `Logged ${elapsedMins}m early to ${currentSubject?.name || "General Focus"}.`,
      "success",
    );
    resetPomo();
  };

  // 3. Persistent Countdown (Wall-clock + StrictMode-safe completion)
  const [cdInitialMinutes, setCdInitialMinutes] = useState<number>(() =>
    typeof initialTimerSnapshot?.cdInitialMinutes === "number" &&
    initialTimerSnapshot.cdInitialMinutes > 0
      ? initialTimerSnapshot.cdInitialMinutes
      : 30,
  );
  const [cdSecondsRemaining, setCdSecondsRemaining] = useState<number>(() =>
    typeof initialTimerSnapshot?.cdSecondsRemaining === "number" &&
    initialTimerSnapshot.cdSecondsRemaining > 0
      ? initialTimerSnapshot.cdSecondsRemaining
      : 30 * 60,
  );
  const [cdIsRunning, setCdIsRunning] = useState<boolean>(false);
  const cdTimerRef = useRef<number | null>(null);
  const cdEndTimeRef = useRef<number | null>(null);
  const cdSecondsRef = useRef<number>(cdSecondsRemaining);
  cdSecondsRef.current = cdSecondsRemaining;
  const cdInitialMinutesRef = useRef<number>(cdInitialMinutes);
  cdInitialMinutesRef.current = cdInitialMinutes;
  const cdCompletedRef = useRef<boolean>(false);

  useEffect(() => {
    if (cdIsRunning) {
      cdCompletedRef.current = false;
      cdEndTimeRef.current = Date.now() + cdSecondsRef.current * 1000;

      cdTimerRef.current = window.setInterval(() => {
        const endMs = cdEndTimeRef.current;
        if (!endMs) return;
        const rem = Math.max(0, Math.ceil((endMs - Date.now()) / 1000));
        if (rem !== cdSecondsRef.current) {
          cdSecondsRef.current = rem;
          setCdSecondsRemaining(rem);
        }

        if (rem <= 0 && !cdCompletedRef.current) {
          cdCompletedRef.current = true;
          cdEndTimeRef.current = null;
          const mins = cdInitialMinutesRef.current;
          const subName = currentSubjectRef.current?.name || "General Focus";
          const prefs = timerPrefsRef.current;

          playStudyChime("focusComplete");
          handleStudySessionCompleteRef.current(mins, "timer");
          setCdIsRunning(false);
          const resetSecs = mins * 60;
          cdSecondsRef.current = resetSecs;
          setCdSecondsRemaining(resetSecs);

          showNotice(`${mins}m countdown complete (${subName}).`, "success");
          if (prefs.enableDesktopNotifications) {
            void sendStudyNotification(
              "Countdown Complete",
              `${mins}m ${subName} session logged.`,
            );
          }
        }
      }, 250);
    } else {
      cdEndTimeRef.current = null;
      if (cdTimerRef.current) clearInterval(cdTimerRef.current);
    }
    return () => {
      if (cdTimerRef.current) clearInterval(cdTimerRef.current);
    };
  }, [cdIsRunning]);

  const toggleCd = () => {
    playStudyChime("tap");
    setCdIsRunning((prev) => !prev);
  };

  const resetCd = () => {
    setCdIsRunning(false);
    const secs = cdInitialMinutes * 60;
    cdSecondsRef.current = secs;
    setCdSecondsRemaining(secs);
  };

  const handleSelectCdPreset = (mins: number) => {
    setCdIsRunning(false);
    setCdInitialMinutes(mins);
    const secs = mins * 60;
    cdSecondsRef.current = secs;
    setCdSecondsRemaining(secs);
  };

  const logCdEarly = () => {
    const elapsedMins = Math.floor(
      Math.max(0, cdInitialMinutes * 60 - cdSecondsRemaining) / 60,
    );
    if (elapsedMins < 1) return;
    playStudyChime("focusComplete");
    handleStudySessionComplete(elapsedMins, "timer");
    showNotice(
      `Logged ${elapsedMins}m early to ${currentSubject?.name || "General Focus"}.`,
      "success",
    );
    resetCd();
  };

  // Persist active timer snapshot cleanly (so Stopwatch/paused timers survive restarts)
  useEffect(() => {
    const saveTimerSnapshot = () => {
      try {
        const snapshot = {
          swElapsedMs: swIsRunning
            ? Math.max(0, Date.now() - swStartTimeRef.current)
            : swElapsedRef.current,
          swLaps,
          pomoMode,
          pomoFocusMinutes,
          pomoTimeLeft,
          pomoCycleCount,
          pomoSelectedTree,
          cdInitialMinutes,
          cdSecondsRemaining,
        };
        localStorage.setItem(
          "switch_active_timers_v1",
          JSON.stringify(snapshot),
        );
      } catch {
        // Ignore
      }
    };

    saveTimerSnapshot();
    window.addEventListener("beforeunload", saveTimerSnapshot);
    return () => window.removeEventListener("beforeunload", saveTimerSnapshot);
  }, [
    swIsRunning,
    swLaps,
    pomoMode,
    pomoFocusMinutes,
    pomoTimeLeft,
    pomoCycleCount,
    pomoSelectedTree,
    cdInitialMinutes,
    cdSecondsRemaining,
  ]);

  // Live Window Title Sync (Taskbar/Titlebar countdown while working in other apps)
  const lastTitleRef = useRef<string>("");
  useEffect(() => {
    const subLabel = currentSubject?.name || "Focus";
    let nextTitle = "Switch - Study Workspace & Music Studio";

    if (pomoIsRunning) {
      const m = Math.floor(pomoTimeLeft / 60);
      const s = pomoTimeLeft % 60;
      const clock = `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
      nextTitle =
        pomoMode === "focus"
          ? `${clock} · ${subLabel} — Switch`
          : `${clock} · Break — Switch`;
    } else if (swIsRunning) {
      const totalSecs = Math.floor(swElapsedMs / 1000);
      const m = Math.floor(totalSecs / 60);
      const s = totalSecs % 60;
      const clock = `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
      nextTitle = `${clock} · ${subLabel} — Switch`;
    } else if (cdIsRunning) {
      const m = Math.floor(cdSecondsRemaining / 60);
      const s = cdSecondsRemaining % 60;
      const clock = `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
      nextTitle = `${clock} · Timer (${subLabel}) — Switch`;
    }

    if (nextTitle !== lastTitleRef.current) {
      lastTitleRef.current = nextTitle;
      document.title = nextTitle;
      void window.api?.setWindowTitle?.(nextTitle);
    }
  }, [
    pomoIsRunning,
    pomoTimeLeft,
    pomoMode,
    swIsRunning,
    Math.floor(swElapsedMs / 1000),
    cdIsRunning,
    cdSecondsRemaining,
    currentSubject?.name,
  ]);

  // Workspace Backup Export & Import Handlers
  const handleExportBackup = async () => {
    const payload: WorkspaceBackupPayload = {
      exportVersion: 1,
      app: "Switch",
      exportedAt: new Date().toISOString(),
      data: {
        userProfile,
        currentFolder,
        currentTheme,
        customThemes,
        layoutSettings,
        timerPreferences,
        ambientPreferences,
        switchPersonaConfig,
        streakSettings,
        focusMinutes,
        dailyGoalHours,
        subjects,
        sessions,
        plantedTrees,
        tasks,
        goals,
        mindMaps,
        songPlayRecords,
        activityLogs,
        favorites: Array.from(favorites),
        volume,
        loopMode,
        audioSettings: {
          bands: audioEngine.currentBands,
          preset: audioEngine.currentPreset,
          bassBoostDb: audioEngine.bassBoostDb,
          pan: audioEngine.pan,
          spatialEnabled: audioEngine.spatialEnabled,
          spatialIntensity: audioEngine.spatialIntensity,
          playbackRate,
          preservesPitch,
        },
      },
    };

    const json = JSON.stringify(payload, null, 2);
    const defaultName = `switch_backup_${new Date().toISOString().slice(0, 10)}.json`;
    if (window.api?.saveTextFile) {
      const savedPath = await window.api.saveTextFile(defaultName, json);
      if (savedPath) {
        showNotice(`Backup saved to ${savedPath}`, "success");
      }
      return;
    }

    const blob = new Blob([json], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = defaultName;
    a.click();
    URL.revokeObjectURL(url);
    showNotice("Workspace backup downloaded.", "success");
  };

  const handleImportBackup = (
    backup: WorkspaceBackupPayload,
    mode: "replace" | "merge",
  ) => {
    const d = backup.data;
    const mergeById = <T extends { id: string }>(
      current: T[],
      incoming?: T[],
    ): T[] => {
      if (!Array.isArray(incoming)) return current;
      if (mode === "replace") return incoming;
      const seen = new Set(current.map((item) => item.id));
      return [...current, ...incoming.filter((item) => item && !seen.has(item.id))];
    };

    if (Array.isArray(d.subjects) && d.subjects.length > 0) {
      setSubjects((prev) => mergeById(prev, d.subjects));
    }
    if (Array.isArray(d.sessions)) {
      setSessions((prev) => mergeById(prev, d.sessions));
    }
    if (Array.isArray(d.plantedTrees)) {
      setPlantedTrees((prev) => mergeById(prev, d.plantedTrees));
    }
    if (Array.isArray(d.tasks)) {
      setTasks((prev) => mergeById(prev, d.tasks));
    }
    if (Array.isArray(d.goals)) {
      setGoals((prev) => mergeById(prev, d.goals));
    }
    if (Array.isArray(d.mindMaps)) {
      setMindMaps((prev) => mergeById(prev, d.mindMaps));
    }
    if (Array.isArray(d.customThemes)) {
      setCustomThemes((prev) => mergeById(prev, d.customThemes));
    }
    if (Array.isArray(d.activityLogs)) {
      setActivityLogs((prev) => mergeById(prev, d.activityLogs).slice(0, 100));
    }
    if (Array.isArray(d.songPlayRecords)) {
      setSongPlayRecords((prev) => {
        if (mode === "replace") return d.songPlayRecords!;
        const existing = new Set(prev.map((r) => r.songId));
        return [
          ...prev,
          ...d.songPlayRecords!.filter((r) => r && !existing.has(r.songId)),
        ];
      });
    }
    if (Array.isArray(d.favorites)) {
      setFavorites((prev) =>
        mode === "replace"
          ? new Set(d.favorites)
          : new Set([...Array.from(prev), ...d.favorites!]),
      );
    }

    if (mode === "replace") {
      if (d.userProfile?.humanName && d.userProfile?.hollowName) {
        setUserProfile(d.userProfile);
        void window.api?.saveUserProfile?.(d.userProfile);
      }
      if (typeof d.currentFolder === "string" && d.currentFolder.trim()) {
        setCurrentFolder(d.currentFolder.trim());
      }
      if (d.currentTheme) setCurrentTheme(d.currentTheme);
      if (d.layoutSettings) {
        setLayoutSettings({ ...DEFAULT_LAYOUT_SETTINGS, ...d.layoutSettings });
      }
      if (d.timerPreferences) {
        setTimerPreferences({
          ...DEFAULT_TIMER_PREFERENCES,
          ...d.timerPreferences,
        });
      }
      if (d.ambientPreferences) {
        setAmbientPreferences({
          ...DEFAULT_AMBIENT_PREFERENCES,
          ...d.ambientPreferences,
          channels: {
            ...DEFAULT_AMBIENT_PREFERENCES.channels,
            ...(d.ambientPreferences.channels || {}),
          },
        });
      }
      if (d.switchPersonaConfig) {
        setSwitchPersonaConfig({
          ...DEFAULT_SWITCH_PERSONA_CONFIG,
          ...d.switchPersonaConfig,
        });
      }
      if (d.streakSettings) {
        setStreakSettings({
          ...DEFAULT_STREAK_SETTINGS,
          ...d.streakSettings,
        });
      }
      if (typeof d.focusMinutes === "number") setFocusMinutes(d.focusMinutes);
      if (typeof d.dailyGoalHours === "number") {
        setDailyGoalHours(d.dailyGoalHours);
      }
      if (typeof d.volume === "number") handleVolumeChange(d.volume);
      if (d.audioSettings) {
        audioEngine.applySnapshot(d.audioSettings);
        if (typeof d.audioSettings.playbackRate === "number") {
          setPlaybackRate(d.audioSettings.playbackRate);
        }
        if (typeof d.audioSettings.preservesPitch === "boolean") {
          setPreservesPitch(d.audioSettings.preservesPitch);
        }
      }
    }

    showNotice(
      mode === "replace"
        ? "Workspace restored from backup."
        : "Backup merged into your workspace.",
      "success",
    );
  };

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

  const pendingTasksCount = useMemo(() => {
    return tasks.filter((t) => !t.completed).length;
  }, [tasks]);

  return (
    <div
      className={`startup-app-viewport ${isHollowMode ? "hollow-active" : ""}`}
    >
      {isSwitchFlashing && <div className="switch-screen-flash" />}

      {/* Hidden Persistent Audio Element */}
      <audio
        ref={audioRef}
        crossOrigin="anonymous"
        onPlay={() => {
          setIsPlaying(true);
          setAudioError(null);
          if (audioRef.current) {
            applyRateAndPitch(audioRef.current, playbackRate, preservesPitch);
          }
        }}
        onPause={() => setIsPlaying(false)}
        onTimeUpdate={() => {
          if (audioRef.current) {
            const cur = audioRef.current.currentTime;
            setCurrentTime(cur);
            if (
              audioRef.current.duration &&
              isFinite(audioRef.current.duration) &&
              Math.abs(audioRef.current.duration - duration) > 0.5
            ) {
              setDuration(audioRef.current.duration);
            }

            // Accumulate listening duration every ~3 seconds
            const now = Date.now();
            if (currentSong && now - lastTimeTickRef.current > 3000) {
              lastTimeTickRef.current = now;
              setSongPlayRecords((prev) => {
                const idx = prev.findIndex(
                  (r) =>
                    r.songId === currentSong.id ||
                    (r.title.toLowerCase() ===
                      currentSong.title.toLowerCase() &&
                      r.artist.toLowerCase() ===
                        currentSong.artist.toLowerCase()),
                );
                if (idx !== -1) {
                  const copy = [...prev];
                  copy[idx] = {
                    ...copy[idx],
                    totalListenSeconds: copy[idx].totalListenSeconds + 3,
                    lastPlayed: now,
                  };
                  return copy;
                }
                return prev;
              });
            }
          }
        }}
        onLoadedMetadata={() => {
          if (audioRef.current) {
            if (isFinite(audioRef.current.duration)) {
              setDuration(audioRef.current.duration || 0);
            }
            applyRateAndPitch(audioRef.current, playbackRate, preservesPitch);
          }
        }}
        onDurationChange={() => {
          if (audioRef.current && isFinite(audioRef.current.duration)) {
            setDuration(audioRef.current.duration || 0);
          }
        }}
        onError={() => {
          setIsPlaying(false);
          if (currentSong) {
            setAudioError(
              `Unable to decode "${currentSong.title}". Check that the file exists and is supported.`,
            );
          }
        }}
        onEnded={handleAudioEnded}
      />

      {/* Left Sidebar Navigation */}
      <aside className="startup-sidebar">
        <div
          className="sidebar-brand-block"
          onClick={() => setActiveTab("dashboard")}
        >
          <div className="brand-symbol-box">
            <span className={`brand-monogram ${isHollowMode ? "hollow" : ""}`}>
              S
            </span>
          </div>
          <div className="brand-title-wrap">
            <div className="brand-name-row">
              <span className="brand-heavy-title">Switch</span>
              <span className={`brand-sub-tag ${isHollowMode ? "hollow" : ""}`}>
                {isHollowMode ? "Hollow" : "Human"}
              </span>
            </div>
            <span className="brand-micro-tag">
              {userProfile
                ? isHollowMode
                  ? userProfile.hollowName
                  : userProfile.humanName
                : "Workspace"}
            </span>
          </div>
        </div>

        <nav className="sidebar-nav-group">
          <span className="sidebar-group-title">Focus</span>

          <button
            type="button"
            className={`sidebar-nav-item ${activeTab === "dashboard" ? "active" : ""}`}
            onClick={() => setActiveTab("dashboard")}
          >
            <DashboardIcon size={16} />
            <span className="nav-label-text">Overview</span>
          </button>

          <button
            type="button"
            className={`sidebar-nav-item ${activeTab === "pomodoro" ? "active" : ""}`}
            onClick={() => setActiveTab("pomodoro")}
          >
            <PomodoroIcon size={16} />
            <span className="nav-label-text">Pomodoro</span>
          </button>

          <button
            type="button"
            className={`sidebar-nav-item ${activeTab === "stopwatch" ? "active" : ""}`}
            onClick={() => setActiveTab("stopwatch")}
          >
            <StopwatchIcon size={16} />
            <span className="nav-label-text">Stopwatch</span>
          </button>

          <button
            type="button"
            className={`sidebar-nav-item ${activeTab === "timer" ? "active" : ""}`}
            onClick={() => setActiveTab("timer")}
          >
            <TimerIcon size={16} />
            <span className="nav-label-text">Countdown</span>
          </button>

          <button
            type="button"
            className={`sidebar-nav-item ${activeTab === "forest" ? "active" : ""}`}
            onClick={() => setActiveTab("forest")}
          >
            <TreeIcon size={16} />
            <span className="nav-label-text">Forest</span>
            {plantedTrees.length > 0 && (
              <span className="nav-pill-count">{plantedTrees.length}</span>
            )}
          </button>

          <button
            type="button"
            className={`sidebar-nav-item ${activeTab === "tasks" ? "active" : ""}`}
            onClick={() => setActiveTab("tasks")}
            title="Tasks and daily schedule"
          >
            <TasksIcon size={16} />
            <span className="nav-label-text">Tasks</span>
            {pendingTasksCount > 0 && (
              <span className="nav-pill-count">{pendingTasksCount}</span>
            )}
          </button>

          <button
            type="button"
            className={`sidebar-nav-item ${activeTab === "goals" ? "active" : ""}`}
            onClick={() => setActiveTab("goals")}
            title="Goals and milestone targets"
          >
            <TargetIcon size={16} />
            <span className="nav-label-text">Goals</span>
          </button>

          <button
            type="button"
            className={`sidebar-nav-item ${activeTab === "mindmaps" ? "active" : ""}`}
            onClick={() => setActiveTab("mindmaps")}
            title="Concept mind maps"
          >
            <MindMapIcon size={16} />
            <span className="nav-label-text">Mind Maps</span>
            {mindMaps.length > 0 && (
              <span className="nav-pill-count">{mindMaps.length}</span>
            )}
          </button>

          <button
            type="button"
            className={`sidebar-nav-item ${activeTab === "analytics" ? "active" : ""}`}
            onClick={() => setActiveTab("analytics")}
          >
            <ChartPieIcon size={16} />
            <span className="nav-label-text">Analytics</span>
          </button>

          <span className="sidebar-group-title sidebar-group-spaced">
            Audio
          </span>

          <button
            type="button"
            className={`sidebar-nav-item ${activeTab === "music" ? "active" : ""}`}
            onClick={() => setActiveTab("music")}
          >
            <MusicIcon size={16} />
            <span className="nav-label-text">Library</span>
            {isPlaying && <span className="sidebar-live-wave-dot" />}
          </button>

          <button
            type="button"
            className={`sidebar-nav-item ${activeTab === "remix" ? "active" : ""}`}
            onClick={() => setActiveTab("remix")}
            title="Speed, pitch, and reverb processing"
          >
            <SparklesIcon size={16} />
            <span className="nav-label-text">Remix Lab</span>
          </button>

          <button
            type="button"
            className={`sidebar-nav-item ${activeTab === "cinematic" ? "active" : ""}`}
            onClick={() => setActiveTab("cinematic")}
            title="Looping video backdrop with focus controls"
          >
            <VideoIcon size={16} />
            <span className="nav-label-text">Cinema</span>
          </button>

          <button
            type="button"
            className={`sidebar-nav-item ${activeTab === "namida" ? "active" : ""}`}
            onClick={() => setActiveTab("namida")}
            title="Search and download music to local library"
          >
            <DownloadIcon size={16} />
            <span className="nav-label-text">Discover</span>
          </button>

          <button
            type="button"
            className={`sidebar-nav-item ${activeTab === "videoplay" ? "active" : ""}`}
            onClick={() => {
              setVideoPlayRequest(null);
              setActiveTab("videoplay");
            }}
            title="Watch YouTube videos inside Switch"
          >
            <VideoIcon size={16} />
            <span className="nav-label-text">Video Play</span>
            {activeTab === "videoplay" && (
              <span className="sidebar-live-wave-dot" />
            )}
          </button>

          <span className="sidebar-group-title sidebar-group-spaced">
            Tools
          </span>

          <button
            type="button"
            className={`sidebar-nav-item ${activeTab === "calculator" ? "active" : ""}`}
            onClick={() => setActiveTab("calculator")}
            title="Scientific calculator and 2D/3D graph plotter"
          >
            <CalculatorIcon size={16} />
            <span className="nav-label-text">Calculator</span>
          </button>
        </nav>

        <div className="sidebar-footer-group">
          <span className="sidebar-group-title">Workspace</span>

          <button
            type="button"
            className="sidebar-util-btn"
            onClick={() => setIsSubjectModalOpen(true)}
            title="Subjects Manager"
          >
            <BookOpenIcon size={15} />
            <span>Subjects</span>
            <span className="util-badge">{subjects.length}</span>
          </button>

          <button
            type="button"
            className="sidebar-util-btn"
            onClick={() => setIsThemeModalOpen(true)}
            title="Themes and Preferences"
          >
            <PaletteIcon size={15} />
            <span>Preferences</span>
          </button>

          <button
            type="button"
            className="sidebar-util-btn"
            onClick={() => setIsSoundSettingsOpen(true)}
            title="Equalizer and audio output"
          >
            <EqualizerIcon size={15} />
            <span>Sound & EQ</span>
          </button>
        </div>
      </aside>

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
              onApplyCustom={(mins) => {
                setCdInitialMinutes(mins);
                cdSecondsRef.current = mins * 60;
                setCdSecondsRemaining(mins * 60);
              }}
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
                          setVisualizerMode((prev) =>
                            prev === "bars" ? "wave" : "bars",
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
              onToggleSongShuffle={() => setIsShuffle((s) => !s)}
              onSelectSongIndex={playSongAtIndex}
              onToggleLyrics={() => setIsLyricsOpen((prev) => !prev)}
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
                  onClick={() => setIsShuffle((s) => !s)}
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
                onClick={() => setIsLyricsOpen((prev) => !prev)}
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
          setAudioSettingsRev((r) => r + 1);
        }}
        preservesPitch={preservesPitch}
        onPreservesPitchChange={(pres) => {
          setPreservesPitch(pres);
          if (audioRef.current) {
            applyRateAndPitch(audioRef.current, playbackRate, pres);
          }
          setAudioSettingsRev((r) => r + 1);
        }}
        onSettingsChanged={() => setAudioSettingsRev((r) => r + 1)}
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
