import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  CheckSquare,
  ChevronDown,
  ChevronUp,
  Clock,
  Download,
  FileAudio,
  FolderInput,
  FolderOpen,
  ListMusic,
  ListPlus,
  Lock,
  RefreshCw,
  RotateCcw,
  Search,
  Settings,
  Sliders,
  Smartphone,
  Square,
  Sun,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  DICTIONARIES,
  I18nContext,
  formatMsg,
  resolveLocale,
  type LanguagePref,
} from './i18n';
import {
  ALL_LIBRARY_ID,
  PLAY_QUEUE_ID,
  normalizeEqBands,
  type BackupData,
  type GlobalEqConfig,
  type PlaybackMode,
  type PlaylistFolder,
  type ThemeId,
  type Track,
} from './types';
import { db } from './services/db';
import {
  extractRootFolderName,
  mergeScannedTracks,
  pickAndScanDirectory,
  scanExistingDirectoryHandle,
  scanFileList,
  supportsDirectoryPicker,
  type ScannedAudioItem,
} from './services/fileScanner';
import { audioEngine } from './services/audioEngine';
import {
  analyzeTrackLoudness,
  computePlaylistGainMultiplier,
  getPlaylistAverageLoudnessDb,
} from './services/loudness';
import { FolderSidebar } from './components/FolderSidebar';
import { TrackList } from './components/TrackList';
import { PlayerBar } from './components/PlayerBar';
import {
  AssignFoldersModal,
  ClearLibraryConfirmModal,
  FolderModal,
  formatCountdown,
  ImportAsPlaylistModal,
  InstallGuideModal,
  type InstallPlatform,
  PlayQueueModal,
  RenameTrackModal,
  SleepTimerModal,
  TrackEqModal,
} from './components/Modals';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

export function App() {
  const [tracks, setTracks] = useState<Track[]>([]);
  const [folders, setFolders] = useState<PlaylistFolder[]>([]);
  const [runtimeFiles, setRuntimeFiles] = useState<Map<string, File>>(new Map());
  const [savedHandles, setSavedHandles] = useState<FileSystemDirectoryHandle[]>([]);

  const [selectedFolderId, setSelectedFolderId] = useState<string>(ALL_LIBRARY_ID);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [libraryOrder, setLibraryOrder] = useState<string[]>([]);
  const libraryOrderRef = useRef(libraryOrder);
  libraryOrderRef.current = libraryOrder;
  const [playQueueIds, setPlayQueueIds] = useState<string[]>([]);
  const [playQueueOpen, setPlayQueueOpen] = useState(false);
  const [activeTopPanel, setActiveTopPanel] = useState<'none' | 'basic' | 'library'>('none');

  const [currentTrackId, setCurrentTrackId] = useState<string | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [playbackMode, setPlaybackMode] = useState<PlaybackMode>('sequence');

  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [showLoudnessSettings, setShowLoudnessSettings] = useState(false);
  const [keepScreenAwake, setKeepScreenAwake] = useState(false);
  const [sleepEndAt, setSleepEndAt] = useState<number | null>(null);
  const [sleepRemainingSec, setSleepRemainingSec] = useState(0);
  const [sleepAfterTrack, setSleepAfterTrack] = useState(false);
  const sleepAfterTrackRef = useRef(sleepAfterTrack);
  sleepAfterTrackRef.current = sleepAfterTrack;
  const [sleepModalOpen, setSleepModalOpen] = useState(false);
  const [lockscreenDirectMode, setLockscreenDirectMode] = useState(false);
  const [reauthDismissed, setReauthDismissed] = useState(false);
  const [installPrompt, setInstallPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [langPref, setLangPref] = useState<LanguagePref>('auto');
  const [theme, setTheme] = useState<ThemeId>('morandi-blue');

  const locale = useMemo(() => resolveLocale(langPref), [langPref]);
  const t = DICTIONARIES[locale];
  const tRef = useRef(t);
  tRef.current = t;

  useEffect(() => {
    document.documentElement.lang = locale;
  }, [locale]);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    const themeColorMap: Record<ThemeId, string> = {
      'morandi-blue': '#0f1521',
      'morandi-rose': '#422933',
      'morandi-oat': '#f2efe9',
      'morandi-sage': '#ecf0ec',
    };
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) {
      metaTheme.setAttribute('content', themeColorMap[theme]);
    }
    window.dispatchEvent(new Event('themechange'));
  }, [theme]);
  const [isStandalone, setIsStandalone] = useState(false);
  const [installGuideOpen, setInstallGuideOpen] = useState(false);
  const [installPlatform, setInstallPlatform] = useState<InstallPlatform>('desktop');

  // Modals
  const [folderModal, setFolderModal] = useState<{
    open: boolean;
    mode: 'create' | 'rename';
    initialName: string;
    parentId: string | null;
    editingFolderId?: string;
  }>({ open: false, mode: 'create', initialName: '', parentId: null });

  const [renamingTrack, setRenamingTrack] = useState<Track | null>(null);
  const [eqModalTrackId, setEqModalTrackId] = useState<string | null>(null);
  const [globalEqModalOpen, setGlobalEqModalOpen] = useState(false);
  const [globalEqBands, setGlobalEqBands] = useState<number[]>(() => normalizeEqBands());
  const [globalEqEnabled, setGlobalEqEnabled] = useState(false);
  const globalEqBandsRef = useRef(globalEqBands);
  globalEqBandsRef.current = globalEqBands;
  const globalEqEnabledRef = useRef(globalEqEnabled);
  globalEqEnabledRef.current = globalEqEnabled;
  const [assignModalTrackIds, setAssignModalTrackIds] = useState<string[] | null>(null);
  const [importPlaylistPrompt, setImportPlaylistPrompt] = useState<{
    open: boolean;
    folderName: string;
    trackIds: string[];
  }>({ open: false, folderName: '', trackIds: [] });
  const [clearLibraryOpen, setClearLibraryOpen] = useState(false);

  const dirInputRef = useRef<HTMLInputElement | null>(null);
  const multiFileInputRef = useRef<HTMLInputElement | null>(null);
  const importJsonRef = useRef<HTMLInputElement | null>(null);

  // Refs for latest state in audio callbacks
  const tracksRef = useRef(tracks);
  tracksRef.current = tracks;
  const foldersRef = useRef(folders);
  foldersRef.current = folders;
  const runtimeFilesRef = useRef(runtimeFiles);
  runtimeFilesRef.current = runtimeFiles;
  const currentTrackIdRef = useRef(currentTrackId);
  currentTrackIdRef.current = currentTrackId;
  const selectedFolderIdRef = useRef(selectedFolderId);
  selectedFolderIdRef.current = selectedFolderId;
  const playbackSourceIdRef = useRef<string>(ALL_LIBRARY_ID);
  const playbackModeRef = useRef(playbackMode);
  playbackModeRef.current = playbackMode;

  const activeFolder = useMemo(
    () => folders.find((f) => f.id === selectedFolderId) ?? null,
    [folders, selectedFolderId]
  );

  const libraryTracks = useMemo(() => {
    const raw = tracks.filter((t) => t.inLibrary !== false);
    if (libraryOrder.length === 0) return raw;
    const orderIndex = new Map(libraryOrder.map((id, idx) => [id, idx]));
    return [...raw].sort((a, b) => {
      const ia = orderIndex.get(a.id);
      const ib = orderIndex.get(b.id);
      if (ia !== undefined && ib !== undefined) return ia - ib;
      if (ia !== undefined) return -1;
      if (ib !== undefined) return 1;
      return 0;
    });
  }, [tracks, libraryOrder]);

  const libraryTracksRef = useRef(libraryTracks);
  libraryTracksRef.current = libraryTracks;

  const playQueueTracks = useMemo(() => {
    if (playQueueIds.length === 0) return [];
    const byId = new Map(tracks.map((t) => [t.id, t]));
    const ordered: Track[] = [];
    for (const id of playQueueIds) {
      const t = byId.get(id);
      if (t) ordered.push(t);
    }
    return ordered;
  }, [playQueueIds, tracks]);

  const playQueueTracksRef = useRef(playQueueTracks);
  playQueueTracksRef.current = playQueueTracks;

  const displayedTracks = useMemo(() => {
    if (selectedFolderId === PLAY_QUEUE_ID) return playQueueTracks;
    if (selectedFolderId === ALL_LIBRARY_ID || !activeFolder) return libraryTracks;
    const byId = new Map(tracks.map((t) => [t.id, t]));
    const ordered: Track[] = [];
    for (const id of activeFolder.trackIds) {
      const t = byId.get(id);
      if (t) ordered.push(t);
    }
    return ordered;
  }, [tracks, libraryTracks, playQueueTracks, selectedFolderId, activeFolder]);

  const displayedTracksRef = useRef(displayedTracks);
  displayedTracksRef.current = displayedTracks;

  const currentTrack = useMemo(
    () => tracks.find((t) => t.id === currentTrackId) ?? null,
    [tracks, currentTrackId]
  );

  const needsReauth = useMemo(
    () =>
      !reauthDismissed &&
      displayedTracks.length > 0 &&
      displayedTracks.some((t) => !runtimeFiles.has(t.id)),
    [displayedTracks, runtimeFiles, reauthDismissed]
  );

  // Capture PWA install prompt & detect platform / standalone / orientation
  useEffect(() => {
    const standalone =
      window.matchMedia('(display-mode: standalone)').matches ||
      (window.navigator as unknown as { standalone?: boolean }).standalone === true;
    setIsStandalone(standalone);

    const ua = window.navigator.userAgent;
    const isIOS =
      /iPhone|iPad|iPod/i.test(ua) ||
      (window.navigator.platform === 'MacIntel' && window.navigator.maxTouchPoints > 1);
    const isAndroid = /Android/i.test(ua);
    setInstallPlatform(isIOS ? 'ios' : isAndroid ? 'android' : 'desktop');

    const handlePrompt = (e: Event) => {
      e.preventDefault();
      setInstallPrompt(e as BeforeInstallPromptEvent);
    };
    const handleInstalled = () => {
      setInstallPrompt(null);
      setIsStandalone(true);
    };

    window.addEventListener('beforeinstallprompt', handlePrompt);
    window.addEventListener('appinstalled', handleInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', handlePrompt);
      window.removeEventListener('appinstalled', handleInstalled);
    };
  }, []);

  // Load persisted data & cached audio blobs from IndexedDB on startup
  useEffect(() => {
    let mounted = true;
    (async () => {
      const [loadedTracks, loadedFolders, handles, savedMode, cachedFiles, savedQueue, savedLockMode, savedLibraryOrder, savedLangPref, savedTheme, savedGlobalEq] = await Promise.all([
        db.getAllTracks(),
        db.getAllFolders(),
        db.getDirectoryHandles(),
        db.getSetting<PlaybackMode>('playbackMode'),
        db.getAllAudioFiles(),
        db.getSetting<string[]>('playQueueIds'),
        db.getSetting<boolean>('lockscreenDirectMode'),
        db.getSetting<string[]>('libraryOrder'),
        db.getSetting<LanguagePref>('languagePref'),
        db.getSetting<ThemeId>('theme'),
        db.getSetting<GlobalEqConfig>('globalEq'),
      ]);
      if (!mounted) return;
      setTracks(loadedTracks);
      setFolders(loadedFolders);
      setSavedHandles(handles.map((h) => h.handle));
      if (savedMode) setPlaybackMode(savedMode);
      if (Array.isArray(savedQueue)) setPlayQueueIds(savedQueue);
      if (Array.isArray(savedLibraryOrder)) setLibraryOrder(savedLibraryOrder);
      if (savedLangPref) setLangPref(savedLangPref);
      if (savedTheme) setTheme(savedTheme);
      if (savedGlobalEq) {
        setGlobalEqBands(normalizeEqBands(savedGlobalEq.bands));
        setGlobalEqEnabled(Boolean(savedGlobalEq.enabled));
      }
      if (cachedFiles.size > 0) {
        setRuntimeFiles(cachedFiles);
      }

      const ua = window.navigator.userAgent;
      const isElectronDesktop = /Electron/i.test(ua);
      const isIOS =
        /iPhone|iPad|iPod/i.test(ua) ||
        (window.navigator.platform === 'MacIntel' && window.navigator.maxTouchPoints > 1);
      const initialLockMode = isElectronDesktop
        ? false
        : savedLockMode !== null
          ? savedLockMode
          : isIOS;
      setLockscreenDirectMode(initialLockMode);
      void audioEngine.setLockscreenDirectMode(initialLockMode);

      // Try silent re-bind if directory handle permission was already granted
      if (handles.length > 0) {
        const allScanned: ScannedAudioItem[] = [];
        for (const h of handles) {
          try {
            const res = await scanExistingDirectoryHandle(h.handle, false);
            if (res.granted) allScanned.push(...res.items);
          } catch {
            // Ignore silent permission check errors
          }
        }
        if (allScanned.length > 0 && mounted) {
          const { mergedTracks, runtimeFiles: bound } = mergeScannedTracks(
            loadedTracks,
            allScanned
          );
          setTracks(mergedTracks);
          setRuntimeFiles((prev) => {
            const next = new Map(prev);
            for (const [k, v] of bound.entries()) next.set(k, v);
            return next;
          });
          await db.saveTracks(mergedTracks);
          void db.saveAudioFiles(
            Array.from(bound.entries()).map(([id, file]) => ({ id, file }))
          );
        }
      }
    })();
    return () => {
      mounted = false;
    };
  }, []);

  const handleChangeLangPref = (next: LanguagePref) => {
    setLangPref(next);
    void db.saveSetting('languagePref', next);
  };

  const applyScannedItems = useCallback(
    async (
      items: ScannedAudioItem[],
      suggestedFolderName?: string | null,
      promptForPlaylist = false
    ) => {
      if (items.length === 0) {
        setStatusMessage(tRef.current.msgUnsupportedFormat);
        return;
      }

      const { mergedTracks, runtimeFiles: newFiles, resolvedTrackIds } = mergeScannedTracks(
        tracksRef.current,
        items
      );
      setTracks(mergedTracks);
      setRuntimeFiles((prev) => {
        const next = new Map(prev);
        for (const [k, v] of newFiles.entries()) {
          next.set(k, v);
        }
        return next;
      });
      await db.saveTracks(mergedTracks);
      await db.saveAudioFiles(
        Array.from(newFiles.entries()).map(([id, file]) => ({ id, file }))
      );

      // Place newly selected tracks at the top (#1) of All Local Library
      if (resolvedTrackIds.length > 0) {
        const addedSet = new Set(resolvedTrackIds);
        const baseOrder =
          libraryOrderRef.current.length > 0
            ? libraryOrderRef.current
            : mergedTracks.map((t) => t.id);
        const nextOrder = [
          ...resolvedTrackIds,
          ...baseOrder.filter((id) => !addedSet.has(id)),
        ];
        libraryOrderRef.current = nextOrder;
        setLibraryOrder(nextOrder);
        await db.saveSetting('libraryOrder', nextOrder);
      }

      setReauthDismissed(false);
      setStatusMessage(formatMsg(tRef.current.msgScannedCount, { count: items.length }));

      if (suggestedFolderName || promptForPlaylist) {
        setImportPlaylistPrompt({
          open: true,
          folderName: suggestedFolderName ?? '',
          trackIds: resolvedTrackIds,
        });
      }
    },
    []
  );

  const handlePickFolder = async () => {
    if (supportsDirectoryPicker()) {
      try {
        const { rootHandle, items } = await pickAndScanDirectory();
        await db.saveDirectoryHandle(`dir::${rootHandle.name}`, rootHandle);
        setSavedHandles((prev) => {
          const filtered = prev.filter((h) => h.name !== rootHandle.name);
          return [...filtered, rootHandle];
        });
        await applyScannedItems(items, rootHandle.name);
        return;
      } catch (err) {
        if ((err as Error).name === 'AbortError') return;
        // Fallback to input element if showDirectoryPicker fails
      }
    }
    dirInputRef.current?.click();
  };

  const handleReauthorizeHandles = async () => {
    if (savedHandles.length === 0) {
      await handlePickFolder();
      return;
    }
    const collected: ScannedAudioItem[] = [];
    for (const h of savedHandles) {
      try {
        const res = await scanExistingDirectoryHandle(h, true);
        if (res.granted) collected.push(...res.items);
      } catch {
        // Ignore individual handle failure
      }
    }
    if (collected.length > 0) {
      await applyScannedItems(collected, null);
    } else {
      await handlePickFolder();
    }
  };

  const handleFallbackFileInput = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const fileList = e.target.files;
    if (!fileList || fileList.length === 0) return;
    const items = scanFileList(fileList);
    const folderName = extractRootFolderName(items);
    await applyScannedItems(items, folderName, true);
    e.target.value = '';
  };

  const handleMultiFileInput = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const fileList = e.target.files;
    if (!fileList || fileList.length === 0) return;
    const items = scanFileList(fileList);
    await applyScannedItems(items, null, true);
    e.target.value = '';
  };

  const handleSaveImportedToFolders = async (
    selectedFolderIds: string[],
    newPlaylistName: string
  ) => {
    const idsToAdd = importPlaylistPrompt.trackIds;
    if (idsToAdd.length === 0) return;

    const now = Date.now();
    const targetSet = new Set(selectedFolderIds);
    const currentFolders = foldersRef.current;

    let addedCountTotal = 0;
    const updatedList: PlaylistFolder[] = currentFolders.map((f) => {
      if (!targetSet.has(f.id)) return f;
      const before = f.trackIds.length;
      const nextTrackIds = Array.from(new Set([...idsToAdd, ...f.trackIds]));
      addedCountTotal += nextTrackIds.length - before;
      return {
        ...f,
        trackIds: nextTrackIds,
        updatedAt: now,
      };
    });

    let switchToId: string | null =
      selectedFolderIds.length === 1 ? selectedFolderIds[0] : null;
    const savedNames: string[] = updatedList
      .filter((f) => targetSet.has(f.id))
      .map((f) => f.name);

    const trimmedNew = newPlaylistName.trim();
    if (trimmedNew) {
      const existing = updatedList.find(
        (f) => f.name.trim().toLowerCase() === trimmedNew.toLowerCase()
      );
      if (existing) {
        const before = existing.trackIds.length;
        existing.trackIds = Array.from(new Set([...idsToAdd, ...existing.trackIds]));
        addedCountTotal += existing.trackIds.length - before;
        existing.updatedAt = now;
        switchToId = existing.id;
        if (!savedNames.includes(existing.name)) savedNames.push(existing.name);
      } else {
        const newIds = Array.from(new Set(idsToAdd));
        addedCountTotal += newIds.length;
        const newFolder: PlaylistFolder = {
          id: `folder::${now}::${Math.random().toString(36).slice(2, 7)}`,
          name: trimmedNew,
          parentId: null,
          trackIds: newIds,
          normalizeEnabled: true,
          volumeOffsetDb: 0,
          createdAt: now,
          updatedAt: now,
        };
        updatedList.push(newFolder);
        switchToId = newFolder.id;
        savedNames.push(newFolder.name);
      }
    }

    foldersRef.current = updatedList;
    setFolders(updatedList);
    await db.saveFolders(updatedList);
    if (switchToId) {
      setSelectedFolderId(switchToId);
    }
    setStatusMessage(
      addedCountTotal > 0
        ? formatMsg(t.msgAddedToFolders, {
            count: addedCountTotal,
            names: savedNames.join(', '),
          })
        : formatMsg(t.msgAlreadyInFolders, {
            count: idsToAdd.length,
            names: savedNames.join(', '),
          })
    );
  };

  // Compute active playlist gain multiplier whenever folder settings or current track changes
  const syncPlaylistGain = useCallback(
    (track: Track | null, folderId: string) => {
      const folder = foldersRef.current.find((f) => f.id === folderId) ?? null;
      if (!folder) {
        audioEngine.setPlaylistGain(1.0);
        return;
      }
      const setIds = new Set(folder.trackIds);
      const folderTracks = tracksRef.current.filter((t) => setIds.has(t.id));
      const gain = computePlaylistGainMultiplier(
        track,
        folderTracks,
        folder.normalizeEnabled,
        folder.volumeOffsetDb
      );
      audioEngine.setPlaylistGain(gain);
    },
    []
  );

  const getSourceTracks = useCallback((sourceId: string): Track[] => {
    if (sourceId === PLAY_QUEUE_ID) return playQueueTracksRef.current;
    if (sourceId === ALL_LIBRARY_ID) return libraryTracksRef.current;
    const folder = foldersRef.current.find((f) => f.id === sourceId);
    if (!folder) return libraryTracksRef.current;
    const byId = new Map(tracksRef.current.map((t) => [t.id, t]));
    const ordered: Track[] = [];
    for (const id of folder.trackIds) {
      const tr = byId.get(id);
      if (tr) ordered.push(tr);
    }
    return ordered;
  }, []);

  const playTrack = useCallback(
    async (track: Track, sourceIdOverride?: string) => {
      const sourceId = sourceIdOverride ?? selectedFolderIdRef.current;
      playbackSourceIdRef.current = sourceId;
      if (currentTrackIdRef.current === track.id) {
        await audioEngine.togglePlayPause();
        return;
      }
      const file = runtimeFilesRef.current.get(track.id);
      if (!file) {
        setStatusMessage(tRef.current.msgMissingFileAuth);
        return;
      }
      setCurrentTrackId(track.id);
      const folder =
        sourceId !== ALL_LIBRARY_ID && sourceId !== PLAY_QUEUE_ID
          ? (foldersRef.current.find((f) => f.id === sourceId) ?? null)
          : null;
      const folderTracks = folder
        ? tracksRef.current.filter((t) => folder.trackIds.includes(t.id))
        : tracksRef.current;
      const playlistGain = folder
        ? computePlaylistGainMultiplier(
            track,
            folderTracks,
            folder.normalizeEnabled,
            folder.volumeOffsetDb
          )
        : 1.0;

      try {
        audioEngine.setMediaSessionMetadata(
          track.customTitle ?? track.parsedTitle,
          folder
            ? folder.name
            : sourceId === PLAY_QUEUE_ID
              ? tRef.current.playQueueModalTitle
              : tRef.current.allLibrary,
          tRef.current.mediaArtist
        );
        await audioEngine.loadAndPlay(
          file,
          track.volumeGain,
          track.muted,
          playlistGain,
          globalEqEnabledRef.current ? globalEqBandsRef.current : track.eqBands,
          globalEqEnabledRef.current ? true : (track.eqEnabled ?? true),
          track.duration
        );
      } catch {
        setStatusMessage(tRef.current.msgPlayFailed);
      }
    },
    []
  );

  const playNext = useCallback(
    (autoFromEnd = false) => {
      if (autoFromEnd && sleepAfterTrackRef.current) {
        setSleepAfterTrack(false);
        setKeepScreenAwake(false);
        setIsPlaying(false);
        setStatusMessage(tRef.current.msgSleepTimerTriggered);
        return;
      }

      const sourceList = getSourceTracks(playbackSourceIdRef.current);
      const list = sourceList.filter((t) => runtimeFilesRef.current.has(t.id));
      if (list.length === 0) return;

      const curIdx = list.findIndex((t) => t.id === currentTrackIdRef.current);
      const mode = playbackModeRef.current;

      if (autoFromEnd && mode === 'repeat-one' && curIdx !== -1) {
        audioEngine.seek(0);
        void audioEngine.togglePlayPause();
        return;
      }

      if (autoFromEnd && mode === 'sequence' && list.length === 1) {
        setIsPlaying(false);
        return;
      }

      let nextIdx = 0;
      if (mode === 'shuffle' && list.length > 1) {
        do {
          nextIdx = Math.floor(Math.random() * list.length);
        } while (nextIdx === curIdx);
      } else {
        nextIdx = curIdx === -1 ? 0 : (curIdx + 1) % list.length;
      }

      const nextTrack = list[nextIdx];
      if (nextTrack) {
        currentTrackIdRef.current = null;
        void playTrack(nextTrack, playbackSourceIdRef.current);
      }
    },
    [getSourceTracks, playTrack]
  );

  const playPrev = useCallback(() => {
    const sourceList = getSourceTracks(playbackSourceIdRef.current);
    const list = sourceList.filter((t) => runtimeFilesRef.current.has(t.id));
    if (list.length === 0) return;
    const curIdx = list.findIndex((t) => t.id === currentTrackIdRef.current);
    const prevIdx = curIdx <= 0 ? list.length - 1 : curIdx - 1;
    const prevTrack = list[prevIdx];
    if (prevTrack) {
      currentTrackIdRef.current = null;
      void playTrack(prevTrack, playbackSourceIdRef.current);
    }
  }, [getSourceTracks, playTrack]);

  // Wire audio engine & Media Session callbacks
  useEffect(() => {
    audioEngine.setCallbacks({
      onTimeUpdate: (t, d) => {
        setCurrentTime(t);
        setDuration(d);
        if (d > 0 && currentTrackIdRef.current) {
          const target = tracksRef.current.find((tr) => tr.id === currentTrackIdRef.current);
          if (target && !target.duration) {
            const updated = { ...target, duration: d };
            setTracks((prev) => prev.map((x) => (x.id === target.id ? updated : x)));
            void db.saveTrack(updated);
          }
        }
      },
      onEnded: () => playNext(true),
      onPlayStateChange: (playing) => setIsPlaying(playing),
      onError: (msg) => setStatusMessage(msg),
    });

    audioEngine.setMediaSessionHandlers({
      onPlay: () => void audioEngine.togglePlayPause(),
      onPause: () => audioEngine.pause(),
      onPrev: playPrev,
      onNext: () => playNext(false),
    });
  }, [playNext, playPrev]);

  // Screen Wake Lock when keepScreenAwake is enabled & playing
  useEffect(() => {
    if (!('wakeLock' in navigator)) return;
    let sentinel: WakeLockSentinel | null = null;
    let cancelled = false;

    const acquire = async () => {
      if (!keepScreenAwake || !isPlaying || document.visibilityState !== 'visible') return;
      try {
        sentinel = await navigator.wakeLock.request('screen');
        if (cancelled && sentinel) {
          await sentinel.release();
        }
      } catch {
        // Wake lock request may fail on low battery or unsupported mode
      }
    };

    void acquire();
    const onVis = () => {
      if (document.visibilityState === 'visible') void acquire();
    };
    document.addEventListener('visibilitychange', onVis);

    return () => {
      cancelled = true;
      document.removeEventListener('visibilitychange', onVis);
      if (sentinel) {
        void sentinel.release().catch(() => {});
      }
    };
  }, [keepScreenAwake, isPlaying]);

  // Sleep Timer countdown interval
  useEffect(() => {
    if (sleepEndAt === null) {
      setSleepRemainingSec(0);
      return;
    }

    const tick = () => {
      const diffMs = sleepEndAt - Date.now();
      if (diffMs <= 0) {
        setSleepEndAt(null);
        setSleepRemainingSec(0);
        setSleepAfterTrack(false);
        audioEngine.pause();
        setIsPlaying(false);
        setKeepScreenAwake(false);
        setStatusMessage(tRef.current.msgSleepTimerTriggered);
      } else {
        setSleepRemainingSec(Math.ceil(diffMs / 1000));
      }
    };

    tick();
    const timer = window.setInterval(tick, 1000);
    return () => window.clearInterval(timer);
  }, [sleepEndAt]);

  // Update playlist gain whenever activeFolder or currentTrack changes
  useEffect(() => {
    syncPlaylistGain(currentTrack, selectedFolderId);
  }, [currentTrack, selectedFolderId, folders, syncPlaylistGain]);

  // Track volume & mute handlers
  const handleTrackVolumeChange = (trackId: string, volumeGain: number) => {
    setTracks((prev) =>
      prev.map((t) => {
        if (t.id !== trackId) return t;
        const updated = { ...t, volumeGain, muted: volumeGain === 0 ? true : false };
        void db.saveTrack(updated);
        if (currentTrackId === trackId) {
          audioEngine.setTrackVolume(updated.volumeGain, updated.muted);
        }
        return updated;
      })
    );
  };

  const handleToggleTrackMute = (trackId: string) => {
    setTracks((prev) =>
      prev.map((t) => {
        if (t.id !== trackId) return t;
        const updated = { ...t, muted: !t.muted };
        void db.saveTrack(updated);
        if (currentTrackId === trackId) {
          audioEngine.setTrackVolume(updated.volumeGain, updated.muted);
        }
        return updated;
      })
    );
  };

  const handleResetTrackVolume = (trackId: string) => {
    setTracks((prev) =>
      prev.map((t) => {
        if (t.id !== trackId) return t;
        const updated = { ...t, volumeGain: 1.0, muted: false };
        void db.saveTrack(updated);
        if (currentTrackId === trackId) {
          audioEngine.setTrackVolume(1.0, false);
        }
        return updated;
      })
    );
  };

  const handleUpdateTrackEq = (trackId: string, eqBands: number[], eqEnabled: boolean) => {
    const normalized = normalizeEqBands(eqBands);
    setTracks((prev) =>
      prev.map((t) => {
        if (t.id !== trackId) return t;
        const updated = { ...t, eqBands: normalized, eqEnabled };
        void db.saveTrack(updated);
        if (currentTrackId === trackId && !globalEqEnabled) {
          audioEngine.setTrackEq(normalized, eqEnabled);
        }
        return updated;
      })
    );
  };

  const handleUpdateGlobalEq = (eqBands: number[], eqEnabled: boolean) => {
    const normalized = normalizeEqBands(eqBands);
    setGlobalEqBands(normalized);
    setGlobalEqEnabled(eqEnabled);
    void db.saveSetting('globalEq', { bands: normalized, enabled: eqEnabled });
    if (eqEnabled) {
      audioEngine.setTrackEq(normalized, true);
    } else if (currentTrack) {
      audioEngine.setTrackEq(currentTrack.eqBands, currentTrack.eqEnabled ?? true);
    } else {
      audioEngine.setTrackEq(normalizeEqBands(), false);
    }
  };

  const handleRenameTrack = (trackId: string, customTitle: string | null) => {
    setTracks((prev) =>
      prev.map((t) => {
        if (t.id !== trackId) return t;
        const updated = { ...t, customTitle };
        void db.saveTrack(updated);
        return updated;
      })
    );
  };

  // Folder CRUD
  const handleSubmitFolderModal = async (name: string, parentId: string | null) => {
    if (folderModal.mode === 'create') {
      const now = Date.now();
      const newFolder: PlaylistFolder = {
        id: `folder::${now}::${Math.random().toString(36).slice(2, 7)}`,
        name,
        parentId,
        trackIds: [],
        normalizeEnabled: true,
        volumeOffsetDb: 0,
        createdAt: now,
        updatedAt: now,
      };
      setFolders((prev) => [...prev, newFolder]);
      await db.saveFolder(newFolder);
      setSelectedFolderId(newFolder.id);
    } else if (folderModal.editingFolderId) {
      setFolders((prev) =>
        prev.map((f) => {
          if (f.id !== folderModal.editingFolderId) return f;
          const updated = { ...f, name, updatedAt: Date.now() };
          void db.saveFolder(updated);
          return updated;
        })
      );
    }
    setFolderModal((s) => ({ ...s, open: false }));
  };

  const handleDeleteFolder = async (folder: PlaylistFolder) => {
    const toDelete = new Set<string>([folder.id]);
    // Also collect nested descendants
    let added = true;
    while (added) {
      added = false;
      for (const f of folders) {
        if (f.parentId && toDelete.has(f.parentId) && !toDelete.has(f.id)) {
          toDelete.add(f.id);
          added = true;
        }
      }
    }
    setFolders((prev) => prev.filter((f) => !toDelete.has(f.id)));
    for (const id of toDelete) {
      await db.deleteFolder(id);
    }
    if (toDelete.has(selectedFolderId)) {
      setSelectedFolderId(ALL_LIBRARY_ID);
    }
  };

  const handleAssignToFolders = async (trackIds: string[], targetFolderIds: string[]) => {
    const targetSet = new Set(targetFolderIds);

    const updatedFolders = foldersRef.current.map((folder) => {
      if (trackIds.length === 1) {
        // Single-track mode: exact membership sync (prepend if newly added)
        const hasTrack = folder.trackIds.includes(trackIds[0]);
        if (targetSet.has(folder.id) && !hasTrack) {
          return { ...folder, trackIds: [trackIds[0], ...folder.trackIds], updatedAt: Date.now() };
        }
        if (!targetSet.has(folder.id) && hasTrack) {
          return {
            ...folder,
            trackIds: folder.trackIds.filter((id) => id !== trackIds[0]),
            updatedAt: Date.now(),
          };
        }
        return folder;
      } else {
        // Batch mode: prepend selected tracks into checked folders
        if (!targetSet.has(folder.id)) return folder;
        const merged = Array.from(new Set([...trackIds, ...folder.trackIds]));
        return { ...folder, trackIds: merged, updatedAt: Date.now() };
      }
    });

    foldersRef.current = updatedFolders;
    setFolders(updatedFolders);
    await db.saveFolders(updatedFolders);
    setSelectedIds([]);
  };

  const handleRemoveFromActiveFolder = async (trackIds: string[]) => {
    const removeSet = new Set(trackIds);
    if (selectedFolderId === PLAY_QUEUE_ID) {
      setPlayQueueIds((prev) => {
        const next = prev.filter((id) => !removeSet.has(id));
        void db.saveSetting('playQueueIds', next);
        return next;
      });
      setSelectedIds((prev) => prev.filter((id) => !removeSet.has(id)));
      return;
    }
    if (!activeFolder) return;
    const updated: PlaylistFolder = {
      ...activeFolder,
      trackIds: activeFolder.trackIds.filter((id) => !removeSet.has(id)),
      updatedAt: Date.now(),
    };
    setFolders((prev) => prev.map((f) => (f.id === updated.id ? updated : f)));
    await db.saveFolder(updated);
    setSelectedIds((prev) => prev.filter((id) => !removeSet.has(id)));
  };

  const handleMoveTrackInFolder = async (trackId: string, direction: 'up' | 'down') => {
    if (!activeFolder) return;
    const ids = [...activeFolder.trackIds];
    const idx = ids.indexOf(trackId);
    if (idx === -1) return;
    const targetIdx = direction === 'up' ? idx - 1 : idx + 1;
    if (targetIdx < 0 || targetIdx >= ids.length) return;
    [ids[idx], ids[targetIdx]] = [ids[targetIdx], ids[idx]];
    const updated: PlaylistFolder = {
      ...activeFolder,
      trackIds: ids,
      updatedAt: Date.now(),
    };
    setFolders((prev) => prev.map((f) => (f.id === updated.id ? updated : f)));
    await db.saveFolder(updated);
  };

  const handleReorderTrack = async (fromTrackId: string, toTrackId: string) => {
    if (fromTrackId === toTrackId) return;

    if (selectedFolderId === PLAY_QUEUE_ID) {
      handleReorderPlayQueue(fromTrackId, toTrackId);
      return;
    }

    if (activeFolder) {
      const ids = [...activeFolder.trackIds];
      const fromIdx = ids.indexOf(fromTrackId);
      const toIdx = ids.indexOf(toTrackId);
      if (fromIdx === -1 || toIdx === -1) return;
      const [moved] = ids.splice(fromIdx, 1);
      ids.splice(toIdx, 0, moved);
      const updated: PlaylistFolder = {
        ...activeFolder,
        trackIds: ids,
        updatedAt: Date.now(),
      };
      setFolders((prev) => prev.map((f) => (f.id === updated.id ? updated : f)));
      await db.saveFolder(updated);
      return;
    }

    // Reorder in All Library view
    const currentIds = libraryTracks.map((t) => t.id);
    const fromIdx = currentIds.indexOf(fromTrackId);
    const toIdx = currentIds.indexOf(toTrackId);
    if (fromIdx === -1 || toIdx === -1) return;
    const [moved] = currentIds.splice(fromIdx, 1);
    currentIds.splice(toIdx, 0, moved);
    setLibraryOrder(currentIds);
    await db.saveSetting('libraryOrder', currentIds);
  };

  const handleFolderNormalizeToggle = async (folderId: string) => {
    setFolders((prev) =>
      prev.map((f) => {
        if (f.id !== folderId) return f;
        const updated = { ...f, normalizeEnabled: !f.normalizeEnabled, updatedAt: Date.now() };
        void db.saveFolder(updated);
        return updated;
      })
    );
  };

  const handleFolderOffsetChange = async (folderId: string, offsetDb: number) => {
    setFolders((prev) =>
      prev.map((f) => {
        if (f.id !== folderId) return f;
        const updated = { ...f, volumeOffsetDb: offsetDb, updatedAt: Date.now() };
        void db.saveFolder(updated);
        return updated;
      })
    );
  };

  const handleClearLibrary = async () => {
    const playlistTrackIds = new Set<string>();
    for (const f of folders) {
      for (const tid of f.trackIds) {
        playlistTrackIds.add(tid);
      }
    }

    const keptTracks: Track[] = [];
    const deletedIds: string[] = [];

    for (const t of tracks) {
      if (playlistTrackIds.has(t.id)) {
        keptTracks.push({ ...t, inLibrary: false });
      } else {
        deletedIds.push(t.id);
      }
    }

    setTracks(keptTracks);
    if (deletedIds.length > 0) {
      const deletedSet = new Set(deletedIds);
      setRuntimeFiles((prev) => {
        const next = new Map(prev);
        for (const id of deletedIds) next.delete(id);
        return next;
      });
      setSelectedIds((prev) => prev.filter((id) => !deletedSet.has(id)));
      for (const id of deletedIds) {
        await db.deleteTrack(id);
        await db.deleteAudioFile(id);
      }
    }
    if (keptTracks.length > 0) {
      await db.saveTracks(keptTracks);
    }
    setStatusMessage(t.msgLibraryCleared);
  };

  // Analyze or re-analyze loudness of all available displayed tracks
  const handleAnalyzePlaylistLoudness = async () => {
    const targets = displayedTracks.filter((t) => runtimeFiles.has(t.id));
    if (targets.length === 0) {
      setStatusMessage(t.msgNoAnalyzableTracks);
      return;
    }

    // Create and unlock a single shared AudioContext within the user gesture (critical for iOS Safari)
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const sharedCtx = new AudioCtx();
    if (sharedCtx.state === 'suspended') {
      await sharedCtx.resume().catch(() => {});
    }

    setIsAnalyzing(true);
    let done = 0;
    let failed = 0;

    try {
      const MAX_LOUDNESS_BYTES = 80 * 1024 * 1024; // 80 MB cap to prevent mobile OOM during decodeAudioData
      for (const track of targets) {
        const file = runtimeFilesRef.current.get(track.id);
        if (!file) continue;
        if (file.size > MAX_LOUDNESS_BYTES) {
          failed++;
          continue;
        }
        try {
          const res = await analyzeTrackLoudness(file, sharedCtx);
          const latest = tracksRef.current.find((t) => t.id === track.id) ?? track;
          const updated: Track = {
            ...latest,
            loudnessDb: res.loudnessDb,
            peakDb: res.peakDb,
            duration: latest.duration ?? res.duration,
            analyzed: true,
          };
          setTracks((prev) =>
            prev.map((t) =>
              t.id === track.id
                ? {
                    ...t,
                    loudnessDb: res.loudnessDb,
                    peakDb: res.peakDb,
                    duration: t.duration ?? res.duration,
                    analyzed: true,
                  }
                : t
            )
          );
          await db.saveTrack(updated);
          done++;
          setStatusMessage(
            formatMsg(tRef.current.msgAnalyzingProgress, { done, total: targets.length })
          );
        } catch {
          failed++;
        }
      }
    } finally {
      await sharedCtx.close().catch(() => {});
      setIsAnalyzing(false);
    }

    if (failed > 0) {
      setStatusMessage(formatMsg(tRef.current.msgAnalyzeDoneWithFail, { done, failed }));
    } else {
      setStatusMessage(formatMsg(tRef.current.msgAnalyzeDone, { done }));
    }
  };

  // JSON Export / Import
  const handleExportBackup = () => {
    const data: BackupData = {
      version: 1,
      app: 'PulseDeck',
      exportedAt: new Date().toISOString(),
      tracks: tracks.map((t) => ({
        id: t.id,
        originalName: t.originalName,
        relativePath: t.relativePath,
        size: t.size,
        customTitle: t.customTitle,
        volumeGain: t.volumeGain,
        muted: t.muted,
        loudnessDb: t.loudnessDb,
        peakDb: t.peakDb,
        eqBands: t.eqBands,
        eqEnabled: t.eqEnabled,
      })),
      folders,
      globalEq: { bands: globalEqBands, enabled: globalEqEnabled },
    };

    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `pulsedeck-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    setStatusMessage(t.msgExported);
  };

  const handleImportBackup = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as BackupData;
      if (!parsed || !Array.isArray(parsed.folders) || !Array.isArray(parsed.tracks)) {
        throw new Error('Invalid backup format');
      }

      const byId = new Map(tracks.map((t) => [t.id, t]));
      for (const bt of parsed.tracks) {
        const existing = byId.get(bt.id);
        if (existing) {
          byId.set(bt.id, {
            ...existing,
            customTitle: bt.customTitle,
            volumeGain: bt.volumeGain,
            muted: bt.muted,
            loudnessDb: bt.loudnessDb ?? existing.loudnessDb,
            peakDb: bt.peakDb ?? existing.peakDb,
            analyzed: bt.loudnessDb !== null && bt.loudnessDb !== undefined,
            eqBands: bt.eqBands ? normalizeEqBands(bt.eqBands) : existing.eqBands,
            eqEnabled: bt.eqEnabled ?? existing.eqEnabled,
          });
        } else {
          byId.set(bt.id, {
            id: bt.id,
            originalName: bt.originalName,
            parsedTitle: bt.originalName.replace(/\.[^/.]+$/, ''),
            customTitle: bt.customTitle,
            relativePath: bt.relativePath,
            size: bt.size,
            mimeType: 'audio/mpeg',
            duration: null,
            volumeGain: bt.volumeGain ?? 1.0,
            muted: bt.muted ?? false,
            loudnessDb: bt.loudnessDb ?? null,
            peakDb: bt.peakDb ?? null,
            analyzed: bt.loudnessDb !== null && bt.loudnessDb !== undefined,
            addedAt: Date.now(),
            eqBands: bt.eqBands ? normalizeEqBands(bt.eqBands) : undefined,
            eqEnabled: bt.eqEnabled,
          });
        }
      }

      const nextTracks = Array.from(byId.values());
      setTracks(nextTracks);
      setFolders(parsed.folders);
      await db.saveTracks(nextTracks);
      await db.saveFolders(parsed.folders);
      if (parsed.globalEq) {
        const nextBands = normalizeEqBands(parsed.globalEq.bands);
        const nextEnabled = Boolean(parsed.globalEq.enabled);
        setGlobalEqBands(nextBands);
        setGlobalEqEnabled(nextEnabled);
        await db.saveSetting('globalEq', { bands: nextBands, enabled: nextEnabled });
        if (nextEnabled) {
          audioEngine.setTrackEq(nextBands, true);
        } else if (currentTrackId) {
          const activeTrack = nextTracks.find((tr) => tr.id === currentTrackId);
          if (activeTrack) {
            audioEngine.setTrackEq(activeTrack.eqBands, activeTrack.eqEnabled ?? true);
          }
        }
      } else if (currentTrackId && !globalEqEnabled) {
        const activeTrack = nextTracks.find((tr) => tr.id === currentTrackId);
        if (activeTrack) {
          audioEngine.setTrackEq(activeTrack.eqBands, activeTrack.eqEnabled ?? true);
        }
      }
      setStatusMessage(t.msgImported);
    } catch {
      setStatusMessage(t.msgImportFailed);
    } finally {
      e.target.value = '';
    }
  };

  const cyclePlaybackMode = () => {
    const order: PlaybackMode[] = ['sequence', 'repeat-one', 'shuffle'];
    const next = order[(order.indexOf(playbackMode) + 1) % order.length];
    setPlaybackMode(next);
    void db.saveSetting('playbackMode', next);
  };

  // Play Queue handlers
  const handleAddToPlayQueue = (trackIdsToAdd: string[]) => {
    if (trackIdsToAdd.length === 0) return;
    const totalCount = new Set([...trackIdsToAdd, ...playQueueIds]).size;
    setPlayQueueIds((prev) => {
      const addSet = new Set(trackIdsToAdd);
      const next = [...trackIdsToAdd, ...prev.filter((id) => !addSet.has(id))];
      void db.saveSetting('playQueueIds', next);
      return next;
    });
    setSelectedIds([]);
    setStatusMessage(formatMsg(tRef.current.msgAddedToQueue, { count: totalCount }));
  };

  const handleRemoveFromPlayQueue = (trackId: string) => {
    setPlayQueueIds((prev) => {
      const next = prev.filter((id) => id !== trackId);
      void db.saveSetting('playQueueIds', next);
      return next;
    });
  };

  const handleReorderPlayQueue = (fromTrackId: string, toTrackId: string) => {
    if (fromTrackId === toTrackId) return;
    setPlayQueueIds((prev) => {
      const fromIdx = prev.indexOf(fromTrackId);
      const toIdx = prev.indexOf(toTrackId);
      if (fromIdx === -1 || toIdx === -1) return prev;
      const next = [...prev];
      const [moved] = next.splice(fromIdx, 1);
      next.splice(toIdx, 0, moved);
      void db.saveSetting('playQueueIds', next);
      return next;
    });
  };

  const handleClearPlayQueue = () => {
    setPlayQueueIds([]);
    void db.saveSetting('playQueueIds', []);
    setStatusMessage(t.msgQueueCleared);
  };

  const handleToggleLockscreenDirectMode = async () => {
    const next = !lockscreenDirectMode;
    setLockscreenDirectMode(next);
    await db.saveSetting('lockscreenDirectMode', next);
    await audioEngine.setLockscreenDirectMode(next);
    setStatusMessage(next ? t.msgLockModeOn : t.msgLockModeOff);
  };

  const handleSetSleepMinutes = (minutes: number) => {
    const ms = minutes * 60 * 1000;
    setSleepAfterTrack(false);
    setSleepEndAt(Date.now() + ms);
    setSleepRemainingSec(minutes * 60);
    setStatusMessage(formatMsg(t.msgSleepTimerSet, { time: formatCountdown(minutes * 60) }));
  };

  const handleSetSleepAtTime = (timeStr: string) => {
    const [hhStr, mmStr] = timeStr.split(':');
    const hh = Number(hhStr);
    const mm = Number(mmStr);
    if (!Number.isFinite(hh) || !Number.isFinite(mm)) return;
    const now = new Date();
    const target = new Date(now.getFullYear(), now.getMonth(), now.getDate(), hh, mm, 0, 0);
    if (target.getTime() <= now.getTime()) {
      target.setDate(target.getDate() + 1);
    }
    const diffSec = Math.max(1, Math.ceil((target.getTime() - now.getTime()) / 1000));
    setSleepAfterTrack(false);
    setSleepEndAt(target.getTime());
    setSleepRemainingSec(diffSec);
    setStatusMessage(formatMsg(t.msgSleepTimerSet, { time: formatCountdown(diffSec) }));
  };

  const handleSetSleepAfterTrack = () => {
    setSleepEndAt(null);
    setSleepRemainingSec(0);
    setSleepAfterTrack(true);
    setStatusMessage(t.msgSleepTimerStopAtEnd);
  };

  const handleCancelSleepTimer = () => {
    setSleepEndAt(null);
    setSleepRemainingSec(0);
    setSleepAfterTrack(false);
    setStatusMessage(t.msgSleepTimerCancelled);
  };

  const avgLoudnessDb = useMemo(
    () => (activeFolder ? getPlaylistAverageLoudnessDb(displayedTracks) : null),
    [activeFolder, displayedTracks]
  );

  return (
    <I18nContext.Provider
      value={{ locale, pref: langPref, t, setPref: handleChangeLangPref }}
    >
      <div className="app-shell">
      {/* Hidden Fallback Inputs */}
      <input
        ref={dirInputRef}
        type="file"
        multiple
        accept="audio/*,.mp3,.wav,.ogg,.flac,.m4a,.aac,.opus,.webm,.aiff,.aif"
        // @ts-expect-error webkitdirectory is supported on modern browsers for folder fallback
        webkitdirectory=""
        directory=""
        style={{ display: 'none' }}
        onChange={handleFallbackFileInput}
      />
      <input
        ref={multiFileInputRef}
        type="file"
        multiple
        accept="audio/*,.mp3,.wav,.ogg,.flac,.m4a,.aac,.opus,.webm,.aiff,.aif"
        style={{ display: 'none' }}
        onChange={handleMultiFileInput}
      />
      <input
        ref={importJsonRef}
        type="file"
        accept="application/json,.json"
        style={{ display: 'none' }}
        onChange={handleImportBackup}
      />

      {/* Header */}
      <header className="app-header">
        <div className="brand">
          <span className="brand-title">Audio Play</span>
          <span className="brand-version">V3.0</span>
        </div>

        <div className="header-actions top-tabs-bar">
          <button
            type="button"
            className={`btn btn-sm ${
              activeTopPanel === 'basic' || sleepEndAt !== null || sleepAfterTrack
                ? 'btn-primary'
                : 'btn-secondary'
            }`}
            onClick={() => setActiveTopPanel((p) => (p === 'basic' ? 'none' : 'basic'))}
          >
            <Settings size={17} />
            <span>{t.basicSettingsBtn}</span>
            {sleepAfterTrack ? (
              <span className="top-tab-badge">{t.sleepTimerAfterTrackBtn}</span>
            ) : sleepEndAt !== null ? (
              <span className="top-tab-badge">{formatCountdown(sleepRemainingSec)}</span>
            ) : null}
            {activeTopPanel === 'basic' ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
          </button>

          <button
            type="button"
            className={`btn btn-sm ${activeTopPanel === 'library' ? 'btn-primary' : 'btn-secondary'}`}
            onClick={() => setActiveTopPanel((p) => (p === 'library' ? 'none' : 'library'))}
          >
            <FolderOpen size={17} />
            <span>{t.librarySettingsBtn}</span>
            {activeTopPanel === 'library' ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
          </button>
        </div>
      </header>

      {/* Collapsible Basic Settings Panel */}
      {activeTopPanel === 'basic' && (
        <section className="top-dropdown-panel">
          <div className="top-panel-grid">
            <select
              value={langPref}
              onChange={(e) => handleChangeLangPref(e.target.value as LanguagePref)}
              aria-label={t.langLabel}
              title={t.langLabel}
              className="top-panel-select"
            >
              <option value="auto">{t.langAuto}</option>
              <option value="zh-Hant">繁體中文</option>
              <option value="zh-Hans">简体中文</option>
              <option value="en">English</option>
              <option value="ja">日本語</option>
            </select>

            <select
              value={theme}
              onChange={(e) => {
                const next = e.target.value as ThemeId;
                setTheme(next);
                void db.saveSetting('theme', next);
              }}
              aria-label={t.themeLabel}
              title={t.themeLabel}
              className="top-panel-select"
            >
              <option value="morandi-blue">{t.themeMorandiBlue}</option>
              <option value="morandi-rose">{t.themeMorandiRose}</option>
              <option value="morandi-oat">{t.themeMorandiOat}</option>
              <option value="morandi-sage">{t.themeMorandiSage}</option>
            </select>

            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={handleExportBackup}
              disabled={tracks.length === 0 && folders.length === 0}
              title={t.exportBackupTitle}
            >
              <Download size={17} />
              <span>{t.exportBackup}</span>
            </button>

            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => importJsonRef.current?.click()}
              title={t.importBackupTitle}
            >
              <Upload size={17} />
              <span>{t.importBackup}</span>
            </button>

            <button
              type="button"
              className={`btn btn-sm ${showLoudnessSettings ? 'btn-primary' : 'btn-secondary'}`}
              onClick={() => setShowLoudnessSettings((v) => !v)}
            >
              <Sliders size={17} />
              <span>{t.loudnessSettingsBtn}</span>
              {showLoudnessSettings ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
            </button>

            {!/Electron/i.test(window.navigator.userAgent) && (
              <button
                type="button"
                className={`btn btn-sm ${lockscreenDirectMode ? 'btn-primary' : 'btn-secondary'}`}
                onClick={handleToggleLockscreenDirectMode}
                title={t.lockscreenTitle}
              >
                <Lock size={17} />
                <span>{lockscreenDirectMode ? t.lockscreenOn : t.lockscreenOff}</span>
              </button>
            )}

            {'wakeLock' in navigator && (
              <button
                type="button"
                className={`btn btn-sm ${keepScreenAwake ? 'btn-primary' : 'btn-secondary'}`}
                onClick={() => setKeepScreenAwake((v) => !v)}
                title={t.wakeLockTitle}
              >
                <Sun size={17} />
                <span>{keepScreenAwake ? t.wakeLockOn : t.wakeLockOff}</span>
              </button>
            )}

            <button
              type="button"
              className={`btn btn-sm ${
                sleepEndAt !== null || sleepAfterTrack ? 'btn-primary' : 'btn-secondary'
              }`}
              onClick={() => setSleepModalOpen(true)}
              title={t.sleepTimerTitle}
            >
              <Clock size={17} />
              <span>
                {sleepAfterTrack
                  ? t.sleepTimerAfterTrackBtn
                  : sleepEndAt !== null
                    ? formatMsg(t.sleepTimerActive, {
                        time: formatCountdown(sleepRemainingSec),
                      })
                    : t.sleepTimerBtn}
              </span>
            </button>

            {!isStandalone && (
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={async () => {
                  if (installPrompt) {
                    await installPrompt.prompt();
                    const choice = await installPrompt.userChoice;
                    if (choice.outcome === 'accepted') {
                      setInstallPrompt(null);
                    }
                  } else {
                    setInstallGuideOpen(true);
                  }
                }}
              >
                <Smartphone size={17} />
                <span>{installPlatform === 'ios' ? t.installIos : t.installApp}</span>
              </button>
            )}
          </div>

          {showLoudnessSettings && (
            <div className="loudness-bar">
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={handleAnalyzePlaylistLoudness}
                disabled={isAnalyzing || displayedTracks.length === 0}
              >
                <Activity size={18} />
                {isAnalyzing ? t.analyzingBtn : t.analyzeBtn}
              </button>

              {activeFolder && (
                <>
                  <label
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '10px',
                      cursor: 'pointer',
                      fontWeight: 700,
                    }}
                  >
                    <input
                      type="checkbox"
                      checked={activeFolder.normalizeEnabled}
                      onChange={() => handleFolderNormalizeToggle(activeFolder.id)}
                      style={{ width: '20px', height: '20px', accentColor: 'var(--accent)' }}
                    />
                    <span>{t.normalizeLabel}</span>
                  </label>

                  <div className="track-volume-group">
                    <Sliders size={18} color="var(--accent-indigo)" />
                    <span style={{ fontWeight: 600 }}>{t.playlistOffsetLabel}</span>
                    <input
                      type="range"
                      min={-12}
                      max={12}
                      step={0.5}
                      value={activeFolder.volumeOffsetDb}
                      onChange={(e) =>
                        handleFolderOffsetChange(activeFolder.id, Number(e.target.value))
                      }
                      style={{ width: '130px' }}
                    />
                    <span style={{ minWidth: '58px', fontWeight: 700 }}>
                      {activeFolder.volumeOffsetDb > 0 ? '+' : ''}
                      {activeFolder.volumeOffsetDb} dB
                    </span>
                    <button
                      type="button"
                      className="btn-ghost"
                      style={{ padding: '4px' }}
                      onClick={() => handleFolderOffsetChange(activeFolder.id, 0)}
                      title={t.reset0DbTitle}
                    >
                      <RotateCcw size={16} />
                    </button>
                  </div>
                </>
              )}
            </div>
          )}
        </section>
      )}

      {/* Collapsible Library Settings Panel */}
      {activeTopPanel === 'library' && (() => {
        const q = searchQuery.trim().toLowerCase();
        const visibleTracksForSelect = q
          ? displayedTracks.filter((tr) => {
              const display = (tr.customTitle ?? tr.parsedTitle).toLowerCase();
              return (
                display.includes(q) ||
                tr.originalName.toLowerCase().includes(q) ||
                tr.relativePath.toLowerCase().includes(q)
              );
            })
          : displayedTracks;
        const visibleIds = visibleTracksForSelect.map((tr) => tr.id);
        const allSelected =
          visibleIds.length > 0 && visibleIds.every((id) => selectedIds.includes(id));

        return (
          <section className="top-dropdown-panel">
            <div className="top-panel-grid">
              <button type="button" className="btn btn-primary btn-sm" onClick={handlePickFolder}>
                <FolderOpen size={17} />
                <span>{t.pickFolder}</span>
              </button>

              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => multiFileInputRef.current?.click()}
                title={t.pickFilesTitle}
              >
                <FileAudio size={17} />
                <span>{t.pickFiles}</span>
              </button>

              <button
                type="button"
                className={`btn btn-sm ${
                  selectedFolderId === PLAY_QUEUE_ID || playQueueTracks.length > 0
                    ? 'btn-primary'
                    : 'btn-secondary'
                }`}
                onClick={() => {
                  setSelectedFolderId(PLAY_QUEUE_ID);
                  setSelectedIds([]);
                  setActiveTopPanel('none');
                }}
                title={t.playQueueBtnTitle}
              >
                <ListMusic size={17} />
                <span>
                  {playQueueTracks.length > 0
                    ? formatMsg(t.playQueueBtn, { count: playQueueTracks.length })
                    : t.playQueueEmptyBtn}
                </span>
              </button>

              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => (allSelected ? setSelectedIds([]) : setSelectedIds(visibleIds))}
                disabled={visibleIds.length === 0}
              >
                {allSelected ? <CheckSquare size={17} /> : <Square size={17} />}
                <span>{allSelected ? t.deselectAll : t.selectAll}</span>
              </button>

              {libraryTracks.length > 0 && (
                <button
                  type="button"
                  className="btn btn-danger btn-sm"
                  onClick={() => setClearLibraryOpen(true)}
                >
                  <Trash2 size={17} />
                  <span>{t.clearLibraryBtn}</span>
                </button>
              )}
            </div>

            <div className="search-box" style={{ width: '100%', maxWidth: 'none' }}>
              <Search size={18} color="var(--text-muted)" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={t.searchPlaceholder}
                aria-label={t.searchPlaceholder}
              />
            </div>

            <FolderSidebar
              folders={folders}
              selectedFolderId={selectedFolderId}
              totalTrackCount={libraryTracks.length}
              isOpen={true}
              isCollapsed={false}
              embedded={true}
              onClose={() => setActiveTopPanel('none')}
              onSelectFolder={(id) => {
                setSelectedFolderId(id);
                setSelectedIds([]);
                setActiveTopPanel('none');
              }}
              onCreateFolder={(parentId) =>
                setFolderModal({
                  open: true,
                  mode: 'create',
                  initialName: '',
                  parentId,
                })
              }
              onRenameFolder={(folder) =>
                setFolderModal({
                  open: true,
                  mode: 'rename',
                  initialName: folder.name,
                  parentId: folder.parentId,
                  editingFolderId: folder.id,
                })
              }
              onDeleteFolder={handleDeleteFolder}
            />
          </section>
        );
      })()}

      {/* Reauthorization Banner */}
      {needsReauth && (
        <div className="reauth-banner">
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <AlertTriangle size={22} />
            <span>{t.reauthBanner}</span>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <button type="button" className="btn btn-primary btn-sm" onClick={handleReauthorizeHandles}>
              <RefreshCw size={17} />
              {t.reauthBtn}
            </button>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => setReauthDismissed(true)}
            >
              {t.dismissBtn}
            </button>
          </div>
        </div>
      )}

      {statusMessage && (
        <div
          style={{
            padding: '8px 18px',
            background: 'rgba(56, 189, 248, 0.12)',
            borderBottom: '1px solid rgba(56, 189, 248, 0.25)',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            fontSize: '0.95rem',
          }}
        >
          <span>{statusMessage}</span>
          <button
            type="button"
            className="btn-ghost"
            style={{ padding: '2px 8px' }}
            onClick={() => setStatusMessage(null)}
          >
            {t.closeBtn}
          </button>
        </div>
      )}

      {/* Main Content */}
      <div className="app-body">
        <main className="main-content">
          {(() => {
            const q = searchQuery.trim().toLowerCase();
            const visibleIds = (
              q
                ? displayedTracks.filter((tr) => {
                    const display = (tr.customTitle ?? tr.parsedTitle).toLowerCase();
                    return (
                      display.includes(q) ||
                      tr.originalName.toLowerCase().includes(q) ||
                      tr.relativePath.toLowerCase().includes(q)
                    );
                  })
                : displayedTracks
            ).map((tr) => tr.id);
            const allSelected =
              visibleIds.length > 0 && visibleIds.every((id) => selectedIds.includes(id));
            const isPlayQueueView = selectedFolderId === PLAY_QUEUE_ID;
            const isCustomFolderOrQueue = activeFolder !== null || isPlayQueueView;

            return (
              <div className="playlist-top-actions">
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() =>
                    allSelected ? setSelectedIds([]) : setSelectedIds(visibleIds)
                  }
                  disabled={visibleIds.length === 0}
                >
                  {allSelected ? <CheckSquare size={17} /> : <Square size={17} />}
                  <span>{allSelected ? t.deselectAll : t.selectAll}</span>
                </button>

                {isPlayQueueView && playQueueTracks.length > 0 && (
                  <button
                    type="button"
                    className="btn btn-danger btn-sm"
                    onClick={handleClearPlayQueue}
                  >
                    <Trash2 size={16} />
                    <span>{t.clearQueueBtn}</span>
                  </button>
                )}

                {selectedIds.length > 0 && (
                  <>
                    {!isPlayQueueView && (
                      <button
                        type="button"
                        className="btn btn-primary btn-sm"
                        onClick={() => handleAddToPlayQueue(selectedIds)}
                      >
                        <ListPlus size={17} />
                        <span>{formatMsg(t.addToQueueCount, { count: selectedIds.length })}</span>
                      </button>
                    )}

                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={() => setAssignModalTrackIds(selectedIds)}
                    >
                      <FolderInput size={17} />
                      <span>
                        {formatMsg(t.assignToPlaylistCount, { count: selectedIds.length })}
                      </span>
                    </button>

                    {isCustomFolderOrQueue && (
                      <button
                        type="button"
                        className="btn btn-danger btn-sm"
                        onClick={() => handleRemoveFromActiveFolder(selectedIds)}
                      >
                        <Trash2 size={17} />
                        <span>{t.removeFromPlaylist}</span>
                      </button>
                    )}

                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={() => setSelectedIds([])}
                    >
                      <span>{formatMsg(t.clearSelectionCount, { count: selectedIds.length })}</span>
                    </button>
                  </>
                )}
              </div>
            );
          })()}

          {/* Compact Active Playlist Title Bar */}
          <div className="active-playlist-bar">
            <h1 className="playlist-title">
              {selectedFolderId === PLAY_QUEUE_ID
                ? t.playQueueModalTitle
                : activeFolder
                  ? activeFolder.name
                  : t.allLibrary}
            </h1>
            <div style={{ color: 'var(--text-muted)', fontSize: '0.9rem' }}>
              {formatMsg(t.trackCountText, { count: displayedTracks.length })}
              {avgLoudnessDb !== null &&
                ` ${formatMsg(t.avgLoudnessText, { db: avgLoudnessDb })}`}
            </div>
          </div>

          <TrackList
            tracks={displayedTracks}
            hideSearchAndSelect={true}
            runtimeFiles={runtimeFiles}
            currentTrackId={currentTrackId}
            isPlaying={isPlaying}
            isFolderView={activeFolder !== null || selectedFolderId === PLAY_QUEUE_ID}
            activeFolder={activeFolder}
            searchQuery={searchQuery}
            selectedIds={selectedIds}
            playQueueIds={playQueueIds}
            onSearchChange={setSearchQuery}
            onToggleSelect={(id) =>
              setSelectedIds((prev) =>
                prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
              )
            }
            onSelectAll={(ids) =>
              setSelectedIds((prev) => {
                const visibleSet = new Set(ids);
                const otherPlaylists = prev.filter((id) => !visibleSet.has(id));
                return [...otherPlaylists, ...ids];
              })
            }
            onClearSelection={() => setSelectedIds([])}
            onPlayTrack={playTrack}
            onRenameTrack={(t) => setRenamingTrack(t)}
            onTrackVolumeChange={handleTrackVolumeChange}
            onToggleTrackMute={handleToggleTrackMute}
            onResetTrackVolume={handleResetTrackVolume}
            onOpenTrackEq={(tr) => setEqModalTrackId(tr.id)}
            onOpenAssignModal={(ids) => setAssignModalTrackIds(ids)}
            onRemoveFromFolder={handleRemoveFromActiveFolder}
            onMoveTrackInFolder={handleMoveTrackInFolder}
            onReorderTrack={handleReorderTrack}
            onAddToPlayQueue={handleAddToPlayQueue}
          />
        </main>
      </div>

      {/* Bottom Player Bar */}
      <PlayerBar
        currentTrack={currentTrack}
        activeFolder={activeFolder}
        isPlaying={isPlaying}
        currentTime={currentTime}
        duration={duration}
        playbackMode={playbackMode}
        playQueueCount={playQueueTracks.length}
        hasPlayableTracks={
          playQueueTracks.some((t) => runtimeFiles.has(t.id)) ||
          displayedTracks.some((t) => runtimeFiles.has(t.id))
        }
        onTogglePlay={() => {
          if (currentTrack) {
            void audioEngine.togglePlayPause();
          } else {
            const firstPlayable =
              playQueueTracks.find((t) => runtimeFiles.has(t.id)) ??
              displayedTracks.find((t) => runtimeFiles.has(t.id));
            if (firstPlayable) void playTrack(firstPlayable);
          }
        }}
        onPrev={playPrev}
        onNext={() => playNext(false)}
        onSeek={(sec) => audioEngine.seek(sec)}
        onCycleMode={cyclePlaybackMode}
        onTrackVolumeChange={handleTrackVolumeChange}
        onToggleTrackMute={handleToggleTrackMute}
        onFolderOffsetChange={handleFolderOffsetChange}
        globalEqActive={globalEqEnabled}
        onOpenGlobalEq={() => setGlobalEqModalOpen(true)}
      />

      {/* Modals */}
      <FolderModal
        isOpen={folderModal.open}
        mode={folderModal.mode}
        initialName={folderModal.initialName}
        initialParentId={folderModal.parentId}
        folders={folders}
        editingFolderId={folderModal.editingFolderId}
        onClose={() => setFolderModal((s) => ({ ...s, open: false }))}
        onSubmit={handleSubmitFolderModal}
      />

      <RenameTrackModal
        track={renamingTrack}
        onClose={() => setRenamingTrack(null)}
        onSave={handleRenameTrack}
      />

      <AssignFoldersModal
        isOpen={assignModalTrackIds !== null}
        trackIds={assignModalTrackIds ?? []}
        folders={folders}
        onClose={() => setAssignModalTrackIds(null)}
        onApply={handleAssignToFolders}
      />

      <InstallGuideModal
        isOpen={installGuideOpen}
        platform={installPlatform}
        onClose={() => setInstallGuideOpen(false)}
      />

      <ImportAsPlaylistModal
        isOpen={importPlaylistPrompt.open}
        defaultName={importPlaylistPrompt.folderName}
        folders={folders}
        activeFolderId={activeFolder ? activeFolder.id : null}
        trackCount={importPlaylistPrompt.trackIds.length}
        onClose={() => setImportPlaylistPrompt((s) => ({ ...s, open: false }))}
        onSave={handleSaveImportedToFolders}
      />

      <ClearLibraryConfirmModal
        isOpen={clearLibraryOpen}
        libraryCount={libraryTracks.length}
        onClose={() => setClearLibraryOpen(false)}
        onConfirm={handleClearLibrary}
      />

      <PlayQueueModal
        isOpen={playQueueOpen}
        queueTracks={playQueueTracks}
        currentTrackId={currentTrackId}
        onClose={() => setPlayQueueOpen(false)}
        onPlayTrack={(t) => {
          currentTrackIdRef.current = null;
          void playTrack(t);
        }}
        onReorderTrack={handleReorderPlayQueue}
        onRemoveTrack={handleRemoveFromPlayQueue}
        onClearQueue={handleClearPlayQueue}
      />

      <SleepTimerModal
        isOpen={sleepModalOpen}
        remainingSec={sleepRemainingSec}
        isTimerActive={sleepEndAt !== null}
        stopAfterTrack={sleepAfterTrack}
        onClose={() => setSleepModalOpen(false)}
        onSetMinutes={handleSetSleepMinutes}
        onSetStopAtTime={handleSetSleepAtTime}
        onSetStopAfterTrack={handleSetSleepAfterTrack}
        onCancelTimer={handleCancelSleepTimer}
      />

      <TrackEqModal
        isOpen={globalEqModalOpen || eqModalTrackId !== null}
        mode={globalEqModalOpen ? 'global' : 'track'}
        track={eqModalTrackId ? (tracks.find((tr) => tr.id === eqModalTrackId) ?? null) : null}
        globalEqBands={globalEqBands}
        globalEqEnabled={globalEqEnabled}
        lockscreenDirectMode={lockscreenDirectMode}
        onClose={() => {
          setGlobalEqModalOpen(false);
          setEqModalTrackId(null);
        }}
        onUpdateEq={handleUpdateTrackEq}
        onUpdateGlobalEq={handleUpdateGlobalEq}
      />
      </div>
    </I18nContext.Provider>
  );
}

export default App;
