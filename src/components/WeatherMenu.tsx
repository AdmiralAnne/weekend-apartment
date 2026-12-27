import { useEffect } from 'react';
import { X } from 'lucide-react';
import {
  formatTimeOfDayLabel,
  formatWeatherLabel,
  TIME_OF_DAY_OPTIONS,
  WEATHER_OPTIONS,
  type TimeMode,
  type TimeOfDay,
  type WeatherKind,
} from '../lib/atmosphere';

interface WeatherMenuProps {
  open: boolean;
  timeMode: TimeMode;
  resolvedTimeOfDay: TimeOfDay;
  weather: WeatherKind;
  onSelectTimeMode: (mode: TimeMode) => void;
  onSelectWeather: (weather: WeatherKind) => void;
  onClose: () => void;
}

function PixelTimeIcon({ kind }: { kind: TimeOfDay }) {
  if (kind === 'dusk') {
    return (
      <svg
        className="pixel-art shrink-0"
        width="16"
        height="16"
        viewBox="0 0 12 12"
        shapeRendering="crispEdges"
        aria-hidden="true"
      >
        <rect x="4" y="4" width="4" height="3" fill="#E8A849" />
        <rect x="3" y="5" width="6" height="2" fill="#F29E6E" />
        <rect x="5" y="2" width="2" height="1" fill="#E8A849" />
        <rect x="1" y="7" width="10" height="1" fill="#1C1917" />
        <rect x="2" y="9" width="8" height="1" fill="#9E7088" />
      </svg>
    );
  }
  if (kind === 'night') {
    return (
      <svg
        className="pixel-art shrink-0"
        width="16"
        height="16"
        viewBox="0 0 12 12"
        shapeRendering="crispEdges"
        aria-hidden="true"
      >
        <rect x="4" y="2" width="3" height="8" fill="#474368" />
        <rect x="3" y="3" width="4" height="6" fill="#474368" />
        <rect x="6" y="3" width="2" height="6" fill="#FFE680" />
        <rect x="8" y="2" width="1" height="1" fill="#1C1917" />
        <rect x="9" y="5" width="1" height="1" fill="#1C1917" />
      </svg>
    );
  }
  // morning
  return (
    <svg
      className="pixel-art shrink-0"
      width="16"
      height="16"
      viewBox="0 0 12 12"
      shapeRendering="crispEdges"
      aria-hidden="true"
    >
      <rect x="5" y="1" width="2" height="1" fill="#D48C28" />
      <rect x="5" y="10" width="2" height="1" fill="#D48C28" />
      <rect x="1" y="5" width="1" height="2" fill="#D48C28" />
      <rect x="10" y="5" width="1" height="2" fill="#D48C28" />
      <rect x="4" y="3" width="4" height="6" fill="#E8A849" />
      <rect x="3" y="4" width="6" height="4" fill="#E8A849" />
      <rect x="4" y="4" width="4" height="4" fill="#FFE680" />
    </svg>
  );
}

function PixelClockDot() {
  return (
    <svg
      className="pixel-art shrink-0"
      width="14"
      height="14"
      viewBox="0 0 12 12"
      shapeRendering="crispEdges"
      aria-hidden="true"
    >
      <rect x="3" y="1" width="6" height="10" fill="#1C1917" />
      <rect x="1" y="3" width="10" height="6" fill="#1C1917" />
      <rect x="3" y="2" width="6" height="8" fill="#FFFDF7" />
      <rect x="2" y="3" width="8" height="6" fill="#FFFDF7" />
      <rect x="5" y="3" width="2" height="4" fill="#1C1917" />
      <rect x="6" y="6" width="3" height="1" fill="#1C1917" />
    </svg>
  );
}

function PixelWeatherIcon({ kind }: { kind: WeatherKind }) {
  if (kind === 'rain') {
    return (
      <svg
        className="pixel-art shrink-0"
        width="16"
        height="16"
        viewBox="0 0 12 12"
        shapeRendering="crispEdges"
        aria-hidden="true"
      >
        <rect x="3" y="2" width="5" height="3" fill="#6F7E8D" />
        <rect x="2" y="4" width="8" height="3" fill="#8C9AA8" />
        <rect x="3" y="8" width="1" height="2" fill="#2D5D9B" />
        <rect x="6" y="8" width="1" height="2" fill="#2D5D9B" />
        <rect x="8" y="9" width="1" height="2" fill="#2D5D9B" />
      </svg>
    );
  }
  if (kind === 'storm') {
    return (
      <svg
        className="pixel-art shrink-0"
        width="16"
        height="16"
        viewBox="0 0 12 12"
        shapeRendering="crispEdges"
        aria-hidden="true"
      >
        <rect x="3" y="1" width="5" height="3" fill="#363E59" />
        <rect x="2" y="3" width="8" height="3" fill="#495270" />
        <rect x="6" y="5" width="2" height="3" fill="#E8A849" />
        <rect x="5" y="7" width="3" height="1" fill="#FFE680" />
        <rect x="4" y="8" width="2" height="3" fill="#E8A849" />
      </svg>
    );
  }
  if (kind === 'snow') {
    return (
      <svg
        className="pixel-art shrink-0"
        width="16"
        height="16"
        viewBox="0 0 12 12"
        shapeRendering="crispEdges"
        aria-hidden="true"
      >
        <rect x="5" y="1" width="2" height="10" fill="#6F87B0" />
        <rect x="1" y="5" width="10" height="2" fill="#6F87B0" />
        <rect x="3" y="3" width="2" height="2" fill="#9DB4D6" />
        <rect x="7" y="3" width="2" height="2" fill="#9DB4D6" />
        <rect x="3" y="7" width="2" height="2" fill="#9DB4D6" />
        <rect x="7" y="7" width="2" height="2" fill="#9DB4D6" />
        <rect x="5" y="5" width="2" height="2" fill="#FFFDF7" />
      </svg>
    );
  }
  // clear
  return (
    <svg
      className="pixel-art shrink-0"
      width="16"
      height="16"
      viewBox="0 0 12 12"
      shapeRendering="crispEdges"
      aria-hidden="true"
    >
      <rect x="3" y="2" width="6" height="2" fill="#9EC6E3" />
      <rect x="2" y="4" width="8" height="4" fill="#CBE2F2" />
      <rect x="4" y="3" width="4" height="4" fill="#FFE680" />
      <rect x="5" y="2" width="2" height="1" fill="#F4C97A" />
      <rect x="3" y="8" width="6" height="2" fill="#9EC6E3" />
    </svg>
  );
}

/**
 * Compact pixel-bordered Atmosphere menu decoupling Time of Day (AUTO / MORNING / DUSK / NIGHT)
 * from Weather (CLEAR / RAIN / STORM / SNOW). History/Back closing is managed by App.tsx pushNav.
 */
export function WeatherMenu({
  open,
  timeMode,
  resolvedTimeOfDay,
  weather,
  onSelectTimeMode,
  onSelectWeather,
  onClose,
}: WeatherMenuProps) {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const isAuto = timeMode === 'auto';
  const resolvedLabel = formatTimeOfDayLabel(resolvedTimeOfDay);

  return (
    <div
      className="fixed inset-0 z-50 flex items-start sm:items-center justify-center bg-[#1C1917]/45 p-3 pt-[max(calc(env(safe-area-inset-top,0px)+52px),56px)] sm:p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="weather-menu-title"
    >
      <div
        className="w-full max-w-[348px] bg-[#F8F4EC] border-[2px] border-[#1C1917] shadow-[4px_4px_0_#1C1917] text-[#1C1917] overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-3.5 py-2.5 bg-[#EFE7D4] border-b-2 border-[#1C1917] flex items-center justify-between gap-2">
          <div className="min-w-0">
            <h2 id="weather-menu-title" className="font-pixel text-[11px] leading-tight tracking-wide">
              ATMOSPHERE
            </h2>
            <p className="font-pixel text-[8px] text-[#5C554F] mt-0.5 leading-none">
              {resolvedLabel} · {formatWeatherLabel(weather)}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close atmosphere menu"
            className="zine-btn-sm bg-[#FFFDF7] text-[#1C1917] min-w-[40px] min-h-[40px] flex items-center justify-center shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-3.5 flex flex-col gap-3.5">
          {/* Section 1: TIME OF DAY */}
          <section aria-label="Time of day">
            <p className="font-pixel text-[9px] text-[#5C554F] tracking-wider mb-2">
              TIME OF DAY
            </p>

            <button
              type="button"
              onClick={() => onSelectTimeMode('auto')}
              aria-pressed={isAuto}
              className={`zine-btn-sm w-full min-h-[42px] px-3 mb-2 flex items-center justify-center gap-2 font-pixel text-[9px] ${
                isAuto
                  ? 'bg-[#FFE194] text-[#1C1917]'
                  : 'bg-[#FFFDF7] text-[#4E4944]'
              }`}
            >
              <PixelClockDot />
              <span>AUTO · {resolvedLabel}</span>
            </button>

            <div className="grid grid-cols-3 gap-1.5">
              {TIME_OF_DAY_OPTIONS.map((opt) => {
                const active = timeMode === opt;
                return (
                  <button
                    key={opt}
                    type="button"
                    onClick={() => onSelectTimeMode(opt)}
                    aria-pressed={active}
                    className={`zine-btn-sm min-h-[44px] px-1.5 py-1.5 flex flex-col items-center justify-center gap-1 font-pixel text-[8px] leading-none ${
                      active
                        ? 'bg-[#E8A849] text-[#1C1917]'
                        : 'bg-[#FFFDF7] text-[#4E4944]'
                    }`}
                  >
                    <PixelTimeIcon kind={opt} />
                    <span>{formatTimeOfDayLabel(opt)}</span>
                  </button>
                );
              })}
            </div>
          </section>

          <div className="border-t border-[#1C1917]/20" aria-hidden="true" />

          {/* Section 2: WEATHER */}
          <section aria-label="Weather">
            <p className="font-pixel text-[9px] text-[#5C554F] tracking-wider mb-2">
              WEATHER
            </p>

            <div className="grid grid-cols-2 gap-1.5">
              {WEATHER_OPTIONS.map((opt) => {
                const active = weather === opt;
                return (
                  <button
                    key={opt}
                    type="button"
                    onClick={() => onSelectWeather(opt)}
                    aria-pressed={active}
                    className={`zine-btn-sm min-h-[44px] px-2.5 flex items-center justify-center gap-2 font-pixel text-[9px] leading-none ${
                      active
                        ? 'bg-[#2D5D9B] text-[#FFFDF7]'
                        : 'bg-[#FFFDF7] text-[#1C1917]'
                    }`}
                  >
                    <PixelWeatherIcon kind={opt} />
                    <span>{formatWeatherLabel(opt)}</span>
                  </button>
                );
              })}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
