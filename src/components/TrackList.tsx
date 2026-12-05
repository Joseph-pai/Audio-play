import React, { useMemo, useRef, useState } from 'react';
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
  Square,
  Trash2,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type { PlaylistFolder, Track } from '../types';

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
  onSearchChange: (q: string) => void;
  onToggleSelect: (id: string) => void;
  onSelectAll: (visibleIds: string[]) => void;
  onClearSelection: () => void;
  onPlayTrack: (track: Track) => void;
  onRenameTrack: (track: Track) => void;
  onTrackVolumeChange: (trackId: string, volumeGain: number) => void;
  onToggleTrackMute: (trackId: string) => void;
  onResetTrackVolume: (trackId: string) => void;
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

export const TrackList: React.FC<TrackListProps> = ({
  tracks,
  runtimeFiles,
  currentTrackId,
  isPlaying,
  isFolderView,
  searchQuery,
  selectedIds,
  playQueueIds,
  onSearchChange,
  onToggleSelect,
  onSelectAll,
  onClearSelection,
  onPlayTrack,
  onRenameTrack,
  onTrackVolumeChange,
  onToggleTrackMute,
  onResetTrackVolume,
  onOpenAssignModal,
  onRemoveFromFolder,
  onMoveTrackInFolder,
  onReorderTrack,
  onAddToPlayQueue,
}) => {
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

  return (
    <>
      <div className="tracks-toolbar">
        <div className="search-box">
          <Search size={20} color="var(--text-muted)" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="搜尋歌名、原始檔名或路徑..."
            aria-label="搜尋曲目"
          />
        </div>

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
            {allVisibleSelected ? '取消全選' : '全選曲目'}
          </button>

          {selectedIds.length > 0 && (
            <>
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={() => onAddToPlayQueue(selectedIds)}
              >
                <ListPlus size={18} />
                加入播放清單 ({selectedIds.length})
              </button>

              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => onOpenAssignModal(selectedIds)}
              >
                <FolderInput size={18} />
                歸類至歌單 ({selectedIds.length})
              </button>

              {isFolderView && (
                <button
                  type="button"
                  className="btn btn-danger btn-sm"
                  onClick={() => onRemoveFromFolder(selectedIds)}
                >
                  <Trash2 size={18} />
                  從歌單移除
                </button>
              )}

              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={onClearSelection}
              >
                清除勾選 ({selectedIds.length})
              </button>
            </>
          )}
        </div>
      </div>

      <div
        className="track-list"
        onPointerMove={(e) => {
          if (!canReorder || !draggingId) return;
          const y = e.clientY;
          for (const t of filteredTracks) {
            if (t.id === draggingId) continue;
            const el = rowRefs.current.get(t.id);
            if (!el) continue;
            const rect = el.getBoundingClientRect();
            if (y >= rect.top && y <= rect.bottom) {
              onReorderTrack(draggingId, t.id);
              break;
            }
          }
        }}
        onPointerUp={() => setDraggingId(null)}
        onPointerCancel={() => setDraggingId(null)}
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
              {tracks.length === 0 ? '尚未有音樂曲目' : '找不到符合的曲目'}
            </h3>
            <p style={{ margin: 0, color: 'var(--text-secondary)', lineHeight: 1.6 }}>
              {tracks.length === 0
                ? isFolderView
                  ? '此歌單文件夾目前為空，請切換至「全部本地曲庫」勾選歌曲並歸類至此歌單。'
                  : '請點擊右上角「選擇本地資料夾」匯入電腦或手機中的音樂檔案。'
                : '請嘗試更換搜尋關鍵字。'}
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
                    <span
                      className="drag-handle"
                      style={{ touchAction: 'none' }}
                      onPointerDown={(e) => {
                        e.currentTarget.setPointerCapture(e.pointerId);
                        setDraggingId(track.id);
                      }}
                      title="按住拖曳調整排序"
                      aria-label="按住拖曳調整排序"
                    >
                      <GripVertical size={20} />
                    </span>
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
                    aria-label={`選取 ${displayTitle}`}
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
                    title={isAvailable ? '播放 / 暫停' : '請先重新授權或選擇本地資料夾'}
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
                      {track.customTitle ? `原檔名: ${track.originalName}` : track.relativePath}
                    </span>
                    {track.analyzed && track.loudnessDb !== null && (
                      <>
                        <span>•</span>
                        <span style={{ color: 'var(--success)' }}>
                          響度 {track.loudnessDb.toFixed(1)} dBFS
                        </span>
                      </>
                    )}
                    {!isAvailable && (
                      <span style={{ color: 'var(--warning)', fontWeight: 700 }}>
                        需重新授權資料夾
                      </span>
                    )}
                  </div>
                </div>

                <div className="track-controls">
                  {/* Single Track Independent Volume Control */}
                  <div className="track-volume-group" title="單曲獨立音量增益">
                    <button
                      type="button"
                      className="btn-ghost"
                      style={{ padding: '4px', borderRadius: '6px' }}
                      onClick={() => onToggleTrackMute(track.id)}
                      aria-label="單曲靜音"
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
                      aria-label={`${displayTitle} 單曲音量`}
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
                      {track.muted ? '靜音' : `${volPct}%`}
                    </span>
                    <button
                      type="button"
                      className="btn-ghost"
                      style={{ padding: '4px', borderRadius: '6px' }}
                      onClick={() => onResetTrackVolume(track.id)}
                      title="重設為 100%"
                    >
                      <RotateCcw size={15} />
                    </button>
                  </div>

                    {isSelected && (
                      <>
                        <button
                          type="button"
                          className="btn btn-primary btn-sm"
                          onClick={() => onAddToPlayQueue([track.id])}
                          title="加入下方播放器待播清單"
                        >
                          <ListPlus size={16} />
                          {playQueueSet.has(track.id) ? '已在播放清單' : '加入播放清單'}
                        </button>

                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          onClick={() => onRenameTrack(track)}
                          title="編輯顯示歌名"
                        >
                          <Pencil size={16} />
                          改名
                        </button>

                        {!isFolderView && (
                          <button
                            type="button"
                            className="btn btn-secondary btn-sm"
                            onClick={() => onOpenAssignModal([track.id])}
                            title="歸類到歌單文件夾"
                          >
                            <FolderInput size={16} />
                            歸類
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
                              title="上移一位"
                              aria-label="上移一位"
                            >
                              <ArrowUp size={16} />
                            </button>
                            <button
                              type="button"
                              className="btn btn-secondary btn-sm"
                              style={{ padding: '6px 8px' }}
                              disabled={index === filteredTracks.length - 1}
                              onClick={() => onMoveTrackInFolder(track.id, 'down')}
                              title="下移一位"
                              aria-label="下移一位"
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
                            title="從此歌單移除"
                          >
                            <Trash2 size={16} />
                            移出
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
