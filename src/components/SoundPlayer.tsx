import React, { useEffect, useRef } from 'react';
import { View } from 'react-native';
import { createAudioPlayer, AudioPlayer, AudioStatus, setAudioModeAsync, requestNotificationPermissionsAsync } from 'expo-audio';
import { useMusicStore } from '../store/musicStore';
import logger from '../utils/logger';

export interface SoundSource {
  uri?: string;
  [key: string]: unknown;
}

export type PlaybackStatus = AudioStatus & {
  error?: string;
};

/**
 * High-performance Music Player.
 * Audio engine for music playback and lock-screen media controls.
 */
export const SoundPlayer: React.FC = () => {
  const { isPlaying, currentTrack, volume, setPlaybackPosition, setPlaybackDuration, seekPosition, clearSeek, isRepeating } = useMusicStore();
  const musicPlayerRef = useRef<AudioPlayer | null>(null);
  const musicListenerRef = useRef<{ remove: () => void } | null>(null);

  // Setup Permissions and Global Audio Mode
  useEffect(() => {
    const setup = async () => {
      try {
        // Essential for Android 13+ media notifications
        await requestNotificationPermissionsAsync();

        await setAudioModeAsync({
          shouldPlayInBackground: true,
          interruptionMode: 'doNotMix',
          playsInSilentMode: true,
        });
      } catch (e) {
        logger.error(`Audio Setup Error: ${e}`, 'SoundPlayer');
      }
    };
    setup();
  }, []);

  const currentTrackUrlRef = useRef<string | number | null>(null);
  const lastAccumulatedSecRef = useRef<number>(0);

  // Handle Music Track Loading
  useEffect(() => {
    if (!currentTrack) {
      if (musicPlayerRef.current) {
        if (musicListenerRef.current) musicListenerRef.current.remove();
        musicPlayerRef.current.pause();
        musicPlayerRef.current.remove();
        musicPlayerRef.current = null;
        currentTrackUrlRef.current = null;
      }
      return;
    }

    if (currentTrackUrlRef.current !== currentTrack.url) {
      setPlaybackPosition(0);
      setPlaybackDuration(0);
      lastAccumulatedSecRef.current = 0;

      if (musicPlayerRef.current) {
        if (musicListenerRef.current) musicListenerRef.current.remove();
        musicPlayerRef.current.pause();
        musicPlayerRef.current.remove();
      }

      try {
        // Wrap URI in object for broader compatibility
        let source: SoundSource | number = typeof currentTrack.url === 'string' ? { uri: currentTrack.url } : currentTrack.url;

        // Ensure local file URIs are properly handled
        if (typeof currentTrack.url === 'string' && currentTrack.url.startsWith('file://')) {
          source = { uri: currentTrack.url };
        }

        const player = createAudioPlayer(source);
        musicPlayerRef.current = player;
        currentTrackUrlRef.current = typeof currentTrack.url === 'string' ? currentTrack.url : (currentTrack.url as unknown as SoundSource).uri || currentTrack.url;

        // If track has pre-calculated duration, use it immediately
        if (currentTrack.duration && currentTrack.duration > 0) {
          setPlaybackDuration(currentTrack.duration);
        }

        player.volume = volume;
        player.loop = isRepeating;

        logger.info(`Source configured for: ${currentTrack.title}. URL: ${currentTrack.url}`, 'SoundPlayer');

        player.setActiveForLockScreen(true, {
          title: currentTrack.title,
          artist: currentTrack.artist || 'Aurora',
        });

        musicListenerRef.current = player.addListener('playbackStatusUpdate', (status: PlaybackStatus) => {
          if (status.error) logger.error(`Status Error: ${status.error}`, 'SoundPlayer');

          if (status.currentTime !== undefined) {
            setPlaybackPosition(status.currentTime);

            if (status.duration !== undefined && status.duration > 0) {
              const currentDuration = useMusicStore.getState().playbackDuration;
              // Update duration if it's new, larger, or if currentTime has exceeded it
              if (status.duration > currentDuration || (status.currentTime !== undefined && status.currentTime > currentDuration)) {
                setPlaybackDuration(Math.max(status.duration, status.currentTime || 0));
              }
            } else if (status.currentTime !== undefined) {
              // Fallback: If duration is not reported, use currentTime as the duration for now
              const currentDuration = useMusicStore.getState().playbackDuration;
              if (status.currentTime > currentDuration) {
                setPlaybackDuration(status.currentTime);
              }
            }
          }
        });

        // If it should be playing, start it as soon as possible
        if (isPlaying) {
          logger.info(`Starting playback for: ${currentTrack.title}`, 'SoundPlayer');
          player.play();
        }
      } catch (error) {
        logger.error(`Loading/Playback Error: ${error}`, 'SoundPlayer');
      }
    }

    // Cleanup when component unmounts (crucial for React Strict Mode & Hot Reloading)
    return () => {
      if (musicListenerRef.current) {
        musicListenerRef.current.remove();
      }
    };
  }, [currentTrack]); // Only load when currentTrack changes

  // Handle Play/Pause & Force Load/Play on Cold Start
  useEffect(() => {
    if (musicPlayerRef.current) {
      if (isPlaying) {
        musicPlayerRef.current.play();
      } else {
        musicPlayerRef.current.pause();
      }
    } else if (isPlaying && currentTrack) {
        // COLD START CASE: If it should be playing but player is null, 
        // the main currentTrack effect will handle creation, 
        // but we ensure it plays immediately.
        logger.info("Cold start detected, player will initialize and play.", "SoundPlayer");
    }
  }, [isPlaying, currentTrack]); // React to play state AND track existence


  // Sync Music Volume
  useEffect(() => {
    if (musicPlayerRef.current) {
      musicPlayerRef.current.volume = volume;
    }
  }, [volume]);

  // Sync Repeat (Loop)
  useEffect(() => {
    if (musicPlayerRef.current) {
      musicPlayerRef.current.loop = isRepeating;
    }
  }, [isRepeating]);

  // Handle Seeking
  useEffect(() => {
    if (musicPlayerRef.current && seekPosition !== null) {
      musicPlayerRef.current.seekTo(seekPosition);
      clearSeek();
    }
  }, [seekPosition]);

  // Global Unmount Cleanup
  useEffect(() => {
    return () => {
      if (musicPlayerRef.current) {
        if (musicListenerRef.current) musicListenerRef.current.remove();
        musicPlayerRef.current.pause();
        musicPlayerRef.current.remove();
        musicPlayerRef.current = null;
      }
    };
  }, []);

  return <View style={{ display: 'none' }} />;
};

