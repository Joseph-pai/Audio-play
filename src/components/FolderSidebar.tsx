import React from 'react';
import {
  Folder,
  FolderPlus,
  Library,
  Pencil,
  Trash2,
  X,
} from 'lucide-react';
import { ALL_LIBRARY_ID, type PlaylistFolder } from '../types';

interface FolderSidebarProps {
  folders: PlaylistFolder[];
  selectedFolderId: string;
  totalTrackCount: number;
  isOpen: boolean;
  isCollapsed: boolean;
  onClose: () => void;
  onSelectFolder: (id: string) => void;
  onCreateFolder: (parentId: string | null) => void;
  onRenameFolder: (folder: PlaylistFolder) => void;
  onDeleteFolder: (folder: PlaylistFolder) => void;
}

export const FolderSidebar: React.FC<FolderSidebarProps> = ({
  folders,
  selectedFolderId,
  totalTrackCount,
  isOpen,
  isCollapsed,
  onClose,
  onSelectFolder,
  onCreateFolder,
  onRenameFolder,
  onDeleteFolder,
}) => {
  const renderTree = (parentId: string | null, depth = 0): React.ReactNode => {
    const children = folders
      .filter((f) => f.parentId === parentId)
      .sort((a, b) => a.name.localeCompare(b.name, 'zh-Hant'));

    return children.map((folder) => {
      const isActive = selectedFolderId === folder.id;
      return (
        <div key={folder.id} style={{ marginTop: '4px' }}>
          <div
            className={`folder-item ${isActive ? 'active' : ''}`}
            style={{ paddingLeft: `${12 + depth * 18}px` }}
          >
            <button
              type="button"
              onClick={() => {
                onSelectFolder(folder.id);
                onClose();
              }}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '10px',
                flex: 1,
                minWidth: 0,
                textAlign: 'left',
              }}
            >
              <Folder size={20} style={{ flexShrink: 0 }} />
              <span
                style={{
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  whiteSpace: 'nowrap',
                }}
              >
                {folder.name}
              </span>
            </button>

            <div style={{ display: 'flex', alignItems: 'center', gap: '4px', flexShrink: 0 }}>
              <span className="folder-meta-badge">{folder.trackIds.length}</span>
              <button
                type="button"
                className="btn-ghost"
                style={{ padding: '6px', borderRadius: '8px' }}
                title="新增子歌單文件夾"
                onClick={(e) => {
                  e.stopPropagation();
                  onCreateFolder(folder.id);
                }}
              >
                <FolderPlus size={16} />
              </button>
              <button
                type="button"
                className="btn-ghost"
                style={{ padding: '6px', borderRadius: '8px' }}
                title="重新命名"
                onClick={(e) => {
                  e.stopPropagation();
                  onRenameFolder(folder);
                }}
              >
                <Pencil size={16} />
              </button>
              <button
                type="button"
                className="btn-ghost"
                style={{ padding: '6px', borderRadius: '8px', color: 'var(--danger)' }}
                title="刪除歌單文件夾"
                onClick={(e) => {
                  e.stopPropagation();
                  onDeleteFolder(folder);
                }}
              >
                <Trash2 size={16} />
              </button>
            </div>
          </div>
          {renderTree(folder.id, depth + 1)}
        </div>
      );
    });
  };

  return (
    <aside className={`sidebar ${isOpen ? 'open' : ''} ${isCollapsed ? 'collapsed' : ''}`}>
      <div
        className="sidebar-section"
        style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}
      >
        <span style={{ fontSize: '1.1rem', fontWeight: 800 }}>歌單文件夾</span>
        <div style={{ display: 'flex', gap: '6px' }}>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => onCreateFolder(null)}
          >
            <FolderPlus size={18} />
            新增歌單
          </button>
          <button
            type="button"
            className="btn btn-ghost btn-sm mobile-only"
            onClick={onClose}
            aria-label="關閉側邊欄"
          >
            <X size={20} />
          </button>
        </div>
      </div>

      <div className="sidebar-scroll">
        <button
          type="button"
          className={`folder-item ${selectedFolderId === ALL_LIBRARY_ID ? 'active' : ''}`}
          onClick={() => {
            onSelectFolder(ALL_LIBRARY_ID);
            onClose();
          }}
        >
          <span style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <Library size={20} />
            <span>全部本地曲庫</span>
          </span>
          <span className="folder-meta-badge">{totalTrackCount}</span>
        </button>

        <div style={{ marginTop: '10px' }}>{renderTree(null, 0)}</div>

        {folders.length === 0 && (
          <p
            style={{
              marginTop: '18px',
              padding: '12px',
              borderRadius: '12px',
              background: 'rgba(148, 163, 184, 0.08)',
              color: 'var(--text-muted)',
              fontSize: '0.95rem',
              lineHeight: 1.5,
            }}
          >
            尚未建立虛擬歌單文件夾。點擊上方「新增歌單」即可建立如「開車歌單」、「運動歌單」等分類。
          </p>
        )}
      </div>
    </aside>
  );
};
