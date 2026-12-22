import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';

// Final stylize pass: vignette, animated film grain, subtle chromatic
// aberration, warm lift. Runs before OutputPass (linear HDR -> sRGB).
const StylizeShader = {
  uniforms: {
    tDiffuse: { value: null as THREE.Texture | null },
    uTime: { value: 0 },
    uGrain: { value: 0.05 },
    uAberration: { value: 0.0018 },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform float uTime;
    uniform float uGrain;
    uniform float uAberration;
    varying vec2 vUv;
    float hash(vec2 p) {
      return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
    }
    void main() {
      vec2 d = vUv - vec2(0.5);
      float dist = length(d);
      vec2 offset = d * uAberration * (1.0 + dist * 2.0);
      vec3 col;
      col.r = texture2D(tDiffuse, vUv + offset).r;
      col.g = texture2D(tDiffuse, vUv).g;
      col.b = texture2D(tDiffuse, vUv - offset).b;
      // Warm lift in shadows, cool sky kept.
      col = mix(col, col * vec3(1.06, 1.0, 0.92), 0.35);
      // Vignette
      float vig = smoothstep(0.95, 0.45, dist);
      col *= mix(0.72, 1.0, vig);
      // Animated grain
      float n = hash(vUv * vec2(1920.0, 1080.0) + fract(uTime) * 100.0);
      col += (n - 0.5) * uGrain;
      gl_FragColor = vec4(col, 1.0);
    }
  `,
};

export class Renderer {
  readonly three: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  private readonly composer: EffectComposer;
  private readonly renderPass: RenderPass;
  private readonly stylize: ShaderPass;

  constructor(canvas: HTMLCanvasElement) {
    this.three = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.three.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.three.shadowMap.enabled = true;
    this.three.shadowMap.type = THREE.PCFShadowMap;
    this.three.toneMapping = THREE.ACESFilmicToneMapping;
    this.three.toneMappingExposure = 1.05;

    this.scene.background = new THREE.Color(0x2b3f66);
    this.scene.fog = new THREE.Fog(0xc96f4a, 70, 160);

    const pmrem = new THREE.PMREMGenerator(this.three);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    this.buildLights();

    this.composer = new EffectComposer(this.three);
    this.renderPass = new RenderPass(this.scene, new THREE.PerspectiveCamera());
    this.composer.addPass(this.renderPass);
    const bloom = new UnrealBloomPass(new THREE.Vector2(1, 1), 0.4, 0.4, 1.15);
    this.composer.addPass(bloom);
    this.stylize = new ShaderPass(StylizeShader);
    this.composer.addPass(this.stylize);
    this.composer.addPass(new OutputPass());
  }

  private buildLights() {
    const hemi = new THREE.HemisphereLight(0xffe3b3, 0x4a3a52, 0.9);
    this.scene.add(hemi);

    const sun = new THREE.DirectionalLight(0xffd9a0, 2.2);
    sun.position.set(24, 34, 14);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.camera.left = -32;
    sun.shadow.camera.right = 32;
    sun.shadow.camera.top = 32;
    sun.shadow.camera.bottom = -32;
    sun.shadow.camera.near = 1;
    sun.shadow.camera.far = 90;
    sun.shadow.bias = -0.0004;
    sun.shadow.normalBias = 0.02;
    this.scene.add(sun);

    // Cool fill from the opposite side so cel shadows stay readable.
    const fill = new THREE.DirectionalLight(0x7fb2ff, 0.5);
    fill.position.set(-20, 18, -16);
    this.scene.add(fill);
  }

  setSize(width: number, height: number) {
    this.three.setSize(width, height, false);
    this.composer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.composer.setSize(width, height);
  }

  render(camera: THREE.PerspectiveCamera) {
    this.renderPass.camera = camera;
    this.stylize.uniforms.uTime.value = performance.now() / 1000;
    this.composer.render();
  }

  dispose() {
    this.composer.dispose();
    this.three.dispose();
  }
}
