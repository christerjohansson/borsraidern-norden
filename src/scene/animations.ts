import * as THREE from 'three';

/** Tidsbaserade animationer som körs i renderloopen. Returnerar false när de är klara. */
export type Anim = (dt: number) => boolean;

/** Lyftkran bredvid tornet som hissar upp ägarens flagga på taket. */
export function takeoverAnim(scene: THREE.Scene, tower: THREE.Mesh, color: string): Anim {
  const h = tower.scale.y;
  const g = new THREE.Group();
  const steel = new THREE.MeshStandardMaterial({ color: '#e0a526', metalness: 0.4, roughness: 0.6 });
  const mast = new THREE.Mesh(new THREE.BoxGeometry(0.5, h + 8, 0.5), steel);
  mast.position.set(tower.position.x + 3, (h + 8) / 2, tower.position.z);
  const jib = new THREE.Mesh(new THREE.BoxGeometry(7, 0.4, 0.4), steel);
  jib.position.set(tower.position.x + 1.5, h + 8, tower.position.z);
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 4), new THREE.MeshStandardMaterial({ color: '#dddddd' }));
  const flag = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 1.5), new THREE.MeshStandardMaterial({ color, side: THREE.DoubleSide, emissive: color, emissiveIntensity: 0.4 }));
  flag.position.set(1.2, 1.2, 0);
  const flagGroup = new THREE.Group();
  flagGroup.add(pole, flag);
  flagGroup.position.set(tower.position.x, h + 8, tower.position.z);
  g.add(mast, jib, flagGroup);
  scene.add(g);
  let t = 0;
  return (dt) => {
    t += dt;
    // 0–2 s: flaggan sänks ned på taket. 2–4 s: vajar. Därefter tas kranen bort.
    const y = t < 2 ? h + 8 - (t / 2) * 6 : h + 2;
    flagGroup.position.y = y;
    flag.rotation.y = Math.sin(t * 6) * 0.25;
    if (t > 4.5) { g.remove(mast, jib); }
    if (t > 12) { scene.remove(g); return false; }
    return true;
  };
}

/** Rivning vid konkurs: tornet sjunker ihop och dammar. */
export function bankruptcyAnim(scene: THREE.Scene, tower: THREE.Mesh): Anim {
  const start = tower.scale.y;
  const dust = new THREE.Points(
    new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(Array.from({ length: 300 }, (_, i) => (i % 3 === 1 ? Math.random() * 3 : (Math.random() - 0.5) * 6)), 3)),
    new THREE.PointsMaterial({ color: '#b8a99a', size: 0.5, transparent: true, opacity: 0.8 }),
  );
  dust.position.set(tower.position.x, 0, tower.position.z);
  scene.add(dust);
  let t = 0;
  return (dt) => {
    t += dt;
    const k = Math.min(1, t / 3);
    tower.scale.y = Math.max(0.05, start * (1 - k));
    tower.position.y = tower.scale.y / 2;
    dust.scale.setScalar(1 + k * 3);
    (dust.material as THREE.PointsMaterial).opacity = 0.8 * (1 - k);
    if (k >= 1) { scene.remove(dust); return false; }
    return true;
  };
}

/** Nytt bolag: tornet växer upp ur marken. */
export function ipoAnim(tower: THREE.Mesh, target: number): Anim {
  let t = 0;
  tower.scale.y = 0.05;
  return (dt) => {
    t += dt;
    const k = Math.min(1, t / 2.5);
    const e = 1 - Math.pow(1 - k, 3);
    tower.scale.y = Math.max(0.05, target * e);
    tower.position.y = tower.scale.y / 2;
    return k < 1;
  };
}
