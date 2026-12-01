import * as THREE from 'three';
import type { AvatarConfig, EmoteType, MovementMode } from '../world/types';

export const DEFAULT_AVATAR: AvatarConfig = {
  hoodieColor: '#00629b',
  accentColor: '#ffcd00',
  skinTone: '#d9a482',
  hairColor: '#2c221e',
  hat: 'cap',
};

export class TritonCharacter {
  readonly group = new THREE.Group();
  readonly bodyGroup = new THREE.Group();
  readonly scooterGroup = new THREE.Group();
  readonly gliderGroup = new THREE.Group();

  private hoodieMat: THREE.MeshStandardMaterial;
  private accentMat: THREE.MeshStandardMaterial;
  private skinMat: THREE.MeshStandardMaterial;
  private hairMat: THREE.MeshStandardMaterial;

  private armL: THREE.Group;
  private armR: THREE.Group;
  private legL: THREE.Group;
  private legR: THREE.Group;
  private headGroup: THREE.Group;
  private hats: Record<string, THREE.Object3D> = {};

  private walkPhase = 0;
  private emoteTime = 0;

  constructor(initial: AvatarConfig = DEFAULT_AVATAR) {
    this.hoodieMat = new THREE.MeshStandardMaterial({ color: initial.hoodieColor, roughness: 0.78 });
    this.accentMat = new THREE.MeshStandardMaterial({ color: initial.accentColor, roughness: 0.62 });
    this.skinMat = new THREE.MeshStandardMaterial({ color: initial.skinTone, roughness: 0.72 });
    this.hairMat = new THREE.MeshStandardMaterial({ color: initial.hairColor, roughness: 0.76 });
    const pantsMat = new THREE.MeshStandardMaterial({ color: '#243044', roughness: 0.85 });
    const shoeMat = new THREE.MeshStandardMaterial({ color: '#f5f6f8', roughness: 0.55 });
    const soleMat = new THREE.MeshStandardMaterial({ color: '#d5dbe2', roughness: 0.8 });
    const packMat = new THREE.MeshStandardMaterial({ color: '#1b2d4a', roughness: 0.78 });
    const packTrim = new THREE.MeshStandardMaterial({ color: '#2b4266', roughness: 0.72 });

    // Sculpted rounded hoodie torso (smooth capsule, tapered waist)
    const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.21, 0.34, 8, 14), this.hoodieMat);
    torso.scale.set(1.08, 1.0, 0.72);
    torso.position.y = 1.03;
    torso.castShadow = true;
    torso.receiveShadow = true;

    // Hoodie collar / draped hood on back
    const hoodCollar = new THREE.Mesh(new THREE.TorusGeometry(0.14, 0.052, 8, 16), this.hoodieMat);
    hoodCollar.rotation.x = Math.PI / 2 + 0.18;
    hoodCollar.position.set(0, 1.31, 0.03);
    hoodCollar.castShadow = true;

    // Subtle flush UCSD chest bar & kangaroo pocket seam
    const chestBand = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.045, 0.03), this.accentMat);
    chestBand.position.set(0, 1.14, -0.146);

    // Drawstrings on front of hoodie (-Z is forward!)
    for (const dx of [-0.045, 0.045]) {
      const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.007, 0.007, 0.14, 6), this.accentMat);
      cord.position.set(dx, 1.21, -0.15);
      this.bodyGroup.add(cord);
    }

    // Rounded student backpack on back (+Z)
    const pack = new THREE.Mesh(new THREE.CapsuleGeometry(0.15, 0.22, 6, 12), packMat);
    pack.scale.set(1.15, 1.0, 0.65);
    pack.position.set(0, 1.04, 0.18);
    pack.castShadow = true;

    const packPocket = new THREE.Mesh(new THREE.CapsuleGeometry(0.11, 0.08, 6, 10), packTrim);
    packPocket.scale.set(1.12, 0.9, 0.55);
    packPocket.position.set(0, 0.96, 0.24);
    packPocket.castShadow = true;

    // Neck
    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.078, 0.14, 10), this.skinMat);
    neck.position.set(0, 1.36, 0);

    // Head & expressive face (-Z is forward)
    this.headGroup = new THREE.Group();
    this.headGroup.position.set(0, 1.54, 0);

    const head = new THREE.Mesh(new THREE.SphereGeometry(0.195, 18, 16), this.skinMat);
    head.scale.set(0.96, 1.04, 0.96);
    head.castShadow = true;
    this.headGroup.add(head);

    // Sculpted layered hair cap resting cleanly above forehead (never blocking eyes!)
    const hairTop = new THREE.Mesh(
      new THREE.SphereGeometry(0.205, 16, 14, 0, Math.PI * 2, 0, Math.PI * 0.5),
      this.hairMat,
    );
    hairTop.position.set(0, 0.032, 0.025);
    hairTop.rotation.x = -0.22;
    hairTop.castShadow = true;
    this.headGroup.add(hairTop);

    const hairBack = new THREE.Mesh(
      new THREE.SphereGeometry(0.185, 12, 10, 0, Math.PI * 2, Math.PI * 0.25, Math.PI * 0.55),
      this.hairMat,
    );
    hairBack.position.set(0, -0.01, 0.062);
    this.headGroup.add(hairBack);

    // Crisp expressive eyes with white glint + subtle warm smile
    const eyeMat = new THREE.MeshStandardMaterial({ color: '#1b1f29', roughness: 0.2 });
    const glintMat = new THREE.MeshBasicMaterial({ color: '#ffffff' });
    for (const ex of [-0.062, 0.062]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.024, 10, 10), eyeMat);
      eye.scale.set(0.9, 1.18, 0.68);
      eye.position.set(ex, 0.015, -0.184);
      const glint = new THREE.Mesh(new THREE.SphereGeometry(0.0075, 6, 6), glintMat);
      glint.position.set(ex + 0.007, 0.024, -0.2);
      this.headGroup.add(eye, glint);
    }
    const smile = new THREE.Mesh(
      new THREE.TorusGeometry(0.036, 0.0075, 6, 12, Math.PI * 0.72),
      new THREE.MeshStandardMaterial({ color: '#7a4a3a', roughness: 0.7 }),
    );
    smile.rotation.z = Math.PI + Math.PI * 0.14;
    smile.position.set(0, -0.042, -0.182);
    this.headGroup.add(smile);

    this.buildHats();

    // Smooth capsule arms pivoted at shoulder
    this.armL = new THREE.Group();
    this.armL.position.set(-0.26, 1.24, 0);
    const sleeveL = new THREE.Mesh(new THREE.CapsuleGeometry(0.062, 0.32, 6, 10), this.hoodieMat);
    sleeveL.position.y = -0.2;
    sleeveL.castShadow = true;
    const handL = new THREE.Mesh(new THREE.SphereGeometry(0.056, 10, 10), this.skinMat);
    handL.position.y = -0.42;
    this.armL.add(sleeveL, handL);

    this.armR = new THREE.Group();
    this.armR.position.set(0.26, 1.24, 0);
    const sleeveR = new THREE.Mesh(new THREE.CapsuleGeometry(0.062, 0.32, 6, 10), this.hoodieMat);
    sleeveR.position.y = -0.2;
    sleeveR.castShadow = true;
    const handR = new THREE.Mesh(new THREE.SphereGeometry(0.056, 10, 10), this.skinMat);
    handR.position.y = -0.42;
    this.armR.add(sleeveR, handR);

    // Smooth capsule legs & sculpted sneakers pivoted at hip
    const buildLeg = (xOff: number): THREE.Group => {
      const leg = new THREE.Group();
      leg.position.set(xOff, 0.74, 0);
      const pant = new THREE.Mesh(new THREE.CapsuleGeometry(0.076, 0.44, 6, 10), pantsMat);
      pant.position.y = -0.29;
      pant.castShadow = true;

      const shoeUpper = new THREE.Mesh(new THREE.CapsuleGeometry(0.066, 0.11, 6, 10), shoeMat);
      shoeUpper.rotation.x = Math.PI / 2;
      shoeUpper.scale.set(1.05, 1.0, 0.78);
      shoeUpper.position.set(0, -0.63, -0.045);
      shoeUpper.castShadow = true;

      const sole = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.04, 0.24), soleMat);
      sole.position.set(0, -0.68, -0.04);

      leg.add(pant, shoeUpper, sole);
      return leg;
    };

    this.legL = buildLeg(-0.11);
    this.legR = buildLeg(0.11);

    this.bodyGroup.add(
      torso,
      hoodCollar,
      chestBand,
      pack,
      packPocket,
      neck,
      this.headGroup,
      this.armL,
      this.armR,
      this.legL,
      this.legR,
    );
    this.group.add(this.bodyGroup);

    this.buildScooter();
    this.buildGlider();
    this.group.add(this.scooterGroup, this.gliderGroup);

    this.applyConfig(initial);
  }

  private buildHats(): void {
    // 1. Sculpted Triton Baseball Cap (brim cleanly pointing forward along -Z)
    const cap = new THREE.Group();
    const dome = new THREE.Mesh(
      new THREE.SphereGeometry(0.214, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.48),
      this.hoodieMat,
    );
    dome.position.y = 0.05;
    dome.castShadow = true;
    const brim = new THREE.Mesh(
      new THREE.CylinderGeometry(0.155, 0.165, 0.022, 14, 1, false, Math.PI - 0.85, 1.7),
      this.accentMat,
    );
    brim.scale.set(1.08, 1, 1.32);
    brim.position.set(0, 0.072, -0.12);
    brim.rotation.x = 0.1;
    cap.add(dome, brim);
    this.headGroup.add(cap);
    this.hats['cap'] = cap;

    // 2. La Jolla Woven Sun Hat
    const sunhat = new THREE.Group();
    const strawMat = new THREE.MeshStandardMaterial({ color: '#e4cca0', roughness: 0.88 });
    const brimS = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.4, 0.026, 20), strawMat);
    brimS.position.y = 0.13;
    brimS.castShadow = true;
    const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.21, 0.14, 16), strawMat);
    crown.position.y = 0.21;
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.212, 0.212, 0.036, 16), this.accentMat);
    band.position.y = 0.16;
    sunhat.add(brimS, crown, band);
    this.headGroup.add(sunhat);
    this.hats['sunhat'] = sunhat;

    // 3. Ribbed Knit Beanie
    const beanie = new THREE.Group();
    const knit = new THREE.Mesh(
      new THREE.SphereGeometry(0.218, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.58),
      this.accentMat,
    );
    knit.position.y = 0.045;
    const cuff = new THREE.Mesh(new THREE.TorusGeometry(0.205, 0.032, 8, 20), this.accentMat);
    cuff.rotation.x = Math.PI / 2;
    cuff.position.y = 0.055;
    const pom = new THREE.Mesh(new THREE.SphereGeometry(0.058, 10, 10), this.hoodieMat);
    pom.position.y = 0.285;
    beanie.add(knit, cuff, pom);
    this.headGroup.add(beanie);
    this.hats['beanie'] = beanie;

    // 4. Studio Headphones
    const phones = new THREE.Group();
    const phoneMat = new THREE.MeshStandardMaterial({ color: '#262d38', roughness: 0.42, metalness: 0.35 });
    const arc = new THREE.Mesh(new THREE.TorusGeometry(0.215, 0.022, 8, 20, Math.PI), phoneMat);
    arc.position.y = 0.05;
    for (const sx of [-0.215, 0.215]) {
      const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.072, 0.048, 14), phoneMat);
      cup.rotation.z = Math.PI / 2;
      cup.position.set(sx, 0.01, 0);
      const ring = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.048, 0.054, 14), this.accentMat);
      ring.rotation.z = Math.PI / 2;
      ring.position.set(sx, 0.01, 0);
      phones.add(cup, ring);
    }
    phones.add(arc);
    this.headGroup.add(phones);
    this.hats['headphones'] = phones;
  }

  private buildScooter(): void {
    const frameMat = new THREE.MeshStandardMaterial({ color: '#232c38', roughness: 0.4, metalness: 0.55 });
    const wheelMat = new THREE.MeshStandardMaterial({ color: '#181c22', roughness: 0.85 });
    const hubMat = new THREE.MeshStandardMaterial({ color: '#cfd6de', roughness: 0.35, metalness: 0.7 });
    const lightMat = new THREE.MeshBasicMaterial({ color: '#fff5cc' });

    const deck = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.055, 0.94), frameMat);
    deck.position.set(0, 0.14, 0);
    deck.castShadow = true;

    const deckStripe = new THREE.Mesh(new THREE.BoxGeometry(0.248, 0.024, 0.76), this.accentMat);
    deckStripe.position.set(0, 0.162, 0);

    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.038, 1.06, 10), frameMat);
    stem.position.set(0, 0.66, -0.37);
    stem.rotation.x = 0.15;
    stem.castShadow = true;

    const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.48, 10), frameMat);
    bar.rotation.z = Math.PI / 2;
    bar.position.set(0, 1.16, -0.3);

    const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.042, 8, 8), lightMat);
    lamp.position.set(0, 1.07, -0.36);

    for (const wz of [-0.43, 0.43]) {
      const wheel = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.036, 8, 16), wheelMat);
      wheel.rotation.y = Math.PI / 2;
      wheel.position.set(0, 0.14, wz);
      const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.04, 12), hubMat);
      hub.rotation.z = Math.PI / 2;
      hub.position.set(0, 0.14, wz);
      this.scooterGroup.add(wheel, hub);
    }

    this.scooterGroup.add(deck, deckStripe, stem, bar, lamp);
    this.scooterGroup.visible = false;
  }

  private buildGlider(): void {
    // Sleek Torrey Pines coastal hang-glider wing that deploys when gliding above campus!
    const wingMat = new THREE.MeshStandardMaterial({
      color: '#00629b',
      roughness: 0.55,
      side: THREE.DoubleSide,
    });
    const stripeMat = new THREE.MeshStandardMaterial({
      color: '#ffcd00',
      roughness: 0.55,
      side: THREE.DoubleSide,
    });
    const barMat = new THREE.MeshStandardMaterial({ color: '#d8dee6', metalness: 0.6, roughness: 0.35 });

    const wingShape = new THREE.Shape();
    wingShape.moveTo(0, -0.65);
    wingShape.lineTo(2.15, 0.55);
    wingShape.lineTo(1.75, 0.85);
    wingShape.lineTo(0, 0.18);
    wingShape.lineTo(-1.75, 0.85);
    wingShape.lineTo(-2.15, 0.55);
    wingShape.closePath();

    const wingGeo = new THREE.ShapeGeometry(wingShape);
    wingGeo.rotateX(Math.PI / 2);
    const wing = new THREE.Mesh(wingGeo, wingMat);
    wing.position.set(0, 2.02, 0.05);
    wing.castShadow = true;

    const accentStrip = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.03, 0.18), stripeMat);
    accentStrip.position.set(0, 2.03, 0.08);

    const handleBar = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.85, 8), barMat);
    handleBar.rotation.z = Math.PI / 2;
    handleBar.position.set(0, 1.48, -0.08);

    for (const sx of [-0.36, 0.36]) {
      const strut = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.62, 6), barMat);
      strut.position.set(sx * 0.65, 1.75, -0.02);
      strut.rotation.z = sx > 0 ? 0.36 : -0.36;
      this.gliderGroup.add(strut);
    }

    this.gliderGroup.add(wing, accentStrip, handleBar);
    this.gliderGroup.visible = false;
  }

  applyConfig(cfg: AvatarConfig): void {
    this.hoodieMat.color.set(cfg.hoodieColor);
    this.accentMat.color.set(cfg.accentColor);
    this.skinMat.color.set(cfg.skinTone);
    this.hairMat.color.set(cfg.hairColor);
    for (const [k, obj] of Object.entries(this.hats)) {
      obj.visible = k === cfg.hat;
    }
  }

  update(
    dt: number,
    speed: number,
    mode: MovementMode,
    turnRate: number,
    grounded: boolean,
    emote: EmoteType | null = null,
  ): void {
    const isScooter = mode === 'scooter';
    const isGlide = mode === 'glide';
    this.scooterGroup.visible = isScooter;
    this.gliderGroup.visible = isGlide && !grounded;

    if (emote) {
      this.emoteTime += dt;
    } else {
      this.emoteTime = 0;
    }

    if (isScooter) {
      this.bodyGroup.position.y = 0.16;
      this.bodyGroup.rotation.z = THREE.MathUtils.lerp(this.bodyGroup.rotation.z, -turnRate * 0.16, 0.15);
      this.scooterGroup.rotation.z = this.bodyGroup.rotation.z;
      this.armL.rotation.set(-0.92, 0, 0.08);
      this.armR.rotation.set(-0.92, 0, -0.08);
      this.legL.rotation.set(0.08, 0, 0);
      this.legR.rotation.set(-0.14, 0, 0);
      return;
    }

    this.bodyGroup.position.y = 0;
    this.bodyGroup.rotation.z = THREE.MathUtils.lerp(this.bodyGroup.rotation.z, 0, 0.18);

    if (isGlide && !grounded) {
      this.armL.rotation.set(-2.55, 0, 0.32);
      this.armR.rotation.set(-2.55, 0, -0.32);
      this.legL.rotation.set(0.24, 0, 0);
      this.legR.rotation.set(-0.12, 0, 0);
      this.gliderGroup.rotation.z = THREE.MathUtils.lerp(this.gliderGroup.rotation.z, -turnRate * 0.22, 0.14);
      return;
    }

    if (emote && speed < 0.4 && grounded) {
      const t = this.emoteTime;
      if (emote === 'wave') {
        this.armR.rotation.set(-0.15, 0, -2.5 + Math.sin(t * 9.5) * 0.42);
        this.armL.rotation.set(0, 0, 0.1);
        this.legL.rotation.x = 0;
        this.legR.rotation.x = 0;
      } else if (emote === 'cheer') {
        const bounce = Math.abs(Math.sin(t * 7.5)) * 0.14;
        this.bodyGroup.position.y = bounce;
        this.armL.rotation.set(0, 0, 2.55 + Math.sin(t * 8) * 0.18);
        this.armR.rotation.set(0, 0, -2.55 - Math.sin(t * 8) * 0.18);
        this.legL.rotation.x = 0;
        this.legR.rotation.x = 0;
      } else if (emote === 'dance') {
        const beat = t * 8.5;
        this.bodyGroup.position.y = Math.abs(Math.sin(beat)) * 0.1;
        this.bodyGroup.rotation.z = Math.sin(beat * 0.5) * 0.14;
        this.armL.rotation.set(Math.sin(beat) * 0.8, 0, 0.55 + Math.cos(beat) * 0.3);
        this.armR.rotation.set(-Math.sin(beat) * 0.8, 0, -0.55 - Math.cos(beat) * 0.3);
        this.legL.rotation.x = Math.sin(beat) * 0.35;
        this.legR.rotation.x = -Math.sin(beat) * 0.35;
      }
      return;
    }

    if (speed > 0.35 && grounded) {
      this.walkPhase += dt * (4.8 + speed * 0.85);
      const swing = Math.sin(this.walkPhase) * Math.min(0.72, 0.24 + speed * 0.075);
      this.legL.rotation.x = swing;
      this.legR.rotation.x = -swing;
      this.armL.rotation.set(-swing * 0.72, 0, 0.06);
      this.armR.rotation.set(swing * 0.72, 0, -0.06);
      this.bodyGroup.position.y = Math.abs(Math.cos(this.walkPhase)) * 0.045;
    } else {
      this.legL.rotation.x = THREE.MathUtils.lerp(this.legL.rotation.x, 0, 0.18);
      this.legR.rotation.x = THREE.MathUtils.lerp(this.legR.rotation.x, 0, 0.18);
      this.armL.rotation.set(THREE.MathUtils.lerp(this.armL.rotation.x, 0, 0.18), 0, 0.06);
      this.armR.rotation.set(THREE.MathUtils.lerp(this.armR.rotation.x, 0, 0.18), 0, -0.06);
    }
  }
}
