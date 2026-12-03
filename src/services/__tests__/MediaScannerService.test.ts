import { Platform } from 'react-native';
import * as MediaLibrary from 'expo-media-library';
import { scanDeviceAudioTracks } from '../MediaScannerService';

describe('MediaScannerService', () => {
  const originalPlatform = Platform.OS;

  beforeEach(() => {
    jest.clearAllMocks();
    Object.defineProperty(Platform, 'OS', { value: 'android', configurable: true });
    (MediaLibrary.isAvailableAsync as jest.Mock).mockResolvedValue(true);
    (MediaLibrary.getPermissionsAsync as jest.Mock).mockResolvedValue({ granted: true });
    (MediaLibrary.requestPermissionsAsync as jest.Mock).mockResolvedValue({ granted: true });
  });

  afterAll(() => {
    Object.defineProperty(Platform, 'OS', { value: originalPlatform, configurable: true });
  });

  it('returns unavailable on web platform', async () => {
    Object.defineProperty(Platform, 'OS', { value: 'web', configurable: true });

    const result = await scanDeviceAudioTracks();

    expect(result).toEqual({ status: 'unavailable', tracks: [] });
    expect(MediaLibrary.getAssetsAsync).not.toHaveBeenCalled();
  });

  it('requests audio-only permission when not yet granted and returns denied if rejected', async () => {
    (MediaLibrary.getPermissionsAsync as jest.Mock).mockResolvedValue({ granted: false });
    (MediaLibrary.requestPermissionsAsync as jest.Mock).mockResolvedValue({ granted: false });

    const result = await scanDeviceAudioTracks();

    expect(MediaLibrary.getPermissionsAsync).toHaveBeenCalledWith(false, ['audio']);
    expect(MediaLibrary.requestPermissionsAsync).toHaveBeenCalledWith(false, ['audio']);
    expect(result).toEqual({ status: 'denied', tracks: [] });
  });

  it('paginates through audio assets and deduplicates by URI', async () => {
    (MediaLibrary.getAssetsAsync as jest.Mock)
      .mockResolvedValueOnce({
        assets: [
          { id: '1', filename: 'Midnight_City.mp3', uri: 'file:///music/midnight.mp3', duration: 243 },
          { id: '2', filename: 'Duplicate.mp3', uri: 'file:///music/midnight.mp3', duration: 243 },
        ],
        endCursor: 'cursor-1',
        hasNextPage: true,
        totalCount: 3,
      })
      .mockResolvedValueOnce({
        assets: [
          { id: '3', filename: 'Ambient_Drift.flac', uri: 'file:///music/ambient.flac', duration: 185 },
        ],
        endCursor: 'cursor-2',
        hasNextPage: false,
        totalCount: 3,
      });

    const result = await scanDeviceAudioTracks();

    expect(result.status).toBe('success');
    expect(result.tracks).toHaveLength(2);
    expect(result.tracks[0]).toMatchObject({
      id: 'file:///music/midnight.mp3',
      title: 'Midnight_City',
      url: 'file:///music/midnight.mp3',
      duration: 243,
      genre: 'Local',
    });
    expect(result.tracks[1]).toMatchObject({
      id: 'file:///music/ambient.flac',
      title: 'Ambient_Drift',
      url: 'file:///music/ambient.flac',
      duration: 185,
    });
    expect(MediaLibrary.getAssetsAsync).toHaveBeenCalledTimes(2);
    expect(MediaLibrary.getAssetsAsync).toHaveBeenNthCalledWith(2, expect.objectContaining({ after: 'cursor-1' }));
  });

  it('returns error status when MediaLibrary throws', async () => {
    (MediaLibrary.getAssetsAsync as jest.Mock).mockRejectedValue(new Error('Disk read failed'));

    const result = await scanDeviceAudioTracks();

    expect(result).toEqual({ status: 'error', tracks: [] });
  });
});
