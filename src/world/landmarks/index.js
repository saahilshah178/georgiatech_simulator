import * as THREE from 'three';
import { MeshBuilder, createMaterials } from './kit.js';
import { buildTechTower } from './techTower.js';
import { buildCampanile } from './campanile.js';
import { buildStadium } from './stadium.js';
import { buildMidtown } from './midtown.js';
import { buildCampus } from './campus.js';
import { buildSkyline } from './skyline.js';
import { buildFurniture } from './furniture.js';
import { buildEntryProps } from './entryprops.js';
import { authoredFor } from '../facade/authored.js';

// Hand-built hero landmarks + street furniture layered on top of the extruded OSM buildings.
// Each landmark "site" merges into one solid (Lambert) and one glow (unlit, night-boosted) mesh,
// so a site costs about two draw calls. Animated bits register small update callbacks.

export function createLandmarks(world) {
  const mats = createMaterials();
  const group = new THREE.Group();
  group.name = 'landmarks';
  world.scene.add(group);
  const sites = [];
  const updaters = [];

  const ctx = {
    world,
    mats,
    group,
    terrain: world.terrain,
    collision: world.collision,
    /** A named merged-mesh bucket: { solid, glow } MeshBuilders. */
    site(name, { shadow = true } = {}) {
      const s = { name, solid: new MeshBuilder(), glow: new MeshBuilder(), shadow };
      sites.push(s);
      return s;
    },
    onUpdate(fn) {
      updaters.push(fn);
    },
    /**
     * Find data buildings by exact OSM name. A building with an authored spec (src/data/buildings)
     * has its whole look there, so the add-ons in this folder step aside unless the spec says `legacy: true`.
     */
    buildings(name) {
      const list = world.data.buildings.filter((b) => b.name === name && !b.partOf);
      const spec = list.length ? authoredFor(list[0]) : null;
      return spec && !spec.legacy ? [] : list;
    },
    poi(name) {
      return world.data.pois.find((p) => p.name === name) || null;
    },
    area(name) {
      return world.data.areas.find((a) => a.name === name) || null;
    },
  };

  const api = { group, materials: mats };
  // each builder is independent: a missing OSM feature just skips that landmark
  const builders = [buildTechTower, buildCampanile, buildStadium, buildMidtown, buildCampus, buildSkyline, buildFurniture, buildEntryProps];
  for (const build of builders) {
    try {
      Object.assign(api, build(ctx) || {});
    } catch (err) {
      console.error(`[landmarks] ${build.name} failed`, err);
    }
  }

  for (const s of sites) {
    const solid = s.solid.build(mats.solid, { shadow: s.shadow });
    if (solid) {
      solid.name = `${s.name}:solid`;
      group.add(solid);
    }
    const glow = s.glow.build(mats.glow);
    if (glow) {
      glow.name = `${s.name}:glow`;
      group.add(glow);
    }
  }

  let lastNight = -1;
  api.update = (dt, w) => {
    const night = w.sky ? w.sky.night : 0;
    if (Math.abs(night - lastNight) > 0.002) {
      lastNight = night;
      mats.setNight(night);
    }
    const t = w.time.elapsed;
    for (let i = 0; i < updaters.length; i++) updaters[i](dt, t, night, w);
  };
  return api;
}
