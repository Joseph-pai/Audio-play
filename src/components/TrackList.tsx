import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  CheckSquare,
  FolderInput,
  GripVertical,
  ListPlus,
  Music,
  Pause,
  Pencil,
  Play,
  RotateCcw,
  Search,
  Sliders,
  Square,
  Trash2,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { isEqModified, type PlaylistFolder, type Track } from '../types';
import { formatMsg, useI18n } from '../i18n';

interface TrackListProps {
  tracks: Track[];
  runtimeFiles: Map<string, File>;
  currentTrackId: string | null;
  isPlaying: boolean;
  isFolderView: boolean;
  activeFolder: PlaylistFolder | null;
  searchQuery: string;
  selectedIds: string[];
  playQueueIds: string[];
  hideSearchAndSelect?: boolean;
  onSearchChange: (q: string) => void;
  onToggleSelect: (id: string) => void;
  onSelectAll: (visibleIds: string[]) => void;
  onClearSelection: () => void;
  onPlayTrack: (track: Track) => void;
  onRenameTrack: (track: Track) => void;
  onTrackVolumeChange: (trackId: string, volumeGain: number) => void;
  onToggleTrackMute: (trackId: string) => void;
  onResetTrackVolume: (trackId: string) => void;
  onOpenTrackEq: (track: Track) => void;
  onOpenAssignModal: (trackIds: string[]) => void;
  onRemoveFromFolder: (trackIds: string[]) => void;
  onMoveTrackInFolder: (trackId: string, direction: 'up' | 'down') => void;
  onReorderTrack: (fromTrackId: string, toTrackId: string) => void;
  onAddToPlayQueue: (trackIds: string[]) => void;
}

function formatDuration(sec: number | null): string {
  if (!sec || !Number.isFinite(sec)) return '--:--';
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${s.toString().padStart(2, '0')}`;
}

interface DragHandleProps {
  trackId: string;
  title: string;
  onStartDrag: (trackId: string) => void;
}

const DragHandle: React.FC<DragHandleProps> = ({ trackId, title, onStartDrag }) => {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const onTouchStart = (e: TouchEvent) => {
      if (e.touches.length !== 1) return;
      e.preventDefault();
      window.getSelection()?.removeAllRanges();
      onStartDrag(trackId);
    };
    el.addEventListener('touchstart', onTouchStart, { passive: false });
    return () => el.removeEventListener('touchstart', onTouchStart);
  }, [trackId, onStartDrag]);

  return (
    <div
      ref={ref}
      className="drag-handle"
      onPointerDown={(e) => {
        if (e.pointerType === 'touch') return;
        e.preventDefault();
        window.getSelection()?.removeAllRanges();
        e.currentTarget.setPointerCapture(e.pointerId);
        onStartDrag(trackId);
      }}
      onContextMenu={(e) => e.preventDefault()}
      title={title}
      aria-label={title}
    >
      <GripVertical size={20} />
    </div>
  );
};

export const TrackList: React.FC<TrackListProps> = ({
  tracks,
  runtimeFiles,
  currentTrackId,
  isPlaying,
  isFolderView,
  searchQuery,
  selectedIds,
  playQueueIds,
  hideSearchAndSelect = false,
  onSearchChange,
  onToggleSelect,
  onSelectAll,
  onClearSelection,
  onPlayTrack,
  onRenameTrack,
  onTrackVolumeChange,
  onToggleTrackMute,
  onResetTrackVolume,
  onOpenTrackEq,
  onOpenAssignModal,
  onRemoveFromFolder,
  onMoveTrackInFolder,
  onReorderTrack,
  onAddToPlayQueue,
}) => {
  const { t } = useI18n();
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const rowRefs = useRef<Map<string, HTMLDivElement>>(new Map());
  const canReorder = searchQuery.trim() === '';
  const playQueueSet = useMemo(() => new Set(playQueueIds), [playQueueIds]);
  const filteredTracks = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return tracks;
    return tracks.filter((t) => {
      const display = (t.customTitle ?? t.parsedTitle).toLowerCase();
      return (
        display.includes(q) ||
        t.originalName.toLowerCase().includes(q) ||
        t.relativePath.toLowerCase().includes(q)
      );
    });
  }, [tracks, searchQuery]);

  const selectedSet = useMemo(() => new Set(selectedIds), [selectedIds]);
  const selectedOrderMap = useMemo(() => {
    const map = new Map<string, number>();
    selectedIds.forEach((id, idx) => map.set(id, idx + 1));
    return map;
  }, [selectedIds]);

  const visibleIds = useMemo(() => filteredTracks.map((t) => t.id), [filteredTracks]);
  const allVisibleSelected =
    visibleIds.length > 0 && visibleIds.every((id) => selectedSet.has(id));

  const filteredTracksRef = useRef(filteredTracks);
  filteredTracksRef.current = filteredTracks;
  const onReorderTrackRef = useRef(onReorderTrack);
  onReorderTrackRef.current = onReorderTrack;

  const reorderAtClientY = useCallback((activeId: string, y: number) => {
    for (const t of filteredTracksRef.current) {
      if (t.id === activeId) continue;
      const el = rowRefs.current.get(t.id);
      if (!el) continue;
      const rect = el.getBoundingClientRect();
      if (y >= rect.top && y <= rect.bottom) {
        onReorderTrackRef.current(activeId, t.id);
        break;
      }
    }
  }, []);

  useEffect(() => {
    if (!draggingId || !canReorder) return;
    const handleTouchMove = (e: TouchEvent) => {
      if (e.touches.length !== 1) return;
      e.preventDefault();
      reorderAtClientY(draggingId, e.touches[0].clientY);
    };
    const stopTouchDrag = () => setDraggingId(null);

    window.addEventListener('touchmove', handleTouchMove, { passive: false });
    window.addEventListener('touchend', stopTouchDrag);
    window.addEventListener('touchcancel', stopTouchDrag);
    return () => {
      window.removeEventListener('touchmove', handleTouchMove);
      window.removeEventListener('touchend', stopTouchDrag);
      window.removeEventListener('touchcancel', stopTouchDrag);
    };
  }, [draggingId, canReorder, reorderAtClientY]);

  const showToolbar = !hideSearchAndSelect || searchQuery.trim() !== '';

  return (
    <>
      {showToolbar && (
        <div className="tracks-toolbar">
          {!hideSearchAndSelect && (
            <div className="search-box">
              <Search size={20} color="var(--text-muted)" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => onSearchChange(e.target.value)}
                placeholder={t.searchPlaceholder}
                aria-label={t.searchPlaceholder}
              />
            </div>
          )}

          {hideSearchAndSelect && searchQuery.trim() !== '' && (
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => onSearchChange('')}
              title={t.clearSearchBtn}
            >
              <Search size={15} />
              <span>{formatMsg(t.searchActiveTag, { q: searchQuery.trim() })}</span>
              <span>×</span>
            </button>
          )}

          {!hideSearchAndSelect && (
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() =>
                  allVisibleSelected ? onClearSelection() : onSelectAll(visibleIds)
                }
                disabled={visibleIds.length === 0}
              >
                {allVisibleSelected ? <CheckSquare size={18} /> : <Square size={18} />}
                {allVisibleSelected ? t.deselectAll : t.selectAll}
              </button>

              {selectedIds.length > 0 && (
                <>
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    onClick={() => onAddToPlayQueue(selectedIds)}
                  >
                    <ListPlus size={18} />
                    {formatMsg(t.addToQueueCount, { count: selectedIds.length })}
                  </button>

                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => onOpenAssignModal(selectedIds)}
                  >
                    <FolderInput size={18} />
                    {formatMsg(t.assignToPlaylistCount, { count: selectedIds.length })}
                  </button>

                  {isFolderView && (
                    <button
                      type="button"
                      className="btn btn-danger btn-sm"
                      onClick={() => onRemoveFromFolder(selectedIds)}
                    >
                      <Trash2 size={18} />
                      {t.removeFromPlaylist}
                    </button>
                  )}

                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={onClearSelection}
                  >
                    {formatMsg(t.clearSelectionCount, { count: selectedIds.length })}
                  </button>
                </>
              )}
            </div>
          )}
        </div>
      )}

      <div
        className={`track-list ${draggingId ? 'is-dragging-list' : ''}`}
        onPointerMove={(e) => {
          if (e.pointerType === 'touch' || !canReorder || !draggingId) return;
          reorderAtClientY(draggingId, e.clientY);
        }}
        onPointerUp={(e) => {
          if (e.pointerType !== 'touch') setDraggingId(null);
        }}
        onPointerCancel={(e) => {
          if (e.pointerType !== 'touch') setDraggingId(null);
        }}
      >
        {filteredTracks.length === 0 ? (
          <div
            style={{
              margin: '40px auto',
              maxWidth: '480px',
              textAlign: 'center',
              padding: '32px 24px',
              background: 'var(--bg-secondary)',
              borderRadius: '18px',
              border: '1px dashed var(--border-strong)',
            }}
          >
            <Music size={48} color="var(--accent)" style={{ marginBottom: '12px' }} />
            <h3 style={{ margin: '0 0 8px', fontSize: '1.35rem' }}>
              {tracks.length === 0 ? t.emptyLibraryTitle : t.emptySearchTitle}
            </h3>
            <p style={{ margin: 0, color: 'var(--text-secondary)', lineHeight: 1.6 }}>
              {tracks.length === 0
                ? isFolderView
                  ? t.emptyFolderDesc
                  : t.emptyLibraryDesc
                : t.emptySearchDesc}
            </p>
          </div>
        ) : (
          filteredTracks.map((track, index) => {
            const isCurrent = track.id === currentTrackId;
            const isAvailable = runtimeFiles.has(track.id);
            const selectionOrder = selectedOrderMap.get(track.id);
            const isSelected = selectionOrder !== undefined;
            const displayTitle = track.customTitle ?? track.parsedTitle;
            const volPct = Math.round(track.volumeGain * 100);
            const isDragging = draggingId === track.id;

            return (
              <div
                key={track.id}
                ref={(el) => {
                  if (el) rowRefs.current.set(track.id, el);
                  else rowRefs.current.delete(track.id);
                }}
                className={`track-row ${isCurrent ? 'playing' : ''} ${
                  !isAvailable ? 'unavailable' : ''
                } ${isDragging ? 'drag-over' : ''}`}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  {canReorder && (
                    <DragHandle
                      trackId={track.id}
                      title={t.dragReorderTitle}
                      onStartDrag={setDraggingId}
                    />
                  )}

                  <button
                    type="button"
                    className="btn-ghost"
                    style={{
                      padding: '6px',
                      borderRadius: '8px',
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '4px',
                    }}
                    onClick={() => onToggleSelect(track.id)}
                    aria-label={displayTitle}
                  >
                    {isSelected ? (
                      <>
                        <CheckSquare size={22} color="var(--accent)" />
                        <span
                          style={{
                            fontSize: '0.8rem',
                            fontWeight: 800,
                            color: 'var(--accent)',
                            minWidth: '18px',
                          }}
                        >
                          #{selectionOrder}
                        </span>
                      </>
                    ) : (
                      <Square size={22} color="var(--text-muted)" />
                    )}
                  </button>

                  <button
                    type="button"
                    className={`btn btn-icon ${isCurrent ? 'btn-primary' : 'btn-secondary'}`}
                    onClick={() => onPlayTrack(track)}
                    disabled={!isAvailable}
                    title={isAvailable ? t.playPauseTitle : t.needReauthHint}
                  >
                    {isCurrent && isPlaying ? <Pause size={20} /> : <Play size={20} />}
                  </button>
                </div>

                <div className="track-info">
                  <div
                    className="track-title"
                    onClick={() => isAvailable && onPlayTrack(track)}
                    style={{ cursor: isAvailable ? 'pointer' : 'default' }}
                  >
                    {displayTitle}
                  </div>
                  <div className="track-sub">
                    <span>{formatDuration(track.duration)}</span>
                    <span>•</span>
                    <span
                      style={{
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        whiteSpace: 'nowrap',
                        maxWidth: '100%',
                      }}
                      title={track.relativePath || track.originalName}
                    >
                      {track.customTitle ? `${t.originalNamePrefix}${track.originalName}` : track.relativePath}
                    </span>
                    {track.analyzed && track.loudnessDb !== null && (
                      <>
                        <span>•</span>
                        <span style={{ color: 'var(--success)' }}>
                          {formatMsg(t.loudnessBadge, { db: track.loudnessDb.toFixed(1) })}
                        </span>
                      </>
                    )}
                    {!isAvailable && (
                      <span style={{ color: 'var(--warning)', fontWeight: 700 }}>
                        {t.needReauthHint}
                      </span>
                    )}
                  </div>
                </div>

                <div className="track-controls">
                  {/* Single Track Independent Volume Control */}
                  <div className="track-volume-group" title={t.trackVolumeTitle}>
                    <button
                      type="button"
                      className="btn-ghost"
                      style={{ padding: '4px', borderRadius: '6px' }}
                      onClick={() => onToggleTrackMute(track.id)}
                      aria-label={t.muteLabel}
                    >
                      {track.muted || track.volumeGain === 0 ? (
                        <VolumeX size={18} color="var(--danger)" />
                      ) : (
                        <Volume2 size={18} color="var(--accent)" />
                      )}
                    </button>
                    <input
                      type="range"
                      min={0}
                      max={200}
                      step={1}
                      value={track.muted ? 0 : volPct}
                      onChange={(e) =>
                        onTrackVolumeChange(track.id, Number(e.target.value) / 100)
                      }
                      style={{ width: '96px' }}
                      aria-label={displayTitle}
                    />
                    <span
                      style={{
                        minWidth: '46px',
                        textAlign: 'right',
                        fontSize: '0.9rem',
                        fontWeight: 700,
                        fontVariantNumeric: 'tabular-nums',
                      }}
                    >
                      {track.muted ? t.mutedText : `${volPct}%`}
                    </span>
                    <button
                      type="button"
                      className="btn-ghost"
                      style={{ padding: '4px', borderRadius: '6px' }}
                      onClick={() => onResetTrackVolume(track.id)}
                      title={t.reset100Title}
                    >
                      <RotateCcw size={15} />
                    </button>
                  </div>

                  <button
                    type="button"
                    className={`btn btn-sm ${
                      isEqModified(track.eqBands, track.eqEnabled ?? true)
                        ? 'btn-primary'
                        : 'btn-secondary'
                    }`}
                    style={{ minHeight: '34px', padding: '4px 10px' }}
                    onClick={() => onOpenTrackEq(track)}
                    title={t.eqModalTitle}
                  >
                    <Sliders size={15} />
                    {t.eqBtn}
                  </button>

                    {isSelected && (
                      <>
                        <button
                          type="button"
                          className="btn btn-primary btn-sm"
                          onClick={() => onAddToPlayQueue([track.id])}
                          title={t.addToQueueBtn}
                        >
                          <ListPlus size={16} />
                          {playQueueSet.has(track.id) ? t.inQueueBtn : t.addToQueueBtn}
                        </button>

                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          onClick={() => onRenameTrack(track)}
                          title={t.renameBtn}
                        >
                          <Pencil size={16} />
                          {t.renameBtn}
                        </button>

                        {!isFolderView && (
                          <button
                            type="button"
                            className="btn btn-secondary btn-sm"
                            onClick={() => onOpenAssignModal([track.id])}
                            title={t.assignBtn}
                          >
                            <FolderInput size={16} />
                            {t.assignBtn}
                          </button>
                        )}

                        {canReorder && isFolderView && (
                          <div style={{ display: 'inline-flex', gap: '4px' }}>
                            <button
                              type="button"
                              className="btn btn-secondary btn-sm"
                              style={{ padding: '6px 8px' }}
                              disabled={index === 0}
                              onClick={() => onMoveTrackInFolder(track.id, 'up')}
                              title={t.moveUpTitle}
                              aria-label={t.moveUpTitle}
                            >
                              <ArrowUp size={16} />
                            </button>
                            <button
                              type="button"
                              className="btn btn-secondary btn-sm"
                              style={{ padding: '6px 8px' }}
                              disabled={index === filteredTracks.length - 1}
                              onClick={() => onMoveTrackInFolder(track.id, 'down')}
                              title={t.moveDownTitle}
                              aria-label={t.moveDownTitle}
                            >
                              <ArrowDown size={16} />
                            </button>
                          </div>
                        )}

                        {isFolderView && (
                          <button
                            type="button"
                            className="btn btn-danger btn-sm"
                            onClick={() => onRemoveFromFolder([track.id])}
                            title={t.removeBtn}
                          >
                            <Trash2 size={16} />
                            {t.removeBtn}
                          </button>
                        )}
                      </>
                    )}
                </div>
              </div>
            );
          })
        )}
      </div>
    </>
  );
};
