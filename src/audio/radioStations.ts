export type AudioMode = 'tracks' | 'radio';

export type RadioStatus = 'idle' | 'connecting' | 'playing' | 'error';

export interface RadioStation {
  readonly id: string;
  readonly title: string;
  readonly subtitle: string;
  readonly url: string;
  readonly fallbackUrl?: string;
}

export const RADIO_STATIONS: readonly RadioStation[] = [
  {
    id: 'retro',
    title: 'Retro Radio',
    subtitle: 'Live Stream',
    url: 'https://a5.asurahosting.com:8150/radio.mp3',
  },
  {
    id: 'lofi',
    title: 'Lofi Radio',
    subtitle: 'Live Stream',
    url: 'https://usa9.fastcast4u.com/proxy/jamz?mp=/1',
    fallbackUrl: 'https://usa9.fastcast4u.com/proxy/jamz',
  },
  {
    id: 'station-3',
    title: 'Squad Radio',
    subtitle: 'Live Stream',
    url: 'https://stream-178.surfernetwork.com/oaqigxpfjzqvv',
  },
] as const;

export type RadioStationId = (typeof RADIO_STATIONS)[number]['id'];
