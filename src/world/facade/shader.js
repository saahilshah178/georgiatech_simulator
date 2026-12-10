import * as THREE from 'three';
import { skyEnv } from '../sky.js';
import { injectNightLight } from '../nightlights.js';

// The building shader. One Lambert material draws every building in the game; what a surface looks
// like comes from three things carried on the vertices:
//
//   color   the surface tint (wall / roof / trim colour of that building)
//   uv      metres: (distance along the wall, height above the building's floor line) for facades,
//           material coordinates for roofs
//   aGnd    facades only: (height of the ground at this point of the wall relative to the floor line,
//           its slope along the wall): storeys carry on below the floor line where a site falls away
//   aSurf   (kind, row-or-layer, wall length, wall height)
//             kind 0  facade   — `row` indexes the facade table (see FACADE_FIELDS in spec.js)
//             kind 1  roof     — `row` is a material layer; uv is in metres
//             kind 2  solid    — trim, columns, canopies: material layer, mapped by world position
//             kind 3  glazing  — a sheet of glass (doors, skylights, canopies)
//             kind 4  self-lit (signs, lamps)
//           for every kind but a facade the 4th value is an interior slot (1-4): while that interior
//           is shown the surface is not drawn (the glass of a door that stands open)
//
// Walkable interiors (src/world/interiors): `uInterior[slot - 1]` = (shown, floor y, ceiling y, 0).
// A facade row carrying a slot (p0.w) loses its window panes between those heights while the
// interior is shown, so the room behind the glass can be seen; far away it stays painted. With
// slot + 4 it loses the whole wall there: the interior draws that glass wall itself.
//
// A facade is laid out analytically from its row of parameters: bays along the wall, floors up it,
// an opening per bay (punched windows, pairs, arches, ribbons or a full curtain wall), frames and
// glazing bars, sills, lintels, belt courses, piers, a plinth and a cornice. Everything is measured
// in metres so proportions stay true on any wall, and every edge is filtered against the pixel
// footprint so distant facades settle to their average colour instead of shimmering.

export const FACADE_TEXELS = 12;

/** Interior slots shared by every material drawn with this shader (set by src/world/interiors). */
export const interiorSlots = [new THREE.Vector4(), new THREE.Vector4(), new THREE.Vector4(), new THREE.Vector4()];

const VERT_DECL = /* glsl */ `
  attribute vec4 aSurf;
  attribute vec2 aGnd;
  varying vec4 vSurf;
  varying vec2 vGnd;
  varying vec2 vFuv;
  varying vec3 vWPos;
  varying vec3 vWNrm;`;

const VERT_BODY = /* glsl */ `
  vSurf = aSurf;
  vGnd = aGnd;
  vFuv = uv;
  vWPos = position;
  vWNrm = normal;`;

const FRAG_DECL = /* glsl */ `
  precision highp sampler2DArray;
  uniform sampler2DArray uMatTex;
  uniform sampler2D uFacadeTex;
  uniform float uMatScale[32];
  uniform float uNight;
  uniform float uTime;
  uniform vec3 uSkyZenith; uniform vec3 uSkyHorizon; uniform vec3 uSunDirW; uniform vec3 uSunTint;
  uniform vec4 uInterior[4];
  varying vec4 vSurf;
  varying vec2 vGnd;
  varying vec2 vFuv;
  varying vec3 vWPos;
  varying vec3 vWNrm;

  vec3 gLit = vec3(0.0);

  float bHash(vec2 p) { p = fract(p * vec2(443.897, 441.423)); p += dot(p, p.yx + 19.19); return fract((p.x + p.y) * p.x); }
  float bNoise(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(bHash(i), bHash(i + vec2(1.0, 0.0)), f.x), mix(bHash(i + vec2(0.0, 1.0)), bHash(i + vec2(1.0, 1.0)), f.x), f.y);
  }
  vec4 fRow(int k, int row) { return texelFetch(uFacadeTex, ivec2(k, row), 0); }
  vec4 matTex(float layer, vec2 uv, vec2 dx, vec2 dy) {
    float s = uMatScale[int(layer + 0.5)];
    return textureGrad(uMatTex, vec3(uv / s, floor(layer + 0.5)), dx / s, dy / s);
  }
  vec3 matColor(vec3 tint, vec4 m, float jointTone, float jointK) {
    return mix(tint * m.rgb * 2.0, vec3(jointTone), m.a * jointK);
  }
  // 1 inside [lo, hi], filtered over a footprint of aa metres
  float span(float x, float lo, float hi, float aa) {
    return clamp((x - lo) / aa + 0.5, 0.0, 1.0) * clamp((hi - x) / aa + 0.5, 0.0, 1.0);
  }
  // a line of half-width hw at distance d from its centre; thinner than a pixel it fades instead of sparkling
  float lineCov(float d, float hw, float aa) {
    return clamp((hw - d) / aa + 0.5, 0.0, 1.0) * min(1.0, 2.0 * hw / aa + 0.15);
  }
  // what a mirror with normal n shows: sky gradient, a ragged skyline near the horizon, the sun
  vec3 skyReflect(vec3 n, vec3 v, float rnd) {
    vec3 r = reflect(-v, n);
    vec3 sky = mix(uSkyHorizon, uSkyZenith, clamp(r.y * 1.6, 0.0, 1.0));
    float az = atan(r.z, r.x);
    float line = 0.07 + 0.16 * bNoise(vec2(az * 7.0, rnd * 3.0)) + 0.05 * bNoise(vec2(az * 31.0, 1.7));
    vec3 town = mix(vec3(0.20, 0.22, 0.21), uSkyHorizon * 0.5, 0.35) * (0.55 + 0.45 * (1.0 - uNight));
    sky = mix(sky, town, smoothstep(line + 0.03, line - 0.03, r.y));
    sky = mix(sky, uSkyHorizon * 0.3, clamp(-r.y * 3.0, 0.0, 1.0));
    return sky + uSunTint * pow(max(dot(r, uSunDirW), 0.0), 220.0) * 3.0;
  }`;

const FRAG_BODY = /* glsl */ `
  {
    float kind = floor(vSurf.x + 0.5);
    if (kind > 0.5 && vSurf.w > 0.5 && uInterior[int(vSurf.w + 0.5) - 1].x > 0.5) discard;
    vec3 nW = normalize(vWNrm);
    vec3 vW = normalize(cameraPosition - vWPos);
    vec3 tint = diffuseColor.rgb;
    vec2 gdx = dFdx(vFuv), gdy = dFdy(vFuv);
    // large-scale tone drift so big walls and roofs are not one flat sheet
    float macro = 0.93 + 0.14 * bNoise(vWPos.xz * 0.09 + vWPos.y * 0.13) ;

    if (kind < 0.5) {
      // ------------------------------------------------------------------ facade
      int row = int(vSurf.y + 0.5);
      vec4 p0 = fRow(0, row), p1 = fRow(1, row), p2 = fRow(2, row), p3 = fRow(3, row);
      vec4 p4 = fRow(4, row), p5 = fRow(5, row), p6 = fRow(6, row), p7 = fRow(7, row);
      vec4 p8 = fRow(8, row), p9 = fRow(9, row), p10 = fRow(10, row), p11 = fRow(11, row);
      float u = vFuv.x, v = vFuv.y, L = vSurf.z, H = vSurf.w;
      vec2 aa = max(abs(gdx) + abs(gdy), vec2(1e-4));

      vec4 mWall = matTex(p0.x, vFuv, gdx, gdy);
      vec3 wall = matColor(tint, mWall, p0.y, p0.z) * macro;
      vec4 mTrim = matTex(p1.w, vFuv, gdx, gdy);
      vec3 trim = matColor(p1.rgb, mTrim, 0.2, 0.35);

      // floors
      float bayW = p4.x, floorH = p4.y, groundH = p4.z, baseH = p4.w;
      float bandH = p7.x, corniceH = p7.y, lintelH = p7.z, sillH = p7.w;
      float bodyTop = H - corniceH;
      float nFl = floor(max(bodyTop - groundH, 0.0) / floorH + 0.5);
      float fh = nFl > 0.5 ? (bodyTop - groundH) / nFl : floorH;
      // storeys carry on below the floor line (v < 0) where the site falls away
      float below = step(v, 0.0);
      float isGround = step(v, groundH) * step(0.01, groundH) * (1.0 - below);
      float fi = below > 0.5 ? floor(v / fh) : (isGround > 0.5 ? 0.0 : 1.0 + floor(max(v - groundH, 0.0) / fh));
      float ch = isGround > 0.5 ? groundH : fh;
      float storeyBase = below > 0.5 ? fi * fh : (isGround > 0.5 ? 0.0 : groundH + (fi - 1.0) * fh);
      float fy = v - storeyBase;
      float inBody = step(v, bodyTop) * (isGround > 0.5 ? 1.0 : step(0.5, nFl));

      // bays
      float nb = max(1.0, floor(L / bayW + 0.4));
      float bw = L / nb;
      float bi = floor(u / bw);
      float fx = u - bi * bw;
      float hasWin = step(bayW * 0.72, L);

      // the opening for this cell
      float winW = p5.x, winH = p5.y, sill = p5.z, arch = p5.w;
      float group = max(1.0, p8.y), gap = p8.z, groundType = p8.x;
      float glassType = p2.w;
      float mullX = p6.x, mullY = p6.y;
      float shop = 0.0;
      if (isGround > 0.5) {
        if (groundType > 0.5 && groundType < 1.5) {        // storefront glazing
          winW = bw - 0.45; sill = 0.4; winH = groundH - 1.25; group = 1.0; arch = 0.0; mullX = max(2.0, floor(bw / 1.5)); mullY = 1.0; shop = 1.0;
        } else if (groundType > 1.5 && groundType < 2.5) { // open arcade
          winW = bw - 0.9; sill = 0.0; winH = groundH - 0.55; group = 1.0; arch = 0.35; glassType = 2.0; mullX = 1.0; mullY = 1.0;
        } else if (groundType > 2.5) {
          hasWin = 0.0;
        }
      }
      winW = min(winW, bw);
      winH = min(winH, ch - sill - 0.08);
      float spanW = group * winW + (group - 1.0) * gap;
      float ribbon = step(bw - 0.03, spanW);
      spanW = min(spanW, bw);
      float xw = fx - (bw - spanW) * 0.5;
      float pitch = winW + gap;
      float wi = clamp(floor(xw / pitch), 0.0, group - 1.0);
      float lx = ribbon > 0.5 ? fx : xw - wi * pitch;
      float lw = ribbon > 0.5 ? bw : winW;
      float ly = fy - sill;
      float cx = ribbon > 0.5 ? 1.0 : span(lx, 0.0, lw, aa.x) * span(xw, 0.0, spanW, aa.x);
      float cy = span(ly, 0.0, winH, aa.y);
      float archR = arch * lw * 0.5;
      float ringD = 9.0;
      if (archR > 0.02) {
        float ay = ly - (winH - archR);
        if (ay > 0.0) {
          float ex = (lx - lw * 0.5) / (lw * 0.5), ey = ay / archR;
          float e = sqrt(ex * ex + ey * ey);
          ringD = (e - 1.0) * min(lw * 0.5, archR);
          cx *= clamp(-ringD / max(aa.x, aa.y) + 0.5, 0.0, 1.0);
        }
      }
      // no window where the ground stands against the wall (ground taken at the opening, not the pixel)
      float uMid = bi * bw + (bw - spanW) * 0.5 + (ribbon > 0.5 ? fx : wi * pitch + lw * 0.5);
      float gWin = vGnd.x + vGnd.y * (uMid - u) + abs(vGnd.y) * lw * 0.5 * (1.0 - ribbon);
      hasWin *= step(gWin + 0.25, storeyBase + max(sill, 0.45));
      float open = cx * cy * hasWin * inBody;
      // curtain wall: glass runs floor to floor, so the wall behind it never shows
      float curtain = ribbon * step(ch - 0.12, sill + winH) * step(sill, 0.05);

      // ---- solid parts of the wall
      vec3 col = wall;
      vec4 mAcc = matTex(p10.w > 0.5 ? 5.0 : p0.x, vFuv, gdx, gdy);
      vec3 accent = matColor(p10.rgb, mAcc, 0.12, p10.w > 0.5 ? 0.5 : p0.z);
      // spandrels (between a ribbon's head and the sill above) in the accent finish
      float spand = ribbon * inBody * hasWin * step(0.5, p10.w) * (1.0 - cy);
      col = mix(col, accent, spand);
      // belt course at each floor line
      float dBand = isGround > 0.5 ? groundH - v : min(fy, ch - fy);
      float band = lineCov(dBand, bandH * 0.5, aa.y) * step(0.01, bandH) * inBody * step(0.5, nFl + isGround) * step(vGnd.x + 0.6, v);
      col = mix(col, trim, band);
      // sill and lintel (or the ring of an arch)
      float inX = span(lx, -0.07, lw + 0.07, aa.x) * (1.0 - ribbon) + ribbon;
      float sillC = span(ly, -sillH, 0.0, aa.y) * inX * hasWin * inBody * step(0.01, sillH) * step(0.05, sill);
      float lintC = span(ly, winH, winH + lintelH, aa.y) * inX * hasWin * inBody * step(0.01, lintelH) * step(archR, 0.02);
      float ringC = step(0.02, archR) * span(ringD, 0.0, max(lintelH, 0.12), max(aa.x, aa.y)) * hasWin * inBody * step(winH - archR, ly);
      col = mix(col, trim, max(max(sillC, lintC), ringC));
      // shutters either side of a window
      float sh = p11.z;
      if (sh > 0.01) {
        float sw = lw * 0.5;
        float shut = (span(lx, -sw - 0.04, -0.04, aa.x) + span(lx, lw + 0.04, lw + sw + 0.04, aa.x)) * cy * hasWin * inBody * (1.0 - ribbon) * (1.0 - isGround * shop);
        float slat = 0.86 + 0.14 * step(0.5, fract(ly * 9.0));
        col = mix(col, p10.rgb * slat, shut * step(0.5, sh));
      }
      // piers on bay lines (drawn over ribbons and spandrels)
      float pierEvery = p6.z, pierW = p6.w;
      float pier = 0.0;
      if (pierEvery > 0.5) {
        float nearB = fx < bw * 0.5 ? bi : bi + 1.0;
        float dB = min(fx, bw - fx);
        float isP = step(mod(nearB, pierEvery), 0.5);
        pier = lineCov(dB, pierW * 0.5, aa.x) * isP * step(v, bodyTop);
        col = mix(col, accent, pier);
      }
      // plinth
      vec4 mBase = matTex(p9.w, vFuv, gdx, gdy);
      vec3 base = matColor(p9.rgb, mBase, 0.16, 0.45);
      // level, stepping down a storey at a time where the ground drops away
      float gk = floor(vGnd.x / fh + 0.55);
      float plinthBase = gk < 0.5 ? gk * fh : (groundH > 0.01 ? groundH : fh) + (gk - 1.0) * fh;
      float baseC = clamp((plinthBase + baseH - v) / aa.y + 0.5, 0.0, 1.0) * step(0.01, baseH);
      col = mix(col, base, baseC);
      // cornice with a shadow under it, and the parapet coping above the roof line
      float corn = span(v, bodyTop, H + 0.02, aa.y) * step(0.01, corniceH);
      float dent = corniceH > 0.45 ? 0.86 + 0.14 * step(0.5, fract(u / 0.34)) * step(v, bodyTop + corniceH * 0.38) : 1.0;
      col = mix(col, trim * dent, corn);
      col *= 1.0 - 0.3 * span(v, bodyTop - 0.16, bodyTop, aa.y) * step(0.01, corniceH) * (1.0 - pier);
      float coping = clamp((v - (vSurf.w + p11.w - 0.16)) / aa.y + 0.5, 0.0, 1.0) * step(0.05, p11.w);
      col = mix(col, trim * 0.96, coping);

      // ---- the opening itself
      vec2 pane = vec2(bi * 7.0 + wi, fi);
      float rnd = bHash(pane + floor(vWPos.xz * 0.05) + float(row) * 0.37);
      float rnd2 = bHash(pane * 1.37 + floor(vWPos.xz * 0.031) + 3.1);
      vec3 glassTint = p3.rgb;
      float isVoid = step(1.5, glassType) * step(glassType, 2.5);
      // a dim room: darker toward the ceiling, the floor catching a little daylight
      float gy = clamp(ly / max(winH, 0.1), 0.0, 1.0);
      vec3 room = glassTint * mix(1.25, 0.55, gy) * (0.75 + 0.5 * rnd);
      // blinds drawn to a random height in some windows
      float blindK = step(rnd2, p11.y) * (1.0 - isVoid) * (1.0 - shop);
      float drop = 0.25 + 0.7 * bHash(pane * 3.3 + 1.9);
      float blind = blindK * step(1.0 - drop, gy);
      float slats = 0.9 + 0.1 * step(0.5, fract(ly * 16.0)) * clamp(1.0 - aa.y * 30.0, 0.0, 1.0);
      room = mix(room, vec3(0.62, 0.6, 0.55) * slats * (0.8 + 0.3 * rnd), blind * 0.92);
      room = mix(room, vec3(0.012, 0.013, 0.016), isVoid);
      // frame and glazing bars
      float ft = ribbon > 0.5 ? 0.05 : 0.065;
      float dEdge = min(min(lx, lw - lx), min(ly, winH - ly));
      float frameC = ribbon > 0.5 ? lineCov(min(ly, winH - ly), ft, aa.y) : clamp((ft - dEdge) / max(aa.x, aa.y) + 0.5, 0.0, 1.0);
      float gxn = lx / lw * mullX, gyn = ly / winH * mullY;
      float dmx = abs(gxn - floor(gxn + 0.5)) * lw / mullX;
      float dmy = abs(gyn - floor(gyn + 0.5)) * winH / mullY;
      float bars = max(lineCov(dmx, 0.028, aa.x) * step(1.5, mullX), lineCov(dmy, 0.028, aa.y) * step(1.5, mullY));
      // a ribbon still has a mullion on every bay line
      bars = max(bars, ribbon * lineCov(min(fx, bw - fx), 0.035, aa.x));
      frameC = max(frameC, bars) * (1.0 - isVoid);
      vec3 inside = mix(room, p2.rgb, frameC);
      // the reveal: the head and one jamb sit in shadow
      float reveal = (1.0 - smoothstep(0.0, 0.16, winH - ly)) * 0.55 + (1.0 - smoothstep(0.0, 0.1, lx)) * 0.3 * (1.0 - ribbon);
      inside *= 1.0 - reveal * (1.0 - curtain);
      // balcony: slab edge and a glass rail across the lower part of the opening
      if (p8.w > 0.5 && isGround < 0.5) {
        float rail = span(ly, -0.25, 1.05, aa.y) * cx * hasWin * inBody;
        float slab = span(ly, -0.25, -0.02, aa.y) * cx * hasWin * inBody;
        inside = mix(inside, inside * 0.72 + vec3(0.05), span(ly, 0.0, 1.05, aa.y) * 0.5);
        inside = mix(inside, p2.rgb * 0.8, lineCov(abs(ly - 1.05), 0.03, aa.y));
        col = mix(col, trim * 0.9, slab * (1.0 - open));
      }
      // curtain-wall spandrel glass at the floor line
      float spGlass = curtain * step(1.5, p10.w) * step(fy, 0.9) * step(0.5, fi);
      inside = mix(inside, p10.rgb * (0.85 + 0.2 * rnd), spGlass * (1.0 - frameC));

      vec3 detailed = mix(col, inside, open);
      // far away: settle to the area-weighted average so the facade neither shimmers nor loses its windows
      float areaFrac = clamp(spanW * winH / (bw * ch), 0.0, 1.0) * hasWin * inBody;
      vec3 avgRoom = mix(glassTint * 0.9, vec3(0.012), isVoid);
      vec3 flatCol = mix(col, mix(avgRoom, p2.rgb, 0.18 * (1.0 - isVoid)), areaFrac * (1.0 - pier));
      float far = clamp(max(aa.x / max(lw, 0.3), aa.y / max(winH, 0.3)) * 1.6 - 0.35, 0.0, 1.0);
      if (p0.w > 0.5) {
        // slots 1-4: only the panes open; 5-8: the whole wall between floor and ceiling (the room draws its own glazing)
        float full = step(4.5, p0.w);
        vec4 seen = uInterior[int(p0.w + 0.5) - 1 - int(full) * 4];
        if (seen.x > 0.5 && vWPos.y > seen.y && vWPos.y < seen.z && (full > 0.5 || (open * (1.0 - frameC) * (1.0 - blind) > 0.5 && far < 0.5))) discard;
      }
      float glassAmt = mix(open * (1.0 - frameC) * (1.0 - blind * 0.8), areaFrac * 0.8, far) * (1.0 - isVoid) * (1.0 - pier);
      diffuseColor.rgb = mix(detailed, flatCol, far);

      // grime where the wall meets the ground, a little brighter toward the top of tall buildings
      diffuseColor.rgb *= mix(0.72, 1.0, smoothstep(-0.2, 2.4, v - vGnd.x)) * (0.97 + 0.05 * smoothstep(8.0, 40.0, v));

      // reflections: the sky and the skyline in the glass, stronger at grazing angles
      float fres = pow(1.0 - max(dot(nW, vW), 0.0), 4.0);
      float mirror = (p3.w * 0.32 + (0.25 + 0.6 * p3.w) * fres);
      gLit = skyReflect(nW, vW, rnd) * mirror * glassAmt * (1.0 - 0.75 * uNight);
      diffuseColor.rgb *= 1.0 - 0.6 * mirror * glassAmt;
      // after dark: some rooms are lit — warm, neutral or cool — brighter toward the ceiling
      float r2 = bHash(pane * 1.91 + floor(vWPos.xz * 0.027) + 7.7);
      float litOn = step(1.0 - p11.x, r2);
      float tone = bHash(pane * 2.71 + 9.3);
      vec3 lamp = tone < 0.5 ? vec3(1.0, 0.66, 0.34) : tone < 0.82 ? vec3(1.0, 0.84, 0.6) : vec3(0.7, 0.82, 1.0);
      float tv = step(0.93, tone) * (0.6 + 0.4 * sin(uTime * 9.0 + rnd * 40.0) * sin(uTime * 3.3 + r2 * 20.0));
      lamp = mix(lamp, vec3(0.45, 0.6, 1.0) * (0.7 + tv), step(0.93, tone));
      float grad = 0.5 + 0.65 * gy;
      float nightGlass = mix(open * (1.0 - frameC) * (1.0 - blind * 0.45), areaFrac * 0.75, far) * (1.0 - pier);
      gLit += lamp * nightGlass * litOn * uNight * grad * (0.45 + 0.75 * rnd) * mix(1.0, 0.35, isVoid);
      // shopfronts stay lit
      gLit += vec3(1.0, 0.9, 0.72) * nightGlass * shop * uNight * 0.55;
    } else if (kind < 1.5) {
      // ------------------------------------------------------------------ roof
      vec4 m = matTex(vSurf.y, vFuv, gdx, gdy);
      // weathering that never repeats: broad stains and ponding, so no roof shows its texture tile from the air
      float stain = bNoise(vWPos.xz * 0.031 + 11.0) * 0.55 + bNoise(vWPos.xz * 0.17 + 3.0) * 0.3 + bNoise(vWPos.xz * 0.9) * 0.15;
      diffuseColor.rgb = matColor(tint, m, 0.07, 0.55) * (0.84 + 0.3 * stain);
      // a parking deck's top level: painted stalls
      if (vSurf.z > 0.5 && vSurf.z < 1.5) {
        vec2 aa = max(abs(gdx) + abs(gdy), vec2(1e-4));
        float aisle = mod(vFuv.y, 18.0);
        float inStall = step(1.2, aisle) * step(aisle, 6.2) + step(11.8, aisle) * step(aisle, 16.8);
        float dl = abs(fract(vFuv.x / 2.7) - 0.5) * 2.7;
        float stripe = lineCov(1.35 - dl, 0.06, aa.x) * inStall;
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.78), stripe * 0.8);
      }
    } else if (kind < 2.5) {
      // ------------------------------------------------------------------ solid trim, by world position
      vec3 an = abs(nW);
      float top = step(0.6, an.y);
      float xmaj = step(an.z, an.x) * (1.0 - top);
      vec2 tuv = top * vWPos.xz + xmaj * vWPos.zy + (1.0 - top) * (1.0 - xmaj) * vWPos.xy;
      vec4 m = matTex(vSurf.y, tuv, dFdx(tuv), dFdy(tuv));
      diffuseColor.rgb = matColor(tint, m, 0.2, 0.45);
    } else if (kind < 3.5) {
      // ------------------------------------------------------------------ a sheet of glass
      float rnd = bHash(floor(vWPos.xz * 0.5));
      float fres = pow(1.0 - max(dot(nW, vW), 0.0), 4.0);
      float mirror = 0.22 + 0.6 * fres;
      gLit = skyReflect(nW, vW, rnd) * mirror * (1.0 - 0.75 * uNight) + vec3(1.0, 0.86, 0.62) * uNight * vSurf.z * 0.5;
      diffuseColor.rgb = tint * (1.0 - 0.5 * mirror);
    } else {
      // ------------------------------------------------------------------ self-lit (signs)
      gLit = tint * (0.25 + 0.9 * uNight) * vSurf.z;
    }
  }`;

/** Patch a MeshLambertMaterial's shader into the building shader. */
export function patchFacadeShader(shader, uniforms) {
  Object.assign(shader.uniforms, { uInterior: { value: interiorSlots } }, uniforms, skyEnv);
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', `#include <common>\n${VERT_DECL}`)
    .replace('#include <begin_vertex>', `#include <begin_vertex>\n${VERT_BODY}`);
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <common>', `#include <common>\n${FRAG_DECL}`)
    .replace('#include <color_fragment>', `#include <color_fragment>\n${FRAG_BODY}`)
    .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += gLit;');
  // street lamps wash the lower few metres of walls (chunk meshes are in world space)
  injectNightLight(shader, 'vWPos + normalize(vWNrm) * 1.5', 'vSurf.x < 0.5 ? 1.0 - smoothstep(0.5, 7.0, vFuv.y - vGnd.x) : 0.0');
}
