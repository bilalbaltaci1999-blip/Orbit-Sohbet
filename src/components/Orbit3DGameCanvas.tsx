import { useCallback, useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { Play, RotateCcw, Shield, Sparkles, Volume2, VolumeX } from 'lucide-react';

interface Orbit3DGameCanvasProps {
  bestRoomScore?: number;
  onScoreSubmit: (score: number, rings: number) => void;
}

type RunPhase = 'ready' | 'playing' | 'gameover';

interface HudSnapshot {
  score: number;
  rings: number;
  shields: number;
  speedKmh: number;
}

class OrbitSfxEngine {
  private ctx: AudioContext | null = null;
  public muted = false;

  private ensureContext(): AudioContext | null {
    if (this.muted || typeof window === 'undefined') return null;
    try {
      const Ctor =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctor) return null;
      if (!this.ctx) this.ctx = new Ctor();
      if (this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
      return this.ctx;
    } catch {
      return null;
    }
  }

  playTone(freq: number, endFreq: number, duration: number, type: OscillatorType, gainPeak: number) {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), now + duration);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(gainPeak, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  ringPass() {
    this.playTone(520, 880, 0.16, 'triangle', 0.08);
  }

  crystalPickup() {
    this.playTone(660, 1180, 0.12, 'sine', 0.07);
  }

  hullHit() {
    this.playTone(170, 52, 0.24, 'sawtooth', 0.1);
  }

  destroy() {
    if (this.ctx) {
      void this.ctx.close().catch(() => {});
      this.ctx = null;
    }
  }
}

function buildOrbitCraft(): {
  root: THREE.Group;
  leftFlame: THREE.Mesh;
  rightFlame: THREE.Mesh;
  shieldShell: THREE.Mesh;
} {
  const root = new THREE.Group();

  const hullMat = new THREE.MeshStandardMaterial({
    color: 0xe2e8f0,
    metalness: 0.72,
    roughness: 0.24,
  });
  const trimMat = new THREE.MeshStandardMaterial({
    color: 0x7c3aed,
    metalness: 0.55,
    roughness: 0.3,
    emissive: 0x2e1065,
    emissiveIntensity: 0.45,
  });
  const darkMetalMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    metalness: 0.85,
    roughness: 0.32,
  });
  const canopyMat = new THREE.MeshPhysicalMaterial({
    color: 0x38bdf8,
    metalness: 0.15,
    roughness: 0.08,
    clearcoat: 1,
    clearcoatRoughness: 0.08,
    emissive: 0x0ea5e9,
    emissiveIntensity: 0.28,
  });
  const flameMat = new THREE.MeshBasicMaterial({
    color: 0x38bdf8,
    transparent: true,
    opacity: 0.88,
  });

  // Main sleek fuselage
  const fuselage = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.34, 1.85, 16), hullMat);
  fuselage.rotation.x = Math.PI / 2;
  root.add(fuselage);

  // Nose cone
  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.65, 16), trimMat);
  nose.rotation.x = -Math.PI / 2;
  nose.position.z = -1.25;
  root.add(nose);

  // Cockpit canopy
  const canopy = new THREE.Mesh(new THREE.SphereGeometry(0.24, 16, 12), canopyMat);
  canopy.scale.set(0.88, 0.65, 1.75);
  canopy.position.set(0, 0.2, -0.25);
  root.add(canopy);

  // Swept wing shape
  const wingShape = new THREE.Shape();
  wingShape.moveTo(0.2, 0.15);
  wingShape.lineTo(1.25, -0.35);
  wingShape.lineTo(1.25, -0.62);
  wingShape.lineTo(0.25, -0.42);
  wingShape.closePath();

  const wingGeo = new THREE.ExtrudeGeometry(wingShape, {
    depth: 0.06,
    bevelEnabled: true,
    bevelThickness: 0.02,
    bevelSize: 0.02,
    bevelSegments: 2,
  });
  wingGeo.rotateX(Math.PI / 2);

  const rightWing = new THREE.Mesh(wingGeo, trimMat);
  rightWing.position.set(0, -0.02, 0.25);
  root.add(rightWing);

  const leftWing = rightWing.clone();
  leftWing.scale.x = -1;
  root.add(leftWing);

  // Dorsal tail stabilizer
  const fin = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.42, 0.56), trimMat);
  fin.position.set(0, 0.32, 0.65);
  fin.rotation.x = 0.22;
  root.add(fin);

  // Twin engine nacelles + plasma flames
  const nacelleGeo = new THREE.CylinderGeometry(0.13, 0.16, 0.72, 12);
  nacelleGeo.rotateX(Math.PI / 2);

  const leftNacelle = new THREE.Mesh(nacelleGeo, darkMetalMat);
  leftNacelle.position.set(-0.42, -0.06, 0.62);
  root.add(leftNacelle);

  const rightNacelle = new THREE.Mesh(nacelleGeo, darkMetalMat);
  rightNacelle.position.set(0.42, -0.06, 0.62);
  root.add(rightNacelle);

  const flameGeo = new THREE.ConeGeometry(0.11, 0.55, 12);
  flameGeo.rotateX(Math.PI / 2);

  const leftFlame = new THREE.Mesh(flameGeo, flameMat);
  leftFlame.position.set(-0.42, -0.06, 1.24);
  root.add(leftFlame);

  const rightFlame = new THREE.Mesh(flameGeo, flameMat);
  rightFlame.position.set(0.42, -0.06, 1.24);
  root.add(rightFlame);

  // Subtle damage/invulnerability energy shell (hidden normally)
  const shieldShell = new THREE.Mesh(
    new THREE.SphereGeometry(1.05, 18, 14),
    new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      wireframe: true,
      transparent: true,
      opacity: 0,
    })
  );
  root.add(shieldShell);

  return { root, leftFlame, rightFlame, shieldShell };
}

export function Orbit3DGameCanvas({ bestRoomScore = 0, onScoreSubmit }: Orbit3DGameCanvasProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const sfxRef = useRef<OrbitSfxEngine | null>(null);
  const phaseRef = useRef<RunPhase>('ready');
  const keysRef = useRef<Record<string, boolean>>({});
  const pointerTargetRef = useRef<{ active: boolean; x: number; y: number }>({
    active: false,
    x: 0,
    y: 0,
  });
  const resetRunFnRef = useRef<(() => void) | null>(null);
  const onScoreSubmitRef = useRef(onScoreSubmit);
  onScoreSubmitRef.current = onScoreSubmit;

  const [phase, setPhase] = useState<RunPhase>('ready');
  const [muted, setMuted] = useState(false);
  const [webglError, setWebglError] = useState<string | null>(null);
  const [hud, setHud] = useState<HudSnapshot>({
    score: 0,
    rings: 0,
    shields: 3,
    speedKmh: 420,
  });

  const startOrRestart = useCallback(() => {
    resetRunFnRef.current?.();
  }, []);

  const toggleMute = useCallback(() => {
    setMuted((prev) => {
      const next = !prev;
      if (sfxRef.current) sfxRef.current.muted = next;
      return next;
    });
  }, []);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const sfx = new OrbitSfxEngine();
    sfx.muted = muted;
    sfxRef.current = sfx;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        powerPreference: 'high-performance',
        alpha: false,
      });
    } catch {
      setWebglError('Tarayıcınızda WebGL 3D hızlandırması kullanılamıyor.');
      return;
    }

    const gl = renderer.getContext();
    const dbg = gl.getExtension('WEBGL_debug_renderer_info');
    const rendererName = dbg ? String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) || '') : '';
    const isSoftwareGl = /SwiftShader|llvmpipe|Softpipe/i.test(rendererName);

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, isSoftwareGl ? 1 : 2));
    renderer.setSize(container.clientWidth || 640, container.clientHeight || 360);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x070812);
    scene.fog = new THREE.FogExp2(0x070812, 0.018);

    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTarget = pmrem.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = envTarget.texture;

    const camera = new THREE.PerspectiveCamera(
      58,
      (container.clientWidth || 640) / Math.max(1, container.clientHeight || 360),
      0.1,
      140
    );
    camera.position.set(0, 1.45, 5.2);

    // 3-point atmospheric lighting
    const hemiLight = new THREE.HemisphereLight(0xa855f7, 0x0f172a, 0.7);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xf8fafc, 2.1);
    keyLight.position.set(6, 10, 7);
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x38bdf8, 1.35);
    rimLight.position.set(-7, -3, -8);
    scene.add(rimLight);

    // Spacecraft
    const craft = buildOrbitCraft();
    craft.root.position.set(0, 0, 0);
    scene.add(craft.root);

    // Instanced starfield tunnel
    const STAR_COUNT = isSoftwareGl ? 140 : 320;
    const starGeo = new THREE.SphereGeometry(0.055, 6, 6);
    const starMat = new THREE.MeshBasicMaterial({ color: 0xe2e8f0 });
    const starMesh = new THREE.InstancedMesh(starGeo, starMat, STAR_COUNT);
    const starPositions: Array<{ x: number; y: number; z: number; s: number }> = [];
    const dummy = new THREE.Object3D();

    for (let i = 0; i < STAR_COUNT; i++) {
      const angle = Math.random() * Math.PI * 2;
      const radius = 5.5 + Math.random() * 14;
      const pos = {
        x: Math.cos(angle) * radius,
        y: Math.sin(angle) * radius,
        z: -Math.random() * 95,
        s: 0.6 + Math.random() * 1.3,
      };
      starPositions.push(pos);
      dummy.position.set(pos.x, pos.y, pos.z);
      dummy.scale.setScalar(pos.s);
      dummy.updateMatrix();
      starMesh.setMatrixAt(i, dummy.matrix);
    }
    starMesh.instanceMatrix.needsUpdate = true;
    scene.add(starMesh);

    // Subtle corridor guide rails on floor
    const gridHelper = new THREE.GridHelper(48, 24, 0x7c3aed, 0x1e1b4b);
    gridHelper.position.set(0, -3.2, -16);
    scene.add(gridHelper);

    // Pooled entities: rings, crystals, asteroids
    interface RingEntity {
      mesh: THREE.Mesh;
      active: boolean;
      passed: boolean;
    }
    interface CrystalEntity {
      mesh: THREE.Mesh;
      active: boolean;
    }
    interface AsteroidEntity {
      mesh: THREE.Mesh;
      active: boolean;
      rotSpeed: THREE.Vector3;
      radius: number;
    }

    const ringGeo = new THREE.TorusGeometry(1.22, 0.085, 12, 32);
    const ringMat = new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x0284c7,
      emissiveIntensity: 0.9,
      metalness: 0.7,
      roughness: 0.2,
    });
    const ringsPool: RingEntity[] = Array.from({ length: 6 }, (_, i) => {
      const mesh = new THREE.Mesh(ringGeo, ringMat);
      mesh.position.set(((i % 3) - 1) * 1.9, ((i % 2) * 2 - 1) * 0.7, -18 - i * 15);
      scene.add(mesh);
      return { mesh, active: true, passed: false };
    });

    const crystalGeo = new THREE.OctahedronGeometry(0.42, 0);
    const crystalMat = new THREE.MeshStandardMaterial({
      color: 0xc084fc,
      emissive: 0x9333ea,
      emissiveIntensity: 0.95,
      metalness: 0.65,
      roughness: 0.15,
    });
    const crystalsPool: CrystalEntity[] = Array.from({ length: 7 }, (_, i) => {
      const mesh = new THREE.Mesh(crystalGeo, crystalMat);
      mesh.position.set((Math.random() - 0.5) * 6.4, (Math.random() - 0.5) * 3.4, -14 - i * 13);
      scene.add(mesh);
      return { mesh, active: true };
    });

    const asteroidGeo = new THREE.IcosahedronGeometry(0.68, 0);
    const asteroidMat = new THREE.MeshStandardMaterial({
      color: 0x64748b,
      roughness: 0.88,
      metalness: 0.15,
      flatShading: true,
    });
    const asteroidsPool: AsteroidEntity[] = Array.from({ length: 8 }, (_, i) => {
      const mesh = new THREE.Mesh(asteroidGeo, asteroidMat);
      const scale = 0.75 + Math.random() * 0.65;
      mesh.scale.setScalar(scale);
      mesh.position.set((Math.random() - 0.5) * 7.2, (Math.random() - 0.5) * 3.8, -22 - i * 11);
      scene.add(mesh);
      return {
        mesh,
        active: true,
        rotSpeed: new THREE.Vector3(Math.random() * 1.8, Math.random() * 2.1, Math.random() * 1.5),
        radius: 0.68 * scale,
      };
    });

    // Game runtime state
    let score = 0;
    let ringsCollected = 0;
    let shields = 3;
    let speed = 21;
    let invulnTimer = 0;
    let shipX = 0;
    let shipY = 0;
    let hudTimer = 0;
    let lastSubmittedScore = 0;

    const respawnAhead = (mesh: THREE.Object3D, zOffset: number, spreadX = 6.8, spreadY = 3.6) => {
      mesh.position.set(
        (Math.random() - 0.5) * spreadX,
        (Math.random() - 0.5) * spreadY,
        -68 - Math.random() * 28 - zOffset
      );
    };

    const resetRun = () => {
      score = 0;
      ringsCollected = 0;
      shields = 3;
      speed = 22;
      invulnTimer = 0.8;
      shipX = 0;
      shipY = 0;
      lastSubmittedScore = 0;
      craft.root.position.set(0, 0, 0);
      craft.root.rotation.set(0, 0, 0);

      ringsPool.forEach((r, idx) => {
        r.passed = false;
        r.mesh.visible = true;
        r.mesh.position.set(((idx % 3) - 1) * 1.7, ((idx % 2) * 2 - 1) * 0.65, -20 - idx * 14);
      });
      crystalsPool.forEach((c, idx) => {
        c.active = true;
        c.mesh.visible = true;
        c.mesh.position.set((Math.random() - 0.5) * 6.2, (Math.random() - 0.5) * 3.2, -16 - idx * 12);
      });
      asteroidsPool.forEach((a, idx) => {
        a.active = true;
        a.mesh.visible = true;
        a.mesh.position.set((Math.random() - 0.5) * 7.4, (Math.random() - 0.5) * 3.8, -26 - idx * 11);
      });

      phaseRef.current = 'playing';
      setPhase('playing');
      setHud({ score: 0, rings: 0, shields: 3, speedKmh: 440 });
    };

    resetRunFnRef.current = resetRun;

    const clock = new THREE.Clock();
    let rafId = 0;

    const animate = () => {
      rafId = requestAnimationFrame(animate);
      const delta = Math.min(clock.getDelta(), 0.05);
      const elapsed = clock.elapsedTime;
      const currentPhase = phaseRef.current;

      const worldSpeed = currentPhase === 'playing' ? speed : 8;

      // Scroll starfield
      for (let i = 0; i < STAR_COUNT; i++) {
        const s = starPositions[i];
        s.z += worldSpeed * 1.35 * delta;
        if (s.z > 6) {
          s.z = -92 - Math.random() * 12;
        }
        dummy.position.set(s.x, s.y, s.z);
        dummy.scale.setScalar(s.s);
        dummy.updateMatrix();
        starMesh.setMatrixAt(i, dummy.matrix);
      }
      starMesh.instanceMatrix.needsUpdate = true;

      // Subtle floor grid pulse
      gridHelper.position.z = ((elapsed * worldSpeed) % 4) - 18;

      if (currentPhase === 'playing') {
        const keys = keysRef.current;
        const moveRate = 6.2;
        let dx = 0;
        let dy = 0;
        if (keys['ArrowLeft'] || keys['KeyA']) dx -= 1;
        if (keys['ArrowRight'] || keys['KeyD']) dx += 1;
        if (keys['ArrowUp'] || keys['KeyW']) dy += 1;
        if (keys['ArrowDown'] || keys['KeyS']) dy -= 1;

        if (dx !== 0 || dy !== 0) {
          shipX = THREE.MathUtils.clamp(shipX + dx * moveRate * delta, -3.9, 3.9);
          shipY = THREE.MathUtils.clamp(shipY + dy * moveRate * delta, -2.1, 2.1);
        } else if (pointerTargetRef.current.active) {
          shipX = THREE.MathUtils.damp(shipX, pointerTargetRef.current.x, 7.5, delta);
          shipY = THREE.MathUtils.damp(shipY, pointerTargetRef.current.y, 7.5, delta);
        }

        const prevX = craft.root.position.x;
        const prevY = craft.root.position.y;
        craft.root.position.x = THREE.MathUtils.damp(prevX, shipX, 11, delta);
        craft.root.position.y = THREE.MathUtils.damp(prevY, shipY, 11, delta);

        const vx = (craft.root.position.x - prevX) / Math.max(delta, 0.001);
        const vy = (craft.root.position.y - prevY) / Math.max(delta, 0.001);
        craft.root.rotation.z = THREE.MathUtils.damp(craft.root.rotation.z, -vx * 0.085, 8, delta);
        craft.root.rotation.x = THREE.MathUtils.damp(craft.root.rotation.x, vy * 0.055, 8, delta);

        // Camera smooth chase
        camera.position.x = THREE.MathUtils.damp(camera.position.x, craft.root.position.x * 0.42, 6, delta);
        camera.position.y = THREE.MathUtils.damp(camera.position.y, 1.35 + craft.root.position.y * 0.36, 6, delta);
        camera.lookAt(craft.root.position.x * 0.3, craft.root.position.y * 0.25, -14);

        // Speed & distance score
        speed = Math.min(44, speed + delta * 0.42);
        score += delta * (speed * 1.15);
        if (invulnTimer > 0) invulnTimer = Math.max(0, invulnTimer - delta);

        const shieldMat = craft.shieldShell.material as THREE.MeshBasicMaterial;
        shieldMat.opacity = invulnTimer > 0 ? 0.28 + Math.sin(elapsed * 22) * 0.14 : 0;

        // Thruster animation
        const pulse = 0.85 + Math.sin(elapsed * 32) * 0.22;
        craft.leftFlame.scale.set(1, 1, pulse);
        craft.rightFlame.scale.set(1, 1, pulse);

        // Move & check orbital rings
        for (const r of ringsPool) {
          r.mesh.position.z += speed * delta;
          r.mesh.rotation.z += delta * 0.9;
          if (!r.passed && r.mesh.position.z > -0.6 && r.mesh.position.z < 0.8) {
            const distXY = Math.hypot(
              r.mesh.position.x - craft.root.position.x,
              r.mesh.position.y - craft.root.position.y
            );
            if (distXY < 1.32) {
              r.passed = true;
              ringsCollected += 1;
              score += 150;
              sfx.ringPass();
            }
          }
          if (r.mesh.position.z > 6) {
            r.passed = false;
            respawnAhead(r.mesh, 0, 5.4, 2.8);
          }
        }

        // Move & check ORB crystals
        for (const c of crystalsPool) {
          c.mesh.position.z += speed * delta;
          c.mesh.rotation.y += delta * 2.2;
          c.mesh.rotation.x += delta * 1.1;
          if (c.active && Math.abs(c.mesh.position.z - craft.root.position.z) < 1.1) {
            const dist = c.mesh.position.distanceTo(craft.root.position);
            if (dist < 1.15) {
              c.active = false;
              c.mesh.visible = false;
              score += 65;
              sfx.crystalPickup();
            }
          }
          if (c.mesh.position.z > 6) {
            c.active = true;
            c.mesh.visible = true;
            respawnAhead(c.mesh, 2, 6.2, 3.2);
          }
        }

        // Move & check asteroid hazards
        for (const a of asteroidsPool) {
          a.mesh.position.z += speed * 1.08 * delta;
          a.mesh.rotation.x += a.rotSpeed.x * delta;
          a.mesh.rotation.y += a.rotSpeed.y * delta;
          if (a.active && invulnTimer <= 0 && Math.abs(a.mesh.position.z - craft.root.position.z) < 1.15) {
            const dist = a.mesh.position.distanceTo(craft.root.position);
            if (dist < a.radius + 0.56) {
              a.active = false;
              a.mesh.visible = false;
              shields -= 1;
              invulnTimer = 1.4;
              sfx.hullHit();
              if (shields <= 0) {
                const finalScore = Math.round(score);
                phaseRef.current = 'gameover';
                setPhase('gameover');
                setHud({
                  score: finalScore,
                  rings: ringsCollected,
                  shields: 0,
                  speedKmh: Math.round(speed * 20),
                });
                if (finalScore > lastSubmittedScore) {
                  lastSubmittedScore = finalScore;
                  onScoreSubmitRef.current(finalScore, ringsCollected);
                }
                break;
              }
            }
          }
          if (a.mesh.position.z > 6) {
            a.active = true;
            a.mesh.visible = true;
            respawnAhead(a.mesh, 4, 7.4, 3.8);
          }
        }

        hudTimer += delta;
        if (hudTimer >= 0.1) {
          hudTimer = 0;
          const rounded = Math.round(score);
          setHud({
            score: rounded,
            rings: ringsCollected,
            shields,
            speedKmh: Math.round(speed * 20),
          });
          if (rounded - lastSubmittedScore >= 400) {
            lastSubmittedScore = rounded;
            onScoreSubmitRef.current(rounded, ringsCollected);
          }
        }
      } else {
        // Showcase idle hover motion before start / after game over
        craft.root.position.y = Math.sin(elapsed * 1.8) * 0.22;
        craft.root.position.x = Math.cos(elapsed * 0.9) * 0.35;
        craft.root.rotation.z = Math.sin(elapsed * 0.9) * 0.14;
        camera.position.x = Math.sin(elapsed * 0.35) * 0.65;
        camera.position.y = 1.4;
        camera.lookAt(0, 0, -12);
      }

      renderer.render(scene, camera);
    };

    rafId = requestAnimationFrame(animate);

    const handleResize = () => {
      const w = container.clientWidth || 640;
      const h = Math.max(1, container.clientHeight || 360);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    const resizeObserver = new ResizeObserver(handleResize);
    resizeObserver.observe(container);

    const onKeyDown = (e: KeyboardEvent) => {
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.key)) {
        if (phaseRef.current === 'playing') e.preventDefault();
      }
      keysRef.current[e.code] = true;
      keysRef.current[e.key] = true;
    };
    const onKeyUp = (e: KeyboardEvent) => {
      keysRef.current[e.code] = false;
      keysRef.current[e.key] = false;
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);

    return () => {
      cancelAnimationFrame(rafId);
      resizeObserver.disconnect();
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);

      scene.traverse((obj) => {
        const mesh = obj as THREE.Mesh;
        if (mesh.geometry) mesh.geometry.dispose();
        if (mesh.material) {
          const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
          mats.forEach((m) => m.dispose());
        }
      });
      envTarget.dispose();
      pmrem.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
      sfx.destroy();
      sfxRef.current = null;
    };
  }, []);

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (phaseRef.current !== 'playing') return;
    const rect = e.currentTarget.getBoundingClientRect();
    const nx = ((e.clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1;
    const ny = -(((e.clientY - rect.top) / Math.max(1, rect.height)) * 2 - 1);
    pointerTargetRef.current = {
      active: true,
      x: THREE.MathUtils.clamp(nx * 4.2, -3.9, 3.9),
      y: THREE.MathUtils.clamp(ny * 2.4, -2.1, 2.1),
    };
  };

  if (webglError) {
    return (
      <div className="h-[340px] rounded-xl border border-[#29293D] bg-[#0B0C16] flex flex-col items-center justify-center p-6 text-center space-y-2">
        <p className="text-sm font-semibold text-[#F8FAFC]">3D Sahne Başlatılamadı</p>
        <p className="text-xs text-[#A1A1B5]">{webglError}</p>
      </div>
    );
  }

  return (
    <div className="space-y-2.5">
      <div
        ref={containerRef}
        onPointerMove={handlePointerMove}
        onPointerLeave={() => {
          pointerTargetRef.current.active = false;
        }}
        className="relative h-[340px] sm:h-[380px] w-full rounded-xl overflow-hidden border border-[#29293D] bg-[#070812] touch-none select-none"
      >
        {/* Crisp HUD Bar (Solid dark surface, zero backdrop-blur over WebGL) */}
        <div className="pointer-events-none absolute top-2.5 left-2.5 right-2.5 z-10 flex items-center justify-between gap-2 flex-wrap">
          <div className="flex items-center gap-2 bg-[#0D0E18]/90 border border-[#29293D] rounded-lg px-2.5 py-1.5 text-xs">
            <span className="font-mono font-bold text-[#C084FC] tabular-nums">
              {hud.score.toLocaleString('tr-TR')} puan
            </span>
            <span className="text-[#6E6E85]">·</span>
            <span className="font-mono text-[#38BDF8] tabular-nums">{hud.rings} halka</span>
            <span className="text-[#6E6E85]">·</span>
            <span className="font-mono text-[#A1A1B5] tabular-nums">{hud.speedKmh} km/s</span>
          </div>

          <div className="flex items-center gap-1.5 pointer-events-auto">
            <div className="flex items-center gap-1 bg-[#0D0E18]/90 border border-[#29293D] rounded-lg px-2 py-1.5 text-xs">
              {Array.from({ length: 3 }).map((_, idx) => (
                <Shield
                  key={idx}
                  className={`w-3.5 h-3.5 ${
                    idx < hud.shields ? 'text-emerald-400 fill-emerald-400/25' : 'text-slate-600'
                  }`}
                />
              ))}
            </div>
            <button
              type="button"
              onClick={toggleMute}
              title={muted ? 'Oyun Sesini Aç' : 'Oyun Sesini Kapat'}
              className="w-8 h-8 rounded-lg bg-[#0D0E18]/90 border border-[#29293D] text-[#A1A1B5] hover:text-white flex items-center justify-center"
            >
              {muted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
            </button>
          </div>
        </div>

        {/* Ready / Gameover Overlay */}
        {phase !== 'playing' && (
          <div className="absolute inset-0 z-20 flex items-center justify-center p-4 bg-[#070812]/72">
            <div className="max-w-xs w-full rounded-xl border border-[#29293D] bg-[#121320] p-4 text-center space-y-3 shadow-xl">
              <div className="w-10 h-10 rounded-xl bg-[#7C3AED]/20 border border-[#A855F7]/35 text-[#C084FC] flex items-center justify-center mx-auto">
                <Sparkles className="w-5 h-5" />
              </div>
              {phase === 'ready' ? (
                <>
                  <div className="space-y-1">
                    <h4 className="text-sm font-bold text-[#F8FAFC]">Yörünge Koşucusu 3D</h4>
                    <p className="text-[11px] text-[#A1A1B5] leading-relaxed">
                      W/A/S/D, yön tuşları veya fare ile gemiyi yönlendir. Halkalardan geç, ORB kristallerini topla ve
                      asteroitlerden kaç.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={startOrRestart}
                    className="w-full h-9 rounded-lg bg-[#7C3AED] hover:bg-[#6D28D9] text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors"
                  >
                    <Play className="w-3.5 h-3.5" />
                    Uçuşu Başlat
                  </button>
                </>
              ) : (
                <>
                  <div className="space-y-1">
                    <h4 className="text-sm font-bold text-[#F8FAFC]">Uçuş Tamamlandı</h4>
                    <p className="text-xl font-bold font-mono text-[#C084FC] tabular-nums">
                      {hud.score.toLocaleString('tr-TR')} puan
                    </p>
                    <p className="text-[11px] text-[#A1A1B5]">
                      {hud.rings} halka geçildi · Oda rekoru: {Math.max(bestRoomScore, hud.score).toLocaleString('tr-TR')}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={startOrRestart}
                    className="w-full h-9 rounded-lg bg-[#7C3AED] hover:bg-[#6D28D9] text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    Tekrar Uç
                  </button>
                </>
              )}
            </div>
          </div>
        )}
      </div>

      <div className="flex items-center justify-between gap-2 text-[11px] text-[#A1A1B5] px-0.5">
        <span>Kontroller: WASD / Yön Tuşları veya İmleç Sürükleme</span>
        {hud.score > 0 && phase === 'playing' && (
          <button
            type="button"
            onClick={() => onScoreSubmit(hud.score, hud.rings)}
            className="text-[#C084FC] hover:underline font-medium"
          >
            Skoru Tabloya İşle
          </button>
        )}
      </div>
    </div>
  );
}
