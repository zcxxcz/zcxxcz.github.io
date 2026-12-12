(function () {
  'use strict';
  const H = window.Harbor;
  const T = THREE;
  const canvas = document.querySelector('canvas');
  const renderer = new T.WebGLRenderer({
    canvas,
    antialias: false,
    alpha: false,
    powerPreference: 'high-performance',
  });
  renderer.outputColorSpace = T.SRGBColorSpace;
  renderer.toneMapping = T.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.03;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFSoftShadowMap;
  renderer.shadowMap.autoUpdate = false;
  renderer.shadowMap.needsUpdate = true;

  const scene = new T.Scene();
  scene.background = new T.Color(0xc5ccca);
  scene.environment = H.makeEnvironment();
  scene.fog = new T.FogExp2(0xbab6c7, 0.0059);
  const camera = new T.PerspectiveCamera(55, 1, 0.12, 4500);

  const daylight = new T.HemisphereLight(0xc6daff, 0xb48d8b, 1.29);
  scene.add(daylight);
  const sun = new T.DirectionalLight(0xffc484, 4.55);
  sun.target.position.set(0, 2, -12);
  sun.position.copy(sun.target.position).add(H.sun.clone().multiplyScalar(145));
  Object.assign(sun.shadow.camera, { left: -64, right: 64, top: 32, bottom: -16, near: 30, far: 260 });
  const resolution = Math.min(renderer.capabilities.maxTextureSize, innerWidth > 820 ? 4096 : 2048);
  sun.shadow.mapSize.set(resolution, resolution / 2);
  sun.shadow.bias = -0.00012;
  sun.shadow.normalBias = 0.039;
  sun.castShadow = true;
  scene.add(sun, sun.target);

  // The coast's physical waterline also drives the foam in the sea shader.
  const ctx = { scene, camera, renderer, updates: [], foamRocks: [], ...H.makeResources(renderer) };
  H.buildCoast(ctx);
  H.buildHarbor(ctx);
  H.buildSeaSky(ctx);
  const navigate = H.navigate(camera, canvas);
  const film = H.film(renderer, scene, camera);
  let quality = 1,
    lost = false,
    elapsed = 0,
    previousTime = 0;
  let slowSeconds = 0,
    cost = 16.7,
    lastShadow = 0;
  function resize() {
    const w = Math.max(1, canvas.clientWidth),
      h = Math.max(1, canvas.clientHeight);
    const scale = Math.min(devicePixelRatio || 1, 1.75, 2140 / Math.max(w, h)) * quality;
    renderer.setPixelRatio(scale);
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    film.resize(quality);
  }
  resize();
  window.addEventListener('resize', resize);
  document.addEventListener('visibilitychange', () => {
    previousTime = 0;
    slowSeconds = 0;
  });
  canvas.addEventListener('webglcontextlost', () => {
    lost = true;
  });
  canvas.addEventListener('webglcontextrestored', () => {
    lost = false;
    previousTime = 0;
    renderer.shadowMap.needsUpdate = true;
    resize();
  });

  function draw(now) {
    requestAnimationFrame(draw);
    if (lost || document.hidden) return;
    const gap = previousTime ? Math.max(0, now - previousTime) : 16.67;
    previousTime = now;
    const dt = Math.min(0.075, gap / 1000);
    elapsed += dt;
    navigate(elapsed, dt);
    for (const update of ctx.updates) update(elapsed, dt);
    if (elapsed - lastShadow > 0.32) {
      renderer.shadowMap.needsUpdate = true;
      lastShadow = elapsed;
    }
    film.render(elapsed);
    if (gap < 250) cost += (gap - cost) * 0.055;
    // A short slow frame while compiling shaders should not lower the resolution.
    slowSeconds = cost > 28 ? slowSeconds + dt : Math.max(0, slowSeconds - dt);
    if (slowSeconds > 2.2 && quality > 0.72) {
      quality = Math.max(0.72, quality - 0.12);
      slowSeconds = 0;
      cost = 16.7;
      resize();
    }
  }
  requestAnimationFrame(draw);
})();
