import { useMusicStore } from '../musicStore';
import { scanDeviceAudioTracks } from '../../services/MediaScannerService';

jest.mock('../../services/MediaScannerService', () => ({
  scanDeviceAudioTracks: jest.fn(),
}));

describe('useMusicStore.scanDeviceMusic', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    useMusicStore.setState({
      localTracks: [],
      playlist: [],
      hasScannedDevice: false,
      isScanningDevice: false,
      alertVisible: false,
      alertConfig: null,
    });
  });

  it('indexes device audio silently on first launch and marks hasScannedDevice true', async () => {
    (scanDeviceAudioTracks as jest.Mock).mockResolvedValue({
      status: 'success',
      tracks: [
        {
          id: 'file:///music/song1.mp3',
          title: 'song1',
          artist: 'Local Files',
          url: 'file:///music/song1.mp3',
          duration: 200,
          genre: 'Local',
        },
      ],
    });

    const addedCount = await useMusicStore.getState().scanDeviceMusic({ silent: true });
    const state = useMusicStore.getState();

    expect(addedCount).toBe(1);
    expect(state.hasScannedDevice).toBe(true);
    expect(state.isScanningDevice).toBe(false);
    expect(state.localTracks).toHaveLength(1);
    expect(state.playlist).toHaveLength(1);
    expect(state.alertVisible).toBe(false);
  });

  it('deduplicates against existing localTracks and preserves existing metadata', async () => {
    const existingTrack = {
      id: 'file:///music/song1.mp3',
      title: 'song1',
      artist: 'Local Files',
      url: 'file:///music/song1.mp3',
      duration: 200,
      genre: 'Local',
      lyrics: 'Saved lyrics',
    };
    useMusicStore.setState({
      localTracks: [existingTrack],
      playlist: [existingTrack],
    });

    (scanDeviceAudioTracks as jest.Mock).mockResolvedValue({
      status: 'success',
      tracks: [
        { ...existingTrack, lyrics: undefined },
        {
          id: 'file:///music/song2.mp3',
          title: 'song2',
          artist: 'Local Files',
          url: 'file:///music/song2.mp3',
          duration: 150,
          genre: 'Local',
        },
      ],
    });

    const addedCount = await useMusicStore.getState().scanDeviceMusic({ silent: false });
    const state = useMusicStore.getState();

    expect(addedCount).toBe(1);
    expect(state.localTracks).toHaveLength(2);
    expect(state.localTracks[0].lyrics).toBe('Saved lyrics');
    expect(state.alertVisible).toBe(true);
    expect(state.alertConfig?.type).toBe('music');
  });

  it('marks hasScannedDevice true without showing alert when permission is denied silently', async () => {
    (scanDeviceAudioTracks as jest.Mock).mockResolvedValue({
      status: 'denied',
      tracks: [],
    });

    const addedCount = await useMusicStore.getState().scanDeviceMusic({ silent: true });
    const state = useMusicStore.getState();

    expect(addedCount).toBe(0);
    expect(state.hasScannedDevice).toBe(true);
    expect(state.alertVisible).toBe(false);
  });

  it('shows warning alert when permission is denied during manual scan', async () => {
    (scanDeviceAudioTracks as jest.Mock).mockResolvedValue({
      status: 'denied',
      tracks: [],
    });

    await useMusicStore.getState().scanDeviceMusic({ silent: false });
    const state = useMusicStore.getState();

    expect(state.alertVisible).toBe(true);
    expect(state.alertConfig?.type).toBe('warning');
  });
});
