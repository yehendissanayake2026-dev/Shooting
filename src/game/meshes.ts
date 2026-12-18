import * as THREE from 'three';
import type { EnemyArchetype, WeaponId } from './types';

export interface WeaponViewmodelRig {
  group: THREE.Group;
  muzzleFlash: THREE.Mesh;
  muzzleLight: THREE.PointLight;
}

export interface EnemyVisualRig {
  root: THREE.Group;
  bodyMesh: THREE.Mesh;
  headMesh: THREE.Mesh;
  visorMesh: THREE.Mesh;
  telegraphBeam: THREE.Mesh;
  telegraphRing: THREE.Mesh;
  flashMaterials: THREE.MeshStandardMaterial[];
  baseEmissiveColors: number[];
  leftLeg: THREE.Mesh;
  rightLeg: THREE.Mesh;
}

export interface RangeTargetRig {
  root: THREE.Group;
  pivotGroup: THREE.Group;
  plateMesh: THREE.Mesh;
  headMesh: THREE.Mesh;
}

/**
 * Builds composite 6-8 part first-person weapon viewmodels with distinct silhouette & PBR roughness contrast.
 */
export function buildWeaponViewmodel(id: WeaponId): WeaponViewmodelRig {
  const group = new THREE.Group();

  const polymerMat = new THREE.MeshStandardMaterial({
    color: 0x1e242c,
    roughness: 0.82,
    metalness: 0.12,
  });
  const gunmetalMat = new THREE.MeshStandardMaterial({
    color: 0x475569,
    roughness: 0.34,
    metalness: 0.85,
  });
  const chromeMat = new THREE.MeshStandardMaterial({
    color: 0x94a3b8,
    roughness: 0.18,
    metalness: 0.95,
  });
  const accentMat = new THREE.MeshStandardMaterial({
    color: id === 'carbine' ? 0xf59e0b : id === 'shotgun' ? 0xef4444 : 0x38bdf8,
    roughness: 0.45,
    metalness: 0.3,
  });
  const opticGlassMat = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    emissive: 0x0ea5e9,
    emissiveIntensity: 1.4,
    roughness: 0.1,
    metalness: 0.2,
    transparent: true,
    opacity: 0.65,
  });

  if (id === 'carbine') {
    // 1. Upper & Lower Receiver
    const receiver = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.11, 0.42), gunmetalMat);
    receiver.position.set(0, 0, -0.05);
    group.add(receiver);

    // 2. Handguard Shroud
    const shroud = new THREE.Mesh(new THREE.BoxGeometry(0.072, 0.082, 0.34), polymerMat);
    shroud.position.set(0, 0.012, -0.41);
    group.add(shroud);

    // 3. Fluted Barrel
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.018, 0.30, 12), chromeMat);
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(0, 0.018, -0.62);
    group.add(barrel);

    // 4. Muzzle Brake
    const brake = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.036, 0.065), gunmetalMat);
    brake.position.set(0, 0.018, -0.77);
    group.add(brake);

    // 5. Picatinny Top Rail
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.044, 0.02, 0.56), gunmetalMat);
    rail.position.set(0, 0.064, -0.18);
    group.add(rail);

    // 6. Holographic Optic Housing + Lens
    const optic = new THREE.Mesh(new THREE.BoxGeometry(0.056, 0.058, 0.09), polymerMat);
    optic.position.set(0, 0.10, -0.06);
    group.add(optic);

    const lens = new THREE.Mesh(new THREE.PlaneGeometry(0.038, 0.036), opticGlassMat);
    lens.position.set(0, 0.105, -0.014);
    group.add(lens);

    // 7. Curved Tactical Magazine + Amber Stripe
    const mag = new THREE.Mesh(new THREE.BoxGeometry(0.048, 0.17, 0.085), polymerMat);
    mag.position.set(0, -0.12, -0.14);
    mag.rotation.x = 0.18;
    group.add(mag);

    const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.088, 0.018, 0.14), accentMat);
    stripe.position.set(0, 0.015, -0.05);
    group.add(stripe);
  } else if (id === 'shotgun') {
    // 1. Heavy Receiver
    const receiver = new THREE.Mesh(new THREE.BoxGeometry(0.095, 0.115, 0.36), gunmetalMat);
    receiver.position.set(0, 0, -0.02);
    group.add(receiver);

    // 2. Heavy Bore Barrel
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.026, 0.58, 12), chromeMat);
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(0, 0.032, -0.46);
    group.add(barrel);

    // 3. Underbarrel Magazine Tube
    const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.50, 12), gunmetalMat);
    tube.rotation.x = Math.PI / 2;
    tube.position.set(0, -0.02, -0.42);
    group.add(tube);

    // 4. Ribbed Pump Fore-end
    const pump = new THREE.Mesh(new THREE.BoxGeometry(0.078, 0.072, 0.22), polymerMat);
    pump.position.set(0, -0.022, -0.40);
    group.add(pump);

    // 5. Top Heatshield Rail + Iron Sight
    const shield = new THREE.Mesh(new THREE.BoxGeometry(0.048, 0.022, 0.42), polymerMat);
    shield.position.set(0, 0.062, -0.34);
    group.add(shield);

    // 6. Side Shell Saddle + Red Trim
    const saddle = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.055, 0.16), accentMat);
    saddle.position.set(-0.052, 0.005, -0.02);
    group.add(saddle);
  } else {
    // Sidearm P-9
    // 1. Polymer Frame
    const frame = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.065, 0.28), polymerMat);
    frame.position.set(0, -0.015, -0.10);
    group.add(frame);

    // 2. Machined Slide
    const slide = new THREE.Mesh(new THREE.BoxGeometry(0.062, 0.062, 0.30), gunmetalMat);
    slide.position.set(0, 0.038, -0.11);
    group.add(slide);

    // 3. Exposed Match Barrel
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.09, 12), chromeMat);
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(0, 0.035, -0.28);
    group.add(barrel);

    // 4. Micro Reflex Sight
    const reflex = new THREE.Mesh(new THREE.BoxGeometry(0.044, 0.038, 0.055), polymerMat);
    reflex.position.set(0, 0.082, -0.03);
    group.add(reflex);

    const lens = new THREE.Mesh(new THREE.PlaneGeometry(0.03, 0.026), opticGlassMat);
    lens.position.set(0, 0.084, -0.002);
    group.add(lens);

    // 5. Angled Grip + Trim
    const grip = new THREE.Mesh(new THREE.BoxGeometry(0.054, 0.14, 0.075), polymerMat);
    grip.position.set(0, -0.095, 0.0);
    grip.rotation.x = 0.24;
    group.add(grip);

    const accent = new THREE.Mesh(new THREE.BoxGeometry(0.065, 0.014, 0.18), accentMat);
    accent.position.set(0, 0.012, -0.11);
    group.add(accent);
  }

  // Muzzle Flash Cone + Dynamic Point Light
  const flashGeo = new THREE.ConeGeometry(0.09, 0.24, 6);
  flashGeo.rotateX(-Math.PI / 2);
  const flashMat = new THREE.MeshBasicMaterial({
    color: 0xffd166,
    transparent: true,
    opacity: 0.92,
    depthWrite: false,
  });
  const muzzleFlash = new THREE.Mesh(flashGeo, flashMat);
  const flashZ = id === 'carbine' ? -0.86 : id === 'shotgun' ? -0.80 : -0.38;
  muzzleFlash.position.set(0, 0.025, flashZ);
  muzzleFlash.visible = false;
  group.add(muzzleFlash);

  const muzzleLight = new THREE.PointLight(0xffb703, 0, 7, 2);
  muzzleLight.position.set(0, 0.05, flashZ - 0.1);
  group.add(muzzleLight);

  return { group, muzzleFlash, muzzleLight };
}

/**
 * Builds composite 7-9 part tactical greybox bots with crisp silhouettes, visor head hitboxes,
 * and ground contact shadow discs.
 */
export function buildEnemyMesh(
  archetype: EnemyArchetype,
  contactShadowTexture: THREE.Texture,
): EnemyVisualRig {
  const root = new THREE.Group();
  const flashMaterials: THREE.MeshStandardMaterial[] = [];
  const baseEmissiveColors: number[] = [];

  const registerMat = (mat: THREE.MeshStandardMaterial) => {
    flashMaterials.push(mat);
    baseEmissiveColors.push(mat.emissive.getHex());
    return mat;
  };

  const palette =
    archetype === 'striker'
      ? { primary: 0x334155, armor: 0xf59e0b, visor: 0xfbbf24, scale: 1.0 }
      : archetype === 'rusher'
        ? { primary: 0x1e293b, armor: 0xef4444, visor: 0xff4d6d, scale: 0.96 }
        : { primary: 0x27303f, armor: 0x38bdf8, visor: 0x22d3ee, scale: 1.18 };

  const chassisMat = registerMat(
    new THREE.MeshStandardMaterial({
      color: palette.primary,
      roughness: 0.68,
      metalness: 0.25,
    }),
  );
  const armorMat = registerMat(
    new THREE.MeshStandardMaterial({
      color: palette.armor,
      roughness: 0.35,
      metalness: 0.45,
    }),
  );
  const darkMetalMat = registerMat(
    new THREE.MeshStandardMaterial({
      color: 0x111827,
      roughness: 0.30,
      metalness: 0.85,
    }),
  );
  const visorMat = new THREE.MeshStandardMaterial({
    color: palette.visor,
    emissive: palette.visor,
    emissiveIntensity: 1.8,
    roughness: 0.15,
    metalness: 0.1,
  });

  // Contact shadow disc grounded at y = 0.015
  const shadowGeo = new THREE.CircleGeometry(0.75 * palette.scale, 20);
  shadowGeo.rotateX(-Math.PI / 2);
  const shadowMesh = new THREE.Mesh(
    shadowGeo,
    new THREE.MeshBasicMaterial({
      map: contactShadowTexture,
      transparent: true,
      opacity: 0.65,
      depthWrite: false,
    }),
  );
  shadowMesh.position.y = 0.016;
  root.add(shadowMesh);

  // Pelvis + Articulated Legs
  const pelvis = new THREE.Mesh(new THREE.BoxGeometry(0.50 * palette.scale, 0.22, 0.34), darkMetalMat);
  pelvis.position.y = 0.72 * palette.scale;
  pelvis.castShadow = true;
  root.add(pelvis);

  const leftLeg = new THREE.Mesh(new THREE.BoxGeometry(0.18 * palette.scale, 0.66 * palette.scale, 0.22), chassisMat);
  leftLeg.position.set(-0.16 * palette.scale, 0.33 * palette.scale, 0);
  leftLeg.castShadow = true;
  root.add(leftLeg);

  const rightLeg = new THREE.Mesh(new THREE.BoxGeometry(0.18 * palette.scale, 0.66 * palette.scale, 0.22), chassisMat);
  rightLeg.position.set(0.16 * palette.scale, 0.33 * palette.scale, 0);
  rightLeg.castShadow = true;
  root.add(rightLeg);

  // Torso (Primary body hitbox)
  const bodyMesh = new THREE.Mesh(
    new THREE.BoxGeometry(0.64 * palette.scale, 0.68 * palette.scale, 0.42 * palette.scale),
    chassisMat,
  );
  bodyMesh.position.y = 1.16 * palette.scale;
  bodyMesh.castShadow = true;
  bodyMesh.receiveShadow = true;
  root.add(bodyMesh);

  // Chest Armor Plate
  const chestPlate = new THREE.Mesh(
    new THREE.BoxGeometry(0.54 * palette.scale, 0.44 * palette.scale, 0.48 * palette.scale),
    armorMat,
  );
  chestPlate.position.set(0, 1.20 * palette.scale, 0.03);
  chestPlate.castShadow = true;
  root.add(chestPlate);

  // Shoulder Pauldrons
  const pauldronGeo = new THREE.BoxGeometry(0.24 * palette.scale, 0.24 * palette.scale, 0.34 * palette.scale);
  const leftPauldron = new THREE.Mesh(pauldronGeo, armorMat);
  leftPauldron.position.set(-0.44 * palette.scale, 1.38 * palette.scale, 0);
  leftPauldron.castShadow = true;
  root.add(leftPauldron);

  const rightPauldron = new THREE.Mesh(pauldronGeo, armorMat);
  rightPauldron.position.set(0.44 * palette.scale, 1.38 * palette.scale, 0);
  rightPauldron.castShadow = true;
  root.add(rightPauldron);

  // Head / Helmet (Headshot hitbox)
  const headMesh = new THREE.Mesh(
    new THREE.BoxGeometry(0.36 * palette.scale, 0.34 * palette.scale, 0.38 * palette.scale),
    darkMetalMat,
  );
  headMesh.position.set(0, 1.70 * palette.scale, 0);
  headMesh.castShadow = true;
  root.add(headMesh);

  const visorMesh = new THREE.Mesh(
    new THREE.BoxGeometry(0.30 * palette.scale, 0.11 * palette.scale, 0.06),
    visorMat,
  );
  visorMesh.position.set(0, 1.71 * palette.scale, 0.18 * palette.scale);
  root.add(visorMesh);

  // Archetype-specific weapon / shield silhouette
  if (archetype === 'sentinel') {
    // Ballistic Front Shield on Left Arm + Heavy Cannon on Right
    const shield = new THREE.Mesh(new THREE.BoxGeometry(0.54, 1.18, 0.10), armorMat);
    shield.position.set(-0.46, 1.12, 0.36);
    shield.rotation.y = 0.22;
    shield.castShadow = true;
    root.add(shield);

    const cannon = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.20, 0.72), darkMetalMat);
    cannon.position.set(0.46, 1.24, 0.36);
    cannon.castShadow = true;
    root.add(cannon);
  } else if (archetype === 'rusher') {
    // Dual glowing forearm blades
    const bladeGeo = new THREE.BoxGeometry(0.06, 0.10, 0.56);
    const bladeL = new THREE.Mesh(bladeGeo, visorMat);
    bladeL.position.set(-0.42, 1.10, 0.34);
    root.add(bladeL);
    const bladeR = new THREE.Mesh(bladeGeo, visorMat);
    bladeR.position.set(0.42, 1.10, 0.34);
    root.add(bladeR);
  } else {
    // Striker Carbine
    const rifle = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.14, 0.64), darkMetalMat);
    rifle.position.set(0.34, 1.18, 0.34);
    rifle.castShadow = true;
    root.add(rifle);
  }

  // Windup Telegraph Laser Beam (extends along +Z forward when telegraphing)
  const beamGeo = new THREE.CylinderGeometry(0.018, 0.018, 1, 6);
  beamGeo.rotateX(Math.PI / 2);
  beamGeo.translate(0, 0, 0.5);
  const beamMat = new THREE.MeshBasicMaterial({
    color: palette.visor,
    transparent: true,
    opacity: 0.75,
    depthWrite: false,
  });
  const telegraphBeam = new THREE.Mesh(beamGeo, beamMat);
  telegraphBeam.position.set(0.25 * palette.scale, 1.24 * palette.scale, 0.35);
  telegraphBeam.visible = false;
  root.add(telegraphBeam);

  // Telegraph Charge Ring
  const ringGeo = new THREE.RingGeometry(0.55 * palette.scale, 0.75 * palette.scale, 24);
  ringGeo.rotateX(-Math.PI / 2);
  const ringMat = new THREE.MeshBasicMaterial({
    color: palette.visor,
    side: THREE.DoubleSide,
    transparent: true,
    opacity: 0.8,
    depthWrite: false,
  });
  const telegraphRing = new THREE.Mesh(ringGeo, ringMat);
  telegraphRing.position.y = 0.04;
  telegraphRing.visible = false;
  root.add(telegraphRing);

  return {
    root,
    bodyMesh,
    headMesh,
    visorMesh,
    telegraphBeam,
    telegraphRing,
    flashMaterials,
    baseEmissiveColors,
    leftLeg,
    rightLeg,
  };
}

/**
 * Builds composite architectural planter trees/shrubs seated inside the atrium planters.
 */
export function buildPlanterTree(x: number, baseTopY: number, z: number): THREE.Group {
  const group = new THREE.Group();
  group.position.set(x, baseTopY, z);

  const soilMat = new THREE.MeshStandardMaterial({ color: 0x3b2f2f, roughness: 0.92, metalness: 0 });
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x6b4f3a, roughness: 0.85, metalness: 0.05 });
  const leafMat = new THREE.MeshStandardMaterial({ color: 0x3f7d58, roughness: 0.65, metalness: 0.02 });
  const leafTipMat = new THREE.MeshStandardMaterial({ color: 0x569e72, roughness: 0.55, metalness: 0.02 });

  const soil = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.08, 1.0), soilMat);
  soil.position.y = 0.02;
  group.add(soil);

  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.16, 1.25, 8), trunkMat);
  trunk.position.y = 0.62;
  trunk.castShadow = true;
  group.add(trunk);

  const lowerCanopy = new THREE.Mesh(new THREE.DodecahedronGeometry(0.68, 0), leafMat);
  lowerCanopy.position.set(0, 1.38, 0);
  lowerCanopy.scale.set(1.15, 0.78, 1.15);
  lowerCanopy.castShadow = true;
  group.add(lowerCanopy);

  const upperCanopy = new THREE.Mesh(new THREE.DodecahedronGeometry(0.46, 0), leafTipMat);
  upperCanopy.position.set(0.08, 1.85, -0.05);
  upperCanopy.castShadow = true;
  group.add(upperCanopy);

  return group;
}

/**
 * Builds composite Medkit or Ammo Crate pickup with ground contact shadow.
 */
export function buildPickupMesh(
  kind: 'medkit' | 'ammo',
  contactShadowTexture: THREE.Texture,
): THREE.Group {
  const root = new THREE.Group();

  const shadowGeo = new THREE.CircleGeometry(0.52, 16);
  shadowGeo.rotateX(-Math.PI / 2);
  const shadow = new THREE.Mesh(
    shadowGeo,
    new THREE.MeshBasicMaterial({
      map: contactShadowTexture,
      transparent: true,
      opacity: 0.55,
      depthWrite: false,
    }),
  );
  shadow.position.y = 0.015;
  root.add(shadow);

  const crate = new THREE.Group();
  crate.position.y = 0.42;

  if (kind === 'medkit') {
    const shell = new THREE.Mesh(
      new THREE.BoxGeometry(0.54, 0.34, 0.42),
      new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.35, metalness: 0.1 }),
    );
    shell.castShadow = true;
    crate.add(shell);

    const crossMat = new THREE.MeshStandardMaterial({
      color: 0xef4444,
      emissive: 0xef4444,
      emissiveIntensity: 0.7,
      roughness: 0.3,
    });
    const crossH = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.07, 0.44), crossMat);
    const crossV = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.22, 0.44), crossMat);
    crate.add(crossH, crossV);

    const handle = new THREE.Mesh(
      new THREE.BoxGeometry(0.20, 0.06, 0.08),
      new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.6 }),
    );
    handle.position.y = 0.20;
    crate.add(handle);
  } else {
    const body = new THREE.Mesh(
      new THREE.BoxGeometry(0.58, 0.36, 0.36),
      new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.5, metalness: 0.55 }),
    );
    body.castShadow = true;
    crate.add(body);

    const band = new THREE.Mesh(
      new THREE.BoxGeometry(0.60, 0.08, 0.38),
      new THREE.MeshStandardMaterial({
        color: 0xf59e0b,
        emissive: 0xd97706,
        emissiveIntensity: 0.55,
        roughness: 0.35,
      }),
    );
    band.position.y = 0.06;
    crate.add(band);

    const clasp = new THREE.Mesh(
      new THREE.BoxGeometry(0.16, 0.12, 0.40),
      new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.25, metalness: 0.85 }),
    );
    crate.add(clasp);
  }

  root.add(crate);
  root.userData.bobGroup = crate;
  return root;
}

/**
 * Builds interactive pop-up Firing Range target silhouettes in the East Firing Lane.
 */
export function buildRangeTarget(x: number, y: number, z: number, rotY: number): RangeTargetRig {
  const root = new THREE.Group();
  root.position.set(x, y, z);
  root.rotation.y = rotY;

  const base = new THREE.Mesh(
    new THREE.BoxGeometry(0.9, 0.14, 0.55),
    new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.7, metalness: 0.5 }),
  );
  base.position.y = 0.07;
  root.add(base);

  const pivotGroup = new THREE.Group();
  pivotGroup.position.y = 0.14;
  root.add(pivotGroup);

  const post = new THREE.Mesh(
    new THREE.BoxGeometry(0.12, 0.55, 0.10),
    new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.4, metalness: 0.8 }),
  );
  post.position.y = 0.275;
  pivotGroup.add(post);

  const plateMat = new THREE.MeshStandardMaterial({
    color: 0xf97316,
    roughness: 0.45,
    metalness: 0.15,
  });
  const plateMesh = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.78, 0.08), plateMat);
  plateMesh.position.y = 0.94;
  plateMesh.castShadow = true;
  pivotGroup.add(plateMesh);

  const bullseye = new THREE.Mesh(
    new THREE.CylinderGeometry(0.16, 0.16, 0.10, 16),
    new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.4 }),
  );
  bullseye.rotation.x = Math.PI / 2;
  bullseye.position.set(0, 0.98, 0);
  pivotGroup.add(bullseye);

  const headMesh = new THREE.Mesh(
    new THREE.BoxGeometry(0.28, 0.28, 0.08),
    new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.35 }),
  );
  headMesh.position.y = 1.50;
  headMesh.castShadow = true;
  pivotGroup.add(headMesh);

  return { root, pivotGroup, plateMesh, headMesh };
}
