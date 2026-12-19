import React, { useEffect, useRef, useState } from 'react';
import {
  Music,
  Play,
  Pause,
  Square,
  SkipBack,
  SkipForward,
  Volume2,
  VolumeX,
  Shuffle,
  ExternalLink,
  ChevronDown,
} from 'lucide-react';
import { MUSIC_PLAYLIST_ID, MUSIC_PLAYLIST_URL } from '@trombon/shared';

interface MusicPlayerProps {
  volume: number;
  muted: boolean;
  onVolumeChange: (v: number) => void;
  onToggleMute: () => void;
}

interface YTPlayer {
  playVideo: () => void;
  pauseVideo: () => void;
  stopVideo: () => void;
  nextVideo: () => void;
  previousVideo: () => void;
  setVolume: (v: number) => void;
  mute: () => void;
  unMute: () => void;
  setShuffle: (shuffle: boolean) => void;
  getPlaylistIndex: () => number;
  getPlaylist: () => string[] | null;
  getVideoData: () => { title?: string; video_id?: string };
  destroy: () => void;
}

declare global {
  interface Window {
    YT?: {
      Player: new (
        el: string | HTMLElement,
        opts: {
          height?: string | number;
          width?: string | number;
          playerVars?: Record<string, string | number>;
          events?: {
            onReady?: (e: { target: YTPlayer }) => void;
            onStateChange?: (e: { data: number; target: YTPlayer }) => void;
          };
        }
      ) => YTPlayer;
    };
    onYouTubeIframeAPIReady?: () => void;
  }
}

export const MusicPlayer: React.FC<MusicPlayerProps> = ({
  volume,
  muted,
  onVolumeChange,
  onToggleMute,
}) => {
  const [open, setOpen] = useState(false);
  const [ready, setReady] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [shuffle, setShuffle] = useState(false);
  const [trackTitle, setTrackTitle] = useState('Playlist ready — press Play');
  const [trackPos, setTrackPos] = useState<string>('');

  const playerRef = useRef<YTPlayer | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);

  const syncTrackInfo = (player: YTPlayer) => {
    try {
      const data = player.getVideoData();
      if (data?.title) {
        setTrackTitle(data.title);
      }
      const list = player.getPlaylist();
      const idx = player.getPlaylistIndex();
      if (Array.isArray(list) && list.length > 0 && idx >= 0) {
        setTrackPos(`${idx + 1} / ${list.length}`);
      }
    } catch {
      // ignore if player not ready
    }
  };

  useEffect(() => {
    let cancelled = false;

    const createPlayer = () => {
      if (cancelled || !containerRef.current || !window.YT?.Player || playerRef.current) return;

      playerRef.current = new window.YT.Player(containerRef.current, {
        height: '1',
        width: '1',
        playerVars: {
          listType: 'playlist',
          list: MUSIC_PLAYLIST_ID,
          autoplay: 0,
          controls: 0,
          loop: 1,
          rel: 0,
        },
        events: {
          onReady: (e) => {
            if (cancelled) return;
            e.target.setVolume(Math.round(volume * 100));
            if (muted) e.target.mute();
            setReady(true);
            syncTrackInfo(e.target);
          },
          onStateChange: (e) => {
            if (cancelled) return;
            // YT.PlayerState: 1 = PLAYING, 2 = PAUSED, 0 = ENDED, -1 = UNSTARTED
            setPlaying(e.data === 1);
            syncTrackInfo(e.target);
          },
        },
      });
    };

    if (window.YT?.Player) {
      createPlayer();
    } else {
      const prevCallback = window.onYouTubeIframeAPIReady;
      window.onYouTubeIframeAPIReady = () => {
        prevCallback?.();
        createPlayer();
      };
      if (!document.querySelector('script[src="https://www.youtube.com/iframe_api"]')) {
        const tag = document.createElement('script');
        tag.src = 'https://www.youtube.com/iframe_api';
        document.body.appendChild(tag);
      }
    }

    return () => {
      cancelled = true;
      playerRef.current?.destroy();
      playerRef.current = null;
    };
  }, []);

  useEffect(() => {
    const p = playerRef.current;
    if (!p || !ready) return;
    p.setVolume(Math.round(volume * 100));
    if (muted || volume === 0) {
      p.mute();
    } else {
      p.unMute();
    }
  }, [volume, muted, ready]);

  const handlePlayPause = () => {
    const p = playerRef.current;
    if (!p || !ready) return;
    if (playing) {
      p.pauseVideo();
    } else {
      p.playVideo();
      setTimeout(() => syncTrackInfo(p), 500);
    }
  };

  const handleStop = () => {
    const p = playerRef.current;
    if (!p || !ready) return;
    p.stopVideo();
    setPlaying(false);
    setTrackTitle('Stopped');
  };

  const handleNext = () => {
    const p = playerRef.current;
    if (!p || !ready) return;
    p.nextVideo();
    setTimeout(() => syncTrackInfo(p), 700);
  };

  const handlePrev = () => {
    const p = playerRef.current;
    if (!p || !ready) return;
    p.previousVideo();
    setTimeout(() => syncTrackInfo(p), 700);
  };

  const handleToggleShuffle = () => {
    const p = playerRef.current;
    const next = !shuffle;
    setShuffle(next);
    if (p && ready) {
      p.setShuffle(next);
    }
  };

  return (
    <div className="music-widget">
      {/* Hidden YouTube iframe container — mounted at root so music persists across screens */}
      <div className="yt-hidden-holder" aria-hidden="true">
        <div ref={containerRef} />
      </div>

      {open && (
        <div className="music-panel" role="dialog" aria-label="Music Menu">
          <div className="music-panel-header">
            <span className="music-panel-title">
              <Music size={15} /> Music Menu
            </span>
            <button
              type="button"
              className="music-close-btn"
              onClick={() => setOpen(false)}
              aria-label="Minimize music menu"
            >
              <ChevronDown size={16} />
            </button>
          </div>

          <div className="music-track-box">
            <div className="music-track-title" title={trackTitle}>
              {ready ? trackTitle : 'Loading YouTube playlist...'}
            </div>
            {trackPos && <div className="music-track-pos">Track {trackPos}</div>}
          </div>

          <div className="music-controls-row">
            <button
              type="button"
              className="music-ctrl-btn"
              onClick={handlePrev}
              disabled={!ready}
              title="Previous track"
            >
              <SkipBack size={16} />
            </button>
            <button
              type="button"
              className="music-ctrl-btn music-ctrl-main"
              onClick={handlePlayPause}
              disabled={!ready}
              title={playing ? 'Pause' : 'Play'}
            >
              {playing ? <Pause size={18} /> : <Play size={18} fill="currentColor" />}
            </button>
            <button
              type="button"
              className="music-ctrl-btn"
              onClick={handleStop}
              disabled={!ready}
              title="Stop"
            >
              <Square size={15} fill="currentColor" />
            </button>
            <button
              type="button"
              className="music-ctrl-btn"
              onClick={handleNext}
              disabled={!ready}
              title="Next track"
            >
              <SkipForward size={16} />
            </button>
            <button
              type="button"
              className={`music-ctrl-btn ${shuffle ? 'active' : ''}`}
              onClick={handleToggleShuffle}
              disabled={!ready}
              title="Shuffle playlist"
            >
              <Shuffle size={15} />
            </button>
          </div>

          <div className="music-volume-row">
            <button
              type="button"
              className="music-mute-btn"
              onClick={onToggleMute}
              title={muted ? 'Unmute music' : 'Mute music'}
            >
              {muted || volume === 0 ? <VolumeX size={16} /> : <Volume2 size={16} />}
            </button>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={muted ? 0 : volume}
              onChange={(e) => onVolumeChange(Number(e.target.value))}
              className="range-input music-slider"
              aria-label="Music volume"
            />
            <span className="music-vol-pct">
              {muted ? '0%' : `${Math.round(volume * 100)}%`}
            </span>
          </div>

          <a
            href={MUSIC_PLAYLIST_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="music-yt-link"
          >
            <ExternalLink size={12} /> Open Playlist on YouTube
          </a>
        </div>
      )}

      <button
        type="button"
        className={`music-fab ${playing ? 'is-playing' : ''}`}
        onClick={() => setOpen((v) => !v)}
        title="Music Menu"
      >
        <Music size={18} />
        <span>{playing ? 'MUSIC ON' : 'MUSIC'}</span>
      </button>
    </div>
  );
};
