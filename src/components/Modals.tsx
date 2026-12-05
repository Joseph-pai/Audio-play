import React, { useEffect, useRef, useState } from 'react';
import { Check, CheckSquare, Folder, GripVertical, ListMusic, Play, PlusSquare, RotateCcw, Share, Smartphone, Square, Trash2, X } from 'lucide-react';
import type { PlaylistFolder, Track } from '../types';

interface FolderModalProps {
  isOpen: boolean;
  mode: 'create' | 'rename';
  initialName: string;
  initialParentId: string | null;
  folders: PlaylistFolder[];
  editingFolderId?: string;
  onClose: () => void;
  onSubmit: (name: string, parentId: string | null) => void;
}

export const FolderModal: React.FC<FolderModalProps> = ({
  isOpen,
  mode,
  initialName,
  initialParentId,
  folders,
  editingFolderId,
  onClose,
  onSubmit,
}) => {
  const [name, setName] = useState(initialName);
  const [parentId, setParentId] = useState<string | null>(initialParentId);

  useEffect(() => {
    setName(initialName);
    setParentId(initialParentId);
  }, [initialName, initialParentId, isOpen]);

  if (!isOpen) return null;

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card" onClick={(e) => e.stopPropagation()}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <h2 style={{ margin: 0, fontSize: '1.35rem' }}>
            {mode === 'create' ? '新增歌單文件夾' : '重新命名歌單文件夾'}
          </h2>
          <button type="button" className="btn btn-ghost btn-sm" onClick={onClose}>
            <X size={20} />
          </button>
        </div>

        <label style={{ display: 'flex', flexDirection: 'column', gap: '8px', fontWeight: 600 }}>
          <span>歌單文件夾名稱</span>
          <input
            className="text-input"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="例如：開車歌單、運動歌單、古典樂"
            autoFocus
          />
        </label>

        {mode === 'create' && (
          <label style={{ display: 'flex', flexDirection: 'column', gap: '8px', fontWeight: 600 }}>
            <span>上層分類（選填，支援巢狀結構）</span>
            <select
              className="text-input"
              value={parentId ?? ''}
              onChange={(e) => setParentId(e.target.value || null)}
            >
              <option value="">（最上層歌單）</option>
              {folders
                .filter((f) => f.id !== editingFolderId)
                .map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.name}
                  </option>
                ))}
            </select>
          </label>
        )}

        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', marginTop: '6px' }}>
          <button type="button" className="btn btn-secondary" onClick={onClose}>
            取消
          </button>
          <button
            type="button"
            className="btn btn-primary"
            disabled={!name.trim()}
            onClick={() => onSubmit(name.trim(), parentId)}
          >
            <Check size={18} />
            儲存
          </button>
        </div>
      </div>
    </div>
  );
};

interface RenameTrackModalProps {
  track: Track | null;
  onClose: () => void;
  onSave: (trackId: string, customTitle: string | null) => void;
}

export const RenameTrackModal: React.FC<RenameTrackModalProps> = ({
  track,
  onClose,
  onSave,
}) => {
  const [title, setTitle] = useState('');

  useEffect(() => {
    if (track) {
      setTitle(track.customTitle ?? track.parsedTitle);
    }
  }, [track]);

  if (!track) return null;

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card" onClick={(e) => e.stopPropagation()}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <h2 style={{ margin: 0, fontSize: '1.35rem' }}>編輯顯示歌名</h2>
          <button type="button" className="btn btn-ghost btn-sm" onClick={onClose}>
            <X size={20} />
          </button>
        </div>

        <div style={{ fontSize: '0.95rem', color: 'var(--text-muted)' }}>
          原始實體檔名：{track.originalName}（修改僅影響 App 內顯示與搜尋，不會改動硬碟檔案）
        </div>

        <input
          className="text-input"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="輸入自訂歌名"
          autoFocus
        />

        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: '10px',
            flexWrap: 'wrap',
          }}
        >
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => {
              onSave(track.id, null);
              onClose();
            }}
          >
            <RotateCcw size={16} />
            一鍵還原為原始檔名
          </button>

          <div style={{ display: 'flex', gap: '10px' }}>
            <button type="button" className="btn btn-secondary" onClick={onClose}>
              取消
            </button>
            <button
              type="button"
              className="btn btn-primary"
              disabled={!title.trim()}
              onClick={() => {
                const trimmed = title.trim();
                onSave(track.id, trimmed === track.parsedTitle ? null : trimmed);
                onClose();
              }}
            >
              <Check size={18} />
              確定修改
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

interface AssignFoldersModalProps {
  isOpen: boolean;
  trackIds: string[];
  folders: PlaylistFolder[];
  onClose: () => void;
  onApply: (trackIds: string[], selectedFolderIds: string[]) => void;
}

export const AssignFoldersModal: React.FC<AssignFoldersModalProps> = ({
  isOpen,
  trackIds,
  folders,
  onClose,
  onApply,
}) => {
  const [checkedIds, setCheckedIds] = useState<Set<string>>(new Set());

  useEffect(() => {
    if (!isOpen) return;
    if (trackIds.length === 1) {
      const tid = trackIds[0];
      const initial = new Set(
        folders.filter((f) => f.trackIds.includes(tid)).map((f) => f.id)
      );
      setCheckedIds(initial);
    } else {
      setCheckedIds(new Set());
    }
  }, [isOpen, trackIds, folders]);

  if (!isOpen) return null;

  const toggle = (fid: string) => {
    setCheckedIds((prev) => {
      const next = new Set(prev);
      if (next.has(fid)) next.delete(fid);
      else next.add(fid);
      return next;
    });
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card" onClick={(e) => e.stopPropagation()}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <h2 style={{ margin: 0, fontSize: '1.35rem' }}>
            歸類至歌單文件夾（已選 {trackIds.length} 首）
          </h2>
          <button type="button" className="btn btn-ghost btn-sm" onClick={onClose}>
            <X size={20} />
          </button>
        </div>

        <p style={{ margin: 0, color: 'var(--text-secondary)', fontSize: '0.95rem' }}>
          一首歌曲可同時屬於多個歌單文件夾。勾選欲歸類的目標歌單：
        </p>

        {folders.length === 0 ? (
          <div style={{ padding: '16px', color: 'var(--text-muted)' }}>
            尚未建立任何歌單文件夾，請先於左側邊欄新增歌單。
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            {folders.map((folder) => {
              const checked = checkedIds.has(folder.id);
              return (
                <button
                  key={folder.id}
                  type="button"
                  onClick={() => toggle(folder.id)}
                  className={`folder-item ${checked ? 'active' : ''}`}
                  style={{ border: '1px solid var(--border-subtle)' }}
                >
                  <span style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                    <Folder size={18} />
                    <span>{folder.name}</span>
                  </span>
                  <span style={{ fontWeight: 700, fontSize: '0.92rem' }}>
                    {checked ? '✓ 已選取' : '點擊加入'}
                  </span>
                </button>
              );
            })}
          </div>
        )}

        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', marginTop: '6px' }}>
          <button type="button" className="btn btn-secondary" onClick={onClose}>
            取消
          </button>
          <button
            type="button"
            className="btn btn-primary"
            disabled={folders.length === 0}
            onClick={() => {
              onApply(trackIds, Array.from(checkedIds));
              onClose();
            }}
          >
            <Check size={18} />
            套用歸類
          </button>
        </div>
      </div>
    </div>
  );
};

export type InstallPlatform = 'ios' | 'android' | 'desktop';

interface InstallGuideModalProps {
  isOpen: boolean;
  platform: InstallPlatform;
  onClose: () => void;
}

export const InstallGuideModal: React.FC<InstallGuideModalProps> = ({
  isOpen,
  platform,
  onClose,
}) => {
  if (!isOpen) return null;

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card" onClick={(e) => e.stopPropagation()}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <h2 style={{ margin: 0, fontSize: '1.35rem', display: 'flex', alignItems: 'center', gap: '10px' }}>
            <Smartphone size={22} color="var(--accent)" />
            安裝 Audio Play 到裝置桌面
          </h2>
          <button type="button" className="btn btn-ghost btn-sm" onClick={onClose}>
            <X size={20} />
          </button>
        </div>

        {platform === 'ios' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', lineHeight: 1.65 }}>
            <p style={{ margin: 0, color: 'var(--text-secondary)' }}>
              iPhone / iPad 的 Safari 不提供網頁一鍵彈窗安裝，請依以下 3 步驟加入主畫面即可像原生 App 一樣全螢幕開啟：
            </p>
            <div
              style={{
                padding: '14px',
                borderRadius: '12px',
                background: 'var(--bg-primary)',
                border: '1px solid var(--border-subtle)',
                display: 'flex',
                flexDirection: 'column',
                gap: '10px',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <Share size={20} color="var(--accent)" />
                <span>1. 點擊 Safari 下方（或右上角）的「分享」圖示</span>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <PlusSquare size={20} color="var(--accent)" />
                <span>2. 向下滑動並選擇「加入主畫面 (Add to Home Screen)」</span>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <Check size={20} color="var(--success)" />
                <span>3. 點擊右上角「新增」即可在主畫面啟動 App</span>
              </div>
            </div>
          </div>
        )}

        {platform === 'android' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', lineHeight: 1.65 }}>
            <p style={{ margin: 0, color: 'var(--text-secondary)' }}>
              Android 手機支援標準 PWA 本地安裝（需透過 HTTPS 網址，例如 Netlify 部署後的網址）：
            </p>
            <div
              style={{
                padding: '14px',
                borderRadius: '12px',
                background: 'var(--bg-primary)',
                border: '1px solid var(--border-subtle)',
                display: 'flex',
                flexDirection: 'column',
                gap: '8px',
              }}
            >
              <div>1. 使用 <strong>Chrome</strong> 或 <strong>Edge</strong> 開啟本網站</div>
              <div>2. 點擊瀏覽器右上角「⋮」選單 →「<strong>安裝應用程式</strong>」或「加到主畫面」</div>
              <div>3. 若使用 LINE / 微信內建瀏覽器開啟，請先選擇「以預設瀏覽器 (Chrome) 開啟」</div>
            </div>
          </div>
        )}

        {platform === 'desktop' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', lineHeight: 1.65 }}>
            <p style={{ margin: 0, color: 'var(--text-secondary)' }}>
              Windows / Mac 桌面端支援直接安裝為獨立視窗應用程式（需透過 HTTPS 或 localhost）：
            </p>
            <div
              style={{
                padding: '14px',
                borderRadius: '12px',
                background: 'var(--bg-primary)',
                border: '1px solid var(--border-subtle)',
                display: 'flex',
                flexDirection: 'column',
                gap: '8px',
              }}
            >
              <div>1. 使用 <strong>Chrome</strong> 或 <strong>Microsoft Edge</strong> 開啟本網站</div>
              <div>2. 點擊網址列右側的「安裝圖示」或選單 →「<strong>將網站安裝為應用程式</strong>」</div>
            </div>
          </div>
        )}

        <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
          <button type="button" className="btn btn-primary" onClick={onClose}>
            我知道了
          </button>
        </div>
      </div>
    </div>
  );
};

interface ImportAsPlaylistModalProps {
  isOpen: boolean;
  defaultName: string;
  folders: PlaylistFolder[];
  activeFolderId: string | null;
  trackCount: number;
  onClose: () => void;
  onSave: (selectedFolderIds: string[], newPlaylistName: string) => void;
}

export const ImportAsPlaylistModal: React.FC<ImportAsPlaylistModalProps> = ({
  isOpen,
  defaultName,
  folders,
  activeFolderId,
  trackCount,
  onClose,
  onSave,
}) => {
  const [name, setName] = useState(defaultName);
  const [selectedFolderIds, setSelectedFolderIds] = useState<Set<string>>(new Set());

  useEffect(() => {
    if (!isOpen) return;
    setName(defaultName);
    setSelectedFolderIds(activeFolderId ? new Set([activeFolderId]) : new Set());
  }, [defaultName, activeFolderId, isOpen]);

  if (!isOpen) return null;

  const toggleFolder = (fid: string) => {
    setSelectedFolderIds((prev) => {
      const next = new Set(prev);
      if (next.has(fid)) next.delete(fid);
      else next.add(fid);
      return next;
    });
  };

  const canSave = selectedFolderIds.size > 0 || name.trim().length > 0;

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card" onClick={(e) => e.stopPropagation()}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <h2 style={{ margin: 0, fontSize: '1.35rem', display: 'flex', alignItems: 'center', gap: '10px' }}>
            <Folder size={22} color="var(--accent)" />
            匯入歌單選項
          </h2>
          <button type="button" className="btn btn-ghost btn-sm" onClick={onClose}>
            <X size={20} />
          </button>
        </div>

        <p style={{ margin: 0, color: 'var(--text-secondary)', lineHeight: 1.6 }}>
          已匯入 <strong>{trackCount}</strong> 首音頻檔案至全部本地曲庫。請點擊選擇現有歌單，或輸入新歌單名稱保存：
        </p>

        {folders.length > 0 && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            <span style={{ fontWeight: 700, fontSize: '0.95rem' }}>
              選擇現有歌單（可複選）：
            </span>
            <div
              style={{
                display: 'flex',
                flexDirection: 'column',
                gap: '6px',
                maxHeight: '200px',
                overflowY: 'auto',
              }}
            >
              {folders.map((folder) => {
                const checked = selectedFolderIds.has(folder.id);
                const isCurrent = folder.id === activeFolderId;
                return (
                  <button
                    key={folder.id}
                    type="button"
                    onClick={() => toggleFolder(folder.id)}
                    className={`folder-item ${checked ? 'active' : ''}`}
                    style={{ border: '1px solid var(--border-subtle)', minHeight: '44px' }}
                  >
                    <span style={{ display: 'flex', alignItems: 'center', gap: '10px', minWidth: 0 }}>
                      {checked ? (
                        <CheckSquare size={20} color="var(--accent)" style={{ flexShrink: 0 }} />
                      ) : (
                        <Square size={20} color="var(--text-muted)" style={{ flexShrink: 0 }} />
                      )}
                      <Folder size={18} style={{ flexShrink: 0 }} />
                      <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {folder.name}
                        {isCurrent ? '（目前）' : ''}
                      </span>
                    </span>
                    <span style={{ fontWeight: 700, fontSize: '0.88rem', flexShrink: 0 }}>
                      {checked ? '✓ 已勾選' : `${folder.trackIds.length} 首`}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        <label style={{ display: 'flex', flexDirection: 'column', gap: '8px', fontWeight: 600 }}>
          <span>{folders.length > 0 ? '或新建歌單名稱：' : '新建歌單名稱：'}</span>
          <input
            className="text-input"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="輸入歌單名稱（例如：開車歌單、最愛單曲）"
          />
        </label>

        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', flexWrap: 'wrap' }}>
          <button type="button" className="btn btn-secondary" onClick={onClose}>
            僅保留於全部曲庫
          </button>
          <button
            type="button"
            className="btn btn-primary"
            disabled={!canSave}
            onClick={() => {
              onSave(Array.from(selectedFolderIds), name.trim());
              onClose();
            }}
          >
            <Check size={18} />
            確認保存
            {selectedFolderIds.size > 0 ? ` (${selectedFolderIds.size})` : ''}
          </button>
        </div>
      </div>
    </div>
  );
};

interface ClearLibraryConfirmModalProps {
  isOpen: boolean;
  libraryCount: number;
  onClose: () => void;
  onConfirm: () => void;
}

export const ClearLibraryConfirmModal: React.FC<ClearLibraryConfirmModalProps> = ({
  isOpen,
  libraryCount,
  onClose,
  onConfirm,
}) => {
  if (!isOpen) return null;

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card" onClick={(e) => e.stopPropagation()}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <h2 style={{ margin: 0, fontSize: '1.35rem', display: 'flex', alignItems: 'center', gap: '10px', color: 'var(--danger)' }}>
            <Trash2 size={22} />
            清除全部本地曲庫？
          </h2>
          <button type="button" className="btn btn-ghost btn-sm" onClick={onClose}>
            <X size={20} />
          </button>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', color: 'var(--text-secondary)', lineHeight: 1.6 }}>
          <p style={{ margin: 0 }}>
            確定要清除「全部本地曲庫」目前的 <strong>{libraryCount}</strong> 首歌曲清單嗎？
          </p>
          <div
            style={{
              padding: '12px 14px',
              borderRadius: '12px',
              background: 'var(--bg-primary)',
              border: '1px solid var(--border-subtle)',
              fontSize: '0.95rem',
            }}
          >
            <div>• 僅將「全部本地曲庫」清單歸零</div>
            <div>• <strong>不會</strong>刪除您電腦或手機上的實體音樂檔案</div>
            <div>• <strong>不會</strong>刪除任何自建歌單及歌單內的歌曲</div>
          </div>
        </div>

        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', flexWrap: 'wrap' }}>
          <button type="button" className="btn btn-secondary" onClick={onClose}>
            取消
          </button>
          <button
            type="button"
            className="btn btn-danger"
            onClick={() => {
              onConfirm();
              onClose();
            }}
          >
            <Trash2 size={18} />
            確定清除曲庫
          </button>
        </div>
      </div>
    </div>
  );
};

interface PlayQueueModalProps {
  isOpen: boolean;
  queueTracks: Track[];
  currentTrackId: string | null;
  onClose: () => void;
  onPlayTrack: (track: Track) => void;
  onReorderTrack: (fromTrackId: string, toTrackId: string) => void;
  onRemoveTrack: (trackId: string) => void;
  onClearQueue: () => void;
}

function formatQueueDuration(sec: number | null): string {
  if (!sec || !Number.isFinite(sec)) return '--:--';
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${s.toString().padStart(2, '0')}`;
}

export const PlayQueueModal: React.FC<PlayQueueModalProps> = ({
  isOpen,
  queueTracks,
  currentTrackId,
  onClose,
  onPlayTrack,
  onReorderTrack,
  onRemoveTrack,
  onClearQueue,
}) => {
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const rowRefs = useRef<Map<string, HTMLDivElement>>(new Map());

  if (!isOpen) return null;

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!draggingId) return;
    const y = e.clientY;
    for (const track of queueTracks) {
      if (track.id === draggingId) continue;
      const el = rowRefs.current.get(track.id);
      if (!el) continue;
      const rect = el.getBoundingClientRect();
      if (y >= rect.top && y <= rect.bottom) {
        onReorderTrack(draggingId, track.id);
        break;
      }
    }
  };

  const stopDragging = () => {
    setDraggingId(null);
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        className="modal-card"
        onClick={(e) => e.stopPropagation()}
        style={{ maxWidth: '560px', padding: '18px' }}
      >
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: '10px',
            paddingBottom: '12px',
            borderBottom: '1px solid var(--border-subtle)',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', minWidth: 0 }}>
            <ListMusic size={22} color="var(--accent)" style={{ flexShrink: 0 }} />
            <h2 style={{ margin: 0, fontSize: '1.25rem', whiteSpace: 'nowrap' }}>
              目前播放清單
            </h2>
            <span className="folder-meta-badge">{queueTracks.length} 首</span>
          </div>

          <div style={{ display: 'flex', gap: '6px', alignItems: 'center', flexShrink: 0 }}>
            {queueTracks.length > 0 && (
              <button
                type="button"
                className="btn btn-danger btn-sm"
                onClick={onClearQueue}
              >
                <Trash2 size={15} />
                清空
              </button>
            )}
            <button type="button" className="btn btn-ghost btn-sm" onClick={onClose} aria-label="關閉">
              <X size={20} />
            </button>
          </div>
        </div>

        {queueTracks.length === 0 ? (
          <p style={{ margin: '8px 0', color: 'var(--text-secondary)', lineHeight: 1.6 }}>
            播放清單目前為空。請在歌曲列點擊勾選框後按「加入播放清單」，播放器將依序播放清單中的歌曲。
          </p>
        ) : (
          <>
            <div style={{ fontSize: '0.88rem', color: 'var(--text-muted)' }}>
              按住左側拖曳把手上下滑動即可調整播放順序，點擊歌名立即播放。
            </div>

            <div
              onPointerMove={handlePointerMove}
              onPointerUp={stopDragging}
              onPointerCancel={stopDragging}
              style={{
                display: 'flex',
                flexDirection: 'column',
                gap: '8px',
                maxHeight: '56dvh',
                overflowY: 'auto',
                paddingRight: '2px',
              }}
            >
              {queueTracks.map((track, idx) => {
                const title = track.customTitle ?? track.parsedTitle;
                const isCurrent = track.id === currentTrackId;
                const isDragging = track.id === draggingId;

                return (
                  <div
                    key={track.id}
                    ref={(el) => {
                      if (el) rowRefs.current.set(track.id, el);
                      else rowRefs.current.delete(track.id);
                    }}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: '10px',
                      padding: '10px 12px',
                      borderRadius: '12px',
                      background: isDragging
                        ? 'var(--bg-hover)'
                        : isCurrent
                          ? 'rgba(56, 189, 248, 0.14)'
                          : 'var(--bg-primary)',
                      border: `1px solid ${
                        isDragging
                          ? 'var(--accent-pink)'
                          : isCurrent
                            ? 'var(--accent)'
                            : 'var(--border-subtle)'
                      }`,
                      boxShadow: isDragging ? '0 8px 20px rgba(0,0,0,0.4)' : 'none',
                      transition: 'background 0.15s ease, border-color 0.15s ease',
                    }}
                  >
                    <div
                      onPointerDown={(e) => {
                        e.currentTarget.setPointerCapture(e.pointerId);
                        setDraggingId(track.id);
                      }}
                      className="drag-handle"
                      style={{ touchAction: 'none', padding: '6px 4px', flexShrink: 0 }}
                      title="按住拖曳調整順序"
                      aria-label="按住拖曳調整順序"
                    >
                      <GripVertical size={20} />
                    </div>

                    <button
                      type="button"
                      onClick={() => onPlayTrack(track)}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: '10px',
                        flex: 1,
                        minWidth: 0,
                        textAlign: 'left',
                      }}
                    >
                      <span
                        style={{
                          fontSize: '0.88rem',
                          fontWeight: 800,
                          color: isCurrent ? 'var(--accent)' : 'var(--text-muted)',
                          minWidth: '24px',
                          flexShrink: 0,
                        }}
                      >
                        {idx + 1}
                      </span>

                      <div style={{ minWidth: 0, flex: 1 }}>
                        <div
                          style={{
                            fontSize: '1rem',
                            fontWeight: 700,
                            color: isCurrent ? 'var(--accent)' : 'var(--text-primary)',
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                            whiteSpace: 'nowrap',
                          }}
                        >
                          {title}
                        </div>
                        <div style={{ fontSize: '0.82rem', color: 'var(--text-muted)', marginTop: '2px' }}>
                          {formatQueueDuration(track.duration)}
                          {isCurrent && ' • 播放中'}
                        </div>
                      </div>

                      {isCurrent && <Play size={16} color="var(--accent)" style={{ flexShrink: 0 }} />}
                    </button>

                    <button
                      type="button"
                      className="btn-ghost"
                      style={{
                        padding: '8px',
                        borderRadius: '8px',
                        color: 'var(--text-muted)',
                        flexShrink: 0,
                      }}
                      onClick={() => onRemoveTrack(track.id)}
                      title="從播放清單移除"
                      aria-label="從播放清單移除"
                    >
                      <X size={18} />
                    </button>
                  </div>
                );
              })}
            </div>
          </>
        )}
      </div>
    </div>
  );
};
