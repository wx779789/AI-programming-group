export type WeatherCategory = 'clear' | 'partly' | 'cloudy' | 'fog' | 'drizzle' | 'rain' | 'snow' | 'thunder';

export interface WeatherLocation {
  latitude: number;
  longitude: number;
  name: string;
  source: 'gps' | 'ip';
  provider?: string;
}

export interface WeatherNow {
  code: number;
  label: string;
  category: WeatherCategory;
  temperature: number;
  isDay: boolean;
  windSpeed: number;
  precipitation: number;
  cloudCover: number;
  timezone: string;
  localClock: string;
  location: WeatherLocation;
  updatedAt: number;
  source: string;
}

export interface WeatherDescription { label: string; category: WeatherCategory; }

const GPS_TIMEOUT = 8000;
const REQUEST_TIMEOUT = 9000;

function fetchJson<T>(url: string, timeoutMs = REQUEST_TIMEOUT): Promise<T> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);
  return fetch(url, { signal: controller.signal, headers: { Accept: 'application/json' } })
    .then(async response => {
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      return await response.json() as T;
    })
    .finally(() => window.clearTimeout(timer));
}

/** WMO weather interpretation codes from the Open-Meteo response. */
export function describeWeather(code: number): WeatherDescription {
  if (code === 0) return { label: '晴朗', category: 'clear' };
  if (code === 1) return { label: '大部晴朗', category: 'clear' };
  if (code === 2) return { label: '多云', category: 'partly' };
  if (code === 3) return { label: '阴', category: 'cloudy' };
  if (code === 45 || code === 48) return { label: '雾', category: 'fog' };
  if ([51, 53, 55, 56, 57].includes(code)) return { label: '毛毛雨', category: 'drizzle' };
  if ([61, 63, 65, 66, 67].includes(code)) {
    return { label: code === 61 ? '小雨' : code === 63 ? '中雨' : '大雨', category: 'rain' };
  }
  if ([71, 73, 75, 77].includes(code)) {
    return { label: code === 71 ? '小雪' : code === 73 ? '中雪' : '大雪', category: 'snow' };
  }
  if ([80, 81, 82].includes(code)) return { label: '阵雨', category: 'rain' };
  if ([85, 86].includes(code)) return { label: '阵雪', category: 'snow' };
  if ([95, 96, 99].includes(code)) return { label: '雷雨', category: 'thunder' };
  return { label: '多云', category: 'partly' };
}

export function browserLocation(): Promise<WeatherLocation> {
  return new Promise((resolve, reject) => {
    if (!('geolocation' in navigator)) {
      reject(new Error('浏览器不支持定位'));
      return;
    }
    navigator.geolocation.getCurrentPosition(
      pos => resolve({
        latitude: pos.coords.latitude,
        longitude: pos.coords.longitude,
        name: '',
        source: 'gps',
      }),
      err => {
        const message = err.code === 1 ? '定位权限未开启' : err.code === 2 ? '暂时无法获取当前位置' : '定位超时';
        reject(new Error(message));
      },
      { enableHighAccuracy: false, maximumAge: 300000, timeout: GPS_TIMEOUT },
    );
  });
}

/** Friendly place name for a GPS coordinate. Failure is non-fatal. */
export async function reverseGeocode(latitude: number, longitude: number): Promise<string> {
  try {
    const url = 'https://api.bigdatacloud.net/data/reverse-geocode-client?latitude='
      + encodeURIComponent(latitude) + '&longitude=' + encodeURIComponent(longitude) + '&localityLanguage=zh';
    const data = await fetchJson<any>(url, 6000);
    return String(data.city || data.locality || data.principalSubdivision || data.countryName || '').trim();
  } catch {
    return '';
  }
}

async function ipinfoLocation(): Promise<WeatherLocation> {
  const data = await fetchJson<any>('https://ipinfo.io/json', 6000);
  const [latitude, longitude] = String(data.loc || '').split(',').map(Number);
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) throw new Error('invalid ipinfo coordinates');
  return {
    latitude, longitude,
    name: String(data.city || data.region || data.country || '').trim(),
    source: 'ip', provider: 'ipinfo.io',
  };
}

async function geojsLocation(): Promise<WeatherLocation> {
  const data = await fetchJson<any>('https://get.geojs.io/v1/ip/geo.json', 6000);
  const latitude = Number(data.latitude), longitude = Number(data.longitude);
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) throw new Error('invalid GeoJS coordinates');
  return {
    latitude, longitude,
    name: String(data.city || data.region || data.country || '').trim(),
    source: 'ip', provider: 'geojs.io',
  };
}

async function ipwhoLocation(): Promise<WeatherLocation> {
  const data = await fetchJson<any>('https://ipwho.is/', 6000);
  if (data?.success === false) throw new Error('ip lookup failed');
  const latitude = Number(data.latitude), longitude = Number(data.longitude);
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) throw new Error('invalid IP coordinates');
  return {
    latitude, longitude,
    name: String(data.city || data.region || data.country || '').trim(),
    source: 'ip', provider: 'ipwho.is',
  };
}

/**
 * IP-based fallback when the user declines/unavailable geolocation.
 * Free IP services have independent rate limits, so try several in order.
 */
export async function ipLocation(): Promise<WeatherLocation> {
  for (const provider of [ipinfoLocation, geojsLocation, ipwhoLocation]) {
    try {
      return await provider();
    } catch {
      // Try the next provider.
    }
  }
  throw new Error('无法获取当前位置');
}

export async function fetchWeather(location: WeatherLocation): Promise<WeatherNow> {
  const url = new URL('https://api.open-meteo.com/v1/forecast');
  url.searchParams.set('latitude', String(location.latitude));
  url.searchParams.set('longitude', String(location.longitude));
  url.searchParams.set('current', 'temperature_2m,relative_humidity_2m,apparent_temperature,is_day,precipitation,weather_code,cloud_cover,wind_speed_10m');
  url.searchParams.set('timezone', 'auto');
  url.searchParams.set('forecast_days', '1');
  const data = await fetchJson<any>(url.toString(), REQUEST_TIMEOUT);
  const current = data?.current;
  if (!current) throw new Error('天气数据格式不正确');
  const code = Number(current.weather_code ?? 0);
  const description = describeWeather(code);
  const timezone = String(data.timezone || '');
  let localClock = '';
  try {
    localClock = new Intl.DateTimeFormat('zh-CN', {
      hour: '2-digit', minute: '2-digit', hour12: false,
      ...(timezone ? { timeZone: timezone } : {}),
    }).format(new Date());
  } catch {
    localClock = '';
  }
  return {
    code,
    label: description.label,
    category: description.category,
    temperature: Number(current.temperature_2m),
    isDay: Boolean(current.is_day),
    windSpeed: Number(current.wind_speed_10m ?? 0),
    precipitation: Number(current.precipitation ?? 0),
    cloudCover: Number(current.cloud_cover ?? 0),
    timezone,
    localClock,
    location,
    updatedAt: Date.now(),
    source: 'Open-Meteo',
  };
}
