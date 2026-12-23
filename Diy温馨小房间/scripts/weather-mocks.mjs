/** Deterministic geolocation and weather API mocks for Playwright tests/screenshots. */
export const weatherHosts = ['api.open-meteo.com', 'api.bigdatacloud.net', 'api-bdc.io', 'ipwho.is', 'ipinfo.io', 'get.geojs.io'];

export function isWeatherUrl(url) {
  try {
    const u = new URL(url);
    return weatherHosts.includes(u.hostname);
  } catch { return false; }
}

export function makeWeatherState(overrides = {}) {
  const { weather: weatherOverrides = {}, ...rest } = overrides;
  return {
    geo: 'gps',
    reverseFail: false,
    ipFail: false,
    ipinfoFail: false,
    geojsFail: false,
    weatherFail: false,
    reverseCity: '测试市',
    ipCity: 'IP测试市',
    ipinfoCity: 'IPinfo测试市',
    geojsCity: 'GeoJS测试市',
    ...rest,
    weather: {
      weather_code: 2, temperature_2m: 18.4, is_day: 1, wind_speed_10m: 8.2,
      relative_humidity_2m: 58, apparent_temperature: 18.2, precipitation: 0, cloud_cover: 35,
      ...weatherOverrides,
    },
  };
}

function json(route, body, status = 200) {
  return route.fulfill({
    status,
    contentType: 'application/json',
    headers: { 'access-control-allow-origin': '*', 'cache-control': 'no-store' },
    body: typeof body === 'string' ? body : JSON.stringify(body),
  });
}

export async function installWeatherMock(page, options = {}) {
  const state = makeWeatherState(options);
  await page.addInitScript(({ geo }) => {
    const geolocation = {
      getCurrentPosition(success, error) {
        setTimeout(() => {
          if (geo === 'denied') error?.({ code: 1, message: 'Permission denied' });
          else success?.({ coords: { latitude: 31.23, longitude: 121.47, accuracy: 20, altitude: null, altitudeAccuracy: null, heading: null, speed: null }, timestamp: Date.now() });
        }, 0);
      },
      watchPosition() { return 0; },
      clearWatch() {},
    };
    try {
      Object.defineProperty(navigator, 'geolocation', { configurable: true, value: geolocation });
    } catch { /* Leave the native object in place. */ }
  }, { geo: state.geo });
  await page.route(/https:\/\/api\.open-meteo\.com\/v1\/forecast/, async route => {
    if (state.weatherFail) return json(route, { error: true }, 503);
    const current = {
      time: '2026-12-23T15:00', interval: 900, ...state.weather,
    };
    return json(route, {
      latitude: 31.23, longitude: 121.47, generationtime_ms: 0.1,
      utc_offset_seconds: 28800, timezone: 'Asia/Shanghai', timezone_abbreviation: 'GMT+8',
      current_units: { time: 'iso8601', interval: 'seconds', temperature_2m: '°C' },
      current,
    });
  });
  await page.route(/https:\/\/api\.bigdatacloud\.net\/data\/reverse-geocode-client/, async route => {
    if (state.reverseFail) return json(route, { error: true }, 503);
    return json(route, {
      city: state.reverseCity, locality: '测试区', principalSubdivision: '测试省',
      countryName: '测试国', latitude: 31.23, longitude: 121.47,
    });
  });
  await page.route(/https:\/\/api-bdc\.io\/data\/reverse-geocode-client/, async route => {
    if (state.reverseFail) return json(route, { error: true }, 503);
    return json(route, {
      city: state.reverseCity, locality: '测试区', principalSubdivision: '测试省',
      countryName: '测试国', latitude: 31.23, longitude: 121.47,
    });
  });
  await page.route(/https:\/\/ipwho\.is\//, async route => {
    if (state.ipFail) return json(route, { success: false, message: 'mock failure' }, 200);
    return json(route, {
      success: true, city: state.ipCity, region: '测试省', country: '测试国',
      latitude: 30.752, longitude: 120.749,
    });
  });
  await page.route(/https:\/\/ipinfo\.io\/json/, async route => {
    if (state.ipinfoFail) return json(route, { error: 'rate limit' }, 429);
    return json(route, {
      city: state.ipinfoCity, region: '测试省', country: 'CN', loc: '30.752,120.749',
    });
  });
  await page.route(/https:\/\/get\.geojs\.io\/v1\/ip\/geo\.json/, async route => {
    if (state.geojsFail) return json(route, { error: 'unavailable' }, 503);
    return json(route, {
      city: state.geojsCity, region: '测试省', country: 'China', latitude: '30.752', longitude: '120.749',
    });
  });
  return state;
}
