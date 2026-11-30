(() => {
  'use strict';
  const root = document.querySelector('#portfolio-reel');
  if (!root) return;
  const track = root.querySelector('.reel-track');
  const status = root.querySelector('.reel-status');
  const counter = root.querySelector('.reel-counter');
  const hero = document.querySelector('.hero');
  const ribbon = root.querySelector('.reel-ribbon');
  const surface = document.createElement('canvas');
  surface.className = 'reel-surface';
  surface.setAttribute('aria-hidden', 'true');
  track.append(surface);
  const cornerMarkers = document.createElement('div');
  cornerMarkers.className = 'reel-corners';
  cornerMarkers.setAttribute('aria-hidden', 'true');
  for (let i = 0; i < 4; i++) {
    const marker = document.createElement('span');
    marker.textContent = '+';
    cornerMarkers.append(marker);
  }
  root.append(cornerMarkers);
  // Radio static, like the photograph's 12 Hz shader noise, over the full reel.
  // Cache small tiles once instead of repainting a full-screen noise canvas.
  // Clip the static to each element's actual painted pixels, not the page.
  const noiseSvg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  noiseSvg.setAttribute('width', '0');
  noiseSvg.setAttribute('height', '0');
  noiseSvg.setAttribute('aria-hidden', 'true');
  noiseSvg.style.position = 'absolute';
  noiseSvg.innerHTML = '<defs><filter id="reel-moving-noise" x="0" y="0" width="100%" height="100%" color-interpolation-filters="sRGB"><feImage x="0" y="0" width="256" height="256" preserveAspectRatio="none" result="tile"/><feTile in="tile" result="noise"/><feComponentTransfer in="noise" result="subtle-noise"><feFuncA type="linear" slope=".25"/></feComponentTransfer><feComposite in="subtle-noise" in2="SourceGraphic" operator="in" result="clipped"/><feBlend in="SourceGraphic" in2="clipped" mode="soft-light"/></filter></defs>';
  root.append(noiseSvg);
  const noiseImage = noiseSvg.querySelector('feImage');
  let noiseFrames = [];
  let noiseTimer = 0;
  let noiseIndex = 0;
  function syncReelNoise() {
    clearInterval(noiseTimer);
    noiseTimer = 0;
    if (!open || document.hidden) return;
    const mobileNoise = innerWidth <= 700 || touchLayout.matches;
    noiseSvg.querySelector('feFuncA').setAttribute('slope', mobileNoise ? '.05' : '.12');
    if (!noiseFrames.length) {
      const tile = document.createElement('canvas');
      tile.width = tile.height = 256;
      const ctx = tile.getContext('2d');
      if (!ctx) return;
      let seed = 317;
      for (let frame = 0; frame < 8; frame++) {
        const pixels = ctx.createImageData(256, 256);
        for (let i = 0; i < pixels.data.length; i += 4) {
          seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
          const line = Math.sin(Math.floor(i / 4 / 256) * 1.6 + frame * .2);
          const value = 128 + ((seed >>> 24) / 255 - .5) * 40 + line * 2;
          pixels.data[i] = pixels.data[i + 1] = pixels.data[i + 2] = value;
          pixels.data[i + 3] = 255;
        }
        ctx.putImageData(pixels, 0, 0);
        noiseFrames.push(tile.toDataURL());
      }
    }
    const paintNoise = () => {
      noiseImage.setAttribute('href', noiseFrames[noiseIndex++ % noiseFrames.length]);
    };
    paintNoise();
    if (!shortMotion()) noiseTimer = setInterval(paintNoise, 1000 / 12);
  }
  const sideFlares = document.createElement('div');
  sideFlares.className = 'reel-side-flares';
  sideFlares.setAttribute('aria-hidden', 'true');
  sideFlares.append(document.createElement('span'), document.createElement('span'));
  root.append(sideFlares);
  let paint = null;
  let pixelRatio = 1;
  let overscan = 0;
  let videoPaintFrame = 0;
  let videoPaintNative = false;
  let videoRevealStart = 0;
  let exitStart = 0;
  let pendingMove = false;
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const mobileLayout = window.matchMedia('(max-width: 700px)');
  let autoOpenTimer = 0;
  let autoOpenDone = false;
  const items = [
    { color: '#760e0b', title: 'Magna-Flow', image: 'images/showcase/magna-flow.png', video: 'images/project-videos/magnaflow.mp4' },
    { color: '#28698f', title: 'Unico Communications', image: 'images/showcase/unico.png', video: 'images/project-videos/unico.mp4' },
    { color: '#bbc1c7', title: 'Genesis Manufacturing', image: 'images/showcase/genesis-mfg.png', video: '' },
    { color: '#303a37', title: 'Performante Wraps', image: 'images/showcase/performante.webp', video: 'https://pub-da22c3d9acee4f8b8bd1f025a82f13b6.r2.dev/performante_portfolio.mp4' },
    { color: '#292929', title: 'All Type', image: 'images/showcase/all-type.png', video: '' }
  ];
  const projectGrid = document.createElement('div');
  projectGrid.className = 'project-grid';
  projectGrid.hidden = true;
  root.append(projectGrid);
  const descriptions = ['Environmental services branding and website design.', 'Brand communications and digital design.', 'Manufacturing brand and digital design.', 'Custom vehicle wrap design.', 'Brand identity and design.'];
  items.forEach((item, index) => {
    const figure = document.createElement('figure');
    const image = document.createElement('img'); image.src = item.image; image.alt = item.title; image.loading = 'lazy';
    const caption = document.createElement('figcaption');
    const title = document.createElement('h3'); title.textContent = item.title;
    const description = document.createElement('p'); description.textContent = descriptions[index];
    caption.append(title, description); figure.append(image, caption); projectGrid.append(figure);
  });
  for (const eventName of ['wheel','pointerdown','pointermove','pointerup','touchmove']) projectGrid.addEventListener(eventName, event => event.stopPropagation(), { passive: true });
  const gridToggle = root.querySelector('.reel-grid-toggle');
  function setGridMode(value) {
    gridMode = value;
    root.classList.toggle('grid-view', value);
    projectGrid.hidden = !value;
    gridToggle.setAttribute('aria-pressed', String(value));
    gridToggle.setAttribute('aria-label', value ? 'Return to reel view' : 'Switch to project grid');
    root.querySelector('#reel-title').textContent = value ? 'Selected work' : items[active].title;
    if (value) { video.pause(); stopVideoPaint(); }
    else { layout(); syncVideo(true); }
  }
  gridToggle.addEventListener('click', () => setGridMode(!gridMode));
  const projectLink = document.createElement('a');
  projectLink.className = 'reel-project-link';
  projectLink.textContent = 'View project';
  root.querySelector('.reel-bottom').prepend(projectLink);
  const projectLinks = ['https://magna-flow.com', 'https://unicocommunications.com', 'portfolio.html', 'portfolio.html#motion', 'portfolio.html'];
  const count = items.length;
  const modulo = value => ((value % count) + count) % count;
  const shortMotion = () => reducedMotion.matches || !document.body.classList.contains('motion-enabled');
  // Coarse-pointer tablets use a lighter mesh and faster gesture settling.
  const touchLayout = window.matchMedia('(pointer: coarse)');
  const touchRendering = () => touchLayout.matches || innerWidth <= 1100;
  const entranceDuration = () => touchRendering() ? 900 : 1600;
  const moveDuration = () => touchRendering() ? (dragSettling ? 400 : 650) : (dragSettling ? 1500 : 1000);
  let gridMode = false;
  let open = false;
  let position = 0;
  let target = 0;
  let active = 0;
  let frame = 0;
  let lastFrame = 0;
  let size = 0;
  let width = innerWidth;
  let entrance = 1;
  let entranceStart = 0;
  let moveStart = 0;
  let moveFrom = 0;
  let moveProgress = 1;
  let depthSteps = 0;
  let closeTimer = 0;
  let focusBeforeOpen = null;
  let suppressClickUntil = 0;
  let touchStart = null;
  let dragState = null;
  let dragFrame = 0;
  let dragZoomStart = 0;
  let dragFadeStart = 0;
  let dragFadeIndex = -1;
  let dragFadeReveal = 1;
  let dragSettling = false;
  let releaseZoom = 0;
  let videoAllowed = false;
  let videoGeneration = 0;
  let loadedVideo = '';
  let mediaError = false;
  let postersRequested = false;
  let wheelTotal = 0;
  let wheelConsumed = false;
  let wheelDirection = 0;
  let lastWheelAt = -Infinity;

  const video = document.createElement('video');
  video.className = 'reel-video';
  video.muted = true;
  video.defaultMuted = true;
  video.loop = true;
  video.playsInline = true;
  video.preload = 'none';
  video.setAttribute('aria-label', 'Selected project film');
  const playButton = document.createElement('button');
  playButton.className = 'reel-play';
  playButton.type = 'button';
  playButton.textContent = 'Play film';
  playButton.hidden = true;
  const cards = items.map((item, index) => {
    const card = document.createElement('article');
    card.className = 'reel-card';
    card.style.setProperty('--card-color', item.color);
    card.setAttribute('role', 'group');
    card.setAttribute('aria-roledescription', 'slide');
    card.setAttribute('aria-label', (index + 1) + ' of ' + count + ': ' + item.title);
    const media = document.createElement('div');
    media.className = 'reel-card-media';
    const poster = document.createElement('img');
    poster.className = 'reel-poster';
    poster.alt = item.title;
    poster.decoding = 'async';
    media.append(poster);
    const number = document.createElement('span');
    number.className = 'reel-card-index';
    number.setAttribute('aria-hidden', 'true');
    number.textContent = String(index + 1).padStart(2, '0');
    card.append(media, number);
    track.append(card);
    card.addEventListener('click', event => {
      if (!open || event.target.closest('button') || performance.now() < suppressClickUntil) return;
      const offset = relativeOffset(index, target);
      if (Math.abs(offset) > .01) moveTo(Math.round(target + offset));
    });
    return { element: card, media, poster, texture: null };
  });

  function loadPosters() {
    if (postersRequested) return;
    postersRequested = true;
    cards.forEach((card, index) => {
      card.poster.addEventListener('load', () => {
        // Cache a modest texture once, rather than resampling full-size photos
        // for every curved strip on every animation frame.
        const texture = document.createElement('canvas');
        const scale = Math.min(1, 800 / Math.max(card.poster.naturalWidth, card.poster.naturalHeight));
        texture.width = Math.max(1, Math.round(card.poster.naturalWidth * scale));
        texture.height = Math.max(1, Math.round(card.poster.naturalHeight * scale));
        const texturePaint = texture.getContext('2d');
        if (texturePaint) {
          texturePaint.drawImage(card.poster, 0, 0, texture.width, texture.height);
          card.texture = texture;
        }
        if (open) draw();
      }, { once: true });
      card.poster.src = items[index].image;
    });
  }
  function isCentered(index = active) {
    return open && !gridMode && entrance === 1 && position === target && index === modulo(target);
  }
  function ready() {
    return document.body.classList.contains('intro-complete') ||
      document.body.classList.contains('photo-loaded');
  }
  function relativeOffset(index, center) {
    return modulo(index - center + count / 2) - count / 2;
  }
  function cardHalfSpan(viewportWidth) {
    return viewportWidth <= 700 ? .44 : .47;
  }
  function cardWidth(viewportWidth) {
    return 2 * cardHalfSpan(viewportWidth) * viewportWidth * (viewportWidth <= 700 ? .76 : .275);
  }
  function trackX(slot, viewportWidth) {
    if (viewportWidth <= 700) return viewportWidth * .76 * slot;
    return viewportWidth * (viewportWidth <= 700 ? .76 : .275) *
      (slot + .10 * Math.sign(slot) * Math.max(0, Math.abs(slot) - 1.65) ** 3);
  }
  function trackHeight(x, viewportWidth, cardSize) {
    const edge = Math.min(1.5, Math.max(0, (2 * Math.abs(x) / viewportWidth - .8) / .2));
    // Preserve the outward curve while reserving vertical room for cursor tilt.
    return Math.min(cardSize * (1 + (viewportWidth <= 700 ? .28 : .75) * edge * edge), innerHeight * .72);
  }
  function geometry(offset, viewportWidth, cardSize) {
    // Every column follows the track itself, rather than one projective plane.
    const halfSpan = cardHalfSpan(viewportWidth);
    const left = trackX(offset - halfSpan, viewportWidth);
    const right = trackX(offset + halfSpan, viewportWidth);
    const visible = right > -viewportWidth / 2 - overscan && left < viewportWidth / 2 + overscan;
    const columns = [];
    if (visible) {
      const segments = touchRendering() ? 24 : 64;
      for (let i = 0; i <= segments; i++) {
        const u = i / segments;
        const x = trackX(offset + (u - .5) * 2 * halfSpan, viewportWidth);
        columns.push({ u, x, height: trackHeight(x, viewportWidth, cardSize) });
      }
    }
    // Edge columns follow the curved rail; the image crop stays fixed.
    const maxHeight = Math.max(trackHeight(left, viewportWidth, cardSize),
      trackHeight(right, viewportWidth, cardSize));
    return { left, right, maxHeight, columns, visible };
  }
  function outline(shape) {
    return shape.columns.map(c => [c.x, -c.height / 2])
      .concat([...shape.columns].reverse().map(c => [c.x, c.height / 2]));
  }
  function trace(points) {
    paint.beginPath();
    points.forEach((point, i) => i ? paint.lineTo(point[0], point[1]) : paint.moveTo(point[0], point[1]));
    paint.closePath();
  }
  function updateRibbon() {
    // The rail and image mesh share a curve, including the flat middle.
    const paths = ribbon.querySelectorAll('path');
    const build = (padding, close) => {
      const top = [], bottom = [];
      for (let i = 0; i <= 80; i++) {
        const x = -24 + i / 80 * 1488;
        const halfHeight = trackHeight((x / 1440 - .5) * width, width, size) / 2 + size * padding;
        const y = halfHeight * 480 / (size * 2.1);
        top.push(x.toFixed(2) + ',' + (240 - y).toFixed(2));
        bottom.push(x.toFixed(2) + ',' + (240 + y).toFixed(2));
      }
      return 'M' + top.join(' L') + (close ? ' L' + bottom.reverse().join(' L') + ' Z' : ' M' + bottom.join(' L'));
    };
    paths[0].setAttribute('d', build(.08, true));
    paths[1].setAttribute('d', build(.045, false));
  }
  function layout() {
    width = innerWidth;
    overscan = Math.ceil(width * .20);
    root.style.setProperty('--reel-overscan', overscan + 'px');
    size = Math.min(cardWidth(width) / (width <= 700 ? 1.08 : 1.5), Math.max(80, innerHeight - 300), innerHeight * .36);
    root.style.setProperty('--reel-size', size.toFixed(1) + 'px');
    root.style.setProperty('--reel-width', cardWidth(width).toFixed(1) + 'px');
    if (!paint) {
      paint = surface.getContext('2d', { alpha: true });
      root.classList.toggle('reel-mesh-ready', Boolean(paint));
    }
    pixelRatio = Math.min(devicePixelRatio || 1, width <= 700 ? 3 : 1.5);
    surface.width = Math.round((width + overscan * 2) * pixelRatio);
    surface.height = Math.round(innerHeight * pixelRatio);
    if (paint) {
      paint.imageSmoothingEnabled = true;
      paint.imageSmoothingQuality = 'high';
    }
    updateRibbon();
    draw();
  }
  // Prepare the mobile crop once at display resolution, then warp narrow
  // cached strips rather than transforming the original photo for every pixel.
  const mobileCrops = new WeakMap();
  function mobileCrop(media, sx, sy, cropWidth, cropHeight) {
    const w = Math.max(1, Math.round(cardWidth(width) * pixelRatio));
    const h = Math.max(1, Math.round(size * pixelRatio));
    const cached = mobileCrops.get(media);
    if (cached && cached.width === w && cached.height === h) return cached;
    const tile = document.createElement('canvas');
    tile.width = w;
    tile.height = h;
    const ctx = tile.getContext('2d');
    if (!ctx) return null;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(media, sx, sy, cropWidth, cropHeight, 0, 0, w, h);
    mobileCrops.set(media, tile);
    return tile;
  }
  function paintMedia(shape, media) {
    // Keep one crop through travel; bend its columns only at the rail edges.
    const cardAspect = cardWidth(width) / size;
    const mediaWidth = media.videoWidth || media.naturalWidth || media.width;
    const mediaHeight = media.videoHeight || media.naturalHeight || media.height;
    const imageAspect = mediaWidth / mediaHeight;
    const cropWidth = imageAspect > cardAspect ? mediaHeight * cardAspect : mediaWidth;
    const cropHeight = imageAspect > cardAspect ? mediaHeight : mediaWidth / cardAspect;
    const sx = (mediaWidth - cropWidth) / 2, sy = (mediaHeight - cropHeight) / 2;
    if (width <= 700) {
      const crop = mobileCrop(media, sx, sy, cropWidth, cropHeight);
      if (crop) {
        const imageWidth = shape.right - shape.left;
        const start = Math.max(shape.left, -width / 2 - overscan);
        const end = Math.min(shape.right, width / 2 + overscan);
        const step = 1 / pixelRatio;
        let left = start;
        while (left < end) {
          let right = Math.min(end, (Math.floor((left - start) / step + .001) + 1) * step + start);
          const height = trackHeight((left + right) / 2, width, size);
          // Flat portions are one draw; curved portions retain physical-pixel detail.
          while (right + step <= end &&
              Math.abs(trackHeight(right + step / 2, width, size) - height) * pixelRatio < .35) {
            right += step;
          }
          const sourceX = (left - shape.left) / imageWidth * crop.width;
          const sourceWidth = Math.min(crop.width - sourceX, (right - left) / imageWidth * crop.width);
          if (sourceWidth > 0) paint.drawImage(crop, sourceX, 0, sourceWidth, crop.height,
            left, -height / 2, right - left, height);
          left = right;
        }
        return;
      }
    }
    const firstHeight = shape.columns[0].height;
    // Center playback is a single draw; only edge media needs the mesh.
    if (shape.columns.every(c => Math.abs(c.height - firstHeight) < .01) &&
        Math.abs(shape.right - shape.left - cardWidth(width)) < .01) {
      paint.drawImage(media, sx, sy, cropWidth, cropHeight,
        shape.left, -firstHeight / 2, shape.right - shape.left, firstHeight);
      return;
    }
    {
      // Sample the complete image continuously on every screen size.
      // Rasterize the same curve in contiguous device-pixel columns instead.
      // The outer card clip retains the smooth silhouette; no internal clips
      // or affine triangle boundaries cut through the image.
      const start = Math.max(0, Math.floor((shape.left + width / 2 + overscan) * pixelRatio));
      const end = Math.min(surface.width, Math.ceil((shape.right + width / 2 + overscan) * pixelRatio));
      const halfSpan = cardHalfSpan(width);
      const spacing = width * (width <= 700 ? .76 : .275);
      const invertTrack = x => {
        if (width <= 700) return x / spacing;
        const normalized = Math.abs(x / spacing);
        let slot = normalized;
        for (let iteration = 0; iteration < 5; iteration++) {
          const edge = Math.max(0, slot - 1.65);
          slot -= (slot + .10 * edge ** 3 - normalized) / (1 + .30 * edge ** 2);
        }
        return Math.sign(x) * slot;
      };
      const leftSlot = invertTrack(shape.left);
      const textureU = x => (invertTrack(x) - leftSlot) / (2 * halfSpan);
      // Sample every physical pixel on phones so curved edges retain fine detail.
      const columnStep = width <= 700 ? 1 : (touchRendering() ? Math.max(2, Math.round(pixelRatio * 2)) : 1);
      for (let pixel = start; pixel < end; pixel += columnStep) {
        const left = Math.max(shape.left, pixel / pixelRatio - width / 2 - overscan);
        const right = Math.min(shape.right, (pixel + columnStep) / pixelRatio - width / 2 - overscan);
        if (right <= left) continue;
        const u0 = Math.max(0, Math.min(1, textureU(left)));
        const u1 = Math.max(0, Math.min(1, textureU(right)));
        const height = trackHeight((left + right) / 2, width, size);
        // Sample the full texture through a pixel-aligned window. Cropping
        // each source sliver separately clamps filtering at every boundary.
        const scaleX = (right - left) / ((u1 - u0) * cropWidth);
        const scaleY = height / cropHeight;
        paint.save();
        paint.beginPath();
        paint.rect(left, -height / 2, right - left, height);
        paint.clip();
        paint.transform(scaleX, 0, 0, scaleY,
          left - (sx + u0 * cropWidth) * scaleX, -height / 2 - sy * scaleY);
        paint.drawImage(media, 0, 0);
        paint.restore();
      }
      return;
    }
  }

  function paintCard(shape, index) {
    const points = outline(shape);
    paint.save();
    trace(points);
    paint.clip();
    paint.fillStyle = items[index].color;
    paint.fillRect(shape.left, -shape.maxHeight / 2, shape.right-shape.left, shape.maxHeight);
    const poster = width <= 700 ? cards[index].poster : (cards[index].texture || cards[index].poster);
    if (cards[index].texture || (poster.complete && poster.naturalWidth > 0)) {
      paintMedia(shape, poster);
    }
    // Playback is inset within the image, only after the card settles at center.
    const draggingVideo = index === dragFadeIndex && dragFadeStart && performance.now() - dragFadeStart < 260;
    if (((isCentered(index) && videoAllowed && !video.paused) || draggingVideo) &&
        items[index].video && loadedVideo === items[index].video &&
        video.readyState >= 2 && video.videoWidth > 0) {
      const reveal = draggingVideo ? dragFadeReveal : videoReveal();
      const lift = 1 - (1 - reveal) ** 4;
      const fadeTime = draggingVideo ? Math.min(1, (performance.now() - dragFadeStart) / 260) : 0;
      const fade = draggingVideo ? 1 - fadeTime * fadeTime * (3 - 2 * fadeTime) : exitStart ? Math.max(0, 1 - (performance.now() - exitStart) / 160) : 1;
      // Darken the poster while the film rises through its bottom edge.
      paint.fillStyle = 'rgba(8,12,19,' + (.48 * lift * fade).toFixed(3) + ')';
      paint.fillRect(shape.left, -shape.maxHeight / 2, shape.right - shape.left, shape.maxHeight);
      const availableWidth = (shape.right - shape.left) * .86;
      const availableHeight = size * .82;
      const ratio = video.videoWidth / video.videoHeight;
      const videoWidth = Math.min(availableWidth, availableHeight * ratio);
      const videoHeight = videoWidth / ratio;
      const centerX = (shape.left + shape.right) / 2;
      const videoY = size / 2 + 12 - (size / 2 + 12 + videoHeight / 2) * lift;
      paint.save();
      paint.globalAlpha = fade;
      paint.shadowColor = 'rgba(0,0,0,.38)';
      paint.shadowBlur = 20 * lift;
      paint.shadowOffsetY = 6 * lift;
      paint.drawImage(video, centerX - videoWidth/2, videoY, videoWidth, videoHeight);
      paint.restore();
    }
    paint.restore();
    trace(points);
    paint.strokeStyle = isCentered(index) ? 'rgba(255,255,255,.34)' : 'rgba(255,255,255,.12)';
    paint.lineWidth = 1;
    paint.stroke();
  }
  function draw() {
    // Pull back during travel, then grow forward as the next image settles.
    const smoothStep = value => { const t = Math.max(0, Math.min(1, value)); return t * t * (3 - 2 * t); };
    // Pull the complete image strip back early, hold through travel, then settle forward.
    const travel = shortMotion() ? 0 : dragSettling ? releaseZoom * (1 - smoothStep(moveProgress)) : dragState?.moved ? smoothStep((performance.now() - dragZoomStart) / 900) : smoothStep(moveProgress / .25) * (1 - smoothStep((moveProgress - .70) / .30));
    const arrival = shortMotion() ? 1 : entrance * entrance * (3 - 2 * entrance);
    root.style.setProperty('--reel-motion-scale', (1 - .04 * travel - .025 * (1 - arrival)).toFixed(4));
    root.style.setProperty('--reel-motion-y', (size * .02 * travel).toFixed(2) + 'px');
    cornerMarkers.classList.toggle('is-moving', entrance < 1 || position !== target);
    cornerMarkers.style.opacity = entrance < 1 ? '0' : '1';
    const easedEntrance = entrance * entrance * (3 - 2 * entrance);
    const entranceShift = 6 * (1 - easedEntrance);
    // Reveal each leak when the leading edge of the entering strip reaches it.
    const leadingEdge = trackX(-Math.floor(count / 2) - cardHalfSpan(width) + entranceShift, width);
    const glowEase = value => { const t = Math.max(0, Math.min(1, value)); return t * t * (3 - 2 * t); };
    root.style.setProperty('--burn-right', glowEase((width / 2 - leadingEdge) / (width * .20)).toFixed(3));
    root.style.setProperty('--burn-left', glowEase((-width * .30 - leadingEdge) / (width * .20)).toFixed(3));
    if (paint) {
      paint.setTransform(pixelRatio,0,0,pixelRatio,(width/2+overscan)*pixelRatio,innerHeight/2*pixelRatio);
      paint.clearRect(-width/2-overscan,-innerHeight/2,width+overscan*2,innerHeight);
    }
    cards.forEach((card, index) => {
      const offset = entrance < 1
        ? relativeOffset(index, 0) + entranceShift
        : relativeOffset(index, position);
      const shape = geometry(offset, width, size);
      card.element.style.visibility = shape.visible ? 'visible' : 'hidden';
      if (shape.visible) {
        // Curved DOM hit areas retain buttons and accessibility. The canvas
        // draws the same shape and continuously deforms the media inside it.
        const points = outline(shape);
        card.element.style.width = (shape.right-shape.left) + 'px';
        card.element.style.height = shape.maxHeight + 'px';
        card.element.style.transform = 'translate3d(' + shape.left + 'px,' + (-shape.maxHeight/2) + 'px,0)';
        card.element.style.clipPath = 'polygon(' + points.map(p =>
          ((p[0]-shape.left)/(shape.right-shape.left)*100).toFixed(3) + '% ' +
          ((p[1]+shape.maxHeight/2)/shape.maxHeight*100).toFixed(3) + '%').join(',') + ')';
        if (paint) paintCard(shape, index);
      }
      card.element.classList.toggle('is-active', isCentered(index));
      card.element.setAttribute('aria-hidden', entrance === 1 && index === active ? 'false' : 'true');
      if (isCentered(index)) card.element.setAttribute('aria-current', 'true');
      else card.element.removeAttribute('aria-current');
    });
  }
  function drawSelectedMedia() {
    if (!paint || !isCentered()) return;
    // The settled center is flat and isolated. Keep the already-rendered edge
    // meshes instead of redrawing every still photo for each video frame.
    const shape = geometry(0, width, size);
    paint.setTransform(pixelRatio, 0, 0, pixelRatio, (width/2+overscan)*pixelRatio, innerHeight/2*pixelRatio);
    paint.clearRect(shape.left-2, -shape.maxHeight/2-2, shape.right-shape.left+4, shape.maxHeight+4);
    paintCard(shape, active);
  }
  function stopVideoPaint() {
    if (!videoPaintFrame) return;
    if (videoPaintNative) video.cancelVideoFrameCallback(videoPaintFrame);
    else cancelAnimationFrame(videoPaintFrame);
    videoPaintFrame = 0;
  }
  function videoReveal() {
    return shortMotion() ? 1 : videoRevealStart ? Math.min(1, (performance.now() - videoRevealStart) / 950) : 0;
  }
  function startVideoPaint() {
    if (!paint || videoPaintFrame || !open || video.paused || document.hidden) return;
    videoPaintNative = !exitStart && videoReveal() === 1 && typeof video.requestVideoFrameCallback === 'function';
    const callback = () => {
      videoPaintFrame = 0;
      if (!open || video.paused || document.hidden) return;
      // Scroll animation already repaints; otherwise redraw on decoded frames.
      if (!frame) drawSelectedMedia();
      startVideoPaint();
    };
    videoPaintFrame = videoPaintNative
      ? video.requestVideoFrameCallback(callback) : requestAnimationFrame(callback);
  }
  video.addEventListener('playing', () => {
    if (!videoRevealStart) videoRevealStart = performance.now();
    startVideoPaint();
  });
  video.addEventListener('pause', () => {
    stopVideoPaint();
    videoRevealStart = 0;
  });
  video.addEventListener('loadeddata', () => { if (open) draw(); });
  function updateActive(force = false) {
    if (!force && position !== target) return;
    const next = modulo(Math.round(target));
    if (next === active && !force) return;
    active = next;
    projectLink.href = projectLinks[active];
    status.textContent = items[active].title;
    root.querySelector("#reel-title").textContent = items[active].title;
    counter.textContent = String(active + 1).padStart(2, '0') + ' / ' + String(count).padStart(2, '0');
    syncVideo(true);
  }
  function syncVideo(force = false) {
    const item = items[active];
    const allowed = Boolean(isCentered() && item.video &&
      !document.hidden && !document.body.classList.contains('panel-open') &&
      !shortMotion());
    if (!force && allowed === videoAllowed) return;
    videoAllowed = allowed;
    const generation = ++videoGeneration;
    if (!allowed) {
      videoRevealStart = 0;
      if (isCentered() && item.video) cards[active].media.append(video, playButton);
      video.pause();
      stopVideoPaint();
      cards.forEach(card => card.element.classList.remove('is-playing'));
      playButton.hidden = !(isCentered() && item.video &&
        !document.hidden && !document.body.classList.contains('panel-open'));
      return;
    }
    // Every playback activation gets a fresh entrance, including after a drag.
    if (video.paused || loadedVideo !== item.video) {
      videoRevealStart = 0;
      cards.forEach(card => card.element.classList.remove('is-playing'));
    }
    if (loadedVideo !== item.video) {
      video.setAttribute('aria-label', item.title + ' project film');
      video.poster = item.image;
      loadedVideo = item.video;
      video.src = item.video;
      mediaError = false;
    }
    cards[active].media.append(video, playButton);
    playButton.hidden = true;
    video.play().then(() => {
      if (generation !== videoGeneration || !videoAllowed) {
        if (!videoAllowed) video.pause();
        return;
      }
      if (!videoRevealStart) videoRevealStart = performance.now();
      cards[active].element.classList.add('is-playing');
      startVideoPaint();
    }).catch(() => {
      if (generation === videoGeneration) playButton.hidden = false;
    });
  }
  video.addEventListener('error', () => {
    mediaError = true;
    cards[active].element.classList.remove('is-playing');
    playButton.textContent = 'Retry film';
    playButton.hidden = false;
    status.textContent = 'Film unavailable — keep scrolling to explore';
  });
  playButton.addEventListener('click', event => {
    event.stopPropagation();
    if (!isCentered() || !items[active].video ||
      document.body.classList.contains('panel-open')) return;
    // An explicit play gesture is allowed even when automatic motion is paused.
    if (loadedVideo !== items[active].video) {
      loadedVideo = items[active].video;
      video.setAttribute('aria-label', items[active].title + ' project film');
      video.poster = items[active].image;
      mediaError = false;
      video.src = loadedVideo;
    }
    cards[active].media.append(video, playButton);
    if (mediaError) { video.load(); mediaError = false; }
    videoAllowed = true;
    const generation = ++videoGeneration;
    video.play().then(() => {
      if (generation !== videoGeneration || !open) return;
      if (!videoRevealStart) videoRevealStart = performance.now();
      cards[active].element.classList.add('is-playing');
      startVideoPaint();
      playButton.hidden = true;
      playButton.textContent = 'Play film';
      status.textContent = items[active].title;
    }).catch(() => { playButton.hidden = false; });
  });
  // Keep a manual play control available even before the first video request.
  cards[0].media.append(video, playButton);

  const cursor = { x: 0, y: 0, tx: 0, ty: 0, frame: 0, last: 0 };
  function floatLayers(now) {
    cursor.frame = 0;
    const dt = Math.min(.05, (now - cursor.last) / 1000);
    cursor.last = now;
    const ease = 1 - Math.exp(-dt * 18);
    cursor.x += (cursor.tx - cursor.x) * ease;
    cursor.y += (cursor.ty - cursor.y) * ease;
    if (shortMotion()) cursor.x = cursor.y = cursor.tx = cursor.ty = 0;
    document.body.style.setProperty('--cursor-x', (cursor.x * Math.min(26, innerWidth * .025)).toFixed(3) + 'px');
    document.body.style.setProperty('--cursor-y', (cursor.y * 18).toFixed(3) + 'px');
    document.body.style.setProperty('--cursor-rx', (-cursor.y * 5.5).toFixed(3) + 'deg');
    document.body.style.setProperty('--cursor-ry', (cursor.x * 8).toFixed(3) + 'deg');
    if (Math.abs(cursor.tx - cursor.x) + Math.abs(cursor.ty - cursor.y) > .001) cursor.frame = requestAnimationFrame(floatLayers);
  }
  function wakeCursor() {
    if (cursor.frame || document.hidden) return;
    cursor.last = performance.now();
    cursor.frame = requestAnimationFrame(floatLayers);
  }
  window.addEventListener('pointermove', event => {
    if (event.pointerType === 'touch' || shortMotion()) return;
    cursor.tx = Math.max(-1, Math.min(1, event.clientX / innerWidth * 2 - 1));
    cursor.ty = Math.max(-1, Math.min(1, event.clientY / innerHeight * 2 - 1));
    wakeCursor();
  }, { passive: true });
  function resetCursor() { cursor.tx = cursor.ty = 0; wakeCursor(); }
  document.documentElement.addEventListener('pointerleave', resetCursor);
  window.addEventListener('blur', resetCursor);
  reducedMotion.addEventListener('change', resetCursor);

  function tick(now) {
    frame = 0;
    if (!open || document.hidden) return;
    const dt = Math.min((now - lastFrame) / 1000, .06);
    lastFrame = now;
    entrance = shortMotion() ? 1 : Math.min(1, (now - entranceStart) / entranceDuration());
    if (entrance === 1) {
      root.classList.remove('reel-entering');
      moveProgress = shortMotion() ? 1 : Math.min(1, (now - moveStart) / moveDuration());
      const ease = dragSettling ? 1 - (1 - moveProgress) ** 2.5 : moveProgress ** 3 * (moveProgress * (moveProgress * 6 - 15) + 10);
      position = moveProgress === 1 ? target : moveFrom + (target - moveFrom) * ease;
    }
    // Complete the scale recovery before declaring the image settled.
    if (moveProgress === 1) position = target;
    updateActive();
    draw();
    syncVideo();
    if (entrance < 1 || position !== target || (dragSettling && moveProgress < 1)) frame = requestAnimationFrame(tick);
  }
  function animate() {
    if (!open || frame || document.hidden) return;
    lastFrame = performance.now();
    frame = requestAnimationFrame(tick);
  }
  function moveTo(next) {
    if (!open || gridMode || dragState) return;
    if (entrance < 1 || position !== target || pendingMove) return false;
    if (!shortMotion() && videoAllowed && !video.paused && !exitStart) {
      pendingMove = true;
      exitStart = performance.now();
      function fadeOut() {
        if (!open || gridMode) { pendingMove = false; exitStart = 0; return; }
        drawSelectedMedia();
        if (performance.now() - exitStart < 160) requestAnimationFrame(fadeOut);
        else { pendingMove = false; moveTo(next); exitStart = 0; }
      }
      requestAnimationFrame(fadeOut);
      return true;
    }
    const nextTarget = Math.round(next);
    if (nextTarget === target) return false;
    dragSettling = false;
    moveFrom = position;
    moveStart = performance.now();
    moveProgress = shortMotion() ? 1 : 0;
    depthSteps = Math.max(0, Math.min(7, depthSteps + Math.sign(nextTarget - target)));
    document.body.style.setProperty('--scene-zoom', (1.06 - depthSteps * .003).toFixed(3));

    target = nextTarget;
    syncVideo(true); // Restore the poster immediately when selection leaves center.
    draw();
    if (shortMotion()) position = target;
    animate();
    return true;
  }
  function scheduleMobileReel() {
    const eligible = mobileLayout.matches && ready() && !open && !document.hidden &&
      !document.body.classList.contains('panel-open');
    if (!eligible || autoOpenDone) {
      clearTimeout(autoOpenTimer);
      autoOpenTimer = 0;
      return;
    }
    if (autoOpenTimer) return;
    // Let the fully revealed portrait breathe before the strip arrives.
    autoOpenTimer = setTimeout(() => {
      autoOpenTimer = 0;
      if (autoOpenDone || !mobileLayout.matches || !ready() || open || document.hidden ||
          document.body.classList.contains('panel-open')) return;
      showReel();
    }, 1100);
  }
  function showReel() {
    if (open || !ready() || document.body.classList.contains('panel-open')) return;
    autoOpenDone = true;
    clearTimeout(autoOpenTimer);
    autoOpenTimer = 0;
    clearTimeout(closeTimer);
    open = true;
    target = position = 0;
    moveProgress = 1;
    depthSteps = 0;
    document.body.style.setProperty('--scene-zoom', '1.06');

    active = 0;
    entrance = shortMotion() ? 1 : 0;
    entranceStart = performance.now();
    root.classList.toggle('reel-entering', entrance < 1);
    focusBeforeOpen = document.activeElement;
    root.hidden = false;
    root.inert = false;
    loadPosters();
    hero.inert = true;
    hero.setAttribute('aria-hidden', 'true');
    layout();
    root.getBoundingClientRect();
    document.body.classList.add('reel-open');
    window.dispatchEvent(new CustomEvent('portfolio:reelchange', { detail: { open: true } }));
    updateActive(true);
    draw();
    track.focus({ preventScroll: true });
    animate();
  }
  function hideReel() {
    if (!open) return;
    if (gridMode) { setGridMode(false); return; }
    open = false;
    root.inert = true;
    root.classList.remove('reel-entering');
    hero.inert = false;
    hero.removeAttribute('aria-hidden');
    document.body.classList.remove('reel-open');
    document.body.style.removeProperty('--scene-zoom');
    if (frame) cancelAnimationFrame(frame);
    frame = 0;
    syncVideo(true);
    window.dispatchEvent(new CustomEvent('portfolio:reelchange', { detail: { open: false } }));
    closeTimer = setTimeout(() => { if (!open) root.hidden = true; }, shortMotion() ? 0 : 650);
    if (focusBeforeOpen && focusBeforeOpen !== document.body && focusBeforeOpen.isConnected) {
      focusBeforeOpen.focus({ preventScroll: true });
    } else document.querySelector('.wordmark').focus({ preventScroll: true });
  }
  function step(direction) {
    if (!open) { showReel(); return; }
    return moveTo(Math.round(target) + direction);
  }

  root.querySelector('.reel-close').addEventListener('click', hideReel);
  root.querySelector('.reel-previous').addEventListener('click', () => step(-1));
  root.querySelector('.reel-next').addEventListener('click', () => step(1));
  document.querySelector('[data-home]').addEventListener('click', hideReel);
  document.querySelector('.wordmark').addEventListener('click', event => {
    if (open) { event.preventDefault(); hideReel(); }
  });
  window.addEventListener('wheel', event => {
    if (event.ctrlKey || document.body.classList.contains('panel-open') ||
      event.target.closest('dialog,input,textarea,select') || !ready()) return;
    const vertical = Math.abs(event.deltaY) >= Math.abs(event.deltaX);
    const raw = vertical ? event.deltaY : event.deltaX;
    if (!raw) return;
    event.preventDefault();
    const now = performance.now();
    const direction = Math.sign(raw);
    if (now - lastWheelAt > 180 || direction !== wheelDirection) {
      wheelConsumed = false;
      wheelTotal = 0;
    }
    lastWheelAt = now;
    wheelDirection = direction;
    if (!open) { wheelConsumed = true; showReel(); return; }
    if (wheelConsumed) return;
    const units = event.deltaMode === 1 ? 18 : event.deltaMode === 2 ? innerHeight : 1;
    wheelTotal += Math.abs(raw * units);
    if (wheelTotal < 24) return;
    // Consume the gesture even while another slide settles: trackpad inertia
    // must not queue more selections or skip past the centered card.
    wheelConsumed = true;
    step(direction);
  }, { passive: false });
  window.addEventListener('keydown', event => {
    if (document.body.classList.contains('panel-open')) return;
    if (open && event.key === 'Escape') { event.preventDefault(); hideReel(); return; }
    if (event.target.closest('input,textarea,select,button,a')) return;
    if (!ready()) return;
    const forward = ['ArrowRight','ArrowDown','PageDown'].includes(event.key);
    const backward = ['ArrowLeft','ArrowUp','PageUp'].includes(event.key);
    if (forward || (open && backward)) {
      event.preventDefault();
      step(forward ? 1 : -1);
    }
  });
  track.addEventListener('pointerdown', event => {
    if (!open || gridMode || entrance < 1 || dragState || pendingMove ||
        event.button !== 0 || event.target.closest('button,a') || document.body.classList.contains('panel-open')) return;
    event.stopPropagation();
    const interrupted = position !== target || (dragSettling && moveProgress < 1);
    if (interrupted) {
      if (frame) cancelAnimationFrame(frame);
      frame = 0;
      const currentZoom = Math.max(0, Math.min(1, (1 - Number(root.style.getPropertyValue('--reel-motion-scale') || 1)) / .04));
      // Invert the zoom easing so a regrab retains the exact current scale.
      let low = 0, high = 1;
      for (let i = 0; i < 16; i++) {
        const mid = (low + high) / 2;
        if (mid * mid * (3 - 2 * mid) < currentZoom) low = mid; else high = mid;
      }
      dragZoomStart = performance.now() - (low + high) / 2 * 900;
      dragSettling = false;
      track.classList.add('is-dragging');
    }
    dragState = { id: event.pointerId, x: event.clientX, lastX: event.clientX, lastTime: performance.now(), velocity: 0, distance: 0, touch: event.pointerType === 'touch', start: position, moved: interrupted };
    track.setPointerCapture(event.pointerId);
  });
  track.addEventListener('pointermove', event => {
    if (!dragState || dragState.id !== event.pointerId) return;
    event.stopPropagation();
    const distance = dragState.x - event.clientX;
    const now = performance.now();
    const sampleTime = now - dragState.lastTime;
    if (sampleTime > 0) dragState.velocity = (dragState.lastX - event.clientX) / sampleTime;
    dragState.lastX = event.clientX;
    dragState.lastTime = now;
    dragState.distance = distance;
    if (!dragState.moved && Math.abs(distance) < 5) return;
    event.preventDefault();
    if (!dragState.moved) {
      dragState.moved = true;
      dragZoomStart = performance.now();
      dragFadeReveal = videoReveal();
      dragFadeIndex = videoAllowed && !video.paused ? active : -1;
      dragFadeStart = dragFadeIndex >= 0 ? performance.now() : 0;
      track.classList.add('is-dragging');
      videoAllowed = false;
      video.pause();
      videoRevealStart = 0;
      cards.forEach(card => card.element.classList.remove('is-playing'));
      stopVideoPaint();
    }
    position = dragState.start + distance / (width * (width <= 700 ? .76 : .275) * (dragState.touch ? .85 : 1.35));
    moveProgress = .5;
    if (!dragFrame) dragFrame = requestAnimationFrame(function paintDrag() {
      dragFrame = 0;
      if (!open || !dragState) return;
      draw();
      if (performance.now() - dragZoomStart < 900) dragFrame = requestAnimationFrame(paintDrag);
    });
  }, { passive: false });
  function releaseDrag(event) {
    if (!dragState || dragState.id !== event.pointerId) return;
    event.stopPropagation();
    const moved = dragState.moved;
    const released = dragState;
    const zoomTime = Math.max(0, Math.min(1, (performance.now() - dragZoomStart) / 900));
    releaseZoom = zoomTime * zoomTime * (3 - 2 * zoomTime);
    dragSettling = moved;
    dragState = null;
    track.classList.remove('is-dragging');
    if (track.hasPointerCapture(event.pointerId)) track.releasePointerCapture(event.pointerId);
    if (!moved) return;
    suppressClickUntil = performance.now() + 350;
    if (dragFrame) { cancelAnimationFrame(dragFrame); dragFrame = 0; }
    moveFrom = position;
    target = Math.round(position);
    // A deliberate short swipe advances one card, even below the half-card mark.
    // Cancelled gestures and a finger held still settle to the nearest card.
    if (released.touch && event.type === 'pointerup') {
      const origin = Math.round(released.start);
      const freshVelocity = performance.now() - released.lastTime < 100 ? released.velocity : 0;
      const swipe = Math.abs(released.distance) >= 40;
      const flick = Math.abs(released.distance) >= 12 && Math.abs(freshVelocity) >= .35;
      if (target === origin && (swipe || flick)) {
        target = origin + Math.sign(flick ? freshVelocity : released.distance);
      }
    }
    moveStart = performance.now();
    moveProgress = shortMotion() ? 1 : 0;
    if (shortMotion()) position = target;
    animate();
  }
  track.addEventListener('pointerup', releaseDrag);
  track.addEventListener('pointercancel', releaseDrag);
  track.addEventListener('lostpointercapture', releaseDrag);
  track.addEventListener('dragstart', event => event.preventDefault());
  window.addEventListener('pointerdown', event => {
    if (event.pointerType !== 'touch' || event.target.closest('button,a,dialog') ||
      document.body.classList.contains('panel-open') || !ready()) return;
    touchStart = { x: event.clientX, y: event.clientY, id: event.pointerId, moved: false };
  }, { passive: true });
  window.addEventListener('pointermove', event => {
    if (!touchStart || touchStart.id !== event.pointerId) return;
    const dx = touchStart.x - event.clientX;
    const dy = touchStart.y - event.clientY;
    if (Math.max(Math.abs(dx), Math.abs(dy)) < 32) return;
    event.preventDefault();
    if (touchStart.moved) return;
    touchStart.moved = true;
    if (!open) showReel();
    else step(Math.sign(Math.abs(dx) > Math.abs(dy) ? dx : dy));
  }, { passive: false });
  window.addEventListener('pointerup', event => {
    if (!touchStart || touchStart.id !== event.pointerId) return;
    if (touchStart.moved) suppressClickUntil = performance.now() + 250;
    touchStart = null;
  }, { passive: true });
  window.addEventListener('pointercancel', () => { touchStart = null; });
  window.addEventListener('resize', () => { if (open) layout(); });
  document.addEventListener('visibilitychange', () => {
    scheduleMobileReel();
    syncVideo(true);
    if (!document.hidden) {
      if (entrance < 1) entranceStart = performance.now() - entrance * entranceDuration();
      animate();
    }
  });
  reducedMotion.addEventListener('change', () => { syncVideo(true); animate(); });
  mobileLayout.addEventListener('change', scheduleMobileReel);
  new MutationObserver(() => {
    if (ready()) loadPosters();
    scheduleMobileReel();
    syncVideo();
    if (open && shortMotion()) animate();
  })
    .observe(document.body, { attributes: true, attributeFilter: ['class'] });
  window.addEventListener('resize', syncReelNoise);
  window.addEventListener('portfolio:reelchange', syncReelNoise);
  document.addEventListener('visibilitychange', syncReelNoise);
  reducedMotion.addEventListener('change', syncReelNoise);
  new MutationObserver(syncReelNoise).observe(document.body, { attributes: true, attributeFilter: ['class'] });
  if (ready()) loadPosters();
  scheduleMobileReel();
})();