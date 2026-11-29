import React, {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
} from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Maximize2,
  Move,
  RotateCcw,
  RotateCw,
  Trash2,
  Video,
} from 'lucide-react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  TransformControls,
  TransformControlsMode,
} from 'three/addons/controls/TransformControls.js';
import {
  AnimalKind,
  AnimationState,
  AspectRatioMode,
  CameraPose,
  CameraZoomMode,
  CharacterKind,
  CustomBackgroundConfig,
  ENVIRONMENT_META,
  EnvironmentId,
  LightingMode,
  PropKind,
  SceneActor,
  VehicleKind,
} from '../types/studio';
import { StudioAudioManager } from '../utils/audioManager';
import {
  AnimalRig,
  createAnimalRig,
  disposeAnimalRig,
  updateAnimalAccentColor,
  updateAnimalAnimation,
  updateAnimalSpeechBubble,
} from './animals';
import {
  CharacterRig,
  createCharacterRig,
  disposeCharacterRig,
  syncCharacterHeldItems,
  updateCharacterAccentColor,
  updateCharacterAnimation,
  updateSpeechBubble,
} from './characters';
import {
  applyLightingMode,
  buildEnvironment,
  disposeEnvironment,
  EnvironmentHandle,
} from './environments';
import {
  buildMotionCurve,
  MotionPathVisualizer,
  resolveActorMotionPath,
  sampleMotionCurve,
  simplifyFreehandPoints,
} from './motionPath';
import { ActorTransitionController } from './transitions';
import {
  createCustomModelRig,
  createPropRig,
  createVehicleRig,
  disposePropOrCustomRig,
  PropOrCustomRig,
  updatePropAccentColor,
  updatePropOrCustomAnimation,
  updatePropSpeechBubble,
} from './props';

const _pointerNdc = new THREE.Vector2();
const _hitPoint = new THREE.Vector3();
const _dragOffset = new THREE.Vector3();
const _camGoalPos = new THREE.Vector3();
const _camGoalTarget = new THREE.Vector3();
const _zoomDir = new THREE.Vector3();
const _pathPos = new THREE.Vector3();
const _pathTan = new THREE.Vector3();
const _yAxis = new THREE.Vector3(0, 1, 0);
const _targetQuat = new THREE.Quaternion();
const _eulerTmp = new THREE.Euler(0, 0, 0, 'YXZ');
const _groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
const _dragPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);

export type MotionPathEditMode = 'idle' | 'pickEnd' | 'drawFreehand' | 'addWaypoint';

export type LiveEffectPreviewKind = 'entrance' | 'exit' | 'motionPath' | 'activity';

export interface LiveEffectPreview {
  actorId: string;
  kind: LiveEffectPreviewKind;
  seq: number;
}

function detectSoftwareGl(): boolean {
  try {
    const probeCanvas = document.createElement('canvas');
    const gl = probeCanvas.getContext('webgl2') || probeCanvas.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return false;
  }
}

export interface StudioViewportHandle {
  getCameraPose: () => CameraPose;
  animateToCameraPose: (pose: CameraPose) => void;
  snapToCameraPose: (pose: CameraPose) => void;
  captureThumbnail: () => string | null;
  startVideoCapture: (audioStream?: MediaStream | null) => {
    stop: () => Promise<{ blob: Blob; mimeType: string }>;
    cancel: () => void;
  } | null;
}

function applyCrystalTextureSettings(scene: THREE.Scene, maxAnisotropy: number): void {
  const upgradeColorTex = (tex: THREE.Texture | null | undefined, disableMipmaps = false) => {
    if (!tex) return;
    let changed = false;
    if (tex.colorSpace !== THREE.SRGBColorSpace) {
      tex.colorSpace = THREE.SRGBColorSpace;
      changed = true;
    }
    if (tex.magFilter !== THREE.LinearFilter) {
      tex.magFilter = THREE.LinearFilter;
      changed = true;
    }
    if (tex.minFilter !== THREE.LinearFilter) {
      tex.minFilter = THREE.LinearFilter;
      changed = true;
    }
    if (disableMipmaps && tex.generateMipmaps) {
      tex.generateMipmaps = false;
      changed = true;
    }
    if (tex.anisotropy !== maxAnisotropy) {
      tex.anisotropy = maxAnisotropy;
      changed = true;
    }
    if (changed) {
      tex.needsUpdate = true;
    }
  };

  if (scene.background instanceof THREE.Texture) {
    upgradeColorTex(scene.background, true);
  }

  scene.traverse((obj) => {
    if (obj instanceof THREE.Mesh) {
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      mats.forEach((mat) => {
        if (!mat) return;
        const m = mat as THREE.MeshStandardMaterial;
        upgradeColorTex(m.map);
        upgradeColorTex(m.emissiveMap);
      });
    } else if (obj instanceof THREE.Sprite) {
      upgradeColorTex(obj.material?.map, true);
    }
  });
}

function fitBackgroundTextureCover(
  tex: THREE.Texture | null | undefined,
  viewW: number,
  viewH: number
): void {
  if (!tex || viewW <= 0 || viewH <= 0) return;
  const img = tex.image as
    | { width?: number; height?: number; videoWidth?: number; videoHeight?: number }
    | undefined;
  const imgW = img?.videoWidth || img?.width || 0;
  const imgH = img?.videoHeight || img?.height || 0;
  if (!imgW || !imgH) return;
  const viewAspect = viewW / viewH;
  const imgAspect = imgW / imgH;
  tex.matrixAutoUpdate = false;
  let sx = 1;
  let sy = 1;
  if (imgAspect > viewAspect) {
    sx = viewAspect / imgAspect;
  } else {
    sy = imgAspect / viewAspect;
  }
  tex.matrix.setUvTransform((1 - sx) * 0.5, (1 - sy) * 0.5, sx, sy, 0, 0, 0);
}

type UnifiedRigEntry = (
  | { kindTag: 'character'; rig: CharacterRig; actor: SceneActor }
  | { kindTag: 'animal'; rig: AnimalRig; actor: SceneActor }
  | { kindTag: 'propOrCustom'; rig: PropOrCustomRig; actor: SceneActor }
) & {
  transitionCtrl: ActorTransitionController;
  cachedPathSig: string;
  cachedCurve: THREE.Curve<THREE.Vector3> | null;
  cachedCurveLength: number;
  gaitClock: number;
  distanceTraveled: number;
  prevWorldX: number | null;
  prevWorldZ: number | null;
  smoothedQuat: THREE.Quaternion;
  hasSmoothedRot: boolean;
};

const VIEWPORT_CAMERA_PRESETS: Array<{ id: string; label: string; pose: CameraPose }> = [
  { id: 'front', label: 'Front', pose: { position: [0, 1.75, 5.4], target: [0, 1.15, 0] } },
  { id: 'cinema', label: '3/4 Cinema', pose: { position: [4.2, 2.55, 5.1], target: [0, 1.15, -0.2] } },
  { id: 'closeup', label: 'Close-Up', pose: { position: [0.25, 1.65, 2.95], target: [0, 1.3, 0] } },
  { id: 'wide', label: 'Wide', pose: { position: [0, 2.6, 8.2], target: [0, 1.15, -0.5] } },
];

interface StudioViewportProps {
  environment: EnvironmentId;
  lighting: LightingMode;
  customBackground?: CustomBackgroundConfig | null;
  actors: SceneActor[];
  selectedActorId: string | null;
  aspectRatio: AspectRatioMode;
  isPlaying: boolean;
  isScrubbing: boolean;
  isExporting: boolean;
  sceneProgress: number; // 0..1 within active scene
  sceneDuration: number;
  baseCameraPose: CameraPose;
  cameraZoom: CameraZoomMode;
  cameraStartTime?: number;
  cameraEndTime?: number;
  cameraPoseTrigger: { pose: CameraPose; seq: number } | null;
  liveEffectPreview?: LiveEffectPreview | null;
  motionPathEditMode: MotionPathEditMode;
  audioManager: StudioAudioManager;
  onSelectActor: (id: string | null) => void;
  onMoveActor: (id: string, x: number, z: number) => void;
  onTransformActor?: (
    id: string,
    patch: { position?: [number, number]; elevation?: number; rotationY?: number; scale?: number },
    commit?: boolean
  ) => void;
  onViewportCameraPose?: (pose: CameraPose) => void;
  onResetViewportCamera?: () => void;
  onUpdateMotionPathPoints: (
    actorId: string,
    points: Array<[number, number]>,
    options?: { commit?: boolean; exitEditMode?: boolean }
  ) => void;
  onAppendMotionWaypoint: (actorId: string, x: number, z: number) => void;
  onDeleteActor?: (actorId: string) => void;
}

export const StudioViewport = forwardRef<StudioViewportHandle, StudioViewportProps>(
  function StudioViewport(
    {
      environment,
      lighting,
      customBackground = null,
      actors,
      selectedActorId,
      aspectRatio,
      isPlaying,
      isScrubbing,
      isExporting,
      sceneProgress,
      sceneDuration,
      baseCameraPose,
      cameraZoom,
      cameraStartTime,
      cameraEndTime,
      cameraPoseTrigger,
      liveEffectPreview = null,
      motionPathEditMode,
      audioManager,
      onSelectActor,
      onMoveActor,
      onTransformActor,
      onViewportCameraPose,
      onResetViewportCamera,
      onUpdateMotionPathPoints,
      onAppendMotionWaypoint,
      onDeleteActor,
    },
    ref
  ) {
    const outerStageRef = useRef<HTMLDivElement>(null);
    const frameContainerRef = useRef<HTMLDivElement>(null);
    const canvasMountRef = useRef<HTMLDivElement>(null);
    const [contextLost, setContextLost] = useState(false);
    const [gizmoMode, setGizmoMode] = useState<TransformControlsMode>('translate');
    const [activePresetId, setActivePresetId] = useState<string | null>(null);

    const exportOverrideRef = useRef<{ width: number; height: number } | null>(null);
    const exportActiveLocalRef = useRef(false);
    const syncSizeRef = useRef<(() => void) | null>(null);
    const lastPreviewSeqRef = useRef<number>(0);
    const oneShotPreviewRef = useRef<{
      actorId: string;
      kind: LiveEffectPreviewKind;
      seq: number;
      startedAtMs: number;
      durationSec: number;
    } | null>(null);

    const propsRef = useRef({
      actors,
      selectedActorId,
      aspectRatio,
      isPlaying,
      isScrubbing,
      isExporting,
      sceneProgress,
      sceneDuration,
      baseCameraPose,
      cameraZoom,
      cameraStartTime,
      cameraEndTime,
      liveEffectPreview,
      motionPathEditMode,
      onSelectActor,
      onMoveActor,
      onTransformActor,
      onUpdateMotionPathPoints,
      onAppendMotionWaypoint,
      audioManager,
    });
    propsRef.current = {
      actors,
      selectedActorId,
      aspectRatio,
      isPlaying,
      isScrubbing,
      isExporting,
      sceneProgress,
      sceneDuration,
      baseCameraPose,
      cameraZoom,
      cameraStartTime,
      cameraEndTime,
      liveEffectPreview,
      motionPathEditMode,
      onSelectActor,
      onMoveActor,
      onTransformActor,
      onUpdateMotionPathPoints,
      onAppendMotionWaypoint,
      audioManager,
    };

    const threeRef = useRef<{
      renderer: THREE.WebGLRenderer;
      scene: THREE.Scene;
      camera: THREE.PerspectiveCamera;
      controls: OrbitControls;
      transformControls: TransformControls;
      gizmoHelper: THREE.Object3D & { dispose?: () => void };
      hemiLight: THREE.HemisphereLight;
      keyLight: THREE.DirectionalLight;
      rimLight: THREE.DirectionalLight;
      envHandle: EnvironmentHandle | null;
      currentEnvId: EnvironmentId | null;
      customGroundMesh: THREE.Mesh;
      bgMedia: {
        key: string;
        tex: THREE.Texture | null;
        video: HTMLVideoElement | null;
      };
      rigs: Map<string, UnifiedRigEntry>;
      motionPathViz: MotionPathVisualizer;
      camTransitionActive: boolean;
      maxAnisotropy: number;
      isSoftwareGl: boolean;
    } | null>(null);

    useImperativeHandle(ref, () => ({
      getCameraPose: () => {
        const inst = threeRef.current;
        if (!inst) return ENVIRONMENT_META[environment].defaultCamera;
        return {
          position: [
            Number(inst.camera.position.x.toFixed(2)),
            Number(inst.camera.position.y.toFixed(2)),
            Number(inst.camera.position.z.toFixed(2)),
          ],
          target: [
            Number(inst.controls.target.x.toFixed(2)),
            Number(inst.controls.target.y.toFixed(2)),
            Number(inst.controls.target.z.toFixed(2)),
          ],
        };
      },
      animateToCameraPose: (pose: CameraPose) => {
        const inst = threeRef.current;
        if (!inst) return;
        _camGoalPos.set(...pose.position);
        _camGoalTarget.set(...pose.target);
        inst.camTransitionActive = true;
      },
      snapToCameraPose: (pose: CameraPose) => {
        const inst = threeRef.current;
        if (!inst) return;
        inst.camTransitionActive = false;
        inst.camera.position.set(...pose.position);
        inst.controls.target.set(...pose.target);
        inst.controls.update();
      },
      captureThumbnail: () => {
        const inst = threeRef.current;
        if (!inst) return null;
        try {
          inst.renderer.render(inst.scene, inst.camera);
          const src = inst.renderer.domElement;
          const tw = 240;
          const th = 135;
          const out = document.createElement('canvas');
          out.width = tw;
          out.height = th;
          const ctx = out.getContext('2d');
          if (!ctx) return null;
          ctx.fillStyle = '#0B0E14';
          ctx.fillRect(0, 0, tw, th);
          const scale = Math.min(tw / Math.max(1, src.width), th / Math.max(1, src.height));
          const dw = src.width * scale;
          const dh = src.height * scale;
          ctx.drawImage(src, (tw - dw) / 2, (th - dh) / 2, dw, dh);
          return out.toDataURL('image/jpeg', 0.72);
        } catch {
          return null;
        }
      },
      startVideoCapture: (audioStream?: MediaStream | null) => {
        const inst = threeRef.current;
        if (!inst) return null;
        const canvas = inst.renderer.domElement;
        if (typeof canvas.captureStream !== 'function') return null;

        const ratio = propsRef.current.aspectRatio;
        const targetW = ratio === '9:16' ? 1080 : ratio === '1:1' ? 1440 : 1920;
        const targetH = ratio === '9:16' ? 1920 : ratio === '1:1' ? 1440 : 1080;

        exportOverrideRef.current = { width: targetW, height: targetH };
        exportActiveLocalRef.current = true;

        // Hide all editor-only helpers & gizmos so exported HD video is 100% clean
        inst.motionPathViz.group.visible = false;
        inst.transformControls.detach();
        inst.gizmoHelper.visible = false;
        inst.rigs.forEach((entry) => {
          entry.rig.selectionRing.visible = false;
        });

        // Upgrade every texture in the scene for crystal-clear 1080p HD rendering
        inst.maxAnisotropy = Math.max(
          1,
          inst.renderer.capabilities.getMaxAnisotropy() || 4
        );
        applyCrystalTextureSettings(inst.scene, inst.maxAnisotropy);

        if (inst.bgMedia.video) {
          try {
            inst.bgMedia.video.currentTime = 0;
            void inst.bgMedia.video.play().catch(() => {});
          } catch {
            // ignore
          }
        }

        inst.renderer.setPixelRatio(1);
        inst.renderer.setSize(targetW, targetH, false);
        inst.camera.aspect = targetW / targetH;
        inst.camera.updateProjectionMatrix();
        fitBackgroundTextureCover(inst.bgMedia.tex, targetW, targetH);
        inst.renderer.render(inst.scene, inst.camera);

        const restoreViewportResolution = () => {
          exportOverrideRef.current = null;
          exportActiveLocalRef.current = false;
          if (!threeRef.current) return;
          threeRef.current.renderer.setPixelRatio(
            threeRef.current.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2)
          );
          syncSizeRef.current?.();
        };

        const videoStream = canvas.captureStream(60);
        const combinedTracks = [...videoStream.getVideoTracks()];
        if (audioStream) {
          audioStream.getAudioTracks().forEach((t) => combinedTracks.push(t));
        }
        const combinedStream = new MediaStream(combinedTracks);

        const preferredMime = [
          'video/mp4;codecs=avc1.4d402a,mp4a.40.2',
          'video/mp4;codecs=avc1.42E01E,mp4a.40.2',
          'video/mp4',
          'video/webm;codecs=vp9,opus',
          'video/webm;codecs=vp8,opus',
          'video/webm;codecs=vp9',
          'video/webm',
        ].find((m) => typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported(m));

        let recorder: MediaRecorder;
        try {
          recorder = preferredMime
            ? new MediaRecorder(combinedStream, {
                mimeType: preferredMime,
                videoBitsPerSecond: 12_000_000,
              })
            : new MediaRecorder(combinedStream, {
                videoBitsPerSecond: 12_000_000,
              });
        } catch {
          recorder = preferredMime
            ? new MediaRecorder(combinedStream, { mimeType: preferredMime })
            : new MediaRecorder(combinedStream);
        }

        const chunks: BlobPart[] = [];
        recorder.ondataavailable = (ev) => {
          if (ev.data && ev.data.size > 0) chunks.push(ev.data);
        };
        recorder.start(200);

        return {
          stop: () =>
            new Promise<{ blob: Blob; mimeType: string }>((resolve) => {
              recorder.onstop = () => {
                const mimeType = recorder.mimeType || preferredMime || 'video/webm';
                const blob = new Blob(chunks, { type: mimeType });
                videoStream.getTracks().forEach((t) => t.stop());
                restoreViewportResolution();
                resolve({ blob, mimeType });
              };
              if (recorder.state !== 'inactive') {
                recorder.stop();
              } else {
                const mimeType = recorder.mimeType || preferredMime || 'video/webm';
                videoStream.getTracks().forEach((t) => t.stop());
                restoreViewportResolution();
                resolve({ blob: new Blob(chunks, { type: mimeType }), mimeType });
              }
            }),
          cancel: () => {
            recorder.onstop = null;
            if (recorder.state !== 'inactive') recorder.stop();
            videoStream.getTracks().forEach((t) => t.stop());
            restoreViewportResolution();
          },
        };
      },
    }));

    // 1. Initialize Three.js WebGLRenderer, Scene, Lighting, OrbitControls & Pointer Dragging ONCE
    useEffect(() => {
      const mount = canvasMountRef.current;
      const frameEl = frameContainerRef.current;
      if (!mount || !frameEl) return;

      const isSoftwareGl = detectSoftwareGl();
      const renderer = new THREE.WebGLRenderer({
        antialias: true,
        powerPreference: 'high-performance',
        preserveDrawingBuffer: true,
      });
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.15;
      renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
      renderer.shadowMap.enabled = true;
      renderer.shadowMap.type = THREE.PCFSoftShadowMap;
      renderer.localClippingEnabled = true;
      renderer.domElement.style.width = '100%';
      renderer.domElement.style.height = '100%';
      renderer.domElement.style.display = 'block';
      renderer.domElement.style.touchAction = 'none';

      mount.innerHTML = '';
      mount.appendChild(renderer.domElement);

      const handleContextLost = (e: Event) => {
        e.preventDefault();
        setContextLost(true);
      };
      const handleContextRestored = () => {
        setContextLost(false);
      };
      renderer.domElement.addEventListener('webglcontextlost', handleContextLost);
      renderer.domElement.addEventListener('webglcontextrestored', handleContextRestored);

      const scene = new THREE.Scene();
      scene.background = new THREE.Color(0x0b0e14);

      const pmremGenerator = new THREE.PMREMGenerator(renderer);
      const envTex = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
      scene.environment = envTex;
      scene.environmentIntensity = 0.36;
      pmremGenerator.dispose();

      const camera = new THREE.PerspectiveCamera(40, 16 / 9, 0.1, 160);
      const initCam = ENVIRONMENT_META.village.defaultCamera;
      camera.position.set(...initCam.position);

      const controls = new OrbitControls(camera, renderer.domElement);
      controls.target.set(...initCam.target);
      controls.enableDamping = true;
      controls.dampingFactor = 0.07;
      controls.enableRotate = true;
      controls.enablePan = true;
      controls.enableZoom = true;
      controls.screenSpacePanning = false;
      controls.minDistance = 2.0;
      controls.maxDistance = 24;
      controls.maxPolarAngle = Math.PI / 2 - 0.04;
      controls.minPolarAngle = 0.12;
      controls.update();

      const hemiLight = new THREE.HemisphereLight(0x7dd3fc, 0x365314, 0.85);
      hemiLight.position.set(0, 20, 0);
      scene.add(hemiLight);

      const keyLight = new THREE.DirectionalLight(0xffe9c4, 2.45);
      keyLight.position.set(9, 13.5, 9.5);
      keyLight.castShadow = true;
      keyLight.shadow.mapSize.width = 2048;
      keyLight.shadow.mapSize.height = 2048;
      keyLight.shadow.radius = 2.5;
      keyLight.shadow.camera.near = 1;
      keyLight.shadow.camera.far = 40;
      keyLight.shadow.camera.left = -13;
      keyLight.shadow.camera.right = 13;
      keyLight.shadow.camera.top = 13;
      keyLight.shadow.camera.bottom = -13;
      keyLight.shadow.bias = -0.0004;
      keyLight.shadow.normalBias = 0.02;
      scene.add(keyLight);

      const rimLight = new THREE.DirectionalLight(0x93c5fd, 1.05);
      rimLight.position.set(-7, 8, -10);
      scene.add(rimLight);

      // Interactive 3D Transform Gizmo (Move / Rotate / Scale) attached to selected actor
      const transformControls = new TransformControls(camera, renderer.domElement);
      transformControls.setSize(0.85);
      transformControls.setSpace('world');
      transformControls.setColors('#f43f5e', '#22c55e', '#38bdf8', '#facc15');
      const gizmoHelper = transformControls.getHelper();
      gizmoHelper.visible = false;
      scene.add(gizmoHelper);

      // 3D Motion Path Visualizer (only visible in edit mode, never during video export)
      const motionPathViz = new MotionPathVisualizer();
      scene.add(motionPathViz.group);

      // Transparent shadow catcher shown only when a custom background has ground shadows enabled
      const customGroundGeo = new THREE.CircleGeometry(18, 48);
      customGroundGeo.rotateX(-Math.PI / 2);
      const customGroundMat = new THREE.ShadowMaterial({
        color: 0x000000,
        opacity: 0.36,
      });
      const customGroundMesh = new THREE.Mesh(customGroundGeo, customGroundMat);
      customGroundMesh.receiveShadow = true;
      customGroundMesh.visible = false;
      customGroundMesh.position.y = -0.005;
      scene.add(customGroundMesh);

      const maxAnisotropy = Math.max(1, renderer.capabilities.getMaxAnisotropy() || 4);
      const rigs = new Map<string, UnifiedRigEntry>();

      threeRef.current = {
        renderer,
        scene,
        camera,
        controls,
        transformControls,
        gizmoHelper,
        hemiLight,
        keyLight,
        rimLight,
        envHandle: null,
        currentEnvId: null,
        customGroundMesh,
        bgMedia: { key: '', tex: null, video: null },
        rigs,
        motionPathViz,
        camTransitionActive: false,
        maxAnisotropy,
        isSoftwareGl,
      };

      const onControlStart = () => {
        if (threeRef.current) {
          threeRef.current.camTransitionActive = false;
        }
      };
      controls.addEventListener('start', onControlStart);

      let gizmoDragging = false;
      let gizmoWasDragged = false;
      const onGizmoDragChanged = (ev: { value?: unknown }) => {
        const active = Boolean(ev.value);
        gizmoDragging = active;
        if (active) gizmoWasDragged = true;
        controls.enabled = !active;
        const obj = transformControls.object;
        const actorId = obj?.userData?.actorId as string | undefined;
        if (!active && actorId && obj) {
          const entry = rigs.get(actorId);
          const baseY = Number.isFinite(entry?.actor.elevation) ? entry!.actor.elevation! : 0;
          const nx = Number(THREE.MathUtils.clamp(obj.position.x, -7.8, 7.8).toFixed(2));
          const nz = Number(THREE.MathUtils.clamp(obj.position.z, -6.5, 6.5).toFixed(2));
          obj.position.set(nx, baseY, nz);
          const rotY = Number(obj.rotation.y.toFixed(3));
          const sc = Number(THREE.MathUtils.clamp(obj.scale.x, 0.5, 2.5).toFixed(2));
          obj.scale.setScalar(sc);
          propsRef.current.onTransformActor?.(
            actorId,
            { position: [nx, nz], rotationY: rotY, scale: sc },
            true
          );
        }
      };
      const onGizmoObjectChange = () => {
        const obj = transformControls.object;
        const actorId = obj?.userData?.actorId as string | undefined;
        if (!obj || !actorId) return;
        const entry = rigs.get(actorId);
        const baseY = Number.isFinite(entry?.actor.elevation) ? entry!.actor.elevation! : 0;
        const mode = transformControls.getMode();
        if (mode === 'translate') {
          obj.position.y = baseY;
          obj.position.x = THREE.MathUtils.clamp(obj.position.x, -7.8, 7.8);
          obj.position.z = THREE.MathUtils.clamp(obj.position.z, -6.5, 6.5);
        } else if (mode === 'rotate') {
          obj.rotation.x = 0;
          obj.rotation.z = 0;
        } else if (mode === 'scale') {
          const avg = (obj.scale.x + obj.scale.y + obj.scale.z) / 3;
          obj.scale.setScalar(THREE.MathUtils.clamp(avg, 0.5, 2.5));
        }
        propsRef.current.onTransformActor?.(
          actorId,
          {
            position: [
              Number(obj.position.x.toFixed(2)),
              Number(obj.position.z.toFixed(2)),
            ],
            rotationY: Number(obj.rotation.y.toFixed(3)),
            scale: Number(obj.scale.x.toFixed(2)),
          },
          false
        );
      };
      transformControls.addEventListener('dragging-changed', onGizmoDragChanged);
      transformControls.addEventListener('objectChange', onGizmoObjectChange);

      const syncSize = () => {
        if (exportOverrideRef.current) return;
        const w = Math.max(160, Math.floor(frameEl.clientWidth));
        const h = Math.max(160, Math.floor(frameEl.clientHeight));
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        renderer.setSize(w, h, false);
        fitBackgroundTextureCover(threeRef.current?.bgMedia.tex ?? null, w, h);
      };
      syncSizeRef.current = syncSize;
      syncSize();
      const resizeObserver = new ResizeObserver(syncSize);
      resizeObserver.observe(frameEl);

      // Raycasting: Select/Drag Actors (1-finger), Pinch/Twist Scale & Rotate (2-finger), Motion Path Draw
      const raycaster = new THREE.Raycaster();
      let draggingId: string | null = null;
      let draggingBaseY = 0;
      let draggingWaypoint: { actorId: string; index: number; points: Array<[number, number]> } | null = null;
      let freehandDraft: Array<[number, number]> | null = null;
      let pointerDownPos = { x: 0, y: 0 };
      let hasMovedDuringPointer = false;

      const activeTouchPointers = new Map<number, { x: number; y: number }>();
      let pinchState: {
        actorId: string;
        startDist: number;
        startAngle: number;
        startScale: number;
        startRotY: number;
        lastScale: number;
        lastRotY: number;
      } | null = null;

      const updateNdc = (clientX: number, clientY: number) => {
        const rect = renderer.domElement.getBoundingClientRect();
        _pointerNdc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
        _pointerNdc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
      };

      const findActorIdFromObject = (obj: THREE.Object3D | null): string | null => {
        let cur = obj;
        while (cur) {
          if (cur.userData && typeof cur.userData.actorId === 'string') {
            return cur.userData.actorId;
          }
          cur = cur.parent;
        }
        return null;
      };

      const clampGroundPoint = (pt: THREE.Vector3): [number, number] => [
        Number(THREE.MathUtils.clamp(pt.x, -7.8, 7.8).toFixed(2)),
        Number(THREE.MathUtils.clamp(pt.z, -6.5, 6.5).toFixed(2)),
      ];

      const onPointerDown = (ev: PointerEvent) => {
        if (ev.pointerType === 'touch') {
          activeTouchPointers.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });
          if (
            activeTouchPointers.size === 2 &&
            !propsRef.current.isPlaying &&
            propsRef.current.motionPathEditMode === 'idle' &&
            propsRef.current.selectedActorId
          ) {
            const selId = propsRef.current.selectedActorId;
            const entry = rigs.get(selId);
            if (entry) {
              const pts = Array.from(activeTouchPointers.values());
              const hitNearModel = draggingId === selId || (() => {
                for (const p of pts) {
                  updateNdc(p.x, p.y);
                  raycaster.setFromCamera(_pointerNdc, camera);
                  if (raycaster.intersectObject(entry.rig.root, true).length > 0) return true;
                }
                return false;
              })();
              if (hitNearModel) {
                ev.stopImmediatePropagation();
                draggingId = null;
                controls.enabled = false;
                const dx = pts[1].x - pts[0].x;
                const dy = pts[1].y - pts[0].y;
                pinchState = {
                  actorId: selId,
                  startDist: Math.max(20, Math.hypot(dx, dy)),
                  startAngle: Math.atan2(dy, dx),
                  startScale: entry.rig.root.scale.x,
                  startRotY: entry.rig.root.rotation.y,
                  lastScale: entry.rig.root.scale.x,
                  lastRotY: entry.rig.root.rotation.y,
                };
                return;
              }
            }
          }
        }

        if (ev.button !== 0 && ev.pointerType === 'mouse') return;
        if (gizmoDragging || transformControls.axis !== null) {
          return;
        }
        pointerDownPos = { x: ev.clientX, y: ev.clientY };
        hasMovedDuringPointer = false;

        updateNdc(ev.clientX, ev.clientY);
        raycaster.setFromCamera(_pointerNdc, camera);

        const {
          motionPathEditMode: editMode,
          selectedActorId: selId,
          actors: curActors,
          isPlaying: playingNow,
        } = propsRef.current;

        if (!playingNow && selId && editMode === 'pickEnd') {
          ev.stopImmediatePropagation();
          if (raycaster.ray.intersectPlane(_groundPlane, _hitPoint)) {
            const [nx, nz] = clampGroundPoint(_hitPoint);
            const selActor = curActors.find((a) => a.id === selId);
            const existingMp = selActor ? resolveActorMotionPath(selActor) : null;
            const startPt: [number, number] =
              existingMp?.points[0] ?? (selActor ? [...selActor.position] : [0, 0]);
            propsRef.current.onUpdateMotionPathPoints(selId, [startPt, [nx, nz]], {
              commit: true,
              exitEditMode: true,
            });
          }
          return;
        }

        if (!playingNow && selId && editMode === 'drawFreehand') {
          ev.stopImmediatePropagation();
          if (raycaster.ray.intersectPlane(_groundPlane, _hitPoint)) {
            const [nx, nz] = clampGroundPoint(_hitPoint);
            freehandDraft = [[nx, nz]];
            controls.enabled = false;
            motionPathViz.syncLiveFreehand(freehandDraft);
            try {
              renderer.domElement.setPointerCapture(ev.pointerId);
            } catch {
              // ignore
            }
          }
          return;
        }

        // In idle edit mode, check draggable Motion Path waypoint handles first
        if (!playingNow && selId && editMode === 'idle') {
          const handles = motionPathViz.getDraggableHandles();
          if (handles.length > 0) {
            const handleHits = raycaster.intersectObjects(handles, false);
            if (handleHits.length > 0) {
              const wpIdx = handleHits[0].object.userData.waypointIndex;
              const selActor = curActors.find((a) => a.id === selId);
              const existingMp = selActor ? resolveActorMotionPath(selActor) : null;
              if (
                typeof wpIdx === 'number' &&
                existingMp &&
                wpIdx >= 0 &&
                wpIdx < existingMp.points.length
              ) {
                ev.stopImmediatePropagation();
                draggingWaypoint = {
                  actorId: selId,
                  index: wpIdx,
                  points: existingMp.points.map(([x, z]) => [x, z] as [number, number]),
                };
                controls.enabled = false;
                try {
                  renderer.domElement.setPointerCapture(ev.pointerId);
                } catch {
                  // ignore
                }
                return;
              }
            }
          }
        }

        if (editMode === 'addWaypoint') {
          // Let tap add a waypoint in pointerUp while preserving camera drag if user orbits
          return;
        }

        const roots: THREE.Object3D[] = [];
        rigs.forEach(({ rig }) => roots.push(rig.root));

        const hits = raycaster.intersectObjects(roots, true);
        if (hits.length > 0) {
          const hitId = findActorIdFromObject(hits[0].object);
          if (hitId) {
            ev.stopImmediatePropagation();
            draggingId = hitId;
            controls.enabled = false;
            propsRef.current.onSelectActor(hitId);

            const entry = rigs.get(hitId);
            draggingBaseY = Number.isFinite(entry?.actor.elevation) ? entry!.actor.elevation! : 0;
            _dragPlane.set(_yAxis, -draggingBaseY);
            if (raycaster.ray.intersectPlane(_dragPlane, _hitPoint)) {
              if (entry) {
                _dragOffset.set(
                  entry.rig.root.position.x - _hitPoint.x,
                  0,
                  entry.rig.root.position.z - _hitPoint.z
                );
              }
            }
            try {
              renderer.domElement.setPointerCapture(ev.pointerId);
            } catch {
              // ignore
            }
          }
        }
      };

      const onPointerMove = (ev: PointerEvent) => {
        if (ev.pointerType === 'touch' && activeTouchPointers.has(ev.pointerId)) {
          activeTouchPointers.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });
          if (pinchState && activeTouchPointers.size >= 2) {
            const pts = Array.from(activeTouchPointers.values());
            const dx = pts[1].x - pts[0].x;
            const dy = pts[1].y - pts[0].y;
            const dist = Math.max(20, Math.hypot(dx, dy));
            const angle = Math.atan2(dy, dx);
            const nextScale = Number(
              THREE.MathUtils.clamp(
                pinchState.startScale * (dist / pinchState.startDist),
                0.5,
                2.5
              ).toFixed(2)
            );
            const nextRotY = Number(
              (pinchState.startRotY - (angle - pinchState.startAngle)).toFixed(3)
            );
            pinchState.lastScale = nextScale;
            pinchState.lastRotY = nextRotY;
            const entry = rigs.get(pinchState.actorId);
            if (entry) {
              entry.rig.root.scale.setScalar(nextScale);
              entry.rig.root.rotation.y = nextRotY;
            }
            propsRef.current.onTransformActor?.(
              pinchState.actorId,
              { scale: nextScale, rotationY: nextRotY },
              false
            );
            return;
          }
        }
        if (
          Math.abs(ev.clientX - pointerDownPos.x) > 4 ||
          Math.abs(ev.clientY - pointerDownPos.y) > 4
        ) {
          hasMovedDuringPointer = true;
        }

        if (freehandDraft) {
          updateNdc(ev.clientX, ev.clientY);
          raycaster.setFromCamera(_pointerNdc, camera);
          if (raycaster.ray.intersectPlane(_groundPlane, _hitPoint)) {
            const [nx, nz] = clampGroundPoint(_hitPoint);
            const prev = freehandDraft[freehandDraft.length - 1];
            if (!prev || Math.hypot(nx - prev[0], nz - prev[1]) >= 0.22) {
              freehandDraft.push([nx, nz]);
              motionPathViz.syncLiveFreehand(freehandDraft);
            }
          }
          return;
        }

        if (draggingWaypoint) {
          updateNdc(ev.clientX, ev.clientY);
          raycaster.setFromCamera(_pointerNdc, camera);
          if (raycaster.ray.intersectPlane(_groundPlane, _hitPoint)) {
            const [nx, nz] = clampGroundPoint(_hitPoint);
            draggingWaypoint.points[draggingWaypoint.index] = [nx, nz];
            const copy = draggingWaypoint.points.map(([x, z]) => [x, z] as [number, number]);
            propsRef.current.onUpdateMotionPathPoints(draggingWaypoint.actorId, copy, {
              commit: false,
            });
          }
          return;
        }

        if (!draggingId) return;
        updateNdc(ev.clientX, ev.clientY);
        raycaster.setFromCamera(_pointerNdc, camera);

        _dragPlane.set(_yAxis, -draggingBaseY);
        if (raycaster.ray.intersectPlane(_dragPlane, _hitPoint)) {
          const nx = THREE.MathUtils.clamp(_hitPoint.x + _dragOffset.x, -7.8, 7.8);
          const nz = THREE.MathUtils.clamp(_hitPoint.z + _dragOffset.z, -6.5, 6.5);
          const entry = rigs.get(draggingId);
          if (entry) {
            entry.rig.root.position.set(nx, draggingBaseY, nz);
            propsRef.current.onMoveActor(draggingId, Number(nx.toFixed(2)), Number(nz.toFixed(2)));
          }
        }
      };

      const onPointerUp = (ev: PointerEvent) => {
        if (ev.pointerType === 'touch') {
          activeTouchPointers.delete(ev.pointerId);
          if (pinchState && activeTouchPointers.size < 2) {
            const done = pinchState;
            pinchState = null;
            controls.enabled = true;
            propsRef.current.onTransformActor?.(
              done.actorId,
              { scale: done.lastScale, rotationY: done.lastRotY },
              true
            );
            return;
          }
        }

        if (freehandDraft) {
          const raw = freehandDraft;
          freehandDraft = null;
          controls.enabled = true;
          try {
            renderer.domElement.releasePointerCapture(ev.pointerId);
          } catch {
            // ignore
          }
          const selId = propsRef.current.selectedActorId;
          if (selId && raw.length >= 2) {
            const simplified = simplifyFreehandPoints(raw, 26);
            if (simplified.length >= 2) {
              propsRef.current.onUpdateMotionPathPoints(selId, simplified, {
                commit: true,
                exitEditMode: true,
              });
            }
          }
          return;
        }

        if (draggingWaypoint) {
          const dw = draggingWaypoint;
          draggingWaypoint = null;
          controls.enabled = true;
          try {
            renderer.domElement.releasePointerCapture(ev.pointerId);
          } catch {
            // ignore
          }
          const copy = dw.points.map(([x, z]) => [x, z] as [number, number]);
          propsRef.current.onUpdateMotionPathPoints(dw.actorId, copy, {
            commit: true,
          });
          return;
        }

        if (draggingId) {
          const doneId = draggingId;
          const entry = rigs.get(doneId);
          draggingId = null;
          controls.enabled = true;
          try {
            renderer.domElement.releasePointerCapture(ev.pointerId);
          } catch {
            // ignore
          }
          if (hasMovedDuringPointer && entry) {
            const nx = Number(THREE.MathUtils.clamp(entry.rig.root.position.x, -7.8, 7.8).toFixed(2));
            const nz = Number(THREE.MathUtils.clamp(entry.rig.root.position.z, -6.5, 6.5).toFixed(2));
            propsRef.current.onTransformActor?.(doneId, { position: [nx, nz] }, true);
          }
          return;
        }

        if (
          !hasMovedDuringPointer &&
          !propsRef.current.isPlaying &&
          propsRef.current.selectedActorId &&
          propsRef.current.motionPathEditMode === 'addWaypoint'
        ) {
          updateNdc(ev.clientX, ev.clientY);
          raycaster.setFromCamera(_pointerNdc, camera);
          if (raycaster.ray.intersectPlane(_groundPlane, _hitPoint)) {
            const [nx, nz] = clampGroundPoint(_hitPoint);
            propsRef.current.onAppendMotionWaypoint(
              propsRef.current.selectedActorId,
              nx,
              nz
            );
          }
          return;
        }

        if (gizmoWasDragged) {
          gizmoWasDragged = false;
          return;
        }

        if (!hasMovedDuringPointer && propsRef.current.motionPathEditMode === 'idle') {
          updateNdc(ev.clientX, ev.clientY);
          raycaster.setFromCamera(_pointerNdc, camera);
          const roots: THREE.Object3D[] = [];
          rigs.forEach(({ rig }) => roots.push(rig.root));
          const hits = raycaster.intersectObjects(roots, true);
          if (hits.length === 0) {
            propsRef.current.onSelectActor(null);
          }
        }
      };

      renderer.domElement.addEventListener('pointerdown', onPointerDown, { capture: true });
      renderer.domElement.addEventListener('pointermove', onPointerMove);
      renderer.domElement.addEventListener('pointerup', onPointerUp);
      renderer.domElement.addEventListener('pointercancel', onPointerUp);

      const clock = new THREE.Clock();
      let frameId = 0;
      let disposed = false;

      function afterDraw(cb: () => void) {
        const gl = renderer.getContext() as WebGL2RenderingContext;
        const sync = gl.fenceSync ? gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0) : null;
        if (!sync) {
          frameId = window.setTimeout(cb, 80);
          return;
        }
        gl.flush();
        const poll = () => {
          if (disposed) {
            gl.deleteSync(sync);
            return;
          }
          const state = gl.getSyncParameter(sync, gl.SYNC_STATUS);
          if (state === gl.UNSIGNALED) {
            frameId = window.setTimeout(poll, 5);
          } else {
            gl.deleteSync(sync);
            frameId = window.setTimeout(cb, 80);
          }
        };
        frameId = window.setTimeout(poll, 5);
      }

      const tick = () => {
        if (disposed) return;
        const delta = Math.min(clock.getDelta(), 0.1);
        const elapsed = clock.elapsedTime;
        const inst = threeRef.current;

        if (inst) {
          const {
            isPlaying: playing,
            isScrubbing: scrubbing,
            isExporting: exportingProp,
            sceneProgress: sProg,
            sceneDuration: sDur,
            baseCameraPose: baseCam,
            cameraZoom: zoomMode,
            cameraStartTime: camStartRaw,
            cameraEndTime: camEndRaw,
          } = propsRef.current;

          const exportingNow = exportingProp || exportActiveLocalRef.current;
          const safeDur = Math.max(0.5, sDur || 6);
          const sceneTime = sProg * safeDur;
          const camStart = camStartRaw ?? 0;
          const camEnd = camEndRaw ?? safeDur;
          const camSpan = Math.max(0.2, camEnd - camStart);
          const camProg = THREE.MathUtils.clamp((sceneTime - camStart) / camSpan, 0, 1);

          const isTimelineDriving = playing || exportingNow || scrubbing;
          const previewTimeline = isTimelineDriving;

          // Manage 1.5s live one-shot preview whenever an Activity, Motion Path, or Entrance/Exit effect is applied
          const incomingPreview = propsRef.current.liveEffectPreview;
          if (isTimelineDriving) {
            oneShotPreviewRef.current = null;
            if (incomingPreview && incomingPreview.seq > lastPreviewSeqRef.current) {
              lastPreviewSeqRef.current = incomingPreview.seq;
            }
          } else if (incomingPreview && incomingPreview.seq > lastPreviewSeqRef.current) {
            lastPreviewSeqRef.current = incomingPreview.seq;
            const targetActor = propsRef.current.actors.find(
              (a) => a.id === incomingPreview.actorId
            );
            const inDur = THREE.MathUtils.clamp(
              targetActor?.transitions?.entranceDuration ?? 0.8,
              0.3,
              2.0
            );
            const outDur = THREE.MathUtils.clamp(
              targetActor?.transitions?.exitDuration ?? 0.8,
              0.3,
              2.0
            );
            const targetMpSpeed = THREE.MathUtils.clamp(
              targetActor?.motionPath?.speed ?? 1.0,
              0.25,
              3.0
            );
            const previewDur =
              incomingPreview.kind === 'entrance'
                ? Math.max(1.5, inDur + 0.35)
                : incomingPreview.kind === 'exit'
                  ? Math.max(1.5, outDur + 0.25)
                  : incomingPreview.kind === 'motionPath'
                    ? THREE.MathUtils.clamp(1.6 / targetMpSpeed, 0.5, 4.0)
                    : 1.5;

            oneShotPreviewRef.current = {
              actorId: incomingPreview.actorId,
              kind: incomingPreview.kind,
              seq: incomingPreview.seq,
              startedAtMs: performance.now(),
              durationSec: previewDur,
            };
          }

          let activeOneShot = oneShotPreviewRef.current;
          let oneShotElapsed = 0;
          if (activeOneShot) {
            oneShotElapsed = (performance.now() - activeOneShot.startedAtMs) / 1000;
            if (oneShotElapsed >= activeOneShot.durationSec) {
              oneShotPreviewRef.current = null;
              activeOneShot = null;
            }
          }

          if ((playing || (previewTimeline && !inst.camTransitionActive)) && zoomMode !== 'none') {
            _camGoalTarget.set(...baseCam.target);
            _camGoalPos.set(...baseCam.position);
            _zoomDir.copy(_camGoalPos).sub(_camGoalTarget);
            const zoomFactor =
              zoomMode === 'zoomIn'
                ? THREE.MathUtils.lerp(1.0, 0.62, camProg)
                : THREE.MathUtils.lerp(0.7, 1.25, camProg);
            _camGoalPos.copy(_camGoalTarget).addScaledVector(_zoomDir, zoomFactor);
            const k = playing ? 1 - Math.exp(-5.0 * delta) : 1;
            camera.position.lerp(_camGoalPos, k);
            controls.target.lerp(_camGoalTarget, k);
          } else if (inst.camTransitionActive) {
            const k = 1 - Math.exp(-5.5 * delta);
            camera.position.lerp(_camGoalPos, k);
            controls.target.lerp(_camGoalTarget, k);
            if (
              camera.position.distanceTo(_camGoalPos) < 0.03 &&
              controls.target.distanceTo(_camGoalTarget) < 0.03
            ) {
              camera.position.copy(_camGoalPos);
              controls.target.copy(_camGoalTarget);
              inst.camTransitionActive = false;
            }
          }

          controls.update();
          inst.envHandle?.animatedUpdate?.(elapsed);

          const lipAmp = playing ? propsRef.current.audioManager.getLipSyncAmplitude() : -1;

          const travelAnims: AnimationState[] = [
            'Walk',
            'Run',
            'Running & Chasing',
            'Run/Chase',
            'Drive/Ride Forward',
            'Driving',
            'Fly in Sky',
            'Flying',
            'Fly',
            'Sail on Water',
            'Swimming',
            'Swim',
          ];

          // Always hide 3D path guides & transform gizmos during export or active movie playback
          if (playing || exportingNow) {
            inst.motionPathViz.group.visible = false;
            inst.gizmoHelper.visible = false;
          }

          // Keep animations continuously alive at 60fps whenever paused; freeze only while actively dragging scrubber
          const isScrubMode = !playing && scrubbing;

          inst.rigs.forEach((entry) => {
            const { actor } = entry;
            const actStart = actor.startTime ?? 0;
            const actEnd = actor.endTime ?? safeDur;
            const actInWindow = !previewTimeline || (sceneTime >= actStart && sceneTime <= actEnd);
            const actProg = THREE.MathUtils.clamp(
              (sceneTime - actStart) / Math.max(0.2, actEnd - actStart),
              0,
              1
            );

            let activeAnim: AnimationState = actInWindow ? actor.animation : 'Idle';

            let baseX = actor.position[0];
            let baseZ = actor.position[1];
            let baseRotY = actor.rotationY;

            // Motion Path interpolation (Straight, Freehand Curve, Multi-Turn) with Speed Control
            const mp = resolveActorMotionPath(actor);
            const mpSpeed = mp ? THREE.MathUtils.clamp(mp.speed ?? 1.0, 0.25, 3.0) : 1.0;
            if (mp) {
              const mpSig = JSON.stringify({
                m: mp.mode,
                c: mp.cornerStyle || 'rounded',
                p: mp.points,
              });
              if (mpSig !== entry.cachedPathSig) {
                entry.cachedPathSig = mpSig;
                entry.cachedCurve = buildMotionCurve(mp);
                entry.cachedCurveLength = entry.cachedCurve ? entry.cachedCurve.getLength() : 0;
              }
            } else {
              entry.cachedPathSig = '';
              entry.cachedCurve = null;
              entry.cachedCurveLength = 0;
            }

            const actorOneShot =
              activeOneShot && activeOneShot.actorId === actor.id ? activeOneShot : null;

            const resolveTravelAnim = (): AnimationState =>
              actor.actorType === 'vehicle'
                ? actor.kind === 'helicopter' || actor.kind === 'airplane'
                  ? 'Fly in Sky'
                  : actor.kind === 'boat'
                    ? 'Sail on Water'
                    : 'Drive/Ride Forward'
                : actor.actorType === 'animal'
                  ? actor.kind === 'bird'
                    ? 'Fly'
                    : actor.kind === 'fish'
                      ? 'Swim'
                      : mpSpeed >= 1.75
                        ? 'Run/Chase'
                        : 'Walk'
                  : mpSpeed >= 1.75
                    ? 'Run'
                    : 'Walk';

            let isCurrentlyTraversing = false;
            let activePathProg = 0;
            if (actorOneShot?.kind === 'motionPath' && mp && entry.cachedCurve) {
              const oneDur = Math.max(0.4, actorOneShot.durationSec);
              const rawP = THREE.MathUtils.clamp(oneShotElapsed / oneDur, 0, 1);
              const smoothP = rawP * rawP * (3 - 2 * rawP);
              activePathProg = smoothP;
              sampleMotionCurve(entry.cachedCurve, smoothP, _pathPos, _pathTan);
              baseX = _pathPos.x;
              baseZ = _pathPos.z;
              if (entry.cachedCurveLength > 0.05) {
                const targetRotY = Math.atan2(_pathTan.x, _pathTan.z);
                isCurrentlyTraversing = rawP < 0.995;
                _targetQuat.setFromAxisAngle(_yAxis, targetRotY);
                if (!entry.hasSmoothedRot || oneShotElapsed < 0.03) {
                  entry.smoothedQuat.copy(_targetQuat);
                  entry.hasSmoothedRot = true;
                } else {
                  entry.smoothedQuat.slerp(_targetQuat, 1 - Math.exp(-10.5 * Math.min(delta, 0.05)));
                }
                _eulerTmp.setFromQuaternion(entry.smoothedQuat, 'YXZ');
                baseRotY = _eulerTmp.y;
                if (isCurrentlyTraversing && !travelAnims.includes(actor.animation)) {
                  activeAnim = resolveTravelAnim();
                }
              }
            } else if (mp && entry.cachedCurve && previewTimeline) {
              const pathProg = THREE.MathUtils.clamp(actProg * mpSpeed, 0, 1);
              activePathProg = pathProg;
              sampleMotionCurve(entry.cachedCurve, pathProg, _pathPos, _pathTan);
              baseX = _pathPos.x;
              baseZ = _pathPos.z;
              if (entry.cachedCurveLength > 0.05) {
                const targetRotY = Math.atan2(_pathTan.x, _pathTan.z);
                const arrivedAtEnd = pathProg >= 0.999;
                isCurrentlyTraversing = actInWindow && !arrivedAtEnd;
                _targetQuat.setFromAxisAngle(_yAxis, targetRotY);
                if (!entry.hasSmoothedRot || isScrubMode || pathProg <= 0.002) {
                  entry.smoothedQuat.copy(_targetQuat);
                  entry.hasSmoothedRot = true;
                } else {
                  entry.smoothedQuat.slerp(_targetQuat, 1 - Math.exp(-10.5 * Math.min(delta, 0.05)));
                }
                _eulerTmp.setFromQuaternion(entry.smoothedQuat, 'YXZ');
                baseRotY = _eulerTmp.y;
                if (isCurrentlyTraversing && !travelAnims.includes(actor.animation)) {
                  activeAnim = resolveTravelAnim();
                } else if (arrivedAtEnd && actInWindow) {
                  if (
                    activeAnim === 'Walk' ||
                    activeAnim === 'Run' ||
                    activeAnim === 'Running & Chasing' ||
                    activeAnim === 'Run/Chase' ||
                    activeAnim === 'Drive/Ride Forward' ||
                    activeAnim === 'Driving'
                  ) {
                    activeAnim = actor.actorType === 'vehicle' ? 'Parked' : 'Idle';
                  }
                }
              }
            } else {
              entry.smoothedQuat.setFromAxisAngle(_yAxis, baseRotY);
              entry.hasSmoothedRot = true;
            }

            // Apply Entrance & Exit Effects (timeline-synced during playback/scrub, or 1.5s live one-shot preview)
            let effActor = actor;
            let effSceneTime = previewTimeline ? sceneTime : 0;
            let effSceneDur = safeDur;
            let effPlaying = playing;
            let effScrubbing = scrubbing;
            let effExporting = exportingNow;

            if (actorOneShot && (actorOneShot.kind === 'entrance' || actorOneShot.kind === 'exit')) {
              const trCfg = actor.transitions;
              if (actorOneShot.kind === 'entrance' && trCfg && trCfg.entrance !== 'none') {
                const inDur = THREE.MathUtils.clamp(trCfg.entranceDuration ?? 0.8, 0.3, 2.0);
                effSceneDur = Math.max(safeDur, inDur + 2.0);
                effActor = {
                  ...actor,
                  startTime: 0,
                  endTime: effSceneDur,
                  transitions: { ...trCfg, exit: 'none' },
                };
                const animSpan = Math.max(0.3, inDur);
                effSceneTime = Math.min(animSpan, oneShotElapsed);
                effPlaying = true;
                effScrubbing = false;
                effExporting = false;
              } else if (actorOneShot.kind === 'exit' && trCfg && trCfg.exit !== 'none') {
                const outDur = THREE.MathUtils.clamp(trCfg.exitDuration ?? 0.8, 0.3, 2.0);
                effSceneDur = Math.max(safeDur, outDur + 2.0);
                effActor = {
                  ...actor,
                  startTime: 0,
                  endTime: effSceneDur,
                  transitions: { ...trCfg, entrance: 'none' },
                };
                const exitProgress = THREE.MathUtils.clamp(oneShotElapsed / outDur, 0, 0.96);
                effSceneTime = effSceneDur - outDur + exitProgress * outDur;
                effPlaying = true;
                effScrubbing = false;
                effExporting = false;
              }
            }

            const isVisible = entry.transitionCtrl.apply({
              rigRoot: entry.rig.root,
              speechSprite: entry.rig.speechSprite,
              selectionRing: entry.rig.selectionRing,
              actor: effActor,
              sceneTime: effSceneTime,
              sceneDuration: effSceneDur,
              isPlaying: effPlaying,
              isScrubbing: effScrubbing,
              isExporting: effExporting,
              camera,
              baseX,
              baseY: Number.isFinite(actor.elevation) ? actor.elevation : 0,
              baseZ,
              baseRotationY: baseRotY,
              baseScale: actor.scale,
            });

            entry.rig.selectionRing.visible =
              isVisible && !playing && !exportingNow && actor.id === propsRef.current.selectedActorId;

            const propStart = actor.propStartTime ?? 0;
            const propEnd = actor.propEndTime ?? safeDur;
            const propInWindow = !previewTimeline || (sceneTime >= propStart && sceneTime <= propEnd);
            if (entry.kindTag === 'character') {
              if (entry.rig.leftItemObj) entry.rig.leftItemObj.visible = propInWindow;
              if (entry.rig.rightItemObj) entry.rig.rightItemObj.visible = propInWindow;
            }

            const hasDialogue = actor.dialogue.trim().length > 0;
            const voiceStart = actor.voiceStartTime ?? 0;
            const voiceEnd = actor.voiceEndTime ?? safeDur;
            const voiceInWindow = !previewTimeline || (sceneTime >= voiceStart && sceneTime <= voiceEnd);
            entry.rig.speechSprite.visible = isVisible && hasDialogue && voiceInWindow;

            const stepDist =
              entry.prevWorldX !== null && entry.prevWorldZ !== null
                ? Math.hypot(baseX - entry.prevWorldX, baseZ - entry.prevWorldZ)
                : 0;
            entry.prevWorldX = baseX;
            entry.prevWorldZ = baseZ;

            if (!isVisible) return;

            const autoLipSync = playing && hasDialogue && voiceInWindow;

            const isMovingGait = travelAnims.includes(activeAnim);
            const isRunGait =
              activeAnim === 'Run' ||
              activeAnim === 'Running & Chasing' ||
              activeAnim === 'Run/Chase';
            const gaitRate = isMovingGait && mp ? mpSpeed : 1.0;
            entry.gaitClock += delta * gaitRate;
            const animClockTime = isScrubMode ? sceneTime * gaitRate : entry.gaitClock;
            void elapsed;

            // True 1:1 ground distance stride cycle (zero foot sliding on straight, curved & multi-turn paths)
            let stridePhase: number | undefined;
            if (isMovingGait) {
              const strideLen =
                (actor.actorType === 'animal'
                  ? isRunGait
                    ? 1.55
                    : 1.0
                  : isRunGait
                    ? 1.72
                    : 1.12) * Math.max(0.5, actor.scale);
              const strideFreq = (Math.PI * 2) / strideLen;
              if (isCurrentlyTraversing && entry.cachedCurveLength > 0.05) {
                if (isScrubMode) {
                  stridePhase = activePathProg * entry.cachedCurveLength * strideFreq;
                } else {
                  if (stepDist > 0.0002 && stepDist < 1.25) {
                    entry.distanceTraveled += stepDist;
                  }
                  stridePhase = entry.distanceTraveled * strideFreq;
                }
              } else {
                const virtualSpeed = (isRunGait ? 2.75 : 1.45) * gaitRate;
                if (!isScrubMode) {
                  entry.distanceTraveled += delta * virtualSpeed;
                }
                stridePhase = isScrubMode
                  ? sceneTime * virtualSpeed * strideFreq
                  : entry.distanceTraveled * strideFreq;
              }
            }

            if (entry.kindTag === 'character') {
              updateCharacterAnimation(
                entry.rig,
                activeAnim,
                actor.expression,
                animClockTime,
                delta,
                lipAmp,
                autoLipSync,
                isScrubMode,
                gaitRate,
                stridePhase
              );
            } else if (entry.kindTag === 'animal') {
              updateAnimalAnimation(
                entry.rig,
                activeAnim,
                actor.expression,
                animClockTime,
                delta,
                lipAmp,
                autoLipSync,
                gaitRate,
                stridePhase,
                isScrubMode
              );
            } else {
              updatePropOrCustomAnimation(
                entry.rig,
                activeAnim,
                animClockTime,
                delta,
                lipAmp,
                autoLipSync,
                gaitRate,
                stridePhase,
                isScrubMode
              );
            }
          });

          renderer.render(scene, camera);
        }

        if (isSoftwareGl && !exportActiveLocalRef.current && !propsRef.current.isExporting) {
          afterDraw(tick);
        } else {
          frameId = requestAnimationFrame(tick);
        }
      };

      if (isSoftwareGl) {
        renderer.render(scene, camera);
        afterDraw(tick);
      } else {
        frameId = requestAnimationFrame(tick);
      }

      return () => {
        disposed = true;
        cancelAnimationFrame(frameId);
        clearTimeout(frameId);
        resizeObserver.disconnect();
        controls.removeEventListener('start', onControlStart);
        controls.dispose();
        transformControls.removeEventListener('dragging-changed', onGizmoDragChanged);
        transformControls.removeEventListener('objectChange', onGizmoObjectChange);
        transformControls.detach();
        scene.remove(gizmoHelper);
        gizmoHelper.dispose?.();
        transformControls.dispose();
        renderer.domElement.removeEventListener('pointerdown', onPointerDown, { capture: true });
        renderer.domElement.removeEventListener('pointermove', onPointerMove);
        renderer.domElement.removeEventListener('pointerup', onPointerUp);
        renderer.domElement.removeEventListener('pointercancel', onPointerUp);
        renderer.domElement.removeEventListener('webglcontextlost', handleContextLost);
        renderer.domElement.removeEventListener('webglcontextrestored', handleContextRestored);

        if (threeRef.current?.envHandle) {
          scene.remove(threeRef.current.envHandle.group);
          disposeEnvironment(threeRef.current.envHandle);
        }
        if (threeRef.current?.bgMedia) {
          if (threeRef.current.bgMedia.video) {
            threeRef.current.bgMedia.video.pause();
            threeRef.current.bgMedia.video.removeAttribute('src');
            threeRef.current.bgMedia.video.load();
          }
          threeRef.current.bgMedia.tex?.dispose();
        }
        scene.remove(customGroundMesh);
        customGroundGeo.dispose();
        customGroundMat.dispose();
        rigs.forEach((entry) => {
          entry.transitionCtrl.restoreMaterials();
          scene.remove(entry.rig.root);
          if (entry.kindTag === 'character') disposeCharacterRig(entry.rig);
          else if (entry.kindTag === 'animal') disposeAnimalRig(entry.rig);
          else disposePropOrCustomRig(entry.rig);
        });
        rigs.clear();
        scene.remove(motionPathViz.group);
        motionPathViz.dispose();
        envTex.dispose();
        renderer.dispose();
        syncSizeRef.current = null;
        threeRef.current = null;
      };
    }, []);

    // 2. Sync Environment, Lighting Mode & Custom Image/Video Background
    useEffect(() => {
      const inst = threeRef.current;
      if (!inst) return;

      if (inst.currentEnvId !== environment) {
        if (inst.envHandle) {
          inst.scene.remove(inst.envHandle.group);
          disposeEnvironment(inst.envHandle);
        }
        const nextEnv = buildEnvironment(environment, inst.maxAnisotropy);
        inst.scene.add(nextEnv.group);
        inst.envHandle = nextEnv;
        inst.currentEnvId = environment;
      }

      const clearBgMedia = () => {
        if (inst.bgMedia.video) {
          inst.bgMedia.video.pause();
          inst.bgMedia.video.removeAttribute('src');
          inst.bgMedia.video.load();
          inst.bgMedia.video = null;
        }
        if (inst.bgMedia.tex) {
          inst.bgMedia.tex.dispose();
          inst.bgMedia.tex = null;
        }
        inst.bgMedia.key = '';
      };

      const hasCustomBg = Boolean(customBackground?.url);
      if (inst.envHandle) {
        inst.envHandle.group.visible = !hasCustomBg;
        applyLightingMode(
          inst.scene,
          inst.hemiLight,
          inst.keyLight,
          inst.rimLight,
          inst.envHandle,
          lighting,
          hasCustomBg
        );
      }

      inst.customGroundMesh.visible = Boolean(hasCustomBg && customBackground?.showGround);

      if (!customBackground?.url) {
        if (inst.bgMedia.key) {
          clearBgMedia();
          if (inst.envHandle) {
            applyLightingMode(
              inst.scene,
              inst.hemiLight,
              inst.keyLight,
              inst.rimLight,
              inst.envHandle,
              lighting,
              false
            );
          }
        }
        return;
      }

      const nextKey = `${customBackground.mediaType}|${customBackground.url}`;
      if (inst.bgMedia.key === nextKey) {
        if (inst.bgMedia.tex) {
          inst.scene.background = inst.bgMedia.tex;
        }
        return;
      }

      clearBgMedia();
      inst.bgMedia.key = nextKey;

      if (customBackground.mediaType === 'video') {
        const video = document.createElement('video');
        video.src = customBackground.url;
        video.loop = true;
        video.muted = true;
        video.playsInline = true;
        video.crossOrigin = 'anonymous';
        void video.play().catch(() => {});

        const videoTex = new THREE.VideoTexture(video);
        videoTex.colorSpace = THREE.SRGBColorSpace;
        videoTex.minFilter = THREE.LinearFilter;
        videoTex.magFilter = THREE.LinearFilter;
        videoTex.generateMipmaps = false;
        videoTex.anisotropy = inst.maxAnisotropy;

        video.addEventListener('loadedmetadata', () => {
          const el = frameContainerRef.current;
          if (el) {
            fitBackgroundTextureCover(videoTex, el.clientWidth, el.clientHeight);
          }
        });

        inst.bgMedia.video = video;
        inst.bgMedia.tex = videoTex;
        inst.scene.background = videoTex;
      } else {
        const loader = new THREE.TextureLoader();
        loader.load(customBackground.url, (tex) => {
          if (threeRef.current?.bgMedia.key !== nextKey) {
            tex.dispose();
            return;
          }
          tex.colorSpace = THREE.SRGBColorSpace;
          tex.minFilter = THREE.LinearFilter;
          tex.magFilter = THREE.LinearFilter;
          tex.generateMipmaps = false;
          tex.anisotropy = inst.maxAnisotropy;
          const el = frameContainerRef.current;
          if (el) {
            fitBackgroundTextureCover(tex, el.clientWidth, el.clientHeight);
          }
          tex.needsUpdate = true;
          inst.bgMedia.tex = tex;
          inst.scene.background = tex;
        });
      }
    }, [environment, lighting, customBackground]);

    // 3. Sync Camera Pose Transitions
    useEffect(() => {
      const inst = threeRef.current;
      if (!inst || !cameraPoseTrigger) return;
      if (exportActiveLocalRef.current || propsRef.current.isExporting) {
        inst.camTransitionActive = false;
        inst.camera.position.set(...cameraPoseTrigger.pose.position);
        inst.controls.target.set(...cameraPoseTrigger.pose.target);
        inst.controls.update();
        return;
      }
      _camGoalPos.set(...cameraPoseTrigger.pose.position);
      _camGoalTarget.set(...cameraPoseTrigger.pose.target);
      inst.camTransitionActive = true;
    }, [cameraPoseTrigger]);

    // 4. Sync Actors & Walk Path Helper Line
    useEffect(() => {
      const inst = threeRef.current;
      if (!inst) return;

      const activeIds = new Set(actors.map((a) => a.id));

      inst.rigs.forEach((entry, id) => {
        const match = actors.find((a) => a.id === id);
        if (
          !activeIds.has(id) ||
          (match &&
            (match.actorType !== entry.actor.actorType ||
              match.kind !== entry.actor.kind ||
              (match.facialHairOverride ?? 'auto') !==
                (entry.actor.facialHairOverride ?? 'auto') ||
              (match.eyewearOverride ?? 'auto') !==
                (entry.actor.eyewearOverride ?? 'auto')))
        ) {
          inst.scene.remove(entry.rig.root);
          entry.transitionCtrl.restoreMaterials();
          if (entry.kindTag === 'character') disposeCharacterRig(entry.rig);
          else if (entry.kindTag === 'animal') disposeAnimalRig(entry.rig);
          else disposePropOrCustomRig(entry.rig);
          inst.rigs.delete(id);
        }
      });

      for (const actor of actors) {
        let entry = inst.rigs.get(actor.id);
        if (!entry) {
          const transitionCtrl = new ActorTransitionController();
          if (actor.actorType === 'character') {
            const safeKind = (actor.kind === 'twins' ? 'boy' : actor.kind) as CharacterKind;
            const rig = createCharacterRig(safeKind, actor.accentColor, {
              facialHairOverride: actor.facialHairOverride,
              eyewearOverride: actor.eyewearOverride,
            });
            rig.root.userData.actorId = actor.id;
            inst.scene.add(rig.root);
            entry = {
              kindTag: 'character',
              rig,
              actor,
              transitionCtrl,
              cachedPathSig: '',
              cachedCurve: null,
              cachedCurveLength: 0,
              gaitClock: 0,
              distanceTraveled: 0,
              prevWorldX: null,
              prevWorldZ: null,
              smoothedQuat: new THREE.Quaternion().setFromAxisAngle(_yAxis, actor.rotationY),
              hasSmoothedRot: true,
            };
          } else if (actor.actorType === 'animal') {
            const rig = createAnimalRig(actor.kind as AnimalKind, actor.accentColor);
            rig.root.userData.actorId = actor.id;
            inst.scene.add(rig.root);
            entry = {
              kindTag: 'animal',
              rig,
              actor,
              transitionCtrl,
              cachedPathSig: '',
              cachedCurve: null,
              cachedCurveLength: 0,
              gaitClock: 0,
              distanceTraveled: 0,
              prevWorldX: null,
              prevWorldZ: null,
              smoothedQuat: new THREE.Quaternion().setFromAxisAngle(_yAxis, actor.rotationY),
              hasSmoothedRot: true,
            };
          } else if (actor.actorType === 'vehicle') {
            const rig = createVehicleRig(actor.kind as VehicleKind, actor.accentColor);
            rig.root.userData.actorId = actor.id;
            inst.scene.add(rig.root);
            entry = {
              kindTag: 'propOrCustom',
              rig,
              actor,
              transitionCtrl,
              cachedPathSig: '',
              cachedCurve: null,
              cachedCurveLength: 0,
              gaitClock: 0,
              distanceTraveled: 0,
              prevWorldX: null,
              prevWorldZ: null,
              smoothedQuat: new THREE.Quaternion().setFromAxisAngle(_yAxis, actor.rotationY),
              hasSmoothedRot: true,
            };
          } else if (actor.actorType === 'custom' && actor.customBlueprint) {
            const rig = createCustomModelRig(actor.customBlueprint);
            rig.root.userData.actorId = actor.id;
            inst.scene.add(rig.root);
            entry = {
              kindTag: 'propOrCustom',
              rig,
              actor,
              transitionCtrl,
              cachedPathSig: '',
              cachedCurve: null,
              cachedCurveLength: 0,
              gaitClock: 0,
              distanceTraveled: 0,
              prevWorldX: null,
              prevWorldZ: null,
              smoothedQuat: new THREE.Quaternion().setFromAxisAngle(_yAxis, actor.rotationY),
              hasSmoothedRot: true,
            };
          } else {
            const rig = createPropRig(actor.kind as PropKind, actor.accentColor);
            rig.root.userData.actorId = actor.id;
            inst.scene.add(rig.root);
            entry = {
              kindTag: 'propOrCustom',
              rig,
              actor,
              transitionCtrl,
              cachedPathSig: '',
              cachedCurve: null,
              cachedCurveLength: 0,
              gaitClock: 0,
              distanceTraveled: 0,
              prevWorldX: null,
              prevWorldZ: null,
              smoothedQuat: new THREE.Quaternion().setFromAxisAngle(_yAxis, actor.rotationY),
              hasSmoothedRot: true,
            };
          }
          inst.rigs.set(actor.id, entry);
        }

        entry.actor = actor;

        // Keep paused actor positioned at its edit coordinates (Y = 0 ground-locked unless Height adjusted)
        const baseY = Number.isFinite(actor.elevation) ? actor.elevation! : 0;
        if (
          !isPlaying &&
          !isScrubbing &&
          !isExporting &&
          oneShotPreviewRef.current?.actorId !== actor.id
        ) {
          entry.rig.root.position.set(actor.position[0], baseY, actor.position[1]);
          entry.rig.root.rotation.y = actor.rotationY;
          entry.rig.root.scale.setScalar(actor.scale);
        }
        entry.rig.selectionRing.position.y = -baseY / Math.max(0.4, actor.scale) + 0.02;
        entry.rig.selectionRing.visible =
          !isPlaying && !isExporting && actor.id === selectedActorId;

        if (entry.kindTag === 'character') {
          updateCharacterAccentColor(entry.rig, actor.accentColor);
          updateSpeechBubble(entry.rig, actor.dialogue);
          syncCharacterHeldItems(entry.rig, actor.heldItemLeft, actor.heldItemRight);
        } else if (entry.kindTag === 'animal') {
          updateAnimalAccentColor(entry.rig, actor.accentColor);
          updateAnimalSpeechBubble(entry.rig, actor.dialogue);
        } else {
          if (actor.actorType === 'vehicle') {
            updatePropAccentColor(entry.rig, actor.accentColor);
          }
          updatePropSpeechBubble(entry.rig, actor.dialogue);
        }
      }

      applyCrystalTextureSettings(inst.scene, inst.maxAnisotropy);

      // Glowing 3D Motion Path Visualizer (visible in edit mode, hidden during playback & video export)
      const selActor = actors.find((a) => a.id === selectedActorId) || null;
      const selMp = selActor ? resolveActorMotionPath(selActor) : null;
      if (motionPathEditMode !== 'drawFreehand') {
        inst.motionPathViz.sync(selMp, !isPlaying && !isExporting && Boolean(selMp?.enabled));
      }

      // 3D Transform Gizmo attachment & axis lock synchronization
      const shouldShowGizmo =
        !isPlaying &&
        !isScrubbing &&
        !isExporting &&
        motionPathEditMode === 'idle' &&
        Boolean(selectedActorId);
      const selEntry = selectedActorId ? inst.rigs.get(selectedActorId) : undefined;
      if (shouldShowGizmo && selEntry) {
        inst.transformControls.setMode(gizmoMode);
        if (gizmoMode === 'translate') {
          inst.transformControls.showX = true;
          inst.transformControls.showY = false;
          inst.transformControls.showZ = true;
          inst.transformControls.showXZ = true;
          inst.transformControls.showXY = false;
          inst.transformControls.showYZ = false;
        } else if (gizmoMode === 'rotate') {
          inst.transformControls.showX = false;
          inst.transformControls.showY = true;
          inst.transformControls.showZ = false;
          inst.transformControls.showE = false;
          inst.transformControls.showXYZE = false;
        } else {
          inst.transformControls.showX = true;
          inst.transformControls.showY = true;
          inst.transformControls.showZ = true;
          inst.transformControls.showXY = false;
          inst.transformControls.showXZ = false;
          inst.transformControls.showYZ = false;
          inst.transformControls.showE = true;
        }
        if (inst.transformControls.object !== selEntry.rig.root) {
          inst.transformControls.attach(selEntry.rig.root);
        }
        inst.gizmoHelper.visible = true;
      } else {
        inst.transformControls.detach();
        inst.gizmoHelper.visible = false;
      }
    }, [actors, selectedActorId, isPlaying, isScrubbing, isExporting, motionPathEditMode, gizmoMode]);

    // 5. Responsive Aspect Ratio Frame (16:9 / 9:16 / 1:1)
    const [boxSize, setBoxSize] = useState<{ width: number; height: number }>({
      width: 640,
      height: 360,
    });

    useEffect(() => {
      const outer = outerStageRef.current;
      if (!outer) return;

      const recompute = () => {
        const availW = Math.max(180, outer.clientWidth - 16);
        const availH = Math.max(244, outer.clientHeight - 16);
        const targetRatio =
          aspectRatio === '16:9' ? 16 / 9 : aspectRatio === '9:16' ? 9 / 16 : 1;

        let w = availW;
        let h = w / targetRatio;
        if (h > availH) {
          h = availH;
          w = h * targetRatio;
        }
        setBoxSize({ width: Math.floor(w), height: Math.floor(h) });
      };

      recompute();
      const ro = new ResizeObserver(recompute);
      ro.observe(outer);
      return () => ro.disconnect();
    }, [aspectRatio]);

    const handleTriggerPreset = (presetId: string, pose: CameraPose) => {
      setActivePresetId(presetId);
      const inst = threeRef.current;
      if (inst) {
        _camGoalPos.set(...pose.position);
        _camGoalTarget.set(...pose.target);
        inst.camTransitionActive = true;
      }
      onViewportCameraPose?.(pose);
    };

    const handleResetView = () => {
      setActivePresetId(null);
      if (onResetViewportCamera) {
        onResetViewportCamera();
      } else {
        const def = ENVIRONMENT_META[environment].defaultCamera;
        const inst = threeRef.current;
        if (inst) {
          _camGoalPos.set(...def.position);
          _camGoalTarget.set(...def.target);
          inst.camTransitionActive = true;
        }
      }
    };

    const selectedActor = actors.find((a) => a.id === selectedActorId) || null;
    const showEditorOverlays = !isExporting;
    const showGizmoBar =
      showEditorOverlays &&
      !isPlaying &&
      motionPathEditMode === 'idle' &&
      Boolean(selectedActor);

    const rotDeg = selectedActor
      ? ((Math.round((selectedActor.rotationY * 180) / Math.PI) % 360) + 360) % 360
      : 0;
    const actorElevation = selectedActor && Number.isFinite(selectedActor.elevation)
      ? selectedActor.elevation!
      : 0;

    const nudgeSelectedActor = (dx: number, dz: number) => {
      if (!selectedActor || !onTransformActor) return;
      const nx = Number(THREE.MathUtils.clamp(selectedActor.position[0] + dx, -7.8, 7.8).toFixed(2));
      const nz = Number(THREE.MathUtils.clamp(selectedActor.position[1] + dz, -6.5, 6.5).toFixed(2));
      onTransformActor(selectedActor.id, { position: [nx, nz] }, true);
    };

    const setActorRotationDeg = (deg: number, commit: boolean) => {
      if (!selectedActor || !onTransformActor) return;
      const rad = (deg * Math.PI) / 180;
      onTransformActor(selectedActor.id, { rotationY: rad }, commit);
    };

    return (
      <div
        ref={outerStageRef}
        className="relative flex-1 min-h-[170px] sm:min-h-[240px] w-full flex items-center justify-center bg-[#080A0F] overflow-hidden select-none"
      >
        <div
          ref={frameContainerRef}
          style={{ width: boxSize.width, height: boxSize.height }}
          className={`relative rounded-xl overflow-hidden border shadow-2xl bg-[#0B0E14] ${
            motionPathEditMode !== 'idle'
              ? 'border-amber-400 cursor-crosshair'
              : 'border-white/10'
          }`}
        >
          <div ref={canvasMountRef} className="w-full h-full" />

          {/* Floating Camera Angle Preset Bar (hidden during video export) */}
          {showEditorOverlays && (
            <div className="absolute top-2.5 left-2.5 z-10 flex flex-wrap items-center gap-1 p-1 rounded-lg bg-[#0B0E14]/90 border border-white/15 shadow-lg">
              <span className="hidden sm:inline-flex items-center px-1.5 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                <Video className="w-3 h-3 mr-1 text-sky-400" />
                Cam
              </span>
              {VIEWPORT_CAMERA_PRESETS.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => handleTriggerPreset(preset.id, preset.pose)}
                  className={`px-2 py-1 rounded-md text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                    activePresetId === preset.id
                      ? 'bg-sky-500 text-slate-950 font-semibold'
                      : 'text-slate-200 hover:bg-white/10'
                  }`}
                >
                  {preset.label}
                </button>
              ))}
              <button
                type="button"
                onClick={handleResetView}
                title="Reset Camera View"
                className="px-2 py-1 rounded-md text-[11px] font-medium text-amber-300 hover:bg-amber-500/15 flex items-center gap-1 cursor-pointer whitespace-nowrap"
              >
                <RotateCcw className="w-3 h-3" />
                <span className="hidden sm:inline">Reset View</span>
              </button>
            </div>
          )}

          {/* Floating Selected-Object Toolbar: Precision Panel + (Move / Rotate / Scale / Delete) */}
          {showGizmoBar && selectedActor && (
            <div className="pointer-events-none absolute bottom-2 left-2 right-2 z-10 flex flex-col items-start sm:items-center gap-1.5">
              {/* Mode-Specific Precision Controls */}
              <div className="pointer-events-auto max-w-full px-2.5 py-1.5 rounded-xl bg-[#0B0E14]/92 backdrop-blur-sm border border-white/15 shadow-xl flex flex-wrap items-center gap-2">
                {gizmoMode === 'translate' && (
                  <>
                    {/* 4-Way Precision D-Pad */}
                    <div className="flex items-center gap-0.5" role="group" aria-label="Move nudge pad">
                      <button
                        type="button"
                        onClick={() => nudgeSelectedActor(-0.35, 0)}
                        title="Move Left"
                        aria-label="Move Left"
                        className="w-6 h-6 rounded bg-[#1A2233] hover:bg-amber-500 hover:text-slate-950 text-slate-200 flex items-center justify-center cursor-pointer"
                      >
                        <ArrowLeft className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => nudgeSelectedActor(0, -0.35)}
                        title="Move Back"
                        aria-label="Move Back"
                        className="w-6 h-6 rounded bg-[#1A2233] hover:bg-amber-500 hover:text-slate-950 text-slate-200 flex items-center justify-center cursor-pointer"
                      >
                        <ArrowUp className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => nudgeSelectedActor(0, 0.35)}
                        title="Move Forward"
                        aria-label="Move Forward"
                        className="w-6 h-6 rounded bg-[#1A2233] hover:bg-amber-500 hover:text-slate-950 text-slate-200 flex items-center justify-center cursor-pointer"
                      >
                        <ArrowDown className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => nudgeSelectedActor(0.35, 0)}
                        title="Move Right"
                        aria-label="Move Right"
                        className="w-6 h-6 rounded bg-[#1A2233] hover:bg-amber-500 hover:text-slate-950 text-slate-200 flex items-center justify-center cursor-pointer"
                      >
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    {/* Height / Elevation Slider (Y = 0 Ground Lock by default) */}
                    <div className="flex items-center gap-1.5 pl-1 border-l border-white/10">
                      <span className="text-[10px] font-medium text-slate-300 whitespace-nowrap">
                        Height
                      </span>
                      <input
                        type="range"
                        aria-label="Object height elevation"
                        min={0}
                        max={3.5}
                        step={0.05}
                        value={actorElevation}
                        onChange={(e) =>
                          onTransformActor?.(
                            selectedActor.id,
                            { elevation: Number(e.target.value) },
                            false
                          )
                        }
                        onPointerUp={(e) =>
                          onTransformActor?.(
                            selectedActor.id,
                            { elevation: Number((e.target as HTMLInputElement).value) },
                            true
                          )
                        }
                        className="w-20 sm:w-24 studio-range"
                      />
                      <span className="text-[10px] font-mono-tabular text-amber-300 w-8 text-right">
                        {actorElevation.toFixed(1)}m
                      </span>
                      {actorElevation > 0.01 && (
                        <button
                          type="button"
                          onClick={() =>
                            onTransformActor?.(selectedActor.id, { elevation: 0 }, true)
                          }
                          className="px-1.5 py-0.5 rounded bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/40 text-[10px] font-medium text-emerald-200 cursor-pointer whitespace-nowrap"
                        >
                          Ground
                        </button>
                      )}
                    </div>
                  </>
                )}

                {gizmoMode === 'rotate' && (
                  <div className="flex flex-wrap items-center gap-2">
                    <div className="flex items-center gap-1.5">
                      <span className="text-[10px] font-medium text-slate-300">Angle</span>
                      <input
                        type="range"
                        aria-label="Rotate object 0 to 360 degrees"
                        min={0}
                        max={360}
                        step={1}
                        value={rotDeg}
                        onChange={(e) => setActorRotationDeg(Number(e.target.value), false)}
                        onPointerUp={(e) =>
                          setActorRotationDeg(Number((e.target as HTMLInputElement).value), true)
                        }
                        className="w-24 sm:w-32 studio-range"
                      />
                      <span className="text-[10px] font-mono-tabular text-amber-300 w-8 text-right">
                        {rotDeg}°
                      </span>
                    </div>
                    <div className="flex items-center gap-1 pl-1 border-l border-white/10">
                      {(
                        [
                          ['Face Left', 270],
                          ['Face Front', 0],
                          ['Face Right', 90],
                        ] as Array<[string, number]>
                      ).map(([label, deg]) => (
                        <button
                          key={label}
                          type="button"
                          onClick={() => setActorRotationDeg(deg, true)}
                          className={`px-2 py-0.5 rounded text-[10px] font-medium border cursor-pointer whitespace-nowrap ${
                            Math.abs(rotDeg - deg) <= 4
                              ? 'bg-amber-500 text-slate-950 border-amber-400 font-semibold'
                              : 'bg-[#1A2233] text-slate-200 border-white/10 hover:bg-[#232E44]'
                          }`}
                        >
                          {label}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {gizmoMode === 'scale' && (
                  <div className="flex items-center gap-2">
                    <span className="text-[10px] font-medium text-slate-300 whitespace-nowrap">
                      Size
                    </span>
                    <input
                      type="range"
                      aria-label="Scale object 0.5x to 2.5x"
                      min={0.5}
                      max={2.5}
                      step={0.05}
                      value={selectedActor.scale}
                      onChange={(e) =>
                        onTransformActor?.(
                          selectedActor.id,
                          { scale: Number(e.target.value) },
                          false
                        )
                      }
                      onPointerUp={(e) =>
                        onTransformActor?.(
                          selectedActor.id,
                          { scale: Number((e.target as HTMLInputElement).value) },
                          true
                        )
                      }
                      className="w-28 sm:w-36 studio-range"
                    />
                    <span className="text-[10px] font-mono-tabular text-amber-300 w-9 text-right">
                      {selectedActor.scale.toFixed(2)}x
                    </span>
                  </div>
                )}
              </div>

              {/* Bottom Mode & Single Stage Delete Toolbar */}
              <div className="pointer-events-auto flex items-center gap-1 p-1 rounded-xl bg-[#0B0E14]/92 backdrop-blur-sm border border-white/15 shadow-lg">
                {(
                  [
                    { mode: 'translate' as TransformControlsMode, label: 'Move', icon: <Move className="w-3 h-3" /> },
                    { mode: 'rotate' as TransformControlsMode, label: 'Rotate', icon: <RotateCw className="w-3 h-3" /> },
                    { mode: 'scale' as TransformControlsMode, label: 'Scale', icon: <Maximize2 className="w-3 h-3" /> },
                  ]
                ).map((item) => (
                  <button
                    key={item.mode}
                    type="button"
                    onClick={() => setGizmoMode(item.mode)}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-medium flex items-center gap-1 transition-colors cursor-pointer ${
                      gizmoMode === item.mode
                        ? 'bg-amber-500 text-slate-950 font-semibold'
                        : 'text-slate-200 hover:bg-white/10'
                    }`}
                  >
                    {item.icon}
                    <span>{item.label}</span>
                  </button>
                ))}
                {onDeleteActor && (
                  <button
                    type="button"
                    onClick={() => onDeleteActor(selectedActor.id)}
                    title={`Delete ${selectedActor.name}`}
                    className="ml-0.5 px-2.5 py-1 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-[11px] font-semibold flex items-center gap-1 transition-colors cursor-pointer"
                  >
                    <Trash2 className="w-3 h-3" />
                    <span>Delete</span>
                  </button>
                )}
              </div>
            </div>
          )}

          {motionPathEditMode !== 'idle' && (
            <div className="pointer-events-none absolute top-12 left-1/2 -translate-x-1/2 px-3 py-1 rounded-lg bg-[#0B0E14]/90 border border-amber-500/50 text-xs font-medium text-amber-300 whitespace-nowrap">
              {motionPathEditMode === 'pickEnd'
                ? 'Tap 3D ground to set End Point (B)'
                : motionPathEditMode === 'drawFreehand'
                  ? 'Drag with mouse or finger on 3D ground to draw path'
                  : 'Tap 3D ground to add corner waypoints'}
            </div>
          )}

          {contextLost && (
            <div className="absolute inset-0 flex flex-col items-center justify-center bg-[#0B0E14]/95 text-center p-6">
              <p className="text-sm font-medium text-slate-200">
                3D graphics context paused
              </p>
              <p className="text-xs text-slate-400 mt-1">
                Restoring WebGL rendering surface...
              </p>
            </div>
          )}
        </div>
      </div>
    );
  }
);
