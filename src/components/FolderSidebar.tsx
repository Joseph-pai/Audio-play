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
import { useI18n } from '../i18n';

interface FolderSidebarProps {
  folders: PlaylistFolder[];
  selectedFolderId: string;
  totalTrackCount: number;
  isOpen: boolean;
  isCollapsed: boolean;
  embedded?: boolean;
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
  embedded = false,
  onClose,
  onSelectFolder,
  onCreateFolder,
  onRenameFolder,
  onDeleteFolder,
}) => {
  const { t } = useI18n();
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
            style={{
              paddingLeft: `${12 + depth * 18}px`,
              flexDirection: 'column',
              alignItems: 'stretch',
              gap: '6px',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}>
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
                    overflowWrap: 'anywhere',
                    lineHeight: 1.3,
                  }}
                >
                  {folder.name}
                </span>
              </button>
              <span className="folder-meta-badge" style={{ flexShrink: 0 }}>
                {folder.trackIds.length}
              </span>
            </div>

            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'flex-end',
                gap: '4px',
              }}
            >
              <button
                type="button"
                className="btn-ghost"
                style={{ padding: '4px 8px', borderRadius: '8px', fontSize: '0.82rem', display: 'inline-flex', alignItems: 'center', gap: '4px' }}
                title={t.addSubfolderTitle}
                onClick={(e) => {
                  e.stopPropagation();
                  onCreateFolder(folder.id);
                }}
              >
                <FolderPlus size={15} />
              </button>
              <button
                type="button"
                className="btn-ghost"
                style={{ padding: '4px 8px', borderRadius: '8px', fontSize: '0.82rem', display: 'inline-flex', alignItems: 'center', gap: '4px' }}
                title={t.renameTitle}
                onClick={(e) => {
                  e.stopPropagation();
                  onRenameFolder(folder);
                }}
              >
                <Pencil size={15} />
              </button>
              <button
                type="button"
                className="btn-ghost"
                style={{ padding: '4px 8px', borderRadius: '8px', color: 'var(--danger)', fontSize: '0.82rem', display: 'inline-flex', alignItems: 'center', gap: '4px' }}
                title={t.deleteFolderTitle}
                onClick={(e) => {
                  e.stopPropagation();
                  onDeleteFolder(folder);
                }}
              >
                <Trash2 size={15} />
              </button>
            </div>
          </div>
          {renderTree(folder.id, depth + 1)}
        </div>
      );
    });
  };

  return (
    <aside
      className={
        embedded
          ? 'folder-panel-embedded'
          : `sidebar ${isOpen ? 'open' : ''} ${isCollapsed ? 'collapsed' : ''}`
      }
    >
      <div
        className="sidebar-section"
        style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}
      >
        <span style={{ fontSize: '1.1rem', fontWeight: 800 }}>{t.playlistFolders}</span>
        <div style={{ display: 'flex', gap: '6px' }}>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => onCreateFolder(null)}
          >
            <FolderPlus size={18} />
            {t.newPlaylist}
          </button>
          {!embedded && (
            <button
              type="button"
              className="btn btn-ghost btn-sm mobile-only"
              onClick={onClose}
              aria-label={t.closeSidebar}
            >
              <X size={20} />
            </button>
          )}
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
            <span>{t.allLibrary}</span>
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
            {t.emptySidebarHint}
          </p>
        )}
      </div>
    </aside>
  );
};
