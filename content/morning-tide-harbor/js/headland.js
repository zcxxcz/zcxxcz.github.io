(function (H) {
  'use strict';

  H.buildCoast = function (ctx) {
    const { scene, rng, updates, mat, batch } = ctx;
    const T = THREE,
      tau = Math.PI * 2;
    const needles = H.needles(scene);
    const land = new T.Group();
    land.name = 'Sea cliffs, lighthouse and western hamlet';
    const groundCover = mat('sand', 0xffffff, { vertexColors: true });
    const crag = mat('stone', 0xffffff, { vertexColors: true });
    const plaster = mat('plaster', 0xfff3d7),
      red = mat('metal', 0xe44030);
    const iron = mat('metal', 0x233647),
      copper = mat('metal', 0x895548);
    const gold = mat('metal', 0xac8c59),
      putty = mat('plaster', 0xf0d4a8);
    const timber = mat('wood', 0x806147),
      umber = mat('wood', 0x685240);
    const trim = mat('wood', 0x927250),
      concrete = mat('stone', 0xbbad90);
    const oldGlass = mat('plain', 0x28546a, { roughness: 0.27 });
    const cozy = mat('plain', 0xffc37b, { emissive: 0xff7822, emissiveIntensity: 1.35 });
    const lanternGlass = mat('plain', 0xffda8a, { emissive: 0xffaf51, emissiveIntensity: 3.5 });
    const granite = [0x595964, 0x88818a, 0x615c63, 0x6c6969, 0x4b5660, 0x9a8b7c].map((c) => mat('stone', c));
    const foliage = [0x28614a, 0x18473e, 0x69853c, 0x42753e, 0x879b41].map((c) =>
      mat('plain', c, { vertexColors: true }),
    );
    const rockForms = [],
      leafForms = [];
    const boxes = new Map(),
      cylinders = new Map();
    const vec = (x, y, z) => new T.Vector3(x, y, z);
    const lerp = T.MathUtils.lerp,
      clamp = T.MathUtils.clamp;
    const range = (a, b) => a + rng() * (b - a);
    const pick = (a) => a[Math.floor(rng() * a.length)];
    const smooth = (a, b, x) => T.MathUtils.smoothstep(x, a, b);
    const color = (a, b, t) => new T.Color(a).lerp(new T.Color(b), clamp(t, 0, 1));

    function add(g, geo, m, x, y, z) {
      const o = new T.Mesh(geo, m);
      o.position.set(x, y, z);
      o.castShadow = true;
      o.receiveShadow = true;
      g.add(o);
      return o;
    }
    function group(g, x, y, z, angle = 0) {
      const o = new T.Group();
      o.position.set(x, y, z);
      o.rotation.y = angle;
      g.add(o);
      return o;
    }
    // Three samples at each end of a box let light turn gently around worn edges.
    function block(g, x, y, z, w, h, d, m, radius = 0) {
      const fineTrim =
        (g.userData.village || (g.parent && g.parent.userData.village)) && Math.min(w, h, d) < 0.31;
      const r = fineTrim ? 0 : Math.min(radius, w * 0.23, h * 0.23, d * 0.23);
      const key = [w, h, d, r].join('/');
      let geo = boxes.get(key);
      if (!geo) {
        geo = new T.BoxGeometry(w, h, d, r ? 3 : 1, r ? 3 : 1, r ? 3 : 1);
        if (r) {
          const p = geo.attributes.position,
            n = geo.attributes.normal;
          const half = [w / 2, h / 2, d / 2];
          for (let i = 0; i < p.count; i++) {
            const v = [p.getX(i), p.getY(i), p.getZ(i)];
            const center = v.map((c, j) => Math.sign(c) * (half[j] - r));
            const normal = vec(
              ...v.map((c, j) => (Math.abs(c) > half[j] * 0.95 ? Math.sign(c) : 0)),
            ).normalize();
            p.setXYZ(i, center[0] + r * normal.x, center[1] + r * normal.y, center[2] + r * normal.z);
            n.setXYZ(i, normal.x, normal.y, normal.z);
          }
        }
        boxes.set(key, geo);
      }
      return add(g, geo, m, x, y, z);
    }
    function cylinder(g, x, y, z, top, bottom, h, m, sides = 18) {
      const key = [top, bottom, h, sides].join('/');
      if (!cylinders.has(key)) cylinders.set(key, new T.CylinderGeometry(top, bottom, h, sides));
      return add(g, cylinders.get(key), m, x, y, z);
    }
    function rod(g, a, b, r, m, r2 = r, sides = 7) {
      const direction = vec(...b).sub(vec(...a)),
        length = direction.length();
      const o = cylinder(g, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2, r2, r, length, m, sides);
      o.quaternion.setFromUnitVectors(vec(0, 1, 0), direction.normalize());
      return o;
    }
    function geoFromGrid(rows, cols, sample) {
      const vertices = [],
        colors = [],
        uvs = [],
        indices = [];
      for (let i = 0; i <= rows; i++)
        for (let j = 0; j <= cols; j++) {
          const [x, y, z, c] = sample(i / rows, j / cols);
          vertices.push(x, y, z);
          colors.push(c.r, c.g, c.b);
          uvs.push(x * 0.095, z * 0.095);
          if (i && j) {
            const k = i * (cols + 1) + j,
              a = k - cols - 2,
              b = k - 1,
              d = k - cols - 1;
            indices.push(a, b, d, b, k, d);
          }
        }
      const geo = new T.BufferGeometry();
      geo.setAttribute('position', new T.Float32BufferAttribute(vertices, 3));
      geo.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
      geo.setAttribute('uv', new T.Float32BufferAttribute(uvs, 2));
      geo.setIndex(indices);
      geo.computeVertexNormals();
      return geo;
    }
    function bumpForm(seed, leafy, detail = leafy ? 1 : 2) {
      const geo = new T.IcosahedronGeometry(1, detail);
      const p = geo.attributes.position;
      for (let i = 0; i < p.count; i++) {
        const x = p.getX(i),
          y = p.getY(i),
          z = p.getZ(i);
        const warp =
          1 + 0.1 * Math.sin(4 * x + seed) * Math.cos(5 * z - seed) + 0.055 * Math.sin(9 * y + 3 * x + seed);
        const s = leafy ? 1.4 : 0.78;
        const fy = leafy ? y : Math.sign(y) * Math.pow(Math.abs(y), 0.84);
        const edge = leafy ? 0.085 * Math.sin(11 * x + seed * 0.7) * Math.cos(8 * z + 4 * y) : 0;
        const width = (a) => (leafy ? a : Math.sign(a) * Math.pow(Math.abs(a), 0.62));
        p.setXYZ(
          i,
          width(x) * (warp + edge) + y * 0.19 * s,
          fy * (warp + edge + 0.1 * Math.sin(z * 5 + seed)),
          width(z) * (warp + edge),
        );
      }
      geo.computeVertexNormals();
      // Retain the broad, planar face of a rock and soften only a portion of each seam.
      const n = geo.attributes.normal;
      for (let i = 0; i < p.count; i++) {
        const a = vec(n.getX(i), n.getY(i), n.getZ(i))
          .lerp(vec(p.getX(i), p.getY(i), p.getZ(i)).normalize(), leafy ? 0.86 : 0.58)
          .normalize();
        n.setXYZ(i, a.x, a.y, a.z);
      }
      if (leafy) {
        const c = [];
        for (let i = 0; i < p.count; i++) {
          const y = p.getY(i),
            x = p.getX(i),
            z = p.getZ(i);
          const k = 0.76 + 0.18 * y + 0.14 * Math.sin(x * 7 + seed) * Math.cos(z * 5 + y);
          c.push(k * 1.01, k + 0.023, k * 0.89 + 0.042);
        }
        geo.setAttribute('color', new T.Float32BufferAttribute(c, 3));
      }
      return geo;
    }
    for (let i = 0; i < 6; i++) {
      rockForms.push(bumpForm(i * 13, false));
      leafForms.push(bumpForm(i * 11, true));
    }
    const shingle = [bumpForm(7, false, 0), bumpForm(23, false, 0)];
    function stone(g, x, y, z, w, h, d, shade = pick(granite)) {
      const o = add(g, pick(w < 0.24 ? shingle : rockForms), shade, x, y, z);
      o.scale.set(w, h, d);
      o.rotation.set(range(-0.16, 0.16), range(0, tau), range(-0.18, 0.18));
      return o;
    }
    function leaves(g, x, y, z, w, h, d, m) {
      const o = add(g, pick(leafForms), m, x, y, z);
      o.scale.set(w, h, d);
      o.rotation.y = range(0, tau);
      needles.cover(o);
    }

    // The cap has a single connected sloping body under the exposed slabs.
    const capeX = H.cape.x - 4,
      capeZ = H.cape.y - 48,
      capeW = 38,
      capeD = 12.8;
    const rimShape = (a) =>
      1 + 0.075 * Math.sin(3 * a + 0.7) + 0.043 * Math.cos(7 * a - 0.9) + 0.026 * Math.sin(12 * a);
    function capHeight(x, z) {
      const u = (x - capeX) / capeW,
        v = (z - capeZ) / capeD,
        a = Math.atan2(v, u);
      const r = Math.hypot(u, v) / rimShape(a);
      return (
        5.06 -
        6.3 * smooth(0.57, 1.09, r) +
        (0.33 * Math.sin(x * 0.17 - z * 0.13) + 0.23 * Math.cos(z * 0.31 + x * 0.07)) *
          (0.32 + 0.68 * smooth(0.47, 0.91, r))
      );
    }
    const capeGeo = geoFromGrid(34, 150, (t, s) => {
      const a = -s * tau,
        r = (0.001 + 1.095 * t) * rimShape(a);
      const x = capeX + capeW * Math.cos(a) * r,
        z = capeZ + capeD * Math.sin(a) * r,
        y = capHeight(x, z);
      const noise = 0.5 + 0.3 * Math.sin(x * 0.43 + z * 0.71) + 0.16 * Math.cos(z * 0.95 - x * 0.31);
      const green = color(0x477635, 0xacb745, noise);
      const grey = color(0x414857, 0xa49b8f, 0.24 + 0.52 * smooth(0.45, 3.4, y) + noise * 0.25);
      const terrainColor = grey.lerp(green, smooth(2.1, 4.7, y) * (0.7 + 0.29 * noise));
      const pathZ = -34.4 + 1.03 * Math.sin(((x + 8) / 27) * Math.PI);
      const pathFootprint =
        smooth(-7, -5, x) *
        (1 - smooth(17.3, 19.0, x)) *
        (1 - smooth(0.28, 0.72, Math.abs(z - pathZ) + 0.11 * Math.sin(x * 4.1)));
      return [x, y, z, terrainColor.lerp(new T.Color(0xc7b58e), pathFootprint * 0.53)];
    });
    add(land, capeGeo, crag, 0, 0, 0);

    // Clusters follow the strike of the headland, with a low tide-darkened foot.
    const foamRocks = ctx.foamRocks || (ctx.foamRocks = []);
    for (let i = 0; i < 165; i++) {
      const a = range(-2.6, 2.97),
        r = range(0.77, 1.19) * rimShape(a);
      const x = capeX + capeW * r * Math.cos(a),
        z = capeZ + capeD * r * Math.sin(a);
      const y = capHeight(x, z);
      const size = range(0.53, 2.6);
      const rock = stone(
        land,
        x,
        Math.max(-0.44, y - 0.35 * size),
        z,
        size * 1.2,
        size * range(0.53, 0.85),
        size * range(0.68, 0.99),
      );
      if (r > 1.0 && size > 1.5 && z > capeZ && foamRocks.length < 16)
        foamRocks.push({ x, z, rx: rock.scale.x * 0.88, rz: rock.scale.z * 0.96 });
    }

    // Laminated ledges project from the turf above the tide-worn stones.
    const ledgeShapes = [];
    for (let i = 0; i < 4; i++) {
      const layers = [
        [0.001, 0.91],
        [0.7, 0.9],
        [0.94, 0.68],
        [1, 0.39],
        [0.95, 0.22],
        [1.01, 0.12],
        [0.98, -0.18],
        [0.83, -0.52],
        [0.61, -0.78],
      ];
      const geo = geoFromGrid(layers.length - 1, 11, (t, s) => {
        const [r, y] = layers[Math.round(t * (layers.length - 1))],
          angle = -s * tau;
        const length = r * (1 + 0.1 * Math.sin(3 * angle + i) + 0.08 * Math.cos(5 * angle + i));
        const x = length * Math.cos(angle),
          z = length * Math.sin(angle);
        const shade = color(0x57565e, 0x9d8c77, 0.23 + 0.48 * y + 0.19 * Math.sin(angle * 4 + i));
        if (t === 0.5) shade.multiplyScalar(0.79);
        return [x, y + x * 0.14 + z * 0.09 + 0.09 * Math.sin(angle * 2 + i) * r, z, shade];
      });
      ledgeShapes.push(geo);
    }
    for (let i = 0; i < 82; i++) {
      const a = range(-0.78, 2.69),
        r = range(0.81, 1.02) * rimShape(a);
      const x = capeX + capeW * r * Math.cos(a),
        z = capeZ + capeD * r * Math.sin(a),
        w = range(1.12, 3.2);
      const o = add(land, pick(ledgeShapes), crag, x, capHeight(x, z) - w * 0.15, z);
      o.scale.set(w, w * range(0.25, 0.52), w * range(0.55, 0.91));
      o.rotation.y = range(-0.4, 0.11);
    }

    function shoreX(z) {
      return -24 + 2.2 * Math.sin(z * 0.077 + 0.55) + 1.1 * Math.sin(z * 0.215);
    }
    function westHeight(x, z) {
      const d = shoreX(z) - x;
      return (
        -0.03 +
        d * 0.165 +
        2.2 * smooth(15, 31, d) +
        3.1 * smooth(32, 51, d) +
        (1.33 * Math.sin(z * 0.075 + d * 0.062) + 0.82 * Math.cos(z * 0.138 - d * 0.11)) * smooth(3, 24, d) +
        7.1 * Math.sin(z * 0.045 - 0.4) * smooth(45, 100, d)
      );
    }
    const westGeo = geoFromGrid(92, 51, (s, t) => {
      const z = lerp(-165, 165, s),
        d = lerp(137, -4.5, t),
        x = shoreX(z) - d,
        y = westHeight(x, z);
      const stain = 0.5 + 0.23 * Math.sin(x * 0.31 + z * 0.195) + 0.19 * Math.cos(z * 0.29 - x * 0.43);
      const bank = color(0x7b8659, 0xa9a772, stain).lerp(color(0x526d51, 0x78935e, stain), smooth(15, 65, d));
      const sand = color(0xc18855, 0xffcf84, 0.25 + stain * 0.45 + 0.18 * smooth(0, 5, d));
      return [x, y, z, sand.lerp(bank, smooth(5, 13, d + Math.sin(z * 0.3) * 1.3))];
    });
    add(land, westGeo, groundCover, 0, 0, 0);

    function pine(x, y, z, h) {
      const g = group(land, x, y, z, range(0, tau));
      const bend = range(-0.23, 0.29) * h,
        lean = range(-0.12, 0.17) * h;
      const broad = rng() > 0.4,
        trunkH = broad ? 0.29 : 0.41;
      const layers = broad ? 4 : 6,
        spread = h * (broad ? range(0.36, 0.5) : range(0.29, 0.4));
      rod(g, [0, 0, 0], [bend * 0.27, h * 0.44, lean * 0.22], h * 0.043, umber, h * 0.035);
      rod(g, [bend * 0.27, h * 0.44, lean * 0.22], [bend, h * 0.84, lean], h * 0.035, umber, h * 0.015);
      const base = Math.floor(range(0, 3));
      for (let k = 0; k < layers; k++) {
        const t = k / layers,
          a = k * 2.4 + 0.32,
          layerY = h * (trunkH + t * (0.92 - trunkH));
        const w = spread * (0.89 - 0.53 * t),
          ax = bend * (0.32 + 0.65 * t),
          az = lean * (0.27 + 0.68 * t);
        const dx = Math.cos(a) * w * 0.64,
          dz = Math.sin(a) * w * 0.64;
        rod(g, [ax, layerY, az], [ax + dx, layerY + h * 0.12, az + dz], h * 0.023, umber, h * 0.011);
        leaves(
          g,
          ax + dx,
          layerY + h * 0.17,
          az + dz,
          w,
          h * (broad ? 0.19 : 0.124),
          w * range(0.67, 0.94),
          foliage[(base + (k % 2)) % 5],
        );
        for (let j = 0; j < 3; j++) {
          const a2 = a + j * 1.86 + 0.32,
            xx = ax + dx + Math.cos(a2) * w * 0.72,
            zz = az + dz + Math.sin(a2) * w * 0.56;
          leaves(
            g,
            xx,
            layerY + h * range(0.13, 0.21),
            zz,
            w * range(0.28, 0.53),
            h * range(0.063, 0.123),
            w * 0.45,
            foliage[(base + (j === 1 ? 2 : 0)) % 5],
          );
        }
      }
      leaves(
        g,
        bend,
        h * 0.94,
        lean,
        spread * 0.46,
        h * range(0.075, 0.14),
        spread * 0.41,
        foliage[base + 1],
      );
    }
    function bush(x, y, z, s) {
      leaves(land, x, y + 0.21 * s, z, s * 0.83, s * 0.48, s * 0.68, pick(foliage));
      leaves(land, x + 0.32 * s, y + 0.29 * s, z + 0.06 * s, s * 0.6, s * 0.41, s * 0.51, pick(foliage));
    }
    for (let i = 0; i < 45; i++) {
      const a = range(0, tau),
        r = range(0.46, 0.79) * rimShape(a);
      const x = capeX + capeW * Math.cos(a) * r,
        z = capeZ + capeD * Math.sin(a) * r;
      if (x > 1 && x < 22 && z > -42.5) continue;
      if (i % 6 === 0) pine(x, capHeight(x, z) - 0.15, z, range(3.0, 5.2));
      else bush(x, capHeight(x, z) - 0.14, z, range(0.71, 1.67));
    }
    // Patches of salt grass are grouped by their position above the tide line.
    const blades = [],
      bladeColors = [],
      bladeUV = [];
    function tuft(x, y, z, s) {
      for (let i = 0; i < 8; i++) {
        const a = range(0, tau),
          l = s * range(0.45, 1.09),
          dx = Math.cos(a),
          dz = Math.sin(a);
        const xx = x + dx * range(0, 0.16) * s,
          zz = z + dz * range(0, 0.16) * s;
        const w = l * 0.07,
          tip = [xx + dx * l * 0.32 + l * 0.13, y + l, zz + dz * l * 0.32];
        const c = color(0x7e9e37, 0xf7ca68, range(0, 1));
        blades.push(xx - dz * w, y, zz + dx * w, xx + dz * w, y, zz - dx * w, ...tip);
        for (let j = 0; j < 3; j++) bladeColors.push(c.r, c.g, c.b);
        bladeUV.push(0, 0, 1, 0, 0.5, 1);
      }
    }
    for (let i = 0; i < 480; i++) {
      if (i % 3 === 0) {
        const z = range(-35, 59),
          x = shoreX(z) - range(4.0, 10);
        tuft(x, westHeight(x, z) - 0.05, z, range(0.12, 0.49));
      } else {
        const a = range(0, tau),
          r = range(0.52, 0.87) * rimShape(a);
        const x = capeX + capeW * Math.cos(a) * r,
          z = capeZ + capeD * Math.sin(a) * r;
        tuft(x, capHeight(x, z) - 0.06, z, range(0.14, 0.5));
      }
    }
    const grassGeo = new T.BufferGeometry();
    grassGeo.setAttribute('position', new T.Float32BufferAttribute(blades, 3));
    grassGeo.setAttribute('color', new T.Float32BufferAttribute(bladeColors, 3));
    grassGeo.setAttribute('uv', new T.Float32BufferAttribute(bladeUV, 2));
    grassGeo.computeVertexNormals();
    const grasses = add(
      land,
      grassGeo,
      mat('plain', 0xffffff, { vertexColors: true, side: T.DoubleSide }),
      0,
      0,
      0,
    );
    grasses.castShadow = false;

    function windowFrame(g, x, y, z, w, h, lit = false) {
      block(g, x, y, z, w, h, 0.09, umber, 0.025);
      block(g, x, y, z + 0.053, w - 0.13, h - 0.14, 0.055, lit ? cozy : oldGlass, 0.016);
      block(g, x, y, z + 0.09, 0.063, h - 0.07, 0.046, trim);
      block(g, x, y - 0.06 * h, z + 0.09, w - 0.06, 0.054, 0.046, trim);
      block(g, x, y - h / 2, z + 0.08, w + 0.17, 0.081, 0.19, trim, 0.016);
    }
    function gableRoof(g, w, d, wallH, rise, roofMat) {
      const halfD = d / 2 + 0.45,
        halfW = w / 2 + 0.46;
      const run = Math.hypot(halfD, rise),
        slope = Math.atan2(rise, halfD);
      for (const sign of [-1, 1]) {
        const panel = block(g, 0, wallH + rise / 2, (sign * halfD) / 2, halfW * 2, 0.17, run, roofMat, 0.036);
        panel.rotation.x = sign * slope;
        block(g, 0, wallH - 0.025, sign * halfD, halfW * 2, 0.19, 0.13, umber, 0.028);
        for (const side of [-1, 1]) {
          const e = block(
            g,
            side * (halfW - 0.055),
            wallH + rise / 2 + 0.093,
            (sign * halfD) / 2,
            0.11,
            0.092,
            run + 0.03,
            roofMat,
            0.025,
          );
          e.rotation.x = sign * slope;
        }
        for (let r = 1; r <= 3; r++) {
          const f = r / 4;
          block(g, 0, wallH + (1 - f) * rise + 0.083, sign * f * halfD, halfW * 2, 0.032, 0.058, roofMat);
        }
      }
      rod(
        g,
        [-halfW - 0.05, wallH + rise + 0.13, 0],
        [halfW + 0.05, wallH + rise + 0.13, 0],
        0.116,
        roofMat,
        0.116,
        10,
      );
      // Closed plaster triangular gables viewed between adjacent cottages.
      const geo = new T.BufferGeometry(),
        v = [],
        uv = [];
      for (const side of [-1, 1]) {
        const x = side * (w / 2 - 0.02);
        const pts = [
          [x, wallH - 0.09, -d / 2],
          [x, wallH - 0.09, d / 2],
          [x, wallH + rise - 0.11, 0],
        ];
        if (side > 0) pts.reverse();
        v.push(...pts.flat());
        uv.push(0, 0, 1, 0, 0.5, 1);
      }
      geo.setAttribute('position', new T.Float32BufferAttribute(v, 3));
      geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
      geo.computeVertexNormals();
      add(g, geo, putty, 0, 0, 0);
    }
    const wallTones = [0xf4d7a0, 0xeca591, 0x8ec6b9, 0xe4b977, 0xf7d8bd].map((c) => mat('plaster', c));
    const roofs = [0x37596c, 0x63777e, 0x445e67, 0xbe573d, 0xa66046].map((c) => mat('roof', c));
    const blueSiding = mat('wood', 0x60a5aa),
      weathered = mat('wood', 0x958674);
    const shutterGreen = mat('wood', 0x2e7c75),
      roofGreen = mat('roof', 0x38746c);
    const awning = mat('plain', 0xb9a37e),
      indigo = mat('plain', 0x677d83);
    function shutters(g, x, y, z, width, height, m) {
      for (const side of [-1, 1]) {
        const cx = x + side * (width * 0.5 + 0.195);
        block(g, cx, y, z, 0.33, height, 0.077, m, 0.025);
        for (let i = -2; i <= 2; i++)
          block(g, cx, y + i * height * 0.156, z + 0.048, 0.285, 0.026, 0.045, timber);
      }
    }
    function roofLean(g, x, y, z, w, depth, m) {
      const panel = block(g, x, y, z, w, 0.14, depth, m, 0.028);
      panel.rotation.x = 0.18;
      block(g, x, y - 0.085 * depth, z + depth * 0.47, w, 0.11, 0.1, umber);
      for (let j = 0; j <= Math.floor(w / 0.67); j++) {
        const px = x - w * 0.46 + j * ((w * 0.92) / Math.max(1, Math.floor(w / 0.67)));
        const seam = block(g, px, y + 0.087, z, 0.031, 0.031, depth, m);
        seam.rotation.x = 0.18;
      }
    }
    function house(x, y, z, w, d, h, heading, keeper = false, style = 0) {
      const g = group(land, x, y, z, heading),
        front = d / 2;
      g.userData.village = !keeper;
      const wall = keeper ? plaster : style === 1 ? weathered : style === 3 ? blueSiding : pick(wallTones);
      const roof = keeper ? mat('roof', 0xd94f2e) : style === 1 ? roofGreen : pick(roofs);
      block(g, 0, -0.47, 0, w + 0.33, 1.09, d + 0.33, concrete, 0.05);
      block(g, 0, h / 2, 0, w, h, d, wall, 0.055);
      gableRoof(g, w, d, h, keeper ? 1.68 : range(1.1, 1.9), roof);
      const timberHeight = keeper ? 0.59 : h * 0.31;
      block(g, 0, timberHeight / 2, front + 0.012, w - 0.025, timberHeight, 0.058, timber);
      for (let k = 0; k <= 8; k++)
        block(g, -w / 2 + (w * k) / 8, timberHeight / 2, front + 0.054, 0.035, timberHeight, 0.029, trim);
      for (const side of [-1, 1])
        block(g, side * (w / 2 - 0.045), h / 2, front + 0.005, 0.115, h, 0.14, trim, 0.019);
      const doorX = keeper ? 0.23 * w : -0.22 * w,
        windowX = keeper ? -0.195 * w : 0.208 * w;
      block(g, doorX, 1.07, front + 0.069, 0.99, 2.14, 0.11, trim, 0.026);
      block(g, doorX, 1.04, front + 0.132, 0.8, 1.98, 0.045, keeper ? mat('wood', 0x6d807b) : timber, 0.014);
      block(g, doorX, 1.49, front + 0.162, 0.51, 0.59, 0.025, keeper ? cozy : oldGlass);
      block(g, doorX + 0.26, 1.04, front + 0.197, 0.064, 0.06, 0.057, gold, 0.014);
      block(g, doorX, -0.24, front + 0.305, 1.34, 0.73, 0.56, concrete, 0.035);
      block(g, doorX, -0.43, front + 0.697, 1.48, 0.67, 0.31, concrete, 0.035);
      if (!keeper) block(g, doorX, -0.62, front + 0.96, 1.5, 0.67, 0.32, concrete, 0.035);
      windowFrame(g, windowX, h * 0.56, front + 0.033, Math.min(2.05, w * 0.31), 0.98, keeper);
      const sideFrame = group(g, w / 2 + 0.014, 0, 0, Math.PI / 2);
      windowFrame(sideFrame, 0, h * 0.54, 0, 1.45, 0.94, keeper);
      if (h > 4.2) {
        windowFrame(g, -w * 0.2, h - 0.86, front + 0.04, 1.43, 0.78);
        windowFrame(g, w * 0.19, h - 0.86, front + 0.04, 1.43, 0.78);
        block(g, 0, h - 1.77, front + 0.16, w, 0.11, 0.32, trim, 0.022);
      }
      if (keeper) {
        shutters(g, windowX, h * 0.56, front + 0.15, Math.min(2.05, w * 0.31), 1.04, shutterGreen);
        const wash = mat('wood', 0xc1b69b);
        for (let j = 0; j < 5; j++) block(g, -w * 0.37, 1.12 + j * 0.27, -0.98, 1.53, 0.039, 1.27, wash);
        // A low attached scullery makes the keeper's dwelling asymmetric in silhouette.
        const gx = -w * 0.54 - 0.63;
        block(g, gx, 1.03, -0.14, 2.52, 2.13, 2.85, plaster, 0.055);
        roofLean(g, gx, 2.23, -0.14, 2.85, 3.14, roofGreen);
        windowFrame(g, gx, 1.26, 1.305, 1.25, 0.7, true);
        for (let i = 0; i < 6; i++) block(g, gx - 0.95 + i * 0.37, 0.42, 1.315, 0.036, 0.81, 0.033, timber);
        // Clay ridge caps and the discreet drip edge catch the low morning sun.
        for (let i = -7; i <= 7; i++) {
          const batten = block(
            g,
            i * 0.45,
            h + 0.83,
            front * 0.54,
            0.049,
            0.034,
            Math.hypot(front + 0.42, 1.68),
            roof,
            0.01,
          );
          batten.rotation.x = Math.atan2(1.68, front + 0.45);
          batten.position.y += 0.1;
        }
        block(g, -w * 0.28, h + 1.13, -d * 0.2, 0.71, 3.44, 0.71, mat('stone', 0xa47d66), 0.04);
        block(g, -w * 0.28, h + 2.87, -d * 0.2, 0.88, 0.17, 0.88, putty, 0.03);
        block(g, -w * 0.28, h + 2.61, -d * 0.2, 0.8, 0.17, 0.8, red, 0.025);
        for (let j = 0; j < 4; j++)
          block(g, -w * 0.28, h + 1.9 + j * 0.18, -d * 0.2, 0.72, 0.018, 0.73, concrete);
        // Warm porch light and a flower box under the shutters.
        rod(g, [doorX + 0.66, 2.08, front], [doorX + 0.66, 2.08, front + 0.35], 0.041, iron);
        cylinder(g, doorX + 0.66, 1.95, front + 0.34, 0.082, 0.09, 0.23, cozy, 12);
        cylinder(g, doorX + 0.66, 2.07, front + 0.34, 0.07, 0.17, 0.13, iron, 12);
        block(g, windowX, 0.987, front + 0.25, 2.05, 0.23, 0.38, timber, 0.02);
        for (let j = 0; j < 8; j++)
          leaves(g, windowX - 0.88 + j * 0.255, 1.16, front + 0.25, 0.21, 0.14, 0.23, foliage[j % 5]);
        const shaded = block(g, doorX, 2.33, front + 0.41, 2.07, 0.13, 1.03, roof, 0.046);
        shaded.rotation.x = 0.12;
        for (const side of [-1, 1])
          rod(
            g,
            [doorX + side * 0.76, 1.93, front + 0.06],
            [doorX + side * 0.76, 2.25, front + 0.66],
            0.045,
            timber,
          );
        const chimney = cylinder(g, w * 0.14, h + 1.31, -d * 0.23, 0.085, 0.09, 1.1, copper, 10);
        cylinder(g, chimney.position.x, h + 1.87, chimney.position.z, 0.127, 0.127, 0.07, iron, 12);
      } else if (rng() > 0.4) {
        const e = block(
          g,
          windowX,
          h * 0.56 + 0.69,
          front + 0.33,
          Math.min(2.53, w * 0.4),
          0.1,
          0.85,
          roof,
          0.026,
        );
        e.rotation.x = 0.16;
      }
      if (!keeper) {
        if (style === 0 || style === 3) {
          const wide = w * (style === 0 ? 0.83 : 0.56),
            sx = style === 0 ? 0 : 0.12 * w;
          roofLean(g, sx, 2.36, front + 0.69, wide + 0.34, 1.65, style === 0 ? roofGreen : roofs[3]);
          for (const side of [-1, 1])
            block(g, sx + side * (wide / 2 - 0.045), 1.09, front + 1.32, 0.106, 2.23, 0.106, umber, 0.022);
          block(g, sx, 0.1, front + 0.66, wide + 0.22, 0.2, 1.56, timber, 0.027);
          for (const edge of [-1, 1]) {
            block(g, sx + edge * (wide / 2 - 0.11), -0.4, front + 1.21, 0.16, 1.0, 0.17, timber, 0.024);
            block(g, sx + edge * (wide / 2 - 0.11), -0.57, front + 1.21, 0.26, 0.4, 0.26, concrete, 0.025);
          }
          block(g, sx, -0.22, front + 1.53, wide * 0.68, 0.54, 0.46, weathered, 0.018);
          if (style === 3)
            for (let n = 0; n < 4; n++) {
              const xx = sx - wide * 0.3 + n * wide * 0.2;
              block(
                g,
                xx,
                1.81,
                front + 1.39,
                wide * 0.187,
                0.54 + 0.04 * (n % 2),
                0.033,
                n === 3 ? awning : indigo,
              );
            }
          if (style === 0) {
            block(g, -wide * 0.25, 0.65, front + 1.32, wide * 0.44, 0.083, 0.088, trim, 0.016);
            for (let n = 0; n < 6; n++)
              block(g, -wide * 0.46 + n * wide * 0.077, 0.41, front + 1.32, 0.06, 0.48, 0.065, trim);
          }
        } else if (style === 1) {
          // A low timber repair shed, with boarded sliding door and louvred vent.
          const ex = 0.42 * w + 0.64;
          block(g, ex, 1.0, front - 0.42, 2.12, 2.03, 2.08, weathered, 0.035);
          roofLean(g, ex, 2.2, front - 0.4, 2.47, 2.37, roofs[3]);
          block(g, ex, 1.0, front + 0.64, 1.39, 1.85, 0.068, umber, 0.013);
          for (let j = -3; j <= 3; j++) block(g, ex + j * 0.18, 1.0, front + 0.694, 0.031, 1.75, 0.021, trim);
          for (let j = 0; j < 5; j++)
            block(g, -w * 0.27, 2.18 + j * 0.075, front + 0.123, 1.1, 0.044, 0.056, shutterGreen);
        } else if (style === 2) {
          const small = group(g, 0.19 * w, 0, front - 0.05);
          const gw = Math.min(w * 0.49, 2.7);
          block(small, 0, 1.13, 0.13, gw, 2.29, 2.18, wall, 0.036);
          const ridge = group(small, 0, 0, 0.13, Math.PI / 2);
          gableRoof(ridge, 2.18, gw, 2.3, 0.93, roof);
          windowFrame(small, 0, 1.27, 1.25, gw * 0.66, 0.82, false);
          shutters(small, 0, 1.29, 1.35, gw * 0.66, 0.85, shutterGreen);
        } else {
          shutters(
            g,
            windowX,
            h * 0.56,
            front + 0.15,
            Math.min(2.05, w * 0.31),
            1.0,
            style === 4 ? shutterGreen : weathered,
          );
          if (style === 5) {
            const sx = -0.24 * w;
            block(g, sx, 1.15, front + 0.23, w * 0.39, 1.93, 0.33, timber, 0.032);
            windowFrame(g, sx, 1.4, front + 0.42, w * 0.34, 1.22);
            roofLean(g, sx, 2.24, front + 0.23, w * 0.46, 0.85, roof);
          } else {
            for (let i = -1; i <= 1; i++)
              block(g, w * 0.2 + i * 0.42, 0.21, front + 0.44, 0.34, 0.39, 0.46, trim, 0.016);
          }
        }
      }
      if (!keeper && rng() > 0.57) {
        const ax = range(-w * 0.31, w * 0.31);
        rod(g, [ax, h + 1.15, 0], [ax, h + 2.82, 0], 0.035, iron, 0.023);
        rod(g, [ax - 0.56, h + 2.59, 0], [ax + 0.56, h + 2.59, 0], 0.025, iron);
        for (let k = 0; k < 3; k++)
          rod(
            g,
            [ax - 0.42 + 0.42 * k, h + 2.59, -0.19],
            [ax - 0.42 + 0.42 * k, h + 2.59, 0.19],
            0.018,
            iron,
          );
      }
      return g;
    }

    const lx = 18,
      lz = -35,
      ly = capHeight(lx, lz) - 0.05;
    const tower = group(land, lx, ly, lz, -0.24);
    cylinder(tower, 0, -0.36, 0, 2.7, 2.94, 0.99, concrete, 48);
    cylinder(tower, 0, 0.13, 0, 2.48, 2.59, 0.25, putty, 48);
    cylinder(tower, 0, 0.35, 0, 2.22, 2.39, 0.23, plaster, 48);
    // An offset retaining drum carries the outer edge of the level base down into bedrock.
    cylinder(tower, 0, -1.38, 0, 2.52, 2.76, 2.07, mat('stone', 0x948b79), 36);
    for (let i = 0; i < 15; i++) {
      const a = (i * tau) / 15,
        x = lx + 2.47 * Math.cos(a),
        z = lz + 2.47 * Math.sin(a);
      const y = capHeight(x, z),
        o = add(land, pick(ledgeShapes), crag, x, y - 0.14, z);
      o.scale.set(range(0.85, 1.38), Math.max(0.39, (ly - y) * 0.86), range(0.61, 0.98));
      o.rotation.y = a;
    }
    const baseRadius = 2.04,
      topRadius = 1.36,
      shaftH = 11.95;
    const bands = [
      [0.43, 3.95, plaster],
      [3.95, 6.97, red],
      [6.97, 9.9, plaster],
      [9.9, 12.38, red],
    ];
    const radiusAt = (y) => lerp(baseRadius, topRadius, (y - 0.43) / shaftH);
    for (const [lo, hi, m] of bands)
      cylinder(tower, 0, (lo + hi) / 2, 0, radiusAt(hi), radiusAt(lo), hi - lo, m, 64);
    cylinder(tower, 0, 12.41, 0, 1.61, 1.31, 0.28, plaster, 48);
    cylinder(tower, 0, 12.67, 0, 1.96, 1.6, 0.25, plaster, 48);
    cylinder(tower, 0, 12.87, 0, 2.08, 1.95, 0.17, iron, 48);
    cylinder(tower, 0, 12.99, 0, 2.09, 2.08, 0.105, copper, 48);
    for (let j = 0; j < 24; j++) {
      const a = (j * tau) / 24,
        x = 1.94 * Math.sin(a),
        z = 1.94 * Math.cos(a);
      cylinder(tower, x, 13.43, z, 0.037, 0.05, 0.85, iron, 7);
    }
    function ring(y, r, t, m) {
      const g = new T.TorusGeometry(r, t, 6, 64),
        o = add(tower, g, m, 0, y, 0);
      o.rotation.x = Math.PI / 2;
      return o;
    }
    ring(13.88, 1.94, 0.057, iron);
    ring(13.55, 1.94, 0.027, iron);
    cylinder(tower, 0, 13.2, 0, 1.28, 1.35, 0.34, iron, 24);
    cylinder(tower, 0, 13.42, 0, 1.3, 1.29, 0.11, gold, 24);
    cylinder(tower, 0, 14.17, 0, 0.59, 0.53, 1.5, lanternGlass, 24);
    for (let i = 0; i < 10; i++) {
      const y = 13.62 + i * 0.12,
        r = 0.62 + 0.16 * Math.sin((i * Math.PI) / 9);
      cylinder(tower, 0, y, 0, r - 0.035, r, 0.1, i % 3 === 0 ? gold : lanternGlass, 34);
    }
    // The lantern cage stays see-through, so the rotating Fresnel array is visible.
    for (let i = 0; i < 10; i++) {
      const a = (i * tau) / 10,
        x = 1.22 * Math.sin(a),
        z = 1.22 * Math.cos(a);
      cylinder(tower, x, 14.16, z, 0.049, 0.055, 1.5, iron, 8);
    }
    ring(14.15, 1.22, 0.026, gold);
    cylinder(tower, 0, 14.97, 0, 1.42, 1.32, 0.17, iron, 32);
    cylinder(tower, 0, 15.12, 0, 1.54, 1.45, 0.16, red, 36);
    cylinder(tower, 0, 15.52, 0, 0.7, 1.52, 0.66, red, 40);
    cylinder(tower, 0, 15.95, 0, 0.26, 0.72, 0.23, red, 36);
    cylinder(tower, 0, 16.18, 0, 0.105, 0.24, 0.25, iron, 20);
    cylinder(tower, 0, 16.48, 0, 0.025, 0.074, 0.49, gold, 12);
    for (const [yy, ang] of [
      [2.05, 0.12],
      [5.42, -0.47],
      [8.48, 0.16],
      [11.1, -0.44],
    ]) {
      const g = group(tower, 0, yy, 0, ang),
        r = radiusAt(yy);
      if (yy < 3) {
        block(g, 0, -0.14, r - 0.015, 1.09, 2.78, 0.2, putty, 0.075);
        block(g, 0, -0.19, r + 0.099, 0.82, 2.41, 0.108, mat('wood', 0x20536a), 0.054);
        block(g, 0, 0.36, r + 0.159, 0.51, 0.67, 0.025, oldGlass, 0.025);
        for (let j = 0; j < 3; j++)
          block(g, 0, -1.6 - j * 0.135, r + 0.29 + j * 0.24, 1.49 + j * 0.13, 0.16, 0.4, concrete, 0.035);
      } else windowFrame(g, 0, 0, r - 0.046, 0.6, 0.89, yy > 11);
    }

    // Curved iron braces under the gallery, drip mouldings and standing seams.
    for (let j = 0; j < 12; j++) {
      const g = group(tower, 0, 0, 0, (j * tau) / 12);
      rod(g, [0, 12.16, 1.32], [0, 12.84, 2.01], 0.052, iron, 0.038);
      rod(g, [0, 15.2, 1.51], [0, 15.87, 0.69], 0.031, copper, 0.018);
    }
    for (const y of [0.56, 3.87, 6.98, 9.91, 12.29]) ring(y, radiusAt(y), 0.028, y > 9 ? red : putty);
    rod(tower, [0, 16.6, 0], [0, 17.16, 0], 0.028, gold);
    rod(tower, [-0.69, 16.93, 0], [0.69, 16.93, 0], 0.031, iron);
    block(tower, -0.53, 16.93, 0, 0.27, 0.24, 0.046, red, 0.022);
    for (const sign of [-1, 1]) rod(tower, [0.69, 16.93, 0], [0.46, 16.93 + sign * 0.12, 0], 0.027, gold);
    const keeperX = 6.5,
      keeperZ = -37.5,
      ky = capHeight(keeperX, keeperZ) - 0.09;
    house(keeperX, ky, keeperZ, 6.22, 4.39, 3.08, 0.29, true);
    function fence(x1, z1, x2, z2, count) {
      let prev = null;
      for (let i = 0; i <= count; i++) {
        const x = lerp(x1, x2, i / count),
          z = lerp(z1, z2, i / count),
          y = capHeight(x, z);
        block(land, x, y + 0.47, z, 0.13, 1.07, 0.13, putty, 0.025);
        if (prev)
          for (const h of [0.36, 0.75])
            rod(land, [prev[0], prev[1] + h, prev[2]], [x, y + h, z], 0.044, putty, 0.044, 5);
        prev = [x, y, z];
      }
    }
    fence(-3, -33.4, 6, -33.0, 7);
    fence(9.0, -33.25, 13.6, -33.35, 4);
    fence(21.6, -34.3, 23.2, -40.3, 4);

    // A footpath descends in short flights from the tower to the landing.
    for (let i = 0; i < 22; i++) {
      const u = i / 21,
        z = -33.08 + 5.1 * u,
        x = 15.4 - 3.1 * u - 1.2 * Math.sin(u * 3);
      const y = capHeight(x, z);
      if (y < 0.16) break;
      block(land, x, y - 0.12, z, 1.67, 0.38, 0.45, concrete, 0.05).rotation.y = -0.43 + 0.54 * u;
      if (i % 4 === 0) rod(land, [x + 0.84, y - 0.13, z], [x + 0.84, y + 0.58, z], 0.062, timber);
    }
    // Salt-tolerant flowers on the lip of the cape. A single tinted mesh
    // carries the individual petals and the dense clumps of sea thrift.
    const buds = [],
      petals = [];
    const bloomTones = [0xffd977, 0xfff9d9, 0xfda687, 0xffda54, 0xffebe2].map((c) => new T.Color(c));
    for (let i = 0; i < 145; i++) {
      const x = range(-5, 25),
        z = range(-34.8, -30.3);
      if ((x > 11 && x < 16) || (x > 16 && x < 20 && z < -32.9)) continue;
      const size = range(0.17, 0.43);
      if (capHeight(x, z) < 2.2) continue;
      if (i % 3 === 0) bush(x, capHeight(x, z) - 0.025, z, size * 1.45);
      const c = pick(bloomTones);
      const green = new T.Color(0x79872e);
      for (let j = 0; j < 12; j++) {
        const px = x + range(-0.74, 0.74),
          pz = z + range(-0.43, 0.43),
          py = capHeight(px, pz) + size * range(0.22, 0.84);
        const w = range(0.025, 0.072);
        const base = capHeight(px, pz) - 0.08;
        buds.push(px - 0.053, base, pz, px, py, pz, px + 0.024, base, pz);
        for (let k = 0; k < 3; k++) petals.push(green.r * 0.7, green.g * 0.74, green.b * 0.57);
        buds.push(
          px - w,
          py,
          pz,
          px,
          py + w,
          pz - 0.03,
          px + w,
          py,
          pz,
          px + w,
          py,
          pz,
          px,
          py - w,
          pz + 0.03,
          px - w,
          py,
          pz,
        );
        for (let k = 0; k < 6; k++) petals.push(c.r, c.g, c.b);
      }
    }
    const flowers = new T.BufferGeometry();
    flowers.setAttribute('position', new T.Float32BufferAttribute(buds, 3));
    flowers.setAttribute('color', new T.Float32BufferAttribute(petals, 3));
    const accents = add(
      land,
      flowers,
      new T.MeshBasicMaterial({ vertexColors: true, side: T.DoubleSide }),
      0,
      0,
      0,
    );
    accents.castShadow = false;

    // A belt of coastal houses follows the contour lines in three staggered rows.
    const houseSites = [];
    for (let row = 0; row < 3; row++) {
      const spacing = row === 0 ? 8.8 : 9.3;
      for (let j = -7; j <= 7; j++) {
        const z = j * spacing + row * 3.11 + range(-1.1, 1.1);
        if (row === 0 && z > 13 && z < 32) continue;
        const x = shoreX(z) - [10.9, 25, 40][row] + range(-1.44, 1.44);
        const w = range(4.2, 6.5),
          d = range(3.7, 5.7),
          h = range(2.75, 4.0) + (row === 1 && j % 3 === 0 ? 1.67 : 0);
        house(x, westHeight(x, z) - 0.18, z, w, d, h, range(0.87, 2.27), false, (j + 9 + row * 3) % 6);
        houseSites.push([x, z]);
      }
    }
    for (let i = 0; i < 125; i++) {
      const z = range(-120, 117),
        x = shoreX(z) - range(9, 86);
      if (houseSites.some((p) => Math.abs(p[0] - x) < 4.3 && Math.abs(p[1] - z) < 4.3)) continue;
      const y = westHeight(x, z) - 0.22;
      if (i % 5 === 0 || x < -81) pine(x, y, z, range(3.2, 8));
      else bush(x, y, z, range(1.2, 3.8));
    }
    // Variegated connected tree crowns on the upper hillside. Individual branches
    // show through at the edge, where foliage thins towards the village.
    function grove(cx, cz, rx, rz, h, ground, treeTone = 0x53693f) {
      const seed = range(0, 12);
      const crown = geoFromGrid(6, 47, (t, s) => {
        const a = -s * tau,
          ruffle = 1 + 0.12 * Math.sin(5 * a + seed) + 0.1 * Math.sin(9 * a - seed);
        const x = cx + rx * t * ruffle * Math.cos(a),
          z = cz + rz * t * ruffle * Math.sin(a);
        const lumps =
          0.16 * Math.sin(x * 1.21 + seed) * Math.cos(z * 0.88) + 0.1 * Math.cos(x * 0.46 - z * 0.8);
        const thickness = Math.max(0, (0.85 + lumps) * Math.pow(1 - Math.pow(t, 3.1), 0.64));
        const top = ground(x, z) - 0.23 + h * thickness;
        const shade = color(
          treeTone,
          0x869051,
          0.18 + 0.21 * thickness + 0.59 * lumps + 0.052 * Math.sin(x * 1.47),
        );
        return [x, top, z, shade];
      });
      const canopy = add(land, crown, mat('plain', 0xffffff, { vertexColors: true }), 0, 0, 0);
      canopy.castShadow = false;
      for (let n = 0; n < 8; n++) {
        const a = range(0, tau),
          r = range(0.53, 0.94),
          px = cx + rx * r * Math.cos(a),
          pz = cz + rz * r * Math.sin(a);
        const py = ground(px, pz),
          w = range(0.57, 1.18) * h;
        leaves(land, px, py + w * 0.48, pz, w * 0.77, w * 0.62, w * 0.85, pick(foliage));
      }
    }
    for (let i = -5; i <= 5; i++) {
      const z = i * 15 + range(-3, 3),
        x = shoreX(z) - range(47, 67);
      grove(x, z, range(9, 16), range(10, 17), range(4.3, 7.6), westHeight);
      if (i % 2 === 0) grove(x - 21, z + 7, 17, 18, range(6.1, 9.8), westHeight, 0x496546);
    }
    for (const [cx, cz, rx, rz] of [
      [-8, -40, 6.5, 2.6],
      [-19, -36, 4.1, 1.7],
      [-2, -44, 5.8, 2.6],
      [25, -40, 5.5, 2.2],
    ]) {
      grove(cx, cz, rx, rz, range(1.36, 2.19), capHeight);
    }
    for (const [x, z, h] of [
      [-1.1, -38.1, 5.2],
      [-9, -42, 6.8],
      [-11.3, -40.4, 4.9],
      [-14.1, -41.5, 4.83],
      [10.8, -39, 3.5],
      [12.7, -39, 2.5],
      [23, -40, 2.9],
    ]) {
      pine(x, capHeight(x, z) - 0.18, z, h);
    }
    const wallStone = mat('stone', 0x908c78);
    for (let i = -5; i <= 5; i++) {
      const z = i * 9.9 + 0.84,
        x = shoreX(z) - range(17, 19),
        len = range(4.5, 8.1);
      const y = westHeight(x, z);
      const wall = group(land, x, y - 0.27, z, 0.07 * Math.sin(z * 0.12));
      for (let j = 0; j < 6; j++) {
        const offset = (j / 5 - 0.5) * len,
          dy = westHeight(x, z + offset) - y;
        const brick = add(wall, pick(ledgeShapes), wallStone, 0, dy + 0.08, offset);
        brick.scale.set(0.6, range(0.48, 0.73), len / 8);
      }
      for (let j = 0; j < 3; j++) bush(x - 1.0, y - 0.15, z + (j - 1) * 1.57, range(0.84, 1.34));
    }
    const road = geoFromGrid(100, 1, (s, t) => {
      const z = lerp(-82, 82, s),
        x = shoreX(z) - 6.7 + (t - 0.5) * 2.36;
      return [x, westHeight(x, z) + 0.052, z, new T.Color(1, 1, 1)];
    });
    add(land, road, mat('sand', 0xafa590), 0, 0, 0);
    // Sagging paired wires, ceramic insulators and timber crossarms.
    const cable = mat('metal', 0x263342),
      ceramic = mat('plain', 0xb6b6a2);
    let past = null;
    for (let i = -4; i <= 4; i++) {
      const z = i * 15 + 4.7,
        x = shoreX(z) - 4.58,
        y = westHeight(x, z);
      const hh = range(7.25, 8.65),
        g = group(land, x, y, z);
      cylinder(g, 0, hh / 2, 0, 0.103, 0.164, hh, timber, 12);
      block(g, 0, hh - 0.53, 0, 1.69, 0.125, 0.13, umber, 0.025);
      const next = [];
      for (const side of [-1, 1]) {
        const dx = 0.69 * side;
        cylinder(g, dx, hh - 0.4, 0, 0.089, 0.097, 0.17, ceramic, 9);
        cylinder(g, dx, hh - 0.31, 0, 0.064, 0.086, 0.053, ceramic, 9);
        next.push([x + dx, y + hh - 0.3, z]);
      }
      if (past)
        for (let k = 0; k < 2; k++) {
          let a = past[k],
            b = next[k],
            last = a;
          for (let j = 1; j <= 9; j++) {
            const t = j / 9,
              pt = [lerp(a[0], b[0], t), lerp(a[1], b[1], t) - 0.77 * 4 * t * (1 - t), lerp(a[2], b[2], t)];
            rod(land, last, pt, 0.02, cable, 0.02, 4);
            last = pt;
          }
        }
      past = next;
    }
    const vz = -2.6,
      vx = shoreX(vz) - 5.01,
      vend = group(land, vx, westHeight(vx, vz), vz, 1.37);
    const enamel = mat('metal', 0xd33427);
    block(vend, 0.33, -0.1, 0, 2.07, 0.28, 1.08, concrete, 0.038);
    block(vend, 0, 1.01, 0, 1.12, 2.02, 0.74, enamel, 0.074);
    block(vend, 0, 1.44, 0.377, 0.91, 0.8, 0.055, mat('plain', 0xb2c9be), 0.025);
    for (let row = 0; row < 2; row++)
      for (let j = 0; j < 5; j++)
        cylinder(
          vend,
          -0.34 + j * 0.17,
          1.28 + row * 0.31,
          0.43,
          0.046,
          0.048,
          0.18,
          [cozy, plaster, red, ceramic][(j + row) % 4],
          8,
        );
    block(vend, 0.38, 0.82, 0.387, 0.16, 0.29, 0.038, iron, 0.015);
    block(vend, 0, 0.35, 0.397, 0.65, 0.185, 0.041, umber, 0.02);

    // Lit shelves, selection buttons, return slot and a neighbouring recycling bin.
    for (let j = 0; j < 2; j++) {
      block(vend, 0, 1.163 + j * 0.31, 0.442, 0.88, 0.036, 0.02, cozy);
      for (let k = 0; k < 5; k++)
        block(vend, -0.34 + k * 0.17, 1.125 + j * 0.31, 0.44, 0.08, 0.025, 0.03, oldGlass);
    }
    block(vend, 0.38, 0.9, 0.413, 0.091, 0.018, 0.021, cozy);
    cylinder(vend, 0.89, 0.37, 0, 0.25, 0.22, 0.74, shutterGreen, 18);
    cylinder(vend, 0.89, 0.76, 0, 0.22, 0.265, 0.094, putty, 18);
    cylinder(vend, 0.89, 0.808, 0, 0.12, 0.12, 0.012, iron, 18);

    // Layered distant landforms leave the sunrise open over the eastern water.
    const hills = [
      [-127, -172, 134, 56, 29, 0x8da39d],
      [-9, -220, 115, 41, 21, 0x94aaa2],
      [95, -240, 72, 38, 13, 0xa8b7ac],
      [189, -171, 59, 37, 14, 0x767d93],
      [188, -22, 49, 26, 13, 0x746e82],
      [172, 89, 38, 18, 7.7, 0x9aaea7],
      [115, 185, 83, 44, 20, 0x95a7a0],
      [-4, 210, 101, 51, 33, 0x88a098],
      [-138, 150, 96, 65, 45, 0x80988b],
      [-178, 23, 82, 80, 81, 0x718b75],
      [-136, -94, 58, 44, 54, 0x78937e],
      [-43, 129, 50, 31, 18, 0x849780],
      [-47, -128, 68, 32, 18, 0x82978b],
      [63, -98, 21, 9, 8.3, 0x52717d],
      [94, -74, 15, 5.0, 5.7, 0x5b6579],
      [109, 32, 22, 7.6, 6.5, 0x5b6579],
    ];
    hills.forEach(([cx, cz, rx, rz, hh, tone], i) => {
      const hillslope = (x, z) => {
        const u = (x - cx) / rx,
          v = (z - cz) / rz;
        const spine = 0.18 * Math.sin(u * 4.3 + i * 0.71) + 0.12 * Math.sin(u * 8.5 - i * 0.61);
        const width = 0.79 + 0.13 * Math.sin(u * 6 + i),
          tail = Math.max(0, 1 - Math.abs(u) ** 2.5);
        const q = (v - spine) / width;
        const crest = 0.65 + 0.22 * Math.sin(u * 5.5 + i) + 0.14 * Math.sin(u * 11.8 - 0.8 * i);
        const flutes = 0.08 * Math.sin(v * 11 + u * 16 + i) * Math.sin(v * 3.1);
        return (
          -2.1 +
          hh *
            tail ** 0.73 *
            Math.max(0, 1 - q * q) ** 1.47 *
            Math.max(
              0.2,
              crest +
                flutes +
                0.034 * Math.sin(u * 27 + i) +
                0.019 * Math.sin(45 * u + 7 * v) +
                0.015 * Math.cos(73 * u + 5 * v),
            )
        );
      };
      const hill = geoFromGrid(23, 62, (t, s) => {
        const x = cx + rx * lerp(-1.07, 1.07, s),
          z = cz + rz * lerp(-1.19, 1.19, t),
          y = hillslope(x, z);
        const c = color(
          tone,
          0x6b8167,
          0.39 + 0.14 * Math.cos(x * 0.23 + z * 0.17) + 0.13 * Math.sin(z * 0.26 - x * 0.09),
        );
        return [x, y, z, c];
      });
      const o = add(land, hill, groundCover, 0, 0, 0);
      o.castShadow = false;
      // Sparse crowns mark the ridge line of the closer headlands.
      if (Math.hypot(cx, cz) < 170 && rx > 28) {
        for (let k = 0; k < 3; k++) {
          const x = cx + rx * range(-0.72, 0.72),
            z = cz + rz * range(-0.38, 0.41);
          if (hillslope(x, z) < 0.6) continue;
          grove(
            x,
            z,
            rx * range(0.09, 0.18),
            rz * range(0.16, 0.29),
            Math.min(5.2, 1.0 + hh * 0.13),
            hillslope,
            0x607858,
          );
        }
      }
    });

    // Sheltered strips of gorse, with plenty of exposed weathered stone.
    for (let i = 0; i < 86; i++) {
      const x = range(-19, 25),
        z = range(-33.8, -30.2),
        y = capHeight(x, z);
      if (y < 1.42 || (x > 10.6 && x < 17.3)) continue;
      if (i % 2 === 0) bush(x, y - 0.15, z, range(0.42, 1.04));
      for (let j = 0; j < 10; j++) {
        const px = x + range(-0.94, 0.94),
          pz = z + range(-0.33, 0.33);
        const blade = add(land, pick(leafForms), pick(foliage), px, capHeight(px, pz) - 0.065, pz);
        blade.scale.set(range(0.081, 0.27), range(0.13, 0.31), 0.18);
      }
    }
    for (let i = 0; i < 44; i++) {
      const a = range(0.38, 2.49),
        r = range(0.75, 0.93) * rimShape(a);
      const x = capeX + capeW * r * Math.cos(a),
        z = capeZ + capeD * r * Math.sin(a),
        y = capHeight(x, z);
      if (Math.abs(x - 13) < 2.5) continue;
      const boulder = stone(land, x, y - 0.41, z, range(0.58, 1.4), range(0.56, 1.17), range(0.61, 1.32));
      boulder.rotation.x -= 0.18;
    }
    // Pebbles are concentrated around the high-water mark, further from
    // the car-free coast road than the garden walls and porch plants.
    for (let i = 0; i < 168; i++) {
      const z = range(-26, -7.3),
        x = shoreX(z) - range(0.23, 4.2);
      const w = range(0.037, 0.213);
      stone(land, x, westHeight(x, z) + 0.012, z, w, w * 0.46, w * 0.76);
    }
    const terracotta = mat('plaster', 0xbd5e37);
    for (const z of [-15, -13.6, -9.4, -8.8, -4.1, -3.88, 3.4, 6, 6.6, 10.6]) {
      const x = shoreX(z) - 5.08,
        y = westHeight(x, z),
        w = range(0.161, 0.27);
      cylinder(land, x, y + 0.11, z, w, w * 0.67, 0.39, terracotta, 14);
      cylinder(land, x, y + 0.294, z, w * 1.12, w * 1.04, 0.067, terracotta, 14);
      for (let j = 0; j < 4; j++)
        leaves(
          land,
          x + w * 0.49 * Math.sin(1.6 * j),
          y + 0.35 + range(0.01, 0.17),
          z + w * 0.68 * Math.cos(1.6 * j),
          w * 0.78,
          w * 0.84,
          w * 0.64,
          foliage[j],
        );
    }
    // A line of leaning, salt-pruned pines retains negative space
    // between the tiers of foliage and the branches underneath.
    function blackPine(x, y, z, h) {
      const bark = mat('wood', 0x503f34);
      const bend = [0, 0.07, 0.21, 0.23, 0.33, 0.35],
        g = group(land, x, y, z, range(-0.42, 0.31));
      for (let k = 0; k < 5; k++) {
        const y0 = k * 0.17,
          y1 = y0 + 0.17;
        rod(
          g,
          [-bend[k] * h, y0 * h, 0],
          [-bend[k + 1] * h, y1 * h, 0],
          (0.031 - 0.004 * k) * h,
          bark,
          (0.028 - 0.004 * k) * h,
          8,
        );
        if (k === 0) continue;
        for (const side of [-1, 1]) {
          const w = h * range(0.19, 0.28) * (1.15 - 0.123 * k);
          const reach = side * w * 1.32,
            depth = w * range(-0.52, 0.51),
            cx = -bend[k + 1] * h;
          rod(
            g,
            [-bend[k] * h, y0 * h, 0],
            [cx + reach * 0.61, y1 * h - h * 0.08, depth * 0.59],
            h * 0.016,
            bark,
            h * 0.01,
          );
          rod(
            g,
            [cx + reach * 0.61, y1 * h - h * 0.08, depth * 0.59],
            [cx + reach, y1 * h, depth],
            h * 0.01,
            bark,
            h * 0.005,
          );
          for (let j = 0; j < 5; j++) {
            const a = (j * tau) / 5;
            leaves(
              g,
              cx + reach + w * 0.47 * Math.sin(a),
              y1 * h + w * range(-0.12, 0.18),
              depth + w * 0.37 * Math.cos(a),
              w * 0.67,
              w * range(0.2, 0.38),
              w * 0.66,
              foliage[(k + j) % 3],
            );
          }
        }
      }
      leaves(g, -0.38 * h, h * 0.92, 0, h * 0.189, h * 0.08, h * 0.17, foliage[0]);
    }
    for (const [x, z, h] of [
      [2, -38.5, 5.8],
      [12.75, -37.2, 4.65],
      [25, -38, 3.3],
      [-6, -34.7, 5.3],
    ]) {
      blackPine(x, capHeight(x, z) - 0.11, z, h);
    }
    for (const [z, h] of [
      [-13.5, 7.7],
      [-6.4, 6.57],
      [12.9, 8.0],
      [33, 6.6],
    ]) {
      const x = shoreX(z) - 5.05;
      blackPine(x, westHeight(x, z) - 0.18, z, h);
    }

    // Keep village geometry out of the eastern sea view. The spatial groups
    // also give each island its own useful frustum bounds after material merging.
    const sectors = new Map();
    for (const node of [...land.children]) {
      const { x, z } = node.position;
      let key = 'cape';
      if (x < -24) key = 'west' + Math.floor((z + 18) / 40);
      if (x === 0 && z === 0 && node.isMesh) {
        node.geometry.computeBoundingSphere();
        const bounds = node.geometry.boundingSphere;
        if (Math.hypot(bounds.center.x, bounds.center.z) > 70)
          key = 'islands' + Math.round(Math.atan2(bounds.center.x, bounds.center.z) * 2);
      }
      if (!sectors.has(key)) sectors.set(key, new T.Group());
      sectors.get(key).add(node);
    }
    for (const [key, sector] of sectors) {
      sector.name = key;
      land.add(batch(sector));
    }
    scene.add(land);
    needles.finish();

    const lightHead = group(scene, lx, ly + 14.19, lz);
    function beam(side, reach) {
      const g = new T.ConeGeometry(2.08, reach, 28, 1, true);
      g.translate(0, -reach / 2, 0);
      g.rotateZ((side * Math.PI) / 2);
      const m = new T.ShaderMaterial({
        uniforms: { tint: { value: new T.Color(0xffdb94) } },
        vertexShader:
          'varying float along; varying vec3 n,v; void main(){ along=uv.y; vec4 p=modelViewMatrix*vec4(position,1.); n=normalize(normalMatrix*normal); v=normalize(-p.xyz); gl_Position=projectionMatrix*p; }',
        fragmentShader:
          'uniform vec3 tint; varying float along; varying vec3 n,v; void main(){float edge=pow(abs(dot(normalize(n),normalize(v))),0.65); float a=.125*pow(clamp(along,0.,1.),2.5)*edge;gl_FragColor=vec4(tint,a);}',
        side: T.DoubleSide,
        transparent: true,
        depthWrite: false,
        blending: T.AdditiveBlending,
      });
      const o = new T.Mesh(g, m);
      lightHead.add(o);
    }
    beam(1, 32);
    beam(-1, 24);
    const glow = document.createElement('canvas');
    glow.width = glow.height = 128;
    const brush = glow.getContext('2d'),
      gradient = brush.createRadialGradient(64, 64, 0, 64, 64, 64);
    gradient.addColorStop(0, 'rgba(255,222,144,1)');
    gradient.addColorStop(0.26, 'rgba(255,158,56,.34)');
    gradient.addColorStop(1, 'rgba(255,142,42,0)');
    brush.fillStyle = gradient;
    brush.fillRect(0, 0, 128, 128);
    const halo = new T.Sprite(
      new T.SpriteMaterial({
        map: new T.CanvasTexture(glow),
        depthWrite: false,
        blending: T.AdditiveBlending,
      }),
    );
    halo.scale.set(6.8, 6.8, 1);
    scene.add(halo);
    const lineOfSight = new T.Vector3();
    updates.push((t) => {
      lightHead.rotation.y = t * 0.34;
      lineOfSight.subVectors(ctx.camera.position, lightHead.position).normalize();
      halo.position.copy(lightHead.position).addScaledVector(lineOfSight, 1.49);
      const facing = Math.abs(Math.cos(t * 0.34 + Math.atan2(lineOfSight.z, lineOfSight.x)));
      halo.material.opacity = 0.24 + 0.76 * Math.pow(facing, 110);
    });
  };
})((window.Harbor = window.Harbor || {}));
