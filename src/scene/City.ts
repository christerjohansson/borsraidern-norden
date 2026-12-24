import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import type { WorldView } from '../worker/protocol';
import { SECTOR_BY_ID } from '../data/sectors';
import { layoutCity, towerHeight, DISTRICTS, districtSize, type Placed } from './layout';
import { takeoverAnim, bankruptcyAnim, type Anim } from './animations';
import type { Country } from '../engine/types';

const REDUCED = typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Nordisk skymningsstad där varje torn är ett börsbolag. */
export class City {
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera: THREE.PerspectiveCamera;
  private controls: OrbitControls;
  private towers = new Map<string, THREE.Mesh>();
  private target = new Map<string, number>();
  private controllers = new Map<string, string | null>();
  private statuses = new Map<string, string>();
  private anims: Anim[] = [];
  private selectCbs: ((id: string) => void)[] = [];
  private hoverCbs: ((id: string | null, x: number, y: number) => void)[] = [];
  private raycaster = new THREE.Raycaster();
  private pointer = new THREE.Vector2();
  private highlight: THREE.LineSegments;
  private sky: THREE.Color = new THREE.Color('#3b4b6b');
  private skyTarget: THREE.Color = new THREE.Color('#3b4b6b');
  private sun: THREE.DirectionalLight;
  private raf = 0;
  private last = performance.now();
  private layout: Placed[] = [];
  private ro: ResizeObserver;

  constructor(private canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
    this.renderer.setPixelRatio(Math.min(2, window.devicePixelRatio));
    this.renderer.shadowMap.enabled = true;
    this.camera = new THREE.PerspectiveCamera(45, 1, 1, 2000);
    this.camera.position.set(40, 150, 260);
    this.controls = new OrbitControls(this.camera, canvas);
    this.controls.target.set(-20, 0, 0);
    this.controls.maxPolarAngle = Math.PI * 0.47;
    this.controls.minDistance = 20;
    this.controls.maxDistance = 600;
    this.controls.enableDamping = true;
    this.scene.background = this.sky;
    this.scene.fog = new THREE.Fog('#3b4b6b', 250, 750);
    this.scene.add(new THREE.HemisphereLight('#ffd9c2', '#1d2a44', 0.9));
    this.sun = new THREE.DirectionalLight('#ffb37a', 1.6);
    this.sun.position.set(-200, 120, 150);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    Object.assign(this.sun.shadow.camera, { left: -250, right: 250, top: 250, bottom: -250, far: 800 });
    this.scene.add(this.sun);
    const water = new THREE.Mesh(new THREE.PlaneGeometry(3000, 3000), new THREE.MeshStandardMaterial({ color: '#2a4a6b', roughness: 0.35, metalness: 0.3 }));
    water.rotation.x = -Math.PI / 2;
    water.position.y = -0.6;
    water.receiveShadow = true;
    this.scene.add(water);
    this.highlight = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(1, 1, 1)), new THREE.LineBasicMaterial({ color: '#fff4c2' }));
    this.highlight.visible = false;
    this.scene.add(this.highlight);
    canvas.addEventListener('pointerdown', this.onDown);
    canvas.addEventListener('wheel', () => { this.flyTo = null; }, { passive: true });
    canvas.addEventListener('pointerup', this.onClick);
    canvas.addEventListener('pointermove', this.onMove);
    canvas.addEventListener('pointerleave', () => this.hoverCbs.forEach((cb) => cb(null, 0, 0)));
    this.ro = new ResizeObserver(() => this.resize());
    this.ro.observe(canvas.parentElement ?? canvas);
    this.resize();
    this.loop();
  }

  onSelect(cb: (id: string) => void) { this.selectCbs.push(cb); }
  onHover(cb: (id: string | null, x: number, y: number) => void) { this.hoverCbs.push(cb); }

  private resize() {
    const p = this.canvas.parentElement ?? this.canvas;
    const w = p.clientWidth, h = p.clientHeight;
    if (!w || !h) return;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  private build(view: WorldView) {
    this.layout = layoutCity(view.companies.map((c) => ({ id: c.id, country: c.country, sector: c.sector, list: c.list, marketCapSEK: c.marketCapSEK })));
    const ground = new THREE.MeshStandardMaterial({ color: '#c9b7a6', roughness: 0.9 });
    for (const [country, d] of Object.entries(DISTRICTS) as [Country, (typeof DISTRICTS)['SE']][]) {
      const n = view.companies.filter((c) => c.country === country).length;
      if (!n) continue;
      const s = districtSize(n);
      const island = new THREE.Mesh(new THREE.BoxGeometry(s.w, 1, s.d), ground);
      island.position.set(d.x, -0.5, d.z);
      island.receiveShadow = true;
      this.scene.add(island);
      this.scene.add(this.label(d.namn, d.x, d.z + s.d / 2 + 6));
    }
    const geo = new THREE.BoxGeometry(1, 1, 1);
    geo.translate(0, 0, 0);
    for (const p of this.layout) {
      const c = view.companies.find((x) => x.id === p.id)!;
      const mat = new THREE.MeshStandardMaterial({ color: SECTOR_BY_ID[c.sector].farg, roughness: 0.55, metalness: 0.15 });
      const m = new THREE.Mesh(geo, mat);
      m.scale.set(p.w, p.h, p.w);
      m.position.set(p.x, p.h / 2, p.z);
      m.castShadow = true;
      m.receiveShadow = true;
      m.userData.id = p.id;
      this.scene.add(m);
      this.towers.set(p.id, m);
      this.target.set(p.id, p.h);
      this.controllers.set(p.id, c.controllerId);
      this.statuses.set(p.id, c.status);
    }
  }

  private label(text: string, x: number, z: number): THREE.Sprite {
    const cv = document.createElement('canvas');
    cv.width = 512; cv.height = 128;
    const g = cv.getContext('2d')!;
    g.font = '600 64px Newsreader, Georgia, serif';
    g.fillStyle = '#fff1e6';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(text, 256, 64);
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(cv), transparent: true, depthWrite: false }));
    s.scale.set(32, 8, 1);
    s.position.set(x, 4, z);
    return s;
  }

  /** Uppdatera staden från en ny ögonblicksbild. */
  update(view: WorldView, selectedId?: string) {
    if (!this.towers.size) this.build(view);
    const colorOf = new Map(view.players.map((p) => [p.id, p.color]));
    for (const c of view.companies) {
      const m = this.towers.get(c.id);
      if (!m) continue;
      const prevStatus = this.statuses.get(c.id);
      if (c.status === 'bankrupt' && prevStatus !== 'bankrupt') {
        this.statuses.set(c.id, c.status);
        if (REDUCED) { m.visible = false; } else this.anims.push(bankruptcyAnim(this.scene, m));
        continue;
      }
      this.statuses.set(c.id, c.status);
      if (c.status === 'bankrupt') continue;
      this.target.set(c.id, towerHeight(c.marketCapSEK));
      const prevCtrl = this.controllers.get(c.id);
      const mat = m.material as THREE.MeshStandardMaterial;
      const owner = c.controllerId ? colorOf.get(c.controllerId) : undefined;
      mat.color.set(owner ?? SECTOR_BY_ID[c.sector].farg);
      mat.emissive.set(owner ?? '#000000');
      mat.emissiveIntensity = owner ? 0.25 : 0;
      mat.opacity = c.status === 'delisted' ? 0.75 : 1;
      mat.transparent = c.status === 'delisted';
      if (c.controllerId && c.controllerId !== prevCtrl && owner && !REDUCED) this.anims.push(takeoverAnim(this.scene, m, owner));
      this.controllers.set(c.id, c.controllerId);
    }
    if (selectedId && this.towers.get(selectedId)) {
      const m = this.towers.get(selectedId)!;
      this.highlight.visible = true;
      this.highlight.position.copy(m.position);
      this.highlight.scale.set(m.scale.x + 0.6, m.scale.y + 0.6, m.scale.z + 0.6);
    } else this.highlight.visible = false;
    // Väder efter indexets 20-dagarstrend: varm solnedgång när det går upp, kall grå när det går ned.
    const idx = view.index;
    const tr = idx.length > 20 ? idx[idx.length - 1] / idx[idx.length - 21] - 1 : 0;
    const k = Math.max(-1, Math.min(1, tr * 15));
    this.skyTarget = new THREE.Color('#3b4b6b').lerp(new THREE.Color(k >= 0 ? '#c27b5f' : '#20262f'), Math.abs(k) * 0.6);
    this.sun.intensity = 1.2 + 0.8 * k;
  }

  private flyTo: { target: THREE.Vector3; pos: THREE.Vector3 } | null = null;
  /** Flyg kameran mjukt till ett torn. */
  focus(id: string) {
    const m = this.towers.get(id);
    if (!m) return;
    const h = this.target.get(id) ?? m.scale.y;
    const target = new THREE.Vector3(m.position.x, h * 0.5, m.position.z);
    const pos = target.clone().add(new THREE.Vector3(26 + h * 0.4, 58 + h * 1.1, 44 + h * 0.5));
    if (REDUCED) { this.controls.target.copy(target); this.camera.position.copy(pos); return; }
    this.flyTo = { target, pos };
  }

  private pick(e: PointerEvent): string | null {
    const r = this.canvas.getBoundingClientRect();
    this.pointer.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    this.raycaster.setFromCamera(this.pointer, this.camera);
    const hit = this.raycaster.intersectObjects([...this.towers.values()], false)[0];
    return (hit?.object.userData.id as string) ?? null;
  }
  private downAt = { x: 0, y: 0 };
  private onDown = (e: PointerEvent) => { this.downAt = { x: e.clientX, y: e.clientY }; this.flyTo = null; };
  private onClick = (e: PointerEvent) => {
    if (Math.hypot(e.clientX - this.downAt.x, e.clientY - this.downAt.y) > 6) return; // dragning, inte klick
    const id = this.pick(e);
    if (id) this.selectCbs.forEach((cb) => cb(id));
  };
  private onMove = (e: PointerEvent) => {
    const id = this.pick(e);
    const r = this.canvas.getBoundingClientRect();
    this.canvas.style.cursor = id ? 'pointer' : 'grab';
    this.hoverCbs.forEach((cb) => cb(id, e.clientX - r.left, e.clientY - r.top));
  };

  private loop = () => {
    this.raf = requestAnimationFrame(this.loop);
    const now = performance.now();
    const dt = Math.min(0.1, (now - this.last) / 1000);
    this.last = now;
    for (const [id, m] of this.towers) {
      if (this.statuses.get(id) === 'bankrupt') continue;
      const t = this.target.get(id)!;
      const k = REDUCED ? 1 : Math.min(1, dt * 3);
      m.scale.y += (t - m.scale.y) * k;
      m.position.y = m.scale.y / 2;
    }
    this.anims = this.anims.filter((a) => a(dt));
    this.sky.lerp(this.skyTarget, Math.min(1, dt));
    (this.scene.fog as THREE.Fog).color.copy(this.sky);
    if (this.flyTo) {
      const k = Math.min(1, dt * 2.5);
      this.controls.target.lerp(this.flyTo.target, k);
      this.camera.position.lerp(this.flyTo.pos, k);
      if (this.camera.position.distanceTo(this.flyTo.pos) < 0.5) this.flyTo = null;
    }
    this.controls.update();
    this.renderer.render(this.scene, this.camera);
  };

  dispose() {
    cancelAnimationFrame(this.raf);
    this.ro.disconnect();
    this.canvas.removeEventListener('pointerdown', this.onDown);
    this.canvas.removeEventListener('pointerup', this.onClick);
    this.canvas.removeEventListener('pointermove', this.onMove);
    this.controls.dispose();
    this.renderer.dispose();
  }
}
