import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { filmConfig } from '../config/filmConfig';

interface TheatreCurtainIntroProps {
  isOpen: boolean;
  onRevealStart?: () => void;
  onComplete: () => void;
}

/**
 * Generates woven theatrical crimson velvet diffuse, normal, and roughness maps
 * so stage spotlights catch plush fabric folds with lifelike depth at 60fps.
 */
function createVelvetTextures() {
  const size = 256;

  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = size;
  colorCanvas.height = size;
  const cCtx = colorCanvas.getContext('2d')!;

  const normalCanvas = document.createElement('canvas');
  normalCanvas.width = size;
  normalCanvas.height = size;
  const nCtx = normalCanvas.getContext('2d')!;

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = size;
  roughCanvas.height = size;
  const rCtx = roughCanvas.getContext('2d')!;

  const cData = cCtx.createImageData(size, size);
  const nData = nCtx.createImageData(size, size);
  const rData = rCtx.createImageData(size, size);

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const idx = (y * size + x) * 4;
      const hash = Math.sin(x * 12.9898 + y * 78.233) * 43758.5453;
      const noise = hash - Math.floor(hash);
      const rib = Math.sin(x * 0.42) * 0.5 + 0.5;
      const crossWeave = Math.sin(y * 0.85) * 0.5 + 0.5;

      // Deep crushed cinema crimson velvet
      cData.data[idx] = Math.min(255, 108 + rib * 28 + crossWeave * 6 + noise * 14);
      cData.data[idx + 1] = Math.min(255, 11 + rib * 5 + noise * 5);
      cData.data[idx + 2] = Math.min(255, 21 + rib * 8 + noise * 6);
      cData.data[idx + 3] = 255;

      // Micro velvet pile normal map
      nData.data[idx] = 128 + (Math.cos(x * 0.42) * 18 + (noise - 0.5) * 18);
      nData.data[idx + 1] = 128 + (Math.cos(y * 0.85) * 8 + (noise - 0.5) * 14);
      nData.data[idx + 2] = 244;
      nData.data[idx + 3] = 255;

      const rough = 180 + noise * 45 - rib * 22;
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
  colorMap.repeat.set(6, 5);

  const normalMap = new THREE.CanvasTexture(normalCanvas);
  normalMap.wrapS = THREE.RepeatWrapping;
  normalMap.wrapT = THREE.RepeatWrapping;
  normalMap.repeat.set(9, 7);

  const roughnessMap = new THREE.CanvasTexture(roughCanvas);
  roughnessMap.wrapS = THREE.RepeatWrapping;
  roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.repeat.set(7, 5);

  return { colorMap, normalMap, roughnessMap };
}

/**
 * Adds subtle theatrical antique-gold inner seam trim and top pelmet shadow
 * via vertex colors (zero extra draw calls).
 */
function applyVelvetVertexColors(
  geometry: THREE.PlaneGeometry,
  panelWidth: number,
  panelHeight: number
) {
  const posAttr = geometry.attributes.position as THREE.BufferAttribute;
  const colors = new Float32Array(posAttr.count * 3);

  for (let i = 0; i < posAttr.count; i++) {
    const x = posAttr.getX(i);
    const y = posAttr.getY(i);
    const u = Math.min(1, Math.max(0, Math.abs(x) / panelWidth));
    const v = Math.min(1, Math.max(0, (y + panelHeight / 2) / panelHeight));

    let r = 1.0;
    let g = 1.0;
    let b = 1.0;

    // Subtle antique-gold woven border along the center meeting seam
    if (u < 0.022) {
      const trimWeight = 1 - u / 0.022;
      r = 1.0 + trimWeight * 0.55;
      g = 1.0 + trimWeight * 2.2;
      b = 1.0 + trimWeight * 0.8;
    }

    // Gentle overhead valance shadow and bottom hem weight shading
    const topShade = v > 0.88 ? 1 - (v - 0.88) * 2.6 : 1;
    const bottomShade = v < 0.08 ? 0.82 + (v / 0.08) * 0.18 : 1;
    const shade = Math.max(0.55, topShade * bottomShade);

    colors[i * 3] = r * shade;
    colors[i * 3 + 1] = g * shade;
    colors[i * 3 + 2] = b * shade;
  }

  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
}

/**
 * PowerPoint-style heavy velvet drape simulation:
 * - Top curtain track glides smoothly outward
 * - Weighted lower hem trails behind with realistic cloth wave inertia
 * - Deep vertical pleats compress cleanly as panels sweep completely off-screen
 */
function deformVelvetPanel(
  geometry: THREE.PlaneGeometry,
  basePositions: Float32Array,
  side: 'left' | 'right',
  openProgress: number,
  time: number,
  panelWidth: number,
  panelHeight: number,
  visibleWidth: number
) {
  const posAttr = geometry.attributes.position as THREE.BufferAttribute;
  const arr = posAttr.array as Float32Array;
  const dir = side === 'left' ? -1 : 1;

  // Smooth theatrical ease-in-out S-curve
  const ease =
    openProgress < 0.5
      ? 4 * openProgress * openProgress * openProgress
      : 1 - Math.pow(-2 * openProgress + 2, 3) / 2;

  // Top edge sweeps past viewport wings so screen clears 100% cleanly
  const topTravel = ease * (visibleWidth * 0.58);
  const gatherFactor = 1 - ease * 0.52;
  const outerWingX = dir * (panelWidth + topTravel * 0.85);

  for (let i = 0; i < posAttr.count; i++) {
    const ix = i * 3;
    const bx = basePositions[ix];
    const by = basePositions[ix + 1];

    const u = Math.min(1, Math.max(0, Math.abs(bx) / panelWidth)); // 0 = center seam, 1 = outer edge
    const v = Math.min(1, Math.max(0, (by + panelHeight / 2) / panelHeight)); // 0 = bottom hem, 1 = top track

    // Realistic heavy velvet wave lag: bottom hem trails behind top rings during motion
    const motionBell = Math.sin(openProgress * Math.PI);
    const drapeLag = Math.pow(1 - v, 1.55) * motionBell * visibleWidth * 0.16;
    const localGather = Math.min(1, Math.max(0.38, gatherFactor + Math.pow(1 - v, 1.4) * motionBell * 0.2));

    const compressedDist = u * panelWidth * localGather;
    const seamPullX = outerWingX - dir * compressedDist - dir * drapeLag * (1 - u * 0.72);

    // Classic curved theatre tie-back silhouette as curtains sweep wide
    const tieCurve = ease * Math.sin((1 - v) * Math.PI * 0.82) * (1 - u) * (visibleWidth * 0.045);

    // Deep multi-harmonic velvet pleats that deepen as fabric gathers
    const pleatCount = 9.5 + (1 - localGather) * 8.5;
    const phase = u * Math.PI * pleatCount + (side === 'left' ? 0.2 : 1.15);
    const primaryPleat = Math.sin(phase);
    const secondaryPleat = Math.sin(phase * 2.0 + 0.6) * 0.26;
    const gentleBreeze =
      Math.sin(time * 2.2 + u * 6.0 + v * 2.5) * 0.032 * (1 - v) * (0.4 + motionBell * 0.8);

    const verticalBillow = 0.32 + 0.68 * Math.sin((1 - v * 0.76) * Math.PI * 0.5);
    const foldDepth = (0.2 + (1 - localGather) * 0.34) * verticalBillow;

    const newZ = (primaryPleat + secondaryPleat) * foldDepth + gentleBreeze + ease * 0.18;

    arr[ix] = seamPullX + dir * tieCurve;
    arr[ix + 1] = by - Math.abs(primaryPleat) * 0.035 * (1 - v) - motionBell * (1 - v) * 0.04;
    arr[ix + 2] = newZ;
  }

  posAttr.needsUpdate = true;
  geometry.computeVertexNormals();
}

export function TheatreCurtainIntro({
  isOpen,
  onRevealStart,
  onComplete,
}: TheatreCurtainIntroProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const skipTriggeredRef = useRef(false);
  const onRevealStartRef = useRef(onRevealStart);
  const onCompleteRef = useRef(onComplete);
  onRevealStartRef.current = onRevealStart;
  onCompleteRef.current = onComplete;

  const [backdropOpacity, setBackdropOpacity] = useState(1);
  const [overlayOpacity, setOverlayOpacity] = useState(1);
  const [crestOpacity, setCrestOpacity] = useState(0);

  useEffect(() => {
    if (!isOpen) return;

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (prefersReduced) {
      onRevealStartRef.current?.();
      onCompleteRef.current();
      return;
    }

    const container = mountRef.current;
    if (!container) return;

    skipTriggeredRef.current = false;
    setBackdropOpacity(1);
    setOverlayOpacity(1);
    setCrestOpacity(0);

    const rawWidth = window.innerWidth || container.clientWidth;
    const rawHeight = window.innerHeight || container.clientHeight;
    const width = rawWidth > 0 ? rawWidth : 1280;
    const height = rawHeight > 0 ? rawHeight : 720;
    const isMobile = width < 768;

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(36, width / height, 0.1, 50);
    camera.position.set(0, 0, 9.6);

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        alpha: true,
        antialias: !isMobile,
        powerPreference: 'high-performance',
      });
    } catch {
      onRevealStartRef.current?.();
      onCompleteRef.current();
      return;
    }
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height);
    renderer.setClearColor(0x000000, 0);

    container.appendChild(renderer.domElement);

    const { colorMap, normalMap, roughnessMap } = createVelvetTextures();
    const maxAniso = Math.min(4, renderer.capabilities.getMaxAnisotropy());
    colorMap.anisotropy = maxAniso;
    normalMap.anisotropy = maxAniso;
    roughnessMap.anisotropy = maxAniso;

    const velvetMaterial = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(0x7c0e1e),
      map: colorMap,
      normalMap,
      normalScale: new THREE.Vector2(0.85, 0.85),
      roughnessMap,
      roughness: 0.72,
      metalness: 0.05,
      sheen: 1.0,
      sheenRoughness: 0.34,
      sheenColor: new THREE.Color(0xef4f62),
      vertexColors: true,
      side: THREE.DoubleSide,
    });

    const pelmetMaterial = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(0x4a0812),
      map: colorMap,
      normalMap,
      normalScale: new THREE.Vector2(0.7, 0.7),
      roughnessMap,
      roughness: 0.78,
      metalness: 0.06,
      sheen: 0.9,
      sheenRoughness: 0.4,
      sheenColor: new THREE.Color(0xe0485a),
      side: THREE.DoubleSide,
    });

    const vFovRad = THREE.MathUtils.degToRad(camera.fov);
    const visibleHeight = 2 * Math.tan(vFovRad / 2) * camera.position.z;
    const visibleWidth = visibleHeight * camera.aspect;

    const panelWidth = visibleWidth * 0.56;
    const panelHeight = visibleHeight * 1.16;
    const segX = isMobile ? 42 : 64;
    const segY = isMobile ? 20 : 28;

    const leftGeo = new THREE.PlaneGeometry(panelWidth, panelHeight, segX, segY);
    leftGeo.translate(-panelWidth / 2 + 0.08, 0, 0);
    applyVelvetVertexColors(leftGeo, panelWidth, panelHeight);
    const leftBase = new Float32Array((leftGeo.attributes.position as THREE.BufferAttribute).array);

    const rightGeo = new THREE.PlaneGeometry(panelWidth, panelHeight, segX, segY);
    rightGeo.translate(panelWidth / 2 - 0.08, 0, 0);
    applyVelvetVertexColors(rightGeo, panelWidth, panelHeight);
    const rightBase = new Float32Array((rightGeo.attributes.position as THREE.BufferAttribute).array);

    const leftCurtain = new THREE.Mesh(leftGeo, velvetMaterial);
    const rightCurtain = new THREE.Mesh(rightGeo, velvetMaterial);
    scene.add(leftCurtain, rightCurtain);

    // Sculpted proscenium top valance pelmet
    const pelmetHeight = visibleHeight * 0.14;
    const pelmetGeo = new THREE.PlaneGeometry(visibleWidth * 1.2, pelmetHeight, 56, 8);
    const pPos = pelmetGeo.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < pPos.count; i++) {
      const px = pPos.getX(i);
      const py = pPos.getY(i);
      const normY = (py + pelmetHeight / 2) / pelmetHeight;
      const pleatZ = Math.sin(px * 4.8) * 0.16 * (1 - normY * 0.35);
      const scallop = Math.abs(Math.sin(px * 1.15)) * 0.12 * (1 - normY);
      pPos.setZ(i, pleatZ + 0.45);
      pPos.setY(i, py - scallop);
    }
    pelmetGeo.computeVertexNormals();
    const pelmetMesh = new THREE.Mesh(pelmetGeo, pelmetMaterial);
    const pelmetBaseY = visibleHeight / 2 - pelmetHeight * 0.28;
    pelmetMesh.position.set(0, pelmetBaseY, 0.26);
    scene.add(pelmetMesh);

    // Warm Theatre Proscenium Spotlights (starts immediately illuminated, swells warmly)
    const hemi = new THREE.HemisphereLight(0x52121b, 0x0a0305, 0.9);
    scene.add(hemi);

    const stageSpot = new THREE.SpotLight(0xffccd2, 52, 32, Math.PI * 0.4, 0.72, 1.05);
    stageSpot.position.set(0, 2.4, 8.6);
    stageSpot.target.position.set(0, -0.2, 0);
    scene.add(stageSpot, stageSpot.target);

    const leftRakingLight = new THREE.DirectionalLight(0xff5b6e, 1.65);
    leftRakingLight.position.set(-6.5, 1.8, 3.6);
    const rightRakingLight = new THREE.DirectionalLight(0xb81d31, 1.35);
    rightRakingLight.position.set(6.5, 1.4, 3.6);
    scene.add(leftRakingLight, rightRakingLight);

    renderer.compile(scene, camera);

    const startTime = performance.now();
    let frameId = 0;
    let disposed = false;
    let revealStarted = false;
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

    function tick() {
      if (disposed) return;
      const now = performance.now();
      const elapsed = (now - startTime) / 1000;
      const speedMult = skipTriggeredRef.current ? 3.8 : 1.0;
      const t = elapsed * speedMult;

      // Immediate warm stage spotlight + gentle swell across the velvet pleats
      const lightRise = THREE.MathUtils.smoothstep(t, 0.0, 0.5);
      hemi.intensity = 0.65 + lightRise * 0.45;
      stageSpot.intensity = 28 + lightRise * 34;
      leftRakingLight.intensity = 1.0 + lightRise * 0.9;
      rightRakingLight.intensity = 0.85 + lightRise * 0.75;

      // Subtle center crest while curtains are closed, dissolving smoothly as seam opens
      const cIn = THREE.MathUtils.smoothstep(t, 0.06, 0.42);
      const cOut = 1 - THREE.MathUtils.smoothstep(t, 0.62, 1.08);
      setCrestOpacity(cIn * cOut);

      // 0.55s -> 2.85s: Full PowerPoint-style velvet parting sweep off both edges
      const openProgress = THREE.MathUtils.smoothstep(t, 0.55, 2.85);
      deformVelvetPanel(
        leftGeo,
        leftBase,
        'left',
        openProgress,
        elapsed,
        panelWidth,
        panelHeight,
        visibleWidth
      );
      deformVelvetPanel(
        rightGeo,
        rightBase,
        'right',
        openProgress,
        elapsed,
        panelWidth,
        panelHeight,
        visibleWidth
      );

      // Top valance lifts gracefully out of view as curtains widen
      pelmetMesh.position.y = pelmetBaseY + THREE.MathUtils.smoothstep(t, 1.15, 2.65) * 1.5;

      // As the center seam splits open, immediately drop the dark backdrop so Hero shows live behind!
      const veilAlpha = 1 - THREE.MathUtils.smoothstep(openProgress, 0.02, 0.42);
      setBackdropOpacity(veilAlpha);

      if (openProgress > 0.04 && !revealStarted) {
        revealStarted = true;
        onRevealStartRef.current?.();
      }

      if (t >= 2.8) {
        const fade = 1 - THREE.MathUtils.smoothstep(t, 2.8, 3.08);
        setOverlayOpacity(fade);
        if (fade <= 0.01 && !completed) {
          completed = true;
          onRevealStartRef.current?.();
          onCompleteRef.current();
          return;
        }
      }

      renderer.render(scene, camera);
      frameId = requestAnimationFrame(tick);
    }

    frameId = requestAnimationFrame(tick);

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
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
      className="fixed inset-0 z-50 overflow-hidden"
    >
      {/* Initial dark proscenium veil behind closed seam — clears immediately as seam parts */}
      <div
        className="absolute inset-0 bg-[#050203] pointer-events-none"
        style={{ opacity: backdropOpacity }}
      />

      {/* WebGL 60fps Three.js Velvet Curtain Viewport */}
      <div ref={mountRef} className="absolute inset-0 w-full h-full pointer-events-none" />

      {/* Quiet Opening Title Crest */}
      <div
        style={{ opacity: crestOpacity }}
        className="absolute inset-x-0 top-1/2 -translate-y-1/2 flex flex-col items-center text-center px-6 pointer-events-none"
      >
        <p className="text-[11px] tracking-[0.34em] uppercase text-[#E0485A] font-sans mb-3 drop-shadow-[0_2px_10px_rgba(0,0,0,0.85)]">
          {filmConfig.meta.label}
        </p>
        <p className="font-display text-5xl sm:text-7xl tracking-[0.22em] text-[#F3ECEA] font-normal drop-shadow-[0_6px_24px_rgba(0,0,0,0.9)]">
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
          className="min-h-[44px] px-4 py-2 text-[11px] tracking-[0.24em] uppercase text-[#F3ECEA]/75 hover:text-[#F06A78] transition-colors cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E0485A]"
        >
          {filmConfig.meta.skipIntroLabel}
        </button>
      </div>
    </div>
  );
}
