(() => {
  'use strict';
  const canvas = document.querySelector('#scene');
  const portrait = document.querySelector('.portrait');
  const framedArtwork = document.querySelector('.framed-artwork');
  const motionButton = document.querySelector('.motion-toggle');
  const loadingVignette = document.querySelector('.loading-vignette');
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
    if (paused) loadingVignette.style.opacity = '0';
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

  // Native WebGL keeps the effect self-contained: no framework or CDN runtime needed.
  const gl = canvas.getContext('webgl', { alpha: false, antialias: false, powerPreference: 'low-power' });
  if (!gl) {
    document.body.classList.add('no-webgl');
    loadingVignette.style.opacity = '0';
    motionButton.hidden = true;
    document.querySelector('.interaction-hint').hidden = true;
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
    uniform sampler2D u_artwork;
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
      // Source-image pixels, excluding the black frame itself. Outside these
      // exact bounds the original photograph is used without any AI edits.
      vec2 pixel = vec2(uv.x, 1.0 - uv.y) * vec2(1672.0, 941.0);
      if (pixel.x >= 1118.0 && pixel.x < 1500.0 && pixel.y >= 71.0 && pixel.y < 479.0) {
        return texture2D(u_artwork, uv);
      }
      return texture2D(u_image, uv);
    }
    vec2 coverUV(vec2 uv) {
      float screenAspect = u_resolution.x / u_resolution.y;
      float imageAspect = u_imageSize.x / u_imageSize.y;
      vec2 fit = vec2(min(screenAspect / imageAspect, 1.0), min(imageAspect / screenAspect, 1.0));
      return (uv - 0.5) * fit / 1.065 + .5;
    }
    vec2 roomUV(vec2 screenUV) {
      vec2 uv = coverUV(screenUV);
      vec2 centered = uv - .5;
      // A small, uniform camera drift moves the whole photograph together.
      // Broader but gentler perspective adds room depth without bending the face.
      float face = length((uv - vec2(.45, .62)) / vec2(.105, .15));
      float outsideFace = smoothstep(.9, 1.8, face);
      vec2 edges = smoothstep(vec2(.035), vec2(.44), abs(centered));
      float room = (.20 + .80 * max(edges.x, edges.y)) * outsideFace;
      vec2 perspective = u_pointer * .008;
      perspective += centered * dot(centered, u_pointer) * .014;
      uv += u_pointer * .0025;
      uv += room * (perspective + centered * u_pulse * .003);
      return clamp(uv, .001, .999);
    }
    void main() {
      vec2 uv = roomUV(v_uv);
      vec3 color = samplePhoto( uv).rgb;
      float burn = 0.0;
      float heat = 0.0;
      vec2 aspect = vec2(u_resolution.x / u_resolution.y, 1.0);
      // Stationary, layered noise gives the rim organic nicks without making
      // the photograph itself ripple or the burn boundary flicker.
      vec2 burnUV = v_uv * aspect;
      float coarse = noise(burnUV * 42.0);
      float fine = noise(burnUV * 135.0 + vec2(17.2, 9.1));
      float ragged = .72 + coarse * .48 + fine * .20;
      vec4 previousTrail = u_trails[63];
      for (int i = 0; i < 64; i++) {
        float age = max(0.0, u_time - u_trails[i].z);
        // Empty/expired strokes do not need the expensive burn calculation.
        if (age >= 11.0) {
          previousTrail = u_trails[i];
          continue;
        }
        float life = exp(-max(0.0, age - 1.2) * .28);
        life *= 1.0 - smoothstep(8.0, 11.0, age);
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
        float radius = (.030 + u_trails[i].w * .043 + min(age, 5.0) * .0025) * .82;
        float falloff = exp(-dot(delta, delta) * ragged / (radius * radius));
        burn += falloff * life * u_trails[i].w;
        heat += falloff * exp(-age * .48) * u_trails[i].w;
      }
      burn = min(burn, 1.65);
      float scorch = burn * (.76 + fine * .40);
      float charred = smoothstep(.13, .62, scorch);
      // A narrow, irregular red-orange contour surrounds the charcoal interior.
      float rim = exp(-pow((scorch - .25) / .045, 2.0));
      float halo = exp(-pow((scorch - .25) / .13, 2.0));
      float warmth = smoothstep(.015, .17, heat);
      // Soften fine photographic detail only within the scorched region.
      // Broad silhouettes remain visible through the denser charcoal layer.
      vec3 obscured = color;
      if (charred > .001) {
        vec2 spread = vec2(6.0) / u_imageSize;
        obscured = color * .12;
        obscured += samplePhoto( uv + vec2(spread.x, 0.0)).rgb * .14;
        obscured += samplePhoto( uv - vec2(spread.x, 0.0)).rgb * .14;
        obscured += samplePhoto( uv + vec2(0.0, spread.y)).rgb * .14;
        obscured += samplePhoto( uv - vec2(0.0, spread.y)).rgb * .14;
        obscured += samplePhoto( uv + spread).rgb * .08;
        obscured += samplePhoto( uv - spread).rgb * .08;
        obscured += samplePhoto( uv + vec2(spread.x, -spread.y)).rgb * .08;
        obscured += samplePhoto( uv + vec2(-spread.x, spread.y)).rgb * .08;
      }
      float photoGray = dot(obscured, vec3(.299, .587, .114));
      float ashTexture = .28 + fine * .08 + coarse * .035;
      vec3 charcoal = mix(obscured, vec3(photoGray), .98) * ashTexture + vec3(.014);
      vec3 burned = mix(color, charcoal, charred * .985);
      burned += vec3(.62, .045, .008) * halo * warmth * .32;
      burned += vec3(1.0, .18, .025) * rim * warmth * .78;
      color = mix(color, burned, 1.0 - u_menu);

      // Image-sampled halftone: each dot retains the portrait's tone and silhouette.
      float spacing = u_resolution.x < 700.0 ? 5.0 : 6.0;
      // Restore the stationary halftone grid. Independent particles fly into
      // these exact locations before this settled version takes over.
      vec2 grid = v_uv * u_resolution / spacing;
      vec2 cell = floor(grid);
      vec2 cellUV = (cell + .5) * spacing / u_resolution;
      vec3 sampleColor = samplePhoto( roomUV(cellUV)).rgb;
      float luminance = dot(sampleColor, vec3(.299, .587, .114));
      vec2 local = fract(grid) - .5;
      float dotRadius = .11 + pow(luminance, .7) * .37;
      float dotMask = 1.0 - smoothstep(dotRadius - .07, dotRadius, length(local));
      float settled = mix(step(.60, u_reveal), 1.0, u_menu);
      vec3 halftone = mix(vec3(.025), vec3(.15 + luminance * .57), dotMask * settled);
      float field = noise(cell * .17) * .65 + hash(cell) * .35;
      float progress = smoothstep(.60, 1.0, u_reveal) * (1.0 - u_menu);
      float bleed = smoothstep(field - .16, field + .16, progress * 1.45 - .2);
      vec3 result = mix(halftone, color, bleed);
      // A warm edge briefly blooms as the image develops through the dots.
      result += vec3(.18, .065, .012) * (1.0 - abs(bleed * 2.0 - 1.0)) * .5;
      gl_FragColor = vec4(result, 1.0);
    }
  `;
  // Point sprites allow every dot to cross cell boundaries on its own path;
  // no scaling, rotation, or movement is applied to the complete dot field.
  const dotVertexSource = `
    precision mediump float;
    attribute vec4 a_dot;
    uniform vec2 u_resolution;
    uniform float u_reveal;
    uniform float u_spacing;
    uniform float u_dpr;
    varying vec2 v_target;
    varying float v_opacity;
    void main() {
      float delay = a_dot.z * .36;
      float duration = .13 + a_dot.w * .07;
      float travel = clamp((u_reveal - delay) / duration, 0.0, 1.0);
      float remaining = pow(1.0 - travel, 3.0);
      float angle = a_dot.w * 6.2831853;
      vec2 direction = vec2(cos(angle), sin(angle));
      float distancePx = 55.0 + a_dot.z * 170.0;
      vec2 offset = direction * distancePx * remaining;
      offset += vec2(-direction.y, direction.x) * sin(travel * 3.1415927) * remaining * 40.0;
      vec2 position = a_dot.xy + offset / u_resolution;
      gl_Position = vec4(position * 2.0 - 1.0, 0.0, 1.0);
      gl_PointSize = u_spacing * u_dpr;
      v_target = a_dot.xy;
      v_opacity = smoothstep(.0, .12, travel);
    }
  `;
  // Use the same texture coordinates as the settled dots to avoid a jump.
  const roomShader = fragmentSource.slice(fragmentSource.indexOf('    vec4 samplePhoto'), fragmentSource.indexOf('    void main()'));
  const dotFragmentSource = `
    precision mediump float;
    uniform sampler2D u_image;
    uniform sampler2D u_artwork;
    uniform vec2 u_resolution;
    uniform vec2 u_imageSize;
    uniform vec2 u_pointer;
    uniform float u_pulse;
    uniform float u_menu;
    varying vec2 v_target;
    varying float v_opacity;
    ${roomShader}
    void main() {
      vec3 photo = samplePhoto( roomUV(v_target)).rgb;
      float luminance = dot(photo, vec3(.299, .587, .114));
      float radius = .11 + pow(luminance, .7) * .37;
      float disc = 1.0 - smoothstep(radius - .07, radius, length(gl_PointCoord - .5));
      gl_FragColor = vec4(vec3(.15 + luminance * .57), disc * v_opacity * (1.0 - u_menu));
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
  let dotCount = 0;
  const dotUniforms = {};
  const uniforms = {};
  function initRenderer() {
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
    for (const name of ['image','artwork','resolution','imageSize','pointer','time','menu','reveal','pulse']) {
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
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, portrait);
    gl.uniform1i(uniforms.image, 0);
    const artworkTexture = gl.createTexture();
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, artworkTexture);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, framedArtwork);
    gl.uniform1i(uniforms.artwork, 1);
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
    dotBuffer = gl.createBuffer();
    for (const name of ['image','artwork','resolution','imageSize','pointer','pulse','menu','reveal','spacing','dpr']) {
      dotUniforms[name] = gl.getUniformLocation(dotProgram, `u_${name}`);
    }
    rendererReady = true;
    resize();
    start = previous = performance.now();
    reveal = paused ? 1 : 0;
    document.body.classList.add('webgl-ready');
    document.body.classList.remove('no-webgl');
    scheduleFrame();
  }
  function fallback(error) {
    console.warn('Portfolio image effect unavailable; displaying the photograph.', error);
    rendererReady = false;
    document.body.classList.remove('webgl-ready');
    document.body.classList.add('no-webgl');
    loadingVignette.style.opacity = '0';
    motionButton.hidden = true;
    document.querySelector('.interaction-hint').hidden = true;
  }
  function loadImage() {
    if (imageReady || !portrait.complete || !framedArtwork.complete || !portrait.naturalWidth || !framedArtwork.naturalWidth) return;
    imageReady = true;
    try { initRenderer(); } catch (error) { fallback(error); }
  }
  portrait.addEventListener('load', loadImage);
  framedArtwork.addEventListener('load', loadImage);
  framedArtwork.addEventListener('error', () => fallback('Framed artwork could not load.'));
  portrait.addEventListener('error', () => fallback('Image could not load.'));
  if (portrait.complete) loadImage();

  function resize() {
    const ratio = Math.min(devicePixelRatio || 1, 1.5);
    canvas.width = Math.round(innerWidth * ratio);
    canvas.height = Math.round(innerHeight * ratio);
    if (!rendererReady) return;
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.useProgram(program);
    gl.uniform2f(uniforms.resolution, innerWidth, innerHeight);
    const spacing = innerWidth < 700 ? 5 : 6;
    const columns = Math.ceil(innerWidth / spacing);
    const rows = Math.ceil(innerHeight / spacing);
    const points = new Float32Array(columns * rows * 4);
    let index = 0;
    for (let y = 0; y < rows; y++) {
      for (let x = 0; x < columns; x++) {
        points[index++] = (x + .5) * spacing / innerWidth;
        points[index++] = (y + .5) * spacing / innerHeight;
        points[index++] = Math.random();
        points[index++] = Math.random();
      }
    }
    dotCount = columns * rows;
    gl.bindBuffer(gl.ARRAY_BUFFER, dotBuffer);
    gl.bufferData(gl.ARRAY_BUFFER, points, gl.STATIC_DRAW);
    gl.useProgram(dotProgram);
    gl.uniform1i(dotUniforms.image, 0);
    gl.uniform1i(dotUniforms.artwork, 1);
    gl.uniform2f(dotUniforms.resolution, innerWidth, innerHeight);
    gl.uniform2f(dotUniforms.imageSize, portrait.naturalWidth, portrait.naturalHeight);
    gl.uniform1f(dotUniforms.spacing, spacing);
    gl.uniform1f(dotUniforms.dpr, ratio);
    gl.useProgram(program);
    scheduleFrame();
  }
  window.addEventListener('resize', resize);
  function addTrail(x, y, strength) {
    if (paused || activePanel) return;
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
    if (performance.now() - lastTrail > 80) {
      addTrail(pointer.x, pointer.y, .85);
      lastTrail = performance.now();
    }
    scheduleFrame();
  }, { passive: true });
  document.documentElement.addEventListener('pointerleave', () => { pointer.tx = pointer.ty = 0; });
  window.addEventListener('wheel', event => {
    if (event.ctrlKey || event.target.closest('a,button,dialog')) return;
    event.preventDefault();
    pointer.x = event.clientX / innerWidth;
    pointer.y = event.clientY / innerHeight;
    addTrail(pointer.x, pointer.y, Math.min(1.4, .7 + Math.abs(event.deltaY) / 400));
    if (!paused) pulse = Math.min(1.4, pulse + .4);
    scheduleFrame();
  }, { passive: false });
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
    if (document.hidden) { cancelAnimationFrame(frameId); frameId = 0; }
    else { previous = performance.now(); scheduleFrame(); }
  });
  function scheduleFrame() {
    if (!frameId && rendererReady && !document.hidden) frameId = requestAnimationFrame(render);
  }
  function render(now) {
    frameId = 0;
    if (!rendererReady) return;
    const dt = Math.min((now - previous) / 1000, .05);
    previous = now;
    elapsed = (now - start) / 1000;
    const smooth = 1 - Math.exp(-dt * 5);
    pointer.x3d += (pointer.tx - pointer.x3d) * smooth;
    pointer.y3d += (pointer.ty - pointer.y3d) * smooth;
    menuMix = paused ? menuTarget : menuMix + (menuTarget - menuMix) * (1 - Math.exp(-dt * 3.8));
    if (Math.abs(menuMix - menuTarget) < .001) menuMix = menuTarget;
    reveal = paused ? 1 : Math.min(1, Math.max(0, (elapsed - .12) / 3.8));
    // Keep the vignette over all page content until the image starts resolving.
    const opening = Math.min(1, Math.max(0, (reveal - .62) / .38));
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
    if (reveal < .60 && menuMix < 1) {
      gl.useProgram(dotProgram);
      gl.bindBuffer(gl.ARRAY_BUFFER, dotBuffer);
      gl.enableVertexAttribArray(dotPosition);
      gl.vertexAttribPointer(dotPosition, 4, gl.FLOAT, false, 0, 0);
      gl.uniform1f(dotUniforms.reveal, reveal);
      gl.uniform1f(dotUniforms.menu, menuMix);
      gl.uniform1f(dotUniforms.pulse, paused ? 0 : pulse);
      gl.uniform2f(dotUniforms.pointer, paused ? 0 : pointer.x3d, paused ? 0 : pointer.y3d);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
      gl.drawArrays(gl.POINTS, 0, dotCount);
      gl.disable(gl.BLEND);
      gl.disableVertexAttribArray(dotPosition);
    }
    // Stop drawing once paused; dialog changes and resize explicitly request a frame.
    if (!paused) scheduleFrame();
  }
})();
