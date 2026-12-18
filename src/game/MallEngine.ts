import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { SoundEngine } from './audio';
import {
  ENEMY_CONFIGS,
  MAX_WAVES,
  WEAPON_ORDER,
  WEAPON_SPECS,
  applyReload,
  computeShotDamage,
  createInitialWeaponStates,
  getWaveDefinition,
} from './combat';
import {
  ENEMY_SPAWN_POINTS,
  LEVEL_BOXES,
  LEVEL_RAMPS,
  LEVEL_SIGNS,
  PICKUP_SPAWNS,
  PLAYER_SPAWN,
  RANGE_TARGET_SPAWNS,
  getZoneNameAt,
} from './levelData';
import {
  type EnemyVisualRig,
  type RangeTargetRig,
  type WeaponViewmodelRig,
  buildEnemyMesh,
  buildPickupMesh,
  buildPlanterTree,
  buildRangeTarget,
  buildWeaponViewmodel,
} from './meshes';
import {
  castRayAgainstBoxes,
  getFloorSupportAt,
  hasLineOfSight,
  rayIntersectsSphere,
  resolveCylinderCollisions,
} from './physics';
import { type MallTextureSet, createMallTextureSet, createSignTexture } from './textures';
import type {
  EnemyArchetype,
  GameState,
  HudSnapshot,
  RunSummary,
  WeaponId,
  WeaponRuntimeState,
} from './types';

interface ActiveEnemy {
  id: number;
  archetype: EnemyArchetype;
  x: number;
  y: number;
  z: number;
  vx: number;
  vz: number;
  yaw: number;
  hp: number;
  maxHp: number;
  speed: number;
  damage: number;
  aiState: 'seek' | 'strafe' | 'windup' | 'cooldown' | 'ko';
  stateTimer: number;
  hitFlashTimer: number;
  koTimer: number;
  hasToken: boolean;
  strafeDir: number;
  strideAccum: number;
  rig: EnemyVisualRig;
}

interface ActivePickup {
  id: string;
  kind: 'medkit' | 'ammo';
  x: number;
  y: number;
  z: number;
  active: boolean;
  respawnTimer: number;
  mesh: THREE.Group;
}

interface ActiveRangeTarget {
  id: string;
  x: number;
  y: number;
  z: number;
  downTimer: number;
  rig: RangeTargetRig;
}

interface ParticleSlot {
  active: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
  size: number;
}

interface TracerSlot {
  active: boolean;
  life: number;
  maxLife: number;
  mesh: THREE.Mesh;
}

export interface MallEngineCallbacks {
  onHudUpdate: (snapshot: HudSnapshot) => void;
  onGameStateChange: (state: GameState, summary?: RunSummary) => void;
}

const MAX_PARTICLES = 128;
const MAX_TRACERS = 16;
const MAX_ATTACK_TOKENS = 3;
const PLAYER_RADIUS = 0.38;
const STAND_EYE_HEIGHT = 1.62;
const CROUCH_EYE_HEIGHT = 1.05;
const GRAVITY = 22.0;
const JUMP_SPEED = 7.6;

// Reusable scratch math helpers outside loop (zero GC in rAF)
const _scratchMatrix = new THREE.Matrix4();
const _scratchPos = new THREE.Vector3();
const _scratchQuat = new THREE.Quaternion();
const _scratchScale = new THREE.Vector3();
const _scratchColor = new THREE.Color();
const _scratchDir = new THREE.Vector3();
const _scratchForward = new THREE.Vector3();
const _scratchRight = new THREE.Vector3();
const _upVec = new THREE.Vector3(0, 1, 0);

function detectSoftwareWebGL(): boolean {
  const probe = document.createElement('canvas');
  const gl = probe.getContext('webgl2');
  if (!gl) return true;
  const ext = gl.getExtension('WEBGL_debug_renderer_info');
  const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
  const gpu = String(gl.getParameter(param));
  gl.getExtension('WEBGL_lose_context')?.loseContext();
  return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
}

/**
 * Scales BoxGeometry UVs per face so architectural concrete/terrazzo grids stay metric-accurate
 * while sharing a single material across all boxes of a role.
 */
function createTiledBoxGeometry(w: number, h: number, d: number, tileMeters = 2): THREE.BoxGeometry {
  const geo = new THREE.BoxGeometry(w, h, d);
  const uv = geo.attributes.uv;
  // BoxGeometry face order: +X (d x h), -X (d x h), +Y (w x d), -Y (w x d), +Z (w x h), -Z (w x h)
  const faceDims: Array<[number, number]> = [
    [d, h],
    [d, h],
    [w, d],
    [w, d],
    [w, h],
    [w, h],
  ];
  for (let face = 0; face < 6; face++) {
    const [fw, fh] = faceDims[face];
    const su = Math.max(0.25, fw / tileMeters);
    const sv = Math.max(0.25, fh / tileMeters);
    const base = face * 4;
    for (let v = 0; v < 4; v++) {
      uv.setXY(base + v, uv.getX(base + v) * su, uv.getY(base + v) * sv);
    }
  }
  uv.needsUpdate = true;
  return geo;
}

export class MallEngine {
  private container: HTMLElement;
  private callbacks: MallEngineCallbacks;
  public readonly sound = new SoundEngine();

  private isSoftwareGl = false;
  private renderer!: THREE.WebGLRenderer;
  private scene!: THREE.Scene;
  private camera!: THREE.PerspectiveCamera;
  private textures!: MallTextureSet;
  private disposableGeometries: THREE.BufferGeometry[] = [];
  private disposableMaterials: THREE.Material[] = [];
  private disposableTextures: THREE.Texture[] = [];

  // Viewmodel rig attached to camera
  private weaponPivot!: THREE.Group;
  private weaponRigs!: Record<WeaponId, WeaponViewmodelRig>;
  private muzzleTimer = 0;

  // Pooled particles & tracers
  private particleMesh!: THREE.InstancedMesh;
  private particles: ParticleSlot[] = [];
  private particleCursor = 0;
  private tracers: TracerSlot[] = [];
  private tracerCursor = 0;

  // Actors & props
  private enemies: ActiveEnemy[] = [];
  private nextEnemyId = 1;
  private pickups: ActivePickup[] = [];
  private rangeTargets: ActiveRangeTarget[] = [];

  // Game state
  private gameState: GameState = 'title';
  private wave = 1;
  private waveClearPauseTimer = 0;
  private waveBannerText: string | null = null;
  private waveBannerTimer = 0;
  private score = 0;
  private bestScore = 0;
  private kills = 0;
  private headshots = 0;
  private shotsFired = 0;
  private shotsHit = 0;
  private elapsedSec = 0;
  private titleTime = 0;

  // Player state
  private playerX = PLAYER_SPAWN.x;
  private playerY = PLAYER_SPAWN.y;
  private playerZ = PLAYER_SPAWN.z;
  private playerVx = 0;
  private playerVy = 0;
  private playerVz = 0;
  private yaw = PLAYER_SPAWN.yaw;
  private pitch = 0;
  private grounded = true;
  private coyoteTimer = 0;
  private jumpBufferTimer = 0;
  private eyeHeight = STAND_EYE_HEIGHT;
  private hp = 100;
  private maxHp = 100;
  private stamina = 100;
  private strideDist = 0;
  private lastStepDist = 0;

  // Combat & juice state
  private activeWeapon: WeaponId = 'carbine';
  private weaponStates: Record<WeaponId, WeaponRuntimeState> = createInitialWeaponStates();
  private fireCooldown = 0;
  private reloadTimer = 0;
  private isReloading = false;
  private recoilPitchOffset = 0;
  private weaponKickOffset = 0;
  private trauma = 0;
  private hitstopTimer = 0;
  private damageFlash = 0;
  private hitMarkerKind: 'none' | 'body' | 'head' | 'kill' = 'none';
  private hitMarkerTimer = 0;
  private defeatDelayTimer = 0;
  private pendingDefeat = false;

  // Input state
  private heldKeys = new Set<string>();
  private mouseDown = false;
  private semiAutoPending = false;
  private pointerLocked = false;

  // Loop & lifecycle
  private frameId = 0;
  private lastFrameMs = 0;
  private hudEmitAccum = 0;
  private disposed = false;
  private resizeObserver: ResizeObserver | null = null;

  constructor(container: HTMLElement, callbacks: MallEngineCallbacks) {
    this.container = container;
    this.callbacks = callbacks;

    try {
      const savedBest = localStorage.getItem('atrium04_best_score');
      if (savedBest) this.bestScore = Math.max(0, parseInt(savedBest, 10) || 0);
    } catch {
      // ignore storage failure
    }

    this.initRendererAndScene();
    this.buildMallArchitecture();
    this.buildPickupsAndTargets();
    this.buildViewmodels();
    this.buildParticleAndTracerPools();
    this.bindEvents();

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    this.lastFrameMs = performance.now();
    this.emitHud(true);
    this.scheduleNextFrame();
  }

  private initRendererAndScene(): void {
    this.isSoftwareGl = detectSoftwareWebGL();
    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    const width = Math.max(320, this.container.clientWidth || window.innerWidth);
    const height = Math.max(240, this.container.clientHeight || window.innerHeight);
    this.renderer.setSize(width, height);
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    const skyHorizon = new THREE.Color(0xdbe3ec);
    this.scene.background = skyHorizon;
    this.scene.fog = new THREE.FogExp2(0xdbe3ec, 0.0085);

    const pmremGenerator = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
    pmremGenerator.dispose();

    this.camera = new THREE.PerspectiveCamera(75, width / height, 0.1, 140);
    this.camera.rotation.order = 'YXZ';
    this.scene.add(this.camera);

    // 3-Point Warm/Cool Mall Skylight Rig
    const hemi = new THREE.HemisphereLight(0xdbeafe, 0x475569, 0.85);
    this.scene.add(hemi);

    const sunKey = new THREE.DirectionalLight(0xfff1d6, 1.85);
    sunKey.position.set(18, 34, 14);
    sunKey.castShadow = !this.isSoftwareGl;
    sunKey.shadow.mapSize.set(1024, 1024);
    sunKey.shadow.camera.near = 4;
    sunKey.shadow.camera.far = 90;
    sunKey.shadow.camera.left = -36;
    sunKey.shadow.camera.right = 36;
    sunKey.shadow.camera.top = 38;
    sunKey.shadow.camera.bottom = -38;
    sunKey.shadow.bias = -0.0005;
    sunKey.shadow.normalBias = 0.02;
    this.scene.add(sunKey);

    const coolRim = new THREE.DirectionalLight(0xbfdbfe, 0.55);
    coolRim.position.set(-20, 18, -22);
    this.scene.add(coolRim);

    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    this.textures = createMallTextureSet(maxAniso);
  }

  private trackGeo<T extends THREE.BufferGeometry>(g: T): T {
    this.disposableGeometries.push(g);
    return g;
  }

  private trackMat<T extends THREE.Material>(m: T): T {
    this.disposableMaterials.push(m);
    return m;
  }

  private buildMallArchitecture(): void {
    const floorMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        map: this.textures.floorTerrazzo,
        bumpMap: this.textures.wallBump,
        bumpScale: 0.008,
        roughness: 0.42,
        metalness: 0.06,
      }),
    );

    const wallMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        map: this.textures.wallGrid,
        bumpMap: this.textures.wallBump,
        bumpScale: 0.015,
        roughness: 0.78,
        metalness: 0.04,
      }),
    );

    const pillarMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x9aa4b2,
        map: this.textures.wallGrid,
        bumpMap: this.textures.wallBump,
        bumpScale: 0.012,
        roughness: 0.58,
        metalness: 0.16,
      }),
    );

    const mezzMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        map: this.textures.mezzFloor,
        bumpMap: this.textures.wallBump,
        bumpScale: 0.012,
        roughness: 0.62,
        metalness: 0.08,
      }),
    );

    const coverMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x64748b,
        map: this.textures.wallGrid,
        roughness: 0.72,
        metalness: 0.1,
      }),
    );

    const accentCoverMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        map: this.textures.accentCover,
        roughness: 0.55,
        metalness: 0.08,
      }),
    );

    const kioskMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x334155,
        roughness: 0.48,
        metalness: 0.35,
      }),
    );

    const trussMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x1e293b,
        roughness: 0.32,
        metalness: 0.82,
      }),
    );

    const glassRailMat = this.trackMat(
      new THREE.MeshPhysicalMaterial({
        color: 0xbae6fd,
        roughness: 0.12,
        metalness: 0.05,
        transparent: true,
        opacity: 0.34,
        depthWrite: false,
      }),
    );

    // Main Terrazzo Mall Ground Floor (66m x 74m)
    const groundGeo = this.trackGeo(new THREE.PlaneGeometry(66, 74));
    groundGeo.rotateX(-Math.PI / 2);
    const groundUv = groundGeo.attributes.uv;
    for (let i = 0; i < groundUv.count; i++) {
      groundUv.setXY(i, groundUv.getX(i) * 33, groundUv.getY(i) * 37);
    }
    const groundMesh = new THREE.Mesh(groundGeo, floorMat);
    groundMesh.receiveShadow = true;
    this.scene.add(groundMesh);

    // Central Atrium Decorative Inset Ring (offset +0.02m on Y to prevent Z-fighting)
    const ringGeo = this.trackGeo(new THREE.RingGeometry(5.6, 6.2, 48));
    ringGeo.rotateX(-Math.PI / 2);
    const ringMesh = new THREE.Mesh(
      ringGeo,
      this.trackMat(
        new THREE.MeshStandardMaterial({
          color: 0xf59e0b,
          roughness: 0.45,
          metalness: 0.35,
          polygonOffset: true,
          polygonOffsetFactor: -1,
          polygonOffsetUnits: -1,
        }),
      ),
    );
    ringMesh.position.y = 0.02;
    this.scene.add(ringMesh);

    // Fountain Water Surface inside fountain_basin (y = 1.12m)
    const waterGeo = this.trackGeo(new THREE.PlaneGeometry(5.4, 5.4));
    waterGeo.rotateX(-Math.PI / 2);
    const waterMesh = new THREE.Mesh(
      waterGeo,
      this.trackMat(
        new THREE.MeshStandardMaterial({
          color: 0x38bdf8,
          emissive: 0x0284c7,
          emissiveIntensity: 0.28,
          roughness: 0.08,
          metalness: 0.2,
          transparent: true,
          opacity: 0.82,
        }),
      ),
    );
    waterMesh.position.y = 1.12;
    this.scene.add(waterMesh);

    // Construct all architectural boxes from LEVEL_BOXES
    for (const b of LEVEL_BOXES) {
      let mat = wallMat;
      let tileSize = 2;
      if (b.role === 'pillar') mat = pillarMat;
      else if (b.role === 'mezzanine') mat = mezzMat;
      else if (b.role === 'cover') mat = coverMat;
      else if (b.role === 'accent_cover') {
        mat = accentCoverMat;
        tileSize = 1.5;
      } else if (b.role === 'kiosk') mat = kioskMat;
      else if (b.role === 'skylight_frame') mat = trussMat;
      else if (b.role === 'railing') {
        // Build composite curb + glass balustrade + brushed metal handrail!
        const curbH = 0.22;
        const curbGeo = this.trackGeo(createTiledBoxGeometry(b.w, curbH, b.d, 2));
        const curb = new THREE.Mesh(curbGeo, pillarMat);
        curb.position.set(b.x, b.y - b.h * 0.5 + curbH * 0.5, b.z);
        curb.castShadow = true;
        curb.receiveShadow = true;
        this.scene.add(curb);

        const glassH = b.h - curbH - 0.08;
        const glassW = b.w > b.d ? b.w : 0.08;
        const glassD = b.d > b.w ? b.d : 0.08;
        const glassGeo = this.trackGeo(new THREE.BoxGeometry(glassW, glassH, glassD));
        const glass = new THREE.Mesh(glassGeo, glassRailMat);
        glass.position.set(b.x, b.y - b.h * 0.5 + curbH + glassH * 0.5, b.z);
        glass.renderOrder = 2;
        this.scene.add(glass);

        const railGeo = this.trackGeo(new THREE.BoxGeometry(b.w * 0.99, 0.08, b.d * 0.99));
        const topRail = new THREE.Mesh(railGeo, trussMat);
        topRail.position.set(b.x, b.y + b.h * 0.5 - 0.04, b.z);
        this.scene.add(topRail);
        continue;
      }

      const geo = this.trackGeo(createTiledBoxGeometry(b.w, b.h, b.d, tileSize));
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(b.x, b.y, b.z);
      mesh.castShadow = b.role !== 'wall' || b.y < 10;
      mesh.receiveShadow = true;
      this.scene.add(mesh);
    }

    // Build Sloped Escalator Ramps matching LEVEL_RAMPS
    const escMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        map: this.textures.escalatorTread,
        roughness: 0.42,
        metalness: 0.55,
      }),
    );

    for (const r of LEVEL_RAMPS) {
      const lenZ = r.maxZ - r.minZ;
      const lenX = r.maxX - r.minX;
      const rise = r.endY - r.startY;
      const hyp = Math.sqrt(lenZ * lenZ + rise * rise);
      const slopeAngle = Math.atan2(rise, lenZ);

      const rampGeo = this.trackGeo(createTiledBoxGeometry(lenX, 0.32, hyp, 1.5));
      const rampMesh = new THREE.Mesh(rampGeo, escMat);
      rampMesh.position.set(
        (r.minX + r.maxX) * 0.5,
        (r.startY + r.endY) * 0.5 - 0.14,
        (r.minZ + r.maxZ) * 0.5,
      );
      rampMesh.rotation.x = -slopeAngle;
      rampMesh.castShadow = true;
      rampMesh.receiveShadow = true;
      this.scene.add(rampMesh);
    }

    // Add Planter Foliage Trees on the 4 Atrium Planters
    const planterCoords: Array<[number, number]> = [
      [-7.2, -8.5],
      [7.2, -8.5],
      [-7.2, 8.5],
      [7.2, 8.5],
    ];
    for (const [px, pz] of planterCoords) {
      this.scene.add(buildPlanterTree(px, 1.05, pz));
    }

    // Add Mall Architectural Signage
    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    for (const s of LEVEL_SIGNS) {
      const signTex = createSignTexture(s.text, s.subtext, s.accentColor, maxAniso);
      this.disposableTextures.push(signTex);
      const signMat = this.trackMat(
        new THREE.MeshStandardMaterial({
          map: signTex,
          emissive: 0xffffff,
          emissiveMap: signTex,
          emissiveIntensity: 0.45,
          roughness: 0.35,
          metalness: 0.2,
        }),
      );
      const signGeo = this.trackGeo(new THREE.BoxGeometry(s.w, s.h, 0.12));
      const signMesh = new THREE.Mesh(signGeo, signMat);
      signMesh.position.set(s.x, s.y, s.z);
      signMesh.rotation.y = s.rotY;
      this.scene.add(signMesh);
    }

    // Concourse ceiling recessed light panels under Mezzanine soffits (y = 3.58m)
    const lightStripMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        emissive: 0xf8fafc,
        emissiveIntensity: 1.15,
        roughness: 0.2,
      }),
    );
    const stripGeo = this.trackGeo(new THREE.BoxGeometry(4.2, 0.06, 0.42));
    const stripCoords: Array<[number, number]> = [
      [-6.5, 20.5],
      [6.5, 20.5],
      [0, 26.5],
      [-6.5, -20.5],
      [6.5, -20.5],
      [0, -26.5],
    ];
    for (const [lx, lz] of stripCoords) {
      const strip = new THREE.Mesh(stripGeo, lightStripMat);
      strip.position.set(lx, 3.58, lz);
      this.scene.add(strip);
    }
  }

  private buildPickupsAndTargets(): void {
    for (const pk of PICKUP_SPAWNS) {
      const mesh = buildPickupMesh(pk.kind, this.textures.contactShadow);
      mesh.position.set(pk.x, pk.y, pk.z);
      this.scene.add(mesh);
      this.pickups.push({
        id: pk.id,
        kind: pk.kind,
        x: pk.x,
        y: pk.y,
        z: pk.z,
        active: true,
        respawnTimer: 0,
        mesh,
      });
    }

    for (const rt of RANGE_TARGET_SPAWNS) {
      const rig = buildRangeTarget(rt.x, rt.y, rt.z, rt.rotY);
      this.scene.add(rig.root);
      this.rangeTargets.push({
        id: rt.id,
        x: rt.x,
        y: rt.y,
        z: rt.z,
        downTimer: 0,
        rig,
      });
    }
  }

  private buildViewmodels(): void {
    this.weaponPivot = new THREE.Group();
    this.weaponPivot.position.set(0.24, -0.22, -0.40);
    this.weaponPivot.visible = false;
    this.camera.add(this.weaponPivot);

    this.weaponRigs = {
      carbine: buildWeaponViewmodel('carbine'),
      shotgun: buildWeaponViewmodel('shotgun'),
      sidearm: buildWeaponViewmodel('sidearm'),
    };

    for (const id of WEAPON_ORDER) {
      const rig = this.weaponRigs[id];
      rig.group.visible = id === this.activeWeapon;
      this.weaponPivot.add(rig.group);
    }
  }

  private buildParticleAndTracerPools(): void {
    const pGeo = this.trackGeo(new THREE.BoxGeometry(1, 1, 1));
    const pMat = this.trackMat(
      new THREE.MeshBasicMaterial({
        color: 0xffffff,
      }),
    );
    this.particleMesh = new THREE.InstancedMesh(pGeo, pMat, MAX_PARTICLES);
    this.particleMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.particleMesh.frustumCulled = false;

    for (let i = 0; i < MAX_PARTICLES; i++) {
      this.particles.push({
        active: false,
        x: 0,
        y: -50,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        life: 0,
        maxLife: 0.3,
        size: 0.08,
      });
      _scratchMatrix.makeScale(0, 0, 0);
      this.particleMesh.setMatrixAt(i, _scratchMatrix);
      this.particleMesh.setColorAt(i, _scratchColor.setHex(0xfbbf24));
    }
    this.particleMesh.instanceMatrix.needsUpdate = true;
    if (this.particleMesh.instanceColor) this.particleMesh.instanceColor.needsUpdate = true;
    this.scene.add(this.particleMesh);

    const tracerGeo = this.trackGeo(new THREE.CylinderGeometry(0.014, 0.014, 1, 5));
    tracerGeo.rotateX(Math.PI / 2);
    tracerGeo.translate(0, 0, 0.5);
    for (let i = 0; i < MAX_TRACERS; i++) {
      const mat = this.trackMat(
        new THREE.MeshBasicMaterial({
          color: 0xfde047,
          transparent: true,
          opacity: 0.85,
          depthWrite: false,
        }),
      );
      const mesh = new THREE.Mesh(tracerGeo, mat);
      mesh.visible = false;
      this.scene.add(mesh);
      this.tracers.push({ active: false, life: 0, maxLife: 0.08, mesh });
    }
  }

  private bindEvents(): void {
    const canvas = this.renderer.domElement;

    const handleResize = () => {
      if (this.disposed) return;
      const w = Math.max(320, this.container.clientWidth || window.innerWidth);
      const h = Math.max(240, this.container.clientHeight || window.innerHeight);
      this.camera.aspect = w / h;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(w, h);
    };
    window.addEventListener('resize', handleResize);
    if (typeof ResizeObserver !== 'undefined') {
      this.resizeObserver = new ResizeObserver(handleResize);
      this.resizeObserver.observe(this.container);
    }

    const onKeyDown = (e: KeyboardEvent) => {
      if (this.disposed) return;
      if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) {
        if (this.gameState === 'playing') e.preventDefault();
      }

      if (e.code === 'KeyM' && !e.repeat) {
        this.sound.toggleMute();
      }

      if (this.gameState === 'playing' && !e.repeat) {
        if (e.code === 'Escape' || e.code === 'KeyP') {
          this.pauseGame();
          return;
        }
        if (e.code === 'Space') {
          this.jumpBufferTimer = 0.12;
        }
        if (e.code === 'Digit1') this.switchWeapon('carbine');
        if (e.code === 'Digit2') this.switchWeapon('shotgun');
        if (e.code === 'Digit3') this.switchWeapon('sidearm');
        if (e.code === 'KeyR') this.startReload();
        if (e.code === 'KeyF') {
          this.semiAutoPending = true;
        }
      } else if (this.gameState === 'paused' && !e.repeat) {
        if (e.code === 'Escape' || e.code === 'KeyP') {
          this.resumeGame();
          return;
        }
      }

      this.heldKeys.add(e.code);
    };

    const onKeyUp = (e: KeyboardEvent) => {
      this.heldKeys.delete(e.code);
    };

    const onMouseDown = (e: MouseEvent) => {
      if (this.disposed || this.gameState !== 'playing') return;
      if (e.button !== 0) return;
      // Ignore clicks on HUD buttons
      const target = e.target as HTMLElement | null;
      if (target && target.closest('button')) return;

      if (!this.pointerLocked && canvas.requestPointerLock) {
        try {
          canvas.requestPointerLock();
        } catch {
          // headless / iframe fallback continues cleanly without lock
        }
      }
      this.mouseDown = true;
      this.semiAutoPending = true;
    };

    const onMouseUp = (e: MouseEvent) => {
      if (e.button === 0) this.mouseDown = false;
    };

    const onMouseMove = (e: MouseEvent) => {
      if (this.disposed || this.gameState !== 'playing') return;
      if (this.pointerLocked) {
        const sens = 0.0022;
        this.yaw -= e.movementX * sens;
        this.pitch = THREE.MathUtils.clamp(this.pitch - e.movementY * sens, -1.42, 1.42);
      } else if (this.mouseDown && (e.movementX !== 0 || e.movementY !== 0)) {
        const sens = 0.0025;
        this.yaw -= e.movementX * sens;
        this.pitch = THREE.MathUtils.clamp(this.pitch - e.movementY * sens, -1.42, 1.42);
      }
    };

    const onPointerLockChange = () => {
      this.pointerLocked = document.pointerLockElement === canvas;
      this.emitHud(true);
    };

    const clearInputs = () => {
      this.heldKeys.clear();
      this.mouseDown = false;
      this.semiAutoPending = false;
    };

    const onVisibility = () => {
      if (document.hidden) clearInputs();
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('mousedown', onMouseDown);
    window.addEventListener('mouseup', onMouseUp);
    window.addEventListener('mousemove', onMouseMove);
    document.addEventListener('pointerlockchange', onPointerLockChange);
    window.addEventListener('blur', clearInputs);
    document.addEventListener('visibilitychange', onVisibility);

    this.cleanupListeners = () => {
      window.removeEventListener('resize', handleResize);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('mousedown', onMouseDown);
      window.removeEventListener('mouseup', onMouseUp);
      window.removeEventListener('mousemove', onMouseMove);
      document.removeEventListener('pointerlockchange', onPointerLockChange);
      window.removeEventListener('blur', clearInputs);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }

  private cleanupListeners: () => void = () => {};

  public startNewGame(): void {
    this.clearAllEnemies();
    this.heldKeys.clear();
    this.mouseDown = false;
    this.semiAutoPending = false;

    this.playerX = PLAYER_SPAWN.x;
    this.playerY = PLAYER_SPAWN.y;
    this.playerZ = PLAYER_SPAWN.z;
    this.playerVx = 0;
    this.playerVy = 0;
    this.playerVz = 0;
    this.yaw = PLAYER_SPAWN.yaw;
    this.pitch = 0;
    this.grounded = true;
    this.eyeHeight = STAND_EYE_HEIGHT;

    this.hp = this.maxHp;
    this.stamina = 100;
    this.score = 0;
    this.kills = 0;
    this.headshots = 0;
    this.shotsFired = 0;
    this.shotsHit = 0;
    this.elapsedSec = 0;
    this.wave = 1;
    this.waveClearPauseTimer = 0;
    this.pendingDefeat = false;
    this.defeatDelayTimer = 0;
    this.damageFlash = 0;
    this.trauma = 0;
    this.hitstopTimer = 0;
    this.recoilPitchOffset = 0;
    this.weaponKickOffset = 0;

    this.weaponStates = createInitialWeaponStates();
    this.switchWeapon('carbine');
    this.isReloading = false;
    this.reloadTimer = 0;
    this.fireCooldown = 0;

    for (const pk of this.pickups) {
      pk.active = true;
      pk.respawnTimer = 0;
      pk.mesh.visible = true;
    }

    this.weaponPivot.visible = true;
    this.camera.position.set(this.playerX, this.playerY + this.eyeHeight, this.playerZ);
    this.camera.rotation.set(0, 0, 0);

    this.spawnWave(1);
    this.gameState = 'playing';
    this.callbacks.onGameStateChange('playing');
    this.emitHud(true);

    try {
      this.renderer.domElement.focus?.();
    } catch {
      // ignore
    }
  }

  public pauseGame(): void {
    if (this.gameState !== 'playing') return;
    this.gameState = 'paused';
    this.heldKeys.clear();
    this.mouseDown = false;
    this.exitPointerLockSafe();
    this.callbacks.onGameStateChange('paused');
    this.emitHud(true);
  }

  public resumeGame(): void {
    if (this.gameState !== 'paused') return;
    this.gameState = 'playing';
    this.heldKeys.clear();
    this.mouseDown = false;
    this.callbacks.onGameStateChange('playing');
    this.emitHud(true);
  }

  public returnToTitle(): void {
    this.clearAllEnemies();
    this.gameState = 'title';
    this.weaponPivot.visible = false;
    this.heldKeys.clear();
    this.mouseDown = false;
    this.exitPointerLockSafe();
    this.callbacks.onGameStateChange('title');
    this.emitHud(true);
  }

  private exitPointerLockSafe(): void {
    try {
      if (document.pointerLockElement) {
        document.exitPointerLock?.();
      }
    } catch {
      // ignore
    }
  }

  public switchWeapon(id: WeaponId): void {
    if (this.activeWeapon === id) return;
    this.activeWeapon = id;
    this.isReloading = false;
    this.reloadTimer = 0;
    this.fireCooldown = 0.14;
    for (const wid of WEAPON_ORDER) {
      this.weaponRigs[wid].group.visible = wid === id;
    }
    this.emitHud(true);
  }

  private startReload(): void {
    if (this.isReloading) return;
    const spec = WEAPON_SPECS[this.activeWeapon];
    const st = this.weaponStates[this.activeWeapon];
    if (st.mag >= spec.magSize || st.reserve <= 0) return;
    this.isReloading = true;
    this.reloadTimer = spec.reloadTime;
    this.sound.playReload();
    this.emitHud(true);
  }

  private clearAllEnemies(): void {
    for (const e of this.enemies) {
      this.scene.remove(e.rig.root);
    }
    this.enemies = [];
  }

  private spawnWave(waveNum: number): void {
    this.wave = waveNum;
    const def = getWaveDefinition(waveNum);
    this.waveBannerText = `WAVE ${waveNum} // ${def.title}`;
    this.waveBannerTimer = 2.6;

    const queue: EnemyArchetype[] = [];
    for (let i = 0; i < def.strikers; i++) queue.push('striker');
    for (let i = 0; i < def.rushers; i++) queue.push('rusher');
    for (let i = 0; i < def.sentinels; i++) queue.push('sentinel');

    // Sort spawn points farthest from player first so enemies don't pop right in player's face
    const sortedSpawns = [...ENEMY_SPAWN_POINTS].sort((a, b) => {
      const da = Math.hypot(a.x - this.playerX, a.z - this.playerZ);
      const db = Math.hypot(b.x - this.playerX, b.z - this.playerZ);
      return db - da;
    });

    queue.forEach((arch, idx) => {
      const sp = sortedSpawns[idx % sortedSpawns.length];
      const cfg = ENEMY_CONFIGS[arch];
      const rig = buildEnemyMesh(arch, this.textures.contactShadow);
      rig.root.position.set(sp.x, sp.y, sp.z);
      this.scene.add(rig.root);

      this.enemies.push({
        id: this.nextEnemyId++,
        archetype: arch,
        x: sp.x,
        y: sp.y,
        z: sp.z,
        vx: 0,
        vz: 0,
        yaw: Math.atan2(this.playerX - sp.x, this.playerZ - sp.z),
        hp: cfg.maxHp,
        maxHp: cfg.maxHp,
        speed: cfg.speed * def.speedMult,
        damage: Math.round(cfg.damage * def.aggressionMult),
        aiState: 'seek',
        stateTimer: 0.4 + (idx % 3) * 0.25,
        hitFlashTimer: 0,
        koTimer: 0,
        hasToken: false,
        strafeDir: idx % 2 === 0 ? 1 : -1,
        strideAccum: 0,
        rig,
      });
    });

    // Refresh pickups between waves
    for (const pk of this.pickups) {
      pk.active = true;
      pk.respawnTimer = 0;
      pk.mesh.visible = true;
    }
  }

  private finishRun(victory: boolean): void {
    this.gameState = 'gameover';
    this.heldKeys.clear();
    this.mouseDown = false;
    this.weaponPivot.visible = false;
    this.exitPointerLockSafe();

    if (this.score > this.bestScore) {
      this.bestScore = this.score;
      try {
        localStorage.setItem('atrium04_best_score', String(this.bestScore));
      } catch {
        // ignore
      }
    }

    const summary: RunSummary = {
      victory,
      score: this.score,
      bestScore: this.bestScore,
      waveReached: this.wave,
      maxWaves: MAX_WAVES,
      kills: this.kills,
      headshots: this.headshots,
      accuracyPct: this.shotsFired > 0 ? Math.round((this.shotsHit / this.shotsFired) * 100) : 0,
      clearTimeSec: Math.round(this.elapsedSec),
    };

    if (victory) this.sound.playWaveClear();
    else this.sound.playPlayerHurt();

    this.callbacks.onGameStateChange('gameover', summary);
    this.emitHud(true);
  }

  private scheduleNextFrame(): void {
    if (this.disposed) return;
    if (this.isSoftwareGl) {
      this.afterDraw(() => this.tick());
    } else {
      this.frameId = requestAnimationFrame(() => this.tick());
    }
  }

  private afterDraw(cb: () => void): void {
    if (this.disposed) return;
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) return;
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private tick(): void {
    if (this.disposed) return;

    const nowMs = performance.now();
    const rawDt = Math.max(0.001, (nowMs - this.lastFrameMs) / 1000);
    this.lastFrameMs = nowMs;
    const dt = Math.min(rawDt, 0.05);

    if (this.gameState === 'title') {
      this.updateTitleFlyover(dt);
    } else if (this.gameState === 'playing') {
      this.updatePlaying(dt);
    }

    this.renderer.render(this.scene, this.camera);
    this.scheduleNextFrame();
  }

  private updateTitleFlyover(dt: number): void {
    this.titleTime += dt;
    // Stay strictly inside the open Central Atrium well (x in [-8..8], z in [-10..10])
    // starting from an elevated diagonal vantage so zero signage or railings clip the lens.
    const t = 0.72 + this.titleTime * 0.20;
    const radiusX = 7.4;
    const radiusZ = 9.2;
    const cx = Math.sin(t) * radiusX;
    const cz = Math.cos(t) * radiusZ;
    const cy = 5.4 + Math.sin(t * 1.3) * 0.65;

    this.camera.position.set(cx, cy, cz);
    this.camera.lookAt(0, 1.65, -4.0);
    this.updatePickups(dt);
  }

  private updatePlaying(dt: number): void {
    this.elapsedSec += dt;

    // Pending defeat short beat (0.45s) before modal
    if (this.pendingDefeat) {
      this.defeatDelayTimer -= dt;
      this.trauma = Math.max(0, this.trauma - dt * 1.6);
      this.updateParticles(dt);
      this.updateTracers(dt);
      this.applyCameraTransform(dt, false);
      if (this.defeatDelayTimer <= 0) {
        this.pendingDefeat = false;
        this.finishRun(false);
      }
      return;
    }

    // Visual-only timers always tick in real dt even during hitstop
    this.damageFlash = Math.max(0, this.damageFlash - dt * 2.8);
    this.trauma = Math.max(0, this.trauma - dt * 2.4);
    this.recoilPitchOffset = THREE.MathUtils.damp(this.recoilPitchOffset, 0, 14, dt);
    this.weaponKickOffset = THREE.MathUtils.damp(this.weaponKickOffset, 0, 16, dt);

    if (this.muzzleTimer > 0) {
      this.muzzleTimer -= dt;
      if (this.muzzleTimer <= 0) {
        const rig = this.weaponRigs[this.activeWeapon];
        rig.muzzleFlash.visible = false;
        rig.muzzleLight.intensity = 0;
      }
    }

    if (this.hitMarkerTimer > 0) {
      this.hitMarkerTimer -= dt;
      if (this.hitMarkerTimer <= 0) this.hitMarkerKind = 'none';
    }

    if (this.waveBannerTimer > 0) {
      this.waveBannerTimer -= dt;
      if (this.waveBannerTimer <= 0) this.waveBannerText = null;
    }

    // Simulation hitstop freeze (30-60ms on heavy impacts)
    if (this.hitstopTimer > 0) {
      this.hitstopTimer -= dt;
      this.updateParticles(dt);
      this.updateTracers(dt);
      this.applyCameraTransform(dt, false);
      return;
    }

    this.updatePlayerMovement(dt);
    this.updateWeapons(dt);
    this.updateEnemies(dt);
    this.updatePickups(dt);
    this.updateRangeTargets(dt);
    this.updateParticles(dt);
    this.updateTracers(dt);
    this.applyCameraTransform(dt, true);

    // Check wave completion
    const aliveCount = this.enemies.filter((e) => e.aiState !== 'ko').length;
    if (aliveCount === 0 && !this.pendingDefeat) {
      if (this.wave >= MAX_WAVES) {
        this.finishRun(true);
        return;
      }
      if (this.waveClearPauseTimer <= 0) {
        this.waveClearPauseTimer = 2.0;
        this.waveBannerText = `SECTOR CLEAR // NEXT WAVE INCOMING`;
        this.waveBannerTimer = 2.0;
        this.sound.playWaveClear();
      } else {
        this.waveClearPauseTimer -= dt;
        if (this.waveClearPauseTimer <= 0) {
          this.clearAllEnemies();
          this.spawnWave(this.wave + 1);
        }
      }
    }

    this.hudEmitAccum += dt;
    if (this.hudEmitAccum >= 0.08) {
      this.hudEmitAccum = 0;
      this.emitHud(false);
    }
  }

  private updatePlayerMovement(dt: number): void {
    // Keyboard look fallback (Arrow keys)
    const keyTurnSpeed = 2.1;
    if (this.heldKeys.has('ArrowLeft')) this.yaw += keyTurnSpeed * dt;
    if (this.heldKeys.has('ArrowRight')) this.yaw -= keyTurnSpeed * dt;
    if (this.heldKeys.has('ArrowUp')) {
      this.pitch = THREE.MathUtils.clamp(this.pitch + 1.5 * dt, -1.42, 1.42);
    }
    if (this.heldKeys.has('ArrowDown')) {
      this.pitch = THREE.MathUtils.clamp(this.pitch - 1.5 * dt, -1.42, 1.42);
    }

    const crouching = this.heldKeys.has('KeyC') || this.heldKeys.has('ControlLeft');
    const wantsSprint =
      (this.heldKeys.has('ShiftLeft') || this.heldKeys.has('ShiftRight')) &&
      !crouching &&
      this.stamina > 2;

    const targetEye = crouching ? CROUCH_EYE_HEIGHT : STAND_EYE_HEIGHT;
    this.eyeHeight = THREE.MathUtils.damp(this.eyeHeight, targetEye, 16, dt);

    // Build planar forward/right vectors from yaw
    const sinY = Math.sin(this.yaw);
    const cosY = Math.cos(this.yaw);
    _scratchForward.set(-sinY, 0, -cosY);
    _scratchRight.set(cosY, 0, -sinY);

    let moveForward = 0;
    let moveRight = 0;
    if (this.heldKeys.has('KeyW')) moveForward += 1;
    if (this.heldKeys.has('KeyS')) moveForward -= 1;
    if (this.heldKeys.has('KeyD')) moveRight += 1;
    if (this.heldKeys.has('KeyA')) moveRight -= 1;

    let wishX = _scratchForward.x * moveForward + _scratchRight.x * moveRight;
    let wishZ = _scratchForward.z * moveForward + _scratchRight.z * moveRight;
    const wishLen = Math.hypot(wishX, wishZ);
    if (wishLen > 1e-4) {
      wishX /= wishLen;
      wishZ /= wishLen;
    }

    const isMoving = wishLen > 0.1;
    const sprinting = wantsSprint && isMoving;
    if (sprinting) {
      this.stamina = Math.max(0, this.stamina - dt * 24);
    } else {
      this.stamina = Math.min(100, this.stamina + dt * 18);
    }

    const maxSpeed = crouching ? 4.2 : sprinting ? 9.6 : 6.8;
    const accel = this.grounded ? 14.0 : 5.0;

    this.playerVx = THREE.MathUtils.damp(this.playerVx, wishX * maxSpeed, accel, dt);
    this.playerVz = THREE.MathUtils.damp(this.playerVz, wishZ * maxSpeed, accel, dt);

    // Coyote time & jump buffering
    if (this.grounded) {
      this.coyoteTimer = 0.11;
    } else {
      this.coyoteTimer = Math.max(0, this.coyoteTimer - dt);
    }

    if (this.jumpBufferTimer > 0) {
      this.jumpBufferTimer = Math.max(0, this.jumpBufferTimer - dt);
      if (this.coyoteTimer > 0) {
        this.playerVy = JUMP_SPEED;
        this.grounded = false;
        this.coyoteTimer = 0;
        this.jumpBufferTimer = 0;
        this.sound.playFootstep();
      }
    }

    // Horizontal step + sliding collision
    const nextX = this.playerX + this.playerVx * dt;
    const nextZ = this.playerZ + this.playerVz * dt;
    const actorH = crouching ? 1.2 : 1.8;
    const resolved = resolveCylinderCollisions(
      nextX,
      nextZ,
      this.playerY,
      actorH,
      PLAYER_RADIUS,
      LEVEL_BOXES,
    );
    const movedDist = Math.hypot(resolved.x - this.playerX, resolved.z - this.playerZ);
    this.playerX = resolved.x;
    this.playerZ = resolved.z;

    if (this.grounded && movedDist > 0.002) {
      this.strideDist += movedDist;
      if (this.strideDist - this.lastStepDist >= (sprinting ? 1.75 : 2.15)) {
        this.lastStepDist = this.strideDist;
        this.sound.playFootstep();
      }
    }

    // Vertical gravity & ramp/floor snapping
    this.playerVy -= GRAVITY * dt;
    this.playerY += this.playerVy * dt;

    const supportY = getFloorSupportAt(
      this.playerX,
      this.playerZ,
      this.playerY + 0.15,
      LEVEL_BOXES,
      LEVEL_RAMPS,
    );

    if (this.playerY <= supportY) {
      if (!this.grounded && this.playerVy < -5.5) {
        this.sound.playFootstep();
      }
      this.playerY = supportY;
      this.playerVy = 0;
      this.grounded = true;
    } else if (this.grounded && this.playerY - supportY <= 0.42 && this.playerVy <= 0.2) {
      // Smoothly hug downward slopes/escalators
      this.playerY = supportY;
      this.playerVy = 0;
    } else {
      this.grounded = false;
    }

    // Dynamic FOV kick on sprint
    const targetFov = sprinting ? 81 : 75;
    if (Math.abs(this.camera.fov - targetFov) > 0.05) {
      this.camera.fov = THREE.MathUtils.damp(this.camera.fov, targetFov, 10, dt);
      this.camera.updateProjectionMatrix();
    }
  }

  private updateWeapons(dt: number): void {
    const spec = WEAPON_SPECS[this.activeWeapon];
    const st = this.weaponStates[this.activeWeapon];

    if (this.fireCooldown > 0) {
      this.fireCooldown = Math.max(0, this.fireCooldown - dt);
    }

    if (this.isReloading) {
      this.reloadTimer -= dt;
      if (this.reloadTimer <= 0) {
        const { next } = applyReload(st, spec);
        this.weaponStates[this.activeWeapon] = next;
        this.isReloading = false;
        this.reloadTimer = 0;
        this.emitHud(true);
      }
      return;
    }

    const wantsFire = spec.automatic
      ? this.mouseDown || this.heldKeys.has('KeyF') || this.semiAutoPending
      : this.semiAutoPending;
    this.semiAutoPending = false;

    if (wantsFire && this.fireCooldown <= 0) {
      if (st.mag <= 0) {
        this.fireCooldown = 0.25;
        this.sound.playEmptyClick();
        if (st.reserve > 0) this.startReload();
        return;
      }
      this.fireActiveWeapon();
    }
  }

  private fireActiveWeapon(): void {
    const spec = WEAPON_SPECS[this.activeWeapon];
    const st = this.weaponStates[this.activeWeapon];
    st.mag -= 1;
    this.fireCooldown = spec.fireInterval;
    this.shotsFired += 1;

    this.sound.playShot(this.activeWeapon);
    this.recoilPitchOffset = Math.min(0.14, this.recoilPitchOffset + spec.recoilPitch);
    this.weaponKickOffset = Math.min(0.18, this.weaponKickOffset + spec.recoilKick);
    this.trauma = Math.min(1, this.trauma + (this.activeWeapon === 'shotgun' ? 0.34 : 0.14));

    const rig = this.weaponRigs[this.activeWeapon];
    rig.muzzleFlash.visible = true;
    rig.muzzleFlash.rotation.z = Math.random() * Math.PI * 2;
    rig.muzzleLight.intensity = 3.2;
    this.muzzleTimer = 0.045;

    // Eye origin & aim basis
    const ox = this.playerX;
    const oy = this.playerY + this.eyeHeight;
    const oz = this.playerZ;

    this.camera.getWorldDirection(_scratchDir);
    const baseDx = _scratchDir.x;
    const baseDy = _scratchDir.y;
    const baseDz = _scratchDir.z;

    // Compute orthogonal basis for spread
    _scratchRight.crossVectors(_scratchDir, _upVec).normalize();
    const upX = _scratchRight.y * baseDz - _scratchRight.z * baseDy;
    const upY = _scratchRight.z * baseDx - _scratchRight.x * baseDz;
    const upZ = _scratchRight.x * baseDy - _scratchRight.y * baseDx;

    // World muzzle start for tracer streaks
    rig.muzzleFlash.getWorldPosition(_scratchPos);
    const muzzleX = _scratchPos.x;
    const muzzleY = _scratchPos.y;
    const muzzleZ = _scratchPos.z;

    let anyHit = false;
    let bestHitKind: 'none' | 'body' | 'head' | 'kill' = 'none';
    let heavyHitstop = false;

    for (let p = 0; p < spec.pellets; p++) {
      const angle = Math.random() * Math.PI * 2;
      const rSpread = Math.random() * spec.spreadRad;
      const sx = Math.cos(angle) * rSpread;
      const sy = Math.sin(angle) * rSpread;

      let dx = baseDx + _scratchRight.x * sx + upX * sy;
      let dy = baseDy + _scratchRight.y * sx + upY * sy;
      let dz = baseDz + _scratchRight.z * sx + upZ * sy;
      const dLen = Math.hypot(dx, dy, dz);
      dx /= dLen;
      dy /= dLen;
      dz /= dLen;

      const wallHit = castRayAgainstBoxes(ox, oy, oz, dx, dy, dz, spec.range, LEVEL_BOXES, false);
      const maxHitDist = wallHit ? wallHit.distance : spec.range;

      // Check closest live enemy
      let hitEnemy: ActiveEnemy | null = null;
      let hitEnemyDist = maxHitDist;
      let hitHead = false;

      for (const e of this.enemies) {
        if (e.aiState === 'ko') continue;
        const cfg = ENEMY_CONFIGS[e.archetype];
        const scale = e.archetype === 'sentinel' ? 1.18 : e.archetype === 'rusher' ? 0.96 : 1.0;

        const headDist = rayIntersectsSphere(
          ox,
          oy,
          oz,
          dx,
          dy,
          dz,
          e.x,
          e.y + cfg.headCenterY * scale,
          e.z,
          cfg.headRadius * scale * 1.12,
          hitEnemyDist,
        );
        if (headDist !== null && headDist < hitEnemyDist) {
          hitEnemy = e;
          hitEnemyDist = headDist;
          hitHead = true;
        }

        const bodyDist = rayIntersectsSphere(
          ox,
          oy,
          oz,
          dx,
          dy,
          dz,
          e.x,
          e.y + cfg.bodyCenterY * scale,
          e.z,
          cfg.bodyRadius * scale * 1.08,
          hitEnemyDist,
        );
        if (bodyDist !== null && bodyDist < hitEnemyDist) {
          hitEnemy = e;
          hitEnemyDist = bodyDist;
          hitHead = false;
        }
      }

      if (hitEnemy) {
        anyHit = true;
        const dmg = computeShotDamage(spec, hitHead, hitEnemyDist);
        hitEnemy.hp -= dmg;
        hitEnemy.hitFlashTimer = 0.06;
        // Knockback impulse
        hitEnemy.vx += dx * (this.activeWeapon === 'shotgun' ? 3.5 : 1.4);
        hitEnemy.vz += dz * (this.activeWeapon === 'shotgun' ? 3.5 : 1.4);

        const hx = ox + dx * hitEnemyDist;
        const hy = oy + dy * hitEnemyDist;
        const hz = oz + dz * hitEnemyDist;
        this.spawnParticles(hx, hy, hz, hitHead ? 16 : 9, hitHead ? 0xfacc15 : 0xf97316, 4.5);
        this.spawnTracer(muzzleX, muzzleY, muzzleZ, hx, hy, hz);

        if (hitEnemy.hp <= 0) {
          this.killEnemy(hitEnemy, hitHead);
          bestHitKind = 'kill';
          heavyHitstop = true;
        } else if (hitHead) {
          if (bestHitKind !== 'kill') bestHitKind = 'head';
        } else if (bestHitKind === 'none') {
          bestHitKind = 'body';
        }
      } else {
        // Check Firing Range Targets in East Wing
        let hitTarget: ActiveRangeTarget | null = null;
        let hitTargetDist = maxHitDist;
        let targetHead = false;

        for (const rt of this.rangeTargets) {
          if (rt.downTimer > 0) continue;
          const th = rayIntersectsSphere(ox, oy, oz, dx, dy, dz, rt.x, rt.y + 1.64, rt.z, 0.24, hitTargetDist);
          if (th !== null && th < hitTargetDist) {
            hitTarget = rt;
            hitTargetDist = th;
            targetHead = true;
          }
          const tb = rayIntersectsSphere(ox, oy, oz, dx, dy, dz, rt.x, rt.y + 1.08, rt.z, 0.45, hitTargetDist);
          if (tb !== null && tb < hitTargetDist) {
            hitTarget = rt;
            hitTargetDist = tb;
            targetHead = false;
          }
        }

        if (hitTarget) {
          anyHit = true;
          hitTarget.downTimer = 2.4;
          this.score += targetHead ? 50 : 25;
          bestHitKind = targetHead ? 'head' : 'body';
          const hx = ox + dx * hitTargetDist;
          const hy = oy + dy * hitTargetDist;
          const hz = oz + dz * hitTargetDist;
          this.spawnParticles(hx, hy, hz, 10, 0xfacc15, 4.0);
          this.spawnTracer(muzzleX, muzzleY, muzzleZ, hx, hy, hz);
        } else if (wallHit) {
          this.spawnParticles(wallHit.pointX, wallHit.pointY, wallHit.pointZ, 4, 0xe2e8f0, 2.8);
          this.spawnTracer(muzzleX, muzzleY, muzzleZ, wallHit.pointX, wallHit.pointY, wallHit.pointZ);
        } else {
          this.spawnTracer(
            muzzleX,
            muzzleY,
            muzzleZ,
            ox + dx * spec.range,
            oy + dy * spec.range,
            oz + dz * spec.range,
          );
        }
      }
    }

    if (anyHit) {
      this.shotsHit += 1;
      this.hitMarkerKind = bestHitKind;
      this.hitMarkerTimer = 0.16;
      this.sound.playHitmarker(bestHitKind === 'none' ? 'body' : bestHitKind);
      if (heavyHitstop || this.activeWeapon === 'shotgun') {
        this.hitstopTimer = Math.max(this.hitstopTimer, spec.hitstop);
      }
    }

    this.emitHud(true);
  }

  private killEnemy(e: ActiveEnemy, byHeadshot: boolean): void {
    e.aiState = 'ko';
    e.koTimer = 0.38;
    e.hasToken = false;
    e.rig.telegraphBeam.visible = false;
    e.rig.telegraphRing.visible = false;
    this.kills += 1;
    if (byHeadshot) this.headshots += 1;
    const cfg = ENEMY_CONFIGS[e.archetype];
    this.score += cfg.scoreValue + (byHeadshot ? 50 : 0);
    if (this.score > this.bestScore) this.bestScore = this.score;
    this.spawnParticles(e.x, e.y + 1.2, e.z, 22, byHeadshot ? 0xfacc15 : 0xf97316, 6.0);
  }

  private updateEnemies(dt: number): void {
    let activeTokenCount = 0;
    for (const e of this.enemies) {
      if (e.hasToken && e.aiState !== 'ko') activeTokenCount++;
    }

    for (const e of this.enemies) {
      const cfg = ENEMY_CONFIGS[e.archetype];

      // Hit flash recovery
      if (e.hitFlashTimer > 0) {
        e.hitFlashTimer -= dt;
        const flashOn = e.hitFlashTimer > 0;
        e.rig.flashMaterials.forEach((mat, idx) => {
          mat.emissive.setHex(flashOn ? 0xffffff : e.rig.baseEmissiveColors[idx]);
          mat.emissiveIntensity = flashOn ? 1.5 : 0;
        });
      }

      if (e.aiState === 'ko') {
        e.koTimer -= dt;
        const progress = 1 - Math.max(0, e.koTimer) / 0.38;
        e.rig.root.rotation.x = -progress * 1.45;
        e.rig.root.scale.setScalar(Math.max(0.05, 1 - progress * 0.75));
        if (e.koTimer <= 0) {
          e.rig.root.visible = false;
        }
        continue;
      }

      const dx = this.playerX - e.x;
      const dy = this.playerY + 1.2 - (e.y + 1.25);
      const dz = this.playerZ - e.z;
      const distXZ = Math.hypot(dx, dz) || 0.001;
      const dirX = dx / distXZ;
      const dirZ = dz / distXZ;

      // Face player smoothly
      const targetYaw = Math.atan2(dx, dz);
      let yawDiff = targetYaw - e.yaw;
      while (yawDiff > Math.PI) yawDiff -= Math.PI * 2;
      while (yawDiff < -Math.PI) yawDiff += Math.PI * 2;
      e.yaw += yawDiff * Math.min(1, dt * 8);
      e.rig.root.rotation.y = e.yaw;

      const canSee =
        distXZ < 46 &&
        hasLineOfSight(e.x, e.y + 1.4, e.z, this.playerX, this.playerY + this.eyeHeight * 0.85, this.playerZ, LEVEL_BOXES);

      let moveX = 0;
      let moveZ = 0;

      if (e.aiState === 'windup') {
        e.stateTimer -= dt;
        // Show telegraph laser + ring
        e.rig.telegraphBeam.visible = true;
        e.rig.telegraphBeam.scale.set(1, 1, Math.min(35, distXZ));
        e.rig.telegraphBeam.lookAt(this.playerX, this.playerY + 1.15, this.playerZ);
        e.rig.telegraphRing.visible = true;
        const pulse = 1 + Math.sin(e.stateTimer * 24) * 0.14;
        e.rig.telegraphRing.scale.setScalar(pulse);

        if (e.stateTimer <= 0) {
          e.rig.telegraphBeam.visible = false;
          e.rig.telegraphRing.visible = false;
          e.hasToken = false;
          activeTokenCount = Math.max(0, activeTokenCount - 1);
          e.aiState = 'cooldown';
          e.stateTimer = cfg.cooldownSec;
          this.fireEnemyAttack(e, canSee, distXZ);
        }
      } else {
        e.rig.telegraphBeam.visible = false;
        e.rig.telegraphRing.visible = false;
        e.stateTimer -= dt;

        // Distinct Movement Policies per Archetype
        if (e.archetype === 'rusher') {
          // Policy 1: Aggressive Sprint Flanker — closes gap rapidly
          if (distXZ > cfg.preferredDist) {
            moveX = dirX * e.speed;
            moveZ = dirZ * e.speed;
          } else {
            // Circle closely
            moveX = -dirZ * e.strafeDir * e.speed * 0.65;
            moveZ = dirX * e.strafeDir * e.speed * 0.65;
          }
          if (e.stateTimer <= 0 && distXZ <= 11 && canSee && activeTokenCount < MAX_ATTACK_TOKENS) {
            e.aiState = 'windup';
            e.stateTimer = cfg.windupSec;
            e.hasToken = true;
            activeTokenCount++;
            this.sound.playEnemyTelegraph(760);
          }
        } else if (e.archetype === 'sentinel') {
          // Policy 2: Heavy Anchor / High-Ground Overwatch — holds range & suppresses
          if (!canSee || distXZ > 24) {
            moveX = dirX * e.speed;
            moveZ = dirZ * e.speed;
          } else if (distXZ < 9) {
            moveX = -dirX * e.speed * 0.6;
            moveZ = -dirZ * e.speed * 0.6;
          }
          if (e.stateTimer <= 0 && canSee && activeTokenCount < MAX_ATTACK_TOKENS) {
            e.aiState = 'windup';
            e.stateTimer = cfg.windupSec;
            e.hasToken = true;
            activeTokenCount++;
            this.sound.playEnemyTelegraph(420);
          }
        } else {
          // Policy 3: Tactical Striker / Kiter — maintains mid-range and strafes laterally
          if (!canSee || distXZ > cfg.preferredDist + 3) {
            moveX = dirX * e.speed;
            moveZ = dirZ * e.speed;
          } else if (distXZ < cfg.preferredDist - 4) {
            moveX = -dirX * e.speed * 0.75 + -dirZ * e.strafeDir * e.speed * 0.55;
            moveZ = -dirZ * e.speed * 0.75 + dirX * e.strafeDir * e.speed * 0.55;
          } else {
            moveX = -dirZ * e.strafeDir * e.speed * 0.8;
            moveZ = dirX * e.strafeDir * e.speed * 0.8;
          }
          if (Math.random() < dt * 0.45) e.strafeDir *= -1;
          if (e.stateTimer <= 0 && canSee && activeTokenCount < MAX_ATTACK_TOKENS) {
            e.aiState = 'windup';
            e.stateTimer = cfg.windupSec;
            e.hasToken = true;
            activeTokenCount++;
            this.sound.playEnemyTelegraph(580);
          }
        }
      }

      // Apply knockback decay & locomotion
      e.vx = THREE.MathUtils.damp(e.vx, 0, 8, dt);
      e.vz = THREE.MathUtils.damp(e.vz, 0, 8, dt);

      const stepX = e.x + (moveX + e.vx) * dt;
      const stepZ = e.z + (moveZ + e.vz) * dt;
      const res = resolveCylinderCollisions(stepX, stepZ, e.y, 1.85, 0.48, LEVEL_BOXES);

      if (res.collided && Math.hypot(moveX, moveZ) > 0.5) {
        e.strafeDir *= -1;
      }

      const deltaMove = Math.hypot(res.x - e.x, res.z - e.z);
      e.x = res.x;
      e.z = res.z;

      const floorY = getFloorSupportAt(e.x, e.z, e.y + 0.2, LEVEL_BOXES, LEVEL_RAMPS);
      if (e.y > floorY) {
        e.y = Math.max(floorY, e.y - 14 * dt);
      } else {
        e.y = floorY;
      }

      // Distance-synced leg walk cycle
      e.strideAccum += deltaMove * 4.5;
      const legSwing = deltaMove > 0.002 ? Math.sin(e.strideAccum) * 0.35 : 0;
      e.rig.leftLeg.rotation.x = legSwing;
      e.rig.rightLeg.rotation.x = -legSwing;
      e.rig.root.position.set(e.x, e.y, e.z);

      // Keep vertical separation reasonable in logs/AI
      void dy;
    }
  }

  private fireEnemyAttack(e: ActiveEnemy, hasLos: boolean, distXZ: number): void {
    this.spawnTracer(e.x, e.y + 1.25, e.z, this.playerX, this.playerY + 1.15, this.playerZ);
    this.sound.playShot('sidearm');

    if (!hasLos) return;
    // Fair evasion: sprinting laterally or being far reduces hit probability slightly
    const hitChance = e.archetype === 'sentinel' ? 0.85 : distXZ < 12 ? 0.88 : 0.72;
    if (Math.random() <= hitChance) {
      this.applyPlayerDamage(e.damage);
    }
  }

  private applyPlayerDamage(amount: number): void {
    if (this.pendingDefeat || this.gameState !== 'playing') return;
    this.hp = Math.max(0, this.hp - amount);
    this.damageFlash = 0.85;
    this.trauma = Math.min(1, this.trauma + 0.48);
    this.sound.playPlayerHurt();
    this.emitHud(true);

    if (this.hp <= 0) {
      this.pendingDefeat = true;
      this.defeatDelayTimer = 0.45;
    }
  }

  private updatePickups(dt: number): void {
    const t = performance.now() * 0.0025;
    for (const pk of this.pickups) {
      if (!pk.active) {
        pk.respawnTimer -= dt;
        if (pk.respawnTimer <= 0) {
          pk.active = true;
          pk.mesh.visible = true;
        }
        continue;
      }

      const bobGroup = pk.mesh.userData.bobGroup as THREE.Group | undefined;
      if (bobGroup) {
        bobGroup.position.y = 0.42 + Math.sin(t + pk.x) * 0.08;
        bobGroup.rotation.y += dt * 1.4;
      }

      if (this.gameState === 'playing') {
        const dist = Math.hypot(this.playerX - pk.x, this.playerZ - pk.z);
        const vert = Math.abs(this.playerY - pk.y);
        if (dist < 1.35 && vert < 1.6) {
          if (pk.kind === 'medkit' && this.hp < this.maxHp) {
            this.hp = Math.min(this.maxHp, this.hp + 35);
            pk.active = false;
            pk.respawnTimer = 22;
            pk.mesh.visible = false;
            this.sound.playPickup();
            this.emitHud(true);
          } else if (pk.kind === 'ammo') {
            this.weaponStates.carbine.reserve = Math.min(
              WEAPON_SPECS.carbine.reserveMax,
              this.weaponStates.carbine.reserve + 45,
            );
            this.weaponStates.shotgun.reserve = Math.min(
              WEAPON_SPECS.shotgun.reserveMax,
              this.weaponStates.shotgun.reserve + 10,
            );
            this.weaponStates.sidearm.reserve = Math.min(
              WEAPON_SPECS.sidearm.reserveMax,
              this.weaponStates.sidearm.reserve + 24,
            );
            pk.active = false;
            pk.respawnTimer = 20;
            pk.mesh.visible = false;
            this.sound.playPickup();
            this.emitHud(true);
          }
        }
      }
    }
  }

  private updateRangeTargets(dt: number): void {
    for (const rt of this.rangeTargets) {
      if (rt.downTimer > 0) {
        rt.downTimer = Math.max(0, rt.downTimer - dt);
      }
      const targetRot = rt.downTimer > 0 ? -Math.PI / 2 : 0;
      rt.rig.pivotGroup.rotation.x = THREE.MathUtils.damp(
        rt.rig.pivotGroup.rotation.x,
        targetRot,
        14,
        dt,
      );
    }
  }

  private spawnParticles(x: number, y: number, z: number, count: number, colorHex: number, speed: number): void {
    for (let i = 0; i < count; i++) {
      const slot = this.particles[this.particleCursor];
      this.particleCursor = (this.particleCursor + 1) % MAX_PARTICLES;

      slot.active = true;
      slot.x = x;
      slot.y = y;
      slot.z = z;
      slot.vx = (Math.random() - 0.5) * speed * 2;
      slot.vy = Math.random() * speed * 1.1 + 1.0;
      slot.vz = (Math.random() - 0.5) * speed * 2;
      slot.maxLife = 0.22 + Math.random() * 0.24;
      slot.life = slot.maxLife;
      slot.size = 0.045 + Math.random() * 0.055;

      const idx = (this.particleCursor - 1 + MAX_PARTICLES) % MAX_PARTICLES;
      this.particleMesh.setColorAt(idx, _scratchColor.setHex(colorHex));
    }
    if (this.particleMesh.instanceColor) this.particleMesh.instanceColor.needsUpdate = true;
  }

  private updateParticles(dt: number): void {
    let dirty = false;
    for (let i = 0; i < MAX_PARTICLES; i++) {
      const p = this.particles[i];
      if (!p.active) continue;
      dirty = true;
      p.life -= dt;
      if (p.life <= 0) {
        p.active = false;
        _scratchMatrix.makeScale(0, 0, 0);
        this.particleMesh.setMatrixAt(i, _scratchMatrix);
        continue;
      }
      p.vy -= 14 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      const s = p.size * (p.life / p.maxLife);
      _scratchPos.set(p.x, p.y, p.z);
      _scratchScale.set(s, s, s);
      _scratchQuat.identity();
      _scratchMatrix.compose(_scratchPos, _scratchQuat, _scratchScale);
      this.particleMesh.setMatrixAt(i, _scratchMatrix);
    }
    if (dirty) this.particleMesh.instanceMatrix.needsUpdate = true;
  }

  private spawnTracer(x1: number, y1: number, z1: number, x2: number, y2: number, z2: number): void {
    const slot = this.tracers[this.tracerCursor];
    this.tracerCursor = (this.tracerCursor + 1) % MAX_TRACERS;
    const dist = Math.hypot(x2 - x1, y2 - y1, z2 - z1);
    if (dist < 0.2) return;

    slot.active = true;
    slot.maxLife = 0.075;
    slot.life = slot.maxLife;
    slot.mesh.visible = true;
    slot.mesh.position.set(x1, y1, z1);
    slot.mesh.lookAt(x2, y2, z2);
    slot.mesh.scale.set(1, 1, Math.min(dist, 65));
  }

  private updateTracers(dt: number): void {
    for (const tr of this.tracers) {
      if (!tr.active) continue;
      tr.life -= dt;
      if (tr.life <= 0) {
        tr.active = false;
        tr.mesh.visible = false;
      } else {
        (tr.mesh.material as THREE.MeshBasicMaterial).opacity = (tr.life / tr.maxLife) * 0.85;
      }
    }
  }

  private applyCameraTransform(dt: number, animateWeapon: boolean): void {
    const shake = this.trauma * this.trauma;
    const shakePitch = (Math.random() - 0.5) * 0.045 * shake;
    const shakeYaw = (Math.random() - 0.5) * 0.045 * shake;
    const shakeRoll = (Math.random() - 0.5) * 0.055 * shake;

    this.camera.position.set(this.playerX, this.playerY + this.eyeHeight, this.playerZ);
    this.camera.rotation.set(
      THREE.MathUtils.clamp(this.pitch + this.recoilPitchOffset + shakePitch, -1.45, 1.45),
      this.yaw + shakeYaw,
      shakeRoll,
    );

    if (animateWeapon) {
      const bobX = Math.cos(this.strideDist * 2.2) * 0.012;
      const bobY = Math.abs(Math.sin(this.strideDist * 2.2)) * -0.014;
      const reloadDip = this.isReloading
        ? Math.sin((1 - this.reloadTimer / WEAPON_SPECS[this.activeWeapon].reloadTime) * Math.PI) * -0.14
        : 0;
      const reloadRoll = this.isReloading ? 0.35 : 0;

      this.weaponPivot.position.set(
        THREE.MathUtils.damp(this.weaponPivot.position.x, 0.24 + bobX, 16, dt),
        THREE.MathUtils.damp(this.weaponPivot.position.y, -0.22 + bobY + reloadDip, 16, dt),
        THREE.MathUtils.damp(this.weaponPivot.position.z, -0.40 + this.weaponKickOffset, 18, dt),
      );
      this.weaponPivot.rotation.set(
        this.weaponKickOffset * 0.85,
        0,
        THREE.MathUtils.damp(this.weaponPivot.rotation.z, reloadRoll, 12, dt),
      );
    }
  }

  private emitHud(force: boolean): void {
    void force;
    const spec = WEAPON_SPECS[this.activeWeapon];
    const reloadProgress = this.isReloading
      ? Math.max(0, Math.min(1, 1 - this.reloadTimer / spec.reloadTime))
      : 0;

    const enemyBlips: HudSnapshot['enemyBlips'] = [];
    let alive = 0;
    for (const e of this.enemies) {
      if (e.aiState !== 'ko') {
        alive++;
        enemyBlips.push({ x: e.x, z: e.z, archetype: e.archetype });
      }
    }

    this.callbacks.onHudUpdate({
      hp: Math.round(this.hp),
      maxHp: this.maxHp,
      stamina: Math.round(this.stamina),
      score: Math.round(this.score),
      bestScore: Math.round(this.bestScore),
      wave: this.wave,
      maxWaves: MAX_WAVES,
      enemiesRemaining: alive,
      kills: this.kills,
      headshots: this.headshots,
      shotsFired: this.shotsFired,
      shotsHit: this.shotsHit,
      elapsedSec: Math.round(this.elapsedSec),
      activeWeapon: this.activeWeapon,
      weapons: {
        carbine: { ...this.weaponStates.carbine },
        shotgun: { ...this.weaponStates.shotgun },
        sidearm: { ...this.weaponStates.sidearm },
      },
      isReloading: this.isReloading,
      reloadProgress,
      crouching: this.heldKeys.has('KeyC') || this.heldKeys.has('ControlLeft'),
      sprinting:
        (this.heldKeys.has('ShiftLeft') || this.heldKeys.has('ShiftRight')) && this.stamina > 2,
      pointerLocked: this.pointerLocked,
      waveBannerText: this.waveBannerText,
      hitMarkerKind: this.hitMarkerKind,
      damageFlash: this.damageFlash,
      playerX: this.playerX,
      playerY: this.playerY,
      playerZ: this.playerZ,
      playerYaw: this.yaw,
      enemyBlips,
      zoneName: getZoneNameAt(this.playerX, this.playerY, this.playerZ),
    });
  }

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
    this.exitPointerLockSafe();
    this.cleanupListeners();
    this.resizeObserver?.disconnect();

    this.textures.dispose();
    this.disposableTextures.forEach((t) => t.dispose());
    this.disposableGeometries.forEach((g) => g.dispose());
    this.disposableMaterials.forEach((m) => m.dispose());
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
