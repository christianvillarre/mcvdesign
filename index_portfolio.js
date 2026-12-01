(() => {
  'use strict';
  const canvas = document.querySelector('#scene');
  const portrait = document.querySelector('.portrait');
  const motionButton = document.querySelector('.motion-toggle');
  const loadingVignette = document.querySelector('.loading-vignette');
  const heroTitle = document.querySelector('.hero-title');
  const loadingBrand = document.querySelector('.loading-brand');
  const titleThreshold = document.querySelector('#title-erosion-threshold');
  const titleLightFront = document.querySelector('#title-light-front');
  const titleLightSettled = document.querySelector('#title-light-settled');
  const touchDevice = window.matchMedia('(pointer: coarse)');
  // Seed the light once per visit: scattered soft pools grow together as the
  // existing threshold advances, without adding work to the animation loop.
  const titleGrowthField = document.querySelector('#title-growth-field');
  const titleNoise = document.querySelector('#title-erosion feTurbulence');
  if (titleGrowthField && titleNoise) {
    titleNoise.setAttribute('seed', String(1 + Math.floor(Math.random() * 999)));
    const pools = Array.from({ length: 5 }, (_, index) => ({
      x: 20 + index * 90 + (Math.random() - .5) * 48,
      y: 15 + Math.random() * 70,
      radius: 95 + Math.random() * 65,
      light: .84 + Math.random() * .16
    }));
    const gradients = pools.map((pool, index) =>
      '<radialGradient id="p' + index + '"><stop stop-color="white" stop-opacity="' + pool.light.toFixed(3) +
      '"/><stop offset="1" stop-color="white" stop-opacity="0"/></radialGradient>').join('');
    const lights = pools.map((pool, index) =>
      '<circle cx="' + pool.x.toFixed(1) + '" cy="' + pool.y.toFixed(1) + '" r="' + pool.radius.toFixed(1) +
      '" fill="url(#p' + index + ')"/>').join('');
    const field = '<svg xmlns="http://www.w3.org/2000/svg" width="400" height="100" viewBox="0 0 400 100">' +
      '<defs>' + gradients + '</defs><path fill="black" d="M0 0h400v100H0z"/>' + lights + '</svg>';
    titleGrowthField.setAttribute('href', 'data:image/svg+xml,' + encodeURIComponent(field));
  }
  const brandFilter = document.querySelector('#title-erosion').cloneNode(true);
  brandFilter.id = 'brand-light-reveal';
  brandFilter.querySelectorAll('[id]').forEach(node => node.removeAttribute('id'));
  document.querySelector('#title-erosion').parentNode.append(brandFilter);
  const brandThresholds = [...brandFilter.querySelectorAll('feComponentTransfer feFuncA')].slice(0, 3);
  let lastBrandFrame = -Infinity;
  let titleRevealDone = false;
  let lastTitleRevealTime = -Infinity;
  function updateTitleReveal(progress, now = performance.now()) {
    if (titleRevealDone) return;
    const amount = Math.min(1, Math.max(0, progress));
    if (amount >= 1) {
      heroTitle.style.setProperty('--title-growth', '1');
      titleThreshold.setAttribute('intercept', '1');
      titleLightFront.setAttribute('intercept', '1');
      titleLightSettled.setAttribute('intercept', '1');
      heroTitle.classList.remove('title-loading', 'title-revealing');
      titleRevealDone = true;
      return;
    }
    // SVG threshold changes need only 30 updates per second. Avoid
    // repainting the filters before the title begins or between those steps.
    if (amount <= 0 || now - lastTitleRevealTime < 1000 / 30 - .5) return;
    lastTitleRevealTime = now;
    // A coherent light front grows outward through each word. The noisy edge
    // keeps its organic texture, while the letterforms gently grow to full size.
    const growth = amount * amount * (3 - 2 * amount);
    heroTitle.style.setProperty('--title-growth', '1');
    const threshold = -14 + amount * 15;
    const lightSpread = .9 * Math.sin(Math.PI * amount);
    titleThreshold.setAttribute('intercept', threshold.toFixed(3));
    titleLightFront.setAttribute('intercept', (threshold + lightSpread).toFixed(3));
    titleLightSettled.setAttribute('intercept', (threshold - lightSpread).toFixed(3));
    if (amount > 0) heroTitle.classList.add('title-revealing');
  }
  // Never expose a source image while assets or the first canvas frame load.
  const pageLoaded = document.readyState === 'complete' ? Promise.resolve()
    : new Promise(resolve => window.addEventListener('load', resolve, { once: true }));
  async function showFallbackPhoto() {
    try {
      await Promise.all([pageLoaded, portrait.decode()]);
      if (!document.body.classList.contains('no-webgl')) return;
      portrait.hidden = false;
      document.body.classList.add('photo-loaded');
    } catch (error) {
      console.warn('Portfolio photograph could not decode.', error);
    }
  }
  // This interactive portfolio starts enabled; the visitor can pause it explicitly.
  let paused = false;
  loadingVignette.style.opacity = paused ? '0' : '1';
  let activePanel = null;
  let lastTrigger = null;
  let closeTimer;
  let menuTarget = 0;
  let menuMix = 0;
  let start = performance.now();
  let previous = start;
  let elapsed = 0;
  let frameId = 0;
  let imageReady = false;
  let rendererReady = false;
  let reveal = 0;
  let reelOpen = false;
  const pointer = { x: .5, y: .5, tx: 0, ty: 0, x3d: 0, y3d: 0 };
  const trails = new Float32Array(64 * 4);
  let trailIndex = 0;
  let lastTrail = 0;
  let pulse = 0;
  for (let i = 0; i < 64; i++) trails[i * 4 + 2] = -100;

  function updateMotionButton() {
    motionButton.setAttribute('aria-pressed', String(paused));
    document.body.classList.toggle('motion-enabled', !paused);
    motionButton.innerHTML = paused ? 'Enable motion <span aria-hidden="true">▷</span>' : 'Pause motion <span aria-hidden="true">Ⅱ</span>';
  }
  function setPaused(value) {
    paused = value;
    if (paused) {
      loadingVignette.style.opacity = '0';
      updateTitleReveal(1);
    }
    pointer.tx = pointer.ty = 0;
    for (let i = 0; i < 64; i++) trails[i * 4 + 2] = -100;
    updateMotionButton();
    scheduleFrame();
  }
  motionButton.addEventListener('click', () => setPaused(!paused));
  updateMotionButton();

  function openPanel(name, trigger) {
    clearTimeout(closeTimer);
    if (activePanel) activePanel.close();
    lastTrigger = trigger || lastTrigger;
    activePanel = document.querySelector(`#${name}-panel`);
    activePanel.showModal();
    document.body.classList.add('panel-open');
    loadingVignette.style.opacity = '0';
    // A frame between showModal and the class makes the entrance transition visible.
    requestAnimationFrame(() => activePanel?.classList.add('is-visible'));
    menuTarget = 1;
    scheduleFrame();
  }
  function closePanel() {
    if (!activePanel) return;
    const closingPanel = activePanel;
    closingPanel.classList.remove('is-visible');
    document.body.classList.remove('panel-open');
    menuTarget = 0;
    scheduleFrame();
    clearTimeout(closeTimer);
    closeTimer = setTimeout(() => {
      closingPanel.close();
      if (activePanel === closingPanel) activePanel = null;
      lastTrigger?.focus();
    }, paused ? 0 : 420);
  }
  document.querySelectorAll('[data-panel]').forEach(button => {
    button.addEventListener('click', () => openPanel(button.dataset.panel, button));
  });
  document.querySelectorAll('.close-panel,[data-home]').forEach(button => button.addEventListener('click', closePanel));
  document.querySelector('[data-about]').addEventListener('click', () => openPanel('about'));
  document.querySelectorAll('dialog').forEach(dialog => dialog.addEventListener('cancel', event => {
    event.preventDefault();
    closePanel();
  }));

  // Keep the portrait camera responsive behind the reel; CSS handles the depth zoom.
  window.addEventListener('portfolio:reelchange', event => {
    reelOpen = event.detail.open;
    pointer.tx = pointer.ty = 0;
    for (let i = 0; i < 64; i++) trails[i * 4 + 2] = -100;
    previous = performance.now();
    scheduleFrame();
  });

  // Native WebGL keeps the effect self-contained: no framework or CDN runtime needed.
  const gl = canvas.getContext('webgl', { alpha: false, antialias: false, powerPreference: 'low-power' });
  if (!gl) {
    updateTitleReveal(1);
    document.body.classList.add('no-webgl');
    if (loadingBrand) loadingBrand.style.opacity = '0';
    loadingVignette.style.opacity = '0';
    motionButton.hidden = true;
    document.querySelector('.interaction-hint').hidden = true;
    showFallbackPhoto();
    return;
  }
  const vertexSource = `
    attribute vec2 a_position;
    varying vec2 v_uv;
    void main() {
      v_uv = a_position * 0.5 + 0.5;
      gl_Position = vec4(a_position, 0.0, 1.0);
    }
  `;
  const fragmentSource = `
    #ifdef GL_FRAGMENT_PRECISION_HIGH
      precision highp float;
    #else
      precision mediump float;
    #endif
    varying vec2 v_uv;
    uniform sampler2D u_image;
    uniform sampler2D u_objects;
    uniform vec2 u_resolution;
    uniform vec2 u_imageSize;
    uniform vec2 u_pointer;
    uniform float u_time;
    uniform float u_menu;
    uniform float u_reveal;
    uniform float u_pulse;
    uniform vec4 u_trails[64];

    float hash(vec2 p) {
      return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
    }
    float noise(vec2 p) {
      vec2 i = floor(p), f = fract(p);
      f = f * f * (3.0 - 2.0 * f);
      return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
                 mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0)), f.x), f.y);
    }
    vec4 samplePhoto(vec2 uv) {
      // The full industrial photograph is shared by the scene and its particles.
      return texture2D(u_image, uv);
    }
    vec2 coverUV(vec2 uv) {
      float screenAspect = u_resolution.x / u_resolution.y;
      float imageAspect = u_imageSize.x / u_imageSize.y;
      vec2 fit = vec2(min(screenAspect / imageAspect, 1.0), min(imageAspect / screenAspect, 1.0));
      float zoom = u_resolution.x <= 700.0 ? 1.015 : 1.035;
      vec2 center = vec2(.5);
      return (uv - 0.5) * fit / zoom + center;
    }
    vec2 roomUV(vec2 screenUV) {
      vec2 centered = coverUV(screenUV) - .5;
      // A single projective camera transform keeps straight edges straight.
      // Lateral travel leads the movement; a subtle vanishing-point shift
      // adds perspective without locally stretching the face or furniture.
      vec2 camera = u_pointer * (u_resolution.x <= 700.0 ? .25 : 1.0);
      vec2 cameraOffset = camera * vec2(.027, .021);
      float perspectiveDepth = 1.0 + dot(centered, camera) * .012;
      return centered / perspectiveDepth + cameraOffset + .5;
    }
    float revealPhoto(vec2 screenUV) {
      if (u_reveal >= .9999) return 1.0;
      // The loading cover erodes into irregular islands using the same
      // spatial scales and warped noise as the rollover trail.
      vec2 p = screenUV * vec2(u_resolution.x / u_resolution.y, 1.0);
      float broad = noise(p * 14.0 + vec2(6.3, 23.7));
      vec2 warp = (vec2(
        noise(p * 18.0 + vec2(3.1, 12.7)),
        noise(p * 18.0 + vec2(31.4, 4.6))
      ) - .5) * .035;
      float coarse = noise(p * 42.0);
      float patches = noise(p * 22.0 + warp * 32.0 + vec2(8.7, 19.2)) * .70 + coarse * .30;
      float field = patches * .65 + broad * .35;
      float progress = smoothstep(.76, 1.0, u_reveal);
      return smoothstep(field - .065, field + .065, progress * 1.16 - .08);
    }
    void main() {
      vec2 uv = roomUV(v_uv);
      vec3 color = samplePhoto( uv).rgb;
      float burn = 0.0;
      float burnFreshness = 0.0;
      vec2 aspect = vec2(u_resolution.x / u_resolution.y, 1.0);
      // Broad, asymmetric variations give the trail uneven lobes and gaps.
      // Keep the noise stationary so the outline stays fluid without flicker.
      vec2 burnUV = v_uv * aspect;
      float broad = noise(burnUV * 14.0 + vec2(6.3, 23.7));
      vec2 outlineWarp = (vec2(
        noise(burnUV * 18.0 + vec2(3.1, 12.7)),
        noise(burnUV * 18.0 + vec2(31.4, 4.6))
      ) - .5) * .035;
      float coarse = noise(burnUV * 42.0);
      float fine = noise(burnUV * 135.0 + vec2(17.2, 9.1));
      float ragged = .45 + broad * .90 + coarse * .40 + fine * .12;
      // Stable patches recede at different rates across and along the stroke.
      float erosionNoise = noise(burnUV * 22.0 + outlineWarp * 32.0 + vec2(8.7, 19.2)) * .70 + coarse * .30;
      vec4 previousTrail = u_trails[63];
      for (int i = 0; i < 64; i++) {
        float age = max(0.0, u_time - u_trails[i].z);
        // Empty/expired strokes do not need the expensive burn calculation.
        if (age >= 2.8) {
          previousTrail = u_trails[i];
          continue;
        }
        // Modest contraction plus spatial erosion leaves uneven islands,
        // rather than squeezing the entire stroke into a uniform centerline.
        float erosionProgress = smoothstep(.22, 2.8, age);
        // Only fresh rollover strokes get the fuller footprint. By .85s,
        // the existing shrink and erosion behavior takes over unchanged.
        float freshness = 1.0 - smoothstep(.12, .85, age);
        float shrink = mix(1.0, .48, erosionProgress);
        float life = 1.0 - smoothstep(1.9, 2.8, age);
        vec2 delta = (v_uv - u_trails[i].xy) * aspect;
        // Join consecutive pointer samples into a continuous smoky stroke.
        // Break the stroke across pauses and large jumps (for example, a menu).
        vec2 segment = (previousTrail.xy - u_trails[i].xy) * aspect;
        float gap = u_trails[i].z - previousTrail.z;
        float segmentLength = dot(segment, segment);
        if (gap > 0.0 && gap < .24 && segmentLength < .09) {
          float along = clamp(dot(delta, segment) / max(segmentLength, .000001), 0.0, 1.0);
          delta -= segment * along;
        }
        previousTrail = u_trails[i];
        // Fresh strokes have broad, rounded lobes instead of small cutouts.
        // Restore the full irregular shape as they age.
        delta += outlineWarp * mix(1.0, .8, erosionProgress) * mix(1.0, .38, freshness);
        float radius = max(.0005, (.034 + u_trails[i].w * .043) * .82 * shrink * (1.0 + .10 * freshness));
        float strokeRagged = mix(ragged, .72 + broad * .50, freshness * .90);
        float falloff = exp(-dot(delta, delta) * strokeRagged / (radius * radius));
        // The edge erodes first, while noise opens gaps through the interior.
        // Both the dark backdrop and its particles share this disappearing mask.
        float erosionField = (1.0 - falloff) * .50 + erosionNoise * .65;
        // Keep the established disappearing mask, but blend out its holes
        // while the stroke is fresh so the initial shape remains connected.
        float patchProgress = erosionProgress + .45 * pow(1.0 - erosionProgress, 2.0) - .10 * freshness;
        float surviving = 1.0 - smoothstep(.90 - patchProgress, 1.08 - patchProgress, erosionField);
        surviving = mix(surviving, 1.0, freshness * .90);
        // Carry the winning stroke's age into the edge treatment as well.
        float coverage = falloff * surviving * life * u_trails[i].w;
        if (coverage > burn) {
          burn = coverage;
          burnFreshness = freshness;
        }
      }
      burn = min(burn, 1.0);
      // Concentrate the irregularity along the fading contour; keep the
      // black interior solid so the gray particles remain clearly visible.
      float edgeBand = (1.0 - smoothstep(.38, .68, burn)) * (1.0 - burnFreshness * .88);
      float scorch = burn * (1.0 + edgeBand * ((broad - .5) * .90 + (coarse - .5) * .55 + (fine - .5) * .20));
      // Fresh blobs retain a defined outline with a little softness and
      // irregular texture. Older strokes keep their existing erosion.
      float edgeSoftness = mix(.21, .025, burnFreshness);
      float charred = smoothstep(.27 - edgeSoftness, .27 + edgeSoftness, scorch);
      // Dark neutral charcoal hides nearly all photographic detail in the
      // trail interior, leaving the moving gray particles as the main texture.
      float photoGray = dot(color, vec3(.299, .587, .114));
      vec3 charcoal = vec3(.105 + coarse * .004 + fine * .002 + photoGray * .008);
      vec3 burned = mix(color, charcoal, charred);
      color = mix(color, burned, 1.0 - u_menu);

      // Halftone belongs only to the menu. The loading scene is made entirely
      // of the flying sprites, with no stationary-dot handoff.
      float spacing = u_resolution.x < 700.0 ? 5.0 : 6.0;
      // Keep the existing menu treatment independent of the particle intro.
      vec2 grid = v_uv * u_resolution / spacing;
      vec2 cell = floor(grid);
      vec2 cellUV = (cell + .5) * spacing / u_resolution;
      vec3 sampleColor = samplePhoto( roomUV(cellUV)).rgb;
      float luminance = dot(sampleColor, vec3(.299, .587, .114));
      vec2 local = fract(grid) - .5;
      float dotRadius = .11 + pow(luminance, .7) * .37;
      float dotMask = 1.0 - smoothstep(dotRadius - .07, dotRadius, length(local));
      float objects = texture2D(u_objects, roomUV(cellUV)).r;
      float settled = u_menu * objects;
      vec3 halftone = mix(vec3(.025), vec3(.15 + luminance * .57), dotMask * settled);
      float bleed = revealPhoto(v_uv) * (1.0 - u_menu);
      vec3 cover = mix(vec3(.105), halftone, u_menu);
      vec3 result = mix(cover, color, bleed);
      gl_FragColor = vec4(result, 1.0);
    }
  `;
  // Moving particles are joined by a second population that lands on image detail.
  // Its destination selects the object; its flight path stays visible outside it.
  const dotVertexSource = `
    #ifdef GL_FRAGMENT_PRECISION_HIGH
      precision highp float;
    #else
      precision mediump float;
    #endif
    attribute vec4 a_dot;
    attribute float a_detail;
    uniform vec2 u_resolution;
    uniform float u_reveal;
    uniform float u_spacing;
    uniform float u_dpr;
    uniform float u_time;
    varying vec2 v_target;
    varying vec2 v_anchor;
    varying float v_arrival;
    varying float v_opacity;
    varying float v_tone;
    varying float v_distribution;
    varying float v_detail;
    void main() {
      float settledParticle = step(1.5, a_detail);
      float detail = clamp(a_detail - settledParticle * 2.0, 0.0, 1.0);
      // Independent random timing across the entire image: neighbors can
      // arrive early or late, without any spatial groups or regional waves.
      float arrivalSeed = fract(a_dot.z * 43.27 + a_dot.w * 11.63);
      float durationSeed = fract(a_dot.w * 29.71 + a_dot.z * 7.19);
      float cameraFlight = step(.50, fract(a_dot.z * 23.71 + a_dot.w * 9.13));
      // Scattered paths lead; camera particles follow in widely staggered waves.
      // All arrivals finish before the photograph begins uncovering at .76.
      // Independent camera timing avoids a synchronized near-camera burst.
      float cameraSeed = fract(sin(dot(a_dot.xy, vec2(127.1, 311.7)) + a_dot.w * 19.19) * 43758.5453);
      float cameraDuration = .10 + durationSeed * .08 + cameraSeed * .025;
      float scatteredDuration = .10 + durationSeed * .08 + arrivalSeed * .025;
      // Both styles span the full arrival window, preserving the mix at the end.
      float cameraDelay = .04 + cameraSeed * (.74 - .04 - cameraDuration);
      float scatteredDelay = .04 + arrivalSeed * (.74 - .04 - scatteredDuration);
      float delay = mix(scatteredDelay, cameraDelay, cameraFlight);
      float duration = mix(scatteredDuration, cameraDuration, cameraFlight);
      float travel = clamp((u_reveal - delay) / duration, 0.0, 1.0);
      float remaining = pow(1.0 - travel, mix(1.8, 1.25, smoothstep(.30, .58, delay)));
      float angle = a_dot.w * 6.2831853;
      vec2 direction = vec2(cos(angle), sin(angle));
      float lateArrival = smoothstep(.30, .58, delay);
      float distancePx = max(u_resolution.x, u_resolution.y) * (.65 + a_dot.z * .85) * mix(1.0, 2.7, lateArrival);
      // Project particles from near the viewer onto their image-plane anchors.
      // Shared perspective gives a depth flight instead of sideways scattering.
      // Perspective follows depth rather than an oversized flat zoom.
      float depthSeed = fract(a_dot.z * 13.37 + a_dot.w * 37.19);
      float nearDepth = mix(.30, .55, depthSeed) * mix(1.0, .48, lateArrival);
      float depthTravel = 1.0 - pow(1.0 - travel, 1.5);
      float depthScale = mix(1.0, 1.0 / mix(nearDepth, 1.0, depthTravel), cameraFlight);
      float approachSeed = fract(a_dot.z * 61.73 + a_dot.w * 27.19);
      float approachAngle = approachSeed * 6.2831853;
      vec2 approach = vec2(cos(approachAngle), sin(approachAngle));
      vec2 cameraCenter = vec2(.5, .48) + approach * (.12 + depthSeed * .22);
      vec2 projectedOffset = (a_dot.xy - cameraCenter) * u_resolution * (depthScale - 1.0);
      // Independent entry bearings replace the common radial approach.
      float bank = (fract(a_dot.w * 71.13 + a_dot.z * 3.17) - .5) * 2.4;
      mat2 entryRotation = mat2(cos(bank), sin(bank), -sin(bank), cos(bank));
      vec2 cameraOffset = entryRotation * projectedOffset;
      cameraOffset += approach * distancePx * remaining * (.12 + depthSeed * .16);
      cameraOffset += vec2(-approach.y, approach.x) * sin(travel * 3.1415927) * remaining * 18.0;
      vec2 scatteredOffset = direction * distancePx * remaining;
      scatteredOffset += vec2(-direction.y, direction.x) * sin(travel * 3.1415927) * remaining * 40.0;
      vec2 offset = mix(scatteredOffset, cameraOffset, cameraFlight);
      float flowing = smoothstep(.0, .65, travel);
      float phase = a_dot.z * 31.4159 + a_dot.w * 12.5664;
      float speed = .60 + a_dot.w * .90;
      vec2 drift = vec2(
        sin(u_time * speed + phase) * 22.0 + cos(u_time * .29 + phase) * 8.0,
        cos(u_time * speed * .73 + phase) * 27.0 + sin(u_time * .41 + phase) * 8.0
      );
      // Keep detailed object contours close to their photographic positions;
      // the figure retains the tightest motion while room objects drift gently.
      // Loading flights stop exactly on their anchors. Only the rollover
      // population drifts, and only after the photo has fully loaded.
      float rolloverMotion = step(.9999, u_reveal) * (1.0 - settledParticle);
      drift *= mix(1.0, .22, detail) * rolloverMotion;
      vec2 position = a_dot.xy + (offset + drift * flowing) / u_resolution;
      gl_Position = vec4(position * 2.0 - 1.0, 0.0, 1.0);
      gl_PointSize = u_spacing * u_dpr * (.58 + a_dot.w * .32) * .60 * mix(1.0, .80, detail) * min(sqrt(depthScale), 1.8);
      v_target = position;
      v_anchor = a_dot.xy;
      v_detail = detail;
      v_arrival = smoothstep(.75, 1.0, travel);
      float shimmer = .72 + .22 * (.5 + .5 * sin(u_time * 1.4 + phase));
      shimmer = mix(.96, shimmer, rolloverMotion);
      float sparse = mix(1.0 - smoothstep(.65, .85, a_dot.z), 1.0, settledParticle);
      v_tone = .76 + a_dot.w * .18;
      v_distribution = fract(a_dot.z * 17.17 + a_dot.w * 41.31) * mix(1.0, .65, settledParticle);
      v_opacity = smoothstep(.0, .055, travel) * shimmer * sparse
        * mix(1.0, .50 + .50 * smoothstep(.0, .60, travel), cameraFlight);
    }
  `;
  // Sample destinations separately so incoming flights are never clipped away.
  const roomShader = fragmentSource.slice(fragmentSource.indexOf('    vec4 samplePhoto'), fragmentSource.indexOf('    void main()'));
  // Share the burn shader's exact noise, joined strokes, radius, and decay.
  // Particles appear in the charcoal interior and remain with the fading trail.
  const trailNoiseShader = fragmentSource.slice(fragmentSource.indexOf('    float hash'), fragmentSource.indexOf('    vec4 samplePhoto'));
  const trailMaskShader = fragmentSource.slice(fragmentSource.indexOf('      float burn = 0.0;'), fragmentSource.indexOf('      // Dark neutral charcoal'))
    .replaceAll('v_uv', 'screenUV');
  const dotFragmentSource = `
    #ifdef GL_FRAGMENT_PRECISION_HIGH
      precision highp float;
    #else
      precision mediump float;
    #endif
    uniform sampler2D u_image;
    uniform sampler2D u_objects;
    uniform vec2 u_resolution;
    uniform vec2 u_imageSize;
    uniform vec2 u_pointer;
    uniform float u_pulse;
    uniform float u_menu;
    uniform float u_dpr;
    uniform float u_reveal;
    uniform float u_time;
    uniform vec4 u_trails[64];
    varying vec2 v_target;
    varying vec2 v_anchor;
    varying float v_arrival;
    varying float v_opacity;
    varying float v_tone;
    varying float v_distribution;
    varying float v_detail;
    ${trailNoiseShader}
    ${roomShader}
    float trailVisibility(vec2 screenUV) {
      ${trailMaskShader}
      return charred;
    }
    void main() {
      float radius = length(gl_PointCoord - .5);
      float disc = 1.0 - smoothstep(.16, .43, radius);
      float glow = (1.0 - smoothstep(.12, .50, radius)) * .18;
      // Choose particles by their destination, not by where they are in flight.
      // They can cross the dark loading screen before gathering inside objects.
      vec2 anchorUV = roomUV(v_anchor);
      vec4 objectMask = texture2D(u_objects, anchorUV);
      float destination = objectMask.r;
      float personAccent = objectMask.g;
      // A modest increase everywhere, with extra particles in the actual
      // fluorescent fixtures and highlights sampled from the industrial photograph.
      vec3 photo = samplePhoto(anchorUV).rgb;
      float luminance = dot(photo, vec3(.299, .587, .114));
      float illuminated = smoothstep(.20, .70, luminance);
      float loadingDensity = (1.0 - smoothstep(.69, .96, u_reveal)) * .34;
      // Add room-wide coverage without further filling the two people.
      float roomDensity = (1.0 - personAccent) * .20;
      destination = min(.98, destination + .085 + illuminated * .12 + objectMask.b * .07 + personAccent * .10 + roomDensity + loadingDensity);
      // Thin the actual population, not just its brightness, so the subject
      // silhouettes remain loose rather than reading as densely filled shapes.
      float population = smoothstep(v_distribution - .06, v_distribution + .06, destination);
      if (disc + glow < .001 || population < .001 || v_opacity < .001) discard;
      vec2 screenUV = gl_FragCoord.xy / (u_resolution * u_dpr);
      vec4 currentMask = texture2D(u_objects, roomUV(screenUV));
      float objects = currentMask.r;
      float confinement = mix(1.0, .45 + .55 * objects, v_arrival);
      // Blue holds object detail and the figure silhouette. Let particles
      // fly freely before settling into the photographed shapes.
      confinement *= mix(1.0, smoothstep(.08, .42, currentMask.b), v_detail * v_arrival);
      float distribution = population * mix(.50, .92, destination);
      // After loading, reveal particles through the burned background itself,
      // including older strokes after the cursor has moved away.
      float trail = 0.0;
      if (u_reveal > .76) trail = trailVisibility(screenUV);
      // Particles recede with the local loading cover, rather than fading
      // across the whole image before the erosion has reached them.
      float visibility = mix(1.0, trail, revealPhoto(screenUV));
      // Sample the industrial palette: steel and clothing stay cool, while
      // the pale shirt and strongest highlights remain soft ivory.
      float highlight = smoothstep(.45, .85, luminance);
      float tone = mix(.84, 1.0, smoothstep(.06, .82, luminance));
      tone = min(1.0, tone * mix(.92, 1.0, v_tone) + personAccent * .04);
      vec3 photoTint = photo / max(max(photo.r, photo.g), max(photo.b, .08));
      vec3 coolTint = mix(vec3(.70, .84, 1.0), photoTint, .65);
      // Mix neutral-white particles through the room as well as its fixtures.
      float whiteParticle = smoothstep(.80, .92, v_tone);
      // Keep the people photo-colored so their clothing and faces stay distinct;
      // the extra neutral-white particles belong mainly to the room behind them.
      vec3 subjectTint = mix(coolTint, photoTint, .65);
      vec3 roomTint = mix(coolTint, vec3(.97, .99, 1.0), whiteParticle * .25);
      vec3 particleTint = mix(roomTint, subjectTint, personAccent);
      // A restrained neutral palette keeps image detail without colored speckles.
      float particleGray = dot(particleTint, vec3(.299, .587, .114));
      particleTint = mix(vec3(particleGray), particleTint, .15);
      particleTint = mix(vec3(.84, .86, .88), particleTint, .25);
      vec3 light = mix(particleTint * tone, vec3(.94, .95, .96), highlight * .35);
      float lightOpacity = mix(1.15, 1.45, highlight);
      gl_FragColor = vec4(light, min(1.0, disc + glow) * v_opacity
        * distribution * confinement * visibility * lightOpacity * (1.0 - u_menu));
    }
  `;
  function compile(type, source) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
      const info = gl.getShaderInfoLog(shader);
      gl.deleteShader(shader);
      throw new Error(info);
    }
    return shader;
  }
  let program;
  let sceneBuffer;
  let scenePosition;
  let dotProgram;
  let dotBuffer;
  let dotPosition;
  let dotDetail;
  let objectMaskPixels;
  let dotCount = 0;
  const dotUniforms = {};
  const uniforms = {};
  function createObjectMask() {
    // Traced in the 1672 x 941 source photograph so cover cropping and camera
    // drift use exactly the same coordinates as the person and furniture.
    const mask = document.createElement('canvas');
    mask.width = 1672;
    mask.height = 941;
    const ctx = mask.getContext('2d');
    ctx.fillStyle = 'rgb(46, 0, 0)';
    ctx.fillRect(0, 0, mask.width, mask.height);
    function shape(path, strength = .48, detail = .65) {
      ctx.fillStyle = `rgb(${Math.round(strength * 255)}, 0, ${Math.round(detail * 255)})`;
      ctx.fill(new Path2D(path));
    }
    // HP1's wider composition is traced on a 1200 x 560 reference, then
    // normalized to the existing mask texture used by both shaders.
    ctx.save();
    ctx.scale(mask.width / 1200, mask.height / 560);
    shape('M0 326 L432 280 L770 280 L1200 324 V560 H0 Z', .42, .36);
    shape('M0 63 L432 182 V281 L0 356 Z', .48, .58);
    shape('M774 181 L1200 57 V351 L774 281 Z', .48, .58);
    shape('M405 72 L835 31 L828 46 L423 83 Z', .95, .98);
    shape('M471 130 L744 114 L742 121 L480 136 Z', .90, .95);
    ctx.strokeStyle = 'rgb(156, 0, 220)';
    ctx.lineWidth = 4;
    ctx.lineJoin = 'round';
    for (const path of [
      'M240 0 L432 179 M1000 0 L774 179',
      'M67 121 L431 203 M68 137 L431 213',
      'M67 265 L433 253 M68 283 L433 264',
      'M1130 120 L774 203 M1130 138 L774 214',
      'M1130 263 L773 252 M1130 283 L773 264',
      'M66 74 V346 M314 147 V306 M1132 72 V345 M887 146 V305',
      'M0 350 L432 280 M1200 350 L770 280',
      'M180 560 L475 288 M1020 560 L731 288'
    ]) ctx.stroke(new Path2D(path));
    const photo = document.createElement('canvas');
    photo.width = mask.width;
    photo.height = mask.height;
    const photoCtx = photo.getContext('2d');
    photoCtx.drawImage(portrait, 0, 0, photo.width, photo.height);
    const pixels = photoCtx.getImageData(0, 0, photo.width, photo.height).data;
    // Green selects both people; blue adds fine particles inside their outlines.
    const people = [
      'M523 146 Q537 134 548 145 L555 159 L554 178 L549 190 L565 201 L576 223 L580 273 L583 303 L572 320 L568 337 L564 376 L558 414 L559 451 L577 461 Q584 468 575 473 L552 473 L538 465 L531 438 L525 402 L519 444 L514 471 L520 488 Q524 502 512 507 L497 504 L484 493 L482 480 L490 450 L489 410 L492 367 L495 329 L492 307 L483 281 L482 251 L486 226 L495 207 L521 192 L522 183 L519 171 L519 155 Z',
      'M656 145 Q670 136 681 146 L689 160 L689 179 L685 191 L702 199 L722 207 Q734 218 737 242 L742 276 L740 309 L730 331 L721 338 L718 374 L714 412 L711 453 L710 476 L707 495 Q704 508 693 507 L686 500 L685 478 L682 453 L673 418 L667 385 L664 431 L662 456 L661 467 L665 474 Q664 483 652 483 L641 480 Q635 475 641 466 L647 451 L641 417 L639 381 L636 343 L627 336 L628 303 L619 296 L615 280 L623 250 L625 224 L637 207 L654 194 L654 185 L649 169 L649 156 Z'
    ];
    for (const path of people) {
      const outline = new Path2D(path);
      ctx.fillStyle = 'rgb(179, 255, 255)';
      ctx.fill(outline);
      ctx.strokeStyle = 'rgb(210, 255, 255)';
      ctx.lineWidth = 5;
      ctx.lineJoin = 'round';
      ctx.stroke(outline);
    }
    ctx.restore();
    // Refine object contours with the actual photograph, including bright
    // fluorescent highlights that fall outside the traced objects.
    const maskImage = ctx.getImageData(0, 0, mask.width, mask.height);
    const maskPixels = maskImage.data;
    const luminance = new Float32Array(mask.width * mask.height);
    for (let i = 0; i < luminance.length; i++) {
      const pixel = i * 4;
      luminance[i] = (pixels[pixel] * .299 + pixels[pixel + 1] * .587 + pixels[pixel + 2] * .114) / 255;
    }
    for (let y = 3; y < mask.height - 3; y++) {
      for (let x = 3; x < mask.width - 3; x++) {
        const pixel = y * mask.width + x;
        const i = pixel * 4;
        const edge = Math.min(1, Math.max(
          Math.abs(luminance[pixel + 3] - luminance[pixel - 3]),
          Math.abs(luminance[pixel + 3 * mask.width] - luminance[pixel - 3 * mask.width])
        ) * 5);
        if (maskPixels[i + 1] > 0) {
          // Resolve faces, hands, jacket folds, and trousers from the actual photo
          // rather than filling each traced person with an even particle cloud.
          const subjectLight = Math.min(1, luminance[pixel] / .48);
          const face = y > 230 && y < 330 && ((x > 720 && x < 780) || (x > 900 && x < 966));
          maskPixels[i] = Math.min(245, 100 + subjectLight * 70 + edge * 80 + (face ? 22 : 0));
          maskPixels[i + 2] = Math.min(255, 95 + subjectLight * 65 + edge * 130 + (face ? 35 : 0));
          continue;
        }
        const highlight = Math.max(0, Math.min(1, (luminance[pixel] - .55) / .30));
        const objectEdge = maskPixels[i + 2] > 0 ? edge : 0;
        maskPixels[i] = Math.min(245, maskPixels[i] + objectEdge * 58 + highlight * 24);
        maskPixels[i + 2] = Math.max(maskPixels[i + 2], objectEdge * 250, highlight * 180);
      }
    }
    ctx.putImageData(maskImage, 0, 0);
    objectMaskPixels = maskPixels;
    return mask;
  }
  function initRenderer() {
    portrait.hidden = true;
    document.body.classList.remove('photo-loaded');
    const vertex = compile(gl.VERTEX_SHADER, vertexSource);
    const fragment = compile(gl.FRAGMENT_SHADER, fragmentSource);
    program = gl.createProgram();
    gl.attachShader(program, vertex);
    gl.attachShader(program, fragment);
    gl.linkProgram(program);
    gl.deleteShader(vertex);
    gl.deleteShader(fragment);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program));
    gl.useProgram(program);
    sceneBuffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, sceneBuffer);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1,-1, 1,-1, -1,1, -1,1, 1,-1, 1,1]), gl.STATIC_DRAW);
    scenePosition = gl.getAttribLocation(program, 'a_position');
    gl.enableVertexAttribArray(scenePosition);
    gl.vertexAttribPointer(scenePosition, 2, gl.FLOAT, false, 0, 0);
    for (const name of ['image','objects','resolution','imageSize','pointer','time','menu','reveal','pulse']) {
      uniforms[name] = gl.getUniformLocation(program, `u_${name}`);
    }
    uniforms.trails = gl.getUniformLocation(program, 'u_trails[0]');
    const texture = gl.createTexture();
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    // Keep large originals compatible with tablet GPU texture limits.
    const textureLimit = gl.getParameter(gl.MAX_TEXTURE_SIZE);
    const textureScale = Math.min(1, textureLimit / Math.max(portrait.naturalWidth, portrait.naturalHeight));
    let photoTexture = portrait;
    if (textureScale < 1) {
      photoTexture = document.createElement('canvas');
      photoTexture.width = Math.max(1, Math.round(portrait.naturalWidth * textureScale));
      photoTexture.height = Math.max(1, Math.round(portrait.naturalHeight * textureScale));
      const textureContext = photoTexture.getContext('2d');
      textureContext.imageSmoothingQuality = 'high';
      textureContext.drawImage(portrait, 0, 0, photoTexture.width, photoTexture.height);
    }
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, photoTexture);
    gl.uniform1i(uniforms.image, 0);
    const objectTexture = gl.createTexture();
    gl.activeTexture(gl.TEXTURE2);
    gl.bindTexture(gl.TEXTURE_2D, objectTexture);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, createObjectMask());
    gl.uniform1i(uniforms.objects, 2);
    gl.activeTexture(gl.TEXTURE0);
    gl.uniform2f(uniforms.imageSize, portrait.naturalWidth, portrait.naturalHeight);
    const dotVertex = compile(gl.VERTEX_SHADER, dotVertexSource);
    const dotFragment = compile(gl.FRAGMENT_SHADER, dotFragmentSource);
    dotProgram = gl.createProgram();
    gl.attachShader(dotProgram, dotVertex);
    gl.attachShader(dotProgram, dotFragment);
    gl.linkProgram(dotProgram);
    gl.deleteShader(dotVertex);
    gl.deleteShader(dotFragment);
    if (!gl.getProgramParameter(dotProgram, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(dotProgram));
    dotPosition = gl.getAttribLocation(dotProgram, 'a_dot');
    dotDetail = gl.getAttribLocation(dotProgram, 'a_detail');
    dotBuffer = gl.createBuffer();
    for (const name of ['image','objects','resolution','imageSize','pointer','pulse','menu','reveal','spacing','dpr','time']) {
      dotUniforms[name] = gl.getUniformLocation(dotProgram, `u_${name}`);
    }
    dotUniforms.trails = gl.getUniformLocation(dotProgram, 'u_trails[0]');
    rendererReady = true;
    resize();
    start = previous = performance.now();
    elapsed = 0;
    reveal = paused ? 1 : 0;
    document.body.classList.add('webgl-ready');
    document.body.classList.remove('no-webgl');
    scheduleFrame();
  }
  function fallback(error) {
    updateTitleReveal(1);
    console.warn('Portfolio image effect unavailable; displaying the photograph.', error);
    rendererReady = false;
    showFallbackPhoto();
    document.body.classList.remove('webgl-ready');
    document.body.classList.add('no-webgl');
    loadingVignette.style.opacity = '0';
    motionButton.hidden = true;
    document.querySelector('.interaction-hint').hidden = true;
  }
  async function loadImage() {
    if (imageReady || !portrait.complete || !portrait.naturalWidth) return;
    imageReady = true;
    try {
      await Promise.all([pageLoaded, portrait.decode()]);
      initRenderer();
    } catch (error) { fallback(error); }
  }
  portrait.addEventListener('load', loadImage);
  portrait.addEventListener('error', () => fallback('Image could not load.'));
  if (portrait.complete) loadImage();

  function resize() {
    const ratio = Math.min(devicePixelRatio || 1, innerWidth <= 700 ? 3 : 2);
    canvas.width = Math.round(innerWidth * ratio);
    canvas.height = Math.round(innerHeight * ratio);
    if (!rendererReady) return;
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.useProgram(program);
    gl.uniform2f(uniforms.resolution, innerWidth, innerHeight);
    const spacing = innerWidth < 700 ? 6.5 : 7.6;
    const columns = Math.ceil(innerWidth / spacing);
    const rows = Math.ceil(innerHeight / spacing);
    const points = [];
    const screenAspect = innerWidth / innerHeight;
    const imageAspect = portrait.naturalWidth / portrait.naturalHeight;
    const portraitZoom = innerWidth <= 700 ? 1.015 : 1.035;
    const fitX = Math.min(screenAspect / imageAspect, 1) / portraitZoom;
    const fitY = Math.min(imageAspect / screenAspect, 1) / portraitZoom;
    const portraitCenterX = .5;
    function definitionAt(x, y, channel = 2) {
      // Match coverUV and the source mask's top-down pixel coordinates.
      const px = Math.floor(((x - .5) * fitX + portraitCenterX) * 1672);
      const py = Math.floor((.5 - (y - .5) * fitY) * 941);
      if (px < 0 || px >= 1672 || py < 0 || py >= 941) return 0;
      return objectMaskPixels[(py * 1672 + px) * 4 + channel] / 255;
    }
    for (let y = 0; y < rows; y++) {
      for (let x = 0; x < columns; x++) {
        const px = (x + .15 + Math.random() * .7) * spacing / innerWidth;
        const py = (y + .15 + Math.random() * .7) * spacing / innerHeight;
        points.push(px, py, Math.random(), Math.random(), definitionAt(px, py));
        // Interleave smaller, independently timed particles across object
        // contours, highlights, and the figure to resolve their shapes.
        const detailX = (x + .7 + Math.random() * .5) * spacing / innerWidth;
        const detailY = (y + .7 + Math.random() * .5) * spacing / innerHeight;
        const definition = definitionAt(detailX, detailY);
        // Extra anchors fly in, then stop exactly on the photographed room.
        // The +2 flag distinguishes these from the existing drifting particles.
        if (Math.random() < .35 + definition * .65) {
          points.push(detailX, detailY, Math.random(), Math.random(), definition + 2);
        }
        if (definition > 0 && Math.random() < definition) {
          points.push(detailX, detailY, Math.random(), Math.random(), definition);
        }
      }
    }
    // A finer stationary layer only on the people keeps their likeness readable
    // without increasing the room-wide moving particle population.
    const subjectSpacing = spacing * .65;
    for (let y = subjectSpacing / 2; y < innerHeight; y += subjectSpacing) {
      for (let x = subjectSpacing / 2; x < innerWidth; x += subjectSpacing) {
        const px = (x + (Math.random() - .5) * subjectSpacing * .4) / innerWidth;
        const py = (y + (Math.random() - .5) * subjectSpacing * .4) / innerHeight;
        if (definitionAt(px, py, 1) < .5) continue;
        const detail = definitionAt(px, py);
        if (Math.random() < detail) points.push(px, py, Math.random(), Math.random(), detail + 2);
      }
    }
    dotCount = points.length / 5;
    gl.bindBuffer(gl.ARRAY_BUFFER, dotBuffer);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(points), gl.STATIC_DRAW);
    gl.useProgram(dotProgram);
    gl.uniform1i(dotUniforms.image, 0);
    gl.uniform1i(dotUniforms.objects, 2);
    gl.uniform2f(dotUniforms.resolution, innerWidth, innerHeight);
    gl.uniform2f(dotUniforms.imageSize, portrait.naturalWidth, portrait.naturalHeight);
    gl.uniform1f(dotUniforms.spacing, spacing);
    gl.uniform1f(dotUniforms.dpr, ratio);
    gl.useProgram(program);
    scheduleFrame();
  }
  window.addEventListener('resize', resize);
  function addTrail(x, y, strength) {
    if (paused || activePanel || (reelOpen && (innerWidth <= 1100 || touchDevice.matches)) || reveal < 1) return;
    const offset = (trailIndex++ % 64) * 4;
    trails[offset] = x;
    trails[offset + 1] = 1 - y;
    trails[offset + 2] = elapsed;
    trails[offset + 3] = strength;
    scheduleFrame();
  }
  window.addEventListener('pointermove', event => {
    pointer.x = event.clientX / innerWidth;
    pointer.y = event.clientY / innerHeight;
    if (paused) return;
    pointer.tx = (pointer.x - .5) * 2;
    pointer.ty = (.5 - pointer.y) * 2;
    if (event.target.closest('a,button,dialog')) return;
    if (performance.now() - lastTrail > 16) {
      addTrail(pointer.x, pointer.y, .85);
      lastTrail = performance.now();
    }
    scheduleFrame();
  }, { passive: true });
  function leaveScene() {
    pointer.tx = pointer.ty = 0;
  }
  document.documentElement.addEventListener('pointerleave', leaveScene);
  window.addEventListener('blur', leaveScene);
  window.addEventListener('pointerdown', event => {
    if (!event.target.closest('a,button,dialog')) addTrail(event.clientX / innerWidth, event.clientY / innerHeight, 1.2);
  }, { passive: true });
  canvas.addEventListener('webglcontextlost', event => {
    event.preventDefault();
    cancelAnimationFrame(frameId);
    frameId = 0;
    fallback('Graphics context was lost.');
  });
  canvas.addEventListener('webglcontextrestored', () => {
    try {
      initRenderer();
      motionButton.hidden = false;
      document.querySelector('.interaction-hint').hidden = false;
    } catch (error) { fallback(error); }
  });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      cancelAnimationFrame(frameId);
      frameId = 0;
    }
    else { previous = performance.now(); scheduleFrame(); }
  });
  function scheduleFrame() {
    if (!frameId && rendererReady && !document.hidden) frameId = requestAnimationFrame(render);
  }
  function render(now) {
    frameId = 0;
    if (!rendererReady) return;
    const frameSeconds = Math.max(0, (now - previous) / 1000);
    const dt = Math.min(frameSeconds, .05);
    previous = now;
    // Keep loading and trail lifetimes in real time even when frames drop;
    // only motion interpolation needs a capped time step.
    if (!paused) elapsed += frameSeconds;
    const smooth = 1 - Math.exp(-dt * 16);
    pointer.x3d += (pointer.tx - pointer.x3d) * smooth;
    pointer.y3d += (pointer.ty - pointer.y3d) * smooth;
    menuMix = paused ? menuTarget : menuMix + (menuTarget - menuMix) * (1 - Math.exp(-dt * 3.8));
    if (Math.abs(menuMix - menuTarget) < .001) menuMix = menuTarget;
    reveal = paused ? 1 : Math.min(1, Math.max(0, (elapsed - .12) / 5.8));
    // Finish the title during the particle intro, before the photo opens at .76.
    if (loadingBrand) {
      const brandIn = Math.min(1, Math.max(0, (elapsed - .05) / .85));
      const brandOut = Math.min(1, Math.max(0, (elapsed - 1.05) / .55));
      const brandLight = brandOut > 0 ? 1 - brandOut : brandIn;
      if (now - lastBrandFrame >= 33 && elapsed < 1.65) {
        lastBrandFrame = now;
        const threshold = -14 + brandLight * 15;
        const spread = .9 * Math.sin(Math.PI * brandLight);
        brandThresholds.forEach((node, index) => node.setAttribute('intercept',
          String(threshold + (index === 1 ? spread : index === 2 ? -spread : 0))));
        loadingBrand.classList.toggle('brand-formed', brandIn >= 1 && brandOut === 0);
      }

      loadingBrand.style.opacity = paused || brandOut >= 1 ? '0' : '1';
    }
    updateTitleReveal(paused ? 1 : (elapsed - 1.45) / 1.8, now);
    if (reveal === 1 && !document.body.classList.contains('intro-complete')) document.body.classList.add('intro-complete');
    // Staggered flights finish by .74. Hold the moving particles until .76,
    // then uncover the photo and fade the loading vignette together.
    const opening = Math.min(1, Math.max(0, (reveal - .76) / .24));
    const vignetteOpacity = paused || activePanel ? 0 : 1 - opening * opening * (3 - 2 * opening);
    const opacity = vignetteOpacity.toFixed(3);
    if (loadingVignette.style.opacity !== opacity) loadingVignette.style.opacity = opacity;
    pulse *= Math.exp(-dt * 3);
    gl.useProgram(program);
    gl.bindBuffer(gl.ARRAY_BUFFER, sceneBuffer);
    gl.enableVertexAttribArray(scenePosition);
    gl.vertexAttribPointer(scenePosition, 2, gl.FLOAT, false, 0, 0);
    gl.uniform2f(uniforms.pointer, paused ? 0 : pointer.x3d, paused ? 0 : pointer.y3d);
    gl.uniform1f(uniforms.time, elapsed);
    gl.uniform1f(uniforms.menu, menuMix);
    gl.uniform1f(uniforms.reveal, reveal);
    gl.uniform1f(uniforms.pulse, paused ? 0 : pulse);
    gl.uniform4fv(uniforms.trails, trails);
    gl.drawArrays(gl.TRIANGLES, 0, 6);
    const newestTrail = ((trailIndex + 63) % 64) * 4;
    const hasTrail = elapsed - trails[newestTrail + 2] < 2.8;
    if (menuMix < 1 && (reveal < 1 || hasTrail)) {
      gl.useProgram(dotProgram);
      gl.bindBuffer(gl.ARRAY_BUFFER, dotBuffer);
      gl.enableVertexAttribArray(dotPosition);
      gl.vertexAttribPointer(dotPosition, 4, gl.FLOAT, false, 20, 0);
      gl.enableVertexAttribArray(dotDetail);
      gl.vertexAttribPointer(dotDetail, 1, gl.FLOAT, false, 20, 16);
      gl.uniform1f(dotUniforms.reveal, reveal);
      gl.uniform1f(dotUniforms.time, elapsed);
      gl.uniform4fv(dotUniforms.trails, trails);
      gl.uniform1f(dotUniforms.menu, menuMix);
      gl.uniform1f(dotUniforms.pulse, paused ? 0 : pulse);
      gl.uniform2f(dotUniforms.pointer, paused ? 0 : pointer.x3d, paused ? 0 : pointer.y3d);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
      gl.drawArrays(gl.POINTS, 0, dotCount);
      gl.disable(gl.BLEND);
      gl.disableVertexAttribArray(dotPosition);
      gl.disableVertexAttribArray(dotDetail);
    }
    // Stop drawing once paused; dialog changes and resize explicitly request a frame.
    // Let the mobile reel use the GPU once the background camera has settled.
    const restingBehindMobileReel = reelOpen && (innerWidth <= 1100 || touchDevice.matches) && reveal === 1 &&
      Math.abs(menuMix - menuTarget) < .001 &&
      Math.abs(pointer.tx - pointer.x3d) + Math.abs(pointer.ty - pointer.y3d) < .001;
    if (!paused && !restingBehindMobileReel) scheduleFrame();
  }
})();
