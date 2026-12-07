import * as THREE from 'three';
import { createPS1Material } from '../engine/ps1Material';
import { ModelRegistry } from '../engine/modelLoader';
import type { WeaponId } from './types';

function makeForearmHand(): THREE.Group {
  const g = new THREE.Group();
  const sleeveMat = createPS1Material({ color: 0x1e2126, snap: false });
  const skinMat = createPS1Material({ color: 0xd9b08e, snap: false });

  const forearm = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.085, 0.28), sleeveMat);
  forearm.position.set(0.02, -0.14, 0.24);
  forearm.rotation.set(0.32, -0.1, 0);

  const wrist = new THREE.Mesh(new THREE.BoxGeometry(0.072, 0.072, 0.08), skinMat);
  wrist.position.set(0.01, -0.1, 0.12);
  wrist.rotation.set(0.28, 0, 0);

  const palm = new THREE.Mesh(new THREE.BoxGeometry(0.078, 0.1, 0.085), skinMat);
  palm.position.set(0, -0.07, 0.075);

  const thumb = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.032, 0.07), skinMat);
  thumb.position.set(-0.042, -0.02, 0.055);
  thumb.rotation.x = 0.3;

  g.add(forearm, wrist, palm, thumb);
  return g;
}

export class ViewModelController {
  public readonly root = new THREE.Group();
  private readonly pistolGroup = new THREE.Group();
  private readonly bottleGroup = new THREE.Group();
  private readonly stickGroup = new THREE.Group();
  private readonly shotgunGroup = new THREE.Group();
  private readonly spritzGroup = new THREE.Group();
  private readonly kickGroup = new THREE.Group();
  private readonly muzzleFlash: THREE.Mesh;
  private readonly shotgunFlash: THREE.Mesh;

  private recoilTimer = 0;
  private meleeTimer = 0;
  private drinkTimer = 0;
  private kickTimer = 0;
  private activeWeapon: WeaponId = 'pistol';

  constructor() {
    // Balanced fill light for first-person hand & weapons
    const vmLight = new THREE.PointLight(0xfff4e6, 2.4, 4.5, 1.0);
    vmLight.position.set(0.12, 0.35, -0.15);
    this.root.add(vmLight);

    // 1. Beretta dello Sbirro + Bocia's Forearm & Hand
    const metalMat = createPS1Material({ color: 0x3b424d, snap: false });
    const highlightMat = createPS1Material({ color: 0x768291, snap: false });
    const portMat = createPS1Material({ color: 0xbac4cf, snap: false });
    const gripMat = createPS1Material({ color: 0x1d1a18, snap: false });

    const slide = new THREE.Mesh(new THREE.BoxGeometry(0.072, 0.075, 0.33), metalMat);
    const slideTop = new THREE.Mesh(new THREE.BoxGeometry(0.062, 0.014, 0.32), highlightMat);
    slideTop.position.y = 0.042;
    const ejectionPort = new THREE.Mesh(new THREE.BoxGeometry(0.048, 0.018, 0.085), portMat);
    ejectionPort.position.set(0.015, 0.036, -0.02);
    const rearSightL = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.02, 0.02), highlightMat);
    rearSightL.position.set(-0.018, 0.055, 0.145);
    const rearSightR = rearSightL.clone();
    rearSightR.position.x = 0.018;
    const frontSight = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.022, 0.022), highlightMat);
    frontSight.position.set(0, 0.055, -0.145);

    const frame = new THREE.Mesh(new THREE.BoxGeometry(0.064, 0.036, 0.28), metalMat);
    frame.position.set(0, -0.042, 0.01);
    const triggerGuard = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.045, 0.075), metalMat);
    triggerGuard.position.set(0, -0.075, 0.01);
    const grip = new THREE.Mesh(new THREE.BoxGeometry(0.064, 0.15, 0.086), gripMat);
    grip.position.set(0, -0.1, 0.095);
    grip.rotation.x = 0.22;
    const barrel = new THREE.Mesh(new THREE.BoxGeometry(0.034, 0.034, 0.06), portMat);
    barrel.position.set(0, 0.005, -0.18);

    const flashMat = createPS1Material({ color: 0xffee55, unlit: true, snap: false });
    this.muzzleFlash = new THREE.Mesh(new THREE.OctahedronGeometry(0.11, 0), flashMat);
    this.muzzleFlash.position.set(0, 0.02, -0.29);
    this.muzzleFlash.visible = false;

    this.pistolGroup.add(
      slide,
      slideTop,
      ejectionPort,
      rearSightL,
      rearSightR,
      frontSight,
      frame,
      triggerGuard,
      grip,
      barrel,
      this.muzzleFlash,
      makeForearmHand()
    );
    this.pistolGroup.position.set(0.26, -0.23, -0.45);

    // 2. Bottiglia Campari / Ceres + Hand
    const glassMat = createPS1Material({
      color: 0x994212,
      transparent: true,
      opacity: 0.92,
      snap: false,
    });
    const labelMat = createPS1Material({ color: 0xe62626, snap: false });
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.052, 0.24, 7), glassMat);
    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.042, 0.12, 7), glassMat);
    neck.position.y = 0.17;
    const label = new THREE.Mesh(new THREE.CylinderGeometry(0.053, 0.053, 0.09, 7), labelMat);
    label.position.y = -0.02;
    const bottleHand = makeForearmHand();
    bottleHand.position.set(0, 0.02, -0.06);
    this.bottleGroup.add(body, neck, label, bottleHand);
    this.bottleGroup.position.set(0.28, -0.25, -0.44);
    this.bottleGroup.rotation.x = -0.32;

    // 3. Bastone del Vecio + Hand
    const woodMat = createPS1Material({ color: 0x7a512a, snap: false });
    const tapeMat = createPS1Material({ color: 0x1c1c20, snap: false });
    const stick = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.032, 0.68, 6), woodMat);
    const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.034, 0.034, 0.14, 6), tapeMat);
    handle.position.y = -0.24;
    const stickHand = makeForearmHand();
    stickHand.position.set(0, -0.18, -0.05);
    this.stickGroup.add(stick, handle, stickHand);
    this.stickGroup.position.set(0.3, -0.22, -0.46);
    this.stickGroup.rotation.set(-0.55, 0.15, 0.12);

    // 4. Sparachiodi / Pompa Industriale (given by La Serte in Act 2!)
    const sgBarrel = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.085, 0.56), metalMat);
    const sgTube = new THREE.Mesh(new THREE.BoxGeometry(0.068, 0.05, 0.44), highlightMat);
    sgTube.position.set(0, -0.06, -0.03);
    const sgPump = new THREE.Mesh(new THREE.BoxGeometry(0.095, 0.075, 0.18), createPS1Material({ color: 0xdd4411, snap: false }));
    sgPump.position.set(0, -0.065, -0.08);
    const sgBody = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.12, 0.24), gripMat);
    sgBody.position.set(0, -0.03, 0.18);
    this.shotgunFlash = new THREE.Mesh(new THREE.OctahedronGeometry(0.18, 0), flashMat);
    this.shotgunFlash.position.set(0, 0.01, -0.35);
    this.shotgunFlash.visible = false;
    const sgHand = makeForearmHand();
    sgHand.position.set(0, -0.02, 0.08);
    this.shotgunGroup.add(sgBarrel, sgTube, sgPump, sgBody, this.shotgunFlash, sgHand);
    this.shotgunGroup.position.set(0.25, -0.24, -0.42);

    // Left-hand Spritz Campari glass
    const spritzLiquid = createPS1Material({ color: 0xff4c18, emissive: 0x661a00, snap: false });
    const cupGlass = createPS1Material({ color: 0xe6f8ff, transparent: true, opacity: 0.6, snap: false });
    const sliceMat = createPS1Material({ color: 0xffa61a, snap: false });
    const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.042, 0.16, 7), cupGlass);
    const liquid = new THREE.Mesh(new THREE.CylinderGeometry(0.058, 0.038, 0.12, 7), spritzLiquid);
    liquid.position.y = -0.01;
    const orange = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.014, 7), sliceMat);
    orange.position.set(0.04, 0.075, 0);
    orange.rotation.z = 0.8;
    const straw = new THREE.Mesh(
      new THREE.CylinderGeometry(0.006, 0.006, 0.2, 5),
      createPS1Material({ color: 0x111111, snap: false })
    );
    straw.position.set(-0.02, 0.05, 0);
    straw.rotation.z = 0.25;
    this.spritzGroup.add(cup, liquid, orange, straw);
    this.spritzGroup.position.set(-0.28, -0.42, -0.38);
    this.spritzGroup.visible = false;

    // Salomon Kick Boot
    const pantMat = createPS1Material({ color: 0x384038, snap: false });
    const bootMat = createPS1Material({ color: 0x202226, snap: false });
    const soleMat = createPS1Material({ color: 0xff5522, snap: false });
    const shin = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.34, 0.14), pantMat);
    shin.position.set(0, 0, 0.1);
    const shoe = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.12, 0.28), bootMat);
    shoe.position.set(0, -0.14, -0.02);
    const sole = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.03, 0.29), soleMat);
    sole.position.set(0, -0.2, -0.02);
    this.kickGroup.add(shin, shoe, sole);
    this.kickGroup.position.set(-0.08, -0.55, -0.36);
    this.kickGroup.visible = false;

    this.root.add(
      this.pistolGroup,
      this.bottleGroup,
      this.stickGroup,
      this.shotgunGroup,
      this.spritzGroup,
      this.kickGroup
    );
    this.setWeapon('pistol');
  }

  public async loadOverrides(models: ModelRegistry): Promise<void> {
    const customPistol = await models.tryGetModel('beretta');
    if (customPistol) {
      this.pistolGroup.clear();
      this.pistolGroup.add(customPistol, this.muzzleFlash);
    }
    const customSpritz = await models.tryGetModel('spritz');
    if (customSpritz) {
      this.spritzGroup.clear();
      this.spritzGroup.add(customSpritz);
    }
  }

  public setWeapon(id: WeaponId): void {
    this.activeWeapon = id;
    this.pistolGroup.visible = id === 'pistol';
    this.bottleGroup.visible = id === 'bottle';
    this.stickGroup.visible = id === 'stick';
    this.shotgunGroup.visible = id === 'shotgun';
  }

  public triggerShoot(): void {
    this.recoilTimer = 0.18;
    if (this.activeWeapon === 'shotgun') {
      this.shotgunFlash.visible = true;
      this.shotgunFlash.rotation.z = Math.random() * Math.PI;
    } else {
      this.muzzleFlash.visible = true;
      this.muzzleFlash.rotation.z = Math.random() * Math.PI;
    }
  }

  public triggerMelee(): void {
    this.meleeTimer = 0.28;
  }

  public triggerDrink(): void {
    this.drinkTimer = 0.65;
    this.spritzGroup.visible = true;
  }

  public triggerKick(): void {
    this.kickTimer = 0.28;
    this.kickGroup.visible = true;
  }

  public update(dt: number, elapsed: number, moveSpeed: number, drunk: number): void {
    const bob = Math.sin(elapsed * 9.5) * 0.014 * Math.min(1, moveSpeed / 6);
    const sway = Math.sin(elapsed * 2.5) * 0.008 * drunk;

    if (this.recoilTimer > 0) {
      this.recoilTimer = Math.max(0, this.recoilTimer - dt);
      if (this.recoilTimer < 0.11) {
        this.muzzleFlash.visible = false;
        this.shotgunFlash.visible = false;
      }
    }

    if (this.meleeTimer > 0) {
      this.meleeTimer = Math.max(0, this.meleeTimer - dt);
    }

    if (this.drinkTimer > 0) {
      this.drinkTimer = Math.max(0, this.drinkTimer - dt);
      const p = 1 - this.drinkTimer / 0.65;
      const lift = Math.sin(p * Math.PI);
      this.spritzGroup.position.set(-0.26 + lift * 0.18, -0.44 + lift * 0.34, -0.38 + lift * 0.14);
      this.spritzGroup.rotation.z = -lift * 0.75;
      if (this.drinkTimer <= 0) this.spritzGroup.visible = false;
    }

    if (this.kickTimer > 0) {
      this.kickTimer = Math.max(0, this.kickTimer - dt);
      const k = Math.sin((1 - this.kickTimer / 0.28) * Math.PI);
      this.kickGroup.position.set(-0.08 + k * 0.08, -0.42 + k * 0.36, -0.28 - k * 0.36);
      this.kickGroup.rotation.x = 0.35 + k * 0.55;
      if (this.kickTimer <= 0) this.kickGroup.visible = false;
    }

    const r = this.recoilTimer / 0.18;
    this.pistolGroup.position.set(0.26 + sway, -0.23 + bob + r * 0.04, -0.45 + r * 0.11);
    this.pistolGroup.rotation.x = r * 0.48;
    this.shotgunGroup.position.set(0.25 + sway, -0.24 + bob + r * 0.06, -0.42 + r * 0.17);
    this.shotgunGroup.rotation.x = r * 0.52;

    const swing = this.meleeTimer > 0 ? Math.sin((1 - this.meleeTimer / 0.28) * Math.PI) : 0;
    if (this.activeWeapon === 'bottle') {
      this.bottleGroup.position.set(0.28 - swing * 0.18 + sway, -0.25 + bob - swing * 0.06, -0.44 - swing * 0.14);
      this.bottleGroup.rotation.x = -0.32 - swing * 1.45;
      this.bottleGroup.rotation.z = swing * 0.45;
    } else if (this.activeWeapon === 'stick') {
      this.stickGroup.position.set(0.3 - swing * 0.24 + sway, -0.22 + bob - swing * 0.05, -0.46 - swing * 0.16);
      this.stickGroup.rotation.x = -0.55 - swing * 1.4;
      this.stickGroup.rotation.z = 0.12 + swing * 0.65;
    }
  }
}
