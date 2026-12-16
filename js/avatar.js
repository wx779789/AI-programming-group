// ============================================
// avatar.js — Q版卡通形象数据 + SVG 绘制
// ============================================

// 形象的所有可调参数
const avatarState = {
  hairStyle: 'short',      // 发型
  hairColor: '#4a3728',    // 发色
  skinColor: '#ffd9b3',    // 肤色
  eyeStyle: 'normal',      // 眼睛样式
  mouthStyle: 'smile',     // 嘴巴样式
  clothColor: '#ff6b9d',   // 衣服颜色
  // 五官位置（相对脸中心的偏移，0 是默认）
  features: {
    eyeLeft:  { x: 0, y: 0, s: 1 },   // 左眼
    eyeRight: { x: 0, y: 0, s: 1 },   // 右眼
    eyebrowL: { x: 0, y: 0, s: 1 },   // 左眉
    eyebrowR: { x: 0, y: 0, s: 1 },   // 右眉
    nose:     { x: 0, y: 0, s: 1 },   // 鼻子
    mouth:    { x: 0, y: 0, s: 1 },   // 嘴巴
  }
};

// 可选项配置
const options = {
  hair: [
    { key: 'short', label: '💇' },
    { key: 'long', label: '👩‍🦰' },
    { key: 'bob', label: '💁' },
    { key: 'spiky', label: '🧑‍🎤' },
    { key: 'bald', label: '🫥' },
  ],
  hairColor: ['#1a1a1a', '#4a3728', '#c67b2d', '#d4a017', '#8b5cf6', '#e74c3c', '#ec4899'],
  skin: ['#ffd9b3', '#f5c6a0', '#eab88a', '#d29b6e', '#b9855b', '#8d5a3b'],
  eye: [
    { key: 'normal', label: '👀' },
    { key: 'big', label: '🥺' },
    { key: 'closed', label: '😌' },
    { key: 'star', label: '⭐' },
    { key: 'cool', label: '😎' },
  ],
  mouth: [
    { key: 'smile', label: '🙂' },
    { key: 'bigsmile', label: '😄' },
    { key: 'open', label: '😮' },
    { key: 'grin', label: '😁' },
    { key: 'flat', label: '😐' },
  ],
  cloth: ['#ff6b9d', '#4a9eff', '#00d9a3', '#ffb347', '#8b5cf6', '#ef4444'],
};

// 生成 SVG 字符串
function renderAvatar() {
  const s = avatarState;
  const f = s.features;
  // 脸中心在 210,210，半径约 130
  const cx = 210, cy = 200;

  let svg = `<svg viewBox="0 0 420 420" xmlns="http://www.w3.org/2000/svg">`;

  // ---- 背景光晕 ----
  svg += `<circle cx="210" cy="200" r="180" fill="rgba(255,255,255,0.04)"/>`;

  // ---- 头发（后层）----
  svg += hairBack(s, cx, cy);

  // ---- 身体/衣服 ----
  svg += `<path d="M 120 420 Q 120 330 210 330 Q 300 330 300 420 Z" fill="${s.clothColor}"/>`;
  svg += `<circle cx="210" cy="330" r="26" fill="${skinShade(s.skinColor)}"/>`; // 脖子

  // ---- 脸 ----
  svg += `<ellipse cx="${cx}" cy="${cy}" rx="128" ry="140" fill="${s.skinColor}"/>`;

  // ---- 腮红 ----
  svg += `<ellipse cx="${cx-70}" cy="${cy+55}" rx="18" ry="12" fill="rgba(255,120,120,0.35)"/>`;
  svg += `<ellipse cx="${cx+70}" cy="${cy+55}" rx="18" ry="12" fill="rgba(255,120,120,0.35)"/>`;

  // ---- 五官（可拖拽，带 data-feature 属性）----
  svg += eye(s, cx-50 + f.eyeLeft.x, cy-20 + f.eyeLeft.y, f.eyeLeft.s, 'eyeLeft');
  svg += eye(s, cx+50 + f.eyeRight.x, cy-20 + f.eyeRight.y, f.eyeRight.s, 'eyeRight');
  svg += eyebrow(cx-50 + f.eyebrowL.x, cy-70 + f.eyebrowL.y, f.eyebrowL.s, 'eyebrowL');
  svg += eyebrow(cx+50 + f.eyebrowR.x, cy-70 + f.eyebrowR.y, f.eyebrowR.s, 'eyebrowR');
  svg += nose(s, cx + f.nose.x, cy+10 + f.nose.y, f.nose.s);
  svg += mouth(s, cx + f.mouth.x, cy+55 + f.mouth.y, f.mouth.s);

  // ---- 头发（前层）----
  svg += hairFront(s, cx, cy);

  svg += `</svg>`;
  return svg;
}

function skinShade(c) {
  // 简单加深
  return c;
}

function hairBack(s, cx, cy) {
  if (s.hairStyle === 'bald') return '';
  if (s.hairStyle === 'long') {
    return `<path d="M ${cx-135} ${cy} Q ${cx-140} ${cy+180} ${cx-60} ${cy+220} L ${cx+60} ${cy+220} Q ${cx+140} ${cy+180} ${cx+135} ${cy} Z" fill="${s.hairColor}"/>`;
  }
  return '';
}

function hairFront(s, cx, cy) {
  const c = s.hairColor;
  switch (s.hairStyle) {
    case 'bald': return '';
    case 'short':
      return `<path d="M ${cx-128} ${cy} Q ${cx-130} ${cy-110} ${cx} ${cy-120} Q ${cx+130} ${cy-110} ${cx+128} ${cy} Q ${cx+80} ${cy-30} ${cx} ${cy-28} Q ${cx-80} ${cy-30} ${cx-128} ${cy} Z" fill="${c}"/>`;
    case 'long':
      return `<path d="M ${cx-128} ${cy} Q ${cx-130} ${cy-110} ${cx} ${cy-120} Q ${cx+130} ${cy-110} ${cx+128} ${cy} Q ${cx+80} ${cy-20} ${cx} ${cy-15} Q ${cx-80} ${cy-20} ${cx-128} ${cy} Z" fill="${c}"/>`;
    case 'bob':
      return `<path d="M ${cx-128} ${cy} Q ${cx-130} ${cy-90} ${cx} ${cy-100} Q ${cx+130} ${cy-90} ${cx+128} ${cy} Q ${cx+90} ${cy+40} ${cx} ${cy+50} Q ${cx-90} ${cy+40} ${cx-128} ${cy} Z" fill="${c}"/>`;
    case 'spiky':
      return `<path d="M ${cx-120} ${cy} L ${cx-100} ${cy-100} L ${cx-60} ${cy-60} L ${cx-20} ${cy-120} L ${cx+20} ${cy-55} L ${cx+70} ${cy-115} L ${cx+110} ${cy-65} L ${cx+128} ${cy} Q ${cx+60} ${cy-20} ${cx} ${cy-15} Q ${cx-60} ${cy-20} ${cx-120} ${cy} Z" fill="${c}"/>`;
    default: return '';
  }
}

function eye(s, ex, ey, scale, featureId) {
  const r = 14 * scale;
  let content = '';
  switch (s.eyeStyle) {
    case 'big':
      content = `<circle cx="${ex}" cy="${ey}" r="${r}" fill="white"/><circle cx="${ex}" cy="${ey}" r="${r*0.55}" fill="#2b2b2b"/><circle cx="${ex+r*0.2}" cy="${ey-r*0.2}" r="${r*0.2}" fill="white"/>`;
      break;
    case 'closed':
      content = `<path d="M ${ex-r} ${ey} Q ${ex} ${ey+r*0.7} ${ex+r} ${ey}" stroke="#2b2b2b" stroke-width="3" fill="none" stroke-linecap="round"/>`;
      break;
    case 'star':
      content = `<path d="M ${ex} ${ey-r*1.2} L ${ex+r*0.3} ${ey-r*0.4} L ${ex+r*1.2} ${ey-r*0.4} L ${ex+r*0.5} ${ey+r*0.2} L ${ex+r*0.8} ${ey+r*1.2} L ${ex} ${ey+r*0.6} L ${ex-r*0.8} ${ey+r*1.2} L ${ex-r*0.5} ${ey+r*0.2} L ${ex-r*1.2} ${ey-r*0.4} L ${ex-r*0.3} ${ey-r*0.4} Z" fill="#2b2b2b"/>`;
      break;
    case 'cool':
      content = `<circle cx="${ex}" cy="${ey}" r="${r}" fill="white"/><circle cx="${ex}" cy="${ey}" r="${r*0.55}" fill="#2b2b2b"/><rect x="${ex-r*1.3}" y="${ey-r*0.3}" width="${r*2.6}" height="${r*0.55}" fill="#2b2b2b" rx="${r*0.25}"/>`;
      break;
    default: // normal
      content = `<circle cx="${ex}" cy="${ey}" r="${r}" fill="white"/><circle cx="${ex}" cy="${ey}" r="${r*0.5}" fill="#2b2b2b"/><circle cx="${ex+r*0.25}" cy="${ey-r*0.25}" r="${r*0.18}" fill="white"/>`;
  }
  return `<g class="feature" data-feature="${featureId}" data-type="eye">${content}</g>`;
}

function eyebrow(ex, ey, scale, featureId) {
  const w = 30 * scale;
  return `<g class="feature" data-feature="${featureId}" data-type="eyebrow">
    <path d="M ${ex-w/2} ${ey} Q ${ex} ${ey-8*scale} ${ex+w/2} ${ey}" stroke="#2b2b2b" stroke-width="${4*scale}" fill="none" stroke-linecap="round"/>
  </g>`;
}

function nose(s, ex, ey, scale) {
  const r = 7 * scale;
  return `<g class="feature" data-feature="nose" data-type="nose">
    <path d="M ${ex-r} ${ey} Q ${ex} ${ey-r} ${ex+r} ${ey} Q ${ex} ${ey+r*1.4} ${ex-r} ${ey} Z" fill="${skinShade(s.skinColor)}" opacity="0.6"/>
  </g>`;
}

function mouth(s, ex, ey, scale) {
  const w = 24 * scale;
  let content = '';
  switch (s.mouthStyle) {
    case 'bigsmile':
      content = `<path d="M ${ex-w} ${ey} Q ${ex} ${ey+w*0.9} ${ex+w} ${ey} Z" fill="#c0392b"/><path d="M ${ex-w*0.5} ${ey+w*0.1} Q ${ex} ${ey+w*0.45} ${ex+w*0.5} ${ey+w*0.1} Z" fill="#ff7b7b"/>`;
      break;
    case 'open':
      content = `<ellipse cx="${ex}" cy="${ey}" rx="${w*0.7}" ry="${w*0.5}" fill="#c0392b"/>`;
      break;
    case 'grin':
      content = `<path d="M ${ex-w} ${ey} Q ${ex} ${ey+w*0.7} ${ex+w} ${ey} Z" fill="#c0392b"/>`;
      break;
    case 'flat':
      content = `<path d="M ${ex-w} ${ey} Q ${ex} ${ey+w*0.15} ${ex+w} ${ey}" stroke="#2b2b2b" stroke-width="3" fill="none" stroke-linecap="round"/>`;
      break;
    default: // smile
      content = `<path d="M ${ex-w} ${ey} Q ${ex} ${ey+w*0.6} ${ex+w} ${ey}" stroke="#c0392b" stroke-width="3" fill="none" stroke-linecap="round"/>`;
  }
  return `<g class="feature" data-feature="mouth" data-type="mouth">${content}</g>`;
}
