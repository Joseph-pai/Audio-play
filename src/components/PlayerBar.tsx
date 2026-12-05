import React from 'react';
import {
  ListMusic,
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

interface PlayerBarProps {
  currentTrack: Track | null;
  activeFolder: PlaylistFolder | null;
  isPlaying: boolean;
  currentTime: number;
  duration: number;
  playbackMode: PlaybackMode;
  playQueueCount: number;
  hasPlayableTracks: boolean;
  onOpenPlayQueue: () => void;
  onTogglePlay: () => void;
  onPrev: () => void;
  onNext: () => void;
  onSeek: (sec: number) => void;
  onCycleMode: () => void;
  onTrackVolumeChange: (trackId: string, gain: number) => void;
  onToggleTrackMute: (trackId: string) => void;
  onFolderOffsetChange: (folderId: string, offsetDb: number) => void;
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
  onOpenPlayQueue,
  onTogglePlay,
  onPrev,
  onNext,
  onSeek,
  onCycleMode,
  onTrackVolumeChange,
  onToggleTrackMute,
  onFolderOffsetChange,
}) => {
  const trackTitle = currentTrack
    ? currentTrack.customTitle ?? currentTrack.parsedTitle
    : '尚未選擇播放曲目';

  const trackVolPct = currentTrack ? Math.round(currentTrack.volumeGain * 100) : 100;

  const modeLabel =
    playbackMode === 'sequence'
      ? '循序播放'
      : playbackMode === 'repeat-one'
        ? '單曲循環'
        : '隨機播放';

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
            <span>{activeFolder ? `歌單：${activeFolder.name}` : '全部本地曲庫'}</span>
            <button
              type="button"
              onClick={onOpenPlayQueue}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '5px',
                color: playQueueCount > 0 ? 'var(--accent)' : 'var(--text-secondary)',
                fontWeight: 700,
                background: playQueueCount > 0 ? 'var(--accent-soft)' : 'rgba(148, 163, 184, 0.14)',
                padding: '2px 9px',
                borderRadius: '999px',
                fontSize: '0.82rem',
              }}
              title="查看或編輯播放清單"
            >
              <ListMusic size={14} />
              <span>{playQueueCount > 0 ? `播放清單 (${playQueueCount})` : '播放清單 (空)'}</span>
            </button>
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
            title={`目前模式：${modeLabel}`}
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
            aria-label="上一首"
          >
            <SkipBack size={22} />
          </button>

          <button
            type="button"
            className="btn btn-primary btn-icon"
            style={{ width: '52px', height: '52px' }}
            onClick={onTogglePlay}
            disabled={!currentTrack && !hasPlayableTracks}
            aria-label={isPlaying ? '暫停' : '播放'}
          >
            {isPlaying ? <Pause size={26} /> : <Play size={26} />}
          </button>

          <button
            type="button"
            className="btn btn-secondary btn-icon"
            onClick={onNext}
            disabled={!currentTrack && playQueueCount === 0}
            aria-label="下一首"
          >
            <SkipForward size={22} />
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
            aria-label="播放進度"
          />
          <span>{formatTime(duration)}</span>
        </div>
      </div>

      {/* Right: Current Track Volume & Active Playlist Gain */}
      <div className="player-right">
        {currentTrack && (
          <div className="track-volume-group" title="目前曲目獨立音量">
            <button
              type="button"
              className="btn-ghost"
              style={{ padding: '4px' }}
              onClick={() => onToggleTrackMute(currentTrack.id)}
              aria-label="靜音"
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
              aria-label="目前曲目音量"
            />
            <span style={{ fontSize: '0.9rem', fontWeight: 700, minWidth: '44px' }}>
              {currentTrack.muted ? '靜音' : `${trackVolPct}%`}
            </span>
          </div>
        )}

        {activeFolder && (
          <div className="track-volume-group" title="目前歌單平均音量偏移 (dB)">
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
