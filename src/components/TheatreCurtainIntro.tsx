import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { filmConfig } from '../config/filmConfig';

interface TheatreCurtainIntroProps {
  isOpen: boolean;
  onComplete: () => void;
}

/**
 * Generates realistic woven theatre velvet color, normal, and roughness maps
 * so stage spotlights catch individual fabric ridges with tactile depth.
 */
function createVelvetMaterialMaps() {
  const size = 256;

  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = size;
  colorCanvas.height = size;
  const cCtx = colorCanvas.getContext('2d')!;
  cCtx.fillStyle = '#0D384D';
  cCtx.fillRect(0, 0, size, size);

  const normalCanvas = document.createElement('canvas');
  normalCanvas.width = size;
  normalCanvas.height = size;
  const nCtx = normalCanvas.getContext('2d')!;

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = size;
  roughCanvas.height = size;
  const rCtx = roughCanvas.getContext('2d')!;

  const cData = cCtx.getImageData(0, 0, size, size);
  const nData = nCtx.createImageData(size, size);
  const rData = rCtx.createImageData(size, size);

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const idx = (y * size + x) * 4;
      // Subtle vertical velvet weave + organic crushed pile hash
      const hash = Math.sin(x * 12.9898 + y * 78.233) * 43758.5453;
      const noise = hash - Math.floor(hash);
      const rib = Math.sin(x * 0.45) * 0.5 + 0.5;

      cData.data[idx] = Math.min(255, 11 + rib * 8 + noise * 6);
      cData.data[idx + 1] = Math.min(255, 48 + rib * 16 + noise * 10);
      cData.data[idx + 2] = Math.min(255, 68 + rib * 22 + noise * 12);
      cData.data[idx + 3] = 255;

      // Normal map micro-pile perturbations
      nData.data[idx] = 128 + (Math.cos(x * 0.45) * 16 + (noise - 0.5) * 18);
      nData.data[idx + 1] = 128 + (noise - 0.5) * 14;
      nData.data[idx + 2] = 245;
      nData.data[idx + 3] = 255;

      const rough = 185 + noise * 45 - rib * 18;
      rData.data[idx] = rough;
      rData.data[idx + 1] = rough;
      rData.data[idx + 2] = rough;
      rData.data[idx + 3] = 255;
    }
  }

  cCtx.putImageData(cData, 0, 0);
  nCtx.putImageData(nData, 0, 0);
  rCtx.putImageData(rData, 0, 0);

  const colorMap = new THREE.CanvasTexture(colorCanvas);
  colorMap.colorSpace = THREE.SRGBColorSpace;
  colorMap.wrapS = THREE.RepeatWrapping;
  colorMap.wrapT = THREE.RepeatWrapping;
  colorMap.repeat.set(7, 5);

  const normalMap = new THREE.CanvasTexture(normalCanvas);
  normalMap.wrapS = THREE.RepeatWrapping;
  normalMap.wrapT = THREE.RepeatWrapping;
  normalMap.repeat.set(10, 8);

  const roughnessMap = new THREE.CanvasTexture(roughCanvas);
  roughnessMap.wrapS = THREE.RepeatWrapping;
  roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.repeat.set(8, 6);

  return { colorMap, normalMap, roughnessMap };
}

function deformVelvetPanel(
  geometry: THREE.PlaneGeometry,
  basePositions: Float32Array,
  side: 'left' | 'right',
  openProgress: number,
  time: number,
  panelWidth: number,
  panelHeight: number
) {
  const posAttr = geometry.attributes.position as THREE.BufferAttribute;
  const arr = posAttr.array as Float32Array;
  const dir = side === 'left' ? -1 : 1;

  // Heavy theatrical inertia curve (slow start, graceful glide, soft settle)
  const ease =
    openProgress < 0.5
      ? 4 * openProgress * openProgress * openProgress
      : 1 - Math.pow(-2 * openProgress + 2, 3) / 2;

  const gatherFactor = 1 - ease * 0.78;
  const outerWingX = dir * panelWidth;

  for (let i = 0; i < posAttr.count; i++) {
    const ix = i * 3;
    const bx = basePositions[ix];
    const by = basePositions[ix + 1];

    const u = Math.min(1, Math.max(0, Math.abs(bx) / panelWidth)); // 0 = center seam, 1 = wing edge
    const v = Math.min(1, Math.max(0, (by + panelHeight / 2) / panelHeight)); // 0 = bottom hem, 1 = top track

    // Realistic bottom-hem inertia lag as velvet pulls sideways
    const inertiaLag = Math.pow(1 - v, 1.85) * Math.sin(openProgress * Math.PI) * 0.62;
    const localGather = Math.min(1, Math.max(0.2, gatherFactor + inertiaLag * 0.25));

    const compressedDist = u * panelWidth * localGather;
    const baseX = outerWingX - dir * compressedDist;

    // Deep multi-harmonic drapery pleats that compress into thick folds at the wings
    const pleatCount = 10.5 + (1 - localGather) * 7.5;
    const phase = u * Math.PI * pleatCount + (side === 'left' ? 0.15 : 1.05);
    const primaryPleat = Math.sin(phase);
    const secondaryPleat = Math.sin(phase * 2.0 + 0.75) * 0.28;
    const microRipple = Math.sin(time * 0.9 + u * 5.2 + v * 2.4) * 0.025 * (1 - v);

    // Top hooks constrain pleats; fabric billows deeper toward lower half
    const verticalDrape = 0.34 + 0.66 * Math.sin((1 - v * 0.78) * Math.PI * 0.5);
    const foldDepth = (0.18 + (1 - localGather) * 0.28) * verticalDrape;

    const newZ = (primaryPleat + secondaryPleat) * foldDepth + microRipple;
    const elegantTieCurve = ease * Math.sin((1 - v) * Math.PI * 0.78) * (1 - u) * 0.44;

    arr[ix] = baseX + dir * elegantTieCurve;
    arr[ix + 1] = by - Math.abs(primaryPleat) * 0.03 * (1 - v);
    arr[ix + 2] = newZ;
  }

  posAttr.needsUpdate = true;
  geometry.computeVertexNormals();
}

export function TheatreCurtainIntro({ isOpen, onComplete }: TheatreCurtainIntroProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const skipTriggeredRef = useRef(false);
  const onCompleteRef = useRef(onComplete);
  onCompleteRef.current = onComplete;

  const [overlayOpacity, setOverlayOpacity] = useState(1);
  const [crestOpacity, setCrestOpacity] = useState(0);

  useEffect(() => {
    if (!isOpen) return;

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (prefersReduced) {
      onCompleteRef.current();
      return;
    }

    const container = mountRef.current;
    if (!container) return;

    skipTriggeredRef.current = false;
    setOverlayOpacity(1);
    setCrestOpacity(0);

    const isSoftwareGl = (() => {
      try {
        const probeCanvas = document.createElement('canvas');
        const gl = probeCanvas.getContext('webgl2');
        if (!gl) return true;
        const ext = gl.getExtension('WEBGL_debug_renderer_info');
        const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
        const gpu = String(gl.getParameter(param));
        gl.getExtension('WEBGL_lose_context')?.loseContext();
        return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
      } catch {
        return true;
      }
    })();

    const rawWidth = window.innerWidth || container.clientWidth;
    const rawHeight = window.innerHeight || container.clientHeight;
    const width = rawWidth > 0 ? rawWidth : 1280;
    const height = rawHeight > 0 ? rawHeight : 720;

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(36, width / height, 0.1, 50);
    camera.position.set(0, 0, 9.6);

    const renderer = new THREE.WebGLRenderer({
      alpha: true,
      antialias: !isSoftwareGl,
      powerPreference: 'high-performance',
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.06;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.setSize(width, height);
    renderer.setClearColor(0x000000, 0);

    container.appendChild(renderer.domElement);

    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const roomEnv = new RoomEnvironment();
    const envTarget = pmremGenerator.fromScene(roomEnv, 0.04);
    scene.environment = envTarget.texture;
    roomEnv.dispose();
    pmremGenerator.dispose();

    const { colorMap, normalMap, roughnessMap } = createVelvetMaterialMaps();
    const maxAniso = renderer.capabilities.getMaxAnisotropy();
    colorMap.anisotropy = maxAniso;
    normalMap.anisotropy = maxAniso;
    roughnessMap.anisotropy = maxAniso;

    const velvetMaterial = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(0x0d364a),
      map: colorMap,
      normalMap,
      normalScale: new THREE.Vector2(0.75, 0.75),
      roughnessMap,
      roughness: 0.76,
      metalness: 0.04,
      sheen: 1.0,
      sheenRoughness: 0.38,
      sheenColor: new THREE.Color(0x2d7da1),
      side: THREE.DoubleSide,
    });

    const pelmetMaterial = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(0x092433),
      map: colorMap,
      normalMap,
      normalScale: new THREE.Vector2(0.65, 0.65),
      roughnessMap,
      roughness: 0.8,
      metalness: 0.05,
      sheen: 0.95,
      sheenRoughness: 0.44,
      sheenColor: new THREE.Color(0xd4a359),
      side: THREE.DoubleSide,
    });

    const vFovRad = THREE.MathUtils.degToRad(camera.fov);
    const visibleHeight = 2 * Math.tan(vFovRad / 2) * camera.position.z;
    const visibleWidth = visibleHeight * camera.aspect;

    const panelWidth = visibleWidth * 0.55;
    const panelHeight = visibleHeight * 1.14;
    const segX = isSoftwareGl ? 52 : 92;
    const segY = isSoftwareGl ? 24 : 38;

    const leftGeo = new THREE.PlaneGeometry(panelWidth, panelHeight, segX, segY);
    leftGeo.translate(-panelWidth / 2 + 0.09, 0, 0);
    const leftBase = new Float32Array((leftGeo.attributes.position as THREE.BufferAttribute).array);

    const rightGeo = new THREE.PlaneGeometry(panelWidth, panelHeight, segX, segY);
    rightGeo.translate(panelWidth / 2 - 0.09, 0, 0);
    const rightBase = new Float32Array((rightGeo.attributes.position as THREE.BufferAttribute).array);

    const leftCurtain = new THREE.Mesh(leftGeo, velvetMaterial);
    const rightCurtain = new THREE.Mesh(rightGeo, velvetMaterial);
    scene.add(leftCurtain, rightCurtain);

    // Sculpted proscenium top valance pelmet
    const pelmetHeight = visibleHeight * 0.15;
    const pelmetGeo = new THREE.PlaneGeometry(visibleWidth * 1.16, pelmetHeight, 72, 10);
    const pPos = pelmetGeo.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < pPos.count; i++) {
      const px = pPos.getX(i);
      const py = pPos.getY(i);
      const normY = (py + pelmetHeight / 2) / pelmetHeight;
      const pleatZ = Math.sin(px * 4.8) * 0.16 * (1 - normY * 0.35);
      const scallop = Math.abs(Math.sin(px * 1.15)) * 0.13 * (1 - normY);
      pPos.setZ(i, pleatZ + 0.42);
      pPos.setY(i, py - scallop);
    }
    pelmetGeo.computeVertexNormals();
    const pelmetMesh = new THREE.Mesh(pelmetGeo, pelmetMaterial);
    pelmetMesh.position.set(0, visibleHeight / 2 - pelmetHeight * 0.3, 0.25);
    scene.add(pelmetMesh);

    // Theatre Proscenium Lighting Rig (begins completely dark)
    const hemi = new THREE.HemisphereLight(0x281115, 0x040304, 0);
    scene.add(hemi);

    const stageSpot = new THREE.SpotLight(0xffcf87, 0, 28, Math.PI * 0.34, 0.7, 1.15);
    stageSpot.position.set(0, 2.2, 8.2);
    stageSpot.target.position.set(0, -0.25, 0);
    scene.add(stageSpot, stageSpot.target);

    const leftRakingLight = new THREE.DirectionalLight(0xc8a46b, 0);
    leftRakingLight.position.set(-6, 1.5, 3.2);
    const rightRakingLight = new THREE.DirectionalLight(0x9a2a3b, 0);
    rightRakingLight.position.set(6, 1.2, 3.2);
    scene.add(leftRakingLight, rightRakingLight);

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    const startTime = performance.now();
    let frameId = 0;
    let disposed = false;
    let completed = false;

    const handleResize = () => {
      if (disposed) return;
      const w = window.innerWidth || container.clientWidth;
      const h = window.innerHeight || container.clientHeight;
      if (w <= 0 || h <= 0) return;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener('resize', handleResize);

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        skipTriggeredRef.current = true;
      }
    };
    window.addEventListener('keydown', handleKeyDown);

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) {
          if (sync) gl.deleteSync(sync);
          return;
        }
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    }

    function tick() {
      if (disposed) return;
      const now = performance.now();
      const elapsed = (now - startTime) / 1000;
      const speedMult = skipTriggeredRef.current ? 4.2 : 1.15;
      const t = elapsed * speedMult;

      // 0.0 -> 0.9s: Warm theatre light gently reveals closed crimson velvet folds
      const lightRise = THREE.MathUtils.smoothstep(t, 0.05, 0.9);
      hemi.intensity = lightRise * 0.52;
      stageSpot.intensity = lightRise * 44.0;
      leftRakingLight.intensity = lightRise * 1.25;
      rightRakingLight.intensity = lightRise * 1.05;

      // Title crest breathes in then dissolves before curtain seam opens
      const cIn = THREE.MathUtils.smoothstep(t, 0.2, 0.75);
      const cOut = 1 - THREE.MathUtils.smoothstep(t, 1.15, 1.85);
      setCrestOpacity(cIn * cOut);

      // 0.95 -> 3.05s: Heavy velvet curtains smoothly part from center
      const openProgress = THREE.MathUtils.smoothstep(t, 0.95, 3.05);
      deformVelvetPanel(leftGeo, leftBase, 'left', openProgress, elapsed, panelWidth, panelHeight);
      deformVelvetPanel(rightGeo, rightBase, 'right', openProgress, elapsed, panelWidth, panelHeight);

      pelmetMesh.position.y =
        visibleHeight / 2 - pelmetHeight * 0.3 + THREE.MathUtils.smoothstep(t, 2.2, 3.3) * 1.2;

      // 2.55 -> 3.4s: Smooth dissolve into the Hero opening shot
      if (t >= 2.55) {
        const fade = 1 - THREE.MathUtils.smoothstep(t, 2.55, 3.4);
        setOverlayOpacity(fade);
        if (fade <= 0.01 && !completed) {
          completed = true;
          onCompleteRef.current();
          return;
        }
      }

      renderer.render(scene, camera);

      if (isSoftwareGl) {
        afterDraw(tick);
      } else {
        frameId = requestAnimationFrame(tick);
      }
    }

    tick();

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      window.removeEventListener('resize', handleResize);
      window.removeEventListener('keydown', handleKeyDown);

      leftGeo.dispose();
      rightGeo.dispose();
      pelmetGeo.dispose();
      velvetMaterial.dispose();
      pelmetMaterial.dispose();
      colorMap.dispose();
      normalMap.dispose();
      roughnessMap.dispose();
      envTarget.dispose();
      renderer.dispose();

      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, [isOpen]);

  if (!isOpen) return null;

  return (
    <div
      role="dialog"
      aria-label="Kinoteatr pərdəsi açılışı"
      style={{ opacity: overlayOpacity }}
      className="fixed inset-0 z-50 overflow-hidden transition-opacity duration-300"
    >
      {/* Initial dark proscenium veil */}
      <div
        className="absolute inset-0 bg-[#040304] pointer-events-none"
        style={{ opacity: Math.min(1, overlayOpacity * 0.94) }}
      />

      {/* WebGL Three.js Velvet Curtain Viewport */}
      <div ref={mountRef} className="absolute inset-0 w-full h-full pointer-events-none" />

      {/* Quiet Opening Title Crest */}
      <div
        style={{ opacity: crestOpacity }}
        className="absolute inset-x-0 top-1/2 -translate-y-1/2 flex flex-col items-center text-center px-6 pointer-events-none transition-opacity duration-300"
      >
        <p className="text-[11px] tracking-[0.34em] uppercase text-[#C8A46B]/85 font-sans mb-3">
          {filmConfig.meta.label}
        </p>
        <p className="font-display text-4xl sm:text-6xl tracking-[0.2em] text-[#F4EFE6] font-normal">
          {filmConfig.meta.title}
        </p>
      </div>

      {/* Subtle Skip Intro Control */}
      <div className="absolute bottom-7 right-6 sm:bottom-10 sm:right-10 z-10">
        <button
          type="button"
          onClick={() => {
            skipTriggeredRef.current = true;
          }}
          className="min-h-[44px] px-4 py-2 text-[11px] tracking-[0.24em] uppercase text-[#F4EFE6]/70 hover:text-[#DFBE88] transition-colors cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C8A46B]"
        >
          {filmConfig.meta.skipIntroLabel}
        </button>
      </div>
    </div>
  );
}
