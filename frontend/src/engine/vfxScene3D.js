import * as THREE from "three";

const PARTICLE_COUNT = 2600;

export const VFX_THEMES = {
  "Cyber Grid": { primary: "#22d3ee", secondary: "#3b82f6", accent: "#38bdf8", bgTop: "#040a18", bgBot: "#08142b" },
  "Particle Vortex": { primary: "#38bdf8", secondary: "#818cf8", accent: "#22d3ee", bgTop: "#050716", bgBot: "#0e1535" },
  "Golden Hologram": { primary: "#f59e0b", secondary: "#22d3ee", accent: "#fde047", bgTop: "#0c0a06", bgBot: "#1a150b" },
  "Warp Speed": { primary: "#06b6d4", secondary: "#3b82f6", accent: "#f59e0b", bgTop: "#020612", bgBot: "#091833" },
};

function createGlowTexture() {
  const c = document.createElement("canvas");
  c.width = 64;
  c.height = 64;
  const ctx = c.getContext("2d");
  const g = ctx.createRadialGradient(32, 32, 2, 32, 32, 30);
  g.addColorStop(0, "rgba(255,255,255,1)");
  g.addColorStop(0.3, "rgba(255,255,255,0.65)");
  g.addColorStop(0.7, "rgba(255,255,255,0.12)");
  g.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}

function generatePresetPositions(preset) {
  const arr = new Float32Array(PARTICLE_COUNT * 3);
  for (let i = 0; i < PARTICLE_COUNT; i++) {
    const i3 = i * 3;
    if (preset === "Cyber Grid") {
      const cols = 52;
      const gx = (i % cols) - cols / 2;
      const gz = Math.floor(i / cols) - 25;
      arr[i3] = gx * 0.42;
      arr[i3 + 1] = -2.4 + Math.sin(gx * 0.25) * 0.35 + Math.cos(gz * 0.25) * 0.35;
      arr[i3 + 2] = gz * 0.48 - 2.0;
    } else if (preset === "Particle Vortex") {
      const angle = (i / PARTICLE_COUNT) * Math.PI * 24;
      const radius = 0.7 + (i / PARTICLE_COUNT) * 6.8;
      arr[i3] = Math.cos(angle) * radius;
      arr[i3 + 1] = Math.sin(angle * 0.5) * 2.4 + (Math.random() - 0.5) * 0.5;
      arr[i3 + 2] = Math.sin(angle) * radius - 3.5;
    } else if (preset === "Golden Hologram") {
      // Fibonacci data sphere + outer ring
      if (i < PARTICLE_COUNT * 0.75) {
        const n = PARTICLE_COUNT * 0.75;
        const phi = Math.acos(1 - (2 * (i + 0.5)) / n);
        const theta = Math.PI * (1 + Math.sqrt(5)) * i;
        const r = 3.2;
        arr[i3] = r * Math.sin(phi) * Math.cos(theta);
        arr[i3 + 1] = r * Math.cos(phi);
        arr[i3 + 2] = r * Math.sin(phi) * Math.sin(theta) - 3.2;
      } else {
        const t = ((i - PARTICLE_COUNT * 0.75) / (PARTICLE_COUNT * 0.25)) * Math.PI * 2;
        const r = 4.6 + (Math.random() - 0.5) * 0.5;
        arr[i3] = Math.cos(t) * r;
        arr[i3 + 1] = (Math.random() - 0.5) * 0.25;
        arr[i3 + 2] = Math.sin(t) * r - 3.2;
      }
    } else {
      // Warp Speed tunnel
      const angle = Math.random() * Math.PI * 2;
      const r = 1.4 + Math.random() * 6.5;
      arr[i3] = Math.cos(angle) * r;
      arr[i3 + 1] = Math.sin(angle) * r;
      arr[i3 + 2] = -22 + Math.random() * 26;
    }
  }
  return arr;
}

export class VFXScene3D {
  constructor(width = 1280, height = 720) {
    this.width = width;
    this.height = height;
    this.preset = "Cyber Grid";
    this.cameraMode = "Medium Shot";
    this.canvas = document.createElement("canvas");
    this.canvas.width = width;
    this.canvas.height = height;

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(52, width / height, 0.1, 80);
    this.camera.position.set(0, 0.8, 7.5);

    this.renderer = new THREE.WebGLRenderer({
      canvas: this.canvas,
      antialias: true,
      alpha: true,
      preserveDrawingBuffer: true,
      powerPreference: "high-performance",
    });
    this.renderer.setSize(width, height, false);
    this.renderer.setPixelRatio(1);

    this.presetPositions = {
      "Cyber Grid": generatePresetPositions("Cyber Grid"),
      "Particle Vortex": generatePresetPositions("Particle Vortex"),
      "Golden Hologram": generatePresetPositions("Golden Hologram"),
      "Warp Speed": generatePresetPositions("Warp Speed"),
    };

    this.currentPos = new Float32Array(this.presetPositions["Cyber Grid"]);
    this.targetPos = this.presetPositions["Cyber Grid"];

    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(this.currentPos, 3));

    const colors = new Float32Array(PARTICLE_COUNT * 3);
    geo.setAttribute("color", new THREE.BufferAttribute(colors, 3));
    this.geo = geo;
    this._applyColors("Cyber Grid");

    const mat = new THREE.PointsMaterial({
      size: 0.16,
      map: createGlowTexture(),
      vertexColors: true,
      transparent: true,
      opacity: 0.9,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.points = new THREE.Points(geo, mat);
    this.scene.add(this.points);

    // 3D Hologram Rings in background
    this.ringGroup = new THREE.Group();
    this.ringGroup.position.set(0, 0.1, -3.2);
    const ringMat1 = new THREE.MeshBasicMaterial({ color: 0x22d3ee, wireframe: true, transparent: true, opacity: 0.22 });
    const ringMat2 = new THREE.MeshBasicMaterial({ color: 0xf59e0b, wireframe: true, transparent: true, opacity: 0.18 });
    this.ring1 = new THREE.Mesh(new THREE.TorusGeometry(3.4, 0.03, 12, 64), ringMat1);
    this.ring2 = new THREE.Mesh(new THREE.TorusGeometry(4.2, 0.025, 10, 64), ringMat2);
    this.ring2.rotation.x = Math.PI / 3;
    this.ringGroup.add(this.ring1, this.ring2);
    this.scene.add(this.ringGroup);

    // Golden Hologram Floor: procedural shader (grid + pulsing rings + radial glow), additive & cheap
    this.floorY = -2.6;
    this.floorMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uTime: { value: 0 },
        uEnergy: { value: 0 },
        uGold: { value: new THREE.Color("#fbbf24") },
        uTint: { value: new THREE.Color("#22d3ee") },
      },
      vertexShader: `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        varying vec2 vUv;
        uniform float uTime;
        uniform float uEnergy;
        uniform vec3 uGold;
        uniform vec3 uTint;
        void main() {
          vec2 p = (vUv - 0.5) * 2.0;
          float r = length(p);
          float glow = smoothstep(1.0, 0.0, r);
          vec2 g = abs(fract(p * 9.0) - 0.5);
          float grid = 1.0 - smoothstep(0.0, 0.04, min(g.x, g.y));
          float ringPhase = abs(fract(r * 5.0 - uTime * 0.28) - 0.5);
          float rings = smoothstep(0.06, 0.0, ringPhase);
          float core = smoothstep(0.36, 0.0, r);
          vec3 col = uGold * (glow * 0.16 + grid * glow * 0.22 + rings * glow * (0.22 + uEnergy * 0.55) + core * 0.28)
                   + uTint * pow(glow, 5.0) * 0.18;
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });
    this.floor = new THREE.Mesh(new THREE.PlaneGeometry(14, 14, 1, 1), this.floorMat);
    this.floor.rotation.x = -Math.PI / 2;
    this.floor.position.set(0, this.floorY, -3.2);
    this.scene.add(this.floor);

    // Faint mirrored rings beneath the floor read as a glossy reflection
    this.reflectGroup = new THREE.Group();
    this.reflectRing1 = new THREE.Mesh(this.ring1.geometry, ringMat1.clone());
    this.reflectRing2 = new THREE.Mesh(this.ring2.geometry, ringMat2.clone());
    this.reflectRing1.material.opacity = 0.07;
    this.reflectRing2.material.opacity = 0.06;
    this.reflectGroup.add(this.reflectRing1, this.reflectRing2);
    this.reflectGroup.position.set(0, this.floorY * 2 - 0.1, -3.2);
    this.reflectGroup.scale.set(1, -1, 1);
    this.scene.add(this.reflectGroup);

    this.rotY = 0;
    this.rotX = 0;
    this.lastTime = 0;
  }

  setFloorVisible(visible) {
    this.floor.visible = visible;
    this.reflectGroup.visible = visible;
  }

  resize(width, height) {
    if (this.width === width && this.height === height) return;
    this.width = width;
    this.height = height;
    this.canvas.width = width;
    this.canvas.height = height;
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height, false);
  }

  _applyColors(preset) {
    const theme = VFX_THEMES[preset] || VFX_THEMES["Cyber Grid"];
    const c1 = new THREE.Color(theme.primary);
    const c2 = new THREE.Color(theme.secondary);
    const c3 = new THREE.Color(theme.accent);
    const colAttr = this.geo.attributes.color;
    for (let i = 0; i < PARTICLE_COUNT; i++) {
      const pick = i % 3 === 0 ? c1 : i % 3 === 1 ? c2 : c3;
      colAttr.setXYZ(i, pick.r, pick.g, pick.b);
    }
    colAttr.needsUpdate = true;
  }

  setPreset(preset) {
    if (!this.presetPositions[preset] || preset === this.preset) return;
    this.preset = preset;
    this.targetPos = this.presetPositions[preset];
    this._applyColors(preset);
    const theme = VFX_THEMES[preset] || VFX_THEMES["Cyber Grid"];
    this.ring1.material.color.set(theme.primary);
    this.ring2.material.color.set(theme.accent);
    this.reflectRing1.material.color.set(theme.primary);
    this.reflectRing2.material.color.set(theme.accent);
    this.floorMat.uniforms.uTint.value.set(theme.primary);
  }

  setCameraMode(mode) {
    this.cameraMode = mode || "Medium Shot";
  }

  render(timeSec, voiceEnergy = 0, sceneElapsed = 0) {
    const pos = this.geo.attributes.position.array;
    const lerpSpeed = 0.055;
    const energyBoost = 1 + voiceEnergy * 0.8;

    for (let i = 0; i < PARTICLE_COUNT; i++) {
      const i3 = i * 3;
      if (this.preset === "Warp Speed") {
        pos[i3] += (this.targetPos[i3] - pos[i3]) * 0.04;
        pos[i3 + 1] += (this.targetPos[i3 + 1] - pos[i3 + 1]) * 0.04;
        pos[i3 + 2] += (0.18 + voiceEnergy * 0.25);
        if (pos[i3 + 2] > 6) pos[i3 + 2] = -22;
      } else {
        pos[i3] += (this.targetPos[i3] - pos[i3]) * lerpSpeed;
        pos[i3 + 1] += (this.targetPos[i3 + 1] - pos[i3 + 1]) * lerpSpeed;
        pos[i3 + 2] += (this.targetPos[i3 + 2] - pos[i3 + 2]) * lerpSpeed;
        if (this.preset === "Cyber Grid") {
          pos[i3 + 1] += Math.sin(timeSec * 2.2 + pos[i3] * 0.6) * 0.008 * energyBoost;
        }
      }
    }
    this.geo.attributes.position.needsUpdate = true;

    // Frame-rate independent smooth particle rotation (no snapping when presets change)
    const dt = this.lastTime > 0 ? Math.min(0.05, Math.max(0, timeSec - this.lastTime)) : 0.016;
    this.lastTime = timeSec;
    const spinning = this.preset === "Particle Vortex" || this.preset === "Golden Hologram";
    const spinSpeed = spinning ? 0.16 + voiceEnergy * 0.12 : this.preset === "Cyber Grid" ? 0.025 : 0;
    this.rotY += spinSpeed * dt;
    const targetX = spinning ? Math.sin(timeSec * 0.3) * 0.12 : 0;
    this.rotX += (targetX - this.rotX) * Math.min(1, dt * 2.5);
    this.points.rotation.y = this.rotY;
    this.points.rotation.x = this.rotX;

    const scale = 1 + voiceEnergy * 0.08;
    this.ringGroup.scale.setScalar(scale);
    this.ring1.rotation.z = timeSec * 0.35;
    this.ring1.rotation.y = Math.sin(timeSec * 0.5) * 0.4;
    this.ring2.rotation.z = -timeSec * 0.28;
    this.ring2.rotation.x = Math.PI / 3 + Math.cos(timeSec * 0.4) * 0.25;

    this.reflectGroup.scale.set(scale, -scale, scale);
    this.reflectRing1.rotation.copy(this.ring1.rotation);
    this.reflectRing2.rotation.copy(this.ring2.rotation);
    this.floorMat.uniforms.uTime.value = timeSec;
    this.floorMat.uniforms.uEnergy.value += (voiceEnergy - this.floorMat.uniforms.uEnergy.value) * 0.15;

    // Camera motion per scene camera preset
    if (this.cameraMode === "Slow Dolly In") {
      const dolly = Math.min(2.2, sceneElapsed * 0.18);
      this.camera.position.set(Math.sin(timeSec * 0.25) * 0.3, 0.7 - dolly * 0.08, 7.8 - dolly);
    } else if (this.cameraMode === "Dynamic Orbit") {
      this.camera.position.set(Math.sin(timeSec * 0.45) * 2.4, 0.8 + Math.cos(timeSec * 0.35) * 0.5, 7.2 + Math.cos(timeSec * 0.45) * 0.8);
    } else {
      this.camera.position.set(Math.sin(timeSec * 0.2) * 0.25, 0.75, 7.4);
    }
    this.camera.lookAt(0, 0, -2.5);

    this.renderer.render(this.scene, this.camera);
    return this.canvas;
  }

  dispose() {
    this.geo.dispose();
    this.floor.geometry.dispose();
    this.floorMat.dispose();
    this.renderer.dispose();
  }
}
