import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import { createMMKV } from 'react-native-mmkv';
import * as DocumentPicker from 'expo-document-picker';
import { createAudioPlayer } from 'expo-audio';
import logger from '../utils/logger';
import i18n from '../i18n/i18n';
import { scanDeviceAudioTracks } from '../services/MediaScannerService';

const mmkv = createMMKV({ id: 'music-store' });

// Zustand-compatible MMKV storage adapter
const mmkvStorage = {
  setItem: (key: string, value: string) => mmkv.set(key, value),
  getItem: (key: string) => mmkv.getString(key) ?? null,
  removeItem: (key: string) => mmkv.remove(key),
};

export interface Track {
  id: string;
  title: string;
  artist: string;
  url: string | number; // Local asset (number) or remote URL (string)
  artwork?: string;
  genre?: string;
  duration?: number;
  lyrics?: string;
}

export interface UserPlaylist {
  id: string;
  name: string;
  trackIds: string[];
}

// Default tracks - Empty by default, user adds their own
const DEFAULT_TRACKS: Track[] = [];

interface MusicState {
  isPlaying: boolean;
  currentTrack: Track | null;
  // Full playlist = DEFAULT_TRACKS + localTracks (computed on merge)
  playlist: Track[];
  // Only local (URI-based) tracks — these ARE safe to persist
  localTracks: Track[];
  volume: number;
  playbackPosition: number;
  playbackDuration: number;
  seekPosition: number | null;
  isShuffled: boolean;
  isRepeating: boolean;
  myPlaylists: UserPlaylist[];
  favoriteTrackIds: string[];
  alertVisible: boolean;
  alertConfig: { title: string, message: string, type: 'success' | 'error' | 'info' | 'warning' | 'music' } | null;
  hasScannedDevice: boolean;
  isScanningDevice: boolean;

  // Actions
  showAlert: (title: string, message: string, type?: 'success' | 'error' | 'info' | 'warning' | 'music') => void;
  hideAlert: () => void;
  loadLocalMusic: () => Promise<void>;
  scanDeviceMusic: (options?: { silent?: boolean }) => Promise<number>;
  removeLocalTrack: (id: string) => void;
  removeLocalTracks: (ids: string[]) => void;
  setIsPlaying: (isPlaying: boolean) => void;
  setCurrentTrack: (track: Track | null) => void;
  setPlaylist: (tracks: Track[]) => void;
  setVolume: (volume: number) => void;
  setPlaybackPosition: (position: number) => void;
  setPlaybackDuration: (duration: number) => void;
  seek: (position: number) => void;
  clearSeek: () => void;
  toggleShuffle: () => void;
  toggleRepeat: () => void;
  createPlaylist: (name: string, trackIds: string[]) => void;
  updatePlaylist: (id: string, name: string, trackIds: string[]) => void;
  deletePlaylist: (id: string) => void;
  toggleFavorite: (id: string) => void;
  isFavorite: (id: string) => boolean;
  setTrackLyrics: (id: string, lyrics: string) => void;
  setTrackArtwork: (id: string, imageUrl: string) => void;
  clearAllLyrics: () => void;
  toggleTrackInPlaylist: (playlistId: string, trackId: string, action: 'add' | 'remove') => void;

  // Selection Actions
  selectedTrackIds: string[];
  setSelectedTrackIds: (ids: string[]) => void;
  clearSelection: () => void;
  playSelectedTracks: () => void;

  // Controls
  play: () => void;
  pause: () => void;
  next: () => void;
  prev: () => void;
}

export const useMusicStore = create<MusicState>()(
  persist(
    (set, get) => ({
      myPlaylists: [] as UserPlaylist[],
      localTracks: [] as Track[],
      favoriteTrackIds: [] as string[],
      alertVisible: false,
      alertConfig: null,
      hasScannedDevice: false,
      isScanningDevice: false,
      isPlaying: false,
      currentTrack: null,
      playlist: [...DEFAULT_TRACKS],
      volume: 0.8,
      playbackPosition: 0,
      playbackDuration: 0,
      seekPosition: null,
      isShuffled: false,
      isRepeating: false,
      selectedTrackIds: [] as string[],

      setSelectedTrackIds: (ids) => set({ selectedTrackIds: ids }),
      clearSelection: () => set({ selectedTrackIds: [] }),
      
      playSelectedTracks: () => {
        const { selectedTrackIds, playlist } = get();
        if (selectedTrackIds.length === 0) return;
        
        const tracksToPlay = playlist.filter(t => selectedTrackIds.includes(t.id));
        if (tracksToPlay.length > 0) {
          set({ 
            currentTrack: tracksToPlay[0], 
            isPlaying: true,
            selectedTrackIds: [] 
          });
        }
      },

      setIsPlaying: (isPlaying) => set({ isPlaying }),
      setCurrentTrack: (track) => set({ currentTrack: track }),
      setPlaylist: (playlist) => set({ playlist }),
      setVolume: (volume) => set({ volume }),
      setPlaybackPosition: (playbackPosition) => set({ playbackPosition }),
      setPlaybackDuration: (playbackDuration) => set({ playbackDuration }),
      seek: (position) => set({ seekPosition: position }),
      clearSeek: () => set({ seekPosition: null }),
      toggleShuffle: () => set((state) => ({ isShuffled: !state.isShuffled })),
      toggleRepeat: () => set((state) => ({ isRepeating: !state.isRepeating })),

      showAlert: (title, message, type = 'info') => set({
        alertVisible: true,
        alertConfig: { title, message, type }
      }),
      hideAlert: () => set({ alertVisible: false }),

      createPlaylist: (name, trackIds) => set((state) => ({
        myPlaylists: [
          { id: Date.now().toString(), name, trackIds },
          ...state.myPlaylists,
        ],
      })),

      updatePlaylist: (id, name, trackIds) => set((state) => ({
        myPlaylists: state.myPlaylists.map((p) =>
          p.id === id ? { ...p, name, trackIds } : p
        ),
      })),

      deletePlaylist: (id) => set((state) => ({
        myPlaylists: state.myPlaylists.filter((p) => p.id !== id),
      })),
      toggleTrackInPlaylist: (playlistId, trackId, action) => set((state) => ({
        myPlaylists: state.myPlaylists.map(p => {
          if (p.id !== playlistId) return p;
          const newTrackIds = action === 'add' 
            ? [...new Set([...p.trackIds, trackId])]
            : p.trackIds.filter(tid => tid !== trackId);
          return { ...p, trackIds: newTrackIds };
        })
      })),
      toggleFavorite: (id) => set((state) => ({
        favoriteTrackIds: state.favoriteTrackIds.includes(id)
          ? state.favoriteTrackIds.filter(fid => fid !== id)
          : [...state.favoriteTrackIds, id]
      })),
      isFavorite: (id) => get().favoriteTrackIds.includes(id),
      setTrackLyrics: (id, lyrics) => set((state) => {
        const lowerId = id.toLowerCase();
        const updateInList = (list: Track[]) => list.map(t => {
          const isMatch = t.id === id || t.title.toLowerCase().includes(lowerId) || id.toLowerCase().includes(t.title.toLowerCase());
          return isMatch ? { ...t, lyrics } : t;
        });

        const newLocal = updateInList(state.localTracks);
        const newPlaylist = updateInList(state.playlist);

        let newCurrent = state.currentTrack;
        if (state.currentTrack) {
          const isCurrentMatch = state.currentTrack.id === id ||
            state.currentTrack.title.toLowerCase().includes(lowerId) ||
            id.toLowerCase().includes(state.currentTrack.title.toLowerCase());
          if (isCurrentMatch) {
            newCurrent = { ...state.currentTrack, lyrics };
          }
        }

        return {
          localTracks: newLocal,
          playlist: newPlaylist,
          currentTrack: newCurrent
        };
      }),

      setTrackArtwork: (id, imageUrl) => set((state) => {
        const lowerId = id.toLowerCase();
        const updateInList = (list: Track[]) => list.map(t => {
          const isMatch = t.id === id ||
            t.title.toLowerCase() === lowerId ||
            t.title.toLowerCase().includes(lowerId) ||
            id.toLowerCase().includes(t.title.toLowerCase());
          return isMatch ? { ...t, artwork: imageUrl } : t;
        });

        const newLocal = updateInList(state.localTracks);
        const newPlaylist = updateInList(state.playlist);

        let newCurrent = state.currentTrack;
        if (state.currentTrack) {
          const isCurrentMatch = state.currentTrack.id === id ||
            state.currentTrack.title.toLowerCase() === lowerId ||
            state.currentTrack.title.toLowerCase().includes(lowerId) ||
            id.toLowerCase().includes(state.currentTrack.title.toLowerCase());
          if (isCurrentMatch) {
            newCurrent = { ...state.currentTrack, artwork: imageUrl };
          }
        }

        return {
          localTracks: newLocal,
          playlist: newPlaylist,
          currentTrack: newCurrent
        };
      }),

      clearAllLyrics: () => set((state) => {
        const clear = (list: Track[]) => list.map(t => ({ ...t, lyrics: "" }));
        return {
          localTracks: clear(state.localTracks),
          playlist: clear(state.playlist),
          currentTrack: state.currentTrack ? { ...state.currentTrack, lyrics: "" } : null
        };
      }),

      removeLocalTrack: (id) => set((state) => {
        const newLocalTracks = state.localTracks.filter(t => t.id !== id);
        const newMyPlaylists = state.myPlaylists.map(p => ({
          ...p,
          trackIds: p.trackIds.filter(tid => tid !== id)
        }));
        const newFavorites = state.favoriteTrackIds.filter(fid => fid !== id);
        
        const isCurrentDeleted = state.currentTrack?.id === id;
        
        return {
          localTracks: newLocalTracks,
          playlist: [...DEFAULT_TRACKS, ...newLocalTracks],
          myPlaylists: newMyPlaylists,
          favoriteTrackIds: newFavorites,
          currentTrack: isCurrentDeleted ? null : state.currentTrack,
          isPlaying: isCurrentDeleted ? false : state.isPlaying,
        };
      }),

      removeLocalTracks: (ids) => set((state) => {
        const newLocalTracks = state.localTracks.filter(t => !ids.includes(t.id));
        const newMyPlaylists = state.myPlaylists.map(p => ({
          ...p,
          trackIds: p.trackIds.filter(tid => !ids.includes(tid))
        }));
        const newFavorites = state.favoriteTrackIds.filter(fid => !ids.includes(fid));

        const isCurrentDeleted = state.currentTrack && ids.includes(state.currentTrack.id);

        return {
          localTracks: newLocalTracks,
          playlist: [...DEFAULT_TRACKS, ...newLocalTracks],
          myPlaylists: newMyPlaylists,
          favoriteTrackIds: newFavorites,
          currentTrack: isCurrentDeleted ? null : state.currentTrack,
          isPlaying: isCurrentDeleted ? false : state.isPlaying,
        };
      }),

      loadLocalMusic: async () => {
        try {
          logger.info("Açılıyor: Document Picker...", "MusicStore");

          const result = await DocumentPicker.getDocumentAsync({
            type: ['audio/*'],
            copyToCacheDirectory: true,
            multiple: true,
          });

          if (result.canceled || !result.assets || result.assets.length === 0) {
            return;
          }

          const incoming: Track[] = await Promise.all(result.assets.map(async (asset) => {
            let duration = 0;
            try {
              // Create a temporary player to get the duration metadata
              const tempPlayer = createAudioPlayer(asset.uri);
              // Wait a bit for Metadata to be available
              duration = tempPlayer.duration || 0;
              tempPlayer.remove();
            } catch (e) {
              logger.error(`Duration fetch error: ${e}`, 'MusicStore');
            }

            return {
              id: asset.uri,
              title: asset.name ? asset.name.replace(/\.[^/.]+$/, '') : i18n.t('music.unknownTrack'),
              artist: i18n.t('playlist_screen.localFiles'),
              url: asset.uri,
              duration,
              genre: 'Local',
            };
          }));

          const { localTracks } = get();
          const newTracks = incoming.filter(
            lt => !localTracks.find(p => p.id === lt.id || p.url === lt.url)
          );

          if (newTracks.length > 0) {
            const updatedLocal = [...localTracks, ...newTracks];
            set({
              localTracks: updatedLocal,
              playlist: [...DEFAULT_TRACKS, ...updatedLocal],
            });
            get().showAlert(
              i18n.t('music.musicsAddedTitle', { defaultValue: "Müzikler Eklendi" }),
              i18n.t('music.musicsAddedMessage', { count: newTracks.length, defaultValue: `${newTracks.length} adet yeni lokal şarkı kütüphanene eklendi! 🎉` }),
              'music'
            );
          } else {
            get().showAlert(
              i18n.t('music.alreadyExistsTitle', { defaultValue: "Zaten Mevcut" }),
              i18n.t('music.alreadyExistsMessage', { defaultValue: "Seçtiğin şarkılar zaten kütüphanende mevcut." }),
              'info'
            );
          }
        } catch (error) {
          get().showAlert(
            i18n.t('common.error', { defaultValue: "Hata" }),
            i18n.t('music.loadLocalError', { defaultValue: "Lokal müzikleri eklerken bir hata oluştu." }),
            'error'
          );
        }
      },

      scanDeviceMusic: async (options) => {
        const silent = options?.silent ?? false;
        if (get().isScanningDevice) {
          return 0;
        }

        set({ isScanningDevice: true });
        try {
          const result = await scanDeviceAudioTracks({ askPermission: true });

          if (result.status === 'unavailable') {
            set({ hasScannedDevice: true });
            return 0;
          }

          if (result.status === 'denied') {
            set({ hasScannedDevice: true });
            if (!silent) {
              get().showAlert(
                i18n.t('music.scanPermissionDeniedTitle', { defaultValue: 'İzin Gerekli' }),
                i18n.t('music.scanPermissionDeniedMessage', {
                  defaultValue: 'Cihazdaki ses dosyalarını taramak için medya erişim izni vermelisin.',
                }),
                'warning'
              );
            }
            return 0;
          }

          if (result.status === 'error') {
            if (!silent) {
              get().showAlert(
                i18n.t('common.error', { defaultValue: 'Hata' }),
                i18n.t('music.loadLocalError', { defaultValue: 'Lokal müzikleri eklerken bir hata oluştu.' }),
                'error'
              );
            }
            return 0;
          }

          const { localTracks } = get();
          const newTracks = result.tracks.filter(
            (lt) => !localTracks.some((p) => p.id === lt.id || p.url === lt.url)
          );

          const updatedLocal = newTracks.length > 0 ? [...localTracks, ...newTracks] : localTracks;
          set({
            hasScannedDevice: true,
            localTracks: updatedLocal,
            playlist: [...DEFAULT_TRACKS, ...updatedLocal],
          });

          if (!silent) {
            if (newTracks.length > 0) {
              get().showAlert(
                i18n.t('music.musicsAddedTitle', { defaultValue: 'Müzikler Eklendi' }),
                i18n.t('music.musicsAddedMessage', {
                  count: newTracks.length,
                  defaultValue: `${newTracks.length} adet yeni lokal şarkı kütüphanene eklendi! 🎉`,
                }),
                'music'
              );
            } else {
              get().showAlert(
                i18n.t('music.scanCompleteTitle', { defaultValue: 'Tarama Tamamlandı' }),
                i18n.t('music.scanNoNewMessage', {
                  defaultValue: 'Cihazında yeni ses dosyası bulunamadı.',
                }),
                'info'
              );
            }
          }

          return newTracks.length;
        } finally {
          set({ isScanningDevice: false });
        }
      },

      play: () => {
        const { currentTrack, playlist } = get();
        if (!currentTrack && playlist.length > 0) {
          set({ currentTrack: playlist[0], isPlaying: true });
        } else {
          set({ isPlaying: true });
        }
      },
      pause: () => set({ isPlaying: false }),

      next: () => {
        const { playlist, currentTrack, isShuffled } = get();
        if (!currentTrack) {
          if (playlist.length > 0) set({ currentTrack: playlist[0], isPlaying: true });
          return;
        }

        if (isShuffled) {
          const remainingTracks = playlist.filter(t => t.id !== currentTrack.id);
          const randomTrack = remainingTracks[Math.floor(Math.random() * remainingTracks.length)];
          set({ currentTrack: randomTrack || playlist[0], isPlaying: true });
          return;
        }

        const currentIndex = playlist.findIndex(t => t.id === currentTrack.id);
        const nextIndex = (currentIndex + 1) % playlist.length;
        set({ currentTrack: playlist[nextIndex], isPlaying: true });
      },

      prev: () => {
        const { playlist, currentTrack, isShuffled } = get();
        if (!currentTrack) {
          if (playlist.length > 0) set({ currentTrack: playlist[playlist.length - 1], isPlaying: true });
          return;
        }

        if (isShuffled) {
          const remainingTracks = playlist.filter(t => t.id !== currentTrack.id);
          const randomTrack = remainingTracks[Math.floor(Math.random() * remainingTracks.length)];
          set({ currentTrack: randomTrack || playlist[0], isPlaying: true });
          return;
        }

        const currentIndex = playlist.findIndex(t => t.id === currentTrack.id);
        const prevIndex = (currentIndex - 1 + playlist.length) % playlist.length;
        set({ currentTrack: playlist[prevIndex], isPlaying: true });
      },
    }),
    {
      name: 'music-storage',
      storage: createJSONStorage(() => mmkvStorage),
      // Persist ONLY: volume, myPlaylists, localTracks (string URI-based, safe to persist)
      // DO NOT persist: playlist (contains require() asset IDs that change every build)
      // DO NOT persist: currentTrack (same reason)
      partialize: (state) => ({
        volume: state.volume,
        myPlaylists: state.myPlaylists,
        localTracks: state.localTracks,
        favoriteTrackIds: state.favoriteTrackIds,
        hasScannedDevice: state.hasScannedDevice,
      }),
      merge: (persistedState: unknown, currentState) => {
        const state = persistedState as Partial<MusicState>;
        return {
          ...currentState,
          volume: state?.volume ?? currentState.volume,
          myPlaylists: state?.myPlaylists ?? [],
          localTracks: state?.localTracks ?? [],
          favoriteTrackIds: state?.favoriteTrackIds ?? [],
          hasScannedDevice: state?.hasScannedDevice ?? false,
          // Reconstruct full playlist: defaults (fresh require IDs) + persisted local tracks
          playlist: [...DEFAULT_TRACKS, ...(state?.localTracks ?? [])],
        };
      },
    }
  )
);
