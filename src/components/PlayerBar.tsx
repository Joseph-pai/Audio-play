import React from 'react';
import {
  Pause,
  Play,
  Repeat,
  Repeat1,
  Shuffle,
  SkipBack,
  SkipForward,
  Sliders,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type { PlaybackMode, PlaylistFolder, Track } from '../types';
import { DynamicMeter } from './DynamicMeter';
import { formatMsg, useI18n } from '../i18n';

interface PlayerBarProps {
  currentTrack: Track | null;
  activeFolder: PlaylistFolder | null;
  isPlaying: boolean;
  currentTime: number;
  duration: number;
  playbackMode: PlaybackMode;
  playQueueCount: number;
  hasPlayableTracks: boolean;
  onTogglePlay: () => void;
  onPrev: () => void;
  onNext: () => void;
  onSeek: (sec: number) => void;
  onCycleMode: () => void;
  onTrackVolumeChange: (trackId: string, gain: number) => void;
  onToggleTrackMute: (trackId: string) => void;
  onFolderOffsetChange: (folderId: string, offsetDb: number) => void;
  globalEqActive: boolean;
  onOpenGlobalEq: () => void;
}

function formatTime(sec: number): string {
  if (!Number.isFinite(sec) || sec < 0) return '0:00';
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${s.toString().padStart(2, '0')}`;
}

export const PlayerBar: React.FC<PlayerBarProps> = ({
  currentTrack,
  activeFolder,
  isPlaying,
  currentTime,
  duration,
  playbackMode,
  playQueueCount,
  hasPlayableTracks,
  onTogglePlay,
  onPrev,
  onNext,
  onSeek,
  onCycleMode,
  onTrackVolumeChange,
  onToggleTrackMute,
  onFolderOffsetChange,
  globalEqActive,
  onOpenGlobalEq,
}) => {
  const { t } = useI18n();
  const trackTitle = currentTrack
    ? currentTrack.customTitle ?? currentTrack.parsedTitle
    : t.noTrackPlaying;

  const trackVolPct = currentTrack ? Math.round(currentTrack.volumeGain * 100) : 100;

  const modeLabel =
    playbackMode === 'sequence'
      ? t.modeSequence
      : playbackMode === 'repeat-one'
        ? t.modeRepeatOne
        : t.modeShuffle;

  return (
    <footer className="player-bar">
      {/* Left: Now Playing + Dynamic Meter */}
      <div className="player-now">
        <div className="player-meter-wrap">
          <DynamicMeter isPlaying={isPlaying} compact />
        </div>
        <div className="player-now-text" style={{ minWidth: 0, flex: 1 }}>
          <div
            style={{
              fontSize: '1.08rem',
              fontWeight: 800,
              whiteSpace: 'nowrap',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
            }}
            title={trackTitle}
          >
            {trackTitle}
          </div>
          <div style={{ fontSize: '0.88rem', color: 'var(--text-muted)', display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
            <span>{activeFolder ? activeFolder.name : t.allLibrary}</span>
            {playQueueCount > 0 && (
              <span style={{ color: 'var(--accent)', fontWeight: 700 }}>
                {formatMsg(t.playingFromQueue, { count: playQueueCount })}
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Center: Playback Controls + Progress */}
      <div className="player-center">
        <div className="player-buttons">
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={onCycleMode}
            title={modeLabel}
          >
            {playbackMode === 'sequence' && <Repeat size={20} />}
            {playbackMode === 'repeat-one' && <Repeat1 size={20} color="var(--accent)" />}
            {playbackMode === 'shuffle' && <Shuffle size={20} color="var(--accent)" />}
            <span style={{ fontSize: '0.88rem' }}>{modeLabel}</span>
          </button>

          <button
            type="button"
            className="btn btn-secondary btn-icon"
            onClick={onPrev}
            disabled={!currentTrack && playQueueCount === 0}
            aria-label={t.prevTrack}
          >
            <SkipBack size={22} />
          </button>

          <button
            type="button"
            className="btn btn-primary btn-icon"
            style={{ width: '52px', height: '52px' }}
            onClick={onTogglePlay}
            disabled={!currentTrack && !hasPlayableTracks}
            aria-label={isPlaying ? t.pauseLabel : t.playLabel}
          >
            {isPlaying ? <Pause size={26} /> : <Play size={26} />}
          </button>

          <button
            type="button"
            className="btn btn-secondary btn-icon"
            onClick={onNext}
            disabled={!currentTrack && playQueueCount === 0}
            aria-label={t.nextTrack}
          >
            <SkipForward size={22} />
          </button>

          <button
            type="button"
            className={`btn btn-sm ${globalEqActive ? 'btn-primary' : 'btn-secondary'}`}
            style={{ minHeight: '36px', padding: '4px 10px' }}
            onClick={onOpenGlobalEq}
            title={t.globalEqTitle}
          >
            <Sliders size={15} />
            <span>{t.eqBtn}</span>
          </button>
        </div>

        <div className="player-progress">
          <span>{formatTime(currentTime)}</span>
          <input
            type="range"
            min={0}
            max={duration || 1}
            step={0.5}
            value={Math.min(currentTime, duration || 1)}
            onChange={(e) => onSeek(Number(e.target.value))}
            disabled={!currentTrack || duration <= 0}
            style={{ flex: 1 }}
            aria-label={t.seekLabel}
          />
          <span>{formatTime(duration)}</span>
        </div>
      </div>

      {/* Right: Current Track Volume & Active Playlist Gain */}
      <div className="player-right">
        {currentTrack && (
          <div className="track-volume-group" title={t.currentTrackVolTitle}>
            <button
              type="button"
              className="btn-ghost"
              style={{ padding: '4px' }}
              onClick={() => onToggleTrackMute(currentTrack.id)}
              aria-label={t.muteLabel}
            >
              {currentTrack.muted || currentTrack.volumeGain === 0 ? (
                <VolumeX size={20} color="var(--danger)" />
              ) : (
                <Volume2 size={20} color="var(--accent)" />
              )}
            </button>
            <input
              type="range"
              min={0}
              max={200}
              step={1}
              value={currentTrack.muted ? 0 : trackVolPct}
              onChange={(e) =>
                onTrackVolumeChange(currentTrack.id, Number(e.target.value) / 100)
              }
              style={{ width: '92px' }}
              aria-label={t.currentTrackVolTitle}
            />
            <span style={{ fontSize: '0.9rem', fontWeight: 700, minWidth: '44px' }}>
              {currentTrack.muted ? t.mutedText : `${trackVolPct}%`}
            </span>
          </div>
        )}

        {activeFolder && (
          <div className="track-volume-group" title={t.playlistOffsetTitle}>
            <Sliders size={18} color="var(--accent-indigo)" />
            <input
              type="range"
              min={-12}
              max={12}
              step={0.5}
              value={activeFolder.volumeOffsetDb}
              onChange={(e) =>
                onFolderOffsetChange(activeFolder.id, Number(e.target.value))
              }
              style={{ width: '84px' }}
              aria-label="歌單平均音量偏移"
            />
            <span style={{ fontSize: '0.88rem', fontWeight: 700, minWidth: '52px' }}>
              {activeFolder.volumeOffsetDb > 0 ? '+' : ''}
              {activeFolder.volumeOffsetDb} dB
            </span>
          </div>
        )}
      </div>
    </footer>
  );
};
