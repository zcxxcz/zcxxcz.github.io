/* Wooden working pier, tide-worn fishing boats and the south harbour. */
(function () {
  'use strict';

  window.Harbor = window.Harbor || {};
  window.Harbor.buildHarbor = function (ctx) {
    const T = THREE;
    const TAU = Math.PI * 2;
    const staticWorld = new T.Group();
    let seed = 0x9aa627e1;
    function random() {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return seed / 4294967296;
    }
    const between = (a, b) => a + (b - a) * random();
    const pick = (array) => array[Math.floor(random() * array.length)];
    const v = (x, y, z) => new T.Vector3(x, y, z);
    const make = (kind, color, options) => ctx.mat(kind, color, options);
    const boards = ['#a48a6b', '#9e876e', '#b29a7c', '#ac9476', '#a08d79', '#b6a289'].map((c) =>
      make('wood', c),
    );
    const pileWood = make('wood', '#8b7560');
    const tideWood = make('wood', '#5b6259');
    const oldWood = make('wood', '#987d60');
    const timber = make('wood', '#b89a72');
    const iron = make('metal', '#253749');
    const zinc = make('metal', '#a5a69c');
    const rust = make('metal', '#8e482c');
    const tar = make('plain', '#47493f');
    const hemp = make('plain', '#ba8552');
    const ropeLight = make('plain', '#c6b18d');
    const tire = make('plain', '#24303b');
    const white = make('metal', '#e4ddc6');
    const orange = make('metal', '#fa5a20');
    const signalRed = make('metal', '#e83421');
    const coolGreen = make('metal', '#168068');
    const glass = make('plain', '#245468', { roughness: 0.29 });
    const paleGlass = make('plain', '#427d87', { roughness: 0.3 });
    const stone = make('stone', '#aaa590');
    const stoneDark = make('stone', '#797e73');
    const geoCache = new Map();
    const up = v(0, 1, 0);
    function cached(key, build) {
      if (!geoCache.has(key)) geoCache.set(key, build());
      return geoCache.get(key);
    }
    function mesh(parent, geometry, material, x, y, z, cast) {
      const shape = new T.Mesh(geometry, material);
      shape.position.set(x || 0, y || 0, z || 0);
      shape.castShadow = cast !== false;
      shape.receiveShadow = true;
      parent.add(shape);
      return shape;
    }

    // Eight clipped corners soften long planks and catch grazing morning light.
    function bevelBox(w, h, d, radius) {
      return cached(['box', w, h, d, radius].join(','), function () {
        const b = Math.min(radius, w * 0.2, h * 0.22, d * 0.2);
        const positions = [],
          uv = [];
        const rings = [
          [-h / 2, b],
          [-h / 2 + b, 0],
          [h / 2 - b, 0],
          [h / 2, b],
        ].map(([y, inset]) => {
          const x = w / 2 - inset,
            z = d / 2 - inset,
            k = Math.max(b - inset * 0.58, 0.0001);
          return [
            [-x + k, y, z],
            [x - k, y, z],
            [x, y, z - k],
            [x, y, -z + k],
            [x - k, y, -z],
            [-x + k, y, -z],
            [-x, y, -z + k],
            [-x, y, z - k],
          ];
        });
        function face(a, bv, c, projection) {
          positions.push(...a, ...bv, ...c);
          for (const p of [a, bv, c]) {
            if (projection === 0) {
              uv.push(w >= d ? p[0] / w + 0.5 : p[2] / d + 0.5, w >= d ? p[2] / d + 0.5 : p[0] / w + 0.5);
            } else {
              const horizontal = projection === 1 ? p[0] / w + 0.5 : p[2] / d + 0.5;
              uv.push(horizontal, p[1] / h + 0.5);
            }
          }
        }
        for (let i = 0; i < 8; i++) {
          const j = (i + 1) % 8;
          face([0, h / 2, 0], rings[3][i], rings[3][j], 0);
          face([0, -h / 2, 0], rings[0][j], rings[0][i], 0);
          for (let r = 0; r < 3; r++) {
            const low = rings[r],
              high = rings[r + 1];
            const projection = Math.abs(low[i][0] - low[j][0]) > Math.abs(low[i][2] - low[j][2]) ? 1 : 2;
            face(low[i], low[j], high[i], projection);
            face(low[j], high[j], high[i], projection);
          }
        }
        const g = new T.BufferGeometry();
        g.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
        g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
        g.computeVertexNormals();
        return g;
      });
    }
    function box(parent, x, y, z, w, h, d, material, bevel) {
      return mesh(parent, bevelBox(w, h, d, bevel === undefined ? 0.022 : bevel), material, x, y, z);
    }
    function cylinder(parent, x, y, z, rt, rb, h, material, sides, woodUV) {
      const geometry = cached(['c', rt, rb, h, sides || 12, woodUV].join(','), () => {
        const g = new T.CylinderGeometry(rt, rb, h, sides || 12);
        if (woodUV) {
          const uv = g.attributes.uv;
          for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getY(i), uv.getX(i));
        }
        return g;
      });
      return mesh(parent, geometry, material, x, y, z);
    }
    function beam(parent, a, b, radius, material, sides) {
      const p = v(...a),
        q = v(...b),
        axis = q.clone().sub(p);
      const geo = cached('rod' + (sides || 7), () => new T.CylinderGeometry(1, 1, 1, sides || 7));
      const shape = mesh(parent, geo, material, 0, 0, 0, radius > 0.045);
      shape.scale.set(radius, axis.length(), radius);
      shape.position.copy(p).lerp(q, 0.5);
      shape.quaternion.setFromUnitVectors(up, axis.normalize());
      return shape;
    }
    function pipe(parent, points, radius, material, rings, sides) {
      const curve = new T.CatmullRomCurve3(
        points.map((p) => v(...p)),
        false,
        'centripetal',
      );
      return mesh(
        parent,
        new T.TubeGeometry(curve, rings || Math.max(8, points.length * 3), radius, sides || 5, false),
        material,
        0,
        0,
        0,
        radius > 0.055,
      );
    }
    function torus(parent, x, y, z, r, tube, material, rotationX, rotationY) {
      const g = cached(['t', r, tube].join(','), () => new T.TorusGeometry(r, tube, 8, 24));
      const m = mesh(parent, g, material, x, y, z, tube > 0.04);
      m.rotation.set(rotationX || 0, rotationY || 0, 0);
      return m;
    }
    function sphere(parent, x, y, z, rx, ry, rz, material) {
      const g = cached('ball', () => new T.SphereGeometry(1, 12, 8));
      const m = mesh(parent, g, material, x, y, z, ry > 0.08);
      m.scale.set(rx, ry, rz);
      return m;
    }
    function sag(parent, a, b, sagAmount, radius, material) {
      const mid = a.map((n, i) => (n + b[i]) / 2);
      mid[1] -= sagAmount;
      return pipe(parent, [a, mid, b], radius, material, 14, 5);
    }
    // Each saw cut samples a different strip of a painted plank atlas. Long irregular
    // checks follow the fibres past knots, and broad salt stains bleach the upper face.
    function pierWoodAtlas() {
      const canvas = document.createElement('canvas');
      canvas.width = 1024;
      canvas.height = 1024;
      const c = canvas.getContext('2d'),
        rowHeight = 128;
      const shades = ['#916543', '#a47c51', '#95684f', '#94664c', '#b68961', '#a47b5a', '#8c624a', '#a27b5b'];
      for (let row = 0; row < 8; row++) {
        c.save();
        c.translate(0, row * rowHeight);
        c.fillStyle = shades[row];
        c.fillRect(0, 0, 1024, rowHeight);
        c.beginPath();
        c.rect(0, 0, 1024, rowHeight);
        c.clip();
        for (let i = 0; i < 54; i++) {
          const x = between(0, 1024),
            y = between(0, rowHeight);
          c.save();
          c.translate(x, y);
          c.scale(between(3, 9), 1);
          const radius = between(5, 37),
            haze = c.createRadialGradient(0, 0, 1, 0, 0, radius);
          const dark = random() < 0.44;
          haze.addColorStop(0, dark ? 'rgba(70,47,35,.26)' : 'rgba(207,195,167,.23)');
          haze.addColorStop(1, dark ? 'rgba(84,72,51,0)' : 'rgba(223,216,197,0)');
          c.fillStyle = haze;
          c.fillRect(-radius, -radius, radius * 2, radius * 2);
          c.restore();
        }
        const knotX = between(170, 880),
          knotY = between(16, 104),
          bow = between(4, 13);
        for (let i = 0; i < 225; i++) {
          const start = between(-180, 1040),
            span = between(6, 490),
            y = between(-1, rowHeight + 1);
          c.beginPath();
          const phase = between(0, TAU);
          for (let j = 0; j <= 11; j++) {
            const x = start + (span * j) / 11;
            const warp =
              Math.sign(y - knotY) *
              bow *
              Math.exp(-Math.pow((x - knotX) / 62, 2) - Math.pow((y - knotY) / 31, 2));
            const yy = y + warp + 1.05 * Math.sin(x * 0.012 + phase) + 0.54 * Math.sin(x * 0.035 + phase);
            if (j === 0) c.moveTo(x, yy);
            else c.lineTo(x, yy);
          }
          c.lineWidth = between(0.38, 1.65);
          c.strokeStyle = random() < 0.53 ? 'rgba(80,69,54,.24)' : 'rgba(235,223,198,.29)';
          c.stroke();
        }
        if (row % 3 !== 1) {
          c.save();
          c.translate(knotX, knotY);
          c.rotate(between(-0.12, 0.12));
          for (let r = 0; r < 4; r++) {
            c.beginPath();
            c.ellipse(0, 0, 5 + r * 3.6, 1.6 + r * 1.32, 0, 0, TAU);
            c.strokeStyle = 'rgba(78,67,48,.27)';
            c.stroke();
          }
          c.restore();
        }
        for (let j = 0; j < 6; j++) {
          const side = j % 2,
            x = side ? 1024 : 0,
            y = between(6, 122),
            len = between(10, 122) * (side ? -1 : 1);
          c.beginPath();
          c.moveTo(x, y);
          c.lineTo(x + 0.43 * len, y + between(-2, 2));
          c.lineTo(x + len, y - 0.5);
          c.strokeStyle = 'rgba(69,59,48,.41)';
          c.lineWidth = between(0.8, 1.8);
          c.stroke();
        }
        const wash = c.createLinearGradient(0, 0, 0, 128);
        wash.addColorStop(0, 'rgba(53,34,21,.77)');
        wash.addColorStop(0.13, 'rgba(68,44,26,.05)');
        wash.addColorStop(0.86, 'rgba(68,44,26,.04)');
        wash.addColorStop(1, 'rgba(60,42,27,.69)');
        c.fillStyle = wash;
        c.fillRect(0, 0, 1024, 128);
        c.restore();
      }
      const map = new T.CanvasTexture(canvas);
      map.colorSpace = T.SRGBColorSpace;
      map.anisotropy = ctx.renderer ? Math.min(8, ctx.renderer.capabilities.getMaxAnisotropy()) : 2;
      return map;
    }
    const plankAtlas = pierWoodAtlas();
    const pierWood = new T.MeshStandardMaterial({
      map: plankAtlas,
      bumpMap: plankAtlas,
      bumpScale: 0.009,
      roughness: 0.94,
      vertexColors: true,
    });
    const pileSurface = new T.MeshStandardMaterial({
      map: plankAtlas,
      color: '#d1bda8',
      bumpMap: plankAtlas,
      bumpScale: 0.009,
      roughness: 0.96,
    });
    function saltWood(geometry, row, flip) {
      const g = geometry.clone(),
        uv = g.attributes.uv;
      for (let i = 0; i < uv.count; i++) {
        const u = uv.getX(i),
          v = uv.getY(i);
        uv.setXY(i, flip ? 1 - u : u, (row + 0.018 + v * 0.964) / 8);
      }
      const tones = [];
      for (let i = 0; i < uv.count; i++) {
        // Dark salt collects in the gap. The bevel retains a narrow lit edge.
        const n = g.attributes.normal.getY(i);
        const light = n > 0.96 ? 1 : n > 0.55 ? 0.77 : 0.21;
        tones.push(light, light, light);
      }
      g.setAttribute('color', new T.Float32BufferAttribute(tones, 3));
      return g;
    }
    const ropeFiber = (function () {
      const canvas = document.createElement('canvas');
      canvas.width = 128;
      canvas.height = 64;
      const c = canvas.getContext('2d'),
        pic = c.createImageData(128, 64);
      for (let y = 0; y < 64; y++)
        for (let x = 0; x < 128; x++) {
          const phase = TAU * ((3 * y) / 64 + x / 128),
            strand = Math.pow(0.5 + 0.5 * Math.cos(phase), 0.48);
          const fuzz = between(-5, 5) + 3 * Math.sin(6 * phase + Math.sin(x * 0.11));
          const idx = (y * 128 + x) * 4;
          pic.data[idx] = 105 + strand * 63 + fuzz;
          pic.data[idx + 1] = 91 + strand * 58 + fuzz;
          pic.data[idx + 2] = 68 + strand * 51 + fuzz;
          pic.data[idx + 3] = 255;
        }
      c.putImageData(pic, 0, 0);
      const map = new T.CanvasTexture(canvas);
      map.wrapS = map.wrapT = T.RepeatWrapping;
      map.colorSpace = T.SRGBColorSpace;
      return new T.MeshStandardMaterial({ map, bumpMap: map, bumpScale: 0.009, roughness: 0.99 });
    })();
    function laidRope(parent, p, radius, segments) {
      const curve = new T.CatmullRomCurve3(
        p.map((pt) => v(...pt)),
        false,
        'centripetal',
      );
      const geometry = new T.TubeGeometry(curve, segments, radius, 8, false);
      const uv = geometry.attributes.uv,
        turns = curve.getLength() / (radius * 3.8);
      for (let i = 0; i < uv.count; i++) uv.setX(i, uv.getX(i) * turns);
      return mesh(parent, geometry, ropeFiber);
    }
    const contact = (function () {
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = 64;
      const c = canvas.getContext('2d'),
        g = c.createRadialGradient(32, 32, 4, 32, 32, 32);
      g.addColorStop(0, 'rgba(60,52,43,.24)');
      g.addColorStop(0.68, 'rgba(60,52,43,.17)');
      g.addColorStop(1, 'rgba(60,52,43,0)');
      c.fillStyle = g;
      c.fillRect(0, 0, 64, 64);
      const map = new T.CanvasTexture(canvas);
      map.colorSpace = T.SRGBColorSpace;
      return new T.MeshBasicMaterial({ map, transparent: true, depthWrite: false });
    })();
    function stain(parent, x, y, z, width, depth) {
      const o = mesh(parent, new T.PlaneGeometry(width, depth), contact, x, y, z, false);
      o.rotation.x = -Math.PI / 2;
    }
    function coil(parent, x, y, z, rx, rz, toX, toZ) {
      const p = [];
      for (let i = 0; i <= 133; i++) {
        const u = i / 133,
          a = TAU * (3.8 * u - 0.05);
        const r = 0.35 + 0.69 * u + 0.03 * Math.sin(a * 1.6) + 0.027 * Math.cos(a * 2);
        p.push([
          x + Math.cos(a) * rx * r + 0.036 * Math.sin(u * 7),
          y + 0.026 + 0.003 * Math.cos(a),
          z + Math.sin(a) * rz * r + 0.033 * Math.sin(u * 7 + 0.3),
        ]);
      }
      const last = p[p.length - 1];
      p.push([(last[0] + toX) * 0.5, y + 0.026, (last[2] + toZ) * 0.5], [toX - 0.11, y + 0.06, toZ + 0.084]);
      for (let i = 0; i <= 20; i++) {
        const a = 2.6 + ((TAU * i) / 20) * 1.2;
        p.push([toX + 0.09 * Math.cos(a), y + 0.08 + (0.049 * i) / 20, toZ + 0.081 * Math.sin(a)]);
      }
      laidRope(parent, p, 0.024, 194);
      stain(parent, x, y + 0.009, z, rx * 2.42, rz * 2.52);
    }
    function endCapMaterial() {
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = 128;
      const paint = canvas.getContext('2d');
      paint.fillStyle = '#ac977b';
      paint.fillRect(0, 0, 128, 128);
      for (let radius = 6; radius < 95; radius += between(2, 5)) {
        paint.beginPath();
        for (let n = 0; n <= 64; n++) {
          const a = (n / 64) * TAU;
          const r = radius * (1 + 0.028 * Math.sin(a * 3 + radius * 0.07)) + 0.8 * Math.sin(4 * a);
          const x = 58 + Math.cos(a) * r,
            y = 68 + Math.sin(a) * r * 0.88;
          if (n === 0) paint.moveTo(x, y);
          else paint.lineTo(x, y);
        }
        paint.strokeStyle = 'rgba(79,66,51,.31)';
        paint.lineWidth = between(0.6, 1.4);
        paint.stroke();
      }
      for (let n = 0; n < 6; n++) {
        const a = between(0, TAU);
        paint.beginPath();
        paint.moveTo(64 + Math.cos(a) * 80, 64 + Math.sin(a) * 80);
        paint.lineTo(64 + Math.cos(a + 0.03) * 42, 64 + Math.sin(a + 0.03) * 42);
        paint.lineTo(64 + Math.cos(a - 0.02) * between(20, 35), 64 + Math.sin(a - 0.02) * between(20, 35));
        paint.strokeStyle = 'rgba(53,45,36,.53)';
        paint.lineWidth = 1.2;
        paint.stroke();
      }
      const texture = new T.CanvasTexture(canvas);
      texture.colorSpace = T.SRGBColorSpace;
      return new T.MeshStandardMaterial({ map: texture, roughness: 0.96 });
    }
    const endCap = endCapMaterial();
    function pile(parent, x, z, top, r, withCollar) {
      const sides = 21,
        radial = [],
        rim = [];
      for (let i = 0; i < sides; i++) {
        radial.push(r * between(0.945, 1.028));
        rim.push(top + between(-0.012, 0.01));
      }
      const row = Math.floor(random() * 8),
        pos = [],
        uv = [],
        indices = [];
      const levels = [
        [-0.6, 1],
        [0.58, 0.99],
        [1.74, 0.97],
        [top - 0.024, 0.934],
        [top, 0.907],
      ];
      levels.forEach(function ([yy, width], j) {
        for (let i = 0; i <= sides; i++) {
          const angle = (i * TAU) / sides,
            index = i % sides,
            rr = radial[index] * width;
          const y = j === 4 ? rim[index] : yy;
          pos.push(rr * Math.cos(angle), y, rr * Math.sin(angle));
          uv.push((y + 0.62) / (top + 0.64), (row + 0.025 + (0.94 * i) / sides) / 8);
          if (j > 0 && i < sides) {
            const a = (j - 1) * (sides + 1) + i,
              b = a + sides + 1;
            indices.push(a, b, a + 1, a + 1, b, b + 1);
          }
        }
      });
      const g = new T.BufferGeometry();
      g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
      g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
      g.setIndex(indices);
      g.computeVertexNormals();
      mesh(parent, g, pileSurface, x, 0, z);
      cylinder(parent, x, 0.025, z, r * 0.99, r * 1.025, 0.77, tideWood, 16, true);
      const cp = [0, top - 0.003, 0],
        cu = [0.5, 0.5],
        ci = [];
      for (let i = 0; i < sides; i++) {
        const a = (i * TAU) / sides,
          rr = radial[i] * 0.907;
        cp.push(rr * Math.cos(a), rim[i], rr * Math.sin(a));
        cu.push(0.5 + 0.48 * Math.cos(a), 0.5 + 0.48 * Math.sin(a));
        ci.push(0, ((i + 1) % sides) + 1, i + 1);
      }
      const cap = new T.BufferGeometry();
      cap.setAttribute('position', new T.Float32BufferAttribute(cp, 3));
      cap.setAttribute('uv', new T.Float32BufferAttribute(cu, 2));
      cap.setIndex(ci);
      cap.computeVertexNormals();
      mesh(parent, cap, endCap, x, 0, z, false);
      if (withCollar) {
        const strap = cylinder(parent, x, top - 0.18, z, r * 0.979, r * 0.99, 0.06, rust, 20);
        strap.rotation.z = between(-0.018, 0.018);
        for (let n = 0; n < 3; n++) {
          const angle = (n * TAU) / 3 + 0.37,
            rr = r * 0.99;
          const bx = x + Math.cos(angle) * rr,
            bz = z + Math.sin(angle) * rr;
          const bolt = cylinder(parent, bx, top - 0.18, bz, 0.024, 0.03, 0.023, iron, 6);
          bolt.quaternion.setFromUnitVectors(up, v(Math.cos(angle), 0, Math.sin(angle)));
          const a2 = angle + 0.05;
          const streak = make('plain', '#817566');
          beam(
            parent,
            [x + Math.cos(angle) * rr, top - 0.213, z + Math.sin(angle) * rr],
            [x + Math.cos(a2) * r * 0.958, top - between(0.29, 0.41), z + Math.sin(a2) * r * 0.958],
            0.005,
            streak,
            4,
          );
        }
        stain(parent, x, 1.759, z, r * 3.2, r * 3.25);
      }
    }
    function cleat(parent, x, y, z) {
      box(parent, x, y + 0.025, z, 0.38, 0.05, 0.15, iron);
      cylinder(parent, x, y + 0.12, z, 0.072, 0.083, 0.18, iron, 10);
      sphere(parent, x, y + 0.218, z, 0.23, 0.046, 0.064, iron);
      for (const dx of [-0.145, 0.145]) cylinder(parent, x + dx, y + 0.053, z, 0.018, 0.018, 0.017, zinc, 6);
    }
    function crate(parent, x, y, z, w, h, d, paint) {
      box(parent, x, y + 0.12 * h, z, w * 0.92, 0.19 * h, d * 0.92, pick(boards), 0.014);
      for (const a of [-1, 1])
        for (const b of [-1, 1]) {
          box(
            parent,
            x + a * (w / 2 - 0.07),
            y + h * 0.52,
            z + b * (d / 2 - 0.07),
            0.088,
            h * 0.96,
            0.088,
            oldWood,
            0.012,
          );
        }
      for (let i = 0; i < 3; i++) {
        const yy = y + ((i + 0.51) * h) / 3;
        for (const s of [-1, 1]) {
          box(parent, x, y + ((i + 0.51) * h) / 3, z + s * (d / 2 - 0.028), w, h * 0.25, 0.055, paint, 0.008);
          box(parent, x + s * (w / 2 - 0.025), yy, z, 0.05, h * 0.25, d - 0.06, paint, 0.008);
        }
      }
    }
    const plateY = Harbor.deck,
      pierStart = -20.77,
      pierEnd = 6.54;
    [-1.61, -0.65, 0.65, 1.61].forEach((z) =>
      box(staticWorld, (pierEnd + pierStart) / 2, 1.44, z, pierEnd - pierStart, 0.36, 0.18, oldWood, 0.032),
    );
    const nailHead = make('plain', '#878478', { roughness: 0.85 });
    let plankIndex = 0;
    for (let edge = pierStart; edge < pierEnd - 0.035; ) {
      const width = Math.min(pierEnd - edge, between(0.236, 0.325)),
        gap = between(0.008, 0.014),
        x = edge + width * 0.5;
      const deckY = plateY + between(-0.004, 0.003),
        toSplit = plankIndex % 9 === 3 || plankIndex % 17 === 7;
      const splice = plankIndex % 2 ? 0.65 : -0.65;
      const pieces = toSplit
        ? [
            [-2.11, splice - 0.006],
            [splice + 0.006, 2.11],
          ]
        : [[-2.11, 2.11]];
      for (const [a, b] of pieces) {
        const g = saltWood(
          bevelBox(width - gap, 0.17, b - a, 0.013),
          Math.floor(random() * 8),
          random() < 0.5,
        );
        const plank = mesh(staticWorld, g, pierWood, x, deckY - 0.085, (a + b) / 2);
        plank.rotation.y = between(-0.0015, 0.0015);
      }
      for (const z of toSplit ? [-1.61, splice - 0.076, splice + 0.076, 1.61] : [-1.61, 1.61]) {
        for (const dx of [-0.064, 0.063]) {
          const bolt = cylinder(
            staticWorld,
            x + dx + between(-0.007, 0.007),
            deckY + 0.0006,
            z + between(-0.021, 0.021),
            0.0105,
            0.0115,
            0.0042,
            nailHead,
            7,
          );
          bolt.castShadow = false;
        }
      }
      edge += width;
      plankIndex++;
    }
    for (const x of [-19.45, -15.52, -11.68, -7.72, -3.8, 0.18, 4.22, 6.48]) {
      for (const s of [-1, 1]) {
        const z = 2.04 * s;
        const tall = [-19.45, -11.68, -3.8, 4.22, 6.48].includes(x);
        pile(staticWorld, x, z, tall ? between(2.49, 2.71) : 1.79, between(0.137, 0.175), tall);
      }
      box(staticWorld, x, 1.19, 0, 0.24, 0.24, 4.46, pileWood, 0.022);
    }
    for (const s of [-1, 1]) {
      box(staticWorld, -7.11, 1.48, s * 2.105, 27.31, 0.28, 0.117, pileWood, 0.02);
      for (const x of [-13.1, -5.6, 2.6]) {
        const r = 0.235;
        torus(staticWorld, x, 1.02, s * 2.238, r, 0.064, tire, 0, 0);
        sag(staticWorld, [x - 0.14, 1.74, s * 1.99], [x - 0.12, 1.24, s * 2.23], 0.042, 0.018, tar);
        sag(staticWorld, [x + 0.14, 1.74, s * 1.99], [x + 0.12, 1.24, s * 2.23], 0.042, 0.018, tar);
      }
    }
    for (const x of [-16, -8.95, 1.8, 5.73]) cleat(staticWorld, x, plateY, 1.83);
    for (const x of [-12.94, -0.85, 5.65]) cleat(staticWorld, x, plateY, -1.87);
    // A worn mooring line turns around the nearest post and runs down to the cleat.
    const wrapped = [];
    for (let i = 0; i <= 45; i++) {
      const u = i / 45,
        angle = u * 2.8 * TAU;
      wrapped.push([4.22 + Math.cos(angle) * 0.168, 2.02 + u * 0.143, -2.04 + Math.sin(angle) * 0.168]);
    }
    wrapped.push([4.45, 1.9, -1.96], [4.79, 1.79, -1.83], [5.15, 1.79, -1.88], [5.52, 1.9, -1.88]);
    laidRope(staticWorld, wrapped, 0.019, 80);
    coil(staticWorld, 5.14, plateY, -1.39, 0.48, 0.32, 5.65, -1.87);
    coil(staticWorld, -9.38, plateY, 1.48, 0.46, 0.27, -8.95, 1.83);
    crate(staticWorld, -16.3, plateY, 1.49, 0.9, 0.61, 0.73, timber);
    crate(staticWorld, -15.26, plateY, 1.66, 0.62, 0.44, 0.58, oldWood);
    // A canvas lifebuoy hangs from the post facing the walkway. The manrope
    // runs through four separate loops with slack between the stitched bands.
    const ring = new T.Group();
    ring.position.set(4.06, 2.18, -1.828);
    ring.rotation.set(-0.13, -0.94, 0.165, 'YXZ');
    staticWorld.add(ring);
    const canvasRed = make('plaster', '#f43913'),
      tape = make('plaster', '#fff3d3');
    const hoop = new T.TorusGeometry(0.315, 0.087, 18, 72);
    mesh(ring, hoop, canvasRed);
    const line = [];
    for (let i = 0; i <= 112; i++) {
      const a = (i * TAU) / 112,
        rad = 0.41 + 0.045 * Math.sin(a * 2) ** 2;
      line.push([Math.cos(a) * rad, Math.sin(a) * rad, 0.02 + 0.022 * Math.sin(a * 4)]);
    }
    laidRope(ring, line, 0.012, 152);
    for (let j = 0; j < 4; j++) {
      const a = (j * TAU) / 4;
      mesh(ring, new T.TorusGeometry(0.315, 0.089, 16, 11, 0.39), tape).rotation.z = a - 0.195;
      for (const sign of [-1, 1]) {
        const seam = a + sign * 0.155;
        mesh(ring, new T.TorusGeometry(0.315, 0.09, 14, 2, 0.012), hemp).rotation.z = seam;
      }
      const loop = torus(ring, 0.407 * Math.cos(a), 0.407 * Math.sin(a), 0.014, 0.021, 0.008, tape);
      loop.rotation.set(0, 0, a);
      loop.rotateX(Math.PI / 2);
    }
    laidRope(
      staticWorld,
      [
        [4.13, 2.44, -1.82],
        [4.07, 2.57, -1.95],
        [4.21, 2.6, -2.1],
        [4.36, 2.45, -1.98],
      ],
      0.013,
      30,
    );
    // Copper and enamel storm lantern above a salt-stained bait box.
    crate(staticWorld, -4.26, plateY, -1.56, 0.82, 0.52, 0.67, timber);
    const lampStand = new T.Group();
    staticWorld.add(lampStand);
    lampStand.position.set(-4.27, plateY + 0.52, -1.58);
    const shade = make('metal', '#2b5b5a'),
      flame = make('plain', '#ffe39a', { emissive: 0xff9e37, emissiveIntensity: 2.2 });
    cylinder(lampStand, 0, 0.05, 0, 0.103, 0.136, 0.12, shade, 24);
    sphere(lampStand, 0, 0.2, 0, 0.089, 0.117, 0.089, flame);
    cylinder(lampStand, 0, 0.32, 0, 0.069, 0.135, 0.064, shade, 24);
    cylinder(lampStand, 0, 0.378, 0, 0.055, 0.063, 0.06, rust, 18);
    for (const sign of [-1, 1]) {
      beam(lampStand, [sign * 0.11, 0.07, 0], [sign * 0.095, 0.315, 0], 0.012, shade);
      pipe(
        lampStand,
        [
          [sign * 0.105, 0.25, 0],
          [sign * 0.13, 0.46, 0],
          [0, 0.565, 0],
        ],
        0.005,
        iron,
      );
    }
    for (let i = -2; i <= 2; i++)
      box(staticWorld, -4.26 + i * 0.144, plateY + 0.519, -1.56, 0.14, 0.031, 0.64, oldWood, 0.008);

    // Two bent ladder handrails at the end of the pier, and submerged rungs.
    for (const z of [0.36, 0.91]) {
      pipe(
        staticWorld,
        [
          [6.16, 1.78, z],
          [6.19, 2.06, z],
          [6.37, 2.16, z],
          [6.6, 2.1, z],
          [6.7, 1.92, z],
          [6.7, -0.37, z],
        ],
        0.032,
        zinc,
        32,
        8,
      );
    }
    for (let y = -0.2; y < 1.8; y += 0.32) beam(staticWorld, [6.7, y, 0.36], [6.7, y, 0.91], 0.025, zinc, 8);

    // Cull the southern docks independently of the walkway.
    const pier = new T.Group();
    pier.add(...staticWorld.children.slice());
    ctx.scene.add(ctx.batch(pier));

    function bollard(parent, x, z, top) {
      box(parent, x, top + 0.032, z, 0.5, 0.064, 0.43, iron);
      cylinder(parent, x, top + 0.18, z, 0.13, 0.18, 0.29, iron);
      cylinder(parent, x, top + 0.34, z, 0.2, 0.16, 0.09, iron);
    }
    const quayStone = ['#94998c', '#a3a08e', '#989b8f', '#8d9386', '#aaa494'].map((c) => make('stone', c));
    const dampStone = ['#737e72', '#7e877a', '#82887a'].map((c) => make('stone', c));
    const mineral = make('stone', '#a7ab97');
    function quay(x, z, w, d, top) {
      box(staticWorld, x, (top - 0.8) / 2, z, w, top + 0.8, d, stoneDark, 0.067);
      box(staticWorld, x, top - 0.105, z, w + 0.13, 0.21, d + 0.13, stone, 0.039);
      // Different courses cover the caissons; the darker lowest blocks mark high water.
      for (const wall of [
        [x, z - d / 2, w, 1, 0, 0, -1],
        [x + w / 2, z, d, 0, 1, 1, 0],
      ]) {
        const [cx, cz, len, tx, tz, nx, nz] = wall;
        for (const [yy, h, course] of [
          [0.16, 0.6, dampStone],
          [0.82, 0.66, quayStone],
          [1.34, 0.36, quayStone],
        ]) {
          let left = -len * 0.5;
          while (left < len * 0.5 - 0.012) {
            const remaining = len * 0.5 - left,
              L = Math.min(remaining, between(1.19, 2.26));
            const u = left + L / 2,
              relief = between(0.006, 0.031);
            const bx = cx + tx * u + nx * relief,
              bz = cz + tz * u + nz * relief;
            const block = box(
              staticWorld,
              bx,
              yy + between(-0.009, 0.008),
              bz,
              tx ? Math.max(0.02, L - 0.021) : 0.073,
              h - 0.015,
              tz ? Math.max(0.02, L - 0.021) : 0.073,
              pick(course),
              0.021,
            );
            block.rotation.z = between(-0.003, 0.003);
            block.rotation.x = between(-0.003, 0.003);
            if (yy > 0.5 && random() < 0.13) {
              const sx = bx + nx * 0.041,
                sz = bz + nz * 0.041;
              beam(
                staticWorld,
                [sx, yy + h * 0.5, sz],
                [sx + tx * 0.012, yy + h * 0.5 - between(0.11, 0.25), sz + tz * 0.012],
                0.01,
                mineral,
                4,
              );
            }
            left += L;
          }
        }
        for (let u = -len * 0.5 + 1.3; u < len * 0.5 - 0.24; u += between(2.0, 3.1)) {
          const px = cx + tx * u,
            pz = cz + tz * u;
          const joint = box(
            staticWorld,
            px + nx * 0.03,
            top - 0.001,
            pz + nz * 0.03,
            tx ? 0.013 : 0.14,
            0.008,
            tz ? 0.013 : 0.14,
            stoneDark,
            0.002,
          );
          joint.castShadow = false;
        }
      }
    }
    quay(-21.38, 0, 5.41, 14.1, 1.75);
    quay(-21.83, 13.35, 5.3, 13.0, 1.73);
    quay(-14.69, 14.18, 9.7, 2.26, 1.66);
    quay(-6.7, 26.85, 35.2, 10.2, 1.75);
    quay(9.2, 19.12, 3.4, 5.44, 1.75);
    for (let i = 0; i < 17; i++) {
      const x = -23.43 + i * 1.99;
      if (i % 3 === 1) {
        torus(staticWorld, x, 0.81, 21.54, 0.3, 0.093, tire, 0, 0);
        beam(staticWorld, [x, 1.69, 21.63], [x, 1.09, 21.52], 0.022, tar);
      }
      if (i % 4 === 1) bollard(staticWorld, x, 22.04, 1.75);
    }
    for (const [x, z] of [
      [-11.12, 13.3],
      [-16.73, 13.32],
      [8.28, 16.89],
      [10.18, 16.89],
      [-19.4, 3],
      [-19.4, -4.4],
    ])
      bollard(staticWorld, x, z, 1.75);

    // Layered plating follows the sheer line and the fuller stern of each boat.
    const stations = [
      [-0.5, 0.69],
      [-0.46, 0.85],
      [-0.34, 0.96],
      [-0.15, 1],
      [0.05, 0.99],
      [0.22, 0.9],
      [0.35, 0.69],
      [0.45, 0.36],
      [0.5, 0.015],
    ];
    function buildHull(g, L, W, H, body, boot, band) {
      const levels = [
        [-0.7, 0.12],
        [-0.46, 0.65],
        [-0.1, 0.87],
        [0.09, 0.94],
        [0.16, 0.96],
        [0.63, 1],
        [0.7, 1.005],
      ];
      function station(i, level, side) {
        const [s, width] = stations[i],
          [y, flare] = levels[level];
        const sheer =
          0.045 + Math.pow(Math.max(0, s + 0.045) * 1.97, 2.1) * 0.52 + Math.max(0, -s - 0.26) * 0.42;
        const lift = level < 3 ? 0.38 : 0.88;
        return [s * L, H * (y + sheer * lift), side * W * 0.5 * width * flare];
      }
      // Rings in each strip share vertices, so the bow curves smoothly in the light.
      for (let lv = 0; lv < levels.length - 1; lv++) {
        const material = lv < 2 ? boot : lv === 3 || lv === 5 ? band : body;
        for (const s of [-1, 1]) {
          const pos = [],
            uv = [],
            index = [];
          for (let i = 0; i < stations.length; i++) {
            const u = stations[i][0] + 0.5;
            pos.push(...station(i, lv, s), ...station(i, lv + 1, s));
            uv.push(u, 0, u, 1);
            if (i > 0) {
              const a = (i - 1) * 2,
                b = a + 1,
                c = i * 2,
                d = c + 1;
              if (s > 0) index.push(a, c, b, c, d, b);
              else index.push(a, b, c, c, b, d);
            }
          }
          const geo = new T.BufferGeometry();
          geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
          geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
          geo.setIndex(index);
          geo.computeVertexNormals();
          mesh(g, geo, material);
        }
        const p = [station(0, lv, -1), station(0, lv, 1), station(0, lv + 1, 1), station(0, lv + 1, -1)];
        quad(g, p, material);
      }
      const deck = make('wood', '#bf9e78');
      for (let i = 1; i < stations.length; i++) {
        const p = [station(i - 1, 6, 1), station(i, 6, 1), station(i, 6, -1), station(i - 1, 6, -1)];
        for (const pt of p) pt[1] -= 0.065;
        quad(g, p, deck);
      }
      for (const s of [-1, 1]) {
        pipe(
          g,
          stations.map((_, i) => station(i, 6, s)),
          0.04,
          band,
          36,
          7,
        );
        pipe(
          g,
          stations.map((_, i) => station(i, 4, s)),
          0.017,
          body,
          32,
          5,
        );
      }
    }
    function quad(parent, p, material, repeat) {
      const geo = new T.BufferGeometry();
      geo.setAttribute('position', new T.Float32BufferAttribute(p.flat(), 3));
      geo.setAttribute('uv', new T.Float32BufferAttribute([0, 0, repeat || 1, 0, repeat || 1, 1, 0, 1], 2));
      geo.setIndex([0, 1, 3, 1, 2, 3]);
      geo.computeVertexNormals();
      return mesh(parent, geo, material);
    }
    function label(parent, text, x, y, z, width, height, ink, side) {
      const canvas = document.createElement('canvas');
      canvas.width = 512;
      canvas.height = 100;
      const c = canvas.getContext('2d');
      c.fillStyle = ink;
      c.font = '600 61px "Hiragino Kaku Gothic ProN", "Yu Gothic", sans-serif';
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.fillText(text, 256, 52, 480);
      const t = new T.CanvasTexture(canvas);
      t.colorSpace = T.SRGBColorSpace;
      const material = new T.MeshStandardMaterial({
        map: t,
        transparent: true,
        alphaTest: 0.16,
        depthWrite: false,
        roughness: 0.9,
      });
      const m = mesh(parent, new T.PlaneGeometry(width, height), material, x, y, z, false);
      if (side === -1) m.rotation.y = Math.PI;
    }
    function ringBuoy(parent, x, y, z, r) {
      torus(parent, x, y, z, r, r * 0.235, orange);
      for (let i = 0; i < 4; i++) {
        const a = (i * Math.PI) / 2 + 0.55;
        const g = cached('ringband' + r, () => new T.TorusGeometry(r, r * 0.249, 7, 4, 0.33));
        mesh(parent, g, white, x, y, z).rotation.z = a;
      }
    }
    function crateFish(parent, x, y, z, w, h, d, color) {
      box(parent, x, y + h / 2, z, w, h, d, color);
      for (const s of [-1, 1]) {
        box(parent, x + s * (w / 2 - 0.017), y + h * 0.97, z, 0.04, 0.065, d + 0.045, color, 0.01);
        box(parent, x, y + h * 0.97, z + s * (d / 2 - 0.011), w + 0.045, 0.065, 0.045, color, 0.01);
      }
      box(parent, x, y + h + 0.006, z, w * 0.82, 0.023, d * 0.73, make('plain', '#798b82'), 0.008);
    }
    function boat(spec) {
      const g = new T.Group();
      const { L, W, H, kind } = spec,
        cap = make('metal', spec.cabin),
        body = make('metal', spec.body),
        trim = make('metal', spec.trim);
      const boot = make('metal', spec.boot);
      buildHull(g, L, W, H, body, boot, trim);
      const deckY = H * 0.74;
      const cx = kind === 2 ? 0.12 * L : 0.055 * L,
        cw = W * (kind === 2 ? 0.65 : 0.72),
        cl = L * (kind === 2 ? 0.3 : 0.285),
        cabinBase = deckY - 0.025;
      const tall = kind === 2 ? 1.03 : 1.34,
        windowHeight = tall * 0.46,
        sill = cabinBase + tall * 0.46;
      const roofY = cabinBase + tall;
      box(g, cx, cabinBase + tall / 2, 0, cl, tall, cw, cap, 0.069);
      box(g, cx, sill - 0.045, 0, cl + 0.055, 0.072, cw + 0.053, trim, 0.016);
      for (const side of [-1, 1]) {
        for (let i = 0; i < 3; i++) {
          const ww = cl * 0.247,
            xx = cx + cl * (i - 1) * 0.288;
          box(
            g,
            xx,
            sill + windowHeight * 0.49,
            side * (cw / 2 + 0.006),
            ww + 0.044,
            windowHeight + 0.047,
            0.034,
            iron,
            0.021,
          );
          box(
            g,
            xx,
            sill + windowHeight * 0.49,
            side * (cw / 2 + 0.026),
            ww,
            windowHeight,
            0.018,
            i === 1 ? paleGlass : glass,
            0.019,
          );
        }
        const aft = cx - cl / 2 - 0.06,
          sideZ = side * (cw / 2 - 0.08);
        beam(g, [aft, cabinBase + 0.11, sideZ], [aft, roofY - 0.05, sideZ], 0.024, white, 7);
        beam(
          g,
          [cx - cl * 0.41, roofY + 0.1, side * (cw * 0.37)],
          [cx + cl * 0.4, roofY + 0.1, side * (cw * 0.37)],
          0.022,
          zinc,
        );
        // Reliably visible vessel numbers are painted on the cabin apron.
        label(
          g,
          spec.name,
          cx,
          cabinBase + tall * 0.23,
          side * (cw / 2 + 0.014),
          cl * 0.76,
          tall * 0.27,
          '#34585c',
          side,
        );
      }
      for (const s of [-1, 1]) {
        const width = cw * 0.37;
        box(
          g,
          cx + cl / 2 + 0.005,
          sill + windowHeight * 0.49,
          s * cw * 0.213,
          0.036,
          windowHeight + 0.056,
          width + 0.06,
          iron,
          0.018,
        );
        box(
          g,
          cx + cl / 2 + 0.028,
          sill + windowHeight * 0.49,
          s * cw * 0.213,
          0.018,
          windowHeight,
          width,
          paleGlass,
          0.016,
        );
      }
      box(g, cx, roofY + 0.004, 0, cl + 0.21, 0.105, cw + 0.23, trim, 0.035);
      box(g, cx, roofY + 0.073, 0, cl + 0.17, 0.063, cw + 0.19, cap, 0.022);
      const mast = cx - cl * 0.43,
        mastTop = roofY + (kind === 1 ? 2.85 : 2.22);
      beam(g, [mast, roofY, 0], [mast, mastTop, 0], 0.049, white, 10);
      beam(g, [mast, mastTop - 0.65, -cw * 0.36], [mast, mastTop - 0.65, cw * 0.36], 0.035, white);
      const flagX = mast,
        flagY = mastTop - 0.09,
        flagZ = 0.015;
      const flagMat = make('plain', spec.flag, { side: T.DoubleSide });
      const flag = new T.PlaneGeometry(0.66, 0.33, 10, 3);
      const fabric = flag.attributes.position;
      // Keep the hoist fixed. A wave travels from the mast to the free seam.
      ctx.updates.push((t) => {
        for (let i = 0; i < fabric.count; i++) {
          const u = (i % 11) / 10,
            v = Math.floor(i / 11) / 3;
          const a = 5.1 * t - u * 8.5 + 0.41 * v;
          fabric.setXYZ(
            i,
            -u * 0.63,
            -0.32 * v + u * (0.037 * Math.sin(a) - 0.027),
            0.094 * u * Math.cos(a) + u * 0.049,
          );
        }
        fabric.needsUpdate = true;
        flag.computeVertexNormals();
      });
      const aerialX = cx + cl * 0.23;
      beam(g, [aerialX, roofY, 0], [aerialX + 0.12, roofY + 1.53, 0], 0.012, iron, 5);
      const lamp = make('plain', '#efc990', { emissive: 0xd89144, emissiveIntensity: 0.35 });
      cylinder(g, mast, mastTop + 0.036, 0, 0.067, 0.068, 0.125, lamp, 10);
      for (const side of [-1, 1]) {
        const z = side * W * 0.41;
        sag(g, [mast, mastTop - 0.27, 0], [-L * 0.37, deckY + 0.26, z], 0.07, 0.012, tar);
        sag(g, [mast, mastTop - 0.4, 0], [L * 0.34, deckY + 0.55, side * W * 0.25], 0.04, 0.011, tar);
        // Curved bow railing rises with the hull.
        const railPts = [
          [0.215, 0.86],
          [0.33, 0.68],
          [0.422, 0.44],
          [0.482, 0.16],
        ].map(([u, w]) => [L * u, deckY + 0.36 + u * u * 1.4, side * W * 0.5 * w]);
        for (const pt of railPts) beam(g, [pt[0], pt[1] - 0.36, pt[2]], pt, 0.019, zinc);
        pipe(g, railPts, 0.021, white, 16, 6);
        for (const u of [-0.34, -0.15, 0.16]) {
          const z = W * 0.5 * (u === -0.34 ? 0.96 : 1);
          const f = torus(g, u * L, deckY - 0.22, side * (z + 0.04), 0.17, 0.052, tire);
          f.rotation.z = u;
          sag(
            g,
            [u * L - 0.07, deckY + 0.043, side * z],
            [u * L, deckY - 0.065, side * (z + 0.05)],
            0.013,
            0.014,
            hemp,
          );
        }
      }
      // Aft bollards, deck machinery and net hauler distinguish the working boats.
      for (const s of [-1, 1]) cleat(g, -L * 0.396, deckY + 0.008, s * W * 0.299);
      const rear = -L * 0.29;
      if (kind !== 2) {
        box(g, rear, deckY + 0.125, 0, 0.71, 0.25, 0.88, cap);
        cylinder(g, rear, deckY + 0.53, 0, 0.3, 0.3, 0.67, coolGreen, 18).rotation.x = Math.PI / 2;
        for (const flip of [-1, 1])
          cylinder(g, rear, deckY + 0.53, flip * 0.34, 0.352, 0.352, 0.059, trim, 18).rotation.x =
            Math.PI / 2;
        for (let i = -3; i <= 3; i++) torus(g, rear, deckY + 0.53, i * 0.073, 0.3, 0.018, hemp);
        const boom = rear - 0.49;
        for (const s of [-1, 1])
          beam(g, [boom - 0.12, deckY, s * 0.38], [boom + 0.06, deckY + 1.54, s * 0.43], 0.048, trim);
        beam(g, [boom + 0.06, deckY + 1.54, -0.43], [boom + 0.06, deckY + 1.54, 0.43], 0.051, trim);
        beam(g, [boom + 0.04, deckY + 1.46, 0], [boom - 0.84, deckY + 1.95, 0], 0.043, white);
        sag(g, [boom - 0.84, deckY + 1.95, 0], [boom - 0.77, deckY + 0.83, 0], 0.09, 0.014, tar);
      } else {
        crateFish(g, rear, deckY, -0.24, 0.7, 0.29, 0.48, coolGreen);
        crateFish(g, rear + 0.28, deckY, 0.3, 0.64, 0.24, 0.42, white);
      }
      ringBuoy(g, cx - cl * 0.32, cabinBase + 0.4, cw / 2 + 0.09, 0.21);
      const ex = cx - 0.26 * cl;
      cylinder(g, ex, roofY + 0.28, -cw * 0.26, 0.067, 0.078, 0.53, iron, 10);
      cylinder(g, ex, roofY + 0.56, -cw * 0.26, 0.075, 0.075, 0.06, tar, 10);
      if (kind === 1) {
        cylinder(g, cx + 0.22 * cl, roofY + 0.19, 0.04, 0.16, 0.21, 0.22, white, 16);
        box(g, cx + 0.22 * cl, roofY + 0.34, 0.04, 0.23, 0.09, 0.93, white);
      }
      // Two small running lights and a string of cork floats on the trawler.
      for (const side of [-1, 1]) {
        const col = side > 0 ? 0x0f906d : 0xe32e19;
        cylinder(
          g,
          cx + cl * 0.34,
          roofY + 0.173,
          side * cw * 0.46,
          0.055,
          0.071,
          0.132,
          make('plain', col, { emissive: col }),
          9,
        );
        for (let i = 0; i < 6; i++)
          sphere(
            g,
            -L * 0.31 + i * 0.178,
            deckY + 0.04,
            side * (W * 0.45),
            0.08,
            0.081,
            0.079,
            i % 2 ? orange : white,
          );
      }
      ctx.batch(g);
      ctx.scene.add(g);
      mesh(g, flag, flagMat, flagX, flagY, flagZ, false);
      g.position.set(spec.x, 0, spec.z);
      g.rotation.y = spec.yaw;
      const phase = random() * TAU,
        depart = spec.depart;
      ctx.updates.push(function (t) {
        if (depart) {
          // Follow a closed channel, including the distant return leg offshore.
          const theta = 0.595 + 0.011 * t;
          g.position.x = 72 - 56 * Math.cos(theta);
          g.position.z = -13.5 + 13.5 * Math.sin(theta);
          g.rotation.y = -Math.atan2(13.5 * Math.cos(theta), 56 * Math.sin(theta));
        }
        const { x, z } = g.position;
        const dx = Math.cos(g.rotation.y) * L * 0.36,
          dz = -Math.sin(g.rotation.y) * L * 0.36;
        const bow = Harbor.swell(x + dx, z + dz, t),
          stern = Harbor.swell(x - dx, z - dz, t);
        g.position.y = 0.5 * (bow + stern);
        g.rotation.order = 'YXZ';
        g.rotation.x = 0.022 * Math.sin(t * 0.72 + phase);
        g.rotation.z = Math.atan2(bow - stern, L * 0.72);
      });
      return g;
    }
    boat({
      x: -4.4,
      z: 5.34,
      L: 8.7,
      W: 2.64,
      H: 1.07,
      yaw: -0.045,
      kind: 0,
      body: '#078594',
      boot: '#ac3824',
      trim: '#eec36c',
      cabin: '#fff1cb',
      flag: '#f43b1d',
      name: '潮 見 丸',
    });
    boat({
      x: 1.5,
      z: 19.1,
      L: 9.85,
      W: 3.1,
      H: 1.16,
      yaw: Math.PI - 0.075,
      kind: 1,
      body: '#1f5272',
      boot: '#c35321',
      trim: '#ffd288',
      cabin: '#e6ebe5',
      flag: '#ff4826',
      name: '千 鳥 丸',
    });
    boat({
      x: -13.35,
      z: 10.76,
      L: 6.6,
      W: 2.18,
      H: 0.89,
      yaw: 0.08,
      kind: 2,
      body: '#c84224',
      boot: '#505e58',
      trim: '#ffe295',
      cabin: '#f2ddbc',
      flag: '#239390',
      name: '第 八 旭 丸',
    });
    ctx.outgoing = boat({
      x: 26,
      z: -6,
      L: 7.82,
      W: 2.46,
      H: 1.04,
      yaw: -0.32,
      kind: 0,
      depart: true,
      body: '#155370',
      boot: '#9b4027',
      trim: '#f9ac4e',
      cabin: '#fff7e3',
      flag: '#ff3f17',
      name: '朝 凪 丸',
    });

    for (const a of [
      [
        [-7.83, 1.09, 4.13],
        [-8.95, 1.94, 1.83],
      ],
      [
        [-0.75, 1.25, 4.32],
        [1.81, 1.94, 1.83],
      ],
      [
        [-15.9, 0.88, 11.66],
        [-16.73, 2.03, 13.32],
      ],
      [
        [-10.9, 0.98, 11.76],
        [-11.12, 2.05, 13.3],
      ],
      [
        [-2.38, 1.14, 20.43],
        [-5.5, 2.02, 22.04],
      ],
      [
        [5.33, 1.09, 20.52],
        [8.4, 2.0, 21.98],
      ],
    ])
      sag(staticWorld, a[0], a[1], 0.4, 0.034, hemp);

    function buoy(x, z, color, phase) {
      const g = new T.Group();
      cylinder(g, 0, -0.08, 0, 0.44, 0.28, 0.4, color, 24);
      cylinder(g, 0, 0.21, 0, 0.29, 0.44, 0.2, color, 24);
      cylinder(g, 0, 0.42, 0, 0.145, 0.28, 0.22, color, 20);
      cylinder(g, 0, 0.62, 0, 0.08, 0.14, 0.22, white, 16);
      cylinder(g, 0, 0.917, 0, 0.054, 0.072, 0.4, color, 12);
      torus(g, 0, 1.13, 0, 0.083, 0.018, iron);
      const streak = make('metal', '#776b57');
      cylinder(g, 0, 0.008, 0, 0.444, 0.444, 0.035, streak, 24);
      ctx.batch(g);
      ctx.scene.add(g);
      g.position.set(x, 0, z);
      ctx.updates.push(function (t) {
        g.position.y = Harbor.swell(x, z, t);
        g.rotation.z = 0.054 * Math.sin(t * 0.72 + phase * 2);
        g.rotation.x = 0.037 * Math.sin(t * 0.78 + phase);
      });
    }
    buoy(12.5, -11.8, signalRed, 1.4);
    buoy(22.0, 3.8, coolGreen, 4.3);

    function warehouse(x, z, w, d, h, wall, roof) {
      const base = 1.75;
      box(staticWorld, x, base + h * 0.5, z, w, h, d, wall, 0.035);
      const rise = d * 0.23,
        edge = base + h;
      for (const s of [-1, 1]) {
        const len = Math.hypot(d * 0.5 + 0.33, rise + 0.15);
        const r = box(
          staticWorld,
          x,
          edge + rise * 0.49,
          z + s * d * 0.244,
          w + 0.65,
          0.13,
          len,
          roof,
          0.025,
        );
        r.rotation.x = s * Math.atan2(rise, d / 2);
      }
      const gableMat = wall;
      for (const s of [-1, 1]) {
        const xx = x + s * (w / 2 + 0.012);
        const p = [
          [xx, edge, z - d / 2],
          [xx, edge, z + d / 2],
          [xx, edge + rise, z],
          [xx, edge + rise, z],
        ];
        if (s > 0) p.reverse();
        quad(staticWorld, p, gableMat);
      }
      beam(
        staticWorld,
        [x - w * 0.5 - 0.27, edge + rise + 0.058, z],
        [x + w * 0.5 + 0.27, edge + rise + 0.058, z],
        0.045,
        roof,
      );
      const fz = z - d / 2 - 0.029;
      const doorWidth = w * 0.36,
        doorHeight = h * 0.75,
        doorX = x - w * 0.12;
      box(
        staticWorld,
        doorX,
        base + doorHeight / 2,
        fz,
        doorWidth,
        doorHeight,
        0.065,
        make('metal', '#72908a'),
      );
      for (let i = 1; i < 12; i++)
        box(
          staticWorld,
          doorX,
          base + (doorHeight * i) / 12,
          fz - 0.04,
          doorWidth - 0.04,
          0.018,
          0.018,
          iron,
          0.005,
        );
      box(staticWorld, doorX, base + doorHeight + 0.081, fz - 0.016, doorWidth + 0.17, 0.155, 0.17, wall);
      const frame = make('wood', '#9f957d'),
        batten = make('wood', '#827b64');
      const wooden = w < 8,
        winWidth = wooden ? 1.24 : 1.5,
        winHeight = wooden ? 0.83 : 0.94;
      for (const s of [-1, 1]) {
        const wx = x + s * w * 0.364,
          wy = base + h * 0.57;
        box(staticWorld, wx, wy, fz, winWidth + 0.17, winHeight + 0.16, 0.1, frame);
        box(staticWorld, wx, wy, fz - 0.058, winWidth, winHeight, 0.047, glass);
        for (const u of [-0.25, 0.25]) {
          box(
            staticWorld,
            wx + winWidth * u,
            wy + winHeight * 0.247,
            fz - 0.092,
            winWidth * 0.463,
            winHeight * 0.441,
            0.013,
            paleGlass,
            0.006,
          );
        }
        box(staticWorld, wx, wy, fz - 0.101, 0.047, winHeight, 0.043, white, 0.007);
        box(staticWorld, wx, wy - 0.01, fz - 0.101, winWidth, 0.047, 0.041, white, 0.006);
        box(
          staticWorld,
          wx,
          wy - winHeight * 0.5 - 0.045,
          fz - 0.12,
          winWidth + 0.22,
          0.1,
          0.23,
          batten,
          0.012,
        );
        box(
          staticWorld,
          wx,
          wy + winHeight * 0.5 + 0.083,
          fz - 0.12,
          winWidth + 0.27,
          0.055,
          0.31,
          zinc,
          0.012,
        ).rotation.x = -0.13;
      }
      // Threshold, boarding and a little sag in the rain gutters reveal the building's age.
      box(staticWorld, x, base + 0.153, fz - 0.01, w - 0.13, 0.31, 0.07, wooden ? batten : stoneDark);
      for (const s of [-1, 1]) {
        box(
          staticWorld,
          doorX + s * (doorWidth / 2 + 0.051),
          base + doorHeight * 0.51,
          fz - 0.078,
          0.105,
          doorHeight * 1.02,
          0.095,
          batten,
        );
        box(staticWorld, x + s * (w / 2 - 0.11), base + h * 0.5, fz - 0.045, 0.16, h, 0.105, frame);
      }
      const bracketWood = make('wood', '#927b5e'),
        drip = make('metal', '#82908b');
      const rafterCount = Math.max(5, Math.round(w / 0.81));
      for (let i = 0; i < rafterCount; i++) {
        const bx = x + (i / (rafterCount - 1) - 0.5) * (w - 0.24);
        box(staticWorld, bx, edge - 0.05, fz - 0.12, 0.09, 0.13, 0.47, bracketWood, 0.012).rotation.x = -0.2;
      }
      pipe(
        staticWorld,
        [
          [x - w / 2 - 0.2, edge - 0.04, fz - 0.31],
          [x + 0.1, edge - 0.09, fz - 0.31],
          [x + w / 2 + 0.2, edge - 0.1, fz - 0.31],
        ],
        0.054,
        drip,
        12,
        8,
      );
      box(staticWorld, x, edge - 0.13, fz - 0.05, w + 0.03, 0.124, 0.122, bracketWood);
      const awningWidth = doorWidth + 0.57,
        awningY = base + doorHeight + 0.29;
      box(
        staticWorld,
        doorX,
        awningY,
        fz - 0.43,
        awningWidth,
        0.076,
        0.94,
        wooden ? make('roof', '#9e826c') : make('roof', '#748d86'),
      ).rotation.x = -0.15;
      for (const side of [-1, 1]) {
        const xx = doorX + side * (awningWidth / 2 - 0.17);
        beam(staticWorld, [xx, awningY - 0.48, fz - 0.045], [xx, awningY - 0.1, fz - 0.77], 0.039, batten);
        box(staticWorld, xx, awningY - 0.115, fz - 0.44, 0.076, 0.1, 0.81, bracketWood, 0.011);
      }
      // A louvred vent breaks up the gable. Pipework and a shut-off box serve the ice room.
      const ventX = x + w * 0.22,
        ventY = base + h * 0.81;
      box(staticWorld, ventX, ventY, fz - 0.064, 0.67, 0.35, 0.105, iron);
      for (let i = 0; i < 4; i++)
        box(
          staticWorld,
          ventX,
          ventY - 0.11 + i * 0.074,
          fz - 0.137,
          0.65,
          0.046,
          0.085,
          drip,
          0.007,
        ).rotation.x = -0.23;
      const serviceX = x + w * 0.472;
      box(staticWorld, serviceX, base + 1.07, fz - 0.075, 0.36, 0.51, 0.145, drip);
      box(staticWorld, serviceX, base + 1.07, fz - 0.16, 0.305, 0.445, 0.029, zinc);
      pipe(
        staticWorld,
        [
          [serviceX, base + 1.32, fz - 0.098],
          [serviceX, edge - 0.34, fz - 0.098],
          [serviceX - 0.13, edge - 0.24, fz - 0.098],
          [ventX, edge - 0.24, fz - 0.098],
        ],
        0.018,
        iron,
        14,
        6,
      );
      const chimneyX = x + w * (wooden ? -0.32 : 0.33);
      cylinder(staticWorld, chimneyX, edge + rise + 0.22, z, 0.091, 0.104, 0.53, iron, 10);
      cylinder(staticWorld, chimneyX, edge + rise + 0.52, z, 0.061, 0.16, 0.086, drip, 10);
      // Gooseneck exterior lamp and its amber enamel shade.
      const lx = doorX - doorWidth * 0.5 - 0.29;
      pipe(
        staticWorld,
        [
          [lx, base + doorHeight + 0.21, fz],
          [lx, base + doorHeight + 0.39, fz - 0.14],
          [lx, base + doorHeight + 0.37, fz - 0.32],
          [lx, base + doorHeight + 0.25, fz - 0.36],
        ],
        0.022,
        iron,
        12,
        6,
      );
      cylinder(staticWorld, lx, base + doorHeight + 0.19, fz - 0.36, 0.065, 0.18, 0.1, iron);
      sphere(
        staticWorld,
        lx,
        base + doorHeight + 0.139,
        fz - 0.36,
        0.092,
        0.047,
        0.092,
        make('plain', '#efcf88', { emissive: 0xffbc63, emissiveIntensity: 0.45 }),
      );
      for (const s of [-1, 1]) {
        pipe(
          staticWorld,
          [
            [x + s * (w / 2 - 0.21), edge - 0.06, fz - 0.1],
            [x + s * (w / 2 - 0.21), edge - 0.14, fz - 0.19],
            [x + s * (w / 2 - 0.21), base + 0.24, fz - 0.19],
          ],
          0.048,
          zinc,
          10,
          8,
        );
      }
    }
    const shedWall = make('plaster', '#c3baa1'),
      roofMetal = make('roof', '#346074');
    warehouse(-6.6, 28.03, 10.9, 6.19, 3.31, shedWall, roofMetal);
    warehouse(4.04, 28.76, 7.39, 4.8, 2.92, make('wood', '#a68d72'), make('roof', '#9e442e'));
    box(staticWorld, -7.65, 4.72, 24.87, 2.69, 0.35, 0.1, make('metal', '#dfd0ac'));
    label(staticWorld, '朝 潮 漁 協', -7.65, 4.72, 24.809, 2.58, 0.33, '#526863', -1);

    const binBlue = make('metal', '#79999b');
    crateFish(staticWorld, -3.55, 1.75, 24.12, 0.87, 0.39, 0.58, binBlue);
    crateFish(staticWorld, -3.56, 2.14, 24.15, 0.84, 0.34, 0.56, white);
    crateFish(staticWorld, -2.62, 1.75, 24.1, 0.84, 0.39, 0.58, white);
    function dryingNet(x, z) {
      for (const dx of [-2.83, 0, 2.83]) {
        beam(staticWorld, [x + dx, 1.73, z - 0.18], [x + dx, 4.76, z], 0.068, pileWood, 9);
        beam(staticWorld, [x + dx, 1.75, z + 0.82], [x + dx, 4.45, z], 0.047, pileWood, 8);
      }
      beam(staticWorld, [x - 3.12, 4.52, z], [x + 3.12, 4.52, z], 0.067, timber, 9);
      const twine = make('plain', '#76877c');
      function part(u, t) {
        const yy =
          4.36 - 0.25 * Math.sin(u * 2 * Math.PI) ** 2 - t * (1.46 + 0.46 * Math.sin(u * 7.51 + 0.5) ** 2);
        return [
          x + (u - 0.5) * 5.45 + 0.062 * t * Math.sin(7 * u),
          yy,
          z + 0.1 + 0.095 * t + 0.075 * Math.sin(u * 23 + t * 1.23) * t,
        ];
      }
      for (let n = 0; n <= 33; n++) {
        const p = [];
        for (let j = 0; j <= 7; j++) p.push(part(n / 33, j / 7));
        pipe(staticWorld, p, 0.012, twine, 9, 4);
      }
      for (let j = 0; j <= 8; j++) {
        const p = [];
        for (let n = 0; n <= 20; n++) p.push(part(n / 20, j / 8));
        pipe(staticWorld, p, j === 0 ? 0.022 : 0.011, twine, 24, 4);
      }
      for (let n = 0; n < 15; n++) {
        const pt = part(n / 14, 0);
        sphere(
          staticWorld,
          pt[0],
          pt[1] + 0.036,
          pt[2],
          0.078,
          0.056,
          0.048,
          n % 4 === 0 ? orange : ropeLight,
        );
      }
    }
    dryingNet(-15.9, 23.91);
    for (let i = 0; i < 7; i++) {
      const x = 2.8 + (i % 4) * 1.12,
        z = 23.52 + Math.floor(i / 4) * 0.81;
      crate(staticWorld, x, 1.75, z, 0.94, 0.55, 0.7, i % 3 === 0 ? timber : oldWood);
      if (i === 2 || i === 5) crate(staticWorld, x + 0.035, 2.3, z, 0.93, 0.49, 0.68, timber);
    }
    for (let i = 0; i < 12; i++) {
      const x = -14.1 + (i % 5) * 0.41,
        z = 22.74 + Math.floor(i / 5) * 0.37;
      sphere(
        staticWorld,
        x,
        1.94 + between(-0.02, 0.05),
        z,
        0.222,
        0.206,
        0.208,
        i % 3 === 0 ? orange : i % 3 === 1 ? white : coolGreen,
      );
    }

    // Short protection arm at the southern mouth, leaving the dawn horizon open eastward.
    function tetrapod(parent, x, z, angle) {
      const group = new T.Group(),
        center = v(0, 0.41, 0);
      const directions = [v(0.91, -0.34, 0), v(-0.455, -0.34, 0.79), v(-0.455, -0.34, -0.79), v(0, 1, 0)];
      directions.forEach(function (dir) {
        const tip = center.clone().addScaledVector(dir, 0.91);
        const stem = cylinder(group, 0, 0, 0, 0.157, 0.31, 0.92, stoneDark, 7);
        stem.position.copy(center).lerp(tip, 0.5);
        stem.quaternion.setFromUnitVectors(up, dir.normalize());
      });
      group.position.set(x, -0.12, z);
      group.rotation.set(between(-0.5, 0.5), angle, between(-0.45, 0.45));
      parent.add(group);
    }
    const arm = new T.Group();
    box(arm, 0, 0.05, 0, 13.4, 1.41, 2.0, stoneDark, 0.11);
    box(arm, 0, 0.72, 0, 13.48, 0.25, 2.12, stone, 0.045);
    for (let i = 0; i < 24; i++)
      tetrapod(
        arm,
        -6.05 + (i % 12) * 1.09 + between(-0.16, 0.16),
        1.5 + Math.floor(i / 12) * 0.64,
        between(0, TAU),
      );
    arm.position.set(16.49, 0, 25.08);
    arm.rotation.y = -0.26;
    staticWorld.add(arm);
    ctx.batch(staticWorld);
    ctx.scene.add(staticWorld);
  };
})();
