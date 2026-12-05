import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  ChevronDown,
  ChevronUp,
  Download,
  FileAudio,
  FolderOpen,
  ListMusic,
  Lock,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  RefreshCw,
  RotateCcw,
  Sliders,
  Smartphone,
  Sun,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  ALL_LIBRARY_ID,
  type BackupData,
  type PlaybackMode,
  type PlaylistFolder,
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
  ImportAsPlaylistModal,
  InstallGuideModal,
  type InstallPlatform,
  PlayQueueModal,
  RenameTrackModal,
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
  const [playQueueIds, setPlayQueueIds] = useState<string[]>([]);
  const [playQueueOpen, setPlayQueueOpen] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);

  const [currentTrackId, setCurrentTrackId] = useState<string | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [playbackMode, setPlaybackMode] = useState<PlaybackMode>('sequence');

  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [showLoudnessSettings, setShowLoudnessSettings] = useState(false);
  const [keepScreenAwake, setKeepScreenAwake] = useState(false);
  const [lockscreenDirectMode, setLockscreenDirectMode] = useState(false);
  const [reauthDismissed, setReauthDismissed] = useState(false);
  const [installPrompt, setInstallPrompt] = useState<BeforeInstallPromptEvent | null>(null);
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

  const displayedTracks = useMemo(() => {
    if (selectedFolderId === ALL_LIBRARY_ID || !activeFolder) return libraryTracks;
    const byId = new Map(tracks.map((t) => [t.id, t]));
    const ordered: Track[] = [];
    for (const id of activeFolder.trackIds) {
      const t = byId.get(id);
      if (t) ordered.push(t);
    }
    return ordered;
  }, [tracks, libraryTracks, selectedFolderId, activeFolder]);

  const displayedTracksRef = useRef(displayedTracks);
  displayedTracksRef.current = displayedTracks;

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
    const handleResizeOrRotate = () => {
      if (window.innerWidth > 980) {
        setSidebarOpen(false);
      }
    };

    window.addEventListener('beforeinstallprompt', handlePrompt);
    window.addEventListener('appinstalled', handleInstalled);
    window.addEventListener('resize', handleResizeOrRotate);
    window.addEventListener('orientationchange', handleResizeOrRotate);
    return () => {
      window.removeEventListener('beforeinstallprompt', handlePrompt);
      window.removeEventListener('appinstalled', handleInstalled);
      window.removeEventListener('resize', handleResizeOrRotate);
      window.removeEventListener('orientationchange', handleResizeOrRotate);
    };
  }, []);

  // Load persisted data & cached audio blobs from IndexedDB on startup
  useEffect(() => {
    let mounted = true;
    (async () => {
      const [loadedTracks, loadedFolders, handles, savedMode, cachedFiles, savedQueue, savedLockMode, savedLibraryOrder] = await Promise.all([
        db.getAllTracks(),
        db.getAllFolders(),
        db.getDirectoryHandles(),
        db.getSetting<PlaybackMode>('playbackMode'),
        db.getAllAudioFiles(),
        db.getSetting<string[]>('playQueueIds'),
        db.getSetting<boolean>('lockscreenDirectMode'),
        db.getSetting<string[]>('libraryOrder'),
      ]);
      if (!mounted) return;
      setTracks(loadedTracks);
      setFolders(loadedFolders);
      setSavedHandles(handles.map((h) => h.handle));
      if (savedMode) setPlaybackMode(savedMode);
      if (Array.isArray(savedQueue)) setPlayQueueIds(savedQueue);
      if (Array.isArray(savedLibraryOrder)) setLibraryOrder(savedLibraryOrder);
      if (cachedFiles.size > 0) {
        setRuntimeFiles(cachedFiles);
      }

      const ua = window.navigator.userAgent;
      const isIOS =
        /iPhone|iPad|iPod/i.test(ua) ||
        (window.navigator.platform === 'MacIntel' && window.navigator.maxTouchPoints > 1);
      const initialLockMode = savedLockMode !== null ? savedLockMode : isIOS;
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

  const applyScannedItems = useCallback(
    async (
      items: ScannedAudioItem[],
      suggestedFolderName?: string | null,
      promptForPlaylist = false
    ) => {
      if (items.length === 0) {
        setStatusMessage('未偵測到支援的音頻格式（支援 MP3、WAV、OGG、FLAC、M4A、AAC、OPUS 等）。');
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
      setReauthDismissed(false);
      setStatusMessage(`已掃描並連結 ${items.length} 首音頻檔案`);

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
      const nextTrackIds = Array.from(new Set([...f.trackIds, ...idsToAdd]));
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
        existing.trackIds = Array.from(new Set([...existing.trackIds, ...idsToAdd]));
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
        ? `已新增 ${addedCountTotal} 首歌曲至歌單：${savedNames.join('、')}`
        : `歌單「${savedNames.join('、')}」已包含所選的 ${idsToAdd.length} 首歌曲`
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

  const playTrack = useCallback(
    async (track: Track) => {
      if (currentTrackIdRef.current === track.id) {
        await audioEngine.togglePlayPause();
        return;
      }
      const file = runtimeFilesRef.current.get(track.id);
      if (!file) {
        setStatusMessage('找不到本地檔案授權，請點擊上方「重新授權資料夾」。');
        return;
      }
      setCurrentTrackId(track.id);
      const folder = foldersRef.current.find((f) => f.id === selectedFolderIdRef.current) ?? null;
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
          folder ? folder.name : '全部本地曲庫'
        );
        await audioEngine.loadAndPlay(file, track.volumeGain, track.muted, playlistGain);
      } catch {
        setStatusMessage('播放失敗，請確認瀏覽器音效權限或音檔格式。');
      }
    },
    []
  );

  const playNext = useCallback(
    (autoFromEnd = false) => {
      const sourceList =
        playQueueTracksRef.current.length > 0
          ? playQueueTracksRef.current
          : displayedTracksRef.current;
      const list = sourceList.filter((t) => runtimeFilesRef.current.has(t.id));
      if (list.length === 0) return;

      const curIdx = list.findIndex((t) => t.id === currentTrackIdRef.current);
      const mode = playbackModeRef.current;

      if (autoFromEnd && mode === 'repeat-one' && curIdx !== -1) {
        audioEngine.seek(0);
        void audioEngine.togglePlayPause();
        return;
      }

      let nextIdx = 0;
      if (mode === 'shuffle' && list.length > 1 && playQueueTracksRef.current.length === 0) {
        do {
          nextIdx = Math.floor(Math.random() * list.length);
        } while (nextIdx === curIdx);
      } else {
        nextIdx = curIdx === -1 ? 0 : (curIdx + 1) % list.length;
      }

      const nextTrack = list[nextIdx];
      if (nextTrack) {
        currentTrackIdRef.current = null;
        void playTrack(nextTrack);
      }
    },
    [playTrack]
  );

  const playPrev = useCallback(() => {
    const sourceList =
      playQueueTracksRef.current.length > 0
        ? playQueueTracksRef.current
        : displayedTracksRef.current;
    const list = sourceList.filter((t) => runtimeFilesRef.current.has(t.id));
    if (list.length === 0) return;
    const curIdx = list.findIndex((t) => t.id === currentTrackIdRef.current);
    const prevIdx = curIdx <= 0 ? list.length - 1 : curIdx - 1;
    const prevTrack = list[prevIdx];
    if (prevTrack) {
      currentTrackIdRef.current = null;
      void playTrack(prevTrack);
    }
  }, [playTrack]);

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
    const trackSet = new Set(trackIds);

    const updatedFolders = foldersRef.current.map((folder) => {
      if (trackIds.length === 1) {
        // Single-track mode: exact membership sync
        const hasTrack = folder.trackIds.includes(trackIds[0]);
        if (targetSet.has(folder.id) && !hasTrack) {
          return { ...folder, trackIds: [...folder.trackIds, trackIds[0]], updatedAt: Date.now() };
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
        // Batch mode: add selected tracks into checked folders
        if (!targetSet.has(folder.id)) return folder;
        const merged = Array.from(new Set([...folder.trackIds, ...trackSet]));
        return { ...folder, trackIds: merged, updatedAt: Date.now() };
      }
    });

    foldersRef.current = updatedFolders;
    setFolders(updatedFolders);
    await db.saveFolders(updatedFolders);
    setSelectedIds([]);
  };

  const handleRemoveFromActiveFolder = async (trackIds: string[]) => {
    if (!activeFolder) return;
    const removeSet = new Set(trackIds);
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
    setStatusMessage('已清除全部本地曲庫（已完整保留所有自建歌單與歌單內曲目）');
  };

  // Analyze or re-analyze loudness of all available displayed tracks
  const handleAnalyzePlaylistLoudness = async () => {
    const targets = displayedTracks.filter((t) => runtimeFiles.has(t.id));
    if (targets.length === 0) {
      setStatusMessage('目前檢視沒有可分析的已授權音頻檔案。');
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
      for (const track of targets) {
        const file = runtimeFilesRef.current.get(track.id);
        if (!file) continue;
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
          setStatusMessage(`響度分析中... (${done}/${targets.length})`);
        } catch {
          failed++;
        }
      }
    } finally {
      await sharedCtx.close().catch(() => {});
      setIsAnalyzing(false);
    }

    if (failed > 0) {
      setStatusMessage(
        `已完成 ${done} 首曲目響度分析，另有 ${failed} 首無法解碼（可能為瀏覽器不支援該音訊編碼）`
      );
    } else {
      setStatusMessage(`已完成 ${done} 首曲目的響度與平均音量基準分析`);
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
      })),
      folders,
    };

    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `pulsedeck-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    setStatusMessage('已匯出歌單與音量設定備份 (JSON)');
  };

  const handleImportBackup = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as BackupData;
      if (!parsed || !Array.isArray(parsed.folders) || !Array.isArray(parsed.tracks)) {
        throw new Error('無效的備份格式');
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
          });
        }
      }

      const nextTracks = Array.from(byId.values());
      setTracks(nextTracks);
      setFolders(parsed.folders);
      await db.saveTracks(nextTracks);
      await db.saveFolders(parsed.folders);
      setStatusMessage('已成功還原 JSON 歌單與音量設定！');
    } catch {
      setStatusMessage('匯入失敗：請確認選擇的是有效的 PulseDeck JSON 備份檔。');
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
    setPlayQueueIds((prev) => {
      const existing = new Set(prev);
      const next = [...prev, ...trackIdsToAdd.filter((id) => !existing.has(id))];
      void db.saveSetting('playQueueIds', next);
      return next;
    });
    setSelectedIds([]);
    setStatusMessage(`已加入播放清單（目前共 ${new Set([...playQueueIds, ...trackIdsToAdd]).size} 首）`);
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
    setStatusMessage('已清空播放清單');
  };

  const handleToggleLockscreenDirectMode = async () => {
    const next = !lockscreenDirectMode;
    setLockscreenDirectMode(next);
    await db.saveSetting('lockscreenDirectMode', next);
    await audioEngine.setLockscreenDirectMode(next);
    setStatusMessage(
      next
        ? '已開啟「鎖屏有聲模式」（使用原生音訊輸出，關閉螢幕仍可持續發聲）'
        : '已切換為「Web Audio 音效模式」（支援即時頻譜與 200% 增益）'
    );
  };

  const avgLoudnessDb = useMemo(
    () => (activeFolder ? getPlaylistAverageLoudnessDb(displayedTracks) : null),
    [activeFolder, displayedTracks]
  );

  return (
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
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => {
              if (window.innerWidth <= 980) {
                setSidebarOpen((v) => !v);
              } else {
                setSidebarCollapsed((v) => !v);
              }
            }}
            title="顯示 / 隱藏歌單文件夾"
            aria-label="顯示或隱藏歌單文件夾"
          >
            <span className="mobile-only">
              <Menu size={20} />
            </span>
            <span style={{ display: 'inline-flex' }} className="desktop-toggle-icon">
              {sidebarCollapsed ? <PanelLeftOpen size={20} /> : <PanelLeftClose size={20} />}
            </span>
          </button>
          <span className="brand-title">Audio Play</span>
          <span className="brand-badge">PWA 本地音頻播放器</span>
        </div>

        <div className="header-actions">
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
              <Smartphone size={18} />
              {installPlatform === 'ios' ? '安裝到主畫面' : '安裝 App'}
            </button>
          )}

          <button type="button" className="btn btn-primary" onClick={handlePickFolder}>
            <FolderOpen size={20} />
            選擇本地資料夾
          </button>

          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => multiFileInputRef.current?.click()}
            title="手機或 Safari 無法選取整個資料夾時，可直接多選音樂檔案"
          >
            <FileAudio size={18} />
            選擇音樂檔
          </button>

          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={handleExportBackup}
            disabled={tracks.length === 0 && folders.length === 0}
            title="匯出歌單結構、自訂歌名與音量設定 (JSON)"
          >
            <Download size={18} />
            匯出備份
          </button>

          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => importJsonRef.current?.click()}
            title="從 JSON 備份還原歌單與設定"
          >
            <Upload size={18} />
            匯入還原
          </button>
        </div>
      </header>

      {/* Reauthorization Banner */}
      {needsReauth && (
        <div className="reauth-banner">
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <AlertTriangle size={22} />
            <span>
              部分歌曲目前找不到本地音訊快取，請點擊「重新授權資料夾」或重新選擇音樂檔案以恢復播放。
            </span>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <button type="button" className="btn btn-primary btn-sm" onClick={handleReauthorizeHandles}>
              <RefreshCw size={17} />
              重新授權資料夾
            </button>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => setReauthDismissed(true)}
            >
              暫時關閉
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
            關閉
          </button>
        </div>
      )}

      {/* Main Content */}
      <div className="app-body">
        <FolderSidebar
          folders={folders}
          selectedFolderId={selectedFolderId}
          totalTrackCount={libraryTracks.length}
          isOpen={sidebarOpen}
          isCollapsed={sidebarCollapsed}
          onClose={() => setSidebarOpen(false)}
          onSelectFolder={(id) => {
            setSelectedFolderId(id);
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

        <main className="main-content">
          {/* Active Playlist Loudness & Info Header */}
          <div className="playlist-header-card">
            <div className="playlist-header-top">
              <div>
                <h1 className="playlist-title">
                  {activeFolder ? activeFolder.name : '全部本地曲庫'}
                </h1>
                <div style={{ color: 'var(--text-muted)', marginTop: '4px' }}>
                  共 {displayedTracks.length} 首曲目
                  {avgLoudnessDb !== null && ` • 歌單平均響度：${avgLoudnessDb} dBFS`}
                </div>
              </div>

              <div className="playlist-actions-grid">
                <button
                  type="button"
                  className={`btn btn-sm ${playQueueTracks.length > 0 ? 'btn-primary' : 'btn-secondary'}`}
                  onClick={() => setPlayQueueOpen(true)}
                  title="查看或拖曳排序播放清單"
                >
                  <ListMusic size={18} />
                  <span>
                    {playQueueTracks.length > 0
                      ? `播放清單 (${playQueueTracks.length})`
                      : '播放清單 (空)'}
                  </span>
                </button>

                <button
                  type="button"
                  className={`btn btn-sm ${showLoudnessSettings ? 'btn-primary' : 'btn-secondary'}`}
                  onClick={() => setShowLoudnessSettings((v) => !v)}
                >
                  <Sliders size={18} />
                  <span>響度與音量設定</span>
                  {showLoudnessSettings ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
                </button>

                <button
                  type="button"
                  className={`btn btn-sm ${lockscreenDirectMode ? 'btn-primary' : 'btn-secondary'}`}
                  onClick={handleToggleLockscreenDirectMode}
                  title="開啟後使用原生音訊通道播放，解決 iPhone/iPad 鎖屏靜音問題"
                >
                  <Lock size={18} />
                  <span>{lockscreenDirectMode ? '鎖屏有聲：開' : '鎖屏有聲：關'}</span>
                </button>

                {'wakeLock' in navigator && (
                  <button
                    type="button"
                    className={`btn btn-sm ${keepScreenAwake ? 'btn-primary' : 'btn-secondary'}`}
                    onClick={() => setKeepScreenAwake((v) => !v)}
                    title="播放時保持螢幕常亮，避免手機自動熄屏中斷播放"
                  >
                    <Sun size={18} />
                    <span>{keepScreenAwake ? '防熄屏：開' : '防熄屏：關'}</span>
                  </button>
                )}

                {!activeFolder && libraryTracks.length > 0 && (
                  <button
                    type="button"
                    className="btn btn-danger btn-sm"
                    onClick={() => setClearLibraryOpen(true)}
                  >
                    <Trash2 size={18} />
                    <span>清除全部曲庫</span>
                  </button>
                )}
              </div>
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
                  {isAnalyzing ? '響度分析中...' : '分析 / 重新分析響度'}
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
                      <span>套用歌單平均音量平衡（防爆音限幅保護）</span>
                    </label>

                    <div className="track-volume-group">
                      <Sliders size={18} color="var(--accent-indigo)" />
                      <span style={{ fontWeight: 600 }}>歌單平均偏移</span>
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
                        title="重設為 0 dB"
                      >
                        <RotateCcw size={16} />
                      </button>
                    </div>
                  </>
                )}
              </div>
            )}
          </div>

          <TrackList
            tracks={displayedTracks}
            runtimeFiles={runtimeFiles}
            currentTrackId={currentTrackId}
            isPlaying={isPlaying}
            isFolderView={activeFolder !== null}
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
    </div>
  );
}

export default App;
