(function () {
  'use strict';

  const H = (window.Harbor = window.Harbor || {});
  const tau = Math.PI * 2;

  const atmosphere = H.atmosphere;
  function oceanGeometry() {
    const points = [0, 0, 0],
      indices = [];
    const sectors = 144,
      rings = 104,
      endRadius = 3100;
    for (let j = 1; j <= rings; j++) {
      const radius = 1.2 * (Math.exp((Math.log(1 + endRadius / 1.2) * j) / rings) - 1);
      for (let i = 0; i < sectors; i++) {
        const a = (tau * i) / sectors;
        points.push(radius * Math.cos(a), 0, radius * Math.sin(a));
        const here = 1 + (j - 1) * sectors + i;
        const next = 1 + (j - 1) * sectors + ((i + 1) % sectors);
        if (j === 1) indices.push(0, next, here);
        else indices.push(here - sectors, next, here, here - sectors, next - sectors, next);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
    g.setIndex(indices);
    return g;
  }

  const waterVertex = `
    uniform mat4 reflector;
    uniform float seconds;
    varying vec3 place;
    varying vec4 imageCoord;
    void main() {
      vec2 q = position.xz;
      float a = q.x * .31 + q.y * .52 + seconds * .72;
      float b = q.x * .52 - q.y * .18 + seconds * .67;
      float c = q.x * .87 + q.y * .33 - seconds * .9 + sin(b * .39);
      float height = sin(a) * .062 + sin(b) * .041 + sin(c) * .021;
      place = vec3(q.x,height,q.y);
      imageCoord = reflector * vec4(place,1.);
      gl_Position = projectionMatrix * viewMatrix * vec4(place,1.);
    }
  `;

  const waterFragment =
    atmosphere +
    `
    uniform sampler2D reflectionMap;
    uniform vec4 rocks[16], vessel;
    uniform vec2 capeOffset;
    uniform int rockCount;
    varying vec3 place;
    varying vec4 imageCoord;
    void main() {
      vec2 q = place.xz;
      vec3 eye = cameraPosition - place;
      float range = length(eye);
      vec3 v = eye / max(.0001,range);
      float a = q.x * .31 + q.y * .52 + seconds * .72;
      float b = q.x * .52 - q.y * .18 + seconds * .67;
      float c = q.x * .87 + q.y * .33 - seconds * .9 + sin(b*.39);
      vec2 slope = .062 * vec2(.31,.52) * cos(a) + .041 * vec2(.52,-.18) * cos(b)
                 + .021 * (vec2(.87,.33) + .39*cos(b*.39)*vec2(.52,-.18)) * cos(c);
      // Swells, capillary wave trains and oblique cross-ripples.
      vec2 wind=vec2(seconds*.006,-seconds*.0037);
      vec2 curl=texture2D(weather,q*.027+wind).gb-.5;
      vec2 polar=mat2(.81,.59,-.59,.81)*q;
      float wave=sin(dot(q,vec2(2.8,-2.3))+seconds*1.09+curl.x*9.+sin(q.x*.67+q.y*2.8+seconds)*1.7);
      wave=mix(wave,2.*curl.y,smoothstep(28.,73.,range));
      slope+=(vec2(.021,-.018)*wave+curl*.212)*exp(-range*.004);
      vec2 ripple=texture2D(weather,polar*vec2(.089,.237)+wind*2.6+curl*.058).gb-.5;
      vec2 grain=texture2D(weather,q*vec2(.41,.65)-wind*3.+.072*ripple).gb-.5;
      slope+=(ripple*.168+grain*.091)*exp(-range*.009);
      vec3 n=normalize(vec3(-slope.x,1.,-slope.y));
      vec3 r=reflect(-v,n);
      float grazing=1.-clamp(dot(v,n),0.,1.);
      float fresnel=.12+.43*pow(grazing,3.5);
      float sandBed=exp(-max(0.,q.x+21.)*.17);
      float bed=texture2D(weather,q*.019+curl*.13).r;
      float shoal=clamp(sandBed*.63+.44*bed+exp(-range*.03)*.53,0.,1.);
      vec3 body=mix(vec3(.004,.041,.113),vec3(.008,.207,.25),shoal*shoal);
      // Darker water beneath the deck and at the feet of the timber piles.
      float wharf=1.-smoothstep(1.9,3.8,abs(q.y)+.16*wave);
      body*=1.-.56*wharf*(1.-smoothstep(6.,8.,q.x));
      vec3 reflected=skyLight(normalize(vec3(r.x,max(.014,r.y),r.z)));
      vec2 uv=imageCoord.xy/imageCoord.w;
      vec2 distort=vec2(slope.x*.51+slope.y*.62,slope.y*.86-slope.x*.42);
      uv+=distort*(.095+.54/max(5.,range))*exp(-range*.0068);
      float safe=smoothstep(.001,.036,min(min(uv.x,1.-uv.x),min(uv.y,1.-uv.y)));
      if(imageCoord.w>0.)reflected=mix(reflected,texture2D(reflectionMap,clamp(uv,.001,.999)).rgb,safe);
      vec3 col=mix(body,reflected*vec3(.64,.79,1.05),fresnel);
      float crest=smoothstep(.14,.48,ripple.y*.6+grain.x*.37+curl.y*.42);
      col+=vec3(.058,.111,.122)*crest*exp(-range*.036);
      float spec=max(dot(r,sunDir),0.);
      float east=max(0.,dot(normalize(-v.xz),normalize(sunDir.xz)));
      col+=vec3(.19,.061,.015)*pow(spec,49.);
      col+=vec3(.44,.142,.038)*pow(spec,245.);
      col+=vec3(5.5,3.4,1.27)*pow(spec,2280.);
      // Filter distant glitter in angular space. Ripples get shorter and
      // narrower towards the horizon without forming straight radial bands.
      vec2 st=vec2(dot(v.xz,vec2(sunDir.z,-sunDir.x)),v.y);
      vec2 uvG=st*vec2(3.2,14.5)+vec2(.006,-.21)*seconds;
      float facet=texture2D(weather,uvG+.037*ripple+.027*curl).r;
      float glitter=smoothstep(.589,.713,facet+grain.x*.13+curl.x*.071);
      col+=vec3(5.,2.63,1.06)*pow(east,170.)*glitter*smoothstep(.43,.92,grazing);
      // The moving wake is advected in the boat's own tangent frame.
      vec2 boat=q-vessel.xy;
      float aft=-dot(boat,vessel.zw);
      float side=abs(dot(boat,vec2(-vessel.w,vessel.z)));
      col*=.53+.47*smoothstep(.72,1.6,length(vec2(side*.67,aft*.225)));
      float wake=1.-smoothstep(.04,.72,abs(side-.26*aft-.28+curl.x*.7));
      wake+=.78*exp(-side*side*.44);
      wake*=smoothstep(.2,4.,aft)*(1.-smoothstep(4.,17.,aft))*smoothstep(.23,.82,bed+ripple.y);
      col=mix(col,vec3(.62,.77,.78),wake*.58);
      // A moving lace edge around the actual stones at their waterline.
      if (q.x < 42. && q.y > -85. && q.y < 90.) {
        vec2 head = (q-capeOffset-vec2(-4.,-48.))/vec2(38.,12.8);
        float azimuth = atan(head.y,head.x);
        float radius = .98*(1.+.075*sin(3.*azimuth+.7)+.043*cos(7.*azimuth-.9)+.026*sin(12.*azimuth));
        float edge = (length(head)-radius)*12.8;
        float west = -24.+2.2*sin(q.y*.077+.55)+1.1*sin(q.y*.215);
        edge = min(edge,q.x-west);
        for (int i=0; i<16; i++) {
          if (i>=rockCount) break;
          vec4 stone=rocks[i];
          float k=length((q-stone.xy)/stone.zw)-1.;
          edge=min(edge,k*min(stone.z,stone.w));
        }
        float tear = texture2D(weather,q*.105 + vec2(seconds*.012,seconds*.008)).r;
        float wash = .28 + .29*sin(seconds*1.62 + q.x*.135 + q.y*.2);
        float d=edge+(tear-.50)*2.7+.53*grain.y-wash;
        float lace = smoothstep(.60,.85,.4*wave+tear+.43*ripple.x)*exp(-abs(d-1.)*.68);
        float lip = exp(-abs(d)*4.0);
        float froth = smoothstep(.40,.67,tear + .11*sin(edge*6.-seconds*2.))
                    * exp(-abs(d-.62)*1.3);
        col = mix(col,vec3(.92,.94,.84),clamp(.82*lip+.86*froth+.77*lace,0.,.96));
      }
      float haze=1.-exp(-pow(range*.0028,1.6));
      col=mix(col,horizonColor(-v)*.66,haze);
      gl_FragColor=vec4(col,1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }
  `;

  function addWater(ctx, shared) {
    const { scene, camera, renderer } = ctx;
    const target = new THREE.WebGLRenderTarget(4, 4, {
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      depthBuffer: true,
      generateMipmaps: false,
    });
    target.texture.colorSpace = THREE.LinearSRGBColorSpace;
    const mirror = new THREE.PerspectiveCamera();
    const coords = new THREE.Matrix4();
    const reflectUp = new THREE.Vector3(0, 1, 0);
    const look = new THREE.Vector3();
    const clip = new THREE.Vector4(),
      farCorner = new THREE.Vector4();
    const plane = new THREE.Plane();
    const viewSize = new THREE.Vector2();
    const rocks = Array.from({ length: 16 }, () => new THREE.Vector4(0, 0, 1, 1));
    const uniforms = Object.assign({}, shared, {
      vessel: { value: new THREE.Vector4() },
      capeOffset: { value: H.cape },
      reflector: { value: coords },
      reflectionMap: { value: target.texture },
      rocks: { value: rocks },
      rockCount: { value: 0 },
    });
    const water = new THREE.Mesh(
      oceanGeometry(),
      new THREE.ShaderMaterial({
        uniforms,
        vertexShader: waterVertex,
        fragmentShader: waterFragment,
      }),
    );
    water.frustumCulled = false;
    scene.add(water);
    const lastAngle = new THREE.Quaternion();
    let last = -10,
      width = 0,
      height = 0;
    uniforms.rockCount.value = Math.min(rocks.length, ctx.foamRocks.length);
    for (let i = 0; i < uniforms.rockCount.value; i++) {
      const { x, z, rx, rz } = ctx.foamRocks[i];
      rocks[i].set(x, z, Math.max(0.2, rx), Math.max(0.2, rz));
    }
    ctx.updates.push(function (time) {
      shared.seconds.value = time;
      const { position, rotation } = ctx.outgoing;
      uniforms.vessel.value.set(position.x, position.z, Math.cos(rotation.y), -Math.sin(rotation.y));
      // The matrix travels with its image between captures. This keeps reflected
      // landmarks registered while the user drags on a slower mobile device.
      if (time - last < 0.065 && time >= last && lastAngle.angleTo(camera.quaternion) < 0.035) return;
      lastAngle.copy(camera.quaternion);
      last = time;
      renderer.getSize(viewSize);
      const scale = Math.min(0.61, 880 / Math.max(viewSize.x, viewSize.y));
      const w = Math.max(128, Math.round(viewSize.x * scale));
      const h = Math.max(96, Math.round(viewSize.y * scale));
      if (width !== w || height !== h) {
        target.setSize(w, h);
        width = w;
        height = h;
      }
      camera.updateMatrixWorld();
      camera.getWorldPosition(mirror.position);
      mirror.position.y *= -1;
      camera.getWorldDirection(look).reflect(reflectUp).add(mirror.position);
      mirror.up.set(0, 1, 0).applyQuaternion(camera.quaternion).reflect(reflectUp);
      mirror.lookAt(look);
      mirror.fov = Math.min(140, camera.fov + 7);
      mirror.aspect = camera.aspect;
      mirror.near = camera.near;
      mirror.far = camera.far;
      mirror.updateProjectionMatrix();
      mirror.updateMatrixWorld();
      coords
        .set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1)
        .multiply(mirror.projectionMatrix)
        .multiply(mirror.matrixWorldInverse);
      // Lift the near clipping plane to the water surface. Submerged hulls
      // consequently never appear in the reflection above their own waterline.
      plane.set(reflectUp, 0.12).applyMatrix4(mirror.matrixWorldInverse);
      clip.set(plane.normal.x, plane.normal.y, plane.normal.z, plane.constant);
      const m = mirror.projectionMatrix.elements;
      farCorner.set(
        (Math.sign(clip.x) + m[8]) / m[0],
        (Math.sign(clip.y) + m[9]) / m[5],
        -1,
        (1 + m[10]) / m[14],
      );
      clip.multiplyScalar(2 / clip.dot(farCorner));
      m[2] = clip.x;
      m[6] = clip.y;
      m[10] = clip.z + 1;
      m[14] = clip.w;
      const oldTarget = renderer.getRenderTarget();
      const shadows = renderer.shadowMap.autoUpdate;
      const needsShadow = renderer.shadowMap.needsUpdate;
      const xr = renderer.xr.enabled;
      water.visible = false;
      renderer.xr.enabled = false;
      renderer.shadowMap.autoUpdate = false;
      renderer.shadowMap.needsUpdate = false;
      try {
        renderer.setRenderTarget(target);
        renderer.clear();
        renderer.render(scene, mirror);
      } finally {
        renderer.setRenderTarget(oldTarget);
        renderer.shadowMap.autoUpdate = shadows;
        renderer.shadowMap.needsUpdate = needsShadow;
        renderer.xr.enabled = xr;
        water.visible = true;
      }
    });
  }

  function addSurfSpray(ctx, shared) {
    const stones = ctx.foamRocks || [];
    if (!stones.length) return;
    const starts = [],
      velocities = [],
      phases = [];
    const count = Math.min(6, stones.length);
    for (let group = 0; group < count; group++) {
      const rock = stones[Math.floor((group * stones.length) / count)];
      for (let i = 0; i < 22; i++) {
        const f = (i * 0.6180339 + group * 0.2189) % 1;
        const g = (i * 0.38197 + group * 0.76) % 1;
        const a = 0.18 + 1.23 * f;
        starts.push(rock.x + Math.cos(a) * rock.rx * 0.9, 0.085, rock.z + Math.sin(a) * rock.rz * 0.91);
        velocities.push(Math.cos(a) * (0.15 + 0.48 * g), 1.7 + 1.8 * f, Math.sin(a) * (0.26 + 0.61 * g));
        phases.push(group * 1.643 + g * 0.19, 4.1 + group * 0.37, f);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(starts, 3));
    geo.setAttribute('toss', new THREE.Float32BufferAttribute(velocities, 3));
    geo.setAttribute('phase', new THREE.Float32BufferAttribute(phases, 3));
    const spray = new THREE.Points(
      geo,
      new THREE.ShaderMaterial({
        uniforms: shared,
        transparent: true,
        depthWrite: false,
        vertexShader: `
        uniform float seconds;
        attribute vec3 toss, phase;
        varying float opacity;
        void main() {
          float t=mod(seconds+phase.x,phase.y);
          vec3 drop=position+toss*t-vec3(0.,3.6*t*t,0.);
          vec4 mv=modelViewMatrix*vec4(drop,1.);
          gl_Position=projectionMatrix*mv;
          gl_PointSize=clamp((32.+phase.z*34.)/max(1.,-mv.z),1.,4.);
          opacity=smoothstep(.01,.09,t)*(1.-smoothstep(.25,.78,t))*.58;
        }
      `,
        fragmentShader: `
        varying float opacity;
        void main(){
          float dist=length(gl_PointCoord-.5);
          gl_FragColor=vec4(.88,.94,.89,opacity*(1.-smoothstep(.13,.49,dist)));
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }
      `,
      }),
    );
    spray.frustumCulled = false;
    ctx.scene.add(spray);
  }

  // Low ribbons of salt haze sit between the distant islands and the harbor.
  function addMist(ctx, shared) {
    const vertices = [],
      uvs = [],
      starts = [];
    const ribbons = [
      [60, -76, 43, 1.5],
      [95, -43, 48, 2.0],
      [86, 25, 40, 1.3],
      [46, 71, 44, 1.4],
      [-27, 74, 35, 1.7],
      [-65, 24, 32, 1.5],
      [-38, -80, 38, 1.5],
    ];
    for (let i = 0; i < ribbons.length; ++i) {
      const [x, z, w, h] = ribbons[i],
        radius = Math.hypot(x, z);
      const crossX = -z / radius,
        crossZ = x / radius;
      for (const [u, v] of [
        [0, 0],
        [1, 0],
        [1, 1],
        [0, 0],
        [1, 1],
        [0, 1],
      ]) {
        vertices.push(x + (u - 0.5) * w * crossX, 0.09 + v * h, z + (u - 0.5) * w * crossZ);
        uvs.push(u, v);
        starts.push(i * 0.2187);
      }
    }
    const geom = new THREE.BufferGeometry();
    geom.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
    geom.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geom.setAttribute('offset', new THREE.Float32BufferAttribute(starts, 1));
    const mesh = new THREE.Mesh(
      geom,
      new THREE.ShaderMaterial({
        uniforms: shared,
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        vertexShader: `
        attribute float offset;
        varying vec2 st;
        varying float phase;
        void main(){
          st=uv; phase=offset;
          gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
        }
      `,
        fragmentShader: `
        uniform sampler2D weather;
        uniform float seconds;
        varying vec2 st;
        varying float phase;
        void main() {
          float fluff=texture2D(weather,vec2(st.x*.67+phase+seconds*.0007,st.y*.28+phase)).r;
          float taper=max(0.,sin(3.14159*st.x));
          float lift=clamp(1.-abs(st.y-.33-fluff*.2)*2.4,0.,1.);
          float alpha=pow(taper,1.5)*lift*lift*smoothstep(.29,.67,fluff)*.13;
          gl_FragColor=vec4(1.02,.92,.82,alpha);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }
      `,
      }),
    );
    mesh.renderOrder = 2;
    ctx.scene.add(mesh);
  }

  // One animated vertex buffer for the flock. Each gull alternates a short
  // sequence of strokes with a gliding turn and has dark outer primary feathers.
  function addGulls(ctx) {
    const template = [],
      colors = [],
      rgb = new THREE.Color();
    function point(x, y, z, fold) {
      return [x, y, z, fold || 0];
    }
    function triangle(a, b, c, color) {
      rgb.setHex(color).multiplyScalar(0.71);
      for (const p of [a, b, c]) {
        template.push(p);
        colors.push(rgb.r, rgb.g, rgb.b);
      }
    }
    const beak = point(0, 0.038, -0.39),
      neck = point(0, 0.095, -0.2),
      belly = point(0, -0.095, -0.03);
    const rump = point(0, 0.004, 0.29),
      tail = point(0, 0.02, 0.31);
    for (const sign of [-1, 1]) {
      const shoulder = point(sign * 0.085, 0.021, -0.1);
      triangle(beak, neck, shoulder, 0xe1c69b);
      triangle(neck, belly, shoulder, 0xdedcce);
      triangle(shoulder, belly, rump, 0xb2bdc1);
      triangle(shoulder, rump, neck, 0xecebe0);
      triangle(rump, tail, point(sign * 0.12, 0.005, 0.44), 0xcbd1cc);
      const edge = point(sign * 0.05, 0.055, -0.125);
      const rootRear = point(sign * 0.04, 0.043, 0.16);
      const elbow = point(sign * 0.46, 0.094, -0.071, 0.44);
      const wrist = point(sign * 0.68, 0.059, -0.108, 0.75);
      const wristRear = point(sign * 0.61, 0.038, 0.066, 0.7);
      const wingTip = point(sign * 0.93, -0.021, 0.018, 1);
      const rearTip = point(sign * 0.86, -0.017, 0.066, 0.93);
      const secondary = point(sign * 0.41, 0.057, 0.15, 0.4);
      triangle(edge, elbow, secondary, 0xf1efe7);
      triangle(edge, secondary, rootRear, 0xd1d7d6);
      triangle(elbow, wrist, wristRear, 0xdce0dc);
      triangle(elbow, wristRear, secondary, 0xbdc9cc);
      triangle(wrist, wingTip, wristRear, 0x374657);
      triangle(wingTip, rearTip, wristRear, 0x252f42);
    }
    // cx, cz, circle width/depth, cruising altitude, phase, angular speed
    const paths = [
      [12, -19, 7.5, 5.8, 8.2, 1.27, 0.188],
      [21, -19, 8, 6, 10.1, 1.01, 0.158],
      [27, -23, 9, 7, 9.8, 1.77, 0.151],
      [33, -22, 8, 5, 11.9, 1.9, 0.162],
      [60, -19, 16, 8, 13, 0.6, 0.086],
      [6, 28, 13, 7, 8.5, 3.7, 0.098],
      [-19, -19, 13, 7, 12, 1.95, 0.083],
      [-12, 27, 14, 9, 12.9, 5.1, 0.077],
    ];
    const pos = new Float32Array(paths.length * template.length * 3);
    const flockColors = [];
    paths.forEach(() => flockColors.push(...colors));
    const geometry = new THREE.BufferGeometry();
    const position = new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage);
    geometry.setAttribute('position', position);
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(flockColors, 3));
    const flock = new THREE.Mesh(
      geometry,
      new THREE.MeshBasicMaterial({
        side: THREE.DoubleSide,
        vertexColors: true,
        fog: true,
      }),
    );
    flock.frustumCulled = false;
    ctx.scene.add(flock);
    function fly(time) {
      let k = 0;
      for (let i = 0; i < paths.length; i++) {
        const [cx, cz, rx, rz, h, phase, rate] = paths[i],
          theta = time * rate + phase;
        const cs = Math.cos(theta),
          sn = Math.sin(theta);
        const x = cx + rx * cs,
          z = cz + rz * sn,
          y = h + 0.5 * Math.sin(2 * theta + phase);
        let fx = -rx * sn,
          fz = rz * cs;
        const speed = Math.hypot(fx, fz);
        fx /= speed;
        fz /= speed;
        const active = THREE.MathUtils.smoothstep(Math.cos(time * 0.67 + phase * 3.2), -0.27, 0.69);
        const stroke = Math.sin(time * 5.6 + phase * 6);
        const bank = -0.23 + 0.19 * Math.sin(theta * 2 + phase);
        const stretch = 0.99 + i * 0.024;
        for (const p of template) {
          const s = p[3],
            ly =
              p[1] +
              s * (0.05 + active * 0.29 * stroke) -
              s * s * 0.055 * active * Math.cos(time * 5.6 + phase * 6);
          const lx = p[0] * (1 - 0.035 * active * Math.abs(stroke));
          const bx = lx * Math.cos(bank) - ly * Math.sin(bank),
            by = lx * Math.sin(bank) + ly * Math.cos(bank);
          pos[k++] = x + (-fz * bx - fx * p[2]) * stretch;
          pos[k++] = y + by * stretch;
          pos[k++] = z + (fx * bx - fz * p[2]) * stretch;
        }
      }
      position.needsUpdate = true;
    }
    fly(0);
    ctx.updates.push(fly);
  }

  H.buildSeaSky = function (ctx) {
    const uniforms = H.createSky(ctx);
    addMist(ctx, uniforms);
    addSurfSpray(ctx, uniforms);
    addGulls(ctx);
    addWater(ctx, uniforms);
  };
})();
