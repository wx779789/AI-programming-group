import type { WeatherCategory, WeatherNow } from '../weather/api';
import type { WeatherUiState } from '../weather/runtime';

const esc = (s: unknown) => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));

const iconPaths: Record<WeatherCategory, string> = {
  clear: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M4.9 4.9l1.4 1.4m11.4 11.4 1.4 1.4M2 12h2m16 0h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
  partly: '<path d="M8 17h9a4 4 0 0 0 .6-7.95A5.5 5.5 0 0 0 7 8.6 4.2 4.2 0 0 0 8 17z"/><path d="M17 4v2m3.2-.2-1.4 1.4M22 10h-2"/>',
  cloudy: '<path d="M6 18h11a4 4 0 0 0 .5-7.96A6 6 0 0 0 6.1 8.7 4.7 4.7 0 0 0 6 18z"/>',
  fog: '<path d="M5 9h14M4 13h16M6 17h12M7 21h10"/>',
  drizzle: '<path d="M6 15h11a3.6 3.6 0 0 0 .4-7.18A5.4 5.4 0 0 0 6.3 6.8 4.3 4.3 0 0 0 6 15z"/><path d="M9 18v1m4-2v2m4-2v1"/>',
  rain: '<path d="M6 15h11a3.6 3.6 0 0 0 .4-7.18A5.4 5.4 0 0 0 6.3 6.8 4.3 4.3 0 0 0 6 15z"/><path d="m8 18-1 3m5-3-1 3m5-3-1 3"/>',
  snow: '<path d="M6 15h11a3.6 3.6 0 0 0 .4-7.18A5.4 5.4 0 0 0 6.3 6.8 4.3 4.3 0 0 0 6 15z"/><path d="M8 19v2m-1.5-1.2 3-1.6m0 1.2v2m1.5-1.2-3-1.6M16 19v2m-1.5-1.2 3-1.6m0 1.2v2m1.5-1.2-3-1.6"/>',
  thunder: '<path d="M6 14h11a3.6 3.6 0 0 0 .4-7.18A5.4 5.4 0 0 0 6.3 5.8 4.3 4.3 0 0 0 6 14z"/><path d="m12 14-2 4h3l-1 4 4-6h-3l1-2"/>',
};
const moon = '<path d="M19 14.5A7.5 7.5 0 0 1 9.5 5a7.5 7.5 0 1 0 9.5 9.5z"/>';
const refresh = '<path d="M4 11a8 8 0 1 1 2 7M4 5v6h6"/>';

function icon(category: WeatherCategory, isDay: boolean) {
  if (!isDay && category === 'clear') return moon;
  if (!isDay && category === 'partly') return '<path d="M19 14.5A7.5 7.5 0 0 1 9.5 5a7.5 7.5 0 1 0 9.5 9.5z"/><path d="M8 17h8a3.5 3.5 0 0 0 .4-6.98A5 5 0 0 0 7 10.2 3.8 3.8 0 0 0 8 17z"/>';
  return iconPaths[category];
}

function svg(paths: string) {
  return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + paths + '</svg>';
}

export class WeatherWidget {
  readonly element: HTMLDivElement;
  private onRetry: () => void;

  constructor(viewport: HTMLElement, onRetry: () => void) {
    this.onRetry = onRetry;
    this.element = document.createElement('div');
    this.element.className = 'weather-chip';
    this.element.hidden = true;
    this.element.setAttribute('role', 'status');
    this.element.setAttribute('aria-live', 'polite');
    this.element.addEventListener('click', (event) => {
      const target = event.target as HTMLElement;
      if (target.closest('[data-weather-retry]')) this.onRetry();
    });
    viewport.appendChild(this.element);
  }

  update(state: WeatherUiState) {
    const el = this.element;
    if (state.phase === 'loading' && !state.data) {
      el.hidden = false;
      el.dataset.phase = 'loading';
      el.innerHTML = '<div class="weather-loading"><span class="weather-spinner" aria-hidden="true"></span><div><small>实时天气</small><strong>' + esc(state.message || '正在定位…') + '</strong><span>正在获取当地天气</span></div></div>';
      return;
    }
    if (state.phase === 'error' && !state.data) {
      el.hidden = false;
      el.dataset.phase = 'error';
      el.innerHTML = '<div class="weather-copy"><small>实时天气</small><strong>暂时不可用</strong><span>' + esc(state.message || '无法获取当前位置') + '</span></div>' +
        '<button class="weather-retry" type="button" data-weather-retry title="重新定位并刷新天气">' + svg(refresh) + '</button>';
      return;
    }
    if (state.data) {
      el.hidden = false;
      el.dataset.phase = 'ready';
      const data = state.data;
      el.innerHTML = this.readyMarkup(data, state.message);
    }
  }

  private readyMarkup(data: WeatherNow, message?: string) {
    const temp = Math.round(data.temperature);
    const meta = [data.location.name || '当前位置', data.localClock ? '当地 ' + data.localClock : '']
      .filter(Boolean).join(' · ');
    const stale = message ? '<span class="weather-stale">' + esc(message) + '</span>' : '';
    const locationSource = data.location.source === 'gps'
      ? 'BigDataCloud'
      : (data.location.provider || 'IP 定位');
    const attribution = 'Open-Meteo · ' + locationSource;
    return '<div class="weather-main">' +
      '<span class="weather-glyph">' + svg(icon(data.category, data.isDay)) + '</span>' +
      '<div class="weather-copy"><small>实时天气 <span class="weather-dot"></span></small>' +
      '<strong><b>' + temp + '</b>°C <em>' + esc(data.label) + '</em></strong>' +
      '<span class="weather-location" title="' + esc(data.location.name || '当前位置') + '">' + esc(meta) + '</span>' + stale + '</div>' +
      '</div>' +
      '<div class="weather-source" title="天气数据：Open-Meteo；定位：BigDataCloud / ipinfo.io / GeoJS / ipwho.is">' + attribution + '</div>' +
      '<button class="weather-retry" type="button" data-weather-retry title="重新定位并刷新天气">' + svg(refresh) + '</button>';
  }
}
