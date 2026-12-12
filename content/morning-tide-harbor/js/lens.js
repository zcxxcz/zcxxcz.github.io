(function () {
  'use strict';
  const T = THREE;
  const quadVertex = `
    varying vec2 vUv;
    void main() {
      vUv = position.xy * 0.5 + 0.5;
      gl_Position = vec4(position.xy, 0., 1.);
    }`;
  const lightPass = `
    varying vec2 vUv;
    uniform sampler2D picture, zBuffer;
    uniform vec2 pixel, lens;
    uniform float nearZ, farZ;
    float distanceAt(vec2 uv) {
      float z = texture2D(zBuffer, uv).r;
      return nearZ * farZ / (farZ - z * (farZ-nearZ));
    }
    vec3 eyePosition(vec2 uv, float z) { return vec3((uv*2.-1.)*lens*z, -z); }
    // Depth is nearest-sampled. Snap every reconstruction to the same
    // full-resolution texel to keep the half-resolution normals stable.
    vec2 sampleCenter(vec2 uv) {
      return (floor(uv/pixel)+.5)*pixel;
    }
    vec3 bright(vec2 uv) {
      vec3 c = texture2D(picture, uv).rgb;
      float y = dot(c, vec3(.2126,.7152,.0722));
      return c * smoothstep(.76, 1.8, y);
    }
    void main() {
      vec2 centre=sampleCenter(vUv);
      float z=distanceAt(centre), occlusion=0.;
      vec3 p=eyePosition(centre,z);
      vec2 dx = vec2(pixel.x,0.), dy = vec2(0.,pixel.y);
      vec3 xp = eyePosition(centre+dx,distanceAt(centre+dx))-p;
      vec3 xm = p-eyePosition(centre-dx,distanceAt(centre-dx));
      vec3 yp = eyePosition(centre+dy,distanceAt(centre+dy))-p;
      vec3 ym = p-eyePosition(centre-dy,distanceAt(centre-dy));
      vec3 normal = normalize(cross(abs(xp.z)<abs(xm.z)?xp:xm, abs(yp.z)<abs(ym.z)?yp:ym) + vec3(0.,0.,.000001));
      vec3 bloom = bright(vUv) * 2.;
      for (int i=0; i<8; ++i) {
        float angle=float(i)*2.39996323+fract(dot(gl_FragCoord.xy,vec2(.75488,.56984)))*3.14;
        vec2 dir = vec2(cos(angle),sin(angle));
        float t=(float(i)+.5)/8.;
        float r=.055+.94*t*t;
        vec2 uv=sampleCenter(clamp(centre+dir*r/(max(z,.3)*2.*lens),pixel,1.-pixel));
        vec3 delta = eyePosition(uv,distanceAt(uv))-p;
        float d = length(delta);
        occlusion += max(dot(normal,delta) / max(.035,d) - .12, 0.) * (1.-smoothstep(.04,1.4,d));
        bloom += bright(vUv+dir*pixel*(3.+float(i)*1.5));
      }
      gl_FragColor = vec4(bloom / 10., 1.-1.28*occlusion/8.*(1.-smoothstep(45.,100.,z)));
    }`;
  const finishPass = `
    varying vec2 vUv;
    uniform sampler2D picture, lighting, zBuffer;
    uniform float nearZ, farZ, grainFrame;
    uniform vec2 pixel;
    float luma(vec3 c) { return dot(c,vec3(.299,.587,.114)); }
    void main() {
      vec4 light=texture2D(lighting,vUv);
      // Soft broad halo around the lamp and the broken path of sunlight.
      vec2 offset=pixel*5.;
      vec3 glow=light.rgb*.40;
      glow+=.15*(texture2D(lighting,vUv+offset).rgb+texture2D(lighting,vUv-offset).rgb);
      offset.x=-offset.x;
      glow+=.15*(texture2D(lighting,vUv+offset).rgb+texture2D(lighting,vUv-offset).rgb);
      vec3 color = texture2D(picture, vUv).rgb;
      vec3 nw = texture2D(picture,vUv-pixel).rgb, se = texture2D(picture,vUv+pixel).rgb;
      vec3 ne = texture2D(picture,vUv+vec2(pixel.x,-pixel.y)).rgb, sw = texture2D(picture,vUv+vec2(-pixel.x,pixel.y)).rgb;
      vec2 edge = vec2(luma(sw+se)-luma(nw+ne),luma(nw+sw)-luma(ne+se));
      edge = clamp(edge/(min(abs(edge.x),abs(edge.y))+.05),-3.,3.)*pixel;
      vec3 smoothed = (texture2D(picture,vUv-edge*.30).rgb+texture2D(picture,vUv+edge*.30).rgb)*.5;
      color = mix(color,smoothed,.43);
      float depth = texture2D(zBuffer,vUv).r;
      float z = nearZ*farZ / (farZ-depth*(farZ-nearZ));
      float focus = .19 * smoothstep(72.,235.,z);
      vec3 blur = (nw+se+ne+sw)*.25;
      color=mix(color,blur,focus)*light.a+glow*.073;
      // Cool the shadow toe and let the sun retain a warm shoulder.
      color+=vec3(.003,.005,.012)*(1.-smoothstep(.0,.17,luma(color)));
      color=mix(vec3(luma(color)),color,1.075);
      vec2 corner = vUv*2.-1.;
      color *= 1. - .142 * smoothstep(.26,1.67,dot(corner,corner));
      gl_FragColor = vec4(color,1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      float noise = fract(52.9829189 * fract(dot(gl_FragCoord.xy + grainFrame, vec2(.06711056,.00583715))));
      gl_FragColor.rgb += (noise-.5)*.012;
    }`;

  window.Harbor.film = function (renderer, scene, camera) {
    if (!renderer.capabilities.isWebGL2 && !renderer.extensions.has('WEBGL_depth_texture')) {
      return {
        resize() {},
        render() {
          renderer.render(scene, camera);
        },
      };
    }
    const hdr = renderer.capabilities.isWebGL2 && renderer.extensions.has('EXT_color_buffer_float');
    const frame = new T.WebGLRenderTarget(1, 1, { type: hdr ? T.HalfFloatType : T.UnsignedByteType });
    if (renderer.capabilities.isWebGL2) {
      frame.samples = Math.min(renderer.capabilities.maxSamples, innerWidth > 860 ? 4 : 2);
    }
    frame.depthTexture = new T.DepthTexture(1, 1, T.UnsignedIntType);
    const light = new T.WebGLRenderTarget(1, 1, { depthBuffer: false, type: frame.texture.type });
    const projection = new T.Camera();
    const screen = new T.Scene();
    const geometry = new T.BufferGeometry();
    geometry.setAttribute('position', new T.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
    const uniforms = {
      picture: { value: frame.texture },
      zBuffer: { value: frame.depthTexture },
      lighting: { value: null },
      pixel: { value: new T.Vector2() },
      lens: { value: new T.Vector2() },
      nearZ: { value: camera.near },
      farZ: { value: camera.far },
      grainFrame: { value: 0 },
    };
    function pass(fragmentShader) {
      return new T.ShaderMaterial({
        vertexShader: quadVertex,
        fragmentShader,
        uniforms,
        depthTest: false,
        depthWrite: false,
      });
    }
    const half = pass(lightPass),
      final = pass(finishPass);
    const quad = new T.Mesh(geometry, half);
    quad.frustumCulled = false;
    screen.add(quad);
    const bufferSize = new T.Vector2();
    return {
      resize(quality) {
        renderer.getDrawingBufferSize(bufferSize);
        if (quality < 0.81 && frame.samples) {
          frame.samples = 0;
          frame.dispose();
        }
        frame.setSize(bufferSize.x, bufferSize.y);
        light.setSize(Math.max(1, Math.ceil(bufferSize.x / 2)), Math.max(1, Math.ceil(bufferSize.y / 2)));
        uniforms.pixel.value.set(1 / bufferSize.x, 1 / bufferSize.y);
      },
      render(time) {
        renderer.setRenderTarget(frame);
        renderer.render(scene, camera);
        uniforms.lens.value.set(
          1 / camera.projectionMatrix.elements[0],
          1 / camera.projectionMatrix.elements[5],
        );
        uniforms.grainFrame.value = Math.floor(time * 12) % 91;
        uniforms.lighting.value = null;
        quad.material = half;
        renderer.setRenderTarget(light);
        renderer.render(screen, projection);
        quad.material = final;
        uniforms.lighting.value = light.texture;
        renderer.setRenderTarget(null);
        renderer.render(screen, projection);
      },
    };
  };
})();
