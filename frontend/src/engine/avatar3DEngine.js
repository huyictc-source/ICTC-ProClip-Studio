// Professional Real-Time 3D Digital Presenter Engine (Three.js WebGL + @pixiv/three-vrm, 60fps)
// Supports BOTH:
// 1. VRM 0.x & VRM 1.0 avatars (.vrm from Tripo3D / Blender VRM / VRoid Studio)
//    - Native VRM expressionManager lip-sync (aa, ee, ih, oh, ou, blink, happy)
//    - Automatic Humanoid T-Pose -> Natural Broadcast Presenter Stance + Hand Gestures
//    - Real-time SpringBone hair & clothing physics + camera gaze LookAt
// 2. Rigged GLB / GLTF avatars (.glb with ARKit 52 Blendshapes / Oculus 18 Visemes)

import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { VRMLoaderPlugin, VRMUtils } from "@pixiv/three-vrm";

// User uploads their own .vrm / .glb presenter models on demand (no heavy built-in presets)
export const AVATAR_3D_STYLES = [];

const VISEME_KEYS = [
  "viseme_aa",
  "viseme_E",
  "viseme_ih",
  "viseme_oh",
  "viseme_ou",
  "viseme_SS",
  "viseme_FF",
  "viseme_PP",
  "viseme_CH",
  "viseme_TH",
  "viseme_RR",
  "viseme_nn",
];

const VRM_VISEMES = ["aa", "ee", "ih", "oh", "ou"];

export class Avatar3DStage {
  constructor(width = 720, height = 960) {
    this.width = width;
    this.height = height;
    this.canvas = document.createElement("canvas");
    this.canvas.width = width;
    this.canvas.height = height;

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(28, width / height, 0.1, 30);
    this.camera.position.set(0, 1.42, 1.95);
    this.camera.lookAt(0, 1.32, 0);

    this.renderer = new THREE.WebGLRenderer({
      canvas: this.canvas,
      antialias: true,
      alpha: true,
      preserveDrawingBuffer: true,
      powerPreference: "high-performance",
    });
    this.renderer.setSize(width, height, false);
    this.renderer.setPixelRatio(1);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.18;

    // Soft PBR studio IBL reflections
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environment = this.envTex;
    this.scene.environmentIntensity = 0.58;
    pmrem.dispose();

    // 4-Point Broadcast Studio Lighting + VFX-Synced Rim Light
    const hemi = new THREE.HemisphereLight(0xffffff, 0x334155, 1.05);
    this.scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(0xfffaf4, 1.48);
    keyLight.position.set(1.4, 2.4, 2.5);
    this.scene.add(keyLight);

    const beautyFill = new THREE.DirectionalLight(0xfff7f2, 0.88);
    beautyFill.position.set(-0.4, 1.55, 2.8);
    this.scene.add(beautyFill);

    const sideFill = new THREE.DirectionalLight(0xdbeafe, 0.58);
    sideFill.position.set(-2.1, 1.85, 1.3);
    this.scene.add(sideFill);

    this.rimLight = new THREE.DirectionalLight(0x22d3ee, 1.35);
    this.rimLight.position.set(0.35, 2.15, -1.8);
    this.scene.add(this.rimLight);

    this.rimLight2 = new THREE.DirectionalLight(0x22d3ee, 0.85);
    this.rimLight2.position.set(-1.6, 1.75, -1.4);
    this.scene.add(this.rimLight2);

    // State
    this.loadedUrl = "";
    this.isLoaded = false;
    this.isLoading = false;
    this.isVrmMode = false;
    this.vrm = null;
    this.avatarRoot = null;
    this.bones = {};
    this.boneBaseRot = {};
    this.morphMeshes = [];
    this.suitMaterials = [];
    this.tieMaterials = [];
    this.mixer = null;
    this.lastTime = 0;

    // Smooth viseme weights
    this.smoothVisemes = {};
    this.smoothVrmVisemes = { aa: 0, ee: 0, ih: 0, oh: 0, ou: 0 };
    this.smoothJaw = 0;
    this.smoothEnergy = 0;
    this.activeStyle = AVATAR_3D_STYLES[0];
    this._loadToken = 0;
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

  _clearCurrentModel() {
    if (this.vrm) {
      VRMUtils.deepDispose(this.vrm.scene);
      this.scene.remove(this.vrm.scene);
      this.vrm = null;
    } else if (this.avatarRoot) {
      this.scene.remove(this.avatarRoot);
    }
    this.avatarRoot = null;
    this.isVrmMode = false;
    this.bones = {};
    this.boneBaseRot = {};
    this.morphMeshes = [];
    this.suitMaterials = [];
    this.tieMaterials = [];
    this.mixer = null;
  }

  async loadModel(modelUrl, stylePreset = null) {
    if (stylePreset) this.activeStyle = stylePreset;
    if (this.loadedUrl === modelUrl && this.isLoaded) {
      if (stylePreset && !this.isVrmMode) this.applyStyle(stylePreset);
      return true;
    }

    const token = ++this._loadToken;
    this.isLoading = true;
    this.isLoaded = false;
    this._clearCurrentModel();

    return new Promise((resolve) => {
      const loader = new GLTFLoader();
      loader.register((parser) => new VRMLoaderPlugin(parser));

      loader.load(
        modelUrl,
        (gltf) => {
          // Ignore stale load if user switched character while loading
          if (token !== this._loadToken) {
            resolve(false);
            return;
          }

          const vrm = gltf.userData?.vrm;
          if (vrm) {
            // VRM 0.x / VRM 1.0 path
            VRMUtils.removeUnnecessaryVertices(gltf.scene);
            VRMUtils.removeUnnecessaryJoints(gltf.scene);
            VRMUtils.rotateVRM0(vrm);

            const model = vrm.scene;
            model.traverse((obj) => {
              if (obj.isMesh) {
                obj.frustumCulled = false;
              }
            });

            // Normalize height to ~1.68m standing on y=0
            const box = new THREE.Box3().setFromObject(model);
            const size = box.getSize(new THREE.Vector3());
            const center = box.getCenter(new THREE.Vector3());
            const scale = size.y > 0.2 ? 1.68 / size.y : 1;
            model.scale.setScalar(scale);
            model.position.set(-center.x * scale, -box.min.y * scale, -center.z * scale);

            this.vrm = vrm;
            this.avatarRoot = model;
            this.isVrmMode = true;
            this.scene.add(model);

            // Auto-frame camera nicely on head/upper-body broadcast shot
            let headY = 1.44;
            const headNode = vrm.humanoid?.getNormalizedBoneNode("head");
            if (headNode) {
              model.updateMatrixWorld(true);
              const wp = new THREE.Vector3();
              headNode.getWorldPosition(wp);
              if (wp.y > 0.5 && wp.y < 2.2) headY = wp.y;
            }
            this.camera.position.set(0, headY - 0.04, 1.72);
            this.camera.lookAt(0, headY - 0.14, 0);

            if (vrm.lookAt) {
              vrm.lookAt.target = this.camera;
            }

            // Apply initial natural presenter pose immediately so frame 1 is never T-pose
            this._applyVrmPose(0, 0, false);
            vrm.update(0.016);

            this.loadedUrl = modelUrl;
            this.isLoaded = true;
            this.isLoading = false;
            resolve(true);
            return;
          }

          // Standard rigged GLB / GLTF path
          const model = gltf.scene;
          const box = new THREE.Box3().setFromObject(model);
          const size = box.getSize(new THREE.Vector3());
          const center = box.getCenter(new THREE.Vector3());
          const scale = size.y > 0 ? 1.72 / size.y : 1;
          model.scale.setScalar(scale);
          model.position.set(-center.x * scale, -box.min.y * scale, -center.z * scale);

          model.traverse((node) => {
            if (node.isMesh) {
              this._prepareGlbMaterial(node.material);
              if (node.morphTargetDictionary && node.morphTargetInfluences) {
                this.morphMeshes.push(node);
              }
            }
            if (node.isBone || node.type === "Bone") {
              const key = node.name.toLowerCase();
              this.bones[key] = node;
              this.boneBaseRot[key] = {
                x: node.rotation.x,
                y: node.rotation.y,
                z: node.rotation.z,
              };
            }
          });

          if (gltf.animations && gltf.animations.length > 0) {
            this.mixer = new THREE.AnimationMixer(model);
            const idleClip =
              gltf.animations.find((c) => c.name.toLowerCase().includes("idle")) ||
              gltf.animations[0];
            if (idleClip) {
              const action = this.mixer.clipAction(idleClip);
              action.setLoop(THREE.LoopRepeat, Infinity);
              action.weight = 0.5;
              action.play();
            }
          }

          this.avatarRoot = model;
          this.isVrmMode = false;
          this.scene.add(model);
          this.camera.position.set(0, 1.43, 1.92);
          this.camera.lookAt(0, 1.32, 0);

          this.loadedUrl = modelUrl;
          this.isLoaded = true;
          this.isLoading = false;

          if (this.activeStyle) {
            this.applyStyle(this.activeStyle);
          }
          resolve(true);
        },
        undefined,
        () => {
          if (token === this._loadToken) {
            this.isLoading = false;
          }
          resolve(false);
        }
      );
    });
  }

  _prepareGlbMaterial(matOrList) {
    const mats = Array.isArray(matOrList) ? matOrList : [matOrList];
    for (const mat of mats) {
      if (!mat) continue;
      const name = (mat.name || "").toLowerCase();

      if (name.includes("skin")) {
        if (mat.color) mat.color.set(0xf5d9c6);
        mat.roughness = 0.44;
        mat.metalness = 0.0;
        if (mat.emissive) {
          mat.emissive.set(0x3b2217);
          mat.emissiveIntensity = 0.08;
        }
      } else if (name.includes("face")) {
        if (mat.color) mat.color.setRGB(1.22, 1.16, 1.11);
        mat.roughness = 0.42;
        mat.metalness = 0.0;
        if (mat.emissive) {
          mat.emissive.set(0x452b20);
          mat.emissiveIntensity = 0.1;
        }
      } else if (name.includes("ear")) {
        if (mat.color) mat.color.set(0xe7bfa9);
        mat.roughness = 0.48;
      } else if (name.includes("lip")) {
        if (mat.color) mat.color.set(0xd78d80);
        mat.roughness = 0.36;
      } else if (name.includes("sclera")) {
        if (mat.color) mat.color.set(0xf6f8fc);
        mat.roughness = 0.15;
      } else if (name.includes("hair")) {
        if (mat.color) mat.color.set(0x14151a);
        mat.roughness = 0.36;
      } else if (name.includes("tie")) {
        mat.roughness = 0.35;
        mat.metalness = 0.15;
        this.tieMaterials.push(mat);
      } else if (name.includes("suit") || name.includes("jacket") || name.includes("blazer")) {
        mat.roughness = 0.56;
        mat.metalness = 0.08;
        this.suitMaterials.push(mat);
      }
      mat.needsUpdate = true;
    }
  }

  applyStyle(stylePreset) {
    if (!stylePreset) return;
    this.activeStyle = stylePreset;
    if (this.isVrmMode) return;
    if (stylePreset.suitColor !== undefined) {
      for (const mat of this.suitMaterials) {
        if (mat.color) mat.color.setHex(stylePreset.suitColor);
        mat.needsUpdate = true;
      }
    }
    if (stylePreset.tieColor !== undefined) {
      for (const mat of this.tieMaterials) {
        if (mat.color) mat.color.setHex(stylePreset.tieColor);
        mat.needsUpdate = true;
      }
    }
  }

  _findBone(...names) {
    for (const n of names) {
      const target = n.toLowerCase();
      if (this.bones[target]) {
        return { bone: this.bones[target], base: this.boneBaseRot[target] };
      }
      const matchKey = Object.keys(this.bones).find((k) => k.includes(target));
      if (matchKey) {
        return { bone: this.bones[matchKey], base: this.boneBaseRot[matchKey] };
      }
    }
    return null;
  }

  _applyVrmPose(timeSec, energy, isSpeaking) {
    if (!this.vrm?.humanoid) return;
    const h = this.vrm.humanoid;

    const spine = h.getNormalizedBoneNode("spine");
    const chest = h.getNormalizedBoneNode("chest");
    const neck = h.getNormalizedBoneNode("neck");
    const head = h.getNormalizedBoneNode("head");
    const lUpper = h.getNormalizedBoneNode("leftUpperArm");
    const lLower = h.getNormalizedBoneNode("leftLowerArm");
    const lHand = h.getNormalizedBoneNode("leftHand");
    const rUpper = h.getNormalizedBoneNode("rightUpperArm");
    const rLower = h.getNormalizedBoneNode("rightLowerArm");
    const rHand = h.getNormalizedBoneNode("rightHand");

    // Subtle natural breathing & torso sway
    const breath = Math.sin(timeSec * 1.75);
    if (spine) {
      spine.rotation.x = breath * 0.015;
      spine.rotation.y = Math.sin(timeSec * 0.55) * 0.035;
    }
    if (chest) {
      chest.rotation.x = breath * 0.018;
    }

    // Natural head nod & expressive speaking cadence
    if (neck) {
      neck.rotation.y = Math.sin(timeSec * 0.7) * 0.03;
    }
    if (head) {
      const speakNod = isSpeaking ? Math.sin(timeSec * 3.8) * (0.03 + energy * 0.055) : 0;
      const speakYaw = isSpeaking ? Math.sin(timeSec * 1.65) * 0.075 : Math.sin(timeSec * 0.6) * 0.035;
      head.rotation.x = Math.sin(timeSec * 1.1) * 0.02 + speakNod;
      head.rotation.y = speakYaw;
      head.rotation.z = Math.sin(timeSec * 0.48) * 0.018;
    }

    // Bring arms down naturally from T-pose into broadcast presenter stance + gestures
    const speakGest = isSpeaking ? 0.55 + energy * 0.65 : 0.08;
    if (lUpper) {
      lUpper.rotation.z = -1.22 + Math.sin(timeSec * 1.9) * 0.06 * speakGest;
      lUpper.rotation.x = 0.14 + Math.cos(timeSec * 1.6) * 0.08 * speakGest;
      lUpper.rotation.y = 0.08;
    }
    if (lLower) {
      lLower.rotation.y = -0.34 - Math.abs(Math.sin(timeSec * 2.2)) * 0.25 * speakGest;
      lLower.rotation.z = -0.06;
    }
    if (lHand) {
      lHand.rotation.z = 0.08;
    }

    if (rUpper) {
      rUpper.rotation.z = 1.20 - Math.cos(timeSec * 2.1) * 0.08 * speakGest;
      rUpper.rotation.x = 0.18 + Math.sin(timeSec * 2.3) * 0.12 * speakGest;
      rUpper.rotation.y = -0.10;
    }
    if (rLower) {
      rLower.rotation.y = 0.42 + Math.abs(Math.cos(timeSec * 2.7)) * 0.34 * speakGest;
      rLower.rotation.z = 0.08;
    }
    if (rHand) {
      rHand.rotation.z = -0.1;
    }
  }

  _updateVrm(dt, timeSec, { energy, lowFreq, midFreq, highFreq, isSpeaking, blink }) {
    this._applyVrmPose(timeSec, energy, isSpeaking);

    const em = this.vrm.expressionManager;
    if (em) {
      const target = { aa: 0, ee: 0, ih: 0, oh: 0, ou: 0 };
      if (isSpeaking && energy > 0.035) {
        const syll = 0.72 + 0.28 * Math.sin(timeSec * 16.5);
        const amp = Math.min(1, energy * syll * 1.2);
        if (lowFreq > midFreq * 1.04 && amp > 0.32) {
          target.aa = amp * 0.92;
        } else if (highFreq > midFreq * 1.06) {
          target.ee = amp * 0.72;
          target.ih = amp * 0.35;
        } else if (lowFreq > 0.3 && highFreq < 0.28) {
          target.oh = amp * 0.78;
          target.ou = amp * 0.38;
        } else if (midFreq > 0.26) {
          target.ih = amp * 0.62;
          target.ee = amp * 0.32;
        } else {
          target.aa = amp * 0.38;
          target.ou = amp * 0.25;
        }
      }

      const rate = Math.min(1, dt * 20);
      for (const k of VRM_VISEMES) {
        this.smoothVrmVisemes[k] += (target[k] - this.smoothVrmVisemes[k]) * rate;
        em.setValue(k, this.smoothVrmVisemes[k]);
      }

      em.setValue("blink", blink);
      em.setValue("happy", isSpeaking ? 0.16 + energy * 0.12 : 0.22);
    }

    this.vrm.update(dt);
  }

  _updateGlb(dt, timeSec, { energy, lowFreq, midFreq, highFreq, isSpeaking, blink }) {
    if (this.mixer) this.mixer.update(dt);

    const targetVisemes = {};
    for (const k of VISEME_KEYS) targetVisemes[k] = 0;

    let targetJaw = 0;
    let targetPucker = 0;

    if (isSpeaking && energy > 0.04) {
      const syll = 0.72 + 0.28 * Math.sin(timeSec * 16.5);
      const amp = Math.min(1, energy * syll * 1.15);

      if (lowFreq > midFreq * 1.05 && amp > 0.35) {
        targetVisemes.viseme_aa = amp * 0.88;
        targetJaw = amp * 0.68;
      } else if (highFreq > midFreq * 1.08) {
        targetVisemes.viseme_E = amp * 0.65;
        targetVisemes.viseme_ih = amp * 0.42;
        targetVisemes.viseme_SS = Math.min(0.5, highFreq * 0.55);
        targetJaw = amp * 0.36;
      } else if (lowFreq > 0.32 && highFreq < 0.28) {
        targetVisemes.viseme_oh = amp * 0.72;
        targetVisemes.viseme_ou = amp * 0.45;
        targetPucker = amp * 0.48;
        targetJaw = amp * 0.52;
      } else if (midFreq > 0.28) {
        targetVisemes.viseme_FF = amp * 0.55;
        targetVisemes.viseme_E = amp * 0.42;
        targetJaw = amp * 0.32;
      } else {
        targetVisemes.viseme_PP = amp * 0.5;
        targetVisemes.viseme_aa = amp * 0.3;
        targetJaw = amp * 0.24;
      }
    }

    const smoothRate = Math.min(1, dt * 18);
    this.smoothJaw += (targetJaw - this.smoothJaw) * smoothRate;

    for (const k of VISEME_KEYS) {
      const prev = this.smoothVisemes[k] || 0;
      this.smoothVisemes[k] = prev + ((targetVisemes[k] || 0) - prev) * smoothRate;
    }

    for (const mesh of this.morphMeshes) {
      const dict = mesh.morphTargetDictionary;
      const infl = mesh.morphTargetInfluences;
      const setMorph = (keys, val) => {
        for (const k of keys) {
          if (dict[k] !== undefined) infl[dict[k]] = val;
        }
      };

      for (const k of VISEME_KEYS) {
        if (dict[k] !== undefined) infl[dict[k]] = this.smoothVisemes[k];
      }
      if (dict["viseme_sil"] !== undefined) {
        infl[dict["viseme_sil"]] = Math.max(0, 1 - this.smoothJaw * 1.5);
      }

      setMorph(["jawOpen", "mouthOpen"], this.smoothJaw);
      setMorph(["mouthPucker", "mouthFunnel"], targetPucker);
      setMorph(["eyeBlinkLeft", "eyeBlink_L", "blink_L"], blink);
      setMorph(["eyeBlinkRight", "eyeBlink_R", "blink_R"], blink);

      const smile = isSpeaking ? 0.24 + energy * 0.12 : 0.32;
      setMorph(["mouthSmile", "mouthSmileLeft", "mouthSmileRight"], smile);
      setMorph(["browInnerUp"], isSpeaking ? energy * 0.22 : 0.04);
    }

    const headEntry = this._findBone("head");
    if (headEntry) {
      const { bone, base } = headEntry;
      let dx = Math.sin(timeSec * 1.15) * 0.018;
      let dy = Math.sin(timeSec * 0.65) * 0.042;
      let dz = Math.sin(timeSec * 0.5) * 0.014;
      if (isSpeaking) {
        dx += Math.sin(timeSec * 3.6) * 0.038 * (0.35 + energy);
        dy += Math.sin(timeSec * 1.65) * 0.068;
      }
      bone.rotation.x = base.x + dx;
      bone.rotation.y = base.y + dy;
      bone.rotation.z = base.z + dz;
    }

    const rUpper = this._findBone("upper_arm.r", "rightarm", "mixamorigrightarm");
    const rFore = this._findBone("forearm.r", "rightforearm", "mixamorigrightforearm");
    const lUpper = this._findBone("upper_arm.l", "leftarm", "mixamorigleftarm");
    const lFore = this._findBone("forearm.l", "leftforearm", "mixamorigleftforearm");

    const speakAmp = isSpeaking ? 0.75 + energy * 0.55 : 0.14;
    if (rUpper) {
      rUpper.bone.rotation.x = rUpper.base.x - 0.12 * speakAmp + Math.sin(timeSec * 2.1) * 0.09 * speakAmp;
      rUpper.bone.rotation.z = rUpper.base.z + Math.cos(timeSec * 1.7) * 0.04 * speakAmp;
    }
    if (rFore) {
      rFore.bone.rotation.x = rFore.base.x - 0.18 * speakAmp + Math.cos(timeSec * 2.6) * 0.11 * speakAmp;
    }
    if (lUpper) {
      lUpper.bone.rotation.x = lUpper.base.x + Math.cos(timeSec * 1.8) * 0.06 * speakAmp;
    }
    if (lFore) {
      lFore.bone.rotation.x = lFore.base.x + Math.sin(timeSec * 2.2) * 0.07 * speakAmp;
    }
  }

  render({
    timeSec,
    voiceEnergy = 0,
    lowFreq = 0,
    midFreq = 0,
    highFreq = 0,
    isSpeaking = false,
    primaryColor = "#22d3ee",
    rimStrength = 0.55,
  }) {
    if (!this.isLoaded || !this.avatarRoot) return null;

    const dt = this.lastTime > 0 ? Math.min(0.05, Math.max(0.001, timeSec - this.lastTime)) : 0.016;
    this.lastTime = timeSec;

    // Sync rim lighting with active 3D VFX theme color
    this.rimLight.color.set(primaryColor);
    this.rimLight2.color.set(primaryColor);
    const rimBoost = (0.55 + rimStrength * 1.45) * (1 + voiceEnergy * 0.45);
    this.rimLight.intensity = rimBoost;
    this.rimLight2.intensity = rimBoost * 0.65;

    const targetE = isSpeaking ? Math.min(1, voiceEnergy * 1.15) : 0;
    this.smoothEnergy += (targetE - this.smoothEnergy) * Math.min(1, dt * 18);
    const energy = this.smoothEnergy;

    // Natural asymmetric blinking every ~3.9s
    const blinkCycle = timeSec % 3.95;
    const blink =
      blinkCycle > 3.76 ? Math.sin(((blinkCycle - 3.76) / 0.19) * Math.PI) : 0;

    if (this.isVrmMode && this.vrm) {
      this._updateVrm(dt, timeSec, { energy, lowFreq, midFreq, highFreq, isSpeaking, blink });
    } else {
      this._updateGlb(dt, timeSec, { energy, lowFreq, midFreq, highFreq, isSpeaking, blink });
    }

    this.renderer.render(this.scene, this.camera);
    return this.canvas;
  }

  dispose() {
    this._clearCurrentModel();
    if (this.envTex) this.envTex.dispose();
    this.renderer.dispose();
  }
}
