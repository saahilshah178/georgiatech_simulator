// Small good-natured GT easter eggs:
//  - a stone bulldog (rival UGA's mascot) has snuck onto the roof of Klaus. Tip it over.
//  - Sideways' grave by Tech Tower: stop by and pay your respects.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { bus } from '../core/events.js';
import facts from '../data/pois.json';
import { findBuilding, roofPoint } from './geo.js';

function bulldogGeometry() {
  const parts = [];
  const box = (w, h, d, x, y, z) => parts.push(new THREE.BoxGeometry(w, h, d).translate(x, y, z));
  box(0.7, 0.45, 1.0, 0, 0.55, 0); // body
  box(0.62, 0.5, 0.5, 0, 0.85, 0.6); // head
  box(0.4, 0.22, 0.2, 0, 0.75, 0.9); // jowls
  for (const [x, z] of [[-0.25, 0.35], [0.25, 0.35], [-0.25, -0.35], [0.25, -0.35]]) box(0.18, 0.4, 0.18, x, 0.2, z);
  box(0.16, 0.14, 0.1, -0.22, 1.15, 0.55); // ears
  box(0.16, 0.14, 0.1, 0.22, 1.15, 0.55);
  box(1.0, 0.1, 1.4, 0, 0.0, 0.05); // plinth
  return mergeGeometries(parts);
}

export class EasterEggs {
  constructor(world, progress) {
    this.world = world;
    this.progress = progress;
    this._t = 0;

    const klaus = findBuilding(world, 'Christopher W. Klaus Advanced Computing Building');
    if (klaus) {
      const r = roofPoint(world, klaus);
      const dog = new THREE.Mesh(bulldogGeometry(), new THREE.MeshStandardMaterial({ color: 0x8d8a86, roughness: 0.85 }));
      dog.position.set(r.x, r.y, r.z);
      dog.rotation.y = Math.PI * 0.8;
      dog.castShadow = true;
      world.scene.add(dog);
      this.dog = dog;
      this.tipped = progress.has('bulldog');
      if (this.tipped) dog.rotation.z = Math.PI / 2;
      world.interact?.add({
        x: r.x,
        y: r.y + 0.6,
        z: r.z,
        r: 3,
        label: 'Tip over the bulldog',
        enabled: () => !this.tipped,
        onUse: () => this.tip(),
      });
    }

    // Sideways' grave (lat/lon from the researched landmark list)
    const grave = (facts.extra_landmarks || []).find((l) => /Sideways/.test(l.name));
    if (grave) {
      const m = world.meta;
      this.grave = { x: (grave.lon - m.lon0) * m.mx, z: -(grave.lat - m.lat0) * m.mz };
    }
  }

  tip() {
    this.tipped = true;
    this._tipT = 0;
    bus.emit('sfx', { name: 'thud', x: this.dog.position.x, z: this.dog.position.z });
    bus.emit('sfx', { name: 'cheer' });
    bus.emit('toast', { text: 'To Hell With Georgia!', icon: '🐝', big: true, time: 3.5 });
    this.progress.unlock('bulldog');
  }

  update(dt, world) {
    if (this.dog && this.tipped && this._tipT != null && this._tipT < 1) {
      this._tipT = Math.min(1, this._tipT + dt * 2.5);
      this.dog.rotation.z = (Math.PI / 2) * this._tipT * this._tipT;
    }
    this._t -= dt;
    if (this._t > 0 || !this.grave || !world.started) return;
    this._t = 0.5;
    const p = world.player;
    if (!this.progress.has('sideways') && p.speed < 0.3 && Math.hypot(p.pos.x - this.grave.x, p.pos.z - this.grave.z) < 5) {
      this.progress.unlock('sideways');
      bus.emit('toast', { text: 'Sideways (1945–1947) · the campus dog who walked at an angle', icon: '🐾', time: 4 });
    }
  }
}
