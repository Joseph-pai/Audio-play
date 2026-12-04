import React, { useEffect, useState } from 'react';
import { Check, Folder, RotateCcw, X } from 'lucide-react';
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
