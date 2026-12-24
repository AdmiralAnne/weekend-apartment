export interface AudioTrack {
  id: string;
  title: string;
  artist?: string;
  mood?: string;
  src: string;
  duration?: string;
  credit?: string;
  enabled: boolean;
}

/**
 * Local MP3 tracks served from public/audio/ with byte-range streaming
 * (excluded from service-worker precaching).
 */
export const TRACKS: AudioTrack[] = [
  {
    id: 'track-01',
    title: 'Sonder',
    src: '/audio/track-01.mp3',
    duration: '3:09',
    enabled: true,
  },
  {
    id: 'track-02',
    title: 'Lost and Found',
    src: '/audio/track-02.mp3',
    duration: '2:39',
    enabled: true,
  },
  {
    id: 'track-03',
    title: 'Purple Dream',
    src: '/audio/track-03.mp3',
    duration: '2:15',
    enabled: true,
  },
  {
    id: 'track-04',
    title: 'Awakening Dew',
    src: '/audio/track-04.mp3',
    duration: '2:21',
    enabled: true,
  },
  {
    id: 'track-05',
    title: 'Daydreams',
    src: '/audio/track-05.mp3',
    duration: '3:22',
    enabled: true,
  },
  {
    id: 'track-06',
    title: 'Morning Routine',
    src: '/audio/track-06.mp3',
    duration: '2:00',
    enabled: true,
  },
];

export const ENABLED_TRACKS = TRACKS.filter((t) => t.enabled);
