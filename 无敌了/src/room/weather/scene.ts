import * as THREE from 'three';
import type { Garden } from '../scene/garden';
import type { WeatherCategory, WeatherNow } from './api';

interface SkyPreset {
  top: number; horizon: number; bottom: number;
  sun: number; sunColor: number;
  hemi: number; hemiSky: number; hemiGround: number;
  fill: number;
  stars: number; rain: number; snow: number;
  fogNear: number; fogFar: number;
}

const CLEAR_DAY: SkyPreset = {
  top: 0x719ac0, horizon: 0xf2d4a7, bottom: 0x6e7054,
  sun: 1.9, sunColor: 0xffd39a, hemi: 2.0, hemiSky: 0xf8e6c8, hemiGround: 0x7a6043, fill: 0,
  stars: 0, rain: 0, snow: 0, fogNear: 65, fogFar: 150,
};
const PARTLY_DAY: SkyPreset = {
  top: 0x7e9ab3, horizon: 0xe8d5b4, bottom: 0x6c7057,
  sun: 1.5, sunColor: 0xffd2a3, hemi: 1.95, hemiSky: 0xf5e6cc, hemiGround: 0x79614a, fill: 0,
  stars: 0, rain: 0, snow: 0, fogNear: 60, fogFar: 145,
};
const CLOUDY_DAY: SkyPreset = {
  top: 0x8a979b, horizon: 0xcac5b6, bottom: 0x6d6f5d,
  sun: 0.72, sunColor: 0xdfe1d8, hemi: 1.9, hemiSky: 0xe8e6dd, hemiGround: 0x706758, fill: 1.5,
  stars: 0, rain: 0, snow: 0, fogNear: 45, fogFar: 125,
};
const FOG_DAY: SkyPreset = {
  top: 0xaeb4ac, horizon: 0xd8d3c2, bottom: 0x777866,
  sun: 0.5, sunColor: 0xe4e1d5, hemi: 1.86, hemiSky: 0xe9e8df, hemiGround: 0x77715f, fill: 1.5,
  stars: 0, rain: 0, snow: 0, fogNear: 18, fogFar: 68,
};
const DRIZZLE_DAY: SkyPreset = {
  top: 0x6d7f88, horizon: 0xb7bdb8, bottom: 0x5e6654,
  sun: 0.52, sunColor: 0xdce1dd, hemi: 1.83, hemiSky: 0xd9dfe0, hemiGround: 0x66695d, fill: 2.2,
  stars: 0, rain: 0.32, snow: 0, fogNear: 35, fogFar: 100,
};
const RAIN_DAY: SkyPreset = {
  top: 0x4f606c, horizon: 0x95a09d, bottom: 0x57604f,
  sun: 0.36, sunColor: 0xcbd5dd, hemi: 1.72, hemiSky: 0xc9d2d6, hemiGround: 0x5d6156, fill: 3.2,
  stars: 0, rain: 0.68, snow: 0, fogNear: 26, fogFar: 90,
};
const SNOW_DAY: SkyPreset = {
  top: 0x9aabba, horizon: 0xe4e5dd, bottom: 0x858779,
  sun: 0.78, sunColor: 0xe9eff7, hemi: 1.94, hemiSky: 0xf0f2ee, hemiGround: 0x898b80, fill: 1.5,
  stars: 0, rain: 0, snow: 0.72, fogNear: 35, fogFar: 105,
};
const THUNDER_DAY: SkyPreset = {
  top: 0x3f4754, horizon: 0x7c8389, bottom: 0x4b4e45,
  sun: 0.25, sunColor: 0xc8d0dc, hemi: 1.55, hemiSky: 0xc1c9d1, hemiGround: 0x565a52, fill: 4,
  stars: 0, rain: 0.72, snow: 0, fogNear: 22, fogFar: 80,
};
const NIGHT_CLEAR: SkyPreset = {
  top: 0x17233d, horizon: 0x3e4658, bottom: 0x242520,
  sun: 0.2, sunColor: 0xa9c0e6, hemi: 1.24, hemiSky: 0x8194b8, hemiGround: 0x3b342b, fill: 14,
  stars: 0.92, rain: 0, snow: 0, fogNear: 55, fogFar: 140,
};
const NIGHT_CLOUDY: SkyPreset = {
  top: 0x222a34, horizon: 0x444950, bottom: 0x2a2a27,
  sun: 0.1, sunColor: 0x9ea9bd, hemi: 1.14, hemiSky: 0x6d7d98, hemiGround: 0x34302a, fill: 14,
  stars: 0.18, rain: 0, snow: 0, fogNear: 50, fogFar: 130,
};
const NIGHT_FOG: SkyPreset = {
  top: 0x2a3037, horizon: 0x525450, bottom: 0x2e2f2b,
  sun: 0.08, sunColor: 0x99a2b1, hemi: 1.12, hemiSky: 0x677385, hemiGround: 0x33332e, fill: 14,
  stars: 0.1, rain: 0, snow: 0, fogNear: 16, fogFar: 65,
};
const NIGHT_DRIZZLE: SkyPreset = {
  top: 0x18202a, horizon: 0x394149, bottom: 0x282a27,
  sun: 0.07, sunColor: 0x8b9aaf, hemi: 1.09, hemiSky: 0x5e6d82, hemiGround: 0x2f302b, fill: 14,
  stars: 0, rain: 0.32, snow: 0, fogNear: 30, fogFar: 95,
};
const NIGHT_RAIN: SkyPreset = {
  top: 0x121a24, horizon: 0x303841, bottom: 0x252823,
  sun: 0.06, sunColor: 0x7d90a8, hemi: 1.05, hemiSky: 0x566478, hemiGround: 0x2d2e2a, fill: 14,
  stars: 0, rain: 0.68, snow: 0, fogNear: 24, fogFar: 85,
};
const NIGHT_SNOW: SkyPreset = {
  top: 0x26313e, horizon: 0x5b6165, bottom: 0x363a36,
  sun: 0.16, sunColor: 0xb9cbe2, hemi: 1.2, hemiSky: 0x7d8fa9, hemiGround: 0x3e413d, fill: 14,
  stars: 0.05, rain: 0, snow: 0.68, fogNear: 32, fogFar: 100,
};
const NIGHT_THUNDER: SkyPreset = {
  top: 0x10141a, horizon: 0x2b3037, bottom: 0x20221f,
  sun: 0.05, sunColor: 0x7d8ca6, hemi: 1.0, hemiSky: 0x4f5b70, hemiGround: 0x292b27, fill: 14,
  stars: 0, rain: 0.72, snow: 0, fogNear: 20, fogFar: 72,
};

function presetFor(category: WeatherCategory, isDay: boolean): SkyPreset {
  if (isDay) {
    switch (category) {
      case 'clear': return CLEAR_DAY;
      case 'partly': return PARTLY_DAY;
      case 'cloudy': return CLOUDY_DAY;
      case 'fog': return FOG_DAY;
      case 'drizzle': return DRIZZLE_DAY;
      case 'rain': return RAIN_DAY;
      case 'snow': return SNOW_DAY;
      case 'thunder': return THUNDER_DAY;
    }
  }
  switch (category) {
    case 'clear': case 'partly': return NIGHT_CLEAR;
    case 'cloudy': return NIGHT_CLOUDY;
    case 'fog': return NIGHT_FOG;
    case 'drizzle': return NIGHT_DRIZZLE;
    case 'rain': return NIGHT_RAIN;
    case 'snow': return NIGHT_SNOW;
    case 'thunder': return NIGHT_THUNDER;
  }
  return NIGHT_CLOUDY;
}

function skyTexture(kind: 'rain' | 'snow') {
  const canvas = document.createElement('canvas');
  canvas.width = kind === 'rain' ? 32 : 64;
  canvas.height = kind === 'rain' ? 128 : 64;
  const ctx = canvas.getContext('2d')!;
  if (kind === 'rain') {
    const g = ctx.createLinearGradient(0, 0, 0, 128);
    g.addColorStop(0, 'rgba(255,255,255,0)');
    g.addColorStop(.3, 'rgba(225,244,252,.75)');
    g.addColorStop(.75, 'rgba(255,255,255,1)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    for (const [cx, w] of [[14, 2.4], [19, 1.8]] as [number, number][]) {
      ctx.beginPath();
      ctx.moveTo(cx - w / 2, 3); ctx.lineTo(cx + w / 2, 3);
      ctx.lineTo(cx + w * .38, 125); ctx.lineTo(cx - w * .38, 125);
      ctx.closePath(); ctx.fill();
    }
  } else {
    const g = ctx.createRadialGradient(32, 32, 1, 32, 32, 30);
    g.addColorStop(0, 'rgba(255,255,255,.95)');
    g.addColorStop(.45, 'rgba(255,255,255,.55)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, 64, 64);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export class WeatherScene {
  private scene: THREE.Scene;
  private sun: THREE.DirectionalLight;
  private hemi: THREE.HemisphereLight;
  private garden: Garden;
  private sky: THREE.Mesh<THREE.SphereGeometry, THREE.ShaderMaterial>;
  private rain: THREE.Points<THREE.BufferGeometry, THREE.PointsMaterial>;
  private snow: THREE.Points<THREE.BufferGeometry, THREE.PointsMaterial>;
  private stars: THREE.Points<THREE.BufferGeometry, THREE.PointsMaterial>;
  private fill: THREE.PointLight;
  private current: SkyPreset;
  private target: SkyPreset;
  private targetCategory: WeatherCategory = 'clear';
  private targetIsDay = true;
  private rainPositions: Float32Array;
  private snowPositions: Float32Array;
  private rainSpeeds: Float32Array;
  private snowSpeeds: Float32Array;
  private rainOpacity = 0;
  private snowOpacity = 0;
  private starOpacity = 0;
  private wind = 2;
  private elapsed = 0;
  private weather: WeatherNow | null = null;
  private rainTop = 11;
  private snowTop = 8.5;
  private houseMinX = 0;
  private houseMaxX = 15;
  private houseMinZ = 0;
  private houseMaxZ = 12.5;
  private yardMinX = -5;
  private yardMaxX = 20;
  private yardMinZ = -5;
  private yardMaxZ = 17.5;

  constructor(scene: THREE.Scene, sun: THREE.DirectionalLight, hemi: THREE.HemisphereLight, garden: Garden) {
    this.scene = scene; this.sun = sun; this.hemi = hemi; this.garden = garden;
    this.houseMinX = garden.house.minX / 1000; this.houseMaxX = garden.house.maxX / 1000;
    this.houseMinZ = garden.house.minZ / 1000; this.houseMaxZ = garden.house.maxZ / 1000;
    this.yardMinX = garden.bounds.minX / 1000; this.yardMaxX = garden.bounds.maxX / 1000;
    this.yardMinZ = garden.bounds.minZ / 1000; this.yardMaxZ = garden.bounds.maxZ / 1000;
    this.current = { ...CLEAR_DAY };
    this.target = { ...CLEAR_DAY };

    const centerX = (this.houseMinX + this.houseMaxX) / 2;
    const centerZ = (this.houseMinZ + this.houseMaxZ) / 2;
    this.sky = new THREE.Mesh(
      new THREE.SphereGeometry(120, 32, 18),
      new THREE.ShaderMaterial({
        side: THREE.BackSide, depthTest: false, depthWrite: false, fog: false,
        uniforms: {
          uTop: { value: new THREE.Color(CLEAR_DAY.top) },
          uHorizon: { value: new THREE.Color(CLEAR_DAY.horizon) },
          uBottom: { value: new THREE.Color(CLEAR_DAY.bottom) },
        },
        vertexShader: `
          varying vec3 vDir;
          void main() {
            vDir = normalize(position);
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          }
        `,
        fragmentShader: `
          uniform vec3 uTop;
          uniform vec3 uHorizon;
          uniform vec3 uBottom;
          varying vec3 vDir;
          void main() {
            float h = normalize(vDir).y;
            float up = smoothstep(-0.02, 0.68, h);
            vec3 col = mix(uHorizon, uTop, up);
            float low = smoothstep(0.0, -0.35, h);
            col = mix(col, uBottom, low);
            gl_FragColor = vec4(col, 1.0);
            #include <tonemapping_fragment>
            #include <colorspace_fragment>
          }
        `,
      }),
    );
    this.sky.position.set(centerX, 0, centerZ);
    this.sky.renderOrder = -1000;
    this.sky.frustumCulled = false;
    this.sky.material.toneMapped = true;
    scene.add(this.sky);

    this.rainPositions = new Float32Array(3200 * 3);
    this.rainSpeeds = new Float32Array(3200);
    this.snowPositions = new Float32Array(1800 * 3);
    this.snowSpeeds = new Float32Array(1800);
    this.rain = this.makePrecipitation('rain', this.rainPositions, this.rainSpeeds, 9, 17, this.rainTop);
    this.snow = this.makePrecipitation('snow', this.snowPositions, this.snowSpeeds, .6, 1.35, this.snowTop);
    this.stars = this.makeStars();
    this.fill = new THREE.PointLight(0xffd6a4, 0, 20, 2);
    this.fill.position.set(centerX, 2.25, centerZ);
    this.fill.castShadow = false;
    scene.add(this.fill);
    scene.fog = new THREE.Fog(CLEAR_DAY.horizon, CLEAR_DAY.fogNear, CLEAR_DAY.fogFar);
    this.applyPreset(CLEAR_DAY, true);
  }

  private randomRainSpot(): [number, number] {
    for (let attempt = 0; attempt < 24; attempt++) {
      const x = THREE.MathUtils.lerp(this.yardMinX - 9, this.yardMaxX + 9, Math.random());
      const z = THREE.MathUtils.lerp(this.yardMinZ - 9, this.yardMaxZ + 9, Math.random());
      if (x > this.houseMinX - .4 && x < this.houseMaxX + .4 && z > this.houseMinZ - .4 && z < this.houseMaxZ + .4) continue;
      return [x, z];
    }
    return [this.yardMinX - 8 + Math.random() * 2, this.yardMinZ - 8 + Math.random() * 2];
  }

  private makePrecipitation(kind: 'rain' | 'snow', positions: Float32Array, speeds: Float32Array, minSpeed: number, maxSpeed: number, top: number) {
    const count = positions.length / 3;
    for (let i = 0; i < count; i++) {
      const [x, z] = this.randomRainSpot();
      positions[i * 3] = x;
      positions[i * 3 + 1] = Math.random() * top;
      positions[i * 3 + 2] = z;
      speeds[i] = THREE.MathUtils.lerp(minSpeed, maxSpeed, Math.random());
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const material = new THREE.PointsMaterial({
      map: skyTexture(kind), size: kind === 'rain' ? .36 : .16,
      transparent: true, opacity: 0, depthWrite: false, alphaTest: .02,
      sizeAttenuation: true, color: kind === 'rain' ? 0xe1f1fa : 0xfbf8ef,
      blending: kind === 'rain' ? THREE.NormalBlending : THREE.NormalBlending,
      fog: false,
    });
    const points = new THREE.Points(geometry, material);
    points.frustumCulled = false;
    points.visible = false;
    points.renderOrder = 5;
    this.scene.add(points);
    return points;
  }

  private makeStars() {
    const count = 520;
    const positions = new Float32Array(count * 3);
    const centerX = (this.houseMinX + this.houseMaxX) / 2;
    const centerZ = (this.houseMinZ + this.houseMaxZ) / 2;
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const y = THREE.MathUtils.lerp(.08, .98, Math.random());
      const r = Math.sqrt(Math.max(0, 1 - y * y));
      positions[i * 3] = centerX + Math.cos(a) * r * 112;
      positions[i * 3 + 1] = y * 112;
      positions[i * 3 + 2] = centerZ + Math.sin(a) * r * 112;
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const material = new THREE.PointsMaterial({
      color: 0xfff4d6, size: 1.25, sizeAttenuation: false, transparent: true,
      opacity: 0, depthWrite: false, depthTest: true, fog: false, toneMapped: false,
    });
    const points = new THREE.Points(geometry, material);
    points.frustumCulled = false;
    points.renderOrder = -900;
    this.scene.add(points);
    return points;
  }

  applyWeather(weather: WeatherNow) {
    this.weather = weather;
    this.targetCategory = weather.category;
    this.targetIsDay = weather.isDay;
    this.target = { ...presetFor(weather.category, weather.isDay) };
    this.wind = weather.windSpeed;
    this.garden.setWeather(weather.category);
  }

  applyFallback() {
    const hour = new Date().getHours();
    const isDay = hour >= 6.8 && hour < 18.8;
    this.weather = null;
    this.targetCategory = 'clear';
    this.targetIsDay = isDay;
    this.target = { ...(isDay ? CLEAR_DAY : NIGHT_CLEAR) };
    this.wind = 2;
    this.garden.setWeather('clear');
  }

  private applyPreset(preset: SkyPreset, snap: boolean) {
    if (snap) this.current = { ...preset };
    this.target = { ...preset };
    if (snap) {
      this.rainOpacity = preset.rain;
      this.snowOpacity = preset.snow;
      this.starOpacity = preset.stars;
      this.rain.material.opacity = this.rainOpacity;
      this.snow.material.opacity = this.snowOpacity;
      this.stars.material.opacity = this.starOpacity;
      this.rain.visible = this.rainOpacity > .01;
      this.snow.visible = this.snowOpacity > .01;
      this.stars.visible = this.starOpacity > .01;
      this.applyLighting(this.current);
      this.applySky(this.current);
    }
  }

  private applyLighting(p: SkyPreset) {
    this.sun.intensity = p.sun;
    this.sun.color.setHex(p.sunColor);
    this.hemi.intensity = p.hemi;
    this.hemi.color.setHex(p.hemiSky);
    this.hemi.groundColor.setHex(p.hemiGround);
    this.fill.intensity = p.fill;
    this.scene.fog = new THREE.Fog(new THREE.Color(p.horizon), p.fogNear, p.fogFar);
  }

  private applySky(p: SkyPreset) {
    const u = this.sky.material.uniforms;
    (u.uTop.value as THREE.Color).setHex(p.top);
    (u.uHorizon.value as THREE.Color).setHex(p.horizon);
    (u.uBottom.value as THREE.Color).setHex(p.bottom);
    this.scene.background = new THREE.Color(p.horizon);
  }

  update(dt: number) {
    this.elapsed += dt;
    const c = this.current, p = this.target;
    c.sun = THREE.MathUtils.damp(c.sun, p.sun, 1.7, dt);
    c.hemi = THREE.MathUtils.damp(c.hemi, p.hemi, 1.7, dt);
    c.fill = THREE.MathUtils.damp(c.fill, p.fill, 1.7, dt);
    c.fogNear = THREE.MathUtils.damp(c.fogNear, p.fogNear, 1.5, dt);
    c.fogFar = THREE.MathUtils.damp(c.fogFar, p.fogFar, 1.5, dt);
    const lf = 1 - Math.exp(-1.7 * dt);
    const cf = 1 - Math.exp(-1.4 * dt);
    this.sun.intensity = c.sun;
    this.hemi.intensity = c.hemi;
    this.fill.intensity = c.fill;
    this.sun.color.lerp(new THREE.Color(p.sunColor), lf);
    this.hemi.color.lerp(new THREE.Color(p.hemiSky), lf);
    this.hemi.groundColor.lerp(new THREE.Color(p.hemiGround), lf);
    const uniforms = this.sky.material.uniforms;
    (uniforms.uTop.value as THREE.Color).lerp(new THREE.Color(p.top), cf);
    (uniforms.uHorizon.value as THREE.Color).lerp(new THREE.Color(p.horizon), cf);
    (uniforms.uBottom.value as THREE.Color).lerp(new THREE.Color(p.bottom), cf);
    // Keep the fog colour in step with the horizon.
    (this.scene.fog as THREE.Fog).color.lerp(new THREE.Color(p.horizon), cf);
    (this.scene.fog as THREE.Fog).near = c.fogNear;
    (this.scene.fog as THREE.Fog).far = c.fogFar;
    (this.scene.background as THREE.Color)?.lerp(new THREE.Color(p.horizon), cf);
    this.rainOpacity = THREE.MathUtils.damp(this.rainOpacity, p.rain, 2.6, dt);
    this.snowOpacity = THREE.MathUtils.damp(this.snowOpacity, p.snow, 2.6, dt);
    this.starOpacity = THREE.MathUtils.damp(this.starOpacity, p.stars, 2.0, dt);
    this.rain.material.opacity = this.rainOpacity;
    this.snow.material.opacity = this.snowOpacity;
    this.stars.material.opacity = this.starOpacity;
    this.rain.visible = this.rainOpacity > .01;
    this.snow.visible = this.snowOpacity > .01;
    this.stars.visible = this.starOpacity > .01;
    if (this.rain.visible) this.updateRain(dt);
    if (this.snow.visible) this.updateSnow(dt);
    this.garden.update(dt, this.elapsed, this.wind);
  }

  /** Hide the outdoor sky and particles while the shared renderer draws other chapters. */
  setVisible(visible: boolean) {
    this.sky.visible = visible;
    this.fill.visible = visible;
    this.rain.visible = visible && this.rainOpacity > .01;
    this.snow.visible = visible && this.snowOpacity > .01;
    this.stars.visible = visible && this.starOpacity > .01;
  }

  private updateRain(dt: number) {
    const pos = this.rainPositions, speeds = this.rainSpeeds;
    const wind = Math.min(12, Math.abs(this.wind)) * .06;
    for (let i = 0; i < speeds.length; i++) {
      const i3 = i * 3;
      pos[i3 + 1] -= speeds[i] * dt;
      pos[i3] += wind * dt;
      if (pos[i3] > this.yardMaxX + 9) pos[i3] = this.yardMinX - 9;
      if (pos[i3 + 1] < .03) {
        const [x, z] = this.randomRainSpot();
        pos[i3] = x; pos[i3 + 1] = this.rainTop; pos[i3 + 2] = z;
      }
    }
    this.rain.geometry.attributes.position.needsUpdate = true;
  }

  private updateSnow(dt: number) {
    const pos = this.snowPositions, speeds = this.snowSpeeds;
    for (let i = 0; i < speeds.length; i++) {
      const i3 = i * 3;
      pos[i3 + 1] -= speeds[i] * dt;
      pos[i3] += Math.sin(this.elapsed * 1.4 + i * 1.3) * dt * .16;
      pos[i3 + 2] += Math.cos(this.elapsed * 1.1 + i * .9) * dt * .11;
      if (pos[i3 + 1] < .03) {
        const [x, z] = this.randomRainSpot();
        pos[i3] = x; pos[i3 + 1] = this.snowTop; pos[i3 + 2] = z;
      }
    }
    this.snow.geometry.attributes.position.needsUpdate = true;
  }

  /** Frozen weather light levels, used while the shared renderer blurs out of the room. */
  get lighting() {
    return {
      hemi: this.current.hemi,
      sun: this.current.sun,
      hemiSky: new THREE.Color().setHex(this.current.hemiSky),
      hemiGround: new THREE.Color().setHex(this.current.hemiGround),
    };
  }

  get debug() {
    return {
      category: this.targetCategory, isDay: this.targetIsDay,
      rain: this.rainOpacity, snow: this.snowOpacity, stars: this.starOpacity,
      weather: this.weather,
    };
  }
}
