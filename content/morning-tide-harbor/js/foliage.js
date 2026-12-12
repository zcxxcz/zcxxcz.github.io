(function (H) {
  'use strict';
  // Small sprays of needles at the rim of each solid crown catch the sun.
  // Bake one transparent branch silhouette, then vary its pitch, roll and tint.
  H.needles = function (scene) {
    const T = THREE;
    let state = 87439;
    function random() {
      state = (Math.imul(1664525, state) + 1013904223) >>> 0;
      return state / 4294967296;
    }
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 128;
    const g = canvas.getContext('2d');
    g.lineCap = 'round';
    for (let i = 0; i < 13; i++) {
      const a = (i / 12 - 0.5) * 2.97,
        span = 40 + random() * 26;
      const x = 64 + span * Math.sin(a) * 0.91,
        y = 99 - span * Math.cos(a) - random() * 17;
      g.strokeStyle = '#a4a4a4';
      g.lineWidth = 2.6;
      g.beginPath();
      g.moveTo(64, 114);
      g.lineTo(x, y);
      g.stroke();
      for (let j = 0; j < 21; j++) {
        const t = 0.21 + random() * 0.77;
        const u = 64 + (x - 64) * t,
          v = 114 + (y - 114) * t;
        const h = 9 + random() * 14,
          angle = a * 0.65 + random() * 2.35 - 1.17;
        const l = Math.floor(50 + 42 * t + random() * 8);
        g.strokeStyle = 'hsl(0,0%,' + l + '%)';
        g.lineWidth = 2.1 + random() * 3.9;
        g.beginPath();
        g.moveTo(u, v);
        g.lineTo(u + Math.sin(angle) * h, v - Math.cos(angle) * h);
        g.stroke();
      }
    }
    const map = new T.CanvasTexture(canvas);
    map.colorSpace = T.SRGBColorSpace;
    const material = new T.MeshBasicMaterial({
      map,
      alphaTest: 0.34,
      vertexColors: true,
      side: T.DoubleSide,
    });
    const regions = new Map();
    const v = new T.Vector3(),
      q = new T.Quaternion(),
      scale = new T.Vector3();
    const cool = new T.Color(0x1b3d3d),
      top = new T.Color(0x73933d),
      rim = new T.Color(0xdbbb48);
    function cover(o) {
      o.updateWorldMatrix(true, false);
      o.matrixWorld.decompose(v, q, scale);
      const { x, y, z } = v,
        w = Math.max(scale.x, scale.z);
      if (w < 0.18 || Math.hypot(x, z) > 109) return;
      const sector = Math.round(Math.atan2(x, -z) * 2.4);
      if (!regions.has(sector)) regions.set(sector, { pos: [], uv: [], colors: [], index: [] });
      const { pos, uv, colors, index } = regions.get(sector);
      const count = Math.ceil(12 + Math.min(w, 3) * 11);
      for (let i = 0; i < count; i++) {
        const a = 2.39996323 * i,
          up = random() * 1.49 - 0.5,
          r = Math.sqrt(1 - up * up);
        const dx = r * Math.cos(a),
          dz = r * Math.sin(a);
        const p = new T.Vector3(dx * 0.96, up * 0.93, dz * 0.98).applyMatrix4(o.matrixWorld);
        const size = w * (0.32 + 0.36 * random()),
          h = size * (0.54 + random() * 0.49);
        const orient = a + random() * 2.2 - 1.1;
        const wx = size * 0.55 * Math.cos(orient),
          wz = size * 0.55 * Math.sin(orient);
        const wy = (random() - 0.5) * h * 0.42;
        const base = pos.length / 3;
        for (const k of [0, 1, 2, 3]) {
          const u = k === 1 || k === 2 ? 1 : 0,
            t = k > 1 ? 1 : 0,
            s = u * 2 - 1;
          pos.push(
            p.x + s * wx + dx * h * (t - 0.33),
            p.y + s * wy + h * (t - 0.43),
            p.z + s * wz + dz * h * (t - 0.33),
          );
          uv.push(u, t);
        }
        index.push(base, base + 1, base + 2, base, base + 2, base + 3);
        const lit = dx * H.sun.x + dz * H.sun.z;
        const tint = cool.clone().lerp(top, Math.min(1, Math.max(0, 0.13 + 0.56 * up + 0.34 * lit)));
        tint.lerp(rim, Math.max(0, lit - 0.55) * 1.2).multiplyScalar(0.69 + 0.51 * random());
        for (const k of [0.57, 0.57, 1.08, 1.08]) colors.push(tint.r * k, tint.g * k, tint.b * k);
      }
    }
    function finish() {
      for (const { pos, uv, colors, index } of regions.values()) {
        const geo = new T.BufferGeometry();
        geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
        geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
        geo.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
        geo.setIndex(index);
        scene.add(new T.Mesh(geo, material));
      }
      regions.clear();
    }
    return { cover, finish };
  };
})(window.Harbor);
