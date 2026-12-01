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

  private hoodieMat: THREE.MeshLambertMaterial;
  private accentMat: THREE.MeshLambertMaterial;
  private skinMat: THREE.MeshLambertMaterial;
  private hairMat: THREE.MeshLambertMaterial;

  private armL: THREE.Group;
  private armR: THREE.Group;
  private legL: THREE.Group;
  private legR: THREE.Group;
  private headGroup: THREE.Group;
  private hats: Record<string, THREE.Object3D> = {};

  private walkPhase = 0;
  private emoteTime = 0;

  constructor(initial: AvatarConfig = DEFAULT_AVATAR) {
    this.hoodieMat = new THREE.MeshLambertMaterial({ color: initial.hoodieColor });
    this.accentMat = new THREE.MeshLambertMaterial({ color: initial.accentColor });
    this.skinMat = new THREE.MeshLambertMaterial({ color: initial.skinTone });
    this.hairMat = new THREE.MeshLambertMaterial({ color: initial.hairColor });
    const pantsMat = new THREE.MeshLambertMaterial({ color: '#1d2738' });
    const shoeMat = new THREE.MeshLambertMaterial({ color: '#f3f4f6' });
    const packMat = new THREE.MeshLambertMaterial({ color: '#182b49' });

    // Torso & Triton hoodie
    const torso = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.62, 0.26), this.hoodieMat);
    torso.position.y = 1.02;
    torso.castShadow = true;

    const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.1, 0.27), this.accentMat);
    stripe.position.y = 0.96;

    // Backpack
    const pack = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.44, 0.16), packMat);
    pack.position.set(0, 1.02, 0.19);
    pack.castShadow = true;

    // Head & face (-Z is forward!)
    this.headGroup = new THREE.Group();
    this.headGroup.position.set(0, 1.52, 0);

    const head = new THREE.Mesh(new THREE.SphereGeometry(0.21, 14, 14), this.skinMat);
    head.castShadow = true;
    this.headGroup.add(head);

    const hair = new THREE.Mesh(
      new THREE.SphereGeometry(0.22, 12, 12, 0, Math.PI * 2, 0, Math.PI * 0.56),
      this.hairMat,
    );
    hair.position.y = 0.02;
    hair.rotation.x = 0.18;
    this.headGroup.add(hair);

    // Subtle eyes facing -Z
    const eyeMat = new THREE.MeshBasicMaterial({ color: '#1a1c22' });
    for (const ex of [-0.07, 0.07]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.024, 6, 6), eyeMat);
      eye.position.set(ex, 0.02, -0.19);
      this.headGroup.add(eye);
    }

    this.buildHats();

    // Arms (pivoted at shoulder)
    this.armL = new THREE.Group();
    this.armL.position.set(-0.31, 1.28, 0);
    const sleeveL = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.48, 0.14), this.hoodieMat);
    sleeveL.position.y = -0.22;
    sleeveL.castShadow = true;
    const handL = new THREE.Mesh(new THREE.SphereGeometry(0.065, 8, 8), this.skinMat);
    handL.position.y = -0.48;
    this.armL.add(sleeveL, handL);

    this.armR = new THREE.Group();
    this.armR.position.set(0.31, 1.28, 0);
    const sleeveR = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.48, 0.14), this.hoodieMat);
    sleeveR.position.y = -0.22;
    sleeveR.castShadow = true;
    const handR = new THREE.Mesh(new THREE.SphereGeometry(0.065, 8, 8), this.skinMat);
    handR.position.y = -0.48;
    this.armR.add(sleeveR, handR);

    // Legs (pivoted at hip)
    this.legL = new THREE.Group();
    this.legL.position.set(-0.12, 0.72, 0);
    const pantL = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.58, 0.18), pantsMat);
    pantL.position.y = -0.29;
    pantL.castShadow = true;
    const shoeL = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.12, 0.28), shoeMat);
    shoeL.position.set(0, -0.62, -0.04);
    this.legL.add(pantL, shoeL);

    this.legR = new THREE.Group();
    this.legR.position.set(0.12, 0.72, 0);
    const pantR = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.58, 0.18), pantsMat);
    pantR.position.y = -0.29;
    pantR.castShadow = true;
    const shoeR = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.12, 0.28), shoeMat);
    shoeR.position.set(0, -0.62, -0.04);
    this.legR.add(pantR, shoeR);

    this.bodyGroup.add(torso, stripe, pack, this.headGroup, this.armL, this.armR, this.legL, this.legR);
    this.group.add(this.bodyGroup);

    this.buildScooter();
    this.group.add(this.scooterGroup);

    this.applyConfig(initial);
  }

  private buildHats(): void {
    // 1. Trident Cap
    const cap = new THREE.Group();
    const dome = new THREE.Mesh(
      new THREE.SphereGeometry(0.225, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.52),
      this.hoodieMat,
    );
    dome.position.y = 0.04;
    const visor = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.03, 0.22), this.accentMat);
    visor.position.set(0, 0.06, -0.22);
    cap.add(dome, visor);
    this.headGroup.add(cap);
    this.hats['cap'] = cap;

    // 2. La Jolla Sun Hat
    const sunhat = new THREE.Group();
    const brim = new THREE.Mesh(
      new THREE.CylinderGeometry(0.39, 0.41, 0.03, 16),
      new THREE.MeshLambertMaterial({ color: '#dec494' }),
    );
    brim.position.y = 0.13;
    const crown = new THREE.Mesh(
      new THREE.CylinderGeometry(0.19, 0.22, 0.14, 12),
      new THREE.MeshLambertMaterial({ color: '#dec494' }),
    );
    crown.position.y = 0.21;
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.215, 0.215, 0.04, 12), this.accentMat);
    band.position.y = 0.16;
    sunhat.add(brim, crown, band);
    this.headGroup.add(sunhat);
    this.hats['sunhat'] = sunhat;

    // 3. Beanie
    const beanie = new THREE.Group();
    const knit = new THREE.Mesh(
      new THREE.SphereGeometry(0.23, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.58),
      this.accentMat,
    );
    knit.position.y = 0.05;
    const pom = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 8), this.hoodieMat);
    pom.position.y = 0.3;
    beanie.add(knit, pom);
    this.headGroup.add(beanie);
    this.hats['beanie'] = beanie;

    // 4. Studio Headphones
    const phones = new THREE.Group();
    const phoneMat = new THREE.MeshLambertMaterial({ color: '#242933' });
    const arc = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.024, 6, 16, Math.PI), phoneMat);
    arc.position.y = 0.06;
    for (const sx of [-0.22, 0.22]) {
      const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.05, 10), phoneMat);
      cup.rotation.z = Math.PI / 2;
      cup.position.set(sx, 0.01, 0);
      const ring = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.055, 10), this.accentMat);
      ring.rotation.z = Math.PI / 2;
      ring.position.set(sx, 0.01, 0);
      phones.add(cup, ring);
    }
    phones.add(arc);
    this.headGroup.add(phones);
    this.hats['headphones'] = phones;
  }

  private buildScooter(): void {
    const frameMat = new THREE.MeshLambertMaterial({ color: '#1c2430' });
    const wheelMat = new THREE.MeshLambertMaterial({ color: '#15181e' });
    const lightMat = new THREE.MeshBasicMaterial({ color: '#fff3be' });

    const deck = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.06, 0.92), frameMat);
    deck.position.set(0, 0.14, 0);
    deck.castShadow = true;

    const deckStripe = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.025, 0.72), this.accentMat);
    deckStripe.position.set(0, 0.16, 0);

    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.04, 1.05, 8), frameMat);
    stem.position.set(0, 0.66, -0.36);
    stem.rotation.x = 0.14;

    const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.46, 8), frameMat);
    bar.rotation.z = Math.PI / 2;
    bar.position.set(0, 1.15, -0.29);

    const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.06, 0.06), lightMat);
    lamp.position.set(0, 1.06, -0.36);

    for (const wz of [-0.42, 0.42]) {
      const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.07, 12), wheelMat);
      wheel.rotation.z = Math.PI / 2;
      wheel.position.set(0, 0.12, wz);
      this.scooterGroup.add(wheel);
    }

    this.scooterGroup.add(deck, deckStripe, stem, bar, lamp);
    this.scooterGroup.visible = false;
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

    if (emote) {
      this.emoteTime += dt;
    } else {
      this.emoteTime = 0;
    }

    if (isScooter) {
      this.bodyGroup.position.y = 0.16;
      this.bodyGroup.rotation.z = THREE.MathUtils.lerp(this.bodyGroup.rotation.z, -turnRate * 0.16, 0.15);
      this.scooterGroup.rotation.z = this.bodyGroup.rotation.z;
      this.armL.rotation.set(-0.95, 0, 0.08);
      this.armR.rotation.set(-0.95, 0, -0.08);
      this.legL.rotation.set(0.08, 0, 0);
      this.legR.rotation.set(-0.14, 0, 0);
      return;
    }

    this.bodyGroup.position.y = 0;
    this.bodyGroup.rotation.z = THREE.MathUtils.lerp(this.bodyGroup.rotation.z, 0, 0.18);

    if (isGlide && !grounded) {
      this.armL.rotation.set(0.2, 0, 0.85);
      this.armR.rotation.set(0.2, 0, -0.85);
      this.legL.rotation.set(0.18, 0, 0);
      this.legR.rotation.set(-0.12, 0, 0);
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
      const swing = Math.sin(this.walkPhase) * Math.min(0.75, 0.25 + speed * 0.08);
      this.legL.rotation.x = swing;
      this.legR.rotation.x = -swing;
      this.armL.rotation.set(-swing * 0.75, 0, 0.06);
      this.armR.rotation.set(swing * 0.75, 0, -0.06);
      this.bodyGroup.position.y = Math.abs(Math.cos(this.walkPhase)) * 0.05;
    } else {
      this.legL.rotation.x = THREE.MathUtils.lerp(this.legL.rotation.x, 0, 0.18);
      this.legR.rotation.x = THREE.MathUtils.lerp(this.legR.rotation.x, 0, 0.18);
      this.armL.rotation.set(THREE.MathUtils.lerp(this.armL.rotation.x, 0, 0.18), 0, 0.06);
      this.armR.rotation.set(THREE.MathUtils.lerp(this.armR.rotation.x, 0, 0.18), 0, -0.06);
    }
  }
}
