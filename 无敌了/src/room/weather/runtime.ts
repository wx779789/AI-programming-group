import {
  browserLocation, fetchWeather, ipLocation, reverseGeocode,
  type WeatherLocation, type WeatherNow,
} from './api';

export interface WeatherUiState {
  phase: 'loading' | 'ready' | 'error';
  data?: WeatherNow;
  message?: string;
}

const REFRESH_MS = 10 * 60 * 1000;

export class WeatherRuntime {
  private timer = 0;
  private inFlight = false;
  private location: WeatherLocation | null = null;
  private state: WeatherUiState = { phase: 'loading', message: '正在定位…' };
  private lastFetchAt = 0;
  private visibilityHandler = () => {
    if (document.visibilityState === 'visible' && Date.now() - this.lastFetchAt > REFRESH_MS) {
      void this.refresh(false);
    }
  };

  constructor(private onChange: (state: WeatherUiState) => void) {}

  get current() { return this.state; }
  get resolvedLocation() { return this.location; }

  start() {
    void this.refresh(true);
    this.timer = window.setInterval(() => void this.refresh(false), REFRESH_MS);
    document.addEventListener('visibilitychange', this.visibilityHandler);
  }

  stop() {
    window.clearInterval(this.timer);
    document.removeEventListener('visibilitychange', this.visibilityHandler);
  }

  /** Re-read the device position once and fetch weather for it. */
  retry() {
    this.location = null;
    void this.refresh(true);
  }

  async refresh(redetect: boolean) {
    if (this.inFlight) return;
    this.inFlight = true;
    const previous = this.state;
    if (!previous.data) this.emit({ phase: 'loading', message: redetect ? '正在获取当前位置…' : '正在获取实时天气…' });
    try {
      let location = this.location;
      if (!location || redetect) {
        try {
          location = await browserLocation();
          if (!location.name) {
            const name = await reverseGeocode(location.latitude, location.longitude);
            location = { ...location, name: name || '当前位置' };
          }
        } catch {
          location = await ipLocation();
          if (!location.name) location = { ...location, name: '当前位置' };
        }
        this.location = location;
        if (!previous.data) this.emit({ phase: 'loading', message: '正在获取实时天气…' });
      }
      const data = await fetchWeather(location);
      this.lastFetchAt = Date.now();
      this.emit({ phase: 'ready', data });
    } catch (error) {
      const raw = error instanceof Error ? error.message : '';
      const message = /无法获取当前位置|定位|定位权限|浏览器不支持定位/.test(raw)
        ? raw
        : '天气服务暂时不可用，请稍后重试';
      if (this.state.data) this.emit({ phase: 'ready', data: this.state.data, message: '天气更新失败，稍后自动重试' });
      else this.emit({ phase: 'error', message });
    } finally {
      this.inFlight = false;
    }
  }

  private emit(state: WeatherUiState) {
    this.state = state;
    this.onChange(state);
  }
}
