import React, { useEffect, useState } from 'react';
import { ArrowDown, ArrowUp, Check, Folder, ListMusic, Play, PlusSquare, RotateCcw, Share, Smartphone, Trash2, X } from 'lucide-react';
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
  trackCount: number;
  onClose: () => void;
  onConfirm: (playlistName: string) => void;
}

export const ImportAsPlaylistModal: React.FC<ImportAsPlaylistModalProps> = ({
  isOpen,
  defaultName,
  trackCount,
  onClose,
  onConfirm,
}) => {
  const [name, setName] = useState(defaultName);

  useEffect(() => {
    setName(defaultName);
  }, [defaultName, isOpen]);

  if (!isOpen) return null;

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card" onClick={(e) => e.stopPropagation()}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <h2 style={{ margin: 0, fontSize: '1.35rem', display: 'flex', alignItems: 'center', gap: '10px' }}>
            <Folder size={22} color="var(--accent)" />
            直接匯入為歌單？
          </h2>
          <button type="button" className="btn btn-ghost btn-sm" onClick={onClose}>
            <X size={20} />
          </button>
        </div>

        <p style={{ margin: 0, color: 'var(--text-secondary)', lineHeight: 1.6 }}>
          已從本地資料夾掃描到 <strong>{trackCount}</strong> 首音頻檔案。是否直接匯入為同名歌單（若已存在同名歌單將自動合併），您之後可隨時修改歌單名稱：
        </p>

        <input
          className="text-input"
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="輸入歌單名稱"
        />

        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', flexWrap: 'wrap' }}>
          <button type="button" className="btn btn-secondary" onClick={onClose}>
            僅匯入全部曲庫
          </button>
          <button
            type="button"
            className="btn btn-primary"
            disabled={!name.trim()}
            onClick={() => {
              onConfirm(name.trim());
              onClose();
            }}
          >
            <Check size={18} />
            匯入為歌單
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
  onMoveTrack: (trackId: string, direction: 'up' | 'down') => void;
  onRemoveTrack: (trackId: string) => void;
  onClearQueue: () => void;
}

export const PlayQueueModal: React.FC<PlayQueueModalProps> = ({
  isOpen,
  queueTracks,
  currentTrackId,
  onClose,
  onPlayTrack,
  onMoveTrack,
  onRemoveTrack,
  onClearQueue,
}) => {
  if (!isOpen) return null;

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card" onClick={(e) => e.stopPropagation()} style={{ maxWidth: '580px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '10px' }}>
          <h2 style={{ margin: 0, fontSize: '1.35rem', display: 'flex', alignItems: 'center', gap: '10px' }}>
            <ListMusic size={22} color="var(--accent)" />
            目前播放清單 ({queueTracks.length} 首)
          </h2>
          <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
            {queueTracks.length > 0 && (
              <button
                type="button"
                className="btn btn-danger btn-sm"
                onClick={onClearQueue}
              >
                <Trash2 size={16} />
                清空
              </button>
            )}
            <button type="button" className="btn btn-ghost btn-sm" onClick={onClose}>
              <X size={20} />
            </button>
          </div>
        </div>

        {queueTracks.length === 0 ? (
          <p style={{ margin: 0, color: 'var(--text-secondary)', lineHeight: 1.6 }}>
            播放清單目前為空。您可以在歌曲列點擊勾選框後按「加入播放清單」，播放器將依序播放清單中的歌曲。
          </p>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            {queueTracks.map((track, idx) => {
              const title = track.customTitle ?? track.parsedTitle;
              const isCurrent = track.id === currentTrackId;
              return (
                <div
                  key={track.id}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: '10px',
                    padding: '10px 12px',
                    borderRadius: '10px',
                    background: isCurrent ? 'var(--bg-active)' : 'var(--bg-primary)',
                    border: `1px solid ${isCurrent ? 'var(--accent)' : 'var(--border-subtle)'}`,
                  }}
                >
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
                    <span style={{ color: 'var(--accent)', fontWeight: 800, minWidth: '24px' }}>
                      #{idx + 1}
                    </span>
                    <Play size={16} color={isCurrent ? 'var(--accent)' : 'var(--text-muted)'} />
                    <span
                      style={{
                        fontWeight: 700,
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        whiteSpace: 'nowrap',
                      }}
                    >
                      {title}
                    </span>
                  </button>

                  <div style={{ display: 'flex', alignItems: 'center', gap: '4px', flexShrink: 0 }}>
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      style={{ padding: '4px 8px' }}
                      disabled={idx === 0}
                      onClick={() => onMoveTrack(track.id, 'up')}
                      title="上移"
                    >
                      <ArrowUp size={15} />
                    </button>
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      style={{ padding: '4px 8px' }}
                      disabled={idx === queueTracks.length - 1}
                      onClick={() => onMoveTrack(track.id, 'down')}
                      title="下移"
                    >
                      <ArrowDown size={15} />
                    </button>
                    <button
                      type="button"
                      className="btn btn-danger btn-sm"
                      style={{ padding: '4px 8px' }}
                      onClick={() => onRemoveTrack(track.id)}
                      title="從播放清單移除"
                    >
                      <Trash2 size={15} />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
