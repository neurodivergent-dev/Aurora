import { Platform } from 'react-native';
import * as MediaLibrary from 'expo-media-library';
import type { Track } from '../store/musicStore';
import i18n from '../i18n/i18n';
import logger from '../utils/logger';

export type MediaScanStatus = 'success' | 'denied' | 'unavailable' | 'error';

export interface MediaScanResult {
  status: MediaScanStatus;
  tracks: Track[];
}

export interface ScanDeviceAudioOptions {
  askPermission?: boolean;
  pageSize?: number;
  maxAssets?: number;
}

const DEFAULT_PAGE_SIZE = 100;
const DEFAULT_MAX_ASSETS = 5000;

/**
 * Normalizes an audio filename into a clean display title.
 */
function formatTrackTitle(filename?: string | null): string {
  if (!filename) {
    return i18n.t('music.unknownTrack');
  }
  const stripped = filename.replace(/\.[^/.]+$/, '').trim();
  return stripped || i18n.t('music.unknownTrack');
}

/**
 * Maps a MediaLibrary audio asset to an Aurora Track item.
 */
function mapAssetToTrack(asset: MediaLibrary.Asset): Track {
  return {
    id: asset.uri,
    title: formatTrackTitle(asset.filename),
    artist: i18n.t('playlist_screen.localFiles'),
    url: asset.uri,
    duration: typeof asset.duration === 'number' && asset.duration > 0 ? asset.duration : 0,
    genre: 'Local',
  };
}

/**
 * Scans the device media library for audio files using expo-media-library.
 * Uses audio-only granular permissions on Android 13+.
 */
export async function scanDeviceAudioTracks(
  options: ScanDeviceAudioOptions = {}
): Promise<MediaScanResult> {
  const {
    askPermission = true,
    pageSize = DEFAULT_PAGE_SIZE,
    maxAssets = DEFAULT_MAX_ASSETS,
  } = options;

  try {
    if (Platform.OS === 'web') {
      return { status: 'unavailable', tracks: [] };
    }

    const available = await MediaLibrary.isAvailableAsync();
    if (!available) {
      return { status: 'unavailable', tracks: [] };
    }

    let permission = await MediaLibrary.getPermissionsAsync(false, ['audio']);
    if (!permission.granted && askPermission) {
      permission = await MediaLibrary.requestPermissionsAsync(false, ['audio']);
    }

    if (!permission.granted) {
      logger.info('Audio media library permission not granted', 'MediaScanner');
      return { status: 'denied', tracks: [] };
    }

    const tracks: Track[] = [];
    const seenUris = new Set<string>();
    let after: string | undefined;
    let hasNextPage = true;

    while (hasNextPage && tracks.length < maxAssets) {
      const page = await MediaLibrary.getAssetsAsync({
        mediaType: MediaLibrary.MediaType.audio,
        first: pageSize,
        after,
        sortBy: [[MediaLibrary.SortBy.modificationTime, false]],
      });

      for (const asset of page.assets) {
        if (!asset.uri || seenUris.has(asset.uri)) {
          continue;
        }
        seenUris.add(asset.uri);
        tracks.push(mapAssetToTrack(asset));
        if (tracks.length >= maxAssets) {
          break;
        }
      }

      if (!page.hasNextPage || !page.endCursor || page.endCursor === after) {
        hasNextPage = false;
      } else {
        after = page.endCursor;
      }
    }

    logger.info(`Device audio scan complete. Indexed ${tracks.length} tracks.`, 'MediaScanner');
    return { status: 'success', tracks };
  } catch (error) {
    logger.error(`Device audio scan failed: ${error}`, 'MediaScanner');
    return { status: 'error', tracks: [] };
  }
}
