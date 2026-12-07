import React, { useEffect, useRef, useState } from 'react';
import { Check, CheckSquare, Clock, Folder, GripVertical, ListMusic, Play, PlusSquare, RotateCcw, Share, Sliders, Smartphone, Square, Trash2, X } from 'lucide-react';
import {
  EQ_BANDS,
  EQ_MAX_DB,
  EQ_MIN_DB,
  normalizeEqBands,
  type PlaylistFolder,
  type Track,
} from '../types';
import { formatMsg, useI18n } from '../i18n';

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
  const { t } = useI18n();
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
            {mode === 'create' ? t.createFolderTitle : t.renameFolderTitle}
          </h2>
          <button type="button" className="btn btn-ghost btn-sm" onClick={onClose}>
            <X size={20} />
          </button>
        </div>

        <label style={{ display: 'flex', flexDirection: 'column', gap: '8px', fontWeight: 600 }}>
          <span>{t.folderNameLabel}</span>
          <input
            className="text-input"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder={t.folderNamePlaceholder}
            autoFocus
          />
        </label>

        {mode === 'create' && (
          <label style={{ display: 'flex', flexDirection: 'column', gap: '8px', fontWeight: 600 }}>
            <span>{t.parentFolderLabel}</span>
            <select
              className="text-input"
              value={parentId ?? ''}
              onChange={(e) => setParentId(e.target.value || null)}
            >
              <option value="">{t.topLevelOption}</option>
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
            {t.cancelBtn}
          </button>
          <button
            type="button"
            className="btn btn-primary"
            disabled={!name.trim()}
            onClick={() => onSubmit(name.trim(), parentId)}
          >
            <Check size={18} />
            {t.saveBtn}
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
  const { t } = useI18n();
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
          <h2 style={{ margin: 0, fontSize: '1.35rem' }}>{t.renameTrackTitle}</h2>
          <button type="button" className="btn btn-ghost btn-sm" onClick={onClose}>
            <X size={20} />
          </button>
        </div>

        <div style={{ fontSize: '0.95rem', color: 'var(--text-muted)' }}>
          {formatMsg(t.originalFileNote, { name: track.originalName })}
        </div>

        <input
          className="text-input"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder={t.customTitlePlaceholder}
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
            {t.restoreOriginalBtn}
          </button>

          <div style={{ display: 'flex', gap: '10px' }}>
            <button type="button" className="btn btn-secondary" onClick={onClose}>
              {t.cancelBtn}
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
              {t.confirmModifyBtn}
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
  const { t } = useI18n();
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
            {formatMsg(t.assignModalTitle, { count: trackIds.length })}
          </h2>
          <button type="button" className="btn btn-ghost btn-sm" onClick={onClose}>
            <X size={20} />
          </button>
        </div>

        <p style={{ margin: 0, color: 'var(--text-secondary)', fontSize: '0.95rem' }}>
          {t.assignModalDesc}
        </p>

        {folders.length === 0 ? (
          <div style={{ padding: '16px', color: 'var(--text-muted)' }}>
            {t.assignEmptyHint}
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
                    {checked ? t.checkedTag : t.clickToAddTag}
                  </span>
                </button>
              );
            })}
          </div>
        )}

        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', marginTop: '6px' }}>
          <button type="button" className="btn btn-secondary" onClick={onClose}>
            {t.cancelBtn}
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
            {t.applyAssignBtn}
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
  const { t } = useI18n();
  if (!isOpen) return null;

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card" onClick={(e) => e.stopPropagation()}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <h2 style={{ margin: 0, fontSize: '1.35rem', display: 'flex', alignItems: 'center', gap: '10px' }}>
            <Smartphone size={22} color="var(--accent)" />
            {t.installModalTitle}
          </h2>
          <button type="button" className="btn btn-ghost btn-sm" onClick={onClose}>
            <X size={20} />
          </button>
        </div>

        {platform === 'ios' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', lineHeight: 1.65 }}>
            <p style={{ margin: 0, color: 'var(--text-secondary)' }}>
              {t.installIosIntro}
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
                <span>{t.installIosStep1}</span>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <PlusSquare size={20} color="var(--accent)" />
                <span>{t.installIosStep2}</span>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <Check size={20} color="var(--success)" />
                <span>{t.installIosStep3}</span>
              </div>
            </div>
          </div>
        )}

        {platform === 'android' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', lineHeight: 1.65 }}>
            <p style={{ margin: 0, color: 'var(--text-secondary)' }}>
              {t.installAndroidIntro}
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
              <div>{t.installAndroidStep1}</div>
              <div>{t.installAndroidStep2}</div>
              <div>{t.installAndroidStep3}</div>
            </div>
          </div>
        )}

        {platform === 'desktop' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', lineHeight: 1.65 }}>
            <p style={{ margin: 0, color: 'var(--text-secondary)' }}>
              {t.installDesktopIntro}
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
              <div>{t.installDesktopStep1}</div>
              <div>{t.installDesktopStep2}</div>
            </div>
          </div>
        )}

        <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
          <button type="button" className="btn btn-primary" onClick={onClose}>
            {t.gotItBtn}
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
  const { t } = useI18n();
  const [name, setName] = useState(defaultName);
  const [selectedFolderIds, setSelectedFolderIds] = useState<Set<string>>(new Set());

  useEffect(() => {
    if (!isOpen) return;
    setName(defaultName);
    const trimmed = defaultName.trim();
    if (trimmed) {
      const matched = folders.find((f) => f.name.toLowerCase() === trimmed.toLowerCase());
      setSelectedFolderIds(matched ? new Set([matched.id]) : new Set());
    } else {
      setSelectedFolderIds(activeFolderId ? new Set([activeFolderId]) : new Set());
    }
  }, [defaultName, activeFolderId, folders, isOpen]);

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
            {t.importModalTitle}
          </h2>
          <button type="button" className="btn btn-ghost btn-sm" onClick={onClose}>
            <X size={20} />
          </button>
        </div>

        <p style={{ margin: 0, color: 'var(--text-secondary)', lineHeight: 1.6 }}>
          {formatMsg(t.importModalDesc, { count: trackCount })}
        </p>

        {folders.length > 0 && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            <span style={{ fontWeight: 700, fontSize: '0.95rem' }}>
              {t.selectExistingFolders}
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
                        {isCurrent ? t.currentFolderTag : ''}
                      </span>
                    </span>
                    <span style={{ fontWeight: 700, fontSize: '0.88rem', flexShrink: 0 }}>
                      {checked
                        ? t.checkedBadge
                        : formatMsg(t.folderTrackCount, { count: folder.trackIds.length })}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        <label style={{ display: 'flex', flexDirection: 'column', gap: '8px', fontWeight: 600 }}>
          <span>{folders.length > 0 ? t.orNewFolderLabel : t.newFolderLabel}</span>
          <input
            className="text-input"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder={t.newFolderPlaceholder}
          />
        </label>

        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', flexWrap: 'wrap' }}>
          <button type="button" className="btn btn-secondary" onClick={onClose}>
            {t.keepInLibraryOnlyBtn}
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
            {t.confirmSaveBtn}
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
  const { t } = useI18n();
  if (!isOpen) return null;

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card" onClick={(e) => e.stopPropagation()}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <h2 style={{ margin: 0, fontSize: '1.35rem', display: 'flex', alignItems: 'center', gap: '10px', color: 'var(--danger)' }}>
            <Trash2 size={22} />
            {t.clearModalTitle}
          </h2>
          <button type="button" className="btn btn-ghost btn-sm" onClick={onClose}>
            <X size={20} />
          </button>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', color: 'var(--text-secondary)', lineHeight: 1.6 }}>
          <p style={{ margin: 0 }}>
            {formatMsg(t.clearModalAsk, { count: libraryCount })}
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
            <div>{t.clearModalBullet1}</div>
            <div>{t.clearModalBullet2}</div>
            <div>{t.clearModalBullet3}</div>
          </div>
        </div>

        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', flexWrap: 'wrap' }}>
          <button type="button" className="btn btn-secondary" onClick={onClose}>
            {t.cancelBtn}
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
            {t.confirmClearBtn}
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
  const { t } = useI18n();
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
              {t.playQueueModalTitle}
            </h2>
            <span className="folder-meta-badge">{queueTracks.length}</span>
          </div>

          <div style={{ display: 'flex', gap: '6px', alignItems: 'center', flexShrink: 0 }}>
            {queueTracks.length > 0 && (
              <button
                type="button"
                className="btn btn-danger btn-sm"
                onClick={onClearQueue}
              >
                <Trash2 size={15} />
                {t.clearQueueBtn}
              </button>
            )}
            <button type="button" className="btn btn-ghost btn-sm" onClick={onClose} aria-label={t.closeBtn}>
              <X size={20} />
            </button>
          </div>
        </div>

        {queueTracks.length === 0 ? (
          <p style={{ margin: '8px 0', color: 'var(--text-secondary)', lineHeight: 1.6 }}>
            {t.playQueueEmptyDesc}
          </p>
        ) : (
          <>
            <div style={{ fontSize: '0.88rem', color: 'var(--text-muted)' }}>
              {t.playQueueDragHint}
            </div>

            <div
              className={draggingId ? 'is-dragging-list' : undefined}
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
                        e.preventDefault();
                        window.getSelection()?.removeAllRanges();
                        e.currentTarget.setPointerCapture(e.pointerId);
                        setDraggingId(track.id);
                      }}
                      onContextMenu={(e) => e.preventDefault()}
                      className="drag-handle"
                      style={{ flexShrink: 0 }}
                      title={t.dragReorderTitle}
                      aria-label={t.dragReorderTitle}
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
                          {isCurrent && ` ${t.playingTag}`}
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
                      title={t.removeFromQueueTitle}
                      aria-label={t.removeFromQueueTitle}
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

interface SleepTimerModalProps {
  isOpen: boolean;
  remainingSec: number;
  isTimerActive: boolean;
  stopAfterTrack: boolean;
  onClose: () => void;
  onSetMinutes: (minutes: number) => void;
  onSetStopAtTime: (timeStr: string) => void;
  onSetStopAfterTrack: () => void;
  onCancelTimer: () => void;
}

export function formatCountdown(totalSec: number): string {
  const s = Math.max(0, Math.floor(totalSec));
  const hrs = Math.floor(s / 3600);
  const mins = Math.floor((s % 3600) / 60);
  const secs = s % 60;
  if (hrs > 0) {
    return `${hrs}:${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  }
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

export const SleepTimerModal: React.FC<SleepTimerModalProps> = ({
  isOpen,
  remainingSec,
  isTimerActive,
  stopAfterTrack,
  onClose,
  onSetMinutes,
  onSetStopAtTime,
  onSetStopAfterTrack,
  onCancelTimer,
}) => {
  const { t } = useI18n();
  const [customTime, setCustomTime] = useState('23:30');

  useEffect(() => {
    if (!isOpen) return;
    const d = new Date(Date.now() + 30 * 60 * 1000);
    const hh = d.getHours().toString().padStart(2, '0');
    const mm = d.getMinutes().toString().padStart(2, '0');
    setCustomTime(`${hh}:${mm}`);
  }, [isOpen]);

  if (!isOpen) return null;

  const presets = [15, 30, 45, 60, 90];

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card" onClick={(e) => e.stopPropagation()}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <h2 style={{ margin: 0, fontSize: '1.35rem', display: 'flex', alignItems: 'center', gap: '10px' }}>
            <Clock size={22} color="var(--accent)" />
            {t.sleepTimerTitle}
          </h2>
          <button type="button" className="btn btn-ghost btn-sm" onClick={onClose}>
            <X size={20} />
          </button>
        </div>

        <p style={{ margin: 0, color: 'var(--text-secondary)', lineHeight: 1.6, fontSize: '0.95rem' }}>
          {t.sleepTimerDesc}
        </p>

        {(isTimerActive || stopAfterTrack) && (
          <div
            style={{
              padding: '12px 14px',
              borderRadius: '12px',
              background: 'var(--accent-soft)',
              border: '1px solid rgba(56, 189, 248, 0.35)',
              color: 'var(--accent)',
              fontWeight: 700,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '10px',
              flexWrap: 'wrap',
            }}
          >
            <span>
              {stopAfterTrack
                ? t.sleepTimerWillStopAfterTrack
                : formatMsg(t.sleepTimerRemaining, { time: formatCountdown(remainingSec) })}
            </span>
            <button
              type="button"
              className="btn btn-danger btn-sm"
              onClick={() => {
                onCancelTimer();
                onClose();
              }}
            >
              {t.sleepTimerCancelBtn}
            </button>
          </div>
        )}

        <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
          <span style={{ fontWeight: 700, fontSize: '0.95rem' }}>{t.sleepTimerQuickLabel}</span>
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(3, minmax(0, 1fr))',
              gap: '8px',
            }}
          >
            {presets.map((m) => (
              <button
                key={m}
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => {
                  onSetMinutes(m);
                  onClose();
                }}
              >
                {formatMsg(t.sleepTimerMinutes, { m })}
              </button>
            ))}
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => {
                onSetStopAfterTrack();
                onClose();
              }}
            >
              {t.sleepTimerStopAfterTrack}
            </button>
          </div>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
          <span style={{ fontWeight: 700, fontSize: '0.95rem' }}>{t.sleepTimerCustomLabel}</span>
          <div style={{ display: 'flex', gap: '10px', alignItems: 'center' }}>
            <input
              type="time"
              className="text-input"
              value={customTime}
              onChange={(e) => setCustomTime(e.target.value)}
              style={{ flex: 1 }}
            />
            <button
              type="button"
              className="btn btn-primary"
              disabled={!customTime}
              onClick={() => {
                onSetStopAtTime(customTime);
                onClose();
              }}
            >
              <Check size={18} />
              {t.sleepTimerSetTimeBtn}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

interface TrackEqModalProps {
  isOpen: boolean;
  mode?: 'track' | 'global';
  track: Track | null;
  globalEqBands?: number[];
  globalEqEnabled?: boolean;
  lockscreenDirectMode: boolean;
  onClose: () => void;
  onUpdateEq: (trackId: string, eqBands: number[], eqEnabled: boolean) => void;
  onUpdateGlobalEq?: (eqBands: number[], eqEnabled: boolean) => void;
}

const EQ_PRESETS: Array<{
  key: 'eqPresetFlat' | 'eqPresetBass' | 'eqPresetVocal' | 'eqPresetWarm' | 'eqPresetTreble';
  bands: number[];
}> = [
  { key: 'eqPresetFlat', bands: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0] },
  { key: 'eqPresetBass', bands: [4.5, 4, 3, 2, 0.5, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0] },
  { key: 'eqPresetVocal', bands: [-2, -1.5, -1, 0, 1.5, 2.5, 3.5, 4, 3.5, 2, 1, 0, 0, 0, 0] },
  { key: 'eqPresetWarm', bands: [2, 2.5, 2, 1, 0.5, 0, -0.5, -1, -1.5, -2, -2.5, -3, -3.5, -4, -4] },
  { key: 'eqPresetTreble', bands: [0, 0, 0, 0, 0, 0, 0.5, 1.5, 2.5, 3.5, 4, 4, 3.5, 3, 2.5] },
];

export const TrackEqModal: React.FC<TrackEqModalProps> = ({
  isOpen,
  mode = 'track',
  track,
  globalEqBands,
  globalEqEnabled = false,
  lockscreenDirectMode,
  onClose,
  onUpdateEq,
  onUpdateGlobalEq,
}) => {
  const { t } = useI18n();
  const isGlobal = mode === 'global';
  if (!isOpen || (!isGlobal && !track)) return null;

  const bands = normalizeEqBands(isGlobal ? globalEqBands : track?.eqBands);
  const enabled = isGlobal ? globalEqEnabled : (track?.eqEnabled ?? true);
  const modalTitle = isGlobal ? t.globalEqTitle : t.eqModalTitle;
  const subtitle = isGlobal ? t.globalEqSubtitle : (track?.customTitle ?? track?.parsedTitle ?? '');
  const toggleLabel = isGlobal ? t.globalEqEnabledLabel : t.eqEnabledLabel;

  const applyUpdate = (nextBands: number[], nextEnabled: boolean) => {
    if (isGlobal) {
      onUpdateGlobalEq?.(nextBands, nextEnabled);
    } else if (track) {
      onUpdateEq(track.id, nextBands, nextEnabled);
    }
  };

  const handleBandChange = (index: number, value: number) => {
    const next = [...bands];
    next[index] = value;
    applyUpdate(next, true);
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        className="modal-card"
        onClick={(e) => e.stopPropagation()}
        style={{ maxWidth: '720px', padding: '18px' }}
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
            <Sliders size={22} color="var(--accent)" style={{ flexShrink: 0 }} />
            <div style={{ minWidth: 0 }}>
              <h2 style={{ margin: 0, fontSize: '1.2rem' }}>{modalTitle}</h2>
              <div
                style={{
                  fontSize: '0.88rem',
                  color: 'var(--text-muted)',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  whiteSpace: 'nowrap',
                }}
              >
                {subtitle}
              </div>
            </div>
          </div>

          <button type="button" className="btn btn-ghost btn-sm" onClick={onClose} aria-label={t.closeBtn}>
            <X size={20} />
          </button>
        </div>

        {lockscreenDirectMode && (
          <div className="eq-lockscreen-banner">
            {t.eqLockscreenNotice}
          </div>
        )}

        {!isGlobal && globalEqEnabled && (
          <div className="eq-lockscreen-banner">
            {t.globalEqOverrideNotice}
          </div>
        )}

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', alignItems: 'center', justifyContent: 'space-between' }}>
          <button
            type="button"
            className={`btn btn-sm ${enabled ? 'btn-primary' : 'btn-secondary'}`}
            onClick={() => applyUpdate(bands, !enabled)}
          >
            {enabled ? <CheckSquare size={16} /> : <Square size={16} />}
            {toggleLabel}
          </button>

          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => applyUpdate(normalizeEqBands(), enabled)}
          >
            <RotateCcw size={15} />
            {t.eqResetBtn}
          </button>
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
          {EQ_PRESETS.map((preset) => (
            <button
              key={preset.key}
              type="button"
              className="btn btn-secondary btn-sm"
              style={{ minHeight: '32px', padding: '4px 10px', fontSize: '0.82rem' }}
              onClick={() => applyUpdate([...preset.bands], true)}
            >
              {t[preset.key]}
            </button>
          ))}
        </div>

        <div className="eq-bands-scroll">
          {EQ_BANDS.map((band, idx) => {
            const val = bands[idx] ?? 0;
            const formatted = val > 0 ? `+${val.toFixed(1)}` : val.toFixed(1);
            return (
              <div key={band.freq} className="eq-band-col">
                <span className={`eq-band-db ${Math.abs(val) >= 0.1 ? 'active' : ''}`}>
                  {formatted}
                </span>
                <div className="eq-slider-wrap">
                  <input
                    type="range"
                    min={EQ_MIN_DB}
                    max={EQ_MAX_DB}
                    step={0.5}
                    value={val}
                    disabled={!enabled}
                    onChange={(e) => handleBandChange(idx, parseFloat(e.target.value))}
                    aria-label={`${band.label} EQ`}
                  />
                </div>
                <span className="eq-band-label">{band.label}</span>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
