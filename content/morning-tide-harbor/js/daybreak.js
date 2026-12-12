(function () {
  'use strict';

  const H = (window.Harbor = window.Harbor || {});

  // A seamless relief map. R holds cloud density, GB carry the gradient of a
  // second field used to break up very small waves. All samples are periodic.
  function weatherMap() {
    const size = 256;
    const bytes = new Uint8Array(size * size * 4);
    const relief = new Float32Array(size * size);
    function hash(x, y, seed) {
      let h = Math.imul(x + 213 + seed, 1597334677) ^ Math.imul(y + 673, 3812015801);
      h = Math.imul(h ^ (h >>> 16), 2246822507);
      return ((h ^ (h >>> 13)) >>> 0) / 4294967296;
    }
    function sample(x, y, frequency, seed) {
      const ix = Math.floor(x * frequency),
        iy = Math.floor(y * frequency);
      let a = x * frequency - ix,
        b = y * frequency - iy;
      a *= a * (3 - 2 * a);
      b *= b * (3 - 2 * b);
      const i = ix % frequency,
        j = iy % frequency;
      const k = (ix + 1) % frequency,
        l = (iy + 1) % frequency;
      const p = hash(i, j, seed) * (1 - a) + hash(k, j, seed) * a;
      const q = hash(i, l, seed) * (1 - a) + hash(k, l, seed) * a;
      return p * (1 - b) + q * b;
    }
    for (let j = 0; j < size; ++j) {
      for (let i = 0; i < size; ++i) {
        const x = i / size,
          y = j / size,
          k = j * size + i;
        const density =
          sample(x, y, 4, 1) * 0.44 +
          sample(x, y, 8, 2) * 0.27 +
          sample(x, y, 16, 3) * 0.16 +
          sample(x, y, 32, 4) * 0.085 +
          sample(x, y, 64, 5) * 0.045;
        bytes[k * 4] = Math.round(255 * density);
        bytes[k * 4 + 3] = 255;
        relief[k] = sample(x, y, 8, 21) + 0.45 * sample(x, y, 16, 22) + 0.22 * sample(x, y, 32, 23);
      }
    }
    for (let j = 0; j < size; ++j) {
      for (let i = 0; i < size; ++i) {
        const k = j * size + i;
        const dx = relief[j * size + ((i + 1) & 255)] - relief[j * size + ((i + 255) & 255)];
        const dy = relief[((j + 1) & 255) * size + i] - relief[((j + 255) & 255) * size + i];
        bytes[k * 4 + 1] = Math.min(255, Math.max(0, 128 + dx * 1150));
        bytes[k * 4 + 2] = Math.min(255, Math.max(0, 128 + dy * 1150));
      }
    }
    const map = new THREE.DataTexture(bytes, size, size, THREE.RGBAFormat);
    map.wrapS = map.wrapT = THREE.RepeatWrapping;
    map.minFilter = THREE.LinearMipmapLinearFilter;
    map.magFilter = THREE.LinearFilter;
    map.generateMipmaps = true;
    map.needsUpdate = true;
    return map;
  }
  const atmosphere = `
    uniform vec3 sunDir;
    uniform sampler2D weather;
    uniform float seconds;
    vec3 horizonColor(vec3 d) {
      float east = max(0.,dot(normalize(d.xz+.00001),normalize(sunDir.xz)));
      return mix(vec3(.77,.526,.488),vec3(1.73,.62,.206),pow(east,3.));
    }
    vec3 skyLight(vec3 d) {
      float h=max(0.,d.y);
      float proximity=length(d-sunDir);
      float east=max(0.,dot(normalize(d.xz+.00001),normalize(sunDir.xz)));
      vec3 warm=mix(vec3(.38,.414,.567),vec3(.923,.267,.166),east*east);
      vec3 blue=mix(vec3(.05,.272,.51),vec3(.014,.114,.392),smoothstep(.37,1.,h));
      vec3 sky=mix(horizonColor(d),warm,smoothstep(-.05,.205,h));
      sky=mix(sky,blue,smoothstep(.078,.487,h));
      sky+=vec3(.43,.138,.039)*exp(-proximity*3.);
      sky+=vec3(1.63,.613,.091)*exp(-proximity*10.);
      return sky;
    }
  `;
  // Integrate a curved bank of cumulus once. The density field repeats
  // around the horizon, with a break in the clouds over the rising sun.
  function bakeCloudBank(renderer, shared) {
    const w = Math.min(renderer.capabilities.maxTextureSize, innerWidth > 900 ? 3072 : 2048);
    const target = new THREE.WebGLRenderTarget(w, Math.round(w * 0.17), {
      depthBuffer: false,
      wrapS: THREE.RepeatWrapping,
      minFilter: THREE.LinearFilter,
    });
    const material = new THREE.ShaderMaterial({
      uniforms: shared,
      depthTest: false,
      depthWrite: false,
      vertexShader: `
        varying vec2 st;
        void main(){ st=uv; gl_Position=vec4(position.xy,0.,1.); }
      `,
      fragmentShader: `
        varying vec2 st;
        uniform sampler2D weather;
        uniform vec3 sunDir;
        float cloud(vec3 p, float h) {
          vec2 f=p.xy+vec2(.17,-.37)*p.z;
          float twist=texture2D(weather,f*vec2(6.,2.9)).r-.5;
          vec2 uv=p.xy+vec2(twist*.010,twist*.036);
          float core=texture2D(weather,uv*vec2(3.,1.6)+vec2(.021,.038)*p.z).r;
          float billow=texture2D(weather,uv*vec2(14.,5.)+vec2(.08,-.10)*p.z).r;
          float fine=texture2D(weather,uv*vec2(55.,17.)+vec2(-.17,.24)*p.z).r;
          float shelf=p.y+twist*.048+.018*(billow-.5);
          float z=shelf/h;
          float f0=core*.49+billow*.30+fine*.21;
          float distanceToEdge=abs(p.z)*.22+max(0.,z-.49)*.42;
          return smoothstep(.392,.546,f0-distanceToEdge)*smoothstep(.01,.053,shelf);
        }
        void main(){
          float a=6.2831853*(st.x-.5);
          vec2 dir=vec2(cos(a),sin(a));
          vec2 sun=normalize(sunDir.xz);
          float across=dot(vec2(-dir.y,dir.x),sun);
          float facing=dot(dir,sun);
          float openSea=smoothstep(.055,.58,length(dir-sun));
          float mountain=texture2D(weather,vec2(st.x*4.+.41,.071)).r;
          float h=.085+openSea*(.11+smoothstep(.37,.66,mountain)*.34);
          float base=.033+.027*mountain;
          float y=st.y*.88-base;
          if(y>h*1.48||y<-.016){gl_FragColor=vec4(0.);return;}
          vec3 stepToLight=vec3(across*.004,.026,.199*facing);
          float east=max(0.,facing);
          vec3 shadow=mix(vec3(.154,.241,.408),vec3(.35,.156,.226),east);
          vec3 scattering=mix(vec3(1.06,.766,.629),vec3(1.89,.635,.249),east);
          vec3 radiance=vec3(0.);
          float alpha=0.;
          for(int i=0;i<23;i++){
            vec3 p=vec3(st.x,y,float(i)/11.-1.);
            float v=cloud(p,h);
            if(v>.003){
              float penumbra=cloud(p+stepToLight,h)*.68+cloud(p+stepToLight*2.7,h)*.32;
              float lit=clamp(.09+.42*y/h+.87*(v-penumbra)+.16*(1.-penumbra),0.,1.);
              float frac=(1.-alpha)*(.38*v);
              vec3 light=mix(shadow,scattering,lit);
              light+=vec3(.55,.33,.18)*pow(lit,5.);
              radiance+=frac*light;
              alpha+=frac;
              if(alpha>.993)break;
            }
          }
          gl_FragColor=vec4(radiance*.425,alpha);
        }
      `,
    });
    const scene = new THREE.Scene();
    const geometry = new THREE.PlaneGeometry(2, 2);
    scene.add(new THREE.Mesh(geometry, material));
    const before = renderer.getRenderTarget();
    renderer.setRenderTarget(target);
    renderer.render(scene, new THREE.Camera());
    renderer.setRenderTarget(before);
    geometry.dispose();
    material.dispose();
    return target;
  }
  function addSky(ctx, uniforms) {
    let bank = bakeCloudBank(ctx.renderer, uniforms);
    uniforms.cloudBank = { value: bank.texture };
    ctx.renderer.domElement.addEventListener('webglcontextrestored', function () {
      bank.dispose();
      bank = bakeCloudBank(ctx.renderer, uniforms);
      uniforms.cloudBank.value = bank.texture;
    });
    const sky = new THREE.Mesh(
      new THREE.SphereGeometry(1, 48, 24),
      new THREE.ShaderMaterial({
        side: THREE.BackSide,
        depthTest: false,
        depthWrite: false,
        fog: false,
        uniforms,
        vertexShader: `
        varying vec3 ray;
        void main() {
          ray = position;
          vec4 p = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.);
          gl_Position = vec4(p.xy, p.w * .99999, p.w);
        }
      `,
        fragmentShader:
          atmosphere +
          `
        varying vec3 ray;
        uniform sampler2D cloudBank;
        void main() {
          vec3 d = normalize(ray);
          float y = max(d.y, 0.);
          vec3 col = skyLight(d);
          vec2 uv=d.xz/max(.02,y+.012);
          uv=mat2(.15,.057,-.044,.289)*uv+vec2(seconds*.00045,.0);
          float shear=texture2D(weather,uv*.44).r;
          float veil=texture2D(weather,uv+shear*.14).r;
          float hair=texture2D(weather,uv*vec2(2.9,4.9)+veil*.29).r;
          float wisp=smoothstep(.47,.713,veil*.61+hair*.24+shear*.15)*smoothstep(.035,.32,y);
          col=mix(col,vec3(1.14,.76,.608),wisp*.33);
          float silk=texture2D(weather,uv*vec2(4.,5.8)+.27*hair).r;
          col=mix(col,vec3(1.25,.638,.325),smoothstep(.49,.72,silk*.57+hair*.43)*smoothstep(.04,.16,y)*.17);
          float longitude=atan(d.z,d.x)/6.2831853+.5;
          vec4 cloud=texture2D(cloudBank,vec2(longitude+seconds*.000022,y/.88));
          float edge=smoothstep(.03,.16,y)*(1.-smoothstep(.67,.865,y));
          col=col*(1.-cloud.a*edge)+cloud.rgb*(edge/.425);
          float angle=length(d-sunDir);
          col+=vec3(1.46,.67,.154)*exp(-angle*19.);
          col+=vec3(2.5,1.58,.715)*exp(-angle*53.);
          col=mix(col,vec3(11.,8.,4.7),1.-smoothstep(.0198,.0213,angle));
          gl_FragColor=vec4(col,1.);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }
      `,
      }),
    );
    sky.frustumCulled = false;
    sky.renderOrder = -1000;
    ctx.scene.add(sky);
  }
  H.createSky = function (ctx) {
    const shared = {
      sunDir: { value: H.sun },
      weather: { value: weatherMap() },
      seconds: { value: 0 },
    };
    addSky(ctx, shared);
    return shared;
  };
  H.atmosphere = atmosphere;
})();
