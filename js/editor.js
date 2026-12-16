// ============================================
// editor.js — 捏脸工坊 + Hero 首屏形象互动
// ============================================

const $ = (sel) => document.querySelector(sel);

// ---------- 初始化：渲染捏脸工坊 + Hero 形象 ----------
function init() {
  buildOptionRows();
  refresh();          // 捏脸工坊画布
  renderHeroAvatar(); // Hero 首屏形象
  bindHeroAvatar();
}

// ---------- 渲染选项按钮 ----------
function buildOptionRows() {
  $('#hair-options').innerHTML = options.hair.map(h =>
    `<div class="option-item" data-group="hairStyle" data-key="${h.key}" title="${h.key}">${h.label}</div>`
  ).join('');
  $('#hair-color-options').innerHTML = options.hairColor.map(c =>
    `<div class="option-item color-dot" data-group="hairColor" data-key="${c}" style="background:${c}"></div>`
  ).join('');
  $('#skin-options').innerHTML = options.skin.map(c =>
    `<div class="option-item color-dot" data-group="skinColor" data-key="${c}" style="background:${c}"></div>`
  ).join('');
  $('#eye-options').innerHTML = options.eye.map(e =>
    `<div class="option-item" data-group="eyeStyle" data-key="${e.key}">${e.label}</div>`
  ).join('');
  $('#mouth-options').innerHTML = options.mouth.map(m =>
    `<div class="option-item" data-group="mouthStyle" data-key="${m.key}">${m.label}</div>`
  ).join('');
  $('#cloth-options').innerHTML = options.cloth.map(c =>
    `<div class="option-item color-dot" data-group="clothColor" data-key="${c}" style="background:${c}"></div>`
  ).join('');

  // 绑定点击
  document.querySelectorAll('.option-item[data-group]').forEach(item => {
    item.addEventListener('click', () => {
      const group = item.dataset.group;
      const key = item.dataset.key;
      avatarState[group] = key;
      item.parentElement.querySelectorAll('.option-item').forEach(i => i.classList.remove('selected'));
      item.classList.add('selected');
      refresh();
    });
  });
}

// ---------- 渲染到捏脸画布 ----------
function refresh() {
  const canvas = $('#avatar-canvas');
  if (!canvas) return;
  canvas.innerHTML = renderAvatar();
  bindDrag();
}

// ---------- 渲染 Hero 首屏形象 ----------
function renderHeroAvatar() {
  const svg = $('#hero-avatar-svg');
  if (!svg) return;
  svg.innerHTML = renderAvatar();
}

// ---------- 五官拖拽 ----------
function bindDrag() {
  const canvas = $('#avatar-canvas');
  if (!canvas) return;

  canvas.querySelectorAll('.feature').forEach(el => {
    el.style.cursor = 'grab';
    el.addEventListener('mousedown', (e) => {
      e.preventDefault();
      e.stopPropagation();
      const featureId = el.dataset.feature;
      const f = avatarState.features[featureId];
      if (!f) return;
      const startX = e.clientX;
      const startY = e.clientY;
      const origX = f.x;
      const origY = f.y;

      el.style.cursor = 'grabbing';

      function onMove(ev) {
        const rect = canvas.getBoundingClientRect();
        const scale = 420 / rect.width;
        const dx = (ev.clientX - startX) * scale;
        const dy = (ev.clientY - startY) * scale;
        f.x = origX + dx;
        f.y = origY + dy;
        refresh();
      }
      function onUp() {
        document.removeEventListener('mousemove', onMove);
        document.removeEventListener('mouseup', onUp);
      }
      document.addEventListener('mousemove', onMove);
      document.addEventListener('mouseup', onUp);
    });

    // 滚轮调整大小
    el.addEventListener('wheel', (e) => {
      e.preventDefault();
      e.stopPropagation();
      const featureId = el.dataset.feature;
      const f = avatarState.features[featureId];
      if (!f) return;
      f.s = Math.max(0.5, Math.min(2, f.s + (e.deltaY < 0 ? 0.1 : -0.1)));
      refresh();
    }, { passive: false });
  });
}

// ---------- Hero 形象点击互动 ----------
const HERO_LINES = [
  '你好呀！我是你的专属形象 👋',
  '欢迎来到我的简历网站～',
  '往下滑，看看我的作品吧！',
  '点右边导航可以快速跳转哦',
  '要不要去捏一个属于你的形象？🎮',
];

function bindHeroAvatar() {
  const avatar = $('#hero-avatar');
  const bubble = $('#hero-bubble');
  if (!avatar || !bubble) return;

  let timer = null;
  avatar.addEventListener('click', () => {
    const line = HERO_LINES[Math.floor(Math.random() * HERO_LINES.length)];
    bubble.textContent = line;
    bubble.classList.add('show');
    clearTimeout(timer);
    timer = setTimeout(() => bubble.classList.remove('show'), 2200);
  });
}

// ---------- 随机形象 ----------
$('#btn-random').addEventListener('click', () => {
  avatarState.hairStyle = randomOf(options.hair).key;
  avatarState.hairColor = randomOf(options.hairColor);
  avatarState.skinColor = randomOf(options.skin);
  avatarState.eyeStyle = randomOf(options.eye).key;
  avatarState.mouthStyle = randomOf(options.mouth).key;
  avatarState.clothColor = randomOf(options.cloth);
  refresh();
});

function randomOf(arr) {
  return arr[Math.floor(Math.random() * arr.length)];
}

// ---------- 启动 ----------
document.addEventListener('DOMContentLoaded', init);
