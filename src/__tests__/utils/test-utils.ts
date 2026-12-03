/**
 * Test Utilities for Aurora
 * Common helper functions for testing
 */

import type { Track, UserPlaylist } from '../../store/musicStore';
import type { ChatMessage } from '../../types/chat';

/**
 * Common Mocks for Native Modules
 */
export const setupNativeMocks = () => {
  jest.mock('@react-native-async-storage/async-storage', () => ({
    getItem: jest.fn(),
    setItem: jest.fn(),
    removeItem: jest.fn(),
    clear: jest.fn(),
    getAllKeys: jest.fn(),
    multiGet: jest.fn(),
    multiSet: jest.fn(),
    multiRemove: jest.fn(),
  }));

  jest.mock('expo-secure-store', () => ({
    getItemAsync: jest.fn(),
    setItemAsync: jest.fn(),
    deleteItemAsync: jest.fn(),
    isAvailableAsync: jest.fn().mockResolvedValue(true),
  }));
};

/**
 * Wait for a specific amount of time
 */
export const waitForTime = (ms: number) =>
  new Promise(resolve => setTimeout(resolve, ms));

/**
 * Wait for all pending promises to resolve
 */
export const flushPromises = () => new Promise(setImmediate);

/**
 * Mock Date constructor to return a specific date
 */
export const mockDate = (date: string | Date) => {
  const OriginalDate = global.Date;
  global.Date = jest.fn(() => new OriginalDate(date)) as unknown as DateConstructor;
  global.Date.now = jest.fn(() => new OriginalDate(date).getTime());
  global.Date.parse = jest.fn((str) => OriginalDate.parse(str));
  global.Date.UTC = jest.fn((...args) => OriginalDate.UTC(...args));
  return () => {
    global.Date = OriginalDate;
  };
};

/**
 * Create a mock music track object
 */
export const createMockTrack = (overrides?: Partial<Track>): Track => ({
  id: `track-${Date.now()}-${Math.random()}`,
  title: 'Test Track',
  artist: 'Test Artist',
  url: 'file:///test/track.mp3',
  duration: 180,
  genre: 'Local',
  ...overrides,
});

/**
 * Create a mock user playlist object
 */
export const createMockPlaylist = (overrides?: Partial<UserPlaylist>): UserPlaylist => ({
  id: `playlist-${Date.now()}`,
  name: 'Test Playlist',
  trackIds: [],
  ...overrides,
});

/**
 * Create a mock chat message object
 */
export const createMockChatMessage = (overrides?: Partial<ChatMessage>): ChatMessage => ({
  id: `msg-${Date.now()}`,
  text: 'Test message',
  role: 'user',
  timestamp: Date.now(),
  ...overrides,
});

/**
 * Format seconds to H:MM:SS or MM:SS
 */
export const formatDuration = (seconds: number): string => {
  const hrs = Math.floor(seconds / 3600);
  const mins = Math.floor((seconds % 3600) / 60);
  const secs = seconds % 60;
  return hrs > 0
    ? `${hrs}:${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`
    : `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
};

export default {
  waitForTime,
  flushPromises,
  mockDate,
  createMockTrack,
  createMockPlaylist,
  createMockChatMessage,
  formatDuration,
};
